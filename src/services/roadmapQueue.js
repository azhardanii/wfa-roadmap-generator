// Persistent roadmap generation queue (localStorage). Only submitted forms become jobs.
// Jobs run one at a time; the next starts the moment the previous one finishes.
import { makeId } from './db';

export const QUEUE_KEY = 'jalur_roadmap_queue';
export const MAX_ATTEMPTS = 2; // first try + 1 automatic retry

export const JOB_STATUS = {
  WAITING: 'menunggu',
  RUNNING: 'proses',
  OFFLINE: 'menunggu koneksi',
  DONE: 'selesai',
  FAILED: 'gagal'
};

export function loadQueue(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(QUEUE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((j) => j && j.id && j.goalText) : [];
  } catch {
    return [];
  }
}

export function saveQueue(jobs, storage = globalThis.localStorage) {
  try {
    if (!jobs.length) storage?.removeItem(QUEUE_KEY);
    else storage?.setItem(QUEUE_KEY, JSON.stringify(jobs));
  } catch (e) {
    console.warn('Gagal menyimpan antrian roadmap:', e);
  }
}

/** After a reload a job that was "proses" never finished: put it back in line (keeps its order). */
export function recoverJobs(jobs) {
  return jobs.map((j) => (j.status === JOB_STATUS.RUNNING || j.status === JOB_STATUS.OFFLINE ? { ...j, status: JOB_STATUS.WAITING } : j));
}

export function createJob(input) {
  return {
    id: makeId('job'),
    batchId: input.batchId || makeId('batch'),
    boardId: input.boardId || null,
    goalId: input.goalId || null,
    areaKey: input.areaKey || null,
    areaEmoji: input.areaEmoji || '',
    goalText: String(input.goalText || '').trim(),
    note: String(input.note || '').trim(),
    detailLevel: input.detailLevel || 'standar',
    mode: ['roadmap', 'roadmap_habit', 'habit'].includes(input.mode) ? input.mode : 'roadmap',
    autoHabits: Boolean(input.autoHabits),
    timeframe: input.timeframe || null,
    context: input.context || '',
    status: JOB_STATUS.WAITING,
    attempts: 0,
    roadmapId: null,
    roadmapTitle: '',
    error: '',
    submittedAt: new Date().toISOString()
  };
}

/** Oldest waiting job (FIFO by submit time). */
export function nextRunnable(jobs) {
  return (
    jobs
      .filter((j) => j.status === JOB_STATUS.WAITING)
      .sort((a, b) => String(a.submittedAt).localeCompare(String(b.submittedAt)))[0] || null
  );
}

export function isNetworkError(err) {
  if (!err) return false;
  if (err.name === 'TypeError') return true; // fetch() rejects with TypeError when offline / unreachable
  return /failed to fetch|networkerror|network request failed|load failed/i.test(String(err.message || ''));
}

/** Decide the job's next state after an error. */
export function statusAfterError(job, err, online = true) {
  if (isNetworkError(err) && !online) {
    return { ...job, status: JOB_STATUS.OFFLINE, error: 'Koneksi terputus. Lanjut otomatis saat online.' };
  }
  const attempts = (job.attempts || 0) + 1;
  if (attempts < MAX_ATTEMPTS) return { ...job, attempts, status: JOB_STATUS.WAITING, error: '' };
  return { ...job, attempts, status: JOB_STATUS.FAILED, error: err?.message || 'Gagal membuat roadmap.' };
}

/** Jobs in the same batch, in submit order, with their position number. */
export function batchJobs(jobs, batchId) {
  return jobs
    .filter((j) => j.batchId === batchId)
    .sort((a, b) => String(a.submittedAt).localeCompare(String(b.submittedAt)));
}

/** Position in the waiting line (1 = next), or 0 when not waiting. */
export function queuePosition(jobs, jobId) {
  const waiting = jobs
    .filter((j) => j.status === JOB_STATUS.WAITING || j.status === JOB_STATUS.OFFLINE)
    .sort((a, b) => String(a.submittedAt).localeCompare(String(b.submittedAt)));
  const idx = waiting.findIndex((j) => j.id === jobId);
  return idx === -1 ? 0 : idx + 1;
}

export const isActiveJob = (j) => j.status !== JOB_STATUS.DONE && j.status !== JOB_STATUS.FAILED;
