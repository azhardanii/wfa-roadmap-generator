import React, { useState, useEffect, useRef } from 'react';
import Header from './components/Header';
import RoadmapForm from './components/RoadmapForm';
import RoadmapView from './components/RoadmapView';
import ExportPreviewModal from './components/ExportPreviewModal';
import HistoryDrawer from './components/HistoryDrawer';
import DeleteConfirmModal from './components/DeleteConfirmModal';
import FeedbackModal from './components/FeedbackModal';
import { DioramaLoadingScene } from './components/StopMotionWidgets';
import { MessageSquareHeart } from 'lucide-react';
import {
  getStoredRoadmap,
  saveActiveRoadmap,
  getRoadmapHistory,
  deleteRoadmapFromHistory,
  exportAllDataAsJSON,
  INITIAL_DEMO_ROADMAP
} from './services/storage';
import { generateRoadmapAI, refineStepWithAI } from './services/gemini';

const FEEDBACK_META_KEY = 'jalur_feedback_meta';
const FEEDBACK_COOLDOWN_MS = 3 * 24 * 60 * 60 * 1000; // 3 days between dismissed auto-prompts

function readFeedbackMeta() {
  try {
    return JSON.parse(localStorage.getItem(FEEDBACK_META_KEY) || '{}');
  } catch {
    return {};
  }
}

function writeFeedbackMeta(patch) {
  try {
    const next = { ...readFeedbackMeta(), ...patch };
    localStorage.setItem(FEEDBACK_META_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export default function App() {
  const [activeRoadmap, setActiveRoadmap] = useState(null);
  const [history, setHistory] = useState([]);
  const [viewMode, setViewMode] = useState('roadmap'); // 'roadmap' | 'form'
  const [isLoading, setIsLoading] = useState(false);
  const [generatingGoal, setGeneratingGoal] = useState('');
  const [isRefining, setIsRefining] = useState(false);
  const [apiError, setApiError] = useState('');

  // Modals state
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => { }
  });
  const [feedbackModal, setFeedbackModal] = useState({
    isOpen: false,
    reason: 'manual'
  });

  const autoFeedbackTriggeredRef = useRef(false);
  const feedbackTimerRef = useRef(null);

  // Clean up pending feedback timer on unmount
  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const scheduleAutoFeedback = (reason, delayMs = 1500) => {
    if (autoFeedbackTriggeredRef.current) return;
    const meta = readFeedbackMeta();
    if (meta.submittedAt) return;
    if ((meta.dismissCount || 0) >= 2) return;
    if (meta.dismissedAt && Date.now() - meta.dismissedAt < FEEDBACK_COOLDOWN_MS) return;

    autoFeedbackTriggeredRef.current = true;
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => {
      setFeedbackModal({ isOpen: true, reason });
    }, delayMs);
  };

  // Load initial data on mount
  useEffect(() => {
    const loadedRoadmap = getStoredRoadmap();
    const loadedHistory = getRoadmapHistory();

    setActiveRoadmap(loadedRoadmap || INITIAL_DEMO_ROADMAP);
    setHistory(loadedHistory);
  }, []);

  // Save active roadmap on changes & detect milestone completion
  const handleUpdateRoadmap = (updated) => {
    const prevSteps = activeRoadmap?.steps || [];
    const nextSteps = updated?.steps || [];
    const prevDoneSteps = prevSteps.filter(
      (s) => (s.tasks?.length || 0) > 0 && s.tasks.every((t) => t.completed)
    ).length;
    const nextDoneSteps = nextSteps.filter(
      (s) => (s.tasks?.length || 0) > 0 && s.tasks.every((t) => t.completed)
    ).length;

    setActiveRoadmap(updated);
    saveActiveRoadmap(updated);
    setHistory(getRoadmapHistory());

    if (nextDoneSteps > prevDoneSteps) {
      scheduleAutoFeedback('milestone', 1800);
    }
  };

  // Generate new roadmap from Form
  const handleGenerate = async ({ goal, finishLine, detailLevel, timeframe }) => {
    setIsLoading(true);
    setGeneratingGoal(goal);
    setApiError('');

    try {
      const result = await generateRoadmapAI({
        goal,
        finishLine,
        detailLevel,
        timeframe
      });

      handleUpdateRoadmap(result.roadmap);
      setViewMode('roadmap');
      scheduleAutoFeedback('generated', 2800);
    } catch (err) {
      console.error('Generation error:', err);
      setApiError(err.message || 'Terjadi kesalahan saat memproses roadmap.');
    } finally {
      setIsLoading(false);
      setGeneratingGoal('');
    }
  };

  // AI Refine Step (Pecah Lebih Detail, Sederhanakan, Tambah Tugas)
  const handleRefineStep = async (step, action) => {
    setIsRefining(true);
    try {
      const updatedStep = await refineStepWithAI({
        step,
        action,
        goal: activeRoadmap.goal || activeRoadmap.title
      });

      const updatedSteps = activeRoadmap.steps.map(s => s.id === step.id ? updatedStep : s);
      handleUpdateRoadmap({
        ...activeRoadmap,
        steps: updatedSteps,
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      console.error('Refine step error:', err);
      alert('Gagal menyempurnakan langkah: ' + err.message);
    } finally {
      setIsRefining(false);
    }
  };

  // Request Delete Step with modal confirmation
  const handleRequestDeleteStep = (stepId, stepTitle) => {
    setDeleteConfirm({
      isOpen: true,
      title: 'Hapus Langkah?',
      message: `Apakah Anda yakin ingin menghapus "${stepTitle || 'langkah ini'}" beserta seluruh checklist tugasnya?`,
      onConfirm: () => {
        const updatedSteps = activeRoadmap.steps.filter(s => s.id !== stepId);
        handleUpdateRoadmap({
          ...activeRoadmap,
          steps: updatedSteps,
          updatedAt: new Date().toISOString()
        });
      }
    });
  };

  // Select roadmap from history
  const handleSelectHistoryRoadmap = (id) => {
    if (activeRoadmap?.id === id) {
      setViewMode('roadmap');
      return;
    }
    // Check if it's the demo or load from storage
    if (id === INITIAL_DEMO_ROADMAP.id) {
      setActiveRoadmap(INITIAL_DEMO_ROADMAP);
    } else {
      // In localStorage, check active roadmap or reload
      const current = getStoredRoadmap();
      if (current && current.id === id) {
        setActiveRoadmap(current);
      }
    }
    setViewMode('roadmap');
  };

  // Duplicate roadmap
  const handleDuplicateRoadmap = (id) => {
    const duplicated = {
      ...activeRoadmap,
      id: `roadmap-${Date.now()}`,
      title: `${activeRoadmap.title} (Salinan)`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      steps: activeRoadmap.steps.map((s, idx) => ({
        ...s,
        id: `step-${Date.now()}-${idx}`,
        tasks: s.tasks.map((t, tIdx) => ({
          ...t,
          id: `task-${Date.now()}-${idx}-${tIdx}`
        }))
      }))
    };
    handleUpdateRoadmap(duplicated);
  };

  // Delete roadmap from history
  const handleDeleteRoadmap = (id, title) => {
    setDeleteConfirm({
      isOpen: true,
      title: 'Hapus Roadmap?',
      message: `Apakah Anda yakin ingin menghapus roadmap "${title}" dari riwayat?`,
      onConfirm: () => {
        deleteRoadmapFromHistory(id);
        setHistory(getRoadmapHistory());
        if (activeRoadmap?.id === id) {
          setActiveRoadmap(INITIAL_DEMO_ROADMAP);
        }
      }
    });
  };

  return (
    <div className="min-h-screen paper-craft-bg flex flex-col font-sans overflow-x-clip selection:bg-marigold-200 selection:text-ink-900">
      {/* Top Navbar */}
      <Header
        onBackupData={exportAllDataAsJSON}
        onOpenFeedback={() => setFeedbackModal({ isOpen: true, reason: 'manual' })}
        onOpenHistory={() => setIsHistoryOpen(true)}
        onNewRoadmap={() => setViewMode('form')}
        onViewRoadmap={() => setViewMode('roadmap')}
        viewMode={viewMode}
        hasActiveRoadmap={Boolean(activeRoadmap)}
        historyCount={history.length}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-6xl w-full min-w-0 mx-auto px-3 sm:px-6 pt-5 sm:pt-8 pb-12">
        {viewMode === 'form' ? (
          <RoadmapForm
            onGenerate={handleGenerate}
            isLoading={isLoading}
            error={apiError}
          />
        ) : (
          activeRoadmap && (
            <RoadmapView
              roadmap={activeRoadmap}
              onUpdateRoadmap={handleUpdateRoadmap}
              onOpenExportModal={() => setIsExportModalOpen(true)}
              onBackToForm={() => setViewMode('form')}
              onRefineStep={handleRefineStep}
              isRefining={isRefining}
              onRequestDeleteStep={handleRequestDeleteStep}
            />
          )
        )}
      </main>

      {/* Visible Non-Overlapping Feedback Banner (above Footer on all viewports) */}
      <div className="max-w-6xl w-full mx-auto px-3 sm:px-6 pb-6">
        <div className="rounded-2xl bg-paper-50 border-2 border-ink-900/20 px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 shadow-edge-soft">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-coral-500 sm-beacon shrink-0" />
            <span className="text-xs font-extrabold text-ink-900 leading-snug">
              Punya saran atau kendala saat memakai Jalur Studio?
            </span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackModal({ isOpen: true, reason: 'manual' })}
            className="sm-press inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-marigold-300 hover:bg-marigold-200 text-ink-900 text-xs font-extrabold whitespace-nowrap shrink-0"
          >
            <MessageSquareHeart className="w-3.5 h-3.5 shrink-0" />
            <span>Beri Masukan</span>
          </button>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t-2 border-ink-900/15 py-5 text-center text-xs text-ink-600 bg-paper-50/90 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <span className="font-display font-extrabold text-ink-900">Jalur Studio</span>
            <span className="text-ink-300">|</span>
            <span className="font-semibold">Perencana Langkah Visual</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 text-[11px] font-medium text-ink-500">
            <span>Teman merancang langkah nyata hingga garis finish</span>
            <span className="text-ink-300">•</span>
            <button
              type="button"
              onClick={() => setFeedbackModal({ isOpen: true, reason: 'manual' })}
              className="font-extrabold text-leaf-700 hover:text-ink-900 hover:underline inline-flex items-center gap-1"
            >
              <MessageSquareHeart className="w-3.5 h-3.5 shrink-0" />
              <span>Beri Masukan</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Crafting Overlay while Generating Roadmap */}
      {isLoading && <DioramaLoadingScene goal={generatingGoal} />}

      {/* Modals & Drawers */}
      <ExportPreviewModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        roadmap={activeRoadmap}
        onExportSuccess={() => scheduleAutoFeedback('export', 1200)}
      />

      <FeedbackModal
        isOpen={feedbackModal.isOpen}
        triggerReason={feedbackModal.reason}
        onClose={() => setFeedbackModal((prev) => ({ ...prev, isOpen: false }))}
        onDismissLater={() => {
          const meta = readFeedbackMeta();
          writeFeedbackMeta({
            dismissedAt: Date.now(),
            dismissCount: (meta.dismissCount || 0) + 1
          });
        }}
        onMarkSubmitted={(reaction) => {
          writeFeedbackMeta({
            submittedAt: Date.now(),
            reaction: reaction || null
          });
        }}
      />

      <HistoryDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        history={history}
        activeRoadmapId={activeRoadmap?.id}
        onSelectRoadmap={handleSelectHistoryRoadmap}
        onDuplicateRoadmap={handleDuplicateRoadmap}
        onDeleteRoadmap={handleDeleteRoadmap}
      />

      <DeleteConfirmModal
        isOpen={deleteConfirm.isOpen}
        title={deleteConfirm.title}
        message={deleteConfirm.message}
        onConfirm={deleteConfirm.onConfirm}
        onClose={() => setDeleteConfirm(prev => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}

