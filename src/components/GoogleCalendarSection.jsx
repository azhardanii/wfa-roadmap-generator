import React, { useCallback, useEffect, useState } from 'react';
import { CalendarSync, Loader2, RefreshCw, Unplug } from 'lucide-react';
import { GCAL_STATUS_EVENT, currentGcalStatus, loadGcalStatus, connectGcal, disconnectGcal, syncGcalNow } from '../services/gcalClient';
import RetryButton from './RetryButton';

function timeAgo(iso) {
  if (!iso) return '';
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return 'baru saja';
  if (min < 60) return `${min} menit lalu`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} jam lalu`;
  return new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export default function GoogleCalendarSection() {
  const [status, setStatus] = useState(() => currentGcalStatus());
  const [loading, setLoading] = useState(!currentGcalStatus());
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [deleteCalendar, setDeleteCalendar] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setStatus(await loadGcalStatus());
    } catch (err) {
      setError(err?.message || 'Status Google Calendar tidak bisa dibaca.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const onStatus = (e) => setStatus(e.detail);
    window.addEventListener(GCAL_STATUS_EVENT, onStatus);
    return () => window.removeEventListener(GCAL_STATUS_EVENT, onStatus);
  }, [load]);

  const run = async (key, fn) => {
    setBusy(key);
    setError('');
    setMessage('');
    try {
      await fn();
    } catch (err) {
      setError(err?.message || 'Gagal menghubungi Google Calendar.');
    } finally {
      setBusy('');
    }
  };

  const connect = () => run('connect', connectGcal);
  const syncNow = () =>
    run('sync', async () => {
      const r = await syncGcalNow({ force: true });
      setMessage(r.queued ? 'Baru saja disinkronkan. Perubahan berikutnya menyusul beberapa detik lagi.' : r.pending ? 'Sebagian event masih antre dan menyusul otomatis.' : 'Google Calendar sudah sama dengan ARA.');
    });
  const disconnect = () =>
    run('disconnect', async () => {
      const r = await disconnectGcal({ deleteCalendar });
      setConfirming(false);
      setMessage(deleteCalendar && r.calendarRemoved ? 'Terputus. Kalender ARA di Google sudah dihapus.' : 'Terputus. Event yang sudah ada tetap di Google Calendar.');
    });

  const connected = status?.connected;
  const revoked = status?.status === 'revoked';

  return (
    <section id="google-calendar" className="sm-enter scroll-mt-24 rounded-[24px] bg-paper-50 border-2 border-ink-900/15 p-5 sm:p-6" style={{ animationDelay: '150ms' }} aria-labelledby="gcal-title">
      <div className="flex items-center gap-2.5">
        <span className="w-9 h-9 rounded-xl bg-lake-100 text-lake-700 flex items-center justify-center">
          <CalendarSync className="w-5 h-5" aria-hidden="true" />
        </span>
        <h2 id="gcal-title" className="font-display text-lg font-extrabold text-ink-900">
          Google Calendar
        </h2>
      </div>
      <p className="text-sm font-semibold text-ink-600 mt-2 leading-relaxed max-w-xl">
        Task roadmap dan habit dikirim ke kalender bernama ARA di Google Calendar-mu. Tiap kamu menambah, mengubah, mencentang, atau menghapus di ARA, kalender itu ikut berubah sendiri. Ubah jadwal lewat ARA, karena perubahan langsung di Google akan tertimpa.
      </p>

      {loading && !status ? (
        <p className="mt-4 flex items-center gap-2 text-sm font-semibold text-ink-600" role="status">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Mengecek koneksi...
        </p>
      ) : status && !status.enabled && !connected ? (
        <p className="mt-4 rounded-2xl bg-paper-200 px-4 py-3 text-sm font-semibold text-ink-700 leading-relaxed">Sinkron Google Calendar belum dinyalakan dari sisi kami. Fitur ini segera aktif.</p>
      ) : connected ? (
        <div className="mt-4 space-y-3">
          <div className={`rounded-2xl px-4 py-3 border-2 ${revoked ? 'bg-coral-100/60 border-coral-300' : 'bg-leaf-100/60 border-leaf-600/30'}`}>
            <p className="text-sm font-extrabold text-ink-900 break-all">{status.email || 'Akun Google terhubung'}</p>
            <p className="mt-0.5 text-xs font-semibold text-ink-700">
              {revoked
                ? 'Izin dicabut dari akun Google. Hubungkan lagi supaya kalender ikut diperbarui.'
                : status.lastSyncAt
                  ? `Terakhir sinkron ${timeAgo(status.lastSyncAt)} · ${status.eventsCount} event${status.pending ? ' · sebagian masih antre' : ''}`
                  : 'Sinkron pertama sedang berjalan.'}
            </p>
            {status.lastError && !revoked && <p className="mt-1 text-xs font-bold text-coral-600">{status.lastError}</p>}
          </div>
          {!confirming ? (
            <div className="flex flex-wrap gap-2">
              {revoked ? (
                <button type="button" disabled={Boolean(busy)} onClick={connect} className="sm-press inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-4 py-2 text-sm font-extrabold text-white hover:bg-ink-800 disabled:opacity-45 disabled:cursor-not-allowed">
                  {busy === 'connect' ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <CalendarSync className="w-4 h-4" aria-hidden="true" />} Hubungkan lagi
                </button>
              ) : (
                <button type="button" disabled={Boolean(busy)} onClick={syncNow} className="sm-press inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-4 py-2 text-sm font-extrabold text-white hover:bg-ink-800 disabled:opacity-45 disabled:cursor-not-allowed">
                  {busy === 'sync' ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="w-4 h-4" aria-hidden="true" />} Sinkronkan sekarang
                </button>
              )}
              <button type="button" disabled={Boolean(busy)} onClick={() => setConfirming(true)} className="sm-press-soft inline-flex items-center gap-1.5 rounded-full bg-paper-200 px-4 py-2 text-sm font-extrabold text-ink-800 hover:bg-paper-300 disabled:opacity-45 disabled:cursor-not-allowed">
                <Unplug className="w-4 h-4" aria-hidden="true" /> Putuskan
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border-2 border-ink-900 bg-white p-4" role="group" aria-labelledby="gcal-confirm-title">
              <p id="gcal-confirm-title" className="text-sm font-extrabold text-ink-900">Putuskan Google Calendar?</p>
              <p className="mt-1 text-xs font-semibold text-ink-700">ARA berhenti memperbarui kalendermu. Kamu bisa menghubungkannya lagi kapan saja.</p>
              <label className="mt-3 flex items-start gap-2 text-sm font-bold text-ink-800">
                <input type="checkbox" checked={deleteCalendar} onChange={(e) => setDeleteCalendar(e.target.checked)} className="mt-0.5 w-5 h-5 accent-ink-900" />
                Hapus juga kalender ARA beserta semua event-nya di Google Calendar
              </label>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" disabled={Boolean(busy)} onClick={() => setConfirming(false)} className="sm-press-soft rounded-full bg-paper-200 px-4 py-2 text-sm font-extrabold text-ink-800 hover:bg-paper-300 disabled:opacity-45 disabled:cursor-not-allowed">
                  Batal
                </button>
                <button type="button" disabled={Boolean(busy)} onClick={disconnect} className="sm-press inline-flex items-center gap-1.5 rounded-full bg-coral-600 px-4 py-2 text-sm font-extrabold text-white hover:bg-coral-500 disabled:opacity-45 disabled:cursor-not-allowed">
                  {busy === 'disconnect' && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />} Ya, putuskan
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4">
          <button type="button" disabled={Boolean(busy)} onClick={connect} className="sm-press inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-ink-800 disabled:opacity-45 disabled:cursor-not-allowed">
            {busy === 'connect' ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <CalendarSync className="w-4 h-4" aria-hidden="true" />} Hubungkan Google Calendar
          </button>
          <p className="mt-2 text-xs font-semibold text-ink-600">Kamu akan diarahkan ke Google untuk memberi izin. ARA hanya bisa mengelola kalender yang dibuatnya sendiri, bukan kalendermu yang lain.</p>
        </div>
      )}

      {message && (
        <p className="mt-2 text-xs font-bold text-leaf-700" role="status">
          {message}
        </p>
      )}
      {error && (
        <div className="mt-3 flex flex-wrap items-center gap-2" role="alert">
          <p className="text-xs font-bold text-coral-600">{error}</p>
          <RetryButton onClick={load} />
        </div>
      )}
    </section>
  );
}
