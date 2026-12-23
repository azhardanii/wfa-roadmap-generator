import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORES, dbGetAll, dbPutLocal, selectDatabaseForUser } from './db';
import * as L from './library';
import { saveVersion, listVersions, pruneVersions, getVersion, deleteVersion, MAX_VERSIONS_PER_ITEM, VERSION_REASONS } from './history';
import { SCHEMA_VERSION } from './schema';

vi.mock('./monitoring', () => ({ reportProblem: vi.fn(), captureError: vi.fn(), addTrail: vi.fn() }));
vi.mock('./cloudSync', () => ({ downloadImage: vi.fn(async () => null), REMOTE_CHANGE_EVENT: 'ara:remote-change' }));

let n = 0;
beforeEach(() => {
  n += 1;
  selectDatabaseForUser(`user-${n}`);
});

const roadmap = (id, extra = {}) => ({ id, type: 'roadmap', title: `R ${id}`, steps: [{ id: 's', title: 'S', tasks: [{ id: 't', text: 'T', completed: false }] }], ...extra });

describe('items', () => {
  it('saves with version and schema stamps', async () => {
    const a = await L.saveItem(roadmap('a'));
    expect(a.schemaVersion).toBe(SCHEMA_VERSION);
    const b = await L.saveItem({ ...a, title: 'Baru' });
    expect(b.version).toBe((a.version || 0) + 1);
    expect((await L.getItem('a')).title).toBe('Baru');
    expect((await L.listItems()).map((i) => i.id)).toContain('a');
  });

  it('quarantines broken items instead of crashing', async () => {
    const onQuarantine = vi.fn();
    window.addEventListener(L.QUARANTINE_EVENT, onQuarantine);
    await dbPutLocal(STORES.ITEMS, { id: 'bad', type: 'roadmap', schemaVersion: SCHEMA_VERSION, title: 'Rusak', steps: 'x' });
    await dbPutLocal(STORES.ITEMS, roadmap('ok', { schemaVersion: SCHEMA_VERSION }));
    const items = await L.listItems();
    expect(items.map((i) => i.id)).toEqual(['ok']);
    const q = await L.listQuarantine();
    expect(q).toHaveLength(1);
    expect(q[0]).toMatchObject({ itemId: 'bad', title: 'Rusak' });
    expect(onQuarantine).toHaveBeenCalled();
    window.removeEventListener(L.QUARANTINE_EVENT, onQuarantine);

    await L.restoreQuarantined(q[0].k, { ...q[0].data, steps: [] });
    expect(await L.getItem('bad')).toBeTruthy();
    expect(await L.listQuarantine()).toHaveLength(0);
    await expect(L.restoreQuarantined('x', { id: 'x', type: 'roadmap', schemaVersion: SCHEMA_VERSION, steps: 'rusak' })).rejects.toThrow(/masih rusak/);
  });

  it('restores an older version and keeps the overwritten one', async () => {
    const v1 = await L.saveItem(roadmap('r', { title: 'Versi 1' }));
    const rec = await saveVersion(v1, 'replaced_by_cloud');
    await L.saveItem({ ...v1, title: 'Versi 2' });
    await L.restoreVersion(rec.k);
    expect((await L.getItem('r')).title).toBe('Versi 1');
    const versions = await listVersions();
    expect(versions.map((v) => v.reason)).toEqual(expect.arrayContaining(['replaced_by_cloud', 'restored_over']));
    await expect(L.restoreVersion('missing')).rejects.toThrow();
  });

  it('duplicates, moves and deletes', async () => {
    await L.saveItem(roadmap('d'));
    const copy = await L.duplicateItem('d');
    expect(copy.id).not.toBe('d');
    const folder = await L.createFolder('Map');
    await L.moveItem(await L.getItem('d'), folder.id);
    expect((await L.getItem('d')).folderId).toBe(folder.id);
    await L.deleteItem('d');
    expect(await L.getItem('d')).toBeNull();
  });
});

describe('folders', () => {
  it('renames, nests and deletes folders', async () => {
    const a = await L.createFolder('A');
    const b = await L.createFolder('B', a.id);
    await L.renameFolder(a, 'A2');
    const all = await L.listFolders();
    expect(all.find((f) => f.id === a.id).name).toBe('A2');
    expect(L.isSelfOrDescendant(all, a.id, b.id)).toBe(true);
    expect(L.getFolderPath(all, b.id).map((f) => f.name)).toEqual(['A2', 'B']);
    expect(L.getFolderPath([{ id: 'x', parentId: 'y' }, { id: 'y', parentId: 'x' }], 'x')).toHaveLength(2);
    await L.deleteFolder(all.find((f) => f.id === a.id));
    const after = await L.listFolders();
    expect(after.find((f) => f.id === b.id).parentId).toBeNull();
  });
});

describe('history', () => {
  it('keeps at most 10 versions per item', async () => {
    for (let i = 0; i < MAX_VERSIONS_PER_ITEM + 3; i += 1) await saveVersion(roadmap('h', { title: `v${i}`, updatedAt: new Date(2026, 0, i + 1).toISOString() }), 'replaced_by_cloud');
    await pruneVersions('h');
    const mine = (await listVersions()).filter((v) => v.itemId === 'h');
    expect(mine).toHaveLength(MAX_VERSIONS_PER_ITEM);
    expect(await getVersion(mine[0].k)).toBeTruthy();
    await deleteVersion(mine[0].k);
    expect((await dbGetAll(STORES.HISTORY)).filter((v) => v.itemId === 'h')).toHaveLength(MAX_VERSIONS_PER_ITEM - 1);
    expect(await saveVersion(null, 'x')).toBeNull();
    expect(Object.keys(VERSION_REASONS)).toContain('restored_over');
  });
});

describe('active id and summaries', () => {
  it('stores the active id and summarizes items', () => {
    L.setActiveId('abc');
    expect(L.getActiveId()).toBe('abc');
    const s = L.summarizeItem(roadmap('s'));
    expect(s).toMatchObject({ id: 's', type: 'roadmap' });
  });
});
