import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, GitCompare, ListChecks, Rocket, TrendingUp, AlertTriangle, Repeat, Trophy, XCircle, Wand2, Check } from 'lucide-react';
import { InsightSection, InsightList, ScoreMeter, scoreLabel, RealismBadge, InsightDropdown, formatInsightDate } from './InsightBlocks';
import { AREA_LABELS } from '../services/visionImageGen';
import { replaceGoalText } from '../services/visionOps';
import { notify } from '../services/notify';
import ApplySuggestionDialog from './ApplySuggestionDialog';

const norm = (t) => String(t || '').trim().toLowerCase();

function goalIndex(board) {
  const map = new Map();
  (board?.areas || []).forEach((a) => (a.goals || []).forEach((g) => map.set(norm(g.text), a.label || AREA_LABELS[a.key] || '')));
  return map;
}

export function useApplySmarter(board, commit) {
  const ref = useRef(board);
  useEffect(() => {
    ref.current = board;
  }, [board]);
  return useCallback(
    (from, to) => {
      const next = replaceGoalText(ref.current, from, to);
      if (next === ref.current) {
        notify({ title: 'Goal tidak ditemukan', body: `"${from}" sudah tidak ada di papan, mungkin sudah kamu ubah.`, tone: 'error' });
        return;
      }
      ref.current = next;
      commit(next);
      notify({
        title: 'Goal diganti dengan saran AI',
        body: `"${from}" sekarang jadi "${to}".`,
        action: {
          label: 'Batalkan',
          run: () => {
            const back = replaceGoalText(ref.current, to, from);
            if (back === ref.current) return;
            ref.current = back;
            commit(back);
            notify({ title: 'Goal dikembalikan', body: `"${from}"`, tone: 'info', duration: 4000 });
          }
        }
      });
    },
    [commit]
  );
}

export function VisionInsightResult({ insight, board, onApplySmarter }) {
  const r = insight.result || {};
  const [pending, setPending] = useState(null);
  const goals = useMemo(() => goalIndex(board), [board]);
  const closePending = useCallback(() => setPending(null), []);
  return (
    <div className="space-y-2">
      <ScoreMeter score={r.overallScore || 0} kind="realism" reason={r.scoreReason} />
      {r.verdict && <p className="text-xs sm:text-[13px] font-semibold text-ink-800 leading-relaxed">{r.verdict}</p>}

      {r.photoReadings?.some((p) => p.extractedText) && (
        <InsightSection icon={Eye} title="Yang AI baca dari fotomu" tone="lake">
          <ul className="space-y-1.5">
            {r.photoReadings.filter((p) => p.extractedText).map((p, i) => (
              <li key={i} className="whitespace-pre-line">{p.extractedText}</li>
            ))}
          </ul>
        </InsightSection>
      )}

      {r.comparison && (
        <InsightSection icon={GitCompare} title="Tahun Lalu vs Tahun Ini" tone="marigold">
          <div className="space-y-1.5">
            {r.comparison.achievedPatterns && (
              <p className="flex gap-1.5"><Trophy className="w-3.5 h-3.5 text-leaf-600 shrink-0 mt-0.5" /><span><b>Yang tercapai:</b> {r.comparison.achievedPatterns}</span></p>
            )}
            {r.comparison.missedPatterns && (
              <p className="flex gap-1.5"><XCircle className="w-3.5 h-3.5 text-coral-500 shrink-0 mt-0.5" /><span><b>Yang terlewat:</b> {r.comparison.missedPatterns}</span></p>
            )}
            {r.comparison.carriedOver?.length > 0 && (
              <p className="flex gap-1.5"><Repeat className="w-3.5 h-3.5 text-lake-500 shrink-0 mt-0.5" /><span><b>Muncul lagi:</b> {r.comparison.carriedOver.join(', ')}</span></p>
            )}
            {r.comparison.growth && (
              <p className="flex gap-1.5"><TrendingUp className="w-3.5 h-3.5 text-leaf-600 shrink-0 mt-0.5" /><span><b>Perkembangan:</b> {r.comparison.growth}</span></p>
            )}
            {r.comparison.caution && (
              <p className="flex gap-1.5"><AlertTriangle className="w-3.5 h-3.5 text-marigold-600 shrink-0 mt-0.5" /><span><b>Hati-hati:</b> {r.comparison.caution}</span></p>
            )}
          </div>
        </InsightSection>
      )}

      {r.perGoal?.length > 0 && (
        <InsightSection icon={ListChecks} title="Cek per Goal">
          <ul className="space-y-2">
            {r.perGoal.map((g, i) => (
              <li key={i} className="rounded-xl bg-paper-50 border border-ink-900/10 px-2.5 py-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-extrabold text-ink-900">{g.goal}</span>
                  <RealismBadge value={g.realism} />
                </div>
                {g.reason && <p className="text-ink-700 mt-0.5">{g.reason}</p>}
                {g.smarterVersion && (
                  <div className="mt-1.5 flex items-start gap-1.5 text-leaf-700">
                    <Wand2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span className="flex-1"><b>Versi lebih tajam:</b> {g.smarterVersion}</span>
                    {onApplySmarter && (board && goals.has(norm(g.smarterVersion)) && !goals.has(norm(g.goal)) ? (
                      <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-extrabold text-leaf-700">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" /> Dipakai
                      </span>
                    ) : board && !goals.has(norm(g.goal)) ? null : (
                      <button
                        type="button"
                        onClick={() => setPending({ from: g.goal, to: g.smarterVersion, area: goals.get(norm(g.goal)) })}
                        aria-label={`Pakai versi lebih tajam untuk ${g.goal}`}
                        className="sm-press-soft shrink-0 min-h-8 text-[11px] font-extrabold px-3 py-1 rounded-full bg-leaf-700 text-white hover:bg-leaf-600"
                      >
                        Pakai
                      </button>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </InsightSection>
      )}

      {r.topActions?.length > 0 && (
        <InsightSection icon={Rocket} title="Mulai dari sini" tone="leaf">
          <InsightList items={r.topActions} marker="num" />
        </InsightSection>
      )}
      {pending && (
        <ApplySuggestionDialog
          title="Ganti goal dengan saran AI?"
          context={pending.area ? `Area ${pending.area}` : ''}
          from={pending.from}
          to={pending.to}
          confirmText="Ganti goal"
          onConfirm={() => onApplySmarter(pending.from, pending.to)}
          onClose={closePending}
        />
      )}
    </div>
  );
}

export default function VisionInsightPanel({ insights = [], board, onApplySmarter }) {
  const [openId, setOpenId] = useState(insights[insights.length - 1]?.id || null);
  if (!insights.length) return null;
  return (
    <div className="space-y-2">
      {[...insights].reverse().map((ins) => (
        <InsightDropdown
          key={ins.id}
          id={`insight-${ins.id}`}
          accent="marigold"
          open={openId === ins.id}
          onToggle={() => setOpenId((cur) => (cur === ins.id ? null : ins.id))}
          title={`✨ Cek Realistis${ins.result?.focusAreaKey ? ` · ${AREA_LABELS[ins.result.focusAreaKey] || ''}` : ''} · ${ins.result?.overallScore != null ? `${ins.result.overallScore}/100 · ${scoreLabel(ins.result.overallScore, 'realism')}` : 'skor -'}`}
          subtitle={formatInsightDate(ins.createdAt)}
        >
          <VisionInsightResult insight={ins} board={board} onApplySmarter={onApplySmarter} />
        </InsightDropdown>
      ))}
    </div>
  );
}
