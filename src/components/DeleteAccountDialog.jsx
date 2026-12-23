import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Trash2, X } from 'lucide-react';
import { deleteMyAccount } from '../services/accountApi';
import { deleteLocalDatabase } from '../services/db';
import { signOut } from '../services/supabase';
import { DELETE_ACCOUNT_PHRASE } from '../../server/accountRules.js';

export default function DeleteAccountDialog({ userId, onClose }) {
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
