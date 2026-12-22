import { createClient } from '@supabase/supabase-js';

/* global __ARA_SUPABASE_URL__, __ARA_SUPABASE_PUBLISHABLE_KEY__ */
const builtUrl = typeof __ARA_SUPABASE_URL__ === 'string' ? __ARA_SUPABASE_URL__ : '';
const builtKey = typeof __ARA_SUPABASE_PUBLISHABLE_KEY__ === 'string' ? __ARA_SUPABASE_PUBLISHABLE_KEY__ : '';

export let isAuthConfigured = false;
export let supabase = null;

function connect(url, key) {
  if (!url || !key) return;
  supabase = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' }
  });
  isAuthConfigured = true;
}

let initPromise = null;

export function initSupabase() {
  if (!initPromise) {
    initPromise = (async () => {
      if (builtUrl && builtKey) return connect(builtUrl, builtKey);
      try {
        const res = await fetch('/api/config', { cache: 'no-store' });
        if (!res.ok) return;
        const cfg = await res.json();
        connect(String(cfg?.supabaseUrl || ''), String(cfg?.supabasePublishableKey || ''));
      } catch {
        return;
      }
    })();
  }
  return initPromise;
}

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
