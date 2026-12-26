// Library service: full documents (roadmaps + vision boards) and nested folders in IndexedDB.
import { dbGet, dbGetAll, dbPut, dbPutMany, dbDelete, dbPutLocal, dbDeleteLocal, STORES, makeId } from './db';
import { normalizeItem, SCHEMA_VERSION } from './schema';
import { reportProblem } from './monitoring';
import { computePace } from './timeframe';
import { downloadImage } from './cloudSync';
import { habitStats, formatSchedule } from './habits';

const MIGRATION_FLAG = 'jalur_migrated_v2';
const ACTIVE_ID_KEY = 'jalur_active_id';
const LEGACY_DEMO_ID = 'demo-sehat-90-hari';

export const getActiveId = () => {
  try {
    return localStorage.getItem(ACTIVE_ID_KEY);
  } catch {
    return null;
  }
};

export const setActiveId = (id) => {
  try {
    if (id) localStorage.setItem(ACTIVE_ID_KEY, id);
    else localStorage.removeItem(ACTIVE_ID_KEY);
  } catch {
    // ignore
  }
};

/** One-time migration from the old localStorage layout. */
export async function migrateFromLocalStorage() {
  try {
    if (localStorage.getItem(MIGRATION_FLAG)) return;
  } catch {
    return;
  }

  const items = [];
  let active = null;
  try {
    const raw = localStorage.getItem('jalur_active_roadmap');
    if (raw) active = JSON.parse(raw);
  } catch {
    active = null;
  }

  if (active?.id && active.id !== LEGACY_DEMO_ID) {
    items.push({ ...active, type: 'roadmap', folderId: null });
  }

  try {
    const history = JSON.parse(localStorage.getItem('jalur_history') || '[]');
    history.forEach((h) => {
      if (!h?.id || h.id === LEGACY_DEMO_ID || items.some((i) => i.id === h.id)) return;
      items.push({
        id: h.id,
        type: 'roadmap',
        folderId: null,
        title: h.title,
        summary: h.summary,
        isLegacyStub: true,
        steps: [],
        createdAt: h.updatedAt,
        updatedAt: h.updatedAt
      });
    });
  } catch {
    // ignore broken history
  }

  if (items.length) {
    await dbPutMany(STORES.ITEMS, items);
    setActiveId(items[0].id);
  }
  try {
    localStorage.setItem(MIGRATION_FLAG, new Date().toISOString());
  } catch {
    // ignore
  }
}

// ---------- Items ----------

export const QUARANTINE_EVENT = 'ara:quarantine';

async function quarantine(raw, errors) {
  const id = typeof raw?.id === 'string' && raw.id ? raw.id : null;
  const record = { k: id || makeId('broken'), itemId: id, title: typeof raw?.title === 'string' ? raw.title : '', errors, at: new Date().toISOString(), data: raw };
  await dbPutLocal(STORES.QUARANTINE, record);
  if (id) await dbDeleteLocal(STORES.ITEMS, id);
  reportProblem('Item rusak dikarantina', { itemId: id, errors });
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(QUARANTINE_EVENT));
}

async function readSafe(raw) {
  if (raw == null) return null;
  const { item, errors } = normalizeItem(raw);
  if (item) return item;
  await quarantine(raw, errors).catch((err) => console.warn('[library] karantina gagal:', err));
  return null;
}

export async function listItems() {
  const all = await dbGetAll(STORES.ITEMS);
  const items = [];
  for (const raw of all) {
    const item = await readSafe(raw);
    if (item) items.push(item);
  }
  return items.sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
}

export const getItem = async (id) => readSafe(await dbGet(STORES.ITEMS, id));

export const listQuarantine = () => dbGetAll(STORES.QUARANTINE);

export const discardQuarantined = (k) => dbDeleteLocal(STORES.QUARANTINE, k);

export async function saveItem(item) {
  const existing = await dbGet(STORES.ITEMS, item.id);
  const next = {
    ...item,
    type: item.type || existing?.type || 'roadmap',
    folderId: item.folderId !== undefined ? item.folderId : existing?.folderId ?? null,
    createdAt: item.createdAt || existing?.createdAt || new Date().toISOString(),
    updatedAt: item.updatedAt || new Date().toISOString(),
    schemaVersion: SCHEMA_VERSION,
    version: Math.max(Number(existing?.version) || 0, Number(item.version) || 0) + 1
  };
  await dbPut(STORES.ITEMS, next);
  return next;
}

export async function deleteItem(id) {
  const item = await dbGet(STORES.ITEMS, id);
  if (item?.type === 'vision') {
    for (const p of item.photos || []) {
      if (p.imageId) await dbDelete(STORES.IMAGES, p.imageId).catch(() => {});
    }
  }
  await dbDelete(STORES.ITEMS, id);
}

export async function duplicateItem(id) {
  const src = await dbGet(STORES.ITEMS, id);
  if (!src) return null;
  const now = new Date().toISOString();
  const stamp = Date.now();
  const copy = {
    ...JSON.parse(JSON.stringify(src)),
    id: `${src.type === 'vision' || src.type === 'habit' ? src.type : 'roadmap'}-${stamp}`,
    title: `${src.title} (Salinan)`,
    createdAt: now,
    updatedAt: now
  };
  if (copy.type === 'habit') {
    copy.log = {};
    copy.pauses = [];
    copy.pausedFrom = null;
    copy.source = null;
  }
  if (copy.type !== 'vision' && copy.type !== 'habit' && Array.isArray(copy.steps)) {
    copy.steps = copy.steps.map((s, idx) => ({
      ...s,
      id: `step-${stamp}-${idx}`,
      tasks: (s.tasks || []).map((t, tIdx) => ({ ...t, id: `task-${stamp}-${idx}-${tIdx}` }))
    }));
  }
  if (copy.type === 'vision') {
    // Photos keep pointing to the same image blobs; don't delete them when one copy is removed.
    copy.photos = [];
  }
  await dbPut(STORES.ITEMS, copy);
  return copy;
}

export function moveItem(item, folderId) {
  return dbPut(STORES.ITEMS, { ...item, folderId: folderId || null });
}

/** Summary used by the library list. */
export function summarizeItem(item) {
  if (item.type === 'habit') {
    const s = habitStats(item);
    return {
      id: item.id,
      type: 'habit',
      title: item.title || 'Habit',
      summary: formatSchedule(item),
      completed: s.sessionsDone,
      total: s.sessionsNeeded,
      folderId: item.folderId || null,
      updatedAt: item.updatedAt,
      isLegacyStub: false,
      source: item.source || null
    };
  }
  if (item.type === 'vision') {
    const goals = (item.areas || []).flatMap((a) => a.goals || []).filter((g) => g.period !== 'lalu');
    const done = goals.filter((g) => g.status === 'tercapai').length;
    return {
      id: item.id,
      type: 'vision',
      title: item.title || 'Vision Board',
      summary: (item.words || []).filter(Boolean).join(' · ') || `${goals.length} impian`,
      completed: done,
      total: goals.length,
      folderId: item.folderId || null,
      updatedAt: item.updatedAt,
      isLegacyStub: false
    };
  }
  const tasks = (item.steps || []).flatMap((s) => s.tasks || []);
  const pace = computePace(item);
  return {
    id: item.id,
    type: 'roadmap',
    title: item.title || 'Roadmap',
    summary: item.summary || '',
    completed: tasks.filter((t) => t.completed).length,
    total: tasks.length,
    folderId: item.folderId || null,
    updatedAt: item.updatedAt,
    isLegacyStub: Boolean(item.isLegacyStub),
    sourceVisionId: item.sourceVisionId || null,
    sourceGoalId: item.sourceGoalId || null,
    timeframe: item.timeframe && typeof item.timeframe === 'object' ? item.timeframe : null,
    pace: pace ? { status: pace.status, expectedPct: pace.expectedPct, actualPct: pace.actualPct, remainingDays: pace.remainingDays } : null
  };
}

// ---------- Folders ----------

export async function listFolders() {
  const all = await dbGetAll(STORES.FOLDERS);
  return all.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'id'));
}

export async function createFolder(name, parentId = null) {
  const folder = {
    id: makeId('folder'),
    name: (name || 'Folder Baru').trim().slice(0, 60),
    parentId: parentId || null,
    createdAt: new Date().toISOString()
  };
  await dbPut(STORES.FOLDERS, folder);
  return folder;
}

export async function renameFolder(folder, name) {
  const next = { ...folder, name: (name || folder.name).trim().slice(0, 60) };
  await dbPut(STORES.FOLDERS, next);
  return next;
}

/** True when `candidateId` is `folderId` itself or one of its descendants. */
export function isSelfOrDescendant(folders, folderId, candidateId) {
  let cur = candidateId;
  const byId = new Map(folders.map((f) => [f.id, f]));
  const guard = new Set();
  while (cur) {
    if (cur === folderId) return true;
    if (guard.has(cur)) break;
    guard.add(cur);
    cur = byId.get(cur)?.parentId || null;
  }
  return false;
}

export async function moveFolder(folder, parentId, allFolders) {
  if (parentId && isSelfOrDescendant(allFolders, folder.id, parentId)) {
    throw new Error('Folder tidak bisa dipindah ke dalam dirinya sendiri atau subfoldernya.');
  }
  await dbPut(STORES.FOLDERS, { ...folder, parentId: parentId || null });
}

/** Delete a folder; its items and subfolders move up to the folder's parent. */
export async function deleteFolder(folder) {
  const [folders, items] = await Promise.all([dbGetAll(STORES.FOLDERS), dbGetAll(STORES.ITEMS)]);
  const parentId = folder.parentId || null;
  const childFolders = folders.filter((f) => f.parentId === folder.id).map((f) => ({ ...f, parentId }));
  const childItems = items.filter((i) => i.folderId === folder.id).map((i) => ({ ...i, folderId: parentId }));
  if (childFolders.length) await dbPutMany(STORES.FOLDERS, childFolders);
  if (childItems.length) await dbPutMany(STORES.ITEMS, childItems);
  await dbDelete(STORES.FOLDERS, folder.id);
}

export function getFolderPath(folders, folderId) {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const path = [];
  const guard = new Set();
  let cur = folderId ? byId.get(folderId) : null;
  while (cur && !guard.has(cur.id)) {
    guard.add(cur.id);
    path.unshift(cur);
    cur = cur.parentId ? byId.get(cur.parentId) : null;
  }
  return path;
}

// ---------- Images ----------

export const saveImage = (record) => dbPut(STORES.IMAGES, record);
// Photos synced from another device arrive as metadata first; the file is fetched on first view.
export const getImage = async (id) => {
  const local = await dbGet(STORES.IMAGES, id);
  if (local?.blob) return local;
  return (await downloadImage(id)) || local;
};
export const deleteImage = (id) => dbDelete(STORES.IMAGES, id);
export const listImages = () => dbGetAll(STORES.IMAGES);

export async function restoreVersion(k) {
  const { getVersion, saveVersion } = await import('./history');
  const version = await getVersion(k);
  if (!version?.data?.id) throw new Error('Versi ini sudah tidak ada.');
  const current = await dbGet(STORES.ITEMS, version.data.id);
  if (current) await saveVersion(current, 'restored_over');
  return saveItem({ ...version.data, folderId: current?.folderId ?? version.data.folderId ?? null, updatedAt: new Date().toISOString() });
}

export async function restoreQuarantined(k, repaired) {
  const { item, errors } = normalizeItem(repaired);
  if (!item) throw new Error(`Item masih rusak: ${errors.join(', ')}`);
  await saveItem({ ...item, updatedAt: new Date().toISOString() });
  await dbDeleteLocal(STORES.QUARANTINE, k);
}
