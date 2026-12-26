// Activity event log: every meaningful action in the app is recorded here.
// Shown on the "Aktivitas" page and summarised (objectively) for the Global AI Insight only.
import { dbPut, dbGetAll, STORES, makeId } from './db';
import { toYMD } from './timeframe';
import { typeLabel } from './itemTypes';

const COALESCE_MS = 3 * 60 * 1000;
let lastLogged = null; // { record, key, at }

/**
 * Record one event. `opts.coalesce` merges repeats of the same edit (same type, item and key)
 * made within a few minutes into one entry with a counter, so typing does not flood the log.
 */
export async function logActivity(type, itemId, meta = {}, opts = {}) {
  try {
    const now = Date.now();
    const key = opts.coalesce ? `${type}|${itemId || ''}|${opts.coalesce}` : null;
    if (key && lastLogged && lastLogged.key === key && now - lastLogged.at < COALESCE_MS) {
      const record = { ...lastLogged.record, at: new Date(now).toISOString(), meta: { ...lastLogged.record.meta, ...meta }, count: (lastLogged.record.count || 1) + 1 };
      lastLogged = { record, key, at: now };
      await dbPut(STORES.ACTIVITY, record);
      return;
    }
    const record = { id: makeId('act'), type, itemId: itemId || null, at: new Date(now).toISOString(), meta };
    lastLogged = { record, key, at: now };
    await dbPut(STORES.ACTIVITY, record);
  } catch (e) {
    console.warn('Gagal mencatat aktivitas:', e);
  }
}

export async function getAllActivity() {
  try {
    return await dbGetAll(STORES.ACTIVITY);
  } catch {
    return [];
  }
}

/** Log "app opened" once per browser session (helps find usage rhythm). */
export function logAppOpened() {
  try {
    if (sessionStorage.getItem('jalur_session_logged')) return;
    sessionStorage.setItem('jalur_session_logged', '1');
  } catch {
    // sessionStorage unavailable: log anyway
  }
  logActivity('app_opened', null, {});
}

// ---------------------------------------------------------------------------
// Catalog: label + category for every event type

export const ACTIVITY_CATEGORIES = [
  { id: 'roadmap', label: 'Roadmap' },
  { id: 'task', label: 'Tugas' },
  { id: 'vision', label: 'Vision' },
  { id: 'habit', label: 'Habit' },
  { id: 'ai', label: 'AI' },
  { id: 'library', label: 'Folder & riwayat' },
  { id: 'app', label: 'Lainnya' }
];

const T = (m, k) => (m && m[k] ? `"${m[k]}"` : '');

export const ACTIVITY_META = {
  app_opened: { cat: 'app', label: () => 'Membuka aplikasi' },
  habit_logged: { cat: 'habit', label: (m) => `Mencatat sesi habit ${T(m, 'title')}${m?.progress ? ` (${m.progress})` : ''}` },
  habit_day_done: { cat: 'habit', label: (m) => `Target habit ${T(m, 'title')} tercapai` },
  habit_edited: { cat: 'habit', label: (m) => `Mengubah habit ${T(m, 'title')}` },
  habit_paused: { cat: 'habit', label: (m) => `Menjeda habit ${T(m, 'title')}` },
  habit_resumed: { cat: 'habit', label: (m) => `Melanjutkan habit ${T(m, 'title')}` },
  ai_habit: { cat: 'ai', label: (m) => `AI membuat ${m?.count || 1} habit${m?.title ? ` untuk ${T(m, 'title')}` : ''}` },
  item_created: { cat: (m) => (m?.type === 'vision' ? 'vision' : m?.type === 'habit' ? 'habit' : 'roadmap'), label: (m) => `Membuat ${typeLabel(m?.type)} ${T(m, 'title')}${m?.fromVision ? ' dari vision board' : ''}` },
  item_duplicated: { cat: 'library', label: (m) => `Menduplikat ${T(m, 'title')}` },
  item_deleted: { cat: 'library', label: (m) => `Menghapus ${typeLabel(m?.type)} ${T(m, 'title')}` },
  item_moved: { cat: 'library', label: (m) => `Memindah ${T(m, 'title')} ke ${m?.folder ? `folder "${m.folder}"` : 'luar folder'}` },
  folder_created: { cat: 'library', label: (m) => `Membuat folder ${T(m, 'name')}` },
  folder_renamed: { cat: 'library', label: (m) => `Mengganti nama folder jadi ${T(m, 'name')}` },
  folder_deleted: { cat: 'library', label: (m) => `Menghapus folder ${T(m, 'name')}` },
  folder_moved: { cat: 'library', label: (m) => `Memindah folder ${T(m, 'name')}` },

  roadmap_renamed: { cat: 'roadmap', label: (m) => `Mengganti judul roadmap jadi ${T(m, 'title')}` },
  roadmap_edited: { cat: 'roadmap', label: (m) => `Mengedit ${m?.what || 'roadmap'} di ${T(m, 'roadmap')}` },
  step_added: { cat: 'roadmap', label: (m) => `Menambah fase ${T(m, 'step')} di ${T(m, 'roadmap')}` },
  step_deleted: { cat: 'roadmap', label: (m) => `Menghapus fase ${T(m, 'step')} dari ${T(m, 'roadmap')}` },
  step_reordered: { cat: 'roadmap', label: (m) => `Mengubah urutan fase di ${T(m, 'roadmap')}` },
  task_added: { cat: 'task', label: (m) => `Menambah tugas ${T(m, 'task')}` },
  task_deleted: { cat: 'task', label: (m) => `Menghapus tugas ${T(m, 'task')}` },
  task_edited: { cat: 'task', label: (m) => `Mengedit tugas ${T(m, 'task')}` },
  task_completed: { cat: 'task', label: (m) => `Menyelesaikan tugas ${T(m, 'task')}` },
  task_uncompleted: { cat: 'task', label: (m) => `Membatalkan centang tugas ${T(m, 'task')}` },
  task_duration_changed: { cat: 'task', label: (m) => (m?.days ? `Mengubah durasi tugas ${T(m, 'task')} jadi ${m.days} hari` : `Mengembalikan durasi tugas ${T(m, 'task')} ke otomatis`) },
  step_completed: { cat: 'task', label: (m) => `Menuntaskan fase ${T(m, 'step')}` },
  roadmap_completed: { cat: 'roadmap', label: (m) => `Menuntaskan seluruh roadmap ${T(m, 'roadmap')}` },
  timeframe_set: { cat: 'roadmap', label: (m) => `Mengatur jangka waktu ${m?.range || ''}`.trim() },
  roadmap_exported: { cat: 'roadmap', label: (m) => `Mengekspor roadmap ${T(m, 'title')}` },

  vision_edited: { cat: 'vision', label: (m) => `Mengedit ${m?.what || 'vision board'} di ${T(m, 'title')}` },
  vision_goal_added: { cat: 'vision', label: (m) => `Menambah impian ${T(m, 'goal')}` },
  vision_goal_removed: { cat: 'vision', label: (m) => `Menghapus impian ${T(m, 'goal')}` },
  vision_goal_achieved: { cat: 'vision', label: (m) => `Impian tercapai: ${T(m, 'goal')}` },
  vision_goal_reopened: { cat: 'vision', label: (m) => `Impian dibuka lagi: ${T(m, 'goal')}` },
  vision_png_downloaded: { cat: 'vision', label: (m) => `Mengunduh PNG vision board ${T(m, 'title')}` },
  vision_prompt_copied: { cat: 'vision', label: () => 'Menyalin prompt gambar vision board' },
  vision_chatgpt_opened: { cat: 'vision', label: () => 'Membuka ChatGPT untuk gambar vision board' },
  roadmap_jobs_submitted: { cat: 'vision', label: (m) => `Mengantrikan roadmap untuk impian ${T(m, 'goal')}` },

  habit_insight: { cat: 'ai', label: (m) => `Minta insight AI untuk habit ${T(m, 'title')}` },
  phase_insight: { cat: 'ai', label: (m) => `Minta insight AI untuk fase${m?.step ? ` "${m.step}"` : ''}` },
  vision_insight: { cat: 'ai', label: (m) => `Cek realistis vision board${m?.score != null ? ` (skor ${m.score}/100)` : ''}` },
  vision_roadmap_insight: { cat: 'ai', label: (m) => `Evaluasi ${m?.roadmaps || ''} roadmap vision board${m?.score != null ? ` (skor ${m.score}/100)` : ''}` },
  global_insight: { cat: 'ai', label: (m) => `Membuat insight global${m?.range ? ` (${m.range})` : ''}` },
  ai_reschedule: { cat: 'ai', label: (m) => `Menyusun ulang jadwal ${T(m, 'title')}${m?.range ? ` jadi ${m.range}` : ''}` },
  ai_refine_step: { cat: 'ai', label: (m) => `AI ${m?.action || 'menyempurnakan'} fase ${T(m, 'step')}` },

  backup_exported: { cat: 'app', label: () => 'Mengunduh backup data' },
  feedback_opened: { cat: 'app', label: () => 'Membuka form masukan' }
};

export const activityCategory = (a) => {
  const c = ACTIVITY_META[a.type]?.cat;
  return typeof c === 'function' ? c(a.meta) : c || 'app';
};

export const describeActivity = (a) => {
  const meta = ACTIVITY_META[a.type];
  const base = meta ? meta.label(a.meta || {}) : a.type.replace(/_/g, ' ');
  return a.count > 1 ? `${base} (${a.count}x)` : base;
};

// ---------------------------------------------------------------------------
// Diffs

const isStepDone = (s) => (s.tasks?.length || 0) > 0 && s.tasks.every((t) => t.completed);

/**
 * Compare two versions of a roadmap: stamp completedAt on newly completed tasks
 * and return the list of progress events to log.
 */
export function diffRoadmapProgress(prev, next) {
  const events = [];
  if (!next?.steps) return { roadmap: next, events };

  const prevTaskMap = new Map();
  const prevStepDone = new Map();
  if (prev && prev.id === next.id) {
    (prev.steps || []).forEach((s) => {
      prevStepDone.set(s.id, isStepDone(s));
      (s.tasks || []).forEach((t) => prevTaskMap.set(t.id, t));
    });
  }

  const now = new Date().toISOString();
  const steps = next.steps.map((s) => {
    const tasks = (s.tasks || []).map((t) => {
      const before = prevTaskMap.get(t.id);
      if (t.completed && before && !before.completed) {
        events.push({ type: 'task_completed', meta: { stepId: s.id, task: t.text, roadmap: next.title } });
        return { ...t, completedAt: now };
      }
      if (!t.completed && before?.completed) {
        events.push({ type: 'task_uncompleted', meta: { stepId: s.id, task: t.text, roadmap: next.title } });
        const { completedAt, ...rest } = t;
        return rest;
      }
      return t;
    });
    const step = { ...s, tasks };
    if (prevStepDone.has(s.id) && !prevStepDone.get(s.id) && isStepDone(step)) {
      events.push({ type: 'step_completed', meta: { stepId: s.id, step: s.title, roadmap: next.title } });
      step.completedAt = now;
    }
    return step;
  });

  if (prev && prev.id === next.id) {
    const all = (r) => (r.steps || []).flatMap((s) => s.tasks || []);
    const wasDone = all(prev).length > 0 && all(prev).every((t) => t.completed);
    const nowDone = all({ steps }).length > 0 && all({ steps }).every((t) => t.completed);
    if (!wasDone && nowDone) events.push({ type: 'roadmap_completed', meta: { roadmap: next.title } });
  }

  return { roadmap: { ...next, steps }, events };
}

/** Structural edits between two versions of the same roadmap (not checkbox progress). */
export function diffRoadmapEdits(prev, next) {
  if (!prev || !next || prev.id !== next.id) return [];
  const ev = [];
  const roadmap = next.title;
  if ((prev.title || '') !== (next.title || '')) ev.push({ type: 'roadmap_renamed', meta: { title: next.title, from: prev.title }, coalesce: 'title' });
  if ((prev.description || '') !== (next.description || '') || (prev.finishLine || '') !== (next.finishLine || '') || (prev.goal || '') !== (next.goal || ''))
    ev.push({ type: 'roadmap_edited', meta: { roadmap, what: 'deskripsi/tujuan' }, coalesce: 'desc' });

  const pSteps = prev.steps || [];
  const nSteps = next.steps || [];
  const pById = new Map(pSteps.map((s) => [s.id, s]));
  const nById = new Map(nSteps.map((s) => [s.id, s]));
  nSteps.filter((s) => !pById.has(s.id)).forEach((s) => ev.push({ type: 'step_added', meta: { roadmap, step: s.title } }));
  pSteps.filter((s) => !nById.has(s.id)).forEach((s) => ev.push({ type: 'step_deleted', meta: { roadmap, step: s.title } }));
  const commonP = pSteps.filter((s) => nById.has(s.id)).map((s) => s.id).join();
  const commonN = nSteps.filter((s) => pById.has(s.id)).map((s) => s.id).join();
  if (commonP !== commonN) ev.push({ type: 'step_reordered', meta: { roadmap } });

  nSteps.forEach((s) => {
    const p = pById.get(s.id);
    if (!p) return;
    if ((p.title || '') !== (s.title || '') || (p.description || '') !== (s.description || ''))
      ev.push({ type: 'roadmap_edited', meta: { roadmap, what: `fase "${s.title}"` }, coalesce: `step:${s.id}` });
    const pt = new Map((p.tasks || []).map((t) => [t.id, t]));
    const nt = new Map((s.tasks || []).map((t) => [t.id, t]));
    (s.tasks || []).forEach((t) => {
      const before = pt.get(t.id);
      if (!before) ev.push({ type: 'task_added', meta: { roadmap, step: s.title, task: t.text } });
      else {
        if ((before.text || '') !== (t.text || '')) ev.push({ type: 'task_edited', meta: { roadmap, task: t.text, from: before.text }, coalesce: `task:${t.id}` });
        if ((before.manualDays || 0) !== (t.manualDays || 0)) ev.push({ type: 'task_duration_changed', meta: { roadmap, task: t.text, days: t.manualDays || null } });
      }
    });
    (p.tasks || []).filter((t) => !nt.has(t.id)).forEach((t) => ev.push({ type: 'task_deleted', meta: { roadmap, step: s.title, task: t.text } }));
  });
  return ev;
}

const goalsOf = (b) => (b?.areas || []).flatMap((a) => (a.goals || []).map((g) => ({ ...g, areaKey: a.key })));

/** Edits between two versions of the same vision board. */
export function diffVisionEdits(prev, next) {
  if (!prev || !next || prev.id !== next.id) return [];
  const ev = [];
  const title = next.title;
  if ((prev.title || '') !== (next.title || '')) ev.push({ type: 'vision_edited', meta: { title, what: 'judul' }, coalesce: 'title' });
  if ((prev.words || []).join('|') !== (next.words || []).join('|')) ev.push({ type: 'vision_edited', meta: { title, what: '3 kata' }, coalesce: 'words' });
  if ((prev.palette?.id || '') !== (next.palette?.id || '') || (prev.moodEmoji || '') !== (next.moodEmoji || ''))
    ev.push({ type: 'vision_edited', meta: { title, what: 'tampilan' }, coalesce: 'look' });
  const pPhotos = (prev.photos || []).length;
  const nPhotos = (next.photos || []).length;
  if (pPhotos !== nPhotos) ev.push({ type: 'vision_edited', meta: { title, what: nPhotos > pPhotos ? 'foto (tambah)' : 'foto (hapus)' } });

  const pg = new Map(goalsOf(prev).map((g) => [g.id, g]));
  const ng = new Map(goalsOf(next).map((g) => [g.id, g]));
  goalsOf(next).forEach((g) => {
    const before = pg.get(g.id);
    if (!before) ev.push({ type: 'vision_goal_added', meta: { title, goal: g.text, area: g.areaKey } });
    else if ((before.text || '') !== (g.text || '')) ev.push({ type: 'vision_edited', meta: { title, what: `impian "${g.text}"` }, coalesce: `goal:${g.id}` });
  });
  goalsOf(prev)
    .filter((g) => !ng.has(g.id))
    .forEach((g) => ev.push({ type: 'vision_goal_removed', meta: { title, goal: g.text, area: g.areaKey } }));
  return ev;
}

// ---------------------------------------------------------------------------
// Objective habit statistics (Global AI Insight + Aktivitas page)

const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const partOfDay = (h) => (h < 5 ? 'dini hari' : h < 11 ? 'pagi' : h < 15 ? 'siang' : h < 18 ? 'sore' : 'malam');

/**
 * Compute usage habits from the raw log. Everything is counted, nothing guessed:
 * hours, weekdays, sessions (gap > 30 min starts a new one), active-day gaps, categories.
 */
export function computeHabitStats(activity, { start, end } = {}) {
  const t0 = start ? start.getTime() : 0;
  const t1 = end ? end.getTime() : Date.now();
  const acts = (activity || [])
    .filter((a) => a.at && new Date(a.at).getTime() >= t0 && new Date(a.at).getTime() <= t1)
    .sort((a, b) => a.at.localeCompare(b.at));

  const byHour = Array(24).fill(0);
  const byWeekday = Array(7).fill(0);
  const byCategory = {};
  const byType = {};
  const completionHours = Array(24).fill(0);
  const days = new Set();
  acts.forEach((a) => {
    const d = new Date(a.at);
    const n = a.count || 1;
    byHour[d.getHours()] += n;
    byWeekday[d.getDay()] += n;
    const c = activityCategory(a);
    byCategory[c] = (byCategory[c] || 0) + n;
    byType[a.type] = (byType[a.type] || 0) + n;
    if (a.type === 'task_completed') completionHours[d.getHours()] += 1;
    if (a.type !== 'app_opened') days.add(toYMD(d));
  });

  // Sessions
  let sessions = 0;
  let last = 0;
  acts.forEach((a) => {
    const t = new Date(a.at).getTime();
    if (!last || t - last > 30 * 60 * 1000) sessions += 1;
    last = t;
  });

  const sortedDays = [...days].sort();
  const gaps = [];
  for (let i = 1; i < sortedDays.length; i++) {
    gaps.push(Math.round((new Date(`${sortedDays[i]}T12:00:00`) - new Date(`${sortedDays[i - 1]}T12:00:00`)) / 86400000));
  }
  const median = (arr) => {
    if (!arr.length) return null;
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };
  let longestStreak = 0;
  let run = 0;
  gaps.forEach((g) => {
    run = g === 1 ? run + 1 : 0;
    longestStreak = Math.max(longestStreak, run + 1);
  });
  if (sortedDays.length && !longestStreak) longestStreak = 1;

  const spanDays = acts.length ? Math.max(1, Math.round((Math.min(t1, Date.now()) - Math.max(t0, new Date(acts[0].at).getTime())) / 86400000) + 1) : 0;
  const peakHour = byHour.indexOf(Math.max(...byHour));
  const peakDay = byWeekday.indexOf(Math.max(...byWeekday));
  const partCounts = {};
  byHour.forEach((n, h) => {
    if (n) partCounts[partOfDay(h)] = (partCounts[partOfDay(h)] || 0) + n;
  });
  const doneTotal = completionHours.reduce((a, b) => a + b, 0);
  const lastAt = acts.length ? acts[acts.length - 1].at : null;
  const weekendShare = acts.length ? Math.round(((byWeekday[0] + byWeekday[6]) / acts.reduce((n, a) => n + (a.count || 1), 0)) * 100) : 0;

  return {
    totalActions: acts.reduce((n, a) => n + (a.count || 1), 0),
    activeDays: days.size,
    observedDays: spanDays,
    consistencyPct: spanDays ? Math.round((days.size / spanDays) * 100) : 0,
    sessions,
    avgActionsPerSession: sessions ? Math.round((acts.length / sessions) * 10) / 10 : 0,
    medianGapBetweenActiveDays: median(gaps),
    longestGapDays: gaps.length ? Math.max(...gaps) : null,
    longestStreakDays: longestStreak,
    daysSinceLastActivity: lastAt ? Math.floor((Date.now() - new Date(lastAt).getTime()) / 86400000) : null,
    peakHour: acts.length ? `${String(peakHour).padStart(2, '0')}:00-${String((peakHour + 1) % 24).padStart(2, '0')}:00` : null,
    peakWeekday: acts.length ? DAY_NAMES[peakDay] : null,
    partOfDay: partCounts,
    weekendSharePct: weekendShare,
    byWeekday: Object.fromEntries(DAY_NAMES.map((d, i) => [d, byWeekday[i]])),
    byHour,
    byCategory,
    byType,
    taskCompletionPeak:
      doneTotal > 0 ? `${String(completionHours.indexOf(Math.max(...completionHours))).padStart(2, '0')}:00` : null,
    tasksCompletedLogged: doneTotal,
    tasksUncompleted: byType.task_uncompleted || 0,
    durationChanges: byType.task_duration_changed || 0,
    deletions: (byType.item_deleted || 0) + (byType.step_deleted || 0) + (byType.task_deleted || 0),
    aiRequests: byCategory.ai || 0
  };
}

/** Last N events in compact text form, for the AI prompt. */
export function recentActivityLines(activity, n = 40) {
  return [...(activity || [])]
    .sort((a, b) => b.at.localeCompare(a.at))
    .filter((a) => a.type !== 'app_opened')
    .slice(0, n)
    .map((a) => {
      const d = new Date(a.at);
      return `${toYMD(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} ${DAY_NAMES[d.getDay()]} - ${describeActivity(a)}`;
    });
}
