import { callAIProxy } from './aiClient';
import { cleanSchedule, MAX_AMOUNT } from './habits';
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
  return {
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
