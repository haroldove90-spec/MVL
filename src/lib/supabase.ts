import { createClient } from '@supabase/supabase-js';

const ACTIVE_PROJECT_URL = 'https://vquibpskgoxtzaiphkac.supabase.co';
const ACTIVE_PROJECT_KEY = 'sb_publishable_8NO9fH24aAoYEEcFrfPpBA_jJ171yhf';

function sanitizeSupabaseUrl(url?: string): string {
  let cleaned = (url || '').trim();
  if (!cleaned || cleaned.includes('ublmbkaqfrlmhvzvlndo')) return ACTIVE_PROJECT_URL;

  // If user pasted dashboard project URL (e.g. https://supabase.com/dashboard/project/vquibpskgoxtzaiphkac)
  const projectMatch = cleaned.match(/project\/([a-z0-9]+)/i);
  if (projectMatch && projectMatch[1]) {
    return `https://${projectMatch[1]}.supabase.co`;
  }

  // Remove trailing /rest/v1 or /rest/v1/ suffix if mistakenly added
  cleaned = cleaned.replace(/\/rest\/v1\/?$/i, '');
  // Remove any trailing slashes
  cleaned = cleaned.replace(/\/+$/, '');

  return cleaned || ACTIVE_PROJECT_URL;
}

const rawUrl = (import.meta as any).env?.VITE_SUPABASE_URL;
const rawKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY;

export const SUPABASE_URL = sanitizeSupabaseUrl(rawUrl);
const isReplacedKey =
  typeof rawKey === 'string' &&
  (rawKey.includes('sb_publishable_twC5eRij7X4vyV8') || rawKey.includes('dnF1aWJwc2tnb3h0emFpcGhrYWM'));
const SUPABASE_ANON_KEY = (!isReplacedKey && (rawKey || '').trim()) || ACTIVE_PROJECT_KEY;

export const FACEBOOK_LOGO_URL = `${SUPABASE_URL}/storage/v1/object/public/face/logoface.png`;
export const FACEBOOK_LOGO_FALLBACK_URL = 'https://ublmbkaqfrlmhvzvlndo.supabase.co/storage/v1/object/public/face/facebook.png';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);


