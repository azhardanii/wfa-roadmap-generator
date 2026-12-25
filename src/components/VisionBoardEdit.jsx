import React, { useRef, useState } from 'react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { GripVertical, ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Trash2, Plus, History, Camera, Sparkles, Palette, Smile, X } from 'lucide-react';
import FloatingPanel from './FloatingPanel';
import { PhotoUploader, PastGoalAdder, PERIOD_STATUS, StylePicker } from './VisionWizard';
import { LIFE_AREAS, VISION_MOODS, CUSTOM_AREA_EMOJIS, CUSTOM_AREA_MAX_LABEL, areaInfo, boardAreaInfo, isCustomAreaKey, textOn } from '../services/visionImageGen';
import { addGoal, updateGoal, removeGoal, addCustomArea, removeArea, renameCustomArea, toggleArea, MAX_CUSTOM_AREAS, MAX_PHOTOS } from '../services/visionOps';

const editCard = 'rounded-3xl bg-paper-50 border-2 border-dashed border-ink-900/40 p-4 space-y-3';
const cardTitle = 'font-display text-base font-extrabold text-ink-900 flex items-center gap-2';
const field = 'w-full rounded-xl border-2 border-ink-900/20 bg-white px-3 py-2 text-sm font-bold text-ink-900 outline-none focus:border-ink-900';
const iconBtn = 'w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-ink-700 hover:bg-paper-200 hover:text-ink-900 disabled:opacity-30 disabled:cursor-not-allowed';

export function EditHeader({ board, onUpdate, titleColor, kickerColor, palette }) {
  const moodRef = useRef(null);
  const [moodOpen, setMoodOpen] = useState(false);
  const words = board.words?.length ? board.words : ['', '', ''];
  return (
    <div className="min-w-0 flex-1 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="edit-year" className="text-[11px] font-extrabold uppercase tracking-[0.2em]" style={{ color: kickerColor }}>
          Vision Board
        </label>
        <input
          id="edit-year"
          type="number"
          value={board.year}
          onChange={(e) => onUpdate({ ...board, year: Number(e.target.value) || board.year })}
          className="w-24 rounded-lg border-2 border-ink-900/25 bg-white/90 px-2 py-1 text-xs font-extrabold text-ink-900 outline-none focus:border-ink-900"
        />
      </div>
      <div className="flex items-center gap-2">
        <label htmlFor="edit-title" className="sr-only">
          Judul vision board
        </label>
        <input
          id="edit-title"
          value={board.title}
          maxLength={60}
          onChange={(e) => onUpdate({ ...board, title: e.target.value.slice(0, 60) })}
          placeholder="Judul vision board"
          className="min-w-0 flex-1 rounded-2xl border-2 border-dashed border-ink-900/40 bg-white/70 px-3 py-1.5 font-display text-2xl sm:text-4xl font-extrabold leading-tight outline-none focus:border-ink-900 focus:border-solid"
          style={{ color: titleColor }}
        />
        <div ref={moodRef}>
          <button
            type="button"
            onClick={() => setMoodOpen((v) => !v)}
            aria-expanded={moodOpen}
            aria-label={`Emoji tahun ini: ${board.moodEmoji}. Ganti`}
            className="w-12 h-12 rounded-2xl border-2 border-dashed border-ink-900/40 bg-white/70 text-2xl flex items-center justify-center hover:border-ink-900"
          >
            {board.moodEmoji || <Smile className="w-5 h-5" aria-hidden="true" />}
          </button>
        </div>
        <FloatingPanel anchorRef={moodRef} open={moodOpen} onClose={() => setMoodOpen(false)} label="Emoji tahun ini" className="w-60 rounded-2xl bg-white border-2 border-ink-900 shadow-pop p-2">
          <div className="grid grid-cols-4 gap-1.5">
            {VISION_MOODS.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={board.moodEmoji === m}
                onClick={() => {
                  onUpdate({ ...board, moodEmoji: m });
                  setMoodOpen(false);
                }}
                className={`h-11 rounded-xl text-2xl border-2 ${board.moodEmoji === m ? 'bg-marigold-200 border-ink-900' : 'bg-paper-50 border-transparent hover:border-ink-900/30'}`}
              >
                {m}
              </button>
            ))}
          </div>
        </FloatingPanel>
      </div>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">3 kata tahun ini</legend>
        {[0, 1, 2].map((i) => (
          <input
            key={i}
            aria-label={`Kata ke-${i + 1}`}
            value={words[i] || ''}
            onChange={(e) => {
              const next = [...words];
              next[i] = e.target.value.slice(0, 20);
              onUpdate({ ...board, words: next });
            }}
            placeholder={['Tenang', 'Berani', 'Bertumbuh'][i]}
            className="w-32 rounded-full border-2 border-dashed border-ink-900/50 px-3 py-1 text-center font-display text-sm font-extrabold outline-none focus:border-solid focus:border-ink-900 placeholder:text-ink-900/40"
            style={{ background: palette[i % 3], color: textOn(palette[i % 3]) }}
          />
        ))}
      </fieldset>
    </div>
  );
}

function EditableGoal({ board, goal, tint, onUpdate, onRemove }) {
  return (
    <div className="rounded-xl border-2 border-ink-900/70 p-2 space-y-1.5" style={{ background: tint }}>
      <label className="sr-only" htmlFor={`goal-${goal.id}`}>
        Teks impian
      </label>
      <textarea
        id={`goal-${goal.id}`}
        value={goal.text}
        rows={2}
        maxLength={160}
        onChange={(e) => onUpdate(updateGoal(board, goal.id, { text: e.target.value.slice(0, 160) }))}
        className="w-full resize-none rounded-lg border-2 border-transparent bg-white/70 px-2 py-1 text-xs sm:text-[13px] font-bold text-ink-900 outline-none focus:border-ink-900"
      />
      <div className="flex items-center gap-1">
        <div className="flex rounded-full border-2 border-ink-900/15 bg-white/80 p-0.5" role="group" aria-label="Jenis impian">
          {['resolusi', 'wishlist'].map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={(goal.kind || 'resolusi') === k}
              onClick={() => onUpdate(updateGoal(board, goal.id, { kind: k }))}
              className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold capitalize ${(goal.kind || 'resolusi') === k ? 'bg-ink-900 text-white' : 'text-ink-600 hover:text-ink-900'}`}
            >
              {k}
            </button>
          ))}
        </div>
        <button type="button" onClick={onRemove} className={`${iconBtn} ml-auto hover:bg-coral-100 hover:text-coral-600`} aria-label={`Hapus impian ${goal.text}`}>
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function GoalAdder({ onAdd }) {
  const [text, setText] = useState('');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        onAdd(text);
        setText('');
      }}
      className="flex gap-1.5"
    >
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Impian baru, lalu Enter" aria-label="Impian baru" className={`${field} py-1.5 text-xs`} />
      <button type="submit" disabled={!text.trim()} className="sm-press shrink-0 w-9 rounded-xl bg-marigold-300 text-ink-900 flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed" aria-label="Tambah impian">
        <Plus className="w-4 h-4" aria-hidden="true" />
      </button>
    </form>
  );
}

export function AreaEditCard({ board, area, palette, tints, onUpdate, onConfirm, moves, onMove }) {
  const meta = areaInfo(area);
  const custom = isCustomAreaKey(area.key);
  const goals = (area.goals || []).filter((g) => (g.period || 'mendatang') !== 'lalu');
  const drag = useDraggable({ id: area.key });
  const drop = useDroppable({ id: `before:${area.key}` });
  const setRef = (node) => {
    drag.setNodeRef(node);
    drop.setNodeRef(node);
  };
  const style = drag.transform ? { transform: `translate3d(${drag.transform.x}px, ${drag.transform.y}px, 0)`, zIndex: 40 } : undefined;

  const askRemove = () => {
    const run = () => onUpdate(removeArea(board, area.key));
    if (!(area.goals || []).length || !onConfirm) return run();
    onConfirm({
      title: `Hapus area ${meta.label}?`,
      message: `Area ini beserta ${(area.goals || []).length} impian di dalamnya akan dihapus dari papan. Roadmap yang sudah dibuat tidak ikut terhapus.`,
      onConfirm: run
    });
  };

  return (
    <section
      ref={setRef}
      style={style}
      aria-label={`Area ${meta.label}`}
      className={`relative rounded-3xl bg-white/90 border-2 p-3.5 space-y-3 ${drag.isDragging ? 'border-ink-900 shadow-pop opacity-90' : 'border-ink-900/70'} ${drop.isOver && !drag.isDragging ? 'ring-4 ring-marigold-400' : ''}`}
    >
      {drop.isOver && !drag.isDragging && <span className="absolute -top-2.5 left-4 right-4 h-1 rounded-full bg-marigold-500" aria-hidden="true" />}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          {...drag.listeners}
          {...drag.attributes}
          className="w-9 h-9 shrink-0 rounded-xl border-2 border-ink-900/20 bg-paper-100 flex items-center justify-center text-ink-700 cursor-grab active:cursor-grabbing touch-none hover:border-ink-900"
          aria-label={`Seret untuk memindah area ${meta.label}`}
          title="Seret untuk memindah"
        >
          <GripVertical className="w-4 h-4" aria-hidden="true" />
        </button>
        <span className="w-9 h-9 shrink-0 rounded-xl border-2 border-ink-900 flex items-center justify-center text-lg" style={{ background: palette[2] }} aria-hidden="true">
          {meta.emoji}
        </span>
        {custom ? (
          <input
            aria-label="Nama area"
            value={area.label || ''}
            maxLength={CUSTOM_AREA_MAX_LABEL}
            onChange={(e) => onUpdate(renameCustomArea(board, area.key, { label: e.target.value }))}
            size={1} className="min-w-0 w-0 flex-1 rounded-lg border-2 border-dashed border-ink-900/30 bg-white px-2 py-1 font-display text-base font-extrabold text-ink-900 outline-none focus:border-solid focus:border-ink-900"
          />
        ) : (
          <h2 className="min-w-0 flex-1 truncate font-display text-lg font-extrabold text-ink-900">{meta.label}</h2>
        )}
        <button type="button" onClick={askRemove} className={`${iconBtn} hover:bg-coral-100 hover:text-coral-600`} aria-label={`Hapus area ${meta.label}`}>
          <Trash2 className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      <div className="flex items-center gap-0.5 rounded-full bg-paper-100 px-1 w-fit" role="group" aria-label={`Pindahkan area ${meta.label}`}>
        <button type="button" disabled={!moves.left} onClick={() => onMove('left')} className={iconBtn} aria-label="Pindah ke kolom kiri">
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <button type="button" disabled={!moves.up} onClick={() => onMove('up')} className={iconBtn} aria-label="Pindah ke atas">
          <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <button type="button" disabled={!moves.down} onClick={() => onMove('down')} className={iconBtn} aria-label="Pindah ke bawah">
          <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <button type="button" disabled={!moves.right} onClick={() => onMove('right')} className={iconBtn} aria-label="Pindah ke kolom kanan">
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
      <div className="space-y-2">
        {goals.map((g, i) => (
          <EditableGoal
            key={g.id}
            board={board}
            goal={g}
            tint={tints[i % tints.length]}
            onUpdate={onUpdate}
            onRemove={() => {
              const run = () => onUpdate(removeGoal(board, g.id));
              if (!g.roadmapId || !onConfirm) return run();
              onConfirm({ title: 'Hapus impian?', message: `"${g.text}" akan dihapus. Roadmap-nya tetap ada di daftar Roadmap.`, onConfirm: run });
            }}
          />
        ))}
        {!goals.length && <p className="text-[11px] font-semibold text-ink-600">Belum ada impian di area ini.</p>}
      </div>
      <GoalAdder onAdd={(t) => onUpdate(addGoal(board, area.key, t))} />
    </section>
  );
}

export function ColumnDropEnd({ col, active }) {
  const { isOver, setNodeRef } = useDroppable({ id: `end:${col}` });
  return (
    <div
      ref={setNodeRef}
      aria-hidden="true"
      className={`rounded-2xl border-2 border-dashed text-center text-[11px] font-bold transition-all ${active ? 'min-h-[64px] py-5' : 'min-h-0 py-0 border-transparent'} ${isOver ? 'border-ink-900 bg-marigold-100 text-ink-900' : active ? 'border-ink-900/25 text-ink-500' : ''}`}
    >
      {active ? 'Taruh di sini' : null}
    </div>
  );
}

export function AddAreaCard({ board, onUpdate }) {
  const [label, setLabel] = useState('');
  const [emoji, setEmoji] = useState(CUSTOM_AREA_EMOJIS[0]);
  const [error, setError] = useState('');
  const present = new Set((board.areas || []).map((a) => a.key));
  const missing = LIFE_AREAS.filter((a) => !present.has(a.key));
  const customCount = (board.areas || []).filter((a) => isCustomAreaKey(a.key)).length;
  return (
    <section className={editCard} aria-labelledby="add-area-title">
      <h3 id="add-area-title" className={cardTitle}>
        <Plus className="w-4 h-4" aria-hidden="true" /> Tambah area hidup
      </h3>
      {missing.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {missing.map((a) => (
            <button key={a.key} type="button" onClick={() => onUpdate(toggleArea(board, a.key))} className="px-3 py-1.5 rounded-full border-2 border-ink-900/20 bg-white text-xs font-extrabold text-ink-800 hover:border-ink-900">
              + {a.emoji} {a.label}
            </button>
          ))}
        </div>
      )}
      {customCount < MAX_CUSTOM_AREAS ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const res = addCustomArea(board, label, emoji);
            if (res.error) return setError(res.error);
            onUpdate(res.board);
            setLabel('');
            setError('');
          }}
        >
          <label className="flex-1 min-w-[180px] text-[11px] font-extrabold text-ink-700">
            Area buatanmu
            <input value={label} maxLength={CUSTOM_AREA_MAX_LABEL} onChange={(e) => setLabel(e.target.value)} placeholder="Contoh: Parenting" className={`${field} mt-1`} />
          </label>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Ikon area">
            {CUSTOM_AREA_EMOJIS.slice(0, 6).map((em) => (
              <button key={em} type="button" aria-pressed={emoji === em} aria-label={`Ikon ${em}`} onClick={() => setEmoji(em)} className={`w-9 h-9 rounded-xl border-2 text-base ${emoji === em ? 'border-ink-900 bg-marigold-200' : 'border-ink-900/15 bg-white'}`}>
                {em}
              </button>
            ))}
          </div>
          <button type="submit" disabled={!label.trim()} className="sm-press h-10 px-4 rounded-full bg-ink-900 text-white text-xs font-extrabold disabled:opacity-40 disabled:cursor-not-allowed">
            Tambah
          </button>
          {error && (
            <p className="basis-full text-[11px] font-bold text-coral-600" role="alert">
              {error}
            </p>
          )}
        </form>
      ) : (
        <p className="text-[11px] font-semibold text-ink-600">Sudah {MAX_CUSTOM_AREAS} area buatan sendiri, batas per papan.</p>
      )}
    </section>
  );
}

export function PastCard({ board, onUpdate }) {
  const areas = board.areas || [];
  const pastGoals = areas.flatMap((a) => (a.goals || []).filter((g) => g.period === 'lalu').map((g) => ({ ...g, areaKey: a.key })));
  return (
    <section className={editCard} aria-labelledby="past-title">
      <h3 id="past-title" className={cardTitle}>
        <History className="w-4 h-4" aria-hidden="true" /> Tengok ke belakang
        <span className="text-[10px] font-bold text-ink-600">opsional</span>
      </h3>
      <p className="text-xs font-semibold text-ink-600">Resolusi tahun lalu dan statusnya. Muncul di bagian Refleksi di bawah papan.</p>
      <PastGoalAdder areas={areas} onAdd={(areaKey, text) => onUpdate(addGoal(board, areaKey, text, { period: 'lalu' }))} />
      {pastGoals.length > 0 && (
        <ul className="space-y-1.5">
          {pastGoals.map((g) => (
            <li key={g.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-white border border-ink-900/10 px-3 py-2">
              <span className="text-xs font-bold text-ink-900 flex-1 min-w-[140px]">
                {boardAreaInfo(board, g.areaKey).emoji} {g.text}
              </span>
              <div className="flex gap-1" role="group" aria-label="Status">
                {PERIOD_STATUS.map((s) => (
                  <button key={s.id} type="button" aria-pressed={g.status === s.id} onClick={() => onUpdate(updateGoal(board, g.id, { status: s.id }))} className={`px-2 py-1 rounded-full border text-[10px] font-extrabold ${g.status === s.id ? s.cls : 'bg-white border-ink-900/15 text-ink-600'}`}>
                    {s.label}
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => onUpdate(removeGoal(board, g.id))} className={`${iconBtn} hover:bg-coral-100 hover:text-coral-600`} aria-label={`Hapus ${g.text}`}>
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <PhotoUploader board={board} role="lalu" onChange={onUpdate} label="Foto resolusi lama" compact />
    </section>
  );
}

export function PhotosCard({ board, onUpdate }) {
  return (
    <section className={editCard} aria-labelledby="photos-title">
      <h3 id="photos-title" className={cardTitle}>
        <Camera className="w-4 h-4" aria-hidden="true" /> Foto di papan
        <span className="text-[10px] font-bold text-ink-600">opsional</span>
      </h3>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="space-y-1.5">
          <p className="text-[11px] font-extrabold text-ink-700">Tulisan tangan resolusi</p>
          <PhotoUploader board={board} role="mendatang" onChange={onUpdate} label="Foto kertas resolusi" compact />
        </div>
        <div className="space-y-1.5">
          <p className="text-[11px] font-extrabold text-ink-700 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" /> Foto inspirasi
          </p>
          <PhotoUploader board={board} role="inspirasi" onChange={onUpdate} label="Foto inspirasi" compact />
        </div>
      </div>
      <p className="text-[11px] font-semibold text-ink-600">Maks {MAX_PHOTOS} foto. Ketuk ikon potong untuk mengatur bagian foto yang tampil.</p>
    </section>
  );
}

export function StyleCard({ board, onUpdate }) {
  return (
    <section className={editCard} aria-labelledby="style-title">
      <h3 id="style-title" className={cardTitle}>
        <Palette className="w-4 h-4" aria-hidden="true" /> Gaya & palet warna
      </h3>
      <p className="text-xs font-semibold text-ink-600">Palet langsung mengubah warna papan. Gaya dipakai untuk prompt gambar AI.</p>
      <StylePicker board={board} onChange={onUpdate} />
    </section>
  );
}

