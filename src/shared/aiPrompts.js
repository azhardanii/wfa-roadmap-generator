import { cleanTimeframe, describePace, diffDays, formatDate, formatRange, parseYMD, toYMD } from '../services/timeframe.js';

export const MOODS = [
  { id: 'sedih', emoji: '😢', label: 'Sedih' },
  { id: 'lelah', emoji: '😩', label: 'Melelahkan' },
  { id: 'jengkel', emoji: '😤', label: 'Menjengkelkan' },
  { id: 'senang', emoji: '🙂', label: 'Senang' },
  { id: 'gembira', emoji: '🤩', label: 'Gembira banget' },
  { id: 'lovely', emoji: '🥰', label: 'Lovely' }
];

export const moodById = (id) => MOODS.find((m) => m.id === id) || null;

export class AiInputError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AiInputError';
    this.statusCode = 413;
  }
}

const BASE_RULES = `ATURAN WAJIB:
- Jawab dalam bahasa Indonesia yang hangat, jujur, praktis, dan mudah dipahami orang awam.
- DILARANG memakai tanda pisah panjang (— atau –). Pakai koma, titik, atau tanda hubung biasa.
- Jangan mengarang data yang tidak diberikan. Kalau data kurang, katakan dengan jujur.
- Respons HANYA JSON valid murni, tanpa teks pembuka/penutup, tanpa markdown.`;

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const text = (v, max) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, max);

function clamp(value, limits, depth = 0) {
  if (depth > limits.depth) throw new AiInputError('Data permintaan terlalu dalam.');
  if (typeof value === 'string') {
    if (value.length > limits.string) throw new AiInputError(`Teks terlalu panjang (maksimal ${limits.string.toLocaleString('id-ID')} karakter per isian).`);
    return value;
  }
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'boolean' || value == null) return value ?? null;
  if (Array.isArray(value)) {
    if (value.length > limits.array) throw new AiInputError(`Daftar terlalu panjang (maksimal ${limits.array} isi).`);
    return value.map((v) => clamp(v, limits, depth + 1));
  }
  if (isObj(value)) {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (k.length > 60) continue;
      out[k] = clamp(v, limits, depth + 1);
    }
    return out;
  }
  return null;
}

function requireText(value, label, max) {
  const t = typeof value === 'string' ? value.trim() : '';
  if (!t) throw new AiInputError(`${label} wajib diisi.`);
  if (t.length > max) throw new AiInputError(`${label} maksimal ${max.toLocaleString('id-ID')} karakter.`);
  return t;
}

function optionalText(value, label, max) {
  const t = typeof value === 'string' ? value.trim() : '';
  if (t.length > max) throw new AiInputError(`${label} maksimal ${max.toLocaleString('id-ID')} karakter.`);
  return t;
}

function todayOf(input) {
  const server = toYMD(new Date());
  const given = typeof input?.today === 'string' && parseYMD(input.today) ? input.today : null;
  return given && Math.abs(diffDays(server, given)) <= 1 ? given : server;
}

function buildRoadmap(input) {
  const goal = requireText(input.goal, 'Tujuan', 400);
  const finish = optionalText(input.finishLine, 'Garis finish', 600);
  const context = optionalText(input.context, 'Konteks', 6000);
  const note = optionalText(input.note, 'Catatan', 2000);
  const detailLevel = ['ringkas', 'standar', 'mendalam'].includes(input.detailLevel) ? input.detailLevel : 'standar';
  const tf = cleanTimeframe(input.timeframe);
  const legacyTimeframe = typeof input.timeframe === 'string' ? text(input.timeframe, 60) : '';

  const targetStepsCount = detailLevel === 'ringkas' ? '5 langkah' : detailLevel === 'mendalam' ? '8 hingga 9 langkah' : '6 hingga 7 langkah';
  const finishSchema = finish ? '' : '\n  "finishLine": "Indikator berhasil yang konkret dan terukur, 1 kalimat",';
  const timeRules = tf
    ? `
8. Jangka waktu roadmap TEPAT ${tf.days} hari kalender, dari ${formatDate(tf.start)} sampai ${formatDate(tf.end)}. Isi "durationDays" (bilangan bulat hari) untuk tiap langkah, dan JUMLAH seluruh durationDays HARUS sama dengan ${tf.days}. Sesuaikan ambisi dan jumlah tugas dengan waktu yang tersedia: kalau waktunya pendek, fokus ke hasil paling penting yang realistis dicapai dalam ${tf.days} hari.`
    : '';
  const finishRule = finish
    ? ''
    : `
9. Pengguna belum menulis garis finish. Tentukan sendiri "finishLine" yang konkret, terukur, dan realistis untuk jangka waktunya.`;

  const systemInstruction = `Kamu adalah perencana langkah hidup dan strategi tujuan yang ramah, praktis, dan mudah dipahami siapa saja.
Tugasmu adalah mengubah input pengguna ("Apa yang ingin dilakukan" dan "Seperti apa garis finish-nya") menjadi roadmap terstruktur yang jelas, realistis, membumi, dan bebas dari istilah teknis yang membingungkan jika topiknya bersifat umum.

ATURAN WAJIB:
1. Bahasa: Gunakan bahasa yang sama dengan input pengguna (jika Indonesia, jawab dalam bahasa Indonesia yang hangat, lugas, dan mudah dipraktikkan orang awam).
2. Tanda Baca: DILARANG menggunakan tanda pisah panjang atau long dash (— atau –). Gunakan tanda koma, titik, atau tanda hubung biasa (-) bila diperlukan.
3. Format: Kamu HARUS merespons HANYA dengan JSON valid murni tanpa teks pembuka atau penutup.
4. Skema JSON harus tepat seperti ini:
{
  "title": "Judul roadmap yang memikat dan spesifik",
  "summary": "Ringkasan strategi 1-2 kalimat padat yang menjelaskan arah eksekusi",${finishSchema}
  "steps": [
    {
      "id": "step-1",
      "title": "Nama langkah tindakan konkret",
      "duration": "Estimasi durasi (misal: '2 Minggu' atau '5 Hari')",${tf ? '\n      "durationDays": 14,' : ''}
      "description": "Deskripsi singkat 1-2 kalimat tentang fokus dan tujuan langkah ini",
      "tasks": [
        { "id": "t1-1", "text": "Aksi spesifik yang bisa dicentang", "completed": false, "habit": false }
      ]
    }
  ]
}
5. Jumlah langkah: buat tepat ${targetStepsCount}.
6. Tugas per langkah: buat 3 sampai 5 aksi checklist per langkah.
7. Setiap tugas harus berupa kata kerja tindakan nyata yang langsung bisa dikerjakan hari ini.${timeRules}${finishRule}
10. Jika ada KONTEKS atau CATATAN PENGGUNA, pakai untuk menyesuaikan titik awal, batasan, dan tingkat kesulitan. Catatan pengguna lebih penting daripada asumsi umum.
11. Isi "habit": true HANYA untuk tugas yang sifatnya berulang sepanjang fasenya (contoh: "Upload 1 konten tiap hari", "Lari 3x seminggu", "Baca 10 halaman tiap malam"). Tugas sekali selesai (contoh: "Daftar kursus", "Beli sepatu lari") tetap "habit": false. Tulis tugas habit dengan frekuensi dan jumlah yang jelas. Tidak semua langkah perlu punya tugas habit.`;

  const userPrompt = `Tujuan / Apa yang ingin dicapai:
"${goal}"

Garis Finish / Indikator Berhasil:
${finish ? `"${finish}"` : '(belum ditulis, tentukan sendiri)'}
${tf ? `Jangka Waktu: ${formatDate(tf.start)} sampai ${formatDate(tf.end)} (${tf.days} hari)` : legacyTimeframe ? `Target Jangka Waktu: ${legacyTimeframe}` : ''}
${context ? `\nKONTEKS:\n${context}\n` : ''}${note ? `\nCATATAN PENGGUNA:\n"${note}"\n` : ''}
Buat roadmap JSON sesuai instruksi sekarang.`;

  return `${systemInstruction}\n\n${userPrompt}`;
}

const HABIT_SCHEMA = `{
  "title": "Nama habit singkat, kata kerja, maksimal 60 karakter",
  "why": "1 kalimat kenapa habit ini mendorong tujuannya",
  "tip": "1 kalimat cara paling mudah menjalankannya",
  "schedule": { "kind": "daily|weekly|monthly|dates", "weekdays": [1,3,5], "monthDays": [1,15], "dates": ["YYYY-MM-DD"] },
  "amount": 1,
  "unit": "satuan, contoh: km, halaman, konten, menit",
  "goalTotal": 150
}`;

const HABIT_RULES = `ATURAN HABIT:
- User mencatat habit dengan SATU ketukan per jadwal. "amount" = jumlah yang dikerjakan dalam satu sesi itu, "unit" satuannya. Contoh "upload 5 konten tiap hari" berarti amount 5, unit "konten", kind "daily".
- "goalTotal" WAJIB diisi angka: target akumulasi seluruh periode. Bila tujuannya punya angka total (contoh "lari total 202,7 km di 2027") pakai angka itu: goalTotal 202.7, unit "km", amount misalnya 10 per sesi. Kalau tidak ada angka total, isi amount x jumlah sesi di jadwal sepanjang periode. Pastikan jumlah sesi di jadwal x amount cukup untuk mencapai goalTotal dalam periodenya.
- "weekly" pakai "weekdays" (1 = Senin sampai 7 = Minggu). "monthly" pakai "monthDays" (1-31). "dates" hanya kalau memang tanggal tertentu. Kosongkan array yang tidak dipakai.
- Pilih frekuensi yang realistis dipertahankan, bukan yang paling ambisius.
- Bahasa Indonesia yang hangat dan lugas. DILARANG memakai tanda pisah panjang (— atau –).
- Balas HANYA JSON valid tanpa teks lain.`;

function buildHabitFromTask(input) {
  const task = requireText(input.task, 'Tugas', 400);
  const step = optionalText(input.stepTitle, 'Fase', 200);
  const stepDesc = optionalText(input.stepDescription, 'Deskripsi fase', 600);
  const goal = optionalText(input.goal, 'Tujuan', 400);
  const start = optionalText(input.start, 'Mulai', 10);
  const end = optionalText(input.end, 'Selesai', 10);
  return `Kamu membantu mengubah satu tugas roadmap yang sifatnya berulang menjadi habit harian yang bisa dilacak.

Tujuan roadmap: ${goal ? `"${goal}"` : '-'}
Fase: ${step ? `"${step}"` : '-'}${stepDesc ? ` (${stepDesc})` : ''}
Tugas: "${task}"
Periode habit: ${start && end ? `${formatDate(start)} sampai ${formatDate(end)}` : 'sesuai fase'}

Ambil frekuensi dan jumlah dari teks tugas bila ada. Kalau tidak ada, tentukan yang paling masuk akal untuk fase ini.

${HABIT_RULES}

Skema JSON:
${HABIT_SCHEMA}`;
}

function buildHabitsFromGoal(input) {
  const goal = requireText(input.goal, 'Impian', 400);
  const context = optionalText(input.context, 'Konteks', 6000);
  const note = optionalText(input.note, 'Catatan', 2000);
  const tf = cleanTimeframe(input.timeframe);
  return `Kamu membantu merealisasikan satu impian di vision board lewat habit harian yang bisa dilacak.

Impian: "${goal}"
${tf ? `Periode habit: ${formatDate(tf.start)} sampai ${formatDate(tf.end)} (${tf.days} hari)` : ''}
${context ? `
KONTEKS VISION:
${context}
` : ''}${note ? `
CATATAN PENGGUNA:
"${note}"
` : ''}
Buat habit SECUKUPNYA untuk mewujudkan impian ini: paling sedikit 1, paling banyak 4. Kalau 1 habit sudah cukup, buat 1 saja. Setiap habit HARUS langsung mendorong impian di atas, jangan menambah habit umum yang tidak berhubungan. Hindari habit yang saling tumpang tindih.

${HABIT_RULES}

Skema JSON:
{ "habits": [ ${HABIT_SCHEMA} ] }`;
}

function buildRefineStep(input) {
  const step = isObj(input.step) ? input.step : {};
  const goal = optionalText(input.goal, 'Tujuan', 400);
  const action = ['expand', 'simplify', 'add_tasks'].includes(input.action) ? input.action : 'add_tasks';
  const tasks = Array.isArray(step.tasks) ? step.tasks : [];
  let instruction;
  if (action === 'expand') {
    instruction = `Pecah langkah berikut menjadi lebih detail dengan sub-tugas yang lebih spesifik, taktis, dan terurai. Pertahankan konteks tujuan umum: "${goal}".`;
  } else if (action === 'simplify') {
    instruction = `Sederhanakan langkah berikut agar lebih ringkas, fokus hanya pada hal paling esensial (3 tugas kunci saja). Pertahankan konteks tujuan umum: "${goal}".`;
  } else {
    instruction = 'Tambahkan 2-3 tugas checklist relevan baru untuk memperkuat langkah ini.';
  }
  return `${instruction}
Pastikan bahasa mudah dipahami dan JANGAN gunakan tanda pisah panjang (— atau –).
Langkah saat ini:
Judul: ${text(step.title, 300)}
Deskripsi: ${text(step.description, 1200)}
Durasi: ${text(step.duration, 60)}
Tugas saat ini: ${tasks.map((t) => `- ${text(t?.text, 400)}`).join('\n')}

Keluarkan HANYA JSON dengan format:
{
  "title": "string (opsional update)",
  "description": "string",
  "duration": "string",
  "tasks": [
    { "text": "string", "completed": false }
  ]
}`;
}

function buildPhaseInsight(input) {
  const roadmap = isObj(input.roadmap) ? input.roadmap : {};
  const today = todayOf(input);
  const steps = Array.isArray(roadmap.steps) ? roadmap.steps : [];
  const idx = steps.findIndex((s) => s?.id === input.stepId);
  if (idx < 0) throw new AiInputError('Fase tidak ditemukan.');
  const step = steps[idx];
  const next = steps[idx + 1] || null;
  const moodInfo = moodById(input.mood);
  const note = optionalText(input.note, 'Catatan', 2000);
  const phaseHabits = (Array.isArray(input.habitTracker) ? input.habitTracker : []).slice(0, 10);

  const overview = steps
    .map((s, i) => {
      const total = s.tasks?.length || 0;
      const done = s.tasks?.filter((t) => t.completed).length || 0;
      const pct = total ? Math.round((done / total) * 100) : 0;
      const plan = s.plannedStart && s.plannedEnd ? `, jadwal ${formatRange(s.plannedStart, s.plannedEnd)}` : '';
      return `${i + 1}. ${s.title} (${s.duration || '-'}${plan}) : ${done}/${total} tugas (${pct}%)${i === idx ? '  <= FASE YANG BARU DISELESAIKAN' : ''}`;
    })
    .join('\n');

  const prevInsights = (step.insights || [])
    .slice(-2)
    .map((ins) => `- ${moodById(ins.mood)?.label || ins.mood}: ${ins.note || '(tanpa catatan)'}`)
    .join('\n');

  const finishedOn = parseYMD(input.finishedOn) ? input.finishedOn : today;
  const phaseTiming = step.plannedEnd
    ? `Fase ini dijadwalkan ${formatRange(step.plannedStart, step.plannedEnd)} dan selesai ${formatDate(finishedOn)}, jadi ${(() => {
        const d = diffDays(step.plannedEnd, finishedOn);
        return d > 0 ? `terlambat ${d} hari` : d < 0 ? `lebih cepat ${-d} hari` : 'tepat waktu';
      })()}.`
    : '';

  return `Kamu adalah coach progres pribadi yang empatik dan sangat praktis.
User baru saja menyelesaikan seluruh checklist pada satu fase roadmap-nya. Berikan insight yang akurat berdasarkan data roadmap, progres checklist, dan perasaan serta kendala yang user tulis.

${BASE_RULES}

DATA ROADMAP
Tujuan: ${roadmap.goal || roadmap.title}
Garis finish: ${roadmap.finishLine || '-'}
Ringkasan: ${roadmap.summary || '-'}

PROGRES SEMUA FASE
${overview}

JADWAL & KECEPATAN
${describePace(roadmap, today)}
${phaseTiming}

FASE YANG BARU SELESAI: "${step.title}"
Deskripsi: ${step.description || '-'}
Tugas yang dicentang:
${(step.tasks || []).map((t) => `- ${t.text}`).join('\n')}

PERASAAN USER SAAT MENYELESAIKAN FASE INI: ${moodInfo ? `${moodInfo.emoji} ${moodInfo.label}` : 'tidak dipilih'}
CERITA / KENDALA USER: ${note ? `"${note}"` : '(user tidak menulis catatan)'}
${phaseHabits.length ? `
HABIT DARI FASE INI (kepatuhan, bolong, streak):
${JSON.stringify(phaseHabits)}
Sebut konsistensi habit ini dalam evaluasi, dan kalau ada yang sering bolong beri saran untuk fase berikutnya.` : ''}
${prevInsights ? `\nCatatan perasaan sebelumnya di fase ini:\n${prevInsights}` : ''}

${next
  ? `FASE BERIKUTNYA: "${next.title}" (${next.duration || '-'})
Deskripsi: ${next.description || '-'}
Tugas fase berikutnya:
${(next.tasks || []).map((t) => `- ${t.text}`).join('\n')}`
  : 'Ini adalah FASE TERAKHIR. Fokuskan strategi pada cara menjaga dan merayakan hasil.'}

Hubungkan kendala dan perasaan user secara langsung dengan strategi. Pertimbangkan JADWAL: kalau user tertinggal, beri strategi mengejar yang realistis (atau sarankan menyesuaikan target) sesuai sisa hari; kalau lebih cepat, sarankan cara memanfaatkan waktu ekstra. Kalau user lelah atau sedih, sarankan cara menurunkan beban tanpa mengorbankan target. Kalau user senang, sarankan cara menjaga momentum.

Skema JSON:
{
  "headline": "1 kalimat inti insight, personal",
  "progressReading": "2-3 kalimat membaca posisi progres user di roadmap secara keseluruhan, termasuk apakah sesuai jadwal",
  "moodResponse": "1-2 kalimat menanggapi perasaan user dengan empati yang tulus, bukan klise",
  "whatWentWell": ["hal yang berhasil di fase ini", "..."],
  "challengeAnalysis": "analisis akar kendala user (atau kosong jika tidak ada kendala)",
  "nextPhaseStrategy": [ { "task": "nama tugas fase berikutnya / fokus", "tip": "strategi konkret menyelesaikannya mengingat kendala user" } ],
  "quickWins": ["aksi kecil < 15 menit yang bisa dilakukan hari ini", "..."],
  "encouragement": "1 kalimat penyemangat penutup"
}
whatWentWell 2-3 poin, nextPhaseStrategy 2-4 poin, quickWins 2-3 poin.`;
}

function buildVisionInsight(input) {
  const board = isObj(input.board) ? input.board : {};
  const areaLabels = isObj(input.areaLabels) ? input.areaLabels : {};
  const focusAreaKey = typeof input.focusAreaKey === 'string' ? input.focusAreaKey : null;
  const images = Array.isArray(input.imagesMeta) ? input.imagesMeta : [];
  const areas = (Array.isArray(board.areas) ? board.areas : []).filter((a) => !focusAreaKey || a.key === focusAreaKey);
  const fmtGoals = (period) =>
    areas
      .map((a) => {
        const goals = (a.goals || []).filter((g) => (g.period || 'mendatang') === period);
        if (!goals.length) return '';
        return `[${areaLabels[a.key] || a.key}]\n${goals
          .map((g) => `- (${g.kind || 'resolusi'}${period === 'lalu' ? `, status: ${g.status || 'belum'}` : ''}) ${g.text}`)
          .join('\n')}`;
      })
      .filter(Boolean)
      .join('\n');

  const futureGoals = fmtGoals('mendatang');
  const pastGoals = focusAreaKey ? '' : fmtGoals('lalu');
  const pastPhotos = images.filter((i) => i.role === 'lalu').length;
  const futurePhotos = images.filter((i) => i.role === 'mendatang').length;
  const hasPast = Boolean(pastGoals) || pastPhotos > 0;
  const hasFuture = Boolean(futureGoals) || futurePhotos > 0;
  const wantCompare = !focusAreaKey && hasPast && hasFuture;

  const photoList = images
    .map((img, i) => `Gambar #${i + 1} (photoId: ${img.photoId}) = ${img.role === 'lalu' ? 'resolusi/catatan tahun LALU' : img.role === 'mendatang' ? 'resolusi tahun MENDATANG' : 'foto inspirasi'}${img.caption ? `, keterangan: ${img.caption}` : ''}`)
    .join('\n');

  return `Kamu adalah life coach yang jujur dan realistis, ahli goal setting (SMART) dan psikologi kebiasaan.
Nilai apakah wishlist dan resolusi user realistis untuk ${board.year || 'tahun depan'}.${wantCompare ? ' User juga memberi data resolusi tahun lalu, jadi BANDINGKAN keduanya.' : ''}

${BASE_RULES}

VISION BOARD: "${board.title || 'Vision Board'}" untuk tahun ${board.year || '-'}
Kata kunci tahun ini: ${(board.words || []).filter(Boolean).join(', ') || '-'}

GOAL MENDATANG:
${futureGoals || '(belum ada goal tertulis, baca dari foto jika ada)'}
${pastGoals ? `\nRESOLUSI TAHUN LALU (dengan status):\n${pastGoals}` : ''}
${photoList ? `\nFOTO TERLAMPIR (urutan sama dengan gambar yang dikirim):\n${photoList}\nBaca tulisan tangan di foto. Tulis ulang isinya di photoReadings dan perlakukan sebagai goal.` : ''}

Penilaian realisme: "realistis" = jelas, terukur, waktunya cukup. "menantang" = mungkin tapi butuh strategi/komitmen besar. "kurang realistis" = terlalu kabur, terlalu banyak, atau tidak masuk akal untuk 1 tahun. Pertimbangkan juga BEBAN TOTAL semua goal sekaligus.

Skema JSON:
{
  "overallScore": 0-100,
  "scoreReason": "1 kalimat: kenapa skornya segini dan 1 hal yang paling cepat menaikkannya (80-100 sangat realistis, 60-79 cukup realistis, 40-59 perlu penyesuaian, di bawah 40 perlu dirombak)",
  "verdict": "2 kalimat kesimpulan jujur",
  "photoReadings": [ { "photoId": "id", "extractedText": "isi tulisan yang terbaca" } ],
  "perGoal": [ { "goal": "teks goal", "realism": "realistis|menantang|kurang realistis", "reason": "alasan singkat", "smarterVersion": "versi goal yang lebih spesifik & terukur" } ],
  ${wantCompare ? `"comparison": {
    "achievedPatterns": "pola dari resolusi yang tercapai",
    "missedPatterns": "pola dari resolusi yang gagal/terbengkalai",
    "carriedOver": ["resolusi lama yang muncul lagi tahun ini"],
    "growth": "perkembangan yang terlihat dari tahun lalu ke tahun ini",
    "caution": "peringatan agar kegagalan lama tidak terulang"
  },` : ''}
  "topActions": ["3 aksi prioritas untuk memulai"]
}
${photoList ? '' : 'photoReadings berisi array kosong.'}`;
}

function buildGlobalInsight(input) {
  const today = todayOf(input);
  const rangeLabel = optionalText(input.rangeLabel, 'Rentang', 80) || 'semua waktu';
  const aggregate = isObj(input.aggregate) ? input.aggregate : {};
  const roadmapDetails = Array.isArray(input.roadmapDetails) ? input.roadmapDetails : [];
  const habits = isObj(input.habits) ? input.habits : null;
  const habitTracker = (Array.isArray(input.habitTracker) ? input.habitTracker : []).slice(0, 30);
  const recentLog = (Array.isArray(input.recentLog) ? input.recentLog : []).slice(0, 40).map((l) => text(l, 300));
  return `Kamu adalah analis produktivitas pribadi dan coach yang suportif, teliti, dan jujur.
Ini ANALISIS MENDALAM berbayar (user membayar 10 Energy), jadi jawaban harus jauh lebih tajam dan lengkap daripada ringkasan biasa: setiap kesimpulan wajib berdasar angka atau fakta dari data, sebut nama roadmap dan fase secara spesifik, dan setiap saran harus bisa langsung dikerjakan.
Analisis seluruh aktivitas user di aplikasi perencana roadmap & vision board pada rentang: ${rangeLabel}. Hari ini ${formatDate(today)}.
Data di bawah adalah agregat statistik ditambah detail per roadmap. Tarik pola yang berguna, cari akar masalah bila progres lambat, evaluasi tiap roadmap, dan susun rencana 7 hari ke depan yang realistis sesuai jam dan hari aktif user.
Setiap roadmap punya "pace" (status jadwal: lebih cepat, sesuai jadwal, tertinggal, lewat tenggat, selesai, atau tanpa jadwal), jangka waktu, target waktu (%) dan sisa hari. Pakai ini untuk menilai apakah user on-track, sebut roadmap yang tertinggal atau lewat tenggat secara spesifik, dan beri saran yang sesuai sisa waktunya.

${BASE_RULES}

DATA AGREGAT (JSON):
${JSON.stringify(aggregate, null, 2)}
${
  roadmapDetails.length
    ? `
DETAIL PER ROADMAP (JSON, progres per fase, jadwal, perasaan dan catatan user):
${JSON.stringify(roadmapDetails, null, 2)}`
    : ''
}
${
  habits && habits.totalActions
    ? `
DATA KEBIASAAN DARI LOG AKTIVITAS (JSON, dihitung langsung dari catatan setiap aksi user di app, objektif):
${JSON.stringify({ ...habits, byHour: undefined, byType: undefined }, null, 2)}
Distribusi aksi per jam (indeks 0-23): ${JSON.stringify(habits.byHour)}

LOG AKTIVITAS TERBARU (maks 40, terbaru dulu):
${recentLog.join('\n')}

Analisis kebiasaan user HANYA dari data di atas: kapan biasanya aktif, ritme mingguan, konsistensi, kebiasaan menunda/mengubah durasi/menghapus, kapan paling sering menyelesaikan tugas. Prediksi pola ke depan secara objektif (sebut angka dari data sebagai dasar), jangan menebak hal yang tidak ada datanya.`
    : ''
}
${
  habitTracker.length
    ? `
HABIT YANG DILACAK USER (JSON: jadwal, kepatuhan %, hari tuntas, hari bolong, streak, tanggal bolong terakhir):
${JSON.stringify(habitTracker, null, 2)}
Bahas habit ini secara spesifik: mana yang konsisten, mana yang sering bolong dan di hari apa, kaitkan dengan roadmap asalnya, lalu beri 1 saran konkret per habit yang bermasalah. Hari yang bolong tidak bisa diulang, jadi fokus ke cara menjaga sisa periodenya.`
    : ''
}

Skema JSON:
{
  "headline": "1 kalimat ringkasan periode ini",
  "score": 0-100,
  "scoreReason": "1 kalimat: kenapa skornya segini dan 1 hal yang paling cepat menaikkannya (80-100 sangat baik, 60-79 baik, 40-59 mulai jalan, di bawah 40 perlu perhatian)",
  "highlights": ["pencapaian penting", "..."],
  "patterns": ["pola kebiasaan/ritme yang terlihat dari data", "..."],
  "moodStory": "cerita singkat perasaan user berdasarkan distribusi mood dan catatan kendala (kosong jika tidak ada data mood)",
  "stalledItems": [ { "title": "judul roadmap/vision yang macet", "suggestion": "cara menghidupkannya lagi" } ],
  "visionProgress": "komentar progres vision board (kosong jika tidak ada)",
  "nextFocus": ["fokus prioritas berikutnya", "..."],
  "perRoadmap": [ { "title": "judul roadmap persis dari data", "verdict": "aman|perlu perhatian|kritis|selesai", "evidence": "1-2 kalimat bukti dari angka (progres, jadwal, hari tanpa aktivitas)", "nextAction": "1 aksi konkret berikutnya, sebut tugas atau fasenya" } ],
  "rootCauses": ["akar masalah yang paling mungkin menghambat progres, dengan bukti dari data", "..."],
  "weekPlan": [ { "day": "Senin|Selasa|Rabu|Kamis|Jumat|Sabtu|Minggu", "focus": "tugas atau fase spesifik yang dikerjakan hari itu", "why": "alasan singkat, misalnya jam aktif atau tenggat" } ],
  "celebrate": ["pencapaian kecil yang layak dirayakan, spesifik", "..."],
  "habits": {
    "rhythm": "1-2 kalimat ritme pemakaian (jam & hari paling aktif, konsistensi) dengan angka dari data",
    "patterns": ["pola kebiasaan objektif + angka pendukung", "..."],
    "prediction": "prediksi pola minggu-minggu ke depan bila kebiasaan ini berlanjut, berdasarkan data",
    "risks": ["kebiasaan yang berisiko menggagalkan target", "..."],
    "experiments": ["eksperimen kecil yang bisa dicoba minggu ini, sesuai jam/hari aktif user", "..."]
  }
}
highlights 3-5, patterns 3-5, nextFocus 3 poin. perRoadmap berisi SEMUA roadmap di DETAIL PER ROADMAP (urut dari yang paling butuh perhatian). rootCauses 2-3, weekPlan 5-7 hari mulai besok, celebrate 1-3. habits.patterns 2-4, risks 1-3, experiments 2-3. Jika data log aktivitas tidak ada, isi habits dengan string/array kosong. Jika tidak ada roadmap, isi perRoadmap dan weekPlan dengan array kosong.`;
}

function buildVisionRoadmapsInsight(input) {
  const today = todayOf(input);
  const board = isObj(input.board) ? input.board : {};
  const roadmaps = Array.isArray(input.roadmaps) ? input.roadmaps : [];
  const goalsWithoutRoadmap = Array.isArray(input.goalsWithoutRoadmap) ? input.goalsWithoutRoadmap : [];
  return `Kamu adalah coach strategi hidup yang jujur, tajam, dan suportif.
User punya vision board dan beberapa roadmap yang dibuat dari goal di vision board itu. Evaluasi TIAP roadmap secara akurat berdasarkan data jadwal, progres tugas, dan perasaan user. Lalu nilai keseimbangan keseluruhan vision board.

${BASE_RULES}
- Hari ini ${formatDate(today)}. Pakai angka pace (hari berjalan, target waktu vs progres tugas) sebagai dasar penilaian, jangan menebak.

VISION BOARD: "${board.title || 'Vision Board'}" tahun ${board.year || '-'}
Kata kunci: ${(board.words || []).filter(Boolean).join(', ') || '-'}

ROADMAP (JSON):
${JSON.stringify(roadmaps, null, 2)}

GOAL YANG BELUM PUNYA ROADMAP:
${goalsWithoutRoadmap.length ? goalsWithoutRoadmap.map((g) => `- [${g.area}] ${g.text}`).join('\n') : '(semua goal sudah punya roadmap)'}

Skema JSON:
{
  "headline": "1 kalimat kesimpulan kondisi vision board ini",
  "overallScore": 0-100,
  "scoreReason": "1 kalimat: kenapa skornya segini dan 1 hal yang paling cepat menaikkannya (80-100 sesuai jalur, 60-79 cukup terjaga, 40-59 sebagian tertinggal, di bawah 40 banyak yang tertinggal)",
  "perRoadmap": [
    {
      "roadmapId": "id persis dari data",
      "title": "judul roadmap",
      "paceStatus": "belum mulai|lebih cepat|sesuai jadwal|tertinggal|lewat tenggat|selesai|tanpa jadwal",
      "evaluation": "2 kalimat evaluasi akurat berdasarkan angka",
      "risk": "risiko terbesar roadmap ini (kosong jika aman)",
      "nextAction": "1 aksi konkret berikutnya",
      "adjustTimeframe": "saran penyesuaian jangka waktu jika perlu, kosong jika tidak perlu"
    }
  ],
  "areaBalance": "komentar keseimbangan antar area hidup dan beban total",
  "goalsWithoutRoadmap": [ { "goal": "teks goal", "suggestion": "perlu roadmap sekarang, nanti, atau cukup kebiasaan kecil" } ],
  "priorities": ["3 prioritas minggu ini lintas roadmap"]
}
perRoadmap wajib berisi SEMUA roadmap di data, urut dari yang paling butuh perhatian.`;
}

function buildReschedule(input) {
  const roadmap = isObj(input.roadmap) ? input.roadmap : {};
  const today = todayOf(input);
  const steps = Array.isArray(roadmap.steps) ? roadmap.steps : [];
  const pending = steps.filter((s) => (s.tasks || []).some((t) => !t.completed));
  if (!pending.length) throw new AiInputError('Semua fase sudah selesai, jadwal tidak perlu disusun ulang.');
  const tf = roadmap.timeframe;
  const notes = steps.flatMap((s) => (s.insights || []).map((i) => `- ${s.title}: ${moodById(i.mood)?.label || i.mood}${i.note ? `, "${String(i.note).slice(0, 160)}"` : ''}`)).slice(-4);
  const phases = steps
    .map((s, i) => {
      const t = s.tasks || [];
      const left = t.filter((x) => !x.completed);
      return `${i + 1}. [id: ${s.id}] "${s.title}" ${t.length - left.length}/${t.length} tugas selesai${s.plannedEnd ? `, jadwal ${formatRange(s.plannedStart, s.plannedEnd)}` : ''}${left.length ? `\n   Sisa tugas: ${left.map((x) => x.text).join('; ')}` : ' (SELESAI)'}`;
    })
    .join('\n');

  return `Kamu adalah perencana jadwal pribadi yang realistis dan suportif.
User tertinggal dari jadwal roadmap-nya. Evaluasi kenapa, lalu susun ulang jadwal fase yang BELUM selesai mulai hari ini supaya realistis dan tetap memotivasi.

${BASE_RULES}

Tujuan: ${roadmap.goal || roadmap.title}
Garis finish: ${roadmap.finishLine || '-'}
Hari ini: ${today} (${formatDate(today)})
Jangka waktu sekarang: ${tf?.start || '-'} sampai ${tf?.end || '-'}
${describePace(roadmap, today)}

FASE:
${phases}
${notes.length ? `\nPerasaan dan catatan user di fase sebelumnya:\n${notes.join('\n')}` : ''}

Pilih salah satu keputusan:
- "perpanjang": geser tanggal selesai ke belakang secukupnya (jangan berlebihan) kalau sisa tugas tidak masuk akal dikerjakan sampai tanggal selesai sekarang.
- "padatkan": tanggal selesai tetap, durasi fase yang tersisa dibagi ulang dan beri saran memangkas atau menggabung tugas.
Tanggal selesai baru minimal ${today} dan formatnya YYYY-MM-DD.

Skema JSON:
{
  "evaluation": "2-3 kalimat jujur kenapa jadwal tertinggal, berdasarkan angka di atas",
  "decision": "perpanjang|padatkan",
  "newEndDate": "YYYY-MM-DD",
  "steps": [ { "id": "id fase persis dari data, hanya fase yang belum selesai", "durationDays": 7, "focus": "1 kalimat fokus fase ini di jadwal baru" } ],
  "tips": ["saran praktis supaya jadwal baru terkejar", "..."]
}
steps wajib berisi semua fase yang belum selesai sesuai urutan. tips 2-3 poin.`;
}

function buildHabitInsight(input) {
  const habit = isObj(input.habit) ? input.habit : {};
  const stats = isObj(input.stats) ? input.stats : {};
  const title = requireText(habit.title, 'Nama habit', 200);
  const today = todayOf(input);
  const weekdays = (Array.isArray(input.weekdays) ? input.weekdays : []).slice(0, 7);
  const recent = (Array.isArray(input.recent) ? input.recent : []).slice(-42);
  const prev = optionalText(input.previousHeadline, 'Insight sebelumnya', 400);
  const note = optionalText(input.note, 'Catatan', 1000);
  return `Kamu adalah coach kebiasaan yang jujur, hangat, dan sangat praktis.
User melacak satu habit dengan SATU ketukan per jadwal. Tiap sesi yang tercatat menambah "jumlah per sesi" ke total. Hari terjadwal yang lewat tanpa dicatat = bolong dan terkunci.
Evaluasi progres habit ini dari data di bawah, baca pola bolongnya, lalu susun strategi supaya targetnya tercapai sebelum periode habis.

${BASE_RULES}

HABIT
Nama: ${title}
Kenapa penting: ${text(habit.why, 400) || '-'}
Jadwal: ${text(habit.schedule, 200) || '-'}
Jumlah per sesi: ${text(habit.amount, 40)} ${text(habit.unit, 24)}
Target total: ${habit.goalTotal ? `${text(habit.goalTotal, 40)} ${text(habit.unit, 24)}` : 'tidak ada, target = semua jadwal tercatat'}
Periode: ${text(habit.start, 10)} sampai ${text(habit.end, 10)}
Hari ini: ${today} (${formatDate(today)})
Status: ${text(habit.status, 40)}${habit.source ? `\nAsal: ${text(habit.source, 300)}` : ''}

ANGKA
${JSON.stringify(stats)}

BOLONG PER HARI DALAM SEMINGGU (jadwal yang sudah lewat)
${JSON.stringify(weekdays)}

JEJAK 6 MINGGU TERAKHIR (done = tercatat, missed = bolong, open = hari ini belum, upcoming = nanti)
${JSON.stringify(recent)}
${prev ? `\nInsight sebelumnya: "${prev}". Bandingkan apakah ada perbaikan sejak itu.` : ''}
${note ? `\nCERITA / KENDALA USER: "${note}"` : ''}

Cara menilai "score" (0-100): gabungan konsistensi jadwal yang sudah lewat, apakah sisa jadwal masih cukup untuk target, dan tren beberapa minggu terakhir. Habit yang belum mulai atau baru 1-2 jadwal: nilai dari kelayakan rencananya dan katakan datanya masih sedikit.
Kalau sisa jadwal tidak cukup (lihat sessionsLeft vs remaining), WAJIB beri "adjustment" yang membuat target masuk akal: naikkan jumlah per sesi, tambah hari, atau sarankan menurunkan target. Kalau rencana sudah aman, "adjustment.needed" false.
Strategi harus menyebut hari atau pola nyata dari data (contoh: hari Sabtu paling sering bolong), bukan saran umum.

Skema JSON:
{
  "score": 0,
  "scoreReason": "1 kalimat kenapa skornya segitu dan apa yang paling cepat menaikkannya",
  "headline": "1 kalimat inti, personal",
  "progressReading": "2-3 kalimat membaca posisi progres terhadap target dan sisa waktu",
  "pattern": "1-2 kalimat pola bolong atau pola berhasil yang terlihat di data",
  "strategy": [ { "title": "nama strategi singkat", "detail": "langkah konkret menjalankannya" } ],
  "adjustment": { "needed": false, "reason": "kenapa perlu atau tidak perlu diubah", "amount": null, "weekdays": [] },
  "todayAction": "1 aksi kecil yang bisa dilakukan hari ini",
  "encouragement": "1 kalimat penyemangat penutup"
}
strategy 2-4 poin. adjustment.amount = jumlah per sesi baru (angka) atau null kalau tidak diubah. adjustment.weekdays = hari jadwal mingguan baru (1 = Senin sampai 7 = Minggu) atau [] kalau jadwal tidak diubah.`;
}

const LIMITS = { string: 6000, array: 120, depth: 10 };

export const AI_ACTIONS = {
  roadmap: { build: buildRoadmap, temperature: 0.4, maxInput: 16000, maxImages: 0 },
  refine_step: { build: buildRefineStep, temperature: 0.3, maxInput: 16000, maxImages: 0 },
  phase_insight: { build: buildPhaseInsight, temperature: 0.55, maxInput: 80000, maxImages: 0 },
  vision_insight: { build: buildVisionInsight, temperature: 0.45, maxInput: 40000, maxImages: 4 },
  global_insight: { build: buildGlobalInsight, temperature: 0.45, maxInput: 160000, maxImages: 0 },
  vision_roadmaps_insight: { build: buildVisionRoadmapsInsight, temperature: 0.4, maxInput: 100000, maxImages: 0 },
  reschedule: { build: buildReschedule, temperature: 0.3, maxInput: 80000, maxImages: 0 },
  habit_from_task: { build: buildHabitFromTask, temperature: 0.3, maxInput: 8000, maxImages: 0 },
  habits_from_goal: { build: buildHabitsFromGoal, temperature: 0.4, maxInput: 16000, maxImages: 0 },
  habit_insight: { build: buildHabitInsight, temperature: 0.45, maxInput: 20000, maxImages: 0 }
};

export function buildAiRequest(action, rawInput, images = []) {
  const spec = AI_ACTIONS[action];
  if (!spec) throw new AiInputError(`Aksi AI tidak dikenal: ${action || '(kosong)'}`);
  if (!isObj(rawInput)) throw new AiInputError('Data permintaan AI tidak valid.');
  const size = JSON.stringify(rawInput).length;
  if (size > spec.maxInput) throw new AiInputError(`Data terlalu besar untuk aksi ini (${Math.ceil(size / 1000)} KB, maksimal ${spec.maxInput / 1000} KB).`);
  const count = Array.isArray(images) ? images.length : 0;
  if (count > spec.maxImages) throw new AiInputError(spec.maxImages ? `Maksimal ${spec.maxImages} foto per permintaan.` : 'Aksi ini tidak menerima foto.');
  const input = clamp(rawInput, LIMITS);
  return { prompt: spec.build(input), temperature: spec.temperature, responseMimeType: 'application/json' };
}

