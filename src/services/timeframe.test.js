import { describe, expect, it } from 'vitest';
import * as T from './timeframe';

const today = '2026-12-14';

describe('resolveTimeframe', () => {
  it('counts days inclusively for this month', () => {
    const tf = T.resolveTimeframe('month', {}, today);
    expect([tf.start, tf.end, tf.days]).toEqual([today, '2026-12-31', 18]);
    expect(T.resolveTimeframe('month', {}, '2026-12-13').days).toBe(19);
  });

  it('resolves every preset from 14 Dec 2026', () => {
    expect(T.resolveTimeframe('next_month', {}, today)).toMatchObject({ end: '2027-01-31', days: 49 });
    expect(T.resolveTimeframe('3m', {}, today).end).toBe('2027-03-13');
    expect(T.resolveTimeframe('6m', {}, today).end).toBe('2027-06-13');
    expect(T.resolveTimeframe('year', {}, today)).toMatchObject({ end: '2026-12-31', days: 18 });
  });

  it('validates custom ranges', () => {
    expect(T.resolveTimeframe('custom', { start: '2027-01-10', end: '2027-01-01' }, today).error).toBeTruthy();
    expect(T.resolveTimeframe('custom', { start: '2027-01-01', end: '' }, today).error).toBeTruthy();
    const year = T.resolveTimeframe('custom', { start: '2027-01-01', end: '2027-12-31' }, today);
    expect(year.error).toBeFalsy();
    expect(year.days).toBe(365);
  });

  it('warns when fewer than 7 days remain', () => {
    const tf = T.resolveTimeframe('month', {}, '2026-12-29');
    expect(tf.days).toBe(3);
    expect(tf.warning).toMatch(/tinggal 3 hari/);
  });
});

describe('date helpers', () => {
  it('clamps month ends and handles leap years', () => {
    expect(T.addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(T.addMonths('2028-01-31', 1)).toBe('2028-02-29');
  });

  it('formats ranges', () => {
    expect(T.formatTimeframe(T.resolveTimeframe('month', {}, today))).toBe('14 - 31 Des 2026 · 18 hari');
    expect(T.formatRange('2026-12-14', '2027-03-13')).toBe('14 Des 2026 - 13 Mar 2027');
  });

  it('diffs days across DST changes', () => {
    expect(T.diffDays('2027-03-27', '2027-03-29')).toBe(2);
    expect(T.daysInclusive('2026-12-01', '2026-12-01')).toBe(1);
  });

  it('round-trips local dates', () => {
    expect(T.toYMD(T.parseYMD('2026-02-28'))).toBe('2026-02-28');
    expect(T.addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('maps legacy labels and durations', () => {
    expect(T.presetFromLegacyLabel('3 Bulan')).toBeTruthy();
    expect(T.parseDurationLabel('2 Minggu')).toBe(14);
    expect(T.formatDuration(14)).toMatch(/2 minggu|14 hari/i);
  });

  it('cleans and validates timeframes', () => {
    expect(T.isValidTimeframe('3 Bulan')).toBe(false);
    const tf = T.cleanTimeframe(T.resolveTimeframe('month', {}, today));
    expect(T.isValidTimeframe(tf)).toBe(true);
    expect(T.dayInRange('2026-12-20', '2026-12-14', '2026-12-31')).toBe(true);
    expect(T.dayInRange('2027-01-01', '2026-12-14', '2026-12-31')).toBe(false);
  });
});

describe('scheduleSteps', () => {
  const base = T.resolveTimeframe('custom', { start: '2027-01-01', end: '2027-03-31' }, today);
  const steps = [
    { id: 'a', durationDays: 14, tasks: [] },
    { id: 'b', durationDays: 30, tasks: [] },
    { id: 'c', duration: '2 Minggu', tasks: [] },
    { id: 'd', durationDays: 7, tasks: [] }
  ];

  it('fills the timeframe exactly without gaps', () => {
    const sch = T.scheduleSteps(steps, base);
    expect(sch.reduce((n, s) => n + s.durationDays, 0)).toBe(90);
    expect(sch[0].plannedStart).toBe('2027-01-01');
    expect(sch[3].plannedEnd).toBe('2027-03-31');
    sch.slice(1).forEach((s, i) => expect(T.diffDays(sch[i].plannedEnd, s.plannedStart)).toBe(1));
  });

  it('never runs past a tiny timeframe', () => {
    const tiny = T.scheduleSteps(steps, T.resolveTimeframe('custom', { start: '2027-01-01', end: '2027-01-02' }, today));
    tiny.forEach((s) => expect(T.diffDays(s.plannedEnd, '2027-01-02')).toBeGreaterThanOrEqual(0));
  });
});

describe('task schedule', () => {
  it('splits a phase across tasks in order', () => {
    const st = T.scheduleTasksInStep({ plannedStart: '2026-12-14', plannedEnd: '2026-12-23', tasks: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }] });
    expect(st.tasks.map((t) => [t.plannedStart, t.plannedEnd])).toEqual([
      ['2026-12-14', '2026-12-16'],
      ['2026-12-17', '2026-12-19'],
      ['2026-12-20', '2026-12-21'],
      ['2026-12-22', '2026-12-23']
    ]);
  });

  it('shares days when tasks outnumber days', () => {
    const st = T.scheduleTasksInStep({ plannedStart: '2026-12-30', plannedEnd: '2026-12-31', tasks: [1, 2, 3, 4, 5].map((id) => ({ id })) });
    st.tasks.forEach((t) => {
      expect(t.plannedStart).toBe(t.plannedEnd);
      expect(T.dayInRange(t.plannedStart, '2026-12-30', '2026-12-31')).toBe(true);
    });
  });

  it('covers a whole roadmap and keeps tasks inside their phase', () => {
    const tf = T.resolveTimeframe('3m', {}, today);
    const steps = T.scheduleSteps(
      [3, 4, 5, 3, 4, 5].map((n, i) => ({ id: `s${i}`, durationDays: 15, tasks: Array.from({ length: n }, (_, j) => ({ id: `t${i}${j}` })) })),
      tf
    );
    const tasks = steps.flatMap((s) => s.tasks);
    expect(tasks[0].plannedStart).toBe(tf.start);
    expect(tasks.at(-1).plannedEnd).toBe(tf.end);
    tasks.slice(1).forEach((t, i) => expect(T.diffDays(tasks[i].plannedEnd, t.plannedStart)).toBe(1));
    steps.forEach((s) => s.tasks.forEach((t) => expect(T.dayInRange(t.plannedEnd, s.plannedStart, s.plannedEnd)).toBe(true)));

    const legacy = { timeframe: tf, steps: steps.map((s) => ({ ...s, tasks: s.tasks.map(({ plannedStart: _a, plannedEnd: _b, ...t }) => t) })) };
    const ens = T.ensureSchedule(legacy);
    expect(ens.steps.flatMap((s) => s.tasks).every((t) => t.plannedStart)).toBe(true);
    const added = T.ensureSchedule({ ...ens, steps: ens.steps.map((s, i) => (i === 0 ? { ...s, tasks: [...s.tasks, { id: 'new' }] } : s)) });
    expect(added.steps[0].tasks.at(-1).plannedEnd).toBe(added.steps[0].plannedEnd);
    expect(added.steps[1].plannedStart).toBe(ens.steps[1].plannedStart);
    expect(T.ensureSchedule({ timeframe: '3 Bulan', steps: [] }).timeframe).toBe('3 Bulan');
  });
});

describe('setTaskDuration', () => {
  const tf = T.cleanTimeframe(T.resolveTimeframe('custom', { start: '2026-12-14', end: '2026-12-29' }, today));
  const base = T.ensureSchedule({
    id: 'r',
    title: 'R',
    timeframe: tf,
    steps: T.scheduleSteps(
      [
        { id: 'a', durationDays: 8, tasks: ['a1', 'a2', 'a3', 'a4'].map((id) => ({ id, text: id })) },
        { id: 'b', durationDays: 8, tasks: ['b1', 'b2'].map((id) => ({ id, text: id })) }
      ],
      tf
    )
  });

  it('shrinks a task and keeps the phase', () => {
    const r = T.setTaskDuration(base, 'a', 'a1', 1);
    expect(r.steps[0].tasks[0].plannedEnd).toBe('2026-12-14');
    expect(r.steps[0].tasks[3].plannedEnd).toBe(r.steps[0].plannedEnd);
    expect(r.timeframe.end).toBe('2026-12-29');
  });

  it('grows a task and pushes later phases', () => {
    const r = T.setTaskDuration(base, 'a', 'a1', 10);
    expect(r.steps[0].tasks[0].plannedEnd).toBe('2026-12-23');
    expect(r.steps[0].plannedEnd).toBe('2026-12-26');
    expect([r.steps[1].plannedStart, r.steps[1].plannedEnd, r.timeframe.end, r.timeframe.days]).toEqual(['2026-12-27', '2027-01-03', '2027-01-03', 21]);
    const again = T.ensureSchedule(r);
    expect(again.steps).toEqual(r.steps);
    expect(T.setTaskDuration(r, 'a', 'a1', null).steps[0].tasks[0].manualDays).toBeFalsy();
    expect(T.clearManualDurations(r.steps).every((s) => s.tasks.every((t) => !t.manualDays))).toBe(true);
    expect(T.manualDaysOf(r.steps[0].tasks[0])).toBe(10);
  });
});

describe('computePace', () => {
  const rm = (done, total, start, end) => ({
    timeframe: { start, end },
    steps: [{ title: 'F1', plannedStart: start, plannedEnd: end, tasks: Array.from({ length: total }, (_, i) => ({ completed: i < done })) }]
  });

  it('classifies every status', () => {
    expect(T.computePace(rm(5, 10, '2026-12-01', '2026-12-30'), today)).toMatchObject({ status: 'sesuai jadwal', elapsedDays: 14, remainingDays: 17 });
    expect(T.computePace(rm(1, 10, '2026-12-01', '2026-12-30'), today).status).toBe('tertinggal');
    expect(T.computePace(rm(9, 10, '2026-12-01', '2026-12-30'), today).status).toBe('lebih cepat');
    expect(T.computePace(rm(3, 10, '2026-11-01', '2026-12-10'), today)).toMatchObject({ status: 'lewat tenggat', overdueDays: 4 });
    expect(T.computePace(rm(0, 10, '2026-12-20', '2027-01-20'), today)).toMatchObject({ status: 'belum mulai', startsInDays: 6 });
    expect(T.computePace(rm(10, 10, '2026-11-01', '2026-12-10'), today).status).toBe('selesai');
    expect(T.computePace({ timeframe: '3 Bulan', steps: [] })).toBeNull();
  });

  it('describes pace in words', () => {
    expect(typeof T.describePace(T.computePace(rm(1, 10, '2026-12-01', '2026-12-30'), today))).toBe('string');
  });
});

describe('calendar', () => {
  const tf = T.resolveTimeframe('3m', {}, today);
  const dated = T.ensureSchedule({ timeframe: tf, steps: T.scheduleSteps([{ id: 's', durationDays: 90, tasks: [{ id: 't', text: 'T' }] }], tf) });
  const items = [
    { id: 'r2', type: 'roadmap', title: 'B', createdAt: '2026-12-02', timeframe: tf, steps: dated.steps },
    {
      id: 'r1',
      type: 'roadmap',
      title: 'A',
      createdAt: '2026-12-01',
      timeframe: T.resolveTimeframe('custom', { start: '2026-12-01', end: '2026-12-10' }, today),
      steps: [
        {
          id: 'x',
          tasks: [
            { id: 'k', text: 'K', completed: false },
            { id: 'l', text: 'L', completed: true }
          ]
        }
      ]
    },
    { id: 'r3', type: 'roadmap', title: 'Tanpa', steps: [] },
    { id: 'v', type: 'vision', title: 'V' }
  ];

  it('builds events with stable colors and overdue flags', () => {
    const cal = T.buildCalendarEvents(items, today);
    expect(cal.roadmaps[0].id).toBe('r1');
    expect(cal.roadmaps[0].color).toBe(T.ROADMAP_COLORS[0]);
    expect(cal.undated.map((u) => u.id)).toEqual(['r3']);
    expect(cal.events.find((e) => e.taskId === 'k').overdue).toBe(true);
    expect(cal.events.find((e) => e.taskId === 'l').overdue).toBe(false);
    expect(T.eventsOnDay(cal.events, today).length).toBeGreaterThan(0);
  });

  it('lays out month grids and week bars', () => {
    const g = T.monthGrid('2026-12-14');
    expect(g).toHaveLength(42);
    expect(g[0]).toBe('2026-11-30');
    const lay = T.layoutWeek(
      [
        { id: 1, start: '2026-12-10', end: '2026-12-16' },
        { id: 2, start: '2026-12-15', end: '2026-12-25' },
        { id: 3, start: '2026-12-17', end: '2026-12-17' }
      ],
      g.slice(14, 21)
    );
    const byId = Object.fromEntries(lay.map((p) => [p.event.id, p]));
    expect(byId[1]).toMatchObject({ col: 0, span: 3, continuesLeft: true, continuesRight: false });
    expect(byId[2]).toMatchObject({ col: 1, span: 6, continuesRight: true });
    expect(byId[2].lane).not.toBe(byId[1].lane);
    expect(byId[3].lane).toBe(byId[1].lane);
  });
});

describe('applyReschedule', () => {
  it('returns a roadmap', () => {
    const tf = T.resolveTimeframe('month', {}, today);
    const roadmap = T.ensureSchedule({ id: 'r', timeframe: T.cleanTimeframe(tf), steps: T.scheduleSteps([{ id: 'a', durationDays: 18, tasks: [{ id: 't', text: 't' }] }], tf) });
    const out = T.applyReschedule(roadmap, { newEnd: '2027-01-15', steps: [{ stepId: 'a', durationDays: 33 }] }, today);
    expect(out).toBeTruthy();
    expect(out.steps).toHaveLength(1);
  });
});

it('exposes preset labels and pace meta', () => {
  expect(T.TIMEFRAME_PRESETS.length).toBeGreaterThan(4);
  expect(T.presetLabel('month')).toBeTruthy();
  expect(Object.keys(T.PACE_META)).toContain('tertinggal');
  expect(T.todayYMD()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});
