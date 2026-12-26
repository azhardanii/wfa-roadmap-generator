import React from 'react';
import StepCard from './StepCard';
import {
  Check,
  Clock,
  Flag,
  Play,
  ArrowRight,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  Trophy,
  Sparkles,
  Calendar
} from 'lucide-react';

function MiniProgressRing({ percentage, isCompleted, isActive, size = 38 }) {
  const strokeWidth = 3.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percentage / 100) * circumference;

  return (
    <svg width={size} height={size} className="-rotate-90 shrink-0">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="transparent"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        className={isActive ? 'text-white/25' : 'text-ink-900/10'}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="transparent"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        strokeLinecap="round"
        className={`transition-all duration-300 ${
          isCompleted
            ? 'text-leaf-500'
            : isActive
            ? 'text-marigold-300'
            : 'text-leaf-600'
        }`}
      />
    </svg>
  );
}

export default function RoadmapCanvasMap({
  mode = 'snake',
  roadmap,
  activeStepId,
  onSelectStep,
  onUpdateStep,
  onMoveUp,
  onMoveDown,
  onRefineWithAI,
  isRefining,
  onDeleteStep,
  computeStepDateRange,
  onRequestPhaseInsight
}) {
  const steps = roadmap?.steps || [];

  const firstIncompleteIdx = steps.findIndex(
    (s) => (s.tasks?.length || 0) > 0 && s.tasks.some((t) => !t.completed)
  );
  const resolvedActiveIdx = (() => {
    const byId = steps.findIndex((s) => s.id === activeStepId);
    if (byId >= 0) return byId;
    return firstIncompleteIdx >= 0 ? firstIncompleteIdx : 0;
  })();

  const activeStep = steps[resolvedActiveIdx] || steps[0];

  if (steps.length === 0) {
    return (
      <div className="bg-paper-50 rounded-3xl border-2 border-ink-900 p-10 text-center text-sm font-semibold text-ink-600 shadow-sheet">
        Belum ada langkah pada roadmap ini. Tambahkan langkah baru untuk memvisualisasikan peta.
      </div>
    );
  }

  // ==================== MODE FOKUS (STEPPER + FOCUS DECK) ====================
  if (mode === 'focus') {
    const canPrev = resolvedActiveIdx > 0;
    const canNext = resolvedActiveIdx < steps.length - 1;

    return (
      <div className="space-y-5 min-w-0 sm-live-rise">
        <div className="bg-gradient-to-br from-pine-950 via-pine-900 to-pine-800 rounded-3xl p-4 sm:p-5 text-white border-2 border-ink-900 shadow-pop">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-marigold-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Urutan Tahap ({resolvedActiveIdx + 1} dari {steps.length})</span>
            </span>
            <span className="text-[11px] font-semibold text-leaf-200">
              Ketuk kartu tahap untuk berpindah fokus
            </span>
          </div>

          <div className="flex items-stretch gap-2 sm:gap-2.5 overflow-x-auto no-scrollbar pb-1.5 pt-1">
            {steps.map((step, idx) => {
              const total = step.tasks?.length || 0;
              const done = step.tasks?.filter((t) => t.completed).length || 0;
              const pct = total > 0 ? Math.round((done / total) * 100) : 0;
              const isDone = total > 0 && done === total;
              const isCurrent = idx === resolvedActiveIdx;

              return (
                <React.Fragment key={step.id}>
                  <button
                    type="button"
                    onClick={() => onSelectStep(step.id)}
                    className={`shrink-0 flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border-2 transition-all text-left min-w-[180px] max-w-[235px] ${
                      isCurrent
                        ? 'bg-marigold-300 text-ink-900 border-ink-900 shadow-edge-sm -translate-y-0.5'
                        : isDone
                        ? 'bg-leaf-500/25 text-white border-leaf-400/50 hover:bg-leaf-500/35'
                        : 'bg-white/10 text-paper-50 border-white/15 hover:bg-white/20'
                    }`}
                  >
                    <div className="relative flex items-center justify-center shrink-0">
                      <MiniProgressRing
                        percentage={pct}
                        isCompleted={isDone}
                        isActive={!isCurrent}
                        size={34}
                      />
                      <span
                        className={`absolute text-[10px] font-extrabold font-display flex items-center justify-center ${
                          isCurrent
                            ? 'text-ink-900'
                            : isDone
                            ? 'text-leaf-300'
                            : 'text-white'
                        }`}
                      >
                        {isDone ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : String(idx + 1).padStart(2, '0')}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-[10px] font-extrabold uppercase tracking-wider ${
                          isCurrent ? 'text-ink-700' : 'text-leaf-200'
                        }`}
                      >
                        {step.duration || '1 Minggu'}
                      </div>
                      <div className="text-xs font-extrabold leading-snug mt-0.5 line-clamp-2">
                        {step.title}
                      </div>
                    </div>
                  </button>

                  {idx < steps.length - 1 && (
                    <ArrowRight className="w-4 h-4 text-marigold-300/60 shrink-0 self-center" />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {activeStep && (
          <div>
            <StepCard
              step={activeStep}
              index={resolvedActiveIdx}
              totalSteps={steps.length}
              onUpdateStep={onUpdateStep}
              onDeleteStep={onDeleteStep}
              onMoveUp={onMoveUp}
              onMoveDown={onMoveDown}
              onRefineWithAI={onRefineWithAI}
              isRefining={isRefining}
              estimatedDateRange={computeStepDateRange?.(resolvedActiveIdx)}
              isActiveStep={true}
              isCollapsed={false}
onRequestPhaseInsight={onRequestPhaseInsight}
            />

            <div className="flex items-center justify-between gap-2 pt-4">
              <button
                type="button"
                onClick={() => canPrev && onSelectStep(steps[resolvedActiveIdx - 1].id)}
                disabled={!canPrev}
                className="sm-press-soft bg-paper-50 whitespace-nowrap inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-extrabold text-ink-900 disabled:opacity-40 disabled:pointer-events-none"
              >
                <ChevronLeft className="w-4 h-4 shrink-0" />
                <span className="sm:hidden">Sebelumnya</span>
                <span className="hidden sm:inline">Langkah Sebelumnya</span>
              </button>

              <span className="px-3 py-1 rounded-full bg-paper-200 border border-ink-900/20 text-xs font-extrabold text-ink-900 whitespace-nowrap">
                {resolvedActiveIdx + 1} / {steps.length}
              </span>

              <button
                type="button"
                onClick={() => canNext && onSelectStep(steps[resolvedActiveIdx + 1].id)}
                disabled={!canNext}
                className="sm-press bg-marigold-300 hover:bg-marigold-200 whitespace-nowrap inline-flex items-center gap-1.5 px-4 sm:px-5 py-2.5 rounded-full text-ink-900 text-xs font-extrabold disabled:opacity-40 disabled:pointer-events-none"
              >
                <span className="sm:hidden">Berikutnya</span>
                <span className="hidden sm:inline">Langkah Berikutnya</span>
                <ChevronRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== MODE PETA S-CURVE (PAPERCRAFT BOARD) ====================
  const CHUNK_SIZE = 3;
  const rows = [];
  for (let i = 0; i < steps.length; i += CHUNK_SIZE) {
    rows.push({
      rowIndex: rows.length,
      items: steps.slice(i, i + CHUNK_SIZE).map((step, localIdx) => ({
        step,
        globalIndex: i + localIdx
      }))
    });
  }

  return (
    <div className="space-y-6 min-w-0 sm-live-rise">
      <div className="relative rounded-3xl border-2 border-ink-900 paper-sheet-grid p-4 sm:p-6 md:p-8 shadow-pop overflow-hidden">
        {/* Top Board Legend Bar */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 mb-6 pb-4 border-b-2 border-ink-900/10">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-leaf-700 border-2 border-ink-900 text-white text-[11px] font-extrabold shadow-edge-sm">
              <Play className="w-3 h-3 fill-white shrink-0" />
              <span>Mulai Rute</span>
            </span>
            <span className="text-xs font-bold text-ink-700 leading-relaxed">
              Ketuk kartu mana saja untuk memeriksa dan menandai tugasnya
            </span>
          </div>

          <div className="flex items-center gap-3 text-[11px] font-extrabold text-ink-700">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-leaf-400 border border-ink-900" />
              Selesai
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-marigold-300 border border-ink-900" />
              Aktif
            </span>
          </div>
        </div>

        {/* S-Curve Rows */}
        <div className="relative z-10 space-y-5">
          {rows.map((row) => {
            const isOddRow = row.rowIndex % 2 === 1;
            const hasNextRow = row.rowIndex < rows.length - 1;

            return (
              <div key={row.rowIndex} className="relative">
                <div
                  className={`flex flex-col md:flex-row items-stretch gap-3 md:gap-2 ${
                    isOddRow ? 'md:flex-row-reverse' : 'md:flex-row'
                  }`}
                >
                  {row.items.map(({ step, globalIndex }, localIdx) => {
                    const totalTasks = step.tasks?.length || 0;
                    const doneTasks = step.tasks?.filter((t) => t.completed).length || 0;
                    const pct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
                    const isDone = totalTasks > 0 && doneTasks === totalTasks;
                    const isSelected = activeStep?.id === step.id;
                    const isLastInRow = localIdx === row.items.length - 1;
                    const dateRange = computeStepDateRange?.(globalIndex);

                    return (
                      <React.Fragment key={step.id}>
                        <button
                          type="button"
                          onClick={() => onSelectStep(step.id)}
                          className={`group relative flex-1 text-left rounded-2xl p-4 border-2 transition-all flex flex-col justify-between min-h-[152px] ${
                            isSelected
                              ? 'bg-pine-900 text-white border-ink-900 shadow-edge ring-4 ring-marigold-300/45 -translate-y-1'
                              : isDone
                              ? 'bg-leaf-100/80 text-ink-900 border-ink-900 shadow-edge-soft hover:-translate-y-0.5'
                              : 'bg-white text-ink-900 border-ink-900/25 hover:border-ink-900 shadow-edge-soft hover:-translate-y-0.5'
                          }`}
                        >
                          {/* Active Stop-Motion Pin Sticker */}
                          {isSelected && (
                            <span className="absolute -top-2.5 right-4 px-2 py-0.5 rounded-full bg-marigold-300 border-2 border-ink-900 text-[9px] font-extrabold uppercase text-ink-900 shadow-edge-sm sm-sticker-bob">
                              Terpilih
                            </span>
                          )}

                          <span
                            className={`absolute top-3 right-3.5 font-display text-3xl font-extrabold leading-none pointer-events-none select-none ${
                              isSelected
                                ? 'text-white/10'
                                : isDone
                                ? 'text-leaf-600/20'
                                : 'text-ink-900/[0.06]'
                            }`}
                          >
                            {String(globalIndex + 1).padStart(2, '0')}
                          </span>

                          <div>
                            <div className="flex items-center gap-2.5 mb-2.5">
                              <div className="relative flex items-center justify-center shrink-0">
                                <MiniProgressRing
                                  percentage={pct}
                                  isCompleted={isDone}
                                  isActive={isSelected}
                                  size={38}
                                />
                                <span
                                  className={`absolute text-[10px] font-extrabold font-display flex items-center justify-center ${
                                    isSelected
                                      ? 'text-white'
                                      : isDone
                                      ? 'text-leaf-700'
                                      : 'text-ink-900'
                                  }`}
                                >
                                  {isDone ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : String(globalIndex + 1).padStart(2, '0')}
                                </span>
                              </div>

                              <div className="min-w-0">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                    isSelected
                                      ? 'bg-white/15 text-marigold-200'
                                      : isDone
                                      ? 'bg-white border border-ink-900/20 text-leaf-700'
                                      : 'bg-paper-200 text-ink-800'
                                  }`}
                                >
                                  <Clock className="w-2.5 h-2.5 shrink-0" />
                                  <span>{step.duration || '1 Minggu'}</span>
                                </span>
                                {dateRange && (
                                  <div
                                    className={`text-[10px] mt-0.5 flex items-center gap-1 font-medium ${
                                      isSelected ? 'text-leaf-200' : 'text-ink-500'
                                    }`}
                                  >
                                    <Calendar className="w-2.5 h-2.5 shrink-0" />
                                    <span>{dateRange}</span>
                                  </div>
                                )}
                              </div>
                            </div>

                            <h3 className="font-display font-extrabold text-sm leading-snug pr-4 mb-2">
                              {step.title}
                            </h3>
                          </div>

                          {/* Visual Mini Task Dots & Progress Chip */}
                          <div className="pt-2.5 mt-1 border-t [border-top-color:color-mix(in_srgb,currentColor_15%,transparent)] flex items-center justify-between gap-2 text-[11px]">
                            <div className="flex items-center gap-1 min-w-0 flex-wrap">
                              {(step.tasks || []).slice(0, 6).map((t) => (
                                <span
                                  key={t.id}
                                  className={`w-2 h-2 rounded-full border ${
                                    t.completed
                                      ? isSelected
                                        ? 'bg-marigold-300 border-marigold-300'
                                        : 'bg-leaf-500 border-ink-900'
                                      : isSelected
                                      ? 'bg-white/25 border-white/40'
                                      : 'bg-paper-200 border-ink-900/25'
                                  }`}
                                />
                              ))}
                              <span className={`ml-1 text-[10px] font-bold ${isSelected ? 'text-leaf-200' : 'text-ink-600'}`}>
                                {doneTasks}/{totalTasks}
                              </span>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                                isSelected
                                  ? 'bg-marigold-300 text-ink-900'
                                  : isDone
                                  ? 'bg-leaf-700 text-white border border-ink-900'
                                  : 'bg-paper-200 text-ink-800'
                              }`}
                            >
                              {pct}%
                            </span>
                          </div>
                        </button>

                        {!isLastInRow && (
                          <div className="flex items-center justify-center py-0.5 md:py-0 md:px-0.5 shrink-0">
                            <div className="md:hidden w-8 h-8 rounded-full bg-marigold-200 border-2 border-ink-900 flex items-center justify-center text-ink-900 shadow-edge-sm">
                              <ArrowDown className="w-4 h-4" />
                            </div>
                            <div className="hidden md:flex items-center">
                              <svg
                                width="36"
                                height="24"
                                viewBox="0 0 36 24"
                                className={isDone ? 'text-leaf-600' : 'text-ink-900'}
                              >
                                <path
                                  d={isOddRow ? 'M33 12 L5 12' : 'M3 12 L31 12'}
                                  stroke="currentColor"
                                  strokeWidth="2.8"
                                  strokeLinecap="round"
                                  className={isDone ? '' : 'roadmap-path-animated'}
                                />
                                <path
                                  d={isOddRow ? 'M10 7 L4 12 L10 17' : 'M26 7 L32 12 L26 17'}
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2.8"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            </div>
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}

                  {row.items.length < CHUNK_SIZE &&
                    Array.from({ length: CHUNK_SIZE - row.items.length }).map((_, emptyIdx) => (
                      <div key={`empty-${emptyIdx}`} className="hidden md:block flex-1" />
                    ))}
                </div>

                {hasNextRow && (
                  <div
                    className={`flex items-center py-2.5 ${
                      isOddRow ? 'justify-center md:justify-start md:pl-[14%]' : 'justify-center md:justify-end md:pr-[14%]'
                    }`}
                  >
                    <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-marigold-200 border-2 border-ink-900 text-ink-900 text-[11px] font-extrabold shadow-edge-sm">
                      <ArrowDown className="w-3.5 h-3.5 sm-sticker-bob" />
                      <span>Lanjut Baris {row.rowIndex + 2}</span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Finish Line Monument Strip */}
        <div className="relative z-10 mt-6 pt-5 border-t-2 border-ink-900/15 flex flex-col sm:flex-row items-center justify-between gap-3 bg-gradient-to-r from-marigold-100 via-paper-50 to-leaf-100 rounded-2xl p-4 border-2 border-ink-900 shadow-edge-sm">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-marigold-300 border-2 border-ink-900 text-ink-900 flex items-center justify-center shadow-edge-sm shrink-0">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-leaf-700">
                Garis Finish Target
              </div>
              <div className="text-xs sm:text-sm font-extrabold text-ink-900">
                {roadmap.finishLine || roadmap.title}
              </div>
            </div>
          </div>
          <span className="whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border-2 border-ink-900 text-ink-900 text-[11px] font-extrabold shrink-0">
            <Flag className="w-3 h-3 text-coral-600" />
            <span>{steps.length} Tahap</span>
          </span>
        </div>
      </div>

      {/* Step Inspector Panel */}
      {activeStep && (
        <div className="relative">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 mb-2.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-ink-900 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-leaf-600 shrink-0" />
              <span>Detail Tahap #{resolvedActiveIdx + 1}</span>
            </span>
            <span className="text-[11px] font-semibold text-ink-500">
              Ketuk teks untuk mengedit atau tandai tugas selesai
            </span>
          </div>

          <StepCard
            step={activeStep}
            index={resolvedActiveIdx}
            totalSteps={steps.length}
            onUpdateStep={onUpdateStep}
            onDeleteStep={onDeleteStep}
            onMoveUp={onMoveUp}
            onMoveDown={onMoveDown}
            onRefineWithAI={onRefineWithAI}
            isRefining={isRefining}
            estimatedDateRange={computeStepDateRange?.(resolvedActiveIdx)}
            isActiveStep={true}
            isCollapsed={false}
onRequestPhaseInsight={onRequestPhaseInsight}
          />
        </div>
      )}
    </div>
  );
}
