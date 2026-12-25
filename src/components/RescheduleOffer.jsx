import React, { useState } from 'react';
import { addDays, diffDays, formatDate, todayYMD } from '../services/timeframe';
import EnergyCost from './EnergyCost';
import AiWorking from './AiWorking';

const SNOOZE_DAYS = 3;
const QUIET_AFTER_RESCHEDULE_DAYS = 7;
const snoozeKey = (id) => `ara_reschedule_snooze:${id}`;

function snoozedUntil(id) {
  try {
    return localStorage.getItem(snoozeKey(id)) || '';
  } catch {
    return '';
  }
}

export default function RescheduleOffer({ roadmap, pace, onReschedule, onUpdateRoadmap }) {
  const [state, setState] = useState('idle');
  const [error, setError] = useState('');
  const [snoozed, setSnoozed] = useState(() => snoozedUntil(roadmap.id));
  const today = todayYMD();
  const history = roadmap.reschedules || [];
  const latest = history[history.length - 1];

  if (latest && !latest.seen) {
    const extended = latest.oldEnd && latest.newEnd && latest.oldEnd !== latest.newEnd;
    const markSeen = () =>
      onUpdateRoadmap({
        ...roadmap,
        reschedules: history.map((r) => (r.id === latest.id ? { ...r, seen: true } : r)),
        updatedAt: new Date().toISOString()
      });
    return (
      <section id="reschedule-result" className="sm-enter rounded-3xl bg-leaf-100 border-2 border-ink-900 shadow-edge-sm p-4 sm:p-5" aria-labelledby="resched-done-title">
        <div className="flex items-start gap-3">
          <span className="shrink-0 w-11 h-11 rounded-2xl bg-white border-2 border-ink-900 flex items-center justify-center text-2xl" aria-hidden="true">
            🗓️
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="resched-done-title" className="font-display text-base sm:text-lg font-extrabold text-ink-900">
              Jadwal baru sudah disusun
            </h2>
            <p className="text-xs font-bold text-leaf-700 mt-0.5">
              {extended ? `Tanggal selesai digeser dari ${formatDate(latest.oldEnd)} ke ${formatDate(latest.newEnd)}.` : `Tanggal selesai tetap ${formatDate(latest.newEnd)}, sisa fase dibagi ulang.`}
            </p>
            {latest.evaluation && <p className="text-sm font-semibold text-ink-700 mt-2 leading-relaxed">{latest.evaluation}</p>}
            {latest.tips?.length > 0 && (
              <ul className="mt-2 space-y-1">
                {latest.tips.map((t, i) => (
                  <li key={i} className="text-xs font-semibold text-ink-700 flex gap-1.5">
                    <span className="text-leaf-700 font-extrabold" aria-hidden="true">
                      {i + 1}.
                    </span>
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" onClick={markSeen} className="sm-press mt-3 rounded-full bg-ink-900 px-4 py-2 text-xs font-extrabold text-white">
              Oke, siap jalan lagi
            </button>
          </div>
        </div>
      </section>
    );
  }

  const behind = pace && (pace.status === 'tertinggal' || pace.status === 'lewat tenggat');
  const recentlyDone = latest && diffDays(latest.createdAt.slice(0, 10), today) < QUIET_AFTER_RESCHEDULE_DAYS;
  const isSnoozed = snoozed && diffDays(today, snoozed) >= 0;
  if (!behind || recentlyDone || (isSnoozed && state === 'idle')) return null;

  const later = () => {
    const until = addDays(today, SNOOZE_DAYS);
    setSnoozed(until);
    try {
      localStorage.setItem(snoozeKey(roadmap.id), until);
    } catch (err) {
      console.warn(err);
    }
  };

  const run = async () => {
    setError('');
    setState('loading');
    try {
      await onReschedule();
      setState('idle');
    } catch (err) {
      setState('idle');
      setError(err?.name === 'QuotaError' ? 'Energy belum cukup. Jadwal lama tetap berjalan seperti biasa.' : err?.message || 'Gagal menyusun ulang jadwal.');
    }
  };

  if (state === 'loading') {
    return (
      <AiWorking
        title="ARA sedang menyusun ulang jadwalmu..."
        hints={['Melihat tugas yang tersisa', 'Menghitung sisa hari yang masuk akal', 'Membagi ulang fase', 'Menyiapkan saran']}
      />
    );
  }

  const overdue = pace.status === 'lewat tenggat';
  return (
    <section className="sm-enter rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-edge-sm p-4 sm:p-5" aria-labelledby="resched-title">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <span className="shrink-0 w-11 h-11 rounded-2xl bg-marigold-100 border-2 border-ink-900 flex items-center justify-center text-2xl" aria-hidden="true">
            🧭
          </span>
          <div className="min-w-0">
            <h2 id="resched-title" className="font-display text-base sm:text-lg font-extrabold text-ink-900">
              {overdue ? `Tenggatnya sudah lewat ${pace.overdueDays} hari` : 'Jadwalmu mulai tertinggal'}
            </h2>
            <p className="text-xs sm:text-sm font-semibold text-ink-600 mt-0.5 leading-relaxed">
              {overdue
                ? `Progres ${pace.actualPct}%. Tidak apa-apa. ARA bisa menyusun jadwal baru untuk sisa tugas mulai hari ini, plus menjelaskan apa yang bikin tersendat.`
                : `Menurut jadwal harusnya sudah ${pace.expectedPct}%, progres tugasmu ${pace.actualPct}%. ARA bisa membagi ulang fase yang tersisa supaya lebih masuk akal.`}
            </p>
            {error && (
              <p className="text-xs font-bold text-coral-600 mt-1.5" role="alert">
                {error}
              </p>
            )}
          </div>
        </div>
        <div className="flex gap-2 sm:flex-col sm:items-stretch shrink-0">
          <button type="button" onClick={run} className="sm-press flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-ink-900 px-4 py-2.5 text-xs font-extrabold text-white whitespace-nowrap">
            Susun ulang jadwal
            <EnergyCost action="reschedule" tone="dark" />
          </button>
          <button type="button" onClick={later} className="sm-press-soft flex-1 rounded-full bg-paper-200 hover:bg-paper-300 px-4 py-2.5 text-xs font-extrabold text-ink-800 whitespace-nowrap">
            Nanti saja
          </button>
        </div>
      </div>
    </section>
  );
}
