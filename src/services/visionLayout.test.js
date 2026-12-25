import { describe, it, expect } from 'vitest';
import { arrangeAreas, moveArea, neighborMove } from './visionLayout';

const areas = ['a', 'b', 'c', 'd', 'e'].map((key) => ({ key, goals: [] }));
const keys = (cols) => cols.map((c) => c.map((a) => a.key));

describe('vision area layout', () => {
  it('fills the shortest column when there is no saved layout', () => {
    expect(keys(arrangeAreas(areas, 3))).toEqual([['a', 'd'], ['b', 'e'], ['c']]);
    expect(keys(arrangeAreas(areas.slice(0, 2), 3))).toEqual([['a'], ['b']]);
  });

  it('follows the saved layout on three columns and places new areas', () => {
    const layout = { a: 2, b: 2, c: 0, d: 1 };
    expect(keys(arrangeAreas(areas, 3, layout))).toEqual([['c', 'e'], ['d'], ['a', 'b']]);
    expect(keys(arrangeAreas(areas, 1, layout))).toEqual([['a', 'b', 'c', 'd', 'e']]);
  });

  it('moves an area into another column and saves order plus layout', () => {
    const board = { areas: [...areas, { key: 'past-only', goals: [{ period: 'lalu' }] }] };
    const cols = [['a', 'd'], ['b', 'e'], ['c']];
    const next = moveArea(board, cols, 'a', 2, null);
    expect(next.areas.map((a) => a.key)).toEqual(['d', 'b', 'e', 'c', 'a', 'past-only']);
    expect(next.areaLayout).toEqual({ d: 0, b: 1, e: 1, c: 2, a: 2 });
    expect(keys(arrangeAreas(next.areas.slice(0, 5), 3, next.areaLayout))).toEqual([['d'], ['b', 'e'], ['c', 'a']]);
    const before = moveArea(board, cols, 'e', 0, 'a');
    expect(before.areaLayout).toMatchObject({ e: 0, a: 0 });
    expect(before.areas.slice(0, 3).map((a) => a.key)).toEqual(['e', 'a', 'd']);
  });

  it('keeps the desktop layout when reordering on one column', () => {
    const board = { areas, areaLayout: { a: 2 } };
    const next = moveArea(board, [['a', 'b', 'c', 'd', 'e']], 'c', 0, 'a');
    expect(next.areas.map((a) => a.key)).toEqual(['c', 'a', 'b', 'd', 'e']);
    expect(next.areaLayout).toEqual({ a: 2 });
  });

  it('computes arrow moves', () => {
    const cols = [['a', 'd'], ['b', 'e'], ['c']];
    expect(neighborMove(cols, 'a', 'up')).toBeNull();
    expect(neighborMove(cols, 'a', 'left')).toBeNull();
    expect(neighborMove(cols, 'a', 'down')).toEqual({ toCol: 0, beforeKey: null });
    expect(neighborMove(cols, 'd', 'up')).toEqual({ toCol: 0, beforeKey: 'a' });
    expect(neighborMove(cols, 'd', 'right')).toEqual({ toCol: 1, beforeKey: 'e' });
    expect(neighborMove(cols, 'e', 'right')).toEqual({ toCol: 2, beforeKey: null });
    expect(neighborMove(cols, 'c', 'right')).toBeNull();
  });
});
