import React, { useCallback, useEffect, useState } from 'react';
import { BellRing, BellOff, Loader2 } from 'lucide-react';
import { pushSupport, reminderStatus, enableReminder, disableReminder } from '../services/pushClient';
import RetryButton from './RetryButton';

const HOURS = Array.from({ length: 18 }, (_, i) => i + 5);
const pad = (h) => `${String(h).padStart(2, '0')}.00`;

const SUPPORT_TEXT = {
  needs_install: 'Di iPhone dan iPad, pengingat hanya jalan kalau Ara dipasang ke layar utama: buka menu Bagikan di Safari, pilih "Tambahkan ke Layar Utama", lalu buka Ara dari ikon itu.',
  unsupported: 'Browser ini belum mendukung notifikasi. Coba Chrome, Edge, Firefox, atau Safari versi terbaru.',
  server_off: 'Pengingat harian belum dinyalakan dari sisi kami. Fitur ini segera aktif.',
  no_worker: 'Pengingat butuh versi Ara yang sudah dimuat penuh. Muat ulang halaman ini sekali, lalu coba lagi.',
  blocked: 'Notifikasi untuk Ara diblokir di browser ini. Buka pengaturan situs di browser, izinkan Notifikasi, lalu muat ulang.'
};

export default function ReminderSection() {
  const [state, setState] = useState({ loading: true, support: null, active: false, hour: 7, devices: 0, error: '' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [hour, setHour] = useState(7);

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const support = await pushSupport();
      if (support !== 'ok') {
        setState({ loading: false, support, active: false, hour: 7, devices: 0, error: '' });
        return;
      }
      const status = await reminderStatus();
      setHour(status.hour);
      setState({ loading: false, support, ...status, error: '' });
    } catch (err) {
      setState((s) => ({ ...s, loading: false, error: err?.message || 'Status pengingat tidak bisa dibaca.' }));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (fn, done) => {
    setBusy(true);
    setMessage('');
    try {
      await fn();
      setMessage(done);
      await load();
    } catch (err) {
      setState((s) => ({ ...s, error: err?.message || 'Gagal menyimpan pengingat.' }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="sm-enter rounded-[24px] bg-paper-50 border-2 border-ink-900/15 p-5 sm:p-6" style={{ animationDelay: '140ms' }} aria-labelledby="reminder-title">
      <div className="flex items-center gap-2.5">
        <span className="w-9 h-9 rounded-xl bg-leaf-100 text-leaf-700 flex items-center justify-center">
          <BellRing className="w-5 h-5" aria-hidden="true" />
        </span>
        <h2 id="reminder-title" className="font-display text-lg font-extrabold text-ink-900">
          Pengingat tugas harian
        </h2>
      </div>
      <p className="text-sm font-semibold text-ink-600 mt-2 leading-relaxed max-w-xl">
        Ara kirim satu notifikasi sehari berisi jumlah tugas hari itu dan tugas pertama yang perlu dikerjakan. Isi tugas dibaca dari perangkat ini, tidak dikirim lewat server notifikasi.
      </p>

      {state.loading ? (
        <p className="mt-4 flex items-center gap-2 text-sm font-semibold text-ink-600" role="status">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Mengecek perangkat...
        </p>
      ) : state.support && state.support !== 'ok' ? (
        <p className="mt-4 rounded-2xl bg-paper-200 px-4 py-3 text-sm font-semibold text-ink-700 leading-relaxed">{SUPPORT_TEXT[state.support]}</p>
      ) : (
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="text-xs font-extrabold text-ink-700">
            Jam kirim (WIB)
            <select
              value={hour}
              onChange={(e) => setHour(Number(e.target.value))}
              disabled={busy}
              className="mt-1 block rounded-xl border-2 border-ink-900/20 bg-paper-50 px-3 py-2 text-sm font-bold text-ink-900 focus:border-ink-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-marigold-400 disabled:cursor-not-allowed"
            >
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {pad(h)}
                </option>
              ))}
            </select>
          </label>
          {state.active ? (
            <>
              {hour !== state.hour && (
                <button type="button" disabled={busy} onClick={() => run(() => enableReminder(hour), `Jam pengingat diganti ke ${pad(hour)}.`)} className="sm-press inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-4 py-2 text-sm font-extrabold text-white hover:bg-ink-800 disabled:opacity-45 disabled:cursor-not-allowed">
                  {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />} Simpan jam
                </button>
              )}
              <button type="button" disabled={busy} onClick={() => run(disableReminder, 'Pengingat di perangkat ini dimatikan.')} className="sm-press-soft inline-flex items-center gap-1.5 rounded-full bg-paper-200 px-4 py-2 text-sm font-extrabold text-ink-800 hover:bg-paper-300 disabled:opacity-45 disabled:cursor-not-allowed">
                <BellOff className="w-4 h-4" aria-hidden="true" /> Matikan di perangkat ini
              </button>
            </>
          ) : (
            <button type="button" disabled={busy} onClick={() => run(() => enableReminder(hour), `Pengingat aktif. Notifikasi pertama datang jam ${pad(hour)}.`)} className="sm-press inline-flex items-center gap-1.5 rounded-full bg-leaf-600 px-4 py-2 text-sm font-extrabold text-white hover:bg-leaf-700 disabled:opacity-45 disabled:cursor-not-allowed">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <BellRing className="w-4 h-4" aria-hidden="true" />} Nyalakan pengingat
            </button>
          )}
        </div>
      )}

      {state.active && !state.loading && <p className="mt-2 text-xs font-bold text-leaf-700">Aktif di perangkat ini, jam {pad(state.hour)}.</p>}
      {message && <p className="mt-2 text-xs font-bold text-leaf-700" role="status">{message}</p>}
      {state.error && (
        <div className="mt-3 flex flex-wrap items-center gap-2" role="alert">
          <p className="text-xs font-bold text-coral-600">{state.error}</p>
          <RetryButton onClick={load} />
        </div>
      )}
    </section>
  );
}
