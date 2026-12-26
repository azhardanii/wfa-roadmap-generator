import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Sparkles,
  Loader2,
  Pencil,
  Image as ImageIcon,
  Download,
  Copy,
  Check,
  Map as MapIcon,
  Plus,
  X,
  History,
  Trophy,
  Compass,
  Loader2 as Spinner,
  ExternalLink,
  Share2,
  ChevronDown,
  ArrowDown,
  Sprout,
  Crop
} from 'lucide-react';
import { PALETTES, areaInfo, boardAreaInfo, buildVisionPrompt, readableAccent, textOn } from '../services/visionImageGen';
import { addGoal, removeGoal, countGoals, updatePhoto } from '../services/visionOps';
import { downloadCanvasAsPng } from '../services/exportImage';
import VisionPhoto from './VisionPhoto';
import FloatingPanel from './FloatingPanel';
import PhotoCropDialog from './PhotoCropDialog';
import { reveal } from '../services/reveal';
import { DndContext, PointerSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core';
import { EditHeader, AreaEditCard, ColumnDropEnd, AddAreaCard, PastCard, PhotosCard, StyleCard } from './VisionBoardEdit';
import { arrangeAreas, moveArea, neighborMove } from '../services/visionLayout';
import VisionInsightPanel, { useApplySmarter } from './VisionInsightPanel';
import { PhotoUploader } from './VisionWizard';
import VisionRoadmapsInsightPanel, { PaceBadge } from './VisionRoadmapsInsightPanel';
import { JOB_STATUS, isActiveJob, queuePosition } from '../services/roadmapQueue';
import { hasLiveRoadmap } from '../services/visionRoadmap';
import EnergyCost from './EnergyCost';
import AiWorking from './AiWorking';

const NOTE_TINTS = ['#FFF1CC', '#E1F4F8', '#FFE3DA', '#DDF5E8', '#F5F3FF'];

const COLUMN_QUERIES = [
  ['(min-width: 1024px)', 3],
  ['(min-width: 640px)', 2]
];

function readColumns() {
  if (typeof window === 'undefined' || !window.matchMedia) return 1;
  const hit = COLUMN_QUERIES.find(([q]) => window.matchMedia(q).matches);
  return hit ? hit[1] : 1;
}

function useColumnCount() {
  const [count, setCount] = useState(readColumns);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const lists = COLUMN_QUERIES.map(([q]) => window.matchMedia(q));
    const onChange = () => setCount(readColumns());
    lists.forEach((m) => m.addEventListener?.('change', onChange));
    return () => lists.forEach((m) => m.removeEventListener?.('change', onChange));
  }, []);
  return count;
}

function RoadmapButton({ summary, job, jobPos, onMake, onOpen }) {
  const base = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-extrabold';
  if (job) {
    const running = job.status === JOB_STATUS.RUNNING;
    return (
      <span className={`${base} border-ink-900/20 bg-marigold-100 text-ink-800`} title="Roadmap sedang dibuat">
        {running ? <Spinner className="w-3 h-3 animate-spin" /> : <MapIcon className="w-3 h-3" />}
        {running ? 'Menyusun...' : job.status === JOB_STATUS.OFFLINE ? 'Offline' : `Antri #${jobPos || 1}`}
      </span>
    );
  }
  if (summary) {
    return (
      <button type="button" onClick={onOpen} title={summary.title} className={`${base} border-ink-900 bg-white text-ink-900 hover:bg-leaf-100`}>
        <ExternalLink className="w-3 h-3" /> Buka roadmap
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onMake}
      title="Buatkan roadmap langkah demi langkah"
      className={`${base} border-ink-900/20 bg-white/80 text-ink-700 hover:border-ink-900`}
    >
      <MapIcon className="w-3 h-3" />
      Roadmap
    </button>
  );
}

function StickyGoal({ goal, idx, palette, onRemove, onMakeRoadmap, onOpenRoadmap, roadmapSummary, job, jobPos, habitCount = 0, onOpenHabit }) {
  const done = goal.status === 'tercapai';
  const rmPct = roadmapSummary?.total ? Math.round((roadmapSummary.completed / roadmapSummary.total) * 100) : 0;
  return (
    <div
      className={`group relative px-3 py-2.5 border-2 border-ink-900/80 shadow-edge-sm transition-transform hover:-translate-y-0.5 hover:rotate-0 ${idx % 2 ? 'rotate-1' : '-rotate-1'}`}
      style={{ background: NOTE_TINTS[idx % NOTE_TINTS.length], borderRadius: '6px 14px 8px 12px' }}
    >
      <span className="absolute -top-2 left-1/2 -translate-x-1/2 w-10 h-3 rounded-sm opacity-70" style={{ background: palette[1] }} aria-hidden="true" />
      <p className={`text-xs sm:text-[13px] font-bold leading-snug pr-5 ${done ? 'line-through decoration-2 decoration-leaf-600 text-ink-500 pl-5' : 'text-ink-900'}`}>{goal.text}</p>
      <div className="flex items-center gap-1.5 mt-1.5">
        <span className="text-[9px] font-extrabold uppercase tracking-wider text-ink-500">{goal.kind}</span>
        {done && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-leaf-700 border border-ink-900 text-white text-[10px] font-extrabold">
            <Check className="w-3 h-3" /> Tercapai
          </span>
        )}
        <span className="ml-auto" />
        {habitCount > 0 && (
          <button type="button" onClick={onOpenHabit} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-leaf-600 bg-leaf-100 text-[10px] font-extrabold text-leaf-700 hover:bg-white" title="Buka habit dari impian ini">
            <Sprout className="w-3 h-3" aria-hidden="true" /> {habitCount} habit
          </button>
        )}
        <RoadmapButton summary={roadmapSummary} job={job} jobPos={jobPos} onMake={onMakeRoadmap} onOpen={onOpenRoadmap} />
      </div>
      {!roadmapSummary && !job && !done && (
        <p className="mt-1.5 text-[9px] font-semibold text-ink-500" data-export-hide="true">
          Tercentang otomatis saat roadmap-nya tuntas 100%.
        </p>
      )}
      {roadmapSummary && (
        <div className="mt-2 space-y-1" data-export-hide="true">
          <div className="flex items-center gap-1.5">
            <div className="flex-1 h-1.5 rounded-full bg-white/80 border border-ink-900/15 overflow-hidden">
              <div className="h-full bg-leaf-500" style={{ width: `${rmPct}%` }} />
            </div>
            <span className="text-[9px] font-extrabold text-ink-600">{rmPct}%</span>
            {roadmapSummary.pace && <PaceBadge status={roadmapSummary.pace.status} />}
          </div>
        </div>
      )}
      {done && (
        <span className="absolute -left-2.5 -top-2.5 w-8 h-8 rounded-full bg-leaf-400 border-2 border-ink-900 flex items-center justify-center -rotate-12 sm-check-stamp" aria-hidden="true">
          <Trophy className="w-4 h-4 text-ink-900" />
        </span>
      )}
      <button
        type="button"
        onClick={onRemove}
        className="absolute top-1 right-1 p-1 rounded-md opacity-60 sm:opacity-0 group-hover:opacity-100 focus:opacity-100 text-ink-400 hover:text-coral-600 hover:bg-coral-100"
        aria-label="Hapus impian"
        title="Hapus impian"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  );
}

function InlineAdd({ onAdd }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} data-export-hide="true" className="w-full py-1.5 rounded-xl border-2 border-dashed border-ink-900/20 text-[11px] font-extrabold text-ink-500 hover:border-ink-900 hover:text-ink-900">
        <Plus className="w-3 h-3 inline -mt-0.5" /> Tambah impian
      </button>
    );
  }
  return (
    <form
      data-export-hide="true"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) onAdd(text);
        setText('');
      }}
      className="flex gap-1.5"
    >
      <input
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => !text.trim() && setOpen(false)}
        placeholder="Ketik lalu Enter"
        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl border-2 border-ink-900 text-xs font-semibold outline-none bg-white"
      />
    </form>
  );
}

export default function VisionBoardView({
  board,
  onUpdate,
  onRequestInsight,
  librarySummaries = [],
  queueJobs = [],
  onMakeRoadmaps,
  onOpenRoadmap,
  onRequestRoadmapsInsight,
  onConfirm,
  onLogActivity
}) {
  const [rmLoading, setRmLoading] = useState(false);
  const applySmarter = useApplySmarter(board, onUpdate);
  const summaryById = useMemo(() => new Map(librarySummaries.map((x) => [x.id, x])), [librarySummaries]);
  const existingIds = useMemo(() => new Set(librarySummaries.map((x) => x.id)), [librarySummaries]);
  const jobByGoal = useMemo(() => {
    const m = new Map();
    queueJobs.filter((j) => j.boardId === board.id && isActiveJob(j)).forEach((j) => m.set(j.goalId, j));
    return m;
  }, [queueJobs, board.id]);
  const futureGoalsAll = (board.areas || []).flatMap((a) => (a.goals || []).filter((g) => (g.period || 'mendatang') !== 'lalu'));
  const linkedCount = futureGoalsAll.filter((g) => hasLiveRoadmap(g, existingIds)).length;
  const missingCount = futureGoalsAll.filter((g) => !hasLiveRoadmap(g, existingIds) && !jobByGoal.has(g.id)).length;

  const runRoadmapsInsight = async () => {
    setError('');
    setRmLoading(true);
    try {
      await onRequestRoadmapsInsight(board);
    } catch (err) {
      setError(err.message || 'Gagal mengevaluasi roadmap.');
    } finally {
      setRmLoading(false);
    }
  };

  const boardRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);

  const palette = board.palette?.colors || PALETTES[0].colors;
  const words = (board.words || []).filter(Boolean);
  const boardBg = palette[3] || '#FFFDF7';
  const titleColor = readableAccent(boardBg, [palette[0], palette[1], palette[2]], 3); // large display text: 3:1
  const kickerColor = readableAccent(boardBg, [palette[1], palette[0], palette[2]]);
  const futureAreas = (board.areas || [])
    .map((a) => ({ ...a, future: (a.goals || []).filter((g) => (g.period || 'mendatang') !== 'lalu') }))
    .filter((a) => a.future.length > 0 || (a.goals || []).length === 0);
  const columnCount = useColumnCount();
  const [editing, setEditing] = useState(false);
  const latestInsight = (board.insights || [])[(board.insights || []).length - 1] || null;
  const [dragKey, setDragKey] = useState(null);
  useEffect(() => {
    setEditing(false);
  }, [board.id]);
  const shownAreas = editing ? (board.areas || []).map((a) => ({ ...a, future: (a.goals || []).filter((g) => (g.period || 'mendatang') !== 'lalu') })) : futureAreas;
  const areaColumns = arrangeAreas(shownAreas, columnCount, board.areaLayout, (a) => 3 + a.future.length * 2);
  const columnKeys = areaColumns.map((c) => c.map((a) => a.key));
  const viewColumns = areaColumns.filter((c) => c.length);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }));
  const applyMove = (key, toCol, beforeKey) => {
    if (beforeKey === key) return;
    onUpdate(moveArea(board, columnKeys, key, toCol, beforeKey));
  };
  const onDragEnd = ({ active, over }) => {
    setDragKey(null);
    if (!over) return;
    const id = String(over.id);
    if (id.startsWith('end:')) return applyMove(active.id, Number(id.slice(4)), null);
    const target = id.slice('before:'.length);
    const col = columnKeys.findIndex((c) => c.includes(target));
    if (col >= 0) applyMove(active.id, col, target);
  };
  const pastGoals = (board.areas || []).flatMap((a) => (a.goals || []).filter((g) => g.period === 'lalu').map((g) => ({ ...g, areaKey: a.key })));
  const total = countGoals(board, 'mendatang');
  const achieved = (board.areas || []).flatMap((a) => a.goals || []).filter((g) => (g.period || 'mendatang') !== 'lalu' && g.status === 'tercapai').length;
  const pct = total ? Math.round((achieved / total) * 100) : 0;
  const nonPastPhotos = (board.photos || []).filter((p) => p.role !== 'lalu');

  // Goals are achieved automatically when their roadmap reaches 100%: celebrate when the count goes up.
  const prevAchieved = useRef(null);
  useEffect(() => {
    if (prevAchieved.current !== null && prevAchieved.current.id === board.id && achieved > prevAchieved.current.n) {
      confetti({ particleCount: 90, spread: 80, origin: { y: 0.55 }, colors: palette });
    }
    prevAchieved.current = { id: board.id, n: achieved };
  }, [achieved, board.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const [shareOpen, setShareOpen] = useState(false);
  const [cropId, setCropId] = useState(null);
  const cropPhoto = (board.photos || []).find((p) => p.id === cropId) || null;
  const shareRef = useRef(null);

  const requestRemoveGoal = (g) => {
    const run = () => onUpdate(removeGoal(board, g.id));
    const hasRoadmap = hasLiveRoadmap(g, existingIds);
    if (!onConfirm) return run();
    onConfirm({
      title: 'Hapus impian?',
      message: `"${g.text}" akan dihapus dari vision board.${hasRoadmap ? ' Roadmap-nya tidak ikut terhapus dan tetap ada di daftar Roadmap.' : ''}`,
      onConfirm: run
    });
  };

  const runInsight = async () => {
    setError('');
    setLoading(true);
    try {
      await onRequestInsight(board, {});
    } catch (err) {
      setError(err.message || 'Gagal mengecek realistis.');
    } finally {
      setLoading(false);
    }
  };

  const openChatGPT = () => {
    const prompt = buildVisionPrompt(board);
    window.open(`https://chatgpt.com/?q=${encodeURIComponent(prompt)}`, '_blank', 'noopener,noreferrer');
    onLogActivity?.('vision_chatgpt_opened', board.id, { title: board.title });
  };

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(buildVisionPrompt(board, { full: true }));
      setCopied(true);
      onLogActivity?.('vision_prompt_copied', board.id, { title: board.title });
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Gagal menyalin prompt.');
    }
  };

  const downloadPng = async () => {
    if (!boardRef.current) return;
    setExporting(true);
    try {
      await document.fonts?.ready;
      const { default: html2canvas } = await import('html2canvas');
      const canvas = await html2canvas(boardRef.current, {
        scale: 2.5,
        backgroundColor: palette[3] || '#FFFDF7',
        useCORS: true,
        logging: false,
        ignoreElements: (el) => el.dataset?.exportHide === 'true'
      });
      const name = (board.title || 'Vision').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
      downloadCanvasAsPng(canvas, `Ara_${name}.png`);
      onLogActivity?.('vision_png_downloaded', board.id, { title: board.title });
    } catch (err) {
      setError('Gagal mengunduh gambar: ' + err.message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="sm-enter rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-edge-sm p-2 sm:p-2.5 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onMakeRoadmaps(null)}
            disabled={futureGoalsAll.length === 0}
            className="sm-press inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-leaf-700 hover:bg-leaf-600 text-white text-xs font-extrabold disabled:opacity-40"
          >
            <MapIcon className="w-3.5 h-3.5" /> Generate Roadmap
            {missingCount > 0 && <span className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-white text-leaf-700 text-[10px] leading-[18px] text-center">{missingCount}</span>}
          </button>
          {linkedCount > 0 && (
            <button
              type="button"
              onClick={runRoadmapsInsight}
              disabled={rmLoading}
              className="sm-press-soft inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white text-xs font-extrabold text-ink-900 disabled:opacity-50"
            >
              {rmLoading ? <Spinner className="w-3.5 h-3.5 animate-spin" /> : <Compass className="w-3.5 h-3.5 text-lake-500" />}
              {rmLoading ? 'Mengevaluasi...' : 'Evaluasi Roadmap'}
              {!rmLoading && <span className="text-ink-400 tabular-nums">{linkedCount}</span>}
              <EnergyCost action="vision_roadmaps_insight" />
            </button>
          )}
          <button
            type="button"
            onClick={runInsight}
            disabled={loading || (total === 0 && !(board.photos || []).length)}
            className="sm-press-soft inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white text-xs font-extrabold text-ink-900 disabled:opacity-40"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-marigold-600" />}
            {loading ? 'AI sedang menilai...' : pastGoals.length || (board.photos || []).some((p) => p.role === 'lalu') ? 'Cek Realistis & Bandingkan' : 'Cek Realistis'}
            <EnergyCost action="vision_insight" />
          </button>
          {latestInsight && !loading && (
            <button
              type="button"
              onClick={() => reveal(`insight-${latestInsight.id}`)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-extrabold text-ink-800 hover:bg-paper-200"
            >
              <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" /> Insight terbaru · {latestInsight.result?.overallScore ?? '-'}/100
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 ml-auto">
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            aria-pressed={editing}
            className={`sm-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold transition-colors ${editing ? 'bg-leaf-700 text-white hover:bg-leaf-600' : 'text-ink-700 hover:bg-paper-200'}`}
          >
            {editing ? <Check className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />} {editing ? 'Selesai edit' : 'Edit'}
          </button>
          {!editing && (
          <div ref={shareRef} className="relative">
            <button
              type="button"
              onClick={() => setShareOpen((v) => !v)}
              aria-expanded={shareOpen}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-extrabold transition-colors ${shareOpen ? 'bg-ink-900 text-white' : 'text-ink-700 hover:bg-paper-200'}`}
            >
              <Share2 className="w-3.5 h-3.5" /> Gambar & ekspor
              <ChevronDown className={`w-3 h-3 transition-transform ${shareOpen ? 'rotate-180' : ''}`} />
            </button>
            <FloatingPanel anchorRef={shareRef} open={shareOpen} onClose={() => setShareOpen(false)} label="Gambar & ekspor" className="w-64 rounded-2xl bg-white border-2 border-ink-900 shadow-pop p-1.5">
                {[
                  { icon: ImageIcon, tone: 'bg-marigold-200', label: 'Buat gambar di ChatGPT', sub: 'Buka ChatGPT dengan prompt siap pakai', onClick: openChatGPT },
                  { icon: copied ? Check : Copy, tone: 'bg-lake-100', label: copied ? 'Prompt tersalin' : 'Salin prompt gambar', sub: 'Untuk Midjourney, Gemini, dll.', onClick: copyPrompt },
                  { icon: exporting ? Loader2 : Download, tone: 'bg-leaf-100', label: exporting ? 'Menyiapkan PNG...' : 'Unduh PNG', sub: 'Simpan board ini sebagai gambar', onClick: downloadPng }
                ].map((a) => (
                  <button
                    key={a.sub}
                    type="button"
                    onClick={() => {
                      a.onClick();
                      if (a.onClick !== copyPrompt) setShareOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-paper-100 text-left"
                  >
                    <span className={`w-8 h-8 rounded-xl border-2 border-ink-900 flex items-center justify-center shrink-0 ${a.tone}`}>
                      <a.icon className={`w-4 h-4 text-ink-900 ${exporting && a.icon === Loader2 ? 'animate-spin' : ''}`} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-extrabold text-ink-900">{a.label}</span>
                      <span className="block text-[10px] font-semibold text-ink-500">{a.sub}</span>
                    </span>
                  </button>
                ))}
            </FloatingPanel>
          </div>
          )}
        </div>
      </div>
      {editing && (
        <p className="rounded-2xl bg-marigold-100 border-2 border-ink-900/15 px-4 py-2.5 text-xs font-bold text-ink-800" role="status">
          Mode edit: ubah langsung di papan, semua tersimpan otomatis. Seret ikon titik-titik di kartu area untuk memindah posisinya, atau pakai tombol panah.
        </p>
      )}
      {error && <p className="text-xs font-bold text-coral-600">{error}</p>}
      {loading && (
        <AiWorking
          title="ARA sedang menilai vision board-mu..."
          hints={['Membaca setiap impian', 'Menimbang mana yang realistis', 'Menyusun versi yang lebih jelas']}
        />
      )}
      {rmLoading && (
        <AiWorking
          title="ARA sedang mengevaluasi roadmap dari impianmu..."
          hints={['Melihat progres tiap roadmap', 'Membandingkan dengan jadwalnya', 'Menyusun prioritas berikutnya']}
        />
      )}

      {/* Board */}
      <div ref={boardRef} className="relative rounded-[28px] border-2 border-ink-900 shadow-pop p-4 sm:p-7 overflow-hidden" style={{ background: palette[3] || '#FFFDF7' }}>
        <div className="absolute inset-0 roadmap-grid-bg opacity-40 pointer-events-none" aria-hidden="true" style={{ backgroundColor: 'transparent' }} />
        <header className="relative mb-5 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          {editing ? (
            <EditHeader board={board} onUpdate={onUpdate} titleColor={titleColor} kickerColor={kickerColor} palette={palette} />
          ) : (
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em]" style={{ color: kickerColor }}>
              Vision Board {board.year}
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-extrabold leading-none mt-1" style={{ color: titleColor }}>
              {board.title} <span className="inline-block sm-sticker-bob">{board.moodEmoji}</span>
            </h1>
            {words.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-3">
                {words.map((w, i) => (
                  <span key={i} className={`px-3 py-1 rounded-full border-2 border-ink-900 font-display text-sm sm:text-base font-extrabold shadow-edge-sm ${i % 2 ? 'rotate-2' : '-rotate-2'}`} style={{ background: palette[i % 3], color: textOn(palette[i % 3]) }}>
                    {w}
                  </span>
                ))}
              </div>
            )}
          </div>
          )}
          <div className="shrink-0 rounded-2xl bg-white/90 border-2 border-ink-900 px-4 py-2 shadow-edge-sm text-center">
            <div className="font-display text-2xl font-extrabold text-ink-900 leading-none">{achieved}/{total}</div>
            <div className="text-[10px] font-extrabold text-ink-500 uppercase tracking-wider mt-0.5">tercapai · {pct}%</div>
          </div>
        </header>

        {editing && (
          <div className="relative mb-5">
            <PhotosCard board={board} onUpdate={onUpdate} />
          </div>
        )}
        {!editing && nonPastPhotos.length > 0 && (
          <div className="relative flex flex-wrap gap-3 mb-5">
            {nonPastPhotos.map((p, i) => (
              <figure key={p.id} className={`group bg-white p-2 pb-6 border border-ink-900/20 shadow-sheet w-28 sm:w-36 relative ${i % 2 ? 'rotate-3' : '-rotate-2'}`}>
                <span className="absolute -top-2 left-1/2 -translate-x-1/2 w-12 h-3.5 rounded-sm opacity-80" style={{ background: palette[i % 3] }} aria-hidden="true" />
                <VisionPhoto imageId={p.imageId} crop={p.crop} className="w-full aspect-square" alt={p.caption || 'foto vision'} />
                <button
                  type="button"
                  data-export-hide="true"
                  onClick={() => setCropId(p.id)}
                  className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/95 text-ink-900 border-2 border-ink-900 flex items-center justify-center opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity hover:bg-marigold-200"
                  aria-label={`Atur posisi foto${p.caption ? ` ${p.caption}` : ''}`}
                  title="Atur posisi foto"
                >
                  <Crop className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                {p.caption && <figcaption className="absolute bottom-1 left-2 right-2 text-[10px] font-bold text-ink-700 text-center truncate">{p.caption}</figcaption>}
              </figure>
            ))}
          </div>
        )}

        {editing ? (
          <DndContext sensors={sensors} onDragStart={({ active }) => setDragKey(active.id)} onDragCancel={() => setDragKey(null)} onDragEnd={onDragEnd}>
            <div className="relative grid gap-4 items-start" style={{ gridTemplateColumns: `repeat(${areaColumns.length || 1}, minmax(0, 1fr))` }}>
              {areaColumns.map((column, ci) => (
                <div key={ci} className="grid grid-cols-1 gap-4 content-start min-w-0">
                  {column.map((a) => {
                    const at = (dir) => Boolean(neighborMove(columnKeys, a.key, dir));
                    return (
                      <AreaEditCard
                        key={a.key}
                        board={board}
                        area={a}
                        palette={palette}
                        tints={NOTE_TINTS}
                        onUpdate={onUpdate}
                        onConfirm={onConfirm}
                        moves={{ left: at('left'), right: at('right'), up: at('up'), down: at('down') }}
                        onMove={(dir) => {
                          const m = neighborMove(columnKeys, a.key, dir);
                          if (m) applyMove(a.key, m.toCol, m.beforeKey);
                        }}
                      />
                    );
                  })}
                  <ColumnDropEnd col={ci} active={Boolean(dragKey)} />
                </div>
              ))}
            </div>
          </DndContext>
        ) : (
        <div className="relative grid gap-4 items-start" style={{ gridTemplateColumns: `repeat(${viewColumns.length || 1}, minmax(0, 1fr))` }}>
          {viewColumns.map((column, ci) => (
          <div key={ci} className="grid grid-cols-1 gap-4 content-start min-w-0">
          {column.map((a) => {
            const meta = areaInfo(a);
            return (
              <section key={a.key} className="rounded-3xl bg-white/85 border-2 border-ink-900/70 p-3.5 space-y-3">
                <h2 className="font-display text-lg font-extrabold text-ink-900 flex items-center gap-2">
                  <span className="w-9 h-9 rounded-xl border-2 border-ink-900 flex items-center justify-center text-lg" style={{ background: palette[2] }}>
                    {meta?.emoji}
                  </span>
                  {meta.label}
                  {a.future.length > 0 && (
                    <span data-export-hide="true" className="ml-auto text-[10px] font-extrabold text-ink-500 whitespace-nowrap">
                      {a.future.filter((g) => hasLiveRoadmap(g, existingIds)).length}/{a.future.length} roadmap
                    </span>
                  )}
                </h2>
                <div className="space-y-3">
                  {a.future.map((g, i) => (
                    <StickyGoal
                      key={g.id}
                      goal={g}
                      idx={i}
                      palette={palette}
                      onRemove={() => requestRemoveGoal(g)}
                      onMakeRoadmap={() => onMakeRoadmaps([g.id])}
                      onOpenRoadmap={() => onOpenRoadmap(g.roadmapId)}
                      roadmapSummary={hasLiveRoadmap(g, existingIds) ? summaryById.get(g.roadmapId) : null}
                      job={jobByGoal.get(g.id) || null}
                      jobPos={jobByGoal.get(g.id) ? queuePosition(queueJobs, jobByGoal.get(g.id).id) : 0}
                      habitCount={(g.habitIds || []).filter((id) => existingIds.has(id)).length}
                      onOpenHabit={() => {
                        const first = (g.habitIds || []).find((id) => existingIds.has(id));
                        if (first) onOpenRoadmap(first);
                      }}
                    />
                  ))}
                </div>
                <InlineAdd onAdd={(t) => onUpdate(addGoal(board, a.key, t))} />
              </section>
            );
          })}
          </div>
          ))}
        </div>
        )}
        {editing && (
          <div className="relative mt-4">
            <AddAreaCard board={board} onUpdate={onUpdate} />
          </div>
        )}

        {!editing && futureAreas.length === 0 && (
          <p className="relative text-center text-sm font-semibold text-ink-600 py-10">Belum ada impian. Klik "Edit" untuk mulai mengisi langsung di papan.</p>
        )}
      </div>

      {editing && (
        <div className="grid gap-4 lg:grid-cols-2">
          <PastCard board={board} onUpdate={onUpdate} />
          <StyleCard board={board} onUpdate={onUpdate} />
        </div>
      )}
      {!editing && (pastGoals.length > 0 || (board.photos || []).some((p) => p.role === 'lalu')) && (
        <div className="rounded-3xl bg-paper-50 border-2 border-ink-900/20 p-4 space-y-3">
          <h3 className="font-display text-base font-extrabold text-ink-900 flex items-center gap-2">
            <History className="w-4 h-4" /> Refleksi tahun lalu
          </h3>
          {pastGoals.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {pastGoals.map((g) => (
                <span
                  key={g.id}
                  className={`px-2.5 py-1 rounded-full border text-[11px] font-bold ${
                    g.status === 'tercapai' ? 'bg-leaf-100 border-leaf-500 text-leaf-700' : g.status === 'setengah' ? 'bg-marigold-100 border-marigold-400 text-marigold-700' : 'bg-coral-100 border-coral-300 text-coral-600'
                  }`}
                >
                  {boardAreaInfo(board, g.areaKey).emoji} {g.text}
                </span>
              ))}
            </div>
          )}
          <PhotoUploader board={board} role="lalu" onChange={onUpdate} label="Foto resolusi lama" compact />
        </div>
      )}

      {(board.roadmapInsights || []).length > 0 && (
        <div className="space-y-2">
          <h3 className="font-display text-base font-extrabold text-ink-900 flex items-center gap-2">
            <Compass className="w-4 h-4 text-lake-500" /> Evaluasi Roadmap
          </h3>
          <VisionRoadmapsInsightPanel
            key={(board.roadmapInsights || []).length}
            insights={board.roadmapInsights}
            existingIds={existingIds}
            onOpenRoadmap={onOpenRoadmap}
          />
        </div>
      )}

      {/* AI insights */}
      {(board.insights || []).length > 0 && (
        <div className="space-y-2">
          <h3 className="font-display text-base font-extrabold text-ink-900 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-leaf-600" /> Insight AI
          </h3>
          <VisionInsightPanel
            key={(board.insights || []).length}
            insights={board.insights}
            board={board}
            onApplySmarter={applySmarter}
          />
        </div>
      )}
      {cropPhoto && (
        <PhotoCropDialog
          imageId={cropPhoto.imageId}
          initialCrop={cropPhoto.crop}
          onClose={() => setCropId(null)}
          onSave={(crop) => {
            onUpdate(updatePhoto(board, cropPhoto.id, { crop }));
            setCropId(null);
          }}
        />
      )}
    </div>
  );
}
