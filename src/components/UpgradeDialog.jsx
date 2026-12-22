import React, { useEffect, useRef, useState } from 'react';
import { X, Coins, ExternalLink, RefreshCw } from 'lucide-react';
import { UPGRADE_URL } from '../services/supabase';

const COST_LABELS = {
  roadmap: 'Generate roadmap',
  vision_roadmaps_insight: 'Evaluasi roadmap vision',
  global_insight: 'Insight keseluruhan',
  vision_insight: 'Cek realistis vision',
  phase_insight: 'Insight fase',
  refine_step: 'Bantu AI per langkah'
};

/** Top-up dialog: shown when an AI action lacks credits, or from the account menu. */
export default function UpgradeDialog({ detail = {}, account, onClose, onRefresh }) {
  const [checking, setChecking] = useState(false);
  const balance = account?.credits?.balance ?? detail.credits?.balance ?? 0;
  const dailyHit = detail.code === 'daily_limit';
  const email = account?.user?.email;
  const costs = account?.costs || {};
  const startBalance = useRef(balance);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Credits arrived after a purchase: close when the needed amount is there.
  useEffect(() => {
    if (balance > startBalance.current && (!detail.cost || balance >= detail.cost)) onClose();
  }, [balance, detail.cost, onClose]);

  const freeDate = account?.credits?.nextFreeTopUpAt
    ? new Date(account.credits.nextFreeTopUpAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'long' })
    : null;

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="topup-title">
      <button type="button" className="absolute inset-0 bg-ink-900/45 backdrop-blur-[2px]" aria-label="Tutup" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-[28px] bg-paper-50 shadow-[0_24px_60px_-20px_rgba(8,28,21,0.6)] p-5 sm:p-6 sm-live-pop max-h-[92vh] overflow-y-auto">
        <button type="button" onClick={onClose} className="absolute right-3 top-3 p-1.5 rounded-full hover:bg-paper-200 text-ink-500" aria-label="Tutup">
          <X className="w-4 h-4" />
        </button>

        <span className="w-12 h-12 rounded-full bg-marigold-200 flex items-center justify-center text-2xl">{dailyHit ? '⏳' : '🪙'}</span>
        <h2 id="topup-title" className="font-display text-xl font-extrabold text-ink-900 mt-3">
          {dailyHit ? 'Istirahat dulu, ya' : detail.code ? 'Kreditmu kurang' : 'Isi ulang kredit'}
        </h2>
        <p className="text-sm font-semibold text-ink-600 mt-1.5 leading-relaxed">
          {detail.error || 'Ara gratis selamanya. Kredit hanya dipakai saat kamu meminta AI membuat roadmap atau insight.'}
        </p>
        <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-extrabold text-ink-800 bg-paper-200/80 rounded-full px-2.5 py-1">
          <Coins className="w-3.5 h-3.5 text-marigold-600" /> Saldo: {balance} kredit
        </p>

        {!dailyHit && (
          <>
            {Object.keys(costs).length > 0 && (
              <div className="mt-4 rounded-2xl bg-paper-100/80 p-3">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-ink-500">Biaya per aksi AI</p>
                <ul className="mt-1.5 grid grid-cols-1 gap-1">
                  {Object.entries(costs)
                    .sort((a, b) => b[1] - a[1])
                    .map(([k, v]) => (
                      <li key={k} className="flex items-center justify-between text-xs font-semibold text-ink-700">
                        <span>{COST_LABELS[k] || k}</span>
                        <span className="font-extrabold text-ink-900">{v} kredit</span>
                      </li>
                    ))}
                </ul>
                {freeDate && account?.credits?.monthlyFree > 0 && (
                  <p className="text-[11px] font-semibold text-ink-500 mt-2">
                    Gratis {account.credits.monthlyFree} kredit lagi mulai {freeDate} kalau saldomu di bawah itu.
                  </p>
                )}
              </div>
            )}

            <div className="mt-3 rounded-2xl bg-marigold-100/70 p-3 text-xs font-semibold text-ink-700 leading-relaxed">
              Saat checkout di Lynk.id, pakai email yang sama dengan akun Google-mu
              {email ? (
                <>
                  : <span className="font-extrabold text-ink-900 break-all">{email}</span>
                </>
              ) : null}
              . Kredit masuk otomatis setelah pembayaran berhasil.
            </div>

            <div className="mt-4 flex flex-col sm:flex-row gap-2">
              {UPGRADE_URL ? (
                <a
                  href={UPGRADE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sm-press flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-ink-900 text-white text-sm font-extrabold"
                >
                  <Coins className="w-4 h-4 text-marigold-300" /> Beli kredit <ExternalLink className="w-3.5 h-3.5 opacity-70" />
                </a>
              ) : (
                <span className="flex-1 text-center px-4 py-2.5 rounded-full bg-paper-200 text-ink-500 text-sm font-extrabold">Link pembelian belum diatur</span>
              )}
              <button
                type="button"
                disabled={checking}
                onClick={async () => {
                  setChecking(true);
                  await onRefresh?.();
                  setChecking(false);
                }}
                className="sm-press-soft inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-paper-200 hover:bg-paper-300 text-ink-800 text-sm font-extrabold disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} /> Sudah bayar? Cek saldo
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
