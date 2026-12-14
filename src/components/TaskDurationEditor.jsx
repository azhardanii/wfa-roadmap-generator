import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays, Minus, Plus, RotateCcw, X, Lock } from 'lucide-react';
import { addDays, daysInclusive, formatDate, formatRange, manualDaysOf } from '../services/timeframe';

/**
 * Small chip showing a task's planned dates. Click to change how many days the task takes.
 * Tasks run one after another inside their phase, so the next tasks move with it.
 */
export default function TaskDurationEditor({ task, onChange, align = 'left', compact = false }) {
  const [open, setOpen] = useState(false);
  const days = task.plannedStart && task.plannedEnd ? daysInclusive(task.plannedStart, task.plannedEnd) : 0;
  const [draft, setDraft] = useState(days || 1);
  const ref = useRef(null);
  const manual = manualDaysOf(task) > 0;

  useEffect(() => {
    if (open) setDraft(days || 1);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  if (!task.plannedStart || !task.plannedEnd) return null;

  const label = task.plannedStart === task.plannedEnd ? formatDate(task.plannedStart, { year: false }) : formatRange(task.plannedStart, task.plannedEnd);
  const clamp = (n) => Math.min(365, Math.max(1, Math.round(Number(n) || 1)));
  const save = (value) => {
    onChange(value);
    setOpen(false);
  };

  return (
    <span ref={ref} className="relative inline-flex">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border font-bold transition-colors ${
          compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-[10px]'
        } ${open ? 'bg-ink-900 border-ink-900 text-white' : manual ? 'bg-marigold-100 border-marigold-400 text-ink-800 hover:border-ink-900' : 'bg-paper-100 border-ink-900/15 text-ink-600 hover:border-ink-900 hover:text-ink-900'}`}
        title="Ubah durasi tugas"
        aria-expanded={open}
      >
        {manual ? <Lock className="w-2.5 h-2.5" /> : <CalendarDays className="w-2.5 h-2.5" />}
        {label} · {days} hr
      </button>

      {open && (
        <div
          className={`absolute z-40 top-full mt-1.5 w-64 rounded-2xl bg-white border-2 border-ink-900 shadow-pop p-3 space-y-2.5 sm-live-pop ${align === 'right' ? 'right-0' : 'left-0'}`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-extrabold text-ink-900">Durasi tugas</p>
            <button type="button" onClick={() => setOpen(false)} className="p-0.5 text-ink-400 hover:text-ink-900" aria-label="Tutup">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setDraft((d) => clamp(d - 1))} className="sm-press-soft w-8 h-8 rounded-full bg-white flex items-center justify-center" aria-label="Kurangi satu hari">
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              type="number"
              min={1}
              max={365}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={(e) => setDraft(clamp(e.target.value))}
              onKeyDown={(e) => e.key === 'Enter' && save(clamp(draft))}
              className="w-16 text-center px-2 py-1.5 rounded-xl border-2 border-ink-900 font-display text-lg font-extrabold outline-none"
              aria-label="Jumlah hari"
            />
            <span className="text-xs font-bold text-ink-600">hari</span>
            <button type="button" onClick={() => setDraft((d) => clamp(Number(d) + 1))} className="sm-press-soft w-8 h-8 rounded-full bg-white flex items-center justify-center ml-auto" aria-label="Tambah satu hari">
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[10px] font-semibold text-ink-500 leading-snug">
            Jadi <b className="text-ink-800">{formatRange(task.plannedStart, addDays(task.plannedStart, clamp(draft) - 1))}</b>. Tugas sesudahnya di fase ini ikut bergeser; kalau
            fase jadi lebih panjang, fase berikutnya dan tanggal selesai roadmap ikut mundur.
          </p>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => save(clamp(draft))} className="sm-press px-3 py-1.5 rounded-full bg-leaf-700 hover:bg-leaf-600 text-white text-[11px] font-extrabold">
              Simpan
            </button>
            {manual && (
              <button type="button" onClick={() => save(null)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-paper-200 text-[11px] font-bold text-ink-800 hover:bg-paper-300">
                <RotateCcw className="w-3 h-3" /> Atur otomatis
              </button>
            )}
          </div>
        </div>
      )}
    </span>
  );
}
