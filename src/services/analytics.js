// Local aggregation for the Global AI Insight (computed client-side, sent to AI as compact JSON).
import { moodById } from './insights';
import { areaInfo } from './visionImageGen';
import { computePace, formatTimeframe, toYMD } from './timeframe';
import { isRoadmapItem } from './itemTypes';

export const RANGE_PRESETS = [
  { id: 'month', label: 'Bulan ini' },
  { id: '3m', label: '3 bulan' },
  { id: '6m', label: '6 bulan' },
  { id: '1y', label: '1 tahun' },
  { id: 'all', label: 'Lifetime' },
  { id: 'custom', label: 'Pilih tanggal' }
];

const DAY = 24 * 60 * 60 * 1000;
const STALL_DAYS = 14;

export function resolveRange(preset, custom = {}) {
  const now = new Date();
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  let start;
  switch (preset) {
    case 'month':
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    case '3m':
      start = new Date(now.getTime() - 90 * DAY);
      break;
    case '6m':
      start = new Date(now.getTime() - 182 * DAY);
      break;
    case '1y':
      start = new Date(now.getTime() - 365 * DAY);
      break;
    case 'custom': {
      const s = custom.start ? new Date(`${custom.start}T00:00:00`) : new Date(now.getTime() - 30 * DAY);
      const e = custom.end ? new Date(`${custom.end}T23:59:59`) : end;
      return s <= e ? { start: s, end: e } : { start: e, end: s };
    }
    case 'all':
    default:
      start = new Date(0);
  }
  start.setHours(0, 0, 0, 0);
  return { start, end };
}

export function rangeLabel(preset, range) {
  const fmt = (d) => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  if (preset === 'all') return 'Lifetime (semua waktu)';
  const p = RANGE_PRESETS.find((r) => r.id === preset);
  return `${p && preset !== 'custom' ? `${p.label}, ` : ''}${fmt(range.start)} s/d ${fmt(range.end)}`;
}

const inRange = (iso, { start, end }) => {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return t >= start.getTime() && t <= end.getTime();
};

const weekKey = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return toYMD(x);
};

export function buildAggregate({ items, activity, range }) {
  const roadmaps = items.filter((i) => isRoadmapItem(i) && !i.isLegacyStub);
  const visions = items.filter((i) => i.type === 'vision');
  const acts = activity.filter((a) => inRange(a.at, range));

  // Task completion timeline: prefer completedAt on tasks (precise), fall back to roadmap.updatedAt (approx).
  const completions = [];
  let approximate = 0;
  roadmaps.forEach((r) => {
    (r.steps || []).forEach((s) =>
      (s.tasks || []).forEach((t) => {
        if (!t.completed) return;
        if (t.completedAt) {
          if (inRange(t.completedAt, range)) completions.push({ at: t.completedAt, roadmapId: r.id });
        } else if (inRange(r.updatedAt, range)) {
          approximate += 1;
          completions.push({ at: r.updatedAt, roadmapId: r.id, approx: true });
        }
      })
    );
  });

  // Weekly buckets
  const weekly = {};
  completions.forEach((c) => {
    const k = weekKey(c.at);
    weekly[k] = (weekly[k] || 0) + 1;
  });
  const weeklySeries = Object.entries(weekly)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([week, count]) => ({ week, count }));
  const busiestWeek = weeklySeries.reduce((best, w) => (w.count > (best?.count || 0) ? w : best), null);

  // Active-day streak (longest run of consecutive days with a completion)
  const days = [...new Set(completions.filter((c) => !c.approx).map((c) => toYMD(new Date(c.at))))].sort();
  let longestStreak = 0;
  let run = 0;
  days.forEach((d, i) => {
    run = i > 0 && new Date(d) - new Date(days[i - 1]) === DAY ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
  });

  // Phases completed + moods from phase insights
  let phasesCompleted = 0;
  const moodCount = {};
  const notes = [];
  roadmaps.forEach((r) =>
    (r.steps || []).forEach((s) => {
      const done = (s.tasks?.length || 0) > 0 && s.tasks.every((t) => t.completed);
      if (done && inRange(s.completedAt || r.updatedAt, range)) phasesCompleted += 1;
      (s.insights || []).forEach((ins) => {
        if (!inRange(ins.createdAt, range)) return;
        const label = moodById(ins.mood)?.label || ins.mood;
        moodCount[label] = (moodCount[label] || 0) + 1;
        if (ins.note) notes.push(`[${r.title} / ${s.title}] ${ins.note.slice(0, 160)}`);
      });
    })
  );

  // Roadmap states
  const now = Date.now();
  const roadmapStates = roadmaps.map((r) => {
    const tasks = (r.steps || []).flatMap((s) => s.tasks || []);
    const done = tasks.filter((t) => t.completed).length;
    const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
    const idleDays = Math.floor((now - new Date(r.updatedAt || r.createdAt || now).getTime()) / DAY);
    const pace = computePace(r);
    return {
      title: r.title,
      progress: pct,
      status: pct === 100 ? 'selesai' : idleDays > STALL_DAYS ? 'macet' : 'berjalan',
      pace: pace ? pace.status : 'tanpa jadwal',
      jangkaWaktu: pace ? formatTimeframe(r.timeframe) : null,
      targetWaktuPct: pace ? pace.expectedPct : null,
      sisaHari: pace ? pace.remainingDays : null,
      deadlineInRange: pace ? inRange(r.timeframe.end + 'T12:00:00', range) : false,
      fromVision: Boolean(r.sourceVisionId),
      idleDays,
      createdInRange: inRange(r.createdAt, range),
      touchedInRange: inRange(r.updatedAt, range)
    };
  });
  const relevantRoadmaps = roadmapStates.filter((r) => r.createdInRange || r.touchedInRange || r.deadlineInRange || r.status === 'macet');

  // Vision boards
  const visionSummary = visions
    .filter((v) => inRange(v.createdAt, range) || inRange(v.updatedAt, range))
    .map((v) => {
      const goals = (v.areas || []).flatMap((a) => (a.goals || []).map((g) => ({ ...g, area: areaInfo(a).label })));
      const future = goals.filter((g) => (g.period || 'mendatang') !== 'lalu');
      return {
        title: v.title,
        year: v.year,
        goals: future.length,
        achieved: future.filter((g) => g.status === 'tercapai').length,
        areas: [...new Set(future.map((g) => g.area))],
        latestRealismScore: v.insights?.[v.insights.length - 1]?.result?.overallScore ?? null
      };
    });

  const tasksCompleted = completions.length;
  const totals = {
    tasksCompleted,
    tasksCompletedApproximate: approximate,
    phasesCompleted,
    roadmapsCreated: roadmapStates.filter((r) => r.createdInRange).length,
    roadmapsFinished: relevantRoadmaps.filter((r) => r.status === 'selesai').length,
    roadmapsStalled: roadmapStates.filter((r) => r.status === 'macet').length,
    visionBoards: visionSummary.length,
    visionGoalsAchieved: visionSummary.reduce((n, v) => n + v.achieved, 0),
    longestStreakDays: longestStreak,
    activeDays: days.length,
    roadmapsOnTrack: roadmapStates.filter((r) => r.pace === 'sesuai jadwal' || r.pace === 'lebih cepat').length,
    roadmapsBehind: roadmapStates.filter((r) => r.pace === 'tertinggal').length,
    roadmapsOverdue: roadmapStates.filter((r) => r.pace === 'lewat tenggat').length,
    deadlinesInRange: roadmapStates.filter((r) => r.deadlineInRange).length,
    insightsRequested: acts.filter((a) => a.type === 'phase_insight' || a.type === 'vision_insight' || a.type === 'vision_roadmap_insight').length
  };

  return {
    totals,
    weeklySeries,
    busiestWeek,
    moodCount,
    notes: notes.slice(-12),
    roadmaps: relevantRoadmaps.slice(0, 20),
    visions: visionSummary.slice(0, 10),
    hasData: tasksCompleted > 0 || relevantRoadmaps.length > 0 || visionSummary.length > 0
  };
}
