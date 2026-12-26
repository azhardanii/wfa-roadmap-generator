import { addDays, buildCalendarEvents, todayYMD, ROADMAP_COLORS } from '../services/timeframe.js';
import { normalizeHabit, dueDays, matchesSchedule, isDueOn, habitStatus, formatAmount } from '../services/habits.js';

export const GCAL_CALENDAR_NAME = 'ARA';
const COLOR_IDS = ['10', '9', '6', '7', '5', '3', '2', '4'];
const DONE_COLOR = '8';
const HABIT_COLOR = '2';
const B32 = '0123456789abcdefghijklmnopqrstuv';

export function eventIdFor(key) {
  const bytes = new TextEncoder().encode(String(key));
  let bits = 0;
  let value = 0;
  let out = 'ara';
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    value &= (1 << bits) - 1;
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function hashString(text) {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995);
  }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
}

const ymdCompact = (ymd) => ymd.replace(/-/g, '');
const clip = (text, max) => String(text || '').replace(/\s+/g, ' ').trim().slice(0, max);
const openLink = (appUrl, id) => (appUrl ? `${appUrl.replace(/\/$/, '')}/?open=${encodeURIComponent(id)}` : '');

function withHash(key, body) {
  const hash = hashString(JSON.stringify(body));
  return { key, id: eventIdFor(key), hash, body: { ...body, id: eventIdFor(key), status: 'confirmed', extendedProperties: { private: { araKey: key, araHash: hash } } } };
}

function taskEvent(e, appUrl) {
  const colorIdx = Math.max(0, ROADMAP_COLORS.indexOf(e.color));
  const link = openLink(appUrl, e.roadmapId);
  const description = [`Roadmap: ${clip(e.roadmapTitle, 200)}`, `Fase ${e.stepIdx + 1}: ${clip(e.stepTitle, 200)}`, e.completed ? 'Sudah selesai di ARA.' : '', link ? `Buka di ARA: ${link}` : ''].filter(Boolean).join('\n');
  return withHash(`task:${e.roadmapId}:${e.stepId}:${e.taskId}`, {
    summary: `${e.completed ? '✓ ' : ''}${clip(e.text, 250)}`,
    description,
    start: { date: e.start },
    end: { date: addDays(e.end, 1) },
    colorId: e.completed ? DONE_COLOR : COLOR_IDS[colorIdx % COLOR_IDS.length],
    transparency: 'transparent'
  });
}

export function habitRecurrence(habit) {
  const due = dueDays(habit);
  if (!due.length) return null;
  const first = due[0];
  const last = due[due.length - 1];
  const { kind, weekdays = [], monthDays = [] } = habit.schedule || {};
  const explicit = kind === 'dates' || (kind === 'monthly' && monthDays.some((d) => d > 28)) || due.length <= 3;
  if (explicit) {
    return { first, recurrence: due.length > 1 ? [`RDATE;VALUE=DATE:${due.slice(1).map(ymdCompact).join(',')}`] : [] };
  }
  const byDay = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  const base = kind === 'weekly' ? `FREQ=WEEKLY;BYDAY=${weekdays.map((d) => byDay[d - 1]).join(',')}` : kind === 'monthly' ? `FREQ=MONTHLY;BYMONTHDAY=${monthDays.join(',')}` : 'FREQ=DAILY';
  const lines = [`RRULE:${base};UNTIL=${ymdCompact(last)}`];
  const skipped = [];
  for (let d = first, guard = 0; d <= last && guard < 3700; d = addDays(d, 1), guard += 1) {
    if (matchesSchedule(habit.schedule, d) && !isDueOn(habit, d)) skipped.push(ymdCompact(d));
  }
  if (skipped.length) lines.push(`EXDATE;VALUE=DATE:${skipped.join(',')}`);
  return { first, recurrence: lines };
}

function habitEvent(raw, today, appUrl) {
  const habit = normalizeHabit(raw, today);
  const rec = habitRecurrence(habit);
  if (!rec) return null;
  const done = habitStatus(habit, today) === 'completed';
  const amount = `${formatAmount(habit.amount)}${habit.unit ? ` ${habit.unit}` : ''}`;
  const link = openLink(appUrl, habit.id);
  const description = [
    `Habit ARA, ${amount} per sesi.`,
    habit.goalTotal ? `Target total: ${formatAmount(habit.goalTotal)}${habit.unit ? ` ${habit.unit}` : ''}.` : '',
    clip(habit.why, 400),
    habit.tip ? `Tips: ${clip(habit.tip, 400)}` : '',
    'Catat sesinya di ARA.',
    link ? `Buka di ARA: ${link}` : ''
  ]
    .filter(Boolean)
    .join('\n');
  return withHash(`habit:${habit.id}`, {
    summary: `${done ? '✓ ' : ''}${clip(habit.title, 200)} · ${amount}`,
    description,
    start: { date: rec.first, timeZone: 'Asia/Jakarta' },
    end: { date: addDays(rec.first, 1), timeZone: 'Asia/Jakarta' },
    recurrence: rec.recurrence,
    colorId: done ? DONE_COLOR : HABIT_COLOR,
    transparency: 'transparent'
  });
}

export function desiredEvents(items, { today = todayYMD(), appUrl = '' } = {}) {
  const live = (items || []).filter((i) => i && !i.deleted);
  const { events } = buildCalendarEvents(live, today);
  const out = events.map((e) => taskEvent(e, appUrl));
  live.filter((i) => i.type === 'habit').forEach((h) => {
    const ev = habitEvent(h, today, appUrl);
    if (ev) out.push(ev);
  });
  return out;
}

export function calendarFingerprint(events) {
  return hashString(
    events
      .map((e) => `${e.id}:${e.hash}`)
      .sort()
      .join('|')
  );
}

export function diffEvents(desired, existing) {
  const want = new Map(desired.map((e) => [e.id, e]));
  const have = new Map();
  (existing || []).forEach((ev) => {
    if (ev?.extendedProperties?.private?.araKey && ev.status !== 'cancelled') have.set(ev.id, ev.extendedProperties.private.araHash || '');
  });
  const insert = [];
  const update = [];
  const remove = [];
  want.forEach((e, id) => {
    if (!have.has(id)) insert.push(e);
    else if (have.get(id) !== e.hash) update.push(e);
  });
  have.forEach((_, id) => {
    if (!want.has(id)) remove.push(id);
  });
  return { insert, update, remove };
}
