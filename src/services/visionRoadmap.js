// Bridge between vision boards and roadmaps: goal context for the AI, candidate goals,
// the auto "🎯 <board>" folder, and two-way links (goal.roadmapId <-> roadmap.sourceGoalId).
import { AREA_LABELS, areaByKey } from './visionImageGen';
import { createFolder, getItem, listFolders, saveItem } from './library';

const norm = (s) => String(s || '').trim().toLowerCase();

/** All future goals of a board, flattened with their area. */
export function listFutureGoals(board) {
  return (board?.areas || []).flatMap((a) =>
    (a.goals || [])
      .filter((g) => (g.period || 'mendatang') !== 'lalu')
      .map((g) => ({ ...g, areaKey: a.key, areaLabel: AREA_LABELS[a.key] || a.key, areaEmoji: areaByKey(a.key)?.emoji || '' }))
  );
}

/** A goal's roadmap link is valid only if that roadmap still exists. */
export const hasLiveRoadmap = (goal, existingIds) => Boolean(goal?.roadmapId && existingIds.has(goal.roadmapId));

/** Goals that can get a roadmap; `missing` = no live roadmap yet. */
export function listRoadmapCandidates(board, existingIds = new Set()) {
  return listFutureGoals(board).map((g) => ({ ...g, missing: !hasLiveRoadmap(g, existingIds) }));
}

/** Latest "smarter version" the realism insight proposed for this goal. */
export function findSmarterVersion(board, goalText) {
  const insights = [...(board?.insights || [])].reverse();
  for (const ins of insights) {
    const hit = (ins.result?.perGoal || []).find((p) => norm(p.goal) === norm(goalText));
    if (hit?.smarterVersion) return { smarterVersion: hit.smarterVersion, realism: hit.realism, reason: hit.reason };
  }
  return null;
}

/** Context sent along with the goal so the AI knows more than the goal title. */
export function buildGoalContext(board, goal) {
  const area = (board.areas || []).find((a) => a.key === goal.areaKey) || { goals: [] };
  const label = AREA_LABELS[goal.areaKey] || goal.areaKey || '-';
  const words = (board.words || []).filter(Boolean);
  const smarter = findSmarterVersion(board, goal.text);
  const past = (area.goals || []).filter((g) => g.period === 'lalu');
  const siblings = (area.goals || []).filter((g) => (g.period || 'mendatang') !== 'lalu' && g.id !== goal.id);

  const lines = [
    `Goal ini berasal dari vision board "${board.title || 'Vision Board'}" untuk tahun ${board.year || '-'}, area hidup: ${label}.`,
    `Jenis goal: ${goal.kind === 'wishlist' ? 'wishlist (sesuatu yang ingin dimiliki/dialami)' : 'resolusi (perubahan diri/kebiasaan)'}.`,
    words.length ? `Kata kunci tahun ini: ${words.join(', ')}${board.moodEmoji ? ` ${board.moodEmoji}` : ''}.` : '',
    smarter
      ? `Hasil cek realistis sebelumnya: "${smarter.realism}". Versi goal yang lebih terukur: "${smarter.smarterVersion}"${smarter.reason ? ` (alasan: ${smarter.reason})` : ''}.`
      : '',
    past.length
      ? `Resolusi tahun lalu di area yang sama: ${past.map((g) => `"${g.text}" (${g.status || 'belum'})`).join('; ')}. Pelajari pola ini, hindari kegagalan yang sama.`
      : '',
    siblings.length ? `Goal lain di area yang sama (jangan tumpang tindih, boleh saling menguatkan): ${siblings.map((g) => `"${g.text}"`).join('; ')}.` : ''
  ];
  return lines.filter(Boolean).join('\n');
}

/**
 * Folder "🎯 <board title>" holding the board and its roadmaps.
 * Reuses board.roadmapFolderId if that folder still exists. Moves the board into it.
 * Returns { folderId, board } (board with roadmapFolderId + folderId set and saved).
 */
export async function ensureVisionFolder(board) {
  const folders = await listFolders();
  let folder = board.roadmapFolderId ? folders.find((f) => f.id === board.roadmapFolderId) : null;
  const latest = (await getItem(board.id)) || board;
  let moveBoard = false;
  if (!folder) {
    folder = await createFolder(`🎯 ${board.title || 'Vision Board'}`, latest.folderId || null);
    moveBoard = true;
  }
  // Only move the board when the folder is first created; if the user later moved it out, respect that.
  const next = { ...latest, ...board, roadmapFolderId: folder.id, folderId: moveBoard ? folder.id : latest.folderId ?? null };
  const saved = await saveItem(next);
  return { folderId: folder.id, board: saved };
}

/** Return a board with goal.roadmapId set (pure). */
export function linkGoalToRoadmap(board, goalId, roadmapId) {
  return {
    ...board,
    areas: (board.areas || []).map((a) => ({
      ...a,
      goals: (a.goals || []).map((g) => (g.id === goalId ? { ...g, roadmapId } : g))
    }))
  };
}

/** Find a goal (with area info) by id. */
export function findGoal(board, goalId) {
  return listFutureGoals(board).find((g) => g.id === goalId) || null;
}

export const isRoadmapComplete = (r) => {
  const tasks = (r?.steps || []).flatMap((s) => s.tasks || []);
  return tasks.length > 0 && tasks.every((t) => t.completed);
};

export function syncBoardGoals(board, roadmapsById) {
  let changed = false;
  const events = [];
  const areas = (board.areas || []).map((a) => ({
    ...a,
    goals: (a.goals || []).map((g) => {
      const r = g.roadmapId ? roadmapsById.get(g.roadmapId) : null;
      if (!r || (g.period || 'mendatang') === 'lalu') return g;
      const done = isRoadmapComplete(r);
      if (done && g.status !== 'tercapai') {
        changed = true;
        events.push({ type: 'vision_goal_achieved', meta: { goal: g.text, title: board.title, roadmap: r.title } });
        return { ...g, status: 'tercapai', achievedAt: new Date().toISOString() };
      }
      if (!done && g.status === 'tercapai') {
        changed = true;
        events.push({ type: 'vision_goal_reopened', meta: { goal: g.text, title: board.title } });
        const { achievedAt: _achievedAt, ...rest } = g;
        return { ...rest, status: 'rencana' };
      }
      return g;
    })
  }));
  return { board: changed ? { ...board, areas } : board, changed, events };
}
