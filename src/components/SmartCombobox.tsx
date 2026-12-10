/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Search, X, Sparkles, Plus, CheckCircle2, Database, Loader2 } from 'lucide-react';

export interface SmartComboboxOption<T = any> {
  id: string;
  label: string;
  sublabel?: string;
  badge?: string;
  badgeTone?: 'sky' | 'emerald' | 'amber' | 'slate' | 'purple' | 'red';
  rightText?: string;
  group?: string;
  keywords?: string;
  data?: T;
}

interface SmartComboboxProps<T = any> {
  value: string;
  onChange: (value: string) => void;
  onSelectOption?: (option: SmartComboboxOption<T>) => void;
  onCreateCustom?: (value: string) => Promise<boolean | void> | boolean | void;
  createEntityLabel?: string;
  options: SmartComboboxOption<T>[];
  placeholder?: string;
  emptyMessage?: string;
  allowCustom?: boolean;
  customHintPrefix?: string;
  className?: string;
  inputClassName?: string;
  dropdownMinWidth?: number;
  maxResults?: number;
  disabled?: boolean;
  showSearchIcon?: boolean;
  clearable?: boolean;
  footerAction?: {
    label: string;
    onClick: () => void;
  };
}

function normalizeText(str: string): string {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

const BADGE_CLASSES: Record<NonNullable<SmartComboboxOption['badgeTone']>, string> = {
  sky: 'bg-sky-50 text-[#0196C1] border-sky-200',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  slate: 'bg-slate-100 text-slate-600 border-slate-200',
  purple: 'bg-purple-50 text-purple-700 border-purple-200',
  red: 'bg-red-50 text-red-700 border-red-200'
};

export function SmartCombobox<T = any>({
  value,
  onChange,
  onSelectOption,
  onCreateCustom,
  createEntityLabel = 'registro',
  options,
  placeholder = 'Buscar o escribir...',
  emptyMessage = 'Sin coincidencias en catálogo',
  allowCustom = true,
  customHintPrefix = 'Usar manualmente:',
  className = '',
  inputClassName = '',
  dropdownMinWidth = 240,
  maxResults = 40,
  disabled = false,
  showSearchIcon = false,
  clearable = true,
  footerAction
}: SmartComboboxProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);
  const [isSavingCustom, setIsSavingCustom] = useState(false);
  const [justSavedLabel, setJustSavedLabel] = useState<string | null>(null);
  const [dropdownRect, setDropdownRect] = useState<{
    top: number;
    left: number;
    width: number;
    openUpward: boolean;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  // Filter options based on input when user is actively typing, or show all options when just opened via click/focus
  const filteredOptions = useMemo(() => {
    const query = isTyping ? normalizeText(value) : '';
    if (!query) {
      return options.slice(0, maxResults);
    }

    const tokens = query.split(/\s+/).filter(Boolean);
    const matched = options.filter(opt => {
      const haystack = normalizeText(
        `${opt.label} ${opt.sublabel || ''} ${opt.badge || ''} ${opt.group || ''} ${opt.keywords || ''}`
      );
      return tokens.every(tok => haystack.includes(tok));
    });

    return matched.slice(0, maxResults);
  }, [options, value, isTyping, maxResults]);

  const exactMatchOption = useMemo(() => {
    const normVal = normalizeText(value);
    if (!normVal) return null;
    return options.find(o => normalizeText(o.label) === normVal) || null;
  }, [options, value]);

  const hasExactMatch = Boolean(exactMatchOption) || !value.trim();
  const canCreateCustom = Boolean(allowCustom && onCreateCustom && value.trim().length > 0 && !hasExactMatch);

  const updatePosition = useCallback(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;
    const estimatedHeight = 290;
    const spaceBelow = viewportHeight - rect.bottom;
    const openUpward = spaceBelow < estimatedHeight && rect.top > estimatedHeight;
    const desiredWidth = Math.max(rect.width, dropdownMinWidth);
    const maxLeft = Math.max(8, viewportWidth - desiredWidth - 8);
    const left = Math.min(Math.max(8, rect.left), maxLeft);

    setDropdownRect({
      top: openUpward ? rect.top - 4 : rect.bottom + 4,
      left,
      width: Math.min(desiredWidth, viewportWidth - 16),
      openUpward
    });
  }, [dropdownMinWidth]);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();
    const handleScrollOrResize = () => updatePosition();
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [isOpen, updatePosition]);

  // Close when clicking outside container and portal dropdown
  useEffect(() => {
    if (!isOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current?.contains(target) ||
        dropdownRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
      setIsTyping(false);
    };
    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [isOpen]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [filteredOptions.length, value]);

  const handleSelect = (opt: SmartComboboxOption<T>) => {
    onChange(opt.label);
    if (onSelectOption) {
      onSelectOption(opt);
    }
    setIsOpen(false);
    setIsTyping(false);
  };

  const triggerCreateCustom = async (rawValue: string) => {
    const trimmed = rawValue.trim();
    if (!trimmed || !onCreateCustom || isSavingCustom) return;

    // Prevent duplicates if exact option exists
    if (exactMatchOption) {
      handleSelect(exactMatchOption);
      return;
    }

    setIsSavingCustom(true);
    try {
      const result = await onCreateCustom(trimmed);
      onChange(trimmed);
      setIsOpen(false);
      setIsTyping(false);
      if (result !== false) {
        setJustSavedLabel('Guardado en BD');
        if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
        savedTimerRef.current = window.setTimeout(() => {
          setJustSavedLabel(null);
        }, 2600);
      }
    } catch (err) {
      console.warn('[SmartCombobox] Error creating custom record:', err);
    } finally {
      setIsSavingCustom(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      setIsOpen(true);
      return;
    }

    if (e.key === 'Enter') {
      // Never submit the outer quote form when pressing Enter inside a SmartCombobox
      e.preventDefault();
      e.stopPropagation();

      if (exactMatchOption) {
        handleSelect(exactMatchOption);
        return;
      }

      if (isOpen) {
        if (filteredOptions.length === 0) {
          if (canCreateCustom) {
            void triggerCreateCustom(value);
          } else {
            setIsOpen(false);
            setIsTyping(false);
          }
          return;
        }

        // If user navigated down to the "Create new in BD" option
        if (canCreateCustom && highlightedIndex === filteredOptions.length) {
          void triggerCreateCustom(value);
          return;
        }

        if (filteredOptions[highlightedIndex]) {
          handleSelect(filteredOptions[highlightedIndex]);
          return;
        }
      } else if (canCreateCustom) {
        // Dropdown closed, user pressed Enter on a new typed value -> save to BD immediately
        void triggerCreateCustom(value);
        return;
      }

      setIsOpen(false);
      setIsTyping(false);
      return;
    }

    if (!isOpen) return;

    const totalItems = filteredOptions.length + (canCreateCustom && filteredOptions.length > 0 ? 1 : 0);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex(prev =>
        totalItems > 0 ? (prev + 1) % totalItems : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex(prev =>
        totalItems > 0 ? (prev - 1 + totalItems) % totalItems : 0
      );
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      setIsOpen(false);
      setIsTyping(false);
    }
  };

  // Group options preserving order
  const groupedEntries = useMemo(() => {
    const groups: Array<{ groupName: string | null; items: Array<{ option: SmartComboboxOption<T>; flatIndex: number }> }> = [];
    const groupMap = new Map<string, number>();

    filteredOptions.forEach((opt, idx) => {
      const gKey = opt.group || '__DEFAULT__';
      if (!groupMap.has(gKey)) {
        groupMap.set(gKey, groups.length);
        groups.push({ groupName: opt.group || null, items: [] });
      }
      groups[groupMap.get(gKey)!].items.push({ option: opt, flatIndex: idx });
    });

    return groups;
  }, [filteredOptions]);

  const dropdownContent =
    isOpen && dropdownRect
      ? createPortal(
          <div
            ref={dropdownRef}
            style={{
              position: 'fixed',
              top: dropdownRect.openUpward ? undefined : dropdownRect.top,
              bottom: dropdownRect.openUpward ? window.innerHeight - dropdownRect.top : undefined,
              left: dropdownRect.left,
              width: dropdownRect.width,
              zIndex: 9999
            }}
            className="bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden flex flex-col animate-in fade-in duration-100"
          >
            {/* Header hint */}
            <div className="px-2.5 py-1.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[10px] text-slate-500 gap-2">
              <span className="font-bold flex items-center gap-1 truncate">
                <Sparkles className="w-3 h-3 text-[#0196C1] shrink-0" />
                {filteredOptions.length} {filteredOptions.length === 1 ? 'registro' : 'registros'}
                {isTyping && value.trim() ? ' encontrados' : ' disponibles'}
              </span>
              {allowCustom && (
                <span className="text-[9px] font-semibold text-emerald-700 shrink-0">
                  {onCreateCustom ? 'Escribe + Enter para guardar en BD' : 'o escribe libremente'}
                </span>
              )}
            </div>

            {/* Options list */}
            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100/80">
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-3 text-xs text-slate-500 text-center">
                  <p className="font-medium">{emptyMessage}</p>
                  {canCreateCustom ? (
                    <button
                      type="button"
                      onMouseDown={e => {
                        e.preventDefault();
                        void triggerCreateCustom(value);
                      }}
                      className="mt-2 w-full px-2.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold cursor-pointer transition-colors flex items-center justify-between gap-2 shadow-xs"
                    >
                      <span className="flex items-center gap-1.5 min-w-0 truncate">
                        <Database className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          Guardar {createEntityLabel}: <strong>"{value.trim()}"</strong>
                        </span>
                      </span>
                      <span className="text-[9px] uppercase font-black bg-white/20 px-1.5 py-0.5 rounded shrink-0">
                        Enter ↵
                      </span>
                    </button>
                  ) : allowCustom && value.trim() ? (
                    <button
                      type="button"
                      onMouseDown={e => {
                        e.preventDefault();
                        setIsOpen(false);
                        setIsTyping(false);
                      }}
                      className="mt-2 w-full px-2.5 py-1.5 bg-sky-50 hover:bg-sky-100 text-[#0196C1] border border-sky-200 rounded-lg text-[11px] font-bold cursor-pointer transition-colors"
                    >
                      {customHintPrefix} "{value.trim()}"
                    </button>
                  ) : null}
                </div>
              ) : (
                groupedEntries.map((grp, gIdx) => (
                  <div key={grp.groupName || `grp-${gIdx}`}>
                    {grp.groupName && (
                      <div className="px-2.5 py-1 bg-slate-100/90 text-[9px] font-black uppercase tracking-wider text-slate-500 sticky top-0">
                        {grp.groupName}
                      </div>
                    )}
                    {grp.items.map(({ option, flatIndex }) => {
                      const isActive = flatIndex === highlightedIndex;
                      const badgeCls = BADGE_CLASSES[option.badgeTone || 'slate'];
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onMouseEnter={() => setHighlightedIndex(flatIndex)}
                          onMouseDown={e => {
                            e.preventDefault();
                            handleSelect(option);
                          }}
                          className={`w-full px-2.5 py-2 text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                            isActive ? 'bg-sky-50/90 text-slate-900' : 'bg-white hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-bold text-slate-900 truncate">
                                {option.label}
                              </span>
                              {option.badge && (
                                <span
                                  className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded border shrink-0 ${badgeCls}`}
                                >
                                  {option.badge}
                                </span>
                              )}
                            </div>
                            {option.sublabel && (
                              <span className="text-[10px] text-slate-500 block truncate mt-0.5">
                                {option.sublabel}
                              </span>
                            )}
                          </div>
                          {option.rightText && (
                            <span className="text-[10px] font-black text-[#0196C1] shrink-0 text-right">
                              {option.rightText}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            {/* Inline Create & Save to Supabase strip when typing a brand new value alongside partial matches */}
            {canCreateCustom && filteredOptions.length > 0 && (
              <button
                type="button"
                onMouseEnter={() => setHighlightedIndex(filteredOptions.length)}
                onMouseDown={e => {
                  e.preventDefault();
                  void triggerCreateCustom(value);
                }}
                className={`px-2.5 py-2 border-t text-left text-[11px] font-bold cursor-pointer flex items-center justify-between gap-2 transition-colors ${
                  highlightedIndex === filteredOptions.length
                    ? 'bg-emerald-600 text-white border-emerald-700'
                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-200'
                }`}
              >
                <span className="truncate flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    + Guardar nuevo {createEntityLabel}: <strong className="underline">{value.trim()}</strong>
                  </span>
                </span>
                <span
                  className={`text-[9px] uppercase font-black px-1.5 py-0.5 rounded shrink-0 ${
                    highlightedIndex === filteredOptions.length
                      ? 'bg-white/20 text-white'
                      : 'bg-emerald-200/80 text-emerald-900'
                  }`}
                >
                  Guardar BD ↵
                </span>
              </button>
            )}

            {/* Legacy free-text strip when onCreateCustom is not provided */}
            {!onCreateCustom && allowCustom && isTyping && value.trim() && !hasExactMatch && filteredOptions.length > 0 && (
              <button
                type="button"
                onMouseDown={e => {
                  e.preventDefault();
                  setIsOpen(false);
                  setIsTyping(false);
                }}
                className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 border-t border-amber-200 text-left text-[11px] font-bold text-amber-900 cursor-pointer flex items-center justify-between gap-2"
              >
                <span className="truncate">
                  {customHintPrefix} <strong className="underline">{value.trim()}</strong>
                </span>
                <span className="text-[9px] uppercase font-black text-amber-700 shrink-0">Manual</span>
              </button>
            )}

            {/* Optional custom footer action (e.g. open full modal) */}
            {footerAction && (
              <button
                type="button"
                onMouseDown={e => {
                  e.preventDefault();
                  setIsOpen(false);
                  setIsTyping(false);
                  footerAction.onClick();
                }}
                className="px-2.5 py-2 bg-purple-50 hover:bg-purple-100 border-t border-purple-200 text-left text-[11px] font-black text-purple-800 cursor-pointer flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                <span>{footerAction.label}</span>
              </button>
            )}
          </div>,
          document.body
        )
      : null;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        {showSearchIcon && (
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
        )}
        <input
          ref={inputRef}
          type="text"
          value={value}
          disabled={disabled}
          placeholder={placeholder}
          onFocus={() => {
            if (!disabled) {
              setIsOpen(true);
              setIsTyping(false);
            }
          }}
          onClick={() => {
            if (!disabled && !isOpen) {
              setIsOpen(true);
              setIsTyping(false);
            }
          }}
          onChange={e => {
            onChange(e.target.value);
            setIsTyping(true);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          autoComplete="off"
          className={`w-full text-xs bg-white border ${
            justSavedLabel
              ? 'border-emerald-400 ring-1 ring-emerald-300'
              : 'border-slate-200 focus:border-[#0196C1] focus:ring-1 focus:ring-[#0196C1]/40'
          } rounded-lg outline-none transition-colors ${
            showSearchIcon ? 'pl-8' : 'pl-2.5'
          } ${clearable && value ? 'pr-12' : 'pr-7'} py-2 ${inputClassName}`}
        />

        <div className="absolute right-1.5 flex items-center gap-0.5">
          {isSavingCustom && (
            <Loader2 className="w-3.5 h-3.5 text-emerald-600 animate-spin mr-0.5" />
          )}
          {!isSavingCustom && justSavedLabel && (
            <span
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-200 rounded text-[9px] font-black whitespace-nowrap"
              title="Registro guardado en la base de datos"
            >
              <CheckCircle2 className="w-2.5 h-2.5 shrink-0" /> BD
            </span>
          )}
          {clearable && value && !disabled && !justSavedLabel && (
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={e => {
                e.preventDefault();
                onChange('');
                setIsTyping(false);
                setIsOpen(true);
                inputRef.current?.focus();
              }}
              className="p-0.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              title="Limpiar y ver opciones"
            >
              <X className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            onMouseDown={e => {
              e.preventDefault();
              if (disabled) return;
              if (isOpen) {
                setIsOpen(false);
                setIsTyping(false);
              } else {
                setIsTyping(false);
                setIsOpen(true);
                inputRef.current?.focus();
              }
            }}
            className="p-0.5 text-slate-400 hover:text-[#0196C1] rounded cursor-pointer"
            title="Mostrar opciones del catálogo"
          >
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180 text-[#0196C1]' : ''}`} />
          </button>
        </div>
      </div>

      {dropdownContent}
    </div>
  );
}
