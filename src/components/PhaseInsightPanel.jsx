import React, { useState } from 'react';
import {
  Sparkles,
  Loader2,
  X,
  Compass,
  Heart,
  ThumbsUp,
  AlertTriangle,
  Route,
  Zap,
  History
} from 'lucide-react';
import { MOODS, moodById } from '../services/insights';
import {
  InsightSection,
  InsightList,
  InsightDropdown,
  formatInsightDate
} from './InsightBlocks';
import EnergyCost from './EnergyCost';
import AiWorking from './AiWorking';

const OPEN_KEY = (id) => `jalur_phase_insight_open_${id}`;
const readOpen = (id) => {
  try {
    const v = localStorage.getItem(OPEN_KEY(id));
    return v === null ? true : v === '1';
  } catch {
    return true;
  }
};

export function PhaseInsightResult({ insight }) {
  const r = insight.result || {};
  return (
    <div className="space-y-2">
      {r.headline && (
        <p className="font-display text-sm sm:text-base font-extrabold text-ink-900 leading-snug">{r.headline}</p>
      )}
      {r.progressReading && (
        <InsightSection icon={Compass} title="Posisi Progres">{r.progressReading}</InsightSection>
      )}
      {r.moodResponse && (
        <InsightSection icon={Heart} title="Tentang Perasaanmu" tone="coral">{r.moodResponse}</InsightSection>
      )}
      {r.whatWentWell?.length > 0 && (
        <InsightSection icon={ThumbsUp} title="Yang Sudah Berhasil" tone="leaf">
          <InsightList items={r.whatWentWell} marker="✓" />
        </InsightSection>
      )}
      {r.challengeAnalysis && (
        <InsightSection icon={AlertTriangle} title="Akar Kendala" tone="marigold">{r.challengeAnalysis}</InsightSection>
      )}
      {r.nextPhaseStrategy?.length > 0 && (
        <InsightSection icon={Route} title={r.isLastPhase ? 'Cara Menjaga Hasil' : 'Strategi Fase Berikutnya'} tone="lake">
          <ol className="space-y-2">
            {r.nextPhaseStrategy.map((s, i) => (
              <li key={i} className="rounded-xl bg-white/80 border border-ink-900/10 px-2.5 py-2">
                <div className="font-extrabold text-ink-900">{i + 1}. {s.task}</div>
                {s.tip && <div className="text-ink-700 mt-0.5">{s.tip}</div>}
              </li>
            ))}
          </ol>
        </InsightSection>
      )}
      {r.quickWins?.length > 0 && (
        <InsightSection icon={Zap} title="Langkah Kecil Hari Ini">
          <InsightList items={r.quickWins} marker="→" />
        </InsightSection>
      )}
      {r.encouragement && (
        <p className="text-xs font-bold text-leaf-700 italic px-1">{r.encouragement}</p>
      )}
    </div>
  );
}

export default function PhaseInsightPanel({ step, isAllCompleted, onRequestInsight }) {
  const [formOpen, setFormOpen] = useState(false);
  const [mood, setMood] = useState('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(() => readOpen(step.id));
  const [showOlder, setShowOlder] = useState(false);

  const insights = step.insights || [];
  const latest = insights[insights.length - 1];
  const older = insights.slice(0, -1).reverse();

  const toggleOpen = () => {
    setOpen((prev) => {
      try {
        localStorage.setItem(OPEN_KEY(step.id), prev ? '0' : '1');
      } catch {
        // ignore
      }
      return !prev;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!mood) {
      setError('Pilih dulu emoji yang mewakili perasaanmu.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await onRequestInsight(step, { mood, note: note.trim() });
      setFormOpen(false);
      setMood('');
      setNote('');
      setOpen(true);
      try {
        localStorage.setItem(OPEN_KEY(step.id), '1');
      } catch {
        // ignore
      }
    } catch (err) {
      setError(err.message || 'Gagal meminta insight.');
    } finally {
      setLoading(false);
    }
  };

  if (!isAllCompleted && insights.length === 0) return null;

  return (
    <div className="relative z-10 mt-3.5 space-y-2.5">
      {isAllCompleted && !formOpen && (
        <button
          type="button"
          onClick={() => setFormOpen(true)}
          className="sm-press w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-pine-900 hover:bg-pine-800 text-white text-xs font-extrabold sm-live-pop"
        >
          <Sparkles className="w-3.5 h-3.5 text-marigold-300 shrink-0" />
          <span>{insights.length ? 'Minta Insight AI Lagi' : 'Insight AI Fase Ini'}</span>
          <EnergyCost action="phase_insight" tone="dark" />
        </button>
      )}

      {formOpen && loading && (
        <AiWorking
          title="ARA sedang membaca progresmu..."
          hints={['Melihat tugas yang sudah kamu tuntaskan', 'Membaca perasaan dan catatanmu', 'Menyiapkan saran untuk fase berikutnya']}
        />
      )}

      {formOpen && !loading && (
        <form onSubmit={handleSubmit} className="p-3.5 rounded-2xl bg-paper-100 border-2 border-ink-900 shadow-edge-sm sm-enter space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-ink-600 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-leaf-600" />
              Gimana rasanya menuntaskan fase ini?
            </span>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="p-1 rounded-full hover:bg-paper-200 text-ink-500"
              aria-label="Tutup form insight"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-6 gap-1.5" role="radiogroup" aria-label="Pilih perasaan">
            {MOODS.map((m) => {
              const active = mood === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setMood(m.id)}
                  title={m.label}
                  aria-label={m.label}
                  className={`flex items-center justify-center py-2 rounded-xl border-2 transition-all ${
                    active
                      ? 'bg-marigold-200 border-ink-900 shadow-edge-sm -translate-y-0.5'
                      : 'bg-white border-ink-900/15 hover:border-ink-900/50'
                  }`}
                >
                  <span className={`text-2xl leading-none ${active ? 'sm-live-pop' : ''}`} aria-hidden="true">{m.emoji}</span>
                </button>
              );
            })}
          </div>

          <div>
            <label className="block text-[11px] font-extrabold text-ink-700 mb-1" htmlFor={`note-${step.id}`}>
              Apa yang sebenarnya terjadi? Ada kendala? (opsional)
            </label>
            <textarea
              id={`note-${step.id}`}
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, 500))}
              rows={3}
              placeholder="Contoh: susah konsisten karena lembur, tapi akhirnya bisa nyicil di akhir pekan..."
              className="w-full text-xs px-3 py-2 rounded-xl border-2 border-ink-900/20 focus:border-ink-900 outline-none bg-white resize-none"
            />
            <div className="text-right text-[10px] text-ink-400 font-semibold">{note.length}/500</div>
          </div>

          {error && <p className="text-[11px] font-bold text-coral-600">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="sm-press w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-leaf-700 hover:bg-leaf-600 text-white text-xs font-extrabold disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-marigold-300" />}
            <span>{loading ? 'AI sedang membaca progresmu...' : 'Minta Insight'}</span>
            <EnergyCost action="phase_insight" tone="dark" />
          </button>
        </form>
      )}

      {latest && (
        <InsightDropdown
          id={`insight-${latest.id}`}
          open={open}
          onToggle={toggleOpen}
          title={`${moodById(latest.mood)?.emoji || '✨'} Insight Fase Ini`}
          subtitle={formatInsightDate(latest.createdAt)}
        >
          {latest.note && (
            <p className="text-[11px] text-ink-600 bg-white/70 rounded-xl px-2.5 py-1.5 border border-ink-900/10">
              <span className="font-extrabold">Catatanmu:</span> {latest.note}
            </p>
          )}
          <PhaseInsightResult insight={latest} />

          {older.length > 0 && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowOlder((v) => !v)}
                className="text-[11px] font-extrabold text-ink-600 hover:text-ink-900 inline-flex items-center gap-1"
              >
                <History className="w-3.5 h-3.5" />
                {showOlder ? 'Sembunyikan' : 'Lihat'} insight sebelumnya ({older.length})
              </button>
              {showOlder && (
                <div className="mt-2 space-y-2">
                  {older.map((ins) => (
                    <details key={ins.id} className="rounded-xl bg-white/70 border border-ink-900/10 px-2.5 py-2">
                      <summary className="cursor-pointer text-[11px] font-extrabold text-ink-800">
                        {moodById(ins.mood)?.emoji} {formatInsightDate(ins.createdAt)}
                      </summary>
                      <div className="mt-2">
                        <PhaseInsightResult insight={ins} />
                      </div>
                    </details>
                  ))}
                </div>
              )}
            </div>
          )}
        </InsightDropdown>
      )}
    </div>
  );
}
