// Pure-ish helpers to update a vision board document immutably.
import { makeId } from './db';
import { saveImage, deleteImage } from './library';
import { compressImageFile } from './imageCompress';
import { LIFE_AREAS, CUSTOM_AREA_MAX_LABEL, isCustomAreaKey } from './visionImageGen';

export const MAX_PHOTOS = 8;

const touch = (board) => ({ ...board, updatedAt: new Date().toISOString() });

export function toggleArea(board, key) {
  const has = board.areas.some((a) => a.key === key);
  if (has) {
    const area = board.areas.find((a) => a.key === key);
    // Keep areas with goals instead of silently deleting user input
    if (area.goals?.length) return board;
    return touch({ ...board, areas: board.areas.filter((a) => a.key !== key) });
  }
  return touch({ ...board, areas: [...board.areas, { key, goals: [] }] });
}

export const MAX_CUSTOM_AREAS = 6;

export function addCustomArea(board, label, emoji = '⭐') {
  const clean = String(label || '').replace(/\s+/g, ' ').trim().slice(0, CUSTOM_AREA_MAX_LABEL);
  if (!clean) return { board, error: 'Tulis nama areanya dulu.' };
  const lower = clean.toLowerCase();
  const builtin = LIFE_AREAS.find((a) => a.label.toLowerCase() === lower);
  if (builtin) return { board: touch(ensureArea(board, builtin.key)), key: builtin.key };
  const existing = board.areas.find((a) => isCustomAreaKey(a.key) && String(a.label || '').toLowerCase() === lower);
  if (existing) return { board, key: existing.key };
  if (board.areas.filter((a) => isCustomAreaKey(a.key)).length >= MAX_CUSTOM_AREAS) {
    return { board, error: `Maksimal ${MAX_CUSTOM_AREAS} area buatan sendiri per papan.` };
  }
  const key = makeId('custom');
  return { board: touch({ ...board, areas: [...board.areas, { key, label: clean, emoji, goals: [] }] }), key };
}

export function removeArea(board, key) {
  const layout = { ...(board.areaLayout || {}) };
  delete layout[key];
  return touch({ ...board, areas: board.areas.filter((a) => a.key !== key), areaLayout: layout });
}

export function renameCustomArea(board, key, patch) {
  return touch({
    ...board,
    areas: board.areas.map((a) => (a.key === key ? { ...a, ...(patch.label != null ? { label: String(patch.label).slice(0, CUSTOM_AREA_MAX_LABEL) } : {}), ...(patch.emoji ? { emoji: patch.emoji } : {}) } : a))
  });
}

export function ensureArea(board, key) {
  if (board.areas.some((a) => a.key === key)) return board;
  return { ...board, areas: [...board.areas, { key, goals: [] }] };
}

export function addGoal(board, areaKey, text, { kind = 'resolusi', period = 'mendatang', status } = {}) {
  const clean = (text || '').trim().slice(0, 160);
  if (!clean) return board;
  const withArea = ensureArea(board, areaKey);
  return touch({
    ...withArea,
    areas: withArea.areas.map((a) =>
      a.key === areaKey
        ? {
            ...a,
            goals: [
              ...(a.goals || []),
              { id: makeId('goal'), text: clean, kind, period, status: status || (period === 'lalu' ? 'belum' : 'rencana') }
            ]
          }
        : a
    )
  });
}

export function updateGoal(board, goalId, patch) {
  return touch({
    ...board,
    areas: board.areas.map((a) => ({
      ...a,
      goals: (a.goals || []).map((g) => (g.id === goalId ? { ...g, ...patch } : g))
    }))
  });
}

export function replaceGoalText(board, oldText, newText) {
  const target = (oldText || '').trim().toLowerCase();
  let replaced = false;
  const areas = board.areas.map((a) => ({
    ...a,
    goals: (a.goals || []).map((g) => {
      if (!replaced && g.text.trim().toLowerCase() === target) {
        replaced = true;
        return { ...g, text: newText.trim().slice(0, 160) };
      }
      return g;
    })
  }));
  return replaced ? touch({ ...board, areas }) : board;
}

export function removeGoal(board, goalId) {
  return touch({
    ...board,
    areas: board.areas.map((a) => ({ ...a, goals: (a.goals || []).filter((g) => g.id !== goalId) }))
  });
}

export async function addPhotoFromFile(board, file, role) {
  if ((board.photos || []).length >= MAX_PHOTOS) {
    throw new Error(`Maksimal ${MAX_PHOTOS} foto per vision board.`);
  }
  const { blob, mimeType, width, height } = await compressImageFile(file);
  const imageId = makeId('img');
  await saveImage({ id: imageId, blob, mimeType, width, height });
  return touch({
    ...board,
    photos: [...(board.photos || []), { id: makeId('photo'), imageId, role, caption: '', w: width, h: height }]
  });
}

export async function removePhoto(board, photoId) {
  const photo = (board.photos || []).find((p) => p.id === photoId);
  if (photo?.imageId) await deleteImage(photo.imageId).catch(() => {});
  return touch({ ...board, photos: (board.photos || []).filter((p) => p.id !== photoId) });
}

export function updatePhoto(board, photoId, patch) {
  return touch({
    ...board,
    photos: (board.photos || []).map((p) => (p.id === photoId ? { ...p, ...patch } : p))
  });
}

export const countGoals = (board, period = 'mendatang') =>
  (board.areas || []).reduce((n, a) => n + (a.goals || []).filter((g) => (g.period || 'mendatang') === period).length, 0);
