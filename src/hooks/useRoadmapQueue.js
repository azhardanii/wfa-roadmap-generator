import { useCallback, useEffect, useRef, useState } from 'react';
import {
  JOB_STATUS,
  createJob,
  loadQueue,
  nextRunnable,
  recoverJobs,
  saveQueue,
  statusAfterError
} from '../services/roadmapQueue';

/**
 * Persistent, strictly sequential roadmap queue.
 * `execute(job)` must generate + save the roadmap and return { roadmapId, roadmapTitle }.
 * The next job starts as soon as the previous one settles (no timer).
 */
export function useRoadmapQueue(execute, enabled = true) {
  const jobsRef = useRef(null);
  if (jobsRef.current === null) {
    jobsRef.current = recoverJobs(loadQueue());
    saveQueue(jobsRef.current);
  }
  const [jobs, setJobs] = useState(jobsRef.current);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine !== false);
  const runningRef = useRef(false);
  const executeRef = useRef(execute);
  executeRef.current = execute;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  // Single write path: memory + localStorage are updated synchronously, then React state.
  const update = useCallback((fn) => {
    const next = fn(jobsRef.current);
    jobsRef.current = next;
    saveQueue(next);
    setJobs(next);
    return next;
  }, []);

  const patchJob = useCallback(
    (id, patch) => update((list) => list.map((j) => (j.id === id ? (typeof patch === 'function' ? patch(j) : { ...j, ...patch }) : j))),
    [update]
  );

  const pump = useCallback(async () => {
    if (runningRef.current || !enabledRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const job = nextRunnable(jobsRef.current);
    if (!job) return;

    runningRef.current = true;
    patchJob(job.id, { status: JOB_STATUS.RUNNING, error: '', startedAt: new Date().toISOString() });
    try {
      const run = () => executeRef.current({ ...job, status: JOB_STATUS.RUNNING });
      // Serialize across tabs when Web Locks exist; execute() is idempotent per job id.
      const result =
        typeof navigator !== 'undefined' && navigator.locks?.request
          ? await navigator.locks.request('jalur-roadmap-job', run)
          : await run();
      patchJob(job.id, {
        status: JOB_STATUS.DONE,
        roadmapId: result?.roadmapId || null,
        roadmapTitle: result?.roadmapTitle || '',
        error: '',
        finishedAt: new Date().toISOString()
      });
    } catch (err) {
      console.error('Roadmap job error:', err);
      const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
      patchJob(job.id, (j) => statusAfterError(j, err, isOnline));
    } finally {
      runningRef.current = false;
    }
    // Immediately continue with the next job.
    pump();
  }, [patchJob]);

  // Kick the runner whenever the list or connectivity changes.
  useEffect(() => {
    if (online && enabled) pump();
  }, [jobs, online, enabled, pump]);

  useEffect(() => {
    const goOnline = () => {
      setOnline(true);
      update((list) => list.map((j) => (j.status === JOB_STATUS.OFFLINE ? { ...j, status: JOB_STATUS.WAITING, error: '' } : j)));
    };
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, [update]);

  /** Persist a submitted form as a job (synchronously) and start it if idle. */
  const enqueue = useCallback(
    (input) => {
      const job = createJob(input);
      update((list) => [...list, job]);
      return job;
    },
    [update]
  );

  const retry = useCallback((id) => patchJob(id, { status: JOB_STATUS.WAITING, attempts: 0, error: '' }), [patchJob]);

  const remove = useCallback(
    (id) => update((list) => list.filter((j) => j.id !== id || j.status === JOB_STATUS.RUNNING)),
    [update]
  );

  /** Drop finished/failed jobs (optionally only for one batch). */
  const clearSettled = useCallback(
    (batchId = null) =>
      update((list) =>
        list.filter((j) => (batchId && j.batchId !== batchId) || (j.status !== JOB_STATUS.DONE && j.status !== JOB_STATUS.FAILED))
      ),
    [update]
  );

  return { jobs, online, enqueue, retry, remove, clearSettled };
}
