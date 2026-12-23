import { afterEach, describe, expect, it, vi } from 'vitest';
import { callAIProxy, QuotaError, QUOTA_EVENT } from './aiClient';
import { generateRoadmapAI, refineStepWithAI, parseDefensiveJSON } from './gemini';
import { getPhaseInsight, getGlobalInsight, getVisionRoadmapsInsight, getRescheduleAI, getVisionInsight, parseJSONLoose, summarizeRoadmapForAI } from './insights';
import { resolveTimeframe, cleanTimeframe, scheduleSteps, ensureSchedule, todayYMD } from './timeframe';

function mockAi(payload, { status = 200 } = {}) {
  const calls = [];
  globalThis.fetch = vi.fn(async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return { ok: status < 400, status, json: async () => (status < 400 ? { text: typeof payload === 'string' ? payload : JSON.stringify(payload), modelUsed: 'mock' } : payload) };
  });
  return calls;
}

afterEach(() => {
  delete globalThis.fetch;
});

const tf = cleanTimeframe(resolveTimeframe('month', {}, todayYMD()));

describe('aiClient', () => {
  it('posts to the per-action endpoint', async () => {
    const calls = mockAi({ ok: 1 });
    await callAIProxy({ action: 'roadmap', input: { goal: 'x' } });
    expect(calls[0].url).toBe('/api/ai/roadmap');
    expect(calls[0].body).toEqual({ action: 'roadmap', input: { goal: 'x' } });
  });

  it('raises a quota error on 402', async () => {
    const onQuota = vi.fn();
    window.addEventListener(QUOTA_EVENT, onQuota);
    mockAi({ error: 'Energy tidak cukup' }, { status: 402 });
    await expect(callAIProxy({ action: 'roadmap', input: {} })).rejects.toBeInstanceOf(QuotaError);
    expect(onQuota).toHaveBeenCalled();
    window.removeEventListener(QUOTA_EVENT, onQuota);
  });

  it('surfaces server errors like the AI pause', async () => {
    mockAi({ error: 'Bantuan AI sedang dihentikan sementara.' }, { status: 503 });
    await expect(callAIProxy({ action: 'roadmap', input: {} })).rejects.toThrow(/dihentikan/);
  });
});

describe('roadmap generation', () => {
  it('sends structured input and schedules the result', async () => {
    const calls = mockAi({
      title: 'Lari 10K',
      summary: 's',
      finishLine: 'Finish 10K < 70 menit',
      steps: [
        { title: 'A', durationDays: 10, tasks: ['x'] },
        { title: 'B', durationDays: 10, tasks: ['y'] },
        { title: 'C', durationDays: 5, tasks: ['z'] }
      ]
    });
    const { roadmap } = await generateRoadmapAI({ goal: 'Lari 10K', timeframe: tf, context: 'ctx', note: 'lutut kiri cedera' });
    expect(calls[0].url).toBe('/api/ai/roadmap');
    expect(calls[0].body.input).toMatchObject({ goal: 'Lari 10K', context: 'ctx', note: 'lutut kiri cedera' });
    expect(calls[0].body.prompt).toBeUndefined();
    expect(roadmap.finishLine).toBe('Finish 10K < 70 menit');
    expect(roadmap.steps.reduce((n, s) => n + s.durationDays, 0)).toBe(tf.days);
    expect(roadmap.steps.at(-1).plannedEnd).toBe(tf.end);
    expect(roadmap.userNote).toBe('lutut kiri cedera');
  });

  it('refines a step', async () => {
    const calls = mockAi({ title: 'Baru', description: 'd', tasks: ['a', 'b'] });
    const out = await refineStepWithAI({ goal: 'Lari', step: { title: 'Lama', description: 'x', duration: '1 minggu', tasks: [{ text: 't' }] }, action: 'detail' });
    expect(calls[0].body.input.step.title).toBe('Lama');
    expect(out).toBeTruthy();
  });

  it('parses messy JSON', () => {
    expect(parseDefensiveJSON('```json\n{"title":"T","steps":[{"title":"A","tasks":["x"]}]}\n```').title).toBe('T');
    expect(() => parseDefensiveJSON('bukan json')).toThrow(/JSON/);
    expect(parseJSONLoose('teks {"b":2} lagi').b).toBe(2);
  });
});

describe('insights', () => {
  const roadmap = ensureSchedule({
    id: 'r',
    title: 'R',
    timeframe: tf,
    steps: scheduleSteps([{ id: 'a', title: 'A', durationDays: tf.days, tasks: [{ id: 't', text: 'T', completed: false }] }], tf)
  });

  it('sends each insight as structured input', async () => {
    const calls = mockAi({ headline: 'h', summary: 's', perRoadmap: [], priorities: [], steps: [], newEnd: tf.end });
    await getPhaseInsight({ roadmap, stepId: 'a', mood: 'semangat', note: 'n' });
    await getGlobalInsight({ rangeLabel: 'Bulan ini', aggregate: { totals: {} } });
    await getVisionRoadmapsInsight({ board: { title: 'V', year: 2027, areas: [] }, roadmaps: [roadmap] });
    await getRescheduleAI({ roadmap });
    await getVisionInsight({ board: { title: 'V', year: 2027, areas: [], words: [] } });
    expect(calls.map((c) => c.url)).toEqual(['/api/ai/phase_insight', '/api/ai/global_insight', '/api/ai/vision_roadmaps_insight', '/api/ai/reschedule', '/api/ai/vision_insight']);
    expect(calls[0].body.input).toMatchObject({ stepId: 'a', mood: 'semangat', note: 'n' });
    expect(calls.every((c) => c.body.prompt === undefined)).toBe(true);
  });

  it('summarizes a roadmap for the vision evaluation', () => {
    const s = summarizeRoadmapForAI(roadmap, { goalText: 'Lari', areaLabel: 'Kesehatan' });
    expect(s.fase).toHaveLength(1);
    expect(s.timeframe).toMatch(/hari/);
  });
});
