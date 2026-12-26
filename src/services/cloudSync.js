// Local-first cloud sync.
//
// Every app write lands in IndexedDB first, so the screen updates instantly. The
// same write is queued in a persistent outbox (IndexedDB) and pushed to Supabase
// in the background, retrying with backoff until the server confirms it, across
// refreshes and offline periods. Changes from other devices arrive through
// Supabase Realtime (plus a catch-up pull) and are merged newest-wins.
import { supabase } from './supabase';
import {
  STORES,
  SYNCED_STORES,
  setWriteHook,
  dbGet,
  dbGetAll,
  dbPutLocal,
  dbPutManyLocal,
  dbDeleteLocal
} from './db';
import { saveVersion } from './history';

export const REMOTE_CHANGE_EVENT = 'ara:remote-change';
export const CLOUD_FLUSHED_EVENT = 'ara:cloud-flushed';

const SETTINGS = 'settings';
// localStorage keys that follow the user across devices.
export const SYNCED_SETTING_KEYS = ['jalur_prompt_settings', 'jalur_guide_state'];
const IMAGE_BUCKET = 'user-images';
const PUSH_BATCH = 200;
const PULL_PAGE = 1000;

let uid = null;
let flushTimer = null;
let flushing = false;
let dirty = false;
let retryDelay = 1000;
let channel = null;
let listenersBound = false;

// ---------------- Status (for the header indicator) ----------------

let status = { state: 'idle', pending: 0, lastSyncedAt: null, error: '' };
const statusListeners = new Set();
function setStatus(patch) {
  status = { ...status, ...patch };
  statusListeners.forEach((fn) => fn(status));
}
export function onSyncStatus(fn) {
  statusListeners.add(fn);
  fn(status);
  return () => statusListeners.delete(fn);
}

const cursorKey = () => `ara_sync_cursor_${uid}`;
const migratedKey = () => `ara_sync_migrated_${uid}`;
const imagePath = (id) => `${uid}/${id}`;

// ---------------- Outbox ----------------

async function enqueue(store, keys, deleted) {
  if (!uid) return;
  const at = new Date().toISOString();
  const entries = keys
    .filter((key) => key !== undefined && key !== null && key !== '')
    .map((key) => ({ k: `${store}:${key}`, store, key, deleted: Boolean(deleted), updatedAt: at }));
  if (!entries.length) return;
  await dbPutManyLocal(STORES.OUTBOX, entries);
  setStatus({ state: 'saving', pending: status.pending + entries.length });
  scheduleFlush(120);
}

/** Saves a synced localStorage setting and queues it for the cloud. */
export function saveSyncedSetting(key, value) {
  try {
    if (localStorage.getItem(key) === (value ?? null)) return;
  } catch {
    // ignore
  }
  try {
    if (value === null || value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // storage full or blocked: the cloud copy still gets it
  }
  if (SYNCED_SETTING_KEYS.includes(key)) enqueue(SETTINGS, [key], value === null || value === undefined);
}

function scheduleFlush(delay) {
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flush();
  }, delay);
}

async function buildRow(entry) {
  const base = { store: entry.store, id: String(entry.key), updated_at: entry.updatedAt };

  if (entry.store === SETTINGS) {
    let value = null;
    try {
      value = localStorage.getItem(entry.key);
    } catch {
      value = null;
    }
    return value === null ? { ...base, data: null, deleted: true } : { ...base, data: { value }, deleted: false };
  }

  const value = entry.deleted ? null : await dbGet(entry.store, entry.key);
  if (!value) {
    if (entry.store === STORES.IMAGES) {
      await supabase.storage.from(IMAGE_BUCKET).remove([imagePath(entry.key)]).catch(() => {});
    }
    return { ...base, data: null, deleted: true };
  }

  if (entry.store === STORES.IMAGES) {
    const { blob, ...meta } = value;
    if (blob instanceof Blob) {
      const { error } = await supabase.storage
        .from(IMAGE_BUCKET)
        .upload(imagePath(entry.key), blob, { upsert: true, contentType: blob.type || 'image/jpeg' });
      if (error) throw error;
    }
    return { ...base, data: { ...meta, storagePath: imagePath(entry.key), mime: blob?.type || meta.mime || null }, deleted: false };
  }

  return { ...base, data: value, deleted: false };
}

async function flush() {
  if (!uid || !supabase) return;
  if (flushing) {
    dirty = true;
    return;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const pending = (await dbGetAll(STORES.OUTBOX).catch(() => [])).length;
    setStatus({ state: pending ? 'offline' : status.state, pending });
    return;
  }

  flushing = true;
  dirty = false;
  let sent = 0;
  try {
    for (;;) {
      const all = await dbGetAll(STORES.OUTBOX);
      setStatus({ pending: all.length, ...(all.length ? { state: 'saving' } : {}) });
      if (!all.length) break;

      const batch = all.slice(0, PUSH_BATCH);
      const rows = [];
      for (const entry of batch) rows.push(await buildRow(entry));

      const { error } = await supabase.rpc('upsert_user_records', { p_records: rows });
      if (error) throw error;
      sent += rows.length;

      // Drop only entries that were not rewritten while this batch was in flight.
      for (const entry of batch) {
        const current = await dbGet(STORES.OUTBOX, entry.k);
        if (current && current.updatedAt === entry.updatedAt) await dbDeleteLocal(STORES.OUTBOX, entry.k);
      }
    }
    retryDelay = 1000;
    setStatus({ state: 'synced', pending: 0, lastSyncedAt: new Date().toISOString(), error: '' });
    if (sent && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(CLOUD_FLUSHED_EVENT, { detail: { sent } }));
  } catch (err) {
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    console.warn('[sync] gagal menyimpan ke cloud, dicoba lagi:', err?.message || err);
    setStatus({ state: offline ? 'offline' : 'error', error: err?.message || String(err) });
    scheduleFlush(retryDelay);
    retryDelay = Math.min(retryDelay * 2, 60000);
  } finally {
    flushing = false;
    if (dirty) scheduleFlush(50);
  }
}

// ---------------- Pull & merge ----------------

const sameJson = (a, b) => {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
};

/** Applies one cloud row locally unless a newer local change is waiting. Returns true if local data changed. */
async function applyRemote(row) {
  if (!row?.store || row.id == null) return false;
  const k = `${row.store}:${row.id}`;
  const pending = await dbGet(STORES.OUTBOX, k);
  if (pending && pending.updatedAt > row.updated_at) {
    if (row.store === STORES.ITEMS && !row.deleted && row.data) {
      const local = await dbGet(STORES.ITEMS, row.id);
      if (local && !sameJson(local, row.data)) await saveVersion(row.data, 'cloud_overwritten').catch(() => {});
    }
    return false;
  }
  if (pending) await dbDeleteLocal(STORES.OUTBOX, k);

  if (row.store === SETTINGS) {
    try {
      const before = localStorage.getItem(row.id);
      if (row.deleted) localStorage.removeItem(row.id);
      else localStorage.setItem(row.id, row.data?.value ?? '');
      return before !== (row.deleted ? null : row.data?.value ?? '');
    } catch {
      return false;
    }
  }
  if (!SYNCED_STORES[row.store]) return false;

  const local = await dbGet(row.store, row.id);
  if (row.deleted) {
    if (!local) return false;
    if (row.store === STORES.ITEMS) await saveVersion(local, 'deleted_by_cloud').catch(() => {});
    await dbDeleteLocal(row.store, row.id);
    return true;
  }

  if (row.store === STORES.IMAGES) {
    // Keep a blob we already have; otherwise it is downloaded when first shown.
    const next = { ...row.data, ...(local?.blob ? { blob: local.blob } : {}) };
    const { blob: _b, ...localMeta } = local || {};
    if (local && sameJson(localMeta, row.data)) return false;
    await dbPutLocal(row.store, next);
    return true;
  }

  if (local && sameJson(local, row.data)) return false; // our own change coming back
  if (local && row.store === STORES.ITEMS) await saveVersion(local, 'replaced_by_cloud').catch(() => {});
  await dbPutLocal(row.store, row.data);
  return true;
}

function emitChanges(changed) {
  if (!changed.size) return;
  const detail = { stores: [...changed.keys()], ids: Object.fromEntries([...changed].map(([s, set]) => [s, [...set]])) };
  window.dispatchEvent(new CustomEvent(REMOTE_CHANGE_EVENT, { detail }));
}

async function applyRows(rows, changed) {
  for (const row of rows) {
    if (await applyRemote(row)) {
      if (!changed.has(row.store)) changed.set(row.store, new Set());
      changed.get(row.store).add(String(row.id));
    }
  }
}

function advanceCursor(ts) {
  if (!ts) return;
  const current = localStorage.getItem(cursorKey());
  if (!current || ts > current) localStorage.setItem(cursorKey(), ts);
}

/** Fetches everything changed in the cloud since the last pull. */
async function pull() {
  if (!uid || !supabase) return;
  const changed = new Map();
  let cursor = localStorage.getItem(cursorKey()) || '1970-01-01T00:00:00Z';
  for (;;) {
    const { data, error } = await supabase
      .from('user_records')
      .select('store,id,data,deleted,updated_at,server_updated_at')
      .gte('server_updated_at', cursor)
      .order('server_updated_at', { ascending: true })
      .limit(PULL_PAGE);
    if (error) throw error;
    await applyRows(data || [], changed);
    if (data?.length) {
      cursor = data[data.length - 1].server_updated_at;
      advanceCursor(cursor);
    }
    if (!data || data.length < PULL_PAGE) break;
  }
  emitChanges(changed);
}

/** First sync of this account on this device: send everything stored locally. */
async function migrateLocalOnce() {
  if (localStorage.getItem(migratedKey())) return;
  for (const [store, keyField] of Object.entries(SYNCED_STORES)) {
    const all = await dbGetAll(store);
    if (all.length) await enqueue(store, all.map((r) => r[keyField]), false);
  }
  const settingKeys = SYNCED_SETTING_KEYS.filter((k) => {
    try {
      return localStorage.getItem(k) !== null;
    } catch {
      return false;
    }
  });
  if (settingKeys.length) await enqueue(SETTINGS, settingKeys, false);
  localStorage.setItem(migratedKey(), new Date().toISOString());
}

function subscribeRealtime() {
  if (channel || !supabase) return;
  channel = supabase
    .channel(`user_records:${uid}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'user_records', filter: `user_id=eq.${uid}` }, async (payload) => {
      const row = payload.new && payload.new.store ? payload.new : null;
      if (!row) return;
      const changed = new Map();
      await applyRows([row], changed);
      advanceCursor(row.server_updated_at);
      emitChanges(changed);
    })
    .subscribe((state) => {
      // (Re)connected: catch up on anything missed while the socket was down.
      if (state === 'SUBSCRIBED') pull().catch(() => {});
    });
}

function bindListeners() {
  if (listenersBound) return;
  listenersBound = true;
  window.addEventListener('online', () => {
    flush();
    pull().catch(() => {});
  });
  window.addEventListener('offline', () => setStatus({ state: 'offline' }));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      flush();
      pull().catch(() => {});
    }
  });
}

/**
 * Starts syncing for this account. Resolves after the first pull and local
 * migration (or after `timeoutMs`, e.g. when offline) so the app opens with the
 * account's data; syncing continues in the background either way.
 */
export async function startSync(userId, { timeoutMs = 8000 } = {}) {
  if (!supabase || !userId || __ARA_E2E__) return;
  uid = userId;
  setWriteHook((store, keys, deleted) => {
    enqueue(store, keys, deleted).catch((err) => console.warn('[sync] gagal mengantre:', err));
  });
  bindListeners();

  const initial = (async () => {
    try {
      setStatus({ state: 'saving' });
      await pull();
    } catch (err) {
      console.warn('[sync] tarik data awal gagal:', err?.message || err);
    }
    await migrateLocalOnce();
    subscribeRealtime();
    await flush();
  })();

  await Promise.race([initial.catch(() => {}), new Promise((resolve) => setTimeout(resolve, timeoutMs))]);
}

/** Downloads a photo kept in the cloud but not yet on this device. */
export async function downloadImage(id) {
  if (!uid || !supabase) return null;
  const { data, error } = await supabase.storage.from(IMAGE_BUCKET).download(imagePath(id));
  if (error || !data) return null;
  const meta = (await dbGet(STORES.IMAGES, id)) || { id };
  const record = { ...meta, blob: data };
  await dbPutLocal(STORES.IMAGES, record);
  return record;
}
