import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildAggregate, rangeLabel, resolveRange, RANGE_PRESETS } from './analytics';
import { AREA_LABELS, areaByKey, buildVisionPrompt, contrastRatio, createEmptyVision, LIFE_AREAS, PALETTES, readableAccent, textOn } from './visionImageGen';
import { addGoal, countGoals, ensureArea, removeGoal, replaceGoalText, toggleArea, updateGoal, updatePhoto } from './visionOps';
import { buildExternalPrompt, STYLE_PRESETS } from './imageGen';
import { DEFAULT_SETTINGS, getStoredSettings, saveStoredSettings } from './storage';
import { affiliateLink, describeLedger, formatDate, formatDateTime, formatNumber, formatRate, formatRupiah } from './accountApi';
import { formatRupiah as billingRupiah, newIntentId, getBillingOptions } from './billing';
import { apiRequest } from './apiRequest';
import { formatRoadmapAsMarkdown } from './exportImage';
import { summarizeDays } from './reminder';
import { loadRuntimeConfig } from './runtimeConfig';
import { getAccessToken, isAuthConfigured } from './supabase';
import { isIos } from './pushClient';
import { registerServiceWorker } from './pwa';
import { addDays, cleanTimeframe, ensureSchedule, resolveTimeframe, scheduleSteps, todayYMD } from './timeframe';
import { CHANGELOG, LATEST_CHANGE_ID } from '../shared/changelog';

vi.mock('html2canvas', () => ({ default: vi.fn() }));

afterEach(() => {
  delete globalThis.fetch;
});

describe('analytics', () => {
  it('resolves ranges and aggregates progress', () => {
    expect(RANGE_PRESETS.length).toBeGreaterThan(2);
    const custom = resolveRange('custom', { start: '2026-12-01', end: '2026-12-10' });
    expect(custom.start < custom.end).toBe(true);
    expect(typeof rangeLabel('custom', custom)).toBe('string');
    const roadmap = { id: 'r', type: 'roadmap', title: 'R', updatedAt: new Date().toISOString(), steps: [{ tasks: [{ completed: true, completedAt: new Date().toISOString() }, { completed: false }] }] };
    const agg = buildAggregate({ items: [roadmap], activity: [{ type: 'task_completed', at: new Date().toISOString(), meta: {} }], range: resolveRange('month') });
    expect(agg.totals).toBeTruthy();
  });
});

describe('vision helpers', () => {
  it('creates boards and edits goals immutably', () => {
    let board = createEmptyVision();
    board = ensureArea(board, 'karier');
    board = addGoal(board, 'karier', 'Naik jabatan');
    const goal = board.areas.find((a) => a.key === 'karier').goals[0];
    expect(goal.text).toBe('Naik jabatan');
    board = updateGoal(board, goal.id, { status: 'tercapai' });
    expect(board.areas[0].goals[0].status).toBe('tercapai');
    board = replaceGoalText(board, 'Naik jabatan', 'Jadi lead');
    expect(board.areas[0].goals[0].text).toBe('Jadi lead');
    expect(countGoals(board)).toBe(1);
    board = removeGoal(board, goal.id);
    expect(countGoals(board)).toBe(0);
    const toggled = toggleArea(board, 'travel');
    expect(toggled.areas.some((a) => a.key === 'travel')).toBe(true);
    expect(updatePhoto({ ...board, photos: [{ id: 'p', caption: '' }] }, 'p', { caption: 'x' }).photos[0].caption).toBe('x');
  });

  it('keeps vision prompts short and colors readable', () => {
    const v = createEmptyVision();
    v.areas = [{ key: 'karier', goals: Array.from({ length: 40 }, (_, i) => ({ id: `g${i}`, text: `Goal panjang nomor ${i} untuk testing panjang prompt`, kind: 'resolusi', period: 'mendatang' })) }];
    expect(buildVisionPrompt(v).length).toBeLessThanOrEqual(1800);
    expect(buildVisionPrompt(v, { full: true }).length).toBeGreaterThan(1800);
    expect(LIFE_AREAS.length).toBeGreaterThan(3);
    expect(areaByKey('karier')).toBeTruthy();
    expect(AREA_LABELS.karier).toBeTruthy();
    for (const p of PALETTES) {
      const title = readableAccent(p.colors[3], p.colors.slice(0, 3), 3);
      expect(contrastRatio(title, p.colors[3]), p.name).toBeGreaterThanOrEqual(3);
      p.colors.slice(0, 3).forEach((c) => expect(contrastRatio(textOn(c), c)).toBeGreaterThanOrEqual(3));
    }
  });
});

it('builds an image prompt for every style', () => {
  const roadmap = { title: 'R', goal: 'G', steps: [{ title: 'A', tasks: [{ text: 'x' }] }] };
  for (const id of Object.keys(STYLE_PRESETS)) expect(buildExternalPrompt(roadmap, id, '#22A06B').length).toBeGreaterThan(50);
});

it('stores settings', () => {
  expect(getStoredSettings()).toEqual(DEFAULT_SETTINGS);
  expect(saveStoredSettings({ theme: 'x' })).toBe(true);
  expect(getStoredSettings().theme).toBe('x');
});

describe('formatters', () => {
  it('formats rupiah, numbers, dates and ledger rows', () => {
    expect(formatRupiah(15000)).toBe('Rp15.000');
    expect(billingRupiah(1500.4)).toBe('Rp1.500');
    expect(formatNumber(1234567)).toBe('1.234.567');
    expect(formatRate(12.5)).toBe('12,5%');
    expect(formatDate('2026-12-23T03:00:00Z')).toMatch(/2026/);
    expect(formatDateTime('')).toBe('');
    expect(describeLedger({ reason: 'welcome' })).toBe('Bonus akun baru');
    expect(newIntentId()).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('builds affiliate links from the current origin', () => {
    globalThis.location ??= new URL('https://ara.test/');
    expect(affiliateLink('AB C')).toMatch(/\?aff=AB%20C$/);
  });

  it('formats a roadmap as markdown', () => {
    const md = formatRoadmapAsMarkdown({ title: 'R', summary: 'S', goal: 'G', steps: [{ title: 'A', tasks: [{ text: 'x', completed: true }] }] });
    expect(md).toMatch(/^# R/);
    expect(md).toMatch(/A/);
  });
});

describe('apiRequest', () => {
  it('returns JSON and maps errors', async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ok: 1 }) }));
    expect(await apiRequest('/api/x')).toEqual({ ok: 1 });
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 500, json: async () => ({ error: 'Rusak' }) }));
    await expect(apiRequest('/api/x')).rejects.toMatchObject({ message: 'Rusak', status: 500, retryable: true });
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(apiRequest('/api/x')).rejects.toMatchObject({ retryable: true });
  });

  it('calls billing endpoints', async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ packs: [] }) }));
    expect(await getBillingOptions()).toEqual({ packs: [] });
    expect(globalThis.fetch.mock.calls[0][0]).toBe('/api/billing/options');
  });
});

describe('reminder summary', () => {
  it('counts open tasks per day for the service worker', () => {
    const today = todayYMD();
    const tf = cleanTimeframe(resolveTimeframe('custom', { start: addDays(today, -3), end: addDays(today, 6) }));
    const roadmap = ensureSchedule({
      id: 'r',
      type: 'roadmap',
      title: 'R',
      createdAt: '1',
      timeframe: tf,
      steps: scheduleSteps([{ id: 's', durationDays: 10, tasks: Array.from({ length: 10 }, (_, i) => ({ id: `t${i}`, text: `Tugas ${i}`, completed: i === 4 })) }], tf)
    });
    const sum = summarizeDays([roadmap], today);
    expect(Object.keys(sum.days)).toHaveLength(8);
    expect(sum.days[today].overdue).toBe(3);
    expect(sum.days[today]).toMatchObject({ count: 1, first: 'Tugas 3' });
    expect(sum.days[addDays(today, 1)].count).toBe(0);
    expect(sum.days[addDays(today, 2)]).toMatchObject({ count: 1, first: 'Tugas 5', overdue: 0 });
  });
});

describe('runtime and platform', () => {
  it('loads runtime config once and tolerates failures', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error('offline');
    });
    expect(await loadRuntimeConfig()).toEqual({});
    expect(await loadRuntimeConfig()).toEqual({});
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it('has no session without Supabase', async () => {
    expect(isAuthConfigured).toBe(false);
    expect(await getAccessToken()).toBe('');
  });

  it('detects iOS and skips the service worker outside production', () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone)', platform: 'iPhone', maxTouchPoints: 5 });
    expect(isIos()).toBe(true);
    vi.unstubAllGlobals();
    expect(registerServiceWorker()).toBeUndefined();
  });
});

it('keeps the changelog newest first', () => {
  expect(LATEST_CHANGE_ID).toBe(CHANGELOG[0].id);
  const ids = CHANGELOG.map((c) => c.id);
  expect([...ids].sort().reverse()).toEqual(ids);
});
