import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  X,
  Plus,
  Sparkles,
  Loader2,
  Upload,
  Trash2,
  Shuffle,
  History,
  Camera,
  Palette,
  Wand2,
  Eye,
  Crop,
  Map as MapIcon
} from 'lucide-react';
import { LIFE_AREAS, PALETTES, PROMPT_QUESTIONS, VISION_MOODS, CUSTOM_AREA_EMOJIS, CUSTOM_AREA_MAX_LABEL, areaByKey, areaInfo, boardAreaInfo, isCustomAreaKey, readableAccent, textOn } from '../services/visionImageGen';
import { STYLE_PRESETS } from '../services/imageGen';
import {
  toggleArea,
  addGoal,
  updateGoal,
  removeGoal,
  addPhotoFromFile,
  removePhoto,
  updatePhoto,
  countGoals,
  replaceGoalText,
  addCustomArea,
  MAX_CUSTOM_AREAS,
  MAX_PHOTOS
} from '../services/visionOps';
import VisionPhoto from './VisionPhoto';
import PhotoCropDialog from './PhotoCropDialog';
import { isSquareish } from '../services/photoCrop';
import { VisionInsightResult } from './VisionInsightPanel';
import EnergyCost from './EnergyCost';
import AiWorking from './AiWorking';

const STEPS = [
  { id: 'areas', title: 'Mulai dari area hidupmu', hint: 'Pilih bagian hidup yang ingin kamu tumbuhkan tahun ini. Boleh lebih dari satu.' },
  { id: 'goals', title: 'Tulis impian per area', hint: 'Satu kartu satu area. Ketik lalu Enter, atau tap saran.' },
  { id: 'past', title: 'Tengok ke belakang sebentar', hint: 'Resolusi tahun lalu: mana yang tercapai? (boleh dilewati)' },
  { id: 'photos', title: 'Tempel foto & tulisan tanganmu', hint: 'Foto kertas resolusi baru atau gambar yang menginspirasi.' },
  { id: 'feel', title: 'Rasa tahun ini', hint: '3 kata yang ingin kamu rasakan sepanjang tahun.' },
  { id: 'style', title: 'Pilih gaya papanmu', hint: 'Style & palet warna untuk papan dan gambar AI.' },
  { id: 'review', title: 'Papanmu siap!', hint: 'Cek sekali lagi, lalu buka papan kolasenya.' }
];

const PERIOD_STATUS = [
  { id: 'tercapai', label: '✓ Tercapai', cls: 'bg-leaf-100 border-leaf-500 text-leaf-700' },
  { id: 'setengah', label: '½ Setengah', cls: 'bg-marigold-100 border-marigold-400 text-marigold-700' },
  { id: 'belum', label: '✗ Belum', cls: 'bg-coral-100 border-coral-300 text-coral-600' }
];

export function PhotoUploader({ board, role, onChange, label, compact = false }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [cropQueue, setCropQueue] = useState([]);
  const photos = (board.photos || []).filter((p) => p.role === role);
  const cropPhoto = (board.photos || []).find((p) => p.id === cropQueue[0]) || null;
  const nextCrop = () => setCropQueue((q) => q.slice(1));
  const full = (board.photos || []).length >= MAX_PHOTOS;

  const handleFiles = async (files) => {
    setError('');
    setBusy(true);
    let next = board;
    const before = new Set((board.photos || []).map((p) => p.id));
    try {
      for (const f of Array.from(files || [])) {
        next = await addPhotoFromFile(next, f, role);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      onChange(next);
      setBusy(false);
      const toCrop = (next.photos || []).filter((p) => !before.has(p.id) && !isSquareish(p.w, p.h)).map((p) => p.id);
      if (toCrop.length) setCropQueue((q) => [...q, ...toCrop]);
    }
  };

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
        {photos.map((p, i) => (
          <div key={p.id} className={`relative bg-white p-1.5 pb-5 border-2 border-ink-900/20 shadow-edge-soft ${i % 2 ? 'rotate-2' : '-rotate-2'}`}>
            <VisionPhoto imageId={p.imageId} crop={p.crop} className="w-full aspect-square" alt={p.caption || 'foto'} />
            <button
              type="button"
              onClick={() => setCropQueue([p.id])}
              className="absolute -top-2 -left-2 w-7 h-7 rounded-full bg-white text-ink-900 border-2 border-ink-900 flex items-center justify-center hover:bg-marigold-200"
              aria-label="Atur posisi foto"
              title="Atur posisi foto"
            >
              <Crop className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <input
              value={p.caption || ''}
              onChange={(e) => onChange(updatePhoto(board, p.id, { caption: e.target.value.slice(0, 60) }))}
              placeholder="keterangan"
              className="absolute bottom-0.5 left-1.5 right-1.5 text-[10px] font-semibold bg-transparent outline-none text-center text-ink-700"
            />
            <button
              type="button"
              onClick={async () => onChange(await removePhoto(board, p.id))}
              className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-coral-500 text-white border-2 border-ink-900 flex items-center justify-center"
              aria-label="Hapus foto"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}
        {!full && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handleFiles(e.dataTransfer.files);
            }}
            className={`aspect-square rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-1 text-[10px] font-extrabold transition-all ${
              dragOver ? 'border-ink-900 bg-marigold-100 scale-105' : 'border-ink-900/30 bg-white hover:border-ink-900 text-ink-600'
            } ${compact ? '' : 'min-h-[88px]'}`}
          >
            {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Camera className="w-5 h-5" />}
            <span className="text-center px-1">{busy ? 'Memproses...' : label || 'Tambah foto'}</span>
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />
      {error && <p className="text-[11px] font-bold text-coral-600">{error}</p>}
      {cropPhoto && (
        <PhotoCropDialog
          key={cropPhoto.id}
          imageId={cropPhoto.imageId}
          initialCrop={cropPhoto.crop}
          title={cropQueue.length > 1 ? `Atur posisi foto (${cropQueue.length} lagi)` : 'Atur posisi foto'}
          onClose={nextCrop}
          onSave={(crop) => {
            onChange(updatePhoto(board, cropPhoto.id, { crop }));
            nextCrop();
          }}
        />
      )}
    </div>
  );
}

function MiniPreview({ board }) {
  const palette = board.palette?.colors || PALETTES[0].colors;
  const words = (board.words || []).filter(Boolean);
  const areas = board.areas || [];
  return (
    <div className="rounded-3xl border-2 border-ink-900 shadow-sheet p-3 overflow-hidden" style={{ background: palette[3] || '#FFFDF7' }}>
      <div className="flex items-center justify-between mb-2">
        <span className="font-display text-sm font-extrabold truncate" style={{ color: readableAccent(palette[3] || '#FFFDF7', [palette[0], palette[1], palette[2]], 3) }}>
          {board.title || 'Vision Board'}
        </span>
        <span className="text-lg">{board.moodEmoji}</span>
      </div>
      {words.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-2">
          {words.map((w, i) => (
            <span key={i} className="px-2 py-0.5 rounded-full text-[10px] font-extrabold sm-live-pop" style={{ background: palette[i % 3], color: textOn(palette[i % 3]) }}>
              {w}
            </span>
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 gap-1.5">
        {areas.length === 0 && <div className="col-span-2 text-[10px] text-ink-500 font-semibold py-6 text-center">Papanmu akan terisi di sini ✨</div>}
        {areas.map((a, i) => {
          const goals = (a.goals || []).filter((g) => (g.period || 'mendatang') !== 'lalu');
          return (
            <div
              key={a.key}
              className={`rounded-xl bg-white/90 border border-ink-900/15 p-1.5 sm-live-pop ${i % 2 ? 'rotate-1' : '-rotate-1'}`}
            >
              <div className="text-[10px] font-extrabold text-ink-900 truncate">
                {areaInfo(a).emoji} {areaInfo(a).label}
              </div>
              {goals.slice(0, 3).map((g) => (
                <div key={g.id} className="text-[9px] text-ink-700 truncate leading-tight">• {g.text}</div>
              ))}
              {goals.length > 3 && <div className="text-[9px] text-ink-400">+{goals.length - 3} lagi</div>}
            </div>
          );
        })}
      </div>
      {(board.photos || []).length > 0 && (
        <div className="flex gap-1 mt-2">
          {board.photos.slice(0, 5).map((p, i) => (
            <div key={p.id} className={`bg-white p-0.5 pb-1.5 shadow-edge-soft ${i % 2 ? 'rotate-3' : '-rotate-3'}`}>
              <VisionPhoto imageId={p.imageId} crop={p.crop} className="w-9 h-9" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function GoalInput({ onAdd, placeholder }) {
  const [text, setText] = useState('');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        onAdd(text);
        setText('');
      }}
      className="flex gap-2"
    >
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        className="flex-1 min-w-0 px-3.5 py-2.5 rounded-2xl border-2 border-ink-900/20 focus:border-ink-900 outline-none text-sm font-semibold bg-white"
      />
      <button type="submit" disabled={!text.trim()} className="sm-press shrink-0 px-3.5 rounded-2xl bg-marigold-300 text-ink-900 disabled:opacity-40" aria-label="Tambah">
        <Plus className="w-4 h-4" />
      </button>
    </form>
  );
}

export default function VisionWizard({ board, onChange, onFinish, onCancel, onRequestInsight, onFinishAndMakeRoadmaps }) {
  const [stepIdx, setStepIdx] = useState(0);
  const [areaIdx, setAreaIdx] = useState(0);
  const [flipKey, setFlipKey] = useState(0);
  const [question, setQuestion] = useState(() => PROMPT_QUESTIONS[Math.floor(Math.random() * PROMPT_QUESTIONS.length)]);
  const [kind, setKind] = useState('resolusi');
  const [areaInsight, setAreaInsight] = useState({});
  const [insightLoading, setInsightLoading] = useState('');
  const [insightError, setInsightError] = useState('');
  const [showPreviewMobile, setShowPreviewMobile] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [customLabel, setCustomLabel] = useState('');
  const [customEmoji, setCustomEmoji] = useState(CUSTOM_AREA_EMOJIS[0]);
  const [customError, setCustomError] = useState('');
  const lastMilestone = useRef(countGoals(board));

  const step = STEPS[stepIdx];
  const futureCount = countGoals(board, 'mendatang');
  const pastCount = countGoals(board, 'lalu');
  const selectedAreas = board.areas || [];
  const currentArea = selectedAreas[Math.min(areaIdx, Math.max(0, selectedAreas.length - 1))];

  // Celebrate goal milestones
  useEffect(() => {
    const milestones = [5, 10, 20, 30];
    const hit = milestones.find((m) => futureCount >= m && lastMilestone.current < m);
    if (hit) {
      confetti({ particleCount: 60, spread: 60, origin: { y: 0.7 }, colors: board.palette?.colors || undefined });
    }
    lastMilestone.current = futureCount;
  }, [futureCount, board.palette]);

  const canNext = step.id !== 'areas' || selectedAreas.length > 0;

  const go = (delta) => {
    const next = Math.max(0, Math.min(STEPS.length - 1, stepIdx + delta));
    setStepIdx(next);
    if (STEPS[next].id === 'review' && delta > 0) {
      confetti({ particleCount: 90, spread: 80, origin: { y: 0.6 }, colors: board.palette?.colors || undefined });
    }
  };

  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
      if (e.key === 'Enter' && canNext && stepIdx < STEPS.length - 1) go(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const switchArea = (idx) => {
    setAreaIdx(idx);
    setFlipKey((k) => k + 1);
    setQuestion(PROMPT_QUESTIONS[Math.floor(Math.random() * PROMPT_QUESTIONS.length)]);
  };

  const runAreaInsight = async (areaKey) => {
    setInsightError('');
    setInsightLoading(areaKey);
    try {
      const rec = await onRequestInsight(board, { focusAreaKey: areaKey });
      setAreaInsight((m) => ({ ...m, [areaKey]: rec }));
    } catch (err) {
      setInsightError(err.message || 'Gagal mengecek.');
    } finally {
      setInsightLoading('');
    }
  };

  const suggestionsFor = (key) => {
    const existing = new Set(
      (selectedAreas.find((a) => a.key === key)?.goals || []).map((g) => g.text.toLowerCase())
    );
    return (areaByKey(key)?.suggestions || []).filter((s) => !existing.has(s.toLowerCase()));
  };

  const submitCustomArea = () => {
    const res = addCustomArea(board, customLabel, customEmoji);
    if (res.error) {
      setCustomError(res.error);
      return;
    }
    onChange(res.board);
    setCustomLabel('');
    setCustomError('');
    setCustomOpen(false);
  };

  const renderStep = () => {
    switch (step.id) {
      case 'areas':
        return (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-[1fr_120px] gap-2">
              <input
                value={board.title}
                onChange={(e) => onChange({ ...board, title: e.target.value.slice(0, 60) })}
                placeholder="Judul vision board"
                className="px-4 py-3 rounded-2xl border-2 border-ink-900/20 focus:border-ink-900 outline-none font-display text-lg font-extrabold bg-white"
              />
              <input
                type="number"
                value={board.year}
                onChange={(e) => onChange({ ...board, year: Number(e.target.value) || board.year })}
                className="px-4 py-3 rounded-2xl border-2 border-ink-900/20 focus:border-ink-900 outline-none font-display text-lg font-extrabold bg-white"
                aria-label="Tahun"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-lake-100 border-2 border-ink-900/15 px-3.5 py-2.5">
              <p className="text-xs font-bold text-ink-800">
                Boleh pilih <span className="font-extrabold">lebih dari satu</span> area. Ketuk lagi untuk membatalkan. Tidak ada yang cocok? Tambah area milikmu sendiri.
              </p>
              <span className="shrink-0 rounded-full bg-white border-2 border-ink-900/15 px-2.5 py-0.5 text-[11px] font-extrabold text-ink-800" aria-live="polite">
                {selectedAreas.length} dipilih
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[...LIFE_AREAS, ...selectedAreas.filter((a) => isCustomAreaKey(a.key)).map(areaInfo)].map((a) => {
                const custom = isCustomAreaKey(a.key);
                const active = selectedAreas.some((s) => s.key === a.key);
                const locked = active && (selectedAreas.find((s) => s.key === a.key)?.goals || []).length > 0;
                return (
                  <button
                    key={a.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChange(toggleArea(board, a.key))}
                    title={locked ? 'Area ini sudah berisi goal' : custom ? 'Ketuk untuk menghapus area buatanmu' : ''}
                    className={`relative flex flex-col items-center gap-1 py-4 px-1 rounded-2xl border-2 transition-all ${
                      active ? 'bg-marigold-200 border-ink-900 shadow-edge -translate-y-0.5' : 'bg-white border-ink-900/15 hover:border-ink-900/50'
                    }`}
                  >
                    <span className={`text-3xl leading-none ${active ? 'sm-live-pop' : ''}`}>{a.emoji}</span>
                    <span className="text-xs font-extrabold text-ink-900 text-center break-words max-w-full">{a.label}</span>
                    {custom && <span className="text-[9px] font-bold text-ink-600">buatanmu</span>}
                    {active && (
                      <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-leaf-700 text-white flex items-center justify-center border-2 border-ink-900">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
              {!customOpen && selectedAreas.filter((a) => isCustomAreaKey(a.key)).length < MAX_CUSTOM_AREAS && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomOpen(true);
                    setCustomError('');
                  }}
                  className="flex flex-col items-center justify-center gap-1 py-4 px-1 rounded-2xl border-2 border-dashed border-ink-900/30 bg-paper-50 text-ink-700 hover:border-ink-900 hover:text-ink-900"
                >
                  <Plus className="w-6 h-6" aria-hidden="true" />
                  <span className="text-xs font-extrabold text-center">Tambah area sendiri</span>
                </button>
              )}
            </div>
            {customOpen && (
              <form
                className="rounded-2xl bg-white border-2 border-ink-900 p-3.5 space-y-3 sm-enter"
                onSubmit={(e) => {
                  e.preventDefault();
                  submitCustomArea();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    setCustomOpen(false);
                  }
                }}
              >
                <label htmlFor="custom-area-name" className="block text-xs font-extrabold text-ink-800">
                  Nama area hidupmu
                </label>
                <input
                  id="custom-area-name"
                  autoFocus
                  value={customLabel}
                  maxLength={CUSTOM_AREA_MAX_LABEL}
                  onChange={(e) => {
                    setCustomLabel(e.target.value);
                    setCustomError('');
                  }}
                  placeholder="Contoh: Parenting, Bisnis, Komunitas"
                  className="w-full px-3.5 py-2.5 rounded-xl border-2 border-ink-900/20 focus:border-ink-900 outline-none text-sm font-bold bg-white"
                />
                <fieldset>
                  <legend className="text-[11px] font-extrabold text-ink-700 mb-1.5">Ikon</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {CUSTOM_AREA_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setCustomEmoji(em)}
                        aria-pressed={customEmoji === em}
                        aria-label={`Ikon ${em}`}
                        className={`w-10 h-10 rounded-xl border-2 text-lg flex items-center justify-center ${customEmoji === em ? 'border-ink-900 bg-marigold-200' : 'border-ink-900/15 bg-paper-50 hover:border-ink-900/50'}`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </fieldset>
                {customError && (
                  <p className="text-[11px] font-bold text-coral-600" role="alert">
                    {customError}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button type="button" onClick={() => setCustomOpen(false)} className="px-3.5 py-2 rounded-full text-xs font-extrabold text-ink-700 hover:bg-paper-200">
                    Batal
                  </button>
                  <button type="submit" disabled={!customLabel.trim()} className="sm-press inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-ink-900 text-white text-xs font-extrabold disabled:opacity-40 disabled:cursor-not-allowed">
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Tambah area
                  </button>
                </div>
                <p className="text-[10px] font-semibold text-ink-600">Area ini hanya tersimpan di papanmu sendiri.</p>
              </form>
            )}
          </div>
        );

      case 'goals': {
        if (!currentArea) return <p className="text-sm text-ink-600">Pilih minimal satu area dulu.</p>;
        const meta = areaInfo(currentArea);
        const goals = (currentArea.goals || []).filter((g) => (g.period || 'mendatang') !== 'lalu');
        const rec = areaInsight[currentArea.key];
        return (
          <div className="space-y-3">
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {selectedAreas.map((a, i) => {
                const n = (a.goals || []).filter((g) => (g.period || 'mendatang') !== 'lalu').length;
                return (
                  <button
                    key={a.key}
                    type="button"
                    onClick={() => switchArea(i)}
                    className={`shrink-0 px-3 py-1.5 rounded-full border-2 text-xs font-extrabold whitespace-nowrap ${
                      a.key === currentArea.key ? 'bg-ink-900 text-white border-ink-900' : 'bg-white border-ink-900/15 text-ink-700'
                    }`}
                  >
                    {areaInfo(a).emoji} {areaInfo(a).label} {n > 0 && <span className="ml-0.5 opacity-70">{n}</span>}
                  </button>
                );
              })}
            </div>

            <div key={flipKey} className="rounded-3xl bg-white border-2 border-ink-900 shadow-pop p-4 sm:p-5 space-y-3 sm-enter">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xl font-extrabold text-ink-900">
                  {meta?.emoji} {meta?.label}
                </h3>
                <div className="flex rounded-full border-2 border-ink-900/15 p-0.5 bg-paper-100">
                  {['resolusi', 'wishlist'].map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setKind(k)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold capitalize ${kind === k ? 'bg-ink-900 text-white' : 'text-ink-600'}`}
                    >
                      {k}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setQuestion(PROMPT_QUESTIONS[Math.floor(Math.random() * PROMPT_QUESTIONS.length)])}
                className="w-full text-left flex items-start gap-2 text-xs font-semibold text-ink-600 italic bg-paper-100 rounded-xl px-3 py-2 hover:bg-paper-200"
              >
                <Shuffle className="w-3.5 h-3.5 shrink-0 mt-0.5 not-italic" />
                <span>{question}</span>
              </button>

              <GoalInput
                placeholder={kind === 'resolusi' ? `Contoh: ${meta?.suggestions?.[1] || 'Olahraga 3x seminggu'}` : 'Contoh: Punya kamera mirrorless'}
                onAdd={(t) => onChange(addGoal(board, currentArea.key, t, { kind }))}
              />

              <div className="flex flex-wrap gap-1.5">
                {goals.map((g, i) => (
                  <span
                    key={g.id}
                    className={`group inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 rounded-xl border-2 border-ink-900 text-xs font-bold shadow-edge-sm sm-live-pop ${
                      g.kind === 'wishlist' ? 'bg-lake-100' : 'bg-marigold-100'
                    } ${i % 2 ? 'rotate-1' : '-rotate-1'}`}
                  >
                    {g.text}
                    <button type="button" onClick={() => onChange(removeGoal(board, g.id))} className="p-0.5 rounded-md hover:bg-white/80" aria-label="Hapus goal">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>

              {suggestionsFor(currentArea.key).length > 0 && (
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-ink-500 mb-1">Butuh ide? Tap untuk menambah</p>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestionsFor(currentArea.key).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => onChange(addGoal(board, currentArea.key, s, { kind }))}
                        className="px-2.5 py-1 rounded-full border-2 border-dashed border-ink-900/25 text-[11px] font-semibold text-ink-700 hover:border-ink-900 hover:bg-paper-100"
                      >
                        + {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 border-t-2 border-ink-900/10 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={!goals.length || insightLoading === currentArea.key}
                  onClick={() => runAreaInsight(currentArea.key)}
                  className="sm-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-pine-900 text-white text-xs font-extrabold disabled:opacity-40"
                >
                  {insightLoading === currentArea.key ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-marigold-300" />}
                  {insightLoading === currentArea.key ? 'Menilai...' : 'Cek Realistis'}
                  <EnergyCost action="vision_insight" tone="dark" />
                </button>
                {areaIdx < selectedAreas.length - 1 && (
                  <button type="button" onClick={() => switchArea(areaIdx + 1)} className="text-xs font-extrabold text-leaf-700 inline-flex items-center gap-1">
                    Area berikutnya <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {insightLoading === currentArea.key && (
                <AiWorking compact title="ARA sedang menilai impian di area ini..." hints={['Membaca impianmu', 'Menimbang mana yang realistis', 'Menyusun saran']} />
              )}
              {insightError && <p className="text-[11px] font-bold text-coral-600">{insightError}</p>}
              {rec && (
                <div className="rounded-2xl bg-paper-50 border-2 border-marigold-400/60 p-3 sm-enter">
                  <VisionInsightResult
                    insight={rec}
                    onApplySmarter={(oldText, newText) => onChange(replaceGoalText(board, oldText, newText))}
                  />
                </div>
              )}
            </div>
          </div>
        );
      }

      case 'past': {
        const pastGoals = selectedAreas.flatMap((a) =>
          (a.goals || []).filter((g) => g.period === 'lalu').map((g) => ({ ...g, areaKey: a.key }))
        );
        return (
          <div className="space-y-4">
            <div className="rounded-3xl bg-white border-2 border-ink-900/20 p-4 space-y-3">
              <p className="text-xs font-extrabold text-ink-700 flex items-center gap-1.5">
                <History className="w-4 h-4" /> Resolusi tahun lalu
              </p>
              <PastGoalAdder areas={selectedAreas} onAdd={(areaKey, text) => onChange(addGoal(board, areaKey, text, { period: 'lalu' }))} />
              <div className="space-y-1.5">
                {pastGoals.map((g) => (
                  <div key={g.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-paper-50 border border-ink-900/10 px-3 py-2">
                    <span className="text-xs font-bold text-ink-900 flex-1 min-w-[140px]">
                      {boardAreaInfo(board, g.areaKey).emoji} {g.text}
                    </span>
                    <div className="flex gap-1">
                      {PERIOD_STATUS.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => onChange(updateGoal(board, g.id, { status: s.id }))}
                          className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold ${g.status === s.id ? s.cls : 'bg-white border-ink-900/15 text-ink-500'}`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                    <button type="button" onClick={() => onChange(removeGoal(board, g.id))} className="p-1 text-ink-400 hover:text-coral-600" aria-label="Hapus">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-3xl bg-white border-2 border-ink-900/20 p-4 space-y-2">
              <p className="text-xs font-extrabold text-ink-700">Lebih suka nulis di kertas? Foto saja catatan resolusi lamamu.</p>
              <PhotoUploader board={board} role="lalu" onChange={onChange} label="Foto resolusi lama" />
            </div>
          </div>
        );
      }

      case 'photos':
        return (
          <div className="space-y-4">
            <div className="rounded-3xl bg-white border-2 border-ink-900/20 p-4 space-y-2">
              <p className="text-xs font-extrabold text-ink-700 flex items-center gap-1.5">
                <Upload className="w-4 h-4" /> Tulisan tangan resolusi mendatang
              </p>
              <PhotoUploader board={board} role="mendatang" onChange={onChange} label="Foto kertas resolusi" />
            </div>
            <div className="rounded-3xl bg-white border-2 border-ink-900/20 p-4 space-y-2">
              <p className="text-xs font-extrabold text-ink-700 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" /> Foto inspirasi (tempat, benda, suasana impian)
              </p>
              <PhotoUploader board={board} role="inspirasi" onChange={onChange} label="Foto inspirasi" />
            </div>
            <p className="text-[11px] text-ink-500 font-semibold">Maks {MAX_PHOTOS} foto, otomatis dikompres dan disimpan hanya di perangkat ini.</p>
          </div>
        );

      case 'feel':
        return (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-3 gap-2">
              {[0, 1, 2].map((i) => (
                <input
                  key={i}
                  value={board.words?.[i] || ''}
                  onChange={(e) => {
                    const words = [...(board.words || ['', '', ''])];
                    words[i] = e.target.value.slice(0, 20);
                    onChange({ ...board, words });
                  }}
                  placeholder={['Tenang', 'Berani', 'Bertumbuh'][i]}
                  className="px-4 py-4 rounded-2xl border-2 border-ink-900/20 focus:border-ink-900 outline-none font-display text-xl font-extrabold text-center bg-white"
                />
              ))}
            </div>
            <div>
              <p className="text-xs font-extrabold text-ink-700 mb-2">Emoji tahun ini</p>
              <div className="flex flex-wrap gap-2">
                {VISION_MOODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onChange({ ...board, moodEmoji: m })}
                    className={`w-12 h-12 rounded-2xl text-2xl border-2 ${board.moodEmoji === m ? 'bg-marigold-200 border-ink-900 shadow-edge-sm -translate-y-0.5' : 'bg-white border-ink-900/15'}`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>
        );

      case 'style':
        return (
          <div className="space-y-4">
            <div>
              <p className="text-xs font-extrabold text-ink-700 mb-2 flex items-center gap-1.5"><Wand2 className="w-4 h-4" /> Style</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {Object.values(STYLE_PRESETS).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onChange({ ...board, styleId: s.id })}
                    className={`text-left rounded-2xl border-2 p-2 ${board.styleId === s.id ? 'border-ink-900 shadow-edge-sm bg-marigold-100' : 'border-ink-900/15 bg-white'}`}
                  >
                    <div className={`h-10 rounded-xl bg-gradient-to-br ${s.swatch} mb-1.5`} />
                    <div className="text-xs font-extrabold text-ink-900">{s.name}</div>
                    <div className="text-[10px] text-ink-500 leading-tight line-clamp-2">{s.description}</div>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-extrabold text-ink-700 mb-2 flex items-center gap-1.5"><Palette className="w-4 h-4" /> Palet warna</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PALETTES.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => onChange({ ...board, palette: p })}
                    className={`rounded-2xl border-2 p-2 ${board.palette?.name === p.name ? 'border-ink-900 shadow-edge-sm bg-marigold-100' : 'border-ink-900/15 bg-white'}`}
                  >
                    <div className="flex h-7 rounded-lg overflow-hidden border border-ink-900/10">
                      {p.colors.map((c) => <span key={c} className="flex-1" style={{ background: c }} />)}
                    </div>
                    <div className="text-[11px] font-extrabold text-ink-900 mt-1">{p.name}</div>
                  </button>
                ))}
              </div>
              <label className="mt-2 inline-flex items-center gap-2 text-xs font-bold text-ink-700">
                Warna utama custom:
                <input
                  type="color"
                  value={board.palette?.colors?.[0] || '#FFD166'}
                  onChange={(e) => {
                    const colors = [...(board.palette?.colors || PALETTES[0].colors)];
                    colors[0] = e.target.value;
                    onChange({ ...board, palette: { name: 'Custom', colors } });
                  }}
                  className="w-9 h-9 rounded-lg border-2 border-ink-900 cursor-pointer"
                />
              </label>
            </div>
          </div>
        );

      case 'review':
      default:
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                { n: futureCount, l: 'impian' },
                { n: selectedAreas.length, l: 'area hidup' },
                { n: (board.photos || []).length, l: 'foto' }
              ].map((s) => (
                <div key={s.l} className="rounded-2xl bg-white border-2 border-ink-900 shadow-edge-sm py-3">
                  <div className="font-display text-2xl font-extrabold text-ink-900">{s.n}</div>
                  <div className="text-[11px] font-bold text-ink-500">{s.l}</div>
                </div>
              ))}
            </div>
            {futureCount > 0 && onFinishAndMakeRoadmaps && (
              <div className="rounded-2xl bg-leaf-100 border-2 border-ink-900 p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
                <p className="flex-1 text-xs font-semibold text-ink-800 leading-relaxed">
                  <span className="font-extrabold text-ink-900">Mau langsung jalan?</span> Pilih goal yang mau dibuatkan roadmap. Roadmap dibuat satu per satu, lalu dirapikan otomatis ke folder vision ini.
                </p>
                <button
                  type="button"
                  onClick={onFinishAndMakeRoadmaps}
                  className="sm-press shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-leaf-700 hover:bg-leaf-600 text-white text-xs font-extrabold"
                >
                  <MapIcon className="w-3.5 h-3.5" /> Selesai & buat roadmap
                </button>
              </div>
            )}
            {pastCount > 0 && (
              <p className="text-xs font-semibold text-ink-600">
                Kamu juga mencatat {pastCount} resolusi tahun lalu. Tombol "Cek Realistis" di papan akan membandingkannya.
              </p>
            )}
            <div className="lg:hidden">
              <MiniPreview board={board} />
            </div>
          </div>
        );
    }
  };

  return (
    <div className="grid lg:grid-cols-[1fr_300px] gap-5 items-start">
      <div className="min-w-0">
        {/* Progress */}
        <div className="flex items-center justify-between gap-3 mb-3">
          <button type="button" onClick={onCancel} className="text-xs font-extrabold text-ink-500 hover:text-ink-900 inline-flex items-center gap-1">
            <X className="w-3.5 h-3.5" /> Simpan & keluar
          </button>
          <span className="text-[11px] font-extrabold text-ink-600 bg-marigold-100 px-2.5 py-1 rounded-full border border-ink-900/15">
            ✍️ {futureCount} impian ditulis
          </span>
        </div>
        <div className="flex gap-1 mb-5" aria-label={`Langkah ${stepIdx + 1} dari ${STEPS.length}`}>
          {STEPS.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => (i <= stepIdx || selectedAreas.length > 0) && setStepIdx(i)}
              className={`h-2 flex-1 rounded-full border transition-all ${
                i < stepIdx ? 'bg-leaf-500 border-ink-900' : i === stepIdx ? 'bg-marigold-400 border-ink-900' : 'bg-paper-200 border-ink-900/15'
              }`}
              aria-label={s.title}
            />
          ))}
        </div>

        <div key={step.id} className="sm-enter">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-leaf-700 mb-1">
            Langkah {stepIdx + 1} / {STEPS.length}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-ink-900 leading-tight">{step.title}</h2>
          <p className="text-sm text-ink-600 font-medium mt-1 mb-5">{step.hint}</p>
          {renderStep()}
        </div>

        <div className="flex items-center justify-between gap-2 mt-6 pt-4 border-t-2 border-ink-900/10">
          <button
            type="button"
            onClick={() => go(-1)}
            disabled={stepIdx === 0}
            className="sm-press-soft inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white text-xs font-extrabold text-ink-800 disabled:opacity-30"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Kembali
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPreviewMobile(true)}
              className="lg:hidden sm-press-soft inline-flex items-center gap-1 px-3 py-2.5 rounded-full bg-white text-xs font-extrabold text-ink-800"
            >
              <Eye className="w-3.5 h-3.5" /> Intip
            </button>
            {['past', 'photos'].includes(step.id) && (
              <button type="button" onClick={() => go(1)} className="text-xs font-extrabold text-ink-500 hover:text-ink-900 px-2">
                Lewati
              </button>
            )}
            {stepIdx < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => go(1)}
                disabled={!canNext}
                className="sm-press inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-leaf-700 hover:bg-leaf-600 text-white text-xs font-extrabold disabled:opacity-40"
              >
                Lanjut <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onFinish}
                className="sm-press inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-marigold-300 hover:bg-marigold-200 text-ink-900 text-xs font-extrabold"
              >
                <Sparkles className="w-3.5 h-3.5" /> Buka Papanku
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Live preview (desktop) */}
      <aside className="hidden lg:block sticky top-24">
        <p className="text-[10px] font-extrabold uppercase tracking-wider text-ink-500 mb-2">Preview papan (live)</p>
        <MiniPreview board={board} />
      </aside>

      {showPreviewMobile && (
        <div className="lg:hidden fixed inset-0 z-50 bg-ink-900/60 flex items-end" onClick={() => setShowPreviewMobile(false)}>
          <div className="w-full bg-paper-50 rounded-t-3xl border-t-2 border-ink-900 p-4 sm-live-rise" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-extrabold text-ink-700">Preview papan</span>
              <button type="button" onClick={() => setShowPreviewMobile(false)} className="p-1.5 rounded-full hover:bg-paper-200" aria-label="Tutup">
                <X className="w-4 h-4" />
              </button>
            </div>
            <MiniPreview board={board} />
          </div>
        </div>
      )}
    </div>
  );
}

function PastGoalAdder({ areas, onAdd }) {
  const [areaKey, setAreaKey] = useState(areas[0]?.key || LIFE_AREAS[0].key);
  const options = useMemo(() => {
    const keys = new Set(areas.map((a) => a.key));
    return [...areas.map(areaInfo), ...LIFE_AREAS.filter((a) => !keys.has(a.key))];
  }, [areas]);
  return (
    <div className="flex flex-col sm:flex-row gap-2">
      <select
        value={areaKey}
        onChange={(e) => setAreaKey(e.target.value)}
        className="px-3 py-2.5 rounded-2xl border-2 border-ink-900/20 bg-white text-xs font-extrabold outline-none focus:border-ink-900"
      >
        {options.map((a) => (
          <option key={a.key} value={a.key}>
            {a.emoji} {a.label}
          </option>
        ))}
      </select>
      <div className="flex-1">
        <GoalInput placeholder="Resolusi tahun lalu, lalu Enter" onAdd={(t) => onAdd(areaKey, t)} />
      </div>
    </div>
  );
}
