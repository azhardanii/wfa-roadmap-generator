import { test, expect, openApp } from './fixtures';

test.setTimeout(150000);

const habitRoadmap = {
  title: 'Roadmap Kreator',
  summary: 'Bangun kebiasaan upload konten.',
  finishLine: 'Punya 100 konten',
  steps: [
    {
      title: 'Bangun ritme',
      description: 'Upload rutin.',
      durationDays: 15,
      tasks: [
        { text: 'Upload 5 konten tiap hari', habit: true },
        { text: 'Buat akun kreator', habit: false }
      ]
    },
    { title: 'Evaluasi', description: 'Lihat data.', durationDays: 15, tasks: [{ text: 'Baca analitik', habit: false }] }
  ]
};

const habitReply = { title: 'Upload konten', why: 'Supaya audiens tumbuh.', tip: 'Siapkan stok konten di akhir pekan.', schedule: { kind: 'daily' }, amount: 5, unit: 'konten', goalTotal: null };

async function makeRoadmap(page, { auto = false } = {}) {
  await openApp(page);
  await page.getByRole('button', { name: 'Roadmap baru' }).first().click();
  await page.locator('#goal-input').fill('Jadi kreator');
  await page.locator('#finish-input').fill('Punya 100 konten');
  if (auto) await page.getByRole('switch', { name: /Buat habit otomatis/ }).click();
  await page.getByRole('button', { name: /Buat Rencana/ }).click();
  await expect(page.getByRole('heading', { name: 'Roadmap Kreator' }).first()).toBeVisible({ timeout: 30000 });
}

test('task habit: buat habit, ketuk sampai mekar, muncul di tab Habit dan kalender', async ({ page, api }) => {
  api.aiReplies.roadmap = habitRoadmap;
  api.aiReplies.habit_from_task = habitReply;
  await makeRoadmap(page);
  const toggle = page.getByRole('switch', { name: /Habit · disarankan AI/ });
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: /Buat habit/ }).first().click();
  await expect(page.getByRole('button', { name: 'Buka habit Upload konten' }).first()).toBeVisible({ timeout: 30000 });
  expect(api.calls.filter((c) => c.path === '/api/ai/habit_from_task')).toHaveLength(1);
  await page.getByRole('button', { name: /Catat sesi hari ini untuk Upload konten/ }).first().click();
  await expect(page.getByRole('button', { name: /Batalkan catatan hari ini untuk Upload konten/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Upload konten: sesi hari ini sudah dicatat/ }).first()).toBeDisabled();

  await page.getByRole('button', { name: 'Habit', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Habit', exact: true })).toBeVisible();
  await expect(page.getByText(/hari ini 1\/1 tuntas/)).toBeVisible();
  await page.getByRole('button', { name: 'Kalender', exact: true }).first().click();
  await expect(page.getByLabel('1 dari 1 habit tuntas').first()).toBeVisible();
});

test('habit otomatis dari form roadmap memanggil AI per task habit', async ({ page, api }) => {
  api.aiReplies.roadmap = habitRoadmap;
  api.aiReplies.habit_from_task = habitReply;
  await makeRoadmap(page, { auto: true });
  await expect(page.getByRole('button', { name: 'Buka habit Upload konten' }).first()).toBeVisible({ timeout: 30000 });
  expect(api.calls.filter((c) => c.path === '/api/ai/habit_from_task')).toHaveLength(1);
  await expect(page.getByRole('switch', { name: /^Habit$/ }).first()).toHaveAttribute('aria-checked', 'true');
});

test('habit dengan target total: satu tap per jadwal mengakumulasi progres bunga', async ({ page, api: _api }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Habit', exact: true }).first().click();
  await page.getByRole('button', { name: 'Habit baru' }).first().click();
  await page.getByLabel('Nama habit').fill('Lari');
  await page.getByLabel('Per sesi').fill('10');
  await page.getByLabel('Satuan').fill('km');
  await page.getByLabel(/Target total/).fill('202,7');
  await expect(page.getByText(/butuh 21 sesi/)).toBeVisible();
  await page.getByRole('button', { name: 'Buat habit' }).click();
  await expect(page.getByRole('heading', { name: 'Lari' })).toBeVisible();
  await expect(page.getByText('0/202,7 km').first()).toBeVisible();
  await page.getByRole('button', { name: /Catat sesi hari ini untuk Lari/ }).click();
  await expect(page.getByText('10/202,7 km').first()).toBeVisible();
  await expect(page.getByText(/Butuh 21 sesi, tinggal 20/)).toBeVisible();
});

test('habit manual bisa dibuat dan diedit jadwalnya', async ({ page, api: _api }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Habit', exact: true }).first().click();
  await page.getByRole('button', { name: 'Habit baru' }).first().click();
  await page.getByLabel('Nama habit').fill('Baca buku');
  await page.getByRole('button', { name: 'Hari tertentu tiap minggu' }).click();
  await page.getByRole('button', { name: 'Sen', exact: true }).click();
  await page.getByRole('button', { name: 'Kam', exact: true }).click();
  await page.getByRole('button', { name: 'Buat habit' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Isi target total dulu' })).toBeVisible();
  await page.getByLabel('Target total').fill('20');
  await expect(page.getByLabel('Per sesi')).not.toHaveValue('1');
  await page.getByRole('button', { name: 'Buat habit' }).click();
  await expect(page.getByRole('heading', { name: 'Baca buku' })).toBeVisible();
  await expect(page.getByText(/Sen, Kam/).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Bunga habit ini' })).toBeVisible();
});

test('cek realistis vision: hasil di-scroll, ada notifikasi, skor x/100 dengan label', async ({ page, api }) => {
  api.aiReplies.vision_insight = { overallScore: 62, scoreReason: 'Goal karier jelas, tapi targetnya belum terukur.', verdict: 'Cukup realistis.', perGoal: [] };
  await openApp(page);
  await page.getByRole('button', { name: 'Vision board' }).first().click();
  await expect(page.getByText('Mulai dari area hidupmu')).toBeVisible({ timeout: 30000 });
  await page.getByRole('button', { name: /Karier/ }).first().click();
  await page.getByRole('button', { name: /Lanjut/ }).click();
  const goalInput = page.getByPlaceholder(/Contoh:/).first();
  await goalInput.fill('Naik jabatan jadi team lead');
  await goalInput.press('Enter');
  for (let i = 0; i < 5; i += 1) await page.getByRole('button', { name: /Lanjut/ }).click();
  await page.getByRole('button', { name: /Buka Papanku/ }).click();
  await page.getByRole('button', { name: /^Cek Realistis/ }).first().click();
  await expect(page.getByText('Cek Realistis selesai')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('62/100 · Cukup realistis').first()).toBeVisible();
  await expect(page.locator('[id^="insight-vins"]').first()).toBeInViewport();
  await expect(page.getByText('Goal karier jelas, tapi targetnya belum terukur.')).toBeVisible();
  await page.getByRole('button', { name: 'Cara membaca skor' }).click();
  await expect(page.getByText('← kamu di sini')).toBeVisible();
});

test('vision: pakai versi lebih tajam minta konfirmasi, lalu bisa dibatalkan', async ({ page, api }) => {
  api.aiReplies.vision_insight = { overallScore: 62, verdict: 'Cukup realistis.', perGoal: [{ goal: 'Naik jabatan jadi team lead', realism: 'menantang', reason: 'Belum ada tenggat.', smarterVersion: 'Jadi team lead sebelum Desember 2027' }] };
  await openApp(page);
  await page.getByRole('button', { name: 'Vision board' }).first().click();
  await expect(page.getByText('Mulai dari area hidupmu')).toBeVisible({ timeout: 30000 });
  await page.getByRole('button', { name: /Karier/ }).first().click();
  await page.getByRole('button', { name: /Lanjut/ }).click();
  const goalInput = page.getByPlaceholder(/Contoh:/).first();
  await goalInput.fill('Naik jabatan jadi team lead');
  await goalInput.press('Enter');
  for (let i = 0; i < 5; i += 1) await page.getByRole('button', { name: /Lanjut/ }).click();
  await page.getByRole('button', { name: /Buka Papanku/ }).click();
  await page.getByRole('button', { name: /^Cek Realistis/ }).first().click();
  await expect(page.getByText('Cek Realistis selesai')).toBeVisible({ timeout: 15000 });

  await page.getByRole('button', { name: 'Pakai versi lebih tajam untuk Naik jabatan jadi team lead' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ganti goal dengan saran AI?' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Naik jabatan jadi team lead')).toBeVisible();
  await expect(dialog.getByText('Jadi team lead sebelum Desember 2027')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Goal diganti dengan saran AI')).toHaveCount(0);

  await page.getByRole('button', { name: 'Pakai versi lebih tajam untuk Naik jabatan jadi team lead' }).click();
  await dialog.getByRole('button', { name: 'Ganti goal' }).click();
  await expect(page.getByText('Goal diganti dengan saran AI')).toBeVisible();
  await expect(page.getByText('Dipakai', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Batalkan' }).click();
  await expect(page.getByText('Goal dikembalikan')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pakai versi lebih tajam untuk Naik jabatan jadi team lead' })).toBeVisible();
});

test('vision: habit saja membuat habit dan menautkannya ke impian', async ({ page, api }) => {
  api.aiReplies.habits_from_goal = { habits: [habitReply, { ...habitReply, title: 'Riset ide', target: 1, unit: 'ide' }] };
  await openApp(page);
  await page.getByRole('button', { name: 'Vision board' }).first().click();
  await expect(page.getByText('Mulai dari area hidupmu')).toBeVisible({ timeout: 30000 });
  await page.getByRole('button', { name: /Karier/ }).first().click();
  await page.getByRole('button', { name: /Lanjut/ }).click();
  const goalInput = page.getByPlaceholder(/Contoh:/).first();
  await goalInput.fill('Konsisten upload konten');
  await goalInput.press('Enter');
  for (let i = 0; i < 5; i += 1) await page.getByRole('button', { name: /Lanjut/ }).click();
  await page.getByRole('button', { name: /Buka Papanku/ }).click();
  await page.getByRole('button', { name: /Generate Roadmap/ }).click();
  await page.getByRole('button', { name: /Mulai isi form/ }).click();
  await page.getByRole('button', { name: 'Habit saja' }).click();
  await page.getByRole('button', { name: /Buat habit/ }).click();
  await expect(page.getByText(/2 habit: Upload konten, Riset ide/)).toBeVisible({ timeout: 20000 });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Habit', exact: true }).first().click();
  await expect(page.getByText('dari vision').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Riset ide' }).first()).toBeVisible();
});

test('edit jadwal 4x seminggu ke setiap hari menghitung ulang per sesi, judul ikut, lalu insight habit', async ({ page, api }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Habit', exact: true }).first().click();
  await page.getByRole('button', { name: 'Habit baru' }).first().click();
  await page.getByLabel('Nama habit').fill('Lari 10 km 4x seminggu');
  await page.getByLabel('Per sesi').fill('10');
  await page.getByLabel('Satuan').fill('km');
  await page.getByLabel(/Target total/).fill('202,7');
  await page.getByRole('button', { name: 'Hari tertentu tiap minggu' }).click();
  for (const d of ['Sen', 'Rab', 'Jum', 'Sab']) await page.getByRole('button', { name: d, exact: true }).click();
  await page.getByRole('button', { name: 'Buat habit' }).click();
  await expect(page.getByRole('heading', { name: 'Lari 10 km 4x seminggu' })).toBeVisible();

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Setiap hari', exact: true }).click();
  await expect(page.getByLabel('Per sesi')).toHaveValue('6,8');
  await expect(page.getByLabel('Nama habit')).toHaveValue('Lari 6,8 km setiap hari');
  await expect(page.getByText(/ikut disesuaikan/)).toBeVisible();
  await page.getByRole('button', { name: 'Simpan habit' }).click();
  await expect(page.getByRole('heading', { name: 'Lari 6,8 km setiap hari' })).toBeVisible();
  await expect(page.getByText(/Setiap hari · 6,8 km\/sesi/).first()).toBeVisible();
  await expect(page.getByText(/Butuh 30 sesi/)).toBeVisible();

  api.aiReplies.habit_insight = {
    score: 72,
    scoreReason: 'Baru mulai, rencana cukup.',
    headline: 'Ritme harian masih aman',
    progressReading: 'Belum ada sesi tercatat.',
    pattern: 'Belum ada pola.',
    strategy: [{ title: 'Lari pagi', detail: 'Siapkan sepatu malam sebelumnya.' }],
    adjustment: { needed: true, reason: 'Beri cadangan untuk hari bolong.', amount: 8, weekdays: [] },
    todayAction: 'Lari 6,8 km sebelum jam 7.',
    encouragement: 'Pelan asal rutin.'
  };
  await page.getByRole('button', { name: /Evaluasi habit ini/ }).click();
  await expect(page.getByRole('button', { name: /Skor 72\/100 · Cukup terjaga/ })).toBeVisible();
  await expect(page.getByText('Ritme harian masih aman')).toBeVisible();
  expect(api.calls.some((c) => c.path === '/api/ai/habit_insight')).toBe(true);
  await page.getByRole('button', { name: 'Pakai saran ini' }).click();
  await expect(page.getByText('Saran ini sudah dipakai.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Lari 8 km setiap hari' })).toBeVisible();
});
