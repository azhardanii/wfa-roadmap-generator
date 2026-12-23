import { test, expect, createRoadmap } from './fixtures';

test('membuat roadmap dari form', async ({ page, api }) => {
  await createRoadmap(page);
  const call = api.calls.find((c) => c.path === '/api/ai/roadmap');
  expect(call.body.input).toMatchObject({ goal: 'Lari 10K', finishLine: 'Selesai lari 10K di bawah 70 menit' });
  expect(call.body.prompt).toBeUndefined();
  await expect(page.getByText('Jalan cepat 30 menit').first()).toBeVisible();
});

test('mencentang tugas', async ({ page, api: _api }) => {
  await createRoadmap(page);
  const first = page.getByRole('button', { name: 'Tandai selesai' }).first();
  await first.click();
  await expect(page.getByRole('button', { name: 'Tandai belum selesai' }).first()).toBeVisible();
});

test('mengubah durasi tugas', async ({ page, api: _api }) => {
  await createRoadmap(page);
  const chip = page.getByTitle('Ubah durasi tugas').first();
  const before = await chip.innerText();
  await chip.click();
  await page.getByRole('button', { name: 'Tambah satu hari' }).click();
  await page.getByRole('button', { name: 'Simpan', exact: true }).click();
  await expect(page.getByTitle('Ubah durasi tugas').first()).not.toHaveText(before);
});

test('membuka kalender', async ({ page, api: _api }) => {
  await createRoadmap(page);
  await page.getByRole('button', { name: 'Kalender' }).first().click();
  await expect(page.getByText(/Jalan cepat 30 menit/).first()).toBeVisible();
});

test('meminta insight fase', async ({ page, api }) => {
  await createRoadmap(page);
  for (let i = 0; i < 3; i += 1) await page.getByRole('button', { name: 'Tandai selesai' }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('radiogroup', { name: 'Pilih perasaan' }).getByRole('radio').or(dialog.getByRole('radiogroup', { name: 'Pilih perasaan' }).getByRole('button')).first().click();
  await dialog.getByRole('button', { name: /Minta insight/i }).click();
  await expect(page.getByText('Fase pertama selesai dengan ritme bagus').first()).toBeVisible();
  const call = api.calls.find((c) => c.path === '/api/ai/phase_insight');
  expect(call.body.input.stepId).toBeTruthy();
});
