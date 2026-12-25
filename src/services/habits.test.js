import { describe, it, expect } from 'vitest';
import {
  normalizeHabit,
  isDueOn,
  dueDays,
  dayState,
  tapHabit,
  growthStage,
  habitStats,
  shouldAutoComplete,
  pauseHabit,
  resumeHabit,
  formatSchedule,
  buildHabitEvents,
  cleanSchedule
} from './habits';
import { migrateItem, normalizeItem, SCHEMA_VERSION } from './schema';

const base = (over = {}) => normalizeHabit({ id: 'h1', title: 'Upload konten', target: 5, unit: 'konten', start: '2027-01-01', end: '2027-01-31', ...over });

describe('habit schedule', () => {
  it('handles daily, weekly, monthly and fixed dates', () => {
    expect(dueDays(base())).toHaveLength(31);
    const weekly = base({ schedule: { kind: 'weekly', weekdays: [1, 3, 5] } });
    expect(isDueOn(weekly, '2027-01-04')).toBe(true);
    expect(isDueOn(weekly, '2027-01-05')).toBe(false);
    const feb = normalizeHabit({ id: 'm', title: 'Bayar', start: '2027-02-01', end: '2027-03-31', schedule: { kind: 'monthly', monthDays: [31] } });
    expect(dueDays(feb)).toEqual(['2027-02-28', '2027-03-31']);
    const dates = base({ schedule: { kind: 'dates', dates: ['2027-01-10', '2027-01-02', 'x', '2027-02-10'] } });
    expect(dueDays(dates)).toEqual(['2027-01-02', '2027-01-10']);
    expect(cleanSchedule({ kind: 'weekly', weekdays: [] }).kind).toBe('daily');
    expect(isDueOn(base(), '2026-12-31')).toBe(false);
  });

  it('formats the schedule for people', () => {
    expect(formatSchedule(base())).toBe('Setiap hari · 5 konten');
    expect(formatSchedule(base({ schedule: { kind: 'weekly', weekdays: [1, 3] }, target: 1, unit: '' }))).toBe('Sen, Rab');
    expect(formatSchedule(base({ schedule: { kind: 'monthly', monthDays: [1, 15] } }))).toMatch(/^Tiap tgl 1, 15/);
  });
});

describe('habit logging', () => {
  it('only today can be logged; past days lock as missed', () => {
    let h = base();
    h = tapHabit(h, '2027-01-03');
    h = tapHabit(h, '2027-01-03');
    expect(h.log['2027-01-03'].count).toBe(2);
    expect(dayState(h, '2027-01-03', '2027-01-03')).toBe('partial');
    expect(dayState(h, '2027-01-03', '2027-01-04')).toBe('missed');
    expect(dayState(h, '2027-01-05', '2027-01-04')).toBe('upcoming');
    expect(dayState(h, '2027-01-04', '2027-01-04')).toBe('open');
    expect(tapHabit(h, '2027-02-05')).toBe(h);
    const undone = tapHabit(h, '2027-01-03', -2);
    expect(undone.log['2027-01-03']).toBeUndefined();
  });

  it('caps the count at the target and grows the plant', () => {
    let h = base();
    for (let i = 0; i < 7; i++) h = tapHabit(h, '2027-01-02');
    expect(h.log['2027-01-02'].count).toBe(5);
    expect(dayState(h, '2027-01-02', '2027-01-02')).toBe('done');
    expect([0, 1, 2, 3, 4, 5].map((c) => growthStage(c, 5))).toEqual([0, 1, 2, 2, 3, 4]);
    expect(growthStage(1, 1)).toBe(4);
    expect(growthStage(6, 12)).toBe(2);
  });

  it('computes adherence, streaks and auto completion', () => {
    let h = base({ target: 1, end: '2027-01-10' });
    for (const d of ['2027-01-01', '2027-01-02', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10']) h = tapHabit(h, d);
    const mid = habitStats(h, '2027-01-06');
    expect(mid.done).toBe(5);
    expect(mid.missed).toBe(1);
    expect(mid.missedDays).toEqual(['2027-01-03']);
    expect(mid.streak).toBe(3);
    expect(mid.longest).toBe(3);
    const end = habitStats(h, '2027-01-11');
    expect(end.adherence).toBe(90);
    expect(end.periodEnded).toBe(true);
    expect(shouldAutoComplete(h, '2027-01-11')).toBe(true);
    expect(shouldAutoComplete(h, '2027-01-09')).toBe(false);
    const weak = base({ target: 1, end: '2027-01-05', log: { '2027-01-01': { count: 1 } } });
    expect(shouldAutoComplete(weak, '2027-01-06')).toBe(false);
  });

  it('pausing skips days without counting them as missed', () => {
    let h = base({ target: 1 });
    h = pauseHabit(h, '2027-01-05');
    expect(isDueOn(h, '2027-01-06')).toBe(false);
    h = resumeHabit(h, '2027-01-08');
    expect(h.pauses).toEqual([{ from: '2027-01-05', to: '2027-01-07' }]);
    expect(isDueOn(h, '2027-01-08')).toBe(true);
    expect(habitStats(h, '2027-01-08').missedDays).not.toContain('2027-01-06');
  });

  it('builds calendar events', () => {
    const events = buildHabitEvents([base(), { id: 'r', type: 'roadmap' }], '2027-01-30', '2027-02-02', '2027-01-30');
    expect(events.map((e) => e.ymd)).toEqual(['2027-01-30', '2027-01-31']);
    expect(events[0]).toMatchObject({ kind: 'habit', habitId: 'h1', state: 'open', target: 5 });
  });
});

describe('habit schema', () => {
  it('keeps habits as habits through migration and validation', () => {
    const raw = { id: 'h', type: 'habit', title: 'X', start: '2027-01-01', end: '2027-01-02', log: { '2027-01-01': { count: 99 } } };
    const out = migrateItem(raw);
    expect(out.type).toBe('habit');
    expect(out.schemaVersion).toBe(SCHEMA_VERSION);
    expect(out.log['2027-01-01'].count).toBe(20);
    expect(normalizeItem(raw).errors).toEqual([]);
    expect(migrateItem({ id: 'old', steps: [] }).type).toBe('roadmap');
  });
});
