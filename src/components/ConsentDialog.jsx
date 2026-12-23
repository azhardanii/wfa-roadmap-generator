import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, ShieldCheck, Trash2 } from 'lucide-react';
import { LEGAL_PATHS } from './LegalPages';
import DeleteAccountDialog from './DeleteAccountDialog';
import { acceptTerms } from '../services/accountApi';

const POINTS = [
  {
    title: 'Isi impianmu diproses AI',
    text: 'Saat kamu meminta bantuan AI, isi impian, roadmap, catatan, dan foto yang relevan dikirim ke Google Gemini untuk diproses. Datamu tidak dijual dan tidak dipakai untuk iklan.'
  },
  {
    title: 'Saran AI bukan nasihat profesional',
    text: 'Roadmap dan insight dibuat AI dan bisa keliru. Untuk urusan keuangan, kesehatan, atau karier, tetap tanyakan ke tenaga ahli sebelum mengambil keputusan penting.'
  },
  {
    title: 'Energy untuk bantuan AI',
    text: 'Fitur Ara gratis. Bantuan AI memakai Energy, dan Energy kembali otomatis kalau AI gagal menjawab.'
  }
];

export default function ConsentDialog({ userId, onAccepted }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [askDelete, setAskDelete] = useState(false);
  const agreeRef = useRef(null);

  useEffect(() => {
    agreeRef.current?.focus();
    const root = document.getElementById('root');
    if (root) root.inert = true;
    return () => {
      if (root) root.inert = false;
    };
  }, []);

  const agree = async () => {
    setBusy(true);
    setError('');
    try {
      await acceptTerms();
      onAccepted();
    } catch (err) {
      setError(err?.message || 'Belum tersimpan. Coba lagi.');
      setBusy(false);
    }
  };

  return createPortal(
    <>
      <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-3 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="consent-title" aria-describedby="consent-desc">
        <div className="absolute inset-0 bg-ink-900/60 backdrop-blur-[2px]" aria-hidden="true" />
        <div className="relative w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-[28px] bg-paper-50 border-2 border-ink-900 shadow-pop p-5 sm:p-7 sm-live-pop">
          <span className="w-12 h-12 rounded-2xl bg-leaf-100 text-leaf-700 border-2 border-ink-900 flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" aria-hidden="true" />
          </span>
          <h2 id="consent-title" className="font-display text-2xl font-extrabold text-ink-900 mt-4">
            Sebelum mulai
          </h2>
          <p id="consent-desc" className="text-sm font-semibold text-ink-600 mt-1.5 leading-relaxed">
            Tiga hal yang perlu kamu tahu tentang cara Ara bekerja.
          </p>
          <ol className="mt-4 grid gap-3">
            {POINTS.map((p, i) => (
              <li key={p.title} className="flex gap-3">
                <span className="w-7 h-7 shrink-0 rounded-full bg-marigold-200 border-2 border-ink-900 flex items-center justify-center text-xs font-extrabold text-ink-900">{i + 1}</span>
                <div>
                  <p className="text-sm font-extrabold text-ink-900">{p.title}</p>
                  <p className="text-[13px] font-semibold text-ink-700 leading-relaxed mt-0.5">{p.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-[13px] font-semibold text-ink-700 leading-relaxed">
            Dengan menekan Setuju, kamu menyetujui{' '}
            <a href={LEGAL_PATHS.terms} target="_blank" rel="noreferrer" className="font-extrabold text-leaf-700 underline underline-offset-2">
              Syarat dan Ketentuan
            </a>{' '}
            dan{' '}
            <a href={LEGAL_PATHS.privacy} target="_blank" rel="noreferrer" className="font-extrabold text-leaf-700 underline underline-offset-2">
              Kebijakan Privasi
            </a>
            . Ada pertanyaan? Buka{' '}
            <a href={LEGAL_PATHS.contact} target="_blank" rel="noreferrer" className="font-extrabold text-leaf-700 underline underline-offset-2">
              halaman Kontak
            </a>
            .
          </p>
          {error && (
            <p className="mt-3 text-xs font-bold text-coral-600" role="alert">
              {error}
            </p>
          )}
          <div className="mt-5 grid grid-cols-[auto_1fr] gap-2.5">
            <button
              type="button"
              onClick={() => setAskDelete(true)}
              disabled={busy}
              className="sm-press-soft inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-full bg-paper-50 border-2 border-coral-500 text-coral-600 hover:bg-coral-100 text-sm font-extrabold disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" /> Hapus akun
            </button>
            <button
              ref={agreeRef}
              type="button"
              onClick={agree}
              disabled={busy}
              className="sm-press inline-flex items-center justify-center gap-2 py-3 rounded-full bg-ink-900 hover:bg-ink-800 text-white text-sm font-extrabold disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              Setuju
            </button>
          </div>
        </div>
      </div>
      {askDelete && <DeleteAccountDialog userId={userId} onClose={() => setAskDelete(false)} />}
    </>,
    document.body
  );
}
