import React, { useCallback, useEffect, useState } from 'react';
import { Download, History, Loader2, RotateCcw, ShieldAlert, Trash2, HardDriveDownload } from 'lucide-react';
import { exportAllDataAsJSON } from '../services/storage';
import { listVersions, VERSION_REASONS } from '../services/history';
import { listQuarantine, discardQuarantined, restoreVersion, QUARANTINE_EVENT } from '../services/library';
import { REMOTE_CHANGE_EVENT } from '../services/cloudSync';
import { formatDateTime } from '../services/accountApi';
import RetryButton from './RetryButton';

function downloadJson(name, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function announceChange(id) {
  window.dispatchEvent(new CustomEvent(REMOTE_CHANGE_EVENT, { detail: { stores: ['items'], ids: { items: [id] } } }));
}

function ExportButton() {
  const [state, setState] = useState({ busy: false, done: false, error: '' });
  const run = async () => {
    setState({ busy: true, done: false, error: '' });
    try {
      await exportAllDataAsJSON();
      setState({ busy: false, done: true, error: '' });
    } catch (err) {
      setState({ busy: false, done: false, error: err?.message || 'Ekspor gagal.' });
    }
  };
  return (
    <div>
      <button
        type="button"
        onClick={run}
        disabled={state.busy}
        className="sm-press inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-45 disabled:cursor-not-allowed"
      >
        {state.busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Download className="w-3.5 h-3.5" aria-hidden="true" />}
        Unduh semua data (JSON)
      </button>
      {state.done && <p className="mt-1.5 text-[11px] font-bold text-leaf-700">File cadangan sudah diunduh.</p>}
      {state.error && (
        <p className="mt-1.5 text-[11px] font-bold text-coral-600" role="alert">
          {state.error}
        </p>
      )}
    </div>
  );
}

function VersionList() {
  const [state, setState] = useState({ loading: true, error: '', versions: [] });
  const [busyKey, setBusyKey] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    listVersions()
      .then((versions) => setState({ loading: false, error: '', versions }))
      .catch((err) => setState({ loading: false, error: err?.message || 'Riwayat tidak bisa dibaca.', versions: [] }));
  }, []);

  useEffect(() => {
    load();
    window.addEventListener(REMOTE_CHANGE_EVENT, load);
    return () => window.removeEventListener(REMOTE_CHANGE_EVENT, load);
  }, [load]);

  const restore = async (v) => {
    setBusyKey(v.k);
    setMessage('');
    try {
      await restoreVersion(v.k);
      announceChange(v.itemId);
      setMessage(`"${v.title || 'Item'}" dipulihkan ke versi ${formatDateTime(v.itemUpdatedAt || v.savedAt)}.`);
      load();
    } catch (err) {
      setMessage(err?.message || 'Gagal memulihkan.');
    } finally {
      setBusyKey('');
    }
  };

  if (state.loading) {
    return (
      <p className="flex items-center gap-2 py-4 text-xs font-bold text-ink-500">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Memuat versi tersimpan...
      </p>
    );
  }
  if (state.error) {
    return (
      <div className="py-3 flex flex-wrap items-center gap-2">
        <p className="text-xs font-bold text-coral-600">{state.error}</p>
        <RetryButton onClick={load} />
      </div>
    );
  }
  if (!state.versions.length) {
    return <p className="py-3 text-xs font-semibold text-ink-500">Belum ada versi lama. Versi muncul di sini saat perubahan dari perangkat lain menimpa data di perangkat ini.</p>;
  }
  return (
    <>
      {message && (
        <p className="mb-2 text-xs font-bold text-ink-800" role="status">
          {message}
        </p>
      )}
      <ul className="divide-y divide-ink-900/[0.07] max-h-72 overflow-y-auto scroll-inset pr-1">
        {state.versions.map((v) => (
          <li key={v.k} className="flex items-center justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <p className="text-[13px] font-extrabold text-ink-900 truncate">{v.title || 'Tanpa judul'}</p>
              <p className="text-[11px] font-semibold text-ink-500">
                {VERSION_REASONS[v.reason] || v.reason} · {formatDateTime(v.savedAt)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => restore(v)}
              disabled={Boolean(busyKey)}
              className="sm-press-soft shrink-0 inline-flex items-center gap-1 rounded-full bg-paper-200 hover:bg-paper-300 px-3 py-1.5 text-xs font-extrabold text-ink-800 disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {busyKey === v.k ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
              Pulihkan
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function QuarantineList() {
  const [items, setItems] = useState([]);
  const load = useCallback(() => {
    listQuarantine()
      .then(setItems)
      .catch(() => setItems([]));
  }, []);

  useEffect(() => {
    load();
    window.addEventListener(QUARANTINE_EVENT, load);
    return () => window.removeEventListener(QUARANTINE_EVENT, load);
  }, [load]);

  if (!items.length) return null;
  return (
    <div className="mt-5 rounded-2xl border-2 border-coral-300 bg-coral-100/40 p-4">
      <h3 className="text-sm font-extrabold text-ink-900 flex items-center gap-2">
        <ShieldAlert className="w-4 h-4 text-coral-600" aria-hidden="true" /> {items.length} item tidak bisa dibuka
      </h3>
      <p className="mt-1 text-xs font-semibold text-ink-700 leading-relaxed">
        Data ini rusak, jadi Ara menyimpannya terpisah supaya aplikasi tetap jalan. Unduh filenya lalu kirim ke kami lewat tombol Lapor kendala kalau isinya penting.
      </p>
      <ul className="mt-2 divide-y divide-coral-300/60">
        {items.map((q) => (
          <li key={q.k} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div className="min-w-0">
              <p className="text-[13px] font-extrabold text-ink-900 truncate">{q.title || q.itemId || 'Tanpa judul'}</p>
              <p className="text-[11px] font-semibold text-ink-600">{q.errors?.join(', ')}</p>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => downloadJson(`Ara-item-rusak-${q.k}.json`, q.data)}
                className="sm-press-soft inline-flex items-center gap-1 rounded-full bg-paper-50 px-3 py-1.5 text-xs font-extrabold text-ink-800 hover:bg-paper-200"
              >
                <HardDriveDownload className="w-3.5 h-3.5" aria-hidden="true" /> Unduh
              </button>
              <button
                type="button"
                onClick={() => discardQuarantined(q.k).then(load)}
                className="sm-press-soft inline-flex items-center gap-1 rounded-full bg-paper-50 px-3 py-1.5 text-xs font-extrabold text-coral-600 hover:bg-coral-100"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Buang
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function DataSafetySection() {
  return (
    <section className="sm-enter rounded-[24px] bg-paper-50 border-2 border-ink-900/15 p-5 sm:p-6" style={{ animationDelay: '150ms' }} aria-labelledby="data-title">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-xl">
          <h2 id="data-title" className="font-display text-lg font-extrabold text-ink-900 flex items-center gap-2">
            <History className="w-5 h-5 text-leaf-700" aria-hidden="true" /> Data kamu
          </h2>
          <p className="text-sm font-semibold text-ink-600 mt-1 leading-relaxed">
            Unduh semua roadmap, vision board, foto, dan log aktivitas kapan saja. Versi lama tersimpan di perangkat ini selama 60 hari, maksimal 10 per item.
          </p>
        </div>
        <ExportButton />
      </div>
      <h3 className="mt-5 text-sm font-extrabold text-ink-900">Versi tersimpan</h3>
      <VersionList />
      <QuarantineList />
    </section>
  );
}
