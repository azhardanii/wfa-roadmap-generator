import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Hourglass, Link2, Loader2, Users, Wallet, Ban, Landmark, BatteryCharging } from 'lucide-react';
import NumberInput from './NumberInput';
import { useAuth } from '../context/AuthContext';
import { RetryButton } from './SettingsView';
import {
  getMyAffiliate,
  applyAffiliate,
  saveAffiliatePayout,
  requestWithdrawal,
  affiliateLink,
  formatRupiah,
  formatRate,
  formatDateTime
} from '../services/accountApi';

export const PAYOUT_METHODS = ['BCA', 'BRI', 'BNI', 'Mandiri', 'BSI', 'CIMB Niaga', 'Permata', 'Bank Jago', 'SeaBank', 'DANA', 'OVO', 'GoPay', 'ShopeePay'];

const WITHDRAW_STATUS = {
  pending: { label: 'Diproses', tone: 'bg-marigold-100 text-ink-900' },
  paid: { label: 'Sudah ditransfer', tone: 'bg-leaf-100 text-leaf-700' },
  energy: { label: 'Jadi Energy', tone: 'bg-marigold-100 text-ink-900' },
  rejected: { label: 'Ditolak', tone: 'bg-coral-100 text-coral-600' }
};

export function TierLadder({ baseRate, tiers, invited = null }) {
  const steps = [{ min: 0, rate: baseRate }, ...[...(tiers || [])].sort((a, b) => a.min - b.min)];
  const current = invited == null ? -1 : steps.reduce((idx, s, i) => (invited >= s.min ? i : idx), 0);
  return (
    <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2">
      {steps.map((s, i) => {
        const active = i === current;
        const reached = current >= i;
        return (
          <li
            key={i}
            className={`rounded-2xl border-2 px-3 py-2.5 ${active ? 'border-ink-900 bg-marigold-100 shadow-edge-sm' : reached ? 'border-ink-900/20 bg-paper-50' : 'border-dashed border-ink-900/20 bg-paper-50/60'}`}
            aria-current={active ? 'step' : undefined}
          >
            <p className="font-display text-xl font-extrabold text-ink-900 leading-none">{formatRate(s.rate)}</p>
            <p className="mt-1 text-[11px] font-bold text-ink-600">{i === 0 ? 'Mulai dari orang pertama' : `Mulai ${s.min.toLocaleString('id-ID')} orang`}</p>
          </li>
        );
      })}
    </ol>
  );
}

function suggestCode(name, email) {
  const base = String(name || email || '')
    .split('@')[0]
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 10);
  return base.length >= 4 ? base : `${base}ARA`.slice(0, 10);
}

function ApplyForm({ defaults, rejected, adminNote, onDone }) {
  const { account, user, refreshAccount } = useAuth();
  const [code, setCode] = useState(() => suggestCode(account?.user?.name, user?.email));
  const [fullName, setFullName] = useState(() => account?.user?.name || '');
  const [bank, setBank] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const digits = accountNumber.replace(/[\s-]/g, '');
  const valid = /^[A-Za-z0-9]{4,20}$/.test(code) && fullName.trim().length >= 2 && bank.trim().length > 0 && /^\+?\d{5,30}$/.test(digits);

  const submit = async (e) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError('');
    try {
      onDone(await applyAffiliate({ code, fullName: fullName.trim(), bank: bank.trim(), accountNumber: digits }));
      refreshAccount();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
      <section className="rounded-[24px] bg-paper-50 border-2 border-ink-900/15 p-5 sm:p-6" aria-labelledby="how-title">
        <h2 id="how-title" className="font-display text-lg font-extrabold text-ink-900">
          Cara kerjanya
        </h2>
        <ol className="mt-3 grid gap-2.5 text-sm font-semibold text-ink-700 leading-relaxed">
          <li>1. Bagikan link afiliasimu. Orang yang masuk ke ARA lewat link itu tercatat sebagai ajakanmu.</li>
          <li>2. Setiap kali mereka isi ulang Energy, berapa pun nominalnya, kamu dapat komisi dari nominal itu. Isi ulang kedua, ketiga, dan seterusnya tetap dapat komisi.</li>
          <li>3. Makin banyak orang berbeda yang isi ulang lewat linkmu, persentase komisimu naik.</li>
          <li>4. Komisi bisa ditarik ke rekening bank atau e-wallet yang kamu daftarkan.</li>
        </ol>
        <p className="mt-4 text-xs font-extrabold text-ink-700">Tingkat komisi saat ini</p>
        <div className="mt-2">
          <TierLadder baseRate={defaults.baseRate} tiers={defaults.tiers} />
        </div>
        <p className="mt-2 text-[11px] font-semibold text-ink-500">Orang yang hanya daftar tanpa isi ulang belum dihitung.</p>
      </section>

      <form onSubmit={submit} className="rounded-[24px] bg-paper-50 border-2 border-ink-900 shadow-pop p-5 sm:p-6" aria-labelledby="apply-title">
        <h2 id="apply-title" className="font-display text-lg font-extrabold text-ink-900">
          {rejected ? 'Daftar ulang jadi afiliator' : 'Daftar jadi afiliator'}
        </h2>
        {rejected && adminNote && (
          <p className="mt-2 rounded-xl bg-coral-100 px-3 py-2 text-xs font-bold text-coral-600">Catatan admin: {adminNote}</p>
        )}
        <label htmlFor="aff-code" className="block mt-4 text-xs font-extrabold text-ink-800">
          Kode afiliasi
        </label>
        <input
          id="aff-code"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20))}
          autoComplete="off"
          className="mt-1 w-full rounded-xl bg-white px-3 py-2.5 font-mono text-sm font-bold tracking-wide text-ink-900 ring-1 ring-ink-900/25 focus:ring-2 focus:ring-ink-900 outline-none"
        />
        <p className="mt-1 text-[11px] font-semibold text-ink-500 break-all">
          4 sampai 20 huruf atau angka. Linkmu nanti: {affiliateLink(code || 'KODE')}
        </p>
        <fieldset className="mt-5">
          <legend className="text-xs font-extrabold text-ink-800">Ke mana komisimu ditransfer</legend>
          <p className="text-[11px] font-semibold text-ink-500 mt-0.5">Pastikan nama sesuai buku tabungan atau akun e-wallet, supaya transfer tidak gagal.</p>
          <label htmlFor="aff-name" className="block mt-3 text-[11px] font-bold text-ink-700">
            Nama lengkap
          </label>
          <input id="aff-name" value={fullName} maxLength={80} autoComplete="name" onChange={(e) => setFullName(e.target.value)} className="mt-1 w-full rounded-xl bg-white px-3 py-2.5 text-sm font-bold text-ink-900 placeholder:text-ink-400 ring-1 ring-ink-900/25 focus:ring-2 focus:ring-ink-900 outline-none" />
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="aff-bank" className="block text-[11px] font-bold text-ink-700">
                Bank atau e-wallet
              </label>
              <input id="aff-bank" list="aff-banks" value={bank} maxLength={40} onChange={(e) => setBank(e.target.value)} placeholder="Pilih atau ketik" className="mt-1 w-full rounded-xl bg-white px-3 py-2.5 text-sm font-bold text-ink-900 placeholder:text-ink-400 ring-1 ring-ink-900/25 focus:ring-2 focus:ring-ink-900 outline-none" />
              <datalist id="aff-banks">
                {PAYOUT_METHODS.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </div>
            <div>
              <label htmlFor="aff-number" className="block text-[11px] font-bold text-ink-700">
                Nomor rekening atau HP
              </label>
              <input id="aff-number" inputMode="numeric" autoComplete="off" value={accountNumber} maxLength={34} onChange={(e) => setAccountNumber(e.target.value)} className="mt-1 w-full rounded-xl bg-white px-3 py-2.5 text-sm font-bold text-ink-900 placeholder:text-ink-400 ring-1 ring-ink-900/25 focus:ring-2 focus:ring-ink-900 outline-none" />
            </div>
          </div>
        </fieldset>
        {error && (
          <p className="mt-2 text-xs font-bold text-coral-600" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={!valid || busy}
          className="sm-press mt-4 w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-ink-900 py-2.5 text-sm font-extrabold text-white disabled:opacity-45 disabled:cursor-not-allowed"
        >
          {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
          Kirim pendaftaran
        </button>
      </form>
    </div>
  );
}

function CopyLink({ code }) {
  const [copied, setCopied] = useState(false);
  const link = affiliateLink(code);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <code className="min-w-0 flex-1 basis-56 rounded-xl bg-white px-3 py-2.5 text-sm font-bold text-ink-900 ring-1 ring-ink-900/20 break-all">{link}</code>
      <button type="button" onClick={copy} className="sm-press inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-4 py-2.5 text-sm font-extrabold text-white">
        {copied ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
        {copied ? 'Tersalin' : 'Salin link'}
      </button>
    </div>
  );
}

function PayoutForm({ payout, onSaved }) {
  const [form, setForm] = useState(payout);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const dirty = form.method !== payout.method || form.accountName !== payout.accountName || form.accountNumber !== payout.accountNumber;

  useEffect(() => setForm(payout), [payout]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      onSaved(await saveAffiliatePayout(form));
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const set = (k) => (e) => {
    setSaved(false);
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };

  return (
    <form onSubmit={submit} className="grid gap-2.5" aria-labelledby="payout-title">
      <h3 id="payout-title" className="text-xs font-extrabold text-ink-800">
        Rekening tujuan
      </h3>
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <label htmlFor="payout-method" className="block text-[11px] font-bold text-ink-600">
            Bank atau e-wallet
          </label>
          <input
            id="payout-method"
            list="payout-methods"
            value={form.method}
            onChange={set('method')}
            placeholder="Pilih atau ketik"
            className="mt-1 w-full rounded-xl bg-white px-3 py-2 text-sm font-bold text-ink-900 ring-1 ring-ink-900/25 focus:ring-2 focus:ring-ink-900 outline-none"
          />
          <datalist id="payout-methods">
            {PAYOUT_METHODS.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </div>
        <div>
          <label htmlFor="payout-number" className="block text-[11px] font-bold text-ink-600">
            Nomor rekening atau HP
          </label>
          <input
            id="payout-number"
            inputMode="numeric"
            value={form.accountNumber}
            onChange={set('accountNumber')}
            className="mt-1 w-full rounded-xl bg-white px-3 py-2 text-sm font-bold text-ink-900 ring-1 ring-ink-900/25 focus:ring-2 focus:ring-ink-900 outline-none"
          />
        </div>
      </div>
      <div>
        <label htmlFor="payout-name" className="block text-[11px] font-bold text-ink-600">
          Nama pemilik
        </label>
        <input
          id="payout-name"
          value={form.accountName}
          onChange={set('accountName')}
          className="mt-1 w-full rounded-xl bg-white px-3 py-2 text-sm font-bold text-ink-900 ring-1 ring-ink-900/25 focus:ring-2 focus:ring-ink-900 outline-none"
        />
      </div>
      {error && (
        <p className="text-xs font-bold text-coral-600" role="alert">
          {error}
        </p>
      )}
      <div className="flex items-center justify-end gap-2">
        {saved && !dirty && (
          <span className="inline-flex items-center gap-1 text-xs font-extrabold text-leaf-700">
            <Check className="w-3.5 h-3.5" aria-hidden="true" /> Tersimpan
          </span>
        )}
        <button type="submit" disabled={!dirty || busy} className="sm-press-soft rounded-full bg-paper-200 hover:bg-paper-300 px-4 py-2 text-xs font-extrabold text-ink-900 disabled:opacity-45 disabled:cursor-not-allowed">
          {busy ? 'Menyimpan...' : 'Simpan rekening'}
        </button>
      </div>
    </form>
  );
}

const WITHDRAW_KINDS = [
  { id: 'cash', label: 'Rupiah', icon: Landmark },
  { id: 'energy', label: 'Energy', icon: BatteryCharging }
];

function WithdrawForm({ affiliate, limits, onDone }) {
  const { refreshAccount } = useAuth();
  const [kind, setKind] = useState('cash');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const hasPayout = affiliate.payout.method && affiliate.payout.accountName && affiliate.payout.accountNumber;
  const pending = affiliate.pending > 0;
  const energy = kind === 'energy';
  const price = limits.energyPrice || 100;
  const min = energy ? limits.minWithdrawalEnergy ?? 10000 : limits.minWithdrawal ?? 50000;
  const n = Math.floor(Number(amount));
  const canAsk = energy ? affiliate.available >= min : hasPayout && !pending && affiliate.available >= min;
  const energyOut = Math.floor((n || 0) / price);

  const submit = async (e) => {
    e.preventDefault();
    if (!canAsk || !(n > 0) || busy) return;
    setBusy(true);
    setError('');
    setDone('');
    try {
      const res = await requestWithdrawal(n, kind);
      onDone(res);
      setAmount('');
      if (res.payout?.kind === 'energy') refreshAccount?.();
      if (res.payout?.kind === 'energy') setDone(`+${res.payout.energy.toLocaleString('id-ID')} Energy sudah masuk ke akunmu.`);
      else setDone('Permintaan terkirim. Admin mentransfer ke rekeningmu.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  let hint = energy
    ? `Langsung masuk. ${formatRupiah(price)} komisi = 1 Energy. Minimal ${formatRupiah(min)}.`
    : `Ditransfer admin ke rekeningmu. Minimal ${formatRupiah(min)}.`;
  if (!energy && pending) hint = `Penarikan ${formatRupiah(affiliate.pending)} sedang diproses admin.`;
  else if (!energy && !hasPayout) hint = 'Isi rekening tujuan dulu.';
  else if (affiliate.available < min) hint = `Komisi bisa ${energy ? 'ditukar' : 'ditarik'} setelah mencapai ${formatRupiah(min)}.`;

  return (
    <form onSubmit={submit} aria-labelledby="withdraw-title">
      <h3 id="withdraw-title" className="text-xs font-extrabold text-ink-800">
        Cairkan komisi jadi
      </h3>
      <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-full bg-paper-200 p-1" role="radiogroup" aria-label="Cairkan komisi jadi">
        {WITHDRAW_KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            role="radio"
            aria-checked={kind === k.id}
            onClick={() => {
              setKind(k.id);
              setError('');
              setDone('');
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-extrabold ${kind === k.id ? 'bg-ink-900 text-white' : 'text-ink-600 hover:text-ink-900'}`}
          >
            <k.icon className="w-3.5 h-3.5" aria-hidden="true" /> {k.label}
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <label htmlFor="withdraw-amount" className="sr-only">
          Jumlah komisi dalam rupiah
        </label>
        <div className="relative flex-1 basis-40">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-extrabold text-ink-500" aria-hidden="true">
            Rp
          </span>
          <NumberInput
            id="withdraw-amount"
            value={amount}
            disabled={!canAsk}
            maxDigits={10}
            placeholder={min.toLocaleString('id-ID')}
            onChange={(v) => {
              setAmount(v);
              setDone('');
            }}
            className="w-full rounded-xl bg-white pl-9 pr-3 py-2.5 text-sm font-extrabold text-ink-900 ring-1 ring-ink-900/25 focus:ring-2 focus:ring-ink-900 outline-none disabled:bg-paper-100 disabled:cursor-not-allowed"
          />
        </div>
        <button
          type="button"
          disabled={!canAsk}
          onClick={() => setAmount(String(affiliate.available))}
          className="sm-press-soft rounded-full bg-paper-200 hover:bg-paper-300 px-3 py-2 text-xs font-extrabold text-ink-800 disabled:opacity-45 disabled:cursor-not-allowed"
        >
          Semua
        </button>
        <button
          type="submit"
          disabled={!canAsk || !(n > 0) || busy}
          className="sm-press inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-4 py-2 text-sm font-extrabold text-white disabled:opacity-45 disabled:cursor-not-allowed"
        >
          {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
          {energy ? 'Tukar' : 'Ajukan'}
        </button>
      </div>
      {energy && n > 0 && (
        <p className="mt-1.5 text-xs font-extrabold text-ink-800">
          Jadi {energyOut.toLocaleString('id-ID')} Energy
          {n % price ? <span className="font-semibold text-ink-500"> (sisa {formatRupiah(n % price)} tetap jadi komisi)</span> : null}
        </p>
      )}
      <p className="mt-1.5 text-[11px] font-semibold text-ink-500">{hint}</p>
      {done && (
        <p className="mt-1 text-xs font-bold text-leaf-700" role="status">
          {done}
        </p>
      )}
      {error && (
        <p className="mt-1 text-xs font-bold text-coral-600" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function Stat({ label, value, sub }) {
  return (
    <div className="rounded-2xl bg-paper-50 border-2 border-ink-900/10 px-4 py-3">
      <p className="text-[11px] font-bold text-ink-600">{label}</p>
      <p className="font-display text-2xl font-extrabold text-ink-900 leading-tight">{value}</p>
      {sub && <p className="text-[11px] font-semibold text-ink-500">{sub}</p>}
    </div>
  );
}

function Dashboard({ data, onChange }) {
  const a = data.affiliate;
  const [tab, setTab] = useState('commissions');
  const toNext = a.nextTier ? a.nextTier.min - a.invited : 0;

  return (
    <div className="space-y-5">
      {a.status === 'suspended' && (
        <p className="flex items-start gap-2 rounded-2xl bg-coral-100 border-2 border-coral-300 px-4 py-3 text-sm font-bold text-coral-600" role="status">
          <Ban className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          Akun afiliasimu sedang dinonaktifkan admin, jadi top up baru tidak menghasilkan komisi. Komisi yang sudah ada tetap bisa ditarik.
          {a.adminNote ? ` Catatan: ${a.adminNote}` : ''}
        </p>
      )}

      <section className="rounded-[24px] bg-paper-50 border-2 border-ink-900/15 p-5 sm:p-6" aria-labelledby="link-title">
        <h2 id="link-title" className="font-display text-lg font-extrabold text-ink-900 flex items-center gap-2">
          <Link2 className="w-5 h-5 text-leaf-700" aria-hidden="true" /> Link afiliasimu
        </h2>
        <p className="text-sm font-semibold text-ink-600 mt-1">Orang yang masuk lewat link ini tercatat sebagai ajakanmu, selama mereka belum pernah isi ulang Energy.</p>
        <div className="mt-3">
          <CopyLink code={a.code} />
        </div>
      </section>

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Stat label="Orang yang sudah isi ulang" value={a.invited.toLocaleString('id-ID')} sub="dihitung untuk naik tingkat" />
        <Stat label="Masuk lewat linkmu" value={a.signups.toLocaleString('id-ID')} sub="termasuk yang belum isi ulang" />
        <Stat label="Komisi sekarang" value={formatRate(a.currentRate)} sub={a.nextTier ? `${toNext.toLocaleString('id-ID')} orang lagi ke ${formatRate(a.nextTier.rate)}` : 'tingkat tertinggi'} />
        <Stat label="Bisa ditarik" value={formatRupiah(a.available)} sub={`total komisi ${formatRupiah(a.earned)}`} />
      </div>

      <section className="rounded-[24px] bg-paper-50 border-2 border-ink-900/15 p-5 sm:p-6" aria-labelledby="ladder-title">
        <h2 id="ladder-title" className="font-display text-lg font-extrabold text-ink-900 flex items-center gap-2">
          <Users className="w-5 h-5 text-leaf-700" aria-hidden="true" /> Tingkat komisimu
        </h2>
        <div className="mt-3">
          <TierLadder baseRate={a.baseRate} tiers={a.tiers} invited={a.invited} />
        </div>
      </section>

      <section className="rounded-[24px] bg-paper-50 border-2 border-ink-900 shadow-pop p-5 sm:p-6 grid gap-6 lg:grid-cols-2" aria-labelledby="money-title">
        <div className="lg:col-span-2 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="money-title" className="font-display text-lg font-extrabold text-ink-900 flex items-center gap-2">
            <Wallet className="w-5 h-5 text-marigold-700" aria-hidden="true" /> Pencairan
          </h2>
          <p className="text-xs font-bold text-ink-600">
            Sudah dicairkan {formatRupiah(a.paid)} · diproses {formatRupiah(a.pending)}
          </p>
        </div>
        <WithdrawForm affiliate={a} limits={data} onDone={onChange} />
        <PayoutForm payout={a.payout} onSaved={onChange} />
      </section>

      <section className="rounded-[24px] bg-paper-50 border-2 border-ink-900/15 p-5 sm:p-6" aria-label="Riwayat afiliasi">
        <div className="inline-flex rounded-full bg-paper-200 p-1" role="tablist" aria-label="Pilih riwayat">
          {[
            ['commissions', `Komisi (${data.commissions.length})`],
            ['withdrawals', `Penarikan (${data.withdrawals.length})`]
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold ${tab === id ? 'bg-ink-900 text-white' : 'text-ink-600 hover:text-ink-900'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === 'commissions' ? (
          data.commissions.length ? (
            <ul className="mt-3 divide-y divide-ink-900/[0.07]">
              {data.commissions.map((c) => (
                <li key={c.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-[13px] font-extrabold text-ink-900 break-all">{c.buyer}</p>
                    <p className="text-[11px] font-semibold text-ink-500">
                      Isi ulang {formatRupiah(c.amount)} · {formatRate(c.rate)} · {formatDateTime(c.createdAt)}
                      {c.firstPurchase ? ' · orang baru' : ''}
                    </p>
                  </div>
                  <p className="text-sm font-extrabold text-leaf-700 shrink-0">+{formatRupiah(c.commission)}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-8 text-center text-sm font-semibold text-ink-500">Belum ada komisi. Bagikan linkmu, komisi muncul di sini saat orang yang kamu ajak isi ulang Energy.</p>
          )
        ) : data.withdrawals.length ? (
          <ul className="mt-3 divide-y divide-ink-900/[0.07]">
            {data.withdrawals.map((w) => (
              <li key={w.id} className="flex items-start justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-[13px] font-extrabold text-ink-900">
                    {w.kind === 'energy'
                      ? `${formatRupiah(w.amount)} ditukar jadi ${(w.energy || 0).toLocaleString('id-ID')} Energy`
                      : `${formatRupiah(w.amount)} ke ${w.method} ${w.accountNumber}`}
                  </p>
                  <p className="text-[11px] font-semibold text-ink-500">
                    Diajukan {formatDateTime(w.requestedAt)}
                    {w.processedAt ? ` · diproses ${formatDateTime(w.processedAt)}` : ''}
                    {w.transferRef ? ` · ref ${w.transferRef}` : ''}
                  </p>
                  {w.adminNote && <p className="text-xs font-semibold text-ink-700 mt-0.5">Catatan admin: {w.adminNote}</p>}
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${WITHDRAW_STATUS[w.kind === 'energy' ? 'energy' : w.status]?.tone}`}>
                  {WITHDRAW_STATUS[w.kind === 'energy' ? 'energy' : w.status]?.label}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-8 text-center text-sm font-semibold text-ink-500">Belum pernah menarik komisi.</p>
        )}
      </section>
    </div>
  );
}

export default function AffiliateView() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    getMyAffiliate()
      .then(setData)
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const a = data?.affiliate;

  return (
    <div className="space-y-5 pb-6">
      <section className="sm-enter rounded-[28px] border-2 border-ink-900 shadow-pop p-5 sm:p-6 bg-gradient-to-br from-leaf-100 via-paper-50 to-marigold-100">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ink-900">Afiliasi ARA</h1>
        <p className="text-sm font-semibold text-ink-600 mt-1 max-w-2xl">Ajak orang memakai ARA, dapat komisi rupiah dari setiap isi ulang Energy mereka.</p>
      </section>

      {error ? (
        <div className="rounded-2xl bg-paper-50 border-2 border-ink-900/10 p-5 text-center">
          <p className="text-sm font-bold text-coral-600">{error}</p>
          <div className="mt-3">
            <RetryButton onClick={load} />
          </div>
        </div>
      ) : !data ? (
        <p className="flex items-center justify-center gap-2 py-16 text-sm font-semibold text-ink-600">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Memuat afiliasi...
        </p>
      ) : !a || a.status === 'rejected' ? (
        <ApplyForm defaults={data.defaults} rejected={a?.status === 'rejected'} adminNote={a?.adminNote} onDone={setData} />
      ) : a.status === 'pending' ? (
        <section className="mx-auto max-w-lg rounded-[28px] bg-paper-50 border-2 border-ink-900 shadow-pop p-6 text-center" aria-live="polite">
          <span className="mx-auto w-12 h-12 rounded-2xl bg-marigold-100 flex items-center justify-center">
            <Hourglass className="w-6 h-6 text-marigold-700" aria-hidden="true" />
          </span>
          <h2 className="font-display text-xl font-extrabold text-ink-900 mt-3">Pendaftaranmu sedang dicek admin</h2>
          <p className="text-sm font-semibold text-ink-600 mt-1">
            Kode <span className="font-mono font-extrabold text-ink-900">{a.code}</span> sudah dipesan untukmu. Link afiliasi aktif setelah disetujui.
          </p>
          <button type="button" onClick={load} className="sm-press-soft mt-4 rounded-full bg-paper-200 hover:bg-paper-300 px-4 py-2 text-xs font-extrabold text-ink-800">
            Cek status
          </button>
        </section>
      ) : (
        <Dashboard data={data} onChange={setData} />
      )}
    </div>
  );
}
