# Ara — AI Roadmap Generator

> **Ubah Ide & Ambisi Jadi Langkah Nyata dalam Hitungan Detik.**  
> Terinspirasi dari estetika modern *emerald-pine & crystal pearl*, dibangun tanpa *AI slop*, mobile-first, dan sepenuhnya siap ekspor 16:9.

---

## ✨ Fitur Utama

- 🎯 **Dua Input Sederhana**: Cukup masukkan *Apa yang ingin dicapai* dan *Seperti apa garis finish-nya*.
- ⚡ **Generasi AI Cepat & Andal**: Menggunakan Gemini REST API dengan rantai fallback multi-model (`gemini-2.5-flash` → `gemini-2.0-flash` → `gemini-1.5-flash`).
- 🔮 **Desain Premium Tanpa Slop**: Mengadopsi prinsip `Leonxlnx/taste-skill` dengan palet *deep pine emerald*, *glassmorphism crystal sphere*, dan tipografi rapi.
- ✏️ **Edit Penuh Inline**: Semua teks (judul, ringkasan, langkah, durasi, deskripsi, dan checklist aksi) dapat diedit langsung di tempat.
- 🔄 **Aksi AI per Langkah (P1)**: Pecah langkah lebih detail, sederhanakan, atau tambahkan tugas checklist secara kontekstual.
- 📊 **Pelacakan Progres & Perayaan**: Progres terhitung otomatis dari checklist. Kartu langkah otomatis berubah status saat 100% tuntas lengkap dengan efek konfeti!
- 📸 **Ekspor Gambar 16:9 HD (P0)**: Render resolusi tinggi 1600×900 (skala 2x 3200×1800) dengan font auto-fit dan bullet dots rapi untuk dibagikan di media sosial atau presentasi.
- 💾 **Auto-save & Riwayat**: Tersimpan otomatis di `localStorage` peramban Anda; kelola beberapa roadmap, buat salinan (duplikasi), dan ekspor cadangan JSON.
- 🔒 **Privasi 100% Client-Side**: API key dan data Anda tersimpan lokal di browser, tidak dikirim ke server pihak ketiga mana pun selain Google Gemini API.

---

## 🛠️ Tech Stack (Context7 & Modern Web Standard)

- **Framework**: React 18 + Vite
- **Styling**: Tailwind CSS (custom pine/moss palette & animations)
- **Icons**: Lucide React
- **Ekspor Gambar**: html2canvas
- **Mikro-Interaksi**: canvas-confetti, CSS transitions
- **AI Engine**: Google Gemini REST API dengan JSON structured output

---

## 🚀 Cara Menjalankan

### Menjalankan Server Development:
```bash
npm run dev
```
Akses di browser: `http://localhost:5173`

### Membangun Versi Produksi:
```bash
npm run build
npm run preview
```
Output tersimpan di folder `dist/`.

---

## 🔑 Pengaturan API Key

1. Buka aplikasi di peramban.
2. Klik tombol **API Key** di sudut kanan atas.
3. Masukkan Google Gemini API Key Anda (dapat dibuat gratis di [Google AI Studio](https://aistudio.google.com/app/apikey)).
4. Klik **Tes Koneksi API** untuk memverifikasi.
5. Anda juga dapat mengatur urutan model cadangan (fallback chain) sesuai kebutuhan.


## Login, kredit, dan pembayaran

Ara gratis selamanya. Login hanya dengan Google (Supabase Auth). Aksi AI (generate roadmap, insight) memakai kredit:

- Akun baru dapat kredit sambutan sekali.
- Tiap bulan saldo diisi gratis sampai jumlah tertentu kalau sedang di bawahnya.
- Kredit tambahan dibeli langsung di dalam app (QRIS, virtual account, e-wallet) lewat Lynk.id API, tanpa isi form. Email akun Google dipakai otomatis.

Angka kredit dan biaya per aksi ada di `server/plans.js`.

## Role, admin, dan pengaturan akun

- Tiap akun punya role `member` (default) atau `admin`. Admin awal diisi lewat migrasi `005_ara_roles_profile.sql`; admin lain bisa dijadikan admin dari halaman admin.
- Halaman admin (`/admin`, menu akun > Halaman admin) hanya terbuka untuk admin: tambah pengguna lewat email, ubah role, tambah atau kurangi Energy dengan catatan (tercatat di riwayat Energy pengguna), dan hapus pengguna beserta semua datanya.
- Halaman pengaturan (`/pengaturan`, menu akun > Pengaturan akun): deskripsi diri yang dipakai AI sebagai konteks (maks. 1.500 karakter), riwayat Energy, dan hapus akun sendiri (wajib mengetik `HAPUS AKUN SAYA`).
- Email akun yang dihapus dicatat di `deleted_accounts`, jadi masuk lagi dengan email yang sama tidak mendapat bonus akun baru lagi.
- Pengguna baru mulai kosong, tanpa roadmap contoh.

## Afiliasi

- Pengguna daftar di `/afiliasi` (menu akun > Afiliasi) dengan kode pilihannya. Admin menyetujui di halaman admin, tab Afiliasi.
- Link afiliasi: `https://<domain>/?aff=KODE`. Kodenya disimpan di browser lalu diikat ke akun saat orang itu masuk, sekali saja, dan hanya kalau akun itu belum pernah isi ulang Energy. Afiliator tidak bisa memakai link sendiri.
- Komisi dihitung dari nominal paket (tanpa biaya Lynk.id), setiap kali orang yang diajak isi ulang. Seseorang dihitung sebagai "orang yang diajak" sekali, pada isi ulang pertamanya.
- Tingkat default: 10%, 15% mulai 50 orang, 20% mulai 100, 25% mulai 200. Default dan minimal penarikan diubah di tab Afiliasi; komisi tiap afiliator bisa diatur sendiri. Perubahan berlaku untuk isi ulang berikutnya.
- Penarikan: afiliator mengisi rekening atau e-wallet lalu mengajukan jumlah. Admin melihat permintaan di tab Afiliasi (ada angka merah di avatar dan menu akun), mentransfer manual, lalu menandai "Sudah ditransfer" atau menolak dengan alasan.
- Notifikasi Telegram (opsional): isi `TELEGRAM_BOT_TOKEN` dan `TELEGRAM_CHAT_ID` di variabel Worker. Buat bot lewat @BotFather, kirim pesan ke bot itu (atau masukkan ke grup admin), lalu ambil `chat.id` dari `https://api.telegram.org/bot<token>/getUpdates`.

## Voucher Energy

- Admin membuat voucher di halaman admin, tab Voucher: kode, Energy per klaim, batas jumlah pemakai (opsional), dan tanggal berakhir (opsional, sampai 23.59 WIB).
- Pengguna memakai kode di `/pengaturan`. Satu email hanya bisa memakai voucher yang sama sekali, termasuk setelah hapus akun lalu daftar lagi.
- Voucher yang sudah dipakai tidak bisa dihapus, cukup dinonaktifkan.

## Data di cloud

Semua roadmap, vision board, folder, foto, log aktivitas, cache insight, dan sebagian pengaturan tersimpan di Supabase per akun. Perubahan langsung tampil (disimpan dulu di browser), lalu dikirim ke cloud di belakang layar dan diulang sampai berhasil, termasuk setelah refresh atau offline. Perubahan dari perangkat lain masuk lewat Supabase Realtime. Data lama di browser ikut terunggah otomatis saat pertama kali login.

### Setup sekali jalan

1. Isi `.env` (lihat `.env.example`).
2. Buat tabel: `npm run db:migrate` (pakai `DIRECT_URL`), atau tempel isi `supabase/migrations/*.sql` berurutan ke SQL Editor Supabase.
3. Google Cloud Console > Credentials > OAuth client (Web application):
   - Authorized JavaScript origins: domain produksi (mis. `https://ara.example.com`) dan `http://localhost:5173`.
   - Authorized redirect URIs: `https://<project-ref>.supabase.co/auth/v1/callback`.
4. Supabase > Authentication > Sign In / Providers > Google: aktifkan, isi Client ID dan Client Secret.
5. Supabase > Authentication > URL Configuration: Site URL = domain produksi; Redirect URLs = domain produksi dan `http://localhost:5173`.
6. Lynk.id: buat produk digital "bayar sesukamu" (harga minimum <= Rp10.000, nomor HP tidak wajib), aktifkan checkout API, isi `block_id`-nya ke `LYNK_CREDIT_BLOCK_ID`. Settings > Integrations > Webhook: URL `https://<domain>/api/webhooks/lynk`, simpan, salin Merchant Key ke `LYNK_MERCHANT_KEY`.
7. Cloudflare (Workers & Pages > project > Settings):
   - Variables and Secrets (runtime): `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` (secret), `SUPABASE_JWKS_URL`, `LYNK_API_KEY` (secret), `LYNK_CREDIT_BLOCK_ID`, `LYNK_MERCHANT_KEY` (secret), `LYNK_CREDIT_PACKS` (opsional), `TELEGRAM_BOT_TOKEN` (secret, opsional), `TELEGRAM_CHAT_ID` (opsional), plus kunci Gemini.
   - Sinkron Google Calendar (opsional): `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (secret), `GCAL_TOKEN_KEY` (secret, string acak minimal 32 karakter untuk mengenkripsi token Google). `GCAL_CRON_BUDGET` (opsional, bawaan 25; naikkan kalau memakai paket Workers berbayar) membatasi panggilan keluar cron per jam.
8. Google Calendar (opsional), di project Google Cloud yang sama:
   - APIs & Services > Library: aktifkan **Google Calendar API**.
   - OAuth client yang sama: tambah Authorized redirect URIs `https://<domain>/api/gcal/callback` dan `http://localhost:5173/api/gcal/callback`.
   - OAuth consent screen > Data access: tambah scope `https://www.googleapis.com/auth/calendar.app.created`. Scope ini sensitive, jadi ajukan verifikasi app supaya bisa dipakai lebih dari 100 user tanpa layar peringatan.
   - Jalankan migration `010_ara_gcal.sql`.

### Beli kredit di dalam app

Paket dan harga ada di `server/plans.js` (`CREDIT_PRICING`): harga bawaan 100 kredit Rp25.000, 500 kredit Rp99.900, 1.000 kredit Rp178.900, atau jumlah sendiri minimal 10 (Rp250 per kredit). Admin bisa mengubahnya di Admin > Operasional > Harga Energy (disimpan di `app_settings` key `pricing`). Server membuat order lewat `POST /v1/checkouts` ke satu produk "bayar sesukamu" dengan `bid_price` = harga paket, lalu app menampilkan QRIS / nomor VA / tombol e-wallet. Kredit ditambahkan sekali per order, dari webhook `payment.received` (signature v2) atau dari cek status order saat app menunggu atau dibuka lagi.

Kalau produk kredit Ara (judulnya memuat "Credit"/"Kredit" dan "Ara") dibeli langsung di halaman Lynk.id, kreditnya mengikuti nominal: harga paket persis dapat kredit paketnya, selain itu nominal dibagi harga per kredit. `LYNK_CREDIT_PACKS` (opsional) hanya untuk produk lain yang dibeli langsung di halaman Lynk.id: mencocokkan judul produk, contoh `[{"match":"Paket Hemat","credits":150}]`.
