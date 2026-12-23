import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const icon = readFileSync('public/icons/icon.svg', 'utf8');
const badge = readFileSync('public/icons/badge.svg', 'utf8');
const maskable = icon.replace('translate(76 76) scale(12.857)', 'translate(128 128) scale(9.143)');

const jobs = [
  { svg: icon, size: 192, out: 'public/icons/icon-192.png', radius: 0 },
  { svg: icon, size: 512, out: 'public/icons/icon-512.png', radius: 0 },
  { svg: maskable, size: 512, out: 'public/icons/icon-maskable-512.png', radius: 0 },
  { svg: icon, size: 180, out: 'public/icons/apple-touch-icon.png', radius: 0 },
  { svg: badge, size: 96, out: 'public/icons/badge-96.png', transparent: true }
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const job of jobs) {
  await page.setViewportSize({ width: job.size, height: job.size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${job.svg.replace('<svg ', `<svg width="${job.size}" height="${job.size}" `)}</body></html>`);
  await page.screenshot({ path: job.out, omitBackground: Boolean(job.transparent), clip: { x: 0, y: 0, width: job.size, height: job.size } });
  console.log('icon', job.out);
}
await browser.close();
