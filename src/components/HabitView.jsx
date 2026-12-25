import React, { useMemo, useState } from 'react';
import { Pencil, Pause, Play, Trash2, ChevronLeft, ChevronRight, Map as MapIcon, Sparkles, CalendarPlus } from 'lucide-react';
import HabitEditor from './HabitEditor';
import { HabitTapButton, HabitPlant, plantForDay } from './HabitPlant';
import { habitStats, habitStatus, formatSchedule, normalizeHabit, pauseHabit, resumeHabit, AUTO_COMPLETE_ADHERENCE } from '../services/habits';
import { todayYMD, formatDate, parseYMD, toYMD } from '../services/timeframe';

const STATUS = {
  active: { label: 'Aktif', cls: 'bg-leaf-100 text-leaf-700 border-leaf-500' },
  upcoming: { label: 'Akan datang', cls: 'bg-lake-100 text-ink-800 border-lake-300' },
  ended: { label: 'Periode selesai', cls: 'bg-paper-200 text-ink-800 border-ink-900/20' },
  paused: { label: 'Dijeda', cls: 'bg-marigold-100 text-ink-800 border-marigold-400' }
};
const DOW = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const STATE_TEXT = { done: 'tuntas', partial: 'sebagian', missed: 'bolong', open: 'belum dicatat', upcoming: 'nanti', off: 'tidak terjadwal' };

function Tile({ label, value, sub }) {
  return (
    <div className="rounded-2xl bg-white border-2 border-ink-900/15 p-3">
      <p className="text-[10px] font-extrabold uppercase tracking-wider text-ink-600">{label}</p>
      <p className="font-display text-2xl font-extrabold text-ink-900 tabular-nums mt-0.5">{value}</p>
      {sub && <p className="text-[11px] font-semibold text-ink-600">{sub}</p>}
    </div>
  );
}

function monthKey(ymd) {
  return ymd.slice(0, 7);
}

function GardenMonth({ habit, month, today }) {
  const first = parseYMD(`${month}-01`);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => toYMD(new Date(first.getFullYear(), first.getMonth(), i + 1)))];
  return (
    <div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-extrabold uppercase tracking-wider text-ink-600">
        {DOW.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <ol className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((ymd, i) => {
          if (!ymd) return <li key={`x${i}`} aria-hidden="true" />;
          const p = plantForDay(habit, ymd, today);
          const day = Number(ymd.slice(8));
          return (
            <li key={ymd} className={`relative aspect-square rounded-xl flex flex-col items-center justify-end pb-0.5 ${ymd === today ? 'ring-2 ring-marigold-400 bg-marigold-100/60' : p.state === 'off' ? '' : 'bg-white/80 border border-ink-900/10'}`} aria-label={`${formatDate(ymd)}: ${STATE_TEXT[p.state]}${p.count ? `, ${p.count} dari ${habit.target}` : ''}`}>
              <span className="absolute top-0.5 left-1 text-[9px] font-extrabold text-ink-600 tabular-nums">{day}</span>
              {p.state !== 'off' && <HabitPlant stage={p.state === 'upcoming' ? 0 : p.stage} wilted={p.wilted} className={`w-[70%] h-[70%] ${p.state === 'upcoming' ? 'opacity-40' : ''}`} />}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default function HabitView({ habit, onUpdate, onTap, onDelete, onOpenSource, onExtend }) {
  const today = todayYMD();
  const [editing, setEditing] = useState(false);
  const stats = useMemo(() => habitStats(habit, today), [habit, today]);
  const status = habitStatus(habit, today);
  const clampMonth = (m) => (m < monthKey(habit.start) ? monthKey(habit.start) : m > monthKey(habit.end) ? monthKey(habit.end) : m);
  const [month, setMonth] = useState(() => clampMonth(monthKey(today)));
  const shiftMonth = (n) => {
    const d = parseYMD(`${month}-01`);
    setMonth(clampMonth(toYMD(new Date(d.getFullYear(), d.getMonth() + n, 1)).slice(0, 7)));
  };
  const monthDate = parseYMD(`${month}-01`);
  const needsExtend = stats.periodEnded && (stats.adherence ?? 0) < AUTO_COMPLETE_ADHERENCE && habit.source?.roadmapId;

  if (editing) {
    return (
      <section className="rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-edge-sm p-4 sm:p-5 max-w-2xl" aria-labelledby="habit-edit-title">
        <h1 id="habit-edit-title" className="font-display text-xl font-extrabold text-ink-900 mb-3">
          Edit habit
        </h1>
        <HabitEditor
          habit={habit}
          onCancel={() => setEditing(false)}
          onSave={(fields) => {
            onUpdate(normalizeHabit({ ...habit, ...fields, updatedAt: new Date().toISOString() }), 'habit_edited');
            setEditing(false);
          }}
        />
      </section>
    );
  }

  return (
    <div className="space-y-4 pb-6">
      <section className="sm-enter rounded-[28px] border-2 border-ink-900 shadow-pop p-5 sm:p-6 bg-gradient-to-br from-leaf-100 via-paper-50 to-marigold-100">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <span className={`inline-block px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold ${STATUS[status].cls}`}>{STATUS[status].label}</span>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ink-900 mt-1.5">{habit.title}</h1>
            <p className="text-sm font-semibold text-ink-700 mt-1">
              {formatSchedule(habit)} · {formatDate(habit.start, { year: false })} s/d {formatDate(habit.end)}
            </p>
            {(habit.source?.roadmapId || habit.source?.visionId) && (
              <button type="button" onClick={() => onOpenSource(habit.source.roadmapId || habit.source.visionId)} className="mt-2 inline-flex items-center gap-1.5 text-xs font-extrabold text-ink-800 underline underline-offset-2 hover:text-ink-900">
                {habit.source.roadmapId ? <MapIcon className="w-3.5 h-3.5" aria-hidden="true" /> : <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
                {habit.source.roadmapId ? 'Buka roadmap asal' : 'Buka vision asal'}
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => setEditing(true)} className="sm-press-soft inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white text-xs font-extrabold text-ink-900">
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" /> Edit
            </button>
            {status !== 'ended' && (
              <button type="button" onClick={() => onUpdate(habit.pausedFrom ? resumeHabit(habit, today) : pauseHabit(habit, today), habit.pausedFrom ? 'habit_resumed' : 'habit_paused')} className="sm-press-soft inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white text-xs font-extrabold text-ink-900">
                {habit.pausedFrom ? <Play className="w-3.5 h-3.5" aria-hidden="true" /> : <Pause className="w-3.5 h-3.5" aria-hidden="true" />}
                {habit.pausedFrom ? 'Lanjutkan' : 'Jeda'}
              </button>
            )}
            <button type="button" onClick={onDelete} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold text-coral-600 hover:bg-coral-100">
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Hapus
            </button>
          </div>
        </div>
        <div className="mt-4 rounded-2xl bg-white/80 border-2 border-ink-900/15 p-3 sm:p-4 flex flex-wrap items-center gap-4">
          <HabitTapButton habit={habit} today={today} onTap={onTap} size="lg" />
          <p className="text-xs font-semibold text-ink-700 max-w-xs">Ketuk tanaman tiap kali selesai satu {habit.unit || 'kali'}. Hari yang terlewat tidak bisa diisi lagi, dan jadi bahan insight.</p>
        </div>
      </section>

      {needsExtend && (
        <div className="rounded-2xl bg-marigold-100 border-2 border-marigold-400 p-3 flex flex-wrap items-center gap-2" role="status">
          <p className="text-xs font-bold text-ink-800 flex-1 min-w-[200px]">
            Periode selesai dengan konsistensi {stats.adherence ?? 0}%. Task roadmap-nya tercentang otomatis kalau mencapai {AUTO_COMPLETE_ADHERENCE}%.
          </p>
          <button type="button" onClick={() => onExtend(habit)} className="sm-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-ink-900 text-white text-xs font-extrabold">
            <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" /> Perpanjang 7 hari
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <Tile label="Konsisten" value={stats.adherence == null ? '-' : `${stats.adherence}%`} sub={stats.adherence == null ? 'Dihitung setelah hari pertama tuntas atau lewat' : `${stats.done} dari ${stats.scheduledSoFar - (stats.dueToday && !stats.todayDone ? 1 : 0)} hari`} />
        <Tile label="Beruntun" value={stats.streak} sub={`Terpanjang ${stats.longest} hari`} />
        <Tile label="Bolong" value={stats.missed} sub={stats.partial ? `${stats.partial} di antaranya sebagian` : 'hari terjadwal yang terlewat'} />
        <Tile label="Sisa jadwal" value={stats.remaining} sub={`dari ${stats.totalDays} hari`} />
      </div>

      <section className="rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-edge-sm p-4" aria-labelledby="garden-title">
        <div className="flex items-center gap-2">
          <h2 id="garden-title" className="font-display text-lg font-extrabold text-ink-900 flex-1">
            Kebun {MONTHS[monthDate.getMonth()]} {monthDate.getFullYear()}
          </h2>
          <button type="button" onClick={() => shiftMonth(-1)} disabled={month <= monthKey(habit.start)} className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-paper-200 disabled:opacity-30 disabled:cursor-not-allowed" aria-label="Bulan sebelumnya">
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => shiftMonth(1)} disabled={month >= monthKey(habit.end)} className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-paper-200 disabled:opacity-30 disabled:cursor-not-allowed" aria-label="Bulan berikutnya">
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <div className="mt-3 max-w-lg">
          <GardenMonth habit={habit} month={month} today={today} />
        </div>
        <ul className="mt-3 flex flex-wrap gap-3 text-[11px] font-bold text-ink-700">
          <li className="inline-flex items-center gap-1"><HabitPlant stage={4} className="w-5 h-5" /> tuntas</li>
          <li className="inline-flex items-center gap-1"><HabitPlant stage={2} className="w-5 h-5" /> sebagian</li>
          <li className="inline-flex items-center gap-1"><HabitPlant stage={2} wilted className="w-5 h-5" /> bolong</li>
          <li className="inline-flex items-center gap-1"><HabitPlant stage={0} className="w-5 h-5 opacity-40" /> nanti</li>
        </ul>
      </section>

      {(habit.why || habit.tip) && (
        <div className="grid gap-2.5 md:grid-cols-2">
          {habit.why && (
            <div className="rounded-2xl bg-white border-2 border-ink-900/15 p-3">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-ink-600">Kenapa penting</p>
              <p className="mt-1 text-sm font-semibold text-ink-800">{habit.why}</p>
            </div>
          )}
          {habit.tip && (
            <div className="rounded-2xl bg-white border-2 border-ink-900/15 p-3">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-ink-600">Tips</p>
              <p className="mt-1 text-sm font-semibold text-ink-800">{habit.tip}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
