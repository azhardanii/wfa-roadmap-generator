import { apiRequest } from './apiRequest';
import { dbGetAll, STORES } from './db';
import { CLOUD_FLUSHED_EVENT } from './cloudSync';
import { desiredEvents, calendarFingerprint } from '../shared/gcalEvents.js';

export const GCAL_STATUS_EVENT = 'ara:gcal-status';
const DEBOUNCE_MS = 3000;
const QUEUED_RETRY_MS = 11000;

let status = null;
let userKey = '';
let timer = null;
let running = false;
let again = false;

const fpKey = () => `ara_gcal_fp:${userKey}`;

function publish(next) {
  status = next;
  window.dispatchEvent(new CustomEvent(GCAL_STATUS_EVENT, { detail: next }));
}

export const currentGcalStatus = () => status;

export async function loadGcalStatus() {
  const next = await apiRequest('/api/gcal');
  publish(next);
  return next;
}

export async function connectGcal() {
  const { url } = await apiRequest('/api/gcal/connect', { method: 'POST' });
  window.location.assign(url);
}

export async function disconnectGcal({ deleteCalendar = false } = {}) {
  const res = await apiRequest('/api/gcal', { method: 'DELETE', body: { deleteCalendar } });
  localStorage.removeItem(fpKey());
  publish({ ...(status || {}), connected: false, status: null, email: '', lastSyncAt: null, lastError: '', eventsCount: 0 });
  return res;
}

async function fingerprint() {
  const items = await dbGetAll(STORES.ITEMS);
  return calendarFingerprint(desiredEvents(items, { appUrl: window.location.origin }));
}

function schedule(ms) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    syncGcalNow().catch(() => {});
  }, ms);
}

export async function syncGcalNow({ force = false } = {}) {
  if (!status?.connected || status.status === 'revoked') return { skipped: true };
  if (running) {
    again = true;
    return { skipped: true };
  }
  running = true;
  try {
    const fp = await fingerprint();
    if (!force && localStorage.getItem(fpKey()) === fp) return { skipped: true };
    const res = await apiRequest('/api/gcal/sync', { method: 'POST' });
    if (res.queued) schedule(QUEUED_RETRY_MS);
    else if (res.ok && !res.pending) localStorage.setItem(fpKey(), fp);
    await loadGcalStatus().catch(() => {});
    return res;
  } finally {
    running = false;
    if (again) {
      again = false;
      schedule(DEBOUNCE_MS);
    }
  }
}

export function startGcalAutoSync(userId) {
  userKey = userId;
  const onFlushed = () => schedule(DEBOUNCE_MS);
  window.addEventListener(CLOUD_FLUSHED_EVENT, onFlushed);
  loadGcalStatus()
    .then((s) => {
      if (s.connected && s.status === 'active') schedule(DEBOUNCE_MS);
    })
    .catch(() => {});
  return () => {
    window.removeEventListener(CLOUD_FLUSHED_EVENT, onFlushed);
    clearTimeout(timer);
  };
}
