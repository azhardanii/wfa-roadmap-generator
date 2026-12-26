import AxeBuilder from '@axe-core/playwright';
import { test, expect, openApp, createRoadmap } from './fixtures';

const syncCalls = (api) => api.calls.filter((c) => c.path === '/api/gcal/sync').length;
const flushed = (page) => page.evaluate(() => window.dispatchEvent(new CustomEvent('ara:cloud-flushed', { detail: { sent: 1 } })));

test('menghubungkan, menyinkronkan, lalu memutus Google Calendar dari Pengaturan', async ({ page, api }) => {
  Object.assign(api.gcal, { configured: true, enabled: true });
  await openApp(page);
  await page.goto('/pengaturan', { waitUntil: 'domcontentloaded' });
  const section = page.locator('#google-calendar');
  await expect(section.getByRole('heading', { name: 'Google Calendar' })).toBeVisible({ timeout: 30000 });

  await section.getByRole('button', { name: 'Hubungkan Google Calendar' }).click();
  await expect(page.getByText('Google Calendar terhubung')).toBeVisible({ timeout: 30000 });
  await expect(page).toHaveURL(/\/pengaturan$/);
  await expect(section.getByText('tester@gmail.test')).toBeVisible();
  await expect(section.getByText(/Terakhir sinkron baru saja · 9 event/)).toBeVisible();

  const scan = await new AxeBuilder({ page }).include('#google-calendar').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(scan.violations).toEqual([]);

  await section.getByRole('button', { name: 'Sinkronkan sekarang' }).click();
  await expect(section.getByText('Google Calendar sudah sama dengan ARA.')).toBeVisible();

  await section.getByRole('button', { name: 'Putuskan' }).click();
  await expect(section.getByText('Putuskan Google Calendar?')).toBeVisible();
  await expect(section.getByLabel(/Hapus juga kalender ARA/)).toBeChecked();
  await section.getByRole('button', { name: 'Ya, putuskan' }).click();
  await expect(section.getByText('Terputus. Kalender ARA di Google sudah dihapus.')).toBeVisible();
  await expect(section.getByRole('button', { name: 'Hubungkan Google Calendar' })).toBeVisible();
  expect(api.calls.find((c) => c.path === '/api/gcal' && c.method === 'DELETE').body).toEqual({ deleteCalendar: true });
});

test('perubahan jadwal memicu sinkron, perubahan yang sama tidak memanggil server lagi', async ({ page, api }) => {
  test.setTimeout(120000);
  Object.assign(api.gcal, { configured: true, enabled: true, connected: true, email: 'tester@gmail.test', status: 'active', lastSyncAt: new Date().toISOString(), eventsCount: 9 });
  await createRoadmap(page);

  await flushed(page);
  await expect.poll(() => syncCalls(api), { timeout: 10000 }).toBeGreaterThan(0);
  await page.waitForTimeout(4500);
  const base = syncCalls(api);

  await flushed(page);
  await page.waitForTimeout(4500);
  expect(syncCalls(api)).toBe(base);

  await page.getByRole('button', { name: 'Tandai selesai' }).first().click();
  await expect(page.getByRole('button', { name: 'Tandai belum selesai' }).first()).toBeVisible();
  await flushed(page);
  await expect.poll(() => syncCalls(api), { timeout: 10000 }).toBe(base + 1);

  await page.getByRole('button', { name: 'Kalender' }).first().click();
  await page.getByRole('button', { name: 'Tersinkron ke Google Calendar' }).click();
  await expect(page.locator('#google-calendar').getByText('tester@gmail.test')).toBeVisible({ timeout: 30000 });
});

test('kalender menawarkan Google Calendar saat belum terhubung, dan diam saat fitur mati', async ({ page, api }) => {
  await createRoadmap(page);
  await page.getByRole('button', { name: 'Kalender' }).first().click();
  await expect(page.getByText(/Jalan cepat 30 menit/).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Google Calendar/ })).toHaveCount(0);
  expect(syncCalls(api)).toBe(0);
});
