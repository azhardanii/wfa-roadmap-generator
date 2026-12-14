import React, { useState } from 'react';
import { Target, Scale, ListChecks, AlertTriangle, ArrowRight, CalendarClock, ExternalLink, MapPinned } from 'lucide-react';
import { InsightSection, InsightList, ScoreBadge, InsightDropdown, formatInsightDate } from './InsightBlocks';
import { PACE_META } from '../services/timeframe';

export function PaceBadge({ status }) {
  const meta = PACE_META[status] || { label: status === 'tanpa jadwal' ? 'Tanpa jadwal' : status || '-', tone: 'bg-paper-100 border-ink-900/20 text-ink-600' };
  return <span className={`whitespace-nowrap px-2 py-0.5 rounded-full border text-[10px] font-extrabold ${meta.tone}`}>{meta.label}</span>;
}

export function VisionRoadmapsInsightResult({ insight, existingIds, onOpenRoadmap }) {
  const r = insight.result || {};
  return (
    <div className="space-y-2.5">
      <div className="flex items-start gap-3">
        <ScoreBadge score={r.overallScore ?? 0} />
        <p className="text-sm font-extrabold text-ink-900 leading-snug pt-1">{r.headline}</p>
      </div>

      {r.perRoadmap?.length > 0 && (
        <InsightSection icon={MapPinned} title="Evaluasi tiap roadmap">
          <ul className="space-y-2.5">
            {r.perRoadmap.map((p, i) => {
              const alive = p.roadmapId && existingIds?.has(p.roadmapId);
              return (
                <li key={i} className="rounded-xl bg-paper-50 border border-ink-900/15 p-2.5 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-extrabold text-ink-900 text-xs flex-1 min-w-0">{p.title}</span>
                    <PaceBadge status={p.paceStatus} />
                    {alive && onOpenRoadmap && (
                      <button
                        type="button"
                        onClick={() => onOpenRoadmap(p.roadmapId)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-ink-900/30 hover:border-ink-900 text-[10px] font-extrabold text-ink-800"
                      >
                        <ExternalLink className="w-3 h-3" /> Buka
                      </button>
                    )}
                  </div>
                  {p.evaluation && <p>{p.evaluation}</p>}
                  {p.risk && (
                    <p className="flex gap-1.5 text-coral-600 font-semibold">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> {p.risk}
                    </p>
                  )}
                  {p.nextAction && (
                    <p className="flex gap-1.5 font-bold text-ink-900">
                      <ArrowRight className="w-3.5 h-3.5 shrink-0 mt-0.5 text-leaf-600" /> {p.nextAction}
                    </p>
                  )}
                  {p.adjustTimeframe && (
                    <p className="flex gap-1.5 text-ink-700">
                      <CalendarClock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-lake-500" /> {p.adjustTimeframe}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </InsightSection>
      )}

      {r.areaBalance && (
        <InsightSection icon={Scale} title="Keseimbangan area" tone="lake">
          {r.areaBalance}
        </InsightSection>
      )}

      {r.goalsWithoutRoadmap?.length > 0 && (
        <InsightSection icon={Target} title="Goal tanpa roadmap" tone="marigold">
          <ul className="space-y-1">
            {r.goalsWithoutRoadmap.map((g, i) => (
              <li key={i}>
                <span className="font-extrabold">{g.goal}</span>
                {g.suggestion ? `: ${g.suggestion}` : ''}
              </li>
            ))}
          </ul>
        </InsightSection>
      )}

      {r.priorities?.length > 0 && (
        <InsightSection icon={ListChecks} title="Prioritas minggu ini" tone="leaf">
          <InsightList items={r.priorities} marker="num" />
        </InsightSection>
      )}
    </div>
  );
}

export default function VisionRoadmapsInsightPanel({ insights = [], existingIds, onOpenRoadmap }) {
  const [openId, setOpenId] = useState(insights[insights.length - 1]?.id || null);
  if (!insights.length) return null;
  return (
    <div className="space-y-2">
      {[...insights].reverse().map((ins) => (
        <InsightDropdown
          key={ins.id}
          accent="lake"
          open={openId === ins.id}
          onToggle={() => setOpenId((cur) => (cur === ins.id ? null : ins.id))}
          title={`🧭 Evaluasi Roadmap · ${ins.result?.perRoadmap?.length || 0} roadmap · skor ${ins.result?.overallScore ?? '-'}`}
          subtitle={formatInsightDate(ins.createdAt)}
        >
          <VisionRoadmapsInsightResult insight={ins} existingIds={existingIds} onOpenRoadmap={onOpenRoadmap} />
        </InsightDropdown>
      ))}
    </div>
  );
}
