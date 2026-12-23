import { dbGet, dbGetAll, dbPutLocal, dbDeleteLocal, STORES } from './db';

export const MAX_VERSIONS_PER_ITEM = 10;
const KEEP_DAYS = 60;

export const VERSION_REASONS = {
  replaced_by_cloud: 'Sebelum diperbarui dari perangkat lain',
  deleted_by_cloud: 'Sebelum dihapus di perangkat lain',
  cloud_overwritten: 'Versi perangkat lain yang kalah lebih baru',
  restored_over: 'Sebelum dipulihkan ke versi lama'
};

export async function saveVersion(item, reason) {
  if (!item?.id) return null;
  const savedAt = new Date().toISOString();
  const record = {
    k: `${item.id}:${savedAt}:${Math.random().toString(36).slice(2, 6)}`,
    itemId: item.id,
    title: item.title || '',
    type: item.type || 'roadmap',
    reason,
    savedAt,
    itemUpdatedAt: item.updatedAt || null,
    data: item
  };
  await dbPutLocal(STORES.HISTORY, record);
  await pruneVersions(item.id);
  return record;
}

export async function pruneVersions(itemId) {
  const all = await dbGetAll(STORES.HISTORY);
  const cutoff = Date.now() - KEEP_DAYS * 86400000;
  const mine = all.filter((v) => v.itemId === itemId).sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1));
  const drop = [
    ...mine.slice(MAX_VERSIONS_PER_ITEM),
    ...all.filter((v) => new Date(v.savedAt).getTime() < cutoff)
  ];
  for (const v of drop) await dbDeleteLocal(STORES.HISTORY, v.k);
}

export async function listVersions() {
  const all = await dbGetAll(STORES.HISTORY);
  return all.sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1));
}

export const getVersion = (k) => dbGet(STORES.HISTORY, k);

export const deleteVersion = (k) => dbDeleteLocal(STORES.HISTORY, k);
