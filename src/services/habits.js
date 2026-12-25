import { parseYMD, addDays, diffDays, todayYMD, formatDate } from './timeframe';
import { makeId } from './db';

export const HABIT_KINDS = ['daily', 'weekly', 'monthly', 'dates'];
export const MAX_TARGET = 20;
export const AUTO_COMPLETE_ADHERENCE = 80;
export const LAST_STAGE = 4;
export const WEEKDAY_SHORT = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
export const KIND_LABELS = { daily: 'Setiap hari', weekly: 'Hari tertentu tiap minggu', monthly: 'Tanggal tertentu tiap bulan', dates: 'Tanggal pilihan' };

const isYMD = (v) => typeof v === 'string' && Boolean(parseYMD(v));
const uniqSorted = (list) => [...new Set(list)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
const clampInt = (v, lo, hi, fallback) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
};

export const isHabitItem = (item) => item?.type === 'habit';

export function isoWeekday(ymd) {
  const d = parseYMD(ymd).getDay();
  return d === 0 ? 7 : d;
}

export function cleanSchedule(raw) {
  const kind = HABIT_KINDS.includes(raw?.kind) ? raw.kind : 'daily';
  const weekdays = uniqSorted((Array.isArray(raw?.weekdays) ? raw.weekdays : []).map((n) => clampInt(n, 1, 7, 0)).filter(Boolean));
  const monthDays = uniqSorted((Array.isArray(raw?.monthDays) ? raw.monthDays : []).map((n) => clampInt(n, 1, 31, 0)).filter(Boolean));
  const dates = uniqSorted((Array.isArray(raw?.dates) ? raw.dates : []).filter(isYMD).map((d) => d.slice(0, 10)));
  if (kind === 'weekly' && !weekdays.length) return { kind: 'daily', weekdays: [], monthDays: [], dates: [] };
  if (kind === 'monthly' && !monthDays.length) return { kind: 'daily', weekdays: [], monthDays: [], dates: [] };
  if (kind === 'dates' && !dates.length) return { kind: 'daily', weekdays: [], monthDays: [], dates: [] };
  return { kind, weekdays, monthDays, dates };
}

export function normalizeHabit(item, today = todayYMD()) {
  const start = isYMD(item?.start) ? item.start.slice(0, 10) : today;
  const end = isYMD(item?.end) && item.end >= start ? item.end.slice(0, 10) : addDays(start, 29);
  const log = {};
  for (const [ymd, entry] of Object.entries(item?.log && typeof item.log === 'object' ? item.log : {})) {
    if (!isYMD(ymd)) continue;
    const count = clampInt(entry?.count ?? entry, 0, MAX_TARGET, 0);
    if (count > 0) log[ymd] = { count, at: typeof entry?.at === 'string' ? entry.at : null };
  }
  const pauses = (Array.isArray(item?.pauses) ? item.pauses : []).filter((p) => isYMD(p?.from) && isYMD(p?.to) && p.to >= p.from);
  return {
    ...item,
    type: 'habit',
    title: String(item?.title || 'Habit baru').slice(0, 120),
    why: String(item?.why || '').slice(0, 400),
    tip: String(item?.tip || '').slice(0, 400),
    unit: String(item?.unit || '').slice(0, 24),
    target: clampInt(item?.target, 1, MAX_TARGET, 1),
    schedule: cleanSchedule(item?.schedule),
    start,
    end,
    log,
    pauses,
    pausedFrom: isYMD(item?.pausedFrom) ? item.pausedFrom : null
  };
}

export function createHabit(fields, today = todayYMD()) {
  const now = new Date().toISOString();
  return normalizeHabit({ ...fields, id: makeId('habit'), createdAt: now, updatedAt: now, log: {}, pauses: [], pausedFrom: null }, today);
}

function isPausedOn(habit, ymd) {
  if (habit.pausedFrom && ymd >= habit.pausedFrom) return true;
  return (habit.pauses || []).some((p) => ymd >= p.from && ymd <= p.to);
}

function lastDayOfMonth(ymd) {
  const d = parseYMD(ymd);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

export function matchesSchedule(schedule, ymd) {
  switch (schedule?.kind) {
    case 'weekly':
      return schedule.weekdays.includes(isoWeekday(ymd));
    case 'monthly': {
      const day = parseYMD(ymd).getDate();
      const last = lastDayOfMonth(ymd);
      return schedule.monthDays.some((m) => m === day || (day === last && m > last));
    }
    case 'dates':
      return schedule.dates.includes(ymd);
    default:
      return true;
  }
}

export function isDueOn(habit, ymd) {
  if (!habit || !ymd || ymd < habit.start || ymd > habit.end) return false;
  if (isPausedOn(habit, ymd)) return false;
  return matchesSchedule(habit.schedule, ymd);
}

export function dueDays(habit, from = habit.start, to = habit.end) {
  const out = [];
  const a = from < habit.start ? habit.start : from;
  const b = to > habit.end ? habit.end : to;
  if (a > b) return out;
  if (habit.schedule?.kind === 'dates') return habit.schedule.dates.filter((d) => d >= a && d <= b && isDueOn(habit, d));
  for (let d = a, guard = 0; d <= b && guard < 3700; d = addDays(d, 1), guard += 1) {
    if (isDueOn(habit, d)) out.push(d);
  }
  return out;
}

export const countOn = (habit, ymd) => habit?.log?.[ymd]?.count || 0;

export function dayState(habit, ymd, today = todayYMD()) {
  if (!isDueOn(habit, ymd)) return 'off';
  if (ymd > today) return 'upcoming';
  const count = countOn(habit, ymd);
  if (count >= habit.target) return 'done';
  if (ymd === today) return count > 0 ? 'partial' : 'open';
  return 'missed';
}

export const canLog = (habit, ymd, today = todayYMD()) => ymd === today && isDueOn(habit, ymd);

export function tapHabit(habit, today = todayYMD(), delta = 1) {
  if (!canLog(habit, today, today)) return habit;
  const current = countOn(habit, today);
  const next = Math.min(habit.target, Math.max(0, current + delta));
  if (next === current) return habit;
  const log = { ...(habit.log || {}) };
  if (next === 0) delete log[today];
  else log[today] = { count: next, at: new Date().toISOString() };
  return { ...habit, log, updatedAt: new Date().toISOString() };
}

export function growthStage(count, target) {
  if (count <= 0) return 0;
  if (count >= target) return LAST_STAGE;
  return Math.min(LAST_STAGE - 1, 1 + Math.floor((count / target) * (LAST_STAGE - 1)));
}

export function habitStats(habit, today = todayYMD()) {
  const all = dueDays(habit);
  const past = all.filter((d) => d < today);
  const dueToday = all.includes(today);
  const todayCount = countOn(habit, today);
  const todayDone = dueToday && todayCount >= habit.target;
  const doneDays = past.filter((d) => countOn(habit, d) >= habit.target);
  const partialDays = past.filter((d) => {
    const c = countOn(habit, d);
    return c > 0 && c < habit.target;
  });
  const missedDays = past.filter((d) => countOn(habit, d) < habit.target);
  const done = doneDays.length + (todayDone ? 1 : 0);
  const counted = past.length + (todayDone ? 1 : 0);
  let streak = 0;
  const walk = todayDone ? [...past, today] : past;
  for (let i = walk.length - 1; i >= 0 && countOn(habit, walk[i]) >= habit.target; i -= 1) streak += 1;
  let longest = 0;
  let run = 0;
  for (const d of [...past, ...(todayDone ? [today] : [])]) {
    run = countOn(habit, d) >= habit.target ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  return {
    totalDays: all.length,
    scheduledSoFar: past.length + (dueToday ? 1 : 0),
    done,
    missed: missedDays.length,
    partial: partialDays.length,
    missedDays,
    adherence: counted ? Math.round((done / counted) * 100) : null,
    streak,
    longest,
    remaining: all.filter((d) => d > today).length + (dueToday && !todayDone ? 1 : 0),
    dueToday,
    todayCount,
    todayDone,
    periodEnded: today > habit.end,
    started: today >= habit.start,
    progressPct: all.length ? Math.round((done / all.length) * 100) : 0
  };
}

export function habitStatus(habit, today = todayYMD()) {
  if (habit.pausedFrom) return 'paused';
  if (today > habit.end) return 'ended';
  if (today < habit.start) return 'upcoming';
  return 'active';
}

export function pauseHabit(habit, today = todayYMD()) {
  if (habit.pausedFrom) return habit;
  return { ...habit, pausedFrom: today, updatedAt: new Date().toISOString() };
}

export function resumeHabit(habit, today = todayYMD()) {
  if (!habit.pausedFrom) return habit;
  const pauses = habit.pausedFrom < today ? [...(habit.pauses || []), { from: habit.pausedFrom, to: addDays(today, -1) }] : habit.pauses || [];
  return { ...habit, pausedFrom: null, pauses, updatedAt: new Date().toISOString() };
}

export function shouldAutoComplete(habit, today = todayYMD()) {
  const s = habitStats(habit, today);
  return s.periodEnded && s.adherence != null && s.adherence >= AUTO_COMPLETE_ADHERENCE;
}

export function formatSchedule(habit) {
  const s = habit.schedule || { kind: 'daily' };
  let when;
  if (s.kind === 'weekly') when = s.weekdays.length === 7 ? 'Setiap hari' : s.weekdays.map((d) => WEEKDAY_SHORT[d - 1]).join(', ');
  else if (s.kind === 'monthly') when = `Tiap tgl ${s.monthDays.join(', ')}`;
  else if (s.kind === 'dates') when = s.dates.length <= 3 ? s.dates.map((d) => formatDate(d, { year: false })).join(', ') : `${s.dates.length} tanggal pilihan`;
  else when = 'Setiap hari';
  const amount = habit.target > 1 || habit.unit ? ` · ${habit.target}${habit.unit ? ` ${habit.unit}` : 'x'}` : '';
  return `${when}${amount}`;
}

export function buildHabitEvents(items, from, to, today = todayYMD()) {
  const events = [];
  for (const h of items || []) {
    if (!isHabitItem(h)) continue;
    for (const ymd of dueDays(h, from, to)) {
      events.push({
        id: `habit:${h.id}:${ymd}`,
        kind: 'habit',
        habitId: h.id,
        title: h.title,
        ymd,
        count: countOn(h, ymd),
        target: h.target,
        unit: h.unit,
        state: dayState(h, ymd, today)
      });
    }
  }
  return events;
}

export function habitsForTracker(items, today = todayYMD()) {
  return (items || []).filter(isHabitItem).map((h) => {
    const s = habitStats(h, today);
    return {
      title: h.title,
      schedule: formatSchedule(h),
      period: `${h.start} s/d ${h.end}`,
      status: habitStatus(h, today),
      adherence: s.adherence,
      done: s.done,
      missed: s.missed,
      partial: s.partial,
      streak: s.streak,
      longest: s.longest,
      remaining: s.remaining,
      recentMissed: s.missedDays.slice(-7),
      source: h.source?.roadmapId ? 'roadmap' : h.source?.visionId ? 'vision' : 'manual'
    };
  });
}

export function lastNDays(today, n) {
  return Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));
}

export const daysLeft = (habit, today = todayYMD()) => Math.max(0, diffDays(today, habit.end));

