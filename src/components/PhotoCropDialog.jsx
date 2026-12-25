import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Minus, Plus, Move, RotateCcw } from 'lucide-react';
import { useImage } from './VisionPhoto';
import { DEFAULT_CROP, MAX_ZOOM, cleanCrop, cropImageStyle, panCrop } from '../services/photoCrop';

const STEP = 4;

export default function PhotoCropDialog({ imageId, initialCrop, title = 'Atur posisi foto', onSave, onClose }) {
  const { url, w, h } = useImage(imageId);
  const [crop, setCrop] = useState(() => cleanCrop(initialCrop));
  const frameRef = useRef(null);
  const drag = useRef(null);
  const pointers = useRef(new Map());

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey, true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  useEffect(() => {
    frameRef.current?.focus();
  }, [url]);

  const frameSize = () => {
    const r = frameRef.current?.getBoundingClientRect();
    return { fw: r?.width || 1, fh: r?.height || 1 };
  };

  const pan = (dx, dy) => {
    const { fw, fh } = frameSize();
    setCrop((c) => panCrop(c, dx, dy, fw, fh, w, h));
  };

  const zoomTo = (z) => setCrop((c) => cleanCrop({ ...c, zoom: z }));

  const onPointerDown = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      drag.current = { pinch: Math.hypot(a.x - b.x, a.y - b.y), zoom: crop.zoom };
    } else {
      drag.current = { x: e.clientX, y: e.clientY };
    }
  };

  const onPointerMove = (e) => {
    if (!pointers.current.has(e.pointerId) || !drag.current) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (drag.current.pinch && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      zoomTo((drag.current.zoom * dist) / drag.current.pinch);
      return;
    }
    if (drag.current.pinch) return;
    const dx = e.clientX - drag.current.x;
    const dy = e.clientY - drag.current.y;
    drag.current = { x: e.clientX, y: e.clientY };
    pan(dx, dy);
  };

  const onPointerUp = (e) => {
    pointers.current.delete(e.pointerId);
    drag.current = pointers.current.size === 1 ? { ...[...pointers.current.values()][0] } : null;
  };

  const onKeyDown = (e) => {
    const { fw } = frameSize();
    const px = (fw * STEP) / 100;
    const moves = { ArrowLeft: [px, 0], ArrowRight: [-px, 0], ArrowUp: [0, px], ArrowDown: [0, -px] };
    if (moves[e.key]) {
      e.preventDefault();
      pan(...moves[e.key]);
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      zoomTo(crop.zoom + 0.1);
    } else if (e.key === '-') {
      e.preventDefault();
      zoomTo(crop.zoom - 0.1);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center bg-ink-900/70 p-0 sm:p-4" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="crop-title" className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-pop p-4 sm:p-5 sm-live-rise">
        <div className="flex items-center justify-between gap-2">
          <h2 id="crop-title" className="font-display text-lg font-extrabold text-ink-900">
            {title}
          </h2>
          <button type="button" onClick={onClose} className="w-10 h-10 rounded-full hover:bg-paper-200 flex items-center justify-center text-ink-700" aria-label="Tutup">
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <p className="mt-1 text-xs font-semibold text-ink-600">Geser foto untuk memilih bagian yang tampil di papan. Perbesar kalau perlu.</p>

        <div
          ref={frameRef}
          tabIndex={0}
          role="application"
          aria-label="Area foto. Seret atau pakai tombol panah untuk menggeser, plus dan minus untuk zoom."
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={(e) => zoomTo(crop.zoom - e.deltaY * 0.002)}
          onKeyDown={onKeyDown}
          className="relative mt-3 mx-auto w-full max-w-[340px] aspect-square overflow-hidden rounded-2xl border-2 border-ink-900 bg-paper-200 cursor-grab active:cursor-grabbing touch-none select-none focus:outline-none focus-visible:ring-4 focus-visible:ring-marigold-400"
        >
          {url && w && h ? (
            <img src={url} alt="" draggable={false} className="pointer-events-none" style={cropImageStyle(w, h, crop)} />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-xs font-bold text-ink-600">Memuat foto...</div>
          )}
          <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3" aria-hidden="true">
            {Array.from({ length: 9 }).map((_, i) => (
              <span key={i} className="border border-white/40" />
            ))}
          </div>
          <span className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-full bg-ink-900/70 px-2.5 py-1 text-[10px] font-bold text-white" aria-hidden="true">
            <Move className="w-3 h-3" /> Seret untuk menggeser
          </span>
        </div>

        <div className="mt-4 flex items-center gap-2">
          <button type="button" onClick={() => zoomTo(crop.zoom - 0.25)} disabled={crop.zoom <= 1} className="w-10 h-10 shrink-0 rounded-full border-2 border-ink-900/20 bg-white flex items-center justify-center hover:border-ink-900 disabled:opacity-40 disabled:cursor-not-allowed" aria-label="Perkecil">
            <Minus className="w-4 h-4" aria-hidden="true" />
          </button>
          <label htmlFor="crop-zoom" className="sr-only">
            Zoom
          </label>
          <input id="crop-zoom" type="range" min={1} max={MAX_ZOOM} step={0.01} value={crop.zoom} onChange={(e) => zoomTo(Number(e.target.value))} className="flex-1 accent-ink-900 cursor-pointer" />
          <button type="button" onClick={() => zoomTo(crop.zoom + 0.25)} disabled={crop.zoom >= MAX_ZOOM} className="w-10 h-10 shrink-0 rounded-full border-2 border-ink-900/20 bg-white flex items-center justify-center hover:border-ink-900 disabled:opacity-40 disabled:cursor-not-allowed" aria-label="Perbesar">
            <Plus className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setCrop(DEFAULT_CROP)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-extrabold text-ink-700 hover:bg-paper-200">
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> Pusatkan
          </button>
          <div className="ml-auto flex items-center gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-full text-xs font-extrabold text-ink-700 hover:bg-paper-200">
              Batal
            </button>
            <button type="button" onClick={() => onSave(cleanCrop(crop))} className="sm-press px-5 py-2 rounded-full bg-ink-900 text-white text-xs font-extrabold hover:bg-ink-800">
              Simpan posisi
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
