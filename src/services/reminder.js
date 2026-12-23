import { addDays, buildCalendarEvents, eventsOnDay, todayYMD } from './timeframe';

const DB = 'ara_sw';
const STORE = 'kv';

function openKv() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function putKv(key, value) {
  const db = await openKv();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export function summarizeDays(items, today = todayYMD(), span = 8) {
  const { events } = buildCalendarEvents(items, today);
  const overdue = events.filter((e) => e.overdue && !e.completed).length;
  const days = {};
  for (let i = 0; i < span; i += 1) {
    const ymd = addDays(today, i);
    const open = eventsOnDay(events, ymd).filter((e) => !e.completed);
    days[ymd] = { count: open.length, first: open[0]?.text?.slice(0, 120) || '', overdue: i === 0 ? overdue : 0 };
  }
  return { generatedAt: new Date().toISOString(), days };
}

export async function writeReminderSummary(items) {
  if (typeof indexedDB === 'undefined') return;
  try {
    await putKv('reminder', summarizeDays(items));
  } catch (err) {
    console.warn('[reminder] ringkasan gagal disimpan:', err?.message || err);
  }
}

export async function clearReminderSummary() {
  if (typeof indexedDB === 'undefined') return;
  await putKv('reminder', null).catch(() => {});
}
