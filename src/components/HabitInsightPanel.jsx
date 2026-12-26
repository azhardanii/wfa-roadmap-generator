import React, { useState } from 'react';
import { Sparkles, Compass, Repeat, ListChecks, Wrench, Sun } from 'lucide-react';
import AiWorking from './AiWorking';
import EnergyCost from './EnergyCost';
import { InsightDropdown, InsightSection, ScoreMeter, scoreLabel, formatInsightDate } from './InsightBlocks';
import { formatAmount, freqPhrase, WEEKDAY_SHORT } from '../services/habits';

function adjustmentText(adj, habit) {
  const parts = [];
  if (adj.amount) parts.push(`${formatAmount(adj.amount)}${habit.unit ? ` ${habit.unit}` : ''} per sesi`);
  if (adj.schedule) parts.push(adj.schedule.kind === 'weekly' ? `${freqPhrase(adj.schedule)} (${adj.schedule.weekdays.map((d) => WEEKDAY_SHORT[d - 1]).join(', ')})` : freqPhrase(adj.schedule));
  return parts.join(', ');
}

function InsightBody({ record, habit, onApply, applied }) {
  const r = record.result;
  return (
    <>
      <ScoreMeter score={r.score} kind="habit" reason={r.scoreReason} />
      {r.headline && <p className="text-sm font-extrabold text-ink-900 leading-snug">{r.headline}</p>}
      {r.progressReading && (
        <InsightSection icon={Compass} title="Posisi progres">
          {r.progressReading}
        </InsightSection>
      )}
      {r.pattern && (
        <InsightSection icon={Repeat} title="Pola yang terlihat" tone="lake">
          {r.pattern}
        </InsightSection>
      )}
      {r.strategy.length > 0 && (
        <InsightSection icon={ListChecks} title="Strategi" tone="leaf">
          <ol className="space-y-1.5">
            {r.strategy.map((s, i) => (
              <li key={i} className="flex gap-2">
                <span className="font-extrabold text-ink-600 shrink-0">{i + 1}.</span>
                <span>
                  <span className="font-extrabold text-ink-900">{s.title}</span>
                  {s.detail && <span>. {s.detail}</span>}
                </span>
              </li>
            ))}
          </ol>
        </InsightSection>
      )}
      {r.adjustment.needed && (
        <InsightSection icon={Wrench} title="Saran ubah rencana" tone="marigold">
          <p>{r.adjustment.reason}</p>
          <p className="mt-1 font-extrabold text-ink-900">Usulan: {adjustmentText(r.adjustment, habit)}</p>
          {applied ? (
            <p className="mt-2 text-[11px] font-extrabold text-leaf-700">Saran ini sudah dipakai.</p>
          ) : (
            <button type="button" onClick={() => onApply(record)} className="sm-press mt-2 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-ink-900 text-white text-xs font-extrabold">
              Pakai saran ini
            </button>
          )}
        </InsightSection>
      )}
      {r.todayAction && (
        <InsightSection icon={Sun} title="Hari ini" tone="coral">
          {r.todayAction}
        </InsightSection>
      )}
      {r.encouragement && <p className="text-xs font-semibold italic text-ink-700">{r.encouragement}</p>}
    </>
  );
}

export default function HabitInsightPanel({ habit, onRequest, onApply }) {
  const insights = [...(habit.insights || [])].reverse();
  const [openId, setOpenId] = useState(insights[0]?.id || null);
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const run = async () => {
    setLoading(true);
    setError('');
    try {
      const record = await onRequest(note.trim());
      if (record) {
        setOpenId(record.id);
        setNote('');
      }
    } catch (err) {
      setError(err?.message || 'Insight gagal dibuat. Coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section id="habit-insight" className="rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-edge-sm p-4 space-y-3" aria-labelledby="habit-insight-title">
      <div>
        <h2 id="habit-insight-title" className="font-display text-lg font-extrabold text-ink-900">
          Insight habit
        </h2>
        <p className="text-xs font-semibold text-ink-600">ARA membaca progres dan hari yang bolong, lalu menyusun strategi supaya targetnya tercapai.</p>
      </div>

      {loading ? (
        <AiWorking title="ARA sedang membaca jejak habitmu..." hints={['Menghitung sisa sesi dan target', 'Mencari hari yang paling sering bolong', 'Menyusun strategi']} />
      ) : (
        <div className="space-y-2">
          <label className="block text-xs font-extrabold text-ink-800">
            Ada kendala yang mau diceritakan? <span className="font-semibold text-ink-600">(opsional)</span>
            <textarea value={note} maxLength={600} rows={2} onChange={(e) => setNote(e.target.value)} placeholder="Contoh: Sabtu sering ada acara keluarga" className="mt-1 w-full rounded-xl border-2 border-ink-900/20 bg-white px-3 py-2 text-sm font-semibold text-ink-900 outline-none focus:border-ink-900 resize-none" />
          </label>
          <button type="button" onClick={run} className="sm-press w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-pine-900 hover:bg-pine-800 text-white text-xs font-extrabold">
            <Sparkles className="w-3.5 h-3.5 text-marigold-300 shrink-0" aria-hidden="true" />
            {insights.length ? 'Evaluasi lagi' : 'Evaluasi habit ini'}
            <EnergyCost action="habit_insight" tone="dark" />
          </button>
        </div>
      )}
      {error && (
        <p className="text-xs font-bold text-coral-600" role="alert">
          {error}
        </p>
      )}

      {insights.length > 0 && (
        <div className="space-y-2">
          {insights.map((rec) => (
            <InsightDropdown
              key={rec.id}
              id={`insight-${rec.id}`}
              title={`Skor ${rec.result.score}/100 · ${scoreLabel(rec.result.score, 'habit')}`}
              subtitle={formatInsightDate(rec.createdAt)}
              open={openId === rec.id}
              onToggle={() => setOpenId((v) => (v === rec.id ? null : rec.id))}
            >
              <InsightBody record={rec} habit={habit} onApply={onApply} applied={Boolean(rec.appliedAt)} />
            </InsightDropdown>
          ))}
        </div>
      )}
    </section>
  );
}
