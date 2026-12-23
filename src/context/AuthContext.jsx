import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { supabase, getAccessToken } from '../services/supabase';
import { submitStoredReferral } from '../services/accountApi';
import { ACCOUNT_EVENT, QUOTA_EVENT } from '../services/aiClient';
import UpgradeDialog from '../components/UpgradeDialog';
import { applyPalette } from '../services/palette';

const AuthContext = createContext(null);
const ADMIN_REFRESH_MS = 60000;

/**
 * Holds the Google session (Supabase) and the account summary from /api/me:
 * credit balance and AI action costs. Also shows the top-up dialog
 * whenever an AI call is refused for lack of credits.
 */
export function AuthProvider({ children }) {
  // undefined = still checking, null = signed out
  const [session, setSession] = useState(undefined);
  const [account, setAccount] = useState(null);
  const [accountError, setAccountError] = useState('');
  const [quota, setQuota] = useState(null);
  const lastRefresh = useRef(0);

  useEffect(() => {
    if (!supabase) {
      setSession(null);
      return undefined;
    }
    let alive = true;
    supabase.auth.getSession().then(({ data }) => alive && setSession(data.session || null));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next || null));
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const refreshAccount = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) return;
    try {
      const res = await fetch('/api/me', { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setAccount(data);
      setAccountError('');
      lastRefresh.current = Date.now();
      submitStoredReferral();
    } catch (err) {
      setAccountError(err?.message || 'Gagal memuat akun.');
    }
  }, []);

  const userId = session?.user?.id;
  useEffect(() => {
    if (userId) refreshAccount();
    else setAccount(null);
  }, [userId, refreshAccount]);

  // The ecosystem theme saved on the account (WFA Core) wins over the cookie.
  const palette = account?.ecosystem?.palette;
  useEffect(() => {
    if (palette) applyPalette(palette);
  }, [palette]);

  const isAdmin = account?.user?.role === 'admin';
  useEffect(() => {
    if (!isAdmin) return undefined;
    const tick = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastRefresh.current > ADMIN_REFRESH_MS) refreshAccount();
    };
    const timer = setInterval(tick, ADMIN_REFRESH_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [isAdmin, refreshAccount]);

  // Credits reported by every AI response keep the header up to date without refetching.
  useEffect(() => {
    const onAccount = (e) => {
      const { credits } = e.detail || {};
      setAccount((prev) => (prev && credits ? { ...prev, credits: { ...prev.credits, ...credits } } : prev));
    };
    const onQuota = (e) => setQuota(e.detail || {});
    window.addEventListener(ACCOUNT_EVENT, onAccount);
    window.addEventListener(QUOTA_EVENT, onQuota);
    return () => {
      window.removeEventListener(ACCOUNT_EVENT, onAccount);
      window.removeEventListener(QUOTA_EVENT, onQuota);
    };
  }, []);

  const value = { session, user: session?.user || null, account, accountError, refreshAccount, openUpgrade: () => setQuota({}) };

  return (
    <AuthContext.Provider value={value}>
      {children}
      {quota && (
        <UpgradeDialog
          detail={quota}
          account={account}
          onClose={() => setQuota(null)}
          onRefresh={async () => {
            await refreshAccount();
          }}
        />
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext) || { session: null, user: null, account: null, accountError: '', refreshAccount: () => {}, openUpgrade: () => {} };
}
