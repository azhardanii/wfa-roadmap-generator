import React, { useState } from 'react';
import { Loader2, Cloud, BatteryCharging, Wallet, Check } from 'lucide-react';
import OrbVisual from './OrbVisual';
import { BrandMark } from './Header';
import { signInWithGoogle } from '../services/supabase';
import { CREDITS } from '../../server/plans.js';

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="w-5 h-5" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

const SAMPLE_TASKS = [
  { text: 'Jalan cepat 20 menit', done: true },
  { text: 'Peregangan 10 menit', done: true },
  { text: 'Tidur sebelum jam 11', done: false }
];

function SamplePlan() {
  return (
    <div className="relative mx-auto w-full max-w-[290px]" aria-label="Contoh impian yang dipecah jadi tugas harian">
      <div className="relative z-10 -rotate-2 rounded-2xl bg-marigold-200 px-4 py-3 shadow-[0_6px_0_0_rgba(16,36,29,0.18)]">
        <span className="absolute -top-2 left-1/2 -translate-x-1/2 w-14 h-4 rounded-sm bg-paper-50/80 rotate-1" aria-hidden="true" />
        <p className="text-[11px] font-extrabold text-ink-600">Impianku</p>
        <p className="font-display text-base font-extrabold text-ink-900 leading-snug">Bisa lari 10 km tanpa berhenti</p>
      </div>
      <div className="relative -mt-1.5 ml-4 rotate-1 rounded-2xl bg-paper-50 px-4 pt-4 pb-3 sm-card-tactile">
        <div className="flex items-center justify-between">
          <p className="text-xs font-extrabold text-ink-800">Tugas hari ini</p>
          <span className="rounded-full bg-paper-200 px-2 py-0.5 text-[10px] font-bold text-ink-600">Contoh</span>
        </div>
        <ul className="mt-2 grid gap-1.5">
          {SAMPLE_TASKS.map((t) => (
            <li key={t.text} className="flex items-center gap-2 text-xs font-semibold text-ink-700">
              <span
                className={`w-4 h-4 shrink-0 rounded-[5px] flex items-center justify-center ${t.done ? 'bg-leaf-600 text-white' : 'ring-2 ring-ink-900/25 bg-white'}`}
                aria-hidden="true"
              >
                {t.done && <Check className="w-3 h-3" strokeWidth={3.5} />}
              </span>
              <span className={t.done ? 'line-through text-ink-500' : ''}>{t.text}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const PERKS = [
  { icon: Cloud, text: 'Catatanmu tersimpan otomatis dan bisa dibuka di HP maupun laptop.' },
  { icon: BatteryCharging, text: `Gratis dipakai. Akun baru langsung dapat ${CREDITS.welcome} Energy untuk mencoba bantuan AI.` },
  { icon: Wallet, text: 'Pernah isi ulang Energy? Masuk dengan email yang sama, Energy-nya langsung muncul.' }
];

export default function LoginScreen() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const start = async () => {
    setBusy(true);
    setError('');
    const { error: err } = await signInWithGoogle();
    if (err) {
      setError('Halaman login Google belum bisa dibuka. Coba lagi sebentar lagi.');
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-paper-100 roadmap-grid-bg flex items-center justify-center p-4 sm:p-8">
      <main className="w-full max-w-4xl grid gap-4 md:grid-cols-[1.08fr_1fr] md:gap-5">
        <section className="sm-enter relative overflow-hidden rounded-[28px] bg-gradient-to-br from-pine-950 via-pine-900 to-pine-800 text-white p-6 sm:p-8 shadow-[0_22px_44px_-22px_rgba(8,28,21,0.7)]">
          <div className="absolute inset-0 roadmap-grid-bg-dark opacity-35 pointer-events-none" aria-hidden="true" />
          <div
            className="absolute inset-x-0 bottom-0 pointer-events-none"
            style={{
              WebkitMaskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.35) 30%, #000 75%)',
              maskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.35) 30%, #000 75%)'
            }}
            aria-hidden="true"
          >
            <OrbVisual size="banner" fit="width" showSun={false} className="w-full" />
          </div>
          <div className="relative flex h-full flex-col">
            <div className="flex items-center gap-2.5">
              <BrandMark className="w-11 h-11 sm-sticker-bob" />
              <span className="font-display text-2xl font-extrabold tracking-tight">Ara</span>
            </div>
            <h1 className="font-display text-[30px] sm:text-[34px] font-extrabold leading-[1.1] mt-6">
              Dari impian
              <br />
              ke jadwal harian.
            </h1>
            <p className="text-sm font-semibold text-paper-100/85 mt-3 leading-relaxed max-w-[34ch]">
              Tulis impianmu, Ara bantu memecahnya jadi langkah kecil. Kamu tinggal centang tugas tiap hari.
            </p>
            <div className="hidden sm:block mt-7 pb-20 md:mt-auto md:pt-8">
              <SamplePlan />
            </div>
            <div className="h-14 sm:hidden" aria-hidden="true" />
          </div>
        </section>

        <section
          className="sm-enter rounded-[28px] bg-paper-50 ring-1 ring-ink-900/[0.07] shadow-[0_12px_32px_-18px_rgba(16,36,29,0.28)] p-6 sm:p-8 flex flex-col justify-center"
          style={{ animationDelay: '90ms' }}
          aria-labelledby="login-title"
        >
          <h2 id="login-title" className="font-display text-2xl font-extrabold text-ink-900">
            Masuk ke Ara
          </h2>
          <p className="text-sm font-semibold text-ink-600 mt-1.5 leading-relaxed">
            Cukup pakai akun Google. Tidak perlu daftar atau mengingat kata sandi baru.
          </p>

          <button
            type="button"
            onClick={start}
            disabled={busy}
            className="sm-press mt-6 w-full inline-flex items-center justify-center gap-2.5 px-4 py-3.5 rounded-full bg-white ring-2 ring-ink-900 shadow-[0_4px_0_0_rgba(16,36,29,0.9)] hover:bg-paper-100 text-[15px] font-extrabold text-ink-900 disabled:opacity-70 disabled:cursor-not-allowed"
          >
            {busy ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <GoogleIcon />}
            {busy ? 'Membuka Google...' : 'Masuk dengan Google'}
          </button>
          {error && (
            <p className="mt-3 rounded-xl bg-coral-100 px-3 py-2 text-xs font-bold text-coral-600 text-center" role="alert">
              {error}
            </p>
          )}

          <ul className="mt-7 grid gap-3.5">
            {PERKS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3">
                <span className="w-8 h-8 shrink-0 rounded-xl bg-pine-100 text-pine-700 flex items-center justify-center">
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="text-[13px] font-semibold text-ink-700 leading-relaxed pt-1">{text}</span>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
