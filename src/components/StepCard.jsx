import React, { useState } from 'react';
import {
  Check,
  Trash2,
  Plus,
  ChevronUp,
  ChevronDown,
  Sparkles,
  Clock,
  Calendar,
  Edit2,
  Wand2,
  ChevronRight
} from 'lucide-react';
import PhaseInsightPanel from './PhaseInsightPanel';
import EnergyCost from './EnergyCost';
import AiWorking from './AiWorking';
import TaskDurationEditor from './TaskDurationEditor';
import TaskHabitRow from './TaskHabitRow';

export default function StepCard({
  step,
  index,
  totalSteps,
  onUpdateStep,
  onDeleteStep,
  onMoveUp,
  onMoveDown,
  onRefineWithAI,
  isRefining,
  estimatedDateRange,
  isActiveStep = false,
  isCollapsed: controlledCollapsed,
  onToggleCollapse,
  onRequestPhaseInsight,
  habitsById = null,
  habitBusyTaskId = null,
  onTaskHabit,
  onTapHabit,
  onOpenItem
}) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [isEditingDesc, setIsEditingDesc] = useState(false);
  const [isEditingDuration, setIsEditingDuration] = useState(false);
  const [newTaskText, setNewTaskText] = useState('');
  const [showAiMenu, setShowAiMenu] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [localCollapsed, setLocalCollapsed] = useState(false);
  const [dismissedError, setDismissedError] = useState(null);
  const refineBusy = Boolean(isRefining) && !isRefining.done;
  const busyHere = refineBusy && isRefining.stepId === step.id;
  const refineError = isRefining && isRefining.done && isRefining.stepId === step.id && isRefining !== dismissedError ? isRefining.error : '';

  const isCollapsed = typeof controlledCollapsed === 'boolean' ? controlledCollapsed : localCollapsed;
  const handleToggleCollapse = () => {
    if (onToggleCollapse) {
      onToggleCollapse(step.id);
    } else {
      setLocalCollapsed((prev) => !prev);
    }
  };

  const completedTasksCount = step.tasks?.filter(t => t.completed)?.length || 0;
  const totalTasksCount = step.tasks?.length || 0;
  const isAllCompleted = totalTasksCount > 0 && completedTasksCount === totalTasksCount;
  const formattedNumber = String(index + 1).padStart(2, '0');

  const handleToggleTask = (taskId) => {
    const updatedTasks = step.tasks.map(t =>
      t.id === taskId ? { ...t, completed: !t.completed } : t
    );
    onUpdateStep(step.id, { ...step, tasks: updatedTasks });
  };

  const handleAddTask = (e) => {
    e?.preventDefault();
    if (!newTaskText.trim()) return;
    const newTask = {
      id: `task-${step.id}-${Date.now()}`,
      text: newTaskText.trim(),
      completed: false
    };
    onUpdateStep(step.id, {
      ...step,
      tasks: [...(step.tasks || []), newTask]
    });
    setNewTaskText('');
  };

  const handleUpdateTaskText = (taskId, newText) => {
    const updatedTasks = step.tasks.map(t =>
      t.id === taskId ? { ...t, text: newText.trim() || t.text } : t
    );
    onUpdateStep(step.id, { ...step, tasks: updatedTasks });
    setEditingTaskId(null);
  };

  const handleSetTaskDays = (taskId, days) => {
    const updatedTasks = step.tasks.map((t) => {
      if (t.id !== taskId) return t;
      const { manualDays, ...rest } = t;
      return days ? { ...rest, manualDays: days } : rest;
    });
    onUpdateStep(step.id, { ...step, tasks: updatedTasks });
  };

  const handleDeleteTask = (taskId) => {
    const updatedTasks = step.tasks.filter(t => t.id !== taskId);
    onUpdateStep(step.id, { ...step, tasks: updatedTasks });
  };

  const cardSurfaceClass = isAllCompleted
    ? 'bg-gradient-to-br from-leaf-100/75 via-paper-50 to-paper-50 border-ink-900 shadow-sheet'
    : isActiveStep
    ? 'bg-paper-50 border-ink-900 shadow-edge ring-4 ring-marigold-300/35'
    : 'bg-paper-50 border-ink-900/25 shadow-sheet hover:border-ink-900/60';

  return (
    <div className={`relative w-full min-w-0 rounded-3xl transition-all duration-200 border-2 ${cardSurfaceClass} p-3.5 sm:p-6`}>
      {/* Clipped Background Watermark Layer */}
      <div className="absolute inset-0 overflow-hidden rounded-3xl pointer-events-none" aria-hidden="true">
        <span
          className={`select-none font-display font-extrabold text-6xl sm:text-7xl leading-none absolute -top-1 right-4 ${
            isAllCompleted
              ? 'text-leaf-500/15'
              : isActiveStep
              ? 'text-marigold-400/20'
              : 'text-ink-900/[0.045]'
          }`}
        >
          {formattedNumber}
        </span>
      </div>

      {/* Top Meta Bar */}
      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          {isAllCompleted ? (
            <span key="status-done" className="whitespace-nowrap px-3 py-1 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 bg-leaf-700 text-white border-2 border-ink-900 shadow-edge-sm sm-live-pop">
              <Check className="w-3 h-3 stroke-[3]" />
              <span>Tuntas</span>
            </span>
          ) : isActiveStep ? (
            <span key="status-focus" className="whitespace-nowrap px-3 py-1 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1.5 bg-marigold-300 text-ink-900 border-2 border-ink-900 shadow-edge-sm sm-live-pop">
              <span className="w-2 h-2 rounded-full bg-ink-900 sm-beacon" />
              <span>Fokus Saat Ini</span>
            </span>
          ) : null}

          {/* Duration Badge (Inline Editable) */}
          {isEditingDuration ? (
            <input
              type="text"
              defaultValue={step.duration}
              autoFocus
              onBlur={(e) => {
                onUpdateStep(step.id, { ...step, duration: e.target.value.trim() || step.duration });
                setIsEditingDuration(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  onUpdateStep(step.id, { ...step, duration: e.target.value.trim() || step.duration });
                  setIsEditingDuration(false);
                }
              }}
              className="text-xs px-2.5 py-0.5 rounded-full border-2 border-ink-900 bg-white font-bold text-ink-900 w-28 outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => setIsEditingDuration(true)}
              className="whitespace-nowrap text-[11px] font-bold px-2.5 py-1 rounded-full bg-white hover:bg-marigold-100 text-ink-800 border border-ink-900/20 inline-flex items-center gap-1 transition-colors"
              title="Klik untuk ubah durasi"
            >
              <Clock className="w-3 h-3 text-leaf-600 shrink-0" />
              <span>{step.duration || '1 Minggu'}</span>
            </button>
          )}

          {estimatedDateRange && (
            <span className="whitespace-nowrap text-[11px] px-2.5 py-1 rounded-full bg-paper-200/80 text-ink-700 inline-flex items-center gap-1 font-semibold">
              <Calendar className="w-3 h-3 text-ink-500 shrink-0" />
              <span>{estimatedDateRange}</span>
            </span>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex items-center justify-end gap-1.5 pt-1.5 sm:pt-0 border-t border-ink-900/10 sm:border-t-0">
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onMoveUp(index)}
              disabled={index === 0}
              className="p-1.5 rounded-lg text-ink-500 hover:text-ink-900 hover:bg-paper-200 disabled:opacity-30 disabled:pointer-events-none transition-colors"
              title="Pindahkan langkah ke atas"
              aria-label="Pindahkan langkah ke atas"
            >
              <ChevronUp className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => onMoveDown(index)}
              disabled={index === totalSteps - 1}
              className="p-1.5 rounded-lg text-ink-500 hover:text-ink-900 hover:bg-paper-200 disabled:opacity-30 disabled:pointer-events-none transition-colors"
              title="Pindahkan langkah ke bawah"
              aria-label="Pindahkan langkah ke bawah"
            >
              <ChevronDown className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setShowAiMenu((prev) => !prev)}
              disabled={busyHere}
              aria-expanded={showAiMenu}
              className={`px-2.5 py-1 rounded-full transition-all inline-flex items-center gap-1 text-xs font-extrabold whitespace-nowrap border-2 ${
                showAiMenu
                  ? 'bg-pine-900 text-white border-ink-900 shadow-edge-sm'
                  : 'bg-leaf-100 text-ink-900 border-ink-900/25 hover:border-ink-900'
              }`}
              title="Opsi bantu sesuaikan langkah ini"
            >
              <Sparkles className={`w-3.5 h-3.5 shrink-0 ${showAiMenu ? 'text-marigold-300' : 'text-leaf-600'}`} />
              <span>{busyHere ? 'Memproses...' : 'Bantu'}</span>
            </button>

            <button
              type="button"
              onClick={() => onDeleteStep(step.id, step.title)}
              className="p-1.5 rounded-lg text-ink-400 hover:text-coral-600 hover:bg-coral-100 transition-colors"
              title="Hapus langkah ini"
              aria-label="Hapus langkah ini"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Inline Collapsible Assistant Panel */}
      {showAiMenu && (
        <div className="relative z-10 mb-4 p-3.5 rounded-2xl bg-paper-100 border-2 border-ink-900 shadow-edge-sm sm-enter">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-ink-500 flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-leaf-600" />
              <span>Sesuaikan Langkah Ini</span>
            </span>
            <button
              type="button"
              onClick={() => setShowAiMenu(false)}
              className="text-[11px] font-bold text-ink-600 hover:text-ink-900 px-2.5 py-0.5 rounded-full bg-white border border-ink-900/20"
            >
              Tutup
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                setShowAiMenu(false);
                onRefineWithAI(step, 'expand');
              }}
              disabled={refineBusy}
              className="sm-press-soft w-full text-left px-3 py-2.5 rounded-xl bg-white text-xs font-extrabold text-ink-900 flex items-center gap-2 disabled:opacity-50"
            >
              <Wand2 className="w-3.5 h-3.5 text-leaf-600 shrink-0" />
              <span className="flex-1">Pecah Lebih Detail</span>
              <EnergyCost action="refine_step" />
            </button>

            <button
              type="button"
              onClick={() => {
                setShowAiMenu(false);
                onRefineWithAI(step, 'simplify');
              }}
              disabled={refineBusy}
              className="sm-press-soft w-full text-left px-3 py-2.5 rounded-xl bg-white text-xs font-extrabold text-ink-900 flex items-center gap-2 disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5 text-lake-500 shrink-0" />
              <span className="flex-1">Sederhanakan</span>
              <EnergyCost action="refine_step" />
            </button>

            <button
              type="button"
              onClick={() => {
                setShowAiMenu(false);
                onRefineWithAI(step, 'add_tasks');
              }}
              disabled={refineBusy}
              className="sm-press-soft w-full text-left px-3 py-2.5 rounded-xl bg-white text-xs font-extrabold text-ink-900 flex items-center gap-2 disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5 text-marigold-600 shrink-0" />
              <span className="flex-1">Tambah Tugas</span>
              <EnergyCost action="refine_step" />
            </button>
          </div>
        </div>
      )}

      {busyHere && (
        <AiWorking
          className="relative z-10 mb-4"
          compact
          title={{ expand: 'ARA sedang memecah langkah ini...', simplify: 'ARA sedang menyederhanakan langkah ini...', add_tasks: 'ARA sedang menambah tugas...' }[isRefining.action] || 'ARA sedang menyesuaikan langkah ini...'}
          hints={['Membaca langkah dan tugasmu', 'Menyusun tugas yang lebih pas', 'Hampir selesai']}
        />
      )}
      {refineError && (
        <div className="relative z-10 mb-4 flex items-start justify-between gap-2 rounded-2xl bg-coral-100 px-3 py-2.5 text-xs font-bold text-coral-600" role="alert">
          <span>Gagal menyesuaikan langkah: {refineError}</span>
          <button type="button" onClick={() => setDismissedError(isRefining)} className="shrink-0 rounded-full px-2 py-0.5 bg-white/70 text-ink-700 hover:text-ink-900">
            Tutup
          </button>
        </div>
      )}

      {/* Step Title (Inline Editable) */}
      <div className="relative z-10 mb-1.5 pr-8">
        {isEditingTitle ? (
          <input
            type="text"
            defaultValue={step.title}
            autoFocus
            onBlur={(e) => {
              onUpdateStep(step.id, { ...step, title: e.target.value.trim() || step.title });
              setIsEditingTitle(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                onUpdateStep(step.id, { ...step, title: e.target.value.trim() || step.title });
                setIsEditingTitle(false);
              }
            }}
            className="w-full font-display text-base sm:text-lg font-extrabold text-ink-900 px-3 py-1 border-2 border-ink-900 rounded-xl outline-none bg-white"
          />
        ) : (
          <h3
            onClick={() => setIsEditingTitle(true)}
            className="font-display text-base sm:text-lg font-extrabold text-ink-900 cursor-pointer hover:text-leaf-700 transition-colors flex items-center gap-1.5 group"
            title="Klik untuk mengedit judul langkah"
          >
            <span>{step.title}</span>
            <Edit2 className="w-3.5 h-3.5 text-ink-300 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
          </h3>
        )}
      </div>

      {/* Step Description (Inline Editable) */}
      <div className="relative z-10 mb-3.5">
        {isEditingDesc ? (
          <textarea
            defaultValue={step.description}
            rows={2}
            autoFocus
            onBlur={(e) => {
              onUpdateStep(step.id, { ...step, description: e.target.value.trim() });
              setIsEditingDesc(false);
            }}
            className="w-full text-xs sm:text-sm text-ink-700 px-3 py-1.5 border-2 border-ink-900 rounded-xl outline-none resize-none bg-white"
          />
        ) : (
          <p
            onClick={() => setIsEditingDesc(true)}
            className="text-xs sm:text-sm text-ink-600 cursor-pointer hover:text-ink-900 leading-relaxed group flex items-start gap-1"
            title="Klik untuk mengedit deskripsi"
          >
            <span>{step.description || 'Klik untuk menambahkan deskripsi tujuan langkah ini...'}</span>
            <Edit2 className="w-3 h-3 text-ink-300 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity mt-1" />
          </p>
        )}
      </div>

      {/* Visual Segmented Block Progress Meter */}
      {totalTasksCount > 0 && (
        <div className="relative z-10 mb-3.5">
          <div className="flex items-center gap-1.5">
            {step.tasks.map((task) => (
              <div
                key={`seg-${task.id}`}
                className={`h-2 flex-1 rounded-full border transition-all duration-200 ${
                  task.completed
                    ? 'bg-leaf-400 border-ink-900'
                    : 'bg-paper-200 border-ink-900/15'
                }`}
              />
            ))}
          </div>
        </div>
      )}

      {/* Checklist Header + Collapse/Expand Toggle */}
      <div className="relative z-10 pt-2.5 border-t-2 border-ink-900/10">
        <div className="flex items-center justify-between mb-2.5">
          <button
            type="button"
            onClick={handleToggleCollapse}
            aria-label={isCollapsed ? 'Tampilkan Tugas' : 'Lipat Tugas'}
            className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-ink-600 hover:text-ink-900 sm-live-fade"
          >
            <ChevronRight
              className={`w-3.5 h-3.5 transition-transform duration-150 ${
                isCollapsed ? '' : 'rotate-90'
              }`}
            />
            <span>Daftar Tugas ({completedTasksCount}/{totalTasksCount})</span>
          </button>
        </div>

        {/* Tactile Papercraft Task Checklist */}
        {!isCollapsed && (
          <div className="space-y-2">
            {step.tasks?.map((task) => {
              const isTaskEditing = editingTaskId === task.id;
              return (
                <div
                  key={task.id}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-2xl border-2 transition-all group ${
                    task.completed
                      ? 'bg-leaf-100/75 border-ink-900/35'
                      : 'bg-white hover:bg-paper-50 border-ink-900/15 hover:border-ink-900/45 shadow-edge-soft'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleToggleTask(task.id)}
                    className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 custom-checkbox ${
                      task.completed
                        ? 'bg-leaf-700 border-ink-900 text-white shadow-edge-sm sm-check-stamp'
                        : 'border-ink-900/40 hover:border-ink-900 bg-paper-50'
                    }`}
                    aria-label={task.completed ? 'Tandai belum selesai' : 'Tandai selesai'}
                  >
                    {task.completed && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </button>

                  <div className="flex-1 min-w-0">
                    {isTaskEditing ? (
                      <input
                        type="text"
                        defaultValue={task.text}
                        autoFocus
                        onBlur={(e) => handleUpdateTaskText(task.id, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleUpdateTaskText(task.id, e.target.value);
                        }}
                        className="w-full text-xs sm:text-sm px-2.5 py-1 border-2 border-ink-900 rounded-xl outline-none bg-white font-semibold"
                      />
                    ) : (
                      <p
                        onClick={() => setEditingTaskId(task.id)}
                        className={`text-xs sm:text-sm cursor-pointer select-none leading-snug transition-colors font-semibold ${
                          task.completed
                            ? 'line-through text-ink-400'
                            : 'text-ink-900 hover:text-leaf-700'
                        }`}
                        title="Klik untuk mengedit teks tugas"
                      >
                        {task.text}
                      </p>
                    )}
                    {task.plannedStart && !isTaskEditing && (
                      <div className="mt-1">
                        <TaskDurationEditor task={task} onChange={(days) => handleSetTaskDays(task.id, days)} />
                      </div>
                    )}
                    {onTaskHabit && !isTaskEditing && (
                      <TaskHabitRow
                        task={task}
                        habit={task.habitId ? habitsById?.get(task.habitId) || null : null}
                        busy={habitBusyTaskId === task.id}
                        onAction={(action) => onTaskHabit(action, step, task)}
                        onTapHabit={onTapHabit}
                        onOpenItem={onOpenItem}
                      />
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteTask(task.id)}
                    className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 text-ink-400 hover:text-coral-600 p-1 rounded-lg transition-opacity shrink-0"
                    title="Hapus tugas"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}

            {/* Add New Task Form */}
            <form onSubmit={handleAddTask} className="flex items-center gap-2 pt-1 w-full min-w-0">
              <input
                type="text"
                value={newTaskText}
                onChange={(e) => setNewTaskText(e.target.value)}
                placeholder="Tambah tugas baru untuk tahap ini..."
                className="min-w-0 w-full flex-1 px-3 py-2 text-xs font-semibold rounded-2xl bg-white border-2 border-ink-900/20 text-ink-900 placeholder:text-ink-400 placeholder:font-normal focus:outline-none focus:border-ink-900 transition-colors"
              />
              <button
                type="submit"
                disabled={!newTaskText.trim()}
                className="sm-press-soft shrink-0 whitespace-nowrap px-3 sm:px-4 py-2 rounded-full bg-paper-200 hover:bg-marigold-300 text-ink-900 disabled:opacity-40 disabled:pointer-events-none text-xs font-extrabold"
              >
                Tambah
              </button>
            </form>
          </div>
        )}
      </div>

      {onRequestPhaseInsight && (
        <PhaseInsightPanel
          step={step}
          isAllCompleted={isAllCompleted}
          onRequestInsight={onRequestPhaseInsight}
        />
      )}
    </div>
  );
}
