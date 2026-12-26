import { test as base, expect } from '@playwright/test';

export const ACCOUNT = {
  user: { email: 'tester@ara.test', name: 'Penguji Ara', avatar: null, role: 'member', aiContext: '' },
  credits: { balance: 60, lowBalance: 5 },
  costs: { roadmap: 5, global_insight: 10, vision_roadmaps_insight: 3, reschedule: 3, vision_insight: 2, phase_insight: 1, refine_step: 1, habit_from_task: 2, habits_from_goal: 2, habit_insight: 1 },
  onboarding: { bonus: 25, claimed: true },
  affiliate: null,
  consent: { accepted: true, version: '2026-12-23' },
  flags: { reminders: true, whatsNew: false, gcal: true },
  status: { aiPaused: false, aiPauseMessage: '', announcement: null }
};

export function roadmapResponse(goal = 'Lari 10K') {
  return {
    title: `Roadmap ${goal}`,
    summary: 'Naik bertahap dari jalan cepat sampai lari 10K tanpa cedera.',
    finishLine: 'Selesai lari 10K di bawah 70 menit',
    steps: [
      { title: 'Bangun dasar', description: 'Biasakan tubuh bergerak.', durationDays: 10, tasks: ['Jalan cepat 30 menit', 'Peregangan 10 menit', 'Catat detak jantung'] },
      { title: 'Lari ringan', description: 'Mulai lari pelan.', durationDays: 10, tasks: ['Lari 2K', 'Lari 3K', 'Lari 4K'] },
      { title: 'Jarak panjang', description: 'Naikkan jarak.', durationDays: 10, tasks: ['Lari 6K', 'Lari 8K', 'Lari 10K'] }
    ]
  };
}

export const INSIGHT = {
  headline: 'Fase pertama selesai dengan ritme bagus',
  summary: 'Kamu konsisten. Jaga pemanasan sebelum lari.',
  wins: ['Konsisten tiap hari'],
  risks: ['Lutut belum terbiasa'],
  nextPhaseTips: ['Mulai dari 2K pelan'],
  strategy: 'Naikkan jarak 10% per minggu.',
  sections: [{ title: 'Ringkasan', body: 'Bagus.' }]
};

export const test = base.extend({
  api: async ({ page }, use) => {
    const calls = [];
    const aiReplies = { roadmap: roadmapResponse() };
    const gcal = { configured: false, enabled: false, connected: false, email: '', status: null, lastSyncAt: null, lastError: '', pending: false, eventsCount: 0 };
    await page.addInitScript(() => {
      localStorage.setItem('jalur_feedback_meta', JSON.stringify({ submittedAt: Date.now() }));
    });
    await page.route(/fonts.(googleapis|gstatic).com/, (route) => route.abort());
    await page.route('**/api/**', async (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname;
      const method = route.request().method();
      let body = route.request().postData();
      try {
        body = body ? JSON.parse(body) : null;
      } catch {
        body = null;
      }
      calls.push({ path, method, body });
      const reply = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
      const ai = path.match(/^\/api\/ai\/([a-z_]+)$/);
      if (ai) {
        const payload = aiReplies[ai[1]] ?? INSIGHT;
        return reply({ text: JSON.stringify(payload), modelUsed: 'mock', cost: ACCOUNT.costs[ai[1]] || 1, credits: { balance: 55 } });
      }
      if (path === '/api/config') return reply({ status: ACCOUNT.status });
      if (path === '/api/me') return reply(ACCOUNT);
      if (path === '/api/me/ledger') return reply({ entries: [] });
      if (path === '/api/push') return reply({ enabled: false, subscriptions: [] });
      if (path === '/api/gcal' && method === 'GET') return reply(gcal);
      if (path === '/api/gcal/connect') {
        Object.assign(gcal, { connected: true, email: 'tester@gmail.test', status: 'active', lastSyncAt: new Date().toISOString(), eventsCount: 9 });
        return reply({ url: '/pengaturan?gcal=connected' });
      }
      if (path === '/api/gcal/sync') {
        gcal.lastSyncAt = new Date().toISOString();
        return reply({ ok: true, events: 9, inserted: 0, updated: 1, removed: 0, failed: 0, pending: false });
      }
      if (path === '/api/gcal' && method === 'DELETE') {
        Object.assign(gcal, { connected: false, email: '', status: null, lastSyncAt: null, eventsCount: 0 });
        return reply({ ok: true, calendarRemoved: Boolean(body?.deleteCalendar) });
      }
      return reply({});
    });
    await use({ calls, aiReplies, gcal });
  }
});

export { expect };

export async function openApp(page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('main')).toBeVisible();
}

export async function createRoadmap(page) {
  await openApp(page);
  await page.getByRole('button', { name: 'Roadmap baru' }).first().click();
  await page.locator('#goal-input').fill('Lari 10K');
  await page.locator('#finish-input').fill('Selesai lari 10K di bawah 70 menit');
  await page.getByRole('button', { name: /Buat Rencana/ }).click();
  await expect(page.getByRole('heading', { name: /Roadmap Lari 10K/ }).first()).toBeVisible({ timeout: 30000 });
}
