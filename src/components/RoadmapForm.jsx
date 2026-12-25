import React, { useState, useRef, useEffect } from 'react';
import OrbVisual from './OrbVisual';
import TimeframePicker from './TimeframePicker';
import EnergyCost from './EnergyCost';
import { presetFromLegacyLabel, resolveTimeframe } from '../services/timeframe';
import AutoHabitToggle from './AutoHabitToggle';
import {
  Sparkles,
  Layers,
  Clock,
  AlertCircle,
  Heart,
  Wallet,
  Users,
  GraduationCap,
  Briefcase,
  Palette,
  Target,
  Flag,
  RotateCcw,
  CheckCircle2,
  Home,
  Sun,
  Plane,
  ChevronDown
} from 'lucide-react';

const CATEGORY_STYLE = {
  health: { pill: 'bg-leaf-100 text-ink-900 border-leaf-500', dot: 'bg-leaf-600', label: 'Kesehatan' },
  wealth: { pill: 'bg-marigold-100 text-marigold-700 border-marigold-300', dot: 'bg-marigold-500', label: 'Keuangan' },
  relation: { pill: 'bg-coral-100 text-coral-600 border-coral-200', dot: 'bg-coral-500', label: 'Hubungan' },
  skill: { pill: 'bg-lake-100 text-ink-800 border-lake-300', dot: 'bg-lake-500', label: 'Keahlian' },
  work: { pill: 'bg-pine-100 text-pine-900 border-pine-300', dot: 'bg-pine-600', label: 'Karier' },
  creative: { pill: 'bg-marigold-100 text-ink-900 border-marigold-300', dot: 'bg-coral-400', label: 'Kreatif' },
  home: { pill: 'bg-paper-200 text-ink-800 border-paper-400', dot: 'bg-pine-500', label: 'Gaya Hidup' },
  spiritual: { pill: 'bg-leaf-100 text-ink-800 border-leaf-300', dot: 'bg-marigold-400', label: 'Makna' },
  travel: { pill: 'bg-lake-100 text-ink-900 border-lake-300', dot: 'bg-lake-500', label: 'Liburan' }
};

const PRESET_CATEGORIES = [
  { id: 'all', label: 'Semua', icon: Sparkles },
  { id: 'health', label: 'Kesehatan', icon: Heart },
  { id: 'wealth', label: 'Keuangan', icon: Wallet },
  { id: 'relation', label: 'Hubungan', icon: Users },
  { id: 'skill', label: 'Keahlian', icon: GraduationCap },
  { id: 'work', label: 'Karier & Kerja', icon: Briefcase },
  { id: 'creative', label: 'Kreatif', icon: Palette },
  { id: 'home', label: 'Rumah & Gaya Hidup', icon: Home },
  { id: 'spiritual', label: 'Ibadah & Makna', icon: Sun },
  { id: 'travel', label: 'Liburan & Pengalaman', icon: Plane }
];

const PRESET_TEMPLATES = [
  // Kesehatan
  {
    category: 'health',
    label: '🏃 Rutin Lari & Bugar',
    goal: 'Membangun kebiasaan lari pagi 3 kali seminggu agar tubuh lebih bugar dan stamina meningkat',
    finish: 'Sanggup berlari santai 5 km tanpa mudah lelah dan berat badan terasa lebih ideal',
    time: '3 Bulan',
    level: 'standar'
  },
  {
    category: 'health',
    label: '🥗 Bekal Makan Sehat',
    goal: 'Mengurangi makanan cepat saji dan membiasakan masak bekal bergizi setiap hari kerja',
    finish: 'Konsisten membawa bekal sehat buatan sendiri 5 hari seminggu dan tubuh terasa lebih ringan',
    time: '1 Bulan',
    level: 'ringkas'
  },
  {
    category: 'health',
    label: '😴 Tidur Teratur',
    goal: 'Memperbaiki jam tidur agar tidak sering begadang dan bangun pagi dengan perasaan segar',
    finish: 'Tidur teratur sebelum pukul 22.30 selama sebulan penuh dan bangun pagi tanpa lemas',
    time: '1 Bulan',
    level: 'ringkas'
  },
  {
    category: 'health',
    label: '🧘 Pikiran Lebih Tenang',
    goal: 'Mengurangi stres harian lewat olahraga ringan, jalan sore rutin, dan catatan syukur harian',
    finish: 'Memiliki kebiasaan harian untuk melepas penat dan lebih tenang menghadapi kesibukan',
    time: '3 Bulan',
    level: 'standar'
  },
  // Keuangan
  {
    category: 'wealth',
    label: '💰 Dana Darurat Keluarga',
    goal: 'Menabung secara rutin setiap gajian untuk menyiapkan dana darurat keluarga yang aman',
    finish: 'Terkumpul dana darurat sebesar 6 kali pengeluaran bulanan di rekening khusus terpisah',
    time: '1 Tahun',
    level: 'standar'
  },
  {
    category: 'wealth',
    label: '🧾 Bebas Utang Cicilan',
    goal: 'Melunasi cicilan konsumtif secara bertahap sekaligus merapikan catatan pengeluaran bulanan',
    finish: 'Semua cicilan konsumtif lunas dan sisa penghasilan bulanan kembali aman untuk ditabung',
    time: '6 Bulan',
    level: 'standar'
  },
  {
    category: 'wealth',
    label: '📈 Mulai Menabung Rutin',
    goal: 'Membuat anggaran bulanan keluarga dan mulai menyisihkan uang secara otomatis tiap awal bulan',
    finish: 'Pengeluaran tercatat rapi dan minimal 20 persen penghasilan selalu tersimpan untuk masa depan',
    time: '3 Bulan',
    level: 'standar'
  },
  {
    category: 'wealth',
    label: '🏡 Tabungan Rumah / Nikah',
    goal: 'Mengumpulkan tabungan khusus untuk rencana besar masa depan dengan target bulanan realistis',
    finish: 'Dana awal tercapai sesuai jadwal tanpa mengganggu biaya kebutuhan pokok harian',
    time: '1 Tahun',
    level: 'mendalam'
  },
  // Hubungan
  {
    category: 'relation',
    label: '💬 Komunikasi Hangat',
    goal: 'Memperbaiki cara mendengar dan berbicara dengan pasangan atau keluarga agar minim salah paham',
    finish: 'Punya waktu mengobrol santai tiap minggu dan mampu berdiskusi tenang saat ada perbedaan pendapat',
    time: '3 Bulan',
    level: 'standar'
  },
  {
    category: 'relation',
    label: '👨‍👩‍👧 Waktu Keluarga',
    goal: 'Menjadwalkan kebersamaan berkualitas dengan orang tua dan keluarga di sela kesibukan kerja',
    finish: 'Minimal 2 akhir pekan setiap bulan benar-benar fokus bersama keluarga tanpa sibuk bermain ponsel',
    time: '3 Bulan',
    level: 'ringkas'
  },
  {
    category: 'relation',
    label: '🤝 Teman & Komunitas',
    goal: 'Menjalin pertemanan baru yang sehat melalui kegiatan olahraga bersama atau komunitas hobi',
    finish: 'Aktif ikut kegiatan positif minimal 2 kali sebulan dan memiliki lingkaran teman yang saling mendukung',
    time: '3 Bulan',
    level: 'standar'
  },
  // Keahlian
  {
    category: 'skill',
    label: '🗣️ Lancar Bahasa Inggris',
    goal: 'Berlatih mendengar dan berbicara bahasa Inggris tiap hari agar percaya diri saat bercakap',
    finish: 'Mampu mengobrol dan mengikuti rapat dalam bahasa Inggris dengan lancar dan tidak gugup',
    time: '6 Bulan',
    level: 'standar'
  },
  {
    category: 'skill',
    label: '🍳 Jago Masak Rumahan',
    goal: 'Belajar teknik memasak dasar dan menguasai resep hidangan rumahan favorit keluarga',
    finish: 'Mampu memasak minimal 15 menu makanan rumahan lezat dengan cepat dan hemat biaya makan luar',
    time: '3 Bulan',
    level: 'ringkas'
  },
  {
    category: 'skill',
    label: '🚗 Lancar Nyetir Mobil',
    goal: 'Belajar mengemudi dengan aman di jalan raya, mahir parkir, dan memahami aturan lalu lintas',
    finish: 'Percaya diri menyetir di jalanan ramai, lancar parkir di tempat sempit, dan mengantongi SIM resmi',
    time: '1 Bulan',
    level: 'ringkas'
  },
  {
    category: 'skill',
    label: '🎤 Berani Bicara Umum',
    goal: 'Mengatasi rasa gugup dan belajar menyusun penyampaian pesan yang jelas di depan banyak orang',
    finish: 'Sanggup membawakan presentasi berdurasi 15 menit dengan tenang, terstruktur, dan meyakinkan',
    time: '3 Bulan',
    level: 'standar'
  },
  // Karier & Kerja
  {
    category: 'work',
    label: '💼 Karier Lebih Baik',
    goal: 'Memperbarui daftar pengalaman kerja, melatih wawancara, dan melamar ke posisi yang lebih baik',
    finish: 'Mendapatkan tawaran kerja baru dengan lingkungan kerja nyaman dan penghasilan sesuai harapan',
    time: '3 Bulan',
    level: 'standar'
  },
  {
    category: 'work',
    label: '🛍️ Rintis Usaha Sampingan',
    goal: 'Memulai usaha kecil rumahan atau berjualan online tanpa mengganggu pekerjaan utama',
    finish: 'Usaha sampingan berjalan stabil dengan pembeli tetap dan menambah pemasukan bulanan',
    time: '3 Bulan',
    level: 'standar'
  },
  {
    category: 'work',
    label: '⚖️ Kerja Tanpa Lembur',
    goal: 'Mengatur prioritas kerja harian supaya tugas selesai tepat waktu dan punya waktu istirahat cukup',
    finish: 'Bisa menutup pekerjaan tepat waktu setiap hari tanpa membawa beban pekerjaan ke waktu istirahat',
    time: '1 Bulan',
    level: 'ringkas'
  },
  // Kreatif
  {
    category: 'creative',
    label: '📚 Menulis Buku / Cerita',
    goal: 'Menumbuhkan kebiasaan menulis 500 kata tiap hari untuk merangkai gagasan menjadi naskah utuh',
    finish: 'Menyelesaikan draf utuh buku atau kumpulan cerita siap baca dengan alur yang rapi',
    time: '6 Bulan',
    level: 'mendalam'
  },
  {
    category: 'creative',
    label: '📸 Foto & Video Harian',
    goal: 'Belajar komposisi foto, pencahayaan alami, dan penyuntingan sederhana untuk mengabadikan momen',
    finish: 'Menghasilkan kumpulan foto dan video perjalanan yang rapi serta enak ditonton keluarga',
    time: '3 Bulan',
    level: 'ringkas'
  },
  {
    category: 'creative',
    label: '🪴 Kebun Mini di Rumah',
    goal: 'Menata sudut rumah menjadi ruang hijau nyaman serta belajar merawat tanaman hias dan sayur',
    finish: 'Sudut rumah tertata rapi dengan tanaman tumbuh subur terawat dan suasana rumah terasa sejuk',
    time: '3 Bulan',
    level: 'ringkas'
  },
  // Rumah & Gaya Hidup
  {
    category: 'home',
    label: '🧹 Rumah Rapi & Minimalis',
    goal: 'Memilah barang yang sudah tidak terpakai dan merapikan tiap ruangan secara bertahap setiap akhir pekan',
    finish: 'Seluruh ruangan terasa lega, barang tertata di tempatnya, dan bersih-bersih harian jadi jauh lebih cepat',
    time: '1 Bulan',
    level: 'ringkas'
  },
  {
    category: 'home',
    label: '🛋️ Tata Ruang Kerja Nyaman',
    goal: 'Menata meja kerja dan sudut istirahat di rumah agar fokus bekerja dan tetap betah beraktivitas',
    finish: 'Punya sudut kerja rapi dengan pencahayaan baik, kabel teratur, dan suasana nyaman bebas distraksi',
    time: '1 Bulan',
    level: 'ringkas'
  },
  {
    category: 'home',
    label: '♻️ Kebiasaan Ramah Lingkungan',
    goal: 'Membiasakan bawa botol minum, tas belanja kain, dan memilah sampah rumah tangga setiap hari',
    finish: 'Sampah plastik sekali pakai di rumah berkurang drastis dan pemilahan sampah berjalan rutin tiap minggu',
    time: '3 Bulan',
    level: 'ringkas'
  },
  // Ibadah & Makna
  {
    category: 'spiritual',
    label: '📖 Rutin Baca & Renungan',
    goal: 'Menyisihkan waktu 15 menit setiap pagi atau malam untuk ibadah lebih khusyuk dan membaca kitab atau renungan',
    finish: 'Kebiasaan ibadah dan refleksi harian berjalan konsisten tanpa terlewat serta hati terasa lebih tenang',
    time: '3 Bulan',
    level: 'standar'
  },
  {
    category: 'spiritual',
    label: '🤲 Berbagi & Aksi Sosial',
    goal: 'Menjadwalkan sedekah rutin setiap gajian dan ikut kegiatan sosial membantu sesama di lingkungan sekitar',
    finish: 'Punya pos berbagi bulanan yang rutin tersalurkan dan aktif berkontribusi dalam kegiatan kemanusiaan',
    time: '6 Bulan',
    level: 'standar'
  },
  {
    category: 'spiritual',
    label: '🌿 Hidup Penuh Rasa Syukur',
    goal: 'Mengurangi waktu menatap layar sebelum tidur dan membiasakan menulis tiga hal yang disyukuri setiap hari',
    finish: 'Pikiran lebih jernih menghadapi kesibukan, tidur lebih nyenyak, dan lebih mudah mensyukuri hal kecil',
    time: '1 Bulan',
    level: 'ringkas'
  },
  // Liburan & Pengalaman
  {
    category: 'travel',
    label: '✈️ Liburan Impian Keluarga',
    goal: 'Menyiapkan tabungan khusus liburan, mengatur jadwal cuti, dan menyusun rencana perjalanan keluarga yang santai',
    finish: 'Berangkat berlibur bersama keluarga sesuai anggaran tanpa utang dan seluruh agenda berjalan lancar',
    time: '6 Bulan',
    level: 'standar'
  },
  {
    category: 'travel',
    label: '⛰️ Jelajah Alam Pertama',
    goal: 'Melatih fisik dengan jalan cepat rutin dan menyiapkan perlengkapan aman untuk perjalanan alam atau mendaki ringan',
    finish: 'Berhasil menuntaskan perjalanan alam pertama dengan stamina terjaga, aman, dan pulang membawa pengalaman seru',
    time: '3 Bulan',
    level: 'standar'
  },
  {
    category: 'travel',
    label: '🎒 Perjalanan Mandiri Aman',
    goal: 'Merencanakan perjalanan mandiri ke kota impian mulai dari riset transportasi, penginapan aman, hingga anggaran harian',
    finish: 'Menikmati perjalanan mandiri dengan tenang, aman, sesuai rencana biaya, dan penuh cerita baru',
    time: '3 Bulan',
    level: 'standar'
  }
];

export default function RoadmapForm({
  onGenerate,
  isLoading,
  error,
  prefill = null
}) {
  const [goal, setGoal] = useState(prefill?.goal || '');
  const [finishLine, setFinishLine] = useState(prefill?.finishLine || '');
  const [detailLevel, setDetailLevel] = useState('standar');
  const [autoHabits, setAutoHabits] = useState(false);
  const [timeframe, setTimeframe] = useState(() => resolveTimeframe('3m'));
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [validationError, setValidationError] = useState('');
  const [activeField, setActiveField] = useState('goal');
  const [justAppliedTemplate, setJustAppliedTemplate] = useState('');
  const [showInspiration, setShowInspiration] = useState(false);

  const inputStageRef = useRef(null);
  const goalInputRef = useRef(null);

  // Prefill from a vision board goal ("Jadikan Roadmap")
  useEffect(() => {
    if (!prefill?.goal) return;
    setGoal(prefill.goal);
    setFinishLine(prefill.finishLine || '');
    setJustAppliedTemplate(prefill.label || '');
    setActiveField(prefill.finishLine ? 'goal' : 'finish');
    requestAnimationFrame(() => {
      inputStageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [prefill]);

  const filteredTemplates = selectedCategory === 'all'
    ? PRESET_TEMPLATES
    : PRESET_TEMPLATES.filter((t) => t.category === selectedCategory);

  const handleApplyTemplate = (tmpl) => {
    setGoal(tmpl.goal);
    setFinishLine(tmpl.finish);
    setTimeframe(presetFromLegacyLabel(tmpl.time));
    setDetailLevel(tmpl.level);
    setValidationError('');
    setJustAppliedTemplate(tmpl.label);
    setActiveField('goal');

    requestAnimationFrame(() => {
      inputStageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleClearInputs = () => {
    setGoal('');
    setFinishLine('');
    setJustAppliedTemplate('');
    setValidationError('');
    setActiveField('goal');
    requestAnimationFrame(() => {
      goalInputRef.current?.focus();
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!goal.trim()) {
      setValidationError('Silakan isi apa yang ingin kamu lakukan atau capai.');
      setActiveField('goal');
      goalInputRef.current?.focus();
      return;
    }
    if (!finishLine.trim()) {
      setValidationError('Silakan tentukan seperti apa garis finish atau hasil akhirnya.');
      setActiveField('finish');
      return;
    }
    if (timeframe?.error) {
      setValidationError(timeframe.error);
      return;
    }
    setValidationError('');
    onGenerate({
      goal: goal.trim(),
      finishLine: finishLine.trim(),
      detailLevel,
      timeframe,
      autoHabits
    });
  };

  return (
    <div className="w-full max-w-5xl mx-auto sm-enter">
      {/* HERO: pure animation, no card, no text, full width, blends into page background */}
      <div className="w-full mb-3">
        <OrbVisual size="banner" className="w-full" />
      </div>

      <div>
        <form
          ref={inputStageRef}
          onSubmit={handleSubmit}
          className="scroll-mt-20 relative rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-pop p-4 sm:p-6"
        >
          {(goal || finishLine) && (
            <div className="flex justify-end mb-2">
              <button
                type="button"
                onClick={handleClearInputs}
                className="sm-live-fade inline-flex items-center gap-1 text-[11px] font-bold text-ink-500 hover:text-coral-600"
              >
                <RotateCcw className="w-3 h-3 shrink-0" />
                <span>Kosongkan</span>
              </button>
            </div>
          )}

          {/* Applied Template Feedback */}
          {justAppliedTemplate && (
            <div className="mb-4 px-3.5 py-2 rounded-xl bg-leaf-100 border-2 border-ink-900/25 flex items-center gap-2 text-xs text-ink-900 sm-live-pop">
              <CheckCircle2 className="w-4 h-4 text-leaf-600 shrink-0" />
              <span className="truncate font-medium">{justAppliedTemplate} diterapkan</span>
            </div>
          )}

          {/* Field 1: Goal */}
          <div
            onClick={() => {
              setActiveField('goal');
              goalInputRef.current?.focus();
            }}
            className={`rounded-2xl p-3.5 sm:p-4 border-2 transition-all cursor-text mb-3 ${
              activeField === 'goal'
                ? 'border-ink-900 bg-white shadow-edge ring-4 ring-leaf-400/25'
                : 'border-ink-900/25 bg-white/80 hover:border-ink-900/50'
            }`}
          >
            <label
              htmlFor="goal-input"
              className="text-sm font-extrabold text-ink-900 flex items-center gap-1.5 cursor-text leading-snug mb-2"
            >
              <Target className="w-4 h-4 text-leaf-600 shrink-0" />
              <span>Tujuanmu apa?</span>
            </label>
            <textarea
              ref={goalInputRef}
              id="goal-input"
              maxLength={400}
              rows={2}
              value={goal}
              onFocus={() => setActiveField('goal')}
              onChange={(e) => {
                setGoal(e.target.value);
                if (validationError) setValidationError('');
              }}
              placeholder="Contoh: rutin olahraga pagi 3x seminggu..."
              className="w-full px-3.5 py-3 rounded-xl bg-paper-50 border-2 border-ink-900/15 text-sm sm:text-base font-semibold text-ink-900 placeholder:text-ink-400 placeholder:font-normal leading-relaxed focus:outline-none focus:border-ink-900 resize-none"
            />
          </div>

          {/* Field 2: Finish Line */}
          <div
            onClick={() => setActiveField('finish')}
            className={`rounded-2xl p-3.5 sm:p-4 border-2 transition-all cursor-text mb-4 ${
              activeField === 'finish'
                ? 'border-ink-900 bg-white shadow-edge ring-4 ring-marigold-300/40'
                : 'border-ink-900/25 bg-white/80 hover:border-ink-900/50'
            }`}
          >
            <label
              htmlFor="finish-input"
              className="text-sm font-extrabold text-ink-900 flex items-center gap-1.5 cursor-text leading-snug mb-2"
            >
              <Flag className="w-4 h-4 text-marigold-600 shrink-0" />
              <span>Buktinya seperti apa?</span>
            </label>
            <textarea
              id="finish-input"
              maxLength={600}
              rows={2}
              value={finishLine}
              onFocus={() => setActiveField('finish')}
              onChange={(e) => {
                setFinishLine(e.target.value);
                if (validationError) setValidationError('');
              }}
              placeholder="Contoh: sanggup lari santai 5 km tanpa lemas..."
              className="w-full px-3.5 py-3 rounded-xl bg-paper-50 border-2 border-ink-900/15 text-sm sm:text-base font-semibold text-ink-900 placeholder:text-ink-400 placeholder:font-normal leading-relaxed focus:outline-none focus:border-ink-900 resize-none"
            />
          </div>

          {/* Compact Selectors: Detail Level & Timeframe */}
          <div className="space-y-3 mb-4">
            <div>
              <label className="text-[11px] font-extrabold text-ink-500 flex items-center gap-1.5 mb-1.5">
                <Layers className="w-3 h-3 shrink-0" />
                <span>Kedalaman</span>
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'ringkas', label: 'Ringkas' },
                  { id: 'standar', label: 'Standar' },
                  { id: 'mendalam', label: 'Mendalam' }
                ].map((opt) => {
                  const selected = detailLevel === opt.id;
                  return (
                    <button
                      type="button"
                      key={opt.id}
                      onClick={() => setDetailLevel(opt.id)}
                      className={`py-2 px-2 rounded-xl text-xs text-center whitespace-nowrap transition-all ${
                        selected
                          ? 'sm-press bg-leaf-700 hover:bg-leaf-600 text-white font-extrabold'
                          : 'sm-press-soft bg-white text-ink-700 font-semibold'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="text-[11px] font-extrabold text-ink-500 flex items-center gap-1.5 mb-1.5">
                <Clock className="w-3 h-3 shrink-0" />
                <span>Jangka waktu</span>
              </label>
              <TimeframePicker value={timeframe} onChange={setTimeframe} />
            </div>
          </div>

          {/* Validation or Error Alerts */}
          {(validationError || error) && (
            <div className="mb-4 p-3 rounded-xl bg-coral-100 border-2 border-coral-500 text-ink-900 text-xs flex items-start gap-2 sm-live-pop">
              <AlertCircle className="w-4 h-4 text-coral-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed font-medium">{validationError || error}</p>
            </div>
          )}

          <AutoHabitToggle checked={autoHabits} onChange={setAutoHabits} id="form-auto-habit" />

          {/* Submit */}
          <button
            type="submit"
            disabled={isLoading}
            className={`w-full py-3.5 px-6 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2.5 sm-press ${
              isLoading
                ? 'bg-paper-200 text-ink-700 cursor-not-allowed'
                : 'bg-marigold-300 hover:bg-marigold-200 text-ink-900'
            }`}
          >
            {isLoading ? (
              <>
                <div className="w-4 h-4 border-2 border-ink-900/30 border-t-ink-900 rounded-full animate-spin" />
                <span>Sedang menyusun...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-ink-900 shrink-0" />
                <span className="whitespace-nowrap">Buat Rencana</span>
                <EnergyCost action="roadmap" />
              </>
            )}
          </button>
        </form>
      </div>

      {/* INSPIRATION: collapsed by default, kept out of the way */}
      <section className="mt-4">
        <button
          type="button"
          onClick={() => setShowInspiration(!showInspiration)}
          className="sm-live-fade w-full flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-paper-50 border-2 border-ink-900/15 text-xs font-extrabold text-ink-700 hover:text-ink-900"
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>Butuh contoh? Lihat inspirasi</span>
          <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${showInspiration ? 'rotate-180' : ''}`} />
        </button>

        {showInspiration && (
          <div className="mt-3 bg-paper-50 rounded-3xl border-2 border-ink-900 shadow-sheet p-3.5 sm:p-5 sm-live-rise">
            {/* Category Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 mb-3">
              {PRESET_CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const isActive = selectedCategory === cat.id;
                return (
                  <button
                    type="button"
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs transition-all ${
                      isActive
                        ? 'sm-press bg-pine-900 text-white font-extrabold'
                        : 'bg-white text-ink-700 hover:text-ink-900 border border-ink-900/15 font-bold'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-marigold-300' : 'text-ink-500'}`} />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Simplified Template Cards: emoji + title only */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[320px] overflow-y-auto p-0.5">
              {filteredTemplates.map((tmpl, idx) => {
                const [emoji, ...titleParts] = tmpl.label.split(' ');
                const cleanTitle = titleParts.join(' ');
                const isSelected = goal === tmpl.goal;

                return (
                  <button
                    type="button"
                    key={`${tmpl.category}-${idx}`}
                    onClick={() => handleApplyTemplate(tmpl)}
                    className={`rounded-xl p-2.5 text-left flex items-center gap-2 transition-all ${
                      isSelected
                        ? 'sm-press bg-leaf-100 text-ink-900'
                        : 'sm-press-soft bg-white text-ink-900 hover:bg-paper-100'
                    }`}
                  >
                    <span className="w-8 h-8 rounded-lg border-2 border-ink-900 flex items-center justify-center text-base shrink-0 bg-paper-100">
                      {emoji}
                    </span>
                    <span className="text-xs font-bold leading-snug">{cleanTitle}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
