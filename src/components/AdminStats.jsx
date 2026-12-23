import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Table2, BarChart3 } from 'lucide-react';
import { RetryButton } from './SettingsView';
import { adminStats, formatRupiah } from '../services/accountApi';

const RANGES = [14, 30, 90];
const DAILY_TARGET = 1000000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export const shortDay = (ymd) => {
  const [, m, d] = String(ymd).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}`;
};
const num = (n) => Number(n || 0).toLocaleString('id-ID');
const pct = (kept, eligible) => (eligible ? `${Math.round((kept / eligible) * 100)}%` : '-');

const METRICS = [
  { key: 'revenue', title: 'Pendapatan per hari', format: formatRupiah, target: DAILY_TARGET, targetLabel: 'Target Rp1 jt' },
  { key: 'aiEnergy', title: 'Energy terpakai untuk AI per hari', format: (n) => `${num(n)} Energy`, note: 'Termasuk Energy gratis. Bantuan AI yang gagal dan dikembalikan tidak dihitung.' },
  { key: 'activeUsers', title: 'Pengguna aktif per hari', format: (n) => `${num(n)} orang`, note: 'Akun yang menyimpan perubahan apa pun atau memakai AI hari itu.' },
  { key: 'signups', title: 'Pendaftar baru per hari', format: (n) => `${num(n)} orang` }
];

export function Tile({ label, value, sub, focal = false }) {
  return (
    <div className={`rounded-2xl border-2 px-4 py-3 ${focal ? 'bg-pine-950 text-white border-ink-900 shadow-edge-sm' : 'bg-paper-50 border-ink-900/10'}`}>
      <p className={`text-[11px] font-bold ${focal ? 'text-leaf-200' : 'text-ink-600'}`}>{label}</p>
      <p className={`font-display font-extrabold leading-tight tabular-nums ${focal ? 'text-3xl' : 'text-2xl text-ink-900'}`}>{value}</p>
      {sub && <p className={`text-[11px] font-semibold mt-0.5 ${focal ? 'text-paper-100/80' : 'text-ink-500'}`}>{sub}</p>}
    </div>
  );
}

export function DailyBars({ days, metric }) {
  const [hover, setHover] = useState(null);
  const values = days.map((d) => Number(d[metric.key]) || 0);
  const max = Math.max(1, ...values);
  const scaleMax = metric.target && max >= metric.target * 0.6 ? Math.max(max, metric.target) : max;
  const total = values.reduce((a, b) => a + b, 0);
  const last = days.length - 1;
  const showTarget = metric.target && scaleMax >= metric.target;

  return (
    <figure className="rounded-2xl bg-white border-2 border-ink-900/10 p-4">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-extrabold text-ink-900">{metric.title}</span>
        <span className="text-[11px] font-bold text-ink-500">Total {metric.format(total)}</span>
      </figcaption>
      <div className="relative mt-6 h-32 flex items-end gap-[2px] border-b-2 border-ink-900/15" role="img" aria-label={`${metric.title}, ${days.length} hari terakhir, total ${metric.format(total)}`}>
        <span className="absolute inset-x-0 border-t border-dashed border-ink-900/10" style={{ bottom: '50%' }} aria-hidden="true" />
        {showTarget && (
          <span className="absolute inset-x-0 border-t-2 border-dashed border-marigold-500 z-[1] pointer-events-none" style={{ bottom: `${(metric.target / scaleMax) * 100}%` }} aria-hidden="true">
            <span className="absolute right-0 -top-5 rounded bg-marigold-100 px-1.5 text-[10px] font-extrabold text-ink-900">{metric.targetLabel}</span>
          </span>
        )}
        {days.map((d, i) => {
          const v = values[i];
          const h = (v / scaleMax) * 100;
          const isToday = i === last;
          return (
            <div
              key={d.day}
              className="relative flex-1 h-full flex items-end justify-center outline-none focus-visible:bg-paper-100"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              tabIndex={0}
              aria-label={`${shortDay(d.day)}: ${metric.format(v)}`}
            >
              {hover === i && (
                <span className={`absolute -top-1 -translate-y-full whitespace-nowrap px-2 py-1 rounded-lg bg-ink-900 text-white text-[10px] font-extrabold z-10 ${i > last - 4 ? 'right-0' : i < 4 ? 'left-0' : 'left-1/2 -translate-x-1/2'}`}>
                  {shortDay(d.day)} · {metric.format(v)}
                </span>
              )}
              <div
                className={`w-full max-w-[22px] rounded-t-[4px] ${hover === i ? 'bg-leaf-700' : isToday ? 'bg-leaf-600' : 'bg-leaf-500'}`}
                style={{ height: `${v ? Math.max(h, 3) : 1}%`, opacity: v ? 1 : 0.3 }}
              />
            </div>
          );
        })}
      </div>
      <div className="flex justify-between mt-1.5 text-[10px] font-bold text-ink-500" aria-hidden="true">
        <span>{shortDay(days[0]?.day)}</span>
        <span>{shortDay(days[Math.floor(last / 2)]?.day)}</span>
        <span>Hari ini</span>
      </div>
      {metric.note && <p className="mt-2 text-[11px] font-semibold text-ink-500">{metric.note}</p>}
    </figure>
  );
}

function ChannelTable({ title, rows, firstCol, empty }) {
  return (
    <section className="rounded-2xl bg-white border-2 border-ink-900/10 p-4">
      <h3 className="text-sm font-extrabold text-ink-900">{title}</h3>
      {!rows.length ? (
        <p className="mt-2 text-xs font-semibold text-ink-500">{empty}</p>
      ) : (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[11px] text-ink-500">
                <th className="py-1.5 pr-3 font-bold">{firstCol}</th>
                <th className="py-1.5 pr-3 font-bold text-right">{rows[0].claims !== undefined ? 'Klaim' : 'Pendaftar'}</th>
                <th className="py-1.5 pr-3 font-bold text-right">Pembeli</th>
                <th className="py-1.5 font-bold text-right">Isi ulang</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-900/[0.07]">
              {rows.map((r) => (
                <tr key={r.code}>
                  <td className="py-2 pr-3 font-mono font-extrabold text-ink-900">{r.code}</td>
                  <td className="py-2 pr-3 text-right font-bold tabular-nums">{num(r.claims ?? r.signups)}</td>
                  <td className="py-2 pr-3 text-right font-bold tabular-nums">{num(r.buyers)}</td>
                  <td className="py-2 text-right font-bold tabular-nums">{formatRupiah(r.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default function AdminStats() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState('chart');

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    adminStats(days)
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  if (error) {
    return (
      <div className="rounded-2xl bg-paper-50 border-2 border-ink-900/10 p-5 text-center">
        <p className="text-sm font-bold text-coral-600">{error}</p>
        <div className="mt-3">
          <RetryButton onClick={load} />
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <p className="flex items-center justify-center gap-2 py-16 text-sm font-semibold text-ink-600">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Menghitung statistik...
      </p>
    );
  }

  const rows = data.days || [];
  const today = rows[rows.length - 1] || {};
  const ready = rows.filter((r) => r.activationReady);
  const signupsReady = ready.reduce((n, r) => n + (r.signups || 0), 0);
  const activatedReady = ready.reduce((n, r) => n + (r.activated || 0), 0);
  const ret = data.retention || {};
  const hasAny = rows.some((r) => r.revenue || r.activeUsers || r.signups || r.aiEnergy);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-full bg-paper-200 p-1" role="group" aria-label="Rentang hari">
          {RANGES.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={days === n}
              onClick={() => setDays(n)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold ${days === n ? 'bg-ink-900 text-white' : 'text-ink-600 hover:text-ink-900'}`}
            >
              {n} hari
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {loading && <Loader2 className="w-4 h-4 animate-spin text-ink-500" aria-label="Memuat ulang" />}
          <button
            type="button"
            onClick={() => setView((v) => (v === 'chart' ? 'table' : 'chart'))}
            className="sm-press-soft inline-flex items-center gap-1.5 rounded-full bg-paper-200 hover:bg-paper-300 px-3.5 py-2 text-xs font-extrabold text-ink-800"
          >
            {view === 'chart' ? <Table2 className="w-4 h-4" aria-hidden="true" /> : <BarChart3 className="w-4 h-4" aria-hidden="true" />}
            {view === 'chart' ? 'Lihat tabel' : 'Lihat grafik'}
          </button>
        </div>
      </div>

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Tile focal label="Metrik utama: centang tugas 3+ hari minggu ini" value={num(data.northStar)} sub="pengguna, 7 hari terakhir" />
        <Tile label="Pendapatan hari ini" value={formatRupiah(today.revenue)} sub={`${Math.round(((today.revenue || 0) / DAILY_TARGET) * 100)}% dari target Rp1 jt`} />
        <Tile label="Pengguna aktif hari ini" value={num(today.activeUsers)} sub={`${num(data.monthlyActive)} aktif 30 hari terakhir`} />
        <Tile
          label="Konversi ke pembeli"
          value={data.monthlyActive ? `${Math.round(((data.monthlyBuyers || 0) / data.monthlyActive) * 100)}%` : '-'}
          sub={`${num(data.monthlyBuyers)} dari ${num(data.monthlyActive)} pengguna aktif bulanan isi ulang`}
        />
      </div>

      <section className="rounded-2xl bg-paper-50 border-2 border-ink-900/10 p-4">
        <h3 className="text-sm font-extrabold text-ink-900">Aktivasi dan bertahan</h3>
        <div className="mt-3 grid gap-3 grid-cols-2 lg:grid-cols-4">
          <Tile label="Aktivasi 24 jam" value={pct(activatedReady, signupsReady)} sub={`${num(activatedReady)} dari ${num(signupsReady)} pendaftar membuat roadmap dan mencentang 1 tugas`} />
          <Tile label="Bertahan hari ke-1" value={pct(ret.d1?.kept, ret.d1?.eligible)} sub={`dari ${num(ret.d1?.eligible)} akun`} />
          <Tile label="Bertahan hari ke-7" value={pct(ret.d7?.kept, ret.d7?.eligible)} sub={`dari ${num(ret.d7?.eligible)} akun`} />
          <Tile label="Bertahan hari ke-30" value={pct(ret.d30?.kept, ret.d30?.eligible)} sub={`dari ${num(ret.d30?.eligible)} akun`} />
        </div>
        <p className="mt-2 text-[11px] font-semibold text-ink-500">Hanya akun yang masa pengamatannya sudah lewat. Akun yang baru daftar 3 hari lalu belum dihitung untuk hari ke-7.</p>
      </section>

      {!hasAny ? (
        <p className="rounded-2xl border-2 border-dashed border-ink-900/15 bg-paper-50 py-8 text-center text-sm font-semibold text-ink-500">Belum ada aktivitas di rentang ini.</p>
      ) : view === 'chart' ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {METRICS.map((m) => (
            <DailyBars key={m.key} days={rows} metric={m} />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl bg-white border-2 border-ink-900/10 p-4 overflow-x-auto">
          <table className="w-full text-xs">
            <caption className="sr-only">Metrik per hari</caption>
            <thead>
              <tr className="text-left text-[11px] text-ink-500">
                <th className="py-1.5 pr-3 font-bold">Tanggal</th>
                <th className="py-1.5 pr-3 font-bold text-right">Pendapatan</th>
                <th className="py-1.5 pr-3 font-bold text-right">Isi ulang</th>
                <th className="py-1.5 pr-3 font-bold text-right">Energy AI</th>
                <th className="py-1.5 pr-3 font-bold text-right">Aktif</th>
                <th className="py-1.5 pr-3 font-bold text-right">Daftar</th>
                <th className="py-1.5 font-bold text-right">Aktivasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-900/[0.07]">
              {[...rows].reverse().map((r) => (
                <tr key={r.day}>
                  <td className="py-2 pr-3 font-bold text-ink-900 whitespace-nowrap">{shortDay(r.day)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{formatRupiah(r.revenue)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{num(r.orders)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{num(r.aiEnergy)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{num(r.activeUsers)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{num(r.signups)}</td>
                  <td className="py-2 text-right tabular-nums">{r.activationReady ? `${num(r.activated)}/${num(r.signups)}` : 'belum'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        <ChannelTable title="Kanal voucher" rows={data.vouchers || []} firstCol="Kode" empty="Belum ada voucher." />
        <ChannelTable title="Kanal afiliator" rows={data.affiliates || []} firstCol="Kode" empty="Belum ada afiliator aktif." />
      </div>
    </div>
  );
}
