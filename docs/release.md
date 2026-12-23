# Rilis Ara

## Alur branch

1. Kerjakan perubahan di branch fitur, buka pull request ke `staging`.
2. GitHub Actions (`.github/workflows/ci.yml`) menjalankan lint, unit test, build, batas ukuran bundle, `npm audit`, lalu E2E di Chromium, Firefox, WebKit, Chrome Android, dan Safari iOS.
3. Merge ke `staging`. Cloudflare membuat preview URL untuk dicoba.
4. Kalau aman, buka pull request `staging` ke `main`. CI menolak pull request ke `main` dari branch selain `staging`.
5. Merge ke `main` langsung deploy ke produksi.

## Sekali setup (dilakukan pemilik akun)

### GitHub

1. Buat branch `staging` dari `main`.
2. Settings > Branches > Add rule untuk `main`:
   - Require a pull request before merging.
   - Require status checks to pass: `check`, `e2e`, `main-from-staging`.
   - Do not allow bypassing the above settings.
3. Tambah rule yang sama untuk `staging` (tanpa `main-from-staging`).
4. Settings > Code security: aktifkan Dependabot alerts dan security updates. Konfigurasi versi ada di `.github/dependabot.yml` dan menargetkan `staging`.

### Cloudflare Workers Builds

1. Workers > Ara > Settings > Builds:
   - Production branch: `main`, deploy command `npx wrangler deploy`.
   - Aktifkan **non-production branch builds**, deploy command `npx wrangler versions upload`. Setiap push ke `staging` menghasilkan preview URL.
2. Settings > Domains & Routes: aktifkan **Preview URLs**.
3. Catatan: preview URL memakai secret dan database yang sama dengan produksi. Jangan uji hapus akun atau pembayaran sungguhan di preview. Untuk staging terpisah penuh, buat project Supabase kedua dan Worker kedua.

### Secret (Settings > Variables and Secrets, tipe Secret)

| Nama | Isi |
|---|---|
| `SENTRY_DSN_BROWSER` | DSN project Sentry untuk frontend |
| `SENTRY_DSN_SERVER` | DSN project Sentry untuk Worker |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Pasangan kunci web push. Buat dengan `npx web-push generate-vapid-keys` |
| `VAPID_SUBJECT` | `mailto:lab@sekolahwfa.com` |
| `GEMINI_PRICES` | Harga USD per 1 juta token, contoh `{"gemini-3.8-flash":{"input":0.3,"output":2.5},"*":{"input":0.3,"output":2.5}}` |
| `USD_IDR` | Kurs untuk dashboard biaya, contoh `16300` |
| `ARA_ENV` | `production` (atau `staging` untuk Worker staging) |

Untuk source map Sentry saat build, isi variabel build `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`. Tanpa ketiganya build tetap jalan tanpa unggah source map.

Secret lokal untuk `wrangler dev` disimpan di `.dev.vars` (sudah di `.gitignore`), bukan di `wrangler.toml`.

### Pengingat harian

`wrangler.toml` punya cron tiap jam (`[triggers] crons = ["0 * * * *"]`). Worker mengirim notifikasi ke pengguna yang jam pengingatnya sama dengan jam WIB saat itu. Tanpa `VAPID_*`, cron berhenti tanpa mengirim apa pun.

Email cadangan belum ada: butuh penyedia email (misalnya Resend atau Brevo) dan domain pengirim yang terverifikasi.

## Sebelum merge ke main

```sh
npm run check
npm run e2e
```

Kalau ada migrasi baru di `supabase/migrations`, jalankan `npm run db:migrate` setelah review, sebelum deploy kode yang memakainya.
