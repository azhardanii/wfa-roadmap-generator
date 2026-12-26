import AxeBuilder from '@axe-core/playwright';
import { test, expect, openApp, createRoadmap, ACCOUNT } from './fixtures';

async function scan(page, label) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page
    .waitForFunction(() => document.getAnimations().every((anim) => anim.playState !== 'running' || anim.effect?.getTiming().iterations === Infinity), null, { timeout: 8000 })
    .catch(() => {});
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const summary = result.violations.map((v) => `${v.id} (${v.impact}) x${v.nodes.length}: ${v.nodes.slice(0, 6).map((n) => `${n.target.join(' ')} [${(n.any[0]?.message || '').slice(0, 140)}] <${n.html.slice(0, 90)}>`).join(' | ')}`);
  expect(summary, `${label}\n${summary.join('\n')}`).toEqual([]);
}

test('beranda lolos audit aksesibilitas', async ({ page, api: _api }) => {
  await openApp(page);
  await expect(page.getByText('Akses cepat')).toBeVisible({ timeout: 30000 });
  await scan(page, 'beranda');
});

test('pengaturan lolos audit aksesibilitas', async ({ page, api: _api }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Menu akun' }).click();
  await page.getByText('Pengaturan akun').click();
  await expect(page.getByRole('heading', { name: 'Data kamu' })).toBeVisible({ timeout: 30000 });
  await scan(page, 'pengaturan');
});

test('halaman roadmap dan kalender lolos audit aksesibilitas', async ({ page, api: _api }) => {
  await createRoadmap(page);
  await scan(page, 'roadmap');
  await page.getByRole('button', { name: 'Kalender' }).first().click();
  await expect(page.getByText(/Jalan cepat 30 menit/).first()).toBeVisible({ timeout: 30000 });
  await scan(page, 'kalender');
});

for (const path of ['/syarat-ketentuan', '/kebijakan-privasi', '/kontak']) {
  test(`halaman ${path} terbuka tanpa login dan lolos audit`, async ({ page }) => {
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30000 });
    await expect(page.getByRole('link', { name: /Kembali ke Ara/ }).first()).toBeVisible();
    await scan(page, path);
  });
}

test('persetujuan muncul untuk pengguna baru dan hilang setelah setuju', async ({ page, api }) => {
  await page.route('**/api/me', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...ACCOUNT, consent: { accepted: false, version: '2026-12-23' } }) }));
  await openApp(page);
  const dialog = page.getByRole('dialog', { name: 'Sebelum mulai' });
  await expect(dialog).toBeVisible({ timeout: 30000 });
  await expect(dialog.getByText(/Gemini/)).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Syarat dan Ketentuan' })).toHaveAttribute('href', '/syarat-ketentuan');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await scan(page, 'persetujuan');
  await dialog.getByRole('button', { name: 'Setuju' }).click();
  await expect(dialog).toBeHidden();
  expect(api.calls.some((c) => c.path === '/api/me/consent' && c.body?.accepted === true)).toBe(true);
});

test('tombol hapus akun di persetujuan meminta konfirmasi tulisan', async ({ page, api: _api }) => {
  await page.route('**/api/me', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...ACCOUNT, consent: { accepted: false, version: '2026-12-23' } }) }));
  await openApp(page);
  await page.getByRole('dialog', { name: 'Sebelum mulai' }).getByRole('button', { name: 'Hapus akun' }).click();
  const confirm = page.getByRole('dialog').filter({ hasText: 'HAPUS AKUN SAYA' });
  await expect(confirm).toBeVisible();
  const submit = confirm.getByRole('button', { name: 'Hapus permanen' });
  await expect(submit).toBeDisabled();
});

test('halaman habit lolos audit aksesibilitas', async ({ page, api }) => {
  test.setTimeout(300000);
  await openApp(page);
  await page.getByRole('button', { name: 'Habit', exact: true }).first().click();
  await scan(page, 'habit kosong');
  await page.getByRole('button', { name: 'Habit baru' }).first().click();
  await page.getByLabel('Nama habit').fill('Upload konten');
  await page.getByLabel('Per sesi').fill('5');
  await page.getByLabel('Satuan').fill('konten');
  await page.getByLabel(/Target total/).fill('100');
  await scan(page, 'form habit');
  await page.getByRole('button', { name: 'Buat habit' }).click();
  await page.getByRole('heading', { name: 'Upload konten' }).waitFor();
  await page.getByRole('button', { name: /Catat sesi hari ini/ }).click();
  await scan(page, 'detail habit');
  api.aiReplies.habit_insight = { score: 45, scoreReason: 'Sisa jadwal pas-pasan.', headline: 'Perlu cadangan', progressReading: 'Baru 1 sesi.', pattern: 'Belum ada pola.', strategy: [{ title: 'Stok konten', detail: 'Rekam 3 konten di hari Minggu.' }], adjustment: { needed: true, reason: 'Tambah cadangan.', amount: 6, weekdays: [] }, todayAction: 'Upload satu konten.', encouragement: 'Lanjut.' };
  await page.getByRole('button', { name: /Evaluasi habit ini/ }).click();
  await page.getByText('Perlu cadangan').waitFor();
  await scan(page, 'insight habit');
  await page.getByRole('button', { name: 'Semua habit' }).click();
  await page.getByRole('heading', { name: 'Habit', exact: true }).waitFor();
  await scan(page, 'daftar habit');
});
