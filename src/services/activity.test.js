import { describe, expect, it } from 'vitest';
import * as T from './timeframe';
import { diffRoadmapEdits, diffVisionEdits, diffRoadmapProgress, computeHabitStats, describeActivity, activityCategory, ACTIVITY_META, recentActivityLines, logActivity, getAllActivity } from './activity';

const today = '2026-12-14';
const tf = T.cleanTimeframe(T.resolveTimeframe('custom', { start: '2026-12-14', end: '2026-12-29' }, today));
const base = T.ensureSchedule({
  id: 'r',
  title: 'R',
  timeframe: tf,
  steps: T.scheduleSteps(
    [
      { id: 'a', durationDays: 8, tasks: ['a1', 'a2', 'a3', 'a4'].map((id) => ({ id, text: id.toUpperCase() })) },
      { id: 'b', durationDays: 8, tasks: ['b1', 'b2'].map((id) => ({ id, text: id.toUpperCase() })) }
    ],
    tf
  )
});

describe('roadmap diffs', () => {
  it('detects rename and duration change', () => {
    const r = T.setTaskDuration(base, 'a', 'a1', 10);
    const types = diffRoadmapEdits(base, { ...r, title: 'R2' }).map((e) => e.type);
    expect(types).toContain('roadmap_renamed');
    expect(types).toContain('task_duration_changed');
  });

  it('detects added and deleted tasks', () => {
    const next = { ...base, steps: base.steps.map((s, i) => (i ? s : { ...s, tasks: [...s.tasks.slice(1), { id: 'n', text: 'Baru' }] })) };
    const types = diffRoadmapEdits(base, next).map((e) => e.type);
    expect(types).toEqual(expect.arrayContaining(['task_added', 'task_deleted']));
  });

  it('stamps completion and reports progress events', () => {
    const done = { ...base, steps: base.steps.map((s) => ({ ...s, tasks: s.tasks.map((t) => ({ ...t, completed: true })) })) };
    const { roadmap, events } = diffRoadmapProgress(base, done);
    const types = events.map((e) => e.type);
    expect(types.filter((x) => x === 'task_completed')).toHaveLength(6);
    expect(types).toContain('step_completed');
    expect(types).toContain('roadmap_completed');
    expect(roadmap.steps[0].tasks[0].completedAt).toBeTruthy();
  });
});

it('diffs vision edits', () => {
  const v0 = { id: 'v', title: 'V', words: ['a'], areas: [{ key: 'karier', goals: [{ id: 'g1', text: 'G1' }] }] };
  const v1 = { ...v0, words: ['b'], areas: [{ key: 'karier', goals: [{ id: 'g2', text: 'G2' }] }] };
  expect(diffVisionEdits(v0, v1).map((e) => e.type)).toEqual(expect.arrayContaining(['vision_goal_added', 'vision_goal_removed', 'vision_edited']));
});

it('computes habit stats', () => {
  const mk = (iso, type = 'task_completed') => ({ id: iso, type, at: new Date(iso).toISOString(), meta: { task: 'x' } });
  const log = [mk('2026-12-07T20:10'), mk('2026-12-07T20:20'), mk('2026-12-08T21:00'), mk('2026-12-10T08:00', 'item_created'), mk('2026-12-14T20:30')];
  const h = computeHabitStats(log, { start: new Date('2026-12-01T00:00'), end: new Date('2026-12-14T23:59') });
  expect(h).toMatchObject({ totalActions: 5, activeDays: 4, sessions: 4, peakHour: '20:00-21:00', peakWeekday: 'Senin' });
});

it('describes and categorizes activity', () => {
  expect(describeActivity({ type: 'task_duration_changed', meta: { task: 'Lari', days: 3 } })).toBe('Mengubah durasi tugas "Lari" jadi 3 hari');
  expect(typeof activityCategory('task_completed')).toBe('string');
  expect(ACTIVITY_META.task_completed).toBeTruthy();
  const lines = recentActivityLines([{ type: 'task_completed', at: new Date().toISOString(), meta: { task: 'Lari' } }], 5);
  expect(lines.length).toBeGreaterThan(0);
});

it('logs activity to IndexedDB', async () => {
  await logActivity('item_created', 'item-1', { title: 'Tes' });
  const all = await getAllActivity();
  expect(all.some((a) => a.type === 'item_created' && a.itemId === 'item-1' && a.meta?.title === 'Tes')).toBe(true);
});
