import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BatteryCharging, Check, Loader2, Trash2, UserRound, AlertTriangle, RefreshCw, X, TicketPercent } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Avatar } from './AccountMenu';
import { getMyLedger, saveAiContext, deleteMyAccount, describeLedger, formatDateTime, claimVoucher } from '../services/accountApi';
import { deleteLocalDatabase } from '../services/db';
import { signOut } from '../services/supabase';
import { DELETE_ACCOUNT_PHRASE, AI_CONTEXT_MAX } from '../../server/accountRules.js';

const STARTERS = [
  { label: 'Kesibukan', text: 'Kesibukanku sehari-hari: ' },
  { label: 'Waktu luang', text: 'Waktu luangku biasanya: ' },
  { label: 'Kondisi saat ini', text: 'Kondisiku sekarang: ' },
  { label: 'Cara dibimbing', text: 'Aku paling cocok dibimbing dengan cara: ' }
];

export function EnergyHistory({ load, showActor = false, refreshKey = 0 }) {
  const [state, setState] = useState({ loading: true, error: '', entries: [] });

  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: '' }));
    load()
      .then(({ entries }) => alive && setState({ loading: false, error: '', entries }))
      .catch((err) => alive && setState({ loading: false, error: err.message, entries: [] }));
    return () => {
      alive = false;
    };
  }, [load, refreshKey]);

  if (state.loading) {
    return (
      <p className="flex items-center gap-2 py-6 justify-center text-xs font-bold text-ink-500">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Memuat riwayat...
      </p>
    );
  }
  if (state.error) return <p className="py-4 text-xs font-bold text-coral-600">{state.error}</p>;
  if (!state.entries.length) return <p className="py-6 text-center text-xs font-semibold text-ink-500">Belum ada riwayat Energy.</p>;

  return (
    <ul className="divide-y divide-ink-900/[0.07]">
      {state.entries.map((e) => (
        <li key={e.id} className="flex items-start justify-between gap-3 py-2.5">
          <div className="min-w-0">
            <p className="text-[13px] font-extrabold text-ink-900">{describeLedger(e)}</p>
            {e.note && <p className="text-xs font-semibold text-ink-600 mt-0.5 break-words">"{e.note}"</p>}
            <p className="text-[11px] font-semibold text-ink-500 mt-0.5">
              {formatDateTime(e.createdAt)}
              {showActor && e.by ? ` · oleh ${e.by}` : ''}
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className={`text-sm font-extrabold ${e.delta > 0 ? 'text-leaf-700' : 'text-ink-700'}`}>
              {e.delta > 0 ? '+' : ''}
              {e.delta.toLocaleString('id-ID')}
            </p>
            <p className="text-[10px] font-semibold text-ink-500">sisa {e.balanceAfter.toLocaleString('id-ID')}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function DeleteAccountDialog({ userId, onClose }) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  const matches = typed.trim().toUpperCase() === DELETE_ACCOUNT_PHRASE;

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && !busy && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const submit = async (e) => {
    e.preventDefault();
    if (!matches || busy) return;
    setBusy(true);
    setError('');
    try {
      await deleteMyAccount(DELETE_ACCOUNT_PHRASE);
      await deleteLocalDatabase(userId);
      await signOut();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="delete-account-title">
      <button type="button" className="absolute inset-0 bg-ink-900/55 backdrop-blur-[2px]" aria-label="Tutup" onClick={() => !busy && onClose()} />
      <form onSubmit={submit} className="relative w-full max-w-md rounded-[28px] bg-paper-50 border-2 border-ink-900 shadow-pop p-6 sm-live-pop">
        <button type="button" onClick={onClose} disabled={busy} className="absolute right-3 top-3 p-1.5 rounded-full hover:bg-paper-200 text-ink-500" aria-label="Tutup">
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
        <span className="w-12 h-12 rounded-2xl bg-coral-100 text-coral-600 border-2 border-ink-900 flex items-center justify-center">
          <Trash2 className="w-6 h-6" aria-hidden="true" />
        </span>
        <h2 id="delete-account-title" className="font-display text-xl font-extrabold text-ink-900 mt-4">
          Hapus akunmu?
        </h2>
        <p className="text-sm font-semibold text-ink-600 mt-1.5 leading-relaxed">
          Semua ini akan hilang permanen dan tidak bisa dikembalikan:
        </p>
        <ul className="mt-2 grid gap-1 text-[13px] font-semibold text-ink-700 list-disc pl-5">
          <li>Semua roadmap, vision board, folder, dan foto</li>
          <li>Riwayat aktivitas dan insight</li>
          <li>Sisa Energy dan riwayatnya</li>
        </ul>
        <label htmlFor="delete-confirm" className="block mt-5 text-xs font-extrabold text-ink-800">
          Ketik <span className="font-mono bg-paper-200 rounded px-1.5 py-0.5">{DELETE_ACCOUNT_PHRASE}</span> untuk melanjutkan
        </label>
        <input
          id="delete-confirm"
          ref={inputRef}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          disabled={busy}
          className="mt-2 w-full rounded-xl bg-white px-3 py-2.5 text-sm font-bold text-ink-900 ring-1 ring-ink-900/25 focus:ring-2 focus:ring-coral-500 outline-none"
        />
        {error && (
          <p className="mt-3 text-xs font-bold text-coral-600" role="alert">
            {error}
          </p>
        )}
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button type="button" onClick={onClose} disabled={busy} className="sm-press-soft py-2.5 rounded-full bg-paper-200 hover:bg-paper-300 text-ink-800 text-sm font-extrabold disabled:cursor-not-allowed">
            Batal
          </button>
          <button
            type="submit"
            disabled={!matches || busy}
            className="sm-press inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full bg-coral-600 hover:bg-coral-500 text-white text-sm font-extrabold disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            {busy ? 'Menghapus...' : 'Hapus permanen'}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}

function VoucherClaim({ onClaimed }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setResult(null);
    try {
      const r = await claimVoucher(code.trim());
      setResult({ ok: true, text: `Voucher ${r.code} dipakai: +${r.energy.toLocaleString('id-ID')} Energy.` });
      setCode('');
      onClaimed();
    } catch (err) {
      setResult({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="sm-enter rounded-[24px] bg-paper-50 border-2 border-ink-900/15 p-5 sm:p-6" style={{ animationDelay: '40ms' }} aria-labelledby="voucher-title">
      <h2 id="voucher-title" className="font-display text-lg font-extrabold text-ink-900 flex items-center gap-2">
        <TicketPercent className="w-5 h-5 text-marigold-700" aria-hidden="true" /> Punya kode voucher?
      </h2>
      <p className="text-sm font-semibold text-ink-600 mt-1">Masukkan kode dari promo atau acara ARA. Satu voucher hanya bisa dipakai sekali per akun.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <label htmlFor="voucher-code" className="sr-only">
          Kode voucher
        </label>
        <input
          id="voucher-code"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase());
            setResult(null);
          }}
          placeholder="Contoh: ENERGYARA"
          autoComplete="off"
          spellCheck={false}
          className="flex-1 basis-48 rounded-xl bg-white px-3 py-2.5 font-mono text-sm font-bold tracking-wide text-ink-900 placeholder:font-sans placeholder:tracking-normal placeholder:text-ink-400 ring-1 ring-ink-900/25 focus:ring-2 focus:ring-ink-900 outline-none"
        />
        <button
          type="submit"
          disabled={!code.trim() || busy}
          className="sm-press inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-5 py-2.5 text-sm font-extrabold text-white disabled:opacity-45 disabled:cursor-not-allowed"
        >
          {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
          Pakai voucher
        </button>
      </div>
      {result && (
        <p className={`mt-2 text-xs font-bold ${result.ok ? 'text-leaf-700' : 'text-coral-600'}`} role={result.ok ? 'status' : 'alert'}>
          {result.text}
        </p>
      )}
    </form>
  );
}

export default function SettingsView() {
  const { user, account, refreshAccount, openUpgrade } = useAuth();
  const profile = account?.user;
  const [context, setContext] = useState(profile?.aiContext || '');
  const [saveState, setSaveState] = useState({ busy: false, saved: false, error: '' });
  const [askDelete, setAskDelete] = useState(false);
  const textRef = useRef(null);
  const saved = (profile?.aiContext || '') === context.trim();

  useEffect(() => {
    setContext(profile?.aiContext || '');
  }, [profile?.aiContext]);

  const save = async () => {
    setSaveState({ busy: true, saved: false, error: '' });
    try {
      await saveAiContext(context);
      await refreshAccount();
      setSaveState({ busy: false, saved: true, error: '' });
    } catch (err) {
      setSaveState({ busy: false, saved: false, error: err.message });
    }
  };

  const addStarter = (text) => {
    const next = context.trim() ? `${context.replace(/\s+$/, '')}\n${text}` : text;
    setContext(next.slice(0, AI_CONTEXT_MAX));
    requestAnimationFrame(() => {
      const el = textRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
  };

  if (!user) return null;
  const meta = user.user_metadata || {};
  const name = profile?.name || meta.full_name || meta.name || user.email;
  const avatar = profile?.avatar || meta.avatar_url || meta.picture;
  const balance = account?.credits?.balance;

  return (
    <div className="space-y-5 pb-6">
      <section className="sm-enter relative overflow-hidden rounded-[28px] border-2 border-ink-900 shadow-pop p-5 sm:p-6 bg-gradient-to-br from-marigold-100 via-paper-50 to-leaf-100">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar src={avatar} name={name} className="w-16 h-16 ring-2 ring-ink-900" />
          <div className="min-w-[11rem] flex-1">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ink-900 leading-tight break-words">{name}</h1>
            <p className="text-sm font-semibold text-ink-600 break-all">{profile?.email || user.email}</p>
            {profile?.role === 'admin' && (
              <span className="mt-1.5 inline-flex items-center rounded-full bg-ink-900 px-2.5 py-0.5 text-[11px] font-extrabold text-marigold-200">Admin</span>
            )}
          </div>
          <button
            type="button"
            onClick={openUpgrade}
            className="sm-press inline-flex items-center gap-2 rounded-2xl bg-paper-50 border-2 border-ink-900 px-4 py-2.5 text-left shadow-edge-sm"
          >
            <BatteryCharging className="w-6 h-6 text-marigold-600" aria-hidden="true" />
            <span>
              <span className="block text-[11px] font-bold text-ink-500">Energy Kamu</span>
              <span className="block font-display text-lg font-extrabold text-ink-900 leading-none">
                {typeof balance === 'number' ? balance.toLocaleString('id-ID') : '–'}
              </span>
            </span>
          </button>
        </div>
      </section>

      <VoucherClaim onClaimed={refreshAccount} />

      <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
        <section className="sm-enter rounded-[24px] bg-paper-50 border-2 border-ink-900/15 p-5 sm:p-6" style={{ animationDelay: '60ms' }} aria-labelledby="about-title">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-leaf-100 text-leaf-700 flex items-center justify-center">
              <UserRound className="w-5 h-5" aria-hidden="true" />
            </span>
            <h2 id="about-title" className="font-display text-lg font-extrabold text-ink-900">
              Kenali aku
            </h2>
          </div>
          <p className="text-sm font-semibold text-ink-600 mt-2 leading-relaxed">
            Ceritakan tentang dirimu. Ara membacanya setiap kali membantumu, supaya roadmap, saran, dan insight terasa pas dengan hidupmu.
          </p>

          <div className="mt-4 flex flex-wrap gap-1.5" aria-label="Contoh awal kalimat">
            {STARTERS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => addStarter(s.text)}
                className="sm-press-soft rounded-full bg-paper-200 hover:bg-paper-300 px-3 py-1.5 text-xs font-extrabold text-ink-700"
              >
                + {s.label}
              </button>
            ))}
          </div>

          <label htmlFor="ai-context" className="sr-only">
            Tentang dirimu
          </label>
          <textarea
            id="ai-context"
            ref={textRef}
            value={context}
            maxLength={AI_CONTEXT_MAX}
            onChange={(e) => {
              setContext(e.target.value);
              setSaveState((s) => ({ ...s, saved: false, error: '' }));
            }}
            rows={8}
            placeholder="Contoh: Aku karyawan kantoran di Jakarta, pulang jam 6 sore. Sedang belajar desain grafis dan ingin pindah karier tahun depan. Aku lebih semangat kalau targetnya kecil-kecil dan ada contoh nyata."
            className="mt-3 w-full resize-y rounded-2xl bg-white px-4 py-3 text-sm font-semibold leading-relaxed text-ink-900 placeholder:text-ink-400 ring-1 ring-ink-900/20 focus:ring-2 focus:ring-ink-900 outline-none"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-ink-500">
              {context.length.toLocaleString('id-ID')}/{AI_CONTEXT_MAX.toLocaleString('id-ID')} karakter
            </span>
            <div className="flex items-center gap-2">
              {saveState.saved && saved && (
                <span className="inline-flex items-center gap-1 text-xs font-extrabold text-leaf-700">
                  <Check className="w-3.5 h-3.5" aria-hidden="true" /> Tersimpan
                </span>
              )}
              <button
                type="button"
                onClick={save}
                disabled={saveState.busy || saved}
                className="sm-press inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {saveState.busy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                Simpan
              </button>
            </div>
          </div>
          {saveState.error && (
            <p className="mt-2 text-xs font-bold text-coral-600" role="alert">
              {saveState.error}
            </p>
          )}
        </section>

        <section className="sm-enter rounded-[24px] bg-paper-50 border-2 border-ink-900/15 p-5 sm:p-6" style={{ animationDelay: '120ms' }} aria-labelledby="history-title">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-marigold-100 text-marigold-700 flex items-center justify-center">
              <BatteryCharging className="w-5 h-5" aria-hidden="true" />
            </span>
            <h2 id="history-title" className="font-display text-lg font-extrabold text-ink-900">
              Riwayat Energy
            </h2>
          </div>
          <div className="mt-2 max-h-[420px] overflow-y-auto scroll-inset pr-1">
            <EnergyHistory load={getMyLedger} refreshKey={balance} />
          </div>
        </section>
      </div>

      <section className="sm-enter rounded-[24px] border-2 border-coral-300 bg-coral-100/50 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4" style={{ animationDelay: '180ms' }} aria-labelledby="danger-title">
        <div className="min-w-0 max-w-xl">
          <h2 id="danger-title" className="font-display text-lg font-extrabold text-ink-900 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-coral-600" aria-hidden="true" /> Hapus akun
          </h2>
          <p className="text-sm font-semibold text-ink-700 mt-1 leading-relaxed">
            Semua datamu di Ara akan dihapus permanen, termasuk sisa Energy. Kamu tetap bisa masuk lagi nanti dengan akun Google yang sama, tapi mulai dari kosong dan tanpa bonus Energy akun baru.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAskDelete(true)}
          className="sm-press inline-flex items-center gap-1.5 rounded-full bg-paper-50 border-2 border-coral-500 px-4 py-2 text-sm font-extrabold text-coral-600 hover:bg-coral-100"
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" /> Hapus akunku
        </button>
      </section>

      {askDelete && <DeleteAccountDialog userId={user.id} onClose={() => setAskDelete(false)} />}
    </div>
  );
}

export function RetryButton({ onClick }) {
  return (
    <button type="button" onClick={onClick} className="sm-press-soft inline-flex items-center gap-1.5 rounded-full bg-paper-200 hover:bg-paper-300 px-3 py-1.5 text-xs font-extrabold text-ink-800">
      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Coba lagi
    </button>
  );
}
