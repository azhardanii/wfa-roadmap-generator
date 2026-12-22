// Browser Supabase client (publishable key only). Values come from vite.config.js `define`.
import { createClient } from '@supabase/supabase-js';

/* global __ARA_SUPABASE_URL__, __ARA_SUPABASE_PUBLISHABLE_KEY__, __ARA_UPGRADE_URL__ */
const url = typeof __ARA_SUPABASE_URL__ === 'string' ? __ARA_SUPABASE_URL__ : '';
const key = typeof __ARA_SUPABASE_PUBLISHABLE_KEY__ === 'string' ? __ARA_SUPABASE_PUBLISHABLE_KEY__ : '';

export const UPGRADE_URL = typeof __ARA_UPGRADE_URL__ === 'string' ? __ARA_UPGRADE_URL__ : '';
export const isAuthConfigured = Boolean(url && key);

export const supabase = isAuthConfigured
  ? createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' }
    })
  : null;

export async function getAccessToken() {
  if (!supabase) return '';
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token || '';
}

export function signInWithGoogle() {
  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin, queryParams: { prompt: 'select_account' } }
  });
}

export async function signOut() {
  await supabase?.auth.signOut();
  // Reset in-memory state (open IndexedDB, caches) for the next account.
  window.location.replace('/');
}
