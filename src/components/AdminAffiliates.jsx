import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Loader2, Search, X, Send, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { RetryButton } from './SettingsView';
import { TierLadder } from './AffiliateView';
import NumberInput from './NumberInput';
import {
  adminListAffiliates,
  adminSaveAffiliateSettings,
  adminUpdateAffiliate,
  adminAffiliateReferrals,
  adminProcessWithdrawal,
  formatRupiah,
  formatRate,
  formatDateTime,
  formatDate
} from '../services/accountApi';

const STATUS_LABEL = { pending: 'Menunggu', approved: 'Aktif', rejected: 'Ditolak', suspended: 'Nonaktif' };
const STATUS_TONE = {
  pending: 'bg-marigold-100 text-ink-900',
  approved: 'bg-leaf-100 text-leaf-700',
  rejected: 'bg-coral-100 text-coral-600',
  suspended: 'bg-paper-200 text-ink-700'
};

export function Modal({ title, onClose, busy = false, children, wide = false }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !busy && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-3 sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" className="absolute inset-0 bg-ink-900/50 backdrop-blur-[2px]" aria-label="Tutup" onClick={() => !busy && onClose()} />
      <div className={`relative w-full ${wide ? 'max-w-2xl' : 'max-w-md'} flex flex-col max-h-[92vh] overflow-hidden rounded-[28px] bg-paper-50 border-2 border-ink-900 shadow-pop sm-live-pop`}>
        <button type="button" onClick={onClose} disabled={busy} className="absolute right-3 top-3 z-10 p-1.5 rounded-full bg-paper-50/90 hover:bg-paper-200 text-ink-500" aria-label="Tutup">
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
        <div className="scroll-inset min-h-0 overflow-y-auto overscroll-contain my-2 mr-1.5 py-3 pl-5 pr-3.5 sm:py-4 sm:pl-6 sm:pr-[18px]">
          <h2 className="font-display text-xl font-extrabold text-ink-900 pr-8">{title}</h2>
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}

function CopyButton({ text, label }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          setDone(false);
        }
      }}
      className="sm-press-soft inline-flex items-center gap-1 rounded-full bg-paper-200 hover:bg-paper-300 px-2.5 py-1 text-[11px] font-extrabold text-ink-800"
      aria-label={label}
    >
      {done ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
      {done ? 'Tersalin' : 'Salin'}
    </button>
  );
}

const field = 'w-full rounded-xl bg-white px-3 py-2 text-sm font-bold text-ink-900 ring-1 ring-ink-900/25 focus:ring-2 focus:ring-ink-900 outline-none';

function RatesFields({ value, onChange, idPrefix }) {
  const setTier = (i, key, v) => onChange({ ...value, tiers: value.tiers.map((t, j) => (j === i ? { ...t, [key]: v } : t)) });
  return (
    <div className="grid gap-2">
      <div className="grid grid-cols-[1fr_6rem] items-end gap-2">
        <p className="text-xs font-extrabold text-ink-800">Komisi awal</p>
        <div>
          <label htmlFor={`${idPrefix}-base`} className="sr-only">
            Komisi awal dalam persen
          </label>
          <div className="relative">
            <input id={`${idPrefix}-base`} type="number" step="0.01" min="0" max="100" value={value.baseRate} onChange={(e) => onChange({ ...value, baseRate: e.target.value })} className={`${field} no-spin pr-7`} />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-ink-500" aria-hidden="true">
              %
            </span>
          </div>
        </div>
      </div>
      {value.tiers.map((t, i) => (
        <div key={i} className="grid grid-cols-[auto_1fr_6rem] items-center gap-2">
          <p className="text-xs font-extrabold text-ink-800 w-16">Tingkat {i + 1}</p>
          <div className="flex items-center gap-1.5">
            <label htmlFor={`${idPrefix}-min-${i}`} className="text-[11px] font-bold text-ink-600 whitespace-nowrap">
              mulai
            </label>
            <NumberInput id={`${idPrefix}-min-${i}`} value={t.min} onChange={(v) => setTier(i, 'min', v)} maxDigits={7} className={field} />
            <span className="text-[11px] font-bold text-ink-600">orang</span>
          </div>
          <div className="relative">
            <label htmlFor={`${idPrefix}-rate-${i}`} className="sr-only">
              Komisi tingkat {i + 1} dalam persen
            </label>
            <input id={`${idPrefix}-rate-${i}`} type="number" step="0.01" min="0" max="100" value={t.rate} onChange={(e) => setTier(i, 'rate', e.target.value)} className={`${field} no-spin pr-7`} />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-ink-500" aria-hidden="true">
              %
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

const toRates = (v) => ({ baseRate: Number(v.baseRate), tiers: v.tiers.map((t) => ({ min: Number(t.min), rate: Number(t.rate) })) });

function RatesDialog({ affiliate, onClose, onSaved }) {
  const [value, setValue] = useState({ baseRate: affiliate.baseRate, tiers: affiliate.tiers.map((t) => ({ ...t })) });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { affiliate: next } = await adminUpdateAffiliate(affiliate.userId, toRates(value));
      onSaved(next);
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <Modal title="Atur komisi" onClose={onClose} busy={busy}>
      <p className="text-sm font-semibold text-ink-600 break-all">
        {affiliate.email} · {affiliate.code}
      </p>
      <p className="mt-1 text-xs font-semibold text-ink-500">Sudah {affiliate.invited.toLocaleString('id-ID')} orang isi ulang. Berlaku untuk isi ulang berikutnya, komisi lama tidak berubah.</p>
      <form onSubmit={save} className="mt-4 grid gap-4">
        <RatesFields value={value} onChange={setValue} idPrefix={`rate-${affiliate.userId}`} />
        {error && (
          <p className="text-xs font-bold text-coral-600" role="alert">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className="sm-press inline-flex items-center justify-center gap-1.5 rounded-full bg-ink-900 py-2.5 text-sm font-extrabold text-white disabled:opacity-45 disabled:cursor-not-allowed">
          {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
          Simpan komisi
        </button>
      </form>
    </Modal>
  );
}

function ReferralsDialog({ affiliate, onClose }) {
  const [state, setState] = useState({ loading: true, error: '', list: [] });
  useEffect(() => {
    adminAffiliateReferrals(affiliate.userId)
      .then(({ referrals }) => setState({ loading: false, error: '', list: referrals }))
      .catch((err) => setState({ loading: false, error: err.message, list: [] }));
  }, [affiliate.userId]);
  return (
    <Modal title={`Ajakan ${affiliate.code}`} onClose={onClose} wide>
      <p className="text-sm font-semibold text-ink-600 break-all">{affiliate.email}</p>
      {state.loading ? (
        <p className="flex items-center justify-center gap-2 py-10 text-sm font-semibold text-ink-600">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Memuat...
        </p>
      ) : state.error ? (
        <p className="py-6 text-sm font-bold text-coral-600">{state.error}</p>
      ) : !state.list.length ? (
        <p className="py-10 text-center text-sm font-semibold text-ink-500">Belum ada yang masuk lewat link ini.</p>
      ) : (
        <ul className="mt-3 divide-y divide-ink-900/[0.07]">
          {state.list.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5">
              <div className="min-w-0">
                <p className="text-[13px] font-extrabold text-ink-900 break-all">{r.email}</p>
                <p className="text-[11px] font-semibold text-ink-500">
                  {r.deleted ? 'Akun sudah dihapus' : `Masuk ${formatDate(r.joinedAt)}`}
                  {r.lastTopupAt ? ` · isi ulang terakhir ${formatDate(r.lastTopupAt)}` : ''}
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm font-extrabold text-ink-900">{r.topups ? `${r.topups}x isi ulang · ${formatRupiah(r.spent)}` : 'Belum isi ulang'}</p>
                {r.topups > 0 && <p className="text-[11px] font-bold text-leaf-700">komisi {formatRupiah(r.commission)}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

function ProcessDialog({ withdrawal, mode, onClose, onDone }) {
  const [transferRef, setTransferRef] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const paid = mode === 'paid';
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await adminProcessWithdrawal(withdrawal.id, { status: mode, transferRef, adminNote: note });
      onDone();
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <Modal title={paid ? 'Tandai sudah ditransfer' : 'Tolak penarikan'} onClose={onClose} busy={busy}>
      <div className="mt-3 rounded-2xl bg-paper-100 p-3 text-sm font-semibold text-ink-700">
        <p className="font-display text-2xl font-extrabold text-ink-900">{formatRupiah(withdrawal.amount)}</p>
        <p className="break-all">
          {withdrawal.method} {withdrawal.accountNumber} a.n. {withdrawal.accountName}
        </p>
        <p className="text-xs text-ink-500 break-all">
          {withdrawal.email} · {withdrawal.code}
        </p>
      </div>
      <form onSubmit={submit} className="mt-4 grid gap-3">
        {paid && (
          <div>
            <label htmlFor="wd-ref" className="block text-xs font-extrabold text-ink-800">
              Nomor referensi transfer <span className="font-semibold text-ink-500">(opsional, terlihat oleh afiliator)</span>
            </label>
            <input id="wd-ref" value={transferRef} maxLength={120} onChange={(e) => setTransferRef(e.target.value)} className={`${field} mt-1`} />
          </div>
        )}
        <div>
          <label htmlFor="wd-note" className="block text-xs font-extrabold text-ink-800">
            {paid ? 'Catatan' : 'Alasan penolakan'} {paid && <span className="font-semibold text-ink-500">(opsional)</span>}
          </label>
          <textarea id="wd-note" rows={2} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} className={`${field} mt-1 resize-y font-semibold`} />
          {!paid && <p className="mt-1 text-[11px] font-semibold text-ink-500">Jumlahnya kembali ke komisi yang bisa ditarik.</p>}
        </div>
        {error && (
          <p className="text-xs font-bold text-coral-600" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || (!paid && !note.trim())}
          className={`sm-press inline-flex items-center justify-center gap-1.5 rounded-full py-2.5 text-sm font-extrabold text-white disabled:opacity-45 disabled:cursor-not-allowed ${paid ? 'bg-leaf-700 hover:bg-leaf-600' : 'bg-coral-600 hover:bg-coral-500'}`}
        >
          {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
          {paid ? 'Sudah saya transfer' : 'Tolak penarikan'}
        </button>
      </form>
    </Modal>
  );
}

function DefaultsForm({ settings, onSaved }) {
  const [value, setValue] = useState({
    baseRate: settings.baseRate,
    tiers: settings.tiers.map((t) => ({ ...t })),
    minWithdrawal: String(settings.minWithdrawal ?? 50000),
    minWithdrawalEnergy: String(settings.minWithdrawalEnergy ?? 10000)
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const { settings: next } = await adminSaveAffiliateSettings({ ...toRates(value), minWithdrawal: Number(value.minWithdrawal), minWithdrawalEnergy: Number(value.minWithdrawalEnergy) });
      onSaved(next);
      setMsg({ ok: true, text: 'Tersimpan.' });
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={save} className="rounded-[24px] bg-paper-50 border-2 border-ink-900/15 p-4 sm:p-5" aria-labelledby="aff-defaults-title">
      <h3 id="aff-defaults-title" className="font-display text-base font-extrabold text-ink-900">
        Komisi default
      </h3>
      <p className="text-xs font-semibold text-ink-600 mt-1">Dipakai untuk afiliator yang daftar setelah ini. Afiliator lama diatur satu per satu lewat tombol Komisi.</p>
      <div className="mt-3">
        <RatesFields value={value} onChange={(v) => setValue((s) => ({ ...s, ...v }))} idPrefix="defaults" />
      </div>
      <div className="mt-3 grid grid-cols-[1fr_9rem] items-center gap-x-2 gap-y-2">
        <label htmlFor="defaults-min" className="text-xs font-extrabold text-ink-800">
          Minimal tarik ke rekening <span className="font-semibold text-ink-500">(Rp)</span>
        </label>
        <NumberInput id="defaults-min" value={value.minWithdrawal} onChange={(v) => setValue((s) => ({ ...s, minWithdrawal: v }))} maxDigits={9} className={field} />
        <label htmlFor="defaults-min-energy" className="text-xs font-extrabold text-ink-800">
          Minimal tukar jadi Energy <span className="font-semibold text-ink-500">(Rp komisi)</span>
        </label>
        <NumberInput id="defaults-min-energy" value={value.minWithdrawalEnergy} onChange={(v) => setValue((s) => ({ ...s, minWithdrawalEnergy: v }))} maxDigits={9} className={field} />
      </div>
      <div className="mt-3 flex items-center justify-end gap-2">
        {msg && (
          <span className={`text-xs font-bold ${msg.ok ? 'text-leaf-700' : 'text-coral-600'}`} role={msg.ok ? 'status' : 'alert'}>
            {msg.text}
          </span>
        )}
        <button type="submit" disabled={busy} className="sm-press inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-45 disabled:cursor-not-allowed">
          {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
          Simpan default
        </button>
      </div>
    </form>
  );
}

function Section({ title, count, children, id }) {
  return (
    <section aria-labelledby={id} className="space-y-2.5">
      <h3 id={id} className="font-display text-lg font-extrabold text-ink-900 flex items-center gap-2">
        {title}
        {count > 0 && <span className="rounded-full bg-coral-500 px-2 py-0.5 text-[11px] font-extrabold text-white">{count}</span>}
      </h3>
      {children}
    </section>
  );
}

export default function AdminAffiliates() {
  const { refreshAccount } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [dialog, setDialog] = useState(null);
  const [rowBusy, setRowBusy] = useState('');
  const [rowError, setRowError] = useState('');

  const load = useCallback(() => {
    setError('');
    return adminListAffiliates()
      .then(setData)
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const reload = async () => {
    await load();
    refreshAccount();
  };

  const replaceAffiliate = (next) =>
    setData((d) => ({ ...d, affiliates: d.affiliates.map((a) => (a.userId === next.userId ? { ...a, ...next } : a)) }));

  const setStatus = async (a, status) => {
    setRowBusy(a.userId);
    setRowError('');
    try {
      const { affiliate } = await adminUpdateAffiliate(a.userId, { status });
      replaceAffiliate(affiliate);
      refreshAccount();
    } catch (err) {
      setRowError(err.message);
    } finally {
      setRowBusy('');
    }
  };

  const applicants = useMemo(() => (data?.affiliates || []).filter((a) => a.status === 'pending'), [data]);
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.affiliates || []).filter(
      (a) => a.status !== 'pending' && (filter === 'all' || a.status === filter) && (!q || a.email.toLowerCase().includes(q) || a.code.toLowerCase().includes(q))
    );
  }, [data, query, filter]);

  if (error) {
    return (
      <div className="rounded-2xl bg-paper-50 border-2 border-ink-900/10 p-5 text-center">
        <p className="text-sm font-bold text-coral-600">{error}</p>
        <div className="mt-3">
          <RetryButton onClick={load} />
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <p className="flex items-center justify-center gap-2 py-12 text-sm font-semibold text-ink-600">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Memuat afiliasi...
      </p>
    );
  }

  const pending = data.withdrawals.pending;

  return (
    <div className="space-y-7">
      {rowError && (
        <p className="rounded-2xl bg-coral-100 px-3 py-2 text-xs font-bold text-coral-600" role="alert">
          {rowError}
        </p>
      )}

      <Section title="Permintaan penarikan" count={pending.length} id="wd-pending-title">
        {!pending.length ? (
          <p className="rounded-2xl border-2 border-dashed border-ink-900/15 bg-paper-50 py-6 text-center text-sm font-semibold text-ink-500">Tidak ada penarikan yang menunggu.</p>
        ) : (
          <ul className="grid gap-2.5">
            {pending.map((w) => (
              <li key={w.id} className="rounded-2xl bg-paper-50 border-2 border-ink-900 shadow-edge-sm p-4 flex flex-wrap items-center gap-4">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="font-display text-2xl font-extrabold text-ink-900 leading-none">{formatRupiah(w.amount)}</p>
                  <p className="mt-1.5 text-sm font-extrabold text-ink-900 flex flex-wrap items-center gap-2">
                    <span className="break-all">
                      {w.method} {w.accountNumber}
                    </span>
                    <CopyButton text={w.accountNumber} label={`Salin nomor ${w.accountNumber}`} />
                  </p>
                  <p className="text-xs font-semibold text-ink-700">a.n. {w.accountName}</p>
                  <p className="text-[11px] font-semibold text-ink-500 break-all">
                    {w.email} · {w.code} · diajukan {formatDateTime(w.requestedAt)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setDialog({ type: 'process', mode: 'rejected', item: w })}
                    className="sm-press-soft rounded-full bg-paper-200 hover:bg-coral-100 hover:text-coral-600 px-4 py-2 text-xs font-extrabold text-ink-800"
                  >
                    Tolak
                  </button>
                  <button
                    type="button"
                    onClick={() => setDialog({ type: 'process', mode: 'paid', item: w })}
                    className="sm-press inline-flex items-center gap-1.5 rounded-full bg-leaf-700 hover:bg-leaf-600 px-4 py-2 text-xs font-extrabold text-white"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" /> Sudah ditransfer
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Pendaftar afiliasi" count={applicants.length} id="aff-applicants-title">
        {!applicants.length ? (
          <p className="rounded-2xl border-2 border-dashed border-ink-900/15 bg-paper-50 py-6 text-center text-sm font-semibold text-ink-500">Tidak ada pendaftar baru.</p>
        ) : (
          <ul className="grid gap-2">
            {applicants.map((a) => (
              <li key={a.userId} className="rounded-2xl bg-paper-50 border-2 border-ink-900/10 p-4 flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="text-sm font-extrabold text-ink-900 break-all">
                    {a.name || a.email} <span className="font-mono text-xs bg-paper-200 rounded px-1.5 py-0.5">{a.code}</span>
                  </p>
                  <p className="text-xs font-semibold text-ink-600 break-all">{a.email}</p>
                  {a.note && <p className="mt-1 text-xs font-semibold text-ink-700">"{a.note}"</p>}
                  {a.payout?.accountNumber && (
                    <p className="mt-1 text-xs font-semibold text-ink-700 break-all">
                      Rekening: {a.payout.method} {a.payout.accountNumber} a.n. {a.payout.accountName}
                    </p>
                  )}
                  <p className="text-[11px] font-semibold text-ink-500">Daftar {formatDateTime(a.createdAt)}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={rowBusy === a.userId}
                    onClick={() => setStatus(a, 'rejected')}
                    className="sm-press-soft rounded-full bg-paper-200 hover:bg-coral-100 hover:text-coral-600 px-4 py-2 text-xs font-extrabold text-ink-800 disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    Tolak
                  </button>
                  <button
                    type="button"
                    disabled={rowBusy === a.userId}
                    onClick={() => setStatus(a, 'approved')}
                    className="sm-press inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <UserCheck className="w-3.5 h-3.5" aria-hidden="true" /> Setujui
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Semua afiliator" id="aff-all-title">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 basis-56">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-400" aria-hidden="true" />
            <label htmlFor="aff-search" className="sr-only">
              Cari afiliator
            </label>
            <input
              id="aff-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari email atau kode"
              className="w-full rounded-full bg-white pl-9 pr-3 py-2 text-sm font-semibold text-ink-900 ring-1 ring-ink-900/20 focus:ring-2 focus:ring-ink-900 outline-none"
            />
          </div>
          <label htmlFor="aff-filter" className="sr-only">
            Saring status
          </label>
          <select id="aff-filter" value={filter} onChange={(e) => setFilter(e.target.value)} className="rounded-full bg-white px-3 py-2 text-sm font-extrabold text-ink-900 ring-1 ring-ink-900/20 focus:ring-2 focus:ring-ink-900 outline-none cursor-pointer">
            <option value="all">Semua status</option>
            <option value="approved">Aktif</option>
            <option value="suspended">Nonaktif</option>
            <option value="rejected">Ditolak</option>
          </select>
        </div>
        {!list.length ? (
          <p className="rounded-2xl border-2 border-dashed border-ink-900/15 bg-paper-50 py-8 text-center text-sm font-semibold text-ink-500">
            {query || filter !== 'all' ? 'Tidak ada afiliator yang cocok.' : 'Belum ada afiliator.'}
          </p>
        ) : (
          <ul className="grid gap-2">
            {list.map((a) => (
              <li key={a.userId} className="rounded-2xl bg-paper-50 border-2 border-ink-900/10 p-4">
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="text-sm font-extrabold text-ink-900 flex flex-wrap items-center gap-2">
                      <span className="font-mono">{a.code}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${STATUS_TONE[a.status]}`}>{STATUS_LABEL[a.status]}</span>
                    </p>
                    <p className="text-xs font-semibold text-ink-600 break-all">{a.email}</p>
                  </div>
                  <label htmlFor={`aff-status-${a.userId}`} className="sr-only">
                    Status {a.code}
                  </label>
                  <select
                    id={`aff-status-${a.userId}`}
                    value={a.status}
                    disabled={rowBusy === a.userId}
                    onChange={(e) => setStatus(a, e.target.value)}
                    className="rounded-full bg-white px-3 py-1.5 text-xs font-extrabold text-ink-900 ring-1 ring-ink-900/20 focus:ring-2 focus:ring-ink-900 outline-none cursor-pointer disabled:cursor-not-allowed"
                  >
                    <option value="approved">Aktif</option>
                    <option value="suspended">Nonaktif</option>
                    <option value="rejected">Ditolak</option>
                  </select>
                </div>
                <dl className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div>
                    <dt className="font-bold text-ink-500">Sudah isi ulang</dt>
                    <dd className="font-extrabold text-ink-900">
                      {a.invited.toLocaleString('id-ID')} orang <span className="font-semibold text-ink-500">/ {a.signups.toLocaleString('id-ID')} masuk</span>
                    </dd>
                  </div>
                  <div>
                    <dt className="font-bold text-ink-500">Komisi sekarang</dt>
                    <dd className="font-extrabold text-ink-900">{formatRate(a.currentRate)}</dd>
                  </div>
                  <div>
                    <dt className="font-bold text-ink-500">Total komisi</dt>
                    <dd className="font-extrabold text-ink-900">{formatRupiah(a.earned)}</dd>
                  </div>
                  <div>
                    <dt className="font-bold text-ink-500">Belum ditarik</dt>
                    <dd className="font-extrabold text-ink-900">{formatRupiah(a.available + a.pending)}</dd>
                  </div>
                </dl>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => setDialog({ type: 'rates', item: a })} className="sm-press-soft rounded-full bg-paper-200 hover:bg-paper-300 px-3 py-1.5 text-xs font-extrabold text-ink-800">
                    Komisi {formatRate(a.baseRate)} sampai {formatRate(Math.max(a.baseRate, ...a.tiers.map((t) => t.rate)))}
                  </button>
                  <button type="button" onClick={() => setDialog({ type: 'referrals', item: a })} className="sm-press-soft rounded-full bg-paper-200 hover:bg-paper-300 px-3 py-1.5 text-xs font-extrabold text-ink-800">
                    Lihat ajakan
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <div className="grid gap-5 lg:grid-cols-2">
        <DefaultsForm settings={data.settings} onSaved={(settings) => setData((d) => ({ ...d, settings }))} />
        <section className="rounded-[24px] bg-paper-50 border-2 border-ink-900/15 p-4 sm:p-5" aria-labelledby="aff-defaults-preview">
          <h3 id="aff-defaults-preview" className="font-display text-base font-extrabold text-ink-900">
            Yang dilihat calon afiliator
          </h3>
          <div className="mt-3">
            <TierLadder baseRate={data.settings.baseRate} tiers={data.settings.tiers} />
          </div>
          <p className="mt-2 text-xs font-semibold text-ink-600">Minimal penarikan {formatRupiah(data.settings.minWithdrawal)}.</p>
        </section>
      </div>

      <Section title="Riwayat penarikan" id="wd-recent-title">
        {!data.withdrawals.recent.length ? (
          <p className="rounded-2xl border-2 border-dashed border-ink-900/15 bg-paper-50 py-6 text-center text-sm font-semibold text-ink-500">Belum ada penarikan yang diproses.</p>
        ) : (
          <ul className="rounded-2xl bg-paper-50 border-2 border-ink-900/10 divide-y divide-ink-900/[0.07] px-4">
            {data.withdrawals.recent.map((w) => (
              <li key={w.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <p className="text-[13px] font-extrabold text-ink-900 break-all">
                    {w.kind === 'energy'
                      ? `${formatRupiah(w.amount)} · ${w.code} · ditukar jadi ${(w.energy || 0).toLocaleString('id-ID')} Energy`
                      : `${formatRupiah(w.amount)} · ${w.code} · ${w.method} ${w.accountNumber}`}
                  </p>
                  <p className="text-[11px] font-semibold text-ink-500 break-all">
                    {formatDateTime(w.processedAt)} {w.kind === 'energy' ? 'otomatis' : `oleh ${w.processedBy}`}
                    {w.transferRef ? ` · ref ${w.transferRef}` : ''}
                    {w.adminNote ? ` · ${w.adminNote}` : ''}
                  </p>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${w.status === 'paid' ? (w.kind === 'energy' ? 'bg-marigold-100 text-ink-900' : 'bg-leaf-100 text-leaf-700') : 'bg-coral-100 text-coral-600'}`}>
                  {w.status !== 'paid' ? 'Ditolak' : w.kind === 'energy' ? 'Jadi Energy' : 'Ditransfer'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {dialog?.type === 'rates' && <RatesDialog affiliate={dialog.item} onClose={() => setDialog(null)} onSaved={replaceAffiliate} />}
      {dialog?.type === 'referrals' && <ReferralsDialog affiliate={dialog.item} onClose={() => setDialog(null)} />}
      {dialog?.type === 'process' && <ProcessDialog withdrawal={dialog.item} mode={dialog.mode} onClose={() => setDialog(null)} onDone={reload} />}
    </div>
  );
}
