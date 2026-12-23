import { test, expect, openApp } from './fixtures';

test('membuat vision board lewat wizard', async ({ page, api: _api }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Vision board' }).first().click();
  await expect(page.getByText('Mulai dari area hidupmu')).toBeVisible({ timeout: 30000 });
  await page.getByRole('button', { name: /Karier/ }).first().click();
  await page.getByRole('button', { name: /Lanjut/ }).click();
  const goalInput = page.getByPlaceholder(/Contoh:/).first();
  await goalInput.fill('Naik jabatan jadi team lead');
  await goalInput.press('Enter');
  await expect(page.getByText('Naik jabatan jadi team lead').first()).toBeVisible();
  for (let i = 0; i < 5; i += 1) await page.getByRole('button', { name: /Lanjut/ }).click();
  await expect(page.getByRole('heading', { name: 'Papanmu siap!' })).toBeVisible();
  await page.getByRole('button', { name: /Buka Papanku/ }).click();
  await expect(page.getByText('Naik jabatan jadi team lead').first()).toBeVisible();
  await page.getByRole('button', { name: 'Vision', exact: true }).first().click();
  await expect(page.getByText(/Vision/).first()).toBeVisible();
});
