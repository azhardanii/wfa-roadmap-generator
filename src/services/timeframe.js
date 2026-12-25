// Date-based timeframe for roadmaps. All dates are LOCAL calendar dates ("YYYY-MM-DD"),
// never toISOString(), so the day never shifts in UTC+7.

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const DAY_MS = 86400000;

const pad = (n) => String(n).padStart(2, '0');

export function toYMD(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseYMD(s) {
  if (!s || typeof s !== 'string') return null;
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

export const todayYMD = () => toYMD(new Date());

export function addDays(ymd, n) {
  const d = parseYMD(ymd);
  d.setDate(d.getDate() + n);
  return toYMD(d);
}

/** Add months, clamping the day (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(ymd, n) {
  const d = parseYMD(ymd);
  const day = d.getDate();
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, last));
  return toYMD(target);
}

const endOfMonth = (ymd, offset = 0) => {
  const d = parseYMD(ymd);
  return toYMD(new Date(d.getFullYear(), d.getMonth() + 1 + offset, 0));
};

/** Calendar difference b - a in days (DST safe). */
export function diffDays(a, b) {
  const da = parseYMD(a);
  const db = parseYMD(b);
  if (!da || !db) return 0;
  const ua = Date.UTC(da.getFullYear(), da.getMonth(), da.getDate());
  const ub = Date.UTC(db.getFullYear(), db.getMonth(), db.getDate());
  return Math.round((ub - ua) / DAY_MS);
}

/** Inclusive day count: 14 to 31 Dec = 18 days. */
export const daysInclusive = (start, end) => diffDays(start, end) + 1;

export const TIMEFRAME_PRESETS = [
  { id: 'month', label: 'Bulan ini' },
  { id: 'next_month', label: 'Sampai bulan depan' },
  { id: '3m', label: '3 bulan ke depan' },
  { id: '6m', label: '6 bulan ke depan' },
  { id: 'year', label: 'Sepanjang tahun ini' },
  { id: 'custom', label: 'Custom' }
];

export const presetLabel = (id) => TIMEFRAME_PRESETS.find((p) => p.id === id)?.label || 'Custom';

/**
 * Resolve a preset into concrete dates.
 * Returns { preset, label, start, end, days, error?, warning? }.
 */
export function resolveTimeframe(preset, custom = {}, today = todayYMD()) {
  let start = today;
  let end;
  switch (preset) {
    case 'month':
      end = endOfMonth(today);
      break;
    case 'next_month':
      end = endOfMonth(today, 1);
      break;
    case '3m':
      end = addDays(addMonths(today, 3), -1);
      break;
    case '6m':
      end = addDays(addMonths(today, 6), -1);
      break;
    case 'year':
      end = `${today.slice(0, 4)}-12-31`;
      break;
    default:
      start = custom.start || today;
      end = custom.end || '';
  }

  const tf = { preset: preset || 'custom', label: presetLabel(preset), start, end, days: 0 };
  if (!parseYMD(start) || !parseYMD(end)) {
    return { ...tf, error: 'Pilih tanggal mulai dan selesai.' };
  }
  if (diffDays(start, end) < 0) {
    return { ...tf, error: 'Tanggal selesai harus sama atau setelah tanggal mulai.' };
  }
  tf.days = daysInclusive(start, end);
  if (tf.days > 3660) return { ...tf, error: 'Jangka waktu maksimal 10 tahun.' };
  if (tf.days < 7) {
    tf.warning =
      preset === 'month'
        ? `Bulan ini tinggal ${tf.days} hari. Mau pilih "Sampai bulan depan"?`
        : `Cuma ${tf.days} hari. Roadmap akan sangat padat.`;
  }
  return tf;
}

/** A stored timeframe is usable when it has valid dates. Legacy strings ("3 Bulan") are not. */
export function isValidTimeframe(tf) {
  return Boolean(tf && typeof tf === 'object' && parseYMD(tf.start) && parseYMD(tf.end) && diffDays(tf.start, tf.end) >= 0);
}

/** Strip helper fields before storing. */
export function cleanTimeframe(tf) {
  if (!isValidTimeframe(tf)) return null;
  return { preset: tf.preset || 'custom', label: tf.label || presetLabel(tf.preset), start: tf.start, end: tf.end, days: daysInclusive(tf.start, tf.end) };
}

export function formatDate(ymd, { year = true } = {}) {
  const d = parseYMD(ymd);
  if (!d) return '';
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}${year ? ` ${d.getFullYear()}` : ''}`;
}

/** "14 - 31 Des 2026", "14 Des 2026 - 13 Mar 2027". */
export function formatRange(start, end) {
  const a = parseYMD(start);
  const b = parseYMD(end);
  if (!a || !b) return '';
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) {
    return a.getDate() === b.getDate() ? formatDate(start) : `${a.getDate()} - ${formatDate(end)}`;
  }
  if (a.getFullYear() === b.getFullYear()) return `${formatDate(start, { year: false })} - ${formatDate(end)}`;
  return `${formatDate(start)} - ${formatDate(end)}`;
}

export function formatTimeframe(tf) {
  if (!isValidTimeframe(tf)) return '';
  return `${formatRange(tf.start, tf.end)} · ${daysInclusive(tf.start, tf.end)} hari`;
}

/** Human duration for a step: "5 Hari", "2 Minggu", "± 3 Bulan". */
export function formatDuration(days) {
  const n = Math.max(1, Math.round(days));
  if (n < 14) return `${n} Hari`;
  if (n < 60) return n % 7 === 0 ? `${n / 7} Minggu` : `${n} Hari`;
  return `± ${Math.round(n / 30)} Bulan`;
}

/** Parse a legacy duration label into days ("2 Minggu" = 14). */
export function parseDurationLabel(label) {
  const s = String(label || '').toLowerCase();
  const num = parseFloat((s.match(/\d+([.,]\d+)?/) || ['1'])[0].replace(',', '.')) || 1;
  if (/tahun|year/.test(s)) return Math.round(num * 365);
  if (/bulan|month/.test(s)) return Math.round(num * 30);
  if (/minggu|pekan|week/.test(s)) return Math.round(num * 7);
  return Math.round(num);
}

/**
 * Distribute the timeframe's days over the steps (weights = durationDays or parsed duration),
 * so the step lengths sum exactly to tf.days. Adds durationDays, duration, plannedStart, plannedEnd.
 */
export function scheduleSteps(steps, tf) {
  if (!Array.isArray(steps) || steps.length === 0 || !isValidTimeframe(tf)) return steps;
  const total = daysInclusive(tf.start, tf.end);
  const weights = steps.map((s) => {
    const w = Number(s.durationDays);
    return Number.isFinite(w) && w > 0 ? w : parseDurationLabel(s.duration);
  });

  let alloc;
  if (total <= steps.length) {
    // Fewer days than steps: one day each, later steps share the final day.
    alloc = steps.map(() => 1);
  } else {
    const sumW = weights.reduce((a, b) => a + b, 0) || steps.length;
    const raw = weights.map((w) => (w / sumW) * total);
    alloc = raw.map((r) => Math.max(1, Math.floor(r)));
    let diff = total - alloc.reduce((a, b) => a + b, 0);
    const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac);
    let k = 0;
    while (diff > 0) {
      alloc[order[k % order.length].i] += 1;
      diff -= 1;
      k += 1;
    }
    while (diff < 0) {
      const idx = alloc.indexOf(Math.max(...alloc));
      alloc[idx] -= 1;
      diff += 1;
    }
  }

  let cursor = tf.start;
  return steps.map((s, i) => {
    const days = alloc[i];
    let plannedStart = cursor;
    if (diffDays(plannedStart, tf.end) < 0) plannedStart = tf.end;
    let plannedEnd = addDays(plannedStart, days - 1);
    if (diffDays(tf.end, plannedEnd) > 0) plannedEnd = tf.end; // never past the deadline
    cursor = addDays(plannedEnd, 1);
    return scheduleTasksInStep({ ...s, durationDays: days, duration: formatDuration(days), plannedStart, plannedEnd });
  });
}

export const PACE_META = {
  'belum mulai': { label: 'Belum mulai', tone: 'bg-lake-100 border-lake-300 text-ink-800' },
  'lebih cepat': { label: 'Lebih cepat', tone: 'bg-leaf-100 border-leaf-500 text-leaf-700' },
  'sesuai jadwal': { label: 'Sesuai jadwal', tone: 'bg-marigold-100 border-marigold-400 text-ink-900' },
  tertinggal: { label: 'Tertinggal', tone: 'bg-coral-100 border-coral-400 text-coral-600' },
  'lewat tenggat': { label: 'Lewat tenggat', tone: 'bg-coral-200 border-coral-500 text-coral-600' },
  selesai: { label: 'Selesai', tone: 'bg-leaf-200 border-leaf-600 text-leaf-700' }
};

/**
 * Compare time progress with task progress.
 * Returns null when the roadmap has no usable timeframe.
 */
export function computePace(roadmap, today = todayYMD()) {
  const tf = roadmap?.timeframe;
  if (!isValidTimeframe(tf)) return null;
  const steps = roadmap.steps || [];
  const tasks = steps.flatMap((s) => s.tasks || []);
  const done = tasks.filter((t) => t.completed).length;
  const actualPct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
  const days = daysInclusive(tf.start, tf.end);

  const beforeStart = diffDays(today, tf.start) > 0;
  const afterEnd = diffDays(tf.end, today) > 0;
  const elapsedDays = beforeStart ? 0 : Math.min(days, diffDays(tf.start, today) + 1);
  const remainingDays = afterEnd ? 0 : beforeStart ? days : diffDays(today, tf.end) + 1;
  const planned = (roadmap.reschedules || []).length > 0 && tasks.length > 0 && tasks.every((t) => parseYMD(t.plannedEnd));
  const expectedPct = planned
    ? Math.round((tasks.filter((t) => diffDays(t.plannedEnd, today) > 0).length / tasks.length) * 100)
    : Math.round((elapsedDays / days) * 100);

  const plannedStepIdx = steps.findIndex(
    (s) => s.plannedStart && s.plannedEnd && diffDays(s.plannedStart, today) >= 0 && diffDays(today, s.plannedEnd) >= 0
  );
  const actualStepIdx = steps.findIndex((s) => (s.tasks || []).some((t) => !t.completed));

  let status;
  if (tasks.length && done === tasks.length) status = 'selesai';
  else if (afterEnd) status = 'lewat tenggat';
  else if (beforeStart) status = 'belum mulai';
  else if (actualPct - expectedPct >= 10) status = 'lebih cepat';
  else if (expectedPct - actualPct >= 15) status = 'tertinggal';
  else status = 'sesuai jadwal';

  return {
    start: tf.start,
    end: tf.end,
    days,
    elapsedDays,
    remainingDays,
    overdueDays: afterEnd ? diffDays(tf.end, today) : 0,
    startsInDays: beforeStart ? diffDays(today, tf.start) : 0,
    expectedPct,
    actualPct,
    status,
    plannedStepIdx: plannedStepIdx === -1 ? (afterEnd ? steps.length - 1 : beforeStart ? 0 : -1) : plannedStepIdx,
    actualStepIdx: actualStepIdx === -1 ? steps.length : actualStepIdx
  };
}

/** Short Indonesian text describing the pace, for AI prompts. */
export function describePace(roadmap, today = todayYMD()) {
  const p = computePace(roadmap, today);
  if (!p) return 'Jangka waktu belum diatur (tanpa tanggal).';
  const steps = roadmap.steps || [];
  const planned = steps[p.plannedStepIdx];
  const actual = steps[p.actualStepIdx];
  return [
    `Jangka waktu: ${formatTimeframe(roadmap.timeframe)} (hari ini ${formatDate(today)}).`,
    `Hari berjalan ${p.elapsedDays}/${p.days}, sisa ${p.remainingDays} hari${p.overdueDays ? `, lewat tenggat ${p.overdueDays} hari` : ''}.`,
    `Progres target waktu ${p.expectedPct}%, progres tugas aktual ${p.actualPct}%. Status: ${p.status}.`,
    planned ? `Menurut jadwal sekarang seharusnya di fase "${planned.title}".` : '',
    actual ? `Kenyataannya sedang di fase "${actual.title}".` : 'Semua fase sudah selesai.'
  ]
    .filter(Boolean)
    .join(' ');
}

/** Map legacy template labels ("3 Bulan") to a preset. */
export function presetFromLegacyLabel(label, today = todayYMD()) {
  switch (label) {
    case '1 Bulan':
      return resolveTimeframe('next_month', {}, today);
    case '3 Bulan':
      return resolveTimeframe('3m', {}, today);
    case '6 Bulan':
      return resolveTimeframe('6m', {}, today);
    case '1 Tahun':
      return resolveTimeframe('custom', { start: today, end: addDays(addMonths(today, 12), -1) }, today);
    default:
      return resolveTimeframe('3m', {}, today);
  }
}

/**
 * Spread a phase's tasks over its planned days, in checklist order.
 * D >= n: consecutive ranges, lengths differ by at most 1 day.
 * D < n: several tasks share a day (task i on day floor(i * D / n)).
 */
export const manualDaysOf = (t) => {
  const d = Math.round(Number(t?.manualDays));
  return Number.isFinite(d) && d >= 1 ? Math.min(d, 3660) : 0;
};

export function scheduleTasksInStep(step) {
  const tasks = step?.tasks || [];
  if (!step?.plannedStart || !step?.plannedEnd || !tasks.length) return step;
  const D = daysInclusive(step.plannedStart, step.plannedEnd);
  if (D < 1) return step;
  const n = tasks.length;
  let next;
  if (tasks.some(manualDaysOf)) {
    // User-set durations are kept; the remaining days are shared by the other tasks (min 1 day).
    // Tasks stay sequential, so the last one may end after the phase: ensureSchedule extends the phase.
    const manualSum = tasks.reduce((a, t) => a + manualDaysOf(t), 0);
    const autoN = tasks.filter((t) => !manualDaysOf(t)).length;
    const free = Math.max(autoN, D - manualSum);
    const base = autoN ? Math.floor(free / autoN) : 0;
    let extra = autoN ? free % autoN : 0;
    let cursor = step.plannedStart;
    next = tasks.map((t) => {
      let len = manualDaysOf(t);
      if (!len) {
        len = base + (extra > 0 ? 1 : 0);
        if (extra > 0) extra -= 1;
      }
      const plannedStart = cursor;
      const plannedEnd = addDays(cursor, len - 1);
      cursor = addDays(plannedEnd, 1);
      return { ...t, plannedStart, plannedEnd };
    });
  } else if (D >= n) {
    const base = Math.floor(D / n);
    const extra = D % n; // first `extra` tasks get one more day
    let cursor = step.plannedStart;
    next = tasks.map((t, i) => {
      const len = base + (i < extra ? 1 : 0);
      const plannedStart = cursor;
      const plannedEnd = addDays(cursor, len - 1);
      cursor = addDays(plannedEnd, 1);
      return { ...t, plannedStart, plannedEnd };
    });
  } else {
    next = tasks.map((t, i) => {
      const day = addDays(step.plannedStart, Math.floor((i * D) / n));
      return { ...t, plannedStart: day, plannedEnd: day };
    });
  }
  return { ...step, tasks: next };
}

/**
 * Make sure every phase and task of a dated roadmap has planned dates.
 * Phases keep their dates; only missing phase dates trigger a full reschedule.
 */
export function ensureSchedule(roadmap) {
  if (!roadmap || !isValidTimeframe(roadmap.timeframe)) return roadmap;
  const steps = roadmap.steps || [];
  if (!steps.length) return roadmap;
  const phasesOk = steps.every((s) => parseYMD(s.plannedStart) && parseYMD(s.plannedEnd));
  const base = phasesOk ? steps : scheduleSteps(steps, roadmap.timeframe);

  // Tasks with a user-set duration can outgrow their phase: stretch that phase and push later ones back.
  let shift = 0;
  const next = base.map((st) => {
    let s = st;
    if (shift) s = { ...s, plannedStart: addDays(s.plannedStart, shift), plannedEnd: addDays(s.plannedEnd, shift) };
    s = scheduleTasksInStep(s);
    const lastEnd = (s.tasks || []).reduce((m, t) => (t.plannedEnd && diffDays(m, t.plannedEnd) > 0 ? t.plannedEnd : m), s.plannedEnd);
    const over = diffDays(s.plannedEnd, lastEnd);
    if (over > 0) {
      const days = daysInclusive(s.plannedStart, lastEnd);
      s = { ...s, plannedEnd: lastEnd, durationDays: days, duration: formatDuration(days) };
      shift += over;
    }
    return s;
  });
  if (!shift) return { ...roadmap, steps: next };
  const end = next.reduce((m, s) => (diffDays(m, s.plannedEnd) > 0 ? s.plannedEnd : m), roadmap.timeframe.end);
  const tf = resolveTimeframe('custom', { start: roadmap.timeframe.start, end }, roadmap.timeframe.start);
  return { ...roadmap, steps: next, timeframe: { ...cleanTimeframe(tf), extendedBy: (roadmap.timeframe.extendedBy || 0) + shift } };
}

/** Set (days >= 1) or clear (null) a task's own duration; dates are recomputed. */
export function setTaskDuration(roadmap, stepId, taskId, days) {
  const steps = (roadmap.steps || []).map((s) =>
    s.id !== stepId
      ? s
      : {
          ...s,
          tasks: (s.tasks || []).map((t) => {
            if (t.id !== taskId) return t;
            const { manualDays, ...rest } = t;
            return days ? { ...rest, manualDays: Math.max(1, Math.round(days)) } : rest;
          })
        }
  );
  return ensureSchedule({ ...roadmap, steps });
}

/** Drop user-set task durations (used when the whole timeframe is changed). */
export const clearManualDurations = (steps = []) =>
  steps.map((s) => ({ ...s, tasks: (s.tasks || []).map(({ manualDays, ...t }) => t) }));

/** Is `ymd` within [start, end] (inclusive)? */
export const dayInRange = (ymd, start, end) => diffDays(start, ymd) >= 0 && diffDays(ymd, end) >= 0;

// Categorical, fixed order (validated: lightness, chroma, CVD >= 8, contrast vs paper).
export const ROADMAP_COLORS = ['#22A06B', '#2563EB', '#E05E3B', '#0891B2', '#C7820C', '#7C3AED', '#65A30D', '#DB2777'];

/**
 * Flatten all dated roadmaps into calendar events (one per task).
 * Roadmaps without a timeframe are returned separately so the UI can ask to set one.
 */
export function buildCalendarEvents(items, today = todayYMD()) {
  const events = [];
  const undated = [];
  const roadmaps = [];
  let datedIndex = 0;
  (items || [])
    .filter((i) => i.type !== 'vision' && i.type !== 'habit' && !i.isLegacyStub)
    // Stable color per roadmap: assigned by creation order, so new roadmaps never repaint old ones.
    .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')))
    .forEach((raw) => {
      if (!isValidTimeframe(raw.timeframe)) {
        undated.push({ id: raw.id, title: raw.title });
        return;
      }
      const r = ensureSchedule(raw);
      const color = ROADMAP_COLORS[datedIndex++ % ROADMAP_COLORS.length];
      roadmaps.push({ id: r.id, title: r.title, color, timeframe: r.timeframe, sourceVisionId: r.sourceVisionId || null });
      (r.steps || []).forEach((s, si) =>
        (s.tasks || []).forEach((t) => {
          if (!t.plannedStart || !t.plannedEnd) return;
          events.push({
            id: `${r.id}:${s.id}:${t.id}`,
            roadmapId: r.id,
            roadmapTitle: r.title,
            color,
            stepId: s.id,
            stepIdx: si,
            stepTitle: s.title,
            taskId: t.id,
            text: t.text,
            start: t.plannedStart,
            end: t.plannedEnd,
            completed: Boolean(t.completed),
            completedAt: t.completedAt || null,
            manualDays: manualDaysOf(t) || null,
            overdue: !t.completed && diffDays(t.plannedEnd, today) > 0
          });
        })
      );
    });
  events.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end) || a.stepIdx - b.stepIdx);
  return { events, roadmaps, undated };
}

/** Events touching a given day. */
export const eventsOnDay = (events, ymd) => events.filter((e) => dayInRange(ymd, e.start, e.end));

/** Monday-first 6x7 grid of YMD strings for the month containing `ymd`. */
export function monthGrid(ymd) {
  const d = parseYMD(ymd);
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const start = addDays(toYMD(first), -offset);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

/**
 * Lay out multi-day events of one week row into lanes (Google Calendar style bars).
 * Returns [{ event, lane, col, span, continuesLeft, continuesRight }].
 */
export function layoutWeek(events, weekDays) {
  const first = weekDays[0];
  const last = weekDays[weekDays.length - 1];
  const inWeek = events
    .filter((e) => diffDays(e.end, first) <= 0 && diffDays(last, e.start) <= 0)
    .sort((a, b) => a.start.localeCompare(b.start) || daysInclusive(b.start, b.end) - daysInclusive(a.start, a.end));
  const laneEnds = [];
  return inWeek.map((event) => {
    const s = diffDays(first, event.start) < 0 ? first : event.start;
    const e = diffDays(event.end, last) < 0 ? last : event.end;
    const col = diffDays(first, s);
    const span = diffDays(s, e) + 1;
    let lane = laneEnds.findIndex((end) => end < col);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(col + span - 1);
    } else {
      laneEnds[lane] = col + span - 1;
    }
    return { event, lane, col, span, continuesLeft: diffDays(first, event.start) < 0, continuesRight: diffDays(event.end, last) < 0 };
  });
}

export function applyReschedule(roadmap, plan, today = todayYMD()) {
  const tf = roadmap?.timeframe;
  const steps = roadmap?.steps || [];
  const isDone = (s) => (s.tasks || []).length > 0 && s.tasks.every((t) => t.completed);
  const pending = steps.filter((s) => !isDone(s));
  if (!pending.length || !parseYMD(plan?.newEndDate)) return roadmap;
  const weight = new Map((plan.steps || []).map((s) => [s.id, s.durationDays]));
  const end = diffDays(today, plan.newEndDate) < 0 ? today : plan.newEndDate;
  const window = { start: today, end };
  const scheduled = scheduleSteps(
    clearManualDurations(pending).map((s) => (weight.get(s.id) ? { ...s, durationDays: weight.get(s.id) } : s)),
    window
  );
  const byId = new Map(scheduled.map((s) => [s.id, s]));
  const start = isValidTimeframe(tf) && diffDays(tf.start, today) >= 0 ? tf.start : today;
  const nextTf = cleanTimeframe(resolveTimeframe('custom', { start, end }, start));
  return {
    ...roadmap,
    timeframe: nextTf,
    steps: steps.map((s) => byId.get(s.id) || s)
  };
}
