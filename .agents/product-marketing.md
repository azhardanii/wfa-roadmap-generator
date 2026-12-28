# Product Marketing Context

**Document version:** v2
**Last updated:** 2026-12-22

> Disusun dari kode, copy aplikasi, dan jawaban pemilik produk (22 Des 2026). Aplikasi belum rilis penuh: belum ada testimoni, angka pengguna, atau hasil uji. Bagian bertanda **[ISI]** diisi setelah ada data nyata.
> Analisa lengkap dan versi terbaru: https://claude.ai/artifact/8c9MDULBGpvBxw6yroZwEn

## Product Overview
**One-liner:** Ara mengubah impian dan resolusi jadi roadmap langkah demi langkah dan tugas harian, dibantu AI.
**What it does:** Pengguna menulis tujuan (atau menyusun vision board tahunan per area hidup), lalu AI memecahnya jadi fase, tugas, dan jadwal sesuai jangka waktu yang dipilih. Progres dicentang harian, kalender menunjukkan tugas hari ini, dan AI memberi insight per fase serta evaluasi semua roadmap dalam satu vision.
**Product category:** Perencana tujuan / goal planner dengan AI (dicari orang sebagai "cara mencapai resolusi", "planner tahunan", "vision board", "roadmap belajar"). [DUGAAN]
**Product type:** Web app (PWA-style, mobile-first), B2C.
**Business model:** Freemium berbasis Energy. Aplikasi gratis selamanya; hanya aksi AI yang memakai Energy.
- Akun baru: 15 Energy sekali. Tiap bulan saldo diisi gratis sampai 5 kalau di bawahnya. Batas wajar 60 aksi AI per hari.
- Biaya: buat roadmap 5, evaluasi roadmap vision 3, insight global 2, insight vision 2, insight fase 1, perbaiki langkah 1.
- Isi ulang lewat Lynk.id (QRIS, VA, e-wallet): 100 Energy Rp25.000, 500 Rp99.900, 1.000 Rp178.900, atau isi sendiri minimal 10 Energy Rp250/Energy (admin bisa ubah harga).
- Program afiliasi (komisi 10/15/20/25% bertingkat per isi ulang) dan voucher Energy untuk promo/acara.

## Target Audience
**Target companies:** Tidak ada (B2C). Individu di Indonesia, berbahasa Indonesia.
**Decision-makers:** Pengguna sendiri.
**Primary use case:** Punya tujuan besar (atau resolusi tahun baru) tapi bingung mulai dari mana dan gampang berhenti di tengah jalan.
**Jobs to be done:**
- Pecah tujuan besar jadi langkah kecil yang jelas urutannya.
- Tahu apa yang harus dikerjakan hari ini, bukan cuma daftar keinginan.
- Lihat apakah masih sesuai jadwal, dan dapat saran saat tertinggal.
**Use cases:**
- Resolusi dan vision board tahunan di 9 area: karier, keuangan, kesehatan, relasi, belajar, travel, spiritual, hobi, rumah.
- Rencana belajar skill / bahasa, skripsi, ujian.
- Target fisik (contoh di produk: "Bisa lari 10 km tanpa berhenti").
- Rencana konten, karier, peluncuran produk kecil.

## Personas
B2C, tanpa komite pembeli. Segmen dari PRD:
| Persona | Cares about | Challenge | Value we promise |
|---------|-------------|-----------|------------------|
| Mahasiswa / pelajar | Lulus, skripsi, skill baru | Tidak tahu urutan belajar, menunda | Rencana belajar berjadwal sampai tanggal target |
| Pekerja / freelancer | Karier, keuangan, transisi kerja | Waktu sempit, target kabur | Tugas harian kecil yang muat di jadwal |
| Konten kreator | Konsistensi konten, kolaborasi | Banyak ide, eksekusi putus-putus | Roadmap yang bisa diekspor jadi gambar 16:9 untuk dibagikan |
| Pembuat resolusi tahun baru | Tahun ini beda dari tahun lalu | Resolusi hilang di bulan Februari | Vision board yang langsung jadi roadmap dan dievaluasi AI |

## Problems & Pain Points
**Core problem:** Tujuan besar terasa jauh; orang tidak tahu langkah pertamanya, lalu berhenti.
**Why alternatives fall short:**
- Template statis tidak sesuai kondisi pribadi.
- Menulis rencana manual lama dan jarang dilanjutkan.
- Chat AI umum memberi rencana sekali jadi, tanpa pelacakan progres, jadwal, atau evaluasi.
**What it costs them:** Satu tahun lewat dengan resolusi yang sama. [ISI: kutipan pengguna]
**Emotional tension:** Merasa tertinggal, malu karena gagal lagi, kewalahan melihat tujuan terlalu besar. [DUGAAN]

## Competitive Landscape
Dikonfirmasi pemilik produk:
**Secondary:** Notion (harus menyusun template dan rencana sendiri), Trello (mengatur tugas yang ada, tidak memecah tujuan), to-do app sejenis Todoist/TickTick (tanpa tujuan jangka panjang, fase, atau tanggal target).
**Indirect:** ChatGPT, Gemini, dan AI umum lain (rencana sekali jadi, tanpa jadwal, centang progres, atau evaluasi); jurnal atau planner kertas (tanpa pengingat dan hitungan progres).

## Differentiation
**Key differentiators:**
- Vision board tahunan yang tiap goal-nya bisa langsung jadi roadmap (banyak sekaligus, antri otomatis), dan disimpan rapi dalam satu folder.
- Jangka waktu berbasis tanggal: tiap langkah punya tanggal, status pace (sesuai jadwal / tertinggal / lewat tenggat).
- Insight AI per fase dan evaluasi semua roadmap dalam satu vision.
- Konteks pribadi: deskripsi diri di pengaturan dipakai AI di setiap aksi.
- Bahasa Indonesia, bayar pakai QRIS/e-wallet, gratis tanpa langganan.
**How we do it differently:** Dari impian, ke roadmap, ke tugas hari ini, ke evaluasi, dalam satu alur.
**Why that's better:** Pengguna tidak berhenti di tahap "punya rencana"; tiap hari ada tugas kecil dan tanda apakah masih di jalur.
**Why customers choose us:** [ISI: alasan nyata dari pengguna]

## Objections
| Objection | Response |
|-----------|----------|
| "Bisa tanya ChatGPT gratis." | ChatGPT memberi teks sekali jadi. Ara menjadwalkan, melacak centang harian, dan menilai apakah kamu tertinggal. |
| "Nanti disuruh langganan." | Tidak ada langganan. Aplikasi gratis; Energy dibeli hanya kalau butuh AI lebih, mulai Rp10.000. |
| "Data saya aman?" | Login Google tanpa kata sandi baru; data tersimpan di perangkat dan disinkronkan ke akunmu; akun bisa dihapus sendiri kapan saja. |

**Anti-persona:** Tim atau perusahaan yang butuh manajemen proyek kolaboratif (Ara bukan Jira/Asana); orang yang mencari to-do list tanpa tujuan jangka panjang.

## Switching Dynamics
**Push:** Resolusi tahun lalu gagal; catatan dan template berserakan. [DUGAAN]
**Pull:** Dalam hitungan detik tujuan jadi langkah berjadwal; tampilan seperti buku catatan kertas yang menyenangkan.
**Habit:** Sudah terbiasa dengan catatan HP, jurnal, atau tidak merencanakan sama sekali.
**Anxiety:** "Nanti cuma semangat seminggu", takut bayar, takut data hilang.

## Customer Language
**How they describe the problem:**
- [ISI: kutipan verbatim dari pengguna, DM, komentar konten]
**How they describe us:**
- [ISI]
**Words to use:** impian, resolusi, langkah, tugas hari ini, garis finish, jalur, Energy, isi ulang, roadmap, vision board.
**Words to avoid:** "kredit" (sudah diganti Energy), jargon AI ("powered by AI", "revolusioner"), bahasa korporat.
**Glossary:**
| Term | Meaning |
|------|---------|
| Energy | Saldo untuk aksi AI (dulu "kredit") |
| Roadmap | Rencana bertahap menuju satu tujuan |
| Vision board | Kumpulan impian setahun per area hidup |
| Garis finish | Kondisi saat tujuan dianggap tercapai |
| Insight | Saran dan evaluasi dari AI |
| Afiliator | Pengguna yang mengajak orang lain lewat link `?aff=KODE` |

## Brand Values
Nilai 1 dikonfirmasi pemilik produk sebagai nilai utama. Nilai 2 sampai 4 masih kandidat.

**1. Gratis selamanya, bayar hanya untuk AI.**
Login dan pemakaian kapan saja gratis: membuat, mengedit, mencentang, dan melihat progres tidak pernah dikunci. Hanya fitur AI yang memakai Energy berbayar. Pengguna dibuat nyaman dulu, lalu terdorong kembali karena progresnya terasa.
*Costs us:* Tidak ada pendapatan langganan; semua biaya AI ditanggung dari isi ulang Energy dan jatah gratis bulanan. Fitur gratis tidak boleh dikunci untuk memaksa isi ulang.

**2. Masuk tanpa ribet.**
Cukup akun Google, tanpa formulir dan kata sandi baru.
*Costs us:* [ISI]

**3. Mulai dari nol, bukan dari contoh palsu.**
Akun baru kosong; tidak ada roadmap contoh yang pura-pura milikmu.
*Costs us:* [ISI]

**4. Data milikmu.**
Kamu bisa menghapus akun dan semua datanya sendiri.
*Costs us:* [ISI]

**Where each one is enforced:**
1. `server/plans.js` (Energy hanya untuk aksi AI; jatah gratis bulanan)
2. `src/components/LoginScreen.jsx` (login Google saja)
3. Migrasi 005: roadmap contoh dihapus untuk pengguna baru
4. Halaman pengaturan: hapus akun sendiri

## Brand Voice
| Attribute | Means | Doesn't mean | Example line |
|-----------|-------|--------------|--------------|
| Hangat dan dekat | Pakai "kamu", kalimat pendek seperti teman | Alay atau sok akrab | "Cukup pakai akun Google. Tidak perlu daftar atau mengingat kata sandi baru." |
| Konkret | Angka dan langkah nyata | Janji besar tanpa bukti | "Bisa lari 10 km tanpa berhenti" |
| Menyemangati | Fokus ke langkah berikutnya | Menghakimi saat tertinggal | "Ikuti 5 langkah ini, satu per satu." |

**Tone by context:**
- Support: tenang, langsung ke solusi.
- Launch: [ISI]
- Errors: sebut apa yang terjadi dan apa yang bisa dilakukan ("Halaman login Google belum bisa dibuka. Coba lagi sebentar lagi.").
- Sales: tanpa tekanan, sebut harga apa adanya.
- Social: [ISI]
**Terms we own:** "Dari impian ke jadwal harian."
**Never use (and why):** em dash dan buzzword AI (terdengar seperti tulisan mesin); "kredit" (istilah lama).

## Proof Points
**Metrics:** Belum ada; aplikasi belum rilis penuh. Jangan pakai angka karangan.
**Customers:** Belum ada.
**Testimonials:** Belum ada. Kumpulkan dari pengguna pertama, dengan izin.
**Value themes:**
| Theme | Proof |
|-------|-------|
| Cepat dari ide ke rencana | [ISI: rata-rata waktu generate] |
| Bikin konsisten | [ISI: progres rata-rata setelah 7 hari] |

## Goals
**Business goal:** Pengguna aktif bertambah setiap hari, dan transaksi isi ulang Energy Rp1.000.000 per hari (sekitar 10.000 Energy berbayar terpakai per hari).
**Conversion action:** Masuk dengan Google, lalu buat roadmap atau vision board pertama.
**Current metrics:** Belum ada (pra-rilis).
**North star:** pengguna yang mencentang tugas di 3 hari atau lebih dalam seminggu.

## Learnings
*Decisions and tested lessons. Newest first. Keep it to about 20 active entries.*
| Date | Learning | Evidence | Applies to | Status |
|------|----------|----------|------------|--------|
| 2026-12-22 | Fitur gratis tidak pernah dikunci; Energy hanya untuk AI; pengguna dibuat nyaman dulu baru diajak isi ulang | Keputusan pemilik produk | Paywall, onboarding, copy | active |
| 2026-12 | Istilah "kredit" diganti "Energy" di seluruh produk | Keputusan pemilik produk | Semua copy | active |

## Changelog
*Newest first. One line per revision: what changed and why.*
- v2 (2026-12-22): Kompetitor dikonfirmasi (Notion, Trello, to-do app, AI umum, jurnal kertas); nilai utama gratis selamanya; target Rp1 juta per hari; bukti dan metrik ditandai belum ada karena pra-rilis.
- v1 (2026-12-22): Draf awal otomatis dari kode, README, PRD, dan copy aplikasi.
