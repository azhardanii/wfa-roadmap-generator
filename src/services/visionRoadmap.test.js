import { describe, expect, it } from 'vitest';
import * as V from './visionRoadmap';
import * as Q from './roadmapQueue';

const board = {
  id: 'v1',
  type: 'vision',
  title: 'Vision 2027',
  year: 2027,
  words: ['Sehat', 'Berani'],
  areas: [
    {
      key: 'kesehatan',
      goals: [
        { id: 'g1', text: 'Lari 10K', kind: 'resolusi', period: 'mendatang', roadmapId: 'rm-1' },
        { id: 'g2', text: 'Tidur jam 10', kind: 'resolusi', period: 'mendatang', roadmapId: 'rm-dead' },
        { id: 'g0', text: 'Diet keto', kind: 'resolusi', period: 'lalu', status: 'belum' }
      ]
    },
    { key: 'travel', goals: [{ id: 'g3', text: 'Ke Jepang', kind: 'wishlist', period: 'mendatang' }] }
  ],
  insights: [{ result: { perGoal: [{ goal: 'lari 10k', smarterVersion: 'Lari 10K di bawah 70 menit pada Juni 2027' }] } }]
};

describe('vision roadmap helpers', () => {
  it('lists candidates and flags stale links', () => {
    const cands = V.listRoadmapCandidates(board, new Set(['rm-1']));
    expect(cands).toHaveLength(3);
    expect(cands.find((c) => c.id === 'g1').missing).toBe(false);
    expect(cands.find((c) => c.id === 'g2').missing).toBe(true);
    expect(V.listFutureGoals(board).length).toBe(3);
    expect(V.hasLiveRoadmap({ roadmapId: 'rm-1' }, new Set(['rm-1']))).toBe(true);
  });

  it('builds goal context', () => {
    const goal = V.listRoadmapCandidates(board, new Set())[0];
    const ctx = V.buildGoalContext(board, goal);
    expect(ctx).toMatch(/Vision 2027/);
    expect(ctx).toMatch(/Kesehatan/i);
    expect(ctx).toMatch(/di bawah 70 menit/);
    expect(ctx).toMatch(/Diet keto/);
    expect(V.findSmarterVersion(board, 'Lari 10K').smarterVersion).toMatch(/70 menit/);
  });

  it('links goals immutably', () => {
    const linked = V.linkGoalToRoadmap(board, 'g3', 'rm-9');
    expect(V.findGoal(linked, 'g3').roadmapId).toBe('rm-9');
    expect(V.findGoal(board, 'g3').roadmapId).toBeUndefined();
  });

  it('syncs goal status with roadmap completion', () => {
    const done = { id: 'rm-1', title: 'R', steps: [{ tasks: [{ completed: true }] }] };
    const first = V.syncBoardGoals(board, new Map([['rm-1', done]]));
    expect(first.changed).toBe(true);
    expect(V.findGoal(first.board, 'g1').status).toBe('tercapai');
    expect(first.events[0].type).toBe('vision_goal_achieved');
    const reopened = V.syncBoardGoals(first.board, new Map([['rm-1', { ...done, steps: [{ tasks: [{ completed: false }] }] }]]));
    expect(V.findGoal(reopened.board, 'g1').status).toBe('rencana');
    expect(V.findGoal(reopened.board, 'g1').achievedAt).toBeUndefined();
    expect(V.syncBoardGoals(reopened.board, new Map()).changed).toBe(false);
    expect(V.isRoadmapComplete({ steps: [] })).toBe(false);
  });

  it('creates the vision folder once', async () => {
    const saved = { ...board, id: 'v-folder' };
    const first = await V.ensureVisionFolder(saved);
    const second = await V.ensureVisionFolder(first.board || first);
    const idA = (first.board || first).roadmapFolderId;
    const idB = (second.board || second).roadmapFolderId;
    expect(idA).toBeTruthy();
    expect(idB).toBe(idA);
  });
});

describe('roadmap queue', () => {
  const mem = new Map();
  const store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };

  it('persists, orders and recovers jobs', async () => {
    const j1 = Q.createJob({ batchId: 'b1', goalText: 'Lari 10K' });
    await new Promise((r) => setTimeout(r, 3));
    const j2 = Q.createJob({ batchId: 'b1', goalText: 'Nabung' });
    let jobs = [j2, j1];
    Q.saveQueue(jobs, store);
    expect(Q.loadQueue(store)).toHaveLength(2);
    expect(Q.nextRunnable(jobs).id).toBe(j1.id);
    jobs = jobs.map((j) => (j.id === j1.id ? { ...j, status: Q.JOB_STATUS.RUNNING } : j));
    const recovered = Q.recoverJobs(jobs);
    expect(recovered.find((j) => j.id === j1.id).status).toBe('menunggu');
    expect(Q.queuePosition(recovered, j2.id)).toBe(2);
    expect(Q.batchJobs(jobs, 'b1')[0].id).toBe(j1.id);
    expect(Q.isActiveJob({ status: Q.JOB_STATUS.DONE })).toBe(false);
  });

  it('retries once, then fails, and waits for network', () => {
    const job = Q.createJob({ goalText: 'A' });
    let next = Q.statusAfterError(job, new Error('HTTP 500'), true);
    expect(next).toMatchObject({ status: 'menunggu', attempts: 1 });
    next = Q.statusAfterError(next, new Error('HTTP 500'), true);
    expect(next.status).toBe('gagal');
    const offline = Q.statusAfterError(job, new TypeError('Failed to fetch'), false);
    expect(offline.status).toBe('menunggu koneksi');
    expect(Q.isNetworkError(new TypeError('Failed to fetch'))).toBe(true);
  });
});
