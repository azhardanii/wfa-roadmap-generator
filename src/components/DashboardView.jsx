import React, { useMemo, useState } from 'react';
import {
  Map as MapIcon,
  Sparkles,
  CalendarDays,
  BarChart3,
  Bookmark,
  Download,
  MessageSquareHeart,
  Folder,
  FolderOpen,
  Check,
  AlertTriangle,
  ArrowRight,
  Flame,
  Trophy,
  Target,
  TrendingUp,
  Clock,
  Plus,
  Loader2,
  Activity
} from 'lucide-react';
import {
  addDays,
  buildCalendarEvents,
  computePace,
  diffDays,
  eventsOnDay,
  formatDate,
  formatRange,
  PACE_META,
  parseYMD,
  todayYMD,
  toYMD
} from '../services/timeframe';
import { PaceBadge } from './VisionRoadmapsInsightPanel';
import { JOB_STATUS } from '../services/roadmapQueue';
import OrbVisual from './OrbVisual';
import GettingStarted from './GettingStarted';
import NextStepCard from './NextStepCard';
import AffiliateInviteCard from './AffiliateInviteCard';
import { isRoadmapItem } from '../services/itemTypes';
import { HabitTapButton } from './HabitPlant';
import { isHabitItem, isDueOn, habitStats } from '../services/habits';

const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

const longDate = (ymd) => {
  const d = parseYMD(ymd);
  return `${DAY_NAMES[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

const greeting = () => {
  const h = new Date().getHours();
  if (h < 11) return 'Selamat pagi';
  if (h < 15) return 'Selamat siang';
  if (h < 18) return 'Selamat sore';
  return 'Selamat malam';
};

const mondayOf = (ymd) => {
  const d = parseYMD(ymd);
  return addDays(ymd, -((d.getDay() + 6) % 7));
};

// ---------------------------------------------------------------------------

function StatTile({ icon: Icon, label, value, sub, tone, delay = 0 }) {
  return (
    <div className="sm-live-rise p-4 sm:p-5 flex items-start gap-3" style={{ animationDelay: `${delay}ms` }}>
      <span className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center ${tone}`}>
        <Icon className="w-[18px] h-[18px]" />
      </span>
      <div>
        <div className="font-display text-2xl sm:text-3xl font-extrabold text-ink-900 leading-none tabular-nums">{value}</div>
        <div className="text-[11px] font-extrabold text-ink-600 mt-1">{label}</div>
        {sub && <div className="text-[10px] font-semibold text-ink-500 mt-0.5">{sub}</div>}
      </div>
    </div>
  );
}

function SectionCard({ title, icon: Icon, action, children, className = '' }) {
  return (
    <section className={`rounded-[28px] bg-white/80 ring-1 ring-ink-900/[0.06] shadow-[0_12px_32px_-18px_rgba(16,36,29,0.28)] p-4 sm:p-6 ${className}`}>
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="font-display text-base sm:text-lg font-extrabold text-ink-900 flex items-center gap-2">
          {Icon && <Icon className="w-[18px] h-[18px]" />} {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function AgendaRow({ ev, onToggle, onOpen }) {
  const [busy, setBusy] = useState(false);
  return (
    <li className="group flex items-start gap-2.5 py-2 px-2 rounded-2xl hover:bg-white transition-colors">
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
        className={`mt-0.5 w-5 h-5 shrink-0 rounded-md border-2 flex items-center justify-center transition-all ${
          ev.completed ? 'bg-leaf-600 border-ink-900 text-white sm-check-stamp' : 'bg-white border-ink-900/40 hover:border-ink-900'
        }`}
        aria-label={ev.completed ? 'Tandai belum selesai' : 'Tandai selesai'}
      >
        {busy ? <Loader2 className="w-3 h-3 animate-spin text-ink-600" /> : ev.completed ? <Check className="w-3 h-3" /> : null}
      </button>
      <button type="button" onClick={() => onOpen(ev)} className="min-w-0 flex-1 text-left">
        <p className={`text-xs sm:text-[13px] font-bold leading-snug ${ev.completed ? 'line-through text-ink-400' : 'text-ink-900'}`}>{ev.text}</p>
        <p className="text-[10px] font-semibold text-ink-500 flex items-center gap-1.5 mt-0.5 min-w-0">
          <span className="w-2 h-2 rounded-full shrink-0" style={{ background: ev.color }} aria-hidden="true" />
          <span className="truncate">{ev.roadmapTitle}</span>
          <span className="shrink-0">· {ev.start === ev.end ? formatDate(ev.start, { year: false }) : formatRange(ev.start, ev.end)}</span>
        </p>
      </button>
      {ev.overdue && (
        <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-coral-100 border border-coral-400 text-[9px] font-extrabold text-coral-600">
          <AlertTriangle className="w-3 h-3" /> telat
        </span>
      )}
    </li>
  );
}

/** Weekly completed-task bars (single series: one hue, value on hover + current week). */
function WeeklyBars({ weeks }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...weeks.map((w) => w.count));
  const total = weeks.reduce((n, w) => n + w.count, 0);
  return (
    <div>
      <div className="relative h-36 flex items-end gap-1.5 sm:gap-2 pt-5 border-b-2 border-ink-900/15" role="img" aria-label={`Tugas selesai per minggu, 8 minggu terakhir, total ${total}`}>
        {[0.5, 1].map((g) => (
          <span key={g} className="absolute inset-x-0 border-t border-dashed border-ink-900/10" style={{ bottom: `${g * 100}%` }} aria-hidden="true" />
        ))}
        {weeks.map((w, i) => {
          const h = (w.count / max) * 100;
          const isCurrent = i === weeks.length - 1;
          return (
            <div
              key={w.start}
              className="relative flex-1 h-full flex items-end justify-center"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              tabIndex={0}
            >
              {(hover === i || (isCurrent && hover === null)) && (
                <span className={`absolute -top-1 -translate-y-full whitespace-nowrap px-2 py-1 rounded-lg bg-ink-900 text-white text-[10px] font-extrabold z-10 sm-live-pop ${i >= weeks.length - 2 ? 'right-0' : i <= 1 ? 'left-0' : 'left-1/2 -translate-x-1/2'}`}>
                  {w.count} tugas · {formatDate(w.start, { year: false })}
                </span>
              )}
              <div
                className={`sm-grow-y w-full max-w-[34px] rounded-t-[4px] transition-colors ${isCurrent ? 'bg-leaf-600' : hover === i ? 'bg-leaf-500' : 'bg-leaf-400'}`}
                style={{ height: `${Math.max(h, w.count ? 4 : 1.5)}%`, animationDelay: `${i * 50}ms`, opacity: w.count ? 1 : 0.35 }}
              />
            </div>
          );
        })}
      </div>
      <div className="flex gap-1.5 sm:gap-2 mt-1.5">
        {weeks.map((w, i) => (
          <span key={w.start} className={`flex-1 text-center text-[9px] font-bold ${i === weeks.length - 1 ? 'text-ink-900' : 'text-ink-400'}`}>
            {i === weeks.length - 1 ? 'Minggu ini' : formatDate(w.start, { year: false })}
          </span>
        ))}
      </div>
      {total === 0 && <p className="text-[11px] font-semibold text-ink-500 mt-2">Belum ada tugas yang dicentang 8 minggu terakhir. Batang akan tumbuh tiap kamu menyelesaikan tugas.</p>}
      <table className="sr-only">
        <caption>Tugas selesai per minggu</caption>
        <tbody>
          {weeks.map((w) => (
            <tr key={w.start}>
              <th>{w.start}</th>
              <td>{w.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Gantt-style timeline of dated roadmaps with a "today" marker. */
function RoadmapTimeline({ roadmaps, today, onOpen }) {
  const [hover, setHover] = useState(null);
  if (!roadmaps.length) return null;
  let winStart = roadmaps.reduce((m, r) => (diffDays(m, r.timeframe.start) < 0 ? r.timeframe.start : m), roadmaps[0].timeframe.start);
  let winEnd = roadmaps.reduce((m, r) => (diffDays(r.timeframe.end, m) < 0 ? r.timeframe.end : m), roadmaps[0].timeframe.end);
  if (diffDays(today, winStart) > 0) winStart = today;
  if (diffDays(winEnd, today) > 0) winEnd = today;
  const span = Math.max(1, diffDays(winStart, winEnd) + 1);
  const pos = (ymd) => (diffDays(winStart, ymd) / span) * 100;
  const todayLeft = pos(today) + 50 / span;

  // Month ticks
  const ticks = [];
  const d = parseYMD(winStart);
  let cursor = toYMD(new Date(d.getFullYear(), d.getMonth() + 1, 1));
  while (diffDays(cursor, winEnd) >= 0 && ticks.length < 14) {
    ticks.push(cursor);
    const c = parseYMD(cursor);
    cursor = toYMD(new Date(c.getFullYear(), c.getMonth() + 1, 1));
  }

  return (
    <div className="relative">
      <div className="relative h-5 mb-1 ml-0 sm:ml-40">
        {ticks.map((t) => (
          <span key={t} className="absolute text-[9px] font-extrabold text-ink-400 -translate-x-1/2" style={{ left: `${pos(t)}%` }}>
            {MONTHS[parseYMD(t).getMonth()].slice(0, 3)}
          </span>
        ))}
      </div>
      <div className="space-y-2.5">
        {roadmaps.map((r, i) => {
          const left = pos(r.timeframe.start);
          const width = ((diffDays(r.timeframe.start, r.timeframe.end) + 1) / span) * 100;
          return (
            <div key={r.id} className="sm:flex sm:items-center gap-3">
              <button type="button" onClick={() => onOpen(r.id)} className="sm:w-40 shrink-0 text-left mb-1 sm:mb-0 min-w-0">
                <span className="flex items-center gap-1.5 text-[11px] font-extrabold text-ink-900 truncate hover:underline">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: r.color }} aria-hidden="true" />
                  <span className="truncate">{r.title}</span>
                </span>
              </button>
              <div className="relative flex-1 h-7 rounded-xl bg-paper-200/70 border border-ink-900/10">
                {ticks.map((t) => (
                  <span key={t} className="absolute inset-y-0 border-l border-dashed border-ink-900/10" style={{ left: `${pos(t)}%` }} aria-hidden="true" />
                ))}
                <button
                  type="button"
                  onClick={() => onOpen(r.id)}
                  onMouseEnter={() => setHover(r.id)}
                  onMouseLeave={() => setHover(null)}
                  className="sm-grow-x absolute inset-y-1 flex items-center rounded-lg ring-1 ring-ink-900/20 overflow-hidden hover:-translate-y-px transition-transform"
                  style={{ left: `${left}%`, width: `${Math.max(width, 1.5)}%`, background: `${r.color}33`, animationDelay: `${i * 90}ms` }}
                  aria-label={`${r.title}: ${formatRange(r.timeframe.start, r.timeframe.end)}, progres ${r.pct}%`}
                >
                  <span className="absolute inset-y-0 left-0" style={{ width: `${r.pct}%`, background: r.color }} />
                  <span className="relative px-1.5 text-[9px] font-extrabold text-ink-900 leading-none whitespace-nowrap">{r.pct}%</span>
                </button>
                {hover === r.id && (
                  <span className="absolute -top-1 -translate-y-full z-10 px-2 py-1 rounded-lg bg-ink-900 text-white text-[10px] font-extrabold whitespace-nowrap sm-live-pop" style={{ left: `${Math.min(left, 70)}%` }}>
                    {formatRange(r.timeframe.start, r.timeframe.end)} · {r.timeframe.days} hari · {PACE_META[r.pace?.status]?.label || '-'}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {/* Today marker over the bars column */}
      <div className="pointer-events-none absolute top-5 bottom-0 left-0 right-0 sm:left-[172px]">
        <div className="relative h-full">
          <span className="absolute top-0 bottom-0 w-0.5 bg-coral-500" style={{ left: `${todayLeft}%` }}>
            <span className="absolute -top-4 left-1/2 -translate-x-1/2 px-1.5 rounded-full bg-coral-500 text-white text-[8px] font-extrabold whitespace-nowrap">HARI INI</span>
          </span>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

export default function DashboardView({
  items = [],
  folders = [],
  activeItem,
  queueJobs = [],
  onOpenItem,
  onToggleTask,
  onOpenCalendar,
  onNavigate,
  onNewRoadmap,
  onNewVision,
  onOpenHistory,
  onOpenFolder,
  onBackupData,
  onOpenFeedback,
  onTapHabit
}) {
  const today = todayYMD();
  const habitsToday = items.filter((i) => isHabitItem(i) && isDueOn(i, today));
  const [backupDone, setBackupDone] = useState(false);

  const data = useMemo(() => {
    const { events, roadmaps: datedRoadmaps } = buildCalendarEvents(items, today);
    const colorById = new Map(datedRoadmaps.map((r) => [r.id, r.color]));
    const roadmaps = items.filter(isRoadmapItem);
    const visions = items.filter((i) => i.type === 'vision');

    const roadmapCards = roadmaps
      .map((r) => {
        const tasks = (r.steps || []).flatMap((s) => s.tasks || []);
        const done = tasks.filter((t) => t.completed).length;
        const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
        const nextStep = (r.steps || []).find((s) => (s.tasks || []).some((t) => !t.completed));
        return { id: r.id, title: r.title, pct, done, total: tasks.length, pace: computePace(r, today), nextStep: nextStep?.title || null, color: colorById.get(r.id) || '#8D9C95', updatedAt: r.updatedAt, timeframe: r.timeframe };
      })
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));

    // Weekly completions (8 weeks, Monday first)
    const thisMonday = mondayOf(today);
    const weeks = Array.from({ length: 8 }, (_, i) => ({ start: addDays(thisMonday, (i - 7) * 7), count: 0 }));
    const doneDays = new Set();
    roadmaps.forEach((r) =>
      (r.steps || []).forEach((s) =>
        (s.tasks || []).forEach((t) => {
          if (!t.completed || !t.completedAt) return;
          const day = toYMD(new Date(t.completedAt));
          doneDays.add(day);
          const idx = Math.floor(diffDays(weeks[0].start, day) / 7);
          if (idx >= 0 && idx < 8) weeks[idx].count += 1;
        })
      )
    );
    let streak = 0;
    for (let d = doneDays.has(today) ? today : addDays(today, -1); doneDays.has(d); d = addDays(d, -1)) streak += 1;

    const active = roadmapCards.filter((r) => r.total > 0 && r.pct < 100);
    const paceCount = {};
    roadmapCards.forEach((r) => {
      const k = r.pace ? r.pace.status : 'tanpa jadwal';
      paceCount[k] = (paceCount[k] || 0) + 1;
    });

    const visionGoals = visions.flatMap((v) => (v.areas || []).flatMap((a) => (a.goals || []).filter((g) => (g.period || 'mendatang') !== 'lalu')));

    const overdue = events.filter((e) => e.overdue).sort((a, b) => a.end.localeCompare(b.end));
    const todayEvents = eventsOnDay(events, today).sort((a, b) => Number(a.completed) - Number(b.completed));
    const upcoming = events.filter((e) => diffDays(today, e.start) > 0 && diffDays(e.start, addDays(today, 7)) >= 0 && !e.completed);

    const timeline = datedRoadmaps.map((r) => {
      const card = roadmapCards.find((c) => c.id === r.id);
      return { ...r, pct: card?.pct || 0, pace: card?.pace || null };
    });

    return {
      events,
      roadmapCards,
      visions,
      weeks,
      streak,
      active,
      paceCount,
      visionGoals,
      overdue,
      todayEvents,
      upcoming,
      timeline,
      doneThisWeek: weeks[7].count,
      doneLastWeek: weeks[6].count
    };
  }, [items, today]);

  const topFolders = useMemo(() => {
    const countIn = (fid) => {
      const direct = items.filter((i) => (i.folderId || null) === fid).length;
      return direct + folders.filter((f) => f.parentId === fid).reduce((n, f) => n + countIn(f.id), 0);
    };
    return folders.filter((f) => !f.parentId).map((f) => ({ ...f, count: countIn(f.id) }));
  }, [folders, items]);

  const runningJobs = queueJobs.filter((j) => j.status === JOB_STATUS.RUNNING || j.status === JOB_STATUS.WAITING).length;
  const behind = (data.paceCount['tertinggal'] || 0) + (data.paceCount['lewat tenggat'] || 0);
  const onTrack = (data.paceCount['sesuai jadwal'] || 0) + (data.paceCount['lebih cepat'] || 0);
  const weekDelta = data.doneThisWeek - data.doneLastWeek;
  const pendingToday = data.todayEvents.filter((e) => !e.completed).length;
  const lastRoadmap = isRoadmapItem(activeItem) ? activeItem : null;

  const openEvent = (ev) => onOpenCalendar(ev.start);

  const quick = [
    { label: 'Roadmap baru', icon: Plus, tone: 'bg-leaf-300', onClick: onNewRoadmap },
    { label: 'Vision board', icon: Sparkles, tone: 'bg-coral-200', onClick: onNewVision },
    { label: 'Kalender', icon: CalendarDays, tone: 'bg-lake-200', onClick: () => onNavigate('calendar') },
    { label: 'Insight AI', icon: BarChart3, tone: 'bg-marigold-200', onClick: () => onNavigate('insights') },
    { label: 'Log aktivitas', icon: Activity, tone: 'bg-lake-100', onClick: () => onNavigate('activity') },
    { label: 'Riwayat', icon: Bookmark, tone: 'bg-paper-300', onClick: onOpenHistory },
    {
      label: backupDone ? 'Tersimpan!' : 'Backup data',
      icon: backupDone ? Check : Download,
      tone: 'bg-leaf-100',
      onClick: async () => {
        await onBackupData?.();
        setBackupDone(true);
        setTimeout(() => setBackupDone(false), 2000);
      }
    },
    { label: 'Beri masukan', icon: MessageSquareHeart, tone: 'bg-coral-100', onClick: onOpenFeedback }
  ];

  return (
    <div className="space-y-6 sm:space-y-7 pb-6">
      <GettingStarted
        items={items}
        onNewVision={onNewVision}
        onNewRoadmap={onNewRoadmap}
        onOpenItem={onOpenItem}
        onNavigate={onNavigate}
        onOpenCalendar={() => onOpenCalendar(today)}
      />

      {/* HERO */}
      <section className="sm-enter relative overflow-hidden rounded-[28px] shadow-[0_22px_44px_-22px_rgba(8,28,21,0.7)] bg-gradient-to-br from-pine-950 via-pine-900 to-pine-800 text-white p-5 sm:p-7 sm:min-h-[270px] flex flex-col justify-between gap-4 sm:gap-6">
        <div className="absolute inset-0 roadmap-grid-bg-dark opacity-35 pointer-events-none" aria-hidden="true" />
        <div className="absolute -top-20 -right-10 w-72 h-72 rounded-full bg-leaf-400/20 blur-3xl pointer-events-none" aria-hidden="true" />
        {/* Animated journey map (same scene as the "Buat roadmap" header) as the card background */}
        {/* Full-width journey scene at its natural ratio (never cropped), fading in smoothly from the left */}
        {/* Tablet/desktop: full width at natural ratio */}
        <div className="hidden sm:block absolute inset-x-0 bottom-0 pointer-events-none" style={{
            WebkitMaskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.15) 25%, rgba(0,0,0,0.55) 50%, rgba(0,0,0,0.9) 75%, #000 100%)',
            maskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.15) 25%, rgba(0,0,0,0.55) 50%, rgba(0,0,0,0.9) 75%, #000 100%)'
          }} aria-hidden="true">
          <OrbVisual size="banner" fit="width" showSun={false} className="w-full" />
        </div>

        {/* Top: date + greeting */}
        <div className="relative [text-shadow:0_1px_10px_rgba(8,28,21,0.85)]">
          <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.2em] text-marigold-300">{longDate(today)}</p>
          <h1 className="font-display text-[28px] sm:text-4xl font-extrabold leading-tight mt-1">{greeting()}!</h1>
        </div>

        {/* Phones: the scene gets its own band between greeting and actions, so nothing covers it */}
        <div
          className="sm:hidden relative -mx-5 -my-2 h-36 pointer-events-none"
          style={{
            WebkitMaskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.35) 22%, #000 60%), linear-gradient(to bottom, #000 70%, transparent 100%)',
            WebkitMaskComposite: 'source-in',
            maskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.35) 22%, #000 60%), linear-gradient(to bottom, #000 70%, transparent 100%)',
            maskComposite: 'intersect'
          }}
          aria-hidden="true"
        >
          <OrbVisual size="banner" fit="cover" showSun={false} className="w-full h-full" />
        </div>

        {/* Bottom: status line + actions (same type size) */}
        <div className="relative flex flex-col items-start gap-2.5 max-w-full sm:max-w-2xl">
          <p className="max-w-full text-xs sm:text-sm text-white font-bold leading-snug px-3.5 py-2 rounded-2xl bg-pine-950/70 backdrop-blur-sm border border-white/10">
            {data.events.length === 0
              ? 'Atur jangka waktu di roadmap-mu, lalu tugas harianmu muncul di sini otomatis.'
              : pendingToday
              ? `Hari ini ada ${pendingToday} tugas menunggu${data.overdue.length ? ` dan ${data.overdue.length} tugas terlambat` : ''}.`
              : data.overdue.length
              ? `Tugas hari ini beres. Masih ada ${data.overdue.length} tugas terlambat untuk dikejar.`
              : 'Tugas hari ini sudah beres. Mantap!'}
          </p>
          <div className="flex flex-wrap gap-2 max-w-full">
            {lastRoadmap && (
              <button
                type="button"
                onClick={() => onOpenItem(lastRoadmap.id)}
                className="sm-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-marigold-300 hover:bg-marigold-200 text-ink-900 text-xs sm:text-sm font-bold leading-snug max-w-full"
              >
                <MapIcon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Lanjutkan: {lastRoadmap.title}</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}
            {runningJobs > 0 && (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-leaf-700/70 border border-leaf-300/40 text-xs sm:text-sm font-bold">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> {runningJobs} roadmap sedang dibuat
              </span>
            )}
          </div>
        </div>
      </section>

      {habitsToday.length > 0 && (
        <section aria-labelledby="dash-habit-title" className="rounded-[28px] bg-paper-50 border-2 border-ink-900 shadow-edge-sm p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="dash-habit-title" className="font-display text-lg font-extrabold text-ink-900 flex-1">
              Habit hari ini <span className="text-sm text-ink-600 tabular-nums">{habitsToday.filter((h) => habitStats(h, today).todayDone).length}/{habitsToday.length}</span>
            </h2>
            <button type="button" onClick={() => onNavigate?.('habit')} className="px-3 py-2 rounded-full text-xs font-extrabold text-ink-800 hover:bg-paper-200">
              Semua habit
            </button>
          </div>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {habitsToday.map((h) => (
              <li key={h.id} className="rounded-2xl bg-white border-2 border-ink-900/15 p-2.5">
                <button type="button" onClick={() => onOpenItem(h.id)} className="block w-full truncate text-left text-xs font-extrabold text-ink-900 hover:underline">
                  {h.title}
                </button>
                <div className="mt-1.5">
                  <HabitTapButton habit={h} today={today} onTap={(d) => onTapHabit?.(h.id, d)} size="sm" />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <NextStepCard
        items={items}
        events={data.events}
        today={today}
        preferRoadmapId={lastRoadmap?.id}
        onToggleTask={onToggleTask}
        onOpenItem={onOpenItem}
      />

      {/* STATS */}
      <div className="rounded-[28px] bg-white/80 ring-1 ring-ink-900/[0.06] shadow-[0_12px_32px_-18px_rgba(16,36,29,0.28)] grid grid-cols-2 lg:grid-cols-4 divide-ink-900/[0.06] [&>*:nth-child(odd)]:border-r lg:[&>*]:border-r lg:[&>*:last-child]:border-r-0 [&>*:nth-child(-n+2)]:border-b lg:[&>*]:border-b-0 [&>*]:border-ink-900/[0.06]">
        <StatTile
          icon={TrendingUp}
          label="Tugas selesai minggu ini"
          value={data.doneThisWeek}
          sub={weekDelta === 0 ? 'sama dengan minggu lalu' : `${weekDelta > 0 ? '+' : ''}${weekDelta} dari minggu lalu`}
          tone="bg-leaf-100 text-leaf-700"
          delay={40}
        />
        <StatTile icon={Flame} label="Hari beruntun" value={data.streak} sub={data.streak ? 'jaga apinya!' : 'centang 1 tugas hari ini'} tone="bg-coral-100 text-coral-600" delay={100} />
        <StatTile
          icon={Target}
          label="Roadmap aktif"
          value={data.active.length}
          sub={`${onTrack} sesuai jadwal · ${behind} tertinggal`}
          tone="bg-lake-100 text-lake-500"
          delay={160}
        />
        <StatTile
          icon={Trophy}
          label="Impian tercapai"
          value={`${data.visionGoals.filter((g) => g.status === 'tercapai').length}/${data.visionGoals.length}`}
          sub={`${data.visions.length} vision board`}
          tone="bg-marigold-100 text-marigold-700"
          delay={220}
        />
      </div>

      {/* AGENDA + CHART */}
      <div className="grid lg:grid-cols-[1.15fr_1fr] gap-5">
        <SectionCard
          title="Agenda"
          icon={Clock}
          action={
            <button type="button" onClick={() => onOpenCalendar(today)} className="text-[11px] font-extrabold text-leaf-700 hover:underline inline-flex items-center gap-1">
              Kalender <ArrowRight className="w-3 h-3" />
            </button>
          }
        >
          {data.events.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-3xl sm-sticker-bob inline-block" aria-hidden="true">📅</p>
              <p className="text-sm font-bold text-ink-700 mt-2">Belum ada tugas berjadwal.</p>
              <p className="text-xs font-semibold text-ink-500 mt-1">Roadmap dengan jangka waktu otomatis mengisi agenda ini.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {data.overdue.length > 0 && (
                <div className="rounded-2xl bg-coral-100/60 p-2">
                  <p className="px-2 pt-1 text-[10px] font-extrabold uppercase tracking-wider text-coral-600 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> Terlambat ({data.overdue.length})
                  </p>
                  <ul className="sm-stagger">
                    {data.overdue.slice(0, 4).map((ev) => (
                      <AgendaRow key={ev.id} ev={ev} onToggle={onToggleTask} onOpen={openEvent} />
                    ))}
                  </ul>
                  {data.overdue.length > 4 && <p className="px-2 pb-1 text-[10px] font-bold text-coral-600">+{data.overdue.length - 4} lainnya di kalender</p>}
                </div>
              )}
              <div>
                <p className="px-2 text-[10px] font-extrabold uppercase tracking-wider text-ink-500">Hari ini</p>
                {data.todayEvents.length ? (
                  <ul className="sm-stagger">
                    {data.todayEvents.map((ev) => (
                      <AgendaRow key={ev.id} ev={ev} onToggle={onToggleTask} onOpen={openEvent} />
                    ))}
                  </ul>
                ) : (
                  <p className="px-2 py-2 text-xs font-semibold text-ink-500">Tidak ada tugas terjadwal hari ini.</p>
                )}
              </div>
              {data.upcoming.length > 0 && (
                <div>
                  <p className="px-2 text-[10px] font-extrabold uppercase tracking-wider text-ink-500">7 hari ke depan</p>
                  <ul className="sm-stagger">
                    {data.upcoming.slice(0, 5).map((ev) => (
                      <AgendaRow key={ev.id} ev={ev} onToggle={onToggleTask} onOpen={openEvent} />
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </SectionCard>

        <div className="space-y-5">
          <SectionCard title="Tugas selesai per minggu" icon={TrendingUp}>
            <WeeklyBars weeks={data.weeks} />
          </SectionCard>
          <SectionCard title="Status jadwal" icon={Target}>
            {data.roadmapCards.length === 0 ? (
              <p className="text-xs font-semibold text-ink-500">Belum ada roadmap.</p>
            ) : (
              <ul className="grid grid-cols-2 gap-2">
                {['lebih cepat', 'sesuai jadwal', 'tertinggal', 'lewat tenggat', 'belum mulai', 'selesai', 'tanpa jadwal']
                  .filter((k) => data.paceCount[k])
                  .map((k) => (
                    <li key={k} className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-paper-100/70">
                      <PaceBadge status={k} />
                      <span className="font-display text-lg font-extrabold text-ink-900 tabular-nums">{data.paceCount[k]}</span>
                    </li>
                  ))}
              </ul>
            )}
          </SectionCard>
        </div>
      </div>

      {/* TIMELINE */}
      {data.timeline.length > 0 && (
        <SectionCard
          title="Timeline roadmap"
          icon={CalendarDays}
          action={
            <button type="button" onClick={() => onOpenCalendar(today)} className="text-[11px] font-extrabold text-leaf-700 hover:underline inline-flex items-center gap-1">
              Detail per tugas <ArrowRight className="w-3 h-3" />
            </button>
          }
        >
          <RoadmapTimeline roadmaps={data.timeline} today={today} onOpen={onOpenItem} />
        </SectionCard>
      )}

      {/* ROADMAPS + VISIONS */}
      <div className="grid lg:grid-cols-2 gap-5">
        <SectionCard
          title="Roadmap"
          icon={MapIcon}
          action={
            <button type="button" onClick={onNewRoadmap} className="text-[11px] font-extrabold text-leaf-700 hover:underline inline-flex items-center gap-1">
              <Plus className="w-3 h-3" /> Baru
            </button>
          }
        >
          {data.roadmapCards.length === 0 ? (
            <p className="text-xs font-semibold text-ink-500">Belum ada roadmap. Mulai dari tombol Buat.</p>
          ) : (
            <ul className="space-y-2 sm-stagger">
              {data.roadmapCards.slice(0, 5).map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => onOpenItem(r.id)}
                    className="w-full text-left rounded-2xl bg-paper-100/60 hover:bg-white hover:shadow-[0_8px_24px_-14px_rgba(16,36,29,0.35)] hover:-translate-y-0.5 transition-all p-3"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: r.color }} aria-hidden="true" />
                      <span className="flex-1 min-w-0 text-xs font-extrabold text-ink-900 truncate">{r.title}</span>
                      {r.pace ? <PaceBadge status={r.pace.status} /> : <PaceBadge status="tanpa jadwal" />}
                    </div>
                    <div className="flex items-center gap-2 mt-2">
                      <div className="flex-1 h-2 rounded-full bg-paper-200 overflow-hidden">
                        <div className="sm-grow-x h-full rounded-full bg-leaf-500" style={{ width: `${r.pct}%` }} />
                      </div>
                      <span className="text-[10px] font-extrabold text-ink-600 tabular-nums">
                        {r.done}/{r.total}
                      </span>
                    </div>
                    {r.nextStep && <p className="text-[10px] font-semibold text-ink-500 mt-1.5 truncate">Sekarang: {r.nextStep}</p>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          title="Vision board"
          icon={Sparkles}
          action={
            <button type="button" onClick={onNewVision} className="text-[11px] font-extrabold text-leaf-700 hover:underline inline-flex items-center gap-1">
              <Plus className="w-3 h-3" /> Baru
            </button>
          }
        >
          {data.visions.length === 0 ? (
            <button type="button" onClick={onNewVision} className="w-full py-6 rounded-2xl bg-paper-100/70 hover:bg-marigold-100 text-xs font-extrabold text-ink-600 transition-colors">
              ✨ Tulis impian tahunmu jadi vision board
            </button>
          ) : (
            <ul className="grid sm:grid-cols-2 gap-2.5 sm-stagger">
              {data.visions.slice(0, 4).map((v, i) => {
                const goals = (v.areas || []).flatMap((a) => (a.goals || []).filter((g) => (g.period || 'mendatang') !== 'lalu'));
                const done = goals.filter((g) => g.status === 'tercapai').length;
                const linked = goals.filter((g) => g.roadmapId && items.some((it) => it.id === g.roadmapId)).length;
                const pal = v.palette?.colors || ['#FFD166', '#F08060', '#E05E3B', '#FFF1CC'];
                return (
                  <li key={v.id}>
                    <button
                      type="button"
                      onClick={() => onOpenItem(v.id)}
                      className={`w-full text-left rounded-2xl ring-1 ring-ink-900/10 shadow-[0_8px_20px_-14px_rgba(16,36,29,0.4)] p-3 hover:-translate-y-0.5 hover:rotate-0 transition-transform ${i % 2 ? 'rotate-[0.6deg]' : '-rotate-[0.6deg]'}`}
                      style={{ background: pal[3] }}
                    >
                      <div className="flex gap-1 mb-2" aria-hidden="true">
                        {pal.slice(0, 3).map((c) => (
                          <span key={c} className="w-4 h-4 rounded-full border border-ink-900/30" style={{ background: c }} />
                        ))}
                        <span className="ml-auto text-base">{v.moodEmoji || '✨'}</span>
                      </div>
                      <p className="text-sm font-extrabold text-ink-900 truncate">{v.title}</p>
                      <p className="text-[10px] font-bold text-ink-600 mt-0.5">
                        {done}/{goals.length} tercapai · {linked} roadmap
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCard>
      </div>

      {/* QUICK ACCESS + FOLDERS */}
      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-5">
        <SectionCard title="Akses cepat">
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 sm-stagger">
            {quick.map((q) => (
              <button
                key={q.label}
                type="button"
                onClick={q.onClick}
                className="group flex flex-col items-center gap-2 py-3 px-1 rounded-2xl hover:bg-paper-100/80 transition-colors"
              >
                <span className={`w-11 h-11 rounded-full flex items-center justify-center ${q.tone} group-hover:-translate-y-1 group-hover:rotate-[-6deg] transition-transform`}>
                  <q.icon className="w-[18px] h-[18px] text-ink-900" />
                </span>
                <span className="text-[10px] sm:text-[11px] font-extrabold text-ink-800 text-center leading-tight">{q.label}</span>
              </button>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          title="Folder"
          icon={Folder}
          action={
            <button type="button" onClick={onOpenHistory} className="text-[11px] font-extrabold text-leaf-700 hover:underline inline-flex items-center gap-1">
              Semua <ArrowRight className="w-3 h-3" />
            </button>
          }
        >
          {topFolders.length === 0 ? (
            <p className="text-xs font-semibold text-ink-500">Belum ada folder. Buat dari Riwayat, atau otomatis saat generate roadmap dari vision board.</p>
          ) : (
            <ul className="space-y-1.5 sm-stagger">
              {topFolders.slice(0, 6).map((f) => (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={() => onOpenFolder(f.id)}
                    className="group w-full flex items-center gap-2.5 px-3 py-2.5 rounded-2xl hover:bg-paper-100/80 transition-colors"
                  >
                    <Folder className="w-4 h-4 text-marigold-600 group-hover:hidden" />
                    <FolderOpen className="w-4 h-4 text-marigold-600 hidden group-hover:block" />
                    <span className="flex-1 min-w-0 text-left text-xs font-extrabold text-ink-900 truncate">{f.name}</span>
                    <span className="text-[10px] font-extrabold text-ink-500 tabular-nums">{f.count}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <AffiliateInviteCard />
    </div>
  );
}
