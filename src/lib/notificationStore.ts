/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { playBeepSound, AppNotification, NotificationSoundVariant } from './notificationService';
import { supabase } from './supabase';
import { getDeletedRecordIds } from '../mockData';
export type { AppNotification };

const NOTIF_STORAGE_KEY = 'mvl_app_notifications';
const SHOWN_POPUPS_KEY = 'mvl_shown_notification_popups';

export function getStoredNotifications(): AppNotification[] {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const deletedIds = getDeletedRecordIds();
    return (Array.isArray(parsed) ? parsed : []).filter(n => {
      if (!n) return false;
      if (n.id && deletedIds.has(n.id)) return false;
      if (n.quoteFolNum && (deletedIds.has(n.quoteFolNum) || deletedIds.has('fol_' + n.quoteFolNum))) return false;
      if (n.quoteId && deletedIds.has(n.quoteId)) return false;
      return true;
    });
  } catch {
    return [];
  }
}

export function saveStoredNotifications(notifs: AppNotification[]) {
  try {
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(notifs.slice(0, 120)));
    window.dispatchEvent(new Event('mvl_notifications_updated'));
  } catch {
    // ignore
  }
}

export function getShownPopupKeys(): Set<string> {
  try {
    const raw = localStorage.getItem(SHOWN_POPUPS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

export function markPopupKeyAsShown(key: string) {
  try {
    const set = getShownPopupKeys();
    set.add(key);
    const arr = Array.from(set).slice(-250);
    localStorage.setItem(SHOWN_POPUPS_KEY, JSON.stringify(arr));
  } catch {
    // ignore
  }
}

export function hasPopupKeyBeenShown(key: string): boolean {
  return getShownPopupKeys().has(key);
}

function getSoundVariantForNotification(type: AppNotification['type']): NotificationSoundVariant {
  if (type === 'quote_authorized') return 'authorized';
  if (type === 'quote_pending') return 'pending';
  if (type === 'quote_saved') return 'saved';
  return 'info';
}

export function mergeIncomingNotification(incoming: AppNotification, shouldDispatchPopup = true): boolean {
  const current = getStoredNotifications();
  const exists = current.some(n => n.id === incoming.id);
  if (exists) return false;

  const updated = [incoming, ...current].slice(0, 120);
  saveStoredNotifications(updated);

  if (shouldDispatchPopup && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('mvl_new_notification_popup', { detail: incoming }));
  }
  return true;
}

function mapSupabaseNotificationRow(row: any, existing?: AppNotification): AppNotification {
  return {
    id: row.id,
    title: row.title || 'Notificación',
    message: row.message || '',
    timestamp: row.created_at
      ? new Date(row.created_at).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })
      : new Date().toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }),
    createdAtIso: row.created_at || undefined,
    read: existing ? existing.read || Boolean(row.read) : Boolean(row.read),
    type: (row.type as AppNotification['type']) || 'general',
    quoteFolNum: row.quote_fol_num || undefined,
    quoteId: row.quote_id || undefined,
    clientName: row.client_name || undefined,
    total: row.total !== null && row.total !== undefined ? Number(row.total) : undefined,
    currency: row.currency || undefined,
    createdByUsername: row.created_by_username || undefined,
    createdByName: row.created_by_name || undefined,
    targetRole: (row.target_role as AppNotification['targetRole']) || 'all',
    targetUsername: row.target_username || undefined
  };
}

async function persistNotificationToSupabase(notif: AppNotification): Promise<boolean> {
  const payload: Record<string, any> = {
    id: notif.id,
    title: notif.title,
    message: notif.message,
    type: notif.type || 'general',
    target_role: notif.targetRole || 'all',
    target_username: notif.targetUsername || null,
    created_by_username: notif.createdByUsername || null,
    created_by_name: notif.createdByName || null,
    quote_fol_num: notif.quoteFolNum || null,
    read: Boolean(notif.read),
    created_at: notif.createdAtIso || new Date().toISOString()
  };

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { error } = await supabase
        .from('notifications')
        .upsert(payload, { onConflict: 'id' });
      if (!error) return true;
      if (error.message && (error.message.includes('target_username') || error.message.includes('created_by_username') || error.message.includes('created_by_name'))) {
        delete payload.target_username;
        delete payload.created_by_username;
        delete payload.created_by_name;
        const retryRes = await supabase.from('notifications').upsert(payload, { onConflict: 'id' });
        if (!retryRes.error) return true;
      }
      console.warn(`[notifications] Supabase upsert attempt ${attempt + 1} failed:`, error.code, error.message);
    } catch (err) {
      console.warn(`[notifications] Supabase upsert attempt ${attempt + 1} exception:`, err);
    }
    if (attempt === 0) {
      await new Promise(resolve => setTimeout(resolve, 400));
    }
  }
  return false;
}

let liveBroadcastChannel: ReturnType<typeof supabase.channel> | null = null;
let liveBroadcastSubscribed = false;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
const liveBroadcastListeners = new Set<(notif: AppNotification) => void>();
const liveQuoteSyncListeners = new Set<(payload: any) => void>();
const pendingBroadcastQueue: Array<{ event: 'notification' | 'quote_sync'; payload: any }> = [];

let localTabChannel: BroadcastChannel | null = null;
function ensureLocalTabBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (localTabChannel) return localTabChannel;
  try {
    localTabChannel = new BroadcastChannel('mvl_instant_notifications_v1');
    localTabChannel.onmessage = (evt: MessageEvent) => {
      const data = evt?.data;
      if (!data || typeof data !== 'object') return;
      if (data.kind === 'notification' && data.payload?.id) {
        const notif = data.payload as AppNotification;
        mergeIncomingNotification(notif, false);
        liveBroadcastListeners.forEach(cb => {
          try {
            cb(notif);
          } catch {
            // ignore
          }
        });
      } else if (data.kind === 'quote_sync') {
        liveQuoteSyncListeners.forEach(cb => {
          try {
            cb(data.payload);
          } catch {
            // ignore
          }
        });
      }
    };
  } catch {
    localTabChannel = null;
  }
  return localTabChannel;
}

function flushPendingBroadcasts() {
  if (!liveBroadcastChannel || !liveBroadcastSubscribed) return;
  while (pendingBroadcastQueue.length > 0) {
    const next = pendingBroadcastQueue.shift();
    if (!next) continue;
    liveBroadcastChannel
      .send({
        type: 'broadcast',
        event: next.event,
        payload: next.payload
      })
      .catch(() => {});
  }
}

function scheduleChannelReconnect() {
  if (reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (liveBroadcastChannel) {
      try {
        supabase.removeChannel(liveBroadcastChannel);
      } catch {
        // ignore
      }
      liveBroadcastChannel = null;
      liveBroadcastSubscribed = false;
    }
    ensurePersistentBroadcastChannel();
  }, 2500);
}

function ensurePersistentBroadcastChannel() {
  ensureLocalTabBroadcastChannel();
  if (liveBroadcastChannel) return liveBroadcastChannel;
  try {
    liveBroadcastChannel = supabase
      .channel('mvl_live_notifications_v2', {
        config: { broadcast: { self: false } }
      })
      .on('broadcast', { event: 'notification' }, ({ payload }) => {
        if (payload && payload.id) {
          const notif = payload as AppNotification;
          mergeIncomingNotification(notif, false);
          liveBroadcastListeners.forEach(cb => {
            try {
              cb(notif);
            } catch {
              // ignore
            }
          });
        }
      })
      .on('broadcast', { event: 'quote_sync' }, ({ payload }) => {
        liveQuoteSyncListeners.forEach(cb => {
          try {
            cb(payload);
          } catch {
            // ignore
          }
        });
      })
      .subscribe((status) => {
        liveBroadcastSubscribed = status === 'SUBSCRIBED';
        if (liveBroadcastSubscribed) {
          flushPendingBroadcasts();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          scheduleChannelReconnect();
        }
      });
  } catch {
    liveBroadcastChannel = null;
    scheduleChannelReconnect();
  }
  return liveBroadcastChannel;
}

async function sendWithTimeout(channel: ReturnType<typeof supabase.channel>, payload: any, timeoutMs = 1500) {
  try {
    await Promise.race([
      channel.send(payload),
      new Promise<void>(resolve => setTimeout(resolve, timeoutMs))
    ]);
  } catch {
    // Ignore broadcast transport timeout/errors
  }
}

async function broadcastLiveNotification(notif: AppNotification) {
  try {
    const tabCh = ensureLocalTabBroadcastChannel();
    tabCh?.postMessage({ kind: 'notification', payload: notif });
  } catch {
    // ignore
  }
  try {
    const channel = ensurePersistentBroadcastChannel();
    if (!channel) return;
    if (liveBroadcastSubscribed) {
      await sendWithTimeout(channel, {
        type: 'broadcast',
        event: 'notification',
        payload: notif
      });
    } else {
      pendingBroadcastQueue.push({ event: 'notification', payload: notif });
    }
  } catch {
    // Ignore broadcast transport issues
  }
}

export async function broadcastQuoteSyncEvent(quotePayload: any) {
  try {
    const tabCh = ensureLocalTabBroadcastChannel();
    tabCh?.postMessage({ kind: 'quote_sync', payload: quotePayload });
  } catch {
    // ignore
  }
  try {
    const channel = ensurePersistentBroadcastChannel();
    if (!channel) return;
    if (liveBroadcastSubscribed) {
      await sendWithTimeout(channel, {
        type: 'broadcast',
        event: 'quote_sync',
        payload: quotePayload
      });
    } else {
      pendingBroadcastQueue.push({ event: 'quote_sync', payload: quotePayload });
    }
  } catch {
    // ignore
  }
}

export function subscribeToQuoteSyncEvents(onQuoteSync: (payload: any) => void): () => void {
  ensurePersistentBroadcastChannel();
  liveQuoteSyncListeners.add(onQuoteSync);
  return () => {
    liveQuoteSyncListeners.delete(onQuoteSync);
  };
}

function buildAndStoreNotification(
  notif: Omit<AppNotification, 'id' | 'timestamp' | 'read'>,
  options?: { playSound?: boolean; showLocalPopup?: boolean }
): AppNotification {
  const now = new Date();
  const newNotif: AppNotification = {
    ...notif,
    id: 'notif_' + now.getTime() + '_' + Math.random().toString(36).slice(2, 7),
    timestamp: now.toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }),
    createdAtIso: now.toISOString(),
    read: false
  };

  const current = getStoredNotifications();
  const updated = [newNotif, ...current].slice(0, 120);
  saveStoredNotifications(updated);

  if (options?.playSound !== false) {
    playBeepSound(getSoundVariantForNotification(newNotif.type));
  }

  if (options?.showLocalPopup !== false && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('mvl_new_notification_popup', { detail: newNotif }));
  }

  return newNotif;
}

export function addNotification(
  notif: Omit<AppNotification, 'id' | 'timestamp' | 'read'>,
  options?: { playSound?: boolean; showLocalPopup?: boolean }
) {
  const newNotif = buildAndStoreNotification(notif, options);

  // Sync to Supabase & live Realtime Broadcast for cross-device / cross-browser delivery
  persistNotificationToSupabase(newNotif).catch(() => {});
  broadcastLiveNotification(newNotif).catch(() => {});

  return newNotif;
}

export async function addNotificationAsync(
  notif: Omit<AppNotification, 'id' | 'timestamp' | 'read'>,
  options?: { playSound?: boolean; showLocalPopup?: boolean }
): Promise<{ notification: AppNotification; cloudSaved: boolean }> {
  const newNotif = buildAndStoreNotification(notif, options);
  // Fire live broadcast concurrently without blocking form submission/popups on websocket timeout
  broadcastLiveNotification(newNotif).catch(() => {});
  const cloudSaved = await persistNotificationToSupabase(newNotif);
  return { notification: newNotif, cloudSaved };
}

export async function fetchNotificationsFromSupabase(): Promise<AppNotification[]> {
  const local = getStoredNotifications();
  try {
    const primaryRes = await supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(80);

    if (primaryRes.error || !Array.isArray(primaryRes.data)) {
      return local;
    }

    const rows = primaryRes.data;
    const map = new Map<string, AppNotification>();
    local.forEach(n => map.set(n.id, n));
    rows.forEach((row: any) => {
      const existing = map.get(row.id);
      const mapped = mapSupabaseNotificationRow(row, existing);
      map.set(mapped.id, mapped);
    });

    const merged = Array.from(map.values()).sort((a, b) => {
      const tA = a.createdAtIso ? new Date(a.createdAtIso).getTime() : 0;
      const tB = b.createdAtIso ? new Date(b.createdAtIso).getTime() : 0;
      return tB - tA;
    });

    const prevSig = local.map(n => `${n.id}:${n.read}`).join('|');
    const nextSig = merged.map(n => `${n.id}:${n.read}`).join('|');
    if (prevSig !== nextSig) {
      saveStoredNotifications(merged);
    }
    return merged;
  } catch {
    return local;
  }
}

export function subscribeToLiveNotifications(
  onIncoming: (notif: AppNotification) => void
): () => void {
  const cleanups: Array<() => void> = [];

  // 1. Persistent Supabase Realtime Broadcast + native cross-tab BroadcastChannel
  ensurePersistentBroadcastChannel();
  liveBroadcastListeners.add(onIncoming);
  cleanups.push(() => {
    liveBroadcastListeners.delete(onIncoming);
  });

  // 2. Supabase Postgres Changes on `notifications` table (INSERT + UPDATE)
  try {
    const dbChannel = supabase
      .channel(`mvl_notifications_db_live_${Date.now()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, (payload: any) => {
        const row = payload?.new;
        if (!row || !row.id) return;
        const notif = mapSupabaseNotificationRow(row);
        const added = mergeIncomingNotification(notif, false);
        if (added) {
          onIncoming(notif);
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'notifications' }, () => {
        fetchNotificationsFromSupabase().catch(() => {});
      })
      .subscribe();
    cleanups.push(() => {
      supabase.removeChannel(dbChannel);
    });
  } catch {
    // ignore
  }

  // 3. Cross-tab localStorage listener (same browser, different tabs)
  const onStorage = (e: StorageEvent) => {
    if (e.key === NOTIF_STORAGE_KEY && e.newValue) {
      try {
        const parsed = JSON.parse(e.newValue) as AppNotification[];
        if (Array.isArray(parsed) && parsed.length > 0 && !parsed[0].read) {
          window.dispatchEvent(new Event('mvl_notifications_updated'));
          onIncoming(parsed[0]);
        }
      } catch {
        // ignore
      }
    }
  };
  window.addEventListener('storage', onStorage);
  cleanups.push(() => window.removeEventListener('storage', onStorage));

  return () => {
    cleanups.forEach(fn => {
      try {
        fn();
      } catch {
        // ignore
      }
    });
  };
}

export function markNotificationAsRead(id: string) {
  const current = getStoredNotifications();
  const updated = current.map(n => (n.id === id ? { ...n, read: true } : n));
  saveStoredNotifications(updated);
  try {
    Promise.resolve(supabase.from('notifications').update({ read: true }).eq('id', id)).catch(() => {});
  } catch {
    // ignore
  }
}

export function markAllNotificationsAsRead(role?: string) {
  const current = getStoredNotifications();
  const targetIds: string[] = [];
  const updated = current.map(n => {
    if (!role || n.targetRole === role || n.targetRole === 'all') {
      if (!n.read) targetIds.push(n.id);
      return { ...n, read: true };
    }
    return n;
  });
  saveStoredNotifications(updated);
  if (targetIds.length > 0) {
    try {
      Promise.resolve(supabase.from('notifications').update({ read: true }).in('id', targetIds)).catch(() => {});
    } catch {
      // ignore
    }
  }
}
