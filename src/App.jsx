import React, { useState, useEffect, useRef, useCallback, useMemo, Suspense, lazy } from 'react';
import PageBoundary, { PageLoading } from './components/PageBoundary';
import { writeReminderSummary } from './services/reminder';
import Header, { BrandMark } from './components/Header';
import LibraryDrawer from './components/LibraryDrawer';
import DeleteConfirmModal from './components/DeleteConfirmModal';
import DashboardView from './components/DashboardView';
import RoadmapQueuePanel from './components/RoadmapQueuePanel';
import CelebrationDialog from './components/CelebrationDialog';
import { LEGAL_PATHS } from './components/LegalPages';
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
import { scheduleSteps, cleanTimeframe, ensureSchedule, setTaskDuration, clearManualDurations, formatTimeframe, applyReschedule, todayYMD, addDays } from './services/timeframe';
import { createEmptyVision, boardAreaLabels } from './services/visionImageGen';
import { blobToBase64 } from './services/imageCompress';
import { REMOTE_CHANGE_EVENT } from './services/cloudSync';
import { makeId } from './services/db';
import { resultReady, reveal } from './services/reveal';
import Notifier from './components/Notifier';
import { scoreLabel } from './components/InsightBlocks';
import { isRoadmapItem } from './services/itemTypes';
import { createHabit, tapHabit, habitStats, shouldAutoComplete, isHabitItem, normalizeHabit, formatSchedule, habitsForTracker, progressLabel, STAGE_NAMES, rewriteHabitText, applyHabitEdit } from './services/habits';
import { generateHabitFromTask, generateHabitsFromGoal, habitCandidates, getHabitInsight } from './services/habitAI';
import { notify } from './services/notify';

const RoadmapForm = lazy(() => import('./components/RoadmapForm'));
const RoadmapView = lazy(() => import('./components/RoadmapView'));
const HabitListView = lazy(() => import('./components/HabitListView'));
const HabitView = lazy(() => import('./components/HabitView'));
const HabitEditor = lazy(() => import('./components/HabitEditor'));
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
const GCAL_RESULTS = {
  connected: { title: 'Google Calendar terhubung', body: 'Task dan habit-mu sedang dikirim ke kalender ARA di Google Calendar.' },
  denied: { title: 'Izin Google Calendar dibatalkan', body: 'Tidak ada yang berubah. Kamu bisa mencoba lagi dari Pengaturan.', tone: 'info' },
  scope: { title: 'Izin kalender belum diberikan', body: 'Saat memberi izin di Google, centang akses kalender lalu coba lagi.', tone: 'error' },
  error: { title: 'Gagal menghubungkan Google Calendar', body: 'Coba lagi dari Pengaturan. Kalau terus gagal, kirim masukan.', tone: 'error' }
};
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
  const [habitBusy, setHabitBusy] = useState(null);
  const [apiError, setApiError] = useState('');
  const [formPrefill, setFormPrefill] = useState(null);
  const [insightRefreshKey, setInsightRefreshKey] = useState(0);
  const [roadmapFlow, setRoadmapFlow] = useState(null); // { boardId, goalIds|null, nonce }
  const roadmapFlowRef = useRef(null);
  roadmapFlowRef.current = roadmapFlow;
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
      const roadmapsById = new Map(all.filter(isRoadmapItem).map((i) => [i.id, i]));
      // The active roadmap may be newer in memory than in the DB.
      if (isRoadmapItem(activeRef.current)) roadmapsById.set(activeRef.current.id, activeRef.current);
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

  // ---------------- Habits ----------------

  const linkHabitToSource = async (habit) => {
    const src = habit.source || {};
    if (src.roadmapId) {
      const doc = activeRef.current?.id === src.roadmapId ? activeRef.current : await getItem(src.roadmapId);
      if (!doc) return;
      const steps = (doc.steps || []).map((st) =>
        st.id !== src.stepId ? st : { ...st, tasks: (st.tasks || []).map((t) => (t.id === src.taskId ? { ...t, habitOn: true, habitId: habit.id } : t)) }
      );
      const next = { ...doc, steps, updatedAt: new Date().toISOString() };
      await persistDoc(next);
      if (activeRef.current?.id === next.id) activate(next);
    } else if (src.visionId) {
      const doc = activeRef.current?.id === src.visionId ? activeRef.current : await getItem(src.visionId);
      if (!doc) return;
      const areas = (doc.areas || []).map((a) => ({
        ...a,
        goals: (a.goals || []).map((g) => (g.id === src.goalId ? { ...g, habitIds: [...new Set([...(g.habitIds || []), habit.id])] } : g))
      }));
      const next = { ...doc, areas, updatedAt: new Date().toISOString() };
      await persistDoc(next);
      if (activeRef.current?.id === next.id) activate(next);
    }
  };

  const unlinkHabitFromSource = async (habit, { keepToggle = false } = {}) => {
    const src = habit?.source || {};
    const id = src.roadmapId || src.visionId;
    if (!id) return;
    const doc = activeRef.current?.id === id ? activeRef.current : await getItem(id);
    if (!doc) return;
    let next = doc;
    if (src.roadmapId) {
      next = {
        ...doc,
        steps: (doc.steps || []).map((st) => ({
          ...st,
          tasks: (st.tasks || []).map((t) => (t.habitId === habit.id ? { ...t, habitId: null, habitOn: keepToggle ? Boolean(t.habitOn) : false } : t))
        }))
      };
    } else {
      next = { ...doc, areas: (doc.areas || []).map((a) => ({ ...a, goals: (a.goals || []).map((g) => ({ ...g, habitIds: (g.habitIds || []).filter((x) => x !== habit.id) })) })) };
    }
    next = { ...next, updatedAt: new Date().toISOString() };
    await persistDoc(next);
    if (activeRef.current?.id === next.id) activate(next);
  };

  const syncHabitTasks = async (habits) => {
    for (const h of habits) {
      const src = h.source || {};
      if (!src.roadmapId || !shouldAutoComplete(h)) continue;
      const doc = activeRef.current?.id === src.roadmapId ? activeRef.current : await getItem(src.roadmapId);
      const task = (doc?.steps || []).find((st) => st.id === src.stepId)?.tasks?.find((t) => t.id === src.taskId);
      if (!task || task.completed) continue;
      await handleToggleTask(src.roadmapId, src.stepId, src.taskId, { completedBy: 'habit' });
      notify({ title: 'Task roadmap tercentang otomatis', body: `"${task.text}" selesai karena habit "${h.title}" konsisten.`, action: { label: 'Buka roadmap', run: () => openItem(src.roadmapId) } });
    }
  };

  const syncSourceTaskText = async (prev, doc) => {
    const src = doc.source;
    if (!prev || !src?.roadmapId || !src.taskId) return;
    const roadmap = activeRef.current?.id === src.roadmapId ? activeRef.current : await getItem(src.roadmapId);
    const task = roadmap?.steps?.find((st) => st.id === src.stepId)?.tasks?.find((t) => t.id === src.taskId);
    if (!task) return;
    const text = rewriteHabitText(task.text, prev, doc);
    if (text && text !== task.text) await updateTaskFields(src.roadmapId, src.stepId, src.taskId, { text });
  };

  const handleUpdateHabit = async (next, eventType = null) => {
    const doc = normalizeHabit({ ...next, type: 'habit', updatedAt: new Date().toISOString() });
    const prev = eventType === 'habit_edited' ? (activeRef.current?.id === doc.id ? activeRef.current : await getItem(doc.id)) : null;
    if (activeRef.current?.id === doc.id) activate(doc);
    await persistDoc(doc);
    if (eventType) logActivity(eventType, doc.id, { title: doc.title });
    await syncHabitTasks([doc]);
    await syncSourceTaskText(prev, doc);
    await refreshLibrary();
  };

  const handleTapHabit = async (habitId, delta = 1) => {
    const doc = activeRef.current?.id === habitId ? activeRef.current : await getItem(habitId);
    if (!doc) return;
    const today = todayYMD();
    const next = tapHabit(doc, today, delta);
    if (next === doc) return;
    const before = habitStats(doc, today);
    const after = habitStats(next, today);
    if (activeRef.current?.id === habitId) activate(next);
    await persistDoc(next);
    if (delta > 0) logActivity('habit_logged', habitId, { title: doc.title, progress: progressLabel(next, after) }, { coalesce: today });
    if (after.goalReached && !before.goalReached) {
      logActivity('habit_day_done', habitId, { title: doc.title, goal: true });
      notify({ title: 'Bunganya mekar!', body: `Target "${doc.title}" tercapai: ${progressLabel(next, after)}.` });
    } else if (delta > 0 && after.stage > before.stage) {
      notify({ title: `Tanaman tumbuh jadi ${STAGE_NAMES[after.stage]}`, body: `${doc.title} · ${progressLabel(next, after)} (${after.progressPct}%)`, tone: 'info', duration: 5000 });
    }
    await syncHabitTasks([next]);
    await refreshLibrary();
  };

  const handleCreateHabit = async (fields, { source = null, folderId = null, open = true, quiet = false } = {}) => {
    const habit = createHabit({ ...fields, source, folderId });
    await persistDoc(habit);
    logActivity('item_created', habit.id, { type: 'habit', title: habit.title });
    if (source) await linkHabitToSource(habit);
    await refreshLibrary();
    if (open) {
      activate(habit);
      setViewMode('habit');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (!quiet && !open) resultReady({ title: 'Habit dibuat', body: habit.title, go: () => openItem(habit.id) });
    return habit;
  };

  const updateTaskFields = async (roadmapId, stepId, taskId, patch) => {
    const isActive = activeRef.current?.id === roadmapId;
    const doc = isActive ? activeRef.current : await getItem(roadmapId);
    if (!doc) return;
    const steps = (doc.steps || []).map((st) => (st.id !== stepId ? st : { ...st, tasks: (st.tasks || []).map((t) => (t.id === taskId ? { ...t, ...patch } : t)) }));
    const next = { ...doc, steps, updatedAt: new Date().toISOString() };
    if (isActive) handleUpdateRoadmap(next, { skipEditLog: true });
    else {
      await persistDoc(next);
      await refreshLibrary();
    }
  };

  const createHabitForTask = async (roadmap, step, task, { quiet = false } = {}) => {
    setHabitBusy(task.id);
    try {
      const { habit } = await generateHabitFromTask({ roadmap, step, task });
      const created = await handleCreateHabit(habit, { source: { roadmapId: roadmap.id, stepId: step.id, taskId: task.id }, folderId: roadmap.folderId || null, open: false, quiet: true });
      logActivity('ai_habit', roadmap.id, { count: 1, title: task.text });
      if (!quiet) resultReady({ title: 'Habit dibuat', body: `${created.title} · ${formatSchedule(created)}`, targetId: `task-habit-${task.id}`, go: () => openItem(roadmap.id) });
      return created;
    } finally {
      setHabitBusy(null);
    }
  };

  const handleTaskHabit = async (action, roadmap, step, task) => {
    if (action === 'on') return updateTaskFields(roadmap.id, step.id, task.id, { habitOn: true });
    if (action === 'create') {
      try {
        await createHabitForTask(roadmap, step, task);
      } catch (err) {
        console.error('Habit error:', err);
      }
      return;
    }
    if (!task.habitId) return updateTaskFields(roadmap.id, step.id, task.id, { habitOn: false });
    const habit = await getItem(task.habitId);
    if (!habit) return updateTaskFields(roadmap.id, step.id, task.id, { habitOn: false, habitId: null });
    setDeleteConfirm({
      isOpen: true,
      title: 'Matikan habit untuk task ini?',
      message: `Habit "${habit.title}" beserta catatan hariannya akan dihapus.`,
      confirmText: 'Hapus habit',
      onConfirm: async () => {
        await deleteItem(habit.id);
        logActivity('item_deleted', habit.id, { title: habit.title, type: 'habit' });
        await updateTaskFields(roadmap.id, step.id, task.id, { habitOn: false, habitId: null });
        await refreshLibrary();
      },
      secondaryText: 'Biarkan habitnya, lepas dari task',
      onSecondary: async () => {
        await handleUpdateHabit({ ...habit, source: null });
        await updateTaskFields(roadmap.id, step.id, task.id, { habitOn: false, habitId: null });
      }
    });
  };

  const runAutoHabits = async (roadmapId) => {
    const roadmap = activeRef.current?.id === roadmapId ? activeRef.current : await getItem(roadmapId);
    const list = habitCandidates(roadmap);
    if (!list.length) return { made: 0, total: 0 };
    let made = 0;
    for (const [i, { step, task }] of list.entries()) {
      notify({ title: `Membuat habit ${i + 1}/${list.length}`, body: task.text, tone: 'info', duration: 4000 });
      try {
        const fresh = activeRef.current?.id === roadmapId ? activeRef.current : (await getItem(roadmapId)) || roadmap;
        await createHabitForTask(fresh, step, task, { quiet: true });
        made += 1;
      } catch (err) {
        if (err?.name === 'QuotaError') {
          notify({ title: 'Energy habis, pembuatan habit berhenti', body: `${made} dari ${list.length} habit sudah dibuat. Sisanya bisa dibuat nanti lewat tombol "Buat habit" di task.`, tone: 'error', duration: 12000 });
          return { made, total: list.length };
        }
      }
    }
    if (made) notify({ title: `${made} habit dibuat dari roadmap`, body: 'Lacak tiap hari di tab Habit atau langsung di task-nya.', action: { label: 'Lihat habit', run: () => navigate('habit') } });
    return { made, total: list.length };
  };

  const handleExtendHabit = async (habit) => {
    const today = todayYMD();
    const gapStart = addDays(habit.end, 1);
    const pauses = gapStart < today ? [...(habit.pauses || []), { from: gapStart, to: addDays(today, -1) }] : habit.pauses || [];
    const base = habit.end >= today ? habit.end : addDays(today, -1);
    await handleUpdateHabit({ ...habit, pauses, end: addDays(base, 7) }, 'habit_edited');
    notify({ title: 'Habit diperpanjang 7 hari', body: habit.title });
  };

  const handleHabitInsight = async (note = '') => {
    const habit = activeRef.current;
    if (!isHabitItem(habit)) return null;
    const { result, modelUsed } = await getHabitInsight(habit, { note });
    const record = { id: makeId('hins'), createdAt: new Date().toISOString(), note, result, modelUsed };
    const latest = activeRef.current?.id === habit.id ? activeRef.current : (await getItem(habit.id)) || habit;
    await handleUpdateHabit({ ...latest, insights: [...(latest.insights || []), record].slice(-6) });
    logActivity('habit_insight', habit.id, { title: habit.title, score: result.score });
    resultReady({ title: 'Insight habit siap', body: `Skor ${result.score}/100 · ${scoreLabel(result.score, 'habit')}`, targetId: `insight-${record.id}`, fallbackId: 'habit-insight', go: () => openItem(habit.id) });
    return record;
  };

  const handleApplyHabitInsight = async (record) => {
    const habit = activeRef.current;
    if (!isHabitItem(habit)) return;
    const adj = record.result?.adjustment || {};
    const fields = {};
    if (adj.amount) fields.amount = adj.amount;
    if (adj.schedule) fields.schedule = adj.schedule;
    if (!Object.keys(fields).length) return;
    const edited = applyHabitEdit(habit, fields);
    const insights = (edited.insights || []).map((r) => (r.id === record.id ? { ...r, appliedAt: new Date().toISOString() } : r));
    await handleUpdateHabit({ ...edited, title: rewriteHabitText(habit.title, habit, edited), why: rewriteHabitText(habit.why, habit, edited), tip: rewriteHabitText(habit.tip, habit, edited), insights }, 'habit_edited');
    notify({ title: 'Rencana habit diperbarui', body: formatSchedule(edited) });
  };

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
        await syncHabitTasks(items.filter(isHabitItem));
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

  useEffect(() => {
    if (!ready) return;
    const params = new URLSearchParams(window.location.search);
    const gcal = params.get('gcal');
    const openId = params.get('open');
    if (!gcal && !openId) return;
    params.delete('gcal');
    params.delete('open');
    const qs = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
    if (gcal) notify(GCAL_RESULTS[gcal] || GCAL_RESULTS.error);
    if (openId) openItem(openId);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const handleGenerate = async ({ goal, finishLine, detailLevel, timeframe, autoHabits = false }) => {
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
      resultReady({ title: 'Roadmap siap', body: roadmap.title, targetId: 'roadmap-title', go: () => openItem(roadmap.id) });
      if (autoHabits) runAutoHabits(roadmap.id);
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
      resultReady({ title: 'Langkah diperbarui', body: updatedStep.title || step.title, targetId: `step-${step.id}`, go: () => openItem(latest.id) });
    } catch (err) {
      console.error('Refine step error:', err);
      setIsRefining(err?.name === 'QuotaError' ? null : { stepId: step.id, action, error: err.message || 'Gagal menyesuaikan langkah.', done: true });
    }
  };

  // AI insight for a fully-checked phase (mood + note)
  const handlePhaseInsight = async (step, { mood, note }, { quiet = false } = {}) => {
    const roadmap = activeRef.current;
    const phaseHabits = habitsForTracker(libraryItems.filter((h) => isHabitItem(h) && h.source?.roadmapId === roadmap.id && h.source?.stepId === step.id));
    const { result, modelUsed } = await getPhaseInsight({ roadmap, stepId: step.id, mood, note, habitTracker: phaseHabits });
    const latest = activeRef.current;
    if (!latest || latest.id !== roadmap.id) return;
    const record = { id: makeId('ins'), createdAt: new Date().toISOString(), mood, note, result, modelUsed };
    const steps = latest.steps.map((s) => (s.id === step.id ? { ...s, insights: [...(s.insights || []), record] } : s));
    handleUpdateRoadmap({ ...latest, steps, updatedAt: new Date().toISOString() }, { skipEditLog: true });
    logActivity('phase_insight', roadmap.id, { mood, stepId: step.id, step: step.title });
    if (!quiet) resultReady({ title: 'Insight fase siap', body: step.title, targetId: `insight-${record.id}`, fallbackId: `step-${step.id}`, go: () => openItem(roadmap.id) });
    return record;
  };

  const handlePhaseInsightFor = async (roadmapId, stepId, { mood, note }) => {
    if (activeRef.current?.id === roadmapId) {
      const step = (activeRef.current.steps || []).find((s) => s.id === stepId);
      if (!step) throw new Error('Fase tidak ditemukan.');
      return handlePhaseInsight(step, { mood, note }, { quiet: true });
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
    return record;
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
    resultReady({ title: 'Jadwal baru sudah disusun', body: formatTimeframe(applied.timeframe), targetId: 'reschedule-result', go: () => openItem(roadmap.id) });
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
    resultReady({ title: 'Cek Realistis selesai', body: `Skor ${result.overallScore}/100 · ${scoreLabel(result.overallScore, 'realism')}`, targetId: `insight-${record.id}`, go: () => openItem(board.id) });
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

      if (job.mode === 'habit') {
        const { habits, trimmed } = await generateHabitsFromGoal({ goal: job.goalText, context: job.context, note: job.note, timeframe: job.timeframe });
        if (trimmed > 0) notify({ title: `Energy cukup untuk ${habits.length} habit`, body: `AI mengusulkan ${habits.length + trimmed} habit untuk "${job.goalText}". Sisanya bisa kamu buat manual dari tab Habit.`, tone: 'error', duration: 12000 });
        const created = [];
        for (const h of habits) {
          created.push(await habitApiRef.current.handleCreateHabit({ ...h, sourceJobId: job.id }, { source: { visionId: job.boardId, goalId: job.goalId }, folderId, open: false, quiet: true }));
        }
        logActivity('ai_habit', job.boardId, { count: created.length, title: job.goalText });
        if (!roadmapFlowRef.current) resultReady({ title: `${created.length} habit dari vision siap`, body: created.map((h) => h.title).join(', '), go: () => navigate('habit') });
        return { roadmapId: created[0]?.id || null, roadmapTitle: `${created.length} habit: ${created.map((h) => h.title).join(', ')}` };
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
      if (!roadmapFlowRef.current) resultReady({ title: 'Roadmap dari vision siap', body: roadmap.title, go: () => openItem(roadmap.id) });
      if (job.mode === 'roadmap_habit' && job.autoHabits) await habitApiRef.current.runAutoHabits(roadmap.id);
      return { roadmapId: roadmap.id, roadmapTitle: roadmap.title };
    },
    [activate, refreshLibrary]
  );

  const habitApiRef = useRef({});
  habitApiRef.current = { handleCreateHabit, runAutoHabits };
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
    resultReady({ title: 'Evaluasi roadmap selesai', body: `Skor ${result.overallScore}/100 · ${scoreLabel(result.overallScore, 'roadmaps')}`, targetId: `insight-${record.id}`, go: () => openItem(board.id) });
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
  const handleToggleTask = async (roadmapId, stepId, taskId, { completedBy = null } = {}) => {
    const isActive = activeRef.current?.id === roadmapId;
    const doc = isActive ? activeRef.current : await getItem(roadmapId);
    if (!doc) return;
    const steps = (doc.steps || []).map((st) =>
      st.id !== stepId ? st : { ...st, tasks: (st.tasks || []).map((t) => (t.id === taskId ? { ...t, completed: !t.completed, completedBy: !t.completed ? completedBy : null } : t)) }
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
    } else if (tab === 'roadmap' || tab === 'vision' || tab === 'activity' || tab === 'habit') {
      await refreshLibrary();
      if (tab === 'activity') setActivityKey((k) => k + 1);
      setViewMode(tab === 'roadmap' ? 'roadmap-list' : tab === 'vision' ? 'vision-list' : tab === 'habit' ? 'habit-list' : 'activity');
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
    setViewMode(item.type === 'vision' ? (item.isDraft ? 'vision-wizard' : 'vision') : item.type === 'habit' ? 'habit' : 'roadmap');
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
        if (doomed?.type === 'habit') await unlinkHabitFromSource(doomed);
        await deleteItem(id);
        logActivity('item_deleted', id, { title, type: doomed?.type || 'roadmap' });
        const items = await refreshLibrary();
        if (activeRef.current?.id === id) {
          const fallback = items.find((i) => !i.isLegacyStub && i.type === doomed?.type) || null;
          activate(fallback);
          setViewMode(doomed?.type === 'vision' ? 'vision-list' : doomed?.type === 'habit' ? 'habit-list' : 'roadmap-list');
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

  const isRoadmapActive = isRoadmapItem(activeItem);
  const habitsById = useMemo(() => new Map(libraryItems.filter(isHabitItem).map((h) => [h.id, h])), [libraryItems]);
  const openFeedback = () => {
    setFeedbackModal({ isOpen: true, reason: 'manual' });
    logActivity('feedback_opened', null, {});
  };

  return (
    <div className="min-h-screen paper-craft-bg flex flex-col font-sans overflow-x-clip pb-[calc(84px+env(safe-area-inset-bottom))] md:pb-0 selection:bg-marigold-200 selection:text-ink-900">
      <Header
        onNavigate={navigate}
        onOpenHistory={() => setIsHistoryOpen(true)}
        onNewRoadmap={() => {
          setFormPrefill(null);
          setViewMode('form');
        }}
        onNewVision={handleNewVision}
        onNewHabit={() => setViewMode('habit-new')}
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
            onTapHabit={handleTapHabit}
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
            onTapHabit={handleTapHabit}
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
          <GlobalInsightView refreshKey={insightRefreshKey} onOpenActivity={() => navigate('activity')} onOpenInsights={() => navigate('insights')} />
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
        ) : viewMode === 'habit-list' ? (
          <HabitListView items={libraryItems} onOpen={openItem} onNew={() => setViewMode('habit-new')} onTap={handleTapHabit} onDuplicate={handleDuplicateItem} onDelete={handleDeleteItem} />
        ) : viewMode === 'habit-new' ? (
          <section className="max-w-2xl rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-edge-sm p-4 sm:p-5" aria-labelledby="habit-new-title">
            <BackLink label="Semua habit" onClick={() => navigate('habit')} />
            <h1 id="habit-new-title" className="font-display text-xl font-extrabold text-ink-900 mt-2 mb-3">
              Habit baru
            </h1>
            <HabitEditor onCancel={() => navigate('habit')} onSave={(fields) => handleCreateHabit(fields)} saveLabel="Buat habit" />
          </section>
        ) : viewMode === 'habit' && isHabitItem(activeItem) ? (
          <>
          <BackLink label="Semua habit" onClick={() => navigate('habit')} />
          <HabitView
            key={activeItem.id}
            habit={activeItem}
            onUpdate={handleUpdateHabit}
            onTap={(d) => handleTapHabit(activeItem.id, d)}
            onDelete={() => handleDeleteItem(activeItem.id, activeItem.title)}
            onOpenSource={openItem}
            onExtend={handleExtendHabit}
            onRequestInsight={handleHabitInsight}
            onApplyInsight={handleApplyHabitInsight}
          />
          </>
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
            habitsById={habitsById}
            habitBusyTaskId={habitBusy}
            onTaskHabit={handleTaskHabit}
            onTapHabit={handleTapHabit}
            onOpenItem={openItem}
          />
          </>
        ) : (
          <RoadmapForm onGenerate={handleGenerate} isLoading={isLoading} error={apiError} />
        )}
        </Suspense>
        </PageBoundary>
      </main>

      <footer className="mt-auto border-t-2 border-ink-900/15 bg-paper-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 rounded-2xl bg-marigold-100 border-2 border-ink-900 shadow-edge-sm px-4 py-3.5">
            <p className="flex-1 min-w-0 text-sm font-extrabold text-ink-900 leading-snug">
              Punya saran atau kendala saat memakai Ara?
              <span className="block text-xs font-semibold text-ink-700 mt-0.5">Ceritakan langsung ke tim Ara.</span>
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openFeedback()}
                className="sm-press inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-full bg-ink-900 hover:bg-ink-800 text-white text-xs font-extrabold whitespace-nowrap"
              >
                <MessageSquareHeart className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Beri Masukan</span>
              </button>
              <ReportIssueLink className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 rounded-full text-xs font-extrabold text-coral-600 hover:bg-coral-100 whitespace-nowrap" />
            </div>
          </div>

          <div className="mt-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <BrandMark className="w-8 h-8" />
              <div className="leading-tight">
                <p className="font-display text-sm font-extrabold text-ink-900">Ara</p>
                <p className="text-[11px] font-semibold text-ink-600">Perencana Langkah Visual</p>
              </div>
            </div>
            <nav aria-label="Informasi Ara" className="grid grid-cols-2 gap-x-4 md:flex md:items-center md:gap-x-5 text-xs font-bold text-ink-600">
              <a href={LEGAL_PATHS.terms} className="flex items-center min-h-[40px] hover:text-ink-900 hover:underline underline-offset-2">
                Syarat dan Ketentuan
              </a>
              <a href={LEGAL_PATHS.privacy} className="flex items-center min-h-[40px] hover:text-ink-900 hover:underline underline-offset-2">
                Kebijakan Privasi
              </a>
              <a href={LEGAL_PATHS.contact} className="flex items-center min-h-[40px] hover:text-ink-900 hover:underline underline-offset-2">
                Kontak
              </a>
              <button type="button" onClick={() => setWhatsNewOpen(true)} className="flex items-center min-h-[40px] text-left hover:text-ink-900 hover:underline underline-offset-2">
                Yang baru di Ara
              </button>
            </nav>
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
      <Notifier />

      {celebration && (
        <CelebrationDialog
          key={celebration.nonce}
          celebration={celebration}
          onRequestInsight={handlePhaseInsightFor}
          onOpenRoadmap={async (id) => {
            const stepId = celebration.stepId;
            setCelebration(null);
            if (activeRef.current?.id !== id || viewMode !== 'roadmap') await openItem(id);
            const step = (activeRef.current?.steps || []).find((st) => st.id === stepId);
            const latestInsight = step?.insights?.[step.insights.length - 1];
            const shown = latestInsight ? await reveal(`insight-${latestInsight.id}`, { timeout: 2500 }) : false;
            if (!shown && stepId) reveal(`step-${stepId}`, { timeout: 2500 });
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
        confirmText={deleteConfirm.confirmText}
        secondaryText={deleteConfirm.secondaryText}
        onSecondary={deleteConfirm.onSecondary}
        onConfirm={deleteConfirm.onConfirm}
        onClose={() => setDeleteConfirm(prev => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
