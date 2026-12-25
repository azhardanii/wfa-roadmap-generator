import React, { useState, useEffect, useRef, useCallback, Suspense, lazy } from 'react';
import PageBoundary, { PageLoading } from './components/PageBoundary';
import { writeReminderSummary } from './services/reminder';
import Header from './components/Header';
import LibraryDrawer from './components/LibraryDrawer';
import DeleteConfirmModal from './components/DeleteConfirmModal';
import DashboardView from './components/DashboardView';
import RoadmapQueuePanel from './components/RoadmapQueuePanel';
import CelebrationDialog from './components/CelebrationDialog';
import { LegalLinks } from './components/LegalPages';
import ReportIssueLink from './components/ReportIssueLink';
import ConsentDialog from './components/ConsentDialog';
import StatusBanner from './components/StatusBanner';
import WhatsNewDialog, { hasUnseenChanges, markChangesSeen } from './components/WhatsNewDialog';
import { useAuth } from './context/AuthContext';
import { OPEN_PAGE_EVENT } from './services/accountApi';
import { useRoadmapQueue } from './hooks/useRoadmapQueue';
import { DioramaLoadingScene } from './components/StopMotionWidgets';
import { MessageSquareHeart, Loader2, ArrowLeft } from 'lucide-react';
import { exportAllDataAsJSON } from './services/storage';
import {
  migrateFromLocalStorage,
  listItems,
  listFolders,
  getItem,
  saveItem,
  deleteItem,
  duplicateItem,
  moveItem,
  createFolder,
  renameFolder,
  deleteFolder,
  moveFolder,
  summarizeItem,
  getActiveId,
  setActiveId,
  getImage
} from './services/library';
import { logActivity, diffRoadmapProgress, diffRoadmapEdits, diffVisionEdits, logAppOpened } from './services/activity';
import { generateRoadmapAI, refineStepWithAI } from './services/gemini';
import { getPhaseInsight, getVisionInsight, getVisionRoadmapsInsight, getRescheduleAI, summarizeRoadmapForAI } from './services/insights';
import { ensureVisionFolder, linkGoalToRoadmap, listFutureGoals, syncBoardGoals, isRoadmapComplete } from './services/visionRoadmap';
import { scheduleSteps, cleanTimeframe, ensureSchedule, setTaskDuration, clearManualDurations, formatTimeframe, applyReschedule } from './services/timeframe';
import { createEmptyVision, boardAreaLabels } from './services/visionImageGen';
import { blobToBase64 } from './services/imageCompress';
import { REMOTE_CHANGE_EVENT } from './services/cloudSync';
import { makeId } from './services/db';

const RoadmapForm = lazy(() => import('./components/RoadmapForm'));
const RoadmapView = lazy(() => import('./components/RoadmapView'));
const ExportPreviewModal = lazy(() => import('./components/ExportPreviewModal'));
const FeedbackModal = lazy(() => import('./components/FeedbackModal'));
const VisionRoadmapFlow = lazy(() => import('./components/VisionRoadmapFlow'));
const VisionWizard = lazy(() => import('./components/VisionWizard'));
const VisionBoardView = lazy(() => import('./components/VisionBoardView'));
const GlobalInsightView = lazy(() => import('./components/GlobalInsightView'));
const CalendarView = lazy(() => import('./components/CalendarView'));
const LibraryListView = lazy(() => import('./components/LibraryListView'));
const ActivityLogView = lazy(() => import('./components/ActivityLogView'));
const SettingsView = lazy(() => import('./components/SettingsView'));
const AdminView = lazy(() => import('./components/AdminView'));
const AffiliateView = lazy(() => import('./components/AffiliateView'));

const FEEDBACK_META_KEY = 'jalur_feedback_meta';
const LEGACY_DEMO_ID = 'demo-sehat-90-hari';
const PAGE_PATHS = { admin: '/admin', settings: '/pengaturan', affiliate: '/afiliasi' };
const viewFromPath = (path) => Object.keys(PAGE_PATHS).find((k) => PAGE_PATHS[k] === path) || 'dashboard';
const FEEDBACK_COOLDOWN_MS = 3 * 24 * 60 * 60 * 1000; // 3 days between dismissed auto-prompts
const MAX_INSIGHT_PHOTOS = 4;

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

const isStepDone = (s) => (s.tasks?.length || 0) > 0 && s.tasks.every((t) => t.completed);
const persistDoc = (doc) => {
  const { folderId, ...rest } = doc;
  return saveItem(rest).catch((e) => console.error('Gagal menyimpan:', e));
};

function BackLink({ label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group mb-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold text-ink-600 hover:text-ink-900 hover:bg-paper-200/80 transition-colors"
    >
      <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" /> {label}
    </button>
  );
}

export default function App() {
  const { account, user } = useAuth();
  const [consentDone, setConsentDone] = useState(false);
  const needsConsent = account?.consent?.accepted === false && !consentDone;
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  useEffect(() => {
    if (!account?.consent || needsConsent || account?.flags?.whatsNew === false) return;
    if (hasUnseenChanges()) setWhatsNewOpen(true);
  }, [account?.consent, account?.flags?.whatsNew, needsConsent]);
  const [ready, setReady] = useState(false);
  const [activeItem, setActiveItem] = useState(null);
  const [librarySummaries, setLibrarySummaries] = useState([]);
  const [libraryItems, setLibraryItems] = useState([]);
  const [calendarFocus, setCalendarFocus] = useState(null); // { date, nonce }
  const [folders, setFolders] = useState([]);
  const [viewMode, setViewMode] = useState('dashboard'); // 'dashboard' | 'roadmap' | 'form' | 'vision' | 'vision-wizard' | 'calendar' | 'insights'
  const [isLoading, setIsLoading] = useState(false);
  const [generatingGoal, setGeneratingGoal] = useState('');
  const [isRefining, setIsRefining] = useState(null);
  const [apiError, setApiError] = useState('');
  const [formPrefill, setFormPrefill] = useState(null);
  const [insightRefreshKey, setInsightRefreshKey] = useState(0);
  const [roadmapFlow, setRoadmapFlow] = useState(null); // { boardId, goalIds|null, nonce }
  const [openFolderRequest, setOpenFolderRequest] = useState(null);
  const [activityKey, setActivityKey] = useState(0);
  const [celebration, setCelebration] = useState(null);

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
  const activeRef = useRef(null);

  useEffect(() => {
    activeRef.current = activeItem;
  }, [activeItem]);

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

  const refreshLibrary = useCallback(async () => {
    try {
      const [items, fs] = await Promise.all([listItems(), listFolders()]);
      setLibrarySummaries(items.map(summarizeItem));
      setLibraryItems(items.filter((i) => !i.isLegacyStub));
      setFolders(fs);
      writeReminderSummary(items.filter((i) => !i.isLegacyStub));
      return items;
    } catch (e) {
      console.error('Gagal memuat library:', e);
      return [];
    }
  }, []);

  const activate = useCallback((item) => {
    setActiveItem(item);
    activeRef.current = item;
    setActiveId(item?.id || null);
  }, []);

  const syncAllVisionGoals = useCallback(
    async (onlyRoadmapId = null) => {
      const all = await listItems();
      const roadmapsById = new Map(all.filter((i) => i.type !== 'vision').map((i) => [i.id, i]));
      // The active roadmap may be newer in memory than in the DB.
      if (activeRef.current && activeRef.current.type !== 'vision') roadmapsById.set(activeRef.current.id, activeRef.current);
      let any = false;
      for (const raw of all.filter((i) => i.type === 'vision')) {
        const base = activeRef.current?.id === raw.id ? activeRef.current : raw;
        if (onlyRoadmapId && !(base.areas || []).some((a) => (a.goals || []).some((g) => g.roadmapId === onlyRoadmapId))) continue;
        const { board, changed, events } = syncBoardGoals(base, roadmapsById);
        if (!changed) continue;
        any = true;
        const next = { ...board, updatedAt: new Date().toISOString() };
        await persistDoc(next);
        if (activeRef.current?.id === next.id) activate(next);
        events.forEach((ev) => logActivity(ev.type, next.id, ev.meta));
      }
      if (any) await refreshLibrary();
    },
    [activate, refreshLibrary]
  );

  // Load library on mount (migrating the old localStorage layout once)
  useEffect(() => {
    (async () => {
      try {
        await migrateFromLocalStorage();
        let items = await refreshLibrary();
        if (items.some((i) => i.id === LEGACY_DEMO_ID)) {
          await deleteItem(LEGACY_DEMO_ID);
          items = await refreshLibrary();
        }
        const savedId = getActiveId();
        let active = savedId && savedId !== LEGACY_DEMO_ID ? await getItem(savedId) : null;
        if (!active || active.isLegacyStub) active = items.find((i) => !i.isLegacyStub) || null;
        await syncAllVisionGoals();
        activate(active?.id ? (await getItem(active.id)) || active : null);
        setViewMode(viewFromPath(window.location.pathname));
        logAppOpened();
      } catch (e) {
        console.error('Gagal inisialisasi:', e);
        activate(null);
      } finally {
        setReady(true);
      }
    })();
  }, [refreshLibrary, activate]); // eslint-disable-line react-hooks/exhaustive-deps

  // Data changed on another device (cloud sync): refresh lists and the open document.
  useEffect(() => {
    const onRemote = async (e) => {
      const { stores = [], ids = {} } = e.detail || {};
      if (stores.includes('items') || stores.includes('folders')) await refreshLibrary();
      const activeId = activeRef.current?.id;
      if (activeId && (ids.items || []).includes(activeId)) {
        const fresh = await getItem(activeId);
        if (fresh) activate(fresh);
        else {
          activate(null);
          setViewMode('dashboard');
        }
      }
      if (stores.includes('activity')) setActivityKey((k) => k + 1);
    };
    window.addEventListener(REMOTE_CHANGE_EVENT, onRemote);
    return () => window.removeEventListener(REMOTE_CHANGE_EVENT, onRemote);
  }, [refreshLibrary, activate]);

  useEffect(() => {
    const onOpen = (e) => {
      if (!PAGE_PATHS[e.detail]) return;
      setViewMode(e.detail);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    const onPop = () => setViewMode(viewFromPath(window.location.pathname));
    window.addEventListener(OPEN_PAGE_EVENT, onOpen);
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener(OPEN_PAGE_EVENT, onOpen);
      window.removeEventListener('popstate', onPop);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const path = PAGE_PATHS[viewMode] || '/';
    if (window.location.pathname !== path) window.history.pushState(null, '', path);
  }, [viewMode, ready]);

  // ---------------- Roadmap ----------------

  const handleUpdateRoadmap = (updated, opts = {}) => {
    const prev = activeRef.current;
    const { roadmap: diffed, events } = diffRoadmapProgress(prev, { ...updated, type: 'roadmap' });
    const next = ensureSchedule(diffed);

    const prevDone = (prev?.id === next.id ? prev.steps || [] : []).filter(isStepDone).length;
    const nextDone = (next.steps || []).filter(isStepDone).length;
    const completionFlipped = prev?.id === next.id && isRoadmapComplete(prev) !== isRoadmapComplete(next);

    activate(next);
    persistDoc(next)
      .then(refreshLibrary)
      .then(() => completionFlipped && syncAllVisionGoals(next.id));
    events.forEach((ev) => logActivity(ev.type, next.id, ev.meta));
    if (!opts.skipEditLog) diffRoadmapEdits(prev, next).forEach((ev) => logActivity(ev.type, next.id, ev.meta, { coalesce: ev.coalesce }));

    if (!celebrateFrom(next, events) && prev?.id === next.id && nextDone > prevDone) {
      scheduleAutoFeedback('milestone', 1800);
    }
  };

  const celebrateFrom = (roadmap, events) => {
    const steps = roadmap.steps || [];
    const stepEvents = events.filter((e) => e.type === 'step_completed');
    const finished = events.some((e) => e.type === 'roadmap_completed');
    if (!finished && !stepEvents.length) return false;
    const lastStepId = stepEvents.length ? stepEvents[stepEvents.length - 1].meta.stepId : steps[steps.length - 1]?.id;
    const idx = Math.max(0, steps.findIndex((s) => s.id === lastStepId));
    setCelebration({
      kind: finished ? 'roadmap' : 'phase',
      roadmapId: roadmap.id,
      roadmapTitle: roadmap.title,
      stepId: steps[idx]?.id || null,
      stepTitle: steps[idx]?.title || '',
      stepIndex: idx,
      stepCount: steps.length,
      nextStepTitle: steps.slice(idx + 1).find((s) => !isStepDone(s))?.title || '',
      doneSteps: steps.filter(isStepDone).length,
      taskCount: steps.flatMap((s) => s.tasks || []).length,
      createdAt: roadmap.createdAt || null,
      timeframe: roadmap.timeframe || null,
      fromVision: Boolean(roadmap.sourceVisionId),
      nonce: Date.now()
    });
    return true;
  };

  // Generate new roadmap from Form
  const handleGenerate = async ({ goal, finishLine, detailLevel, timeframe }) => {
    setIsLoading(true);
    setGeneratingGoal(goal);
    setApiError('');

    try {
      const result = await generateRoadmapAI({ goal, finishLine, detailLevel, timeframe });
      const roadmap = {
        ...result.roadmap,
        type: 'roadmap',
        ...(formPrefill?.sourceVisionId ? { sourceVisionId: formPrefill.sourceVisionId } : {})
      };
      activate(roadmap);
      await persistDoc(roadmap);
      await refreshLibrary();
      logActivity('item_created', roadmap.id, { type: 'roadmap', title: roadmap.title });
      setFormPrefill(null);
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
    setIsRefining({ stepId: step.id, action, error: '' });
    try {
      const current = activeRef.current;
      const updatedStep = await refineStepWithAI({
        step,
        action,
        goal: current.goal || current.title
      });
      const latest = activeRef.current;
      const updatedSteps = latest.steps.map((s) =>
        s.id === step.id
          ? { ...updatedStep, insights: s.insights, durationDays: s.durationDays, duration: s.duration, plannedStart: s.plannedStart, plannedEnd: s.plannedEnd }
          : s
      );
      handleUpdateRoadmap({ ...latest, steps: updatedSteps, updatedAt: new Date().toISOString() }, { skipEditLog: true });
      logActivity('ai_refine_step', latest.id, { step: step.title, action: { expand: 'memecah', simplify: 'menyederhanakan', add_tasks: 'menambah tugas di' }[action] || action });
      setIsRefining(null);
    } catch (err) {
      console.error('Refine step error:', err);
      setIsRefining(err?.name === 'QuotaError' ? null : { stepId: step.id, action, error: err.message || 'Gagal menyesuaikan langkah.', done: true });
    }
  };

  // AI insight for a fully-checked phase (mood + note)
  const handlePhaseInsight = async (step, { mood, note }) => {
    const roadmap = activeRef.current;
    const { result, modelUsed } = await getPhaseInsight({ roadmap, stepId: step.id, mood, note });
    const latest = activeRef.current;
    if (!latest || latest.id !== roadmap.id) return;
    const record = { id: makeId('ins'), createdAt: new Date().toISOString(), mood, note, result, modelUsed };
    const steps = latest.steps.map((s) => (s.id === step.id ? { ...s, insights: [...(s.insights || []), record] } : s));
    handleUpdateRoadmap({ ...latest, steps, updatedAt: new Date().toISOString() }, { skipEditLog: true });
    logActivity('phase_insight', roadmap.id, { mood, stepId: step.id, step: step.title });
  };

  const handlePhaseInsightFor = async (roadmapId, stepId, { mood, note }) => {
    if (activeRef.current?.id === roadmapId) {
      const step = (activeRef.current.steps || []).find((s) => s.id === stepId);
      if (!step) throw new Error('Fase tidak ditemukan.');
      return handlePhaseInsight(step, { mood, note });
    }
    const doc = await getItem(roadmapId);
    if (!doc) throw new Error('Roadmap tidak ditemukan.');
    const { result, modelUsed } = await getPhaseInsight({ roadmap: doc, stepId, mood, note });
    const fresh = (await getItem(roadmapId)) || doc;
    const record = { id: makeId('ins'), createdAt: new Date().toISOString(), mood, note, result, modelUsed };
    const steps = (fresh.steps || []).map((s) => (s.id === stepId ? { ...s, insights: [...(s.insights || []), record] } : s));
    await persistDoc({ ...fresh, steps, updatedAt: new Date().toISOString() });
    await refreshLibrary();
    logActivity('phase_insight', roadmapId, { mood, stepId, step: steps.find((s) => s.id === stepId)?.title });
  };

  const handleReschedule = async () => {
    const roadmap = activeRef.current;
    if (!roadmap || roadmap.type === 'vision') return;
    const { result, modelUsed } = await getRescheduleAI({ roadmap });
    const latest = activeRef.current;
    if (!latest || latest.id !== roadmap.id) return;
    const applied = applyReschedule(latest, result);
    const record = {
      id: makeId('rsc'),
      createdAt: new Date().toISOString(),
      oldEnd: latest.timeframe?.end || null,
      newEnd: applied.timeframe?.end || result.newEndDate,
      evaluation: result.evaluation,
      decision: result.decision,
      tips: result.tips,
      focus: result.steps.filter((s) => s.focus).map((s) => ({ stepId: s.id, focus: s.focus })),
      modelUsed,
      seen: false
    };
    handleUpdateRoadmap({ ...applied, reschedules: [...(latest.reschedules || []), record].slice(-5), updatedAt: new Date().toISOString() }, { skipEditLog: true });
    logActivity('ai_reschedule', roadmap.id, { title: roadmap.title, range: formatTimeframe(applied.timeframe) });
  };

  // Request Delete Step with modal confirmation
  const handleRequestDeleteStep = (stepId, stepTitle) => {
    setDeleteConfirm({
      isOpen: true,
      title: 'Hapus Langkah?',
      message: `Apakah Anda yakin ingin menghapus "${stepTitle || 'langkah ini'}" beserta seluruh checklist tugasnya?`,
      onConfirm: () => {
        const latest = activeRef.current;
        handleUpdateRoadmap({
          ...latest,
          steps: (() => {
            const kept = latest.steps.filter((s) => s.id !== stepId);
            const tf = cleanTimeframe(latest.timeframe);
            return tf ? scheduleSteps(kept, tf) : kept;
          })(),
          updatedAt: new Date().toISOString()
        });
      }
    });
  };

  // ---------------- Vision board ----------------

  const handleNewVision = async () => {
    const board = createEmptyVision();
    activate(board);
    await persistDoc(board);
    await refreshLibrary();
    logActivity('item_created', board.id, { type: 'vision', title: board.title });
    setViewMode('vision-wizard');
  };

  const handleUpdateVision = (board, event = null, opts = {}) => {
    const prev = activeRef.current;
    const next = { ...board, type: 'vision', updatedAt: new Date().toISOString() };
    activate(next);
    persistDoc(next).then(refreshLibrary);
    if (event) logActivity(event.type, next.id, event);
    if (!opts.skipEditLog) diffVisionEdits(prev, next).forEach((ev) => logActivity(ev.type, next.id, ev.meta, { coalesce: ev.coalesce }));
  };

  const handleFinishWizard = () => {
    const board = activeRef.current;
    if (board?.type === 'vision') handleUpdateVision({ ...board, isDraft: false });
    setViewMode('vision');
  };

  const handleVisionInsight = async (board, { focusAreaKey = null } = {}) => {
    let images = [];
    if (!focusAreaKey) {
      const order = { lalu: 0, mendatang: 1, inspirasi: 2 };
      const photos = [...(board.photos || [])].sort((a, b) => (order[a.role] ?? 3) - (order[b.role] ?? 3)).slice(0, MAX_INSIGHT_PHOTOS);
      for (const p of photos) {
        const rec = await getImage(p.imageId).catch(() => null);
        if (rec?.blob) {
          images.push({ photoId: p.id, role: p.role, caption: p.caption, mimeType: rec.mimeType || 'image/jpeg', data: await blobToBase64(rec.blob) });
        }
      }
    }

    const { result, modelUsed } = await getVisionInsight({ board, areaLabels: boardAreaLabels(board), images, focusAreaKey });
    const record = { id: makeId('vins'), createdAt: new Date().toISOString(), result, modelUsed };

    const latest = activeRef.current?.id === board.id ? activeRef.current : board;
    const readings = new Map((result.photoReadings || []).filter((p) => p.extractedText).map((p) => [p.photoId, p.extractedText]));
    const photos = (latest.photos || []).map((p) => (readings.has(p.id) ? { ...p, extractedText: readings.get(p.id) } : p));
    handleUpdateVision({ ...latest, photos, insights: [...(latest.insights || []), record] }, null, { skipEditLog: true });
    logActivity('vision_insight', board.id, { score: result.overallScore, focusAreaKey });
    return record;
  };

  // ---------------- Vision -> roadmaps (chained forms + persistent queue) ----------------

  /** Open the chained-form flow. goalIds = null shows the goal picker first. */
  const openRoadmapFlow = (goalIds = null) => {
    const board = activeRef.current;
    if (board?.type !== 'vision') return;
    setRoadmapFlow({ boardId: board.id, goalIds, nonce: Date.now() });
  };

  /** Runs one submitted job. Idempotent per job id (safe after a reload mid-job). */
  const runVisionJob = useCallback(
    async (job) => {
      const all = await listItems();
      const existing = all.find((i) => i.sourceJobId === job.id);
      if (existing) return { roadmapId: existing.id, roadmapTitle: existing.title };

      // Folder "🎯 <board>" is created on the first submitted job and reused afterwards.
      let folderId = null;
      const boardNow = activeRef.current?.id === job.boardId ? activeRef.current : await getItem(job.boardId);
      if (boardNow) {
        const ensured = await ensureVisionFolder(boardNow);
        folderId = ensured.folderId;
        if (activeRef.current?.id === job.boardId) {
          activate({ ...activeRef.current, roadmapFolderId: ensured.board.roadmapFolderId, folderId: ensured.board.folderId });
        }
      }

      const { roadmap: generated } = await generateRoadmapAI({
        goal: job.goalText,
        detailLevel: job.detailLevel,
        timeframe: job.timeframe,
        context: job.context,
        note: job.note
      });
      const roadmap = {
        ...generated,
        type: 'roadmap',
        sourceVisionId: job.boardId,
        sourceGoalId: job.goalId,
        sourceAreaKey: job.areaKey,
        sourceJobId: job.id,
        folderId
      };
      await saveItem(roadmap);

      // Link the goal back to its roadmap on the freshest copy of the board.
      if (job.boardId && job.goalId) {
        if (activeRef.current?.id === job.boardId) {
          const linked = linkGoalToRoadmap(activeRef.current, job.goalId, roadmap.id);
          activate({ ...linked, updatedAt: new Date().toISOString() });
          await persistDoc(linked);
        } else {
          const stored = await getItem(job.boardId);
          if (stored) await saveItem(linkGoalToRoadmap(stored, job.goalId, roadmap.id));
          // The user may have opened the board while we were saving: keep its in-memory copy linked too.
          if (activeRef.current?.id === job.boardId) activate(linkGoalToRoadmap(activeRef.current, job.goalId, roadmap.id));
        }
      }

      logActivity('item_created', roadmap.id, { type: 'roadmap', title: roadmap.title, fromVision: job.boardId });
      await refreshLibrary();
      return { roadmapId: roadmap.id, roadmapTitle: roadmap.title };
    },
    [activate, refreshLibrary]
  );

  const queue = useRoadmapQueue(runVisionJob, ready);

  const openFolderInLibrary = (folderId) => {
    setOpenFolderRequest({ folderId, nonce: Date.now() });
    setIsHistoryOpen(true);
  };

  /** Evaluate every roadmap linked to a vision board. */
  const handleVisionRoadmapsInsight = async (board) => {
    const goals = listFutureGoals(board);
    const roadmaps = [];
    const without = [];
    for (const g of goals) {
      const r = g.roadmapId ? await getItem(g.roadmapId) : null;
      if (r) roadmaps.push(summarizeRoadmapForAI(r, { goalText: g.text, areaLabel: g.areaLabel }));
      else without.push({ text: g.text, area: g.areaLabel });
    }
    if (!roadmaps.length) throw new Error('Belum ada roadmap yang terhubung ke vision board ini.');
    const { result, modelUsed } = await getVisionRoadmapsInsight({ board, roadmaps, goalsWithoutRoadmap: without });
    const record = { id: makeId('vrins'), createdAt: new Date().toISOString(), result, modelUsed };
    const latest = activeRef.current?.id === board.id ? activeRef.current : board;
    handleUpdateVision({ ...latest, roadmapInsights: [...(latest.roadmapInsights || []), record] }, null, { skipEditLog: true });
    logActivity('vision_roadmap_insight', board.id, { score: result.overallScore, roadmaps: roadmaps.length });
    return record;
  };

  /** Set or change a roadmap's date range; phases are rescheduled proportionally. */
  const handleSetTimeframe = (tf) => {
    const clean = cleanTimeframe(tf);
    const latest = activeRef.current;
    if (!clean || !latest || latest.type === 'vision') return;
    handleUpdateRoadmap({
      ...latest,
      timeframe: clean,
      startDate: clean.start,
      steps: scheduleSteps(clearManualDurations(latest.steps || []), clean),
      updatedAt: new Date().toISOString()
    }, { skipEditLog: true });
    logActivity('timeframe_set', latest.id, { range: formatTimeframe(clean), title: latest.title });
  };

  /** Check/uncheck a task in any roadmap, active or not. */
  const handleToggleTask = async (roadmapId, stepId, taskId) => {
    const isActive = activeRef.current?.id === roadmapId;
    const doc = isActive ? activeRef.current : await getItem(roadmapId);
    if (!doc) return;
    const steps = (doc.steps || []).map((st) =>
      st.id !== stepId ? st : { ...st, tasks: (st.tasks || []).map((t) => (t.id === taskId ? { ...t, completed: !t.completed } : t)) }
    );
    const updated = { ...doc, steps, updatedAt: new Date().toISOString() };
    if (isActive) {
      handleUpdateRoadmap(updated);
      return;
    }
    const { roadmap: diffed, events } = diffRoadmapProgress(doc, updated);
    await persistDoc(ensureSchedule(diffed));
    events.forEach((ev) => logActivity(ev.type, roadmapId, ev.meta));
    celebrateFrom(diffed, events);
    await refreshLibrary();
    if (isRoadmapComplete(doc) !== isRoadmapComplete(diffed)) await syncAllVisionGoals(roadmapId);
  };

  /** Set a timeframe on any roadmap (calendar "atur jangka waktu"). */
  const handleSetTimeframeFor = async (roadmapId, tf) => {
    const clean = cleanTimeframe(tf);
    if (!clean) return;
    if (activeRef.current?.id === roadmapId) {
      handleSetTimeframe(clean);
      return;
    }
    const doc = await getItem(roadmapId);
    if (!doc) return;
    await persistDoc({ ...doc, timeframe: clean, startDate: clean.start, steps: scheduleSteps(clearManualDurations(doc.steps || []), clean), updatedAt: new Date().toISOString() });
    logActivity('timeframe_set', roadmapId, { range: formatTimeframe(clean), title: doc.title });
    await refreshLibrary();
  };

  /** Change one task's duration (days) or reset it to automatic (null), in any roadmap. */
  const handleSetTaskDuration = async (roadmapId, stepId, taskId, days) => {
    const isActive = activeRef.current?.id === roadmapId;
    const doc = isActive ? activeRef.current : await getItem(roadmapId);
    if (!doc) return;
    const next = { ...setTaskDuration(doc, stepId, taskId, days), updatedAt: new Date().toISOString() };
    if (isActive) {
      handleUpdateRoadmap(next);
      return;
    }
    await persistDoc(next);
    diffRoadmapEdits(doc, next).forEach((ev) => logActivity(ev.type, roadmapId, ev.meta));
    await refreshLibrary();
  };

  const navigate = async (tab) => {
    if (tab === 'dashboard') {
      await refreshLibrary();
      setViewMode('dashboard');
    } else if (tab === 'roadmap' || tab === 'vision' || tab === 'activity') {
      await refreshLibrary();
      if (tab === 'activity') setActivityKey((k) => k + 1);
      setViewMode(tab === 'roadmap' ? 'roadmap-list' : tab === 'vision' ? 'vision-list' : 'activity');
    }
    else if (tab === 'calendar') {
      await refreshLibrary();
      setViewMode('calendar');
    } else if (tab === 'insights') handleViewInsights();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openCalendarAt = (date) => {
    setCalendarFocus({ date, nonce: Date.now() });
    setViewMode('calendar');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ---------------- Navigation ----------------

  const openItem = async (id) => {
    const item = await getItem(id);
    if (!item || item.isLegacyStub) return;
    activate(item);
    setViewMode(item.type === 'vision' ? (item.isDraft ? 'vision-wizard' : 'vision') : 'roadmap');
  };

  const handleViewInsights = () => {
    setInsightRefreshKey((k) => k + 1);
    setViewMode('insights');
  };

  // ---------------- Library actions ----------------

  const handleDuplicateItem = async (id) => {
    const copy = await duplicateItem(id);
    await refreshLibrary();
    if (copy) logActivity('item_duplicated', copy.id, { type: copy.type, title: copy.title, duplicateOf: id });
  };

  const handleDeleteItem = (id, title) => {
    setDeleteConfirm({
      isOpen: true,
      title: 'Hapus dari Riwayat?',
      message: `Apakah Anda yakin ingin menghapus "${title}"? Tindakan ini tidak bisa dibatalkan.`,
      onConfirm: async () => {
        const doomed = await getItem(id);
        await deleteItem(id);
        logActivity('item_deleted', id, { title, type: doomed?.type || 'roadmap' });
        const items = await refreshLibrary();
        if (activeRef.current?.id === id) {
          const fallback = items.find((i) => !i.isLegacyStub && i.type === doomed?.type) || null;
          activate(fallback);
          setViewMode(doomed?.type === 'vision' ? 'vision-list' : 'roadmap-list');
        }
      }
    });
  };

  const handleMoveItem = async (id, folderId) => {
    const item = await getItem(id);
    if (!item) return;
    await moveItem(item, folderId);
    logActivity('item_moved', id, { title: item.title, folder: folders.find((x) => x.id === folderId)?.name || null });
    if (activeRef.current?.id === id) activate({ ...activeRef.current, folderId: folderId || null });
    await refreshLibrary();
  };

  const handleMoveFolder = async (id, parentId) => {
    const all = await listFolders();
    const folder = all.find((f) => f.id === id);
    if (!folder) return;
    await moveFolder(folder, parentId, all);
    logActivity('folder_moved', null, { name: folder.name });
    await refreshLibrary();
  };

  const handleDeleteFolder = (folder) => {
    setDeleteConfirm({
      isOpen: true,
      title: 'Hapus Folder?',
      message: `Folder "${folder.name}" akan dihapus. Semua isinya (rencana & subfolder) dipindah ke folder di atasnya, tidak ikut terhapus.`,
      onConfirm: async () => {
        await deleteFolder(folder);
        logActivity('folder_deleted', null, { name: folder.name });
        await refreshLibrary();
      }
    });
  };

  const isRoadmapActive = activeItem && activeItem.type !== 'vision';
  const openFeedback = () => {
    setFeedbackModal({ isOpen: true, reason: 'manual' });
    logActivity('feedback_opened', null, {});
  };

  return (
    <div className="min-h-screen paper-craft-bg flex flex-col font-sans overflow-x-clip pb-[76px] md:pb-0 selection:bg-marigold-200 selection:text-ink-900">
      <Header
        onNavigate={navigate}
        onOpenHistory={() => setIsHistoryOpen(true)}
        onNewRoadmap={() => {
          setFormPrefill(null);
          setViewMode('form');
        }}
        onNewVision={handleNewVision}
        viewMode={viewMode}
        historyCount={librarySummaries.length}
      />

      <StatusBanner status={account?.status} />

      <main className="flex-1 max-w-6xl w-full min-w-0 mx-auto px-3 sm:px-6 pt-5 sm:pt-8 pb-12">
        <PageBoundary name={viewMode} resetKey={`${viewMode}:${activeItem?.id || ''}`} onHome={() => navigate('dashboard')}>
        <Suspense fallback={<PageLoading />}>
        {!ready ? (
          <div className="flex items-center justify-center gap-2 py-24 text-sm font-semibold text-ink-600">
            <Loader2 className="w-4 h-4 animate-spin" /> Memuat rencanamu...
          </div>
        ) : viewMode === 'dashboard' ? (
          <DashboardView
            items={libraryItems}
            summaries={librarySummaries}
            folders={folders}
            activeItem={activeItem}
            queueJobs={queue.jobs}
            onOpenItem={openItem}
            onToggleTask={handleToggleTask}
            onOpenCalendar={openCalendarAt}
            onNavigate={navigate}
            onNewRoadmap={() => {
              setFormPrefill(null);
              setViewMode('form');
            }}
            onNewVision={handleNewVision}
            onOpenHistory={() => setIsHistoryOpen(true)}
            onOpenFolder={openFolderInLibrary}
            onBackupData={async () => {
              await exportAllDataAsJSON();
              logActivity('backup_exported', null, {});
            }}
            onOpenFeedback={() => openFeedback()}
          />
        ) : viewMode === 'calendar' ? (
          <CalendarView
            items={libraryItems}
            focus={calendarFocus}
            onToggleTask={handleToggleTask}
            onOpenItem={openItem}
            onSetTimeframe={handleSetTimeframeFor}
            onSetTaskDuration={handleSetTaskDuration}
          />
        ) : viewMode === 'form' ? (
          <RoadmapForm
            key={formPrefill?.nonce || 'blank'}
            onGenerate={handleGenerate}
            isLoading={isLoading}
            error={apiError}
            prefill={formPrefill}
          />
        ) : viewMode === 'settings' ? (
          <SettingsView />
        ) : viewMode === 'affiliate' ? (
          <AffiliateView />
        ) : viewMode === 'admin' ? (
          <AdminView onBack={() => navigate('dashboard')} />
        ) : viewMode === 'insights' ? (
          <GlobalInsightView refreshKey={insightRefreshKey} onOpenActivity={() => navigate('activity')} />
        ) : viewMode === 'activity' ? (
          <ActivityLogView refreshKey={activityKey} existingIds={new Set(librarySummaries.map((x) => x.id))} onOpenItem={openItem} />
        ) : viewMode === 'roadmap-list' || viewMode === 'vision-list' ? (
          <LibraryListView
            key={viewMode}
            type={viewMode === 'vision-list' ? 'vision' : 'roadmap'}
            items={libraryItems}
            folders={folders}
            onOpen={openItem}
            onNew={() => {
              if (viewMode === 'vision-list') handleNewVision();
              else {
                setFormPrefill(null);
                setViewMode('form');
              }
            }}
            onDuplicate={handleDuplicateItem}
            onDelete={handleDeleteItem}
          />
        ) : viewMode === 'vision-wizard' && activeItem?.type === 'vision' ? (
          <VisionWizard
            key={activeItem.id}
            board={activeItem}
            onChange={(b) => handleUpdateVision(b)}
            onFinish={handleFinishWizard}
            onCancel={handleFinishWizard}
            onRequestInsight={handleVisionInsight}
            onFinishAndMakeRoadmaps={() => {
              handleFinishWizard();
              openRoadmapFlow(null);
            }}
          />
        ) : viewMode === 'vision' && activeItem?.type === 'vision' ? (
          <>
          <BackLink label="Semua vision board" onClick={() => navigate('vision')} />
          <VisionBoardView
            board={activeItem}
            onUpdate={handleUpdateVision}
            onEdit={() => setViewMode('vision-wizard')}
            onRequestInsight={handleVisionInsight}
            librarySummaries={librarySummaries}
            queueJobs={queue.jobs}
            onMakeRoadmaps={openRoadmapFlow}
            onOpenRoadmap={openItem}
            onRequestRoadmapsInsight={handleVisionRoadmapsInsight}
            onConfirm={(cfg) => setDeleteConfirm({ isOpen: true, ...cfg })}
            onLogActivity={logActivity}
          />
          </>
        ) : isRoadmapActive ? (
          <>
          <BackLink label="Semua roadmap" onClick={() => navigate('roadmap')} />
          <RoadmapView
            roadmap={activeItem}
            onUpdateRoadmap={handleUpdateRoadmap}
            onOpenExportModal={() => setIsExportModalOpen(true)}
            onBackToForm={() => setViewMode('form')}
            onRefineStep={handleRefineStep}
            isRefining={isRefining}
            onRequestDeleteStep={handleRequestDeleteStep}
            onRequestPhaseInsight={handlePhaseInsight}
            onReschedule={handleReschedule}
            onSetTimeframe={handleSetTimeframe}
            sourceVision={
              activeItem.sourceVisionId ? librarySummaries.find((x) => x.id === activeItem.sourceVisionId) || null : null
            }
            onOpenVision={openItem}
          />
          </>
        ) : (
          <RoadmapForm onGenerate={handleGenerate} isLoading={isLoading} error={apiError} />
        )}
        </Suspense>
        </PageBoundary>
      </main>

      {/* Visible Non-Overlapping Feedback Banner (above Footer on all viewports) */}
      <div className="max-w-6xl w-full mx-auto px-3 sm:px-6 pb-6">
        <div className="rounded-2xl bg-paper-50 border-2 border-ink-900/20 px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 shadow-edge-soft">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-coral-500 sm-beacon shrink-0" />
            <span className="text-xs font-extrabold text-ink-900 leading-snug">
              Punya saran atau kendala saat memakai Ara?
            </span>
          </div>
          <button
            type="button"
            onClick={() => openFeedback()}
            className="sm-press inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-marigold-300 hover:bg-marigold-200 text-ink-900 text-xs font-extrabold whitespace-nowrap shrink-0"
          >
            <MessageSquareHeart className="w-3.5 h-3.5 shrink-0" />
            <span>Beri Masukan</span>
          </button>
        </div>
      </div>

      <footer className="border-t-2 border-ink-900/15 py-5 text-center text-xs text-ink-600 bg-paper-50/90 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <span className="font-display font-extrabold text-ink-900">Ara</span>
            <span className="text-ink-300">|</span>
            <span className="font-semibold">Perencana Langkah Visual</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[11px] font-medium text-ink-500">
            <button type="button" onClick={() => setWhatsNewOpen(true)} className="font-extrabold text-ink-700 hover:text-ink-900 hover:underline">
              Yang baru
            </button>
            <span className="text-ink-300" aria-hidden="true">•</span>
            <LegalLinks />
            <span className="text-ink-300" aria-hidden="true">•</span>
            <ReportIssueLink className="font-extrabold text-coral-600 hover:text-ink-900 hover:underline inline-flex items-center gap-1" />
            <span className="text-ink-300" aria-hidden="true">•</span>
            <button
              type="button"
              onClick={() => openFeedback()}
              className="font-extrabold text-leaf-700 hover:text-ink-900 hover:underline inline-flex items-center gap-1"
            >
              <MessageSquareHeart className="w-3.5 h-3.5 shrink-0" />
              <span>Beri Masukan</span>
            </button>
          </div>
        </div>
      </footer>

      {isLoading && <DioramaLoadingScene goal={generatingGoal} />}

      {needsConsent && user && (
        <ConsentDialog
          userId={user.id}
          onAccepted={() => {
            markChangesSeen();
            setConsentDone(true);
          }}
        />
      )}
      {whatsNewOpen && !needsConsent && <WhatsNewDialog onClose={() => setWhatsNewOpen(false)} />}

      {celebration && (
        <CelebrationDialog
          key={celebration.nonce}
          celebration={celebration}
          onRequestInsight={handlePhaseInsightFor}
          onOpenRoadmap={async (id) => {
            setCelebration(null);
            if (activeRef.current?.id !== id || viewMode !== 'roadmap') await openItem(id);
          }}
          onNewRoadmap={() => {
            setCelebration(null);
            setFormPrefill(null);
            setViewMode('form');
          }}
          onClose={() => {
            setCelebration(null);
            scheduleAutoFeedback('milestone', 1500);
          }}
        />
      )}

      <Suspense fallback={null}>
      {roadmapFlow && (
        <VisionRoadmapFlow
          key={roadmapFlow.nonce}
          board={activeItem?.id === roadmapFlow.boardId ? activeItem : null}
          initialGoalIds={roadmapFlow.goalIds}
          librarySummaries={librarySummaries}
          jobs={queue.jobs}
          online={queue.online}
          onSubmitJob={queue.enqueue}
          onRetryJob={queue.retry}
          onOpenRoadmap={(id) => {
            setRoadmapFlow(null);
            openItem(id);
          }}
          onOpenFolder={(folderId) => {
            setRoadmapFlow(null);
            openFolderInLibrary(folderId);
          }}
          onClose={(settledBatchId) => {
            if (settledBatchId) queue.clearSettled(settledBatchId);
            setRoadmapFlow(null);
          }}
        />
      )}
      </Suspense>

      {!roadmapFlow && (
        <RoadmapQueuePanel
          jobs={queue.jobs}
          online={queue.online}
          folders={folders}
          librarySummaries={librarySummaries}
          onOpenRoadmap={openItem}
          onOpenFolder={openFolderInLibrary}
          onRetryJob={queue.retry}
          onRemoveJob={queue.remove}
          onClear={queue.clearSettled}
        />
      )}

      <Suspense fallback={null}>
      {isExportModalOpen && isRoadmapActive && (
      <ExportPreviewModal
        isOpen={isExportModalOpen && Boolean(isRoadmapActive)}
        onClose={() => setIsExportModalOpen(false)}
        roadmap={isRoadmapActive ? activeItem : null}
        onExportSuccess={() => {
          scheduleAutoFeedback('export', 1200);
          if (activeItem) logActivity('roadmap_exported', activeItem.id, { title: activeItem.title });
        }}
      />
      )}

      {feedbackModal.isOpen && (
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
      )}
      </Suspense>

      <LibraryDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        items={librarySummaries}
        folders={folders}
        activeId={activeItem?.id}
        onOpenItem={openItem}
        onDuplicateItem={handleDuplicateItem}
        onDeleteItem={handleDeleteItem}
        onCreateFolder={async (name, parentId) => {
          await createFolder(name, parentId);
          logActivity('folder_created', null, { name });
          await refreshLibrary();
        }}
        onRenameFolder={async (folder, name) => {
          await renameFolder(folder, name);
          logActivity('folder_renamed', null, { name });
          await refreshLibrary();
        }}
        onDeleteFolder={handleDeleteFolder}
        onMoveItem={handleMoveItem}
        onMoveFolder={handleMoveFolder}
        openFolderRequest={openFolderRequest}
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
