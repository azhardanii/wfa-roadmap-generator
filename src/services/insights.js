// AI insight prompts (Gemini via /api/gemini): per-phase insight, vision board realism check,
// and global activity summary. All responses are strict JSON parsed by parseJSONLoose.
import { callAIProxy } from './aiClient';
import { addDays, diffDays, describePace, computePace, formatDate, formatRange, formatTimeframe, parseYMD, todayYMD, toYMD } from './timeframe';

export const MOODS = [
  { id: 'sedih', emoji: '😢', label: 'Sedih' },
  { id: 'lelah', emoji: '😩', label: 'Melelahkan' },
  { id: 'jengkel', emoji: '😤', label: 'Menjengkelkan' },
  { id: 'senang', emoji: '🙂', label: 'Senang' },
  { id: 'gembira', emoji: '🤩', label: 'Gembira banget' },
  { id: 'lovely', emoji: '🥰', label: 'Lovely' }
];

export const moodById = (id) => MOODS.find((m) => m.id === id) || null;

const BASE_RULES = `ATURAN WAJIB:
- Jawab dalam bahasa Indonesia yang hangat, jujur, praktis, dan mudah dipahami orang awam.
- DILARANG memakai tanda pisah panjang (— atau –). Pakai koma, titik, atau tanda hubung biasa.
- Jangan mengarang data yang tidak diberikan. Kalau data kurang, katakan dengan jujur.
- Respons HANYA JSON valid murni, tanpa teks pembuka/penutup, tanpa markdown.`;

export function parseJSONLoose(text) {
  if (!text || typeof text !== 'string') throw new Error('Respons AI kosong.');
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]);
    throw new Error('Gagal membaca format JSON dari AI. Silakan coba kembali.');
  }
}

async function callAI({ action, prompt, temperature = 0.5, images }) {
  const data = await callAIProxy({ action, prompt, temperature, images });
  return { result: parseJSONLoose(data.text), modelUsed: data.modelUsed || '' };
}

const asArray = (v) => (Array.isArray(v) ? v.filter(Boolean) : v ? [v] : []);
const asText = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v));

// ---------------- Phase insight ----------------

export async function getPhaseInsight({ roadmap, stepId, mood, note }) {
  const steps = roadmap.steps || [];
  const idx = steps.findIndex((s) => s.id === stepId);
  if (idx < 0) throw new Error('Fase tidak ditemukan.');
  const step = steps[idx];
  const next = steps[idx + 1] || null;
  const moodInfo = moodById(mood);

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

  const completedDates = (step.tasks || []).map((t) => t.completedAt).filter(Boolean).sort();
  const finishedOn = completedDates.length ? toYMD(new Date(completedDates[completedDates.length - 1])) : todayYMD();
  const phaseTiming = step.plannedEnd
    ? `Fase ini dijadwalkan ${formatRange(step.plannedStart, step.plannedEnd)} dan selesai ${formatDate(finishedOn)}, jadi ${(() => {
        const d = diffDays(step.plannedEnd, finishedOn);
        return d > 0 ? `terlambat ${d} hari` : d < 0 ? `lebih cepat ${-d} hari` : 'tepat waktu';
      })()}.`
    : '';

  const prompt = `Kamu adalah coach progres pribadi yang empatik dan sangat praktis.
User baru saja menyelesaikan seluruh checklist pada satu fase roadmap-nya. Berikan insight yang akurat berdasarkan data roadmap, progres checklist, dan perasaan serta kendala yang user tulis.

${BASE_RULES}

DATA ROADMAP
Tujuan: ${roadmap.goal || roadmap.title}
Garis finish: ${roadmap.finishLine || '-'}
Ringkasan: ${roadmap.summary || '-'}

PROGRES SEMUA FASE
${overview}

JADWAL & KECEPATAN
${describePace(roadmap)}
${phaseTiming}

FASE YANG BARU SELESAI: "${step.title}"
Deskripsi: ${step.description || '-'}
Tugas yang dicentang:
${(step.tasks || []).map((t) => `- ${t.text}`).join('\n')}

PERASAAN USER SAAT MENYELESAIKAN FASE INI: ${moodInfo ? `${moodInfo.emoji} ${moodInfo.label}` : 'tidak dipilih'}
CERITA / KENDALA USER: ${note?.trim() ? `"${note.trim()}"` : '(user tidak menulis catatan)'}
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

  const { result, modelUsed } = await callAI({ action: 'phase_insight', prompt, temperature: 0.55 });
  return {
    result: {
      headline: asText(result.headline),
      progressReading: asText(result.progressReading),
      moodResponse: asText(result.moodResponse),
      whatWentWell: asArray(result.whatWentWell).map(asText),
      challengeAnalysis: asText(result.challengeAnalysis),
      nextPhaseStrategy: asArray(result.nextPhaseStrategy).map((s) =>
        typeof s === 'string' ? { task: s, tip: '' } : { task: asText(s.task), tip: asText(s.tip) }
      ),
      quickWins: asArray(result.quickWins).map(asText),
      encouragement: asText(result.encouragement),
      isLastPhase: !next
    },
    modelUsed
  };
}

// ---------------- Vision board insight ----------------

export async function getVisionInsight({ board, areaLabels = {}, images = [], focusAreaKey = null }) {
  const areas = (board.areas || []).filter((a) => !focusAreaKey || a.key === focusAreaKey);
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

  const prompt = `Kamu adalah life coach yang jujur dan realistis, ahli goal setting (SMART) dan psikologi kebiasaan.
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

  const { result, modelUsed } = await callAI({
    action: 'vision_insight',
    prompt,
    temperature: 0.45,
    images: images.map(({ mimeType, data }) => ({ mimeType, data }))
  });

  const cmp = result.comparison;
  return {
    result: {
      overallScore: Math.max(0, Math.min(100, Number(result.overallScore) || 0)),
      verdict: asText(result.verdict),
      photoReadings: asArray(result.photoReadings).map((p) => ({
        photoId: asText(p.photoId),
        extractedText: asText(p.extractedText)
      })),
      perGoal: asArray(result.perGoal).map((g) => ({
        goal: asText(g.goal),
        realism: ['realistis', 'menantang', 'kurang realistis'].includes(g.realism) ? g.realism : 'menantang',
        reason: asText(g.reason),
        smarterVersion: asText(g.smarterVersion)
      })),
      comparison:
        wantCompare && cmp && typeof cmp === 'object'
          ? {
              achievedPatterns: asText(cmp.achievedPatterns),
              missedPatterns: asText(cmp.missedPatterns),
              carriedOver: asArray(cmp.carriedOver).map(asText),
              growth: asText(cmp.growth),
              caution: asText(cmp.caution)
            }
          : null,
      topActions: asArray(result.topActions).map(asText),
      focusAreaKey
    },
    modelUsed
  };
}

// ---------------- Global insight ----------------

export async function getGlobalInsight({ rangeLabel, aggregate, habits = null, recentLog = [], roadmapDetails = [] }) {
  const today = todayYMD();
  const prompt = `Kamu adalah analis produktivitas pribadi dan coach yang suportif, teliti, dan jujur.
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

Skema JSON:
{
  "headline": "1 kalimat ringkasan periode ini",
  "score": 0-100,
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

  const { result, modelUsed } = await callAI({ action: 'global_insight', prompt, temperature: 0.45 });
  return {
    result: {
      headline: asText(result.headline),
      score: Math.max(0, Math.min(100, Number(result.score) || 0)),
      highlights: asArray(result.highlights).map(asText),
      patterns: asArray(result.patterns).map(asText),
      moodStory: asText(result.moodStory),
      stalledItems: asArray(result.stalledItems).map((s) =>
        typeof s === 'string' ? { title: s, suggestion: '' } : { title: asText(s.title), suggestion: asText(s.suggestion) }
      ),
      visionProgress: asText(result.visionProgress),
      nextFocus: asArray(result.nextFocus).map(asText),
      perRoadmap: asArray(result.perRoadmap)
        .map((r) => ({ title: asText(r.title), verdict: asText(r.verdict), evidence: asText(r.evidence), nextAction: asText(r.nextAction) }))
        .filter((r) => r.title),
      rootCauses: asArray(result.rootCauses).map(asText),
      weekPlan: asArray(result.weekPlan)
        .map((d) => ({ day: asText(d.day), focus: asText(d.focus), why: asText(d.why) }))
        .filter((d) => d.focus),
      celebrate: asArray(result.celebrate).map(asText),
      habits: {
        rhythm: asText(result.habits?.rhythm),
        patterns: asArray(result.habits?.patterns).map(asText),
        prediction: asText(result.habits?.prediction),
        risks: asArray(result.habits?.risks).map(asText),
        experiments: asArray(result.habits?.experiments).map(asText)
      }
    },
    modelUsed
  };
}

// ---------------- Vision roadmaps evaluation ----------------

const PACE_STATUSES = ['belum mulai', 'lebih cepat', 'sesuai jadwal', 'tertinggal', 'lewat tenggat', 'selesai', 'tanpa jadwal'];

/** Compact, prompt-ready snapshot of one roadmap linked to a vision goal. */
export function summarizeRoadmapForAI(roadmap, { goalText = '', areaLabel = '' } = {}, today = todayYMD()) {
  const steps = roadmap.steps || [];
  const tasks = steps.flatMap((s) => s.tasks || []);
  const done = tasks.filter((t) => t.completed).length;
  const pace = computePace(roadmap, today);
  const lastDone = tasks.map((t) => t.completedAt).filter(Boolean).sort().pop();
  const lastActivity = lastDone || roadmap.updatedAt;
  const idleDays = lastActivity ? Math.max(0, diffDays(toYMD(new Date(lastActivity)), today)) : null;
  const moods = steps.flatMap((s) => (s.insights || []).map((i) => ({ phase: s.title, mood: moodById(i.mood)?.label || i.mood, note: i.note })));
  return {
    roadmapId: roadmap.id,
    title: roadmap.title,
    goal: goalText || roadmap.goal,
    area: areaLabel,
    finishLine: roadmap.finishLine || '',
    timeframe: pace ? formatTimeframe(roadmap.timeframe) : 'belum diatur',
    pace: pace
      ? { status: pace.status, hariBerjalan: pace.elapsedDays, totalHari: pace.days, sisaHari: pace.remainingDays, targetWaktuPct: pace.expectedPct, progresTugasPct: pace.actualPct }
      : { status: 'tanpa jadwal', progresTugasPct: tasks.length ? Math.round((done / tasks.length) * 100) : 0 },
    tugas: `${done}/${tasks.length}`,
    fase: steps.map((s) => {
      const t = s.tasks || [];
      const d = t.filter((x) => x.completed).length;
      return `${s.title}: ${d}/${t.length}${s.plannedEnd ? ` (jadwal s/d ${formatDate(s.plannedEnd)})` : ''}`;
    }),
    hariSejakAktivitasTerakhir: idleDays,
    catatanAwal: roadmap.userNote || '',
    perasaanPerFase: moods.slice(-4)
  };
}

export async function getVisionRoadmapsInsight({ board, roadmaps, goalsWithoutRoadmap = [] }) {
  const today = todayYMD();
  const prompt = `Kamu adalah coach strategi hidup yang jujur, tajam, dan suportif.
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

  const { result, modelUsed } = await callAI({ action: 'vision_roadmaps_insight', prompt, temperature: 0.4 });
  const known = new Map(roadmaps.map((r) => [r.roadmapId, r]));
  return {
    result: {
      headline: asText(result.headline),
      overallScore: Math.max(0, Math.min(100, Number(result.overallScore) || 0)),
      perRoadmap: asArray(result.perRoadmap)
        .map((r) => {
          const src = known.get(asText(r.roadmapId)) || roadmaps.find((x) => x.title === asText(r.title));
          return {
            roadmapId: src?.roadmapId || '',
            title: src?.title || asText(r.title),
            goal: src?.goal || '',
            paceStatus: PACE_STATUSES.includes(r.paceStatus) ? r.paceStatus : src?.pace?.status || 'tanpa jadwal',
            evaluation: asText(r.evaluation),
            risk: asText(r.risk),
            nextAction: asText(r.nextAction),
            adjustTimeframe: asText(r.adjustTimeframe)
          };
        })
        .filter((r) => r.title),
      areaBalance: asText(result.areaBalance),
      goalsWithoutRoadmap: asArray(result.goalsWithoutRoadmap).map((g) =>
        typeof g === 'string' ? { goal: g, suggestion: '' } : { goal: asText(g.goal), suggestion: asText(g.suggestion) }
      ),
      priorities: asArray(result.priorities).map(asText),
      evaluatedAt: today
    },
    modelUsed
  };
}

export async function getRescheduleAI({ roadmap }) {
  const today = todayYMD();
  const steps = roadmap.steps || [];
  const pending = steps.filter((s) => (s.tasks || []).some((t) => !t.completed));
  if (!pending.length) throw new Error('Semua fase sudah selesai, jadwal tidak perlu disusun ulang.');
  const tf = roadmap.timeframe;
  const notes = steps.flatMap((s) => (s.insights || []).map((i) => `- ${s.title}: ${moodById(i.mood)?.label || i.mood}${i.note ? `, "${i.note.slice(0, 160)}"` : ''}`)).slice(-4);
  const phases = steps
    .map((s, i) => {
      const t = s.tasks || [];
      const left = t.filter((x) => !x.completed);
      return `${i + 1}. [id: ${s.id}] "${s.title}" ${t.length - left.length}/${t.length} tugas selesai${s.plannedEnd ? `, jadwal ${formatRange(s.plannedStart, s.plannedEnd)}` : ''}${left.length ? `\n   Sisa tugas: ${left.map((x) => x.text).join('; ')}` : ' (SELESAI)'}`;
    })
    .join('\n');

  const prompt = `Kamu adalah perencana jadwal pribadi yang realistis dan suportif.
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

  const { result, modelUsed } = await callAI({ action: 'reschedule', prompt, temperature: 0.3 });
  const ids = new Set(pending.map((s) => s.id));
  const planSteps = asArray(result.steps)
    .map((s) => ({ id: asText(s.id), durationDays: Math.max(1, Math.round(Number(s.durationDays) || 0)), focus: asText(s.focus) }))
    .filter((s) => ids.has(s.id));
  const minEnd = addDays(today, Math.max(0, pending.length - 1));
  const rawEnd = asText(result.newEndDate);
  let newEnd = parseYMD(rawEnd) ? rawEnd : tf?.end || minEnd;
  if (diffDays(minEnd, newEnd) < 0) newEnd = minEnd;
  const maxEnd = addDays(today, 730);
  if (diffDays(newEnd, maxEnd) < 0) newEnd = maxEnd;
  return {
    result: {
      evaluation: asText(result.evaluation),
      decision: result.decision === 'padatkan' ? 'padatkan' : 'perpanjang',
      newEndDate: newEnd,
      steps: planSteps,
      tips: asArray(result.tips).map(asText)
    },
    modelUsed
  };
}
