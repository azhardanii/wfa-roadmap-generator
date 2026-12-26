import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { X, Map as MapIcon, Layers, Clock, StickyNote, ArrowRight, SkipForward, FolderOpen, Check, Sparkles, WifiOff } from 'lucide-react';
import TimeframePicker from './TimeframePicker';
import RoadmapJobList from './RoadmapJobList';
import { makeId } from '../services/db';
import { buildGoalContext, listRoadmapCandidates } from '../services/visionRoadmap';
import { cleanTimeframe, resolveTimeframe, todayYMD } from '../services/timeframe';
import { JOB_STATUS, batchJobs, isActiveJob } from '../services/roadmapQueue';
import EnergyCost from './EnergyCost';
import AutoHabitToggle from './AutoHabitToggle';

const MODE_OPTIONS = [
  { id: 'roadmap', label: 'Roadmap saja', hint: 'Langkah demi langkah menuju impian ini.' },
  { id: 'roadmap_habit', label: 'Roadmap + habit', hint: 'Roadmap, lalu task yang berulang dijadikan habit harian.' },
  { id: 'habit', label: 'Habit saja', hint: 'Tanpa roadmap. AI membuat 1 sampai 4 habit secukupnya untuk mewujudkan impian ini. Energy dihitung per habit yang jadi.' }
];

const DETAIL_OPTIONS = [
  { id: 'ringkas', label: 'Ringkas' },
  { id: 'standar', label: 'Standar' },
  { id: 'mendalam', label: 'Mendalam' }
];

/** Default range: until the end of the board's year (or 3 months when that year is already past). */
function defaultTimeframe(board) {
  const today = todayYMD();
  const year = Number(board?.year) || Number(today.slice(0, 4));
  if (year < Number(today.slice(0, 4))) return resolveTimeframe('3m');
  if (String(year) === today.slice(0, 4)) return resolveTimeframe('year');
  return resolveTimeframe('custom', { start: today, end: `${year}-12-31` });
}

/**
 * Chained forms: pick goals, then one short form per goal. Each submit enqueues a job right away,
 * the next form shows while earlier roadmaps are generated one by one (status list on top).
 * Unsubmitted forms are never generated.
 */
export default function VisionRoadmapFlow({
  board: liveBoard,
  initialGoalIds = null,
  librarySummaries,
  jobs,
  online,
  onSubmitJob,
  onRetryJob,
  onOpenRoadmap,
  onOpenFolder,
  onClose
}) {
  const snapshotRef = useRef(liveBoard);
  if (liveBoard) snapshotRef.current = liveBoard;
  const board = liveBoard || snapshotRef.current;

  const [batchId] = useState(() => makeId('batch'));
  const existingIds = useMemo(() => new Set(librarySummaries.map((s) => s.id)), [librarySummaries]);
  const candidates = useMemo(() => (board ? listRoadmapCandidates(board, existingIds) : []), [board, existingIds]);
  const busyGoalIds = useMemo(
    () => new Set(jobs.filter((j) => isActiveJob(j) && j.boardId === board?.id).map((j) => j.goalId)),
    [jobs, board?.id]
  );

  const startWithForms = Array.isArray(initialGoalIds) && initialGoalIds.length > 0;
  const [phase, setPhase] = useState(startWithForms ? 'form' : 'pick');
  const [selected, setSelected] = useState(() => new Set(candidates.filter((c) => c.missing && !busyGoalIds.has(c.id)).map((c) => c.id)));
  const [order, setOrder] = useState(startWithForms ? initialGoalIds : []);
  const [cursor, setCursor] = useState(0);

  const [goalText, setGoalText] = useState('');
  const [note, setNote] = useState('');
  const [detailLevel, setDetailLevel] = useState('standar');
  const [mode, setMode] = useState('roadmap');
  const [autoHabits, setAutoHabits] = useState(true);
  const [timeframe, setTimeframe] = useState(() => defaultTimeframe(board));
  const [formError, setFormError] = useState('');
  const noteRef = useRef(null);
  const celebratedRef = useRef(false);

  const currentGoal = phase === 'form' ? candidates.find((c) => c.id === order[cursor]) || null : null;
  const myJobs = batchJobs(jobs, batchId);
  const allSettled = myJobs.length > 0 && myJobs.every((j) => j.status === JOB_STATUS.DONE || j.status === JOB_STATUS.FAILED);
  const doneCount = myJobs.filter((j) => j.status === JOB_STATUS.DONE).length;
  const folderId = board?.roadmapFolderId || null;

  // Load the goal text when moving to the next form (note resets, depth + timeframe carry over).
  useEffect(() => {
    if (phase !== 'form') return;
    if (!currentGoal && order[cursor]) {
      // Goal vanished (deleted while the flow was open): skip it.
      setCursor((c) => c + 1);
      return;
    }
    setGoalText(currentGoal?.text || '');
    setNote('');
    setFormError('');
    requestAnimationFrame(() => noteRef.current?.focus());
  }, [phase, cursor]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (phase === 'form' && cursor >= order.length) setPhase('status');
  }, [phase, cursor, order.length]);

  useEffect(() => {
    if (phase === 'status' && allSettled && doneCount > 0 && !celebratedRef.current) {
      celebratedRef.current = true;
      confetti({ particleCount: 90, spread: 80, origin: { y: 0.55 } });
    }
  }, [phase, allSettled, doneCount]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const startForms = () => {
    const ids = candidates.filter((c) => selected.has(c.id)).map((c) => c.id);
    if (!ids.length) return;
    setOrder(ids);
    setCursor(0);
    setPhase('form');
  };

  const submit = (e) => {
    e?.preventDefault();
    if (!currentGoal || !board) return;
    if (!goalText.trim()) {
      setFormError('Judul goal tidak boleh kosong.');
      return;
    }
    if (timeframe?.error) {
      setFormError(timeframe.error);
      return;
    }
    onSubmitJob({
      batchId,
      boardId: board.id,
      goalId: currentGoal.id,
      areaKey: currentGoal.areaKey,
      areaEmoji: currentGoal.areaEmoji || '',
      goalText: goalText.trim(),
      note,
      detailLevel,
      mode,
      autoHabits: mode === 'roadmap_habit' && autoHabits,
      timeframe: cleanTimeframe(timeframe),
      context: buildGoalContext(board, { ...currentGoal, text: goalText.trim() })
    });
    setCursor((c) => c + 1);
  };

  const skip = () => setCursor((c) => c + 1);

  const toggle = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const groups = useMemo(() => {
    const map = new Map();
    candidates.forEach((c) => {
      if (!map.has(c.areaKey)) map.set(c.areaKey, []);
      map.get(c.areaKey).push(c);
    });
    return [...map.entries()];
  }, [candidates]);

  const remainingForms = phase === 'form' ? order.length - cursor : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-ink-900/65 backdrop-blur-sm animate-fadeIn">
      <div className="relative bg-paper-50 w-full sm:max-w-xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl border-2 border-ink-900 shadow-pop overflow-hidden">
        {/* Header */}
        <div className="flex items-start gap-3 px-4 sm:px-5 pt-4 pb-3 border-b-2 border-ink-900/10">
          <span className="w-10 h-10 shrink-0 rounded-2xl bg-marigold-300 border-2 border-ink-900 flex items-center justify-center shadow-edge-sm">
            <MapIcon className="w-5 h-5 text-ink-900" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-ink-500 truncate">Roadmap dari {board?.title || 'Vision Board'}</p>
            <h2 className="font-display text-lg font-extrabold text-ink-900 leading-tight">
              {phase === 'pick'
                ? 'Pilih goal yang mau dibuatkan roadmap'
                : phase === 'form'
                ? `Roadmap ${cursor + 1} dari ${order.length}`
                : allSettled
                ? `${doneCount} roadmap siap`
                : 'Sedang membuat roadmap'}
            </h2>
          </div>
          <button type="button" onClick={() => onClose(null)} className="p-1.5 rounded-xl hover:bg-paper-200 text-ink-600" aria-label="Tutup">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          {!online && (
            <p className="flex items-center gap-2 px-3 py-2 rounded-xl bg-coral-100 border-2 border-coral-400 text-[11px] font-bold text-ink-900">
              <WifiOff className="w-4 h-4 text-coral-600 shrink-0" /> Kamu sedang offline. Form tetap bisa dikirim, roadmap dibuat begitu internet kembali.
            </p>
          )}

          {/* Realtime status of this batch */}
          {myJobs.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-ink-500">Status antrian</p>
              <RoadmapJobList jobs={myJobs} allJobs={jobs} online={online} onOpenRoadmap={onOpenRoadmap} onRetryJob={onRetryJob} dense />
            </div>
          )}

          {/* Pick goals */}
          {phase === 'pick' && (
            <div className="space-y-3">
              {candidates.length === 0 ? (
                <p className="text-sm font-semibold text-ink-600 py-6 text-center">Belum ada goal di vision board ini.</p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelected(new Set(candidates.filter((c) => c.missing && !busyGoalIds.has(c.id)).map((c) => c.id)))}
                      className="sm-press-soft px-3 py-1.5 rounded-full bg-white text-[11px] font-extrabold text-ink-800"
                    >
                      Yang belum punya roadmap
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelected(new Set(candidates.filter((c) => !busyGoalIds.has(c.id)).map((c) => c.id)))}
                      className="sm-press-soft px-3 py-1.5 rounded-full bg-white text-[11px] font-extrabold text-ink-800"
                    >
                      Pilih semua
                    </button>
                    <button type="button" onClick={() => setSelected(new Set())} className="sm-press-soft px-3 py-1.5 rounded-full bg-white text-[11px] font-extrabold text-ink-500">
                      Kosongkan
                    </button>
                  </div>
                  {groups.map(([areaKey, goals]) => (
                    <div key={areaKey} className="space-y-1.5">
                      <p className="text-[11px] font-extrabold text-ink-700">
                        {goals[0].areaEmoji} {goals[0].areaLabel}
                      </p>
                      {goals.map((g) => {
                        const busy = busyGoalIds.has(g.id);
                        const on = selected.has(g.id);
                        return (
                          <label
                            key={g.id}
                            className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border-2 cursor-pointer transition-colors ${
                              busy ? 'opacity-50 cursor-not-allowed border-ink-900/10 bg-paper-100' : on ? 'border-ink-900 bg-white shadow-edge-sm' : 'border-ink-900/15 bg-white/70 hover:border-ink-900/40'
                            }`}
                          >
                            <input type="checkbox" className="w-4 h-4 accent-[#126646]" checked={on} disabled={busy} onChange={() => toggle(g.id)} />
                            <span className="flex-1 min-w-0 text-xs font-bold text-ink-900">{g.text}</span>
                            {busy ? (
                              <span className="text-[10px] font-extrabold text-ink-500">di antrian</span>
                            ) : !g.missing ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-leaf-700">
                                <Check className="w-3 h-3" /> sudah ada
                              </span>
                            ) : null}
                          </label>
                        );
                      })}
                    </div>
                  ))}
                  <p className="text-[11px] font-semibold text-ink-500">
                    Kamu akan mengisi form singkat untuk tiap goal. Roadmap dibuat satu per satu begitu form dikirim, jadi tidak perlu menunggu.
                  </p>
                </>
              )}
            </div>
          )}

          {/* One form per goal */}
          {phase === 'form' && currentGoal && (
            <form onSubmit={submit} className="space-y-3.5 sm-enter" key={currentGoal.id}>
              <div className="h-1.5 rounded-full bg-paper-200 overflow-hidden">
                <div className="h-full bg-leaf-500 transition-all" style={{ width: `${(cursor / order.length) * 100}%` }} />
              </div>
              <div>
                <label className="text-[11px] font-extrabold text-ink-500 flex items-center gap-1.5 mb-1.5">
                  <span>{currentGoal.areaEmoji}</span> {currentGoal.areaLabel} · Goal
                </label>
                <input
                  value={goalText}
                  maxLength={400}
                  onChange={(e) => setGoalText(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border-2 border-ink-900/20 focus:border-ink-900 text-sm font-bold text-ink-900 outline-none"
                />
              </div>
              <div>
                <label className="text-[11px] font-extrabold text-ink-500 flex items-center gap-1.5 mb-1.5">
                  <StickyNote className="w-3 h-3" /> Catatan <span className="font-semibold normal-case">(opsional)</span>
                </label>
                <textarea
                  ref={noteRef}
                  rows={3}
                  value={note}
                  maxLength={600}
                  onChange={(e) => setNote(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(e);
                  }}
                  placeholder="Kondisi sekarang, kendala, waktu luang, budget, target spesifik... Makin jelas, makin pas roadmap-nya."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border-2 border-ink-900/20 focus:border-ink-900 text-sm font-semibold text-ink-900 placeholder:text-ink-400 placeholder:font-normal outline-none resize-none"
                />
              </div>
              <fieldset>
                <legend className="text-[11px] font-extrabold text-ink-700 mb-1.5">Yang dibuat</legend>
                <div className="grid grid-cols-3 gap-1.5">
                  {MODE_OPTIONS.map((opt) => (
                    <button
                      type="button"
                      key={opt.id}
                      aria-pressed={mode === opt.id}
                      onClick={() => setMode(opt.id)}
                      className={`py-2 px-1 rounded-xl text-xs leading-tight ${mode === opt.id ? 'sm-press bg-ink-900 text-white font-extrabold' : 'sm-press-soft bg-white text-ink-800 font-semibold'}`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-[11px] font-semibold text-ink-700">{MODE_OPTIONS.find((o) => o.id === mode)?.hint}</p>
              </fieldset>
              {mode === 'roadmap_habit' && <AutoHabitToggle checked={autoHabits} onChange={setAutoHabits} id="flow-auto-habit" />}
              {mode !== 'habit' && (
              <div>
                <label className="text-[11px] font-extrabold text-ink-500 flex items-center gap-1.5 mb-1.5">
                  <Layers className="w-3 h-3" /> Kedalaman
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {DETAIL_OPTIONS.map((opt) => (
                    <button
                      type="button"
                      key={opt.id}
                      onClick={() => setDetailLevel(opt.id)}
                      className={`py-2 rounded-xl text-xs ${detailLevel === opt.id ? 'sm-press bg-leaf-700 text-white font-extrabold' : 'sm-press-soft bg-white text-ink-700 font-semibold'}`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              )}
              <div>
                <label className="text-[11px] font-extrabold text-ink-500 flex items-center gap-1.5 mb-1.5">
                  <Clock className="w-3 h-3" /> {mode === 'habit' ? 'Periode habit' : 'Jangka waktu'}
                </label>
                <TimeframePicker value={timeframe} onChange={setTimeframe} compact />
              </div>
              {cursor > 0 && (
                <p className="text-[10px] font-semibold text-ink-500">Kedalaman dan jangka waktu mengikuti form sebelumnya. Ubah kalau perlu.</p>
              )}
              {formError && <p className="text-xs font-bold text-coral-600">{formError}</p>}
            </form>
          )}

          {/* Status only */}
          {phase === 'status' && myJobs.length === 0 && (
            <p className="text-sm font-semibold text-ink-600 py-6 text-center">Tidak ada form yang dikirim.</p>
          )}
          {phase === 'status' && allSettled && doneCount > 0 && (
            <div className="rounded-2xl bg-leaf-100 border-2 border-ink-900 p-3.5 flex items-center gap-3 sm-live-pop">
              <Sparkles className="w-5 h-5 text-leaf-700 shrink-0" />
              <p className="flex-1 text-xs font-extrabold text-ink-900">
                {doneCount} hasil siap. Semuanya tersimpan bersama vision board di folder 🎯 {board?.title}.
              </p>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="px-4 sm:px-5 py-3 border-t-2 border-ink-900/10 bg-paper-100/70 flex flex-wrap items-center gap-2">
          {phase === 'pick' && (
            <>
              <span className="text-[11px] font-bold text-ink-500">{selected.size} dipilih</span>
              <button
                type="button"
                onClick={startForms}
                disabled={!selected.size}
                className="ml-auto sm-press inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-marigold-300 hover:bg-marigold-200 text-xs font-extrabold text-ink-900 disabled:opacity-40"
              >
                Mulai isi form ({selected.size}) <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          {phase === 'form' && (
            <>
              <span className="text-[10px] font-semibold text-ink-500 hidden sm:inline">
                {remainingForms > 1 ? `Tutup sekarang = ${remainingForms - 1} form berikutnya tidak dibuat` : 'Ctrl+Enter untuk kirim'}
              </span>
              <button type="button" onClick={skip} className="ml-auto sm-press-soft inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-white text-xs font-extrabold text-ink-700">
                <SkipForward className="w-3.5 h-3.5" /> Lewati
              </button>
              <button
                type="button"
                onClick={submit}
                className="sm-press inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-marigold-300 hover:bg-marigold-200 text-xs font-extrabold text-ink-900"
              >
                {cursor + 1 < order.length ? 'Buat & lanjut' : mode === 'habit' ? 'Buat habit' : 'Buat roadmap'}
                <EnergyCost action={mode === 'habit' ? 'habits_from_goal' : 'roadmap'} />
                {mode === 'habit' && <span className="text-[10px] font-extrabold text-ink-800">/habit</span>}
              </button>
            </>
          )}
          {phase === 'status' && (
            <>
              {folderId && doneCount > 0 && (
                <button
                  type="button"
                  onClick={() => onOpenFolder(folderId)}
                  className="sm-press-soft inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white text-xs font-extrabold text-ink-800"
                >
                  <FolderOpen className="w-3.5 h-3.5" /> Buka folder
                </button>
              )}
              <button type="button" onClick={() => onClose(allSettled ? batchId : null)} className="ml-auto sm-press inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-pine-900 text-white text-xs font-extrabold">
                {allSettled || myJobs.length === 0 ? 'Tutup' : 'Tutup, proses tetap jalan'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
