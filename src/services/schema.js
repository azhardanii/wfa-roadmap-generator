import { isValidTimeframe } from './timeframe';
import { normalizeHabit } from './habits';

export const SCHEMA_VERSION = 4;
export const ITEM_TYPES = ['roadmap', 'vision', 'habit'];

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const str = (v, fallback = '') => (typeof v === 'string' ? v : v == null ? fallback : String(v));
const arr = (v) => (Array.isArray(v) ? v : []);

function fixTasks(tasks, stepIdx) {
  return arr(tasks)
    .filter((t) => isObj(t) || typeof t === 'string')
    .map((t, i) => {
      const task = typeof t === 'string' ? { text: t, completed: false } : t;
      return {
        ...task,
        id: str(task.id) || `task-${stepIdx + 1}-${i + 1}-fix`,
        text: str(task.text ?? task.title),
        completed: Boolean(task.completed)
      };
    });
}

function fixRoadmap(item) {
  const next = { ...item };
  next.steps = arr(item.steps)
    .filter(isObj)
    .map((s, i) => ({ ...s, id: str(s.id) || `step-${i + 1}-fix`, title: str(s.title, `Langkah ${i + 1}`), tasks: fixTasks(s.tasks, i) }));
  if (item.timeframe != null && !isValidTimeframe(item.timeframe)) {
    if (typeof item.timeframe === 'string' && item.timeframe.trim()) next.timeframeLabel = item.timeframe.trim();
    delete next.timeframe;
  }
  return next;
}

function fixVision(item) {
  return {
    ...item,
    areas: arr(item.areas)
      .filter(isObj)
      .map((a) => ({ ...a, goals: arr(a.goals).filter(isObj).map((g) => ({ ...g, text: str(g.text) })) })),
    photos: arr(item.photos).filter(isObj),
    words: arr(item.words).map((w) => str(w))
  };
}

const fixByType = (item) => (item.type === 'vision' ? fixVision(item) : item.type === 'habit' ? normalizeHabit(item) : fixRoadmap(item));

const MIGRATIONS = {
  0: (item) => ({ ...item, type: ITEM_TYPES.includes(item.type) ? item.type : 'roadmap' }),
  1: fixByType,
  2: (item) => (item.type === 'habit' ? normalizeHabit(item) : item),
  3: (item) => (item.type === 'habit' ? normalizeHabit(item) : item)
};

export function migrateItem(item) {
  if (!isObj(item)) return item;
  let version = Number.isInteger(item.schemaVersion) ? item.schemaVersion : 0;
  if (version >= SCHEMA_VERSION) return item;
  let next = item;
  while (version < SCHEMA_VERSION) {
    const step = MIGRATIONS[version];
    if (step) next = step(next);
    version += 1;
  }
  return { ...next, schemaVersion: SCHEMA_VERSION };
}

export function validateItem(item) {
  const errors = [];
  if (!isObj(item)) return ['bukan objek'];
  if (typeof item.id !== 'string' || !item.id) errors.push('id kosong');
  if (!ITEM_TYPES.includes(item.type)) errors.push(`tipe tidak dikenal: ${str(item.type) || '(kosong)'}`);
  if (item.type === 'habit') {
    if (!isObj(item.schedule)) errors.push('jadwal habit rusak');
    if (item.log != null && !isObj(item.log)) errors.push('catatan habit rusak');
    if (typeof item.start !== 'string' || typeof item.end !== 'string') errors.push('periode habit kosong');
  }
  if (item.type === 'roadmap') {
    if (!Array.isArray(item.steps)) errors.push('steps bukan array');
    else
      item.steps.forEach((s, i) => {
        if (!isObj(s)) errors.push(`langkah ${i + 1} rusak`);
        else if (!Array.isArray(s.tasks)) errors.push(`tugas di langkah ${i + 1} bukan array`);
      });
  }
  if (item.type === 'vision' && item.areas != null && !Array.isArray(item.areas)) errors.push('areas bukan array');
  if (item.updatedAt && Number.isNaN(new Date(item.updatedAt).getTime())) errors.push('updatedAt tidak valid');
  return errors;
}

export function normalizeItem(raw) {
  let item;
  try {
    item = migrateItem(raw);
  } catch (err) {
    return { item: null, changed: false, errors: [`migrasi gagal: ${err?.message || err}`] };
  }
  const errors = validateItem(item);
  return { item: errors.length ? null : item, changed: item !== raw, errors };
}
