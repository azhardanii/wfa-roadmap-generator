import React, { useEffect, useRef, useState } from 'react';
import { LogOut, Sparkles, Crown } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { signOut } from '../services/supabase';

function Avatar({ src, name, className = 'w-9 h-9' }) {
  const [broken, setBroken] = useState(false);
  const initial = (name || '?').trim().charAt(0).toUpperCase();
  if (src && !broken) {
    return <img src={src} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} className={`${className} rounded-full object-cover`} />;
  }
  return <span className={`${className} rounded-full bg-leaf-200 text-leaf-700 font-extrabold text-sm flex items-center justify-center`}>{initial}</span>;
}

/** Avatar button in the header: plan, AI credits left, upgrade, sign out. */
export default function AccountMenu() {
  const { user, account, accountError, openUpgrade } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!user) return null;
  const meta = user.user_metadata || {};
  const name = account?.user?.name || meta.full_name || meta.name || user.email;
  const avatar = account?.user?.avatar || meta.avatar_url || meta.picture;
  const isPro = account?.plan === 'pro';
  const credits = account?.credits;
  const pct = credits ? Math.min(100, Math.round((credits.used / Math.max(1, credits.limit)) * 100)) : 0;
  const resetLabel = credits?.resetsAt ? new Date(credits.resetsAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) : '';
  const expiresLabel = account?.planExpiresAt
    ? new Date(account.planExpiresAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
    : '';

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="sm-press-soft relative rounded-full ring-2 ring-transparent hover:ring-marigold-300 transition-shadow"
        title="Akun"
      >
        <Avatar src={avatar} name={name} />
        {isPro && (
          <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-marigold-300 border-2 border-paper-50 flex items-center justify-center">
            <Crown className="w-2.5 h-2.5 text-ink-900" />
          </span>
        )}
      </button>

      {open && (
        <div role="menu" className="absolute right-0 top-full mt-2 z-40 w-72 rounded-2xl bg-paper-50 shadow-[0_18px_40px_-16px_rgba(8,28,21,0.45)] ring-1 ring-ink-900/10 p-3 sm-live-pop">
          <div className="flex items-center gap-2.5">
            <Avatar src={avatar} name={name} className="w-10 h-10" />
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-ink-900 truncate">{name}</p>
              <p className="text-[11px] font-semibold text-ink-500 truncate">{user.email}</p>
            </div>
          </div>

          <div className="mt-3 rounded-2xl bg-paper-100/80 p-3">
            <div className="flex items-center justify-between">
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold ${isPro ? 'bg-marigold-200 text-ink-900' : 'bg-paper-200 text-ink-700'}`}>
                {isPro && <Crown className="w-3 h-3" />} Paket {account?.planLabel || (isPro ? 'Pro' : 'Gratis')}
              </span>
              {isPro && <span className="text-[10px] font-bold text-ink-500">{expiresLabel ? `s/d ${expiresLabel}` : 'Selamanya'}</span>}
            </div>
            {credits ? (
              <>
                <div className="flex items-baseline justify-between mt-2.5">
                  <span className="text-xs font-bold text-ink-700">Kredit AI bulan ini</span>
                  <span className="text-xs font-extrabold text-ink-900">
                    {credits.remaining}/{credits.limit}
                  </span>
                </div>
                <div className="mt-1.5 h-2 rounded-full bg-paper-200 overflow-hidden" aria-hidden="true">
                  <div className={`h-full rounded-full ${credits.remaining === 0 ? 'bg-coral-500' : 'bg-leaf-500'}`} style={{ width: `${100 - pct}%` }} />
                </div>
                {resetLabel && <p className="text-[10px] font-semibold text-ink-500 mt-1.5">Terisi ulang {resetLabel}</p>}
              </>
            ) : (
              <p className="text-[11px] font-semibold text-ink-500 mt-2">{accountError || 'Memuat kredit...'}</p>
            )}
          </div>

          {!isPro && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                openUpgrade();
              }}
              className="sm-press mt-2.5 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-ink-900 text-white text-xs font-extrabold"
            >
              <Sparkles className="w-3.5 h-3.5 text-marigold-300" /> Upgrade ke Pro
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={signOut}
            className="mt-1.5 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full hover:bg-paper-200 text-ink-700 text-xs font-extrabold"
          >
            <LogOut className="w-3.5 h-3.5" /> Keluar
          </button>
        </div>
      )}
    </div>
  );
}
