import { callAIProxy } from './aiClient';
import { cleanSchedule, MAX_AMOUNT, normalizeHabit, defaultGoal, habitStats, dueDays, isoWeekday, isDoneOn, dayState, formatSchedule, habitStatus, progressLabel, daysLeft } from './habits';
import { cleanTimeframe, todayYMD, addDays } from './timeframe';

function parseJSON(text) {
  const clean = String(text || '').replace(/```json|```/g, '').trim();
  try {
    return JSON.parse(clean);
  } catch {
    const m = clean.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]);
    throw new Error('Respons AI tidak bisa dibaca. Coba lagi.');
  }
}

const txt = (v, max) => String(v ?? '').replace(/[—–]/g, '-').trim().slice(0, max);

export function sanitizeHabit(raw, { start, end }) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const schedule = cleanSchedule(r.schedule);
  if (schedule.kind === 'dates') schedule.dates = schedule.dates.filter((d) => d >= start && d <= end);
  const fixed = schedule.kind === 'dates' && !schedule.dates.length ? cleanSchedule({ kind: 'daily' }) : schedule;
  const habit = {
    title: txt(r.title, 120) || 'Habit baru',
    why: txt(r.why, 400),
    tip: txt(r.tip, 400),
    unit: txt(r.unit, 24),
    amount: Math.min(MAX_AMOUNT, Math.max(0.01, Math.round((Number(r.amount ?? r.target) || 1) * 100) / 100)),
    goalTotal: Number(r.goalTotal) > 0 ? Math.min(MAX_AMOUNT * 100, Math.round(Number(r.goalTotal) * 100) / 100) : null,
    schedule: fixed,
    start,
    end
  };
  return habit.goalTotal ? habit : { ...habit, goalTotal: defaultGoal(normalizeHabit(habit, start)) };
}

export async function generateHabitFromTask({ roadmap, step, task }) {
  const today = todayYMD();
  const start = (task.plannedStart && task.plannedStart > today ? task.plannedStart : null) || (step.plannedStart && step.plannedStart > today ? step.plannedStart : today);
  const endRaw = step.plannedEnd || task.plannedEnd || roadmap.timeframe?.end || addDays(start, 29);
  const end = endRaw < start ? addDays(start, 6) : endRaw;
  const data = await callAIProxy({
    action: 'habit_from_task',
    input: { task: task.text, stepTitle: step.title, stepDescription: step.description || '', goal: roadmap.goal || roadmap.title || '', start, end, today }
  });
  return { habit: sanitizeHabit(parseJSON(data.text), { start, end }), modelUsed: data.modelUsed };
}

export async function generateHabitsFromGoal({ goal, context = '', note = '', timeframe }) {
  const tf = cleanTimeframe(timeframe);
  const start = tf?.start || todayYMD();
  const end = tf?.end || addDays(start, 89);
  const data = await callAIProxy({ action: 'habits_from_goal', input: { goal, context, note, timeframe: tf, today: todayYMD() } });
  const parsed = parseJSON(data.text);
  const list = (Array.isArray(parsed?.habits) ? parsed.habits : Array.isArray(parsed) ? parsed : []).slice(0, 4).map((h) => sanitizeHabit(h, { start, end }));
  if (!list.length) throw new Error('AI tidak mengusulkan habit. Coba tambahkan catatan yang lebih jelas.');
  return { habits: list, modelUsed: data.modelUsed, trimmed: Number(data.trimmed || parsed?.trimmed) || 0, cost: data.cost };
}

export function habitCandidates(roadmap) {
  const out = [];
  for (const step of roadmap?.steps || []) {
    for (const task of step.tasks || []) {
      if (task.habitOn && !task.habitId && !task.completed) out.push({ step, task });
    }
  }
  return out;
}

const WEEKDAY_NAMES = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

export function habitInsightInput(habit, { today = todayYMD(), note = '' } = {}) {
  const s = habitStats(habit, today);
  const past = dueDays(habit).filter((d) => d < today);
  const weekdays = WEEKDAY_NAMES.map((day, i) => {
    const due = past.filter((d) => isoWeekday(d) === i + 1);
    return { day, due: due.length, missed: due.filter((d) => !isDoneOn(habit, d)).length };
  }).filter((w) => w.due > 0);
  const from = addDays(today, -41) < habit.start ? habit.start : addDays(today, -41);
  const recent = dueDays(habit, from, addDays(today, 7)).map((ymd) => ({ ymd, state: dayState(habit, ymd, today) }));
  const prev = (habit.insights || []).at(-1);
  return {
    habit: {
      title: habit.title,
      why: habit.why,
      schedule: formatSchedule(habit),
      amount: habit.amount,
      unit: habit.unit,
      goalTotal: habit.goalTotal,
      start: habit.start,
      end: habit.end,
      status: habitStatus(habit, today),
      source: habit.source?.roadmapId ? 'task roadmap' : habit.source?.visionId ? 'impian vision board' : ''
    },
    stats: {
      progress: progressLabel(habit, s),
      progressPct: s.progressPct,
      sessionsDone: s.sessionsDone,
      sessionsLeft: s.sessionsLeft,
      remaining: s.remaining,
      totalSessions: s.totalSessions,
      adherence: s.adherence,
      missed: s.missed,
      streak: s.streak,
      longest: s.longest,
      todayDone: s.todayDone,
      dueToday: s.dueToday,
      daysLeft: daysLeft(habit, today),
      onTrackPossible: s.onTrackPossible
    },
    weekdays,
    recent,
    previousHeadline: prev?.result?.headline || '',
    note,
    today
  };
}

const list = (v) => (Array.isArray(v) ? v.filter(Boolean) : []);

export function sanitizeHabitInsight(r, habit) {
  const raw = r && typeof r === 'object' ? r : {};
  const adj = raw.adjustment && typeof raw.adjustment === 'object' ? raw.adjustment : {};
  const amount = Number(adj.amount);
  const weekdays = [...new Set(list(adj.weekdays).map((n) => Math.round(Number(n))).filter((n) => n >= 1 && n <= 7))].sort((a, b) => a - b);
  const validAmount = Number.isFinite(amount) && amount > 0 && amount !== habit.amount ? Math.min(MAX_AMOUNT, Math.round(amount * 100) / 100) : null;
  const sched = weekdays.length ? (weekdays.length === 7 ? { kind: 'daily' } : { kind: 'weekly', weekdays }) : null;
  const schedChanged = sched && JSON.stringify(cleanSchedule(sched)) !== JSON.stringify(cleanSchedule(habit.schedule));
  return {
    score: Math.max(0, Math.min(100, Math.round(Number(raw.score) || 0))),
    scoreReason: txt(raw.scoreReason, 400),
    headline: txt(raw.headline, 300),
    progressReading: txt(raw.progressReading, 800),
    pattern: txt(raw.pattern, 600),
    strategy: list(raw.strategy)
      .slice(0, 4)
      .map((x) => (typeof x === 'string' ? { title: txt(x, 120), detail: '' } : { title: txt(x.title, 120), detail: txt(x.detail, 500) }))
      .filter((x) => x.title),
    adjustment: {
      needed: Boolean(adj.needed) && Boolean(validAmount || schedChanged),
      reason: txt(adj.reason, 500),
      amount: validAmount,
      schedule: schedChanged ? cleanSchedule(sched) : null
    },
    todayAction: txt(raw.todayAction, 300),
    encouragement: txt(raw.encouragement, 300)
  };
}

export async function getHabitInsight(habit, { note = '' } = {}) {
  const data = await callAIProxy({ action: 'habit_insight', input: habitInsightInput(habit, { note }) });
  return { result: sanitizeHabitInsight(parseJSON(data.text), habit), modelUsed: data.modelUsed || '' };
}
