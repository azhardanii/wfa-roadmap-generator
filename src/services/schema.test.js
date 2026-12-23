import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION, migrateItem, validateItem, normalizeItem } from './schema';

describe('schema', () => {
  it('migrates a legacy roadmap', () => {
    const raw = { id: 'r1', title: 'Lama', timeframe: '3 Bulan', steps: [{ title: 'A', tasks: [{ text: 'x' }, 'y'] }, { title: 'B' }] };
    const out = migrateItem(raw);
    expect(out.schemaVersion).toBe(SCHEMA_VERSION);
    expect(out.type).toBe('roadmap');
    expect(out.timeframe).toBeUndefined();
    expect(out.timeframeLabel).toBe('3 Bulan');
    expect(out.steps[0].id).toBeTruthy();
    expect(out.steps[1].tasks).toEqual([]);
    out.steps[0].tasks.forEach((t) => expect(t.id).toBeTruthy());
  });

  it('migrates a legacy vision board', () => {
    const out = migrateItem({ id: 'v1', type: 'vision', areas: [{ key: 'karier' }], words: 'x' });
    expect(Array.isArray(out.areas[0].goals)).toBe(true);
    expect(Array.isArray(out.words)).toBe(true);
    expect(Array.isArray(out.photos)).toBe(true);
  });

  it('leaves current items untouched', () => {
    const current = { id: 'r', type: 'roadmap', schemaVersion: SCHEMA_VERSION, steps: [] };
    expect(migrateItem(current)).toBe(current);
    expect(normalizeItem(current)).toEqual({ item: current, changed: false, errors: [] });
  });

  it('reports broken items', () => {
    expect(validateItem(null)).toEqual(['bukan objek']);
    expect(validateItem({ id: '', type: 'x' })).toEqual(expect.arrayContaining(['id kosong', 'tipe tidak dikenal: x']));
    expect(validateItem({ id: 'a', type: 'roadmap', steps: [], updatedAt: 'nope' })).toContain('updatedAt tidak valid');
    const bad = normalizeItem({ id: 'a', type: 'roadmap', schemaVersion: SCHEMA_VERSION, steps: 'rusak' });
    expect(bad.item).toBeNull();
    expect(bad.errors).toContain('steps bukan array');
  });
});
