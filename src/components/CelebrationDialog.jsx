import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import confetti from 'canvas-confetti';
import { X } from 'lucide-react';
import { MOODS } from '../services/insights';
import { diffDays, todayYMD, toYMD } from '../services/timeframe';
import EnergyCost from './EnergyCost';
import AiWorking from './AiWorking';

const COLORS = ['#22A06B', '#7FD8AE', '#FFD166', '#F08060', '#FFFDF7'];

function burst(kind) {
  const base = { disableForReducedMotion: true, colors: COLORS, zIndex: 60 };
  if (kind === 'roadmap') {
    confetti({ ...base, particleCount: 80, angle: 60, spread: 70, origin: { x: 0, y: 0.75 } });
    confetti({ ...base, particleCount: 80, angle: 120, spread: 70, origin: { x: 1, y: 0.75 } });
    setTimeout(() => confetti({ ...base, particleCount: 120, spread: 100, origin: { y: 0.45 } }), 350);
  } else {
    confetti({ ...base, particleCount: 70, spread: 75, origin: { y: 0.6 } });
  }
}

function Stat({ value, label }) {
  return (
    <div className="rounded-2xl bg-white border-2 border-ink-900/10 px-2 py-2 text-center">
      <p className="font-display text-xl font-extrabold text-ink-900 leading-none tabular-nums">{value}</p>
      <p className="mt-1 text-[10px] font-bold text-ink-600">{label}</p>
    </div>
  );
}

export default function CelebrationDialog({ celebration: c, onRequestInsight, onOpenRoadmap, onNewRoadmap, onClose }) {
  const [mood, setMood] = useState('');
  const [note, setNote] = useState('');
  const [state, setState] = useState('offer');
  const [error, setError] = useState('');
  const boxRef = useRef(null);
  const isRoadmap = c.kind === 'roadmap';

  useEffect(() => {
    burst(c.kind);
    boxRef.current?.focus();
  }, [c.kind]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && state !== 'loading' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, state]);

  const today = todayYMD();
  const daysTaken = c.createdAt ? Math.max(1, diffDays(toYMD(new Date(c.createdAt)), today) + 1) : null;
  const earlyBy = c.timeframe?.end ? diffDays(today, c.timeframe.end) : 0;
  const leftSteps = Math.max(0, c.stepCount - c.doneSteps);

  const submit = async () => {
    if (!mood) {
      setError('Pilih dulu emoji yang paling mewakili perasaanmu.');
      return;
    }
    setError('');
    setState('loading');
    try {
      await onRequestInsight(c.roadmapId, c.stepId, { mood, note: note.trim() });
      setState('done');
    } catch (err) {
      setState('offer');
      setError(err?.name === 'QuotaError' ? 'Energy belum cukup untuk insight. Tidak apa-apa, fasemu tetap tercatat tuntas.' : err?.message || 'Gagal meminta insight.');
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
      <button type="button" className="absolute inset-0 bg-ink-900/55 backdrop-blur-[2px]" aria-label="Tutup" onClick={() => state !== 'loading' && onClose()} />
      <div
        ref={boxRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="celebrate-title"
        className="sm-enter relative w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-paper-50 border-2 border-ink-900 shadow-pop outline-none"
      >
        <button
          type="button"
          onClick={onClose}
          disabled={state === 'loading'}
          className="absolute right-3 top-3 z-10 p-2 rounded-full bg-paper-50/90 hover:bg-paper-200 text-ink-500 disabled:opacity-40 disabled:cursor-not-allowed"
          aria-label="Tutup"
        >
          <X className="w-4 h-4" />
        </button>

        <div className={`px-5 pt-6 pb-5 text-center ${isRoadmap ? 'bg-gradient-to-b from-marigold-100 to-paper-50' : 'bg-gradient-to-b from-leaf-100 to-paper-50'}`}>
          <span className="sm-check-stamp inline-flex w-16 h-16 items-center justify-center rounded-3xl bg-white border-2 border-ink-900 shadow-edge-sm text-4xl" aria-hidden="true">
            {isRoadmap ? '🏆' : '🎉'}
          </span>
          <p className="mt-3 text-xs font-extrabold text-leaf-700">
            {isRoadmap ? 'Garis finish tercapai' : `Fase ${c.stepIndex + 1} dari ${c.stepCount} tuntas`}
          </p>
          <h2 id="celebrate-title" className="font-display text-2xl font-extrabold text-ink-900 leading-tight mt-1 px-6">
            {isRoadmap ? c.roadmapTitle : c.stepTitle}
          </h2>
          <p className="mt-2 text-sm font-semibold text-ink-600 leading-relaxed">
            {isRoadmap
              ? 'Kamu menuntaskan semuanya. Ini bukan hal kecil, nikmati dulu momennya.'
              : leftSteps === 0
              ? 'Semua fase sudah beres.'
              : c.nextStepTitle
              ? `Tinggal ${leftSteps} fase lagi. Berikutnya: ${c.nextStepTitle}.`
              : `Tinggal ${leftSteps} fase lagi menuju garis finish.`}
          </p>

          {isRoadmap && (
            <div className="mt-4 grid grid-cols-3 gap-2">
              <Stat value={c.taskCount} label="tugas selesai" />
              <Stat value={c.stepCount} label="fase dilewati" />
              <Stat value={daysTaken ?? '-'} label="hari perjalanan" />
            </div>
          )}
          {isRoadmap && earlyBy > 0 && <p className="mt-2.5 text-xs font-extrabold text-leaf-700">Selesai {earlyBy} hari lebih cepat dari target.</p>}
          {isRoadmap && c.fromVision && <p className="mt-1 text-xs font-bold text-ink-600">Impianmu di vision board ikut ditandai tercapai.</p>}
        </div>

        <div className="px-5 pb-5">
          {state === 'loading' ? (
            <AiWorking title="ARA sedang membaca perjalananmu di fase ini..." hints={['Melihat tugas yang kamu tuntaskan', 'Membaca perasaanmu', 'Menyiapkan saran berikutnya']} />
          ) : state === 'done' ? (
            <div className="rounded-2xl bg-leaf-100 border-2 border-ink-900/10 p-4 text-center">
              <p className="text-sm font-extrabold text-ink-900">Insight siap.</p>
              <p className="text-xs font-semibold text-ink-600 mt-1">Sudah tersimpan di kartu fase "{c.stepTitle}".</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" onClick={onClose} className="sm-press-soft rounded-full bg-white py-2.5 text-xs font-extrabold text-ink-800">
                  Tutup
                </button>
                <button type="button" onClick={() => onOpenRoadmap(c.roadmapId)} className="sm-press rounded-full bg-ink-900 py-2.5 text-xs font-extrabold text-white">
                  Lihat insight
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="rounded-2xl border-2 border-dashed border-ink-900/25 bg-white/70 p-4">
                <p className="text-sm font-extrabold text-ink-900">{isRoadmap ? 'Tutup perjalanan ini dengan catatan dari ARA' : 'Hadiah kecil untuk fase ini'}</p>
                <p className="text-xs font-semibold text-ink-600 mt-1 leading-relaxed">
                  Gimana rasanya? Pilih satu, lalu ARA bacakan perjalananmu dan siapkan saran untuk langkah berikutnya.
                </p>
                <div className="mt-3 grid grid-cols-6 gap-1.5" role="radiogroup" aria-label="Pilih perasaan">
                  {MOODS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={mood === m.id}
                      aria-label={m.label}
                      title={m.label}
                      onClick={() => {
                        setMood(m.id);
                        setError('');
                      }}
                      className={`h-11 flex items-center justify-center rounded-xl border-2 text-2xl transition-transform ${
                        mood === m.id ? 'bg-marigold-200 border-ink-900 -translate-y-0.5' : 'bg-white border-ink-900/15 hover:border-ink-900/50'
                      }`}
                    >
                      <span aria-hidden="true">{m.emoji}</span>
                    </button>
                  ))}
                </div>
                {mood && (
                  <div className="mt-3">
                    <label htmlFor="celebrate-note" className="block text-[11px] font-extrabold text-ink-700 mb-1">
                      Ada cerita atau kendala? (boleh dikosongkan)
                    </label>
                    <textarea
                      id="celebrate-note"
                      rows={2}
                      value={note}
                      onChange={(e) => setNote(e.target.value.slice(0, 500))}
                      className="w-full text-xs px-3 py-2 rounded-xl border-2 border-ink-900/20 focus:border-ink-900 outline-none bg-white resize-none"
                    />
                  </div>
                )}
                {error && (
                  <p className="mt-2 text-[11px] font-bold text-coral-600" role="alert">
                    {error}
                  </p>
                )}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" onClick={onClose} className="sm-press-soft rounded-full bg-paper-200 hover:bg-paper-300 py-3 text-sm font-extrabold text-ink-800">
                  Nanti saja
                </button>
                <button type="button" onClick={submit} className="sm-press inline-flex items-center justify-center gap-1.5 rounded-full bg-ink-900 py-3 text-sm font-extrabold text-white">
                  Minta insight
                  <EnergyCost action="phase_insight" tone="dark" />
                </button>
              </div>
              {isRoadmap && (
                <button type="button" onClick={onNewRoadmap} className="mt-2 w-full rounded-full py-2.5 text-xs font-extrabold text-leaf-700 hover:bg-leaf-100">
                  Mulai roadmap berikutnya
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
