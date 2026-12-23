import { createClient } from '@supabase/supabase-js';
import { loadRuntimeConfig } from './runtimeConfig';

const builtUrl = typeof __ARA_SUPABASE_URL__ === 'string' ? __ARA_SUPABASE_URL__ : '';
const builtKey = typeof __ARA_SUPABASE_PUBLISHABLE_KEY__ === 'string' ? __ARA_SUPABASE_PUBLISHABLE_KEY__ : '';

export let isAuthConfigured = false;
export let supabase = null;

export const E2E_SESSION = {
  access_token: 'e2e-token',
  user: { id: 'e2e-user', email: 'tester@ara.test', user_metadata: { full_name: 'Penguji Ara' } }
};

function connectE2E() {
  supabase = {
    auth: {
      getSession: async () => ({ data: { session: E2E_SESSION } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => {}
    }
  };
  isAuthConfigured = true;
}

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
      if (__ARA_E2E__) return connectE2E();
      if (builtUrl && builtKey) return connect(builtUrl, builtKey);
      const cfg = await loadRuntimeConfig();
      connect(String(cfg?.supabaseUrl || ''), String(cfg?.supabasePublishableKey || ''));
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
  window.location.replace('/');
}
