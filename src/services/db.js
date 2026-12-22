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
const DB_VERSION = 1;

export const STORES = {
  ITEMS: 'items',
  FOLDERS: 'folders',
  IMAGES: 'images',
  ACTIVITY: 'activity',
  INSIGHT_CACHE: 'insightCache'
};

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

export function dbPut(storeName, value) {
  return withStore(storeName, 'readwrite', (s) => promisify(s.put(value)));
}

export function dbPutMany(storeName, values) {
  return withStore(storeName, 'readwrite', async (s) => {
    for (const v of values) s.put(v);
  });
}

export function dbDelete(storeName, key) {
  return withStore(storeName, 'readwrite', (s) => promisify(s.delete(key)));
}

export function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
