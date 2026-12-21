/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  createdAtIso?: string;
  read: boolean;
  type: 'quote_pending' | 'quote_authorized' | 'quote_saved' | 'system' | 'general';
  quoteFolNum?: string;
  quoteId?: string;
  clientName?: string;
  total?: number;
  currency?: string;
  createdByUsername?: string;
  createdByName?: string;
  targetRole?: 'admin' | 'coordinator' | 'accounting' | 'technician' | 'client' | 'all';
  targetUsername?: string;
}

export type NotificationSoundVariant = 'pending' | 'authorized' | 'saved' | 'info';

let sharedAudioCtx: AudioContext | null = null;
let audioUnlockAttached = false;

function getAudioContext(): AudioContext | null {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function unlockNotificationAudio() {
  if (typeof window === 'undefined' || audioUnlockAttached) return;
  audioUnlockAttached = true;

  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

function scheduleTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  volume: number,
  wave: OscillatorType = 'sine'
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const start = ctx.currentTime + startOffset;
  const end = start + duration;

  osc.type = wave;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(end + 0.02);
}

export function playBeepSound(variant: NotificationSoundVariant = 'info') {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const trigger = () => {
      if (variant === 'authorized') {
        // Bright celebratory 3-note ascending chime
        scheduleTone(ctx, 880, 0, 0.18, 0.22, 'triangle');
        scheduleTone(ctx, 1108.73, 0.14, 0.2, 0.24, 'triangle');
        scheduleTone(ctx, 1318.51, 0.28, 0.35, 0.25, 'sine');
      } else if (variant === 'pending') {
        // Distinct 2-pulse attention alert for Admin authorization
        scheduleTone(ctx, 880, 0, 0.16, 0.25, 'sine');
        scheduleTone(ctx, 1174.66, 0.18, 0.28, 0.25, 'sine');
      } else if (variant === 'saved') {
        // Clean 2-note confirmation chime for Sales save
        scheduleTone(ctx, 783.99, 0, 0.15, 0.2, 'sine');
        scheduleTone(ctx, 1046.5, 0.14, 0.26, 0.22, 'sine');
      } else {
        scheduleTone(ctx, 880, 0, 0.25, 0.2, 'sine');
      }
    };

    if (ctx.state === 'suspended') {
      ctx.resume().then(trigger).catch(() => {});
    } else {
      trigger();
    }
  } catch {
    // Ignore if browser blocks audio before first gesture
  }
}
