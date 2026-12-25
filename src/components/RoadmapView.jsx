import React, { useState, useEffect } from 'react';
import StepCard from './StepCard';
import RoadmapCanvasMap from './RoadmapCanvasMap';
import { ProgressTerrainGauge } from './StopMotionWidgets';
import { 
  Image as ImageIcon, 
  Copy, 
  Check, 
  Plus, 
  Calendar,
  Edit3,
  ArrowLeft,
  ArrowRight,
  Map,
  GitBranch,
  Target,
  Trophy,
  Play,
  ChevronsDownUp,
  ChevronsUpDown,
  Sparkles as VisionIcon,
  CalendarClock
} from 'lucide-react';
import { formatRoadmapAsMarkdown } from '../services/exportImage';
import TimeframePicker from './TimeframePicker';
import RescheduleOffer from './RescheduleOffer';
import { PaceBadge } from './VisionRoadmapsInsightPanel';
import { computePace, formatRange, formatTimeframe, isValidTimeframe, resolveTimeframe, scheduleSteps } from '../services/timeframe';

export default function RoadmapView({
  roadmap,
  onUpdateRoadmap,
  onOpenExportModal,
  onBackToForm,
  onRefineStep,
  isRefining,
  onRequestDeleteStep,
  onRequestPhaseInsight,
  onReschedule,
  onSetTimeframe,
  sourceVision = null,
  onOpenVision,
  habitsById = null,
  habitBusyTaskId = null,
  onTaskHabit,
  onTapHabit,
  onOpenItem
}) {
  const [tfEditing, setTfEditing] = useState(false);
  const [tfDraft, setTfDraft] = useState(null);
  const hasTimeframe = isValidTimeframe(roadmap.timeframe);
  const pace = computePace(roadmap);
  // Structural step changes keep the phases inside the roadmap's date range.
  const withSchedule = (r) => (isValidTimeframe(r.timeframe) ? { ...r, steps: scheduleSteps(r.steps || [], r.timeframe) } : r);

  const [isEditingHeader, setIsEditingHeader] = useState(false);
  const [title, setTitle] = useState(roadmap.title || '');
  const [summary, setSummary] = useState(roadmap.summary || '');
  const [copiedMd, setCopiedMd] = useState(false);
  const [visualMode, setVisualMode] = useState('timeline'); // 'timeline' | 'snake' | 'focus'
  const [activeStepId, setActiveStepId] = useState(null);
  const [collapsedMap, setCollapsedMap] = useState({});
  const [allCollapsed, setAllCollapsed] = useState(false);

  // Sync local edit state when switching roadmaps
  useEffect(() => {
    setTitle(roadmap.title || '');
    setSummary(roadmap.summary || '');
    setIsEditingHeader(false);
    setCollapsedMap({});
    setAllCollapsed(false);
  }, [roadmap.id, roadmap.title, roadmap.summary]);

  // Calculate overall stats
  const steps = roadmap.steps || [];
  const totalSteps = steps.length;
  const allTasks = steps.flatMap(s => s.tasks || []);
  const totalTasks = allTasks.length;
  const completedTasks = allTasks.filter(t => t.completed).length;
  const progressPercentage = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  // Determine the current focus step (first step with incomplete tasks)
  const firstIncompleteStep = steps.find(s => (s.tasks || []).some(t => !t.completed));
  const currentFocusStepId = firstIncompleteStep?.id || steps[steps.length - 1]?.id || null;

  // Update step
  const handleUpdateStep = (stepId, updatedStep) => {
    const updatedSteps = steps.map(s => s.id === stepId ? updatedStep : s);
    onUpdateRoadmap({
      ...roadmap,
      steps: updatedSteps,
      updatedAt: new Date().toISOString()
    });
  };

  // Add new step
  const handleAddNewStep = () => {
    const newStepNumber = totalSteps + 1;
    const newStep = {
      id: `step-${Date.now()}`,
      title: `Tahap ${newStepNumber}: Milestone Baru`,
      duration: '1 Minggu',
      description: 'Deskripsikan tujuan dan target tindakan dari tahap ini.',
      tasks: [
        { id: `task-${Date.now()}-1`, text: 'Tentukan target spesifik dan sumber daya yang dibutuhkan', completed: false },
        { id: `task-${Date.now()}-2`, text: 'Mulai eksekusi tugas utama tahap ini', completed: false }
      ]
    };
    onUpdateRoadmap(withSchedule({
      ...roadmap,
      steps: [...steps, newStep],
      updatedAt: new Date().toISOString()
    }));
    setActiveStepId(newStep.id);
  };

  // Move step up
  const handleMoveUp = (index) => {
    if (index <= 0) return;
    const newSteps = [...steps];
    const temp = newSteps[index];
    newSteps[index] = newSteps[index - 1];
    newSteps[index - 1] = temp;
    onUpdateRoadmap(withSchedule({ ...roadmap, steps: newSteps, updatedAt: new Date().toISOString() }));
  };

  // Move step down
  const handleMoveDown = (index) => {
    if (index >= totalSteps - 1) return;
    const newSteps = [...steps];
    const temp = newSteps[index];
    newSteps[index] = newSteps[index + 1];
    newSteps[index + 1] = temp;
    onUpdateRoadmap(withSchedule({ ...roadmap, steps: newSteps, updatedAt: new Date().toISOString() }));
  };

  // Save title and summary inline edit
  const handleSaveHeader = () => {
    onUpdateRoadmap({
      ...roadmap,
      title: title.trim() || roadmap.title,
      summary: summary.trim() || roadmap.summary,
      updatedAt: new Date().toISOString()
    });
    setIsEditingHeader(false);
  };

  // Copy Markdown
  const handleCopyMarkdown = async () => {
    try {
      const md = formatRoadmapAsMarkdown(roadmap);
      await navigator.clipboard.writeText(md);
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 2000);
    } catch (e) {
      console.error('Failed to copy markdown:', e);
    }
  };

  // Toggle collapse single step
  const handleToggleCollapseStep = (stepId) => {
    setCollapsedMap(prev => ({
      ...prev,
      [stepId]: !prev[stepId]
    }));
  };

  // Toggle collapse all steps
  const handleToggleCollapseAll = () => {
    const nextState = !allCollapsed;
    const updatedMap = {};
    steps.forEach(s => {
      updatedMap[s.id] = nextState;
    });
    setCollapsedMap(updatedMap);
    setAllCollapsed(nextState);
  };

  // Compute estimated calendar ranges per step based on roadmap.startDate
  const computeStepDateRange = (stepIndex) => {
    const planned = steps[stepIndex];
    if (hasTimeframe && planned?.plannedStart && planned?.plannedEnd) return formatRange(planned.plannedStart, planned.plannedEnd);
    if (!roadmap.startDate) return null;
    try {
      const start = new Date(roadmap.startDate);
      if (Number.isNaN(start.getTime())) return null;

      let cumulativeDays = 0;
      for (let i = 0; i < stepIndex; i++) {
        const dStr = (steps[i]?.duration || '').toLowerCase();
        if (dStr.includes('hari')) {
          cumulativeDays += parseInt(dStr, 10) || 3;
        } else if (dStr.includes('minggu') || dStr.includes('week')) {
          cumulativeDays += (parseInt(dStr, 10) || 1) * 7;
        } else if (dStr.includes('bulan') || dStr.includes('month')) {
          cumulativeDays += (parseInt(dStr, 10) || 1) * 30;
        } else {
          cumulativeDays += 7;
        }
      }

      const stepStart = new Date(start.getTime() + cumulativeDays * 24 * 60 * 60 * 1000);
      const curDur = (steps[stepIndex]?.duration || '').toLowerCase();
      let stepDays = 7;
      if (curDur.includes('hari')) stepDays = parseInt(curDur, 10) || 3;
      else if (curDur.includes('minggu') || curDur.includes('week')) stepDays = (parseInt(curDur, 10) || 1) * 7;
      else if (curDur.includes('bulan') || curDur.includes('month')) stepDays = (parseInt(curDur, 10) || 1) * 30;

      const stepEnd = new Date(stepStart.getTime() + stepDays * 24 * 60 * 60 * 1000);
      const formatD = (d) => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
      return `${formatD(stepStart)} s/d ${formatD(stepEnd)}`;
    } catch (e) {
      return null;
    }
  };

  const handleJumpToStep = (stepId) => {
    setActiveStepId(stepId);
    if (visualMode === 'timeline') {
      setCollapsedMap((prev) => ({ ...prev, [stepId]: false }));
      requestAnimationFrame(() => {
        document.getElementById(`step-${stepId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  };

  // Circular progress ring dimensions for Hero Mission Control
  const heroRingSize = 104;
  const heroStroke = 8;
  const heroRadius = (heroRingSize - heroStroke) / 2;
  const heroCircumference = 2 * Math.PI * heroRadius;
  const heroOffset = heroCircumference - (progressPercentage / 100) * heroCircumference;

  return (
    <div className="w-full max-w-6xl mx-auto pb-16 sm-enter">
      {/* Top Back Button */}
      <div className="flex items-center mb-4">
        <button
          type="button"
          onClick={onBackToForm}
          className="sm-press-soft whitespace-nowrap inline-flex items-center gap-1.5 text-xs font-extrabold text-ink-900 px-3.5 py-2 rounded-full bg-paper-50 hover:bg-marigold-100"
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          <span>Buat Rencana Baru</span>
        </button>
      </div>

      {/* HERO MISSION CONTROL DIORAMA BANNER */}
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-pine-950 via-pine-900 to-pine-800 text-white p-5 sm:p-7 md:p-8 shadow-pop mb-6 border-2 border-ink-900">
        <div className="absolute inset-0 roadmap-grid-bg-dark opacity-35 pointer-events-none" />
        <div className="absolute -top-24 right-10 w-80 h-80 rounded-full bg-leaf-400/15 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-16 w-72 h-72 rounded-full bg-marigold-300/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          {/* Left: Badge + Editable Title/Summary + Goal->Finish + Interactive Terrain Gauge */}
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              {sourceVision && (
                <button
                  type="button"
                  onClick={() => onOpenVision?.(sourceVision.id)}
                  className="whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-marigold-300 text-ink-900 border border-ink-900 text-[11px] font-extrabold hover:bg-marigold-200"
                  title="Buka vision board asal roadmap ini"
                >
                  <VisionIcon className="w-3 h-3 shrink-0" />
                  <span className="truncate max-w-[220px]">Bagian dari {sourceVision.title}</span>
                </button>
              )}
              {hasTimeframe ? (
                <button
                  type="button"
                  onClick={() => {
                    setTfDraft(resolveTimeframe('custom', { start: roadmap.timeframe.start, end: roadmap.timeframe.end }));
                    setTfEditing((v) => !v);
                  }}
                  className="whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/12 border border-white/15 text-[11px] text-paper-50 hover:bg-white/20"
                  title="Ubah jangka waktu"
                >
                  <Calendar className="w-3 h-3 text-marigold-300 shrink-0" />
                  <span className="font-bold">{formatTimeframe(roadmap.timeframe)}</span>
                  <Edit3 className="w-3 h-3 text-marigold-200 shrink-0" />
                </button>
              ) : (
                <>
                  <div className="whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/12 border border-white/15 text-[11px] text-paper-50">
                    <Calendar className="w-3 h-3 text-marigold-300 shrink-0" />
                    <span>Mulai:</span>
                    <input
                      type="date"
                      value={roadmap.startDate || ''}
                      onChange={(e) => onUpdateRoadmap({ ...roadmap, startDate: e.target.value })}
                      className="bg-transparent text-white font-bold outline-none cursor-pointer [color-scheme:dark]"
                    />
                  </div>
                  {onSetTimeframe && (
                    <button
                      type="button"
                      onClick={() => {
                        setTfDraft(resolveTimeframe('3m'));
                        setTfEditing((v) => !v);
                      }}
                      className="whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-marigold-300 text-ink-900 border border-ink-900 text-[11px] font-extrabold hover:bg-marigold-200"
                    >
                      <CalendarClock className="w-3 h-3 shrink-0" /> Atur jangka waktu
                    </button>
                  )}
                </>
              )}
              {pace && <PaceBadge status={pace.status} />}
            </div>

            {tfEditing && onSetTimeframe && (
              <div className="mb-4 p-3 rounded-2xl bg-paper-50 text-ink-900 border-2 border-ink-900 shadow-edge-sm space-y-2.5 sm-enter">
                <p className="text-[11px] font-extrabold text-ink-700">
                  Jangka waktu roadmap. Fase-fase akan dijadwalkan ulang secara proporsional, centang tugasmu tidak berubah.
                </p>
                <TimeframePicker value={tfDraft} onChange={setTfDraft} />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={!tfDraft || Boolean(tfDraft.error)}
                    onClick={() => {
                      onSetTimeframe(tfDraft);
                      setTfEditing(false);
                    }}
                    className="sm-press px-4 py-1.5 rounded-full bg-leaf-700 hover:bg-leaf-600 text-white text-xs font-extrabold disabled:opacity-40"
                  >
                    Simpan jangka waktu
                  </button>
                  <button type="button" onClick={() => setTfEditing(false)} className="px-4 py-1.5 rounded-full bg-paper-200 text-ink-800 text-xs font-bold">
                    Batal
                  </button>
                </div>
              </div>
            )}

            {pace && pace.status !== 'selesai' && (
              <div className="mb-4 max-w-xl space-y-1.5">
                <div className="relative h-2.5 rounded-full bg-white/15 border border-white/20 overflow-hidden">
                  <div className="absolute inset-y-0 left-0 bg-leaf-400" style={{ width: `${pace.actualPct}%` }} />
                  <div className="absolute inset-y-0 w-0.5 bg-marigold-300" style={{ left: `calc(${pace.expectedPct}% - 1px)` }} title="Target hari ini" />
                </div>
                <p className="text-[11px] text-paper-50/85 font-semibold">
                  {pace.status === 'belum mulai'
                    ? `Mulai dalam ${pace.startsInDays} hari lagi.`
                    : pace.status === 'lewat tenggat'
                    ? `Lewat tenggat ${pace.overdueDays} hari. Progres ${pace.actualPct}%.`
                    : `Hari ke-${pace.elapsedDays} dari ${pace.days} · target waktu ${pace.expectedPct}% · progres ${pace.actualPct}% · sisa ${pace.remainingDays} hari`}
                </p>
              </div>
            )}

            {isEditingHeader ? (
              <div className="space-y-3 bg-black/25 p-4 rounded-2xl border-2 border-white/15">
                <div>
                  <label className="text-[10px] font-extrabold text-marigold-300 uppercase tracking-wider block mb-1">
                    Judul Roadmap
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full font-display text-xl sm:text-2xl font-extrabold text-white bg-white/10 px-3 py-2 border-2 border-leaf-400/60 rounded-xl outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-extrabold text-marigold-300 uppercase tracking-wider block mb-1">
                    Ringkasan Strategi
                  </label>
                  <textarea
                    rows={2}
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    className="w-full text-xs sm:text-sm text-paper-50 bg-white/10 px-3 py-2 border-2 border-leaf-400/60 rounded-xl outline-none resize-none"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveHeader}
                    className="sm-press px-4 py-1.5 rounded-full bg-leaf-700 hover:bg-leaf-600 text-white text-xs font-extrabold"
                  >
                    Simpan Perubahan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTitle(roadmap.title);
                      setSummary(roadmap.summary);
                      setIsEditingHeader(false);
                    }}
                    className="px-4 py-1.5 rounded-full bg-white/15 text-white text-xs font-bold hover:bg-white/25 transition-colors"
                  >
                    Batal
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-start gap-2.5 mb-2">
                  <h1 id="roadmap-title" className="font-display text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-paper-50 leading-tight">
                    {roadmap.title}
                  </h1>
                  <button
                    type="button"
                    onClick={() => setIsEditingHeader(true)}
                    className="p-1.5 rounded-full bg-white/12 hover:bg-white/25 text-marigold-200 hover:text-white transition-colors shrink-0 mt-1 border border-white/15"
                    title="Edit judul dan ringkasan"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-emerald-100/85 text-xs sm:text-sm leading-relaxed max-w-2xl mb-4">
                  {roadmap.summary}
                </p>
              </div>
            )}

            {/* Journey Goal -> Finish Line Route Tickets */}
            {(roadmap.goal || roadmap.finishLine) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {roadmap.goal && (
                  <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-black/25 border border-white/15 min-w-0">
                    <span className="px-2 py-0.5 rounded-lg bg-leaf-700 text-white text-[10px] font-extrabold uppercase shrink-0 mt-0.5 border border-leaf-300/40">
                      Tujuan
                    </span>
                    <span className="text-paper-50/95 leading-snug font-medium">{roadmap.goal}</span>
                  </div>
                )}
                {roadmap.finishLine && (
                  <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-black/25 border border-white/15 min-w-0">
                    <span className="px-2 py-0.5 rounded-lg bg-marigold-300 text-ink-900 text-[10px] font-extrabold uppercase shrink-0 mt-0.5 border border-ink-900">
                      Finish
                    </span>
                    <span className="text-white font-semibold leading-snug">{roadmap.finishLine}</span>
                  </div>
                )}
              </div>
            )}

            {/* Live Stop-Motion Terrain Progress Horizon */}
            <ProgressTerrainGauge
              steps={steps}
              progressPercentage={progressPercentage}
              currentFocusStepId={currentFocusStepId}
              onSelectStep={handleJumpToStep}
            />
          </div>

          {/* Right: Circular Progress Hub + Primary Studio CTA */}
          <div className="flex flex-col sm:flex-row lg:flex-col items-center sm:justify-between lg:items-end gap-4 bg-white/[0.08] border-2 border-white/20 rounded-3xl p-4 sm:p-5 backdrop-blur-md shrink-0 lg:min-w-[270px]">
            <div className="flex items-center gap-4 w-full sm:w-auto lg:w-full justify-between">
              <div className="relative flex items-center justify-center shrink-0">
                <svg width={heroRingSize} height={heroRingSize} className="-rotate-90">
                  <circle
                    cx={heroRingSize / 2}
                    cy={heroRingSize / 2}
                    r={heroRadius}
                    fill="transparent"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth={heroStroke}
                  />
                  <circle
                    cx={heroRingSize / 2}
                    cy={heroRingSize / 2}
                    r={heroRadius}
                    fill="transparent"
                    stroke={progressPercentage === 100 ? '#FFD166' : '#45BF86'}
                    strokeWidth={heroStroke}
                    strokeDasharray={heroCircumference}
                    strokeDashoffset={heroOffset}
                    strokeLinecap="round"
                    className="transition-all duration-500 ease-out"
                  />
                </svg>
                <div className="absolute flex flex-col items-center justify-center text-center">
                  <span className="font-display text-2xl font-extrabold text-white leading-none">
                    {progressPercentage}%
                  </span>
                  <span className="text-[9px] uppercase tracking-wider text-leaf-200 font-extrabold mt-0.5">
                    Progres
                  </span>
                </div>
              </div>

              <div className="text-left">
                <div className="text-sm font-extrabold text-marigold-300">
                  {completedTasks} dari {totalTasks} tugas
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 w-full">
              <button
                type="button"
                onClick={onOpenExportModal}
                className="sm-press w-full px-5 py-3 rounded-2xl bg-marigold-300 hover:bg-marigold-200 text-ink-900 font-extrabold text-xs flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <ImageIcon className="w-4 h-4 shrink-0" />
                <span>Pratinjau & Unduh Gambar</span>
              </button>

              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="w-full px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs flex items-center justify-center gap-1.5 border border-white/20 transition-colors btn-press whitespace-nowrap"
              >
                {copiedMd ? <Check className="w-3.5 h-3.5 text-leaf-300 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
                <span>{copiedMd ? 'Tersalin!' : 'Salin Ringkasan Teks'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {onReschedule && (
        <div className="mb-6 empty:hidden">
          <RescheduleOffer key={roadmap.id} roadmap={roadmap} pace={pace} onReschedule={onReschedule} onUpdateRoadmap={onUpdateRoadmap} />
        </div>
      )}

      {/* VIEW SWITCHER & QUICK CONTROLS BAR */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-6 bg-paper-50 p-2.5 sm:p-3 rounded-3xl border-2 border-ink-900 shadow-sheet">
        <div className="grid grid-cols-3 gap-1.5 bg-paper-200 p-1.5 rounded-2xl border border-ink-900/15">
          {[
            { id: 'timeline', label: 'Jalur Langkah', icon: Map },
            { id: 'snake', label: 'Peta Alur', icon: GitBranch },
            { id: 'focus', label: 'Mode Fokus', icon: Target }
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = visualMode === tab.id;
            return (
              <button
                type="button"
                key={tab.id}
                onClick={() => setVisualMode(tab.id)}
                className={`flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 py-2 rounded-xl text-[11px] sm:text-xs font-extrabold whitespace-nowrap transition-all ${
                  isActive
                    ? 'sm-press bg-pine-900 text-white'
                    : 'text-ink-700 hover:text-ink-900 hover:bg-white/75'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-marigold-300' : 'text-ink-500'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between md:justify-end gap-2 px-1">
          {visualMode === 'timeline' && (
            <button
              type="button"
              onClick={handleToggleCollapseAll}
              className="sm-press-soft whitespace-nowrap inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white text-ink-800 text-xs font-extrabold"
            >
              {allCollapsed ? (
                <>
                  <ChevronsUpDown className="w-3.5 h-3.5 text-leaf-600 shrink-0" />
                  <span>Buka Semua Tugas</span>
                </>
              ) : (
                <>
                  <ChevronsDownUp className="w-3.5 h-3.5 text-leaf-600 shrink-0" />
                  <span>Lipat Semua Tugas</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleAddNewStep}
            className="sm-press whitespace-nowrap inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-leaf-700 hover:bg-leaf-600 text-white text-xs font-extrabold ml-auto md:ml-0"
          >
            <Plus className="w-3.5 h-3.5 shrink-0 stroke-[2.5]" />
            <span>Tambah Langkah</span>
          </button>
        </div>
      </div>

      {/* VISUALIZATION CONTENT BASED ON ACTIVE TAB */}
      {visualMode === 'snake' || visualMode === 'focus' ? (
        <RoadmapCanvasMap
          mode={visualMode}
          roadmap={roadmap}
          activeStepId={activeStepId || currentFocusStepId}
          onSelectStep={(id) => setActiveStepId(id)}
          onUpdateStep={handleUpdateStep}
          onMoveUp={handleMoveUp}
          onMoveDown={handleMoveDown}
          onRefineWithAI={onRefineStep}
          isRefining={isRefining}
          onDeleteStep={onRequestDeleteStep}
          computeStepDateRange={computeStepDateRange}
          onRequestPhaseInsight={onRequestPhaseInsight}
        />
      ) : (
        /* DEFAULT MODE: PAPERCRAFT WINDING TIMELINE MAP */
        <div className="relative pt-2">
          {/* START POINT MONUMENT BADGE */}
          <div className="relative z-10 flex items-center justify-center mb-6">
            <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-pine-900 text-white shadow-edge border-2 border-ink-900">
              <div className="w-7 h-7 rounded-full bg-leaf-400 border-2 border-ink-900 text-ink-900 flex items-center justify-center shrink-0">
                <Play className="w-3 h-3 fill-current ml-0.5" />
              </div>
              <div className="text-left">
                <div className="text-xs font-extrabold leading-tight whitespace-nowrap">
                  {roadmap.startDate
                    ? new Date(roadmap.startDate).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric'
                      })
                    : 'Mulai Hari Ini'}
                </div>
              </div>
            </div>
          </div>

          {/* TIMELINE TRACK & MILESTONE ROWS */}
          <div className="relative">
            {/* Base Spine Track Line */}
            <div
              aria-hidden="true"
              className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-2 rounded-full bg-paper-200 border border-ink-900/20 overflow-hidden"
            >
              <div
                className="w-full rounded-full bg-gradient-to-b from-leaf-400 via-leaf-500 to-pine-800 transition-all duration-500 ease-out"
                style={{ height: `${progressPercentage}%` }}
              />
            </div>

            <div className="space-y-6 lg:space-y-9 relative z-10 sm-live-rise-list">
              {steps.map((step, index) => {
                const isEvenIndex = index % 2 === 0;
                const totalT = step.tasks?.length || 0;
                const doneT = step.tasks?.filter(t => t.completed).length || 0;
                const pct = totalT > 0 ? Math.round((doneT / totalT) * 100) : 0;
                const isDone = totalT > 0 && doneT === totalT;
                const isFocus = step.id === currentFocusStepId && !isDone;
                const dateRange = computeStepDateRange(index);

                const nodeSize = 64;
                const nodeStroke = 3.5;
                const nodeRadius = (nodeSize - nodeStroke) / 2;
                const nodeCirc = 2 * Math.PI * nodeRadius;
                const nodeOffset = nodeCirc - (pct / 100) * nodeCirc;

                return (
                  <div
                    key={step.id}
                    id={`step-${step.id}`}
                    className="scroll-mt-24 relative flex flex-col lg:flex-row lg:items-center"
                  >
                    <div className="w-full grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-20 items-start relative">
                      {/* Left Column */}
                      <div className={`${isEvenIndex ? 'block' : 'hidden lg:block'} min-w-0`}>
                        {isEvenIndex ? (
                          <div className="relative">
                            <div
                              aria-hidden="true"
                              className={`hidden lg:block absolute top-10 -right-10 w-10 h-0.5 ${
                                isDone
                                  ? 'bg-leaf-500'
                                  : isFocus
                                  ? 'bg-ink-900'
                                  : 'bg-ink-900/25'
                              }`}
                            />
                            <StepCard
                              step={step}
                              index={index}
                              totalSteps={totalSteps}
                              onUpdateStep={handleUpdateStep}
                              onDeleteStep={onRequestDeleteStep}
                              onMoveUp={handleMoveUp}
                              onMoveDown={handleMoveDown}
                              onRefineWithAI={onRefineStep}
                              isRefining={isRefining}
                              estimatedDateRange={dateRange}
                              isActiveStep={isFocus}
                              isCollapsed={Boolean(collapsedMap[step.id])}
                              onToggleCollapse={handleToggleCollapseStep}
                              onRequestPhaseInsight={onRequestPhaseInsight}
                              habitsById={habitsById}
                              habitBusyTaskId={habitBusyTaskId}
                              onTaskHabit={onTaskHabit ? (action, st, task) => onTaskHabit(action, roadmap, st, task) : undefined}
                              onTapHabit={onTapHabit}
                              onOpenItem={onOpenItem}
                            />
                          </div>
                        ) : null}
                      </div>

                      {/* DESKTOP MILESTONE NODE HUB ON SPINE */}
                      <div className="hidden lg:flex absolute left-1/2 -translate-x-1/2 top-4 z-20 flex-col items-center">
                        <div
                          className={`relative w-12 h-12 rounded-full flex items-center justify-center border-2 border-ink-900 transition-transform duration-200 ${
                            isDone
                              ? 'bg-leaf-700 text-white shadow-edge-sm'
                              : isFocus
                              ? 'bg-marigold-300 text-ink-900 shadow-edge scale-110 ring-4 ring-marigold-300/40'
                              : 'bg-paper-50 text-ink-900 shadow-edge-soft'
                          }`}
                        >
                          {pct > 0 && !isDone && (
                            <svg
                              width={nodeSize}
                              height={nodeSize}
                              viewBox={`0 0 ${nodeSize} ${nodeSize}`}
                              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-90 pointer-events-none"
                            >
                              <circle
                                cx={nodeSize / 2}
                                cy={nodeSize / 2}
                                r={nodeRadius}
                                fill="transparent"
                                stroke="currentColor"
                                strokeWidth={nodeStroke}
                                strokeDasharray={nodeCirc}
                                strokeDashoffset={nodeOffset}
                                strokeLinecap="round"
                                className="sm-live-ring text-leaf-600"
                              />
                            </svg>
                          )}

                          <span className="font-display text-sm font-extrabold relative z-10 leading-none">
                            {isDone ? <Check className="w-5 h-5 stroke-[3]" /> : String(index + 1).padStart(2, '0')}
                          </span>
                        </div>
                      </div>

                      {/* Right Column */}
                      <div className={`${!isEvenIndex ? 'block' : 'hidden lg:block'} min-w-0`}>
                        {!isEvenIndex ? (
                          <div className="relative">
                            <div
                              aria-hidden="true"
                              className={`hidden lg:block absolute top-10 -left-10 w-10 h-0.5 ${
                                isDone
                                  ? 'bg-leaf-500'
                                  : isFocus
                                  ? 'bg-ink-900'
                                  : 'bg-ink-900/25'
                              }`}
                            />
                            <StepCard
                              step={step}
                              index={index}
                              totalSteps={totalSteps}
                              onUpdateStep={handleUpdateStep}
                              onDeleteStep={onRequestDeleteStep}
                              onMoveUp={handleMoveUp}
                              onMoveDown={handleMoveDown}
                              onRefineWithAI={onRefineStep}
                              isRefining={isRefining}
                              estimatedDateRange={dateRange}
                              isActiveStep={isFocus}
                              isCollapsed={Boolean(collapsedMap[step.id])}
                              onToggleCollapse={handleToggleCollapseStep}
                              onRequestPhaseInsight={onRequestPhaseInsight}
                              habitsById={habitsById}
                              habitBusyTaskId={habitBusyTaskId}
                              onTaskHabit={onTaskHabit ? (action, st, task) => onTaskHabit(action, roadmap, st, task) : undefined}
                              onTapHabit={onTapHabit}
                              onOpenItem={onOpenItem}
                            />
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* FINISH LINE MONUMENT CARD */}
          <div className="relative z-10 mt-8 lg:max-w-xl lg:mx-auto">
            <div
              className={`rounded-3xl p-5 sm:p-6 border-2 border-ink-900 shadow-pop transition-all ${
                progressPercentage === 100
                  ? 'bg-gradient-to-r from-marigold-300 via-marigold-200 to-leaf-200 text-ink-900'
                  : 'bg-paper-50 text-ink-900'
              }`}
            >
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3.5">
                  <div
                    className={`w-12 h-12 rounded-2xl border-2 border-ink-900 flex items-center justify-center shrink-0 shadow-edge-sm ${
                      progressPercentage === 100
                        ? 'bg-leaf-400 text-ink-900 sm-sticker-bob'
                        : 'bg-marigold-300 text-ink-900'
                    }`}
                  >
                    <Trophy className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-display text-base sm:text-lg font-extrabold leading-snug text-ink-900">
                      {roadmap.finishLine || 'Semua langkah tuntas & siap dirayakan!'}
                    </h3>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onOpenExportModal}
                  className="sm-press w-full sm:w-auto px-4 py-2.5 rounded-full bg-pine-900 hover:bg-pine-800 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
                >
                  <ImageIcon className="w-3.5 h-3.5 shrink-0 text-marigold-300" />
                  <span>Simpan Gambar</span>
                </button>
              </div>
            </div>
          </div>

          {/* Bottom Add Step Button */}
          <div className="mt-6 lg:max-w-xl lg:mx-auto">
            <button
              type="button"
              onClick={handleAddNewStep}
              className="sm-press-soft w-full py-3.5 rounded-3xl border-2 border-dashed border-ink-900/35 hover:border-ink-900 bg-paper-50/90 hover:bg-leaf-100/70 text-ink-800 hover:text-ink-900 text-xs font-extrabold flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4 text-leaf-600" />
              <span>Tambah Tahap Baru ke Jalur Ini</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
