import { parseYMD, addDays, diffDays, todayYMD, formatDate } from './timeframe.js';
import { makeId } from '../shared/ids.js';

export const HABIT_KINDS = ['daily', 'weekly', 'monthly', 'dates'];
export const MAX_AMOUNT = 100000;
export const AUTO_COMPLETE_ADHERENCE = 80;
export const LAST_STAGE = 5;
export const STAGE_NAMES = ['biji', 'tunas', 'daun muda', 'daun lebat', 'kuncup', 'mekar'];
export const WEEKDAY_SHORT = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
export const KIND_LABELS = { daily: 'Setiap hari', weekly: 'Hari tertentu tiap minggu', monthly: 'Tanggal tertentu tiap bulan', dates: 'Tanggal pilihan' };

const isYMD = (v) => typeof v === 'string' && Boolean(parseYMD(v));
const uniqSorted = (list) => [...new Set(list)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
const clampInt = (v, lo, hi, fallback) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
};
const cleanAmount = (v, fallback) => {
  const n = Math.round(Number(String(v ?? '').replace(',', '.')) * 100) / 100;
  return Number.isFinite(n) && n > 0 ? Math.min(MAX_AMOUNT, n) : fallback;
};

export const isHabitItem = (item) => item?.type === 'habit';
export const formatAmount = (n) => Number(n || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 });

export function isoWeekday(ymd) {
  const d = parseYMD(ymd).getDay();
  return d === 0 ? 7 : d;
}

export function cleanSchedule(raw) {
  const kind = HABIT_KINDS.includes(raw?.kind) ? raw.kind : 'daily';
  const weekdays = uniqSorted((Array.isArray(raw?.weekdays) ? raw.weekdays : []).map((n) => clampInt(n, 1, 7, 0)).filter(Boolean));
  const monthDays = uniqSorted((Array.isArray(raw?.monthDays) ? raw.monthDays : []).map((n) => clampInt(n, 1, 31, 0)).filter(Boolean));
  const dates = uniqSorted((Array.isArray(raw?.dates) ? raw.dates : []).filter(isYMD).map((d) => d.slice(0, 10)));
  const daily = { kind: 'daily', weekdays: [], monthDays: [], dates: [] };
  if (kind === 'weekly' && !weekdays.length) return daily;
  if (kind === 'monthly' && !monthDays.length) return daily;
  if (kind === 'dates' && !dates.length) return daily;
  return { kind, weekdays, monthDays, dates };
}

export function normalizeHabit(item, today = todayYMD()) {
  const start = isYMD(item?.start) ? item.start.slice(0, 10) : today;
  const end = isYMD(item?.end) && item.end >= start ? item.end.slice(0, 10) : addDays(start, 29);
  const log = {};
  for (const [ymd, entry] of Object.entries(item?.log && typeof item.log === 'object' ? item.log : {})) {
    if (!isYMD(ymd)) continue;
    const done = entry === true || entry?.done === true || Number(entry?.count ?? entry) > 0;
    if (!done) continue;
    const amt = Number(entry?.amount);
    log[ymd] = { done: true, at: typeof entry?.at === 'string' ? entry.at : null, ...(Number.isFinite(amt) && amt > 0 ? { amount: amt } : {}) };
  }
  const pauses = (Array.isArray(item?.pauses) ? item.pauses : []).filter((p) => isYMD(p?.from) && isYMD(p?.to) && p.to >= p.from);
  const amount = cleanAmount(item?.amount ?? item?.target, 1);
  const goalTotal = item?.goalTotal == null || item.goalTotal === '' ? null : cleanAmount(item.goalTotal, null);
  const rest = { ...item };
  delete rest.target;
  return {
    ...rest,
    type: 'habit',
    title: String(item?.title || 'Habit baru').slice(0, 120),
    why: String(item?.why || '').slice(0, 400),
    tip: String(item?.tip || '').slice(0, 400),
    unit: String(item?.unit || '').slice(0, 24),
    amount,
    goalTotal,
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

export const isDoneOn = (habit, ymd) => Boolean(habit?.log?.[ymd]?.done);

export function dayState(habit, ymd, today = todayYMD()) {
  if (!isDueOn(habit, ymd)) return isDoneOn(habit, ymd) ? 'done' : 'off';
  if (isDoneOn(habit, ymd)) return 'done';
  if (ymd > today) return 'upcoming';
  if (ymd === today) return 'open';
  return 'missed';
}

export const canLog = (habit, ymd, today = todayYMD()) => ymd === today && isDueOn(habit, ymd);

export function tapHabit(habit, today = todayYMD(), delta = 1) {
  if (!canLog(habit, today, today)) return habit;
  const done = isDoneOn(habit, today);
  if ((delta > 0 && done) || (delta < 0 && !done)) return habit;
  const log = { ...(habit.log || {}) };
  if (delta < 0) delete log[today];
  else log[today] = { done: true, at: new Date().toISOString(), amount: habit.amount };
  return { ...habit, log, updatedAt: new Date().toISOString() };
}

export const sessionAmount = (habit, ymd) => {
  const n = Number(habit?.log?.[ymd]?.amount);
  return Number.isFinite(n) && n > 0 ? n : habit.amount;
};

const EPS = 1e-9;
const round2 = (n) => Math.round(n * 100) / 100;

export function growthStage(progress) {
  const p = Math.max(0, Number(progress) || 0);
  if (p <= 0) return 0;
  if (p >= 1) return LAST_STAGE;
  return Math.min(LAST_STAGE - 1, 1 + Math.floor(p * (LAST_STAGE - 1)));
}

export function habitStats(habit, today = todayYMD()) {
  const all = dueDays(habit);
  const past = all.filter((d) => d < today);
  const dueToday = all.includes(today);
  const todayDone = isDoneOn(habit, today);
  const doneDates = Object.keys(habit.log || {}).filter((d) => isDoneOn(habit, d) && d >= habit.start && d <= habit.end && d <= today);
  const sessionsDone = doneDates.length;
  const missedDays = past.filter((d) => !isDoneOn(habit, d));
  const counted = past.length + (dueToday && todayDone ? 1 : 0);
  const doneScheduled = past.filter((d) => isDoneOn(habit, d)).length + (dueToday && todayDone ? 1 : 0);
  let streak = 0;
  const walk = dueToday && todayDone ? [...past, today] : past;
  for (let i = walk.length - 1; i >= 0 && isDoneOn(habit, walk[i]); i -= 1) streak += 1;
  let longest = 0;
  let run = 0;
  for (const d of walk) {
    run = isDoneOn(habit, d) ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  const remaining = all.filter((d) => d > today).length + (dueToday && !todayDone ? 1 : 0);
  const doneAmount = round2(doneDates.reduce((sum, d) => sum + sessionAmount(habit, d), 0));
  const goalAmount = habit.goalTotal ?? round2(all.length * habit.amount);
  const sessionsNeeded = habit.goalTotal ? sessionsDone + Math.ceil(Math.max(0, habit.goalTotal - doneAmount - EPS) / habit.amount) : all.length;
  const progress = goalAmount > 0 ? Math.min(1, doneAmount / goalAmount) : 0;
  const goalReached = habit.goalTotal ? doneAmount >= habit.goalTotal - EPS : sessionsNeeded > 0 && sessionsDone >= sessionsNeeded;
  const sessionsLeft = Math.max(0, sessionsNeeded - sessionsDone);
  return {
    totalSessions: all.length,
    sessionsDone,
    sessionsNeeded,
    sessionsLeft,
    feasible: sessionsNeeded <= all.length,
    onTrackPossible: sessionsLeft <= remaining,
    missed: missedDays.length,
    missedDays,
    adherence: counted ? Math.round((doneScheduled / counted) * 100) : null,
    streak,
    longest,
    remaining,
    dueToday,
    todayDone,
    doneAmount,
    goalAmount,
    progress,
    progressPct: Math.round(progress * 100),
    stage: growthStage(progress),
    goalReached,
    periodEnded: today > habit.end,
    started: today >= habit.start
  };
}

export function progressLabel(habit, stats = habitStats(habit)) {
  if (habit.goalTotal) return `${formatAmount(stats.doneAmount)}/${formatAmount(habit.goalTotal)}${habit.unit ? ` ${habit.unit}` : ''}`;
  return `${stats.sessionsDone}/${stats.totalSessions} sesi`;
}

export function habitStatus(habit, today = todayYMD()) {
  if (habit.goalTotal && habitStats(habit, today).goalReached) return 'completed';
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
  if (habit.goalTotal && s.goalReached) return true;
  return s.periodEnded && s.adherence != null && s.adherence >= AUTO_COMPLETE_ADHERENCE;
}

export function formatWhen(habit) {
  const s = habit.schedule || { kind: 'daily' };
  if (s.kind === 'weekly') return s.weekdays.length === 7 ? 'Setiap hari' : s.weekdays.map((d) => WEEKDAY_SHORT[d - 1]).join(', ');
  if (s.kind === 'monthly') return `Tiap tgl ${s.monthDays.join(', ')}`;
  if (s.kind === 'dates') return s.dates.length <= 3 ? s.dates.map((d) => formatDate(d, { year: false })).join(', ') : `${s.dates.length} tanggal pilihan`;
  return 'Setiap hari';
}

export function formatSchedule(habit) {
  const per = habit.amount !== 1 || habit.unit ? ` · ${formatAmount(habit.amount)}${habit.unit ? ` ${habit.unit}` : 'x'}/sesi` : '';
  return `${formatWhen(habit)}${per}`;
}

export function buildHabitEvents(items, from, to, today = todayYMD()) {
  const events = [];
  for (const h of items || []) {
    if (!isHabitItem(h)) continue;
    for (const ymd of dueDays(h, from, to)) {
      events.push({ id: `habit:${h.id}:${ymd}`, kind: 'habit', habitId: h.id, title: h.title, ymd, done: isDoneOn(h, ymd), amount: h.amount, unit: h.unit, state: dayState(h, ymd, today) });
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
      goal: h.goalTotal ? `${formatAmount(h.goalTotal)} ${h.unit}`.trim() : `${s.totalSessions} sesi`,
      progress: progressLabel(h, s),
      progressPct: s.progressPct,
      adherence: s.adherence,
      sessionsDone: s.sessionsDone,
      sessionsLeftNeeded: s.sessionsLeft,
      missed: s.missed,
      streak: s.streak,
      longest: s.longest,
      remainingScheduled: s.remaining,
      recentMissed: s.missedDays.slice(-7),
      source: h.source?.roadmapId ? 'roadmap' : h.source?.visionId ? 'vision' : 'manual'
    };
  });
}

export function lastNDays(today, n) {
  return Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));
}

const ceilTo = (n, dp) => {
  const f = 10 ** dp;
  return Math.ceil(n * f - EPS) / f;
};

export function openSlots(habit, today = todayYMD()) {
  return dueDays(habit).filter((d) => d > today || (d === today && !isDoneOn(habit, d))).length;
}

export function defaultGoal(habit) {
  const sessions = habit ? dueDays(habit).length : 0;
  return sessions && habit.amount > 0 ? Math.min(MAX_AMOUNT * 100, round2(sessions * habit.amount)) : null;
}

export function suggestAmount(habit, today = todayYMD()) {
  if (!(habit?.goalTotal > 0)) return null;
  const slots = openSlots(habit, today);
  if (!slots) return null;
  const left = Math.max(0, habit.goalTotal - habitStats(habit, today).doneAmount);
  if (left <= EPS) return null;
  const raw = left / slots;
  const whole = Number.isInteger(habit.goalTotal) && Number.isInteger(Number(habit.amount));
  const next = whole ? Math.ceil(raw - EPS) : ceilTo(raw, raw < 1 ? 2 : 1);
  return Math.min(MAX_AMOUNT, Math.max(0.01, next));
}

export function freqPhrase(schedule) {
  const s = cleanSchedule(schedule);
  if (s.kind === 'weekly') return s.weekdays.length === 7 ? 'setiap hari' : `${s.weekdays.length}x seminggu`;
  if (s.kind === 'monthly') return `${s.monthDays.length}x sebulan`;
  if (s.kind === 'dates') return `${s.dates.length}x`;
  return 'setiap hari';
}

const FREQ_PATTERNS = [
  /\b\d+\s*(?:x|kali)\s*(?:se|dalam\s+(?:satu\s+|1\s+)?)?(?:minggu|pekan)\b/gi,
  /\b\d+\s*(?:x|kali)\s*(?:se|dalam\s+(?:satu\s+|1\s+)?)?bulan\b/gi,
  /\bseminggu\s+\d+\s*(?:x|kali)\b/gi,
  /\b(?:setiap|tiap)\s+hari\b/gi
];
const escapeRe = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const matchCase = (found, repl) => (/^[A-Z]/.test(found) ? repl.charAt(0).toUpperCase() + repl.slice(1) : repl);
const sameSchedule = (a, b) => JSON.stringify(cleanSchedule(a)) === JSON.stringify(cleanSchedule(b));

export function rewriteHabitText(text, prev, next) {
  let out = String(text || '');
  if (!out) return out;
  const unit = String(next?.unit || '').trim();
  const a = Number(prev?.amount);
  const b = Number(next?.amount);
  if (unit && unit.toLowerCase() === String(prev?.unit || '').trim().toLowerCase() && a > 0 && b > 0 && a !== b) {
    const forms = [...new Set([formatAmount(a), String(a), String(a).replace('.', ',')])].map(escapeRe).join('|');
    const re = new RegExp(`(^|[^\\d.,])(${forms})(\\s*)(${escapeRe(unit)})(?![A-Za-z])`, 'gi');
    out = out.replace(re, (m, lead, num, gap, u) => `${lead}${formatAmount(b)}${gap}${u}`);
  }
  if (prev?.schedule && next?.schedule && !sameSchedule(prev.schedule, next.schedule)) {
    const phrase = freqPhrase(next.schedule);
    for (const re of FREQ_PATTERNS) out = out.replace(re, (m) => matchCase(m, phrase));
  }
  return out;
}

export function applyHabitEdit(habit, fields, today = todayYMD()) {
  const amountChanged = fields.amount != null && Number(fields.amount) !== Number(habit.amount);
  const log = {};
  for (const [ymd, entry] of Object.entries(habit.log || {})) log[ymd] = amountChanged && entry?.done && !(Number(entry.amount) > 0) ? { ...entry, amount: habit.amount } : entry;
  return normalizeHabit({ ...habit, ...fields, log, updatedAt: new Date().toISOString() }, today);
}

export const daysLeft =(habit, today = todayYMD()) => Math.max(0, diffDays(today, habit.end));
