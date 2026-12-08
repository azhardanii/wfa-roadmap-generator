import React, { useId } from 'react';
import { Check, Flag, Sparkles, Clock, Layers } from 'lucide-react';

/**
 * Live interactive miniature blueprint diorama for RoadmapForm.
 * Reacts in real time as the user types Goal/Finish Line and switches Depth/Timeframe.
 */
export function JourneyBlueprintPreview({
  goal = '',
  finishLine = '',
  detailLevel = 'standar',
  timeframe = '3 Bulan',
  activeField = 'goal'
}) {
  const uid = useId().replace(/:/g, '');
  const nodeCount = detailLevel === 'ringkas' ? 5 : detailLevel === 'mendalam' ? 9 : 7;
  const hasGoal = Boolean(goal.trim());
  const hasFinish = Boolean(finishLine.trim());
  const readyPct = (hasGoal ? 50 : 0) + (hasFinish ? 50 : 0);

  // Evenly distribute milestone pins along a scenic S-curve path
  const points = Array.from({ length: nodeCount }, (_, idx) => {
    const t = nodeCount === 1 ? 0 : idx / (nodeCount - 1);
    const x = 28 + t * 224;
    const wave = Math.sin(t * Math.PI * 2) * 18;
    const slope = (1 - t) * 44;
    const y = 34 + slope + wave * 0.65;
    return { x, y, idx };
  });

  const pathD = points.reduce((acc, pt, idx) => {
    if (idx === 0) return `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
    const prev = points[idx - 1];
    const cx = ((prev.x + pt.x) / 2).toFixed(1);
    return `${acc} C ${cx} ${prev.y.toFixed(1)}, ${cx} ${pt.y.toFixed(1)}, ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
  }, '');

  const startPt = points[0];
  const endPt = points[points.length - 1];
  const focusPt = hasFinish && hasGoal ? endPt : hasGoal ? points[Math.floor(points.length / 2)] : startPt;

  return (
    <div className="rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-sheet overflow-hidden flex flex-col">
      {/* Blueprint Header Strip */}
      <div className="px-4 py-3 bg-pine-950 text-white border-b-2 border-ink-900 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-marigold-300 sm-beacon shrink-0" />
          <span className="font-display text-xs font-extrabold uppercase tracking-wider truncate">
            Pratinjau Peta Live
          </span>
        </div>
        <span
          className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border border-ink-900 whitespace-nowrap shrink-0 ${
            readyPct === 100
              ? 'bg-leaf-700 text-white'
              : readyPct === 50
              ? 'bg-marigold-300 text-ink-900'
              : 'bg-paper-200 text-ink-900'
          }`}
        >
          {readyPct}% Siap
        </span>
      </div>

      {/* Scenic SVG Miniature Map Canvas */}
      <div className="p-3.5 sm:p-4 paper-sheet-grid relative">
        <div className="rounded-2xl bg-gradient-to-b from-paper-100 to-leaf-100/60 border-2 border-ink-900/15 p-2.5 overflow-hidden">
          <svg viewBox="0 0 280 120" className="w-full h-auto block overflow-visible" aria-hidden="true">
            <defs>
              <pattern id={`bp-dots-${uid}`} width="14" height="14" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="0.9" fill="#10241D" fillOpacity="0.14" />
              </pattern>
            </defs>

            <rect x="0" y="0" width="280" height="120" rx="12" fill={`url(#bp-dots-${uid})`} />

            {/* Layered Papercraft Hills */}
            <path d="M0 95 Q 65 72, 130 88 T 280 76 L 280 120 L 0 120 Z" fill="#DDF5E8" />
            <path d="M125 120 Q 190 66, 280 56 L 280 120 Z" fill="#B5EAD0" fillOpacity="0.65" />

            {/* Paved Trail Shadow & Ink Curb */}
            <path d={pathD} fill="none" stroke="#10241D" strokeOpacity="0.14" strokeWidth="14" strokeLinecap="round" transform="translate(0, 3)" />
            <path d={pathD} fill="none" stroke="#10241D" strokeWidth="11" strokeLinecap="round" />
            <path d={pathD} fill="none" stroke="#FFFDF7" strokeWidth="7" strokeLinecap="round" />
            <path
              d={pathD}
              fill="none"
              stroke="#22A06B"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeDasharray="5 5"
              className="sm-path-step"
            />

            {/* Milestone Pins along Route */}
            {points.map((pt, i) => {
              const isStart = i === 0;
              const isEnd = i === points.length - 1;
              const isHighlighted =
                (isStart && (hasGoal || activeField === 'goal')) ||
                (isEnd && (hasFinish || activeField === 'finish'));

              return (
                <g key={i}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isStart || isEnd ? 8.5 : 6.2}
                    fill="#10241D"
                  />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isStart || isEnd ? 6 : 4}
                    fill={
                      isEnd
                        ? hasFinish
                          ? '#FFD166'
                          : '#FAF5EA'
                        : isStart
                        ? hasGoal
                          ? '#45BF86'
                          : '#FAF5EA'
                        : hasGoal && hasFinish
                        ? '#7FD8AE'
                        : '#FFFFFF'
                    }
                  />
                  {(isStart || isEnd) && (
                    <text
                      x={pt.x}
                      y={pt.y + 2.8}
                      textAnchor="middle"
                      fontSize="7"
                      fontWeight="900"
                      fill="#10241D"
                    >
                      {isStart ? '1' : nodeCount}
                    </text>
                  )}
                  {isHighlighted && (isStart || isEnd) && (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="12"
                      fill="none"
                      stroke={isEnd ? '#E9A21B' : '#22A06B'}
                      strokeWidth="1.6"
                      strokeDasharray="3 2"
                      className="sm-beacon"
                    />
                  )}
                </g>
              );
            })}

            {/* Finish Flag perched on last milestone */}
            <g transform={`translate(${endPt.x}, ${endPt.y - 8})`}>
              <line x1="0" y1="0" x2="0" y2="-16" stroke="#10241D" strokeWidth="2.4" strokeLinecap="round" />
              <g transform="translate(0, -16)">
                <path
                  d="M 0 0 L 16 4.5 L 0 9 Z"
                  fill={hasFinish ? '#FFD166' : '#F2EADA'}
                  stroke="#10241D"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                  className="sm-flag"
                />
              </g>
            </g>

            {/* Live Traveler Marker */}
            <g transform={`translate(${focusPt.x}, ${focusPt.y - 14})`} className="sm-sticker-bob">
              <circle cx="0" cy="0" r="6.5" fill="#F08060" stroke="#10241D" strokeWidth="2" />
              <circle cx="-1.5" cy="-1.8" r="1.6" fill="#FFFFFF" />
            </g>
          </svg>
        </div>

        {/* Visual Parameter Chips */}
        <div className="grid grid-cols-2 gap-2 mt-3">
          <div className="rounded-xl bg-white border-2 border-ink-900/15 px-2.5 py-2 flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-leaf-100 border border-ink-900/20 flex items-center justify-center shrink-0">
              <Layers className="w-3.5 h-3.5 text-leaf-700" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-ink-500">Kepadatan</div>
              <div className="text-xs font-extrabold text-ink-900 truncate">{nodeCount} Tahap</div>
            </div>
          </div>

          <div className="rounded-xl bg-white border-2 border-ink-900/15 px-2.5 py-2 flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-marigold-100 border border-ink-900/20 flex items-center justify-center shrink-0">
              <Clock className="w-3.5 h-3.5 text-marigold-700" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-ink-500">Durasi</div>
              <div className="text-xs font-extrabold text-ink-900 truncate">{timeframe}</div>
            </div>
          </div>
        </div>

        {/* Live Ticket Snippet */}
        <div className="mt-3 space-y-2">
          <div className={`rounded-xl px-3 py-2 border-2 transition-colors ${hasGoal ? 'bg-leaf-100/70 border-ink-900/25' : 'bg-paper-100 border-dashed border-ink-900/20'}`}>
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-leaf-700 mb-0.5">
              Titik Mulai
            </div>
            <p className="text-[11px] font-semibold text-ink-900 line-clamp-2 leading-snug">
              {hasGoal ? goal.trim() : 'Menunggu isi tujuan utama...'}
            </p>
          </div>

          <div className={`rounded-xl px-3 py-2 border-2 transition-colors ${hasFinish ? 'bg-marigold-100/80 border-ink-900/25' : 'bg-paper-100 border-dashed border-ink-900/20'}`}>
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-marigold-700 mb-0.5 flex items-center gap-1">
              <Flag className="w-3 h-3" />
              <span>Garis Finish</span>
            </div>
            <p className="text-[11px] font-semibold text-ink-900 line-clamp-2 leading-snug">
              {hasFinish ? finishLine.trim() : 'Menunggu isi bukti hasil akhir...'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Interactive scenic horizon gauge inside RoadmapView Hero.
 * Shows every step as a clickable milestone flag along an illustrated S-curve landscape.
 */
export function ProgressTerrainGauge({
  steps = [],
  progressPercentage = 0,
  currentFocusStepId = null,
  onSelectStep
}) {
  const count = Math.max(steps.length, 2);
  const width = 620;
  const height = 104;

  const nodes = steps.map((step, i) => {
    const t = steps.length <= 1 ? 0.5 : i / (steps.length - 1);
    const x = 44 + t * (width - 88);
    const y = 66 - Math.sin(t * Math.PI) * 18 - t * 18;
    const total = step.tasks?.length || 0;
    const done = step.tasks?.filter((task) => task.completed).length || 0;
    const isDone = total > 0 && done === total;
    const isFocus = step.id === currentFocusStepId && !isDone;
    return { step, i, x, y, isDone, isFocus };
  });

  const pathD =
    nodes.length >= 2
      ? nodes.reduce((acc, pt, idx) => {
          if (idx === 0) return `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
          const prev = nodes[idx - 1];
          const cx = ((prev.x + pt.x) / 2).toFixed(1);
          return `${acc} C ${cx} ${prev.y.toFixed(1)}, ${cx} ${pt.y.toFixed(1)}, ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
        }, '')
      : `M 40 60 Q ${width / 2} 36, ${width - 40} 44`;

  const travelerNode = nodes.find((n) => n.isFocus) || nodes[nodes.length - 1] || { x: 44, y: 66 };
  const lastNode = nodes[nodes.length - 1] || { x: width - 44, y: 40 };

  return (
    <div className="mt-4 rounded-2xl bg-pine-950/65 border-2 border-white/15 p-3 sm:p-4 backdrop-blur-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-leaf-300 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-marigold-300 shrink-0" />
          <span>Peta Progres Perjalanan ({count} Pos)</span>
        </span>
        <span className="text-[11px] font-bold text-paper-100/80">
          {progressPercentage === 100
            ? 'Semua Pos Tercapai!'
            : 'Klik pos mana saja untuk melihat tahapnya'}
        </span>
      </div>

      <div className="w-full overflow-x-auto no-scrollbar">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[440px] h-24 block overflow-visible"
          role="img"
          aria-label="Visualisasi jalur progres milestone"
        >
          {/* Horizon Terrain Silhouette */}
          <path
            d={`M 0 88 Q ${width * 0.25} 68, ${width * 0.55} 78 T ${width} 60 L ${width} ${height} L 0 ${height} Z`}
            fill="#215947"
            fillOpacity="0.45"
          />

          {/* Winding Track */}
          <path d={pathD} fill="none" stroke="#0C221B" strokeWidth="11" strokeLinecap="round" />
          <path d={pathD} fill="none" stroke="#2A7058" strokeWidth="7" strokeLinecap="round" />
          <path
            d={pathD}
            fill="none"
            stroke="#B5EAD0"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray="6 6"
            className="sm-path-step"
          />

          {/* Finish Flag */}
          <g transform={`translate(${lastNode.x + 14}, ${lastNode.y - 6})`}>
            <line x1="0" y1="6" x2="0" y2="-16" stroke="#FFD166" strokeWidth="2.4" strokeLinecap="round" />
            <g transform="translate(0, -16)">
              <path
                d="M 0 0 L 16 4.5 L 0 9 Z"
                fill="#FFD166"
                stroke="#10241D"
                strokeWidth="1.2"
                className="sm-flag"
              />
            </g>
          </g>

          {/* Clickable Milestone Nodes */}
          {nodes.map(({ step, i, x, y, isDone, isFocus }) => (
            <g
              key={step.id}
              onClick={() => onSelectStep?.(step.id, i)}
              className="cursor-pointer group sm-live-node"
              style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
            >
              {isFocus && (
                <circle
                  cx={x}
                  cy={y}
                  r="18"
                  fill="none"
                  stroke="#FFD166"
                  strokeWidth="2"
                  strokeDasharray="4 3"
                  className="sm-beacon"
                />
              )}
              <circle
                cx={x}
                cy={y}
                r={isFocus ? 13 : 11}
                fill="#10241D"
              />
              <circle
                cx={x}
                cy={y}
                r={isFocus ? 10.5 : 8.8}
                fill={isDone ? '#45BF86' : isFocus ? '#FFD166' : '#FAF5EA'}
              />
              <text
                x={x}
                y={y + 3.5}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="900"
                fill="#10241D"
              >
                {isDone ? '✓' : String(i + 1).padStart(2, '0')}
              </text>
            </g>
          ))}

          {/* Bouncing Traveler Badge over current focus node */}
          {nodes.length > 0 && (
            <g transform={`translate(${travelerNode.x}, ${travelerNode.y - 22})`} className="sm-sticker-bob pointer-events-none">
              <rect x="-18" y="-11" width="36" height="15" rx="7.5" fill="#F08060" stroke="#10241D" strokeWidth="1.6" />
              <text x="0" y="-1" textAnchor="middle" fontSize="7.5" fontWeight="900" fill="#FFFFFF">
                {progressPercentage === 100 ? 'JUARA' : 'POSISI'}
              </text>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}

/**
 * Full stop-motion crafting workshop overlay displayed while generating a new roadmap.
 */
export function DioramaLoadingScene({ goal = '' }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/65 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-md rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-pop overflow-hidden">
        <div className="bg-pine-950 px-5 py-4 border-b-2 border-ink-900 flex items-center justify-between">
          <div className="flex items-center gap-2 text-white">
            <span className="w-3 h-3 rounded-full bg-marigold-300 sm-beacon" />
            <span className="font-display text-sm font-extrabold">Merakit Peta Perjalanan...</span>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-leaf-700 text-white text-[10px] font-extrabold border border-white/25">
            Studio AI
          </span>
        </div>

        <div className="p-6 paper-sheet-grid text-center">
          {/* Stop-motion Papercraft Workshop SVG */}
          <div className="mx-auto w-56 h-32 rounded-2xl bg-gradient-to-b from-paper-100 to-leaf-100 border-2 border-ink-900 shadow-edge-soft flex items-center justify-center mb-5 overflow-hidden">
            <svg viewBox="0 0 180 100" className="w-full h-full" aria-hidden="true">
              <path
                d="M 24 72 C 54 72, 62 42, 92 42 C 122 42, 128 24, 156 24"
                fill="none"
                stroke="#10241D"
                strokeWidth="10"
                strokeLinecap="round"
              />
              <path
                d="M 24 72 C 54 72, 62 42, 92 42 C 122 42, 128 24, 156 24"
                fill="none"
                stroke="#FFFDF7"
                strokeWidth="6.5"
                strokeLinecap="round"
              />
              <path
                d="M 24 72 C 54 72, 62 42, 92 42 C 122 42, 128 24, 156 24"
                fill="none"
                stroke="#22A06B"
                strokeWidth="2.2"
                strokeDasharray="4 4"
                className="sm-path-step"
              />
              <g className="sm-pin-1">
                <circle cx="24" cy="72" r="8" fill="#10241D" />
                <circle cx="24" cy="72" r="5.5" fill="#45BF86" />
              </g>
              <g className="sm-pin-2">
                <circle cx="92" cy="42" r="8" fill="#10241D" />
                <circle cx="92" cy="42" r="5.5" fill="#5DB8CB" />
              </g>
              <g className="sm-pin-3">
                <circle cx="156" cy="24" r="9" fill="#10241D" />
                <circle cx="156" cy="24" r="6" fill="#FFD166" />
              </g>
              <g transform="translate(88, 22)" className="sm-craft-bounce">
                <rect x="-12" y="-12" width="24" height="18" rx="5" fill="#F08060" stroke="#10241D" strokeWidth="2" />
                <circle cx="0" cy="-3" r="3" fill="#FFFDF7" />
              </g>
            </svg>
          </div>

          {goal && (
            <p className="text-xs font-semibold text-ink-700 bg-white border-2 border-ink-900/15 rounded-xl px-3 py-2 mb-4 line-clamp-2">
              {goal}
            </p>
          )}

          <div className="grid grid-cols-3 gap-2 text-[11px] font-bold text-ink-800 sm-live-rise-list">
            <div className="rounded-xl bg-white border-2 border-ink-900/15 p-2">
              <div className="flex flex-col items-center gap-1 sm-chip-pulse" style={{ animationDelay: '0s' }}>
                <Check className="w-4 h-4 text-leaf-600" />
                <span>Pecah Tahap</span>
              </div>
            </div>
            <div className="rounded-xl bg-white border-2 border-ink-900/15 p-2">
              <div className="flex flex-col items-center gap-1 sm-chip-pulse" style={{ animationDelay: '0.8s' }}>
                <Sparkles className="w-4 h-4 text-marigold-600" />
                <span>Susun Aksi</span>
              </div>
            </div>
            <div className="rounded-xl bg-white border-2 border-ink-900/15 p-2">
              <div className="flex flex-col items-center gap-1 sm-chip-pulse" style={{ animationDelay: '1.6s' }}>
                <Flag className="w-4 h-4 text-coral-600" />
                <span>Garis Finish</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
