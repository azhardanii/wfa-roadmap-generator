import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Coins, BatteryCharging, Copy, Check, ExternalLink, Loader2, RefreshCw, ArrowLeft, Clock, AlertTriangle, Pencil, TicketPercent } from 'lucide-react';
import confetti from 'canvas-confetti';
import { getBillingOptions, getPaymentMethods, createCreditCheckout, getCreditOrder, formatRupiah, newIntentId } from '../services/billing';
import { claimVoucher } from '../services/accountApi';
import NumberInput from './NumberInput';

const COST_LABELS = {
  roadmap: 'Generate roadmap',
  vision_roadmaps_insight: 'Evaluasi roadmap vision',
  reschedule: 'Susun ulang jadwal',
  global_insight: 'Insight keseluruhan',
  vision_insight: 'Cek realistis vision',
  phase_insight: 'Insight fase',
  refine_step: 'Bantu AI per langkah',
  habit_from_task: 'Habit dari task roadmap',
  habits_from_goal: 'Habit dari impian vision (per habit)',
  habit_insight: 'Insight habit'
};
const POLL_MS = 4000;
const WIDE_METHODS = new Set(['SQ', 'FT']);
const METHOD_RANK = { SQ: 0, FT: 2 };
const sortMethods = (items) => [...items].sort((a, b) => (METHOD_RANK[a.code] ?? 1) - (METHOD_RANK[b.code] ?? 1));
const OPEN = new Set(['CREATING', 'PROCESSING', 'PENDING']);

function useCountdown(iso) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!iso) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [iso]);
  if (!iso) return null;
  const left = Math.max(0, Date.parse(iso) - now);
  const h = Math.floor(left / 3600000);
  const m = Math.floor((left % 3600000) / 60000);
  const s = Math.floor((left % 60000) / 1000);
  return { left, label: h > 0 ? `${h} jam ${m} menit` : `${m}:${String(s).padStart(2, '0')}` };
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
          // clipboard blocked: the number stays selectable
        }
      }}
      className="sm-press-soft inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-paper-200 hover:bg-paper-300 text-xs font-extrabold text-ink-800"
    >
      {done ? <Check className="w-3.5 h-3.5 text-leaf-700" /> : <Copy className="w-3.5 h-3.5" />} {done ? 'Disalin' : label}
    </button>
  );
}

function QrImage({ value }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let alive = true;
    import('qrcode').then(({ default: QRCode }) =>
      QRCode.toDataURL(value, { margin: 1, width: 260, errorCorrectionLevel: 'M' }).then((url) => alive && setSrc(url))
    );
    return () => {
      alive = false;
    };
  }, [value]);
  return (
    <div className="w-[220px] h-[220px] mx-auto rounded-2xl bg-white p-2.5 ring-1 ring-ink-900/10 flex items-center justify-center">
      {src ? <img src={src} alt="Kode QRIS" className="w-full h-full" /> : <Loader2 className="w-6 h-6 animate-spin text-ink-400" />}
    </div>
  );
}

/** Waiting for payment: QR code, virtual account number or e-wallet link, checked automatically. */
function PayView({ order, method, onBack, onCheck, checking }) {
  const countdown = useCountdown(order.expiresAt);
  const flow = method?.flow || (order.qrString ? 'qr' : order.vaNumber ? 'va_number' : 'redirect');
  const total = order.grandTotal ?? order.price;

  return (
    <div className="mt-1">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-xs font-extrabold text-ink-500 hover:text-ink-800">
        <ArrowLeft className="w-3.5 h-3.5" /> Ganti paket atau metode
      </button>
      <div className="mt-3 text-center">
        <p className="text-xs font-bold text-ink-500">
          {order.credits.toLocaleString('id-ID')} Energy · {method?.name || order.method}
        </p>
        <p className="font-display text-3xl font-extrabold text-ink-900 mt-0.5">{formatRupiah(total)}</p>
        {order.bonus > 0 && (
          <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-leaf-100 px-2.5 py-0.5 text-xs font-extrabold text-leaf-700">
            <TicketPercent className="w-3.5 h-3.5" aria-hidden="true" /> +{order.bonus.toLocaleString('id-ID')} Energy bonus voucher {order.voucherCode} setelah bayar
          </p>
        )}
        {countdown && (
          <p className={`mt-1 inline-flex items-center gap-1 text-xs font-bold ${countdown.left < 5 * 60000 ? 'text-coral-600' : 'text-ink-500'}`}>
            <Clock className="w-3.5 h-3.5" /> Bayar dalam {countdown.label}
          </p>
        )}
      </div>

      <div className="mt-4">
        {flow === 'qr' && order.qrString ? (
          <>
            <QrImage value={order.qrString} />
            <p className="text-xs font-semibold text-ink-600 text-center mt-2.5 leading-relaxed">
              Scan pakai m-banking atau e-wallet apa pun (GoPay, OVO, DANA, ShopeePay, BCA, dll).
            </p>
          </>
        ) : order.vaNumber ? (
          <div className="rounded-2xl bg-paper-100/80 p-4 text-center">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-ink-500">
              {order.method === 'FT' ? 'Kode bayar di kasir' : `Nomor ${method?.name || 'virtual account'}`}
            </p>
            <p className="font-mono text-2xl font-extrabold text-ink-900 tracking-wider mt-1 select-all break-all">{order.vaNumber}</p>
            <div className="mt-2.5 flex justify-center gap-2">
              <CopyButton text={order.vaNumber} label="Salin nomor" />
              <CopyButton text={String(total)} label="Salin nominal" />
            </div>
            <p className="text-[11px] font-semibold text-ink-500 mt-2.5">Transfer tepat {formatRupiah(total)}.</p>
          </div>
        ) : order.paymentUrl ? (
          <a
            href={order.paymentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="sm-press w-full inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-full bg-ink-900 text-white text-sm font-extrabold"
          >
            Bayar dengan {method?.name || 'e-wallet'} <ExternalLink className="w-4 h-4 opacity-70" />
          </a>
        ) : (
          <p className="text-sm font-semibold text-ink-600 text-center">Menyiapkan instruksi pembayaran...</p>
        )}
        {order.paymentUrl && flow !== 'redirect' && (
          <a
            href={order.paymentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 flex justify-center items-center gap-1 text-[11px] font-bold text-ink-500 hover:text-ink-800"
          >
            Buka halaman pembayaran <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>

      <div className="mt-4 rounded-2xl bg-leaf-100/70 px-3 py-2.5 flex items-center gap-2 text-xs font-bold text-leaf-700">
        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
        Menunggu pembayaran. Energy masuk otomatis begitu terbayar, jendela ini boleh ditutup.
      </div>
      <button
        type="button"
        disabled={checking}
        onClick={onCheck}
        className="sm-press-soft mt-2 w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-paper-200 hover:bg-paper-300 text-ink-800 text-sm font-extrabold disabled:opacity-60"
      >
        <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} /> Saya sudah bayar
      </button>
    </div>
  );
}

function VoucherView({ onBack, onClaimed, onClose, onPurchase }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [claimed, setClaimed] = useState(null);
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const r = await claimVoucher(code.trim());
      // A purchase voucher is attached to the next top-up; its bonus arrives after payment.
      if (r.kind === 'purchase') {
        onPurchase?.(r);
        return;
      }
      setClaimed(r);
      confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 }, zIndex: 90, disableForReducedMotion: true });
      await onClaimed?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (claimed) {
    return (
      <div className="text-center py-4">
        <span className="w-14 h-14 mx-auto rounded-full bg-leaf-100 flex items-center justify-center text-3xl" aria-hidden="true">
          🎟️
        </span>
        <h2 id="topup-title" className="font-display text-2xl font-extrabold text-ink-900 mt-3">
          +{Number(claimed.energy).toLocaleString('id-ID')} Energy masuk
        </h2>
        <p className="text-sm font-semibold text-ink-600 mt-1">
          Voucher {claimed.code} terpakai. Energy Kamu sekarang <span className="font-extrabold text-ink-900">{Number(claimed.balance).toLocaleString('id-ID')}</span>.
        </p>
        <button type="button" onClick={onClose} className="sm-press mt-5 px-6 py-2.5 rounded-full bg-ink-900 text-white text-sm font-extrabold">
          Lanjut pakai Ara
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit}>
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-xs font-extrabold text-ink-500 hover:text-ink-800">
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /> Kembali ke isi ulang
      </button>
      <div className="mt-3 flex items-center gap-3 pr-8">
        <span className="w-11 h-11 shrink-0 rounded-full bg-marigold-200 text-marigold-700 flex items-center justify-center">
          <TicketPercent className="w-6 h-6" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 id="topup-title" className="font-display text-xl font-extrabold text-ink-900 leading-tight">
            Pakai kode voucher
          </h2>
          <p className="text-xs font-semibold text-ink-500 mt-0.5">Satu voucher sekali per akun. Voucher bonus pembelian dipasang ke isi ulang berikutnya.</p>
        </div>
      </div>
      <label htmlFor="topup-voucher" className="block mt-4 text-xs font-extrabold text-ink-700">
        Kode voucher
      </label>
      <input
        ref={inputRef}
        id="topup-voucher"
        value={code}
        onChange={(e) => {
          setCode(e.target.value.toUpperCase().replace(/\s/g, ''));
          setError('');
        }}
        maxLength={32}
        placeholder="Contoh: ENERGYARA"
        autoComplete="off"
        spellCheck={false}
        className="mt-1 w-full rounded-xl bg-white px-3 py-3 font-mono text-base font-bold tracking-wide text-ink-900 placeholder:font-sans placeholder:tracking-normal placeholder:text-ink-400 ring-1 ring-ink-900/25 focus:ring-2 focus:ring-ink-900 outline-none"
      />
      {error && (
        <p className="mt-2 text-xs font-bold text-coral-600" role="alert">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={!code.trim() || busy}
        className="sm-press mt-4 w-full inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-full bg-ink-900 text-white text-sm font-extrabold disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <TicketPercent className="w-4 h-4 text-marigold-300" aria-hidden="true" />}
        {busy ? 'Mengecek kode...' : 'Pakai voucher'}
      </button>
    </form>
  );
}

/** Credit top-up: pick a pack, pick a payment method, pay inside the app. */
export default function UpgradeDialog({ detail = {}, account, onClose, onRefresh }) {
  const [options, setOptions] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState('p100');
  const [custom, setCustom] = useState('200');
  const [methods, setMethods] = useState(null);
  const [methodsError, setMethodsError] = useState('');
  const [methodCode, setMethodCode] = useState('SQ');
  const [order, setOrder] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [voucherOpen, setVoucherOpen] = useState(false);
  const [voucher, setVoucher] = useState(null);
  const intentRef = useRef(null);
  const balance = account?.credits?.balance ?? detail.credits?.balance ?? 0;
  const dailyHit = detail.code === 'daily_limit';

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    getBillingOptions()
      .then((o) => {
        setOptions(o);
        if (o.pending) setOrder(o.pending);
      })
      .catch((err) => setLoadError(err.message));
  }, []);

  const pricing = options?.pricing;
  const quote = useMemo(() => {
    if (!pricing) return null;
    if (selected !== 'custom') {
      const p = pricing.packs.find((x) => x.id === selected);
      return p ? { credits: p.credits, price: p.price, valid: true } : null;
    }
    const n = Math.floor(Number(custom));
    const { min, max, step = 1 } = pricing.custom;
    const valid = Number.isFinite(n) && n >= min && n <= max && (step <= 1 || n % step === 0);
    return { credits: n || 0, price: (n || 0) * pricing.pricePerCredit, valid };
  }, [pricing, selected, custom]);

  // Fees depend on the amount; reload the method list when it changes.
  useEffect(() => {
    if (!quote?.valid || !options?.configured) return undefined;
    let alive = true;
    const t = setTimeout(
      () => {
        setMethodsError('');
        getPaymentMethods(quote.price)
          .then((m) => alive && setMethods(m))
          .catch((err) => alive && setMethodsError(err.message));
      },
      selected === 'custom' ? 400 : 0
    );
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [quote?.price, quote?.valid, options?.configured, selected]);

  // A new choice is a new buyer intent; a retry of the same choice reuses it.
  useEffect(() => {
    intentRef.current = null;
  }, [selected, custom, methodCode, voucher]);

  const method = methods?.items?.find((m) => m.code === methodCode) || null;
  const orderMethod = order ? methods?.items?.find((m) => m.code === order.method) || null : null;
  const fee = method && !methods?.feePaidBySeller ? method.fee : 0;
  const belowVoucherMin = Boolean(voucher && quote?.valid && quote.price < (voucher.minSpend || 0));

  const finishPaid = useCallback(
    async (o) => {
      setOrder(o);
      confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 }, zIndex: 90 });
      await onRefresh?.();
    },
    [onRefresh]
  );

  const check = useCallback(async () => {
    if (!order?.id) return;
    setChecking(true);
    try {
      const { order: next } = await getCreditOrder(order.id);
      if (next.status === 'PAID' && order.status !== 'PAID') await finishPaid(next);
      else setOrder(next);
    } catch {
      // keep waiting; the next poll tries again
    } finally {
      setChecking(false);
    }
  }, [order, finishPaid]);

  // Poll while the order is open and the tab is visible.
  useEffect(() => {
    if (!order || !OPEN.has(order.status)) return undefined;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') check();
    }, POLL_MS);
    return () => clearInterval(t);
  }, [order, check]);

  const pay = async () => {
    if (!quote?.valid || !method || busy || belowVoucherMin) return;
    setBusy(true);
    setError('');
    intentRef.current = intentRef.current || newIntentId();
    try {
      const body = {
        method: method.code,
        intentId: intentRef.current,
        ...(selected === 'custom' ? { credits: quote.credits } : { packId: selected }),
        ...(voucher ? { voucherCode: voucher.code } : {})
      };
      const { order: created } = await createCreditCheckout(body);
      intentRef.current = null;
      if (created.status === 'PAID') await finishPaid(created);
      else setOrder(created);
    } catch (err) {
      setError(err.message);
      if (!err.retryable) intentRef.current = null;
    } finally {
      setBusy(false);
    }
  };

  const costs = account?.costs || {};
  const paid = order?.status === 'PAID';
  const closedOrder = order && (order.status === 'EXPIRED' || order.status === 'FAILED');

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="topup-title">
      <button type="button" className="absolute inset-0 bg-ink-900/45 backdrop-blur-[2px]" aria-label="Tutup" onClick={onClose} />
      <div className="relative w-full max-w-lg flex flex-col max-h-[92vh] overflow-hidden rounded-[28px] bg-paper-50 shadow-[0_24px_60px_-20px_rgba(8,28,21,0.6)] sm-live-pop">
        <button type="button" onClick={onClose} className="absolute right-3 top-3 z-10 p-1.5 rounded-full bg-paper-50/90 hover:bg-paper-200 text-ink-500" aria-label="Tutup">
          <X className="w-4 h-4" />
        </button>
        <div className="scroll-inset min-h-0 overflow-y-auto overscroll-contain my-2 mr-1.5 py-3 pl-5 pr-3.5 sm:py-4 sm:pl-6 sm:pr-[18px]">

        {voucherOpen ? (
          <VoucherView
            onBack={() => setVoucherOpen(false)}
            onClaimed={onRefresh}
            onClose={onClose}
            onPurchase={(v) => {
              setVoucher(v);
              setVoucherOpen(false);
            }}
          />
        ) : paid ? (
          <div className="text-center py-4">
            <span className="w-14 h-14 mx-auto rounded-full bg-leaf-100 flex items-center justify-center text-3xl">🎉</span>
            <h2 id="topup-title" className="font-display text-2xl font-extrabold text-ink-900 mt-3">
              +{(order.credits + (order.bonus || 0)).toLocaleString('id-ID')} Energy masuk
            </h2>
            {order.bonus > 0 && (
              <p className="text-xs font-extrabold text-leaf-700 mt-1">
                {order.credits.toLocaleString('id-ID')} isi ulang + {order.bonus.toLocaleString('id-ID')} bonus voucher {order.voucherCode}
              </p>
            )}
            <p className="text-sm font-semibold text-ink-600 mt-1">
              Energy Kamu sekarang <span className="font-extrabold text-ink-900">{(order.balance ?? balance).toLocaleString('id-ID')}</span>. Terima kasih!
            </p>
            <button type="button" onClick={onClose} className="sm-press mt-5 px-6 py-2.5 rounded-full bg-ink-900 text-white text-sm font-extrabold">
              Lanjut pakai Ara
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 pr-8">
              <span className="w-11 h-11 shrink-0 rounded-full bg-marigold-200 text-marigold-700 flex items-center justify-center text-xl">
                {dailyHit ? '⏳' : <BatteryCharging className="w-6 h-6" aria-hidden="true" />}
              </span>
              <div className="min-w-0">
                <h2 id="topup-title" className="font-display text-xl font-extrabold text-ink-900 leading-tight">
                  {dailyHit ? 'Istirahat dulu, ya' : detail.code ? 'Energy kamu kurang' : 'Isi ulang Energy'}
                </h2>
                <p className="text-xs font-bold text-ink-500 mt-0.5 inline-flex items-center gap-1">
                  <BatteryCharging className="w-3.5 h-3.5 text-marigold-600" aria-hidden="true" /> Energy Kamu: {balance.toLocaleString('id-ID')}
                </p>
              </div>
            </div>
            {!dailyHit && !(order && !closedOrder) && voucher && (
              <div className="mt-4 flex items-center gap-2.5 rounded-2xl bg-leaf-100 px-3 py-2.5 ring-1 ring-leaf-600/30">
                <TicketPercent className="w-5 h-5 shrink-0 text-leaf-700" aria-hidden="true" />
                <span className="min-w-0 flex-1 text-sm font-extrabold text-ink-900">
                  {voucher.code}: +{Number(voucher.energy).toLocaleString('id-ID')} Energy setelah bayar
                  {voucher.minSpend > 0 && <span className="block text-[11px] font-semibold text-ink-600">Isi ulang minimal {formatRupiah(voucher.minSpend)}</span>}
                </span>
                <button type="button" onClick={() => setVoucher(null)} className="shrink-0 rounded-full px-3 py-1 text-xs font-extrabold text-ink-700 ring-1 ring-ink-900/20 hover:bg-white">
                  Lepas
                </button>
              </div>
            )}
            {!dailyHit && !(order && !closedOrder) && !voucher && (
              <button
                type="button"
                onClick={() => setVoucherOpen(true)}
                className="sm-press-soft mt-4 w-full flex items-center gap-2.5 rounded-2xl border-2 border-dashed border-marigold-500/70 bg-marigold-100/60 hover:bg-marigold-100 px-3 py-2.5 text-left"
              >
                <TicketPercent className="w-5 h-5 shrink-0 text-marigold-700" aria-hidden="true" />
                <span className="min-w-0 flex-1 text-sm font-extrabold text-ink-900">Punya kode voucher?</span>
                <span className="shrink-0 rounded-full bg-ink-900 px-3 py-1 text-xs font-extrabold text-white">Pakai</span>
              </button>
            )}
            {detail.error && <p className="text-sm font-semibold text-ink-600 mt-3 leading-relaxed">{detail.error}</p>}
            {detail.code && (
              <p className="mt-2 rounded-2xl bg-leaf-100/70 px-3 py-2 text-xs font-bold text-leaf-700 leading-relaxed">
                Tanpa Energy pun, semua yang lain tetap jalan: centang tugas, edit roadmap, kalender, dan vision board.
              </p>
            )}

            {dailyHit ? null : loadError ? (
              <p className="mt-4 text-sm font-semibold text-coral-600">{loadError}</p>
            ) : !options ? (
              <div className="mt-6 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-ink-400" />
              </div>
            ) : !options.configured ? (
              <p className="mt-4 rounded-2xl bg-paper-100 p-3 text-sm font-semibold text-ink-600">Isi ulang Energy belum dibuka. Coba lagi nanti.</p>
            ) : order && !closedOrder ? (
              <PayView order={order} method={orderMethod} onBack={() => setOrder(null)} onCheck={check} checking={checking} />
            ) : (
              <>
                {closedOrder && (
                  <p className="mt-3 rounded-2xl bg-coral-600/10 px-3 py-2 text-xs font-bold text-coral-600 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" /> {order.error || 'Pembayaran sebelumnya tidak selesai.'} Buat pembayaran baru di bawah.
                  </p>
                )}

                <div className="mt-5 grid grid-cols-2 gap-x-2 gap-y-5">
                  {[pricing.packs[0]?.id, 'custom', ...pricing.packs.slice(1).map((p) => p.id)].filter(Boolean).map((id) => {
                    if (id === 'custom') {
                      const on = selected === 'custom';
                      return (
                        <label
                          key="custom"
                          htmlFor="custom-credits"
                          className={`block rounded-2xl p-3 cursor-text ${on ? 'bg-marigold-100 ring-2 ring-ink-900' : 'bg-paper-100/80 ring-1 ring-ink-900/10 hover:ring-ink-900/30'}`}
                        >
                          <span className="block text-xs font-extrabold text-ink-700">Isi Energy Sendiri</span>
                          <span className="mt-1.5 flex items-center gap-1.5 rounded-xl bg-white px-2.5 py-1.5 ring-1 ring-ink-900/25 focus-within:ring-2 focus-within:ring-ink-900">
                            <NumberInput
                              id="custom-credits"
                              value={custom}
                              maxDigits={6}
                              placeholder={pricing.custom.min.toLocaleString('id-ID')}
                              onFocus={() => setSelected('custom')}
                              onChange={setCustom}
                              aria-label="Jumlah Energy"
                              className="w-full min-w-0 bg-transparent font-display text-lg font-extrabold text-ink-900 outline-none"
                            />
                            <Pencil className="w-3.5 h-3.5 shrink-0 text-ink-400" aria-hidden="true" />
                          </span>
                          <span className="mt-1 block text-sm font-extrabold text-ink-800">
                            {on && !quote?.valid ? (
                              <span className="text-[11px] text-coral-600">
                                {(Number(custom) || 0) > pricing.custom.max
                                  ? `Maks. ${pricing.custom.max.toLocaleString('id-ID')} Energy`
                                  : `Min. ${pricing.custom.min.toLocaleString('id-ID')} Energy (${formatRupiah(pricing.custom.min * pricing.pricePerCredit)})`}
                              </span>
                            ) : (
                              formatRupiah((Number(custom) || 0) * pricing.pricePerCredit)
                            )}
                          </span>
                        </label>
                      );
                    }
                    const p = pricing.packs.find((x) => x.id === id);
                    const save = p.credits * pricing.pricePerCredit - p.price;
                    const on = selected === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelected(p.id)}
                        aria-pressed={on}
                        className={`relative text-left rounded-2xl p-3 transition-shadow ${on ? 'bg-marigold-100 ring-2 ring-ink-900' : 'bg-paper-100/80 ring-1 ring-ink-900/10 hover:ring-ink-900/30'}`}
                      >
                        {save > 0 && (
                          <span className="absolute -top-2.5 right-2 rounded-full bg-leaf-600 text-white text-[10px] font-extrabold px-2 py-0.5">
                            Hemat {formatRupiah(save)}
                          </span>
                        )}
                        <p className="font-display text-lg font-extrabold text-ink-900">
                          {p.credits.toLocaleString('id-ID')} <span className="text-xs font-bold text-ink-500">Energy</span>
                        </p>
                        <p className="text-sm font-extrabold text-ink-800">{formatRupiah(p.price)}</p>
                        {save > 0 && <p className="text-[11px] font-semibold text-ink-400 line-through">{formatRupiah(p.credits * pricing.pricePerCredit)}</p>}
                      </button>
                    );
                  })}
                </div>

                <p className="mt-5 text-xs font-extrabold text-ink-700">Bayar pakai</p>
                {methodsError ? (
                  <p className="mt-1 text-xs font-semibold text-coral-600">{methodsError}</p>
                ) : !methods ? (
                  <div className="mt-2 flex justify-center">
                    <Loader2 className="w-5 h-5 animate-spin text-ink-400" />
                  </div>
                ) : (
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                    {sortMethods(methods.items).map((m) => {
                      const on = m.code === methodCode;
                      return (
                        <button
                          key={m.code}
                          type="button"
                          onClick={() => setMethodCode(m.code)}
                          aria-pressed={on}
                          className={`${WIDE_METHODS.has(m.code) ? 'col-span-2' : ''} flex items-center gap-2 rounded-xl px-2.5 py-2 text-left ${on ? 'bg-marigold-100 ring-2 ring-ink-900' : 'bg-paper-100/70 ring-1 ring-ink-900/10 hover:ring-ink-900/30'}`}
                        >
                          <span className="w-10 h-7 shrink-0 rounded-md bg-white flex items-center justify-center overflow-hidden">
                            {m.image ? <img src={m.image} alt="" className="max-w-[34px] max-h-[22px] object-contain" loading="lazy" /> : <Coins className="w-4 h-4 text-ink-400" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs font-extrabold text-ink-900 leading-snug break-words">{m.name.replace(' Virtual Account', ' VA')}</span>
                            {!methods.feePaidBySeller && <span className="block text-[10px] font-semibold text-ink-500">biaya {formatRupiah(m.fee)}</span>}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {belowVoucherMin && (
                  <p className="mt-3 text-xs font-bold text-coral-600">
                    Voucher {voucher.code} berlaku untuk isi ulang minimal {formatRupiah(voucher.minSpend)}. Pilih paket yang lebih besar atau lepas vouchernya.
                  </p>
                )}
                {error && <p className="mt-3 text-xs font-bold text-coral-600">{error}</p>}

                <button
                  type="button"
                  disabled={!quote?.valid || !method || busy || belowVoucherMin}
                  onClick={pay}
                  className="sm-press mt-4 w-full inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-full bg-ink-900 text-white text-sm font-extrabold disabled:opacity-50"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <BatteryCharging className="w-4 h-4 text-marigold-300" aria-hidden="true" />}
                  {quote?.valid ? `Bayar ${formatRupiah(quote.price + fee)}` : 'Pilih jumlah Energy'}
                </button>
                <p className="mt-2 text-[11px] font-semibold text-ink-500 text-center leading-relaxed">
                  Energy masuk ke akun {options.email}.
                </p>

                {Object.keys(costs).length > 0 && (
                  <details className="mt-3 rounded-2xl bg-paper-100/70 px-3 py-2">
                    <summary className="text-[11px] font-extrabold text-ink-600 cursor-pointer">Energy yang terpakai per bantuan AI</summary>
                    <ul className="mt-1.5 grid gap-1 pb-1">
                      {Object.entries(costs)
                        .sort((a, b) => b[1] - a[1])
                        .map(([k, v]) => (
                          <li key={k} className="flex items-center justify-between text-xs font-semibold text-ink-700">
                            <span>{COST_LABELS[k] || k}</span>
                            <span className="font-extrabold text-ink-900">{v.toLocaleString('id-ID')} Energy</span>
                          </li>
                        ))}
                    </ul>
                  </details>
                )}
              </>
            )}
            <button type="button" onClick={onClose} className="mt-3 w-full rounded-full py-2.5 text-sm font-extrabold text-ink-600 hover:bg-paper-200 hover:text-ink-900">
              Nanti saja
            </button>
          </>
        )}
        </div>
      </div>
    </div>,
    document.body
  );
}
