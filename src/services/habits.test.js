import { describe, it, expect } from 'vitest';
import {
  normalizeHabit,
  isDueOn,
  dueDays,
  dayState,
  tapHabit,
  growthStage,
  habitStats,
  habitStatus,
  shouldAutoComplete,
  pauseHabit,
  resumeHabit,
  formatSchedule,
  progressLabel,
  buildHabitEvents,
  cleanSchedule
} from './habits';
import { migrateItem, normalizeItem, SCHEMA_VERSION } from './schema';

const base = (over = {}) => normalizeHabit({ id: 'h1', title: 'Lari', amount: 10, unit: 'km', start: '2027-01-01', end: '2027-01-31', ...over });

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

  it('formats the schedule per session', () => {
    expect(formatSchedule(base())).toBe('Setiap hari · 10 km/sesi');
    expect(formatSchedule(base({ schedule: { kind: 'weekly', weekdays: [1, 3] }, amount: 1, unit: '' }))).toBe('Sen, Rab');
    expect(formatSchedule(base({ amount: 2.5 }))).toBe('Setiap hari · 2,5 km/sesi');
  });
});

describe('habit logging and growth', () => {
  it('one tap per scheduled day; past days lock as missed', () => {
    let h = base();
    h = tapHabit(h, '2027-01-03');
    expect(tapHabit(h, '2027-01-03')).toBe(h);
    expect(dayState(h, '2027-01-03', '2027-01-03')).toBe('done');
    expect(dayState(h, '2027-01-02', '2027-01-03')).toBe('missed');
    expect(dayState(h, '2027-01-05', '2027-01-04')).toBe('upcoming');
    expect(dayState(h, '2027-01-04', '2027-01-04')).toBe('open');
    expect(tapHabit(h, '2027-02-05')).toBe(h);
    expect(tapHabit(h, '2027-01-03', -1).log['2027-01-03']).toBeUndefined();
  });

  it('accumulates sessions toward a total goal and grows one flower', () => {
    let h = base({ goalTotal: 202.7, schedule: { kind: 'weekly', weekdays: [1, 3, 5, 6] }, end: '2027-12-31' });
    const fresh = habitStats(h, '2027-01-01');
    expect(fresh.sessionsNeeded).toBe(21);
    expect(fresh.feasible).toBe(true);
    expect(fresh.stage).toBe(0);
    const days = dueDays(h).slice(0, 21);
    days.slice(0, 10).forEach((d) => (h = tapHabit(h, d)));
    const mid = habitStats(h, days[9]);
    expect(mid.doneAmount).toBe(100);
    expect(mid.progressPct).toBe(49);
    expect(mid.stage).toBe(2);
    expect(progressLabel(h, mid)).toBe('100/202,7 km');
    days.slice(10).forEach((d) => (h = tapHabit(h, d)));
    const end = habitStats(h, days[20]);
    expect(end.goalReached).toBe(true);
    expect(end.stage).toBe(5);
    expect(habitStatus(h, days[20])).toBe('completed');
    expect(shouldAutoComplete(h, days[20])).toBe(true);
  });

  it('recomputes from the log when dates or schedule change', () => {
    let h = base({ goalTotal: 50 });
    ['2027-01-01', '2027-01-02', '2027-01-03'].forEach((d) => (h = tapHabit(h, d)));
    const moved = normalizeHabit({ ...h, start: '2027-01-02' });
    expect(habitStats(moved, '2027-01-04').sessionsDone).toBe(2);
    const bigger = normalizeHabit({ ...h, amount: 25 });
    expect(habitStats(bigger, '2027-01-04').goalReached).toBe(true);
  });

  it('maps progress to growth stages', () => {
    expect([0, 0.1, 0.3, 0.6, 0.9, 1].map(growthStage)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('computes adherence, streaks and auto completion without a goal', () => {
    let h = base({ amount: 1, unit: '', end: '2027-01-10' });
    for (const d of ['2027-01-01', '2027-01-02', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10']) h = tapHabit(h, d);
    const mid = habitStats(h, '2027-01-06');
    expect(mid.sessionsDone).toBe(5);
    expect(mid.missedDays).toEqual(['2027-01-03']);
    expect(mid.streak).toBe(3);
    expect(habitStats(h, '2027-01-11').adherence).toBe(90);
    expect(shouldAutoComplete(h, '2027-01-11')).toBe(true);
    expect(shouldAutoComplete(h, '2027-01-09')).toBe(false);
  });

  it('pausing skips days without counting them as missed', () => {
    let h = base();
    h = pauseHabit(h, '2027-01-05');
    expect(isDueOn(h, '2027-01-06')).toBe(false);
    h = resumeHabit(h, '2027-01-08');
    expect(h.pauses).toEqual([{ from: '2027-01-05', to: '2027-01-07' }]);
    expect(habitStats(h, '2027-01-08').missedDays).not.toContain('2027-01-06');
  });

  it('builds calendar events', () => {
    const events = buildHabitEvents([base(), { id: 'r', type: 'roadmap' }], '2027-01-30', '2027-02-02', '2027-01-30');
    expect(events.map((e) => e.ymd)).toEqual(['2027-01-30', '2027-01-31']);
    expect(events[0]).toMatchObject({ kind: 'habit', habitId: 'h1', state: 'open', done: false });
  });
});

describe('habit schema', () => {
  it('migrates the old per-day count model', () => {
    const raw = { id: 'h', type: 'habit', title: 'X', target: 5, unit: 'konten', start: '2027-01-01', end: '2027-01-02', log: { '2027-01-01': { count: 3 } }, schemaVersion: 3 };
    const out = migrateItem(raw);
    expect(out.schemaVersion).toBe(SCHEMA_VERSION);
    expect(out.amount).toBe(5);
    expect(out.target).toBeUndefined();
    expect(out.log['2027-01-01'].done).toBe(true);
    expect(normalizeItem(raw).errors).toEqual([]);
    expect(migrateItem({ id: 'old', steps: [] }).type).toBe('roadmap');
  });
});
