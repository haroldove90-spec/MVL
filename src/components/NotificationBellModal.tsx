/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell, Check, CheckCheck, X, FileText, ShieldCheck, Clock,
  Sparkles, Download, MessageSquare, ArrowRight, Volume2, Phone,
  CheckCircle2, FileCheck
} from 'lucide-react';
import {
  AppNotification,
  addNotification,
  getStoredNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  fetchNotificationsFromSupabase,
  subscribeToLiveNotifications,
  subscribeToQuoteSyncEvents,
  mergeIncomingNotification,
  hasPopupKeyBeenShown,
  markPopupKeyAsShown
} from '../lib/notificationStore';
import { playBeepSound, unlockNotificationAudio } from '../lib/notificationService';
import { fetchQuotesFromSupabase, fetchQuotesIIFromSupabase } from '../lib/dataSyncService';
import { supabase } from '../lib/supabase';
import { downloadQuoteAsPdf } from '../lib/quotePdfGenerator';
import { buildQuoteWhatsAppUrl, resolveClientWhatsApp } from '../lib/whatsappShare';
import { loadFromStorage, saveToStorage, getDeletedRecordIds } from '../mockData';
import { Client, Quote, UserAccount } from '../types';
import { formatQuoteAuthorizationDateTime } from './QuoteFullDetailModal';

interface NotificationBellModalProps {
  role: 'admin' | 'coordinator' | 'accounting' | 'technician' | 'client' | 'all';
  currentUser?: UserAccount | null;
  clients?: Client[];
  onGoToAdminAuthorizations?: () => void;
  onGoToSalesQuotes?: (quoteId?: string) => void;
  disablePopups?: boolean;
}

function getKnownStatusesKey(role: string): string {
  return `mvl_known_quote_statuses_v2_${role}`;
}

function loadKnownStatuses(role: string): Record<string, string> {
  try {
    const raw = localStorage.getItem(getKnownStatusesKey(role));
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveKnownStatuses(role: string, map: Record<string, string>) {
  try {
    localStorage.setItem(getKnownStatusesKey(role), JSON.stringify(map));
  } catch {
    // ignore
  }
}

function normalizeStr(v?: string): string {
  return (v || '').trim().toLowerCase();
}

export function NotificationBellModal({
  role,
  currentUser,
  clients,
  onGoToAdminAuthorizations,
  onGoToSalesQuotes,
  disablePopups = false
}: NotificationBellModalProps) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [popupQueue, setPopupQueue] = useState<AppNotification[]>([]);
  const [isDownloadingFromPopup, setIsDownloadingFromPopup] = useState(false);

  const activePopup = popupQueue.length > 0 ? popupQueue[0] : null;
  const knownQuotesRef = useRef<Map<string, Quote>>(new Map());
  const inMemoryStatusesRef = useRef<Record<string, string>>({});
  const baselineSeededRoleRef = useRef<string | null>(null);
  const isSyncingRef = useRef(false);
  const recentQuotePopupTsRef = useRef<Record<string, number>>({});

  const currentUsername = normalizeStr(currentUser?.username);
  const currentName = normalizeStr(currentUser?.name);

  const isNotificationForMe = useCallback(
    (n: AppNotification): boolean => {
      if (role === 'all') return true;
      if (role === 'admin') return true;

      if (n.targetRole && n.targetRole !== 'all' && n.targetRole !== role) {
        return false;
      }
      // Strictly isolate Admin-only and Coordinator-only quote notifications from other roles
      if (role === 'coordinator' && n.type === 'quote_pending') {
        return false;
      }
      if (role !== 'coordinator') {
        if (n.type === 'quote_pending' || n.type === 'quote_authorized' || n.type === 'quote_saved') {
          return false;
        }
      }

      if (role === 'coordinator') {
        // 1. Direct target username check
        if (n.targetUsername) {
          const target = normalizeStr(n.targetUsername);
          if (currentUsername && target === currentUsername) return true;
          if (currentName && target === currentName) return true;
          return false;
        }

        // 2. Direct creator username check
        if (n.createdByUsername) {
          const creator = normalizeStr(n.createdByUsername);
          if (currentUsername && creator === currentUsername) return true;
          if (currentName && creator === currentName) return true;
          return false;
        }

        // 3. Matched Quote Ownership check from in-memory quotes
        const quoteSig = n.quoteId || n.quoteFolNum;
        if (quoteSig) {
          let matchedQuote: Quote | undefined;
          if (n.quoteId) matchedQuote = knownQuotesRef.current.get(n.quoteId);
          if (!matchedQuote && n.quoteFolNum) {
            for (const q of knownQuotesRef.current.values()) {
              if (q.folNum === n.quoteFolNum) {
                matchedQuote = q;
                break;
              }
            }
          }
          if (matchedQuote) {
            const qCreatorUser = normalizeStr(matchedQuote.createdByUsername);
            const qCreatorName = normalizeStr(matchedQuote.agentName);
            if (currentUsername && qCreatorUser && qCreatorUser === currentUsername) return true;
            if (currentName && qCreatorName && (qCreatorName.includes(currentName) || currentName.includes(qCreatorName))) return true;
            if (currentUsername && qCreatorName && (qCreatorName.includes(currentUsername) || currentUsername.includes(qCreatorName))) return true;
            return false;
          }
        }

        // 4. Quote notifications with author name
        if (n.type === 'quote_authorized' || n.type === 'quote_saved') {
          if (n.createdByName) {
            const cName = normalizeStr(n.createdByName);
            if (currentName && (cName.includes(currentName) || currentName.includes(cName))) return true;
            if (currentUsername && (cName.includes(currentUsername) || currentUsername.includes(cName))) return true;
            return false;
          }
          return false;
        }
      }
      return true;
    },
    [role, currentUsername, currentName]
  );

  const enqueuePopup = useCallback(
    (notif: AppNotification, dedupeKey?: string, options?: { isSynthetic?: boolean }) => {
      if (disablePopups) return;
      if (!isNotificationForMe(notif)) return;

      // Prevent duplicate popup if the exact same quote already popped up in the last 15 seconds (e.g. Realtime + synthetic poll)
      const quoteSig = notif.quoteFolNum || notif.quoteId;
      if (options?.isSynthetic && quoteSig) {
        const recentTs = recentQuotePopupTsRef.current[`${role}::${notif.type}::${quoteSig}`];
        if (recentTs && Date.now() - recentTs < 15000) return;
      }

      const key = `${role}::${dedupeKey || notif.id}`;
      if (hasPopupKeyBeenShown(key)) return;
      markPopupKeyAsShown(key);

      if (quoteSig) {
        recentQuotePopupTsRef.current[`${role}::${notif.type}::${quoteSig}`] = Date.now();
      }

      setPopupQueue(prev => {
        if (prev.some(item => item.id === notif.id)) return prev;
        return [...prev, notif];
      });

      const soundVariant =
        notif.type === 'quote_authorized'
          ? 'authorized'
          : notif.type === 'quote_pending'
          ? 'pending'
          : notif.type === 'quote_saved'
          ? 'saved'
          : 'info';
      playBeepSound(soundVariant);
    },
    [disablePopups, isNotificationForMe, role]
  );

  const loadNotifs = useCallback(() => {
    const all = getStoredNotifications();
    const filtered = all.filter(isNotificationForMe);
    setNotifications(filtered);
    return filtered;
  }, [isNotificationForMe]);

  // Sync quotes from Supabase & detect new pending quotes (Admin) or newly authorized quotes (Sales) in real time without refresh
  const syncCloudQuotesAndDetectChanges = useCallback(
    async (isInitialSeed = false) => {
      if (role !== 'admin' && role !== 'coordinator') return;
      if (isSyncingRef.current) return;
      isSyncingRef.current = true;
      try {
        const deletedIds = getDeletedRecordIds();
        const isClean = (q: Quote) =>
          q && q.id && !deletedIds.has(q.id) && (!q.folNum || (!deletedIds.has(q.folNum) && !deletedIds.has('fol_' + q.folNum)));

        const [rawQ1, rawQ2] = await Promise.all([
          fetchQuotesFromSupabase().catch(() => [] as Quote[]),
          fetchQuotesIIFromSupabase().catch(() => [] as Quote[])
        ]);
        const q1 = rawQ1.filter(isClean);
        const q2 = rawQ2.filter(isClean);

        // Deduplicate by quote ID (prefer quotes_ii when present)
        const combinedMap = new Map<string, Quote>();
        q1.forEach(item => item?.id && combinedMap.set(item.id, item));
        q2.forEach(item => item?.id && combinedMap.set(item.id, item));
        const combined = Array.from(combinedMap.values());

        const persistedStatuses = loadKnownStatuses(role);
        const prevStatuses: Record<string, string> = {
          ...persistedStatuses,
          ...inMemoryStatusesRef.current
        };
        const nextStatuses: Record<string, string> = { ...prevStatuses };
        let anyQuoteCacheChanged = false;

        if (q1.length > 0) {
          const localQ1 = loadFromStorage<Quote[]>('mvl_quotes', []).filter(isClean);
          const localMap = new Map(localQ1.map(item => [item.id, item]));
          let changed1 = false;
          q1.forEach(item => {
            const prev = localMap.get(item.id);
            if (!prev || prev.status !== item.status || prev.total !== item.total || prev.authorizedAt !== item.authorizedAt) changed1 = true;
            localMap.set(item.id, item);
          });
          if (changed1) {
            anyQuoteCacheChanged = true;
            saveToStorage('mvl_quotes', Array.from(localMap.values()).filter(isClean));
          }
        }
        if (q2.length > 0) {
          const localQ2 = loadFromStorage<Quote[]>('mvl_quotes_ii', []).filter(isClean);
          const localMap = new Map(localQ2.map(item => [item.id, item]));
          let changed2 = false;
          q2.forEach(item => {
            const prev = localMap.get(item.id);
            if (!prev || prev.status !== item.status || prev.total !== item.total || prev.authorizedAt !== item.authorizedAt) changed2 = true;
            localMap.set(item.id, item);
          });
          if (changed2) {
            anyQuoteCacheChanged = true;
            saveToStorage('mvl_quotes_ii', Array.from(localMap.values()).filter(isClean));
          }
        }

        const nowMs = Date.now();
        const isRecentQuote = (q: Quote, maxDays: number) => {
          const idMatch = String(q.id || '').match(/(\d{13})/);
          if (idMatch) {
            const createdMs = Number(idMatch[1]);
            if (Number.isFinite(createdMs) && Math.abs(nowMs - createdMs) <= maxDays * 86400000) return true;
          }
          if (q.date) {
            const parsedDate = Date.parse(q.date);
            if (!Number.isNaN(parsedDate) && Math.abs(nowMs - parsedDate) <= (maxDays + 1) * 86400000) return true;
          }
          return false;
        };

        combined.forEach(q => {
          if (!q || !q.id) return;
          knownQuotesRef.current.set(q.id, q);

          const prevStatus = prevStatuses[q.id];
          const currStatus = q.status || 'pendiente_revision';
          nextStatuses[q.id] = currStatus;

          // 1. ADMIN: pop up + sound whenever a quote is newly pending authorization (timezone-safe!)
          if (role === 'admin' && currStatus === 'pendiente_revision') {
            const isBrandNewPending = !prevStatus || prevStatus !== 'pendiente_revision';
            const dedupeKey = `synth_admin_pending_${q.id}`;
            if ((!isInitialSeed && isBrandNewPending) || (isInitialSeed && prevStatus === undefined && isRecentQuote(q, 7))) {
              const synth: AppNotification = {
                id: `notif_pending_${q.id}`,
                title: 'Nueva Cotización Pendiente de Autorización',
                message: `El asesor ${q.agentName || 'Ventas'} generó la cotización ${q.folNum} para ${q.clientName} por $${(q.total || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${q.currency || 'MXN'}. Requiere tu autorización.`,
                timestamp: new Date().toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }),
                createdAtIso: new Date().toISOString(),
                read: false,
                type: 'quote_pending',
                quoteFolNum: q.folNum,
                quoteId: q.id,
                clientName: q.clientName,
                total: q.total,
                currency: q.currency || 'MXN',
                createdByName: q.agentName,
                targetRole: 'admin'
              };
              mergeIncomingNotification(synth, false);
              enqueuePopup(synth, dedupeKey, { isSynthetic: true });
              anyQuoteCacheChanged = true;
            }
          }

          // 2. SALES / COORDINATOR: pop up + sound immediately when Admin authorizes a quote!
          if (role === 'coordinator' && currStatus === 'autorizada') {
            // Strictly gate: only pop up if this quote was created by THIS coordinator
            const qCreatorUser = normalizeStr(q.createdByUsername);
            const qCreatorName = normalizeStr(q.agentName);
            const isMyQuote =
              (currentUsername && qCreatorUser && qCreatorUser === currentUsername) ||
              (currentName && qCreatorName && (qCreatorName.includes(currentName) || currentName.includes(qCreatorName))) ||
              (currentUsername && qCreatorName && (qCreatorName.includes(currentUsername) || currentUsername.includes(qCreatorName)));

            if (!isMyQuote) {
              return;
            }

            const transitionedToAuthorized = prevStatus !== undefined && prevStatus !== 'autorizada';
            const recentlyAuthorized = Boolean(
              q.authorizedAt &&
              !Number.isNaN(Date.parse(q.authorizedAt)) &&
              nowMs - Date.parse(q.authorizedAt) <= 86400000
            );
            const dedupeKey = `synth_sales_auth_${q.id}`;
            if (transitionedToAuthorized || (isInitialSeed && prevStatus === undefined && recentlyAuthorized)) {
              const authTimeLabel = formatQuoteAuthorizationDateTime(q.authorizedAt);
              const synth: AppNotification = {
                id: `notif_auth_${q.id}`,
                title: '¡Cotización Autorizada por Dirección!',
                message: `Tu cotización ${q.folNum} para ${q.clientName} ya fue AUTORIZADA por el Administrador${authTimeLabel ? ` (${authTimeLabel})` : ''}. Los botones de Descargar PDF y Compartir por WhatsApp ya están activos.`,
                timestamp: authTimeLabel || new Date().toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }),
                createdAtIso: q.authorizedAt || new Date().toISOString(),
                read: false,
                type: 'quote_authorized',
                quoteFolNum: q.folNum,
                quoteId: q.id,
                clientName: q.clientName,
                total: q.total,
                currency: q.currency || 'MXN',
                targetUsername: q.createdByUsername || undefined,
                createdByUsername: q.createdByUsername || undefined,
                createdByName: q.agentName,
                targetRole: 'coordinator'
              };
              mergeIncomingNotification(synth, false);
              enqueuePopup(synth, dedupeKey, { isSynthetic: true });
              anyQuoteCacheChanged = true;
            }
          }
        });

        inMemoryStatusesRef.current = nextStatuses;
        saveKnownStatuses(role, nextStatuses);

        if (anyQuoteCacheChanged) {
          window.dispatchEvent(new CustomEvent('mvl:quotes-updated', { detail: { q1, q2, source: 'cloud_sync' } }));
        }
        loadNotifs();
      } catch {
        // Ignore transient network blips
      } finally {
        isSyncingRef.current = false;
      }
    },
    [role, enqueuePopup, loadNotifs]
  );

  // Unlock Web Audio on first user interaction
  useEffect(() => {
    unlockNotificationAudio();
  }, []);

  // Main real-time notification engine (Zero-Refresh: Broadcast + Postgres Realtime + Fast 3s Poll + Window Focus)
  useEffect(() => {
    inMemoryStatusesRef.current = loadKnownStatuses(role);

    const checkUnreadAndPopup = (list: AppNotification[]) => {
      if (disablePopups) return;
      // Pop up ALL unread notifications targeted to this role (pending, authorized, general, system, saved)
      const unreadForRole = list.filter(n => !n.read);
      unreadForRole.slice(0, 5).forEach(notif => {
        enqueuePopup(notif, notif.id);
      });
    };

    const initial = loadNotifs();
    checkUnreadAndPopup(initial);

    fetchNotificationsFromSupabase().then(cloudNotifs => {
      const filtered = cloudNotifs.filter(isNotificationForMe);
      setNotifications(filtered);
      checkUnreadAndPopup(filtered);
    });

    const isFirstForRole = baselineSeededRoleRef.current !== role;
    baselineSeededRoleRef.current = role;
    syncCloudQuotesAndDetectChanges(isFirstForRole);

    const handleLocalUpdate = () => {
      const latest = loadNotifs();
      checkUnreadAndPopup(latest);
    };

    const handlePopupEvent = (e: Event) => {
      const incoming = (e as CustomEvent<AppNotification>).detail;
      if (!incoming) return;
      loadNotifs();
      enqueuePopup(incoming, incoming.id);
      if (incoming.type === 'quote_authorized' || incoming.type === 'quote_pending') {
        syncCloudQuotesAndDetectChanges(false);
      }
    };

    const handleQuotesUpdatedEvent = (e: Event) => {
      const detail = (e as CustomEvent<any>).detail;
      // Avoid self-loop when we ourselves dispatched cloud_sync
      if (detail?.source === 'cloud_sync') return;
      syncCloudQuotesAndDetectChanges(false);
    };

    const handleFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        syncCloudQuotesAndDetectChanges(false);
        fetchNotificationsFromSupabase().then(cloudNotifs => {
          const filtered = cloudNotifs.filter(isNotificationForMe);
          setNotifications(filtered);
          checkUnreadAndPopup(filtered);
        });
      }
    };

    window.addEventListener('mvl_notifications_updated', handleLocalUpdate);
    window.addEventListener('mvl_new_notification_popup', handlePopupEvent);
    window.addEventListener('mvl:quotes-updated', handleQuotesUpdatedEvent);
    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);

    // Real-time Broadcast & notifications listener
    const unsubscribeLive = subscribeToLiveNotifications((incoming) => {
      loadNotifs();
      enqueuePopup(incoming, incoming.id);
      if (incoming.type === 'quote_authorized' || incoming.type === 'quote_pending') {
        syncCloudQuotesAndDetectChanges(false);
      }
    });

    // Instant cross-device / cross-tab quote sync listener
    const unsubscribeQuoteSync = subscribeToQuoteSyncEvents(() => {
      syncCloudQuotesAndDetectChanges(false);
      fetchNotificationsFromSupabase().then(cloudNotifs => {
        const filtered = cloudNotifs.filter(isNotificationForMe);
        setNotifications(filtered);
        checkUnreadAndPopup(filtered);
      });
    });

    // Direct Postgres Realtime listener on quotes & quotes_ii for instant zero-refresh popups
    let quotesRtChannel: ReturnType<typeof supabase.channel> | null = null;
    try {
      quotesRtChannel = supabase
        .channel(`mvl_quotes_live_watch_${role}_${Date.now()}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'quotes' }, () => {
          syncCloudQuotesAndDetectChanges(false);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'quotes_ii' }, () => {
          syncCloudQuotesAndDetectChanges(false);
        })
        .subscribe();
    } catch {
      quotesRtChannel = null;
    }

    // 10-second gentle background cloud poll fallback (Realtime websocket handles instant changes)
    const pollId = window.setInterval(() => {
      syncCloudQuotesAndDetectChanges(false);
      fetchNotificationsFromSupabase().then(cloudNotifs => {
        const filtered = cloudNotifs.filter(isNotificationForMe);
        setNotifications(prev => {
          if (
            prev.length === filtered.length &&
            prev.every((n, i) => n.id === filtered[i]?.id && n.read === filtered[i]?.read)
          ) {
            return prev;
          }
          return filtered;
        });
        checkUnreadAndPopup(filtered);
      });
    }, 10000);

    return () => {
      window.removeEventListener('mvl_notifications_updated', handleLocalUpdate);
      window.removeEventListener('mvl_new_notification_popup', handlePopupEvent);
      window.removeEventListener('mvl:quotes-updated', handleQuotesUpdatedEvent);
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
      unsubscribeLive();
      unsubscribeQuoteSync();
      if (quotesRtChannel) {
        supabase.removeChannel(quotesRtChannel);
      }
      window.clearInterval(pollId);
    };
  }, [role, disablePopups, isNotificationForMe, loadNotifs, enqueuePopup, syncCloudQuotesAndDetectChanges]);

  const unreadCount = notifications.filter(n => !n.read).length;

  const findQuoteForNotification = (notif: AppNotification): Quote | undefined => {
    if (notif.quoteId && knownQuotesRef.current.has(notif.quoteId)) {
      return knownQuotesRef.current.get(notif.quoteId);
    }
    const allLocal = [
      ...loadFromStorage<Quote[]>('mvl_quotes_ii', []),
      ...loadFromStorage<Quote[]>('mvl_quotes', [])
    ];
    return allLocal.find(
      q => (notif.quoteId && q.id === notif.quoteId) || (notif.quoteFolNum && q.folNum === notif.quoteFolNum)
    );
  };

  const dismissActivePopup = () => {
    if (activePopup) {
      markNotificationAsRead(activePopup.id);
      loadNotifs();
    }
    setPopupQueue(prev => prev.slice(1));
  };

  const handlePopupDownloadPdf = async (notif: AppNotification) => {
    const q = findQuoteForNotification(notif);
    if (!q) return;
    try {
      setIsDownloadingFromPopup(true);
      await downloadQuoteAsPdf({ ...q, status: 'autorizada' });
    } catch {
      // ignore
    } finally {
      setIsDownloadingFromPopup(false);
    }
  };

  const handlePopupShareWhatsApp = async (notif: AppNotification) => {
    const q = findQuoteForNotification(notif);
    if (q) {
      await handlePopupDownloadPdf(notif);
      const { url } = buildQuoteWhatsAppUrl(q, clients, currentUser?.name);
      window.open(url, '_blank');
      dismissActivePopup();
      return;
    }

    const fallbackQuote: Quote = {
      id: notif.quoteId || 'q_notif',
      folNum: notif.quoteFolNum || '',
      clientId: '',
      clientName: notif.clientName || 'Cliente',
      date: new Date().toISOString().split('T')[0],
      validUntil: '',
      concept: '',
      subtotal: notif.total || 0,
      tax: 0,
      total: notif.total || 0,
      currency: (notif.currency as any) || 'MXN',
      status: 'autorizada',
      agentName: notif.createdByName || currentUser?.name
    };
    const { url } = buildQuoteWhatsAppUrl(fallbackQuote, clients, currentUser?.name);
    window.open(url, '_blank');
    dismissActivePopup();
  };

  const handleMarkRead = (id: string) => {
    markNotificationAsRead(id);
    loadNotifs();
  };

  const handleMarkAll = () => {
    markAllNotificationsAsRead(role);
    loadNotifs();
  };

  const activePopupQuote = activePopup ? findQuoteForNotification(activePopup) : undefined;
  const activePopupWhatsApp = activePopup
    ? resolveClientWhatsApp(
        activePopupQuote || {
          clientId: '',
          clientName: activePopup.clientName || '',
          contactName: '',
          whatsapp: '',
          clientWhatsapp: ''
        },
        clients
      )
    : null;

  return (
    <>
      {/* Header Notification Bell Button (Reinforced with live unread count & cloud refresh on click) */}
      <div className="relative">
        <button
          type="button"
          onClick={() => {
            loadNotifs();
            setIsOpen(true);
            syncCloudQuotesAndDetectChanges(false);
            fetchNotificationsFromSupabase().then(cloudNotifs => {
              setNotifications(cloudNotifs.filter(isNotificationForMe));
            });
          }}
          className={`relative p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl border transition-all cursor-pointer flex items-center justify-center gap-1 shadow-sm shrink-0 ${
            unreadCount > 0
              ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border-amber-400/60 ring-2 ring-amber-400/30'
              : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
          }`}
          title={unreadCount > 0 ? `Tienes ${unreadCount} notificación(es) sin leer` : 'Notificaciones del Sistema'}
        >
          <Bell className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${unreadCount > 0 ? 'text-amber-300 animate-bounce' : 'text-amber-300'}`} />
          <span className="hidden lg:inline text-[11px] font-bold ml-1">Notificaciones</span>
          {unreadCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 bg-rose-600 text-white font-black text-[9px] min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center border border-white/80 shadow-md animate-pulse">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>
      </div>

      {/* PROMINENT POP-UP NOTIFICATION MODAL WITH SOUND (PORTALED TO BODY ABOVE ALL LAYERS) */}
      {activePopup && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl border-2 border-slate-200 max-w-md w-full overflow-hidden text-left animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div
              className={`p-5 text-white flex items-start justify-between gap-3 ${
                activePopup.type === 'quote_authorized'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600'
                  : activePopup.type === 'quote_saved'
                  ? 'bg-gradient-to-r from-[#0196C1] to-teal-600'
                  : activePopup.type === 'quote_pending'
                  ? 'bg-gradient-to-r from-amber-500 to-orange-600'
                  : 'bg-gradient-to-r from-[#0196C1] to-[#017fa4]'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0 shadow-inner">
                  {activePopup.type === 'quote_authorized' ? (
                    <ShieldCheck className="w-6 h-6 text-white" />
                  ) : activePopup.type === 'quote_saved' ? (
                    <FileCheck className="w-6 h-6 text-white" />
                  ) : activePopup.type === 'quote_pending' ? (
                    <Clock className="w-6 h-6 text-white" />
                  ) : (
                    <Sparkles className="w-6 h-6 text-white" />
                  )}
                </div>
                <div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider bg-black/20 px-2 py-0.5 rounded-full mb-1">
                    <Volume2 className="w-3 h-3" />
                    {activePopup.type === 'quote_authorized'
                      ? 'Autorización Aprobada'
                      : activePopup.type === 'quote_saved'
                      ? 'Cotización Registrada'
                      : activePopup.type === 'quote_pending'
                      ? 'Autorización Requerida'
                      : 'Notificación del Sistema'}
                  </span>
                  <h3 className="text-base font-black leading-snug">{activePopup.title}</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={dismissActivePopup}
                className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer transition-colors"
                title="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-700 leading-relaxed font-medium">{activePopup.message}</p>

              {(activePopup.quoteFolNum || activePopup.clientName || typeof activePopup.total === 'number') && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1.5">
                  {activePopup.quoteFolNum && (
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-semibold">Folio:</span>
                      <span className="font-black text-[#0196C1] font-mono">{activePopup.quoteFolNum}</span>
                    </div>
                  )}
                  {activePopup.clientName && (
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-semibold">Cliente:</span>
                      <span className="font-bold text-slate-800">{activePopup.clientName}</span>
                    </div>
                  )}
                  {typeof activePopup.total === 'number' && (
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-semibold">Total:</span>
                      <span className="font-black text-slate-900">
                        ${activePopup.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })}{' '}
                        {activePopup.currency || 'MXN'}
                      </span>
                    </div>
                  )}
                  {role === 'coordinator' && activePopup.type === 'quote_authorized' && activePopupWhatsApp?.display && (
                    <div className="flex justify-between pt-1 border-t border-slate-200/80">
                      <span className="text-slate-500 font-semibold flex items-center gap-1">
                        <Phone className="w-3 h-3 text-emerald-600" /> WhatsApp Cliente:
                      </span>
                      <span className="font-mono font-bold text-emerald-700">{activePopupWhatsApp.display}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Role-Specific Actions */}
              <div className="flex flex-col gap-2 pt-1">
                {role === 'admin' && activePopup.type === 'quote_pending' && onGoToAdminAuthorizations && (
                  <button
                    type="button"
                    onClick={() => {
                      dismissActivePopup();
                      onGoToAdminAuthorizations();
                    }}
                    className="w-full py-2.5 px-4 bg-amber-600 hover:bg-amber-700 text-white text-xs font-black uppercase rounded-xl shadow-sm cursor-pointer flex items-center justify-center gap-2 transition-all"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Revisar y Autorizar Cotización</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}

                {role === 'coordinator' && activePopup.type === 'quote_authorized' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isDownloadingFromPopup}
                      onClick={() => handlePopupDownloadPdf(activePopup)}
                      className="py-2.5 px-3 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-black rounded-xl shadow-sm cursor-pointer flex items-center justify-center gap-1.5 transition-all disabled:opacity-60"
                    >
                      <Download className="w-4 h-4" />
                      <span>{isDownloadingFromPopup ? 'Generando...' : 'Descargar PDF'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePopupShareWhatsApp(activePopup)}
                      className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black rounded-xl shadow-sm cursor-pointer flex items-center justify-center gap-1.5 transition-all"
                    >
                      <MessageSquare className="w-4 h-4" />
                      <span>WhatsApp Cliente</span>
                    </button>
                  </div>
                )}

                {role === 'coordinator' && activePopup.type === 'quote_authorized' && onGoToSalesQuotes && (
                  <button
                    type="button"
                    onClick={() => {
                      const qId = activePopup.quoteId;
                      dismissActivePopup();
                      onGoToSalesQuotes(qId);
                    }}
                    className="w-full py-2 px-4 bg-sky-50 hover:bg-sky-100 text-[#0196C1] border border-sky-200 text-xs font-bold rounded-xl cursor-pointer flex items-center justify-center gap-1.5 transition-all"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Ver en Estatus de Autorizaciones</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={dismissActivePopup}
                  className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl cursor-pointer transition-all"
                >
                  {popupQueue.length > 1 ? `Entendido (${popupQueue.length - 1} pendiente más)` : 'Entendido'}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Notifications Center Modal / Drawer (PORTALED TO BODY ABOVE HEADER) */}
      {isOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9990] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 text-left border border-slate-200 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-[#0196C1]" />
                <h3 className="text-base font-black text-slate-900">
                  Centro de Notificaciones ({unreadCount} sin leer)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center font-bold cursor-pointer transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="flex justify-between items-center gap-2 text-xs flex-wrap">
              <span className="text-slate-500 font-medium">Historial de alertas y avisos operativos</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    addNotification({
                      title: 'Prueba de Alerta Activa',
                      message: 'Las notificaciones emergentes (pop-up) y el sonido de alerta están funcionando correctamente en este equipo.',
                      type: 'system',
                      targetRole: role
                    });
                  }}
                  className="text-amber-600 hover:underline font-bold flex items-center gap-1 cursor-pointer"
                  title="Verificar sonido y ventana emergente de notificación"
                >
                  <Volume2 className="w-3.5 h-3.5" /> Probar Alerta
                </button>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAll}
                    className="text-[#0196C1] hover:underline font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" /> Marcar todas como leídas
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {notifications.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs italic">
                  No hay notificaciones registradas en este momento.
                </div>
              ) : (
                notifications.map(n => (
                  <div
                    key={n.id}
                    className={`p-3.5 rounded-xl border transition-all flex items-start gap-3 ${
                      n.read ? 'bg-slate-50 border-slate-200 opacity-80' : 'bg-sky-50/70 border-sky-200 shadow-xs'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        n.type === 'quote_authorized'
                          ? 'bg-emerald-100 text-emerald-700'
                          : n.type === 'quote_saved'
                          ? 'bg-sky-100 text-[#0196C1]'
                          : n.type === 'quote_pending'
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {n.type === 'quote_authorized' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      ) : n.type === 'quote_saved' ? (
                        <FileCheck className="w-4 h-4 text-[#0196C1]" />
                      ) : (
                        <FileText className="w-4 h-4" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-slate-800">{n.title}</span>
                        <span className="text-[9px] text-slate-400 shrink-0">{n.timestamp}</span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{n.message}</p>
                      {role === 'admin' && n.type === 'quote_pending' && onGoToAdminAuthorizations && (
                        <button
                          type="button"
                          onClick={() => {
                            handleMarkRead(n.id);
                            setIsOpen(false);
                            onGoToAdminAuthorizations();
                          }}
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 hover:underline cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" /> Ir a autorizar cotización
                        </button>
                      )}
                      {role === 'coordinator' && n.type === 'quote_authorized' && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => handlePopupDownloadPdf(n)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0196C1] hover:bg-[#017fa4] text-white text-[10px] font-bold rounded-lg cursor-pointer"
                          >
                            <Download className="w-3 h-3" /> PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              handleMarkRead(n.id);
                              setIsOpen(false);
                              handlePopupShareWhatsApp(n);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold rounded-lg cursor-pointer"
                          >
                            <MessageSquare className="w-3 h-3" /> WhatsApp Cliente
                          </button>
                        </div>
                      )}
                    </div>

                    {!n.read && (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(n.id)}
                        className="p-1.5 text-[#0196C1] hover:bg-sky-100 rounded-lg cursor-pointer transition-colors shrink-0"
                        title="Marcar como leída"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 text-right">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-5 py-2.5 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-black uppercase rounded-xl cursor-pointer shadow-sm transition-all"
              >
                Cerrar Centro
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
