import { callAIProxy } from './aiClient';
import { MOODS, moodById } from '../shared/aiPrompts.js';
import { addDays, diffDays, computePace, formatDate, formatTimeframe, parseYMD, todayYMD, toYMD } from './timeframe';

export { MOODS, moodById };

export function parseJSONLoose(text) {
  if (!text || typeof text !== 'string') throw new Error('Respons AI kosong.');
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]);
    throw new Error('Gagal membaca format JSON dari AI. Silakan coba kembali.');
  }
}

async function callAI({ action, input, images }) {
  const data = await callAIProxy({ action, input, images });
  return { result: parseJSONLoose(data.text), modelUsed: data.modelUsed || '' };
}

function slimRoadmap(roadmap) {
  return {
    title: roadmap.title,
    goal: roadmap.goal,
    finishLine: roadmap.finishLine,
    summary: roadmap.summary,
    timeframe: roadmap.timeframe,
    reschedules: (roadmap.reschedules || []).map((r) => ({ at: r.at })),
    steps: (roadmap.steps || []).map((s) => ({
      id: s.id,
      title: s.title,
      duration: s.duration,
      description: s.description,
      durationDays: s.durationDays,
      plannedStart: s.plannedStart,
      plannedEnd: s.plannedEnd,
      tasks: (s.tasks || []).map((t) => ({ text: t.text, completed: Boolean(t.completed), plannedStart: t.plannedStart, plannedEnd: t.plannedEnd })),
      insights: (s.insights || []).slice(-3).map((i) => ({ mood: i.mood, note: typeof i.note === 'string' ? i.note.slice(0, 600) : '' }))
    }))
  };
}

const asArray = (v) => (Array.isArray(v) ? v.filter(Boolean) : v ? [v] : []);
const asText = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v));

// ---------------- Phase insight ----------------

export async function getPhaseInsight({ roadmap, stepId, mood, note, habitTracker = [] }) {
  const steps = roadmap.steps || [];
  const idx = steps.findIndex((s) => s.id === stepId);
  if (idx < 0) throw new Error('Fase tidak ditemukan.');
  const step = steps[idx];
  const next = steps[idx + 1] || null;

  const completedDates = (step.tasks || []).map((t) => t.completedAt).filter(Boolean).sort();
  const finishedOn = completedDates.length ? toYMD(new Date(completedDates[completedDates.length - 1])) : todayYMD();

  const { result, modelUsed } = await callAI({
    action: 'phase_insight',
    input: { roadmap: slimRoadmap(roadmap), stepId, mood, note, finishedOn, habitTracker, today: todayYMD() }
  });
  return {
    result: {
      headline: asText(result.headline),
      progressReading: asText(result.progressReading),
      moodResponse: asText(result.moodResponse),
      whatWentWell: asArray(result.whatWentWell).map(asText),
      challengeAnalysis: asText(result.challengeAnalysis),
      nextPhaseStrategy: asArray(result.nextPhaseStrategy).map((s) =>
        typeof s === 'string' ? { task: s, tip: '' } : { task: asText(s.task), tip: asText(s.tip) }
      ),
      quickWins: asArray(result.quickWins).map(asText),
      encouragement: asText(result.encouragement),
      isLastPhase: !next
    },
    modelUsed
  };
}

// ---------------- Vision board insight ----------------

export async function getVisionInsight({ board, areaLabels = {}, images = [], focusAreaKey = null }) {
  const areas = (board.areas || []).filter((a) => !focusAreaKey || a.key === focusAreaKey);
  const pastPhotos = images.filter((i) => i.role === 'lalu').length;
  const futurePhotos = images.filter((i) => i.role === 'mendatang').length;
  const hasGoals = (period) => areas.some((a) => (a.goals || []).some((g) => (g.period || 'mendatang') === period));
  const wantCompare = !focusAreaKey && (hasGoals('lalu') || pastPhotos > 0) && (hasGoals('mendatang') || futurePhotos > 0);

  const { result, modelUsed } = await callAI({
    action: 'vision_insight',
    input: {
      board: {
        title: board.title,
        year: board.year,
        words: board.words || [],
        areas: (board.areas || []).map((a) => ({ key: a.key, goals: (a.goals || []).map((g) => ({ period: g.period, kind: g.kind, status: g.status, text: g.text })) }))
      },
      areaLabels,
      focusAreaKey,
      imagesMeta: images.map(({ photoId, role, caption }) => ({ photoId, role, caption: caption || '' }))
    },
    images: images.map(({ mimeType, data }) => ({ mimeType, data }))
  });

  const cmp = result.comparison;
  return {
    result: {
      overallScore: Math.max(0, Math.min(100, Number(result.overallScore) || 0)),
      scoreReason: asText(result.scoreReason),
      verdict: asText(result.verdict),
      photoReadings: asArray(result.photoReadings).map((p) => ({
        photoId: asText(p.photoId),
        extractedText: asText(p.extractedText)
      })),
      perGoal: asArray(result.perGoal).map((g) => ({
        goal: asText(g.goal),
        realism: ['realistis', 'menantang', 'kurang realistis'].includes(g.realism) ? g.realism : 'menantang',
        reason: asText(g.reason),
        smarterVersion: asText(g.smarterVersion)
      })),
      comparison:
        wantCompare && cmp && typeof cmp === 'object'
          ? {
              achievedPatterns: asText(cmp.achievedPatterns),
              missedPatterns: asText(cmp.missedPatterns),
              carriedOver: asArray(cmp.carriedOver).map(asText),
              growth: asText(cmp.growth),
              caution: asText(cmp.caution)
            }
          : null,
      topActions: asArray(result.topActions).map(asText),
      focusAreaKey
    },
    modelUsed
  };
}

// ---------------- Global insight ----------------

export async function getGlobalInsight({ rangeLabel, aggregate, habits = null, recentLog = [], roadmapDetails = [], habitTracker = [] }) {
  const { result, modelUsed } = await callAI({
    action: 'global_insight',
    input: { rangeLabel, aggregate, habits, recentLog: recentLog.slice(0, 40), roadmapDetails, habitTracker, today: todayYMD() }
  });
  return {
    result: {
      headline: asText(result.headline),
      score: Math.max(0, Math.min(100, Number(result.score) || 0)),
      scoreReason: asText(result.scoreReason),
      highlights: asArray(result.highlights).map(asText),
      patterns: asArray(result.patterns).map(asText),
      moodStory: asText(result.moodStory),
      stalledItems: asArray(result.stalledItems).map((s) =>
        typeof s === 'string' ? { title: s, suggestion: '' } : { title: asText(s.title), suggestion: asText(s.suggestion) }
      ),
      visionProgress: asText(result.visionProgress),
      nextFocus: asArray(result.nextFocus).map(asText),
      perRoadmap: asArray(result.perRoadmap)
        .map((r) => ({ title: asText(r.title), verdict: asText(r.verdict), evidence: asText(r.evidence), nextAction: asText(r.nextAction) }))
        .filter((r) => r.title),
      rootCauses: asArray(result.rootCauses).map(asText),
      weekPlan: asArray(result.weekPlan)
        .map((d) => ({ day: asText(d.day), focus: asText(d.focus), why: asText(d.why) }))
        .filter((d) => d.focus),
      celebrate: asArray(result.celebrate).map(asText),
      habits: {
        rhythm: asText(result.habits?.rhythm),
        patterns: asArray(result.habits?.patterns).map(asText),
        prediction: asText(result.habits?.prediction),
        risks: asArray(result.habits?.risks).map(asText),
        experiments: asArray(result.habits?.experiments).map(asText)
      }
    },
    modelUsed
  };
}

// ---------------- Vision roadmaps evaluation ----------------

const PACE_STATUSES = ['belum mulai', 'lebih cepat', 'sesuai jadwal', 'tertinggal', 'lewat tenggat', 'selesai', 'tanpa jadwal'];

/** Compact, prompt-ready snapshot of one roadmap linked to a vision goal. */
export function summarizeRoadmapForAI(roadmap, { goalText = '', areaLabel = '' } = {}, today = todayYMD()) {
  const steps = roadmap.steps || [];
  const tasks = steps.flatMap((s) => s.tasks || []);
  const done = tasks.filter((t) => t.completed).length;
  const pace = computePace(roadmap, today);
  const lastDone = tasks.map((t) => t.completedAt).filter(Boolean).sort().pop();
  const lastActivity = lastDone || roadmap.updatedAt;
  const idleDays = lastActivity ? Math.max(0, diffDays(toYMD(new Date(lastActivity)), today)) : null;
  const moods = steps.flatMap((s) => (s.insights || []).map((i) => ({ phase: s.title, mood: moodById(i.mood)?.label || i.mood, note: i.note })));
  return {
    roadmapId: roadmap.id,
    title: roadmap.title,
    goal: goalText || roadmap.goal,
    area: areaLabel,
    finishLine: roadmap.finishLine || '',
    timeframe: pace ? formatTimeframe(roadmap.timeframe) : 'belum diatur',
    pace: pace
      ? { status: pace.status, hariBerjalan: pace.elapsedDays, totalHari: pace.days, sisaHari: pace.remainingDays, targetWaktuPct: pace.expectedPct, progresTugasPct: pace.actualPct }
      : { status: 'tanpa jadwal', progresTugasPct: tasks.length ? Math.round((done / tasks.length) * 100) : 0 },
    tugas: `${done}/${tasks.length}`,
    fase: steps.map((s) => {
      const t = s.tasks || [];
      const d = t.filter((x) => x.completed).length;
      return `${s.title}: ${d}/${t.length}${s.plannedEnd ? ` (jadwal s/d ${formatDate(s.plannedEnd)})` : ''}`;
    }),
    hariSejakAktivitasTerakhir: idleDays,
    catatanAwal: roadmap.userNote || '',
    perasaanPerFase: moods.slice(-4)
  };
}

export async function getVisionRoadmapsInsight({ board, roadmaps, goalsWithoutRoadmap = [] }) {
  const today = todayYMD();
  const { result, modelUsed } = await callAI({
    action: 'vision_roadmaps_insight',
    input: { board: { title: board.title, year: board.year, words: board.words || [] }, roadmaps, goalsWithoutRoadmap, today }
  });
  const known = new Map(roadmaps.map((r) => [r.roadmapId, r]));
  return {
    result: {
      headline: asText(result.headline),
      overallScore: Math.max(0, Math.min(100, Number(result.overallScore) || 0)),
      scoreReason: asText(result.scoreReason),
      perRoadmap: asArray(result.perRoadmap)
        .map((r) => {
          const src = known.get(asText(r.roadmapId)) || roadmaps.find((x) => x.title === asText(r.title));
          return {
            roadmapId: src?.roadmapId || '',
            title: src?.title || asText(r.title),
            goal: src?.goal || '',
            paceStatus: PACE_STATUSES.includes(r.paceStatus) ? r.paceStatus : src?.pace?.status || 'tanpa jadwal',
            evaluation: asText(r.evaluation),
            risk: asText(r.risk),
            nextAction: asText(r.nextAction),
            adjustTimeframe: asText(r.adjustTimeframe)
          };
        })
        .filter((r) => r.title),
      areaBalance: asText(result.areaBalance),
      goalsWithoutRoadmap: asArray(result.goalsWithoutRoadmap).map((g) =>
        typeof g === 'string' ? { goal: g, suggestion: '' } : { goal: asText(g.goal), suggestion: asText(g.suggestion) }
      ),
      priorities: asArray(result.priorities).map(asText),
      evaluatedAt: today
    },
    modelUsed
  };
}

export async function getRescheduleAI({ roadmap }) {
  const today = todayYMD();
  const steps = roadmap.steps || [];
  const pending = steps.filter((s) => (s.tasks || []).some((t) => !t.completed));
  if (!pending.length) throw new Error('Semua fase sudah selesai, jadwal tidak perlu disusun ulang.');
  const tf = roadmap.timeframe;
  const { result, modelUsed } = await callAI({ action: 'reschedule', input: { roadmap: slimRoadmap(roadmap), today } });
  const ids = new Set(pending.map((s) => s.id));
  const planSteps = asArray(result.steps)
    .map((s) => ({ id: asText(s.id), durationDays: Math.max(1, Math.round(Number(s.durationDays) || 0)), focus: asText(s.focus) }))
    .filter((s) => ids.has(s.id));
  const minEnd = addDays(today, Math.max(0, pending.length - 1));
  const rawEnd = asText(result.newEndDate);
  let newEnd = parseYMD(rawEnd) ? rawEnd : tf?.end || minEnd;
  if (diffDays(minEnd, newEnd) < 0) newEnd = minEnd;
  const maxEnd = addDays(today, 730);
  if (diffDays(newEnd, maxEnd) < 0) newEnd = maxEnd;
  return {
    result: {
      evaluation: asText(result.evaluation),
      decision: result.decision === 'padatkan' ? 'padatkan' : 'perpanjang',
      newEndDate: newEnd,
      steps: planSteps,
      tips: asArray(result.tips).map(asText)
    },
    modelUsed
  };
}
