# Rencana insiden Ara

Satu halaman. Baca dari atas ke bawah saat ada gangguan.

## 1. Kenali tanda

| Tanda | Dari mana |
|---|---|
| Laporan lewat tombol **Lapor kendala** | WhatsApp 0851-5799-1798 (pesan sudah berisi akun, halaman, perangkat, versi) |
| Email ke lab@sekolahwfa.com | Kotak masuk dukungan |
| Lonjakan error | Sentry (frontend dan Worker), kalau `SENTRY_DSN_*` sudah diisi |
| Situs atau `/api/health` mati | Uptime monitor (lihat bagian 6) |
| Biaya AI melonjak | Admin, tab **Operasional**, bagian Biaya AI |

## 2. Siapa dihubungi

| Peran | Siapa | Kontak |
|---|---|---|
| Penanggung jawab teknis | [ISI NAMA] | [ISI NOMOR] |
| Cadangan | [ISI NAMA] | [ISI NOMOR] |
| Komunikasi ke pengguna | [ISI NAMA] | WhatsApp dukungan di atas |

## 3. Langkah pertama (5 menit pertama)

1. Cek `https://<domain>/api/health`. `ok: false` atau `db: error` berarti database bermasalah.
2. Buka Sentry. Lihat error terbaru dan rilis (versi) mana yang terdampak.
3. Tentukan tingkat:
   - **Berat**: login gagal, data hilang atau bocor, pembayaran salah. Lanjut ke bagian 4 dan 5 sekarang.
   - **Sedang**: satu fitur rusak (misalnya AI gagal terus). Matikan fiturnya, umumkan.
   - **Ringan**: tampilan aneh, ada jalan lain. Catat, perbaiki di rilis berikut.

## 4. Mematikan AI sementara

Dipakai saat Gemini error massal, biaya melonjak, atau ada penyalahgunaan.

1. Masuk sebagai admin, buka **Admin > Operasional**.
2. Isi **Pesan untuk pengguna**, misalnya: "Kami sedang memperbaiki gangguan AI. Coba lagi sekitar jam 15.00."
3. Tekan **Hentikan bantuan AI**. Berlaku paling lama 30 detik.
4. Permintaan AI ditolak sebelum Energy dipotong. Fitur lain tetap jalan.
5. Setelah pulih, tekan **Nyalakan lagi**.

Kalau halaman admin tidak bisa dibuka, ubah langsung di Supabase SQL editor:

```sql
insert into public.app_settings (key, value, updated_by)
values ('ai_pause', '{"paused": true, "message": "Bantuan AI sedang dihentikan sementara."}', 'sql')
on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by;
```

Untuk menyalakan lagi, ulangi dengan `"paused": false`.

## 5. Memberi tahu pengguna

1. **Banner di aplikasi**: Admin > Operasional > Pengumuman. Pilih nada **Peringatan** untuk gangguan. Kosongkan setelah selesai.
2. **Kebocoran data pribadi**: wajib memberi tahu pengguna terdampak paling lambat 3 x 24 jam sejak diketahui (UU 27/2022 Pasal 46). Isi pemberitahuan: data apa yang terungkap, kapan dan bagaimana, dan apa yang sudah dan akan dilakukan. Kirim lewat email ke pengguna terdampak dan tampilkan banner.
3. Jawab laporan WhatsApp dengan pesan yang sama supaya informasinya konsisten.

## 6. Pemantauan rutin

- Uptime monitor (misalnya UptimeRobot atau Better Stack, paket gratis) dengan dua cek tiap 5 menit:
  - `https://<domain>/` harus 200.
  - `https://<domain>/api/health` harus 200 dan berisi `"ok":true`.
- `/api/gemini` dan `/api/ai/*` butuh login, jadi tidak dicek langsung. Pantau lewat Sentry dan kolom gagal di Biaya AI.

## 7. Rollback

1. Cloudflare dashboard > Workers > Ara > **Deployments**.
2. Pilih versi terakhir yang sehat, tekan **Rollback**.
3. Kalau masalah ada di database (migrasi), jangan hapus data. Hubungi penanggung jawab teknis dan pulihkan dari backup Supabase (Point in Time Recovery kalau aktif).

## 8. Setelah selesai

Tulis catatan singkat dalam 2 hari: apa yang terjadi, dampak (berapa pengguna, berapa lama), penyebab, perbaikan, dan pencegahan. Simpan di `docs/insiden/YYYY-MM-DD.md`.
