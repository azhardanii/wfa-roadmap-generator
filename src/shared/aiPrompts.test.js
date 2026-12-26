import { describe, expect, it } from 'vitest';
import { AI_ACTIONS, AiInputError, buildAiRequest, moodById, MOODS } from './aiPrompts';
import { resolveTimeframe, cleanTimeframe, scheduleSteps, ensureSchedule } from '../services/timeframe';

const today = '2026-12-14';
const tf = cleanTimeframe(resolveTimeframe('month', {}, today));
const roadmap = ensureSchedule({
  id: 'r',
  title: 'Lari 10K',
  goal: 'Lari 10K',
  finishLine: 'Finish 10K',
  timeframe: tf,
  steps: scheduleSteps(
    [
      { id: 'a', title: 'Dasar', durationDays: 9, tasks: [{ id: 'a1', text: 'Jalan cepat', completed: true }] },
      { id: 'b', title: 'Lari', durationDays: 9, tasks: [{ id: 'b1', text: 'Lari 5K', completed: false }] }
    ],
    tf
  )
});

describe('buildAiRequest', () => {
  it('builds the roadmap prompt with dates, context and note', () => {
    const { prompt, temperature, responseMimeType } = buildAiRequest('roadmap', { goal: 'Lari 10K', timeframe: tf, context: 'KONTEKS VISION: kesehatan', note: 'lutut kiri cedera', detailLevel: 'standar' });
    expect(prompt).toMatch(/18 hari/);
    expect(prompt).toMatch(/14 Des 2026/);
    expect(prompt).toMatch(/lutut kiri cedera/);
    expect(prompt).toMatch(/kesehatan/);
    expect(prompt).toMatch(/tentukan sendiri/);
    expect(typeof temperature).toBe('number');
    expect(responseMimeType).toBe('application/json');
  });

  it('keeps legacy string timeframes working', () => {
    expect(buildAiRequest('roadmap', { goal: 'X', finishLine: 'Y', timeframe: '3 Bulan' }).prompt).toMatch(/3 Bulan/);
  });

  it('enforces per-field limits', () => {
    expect(() => buildAiRequest('roadmap', { goal: 'G'.repeat(401), timeframe: tf })).toThrow(/maksimal 400/);
    expect(() => buildAiRequest('roadmap', { goal: '   ', timeframe: tf })).toThrow(/wajib/);
  });

  it('builds every action from structured input', () => {
    const inputs = {
      roadmap: { goal: 'Lari', timeframe: tf },
      refine_step: { action: 'detail', goal: 'Lari', step: { title: 'Dasar', description: 'd', duration: '1 minggu', tasks: [{ text: 'a' }] } },
      phase_insight: { roadmap, stepId: 'a', mood: 'semangat', note: 'enak', finishedOn: today, today },
      vision_insight: { board: { title: 'V', year: 2027, words: ['a'], areas: [{ key: 'karier', goals: [{ text: 'Naik jabatan' }] }] }, areaLabels: { karier: 'Karier' }, imagesMeta: [] },
      global_insight: { rangeLabel: 'Bulan ini', aggregate: { totals: { tasksCompleted: 3 } }, habits: null, recentLog: ['x'], roadmapDetails: [], today },
      vision_roadmaps_insight: { board: { title: 'V', year: 2027 }, roadmaps: [{ roadmapId: 'r', title: 'R' }], goalsWithoutRoadmap: [], today },
      reschedule: { roadmap, today },
      habit_from_task: { task: 'Upload 5 konten tiap hari', stepTitle: 'Bangun ritme', goal: 'Jadi kreator', start: '2027-01-01', end: '2027-03-31' },
      habits_from_goal: { goal: 'Konsisten upload konten', context: 'Area: Karier', timeframe: tf },
      habit_insight: { habit: { title: 'Lari pagi', schedule: 'Setiap hari', amount: 3, unit: 'km', goalTotal: 202.7, start: '2027-01-01', end: '2027-12-31', status: 'active' }, stats: { adherence: 80 }, weekdays: [], recent: [], today }
    };
    expect(buildAiRequest('roadmap', inputs.roadmap).prompt).toMatch(/"habit": true/);
    expect(buildAiRequest('vision_insight', inputs.vision_insight).prompt).toMatch(/scoreReason/);
    expect(buildAiRequest('habits_from_goal', inputs.habits_from_goal).prompt).toMatch(/paling banyak 4/);
    for (const action of Object.keys(AI_ACTIONS)) {
      const out = buildAiRequest(action, inputs[action]);
      expect(out.prompt.length, action).toBeGreaterThan(100);
    }
  });

  it('rejects unknown actions, bad input, oversized input and extra images', () => {
    expect(() => buildAiRequest('hack', {})).toThrow(AiInputError);
    expect(() => buildAiRequest('roadmap', 'teks')).toThrow(/tidak valid/);
    expect(() => buildAiRequest('roadmap', { goal: 'x', context: 'y'.repeat(AI_ACTIONS.roadmap.maxInput) })).toThrow(/terlalu besar/);
    expect(() => buildAiRequest('roadmap', { goal: 'x' }, ['img'])).toThrow(/tidak menerima foto/);
    expect(() => buildAiRequest('vision_insight', { board: {} }, ['1', '2', '3', '4', '5'])).toThrow(/Maksimal/);
    try {
      buildAiRequest('hack', {});
    } catch (err) {
      expect(err.statusCode).toBe(413);
    }
  });
});

it('looks up moods', () => {
  expect(MOODS.length).toBeGreaterThan(2);
  expect(moodById(MOODS[0].id)).toEqual(MOODS[0]);
});
