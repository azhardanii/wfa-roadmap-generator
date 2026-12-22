import React, { useEffect, useRef, useState } from 'react';
import { X, Sparkles, ExternalLink, RefreshCw, Check } from 'lucide-react';
import { UPGRADE_URL } from '../services/supabase';

const PERKS = ['Kredit AI jauh lebih banyak tiap bulan', 'Generate roadmap & insight tanpa khawatir habis', 'Semua fitur Ara terbuka'];

/** Shown when an AI action is refused for lack of credits, or from the account menu. */
export default function UpgradeDialog({ detail = {}, account, onClose, onRefresh }) {
  const [checking, setChecking] = useState(false);
  const isPro = account?.plan === 'pro';
  const credits = detail.credits || account?.credits;
  const dailyHit = detail.code === 'daily_limit';
  const email = account?.user?.email;
  const wasPro = useRef(isPro);

  // Payment just went through: nothing left to sell, close.
  useEffect(() => {
    if (isPro && !wasPro.current) onClose();
    wasPro.current = isPro;
  }, [isPro, onClose]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const resetLabel = credits?.resetsAt
    ? new Date(credits.resetsAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'long' })
    : null;

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="upgrade-title">
      <button type="button" className="absolute inset-0 bg-ink-900/45 backdrop-blur-[2px]" aria-label="Tutup" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-[28px] bg-paper-50 shadow-[0_24px_60px_-20px_rgba(8,28,21,0.6)] p-5 sm:p-6 sm-live-pop">
        <button type="button" onClick={onClose} className="absolute right-3 top-3 p-1.5 rounded-full hover:bg-paper-200 text-ink-500" aria-label="Tutup">
          <X className="w-4 h-4" />
        </button>

        <span className="w-12 h-12 rounded-full bg-marigold-200 flex items-center justify-center text-2xl">{dailyHit ? '⏳' : '✨'}</span>
        <h2 id="upgrade-title" className="font-display text-xl font-extrabold text-ink-900 mt-3">
          {dailyHit ? 'Istirahat dulu, ya' : isPro ? 'Kredit bulan ini habis' : 'Pakai Ara lebih leluasa'}
        </h2>
        <p className="text-sm font-semibold text-ink-600 mt-1.5 leading-relaxed">
          {detail.error ||
            (isPro
              ? 'Kredit AI-mu untuk bulan ini sudah terpakai semua.'
              : 'Paket Gratis punya kredit AI terbatas tiap bulan. Upgrade ke Pro supaya bisa generate dan minta insight lebih banyak.')}
        </p>
        {credits && (
          <p className="text-xs font-bold text-ink-500 mt-2">
            Sisa kredit: {credits.remaining} dari {credits.limit}
            {resetLabel ? ` · terisi ulang ${resetLabel}` : ''}
          </p>
        )}

        {!isPro && !dailyHit && (
          <>
            <ul className="mt-4 space-y-1.5">
              {PERKS.map((p) => (
                <li key={p} className="flex items-start gap-2 text-sm font-semibold text-ink-800">
                  <span className="mt-0.5 w-4 h-4 rounded-full bg-leaf-200 flex items-center justify-center shrink-0">
                    <Check className="w-2.5 h-2.5 text-leaf-700 stroke-[3]" />
                  </span>
                  {p}
                </li>
              ))}
            </ul>

            <div className="mt-4 rounded-2xl bg-marigold-100/70 p-3 text-xs font-semibold text-ink-700 leading-relaxed">
              Saat checkout di Lynk.id, pakai email yang sama dengan akun Google-mu
              {email ? (
                <>
                  : <span className="font-extrabold text-ink-900 break-all">{email}</span>
                </>
              ) : null}
              . Paket aktif otomatis setelah pembayaran berhasil.
            </div>

            <div className="mt-4 flex flex-col sm:flex-row gap-2">
              {UPGRADE_URL ? (
                <a
                  href={UPGRADE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sm-press flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-ink-900 text-white text-sm font-extrabold"
                >
                  <Sparkles className="w-4 h-4 text-marigold-300" /> Upgrade ke Pro <ExternalLink className="w-3.5 h-3.5 opacity-70" />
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
                <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} /> Sudah bayar? Cek lagi
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
