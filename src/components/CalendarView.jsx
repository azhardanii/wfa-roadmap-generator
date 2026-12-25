import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, CalendarDays, Check, AlertTriangle, ExternalLink, Eye, EyeOff, Loader2, CalendarClock, X, ListChecks } from 'lucide-react';
import TimeframePicker from './TimeframePicker';
import TaskDurationEditor from './TaskDurationEditor';
import { HabitPlant, HabitTapButton, plantForDay } from './HabitPlant';
import { buildHabitEvents, isHabitItem } from '../services/habits';
import {
  addDays,
  buildCalendarEvents,
  daysInclusive,
  diffDays,
  eventsOnDay,
  formatDate,
  formatRange,
  layoutWeek,
  monthGrid,
  parseYMD,
  resolveTimeframe,
  todayYMD,
  toYMD
} from '../services/timeframe';

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const DOW = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

const monthTitle = (ymd) => {
  const d = parseYMD(ymd);
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
const dayTitle = (ymd) => {
  const d = parseYMD(ymd);
  return `${DAY_NAMES[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
const mondayOf = (ymd) => addDays(ymd, -((parseYMD(ymd).getDay() + 6) % 7));
const sameMonth = (a, b) => a.slice(0, 7) === b.slice(0, 7);
const firstOfMonth = (ymd, offset = 0) => {
  const d = parseYMD(ymd);
  return toYMD(new Date(d.getFullYear(), d.getMonth() + offset, 1));
};

function useIsNarrow() {
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.innerWidth < 640);
  useEffect(() => {
    const on = () => setNarrow(window.innerWidth < 640);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return narrow;
}

/** One bar in month/week grids. Text uses ink; the roadmap color carries identity. */
function EventBar({ placed, top, height, onClick, selected, showStep }) {
  const { event: ev, col, span, continuesLeft, continuesRight } = placed;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick(ev);
      }}
      title={`${ev.text} · ${ev.roadmapTitle} · ${formatRange(ev.start, ev.end)}`}
      className={`absolute z-[2] flex items-center gap-1 px-1.5 text-left overflow-hidden transition-all hover:z-[3] hover:-translate-y-px hover:shadow-edge-sm ${
        continuesLeft ? 'rounded-l-none' : 'rounded-l-md'
      } ${continuesRight ? 'rounded-r-none' : 'rounded-r-md'} ${selected ? 'ring-2 ring-ink-900 z-[3]' : ''} ${ev.overdue ? 'outline outline-1 outline-coral-500' : ''}`}
      style={{
        top,
        height,
        left: `calc(${(col / 7) * 100}% + 2px)`,
        width: `calc(${(span / 7) * 100}% - 4px)`,
        background: `${ev.color}${ev.completed ? '1A' : '2E'}`,
        borderLeft: continuesLeft ? 'none' : `3px solid ${ev.color}`
      }}
    >
      {ev.completed && <Check className="w-3 h-3 shrink-0 text-ink-700" />}
      {ev.overdue && <AlertTriangle className="w-3 h-3 shrink-0 text-coral-600" />}
      <span className={`truncate text-[10px] sm:text-[11px] font-bold leading-tight ${ev.completed ? 'line-through text-ink-500' : 'text-ink-900'}`}>
        {showStep ? `${ev.text}` : ev.text}
      </span>
      {showStep && <span className="hidden lg:inline truncate text-[9px] font-semibold text-ink-500 ml-auto pl-2 shrink-0 max-w-[40%]">{ev.stepTitle}</span>}
    </button>
  );
}

function WeekRow({ days, events, cursorMonth, today, selectedDay, selectedEventId, onSelectDay, onSelectEvent, maxLanes, laneH, headH, showStep = false, tall = false, habitDays = {} }) {
  const placed = useMemo(() => layoutWeek(events, days), [events, days]);
  const visible = placed.filter((p) => p.lane < maxLanes);
  const hiddenPerDay = days.map((d, i) => placed.filter((p) => p.lane >= maxLanes && i >= p.col && i < p.col + p.span).length);
  const usedLanes = Math.min(maxLanes, Math.max(0, ...placed.map((p) => p.lane + 1)));
  const rowH = headH + Math.max(usedLanes, tall ? 4 : 2) * laneH + (hiddenPerDay.some(Boolean) ? 18 : 6);

  return (
    <div className="relative border-b border-ink-900/10 last:border-b-0" style={{ height: rowH }}>
      <div className="absolute inset-0 grid grid-cols-7">
        {days.map((d, i) => {
          const isToday = d === today;
          const isSel = d === selectedDay;
          const outside = cursorMonth && !sameMonth(d, cursorMonth);
          const weekend = i >= 5;
          return (
            <button
              key={d}
              type="button"
              onClick={() => onSelectDay(d)}
              className={`relative text-left border-r border-ink-900/10 last:border-r-0 transition-colors ${isSel ? 'bg-marigold-100/80' : weekend ? 'bg-paper-100/60 hover:bg-paper-100' : 'hover:bg-white/80'}`}
              aria-label={dayTitle(d)}
              aria-pressed={isSel}
            >
              <span
                className={`absolute top-1.5 left-1.5 min-w-[22px] h-[22px] px-1 rounded-full flex items-center justify-center text-[11px] font-extrabold ${
                  isToday ? 'bg-coral-600 text-white sm-today-pulse' : outside ? 'text-ink-500 font-semibold' : 'text-ink-800'
                }`}
              >
                {parseYMD(d).getDate()}
              </span>
              {habitDays[d] && (
                <span className="absolute top-1 right-1 inline-flex items-center gap-0.5 rounded-full bg-white/90 border border-ink-900/15 pl-0.5 pr-1 text-[9px] font-extrabold text-ink-800 tabular-nums" aria-label={`${habitDays[d].done} dari ${habitDays[d].total} habit tuntas`}>
                  <HabitPlant stage={habitDays[d].done >= habitDays[d].total ? 4 : habitDays[d].done > 0 ? 2 : 1} wilted={habitDays[d].missed > 0 && d < today} className="w-3.5 h-3.5" />
                  {habitDays[d].done}/{habitDays[d].total}
                </span>
              )}
              {hiddenPerDay[i] > 0 && (
                <span className="absolute bottom-0.5 left-1.5 text-[9px] font-extrabold text-ink-500">+{hiddenPerDay[i]} lagi</span>
              )}
            </button>
          );
        })}
      </div>
      {visible.map((p) => (
        <EventBar
          key={p.event.id}
          placed={p}
          top={headH + p.lane * laneH}
          height={laneH - 3}
          onClick={onSelectEvent}
          selected={selectedEventId === p.event.id}
          showStep={showStep}
        />
      ))}
    </div>
  );
}

function EventDetail({ ev, onToggle, onOpenItem, onClose, onSetDuration }) {
  const [busy, setBusy] = useState(false);
  const days = daysInclusive(ev.start, ev.end);
  return (
    <div className="rounded-2xl bg-white border-2 border-ink-900 shadow-edge-sm p-3.5 space-y-2.5 sm-live-pop">
      <div className="flex items-start gap-2">
        <span className="mt-1 w-3 h-3 rounded-full shrink-0" style={{ background: ev.color }} aria-hidden="true" />
        <p className={`flex-1 text-sm font-extrabold leading-snug ${ev.completed ? 'line-through text-ink-500' : 'text-ink-900'}`}>{ev.text}</p>
        <button type="button" onClick={onClose} className="p-0.5 rounded-md text-ink-400 hover:text-ink-900" aria-label="Tutup detail">
          <X className="w-4 h-4" />
        </button>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[11px]">
        <dt className="font-extrabold text-ink-500">Roadmap</dt>
        <dd className="font-bold text-ink-900">{ev.roadmapTitle}</dd>
        <dt className="font-extrabold text-ink-500">Fase</dt>
        <dd className="font-bold text-ink-900">
          {ev.stepIdx + 1}. {ev.stepTitle}
        </dd>
        <dt className="font-extrabold text-ink-500">Jadwal</dt>
        <dd className="font-bold text-ink-900 flex flex-wrap items-center gap-1.5">
          <span>{formatRange(ev.start, ev.end)} · {days} hari</span>
          {onSetDuration && (
            <TaskDurationEditor
              compact
              align="right"
              task={{ plannedStart: ev.start, plannedEnd: ev.end, manualDays: ev.manualDays }}
              onChange={(d) => onSetDuration(ev.roadmapId, ev.stepId, ev.taskId, d)}
            />
          )}
        </dd>
        <dt className="font-extrabold text-ink-500">Status</dt>
        <dd className={`font-extrabold ${ev.completed ? 'text-leaf-700' : ev.overdue ? 'text-coral-600' : 'text-ink-700'}`}>
          {ev.completed
            ? `Selesai${ev.completedAt ? ` ${formatDate(toYMD(new Date(ev.completedAt)))}` : ''}`
            : ev.overdue
            ? `Terlambat ${diffDays(ev.end, todayYMD())} hari`
            : 'Belum selesai'}
        </dd>
      </dl>
      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onToggle(ev.roadmapId, ev.stepId, ev.taskId);
            } finally {
              setBusy(false);
            }
          }}
          className={`sm-press inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold ${ev.completed ? 'bg-paper-200 text-ink-800' : 'bg-leaf-700 hover:bg-leaf-600 text-white'}`}
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
          {ev.completed ? 'Batalkan selesai' : 'Tandai selesai'}
        </button>
        <button type="button" onClick={() => onOpenItem(ev.roadmapId)} className="sm-press-soft inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white text-xs font-extrabold text-ink-800">
          <ExternalLink className="w-3.5 h-3.5" /> Buka roadmap
        </button>
      </div>
    </div>
  );
}

function DayItem({ ev, active, onClick }) {
  return (
    <button
      type="button"
      onClick={() => onClick(ev)}
      className={`w-full text-left flex items-start gap-2 px-2.5 py-2 rounded-xl border-2 transition-colors ${active ? 'border-ink-900 bg-white' : 'border-transparent hover:bg-white'}`}
    >
      <span className="mt-0.5 w-1 self-stretch rounded-full shrink-0" style={{ background: ev.color }} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className={`block text-xs font-bold leading-snug ${ev.completed ? 'line-through text-ink-400' : 'text-ink-900'}`}>{ev.text}</span>
        <span className="block text-[10px] font-semibold text-ink-500 truncate">
          {ev.roadmapTitle} · {ev.start === ev.end ? '1 hari' : formatRange(ev.start, ev.end)}
        </span>
      </span>
      {ev.completed ? <Check className="w-3.5 h-3.5 text-leaf-600 shrink-0" /> : ev.overdue ? <AlertTriangle className="w-3.5 h-3.5 text-coral-600 shrink-0" /> : null}
    </button>
  );
}

export default function CalendarView({ items = [], focus = null, onToggleTask, onOpenItem, onSetTimeframe, onSetTaskDuration, onTapHabit }) {
  const today = todayYMD();
  const narrow = useIsNarrow();
  const [view, setView] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 640 ? 'agenda' : 'month'));
  const [cursor, setCursor] = useState(focus?.date || today);
  const [selectedDay, setSelectedDay] = useState(focus?.date || today);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [hidden, setHidden] = useState(() => new Set());
  const [hideDone, setHideDone] = useState(false);
  const [slide, setSlide] = useState({ dir: 'next', key: 0 });
  const [tfFor, setTfFor] = useState(null); // { id, draft }

  useEffect(() => {
    if (focus?.date) {
      setCursor(focus.date);
      setSelectedDay(focus.date);
      setSelectedEvent(null);
    }
  }, [focus?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const { events, roadmaps, undated } = useMemo(() => buildCalendarEvents(items, today), [items, today]);
  const shown = useMemo(() => events.filter((e) => !hidden.has(e.roadmapId) && (!hideDone || !e.completed)), [events, hidden, hideDone]);

  // Keep the selected event fresh after toggles.
  const currentSel = selectedEvent ? events.find((e) => e.id === selectedEvent.id) || null : null;

  const go = (delta) => {
    setSlide((s) => ({ dir: delta > 0 ? 'next' : 'prev', key: s.key + 1 }));
    if (view === 'week') setCursor((c) => addDays(c, 7 * delta));
    else setCursor((c) => firstOfMonth(c, delta));
  };
  const goToday = () => {
    setSlide((s) => ({ dir: diffDays(cursor, today) >= 0 ? 'next' : 'prev', key: s.key + 1 }));
    setCursor(today);
    setSelectedDay(today);
  };

  const grid = useMemo(() => monthGrid(cursor), [cursor]);
  const weeks = useMemo(() => Array.from({ length: 6 }, (_, i) => grid.slice(i * 7, i * 7 + 7)), [grid]);
  const weekDays = useMemo(() => {
    const m = mondayOf(cursor);
    return Array.from({ length: 7 }, (_, i) => addDays(m, i));
  }, [cursor]);

  // Agenda: tasks grouped by start day (clamped to the month start for ongoing ones).
  const agenda = useMemo(() => {
    const mStart = firstOfMonth(cursor);
    const mEnd = addDays(firstOfMonth(cursor, 1), -1);
    const groups = new Map();
    shown
      .filter((e) => diffDays(e.end, mStart) <= 0 && diffDays(mEnd, e.start) <= 0)
      .forEach((e) => {
        const key = diffDays(mStart, e.start) < 0 ? mStart : e.start;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(e);
      });
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [shown, cursor]);

  const dayEvents = useMemo(() => eventsOnDay(shown, selectedDay), [shown, selectedDay]);
  const habitRange = useMemo(() => {
    const from = addDays(firstOfMonth(cursor), -7);
    const to = addDays(firstOfMonth(cursor, 1), 7);
    return buildHabitEvents(items, from, to, today);
  }, [items, cursor, today]);
  const habitDays = useMemo(() => {
    const map = {};
    for (const e of habitRange) {
      const m = (map[e.ymd] ||= { total: 0, done: 0, missed: 0 });
      m.total += 1;
      if (e.state === 'done') m.done += 1;
      if (e.state === 'missed') m.missed += 1;
    }
    return map;
  }, [habitRange]);
  const habitById = useMemo(() => new Map(items.filter(isHabitItem).map((h) => [h.id, h])), [items]);
  const dayHabits = habitRange.filter((e) => e.ymd === selectedDay);
  const monthStats = useMemo(() => {
    const mStart = firstOfMonth(cursor);
    const mEnd = addDays(firstOfMonth(cursor, 1), -1);
    const inMonth = events.filter((e) => diffDays(e.end, mStart) <= 0 && diffDays(mEnd, e.start) <= 0);
    return { total: inMonth.length, done: inMonth.filter((e) => e.completed).length, overdue: inMonth.filter((e) => e.overdue).length };
  }, [events, cursor]);

  const title = view === 'week' ? formatRange(weekDays[0], weekDays[6]) : monthTitle(cursor);
  const selectEvent = (ev) => {
    setSelectedEvent(ev);
    setSelectedDay(diffDays(ev.start, selectedDay) >= 0 && diffDays(selectedDay, ev.end) >= 0 ? selectedDay : ev.start);
  };

  const toggleRoadmap = (id) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="space-y-4 pb-6">
      {/* Toolbar */}
      <div className="sm-enter rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-edge-sm p-3 sm:p-4 flex flex-wrap items-center gap-2 sm:gap-3">
        <span className="w-10 h-10 rounded-2xl bg-lake-200 border-2 border-ink-900 flex items-center justify-center shrink-0">
          <CalendarDays className="w-5 h-5 text-ink-900" />
        </span>
        <div className="min-w-0 mr-auto">
          <h1 key={`${title}-${slide.key}`} className={`font-display text-xl sm:text-2xl font-extrabold text-ink-900 leading-tight ${slide.dir === 'next' ? 'sm-month-next' : 'sm-month-prev'}`}>
            {title}
          </h1>
          <p className="text-[11px] font-semibold text-ink-500">
            {monthStats.total} tugas bulan ini · {monthStats.done} selesai{monthStats.overdue ? ` · ${monthStats.overdue} terlambat` : ''}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={goToday} className="sm-press-soft px-3 py-1.5 rounded-full bg-white text-xs font-extrabold text-ink-900">
            Hari ini
          </button>
          <button type="button" onClick={() => go(-1)} className="sm-press-soft w-8 h-8 rounded-full bg-white flex items-center justify-center" aria-label="Sebelumnya">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => go(1)} className="sm-press-soft w-8 h-8 rounded-full bg-white flex items-center justify-center" aria-label="Berikutnya">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <div className="flex p-1 rounded-full bg-paper-200/80 border-2 border-ink-900/10" role="tablist" aria-label="Tampilan kalender">
          {[
            { id: 'month', label: 'Bulan' },
            { id: 'week', label: 'Minggu' },
            { id: 'agenda', label: 'Agenda' }
          ].map((v) => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={view === v.id}
              onClick={() => setView(v.id)}
              className={`px-3 py-1 rounded-full text-[11px] font-extrabold transition-all ${view === v.id ? 'bg-ink-900 text-white shadow-edge-sm' : 'text-ink-600 hover:text-ink-900'}`}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {/* Legend / filters */}
      {(roadmaps.length > 0 || undated.length > 0) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {roadmaps.map((r) => {
            const off = hidden.has(r.id);
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => toggleRoadmap(r.id)}
                aria-pressed={!off}
                className={`inline-flex items-center gap-1.5 pl-2 pr-2.5 py-1 rounded-full border-2 text-[11px] font-extrabold transition-all ${
                  off ? 'border-ink-900/10 bg-paper-100 text-ink-400' : 'border-ink-900/20 bg-white text-ink-900 hover:border-ink-900'
                }`}
                title={off ? 'Tampilkan' : 'Sembunyikan'}
              >
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: off ? '#B7C2BC' : r.color }} aria-hidden="true" />
                <span className="max-w-[180px] truncate">{r.title}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setHideDone((v) => !v)}
            className="ml-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border-2 border-ink-900/15 hover:border-ink-900 text-[11px] font-extrabold text-ink-700"
          >
            {hideDone ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {hideDone ? 'Tampilkan yang selesai' : 'Sembunyikan yang selesai'}
          </button>
        </div>
      )}

      {undated.length > 0 && (
        <div className="rounded-2xl bg-marigold-100 border-2 border-ink-900/20 p-3 space-y-2">
          <p className="text-xs font-extrabold text-ink-900 flex items-center gap-1.5">
            <CalendarClock className="w-4 h-4" /> {undated.length} roadmap belum punya jangka waktu, jadi belum muncul di kalender.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {undated.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => setTfFor(tfFor?.id === u.id ? null : { id: u.id, title: u.title, draft: resolveTimeframe('3m') })}
                className={`px-2.5 py-1 rounded-full border-2 text-[11px] font-extrabold ${tfFor?.id === u.id ? 'bg-ink-900 text-white border-ink-900' : 'bg-white border-ink-900/20 hover:border-ink-900 text-ink-800'}`}
              >
                Atur: {u.title}
              </button>
            ))}
          </div>
          {tfFor && (
            <div className="rounded-2xl bg-white border-2 border-ink-900 p-3 space-y-2 sm-live-pop">
              <p className="text-[11px] font-extrabold text-ink-700">Jangka waktu untuk "{tfFor.title}". Fase dan tugas dijadwalkan otomatis.</p>
              <TimeframePicker value={tfFor.draft} onChange={(d) => setTfFor((t) => ({ ...t, draft: d }))} />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!tfFor.draft || Boolean(tfFor.draft.error)}
                  onClick={async () => {
                    await onSetTimeframe(tfFor.id, tfFor.draft);
                    setTfFor(null);
                  }}
                  className="sm-press px-4 py-1.5 rounded-full bg-leaf-700 text-white text-xs font-extrabold disabled:opacity-40"
                >
                  Simpan & jadwalkan
                </button>
                <button type="button" onClick={() => setTfFor(null)} className="px-4 py-1.5 rounded-full bg-paper-200 text-xs font-bold text-ink-800">
                  Batal
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {events.length === 0 && undated.length === 0 && (
        <div className="rounded-3xl bg-paper-50 border-2 border-dashed border-ink-900/25 p-10 text-center">
          <p className="text-4xl sm-sticker-bob inline-block" aria-hidden="true">🗓️</p>
          <p className="text-sm font-extrabold text-ink-800 mt-2">Kalendermu masih kosong.</p>
          <p className="text-xs font-semibold text-ink-500 mt-1">Buat roadmap dengan jangka waktu, setiap tugasnya otomatis terjadwal di sini.</p>
        </div>
      )}

      <div className="grid lg:grid-cols-[1fr_300px] gap-4 items-start">
        {/* Main calendar */}
        <div key={`${view}-${slide.key}`} className={`${slide.dir === 'next' ? 'sm-month-next' : 'sm-month-prev'} rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-edge-sm overflow-hidden`}>
          {view !== 'agenda' && (
            <div className="grid grid-cols-7 border-b-2 border-ink-900/15 bg-paper-100">
              {(view === 'week' ? weekDays : DOW).map((d, i) => (
                <div key={i} className={`px-1.5 py-2 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider ${i >= 5 ? 'text-coral-600' : 'text-ink-500'}`}>
                  {view === 'week' ? (
                    <>
                      {DOW[i]} <span className={`ml-0.5 ${d === today ? 'text-coral-600' : 'text-ink-900'}`}>{parseYMD(d).getDate()}</span>
                    </>
                  ) : (
                    d
                  )}
                </div>
              ))}
            </div>
          )}

          {view === 'month' &&
            weeks.map((days) => (
              <WeekRow
                key={days[0]}
                days={days}
                events={shown}
                habitDays={habitDays}
                cursorMonth={cursor}
                today={today}
                selectedDay={selectedDay}
                selectedEventId={currentSel?.id}
                onSelectDay={(d) => {
                  setSelectedDay(d);
                  setSelectedEvent(null);
                }}
                onSelectEvent={selectEvent}
                maxLanes={narrow ? 2 : 3}
                laneH={narrow ? 18 : 22}
                headH={30}
              />
            ))}

          {view === 'week' && (
            <WeekRow
              days={weekDays}
              events={shown}
              cursorMonth={null}
              today={today}
              selectedDay={selectedDay}
              selectedEventId={currentSel?.id}
              onSelectDay={(d) => {
                setSelectedDay(d);
                setSelectedEvent(null);
              }}
              onSelectEvent={selectEvent}
              maxLanes={40}
              laneH={narrow ? 24 : 28}
              headH={34}
              showStep
              tall
            />
          )}

          {view === 'agenda' && (
            <div className="p-3 sm:p-4">
              {agenda.length === 0 ? (
                <p className="text-sm font-semibold text-ink-500 text-center py-10">Tidak ada tugas di bulan ini.</p>
              ) : (
                <ol className="space-y-4 sm-stagger">
                  {agenda.map(([day, list]) => (
                    <li key={day} className="grid grid-cols-[52px_1fr] gap-3">
                      <button type="button" onClick={() => setSelectedDay(day)} className="text-center">
                        <span className={`block text-[10px] font-extrabold uppercase ${day === today ? 'text-coral-600' : 'text-ink-500'}`}>{DOW[(parseYMD(day).getDay() + 6) % 7]}</span>
                        <span
                          className={`mx-auto mt-0.5 w-10 h-10 rounded-full flex items-center justify-center font-display text-lg font-extrabold ${
                            day === today ? 'bg-coral-600 text-white sm-today-pulse' : 'text-ink-900'
                          }`}
                        >
                          {parseYMD(day).getDate()}
                        </span>
                      </button>
                      <div className="space-y-1.5 min-w-0">
                        {list.map((ev) => (
                          <div key={ev.id}>
                            <DayItem ev={ev} active={currentSel?.id === ev.id} onClick={selectEvent} />
                            {currentSel?.id === ev.id && narrow && (
                              <div className="mt-1.5">
                                <EventDetail ev={currentSel} onToggle={onToggleTask} onOpenItem={onOpenItem} onClose={() => setSelectedEvent(null)} onSetDuration={onSetTaskDuration} />
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </div>

        {/* Side panel: selected day / event */}
        <aside className="space-y-3 lg:sticky lg:top-20">
          {currentSel && !(view === 'agenda' && narrow) && (
            <EventDetail ev={currentSel} onToggle={onToggleTask} onOpenItem={onOpenItem} onClose={() => setSelectedEvent(null)} onSetDuration={onSetTaskDuration} />
          )}
          <div className="rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-edge-sm p-3.5">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-ink-500 flex items-center gap-1.5">
              <ListChecks className="w-3.5 h-3.5" /> {selectedDay === today ? 'Hari ini' : 'Tanggal dipilih'}
            </p>
            <h2 className="font-display text-base font-extrabold text-ink-900 mt-0.5">{dayTitle(selectedDay)}</h2>
            {dayHabits.length > 0 && (
              <div className="mt-2 rounded-2xl bg-leaf-100/60 border border-leaf-500/30 p-2 space-y-2">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-ink-700">Habit</p>
                {dayHabits.map((e) => {
                  const h = habitById.get(e.habitId);
                  if (!h) return null;
                  return (
                    <div key={e.id} className="flex flex-wrap items-center gap-2">
                      <button type="button" onClick={() => onOpenItem(h.id)} className="flex-1 min-w-[120px] text-left text-xs font-extrabold text-ink-900 hover:underline">
                        {h.title}
                      </button>
                      {selectedDay === today && onTapHabit ? (
                        <HabitTapButton habit={h} today={today} onTap={(d) => onTapHabit(h.id, d)} size="sm" />
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-ink-700">
                          <HabitPlant stage={plantForDay(h, e.ymd, today).stage} wilted={e.state === 'missed'} className="w-6 h-6" />
                          {e.state === 'upcoming' ? 'nanti' : `${e.count}/${e.target}${e.state === 'missed' ? ' · bolong' : ''}`}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {dayEvents.length === 0 ? (
              <p className="text-xs font-semibold text-ink-500 mt-3">{dayHabits.length ? 'Tidak ada tugas roadmap di tanggal ini.' : 'Tidak ada tugas di tanggal ini.'}</p>
            ) : (
              <div className="mt-2 space-y-1 sm-stagger" key={selectedDay}>
                {dayEvents.map((ev) => (
                  <DayItem key={ev.id} ev={ev} active={currentSel?.id === ev.id} onClick={selectEvent} />
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
