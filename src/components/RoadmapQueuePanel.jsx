import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { ChevronDown, ChevronUp, FolderOpen, Loader2, Map as MapIcon, X, Check, WifiOff } from 'lucide-react';
import RoadmapJobList from './RoadmapJobList';
import { JOB_STATUS } from '../services/roadmapQueue';

/** Floating bottom-right card showing the roadmap queue while the chained-form modal is closed. */
export default function RoadmapQueuePanel({ jobs, online, folders, librarySummaries, onOpenRoadmap, onOpenFolder, onRetryJob, onRemoveJob, onClear }) {
  const [minimized, setMinimized] = useState(false);
  const ordered = useMemo(() => [...jobs].sort((a, b) => String(a.submittedAt).localeCompare(String(b.submittedAt))), [jobs]);
  const running = ordered.find((j) => j.status === JOB_STATUS.RUNNING);
  const done = ordered.filter((j) => j.status === JOB_STATUS.DONE).length;
  const failed = ordered.filter((j) => j.status === JOB_STATUS.FAILED).length;
  const settled = ordered.length > 0 && done + failed === ordered.length;
  const celebratedRef = useRef(false);

  // Folder of the most recent finished roadmap (for "Buka folder").
  const folderId = useMemo(() => {
    const last = [...ordered].reverse().find((j) => j.status === JOB_STATUS.DONE && j.roadmapId);
    const summary = last && librarySummaries.find((s) => s.id === last.roadmapId);
    return summary?.folderId && folders.some((f) => f.id === summary.folderId) ? summary.folderId : null;
  }, [ordered, librarySummaries, folders]);

  useEffect(() => {
    if (settled && done > 0 && !celebratedRef.current) {
      celebratedRef.current = true;
      confetti({ particleCount: 60, spread: 70, origin: { x: 0.85, y: 0.85 } });
    }
    if (!settled) celebratedRef.current = false;
  }, [settled, done]);

  if (!ordered.length) return null;

  const pct = Math.round((done / ordered.length) * 100);
  const title = settled
    ? `${done} roadmap selesai${failed ? `, ${failed} gagal` : ''}`
    : `Membuat roadmap ${Math.min(done + 1, ordered.length)}/${ordered.length}`;

  return (
    <div className="fixed bottom-[calc(80px+env(safe-area-inset-bottom))] md:bottom-3 right-3 left-3 sm:left-auto sm:w-[360px] z-40 rounded-2xl bg-paper-50 border-2 border-ink-900 shadow-pop overflow-hidden sm-enter">
      <div className="flex items-center gap-2.5 px-3 py-2.5">
        <span className="w-8 h-8 shrink-0 rounded-xl bg-marigold-300 border-2 border-ink-900 flex items-center justify-center">
          {settled ? <Check className="w-4 h-4" /> : online ? <Loader2 className="w-4 h-4 animate-spin" /> : <WifiOff className="w-4 h-4" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-extrabold text-ink-900 truncate">{title}</p>
          <p className="text-[10px] font-bold text-ink-500 truncate">
            {!online ? 'Offline. Lanjut otomatis saat internet kembali.' : running ? `Sekarang: ${running.goalText}` : settled ? 'Semua form yang dikirim sudah diproses.' : 'Menunggu giliran...'}
          </p>
        </div>
        <button type="button" onClick={() => setMinimized((m) => !m)} className="p-1 rounded-lg hover:bg-paper-200 text-ink-600" aria-label={minimized ? 'Buka' : 'Kecilkan'}>
          {minimized ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
        {settled && (
          <button type="button" onClick={() => onClear()} className="p-1 rounded-lg hover:bg-paper-200 text-ink-600" aria-label="Tutup">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      <div className="h-1 bg-paper-200">
        <div className="h-full bg-leaf-500 transition-all" style={{ width: `${pct}%` }} />
      </div>
      {!minimized && (
        <div className="max-h-[40vh] overflow-y-auto p-2.5 space-y-2">
          <RoadmapJobList jobs={ordered} allJobs={ordered} online={online} onOpenRoadmap={onOpenRoadmap} onRetryJob={onRetryJob} onRemoveJob={onRemoveJob} dense />
          {settled && (
            <div className="flex gap-2 pt-1">
              {folderId && (
                <button
                  type="button"
                  onClick={() => onOpenFolder(folderId)}
                  className="sm-press-soft inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white text-[11px] font-extrabold text-ink-800"
                >
                  <FolderOpen className="w-3.5 h-3.5" /> Buka folder
                </button>
              )}
              <button type="button" onClick={() => onClear()} className="ml-auto sm-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-pine-900 text-white text-[11px] font-extrabold">
                <MapIcon className="w-3.5 h-3.5" /> Selesai
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
