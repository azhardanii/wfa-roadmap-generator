import React, { useEffect, useState } from 'react';
import { Check, Loader2, Clock, WifiOff, AlertTriangle, RotateCcw, ExternalLink, X } from 'lucide-react';
import { JOB_STATUS, queuePosition } from '../services/roadmapQueue';
import { areaByKey } from '../services/visionImageGen';

function useNowTick(active) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

const fmtElapsed = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return s < 60 ? `${s} dtk` : `${Math.floor(s / 60)} mnt ${s % 60} dtk`;
};

/**
 * Realtime status list of queued roadmap jobs (numbered in submit order).
 * Shared by the chained-form modal and the floating queue panel.
 */
export default function RoadmapJobList({ jobs, allJobs, online = true, onOpenRoadmap, onRetryJob, onRemoveJob, dense = false }) {
  const running = jobs.some((j) => j.status === JOB_STATUS.RUNNING);
  const now = useNowTick(running);

  return (
    <ol className={dense ? 'space-y-1' : 'space-y-1.5'}>
      {jobs.map((job, i) => {
        const area = job.areaEmoji ? { emoji: job.areaEmoji } : areaByKey(job.areaKey);
        const pos = queuePosition(allJobs || jobs, job.id);
        let icon;
        let text;
        let tone;
        switch (job.status) {
          case JOB_STATUS.RUNNING:
            icon = <Loader2 className="w-3.5 h-3.5 animate-spin text-ink-900" />;
            text = `sedang dibuat... ${job.startedAt ? fmtElapsed(now - new Date(job.startedAt).getTime()) : ''}`;
            tone = 'bg-marigold-100 border-ink-900';
            break;
          case JOB_STATUS.DONE:
            icon = <Check className="w-3.5 h-3.5 text-white" />;
            text = 'selesai';
            tone = 'bg-leaf-100 border-leaf-500';
            break;
          case JOB_STATUS.FAILED:
            icon = <AlertTriangle className="w-3.5 h-3.5 text-coral-600" />;
            text = job.error ? `gagal: ${job.error}` : 'gagal';
            tone = 'bg-coral-100 border-coral-400';
            break;
          case JOB_STATUS.OFFLINE:
            icon = <WifiOff className="w-3.5 h-3.5 text-ink-600" />;
            text = 'menunggu koneksi internet';
            tone = 'bg-paper-100 border-ink-900/20';
            break;
          default:
            icon = online ? <Clock className="w-3.5 h-3.5 text-ink-500" /> : <WifiOff className="w-3.5 h-3.5 text-ink-600" />;
            text = online ? `mengantri${pos ? ` (urutan ${pos})` : ''}${job.attempts ? ', mencoba ulang' : ''}` : 'menunggu koneksi internet';
            tone = 'bg-white border-ink-900/15';
        }
        return (
          <li key={job.id} className={`flex items-center gap-2 px-2.5 ${dense ? 'py-1.5' : 'py-2'} rounded-xl border-2 ${tone} transition-colors`}>
            <span
              className={`w-6 h-6 shrink-0 rounded-full border-2 border-ink-900 flex items-center justify-center ${
                job.status === JOB_STATUS.DONE ? 'bg-leaf-600' : 'bg-white'
              }`}
            >
              {icon}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-extrabold text-ink-900 truncate">
                {job.mode === 'habit' ? 'Habit' : job.mode === 'roadmap_habit' ? 'Roadmap + habit' : 'Roadmap'} {i + 1} · {area?.emoji} {job.status === JOB_STATUS.DONE && job.roadmapTitle ? job.roadmapTitle : job.goalText}
              </p>
              <p className={`text-[10px] font-bold truncate ${job.status === JOB_STATUS.FAILED ? 'text-coral-600' : 'text-ink-500'}`}>{text}</p>
            </div>
            {job.status === JOB_STATUS.DONE && job.roadmapId && onOpenRoadmap && (
              <button
                type="button"
                onClick={() => onOpenRoadmap(job.roadmapId)}
                className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-ink-900/30 hover:border-ink-900 text-[10px] font-extrabold text-ink-800"
              >
                <ExternalLink className="w-3 h-3" /> Buka
              </button>
            )}
            {job.status === JOB_STATUS.FAILED && (
              <>
                {onRetryJob && (
                  <button
                    type="button"
                    onClick={() => onRetryJob(job.id)}
                    className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-ink-900/30 hover:border-ink-900 text-[10px] font-extrabold text-ink-800"
                  >
                    <RotateCcw className="w-3 h-3" /> Coba lagi
                  </button>
                )}
                {onRemoveJob && (
                  <button type="button" onClick={() => onRemoveJob(job.id)} className="shrink-0 p-1 rounded-md text-ink-400 hover:text-coral-600" aria-label="Hapus dari antrian">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            )}
          </li>
        );
      })}
    </ol>
  );
}
