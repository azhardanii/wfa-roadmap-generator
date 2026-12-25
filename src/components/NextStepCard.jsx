import React, { useMemo, useState } from 'react';
import { Check, Loader2, ArrowRight } from 'lucide-react';
import { eventsOnDay } from '../services/timeframe';
import { isRoadmapItem } from '../services/itemTypes';

const NEAR = 3;
const isStepDone = (s) => (s.tasks || []).length > 0 && s.tasks.every((t) => t.completed);

function pickNext(roadmaps, events, today, preferId) {
  const due = events
    .filter((e) => !e.completed && (e.overdue || eventsOnDay([e], today).length))
    .sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.end.localeCompare(b.end));
  if (due.length) {
    const e = due[0];
    return { roadmapId: e.roadmapId, roadmapTitle: e.roadmapTitle, stepId: e.stepId, stepIdx: e.stepIdx, stepTitle: e.stepTitle, taskId: e.taskId, text: e.text, overdue: e.overdue, dueToday: !e.overdue };
  }
  const open = roadmaps.filter((r) => (r.steps || []).some((s) => (s.tasks || []).some((t) => !t.completed)));
  if (!open.length) return null;
  const r = open.find((x) => x.id === preferId) || [...open].sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0];
  const stepIdx = r.steps.findIndex((s) => (s.tasks || []).some((t) => !t.completed));
  const step = r.steps[stepIdx];
  const task = step.tasks.find((t) => !t.completed);
  return { roadmapId: r.id, roadmapTitle: r.title, stepId: step.id, stepIdx, stepTitle: step.title, taskId: task.id, text: task.text, overdue: false, dueToday: false };
}

function pickNearFinish(roadmaps) {
  let best = null;
  roadmaps.forEach((r) => {
    const steps = r.steps || [];
    const all = steps.flatMap((s) => s.tasks || []);
    const leftAll = all.filter((t) => !t.completed).length;
    if (!all.length || !leftAll) return;
    const idx = steps.findIndex((s) => !isStepDone(s) && (s.tasks || []).length);
    if (idx < 0) return;
    const step = steps[idx];
    const done = step.tasks.filter((t) => t.completed).length;
    const left = step.tasks.length - done;
    const finishesRoadmap = leftAll === left;
    if (left > NEAR) return;
    const cand = { roadmapId: r.id, roadmapTitle: r.title, stepIdx: idx, stepTitle: step.title, left, done, total: step.tasks.length, finishesRoadmap };
    if (!best || left < best.left || (left === best.left && finishesRoadmap && !best.finishesRoadmap)) best = cand;
  });
  return best;
}

export default function NextStepCard({ items, events, today, preferRoadmapId, onToggleTask, onOpenItem }) {
  const [busy, setBusy] = useState(false);
  const roadmaps = useMemo(() => items.filter((i) => isRoadmapItem(i) && !i.isLegacyStub), [items]);
  const next = useMemo(() => pickNext(roadmaps, events, today, preferRoadmapId), [roadmaps, events, today, preferRoadmapId]);
  const near = useMemo(() => pickNearFinish(roadmaps), [roadmaps]);

  if (!next && !near) return null;

  const complete = async () => {
    if (!next || busy) return;
    setBusy(true);
    try {
      await onToggleTask(next.roadmapId, next.stepId, next.taskId);
    } finally {
      setBusy(false);
    }
  };

  const nearText = near
    ? near.finishesRoadmap
      ? `${near.left} tugas lagi, roadmap "${near.roadmapTitle}" selesai.`
      : `${near.left} tugas lagi, fase ${near.stepIdx + 1} di roadmap "${near.roadmapTitle}" selesai.`
    : '';

  return (
    <section className="sm-enter rounded-[28px] bg-paper-50 border-2 border-ink-900 shadow-edge-sm overflow-hidden" aria-labelledby="next-step-title">
      {next && (
        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 id="next-step-title" className="text-xs font-extrabold text-leaf-700">
              {next.overdue ? 'Satu tugas yang tertunda' : next.dueToday ? 'Tugasmu hari ini' : 'Tugas berikutnya'}
            </h2>
            <button type="button" onClick={() => onOpenItem(next.roadmapId)} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-extrabold text-ink-600 hover:bg-paper-200 hover:text-ink-900">
              Buka roadmap <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>
          <div className="mt-2 flex items-start gap-3">
            <button
              key={next.taskId}
              type="button"
              onClick={complete}
              disabled={busy}
              className="sm-press-soft mt-0.5 w-11 h-11 shrink-0 rounded-2xl border-2 border-ink-900 bg-white hover:bg-leaf-100 flex items-center justify-center disabled:cursor-wait"
              aria-label={`Tandai selesai: ${next.text}`}
            >
              {busy ? <Loader2 className="w-5 h-5 animate-spin text-ink-600" aria-hidden="true" /> : <Check className="w-5 h-5 text-ink-300" aria-hidden="true" />}
            </button>
            <div className="min-w-0 flex-1">
              <p key={next.taskId} className="sm-live-fade font-display text-lg sm:text-xl font-extrabold text-ink-900 leading-snug break-words">
                {next.text}
              </p>
              <p className="text-[11px] font-semibold text-ink-500 mt-1 truncate">
                Fase {next.stepIdx + 1}: {next.stepTitle} · {next.roadmapTitle}
              </p>
            </div>
          </div>
        </div>
      )}
      {near && (
        <div className={`flex items-center gap-3 px-4 sm:px-5 py-3 bg-marigold-100/70 ${next ? 'border-t-2 border-dashed border-ink-900/15' : ''}`}>
          <span className="text-xl shrink-0" aria-hidden="true">
            🏁
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs sm:text-[13px] font-extrabold text-ink-900 leading-snug">{nearText}</p>
            <div className="mt-1.5 flex items-center gap-2">
              <div className="flex-1 h-2 rounded-full bg-white border border-ink-900/15 overflow-hidden" aria-hidden="true">
                <div className="h-full rounded-full bg-leaf-500" style={{ width: `${Math.round((near.done / near.total) * 100)}%` }} />
              </div>
              <span className="text-[10px] font-extrabold text-ink-600 tabular-nums">
                {near.done}/{near.total}
              </span>
            </div>
          </div>
          {near.roadmapId !== next?.roadmapId && (
            <button type="button" onClick={() => onOpenItem(near.roadmapId)} className="shrink-0 rounded-full bg-white px-3 py-2 text-[11px] font-extrabold text-ink-800 hover:bg-paper-200">
              Lihat
            </button>
          )}
        </div>
      )}
    </section>
  );
}
