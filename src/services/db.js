// Minimal promise-based IndexedDB wrapper (no dependencies).
// Stores: items (roadmaps + vision boards), folders, images (photo blobs),
// activity (event log), insightCache (global insight results).

const BASE_DB_NAME = 'jalur'; // kept from before the rename so existing data stays
const DB_OWNER_KEY = 'ara_db_owner';
let DB_NAME = BASE_DB_NAME;

/**
 * Picks this account's local database before anything opens it. The first account
 * that signs in on a browser keeps the existing data; other accounts get their own.
 */
export function selectDatabaseForUser(userId) {
  if (!userId) return;
  let owner = null;
  try {
    owner = localStorage.getItem(DB_OWNER_KEY);
    if (!owner) {
      localStorage.setItem(DB_OWNER_KEY, userId);
      owner = userId;
    }
  } catch {
    owner = userId;
  }
  const next = owner === userId ? BASE_DB_NAME : `${BASE_DB_NAME}_${userId}`;
  if (next !== DB_NAME) {
    DB_NAME = next;
    dbPromise = null;
  }
}

export async function deleteLocalDatabase(userId) {
  const name = DB_NAME;
  if (dbPromise) {
    try {
      (await dbPromise).close();
    } catch {
      return;
    }
    dbPromise = null;
  }
  await new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
  try {
    if (localStorage.getItem(DB_OWNER_KEY) === userId) localStorage.removeItem(DB_OWNER_KEY);
    Object.keys(localStorage)
      .filter((k) => k !== DB_OWNER_KEY && (k.startsWith('jalur_') || k.startsWith('ara_')))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    return;
  }
}
const DB_VERSION = 3;

export const STORES = {
  ITEMS: 'items',
  FOLDERS: 'folders',
  IMAGES: 'images',
  ACTIVITY: 'activity',
  INSIGHT_CACHE: 'insightCache',
  // pending cloud writes (see cloudSync.js); not synced itself
  OUTBOX: 'outbox',
  QUARANTINE: 'quarantine',
  HISTORY: 'history'
};

// Stores whose records are copied to the cloud, with each one's key field.
export const SYNCED_STORES = {
  items: 'id',
  folders: 'id',
  images: 'id',
  activity: 'id',
  insightCache: 'key'
};

let writeHook = null;
/** cloudSync registers here to hear about every local write. */
export function setWriteHook(fn) {
  writeHook = fn;
}
function notifyWrite(storeName, keys, deleted) {
  if (!writeHook || !SYNCED_STORES[storeName]) return;
  try {
    writeHook(storeName, keys, deleted);
  } catch (err) {
    console.warn('[db] write hook gagal:', err);
  }
}
const keyOf = (storeName, value) => value?.[SYNCED_STORES[storeName]];

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Browser ini tidak mendukung IndexedDB.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.ITEMS)) {
        const s = db.createObjectStore(STORES.ITEMS, { keyPath: 'id' });
        s.createIndex('folderId', 'folderId', { unique: false });
        s.createIndex('type', 'type', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.FOLDERS)) {
        const s = db.createObjectStore(STORES.FOLDERS, { keyPath: 'id' });
        s.createIndex('parentId', 'parentId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.IMAGES)) {
        db.createObjectStore(STORES.IMAGES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.ACTIVITY)) {
        const s = db.createObjectStore(STORES.ACTIVITY, { keyPath: 'id' });
        s.createIndex('at', 'at', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.INSIGHT_CACHE)) {
        db.createObjectStore(STORES.INSIGHT_CACHE, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORES.OUTBOX)) {
        db.createObjectStore(STORES.OUTBOX, { keyPath: 'k' });
      }
      if (!db.objectStoreNames.contains(STORES.QUARANTINE)) {
        db.createObjectStore(STORES.QUARANTINE, { keyPath: 'k' });
      }
      if (!db.objectStoreNames.contains(STORES.HISTORY)) {
        const s = db.createObjectStore(STORES.HISTORY, { keyPath: 'k' });
        s.createIndex('itemId', 'itemId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function promisify(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore(storeName, mode, fn) {
  const db = await openDB();
  const tx = db.transaction(storeName, mode);
  const store = tx.objectStore(storeName);
  const result = await fn(store);
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  return result;
}

export function dbGet(storeName, key) {
  return withStore(storeName, 'readonly', (s) => promisify(s.get(key)));
}

export function dbGetAll(storeName) {
  return withStore(storeName, 'readonly', (s) => promisify(s.getAll()));
}

// Local-only writes (used by the sync engine when applying cloud data).
export function dbPutLocal(storeName, value) {
  return withStore(storeName, 'readwrite', (s) => promisify(s.put(value)));
}

export function dbPutManyLocal(storeName, values) {
  return withStore(storeName, 'readwrite', async (s) => {
    for (const v of values) s.put(v);
  });
}

export function dbDeleteLocal(storeName, key) {
  return withStore(storeName, 'readwrite', (s) => promisify(s.delete(key)));
}

// App writes: saved locally first (instant), then queued for the cloud.
export async function dbPut(storeName, value) {
  const result = await dbPutLocal(storeName, value);
  notifyWrite(storeName, [keyOf(storeName, value)], false);
  return result;
}

export async function dbPutMany(storeName, values) {
  await dbPutManyLocal(storeName, values);
  notifyWrite(storeName, values.map((v) => keyOf(storeName, v)), false);
}

export async function dbDelete(storeName, key) {
  const result = await dbDeleteLocal(storeName, key);
  notifyWrite(storeName, [key], true);
  return result;
}

export function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
