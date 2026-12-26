import React, { useMemo, useState } from 'react';
import { Pencil, Pause, Play, Trash2, ChevronLeft, ChevronRight, Map as MapIcon, Sparkles, CalendarPlus, PartyPopper, AlertTriangle } from 'lucide-react';
import HabitEditor from './HabitEditor';
import HabitInsightPanel from './HabitInsightPanel';
import { HabitTapButton, DayMark } from './HabitPlant';
import { habitStats, habitStatus, formatSchedule, formatAmount, applyHabitEdit, pauseHabit, resumeHabit, dayState, canLog, AUTO_COMPLETE_ADHERENCE } from '../services/habits';
import { todayYMD, formatDate, parseYMD, toYMD } from '../services/timeframe';

const STATUS = {
  active: { label: 'Aktif', cls: 'bg-leaf-100 text-leaf-700 border-leaf-500' },
  upcoming: { label: 'Akan datang', cls: 'bg-lake-100 text-ink-800 border-lake-300' },
  ended: { label: 'Periode selesai', cls: 'bg-paper-200 text-ink-800 border-ink-900/20' },
  paused: { label: 'Dijeda', cls: 'bg-marigold-100 text-ink-800 border-marigold-400' },
  completed: { label: 'Target tercapai', cls: 'bg-leaf-700 text-white border-ink-900' }
};
const DOW = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const STATE_TEXT = { done: 'tercatat', missed: 'bolong', open: 'belum dicatat, ketuk untuk mencatat', upcoming: 'nanti', off: 'tidak terjadwal' };

function Tile({ label, value, sub }) {
  return (
    <div className="rounded-2xl bg-white border-2 border-ink-900/15 p-3">
      <p className="text-[10px] font-extrabold uppercase tracking-wider text-ink-600">{label}</p>
      <p className="font-display text-xl font-extrabold text-ink-900 tabular-nums mt-0.5">{value}</p>
      {sub && <p className="text-[11px] font-semibold text-ink-600 leading-snug">{sub}</p>}
    </div>
  );
}

const monthKey = (ymd) => ymd.slice(0, 7);

function HabitCalendar({ habit, month, today, onTapToday }) {
  const first = parseYMD(`${month}-01`);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => toYMD(new Date(first.getFullYear(), first.getMonth(), i + 1)))];
  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] font-extrabold uppercase tracking-wider text-ink-600">
        {DOW.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <ol className="mt-1.5 grid grid-cols-7 gap-1.5">
        {cells.map((ymd, i) => {
          if (!ymd) return <li key={`x${i}`} aria-hidden="true" />;
          const state = dayState(habit, ymd, today);
          const day = Number(ymd.slice(8));
          const tappable = canLog(habit, ymd, today) && state === 'open';
          const label = `${formatDate(ymd)}: ${STATE_TEXT[state]}`;
          const cls = `relative h-14 sm:h-16 w-full rounded-xl flex items-center justify-center ${ymd === today ? 'ring-2 ring-marigold-400 bg-marigold-100/70' : state === 'off' ? 'bg-paper-100/40' : 'bg-white border border-ink-900/10'}`;
          const inner = (
            <>
              <span className="absolute top-1 left-1.5 text-[10px] font-extrabold text-ink-700 tabular-nums">{day}</span>
              <DayMark state={state} size="w-6 h-6 sm:w-7 sm:h-7" />
            </>
          );
          return (
            <li key={ymd}>
              {tappable ? (
                <button type="button" onClick={onTapToday} className={`${cls} hover:bg-marigold-200`} aria-label={label}>
                  {inner}
                </button>
              ) : (
                <div className={cls} role="img" aria-label={label}>
                  {inner}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default function HabitView({ habit, onUpdate, onTap, onDelete, onOpenSource, onExtend, onRequestInsight, onApplyInsight }) {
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
  const needsExtend = stats.periodEnded && !stats.goalReached && (habit.goalTotal ? true : (stats.adherence ?? 0) < AUTO_COMPLETE_ADHERENCE);
  const unit = habit.unit ? ` ${habit.unit}` : '';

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
            onUpdate(applyHabitEdit(habit, fields, today), 'habit_edited');
            setEditing(false);
          }}
        />
      </section>
    );
  }

  return (
    <div className="space-y-4 pb-6">
      <section className="sm-enter rounded-[28px] border-2 border-ink-900 shadow-pop p-5 sm:p-6 bg-gradient-to-br from-leaf-100 via-paper-50 to-marigold-100">
        <div className="flex flex-col sm:flex-row sm:items-start gap-3">
          <div className="min-w-0 sm:flex-1">
            <span className={`inline-block px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold ${STATUS[status].cls}`}>{STATUS[status].label}</span>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ink-900 mt-1.5 break-words">{habit.title}</h1>
            <p className="text-sm font-semibold text-ink-700 mt-1">
              {formatSchedule(habit)} · {formatDate(habit.start, { year: false })} s/d {formatDate(habit.end)}
              {habit.goalTotal ? ` · target ${formatAmount(habit.goalTotal)}${unit}` : ''}
            </p>
            {(habit.source?.roadmapId || habit.source?.visionId) && (
              <button type="button" onClick={() => onOpenSource(habit.source.roadmapId || habit.source.visionId)} className="mt-2 inline-flex items-center gap-1.5 text-xs font-extrabold text-ink-800 underline underline-offset-2 hover:text-ink-900">
                {habit.source.roadmapId ? <MapIcon className="w-3.5 h-3.5" aria-hidden="true" /> : <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
                {habit.source.roadmapId ? 'Buka roadmap asal' : 'Buka vision asal'}
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5 sm:shrink-0">
            <button type="button" onClick={() => setEditing(true)} className="sm-press-soft inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white text-xs font-extrabold text-ink-900">
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" /> Edit
            </button>
            {status !== 'ended' && status !== 'completed' && (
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
      </section>

      {stats.goalReached && habit.goalTotal && (
        <div className="rounded-2xl bg-leaf-100 border-2 border-leaf-600 p-3 flex items-center gap-2" role="status">
          <PartyPopper className="w-5 h-5 text-leaf-700 shrink-0" aria-hidden="true" />
          <p className="text-sm font-extrabold text-ink-900">
            Bunganya mekar! Target {formatAmount(habit.goalTotal)}
            {unit} tercapai dalam {stats.sessionsDone} sesi.
          </p>
        </div>
      )}
      {needsExtend && (
        <div className="rounded-2xl bg-marigold-100 border-2 border-marigold-400 p-3 flex flex-wrap items-center gap-2" role="status">
          <p className="text-xs font-bold text-ink-800 flex-1 min-w-[200px]">
            Periode selesai di {stats.progressPct}% target. {habit.source?.roadmapId ? 'Task roadmap-nya tercentang otomatis saat target tercapai.' : 'Perpanjang supaya bunganya sempat mekar.'}
          </p>
          <button type="button" onClick={() => onExtend(habit)} className="sm-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-ink-900 text-white text-xs font-extrabold">
            <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" /> Perpanjang 7 hari
          </button>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] items-start">
        <div className="space-y-3">
          <section aria-labelledby="flower-title" className="rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-edge-sm p-4">
            <h2 id="flower-title" className="font-display text-lg font-extrabold text-ink-900">
              Bunga habit ini
            </h2>
            <p className="text-xs font-semibold text-ink-600">Tumbuh dari setiap sesi yang kamu catat, mekar saat target tercapai.</p>
            <div className="mt-3">
              <HabitTapButton habit={habit} today={today} onTap={onTap} size="lg" />
            </div>
            <p className="mt-3 text-[11px] font-semibold text-ink-700 leading-relaxed">
              {stats.goalReached
                ? 'Target sudah terpenuhi. Sesi berikutnya tetap tercatat sebagai bonus.'
                : `Butuh ${stats.sessionsNeeded} sesi, tinggal ${stats.sessionsLeft}. Jadwal tersisa ${stats.remaining} sesi.`}
            </p>
            {!stats.goalReached && !stats.onTrackPossible && (
              <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-coral-100 border border-coral-300 p-2 text-[11px] font-bold text-coral-600">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" /> Sisa jadwal tidak cukup untuk mencapai target. Tambah hari di jadwal, perpanjang tanggal, atau naikkan jumlah per sesi.
              </p>
            )}
          </section>
          <div className="grid grid-cols-2 gap-2.5">
            <Tile label="Konsisten" value={stats.adherence == null ? '-' : `${stats.adherence}%`} sub={stats.adherence == null ? 'Mulai dihitung setelah jadwal pertama' : 'dari jadwal yang sudah lewat'} />
            <Tile label="Beruntun" value={stats.streak} sub={`Terpanjang ${stats.longest} sesi`} />
            <Tile label="Bolong" value={stats.missed} sub="jadwal yang terlewat" />
            <Tile label="Terkumpul" value={`${formatAmount(stats.doneAmount)}${unit}`} sub={`${stats.sessionsDone} sesi`} />
          </div>
        </div>

        <div className="space-y-3 min-w-0">
          <section className="rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-edge-sm p-4" aria-labelledby="calendar-title">
            <div className="flex items-center gap-2">
              <h2 id="calendar-title" className="font-display text-lg font-extrabold text-ink-900 flex-1">
                {MONTHS[monthDate.getMonth()]} {monthDate.getFullYear()}
              </h2>
              <button type="button" onClick={() => shiftMonth(-1)} disabled={month <= monthKey(habit.start)} className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-paper-200 disabled:opacity-30 disabled:cursor-not-allowed" aria-label="Bulan sebelumnya">
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button type="button" onClick={() => shiftMonth(1)} disabled={month >= monthKey(habit.end)} className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-paper-200 disabled:opacity-30 disabled:cursor-not-allowed" aria-label="Bulan berikutnya">
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-3">
              <HabitCalendar habit={habit} month={month} today={today} onTapToday={() => onTap(1)} />
            </div>
            <ul className="mt-3 flex flex-wrap gap-3 text-[11px] font-bold text-ink-700">
              <li className="inline-flex items-center gap-1.5"><DayMark state="done" size="w-4 h-4" /> tercatat</li>
              <li className="inline-flex items-center gap-1.5"><DayMark state="open" size="w-4 h-4" /> hari ini, ketuk</li>
              <li className="inline-flex items-center gap-1.5"><DayMark state="missed" size="w-4 h-4" /> bolong</li>
              <li className="inline-flex items-center gap-1.5"><DayMark state="upcoming" size="w-4 h-4" /> jadwal nanti</li>
            </ul>
          </section>

          <HabitInsightPanel habit={habit} onRequest={onRequestInsight} onApply={onApplyInsight} />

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
      </div>
    </div>
  );
}
