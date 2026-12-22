import React, { useEffect, useRef, useState } from 'react';
import { LogOut, BatteryCharging, BatteryLow, Cloud, CloudOff, Loader2, AlertTriangle, Settings, ShieldCheck, Handshake } from 'lucide-react';
import { openPage } from '../services/accountApi';
import { useAuth } from '../context/AuthContext';
import { signOut } from '../services/supabase';
import { onSyncStatus } from '../services/cloudSync';

export function Avatar({ src, name, className = 'w-9 h-9' }) {
  const [broken, setBroken] = useState(false);
  const initial = (name || '?').trim().charAt(0).toUpperCase();
  if (src && !broken) {
    return <img src={src} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} className={`${className} rounded-full object-cover`} />;
  }
  return <span className={`${className} rounded-full bg-leaf-200 text-leaf-700 font-extrabold text-sm flex items-center justify-center`}>{initial}</span>;
}

function useSyncStatus() {
  const [s, setS] = useState({ state: 'idle', pending: 0 });
  useEffect(() => onSyncStatus(setS), []);
  return s;
}

const SYNC_UI = {
  saving: { icon: Loader2, spin: true, label: 'Menyimpan ke cloud...', tone: 'text-ink-500' },
  synced: { icon: Cloud, label: 'Semua tersimpan di cloud', tone: 'text-leaf-700' },
  offline: { icon: CloudOff, label: 'Offline: perubahan disimpan saat online lagi', tone: 'text-marigold-700' },
  error: { icon: AlertTriangle, label: 'Gagal menyimpan, mencoba lagi...', tone: 'text-coral-600' },
  idle: { icon: Cloud, label: 'Tersinkron', tone: 'text-ink-500' }
};

/** Avatar button in the header: credit balance, top up, cloud save status, sign out. */
export default function AccountMenu() {
  const { user, account, accountError, openUpgrade } = useAuth();
  const sync = useSyncStatus();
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
  const balance = account?.credits?.balance;
  const shown = typeof balance === 'number' ? balance.toLocaleString('id-ID') : balance;
  const low = typeof balance === 'number' && balance < (account?.credits?.lowBalance ?? 5);
  const syncUi = SYNC_UI[sync.state] || SYNC_UI.idle;
  const SyncIcon = syncUi.icon;
  const showDot = sync.state === 'offline' || sync.state === 'error';
  const alerts = account?.user?.role === 'admin' ? account?.adminAlerts : null;
  const alertCount = alerts ? (alerts.affiliates || 0) + (alerts.withdrawals || 0) : 0;

  return (
    <div className="relative flex items-center gap-1.5" ref={ref}>
      {typeof balance === 'number' && (
        <button
          type="button"
          onClick={openUpgrade}
          className={`sm-press-soft relative inline-flex items-center gap-1 h-9 px-2.5 sm:px-3 rounded-full text-xs font-extrabold text-ink-900 ${low ? 'bg-coral-100 hover:bg-coral-200 ring-1 ring-coral-300' : 'bg-marigold-100 hover:bg-marigold-200'}`}
          title={low ? `Energy tinggal ${shown}. Fitur tanpa AI tetap bisa dipakai. Klik untuk isi ulang.` : 'Energy Kamu. Klik untuk isi ulang.'}
          aria-label={low ? `Energy tinggal ${shown}, hampir habis. Isi ulang` : `Energy Kamu ${shown}. Isi ulang`}
        >
          {low ? <BatteryLow className="w-4 h-4 text-coral-600" aria-hidden="true" /> : <BatteryCharging className="w-4 h-4 text-marigold-700" aria-hidden="true" />}
          {shown}
          {low && <span className="hidden md:inline font-bold text-coral-600">· hampir habis</span>}
          {low && <span className="sm-nudge md:hidden absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-coral-500 border-2 border-paper-50" aria-hidden="true" />}
        </button>
      )}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="sm-press-soft relative rounded-full ring-2 ring-transparent hover:ring-marigold-300 transition-shadow"
        title={`Akun · ${syncUi.label}`}
        aria-label={alertCount ? `Menu akun, ${alertCount} hal admin perlu ditindak` : 'Menu akun'}
      >
        <Avatar src={avatar} name={name} />
        {alertCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-coral-600 border-2 border-paper-50 text-[10px] leading-[14px] font-extrabold text-white text-center" aria-hidden="true">
            {alertCount > 9 ? '9+' : alertCount}
          </span>
        )}
        {showDot &&<span className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-paper-50 ${sync.state === 'error' ? 'bg-coral-500' : 'bg-marigold-400'}`} />}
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
              <span className="text-xs font-bold text-ink-700">Energy Kamu</span>
              <span className="inline-flex items-center gap-1 text-sm font-extrabold text-ink-900">
                <BatteryCharging className="w-4 h-4 text-marigold-700" aria-hidden="true" />
                {typeof balance === 'number' ? shown : '–'}
              </span>
            </div>
            {typeof balance !== 'number' && <p className="text-[11px] font-semibold text-ink-500 mt-1.5">{accountError || 'Memuat Energy...'}</p>}
            {low && <p className="text-[11px] font-bold text-coral-600 mt-1.5">Energy hampir habis. Bantuan AI butuh Energy, fitur lainnya tetap bisa dipakai.</p>}
            <p className="text-[10px] font-semibold text-ink-500 mt-1.5">Ara gratis selamanya. Energy hanya terpakai saat kamu memakai bantuan AI.</p>
          </div>

          <p className={`mt-2.5 flex items-center gap-1.5 text-[11px] font-bold ${syncUi.tone}`}>
            <SyncIcon className={`w-3.5 h-3.5 ${syncUi.spin ? 'animate-spin' : ''}`} />
            {syncUi.label}
            {sync.pending > 0 && sync.state !== 'synced' ? ` (${sync.pending})` : ''}
          </p>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              openUpgrade();
            }}
            className="sm-press mt-2.5 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-ink-900 text-white text-xs font-extrabold"
          >
            <BatteryCharging className="w-4 h-4 text-marigold-300" aria-hidden="true" /> Isi ulang Energy
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              openPage('settings');
            }}
            className="mt-1.5 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full hover:bg-paper-200 text-ink-700 text-xs font-extrabold"
          >
            <Settings className="w-3.5 h-3.5" aria-hidden="true" /> Pengaturan akun
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              openPage('affiliate');
            }}
            className="mt-1.5 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full hover:bg-paper-200 text-ink-700 text-xs font-extrabold"
          >
            <Handshake className="w-3.5 h-3.5" aria-hidden="true" /> Afiliasi
          </button>
          {account?.user?.role === 'admin' && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                openPage('admin');
              }}
              className="mt-1.5 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full hover:bg-paper-200 text-ink-700 text-xs font-extrabold"
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" /> Halaman admin
              {alertCount > 0 && <span className="rounded-full bg-coral-600 px-1.5 text-[10px] font-extrabold text-white">{alertCount}</span>}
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
