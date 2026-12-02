/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Search, X, Sparkles, Plus } from 'lucide-react';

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
  const [dropdownRect, setDropdownRect] = useState<{
    top: number;
    left: number;
    width: number;
    openUpward: boolean;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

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

  const hasExactMatch = useMemo(() => {
    const normVal = normalizeText(value);
    if (!normVal) return true;
    return options.some(o => normalizeText(o.label) === normVal);
  }, [options, value]);

  const updatePosition = useCallback(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;
    const estimatedHeight = 280;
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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      setIsOpen(true);
      return;
    }
    if (!isOpen) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex(prev =>
        filteredOptions.length > 0 ? (prev + 1) % filteredOptions.length : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex(prev =>
        filteredOptions.length > 0
          ? (prev - 1 + filteredOptions.length) % filteredOptions.length
          : 0
      );
    } else if (e.key === 'Enter') {
      if (filteredOptions[highlightedIndex] && isOpen) {
        e.preventDefault();
        handleSelect(filteredOptions[highlightedIndex]);
      } else {
        setIsOpen(false);
        setIsTyping(false);
      }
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
            <div className="px-2.5 py-1.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[10px] text-slate-500">
              <span className="font-bold flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#0196C1]" />
                {filteredOptions.length} {filteredOptions.length === 1 ? 'registro' : 'registros'}
                {isTyping && value.trim() ? ' encontrados' : ' disponibles'}
              </span>
              {allowCustom && (
                <span className="text-[9px] font-semibold text-slate-400">
                  o escribe libremente
                </span>
              )}
            </div>

            {/* Options list */}
            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100/80">
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-3 text-xs text-slate-500 text-center">
                  <p className="font-medium">{emptyMessage}</p>
                  {allowCustom && value.trim() && (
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
                  )}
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

            {/* Custom free-text confirmation strip when typing a brand new value */}
            {allowCustom && isTyping && value.trim() && !hasExactMatch && filteredOptions.length > 0 && (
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
                  ✏️ {customHintPrefix} <strong className="underline">{value.trim()}</strong>
                </span>
                <span className="text-[9px] uppercase font-black text-amber-700 shrink-0">Manual</span>
              </button>
            )}

            {/* Optional custom footer action (e.g. create new record) */}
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
          className={`w-full text-xs bg-white border border-slate-200 focus:border-[#0196C1] focus:ring-1 focus:ring-[#0196C1]/40 rounded-lg outline-none transition-colors ${
            showSearchIcon ? 'pl-8' : 'pl-2.5'
          } ${clearable && value ? 'pr-12' : 'pr-7'} py-2 ${inputClassName}`}
        />

        <div className="absolute right-1.5 flex items-center gap-0.5">
          {clearable && value && !disabled && (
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
