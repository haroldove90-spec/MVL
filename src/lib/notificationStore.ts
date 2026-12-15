/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { playBeepSound, AppNotification, NotificationSoundVariant } from './notificationService';
import { supabase } from './supabase';
export type { AppNotification };

const NOTIF_STORAGE_KEY = 'mvl_app_notifications';
const SHOWN_POPUPS_KEY = 'mvl_shown_notification_popups';

export function getStoredNotifications(): AppNotification[] {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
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

async function persistNotificationToSupabase(notif: AppNotification) {
  try {
    await supabase.from('app_notifications').upsert(
      {
        id: notif.id,
        title: notif.title,
        message: notif.message,
        type: notif.type,
        read: notif.read,
        quote_fol_num: notif.quoteFolNum || null,
        quote_id: notif.quoteId || null,
        client_name: notif.clientName || null,
        total: typeof notif.total === 'number' ? notif.total : null,
        currency: notif.currency || null,
        created_by_username: notif.createdByUsername || null,
        created_by_name: notif.createdByName || null,
        target_role: notif.targetRole || 'all',
        target_username: notif.targetUsername || null,
        created_at: notif.createdAtIso || new Date().toISOString()
      },
      { onConflict: 'id' }
    );
  } catch {
    // Table may not exist yet; broadcast + quote polling still deliver in real time
  }
}

let liveBroadcastChannel: ReturnType<typeof supabase.channel> | null = null;
let liveBroadcastSubscribed = false;
const liveBroadcastListeners = new Set<(notif: AppNotification) => void>();

function ensurePersistentBroadcastChannel() {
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
      .subscribe((status) => {
        liveBroadcastSubscribed = status === 'SUBSCRIBED';
      });
  } catch {
    liveBroadcastChannel = null;
  }
  return liveBroadcastChannel;
}

async function broadcastLiveNotification(notif: AppNotification) {
  try {
    const channel = ensurePersistentBroadcastChannel();
    if (!channel) return;
    if (liveBroadcastSubscribed) {
      await channel.send({
        type: 'broadcast',
        event: 'notification',
        payload: notif
      });
    } else {
      window.setTimeout(() => {
        channel
          .send({
            type: 'broadcast',
            event: 'notification',
            payload: notif
          })
          .catch(() => {});
      }, 600);
    }
  } catch {
    // Ignore broadcast transport issues
  }
}

export function addNotification(
  notif: Omit<AppNotification, 'id' | 'timestamp' | 'read'>,
  options?: { playSound?: boolean; showLocalPopup?: boolean }
) {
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

  // Sync to Supabase & live Realtime Broadcast for cross-device / cross-browser delivery
  persistNotificationToSupabase(newNotif).catch(() => {});
  broadcastLiveNotification(newNotif).catch(() => {});

  return newNotif;
}

export async function fetchNotificationsFromSupabase(): Promise<AppNotification[]> {
  const local = getStoredNotifications();
  try {
    const { data, error } = await supabase
      .from('app_notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(80);

    if (error || !data) return local;

    const map = new Map<string, AppNotification>();
    local.forEach(n => map.set(n.id, n));
    data.forEach((row: any) => {
      const existing = map.get(row.id);
      const mapped: AppNotification = {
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
      map.set(mapped.id, mapped);
    });

    const merged = Array.from(map.values()).sort((a, b) => {
      const tA = a.createdAtIso ? new Date(a.createdAtIso).getTime() : 0;
      const tB = b.createdAtIso ? new Date(b.createdAtIso).getTime() : 0;
      return tB - tA;
    });

    saveStoredNotifications(merged);
    return merged;
  } catch {
    return local;
  }
}

export function subscribeToLiveNotifications(
  onIncoming: (notif: AppNotification) => void
): () => void {
  const cleanups: Array<() => void> = [];

  // 1. Persistent Supabase Realtime Broadcast (works immediately across devices even without extra SQL)
  ensurePersistentBroadcastChannel();
  liveBroadcastListeners.add(onIncoming);
  cleanups.push(() => {
    liveBroadcastListeners.delete(onIncoming);
  });

  // 2. Supabase Postgres Changes on app_notifications table (if created)
  try {
    const dbChannel = supabase
      .channel('mvl_app_notifications_db')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'app_notifications' }, (payload: any) => {
        const row = payload?.new;
        if (!row || !row.id) return;
        const notif: AppNotification = {
          id: row.id,
          title: row.title || 'Notificación',
          message: row.message || '',
          timestamp: row.created_at
            ? new Date(row.created_at).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })
            : new Date().toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }),
          createdAtIso: row.created_at || undefined,
          read: Boolean(row.read),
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
        const added = mergeIncomingNotification(notif, false);
        if (added) {
          onIncoming(notif);
        }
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
    Promise.resolve(supabase.from('app_notifications').update({ read: true }).eq('id', id)).catch(() => {});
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
      Promise.resolve(supabase.from('app_notifications').update({ read: true }).in('id', targetIds)).catch(() => {});
    } catch {
      // ignore
    }
  }
}
