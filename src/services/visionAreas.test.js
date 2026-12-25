import { describe, it, expect } from 'vitest';
import { addCustomArea, toggleArea, addGoal, MAX_CUSTOM_AREAS } from './visionOps';
import { areaInfo, boardAreaInfo, boardAreaLabels, createEmptyVision } from './visionImageGen';
import { cropImageStyle, panCrop, cleanCrop, isSquareish } from './photoCrop';
import { listFutureGoals } from './visionRoadmap';

describe('custom life areas', () => {
  it('adds a custom area stored on the board only', () => {
    const { board, key } = addCustomArea(createEmptyVision(), '  Parenting  ', '👶');
    expect(key.startsWith('custom-')).toBe(true);
    expect(board.areas).toEqual([{ key, label: 'Parenting', emoji: '👶', goals: [] }]);
    expect(boardAreaInfo(board, key)).toMatchObject({ label: 'Parenting', emoji: '👶', custom: true });
    expect(boardAreaLabels(board)[key]).toBe('Parenting');
    expect(boardAreaLabels(createEmptyVision())[key]).toBeUndefined();
  });

  it('reuses built-in or existing areas with the same name', () => {
    let { board } = addCustomArea(createEmptyVision(), 'karier');
    expect(board.areas.map((a) => a.key)).toEqual(['karier']);
    const first = addCustomArea(board, 'Bisnis');
    const again = addCustomArea(first.board, 'bisnis');
    expect(again.key).toBe(first.key);
    expect(again.board.areas).toHaveLength(2);
  });

  it('rejects empty names and too many custom areas', () => {
    expect(addCustomArea(createEmptyVision(), '   ').error).toBeTruthy();
    let board = createEmptyVision();
    for (let i = 0; i < MAX_CUSTOM_AREAS; i++) board = addCustomArea(board, `Area ${i}`).board;
    expect(addCustomArea(board, 'Satu lagi').error).toMatch(String(MAX_CUSTOM_AREAS));
  });

  it('goals in a custom area carry its label and can be removed when empty', () => {
    const { board, key } = addCustomArea(createEmptyVision(), 'Komunitas', '🌍');
    const withGoal = addGoal(board, key, 'Bikin meetup bulanan');
    expect(listFutureGoals(withGoal)[0]).toMatchObject({ areaLabel: 'Komunitas', areaEmoji: '🌍' });
    expect(toggleArea(withGoal, key).areas).toHaveLength(1);
    expect(toggleArea(board, key).areas).toHaveLength(0);
    expect(areaInfo('karier').label).toBe('Karier');
  });
});

describe('photo crop', () => {
  it('detects square images', () => {
    expect(isSquareish(1000, 1010)).toBe(true);
    expect(isSquareish(1280, 720)).toBe(false);
  });

  it('positions a landscape image to cover the square frame', () => {
    expect(cropImageStyle(1600, 800, { x: 0, y: 50, zoom: 1 })).toMatchObject({ width: '200%', height: '100%', left: '0%', top: '0%' });
    expect(cropImageStyle(1600, 800, { x: 100, y: 50, zoom: 1 }).left).toBe('-100%');
    expect(cropImageStyle(800, 1600, { x: 50, y: 50, zoom: 2 })).toMatchObject({ width: '200%', height: '400%', left: '-50%', top: '-150%' });
  });

  it('pans within bounds and clamps values', () => {
    const c = panCrop({ x: 50, y: 50, zoom: 1 }, 100, 0, 300, 300, 1600, 800);
    expect(c.x).toBeCloseTo(50 - (100 / 300) * 100);
    expect(panCrop(c, -10000, 0, 300, 300, 1600, 800).x).toBe(100);
    expect(cleanCrop({ x: -5, y: 200, zoom: 9 })).toEqual({ x: 0, y: 100, zoom: 3 });
    expect(cleanCrop(null)).toEqual({ x: 50, y: 50, zoom: 1 });
  });
});
