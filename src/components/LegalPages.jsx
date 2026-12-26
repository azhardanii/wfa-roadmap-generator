import React, { useEffect } from 'react';
import { ArrowLeft, Mail, MessageCircle } from 'lucide-react';
import { BrandMark } from './Header';
import { SUPPORT_EMAIL, SUPPORT_WHATSAPP, TERMS_VERSION } from '../../server/accountRules.js';

export const LEGAL_PATHS = {
  terms: '/syarat-ketentuan',
  privacy: '/kebijakan-privasi',
  contact: '/kontak'
};

export const legalPageFromPath = (path) => Object.keys(LEGAL_PATHS).find((k) => LEGAL_PATHS[k] === path) || null;

export const whatsappLink = (text = 'Halo tim Ara, aku mau tanya:') => `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(text)}`;

const EFFECTIVE = '23 Desember 2026';

function Section({ title, children }) {
  return (
    <section className="mt-8">
      <h2 className="font-display text-xl font-extrabold text-ink-900">{title}</h2>
      <div className="mt-2 space-y-3 text-[15px] font-medium leading-relaxed text-ink-800">{children}</div>
    </section>
  );
}

function List({ items }) {
  return (
    <ul className="list-disc pl-5 space-y-1.5">
      {items.map((t) => (
        <li key={t}>{t}</li>
      ))}
    </ul>
  );
}

function Terms() {
  return (
    <>
      <p className="text-[15px] font-semibold leading-relaxed text-ink-700">
        Dengan memakai Ara, kamu setuju dengan syarat di bawah ini. Bacalah bersama{' '}
        <a href={LEGAL_PATHS.privacy} className="font-extrabold text-leaf-700 underline underline-offset-2">
          Kebijakan Privasi
        </a>
        .
      </p>
      <Section title="1. Tentang Ara">
        <p>Ara adalah aplikasi untuk mengubah impian dan resolusi menjadi roadmap, vision board, dan jadwal harian. Ara dikelola oleh tim Sekolah WFA.</p>
      </Section>
      <Section title="2. Akun">
        <List
          items={[
            'Kamu masuk dengan akun Google. Jaga keamanan akun Google-mu karena siapa pun yang bisa membukanya bisa membuka Ara-mu.',
            'Satu orang memakai satu akun. Kalau umurmu di bawah 18 tahun, pakai Ara dengan izin orang tua atau wali.',
            'Kamu bisa menghapus akun kapan saja dari halaman Pengaturan. Penghapusan bersifat permanen.'
          ]}
        />
      </Section>
      <Section title="3. Hak dan kewajibanmu">
        <List
          items={[
            'Isi yang kamu tulis dan foto yang kamu unggah tetap milikmu. Kamu memberi Ara izin menyimpan dan memprosesnya hanya untuk menjalankan fitur aplikasi.',
            'Jangan mengunggah konten yang melanggar hukum, milik orang lain tanpa izin, atau berisi data pribadi orang lain tanpa persetujuan mereka.',
            'Jangan mencoba membobol, membebani, atau memakai fitur AI Ara untuk keperluan di luar aplikasi, termasuk lewat skrip otomatis.',
            'Kamu bisa mengunduh semua datamu dalam format JSON dari halaman Pengaturan.'
          ]}
        />
      </Section>
      <Section title="4. Energy">
        <List
          items={[
            'Fitur di Ara gratis. Bantuan AI (membuat roadmap, insight, jadwal ulang, dan sejenisnya) memakai Energy. Biaya tiap aksi tertulis di tombolnya sebelum kamu menekannya.',
            'Akun baru di ekosistem Sekolah WFA (Sekolah WFA, Ara, KANA) mendapat 15 Energy, sekali per email. Kalau kamu sudah pernah mendaftar di salah satunya, bonus ini tidak diberikan lagi. Tidak ada isi ulang Energy gratis bulanan. Bonus lain, seperti bonus langkah awal atau voucher, mengikuti syarat yang tertulis saat bonus itu ditawarkan.',
            'Energy bisa dibeli satuan atau lewat paket yang lebih hemat. Harga yang berlaku selalu tampil di dialog isi ulang sebelum kamu membayar, dan bisa berubah sewaktu-waktu tanpa memengaruhi Energy yang sudah dibeli. Pembayaran diproses oleh Lynk.id.',
            'Energy dipotong sebelum AI bekerja dan dikembalikan otomatis kalau AI gagal memberi jawaban.',
            'Untuk mencegah penyalahgunaan, satu akun dibatasi 60 aksi AI per hari.',
            'Energy tidak bisa diuangkan, dipindahkan ke akun lain, atau dikembalikan dalam bentuk uang, kecuali pembayaran tercatat ganda atau Energy tidak masuk setelah pembayaran berhasil. Hubungi kami untuk kasus seperti itu.',
            'Sisa Energy ikut terhapus saat akun dihapus.'
          ]}
        />
      </Section>
      <Section title="5. Program afiliasi">
        <p>
          Komisi afiliasi, batas minimal penarikan, dan cara pencairan mengikuti ketentuan yang tampil di halaman Afiliasi. Kami bisa menolak atau membatalkan komisi dari transaksi palsu, transaksi
          dengan diri sendiri, atau cara lain yang menyalahgunakan program.
        </p>
      </Section>
      <Section title="6. Saran AI">
        <p>
          Roadmap, insight, dan saran lain dibuat oleh AI dan bisa keliru. Saran AI bukan nasihat profesional di bidang keuangan, kesehatan, hukum, psikologi, atau karier. Untuk keputusan penting,
          tanyakan ke tenaga ahli. Kamu tetap yang memutuskan dan bertanggung jawab atas langkah yang kamu ambil.
        </p>
      </Section>
      <Section title="7. Pembatasan tanggung jawab">
        <List
          items={[
            'Ara disediakan sebagaimana adanya. Kami berusaha menjaga aplikasi tetap berjalan dan datamu aman, tapi tidak bisa menjamin aplikasi selalu tersedia atau bebas galat.',
            'Kami tidak bertanggung jawab atas kerugian yang timbul dari keputusan yang kamu ambil berdasarkan saran AI.',
            'Kalau terjadi gangguan yang membuat Energy terpotong tanpa hasil dan tidak kembali otomatis, kami mengembalikan Energy tersebut setelah kamu melapor.',
            'Tanggung jawab kami atas kerugian yang terbukti berasal dari kesalahan Ara dibatasi sebesar nilai Energy yang kamu beli dalam 3 bulan terakhir.'
          ]}
        />
      </Section>
      <Section title="8. Penghentian akses">
        <p>Kami bisa membatasi atau menutup akun yang melanggar syarat ini, dengan pemberitahuan lewat email kecuali pelanggarannya membahayakan pengguna lain atau sistem.</p>
      </Section>
      <Section title="9. Perubahan syarat">
        <p>Kalau syarat ini berubah, tanggal berlaku di atas ikut diperbarui. Perubahan penting kami umumkan di aplikasi sebelum berlaku.</p>
      </Section>
      <Section title="10. Hukum yang berlaku">
        <p>Syarat ini tunduk pada hukum Republik Indonesia. Kalau ada perselisihan, kita selesaikan lebih dulu secara musyawarah lewat kontak di bawah.</p>
      </Section>
    </>
  );
}

function Privacy() {
  return (
    <>
      <p className="text-[15px] font-semibold leading-relaxed text-ink-700">
        Kebijakan ini menjelaskan data apa yang Ara kumpulkan, untuk apa, berapa lama disimpan, dan siapa saja pihak yang ikut memprosesnya, sesuai Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan
        Data Pribadi.
      </p>
      <Section title="1. Pengendali data">
        <p>
          Data pribadimu dikendalikan oleh tim Sekolah WFA sebagai pengelola Ara. Untuk semua pertanyaan dan permintaan soal data, hubungi {SUPPORT_EMAIL} atau WhatsApp +{SUPPORT_WHATSAPP}.
        </p>
      </Section>
      <Section title="2. Data yang dikumpulkan">
        <List
          items={[
            'Data akun dari Google: nama, alamat email, dan foto profil.',
            'Isi yang kamu buat: roadmap, vision board, impian, resolusi, catatan, perasaan per fase, foto yang kamu unggah, folder, dan teks "Kenali aku" di Pengaturan.',
            'Log aktivitas di aplikasi: tugas yang dicentang, perubahan jadwal, dan waktu kejadiannya.',
            'Data Energy: saldo, riwayat pemakaian per aksi AI, pembelian, voucher, dan bonus.',
            'Data afiliasi (kalau kamu mendaftar): kode afiliasi, pengguna yang mendaftar lewat linkmu, komisi, serta nama bank, nomor rekening, dan nama pemilik rekening untuk pencairan.',
            'Data teknis: alamat IP, jenis browser dan perangkat, serta catatan galat aplikasi.'
          ]}
        />
      </Section>
      <Section title="3. Untuk apa data dipakai">
        <List
          items={[
            'Menjalankan fitur Ara dan menyinkronkan datamu antar perangkat.',
            'Mengirim isi impian, roadmap, catatan, dan foto yang relevan ke AI saat kamu meminta bantuan AI, supaya AI bisa menyusun roadmap dan insight yang sesuai.',
            'Menghitung dan mencatat Energy, memproses pembelian, dan membayar komisi afiliasi.',
            'Menemukan dan memperbaiki galat, serta mencegah penyalahgunaan.',
            'Melihat statistik pemakaian secara agregat (misalnya jumlah pengguna aktif per hari) untuk memperbaiki Ara.'
          ]}
        />
        <p>Kami tidak menjual datamu dan tidak memakainya untuk iklan.</p>
      </Section>
      <Section title="4. Pihak ketiga yang memproses data">
        <List
          items={[
            'Google: login dengan akun Google, Google Gemini sebagai AI, dan Google Calendar kalau kamu menghubungkannya. Isi yang dikirim ke AI hanya yang dibutuhkan untuk permintaan saat itu.',
            'Supabase: database, penyimpanan foto, dan sistem login.',
            'Cloudflare: server dan hosting aplikasi.',
            'Lynk.id: payment gateway untuk pembelian Energy. Data pembayaranmu diproses langsung oleh Lynk.id.',
            'Sentry: pemantauan galat aplikasi. Catatan galat bisa berisi jenis perangkat, halaman yang dibuka, dan langkah sebelum galat, tanpa isi impian dan catatanmu.',
            'Telegram: notifikasi untuk admin saat ada pendaftar afiliasi baru atau permintaan penarikan komisi, berisi email dan nominal.',
            'Google Fonts: memuat huruf aplikasi, yang membuat alamat IP-mu terlihat oleh Google.'
          ]}
        />
        <p>Sebagian penyedia di atas bisa memproses data di server luar Indonesia. Kami hanya memakai penyedia yang punya perlindungan keamanan data.</p>
      </Section>
      <Section title="5. Google Calendar (pilihan)">
        <p>
          Kalau kamu menghubungkan Google Calendar dari Pengaturan, Ara meminta izin terbatas untuk membuat satu kalender bernama ARA dan mengelola event di kalender itu saja. Ara tidak bisa membaca,
          mengubah, atau menghapus kalendermu yang lain.
        </p>
        <List
          items={[
            'Yang dikirim ke kalender ARA: nama task roadmap dan tanggalnya, judul roadmap dan fasenya, serta nama, jadwal, jumlah per sesi, alasan, dan tips habit.',
            'Yang kami simpan: alamat email akun Google yang terhubung, ID kalender ARA, waktu sinkron terakhir, dan token akses Google yang dienkripsi di server.',
            'Data dari Google hanya dipakai untuk menjalankan sinkron ini, tidak dipakai untuk iklan, tidak dijual, dan tidak dipakai untuk melatih AI.',
            'Putuskan kapan saja dari Pengaturan. Token langsung dicabut dan dihapus, dan kamu bisa memilih menghapus kalender ARA beserta event-nya. Izin juga bisa dicabut dari halaman keamanan akun Google.'
          ]}
        />
        <p>
          Pemakaian data dari Google API mengikuti Google API Services User Data Policy, termasuk ketentuan Limited Use.
        </p>
      </Section>
      <Section title="6. Berapa lama data disimpan">
        <List
          items={[
            'Data akun dan isi yang kamu buat disimpan selama akunmu aktif.',
            'Saat kamu menghapus akun, akun login, isi, foto, log aktivitas, Energy, koneksi Google Calendar, dan data afiliasimu dihapus dari database. Alamat email disimpan di daftar akun terhapus supaya bonus akun baru tidak bisa diklaim berulang.',
            'Salinan di cadangan sistem penyedia database terhapus otomatis sesuai jadwal cadangan penyedia.',
            'Catatan transaksi di Lynk.id disimpan oleh Lynk.id sesuai kebijakan mereka.',
            'Di perangkatmu, versi lama roadmap dan vision board disimpan paling lama 60 hari.'
          ]}
        />
      </Section>
      <Section title="7. Hakmu">
        <List
          items={[
            'Melihat dan mengunduh semua datamu (Pengaturan, Unduh semua data).',
            'Memperbaiki data, langsung di aplikasi.',
            'Menghapus akun dan semua datamu (Pengaturan, Hapus akun).',
            'Menarik persetujuan pemrosesan data, yang berarti berhenti memakai Ara dan menghapus akun.',
            'Bertanya atau mengajukan keberatan atas pemrosesan data lewat kontak di bawah. Kami tanggapi paling lambat 3 x 24 jam.'
          ]}
        />
      </Section>
      <Section title="8. Keamanan">
        <p>
          Data dikirim lewat koneksi terenkripsi (HTTPS). Di database, setiap pengguna hanya bisa membaca datanya sendiri. Kunci AI dan kunci pembayaran hanya ada di server. Kalau terjadi kebocoran data,
          kami memberi tahu pengguna yang terdampak paling lambat 3 x 24 jam setelah mengetahuinya.
        </p>
      </Section>
      <Section title="9. Anak">
        <p>Pengguna di bawah 18 tahun perlu izin orang tua atau wali untuk memakai Ara.</p>
      </Section>
      <Section title="10. Perubahan kebijakan">
        <p>Kalau kebijakan ini berubah, tanggal berlaku di atas ikut diperbarui. Perubahan penting kami umumkan di aplikasi sebelum berlaku.</p>
      </Section>
    </>
  );
}

function Contact() {
  return (
    <>
      <p className="text-[15px] font-semibold leading-relaxed text-ink-700">Ada kendala, pertanyaan soal Energy, atau permintaan soal datamu? Hubungi kami lewat salah satu jalur ini.</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <a
          href={whatsappLink()}
          target="_blank"
          rel="noreferrer"
          className="sm-press group rounded-[22px] border-2 border-ink-900 bg-leaf-100 p-5 shadow-edge-sm hover:bg-leaf-200"
        >
          <MessageCircle className="w-7 h-7 text-leaf-700" aria-hidden="true" />
          <p className="mt-3 font-display text-lg font-extrabold text-ink-900">WhatsApp</p>
          <p className="text-sm font-bold text-ink-700">+{SUPPORT_WHATSAPP}</p>
          <p className="mt-1 text-xs font-semibold text-ink-600">Paling cepat untuk kendala saat memakai Ara.</p>
        </a>
        <a href={`mailto:${SUPPORT_EMAIL}`} className="sm-press group rounded-[22px] border-2 border-ink-900 bg-paper-50 p-5 shadow-edge-sm hover:bg-paper-200">
          <Mail className="w-7 h-7 text-marigold-600" aria-hidden="true" />
          <p className="mt-3 font-display text-lg font-extrabold text-ink-900">Email</p>
          <p className="text-sm font-bold text-ink-700 break-all">{SUPPORT_EMAIL}</p>
          <p className="mt-1 text-xs font-semibold text-ink-600">Untuk permintaan data, pembayaran, dan kerja sama.</p>
        </a>
      </div>
      <Section title="Sebelum menghubungi">
        <List
          items={[
            'Untuk kendala pembayaran, sertakan email akun Ara dan waktu pembayaran.',
            'Untuk galat aplikasi, ceritakan langkah sebelum galat muncul dan perangkat yang dipakai.',
            'Kami tidak pernah meminta kata sandi atau kode OTP-mu.'
          ]}
        />
      </Section>
    </>
  );
}

const PAGES = {
  terms: { title: 'Syarat dan Ketentuan', body: Terms },
  privacy: { title: 'Kebijakan Privasi', body: Privacy },
  contact: { title: 'Kontak', body: Contact }
};

export function LegalLinks({ className = '' }) {
  return (
    <nav aria-label="Informasi Ara" className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-1 ${className}`}>
      <a href={LEGAL_PATHS.terms} className="font-bold text-ink-600 hover:text-ink-900 hover:underline">
        Syarat dan Ketentuan
      </a>
      <span className="text-ink-300" aria-hidden="true">
        •
      </span>
      <a href={LEGAL_PATHS.privacy} className="font-bold text-ink-600 hover:text-ink-900 hover:underline">
        Kebijakan Privasi
      </a>
      <span className="text-ink-300" aria-hidden="true">
        •
      </span>
      <a href={LEGAL_PATHS.contact} className="font-bold text-ink-600 hover:text-ink-900 hover:underline">
        Kontak
      </a>
    </nav>
  );
}

export default function LegalPage({ page }) {
  const meta = PAGES[page] || PAGES.terms;
  const Body = meta.body;

  useEffect(() => {
    document.title = `${meta.title} | Ara`;
    window.scrollTo(0, 0);
  }, [meta.title]);

  return (
    <div className="min-h-screen bg-paper-100 flex flex-col">
      <header className="border-b-2 border-ink-900/15 bg-paper-50">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <a href="/" className="group inline-flex items-center gap-2.5" aria-label="Kembali ke Ara">
            <BrandMark className="w-9 h-9" />
            <span className="font-display text-lg font-extrabold text-ink-900">Ara</span>
          </a>
          <a href="/" className="sm-press-soft inline-flex items-center gap-1.5 rounded-full bg-paper-200 hover:bg-paper-300 px-3.5 py-2 text-xs font-extrabold text-ink-800">
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /> Kembali ke Ara
          </a>
        </div>
      </header>
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-ink-900">{meta.title}</h1>
        {page !== 'contact' && <p className="mt-2 text-xs font-bold text-ink-500">Berlaku sejak {EFFECTIVE} · versi {TERMS_VERSION}</p>}
        <div className="mt-5">
          <Body />
        </div>
        {page !== 'contact' && (
          <p className="mt-10 rounded-2xl bg-paper-50 border-2 border-ink-900/10 p-4 text-sm font-semibold text-ink-700">
            Pertanyaan soal halaman ini? Hubungi {SUPPORT_EMAIL} atau{' '}
            <a href={LEGAL_PATHS.contact} className="font-extrabold text-leaf-700 underline underline-offset-2">
              halaman Kontak
            </a>
            .
          </p>
        )}
      </main>
      <footer className="border-t-2 border-ink-900/15 py-5 bg-paper-50 text-xs">
        <LegalLinks />
      </footer>
    </div>
  );
}
