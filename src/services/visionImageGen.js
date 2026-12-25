// Vision board constants + ChatGPT image prompt builder.
import { STYLE_PRESETS } from './imageGen';

export const LIFE_AREAS = [
  { key: 'karier', label: 'Karier', emoji: '💼', suggestions: ['Naik jabatan atau pindah ke peran impian', 'Punya portofolio 5 proyek baru', 'Ikut 1 sertifikasi profesional', 'Bangun personal branding di LinkedIn'] },
  { key: 'keuangan', label: 'Keuangan', emoji: '💰', suggestions: ['Dana darurat 6x pengeluaran bulanan', 'Lunasi semua cicilan konsumtif', 'Investasi rutin setiap bulan', 'Punya penghasilan sampingan'] },
  { key: 'kesehatan', label: 'Kesehatan', emoji: '🏃', suggestions: ['Olahraga 3x seminggu', 'Lari 5 km tanpa berhenti', 'Tidur sebelum jam 23.00', 'Turun berat badan 5 kg secara sehat'] },
  { key: 'relasi', label: 'Relasi', emoji: '💞', suggestions: ['Quality time mingguan dengan keluarga', 'Telepon orang tua setiap minggu', 'Punya circle teman yang suportif', 'Belajar komunikasi yang lebih sehat'] },
  { key: 'belajar', label: 'Belajar', emoji: '📚', suggestions: ['Baca 12 buku setahun', 'Lancar bahasa Inggris percakapan', 'Selesaikan 1 kursus online', 'Belajar skill baru tiap kuartal'] },
  { key: 'travel', label: 'Travel', emoji: '✈️', suggestions: ['Liburan ke luar negeri pertama', 'Jelajah 3 kota baru di Indonesia', 'Solo trip akhir pekan', 'Naik gunung pertama'] },
  { key: 'spiritual', label: 'Spiritual', emoji: '🌙', suggestions: ['Ibadah lebih konsisten', 'Journaling syukur setiap malam', 'Meditasi 10 menit sehari', 'Rutin berbagi atau sedekah'] },
  { key: 'hobi', label: 'Hobi', emoji: '🎨', suggestions: ['Selesaikan 1 proyek kreatif', 'Belajar alat musik', 'Bikin konten rutin tiap minggu', 'Ikut komunitas hobi'] },
  { key: 'rumah', label: 'Rumah', emoji: '🏡', suggestions: ['Rapikan dan dekor ulang kamar', 'DP rumah pertama', 'Punya kebun kecil di rumah', 'Rutin decluttering bulanan'] }
];

export const AREA_LABELS = Object.fromEntries(LIFE_AREAS.map((a) => [a.key, a.label]));
export const areaByKey = (key) => LIFE_AREAS.find((a) => a.key === key);

export const CUSTOM_AREA_EMOJIS = ['⭐', '🎯', '🌻', '🐾', '🎮', '🍳', '🛠️', '🎵', '👶', '🌍', '⚽', '🧩'];
export const CUSTOM_AREA_MAX_LABEL = 24;
export const isCustomAreaKey = (key) => String(key || '').startsWith('custom-');

export function areaInfo(area) {
  const key = typeof area === 'string' ? area : area?.key;
  const base = areaByKey(key);
  if (base) return base;
  const label = String((typeof area === 'object' && area?.label) || '').trim();
  return { key, label: label || 'Area lain', emoji: (typeof area === 'object' && area?.emoji) || '⭐', suggestions: [], custom: true };
}

export const boardAreaInfo = (board, key) => areaInfo((board?.areas || []).find((a) => a.key === key) || key);

export function boardAreaLabels(board) {
  const out = { ...AREA_LABELS };
  for (const a of board?.areas || []) if (!areaByKey(a.key)) out[a.key] = areaInfo(a).label;
  return out;
}

export const PALETTES = [
  { name: 'Sunrise', colors: ['#FFD166', '#F08060', '#E05E3B', '#FFF1CC'] },
  { name: 'Forest', colors: ['#126646', '#45BF86', '#B5EAD0', '#FFFDF7'] },
  { name: 'Ocean', colors: ['#1E3A8A', '#3A98AD', '#93D3E0', '#F0F9FF'] },
  { name: 'Blush', colors: ['#F472B6', '#FBCFE8', '#FDE68A', '#FFF7ED'] },
  { name: 'Lavender', colors: ['#7C3AED', '#C4B5FD', '#F5F3FF', '#FDE68A'] },
  { name: 'Earth', colors: ['#8B3A2A', '#C2410C', '#E6DBC5', '#FAF5EA'] },
  { name: 'Mono', colors: ['#10241D', '#677A72', '#D9E0DB', '#FFFFFF'] },
  { name: 'Neon', colors: ['#22D3EE', '#A3E635', '#F472B6', '#111827'] }
];

export const PROMPT_QUESTIONS = [
  'Kalau tahun ini berjalan sempurna, kamu sedang di mana di bulan Desember?',
  'Apa satu hal yang ingin kamu banggakan ke dirimu sendiri akhir tahun nanti?',
  'Kebiasaan kecil apa yang kalau konsisten bakal mengubah segalanya?',
  'Siapa versi dirimu yang ingin kamu temui tahun depan?',
  'Apa yang ingin kamu berhenti lakukan tahun ini?',
  'Pengalaman baru apa yang bikin kamu deg-degan senang?'
];

export const VISION_MOODS = ['🔥', '🌱', '🌈', '🚀', '🧘', '💪', '✨', '🌊'];

export function createEmptyVision() {
  const now = new Date().toISOString();
  const nextYear = new Date().getMonth() >= 9 ? new Date().getFullYear() + 1 : new Date().getFullYear();
  return {
    id: `vision-${Date.now()}`,
    type: 'vision',
    title: `Vision ${nextYear}`,
    year: nextYear,
    areas: [],
    words: ['', '', ''],
    moodEmoji: '✨',
    photos: [],
    styleId: 'papercraft',
    palette: PALETTES[0],
    insights: [],
    folderId: null,
    isDraft: true,
    createdAt: now,
    updatedAt: now
  };
}

const MAX_URL_PROMPT = 1800;

export function buildVisionPrompt(board, { full = false } = {}) {
  const style = STYLE_PRESETS[board.styleId] || STYLE_PRESETS.papercraft;
  const colors = board.palette?.colors || PALETTES[0].colors;
  const words = (board.words || []).filter(Boolean);

  const areaLines = (board.areas || [])
    .map((a) => {
      const goals = (a.goals || []).filter((g) => (g.period || 'mendatang') !== 'lalu');
      if (!goals.length) return '';
      const label = areaInfo(a).label;
      return `- ${label}: ${goals.map((g) => g.text).join('; ')}`;
    })
    .filter(Boolean);

  const photoLines = (board.photos || [])
    .filter((p) => p.role !== 'lalu' && (p.extractedText || p.caption))
    .map((p) => `- ${p.caption || ''} ${p.extractedText ? `(${p.extractedText})` : ''}`.trim());

  const build = (maxGoalsPerArea) => {
    const lines = maxGoalsPerArea
      ? (board.areas || [])
          .map((a) => {
            const goals = (a.goals || []).filter((g) => (g.period || 'mendatang') !== 'lalu').slice(0, maxGoalsPerArea);
            if (!goals.length) return '';
            return `- ${AREA_LABELS[a.key] || a.key}: ${goals.map((g) => g.text).join('; ')}`;
          })
          .filter(Boolean)
      : areaLines;
    return [
      `Create a beautiful, inspiring vision board collage image titled "${board.title || 'My Vision Board'}"${board.year ? ` for the year ${board.year}` : ''}.`,
      words.length ? `Big hero words across the board: ${words.map((w) => `"${w}"`).join(', ')}.` : '',
      `The collage is organized into life-area tiles, each with symbolic imagery and a short handwritten-style caption:\n${lines.join('\n')}`,
      photoLines.length && (full || maxGoalsPerArea === 0) ? `Include visual elements inspired by:\n${photoLines.join('\n')}` : '',
      `Visual style: ${style.promptFragment}.`,
      `Color palette strictly based on: ${colors.join(', ')}.`,
      `Overall mood: ${board.moodEmoji || '✨'} optimistic, motivating, personal. Composition: portrait 4:5, layered polaroids, sticky notes, washi tape, small doodles, balanced spacing.`,
      'Keep text short and legible, no spelling errors, no watermark, no logo.'
    ]
      .filter(Boolean)
      .join('\n\n');
  };

  if (full) return build(0);
  let prompt = build(0);
  for (const n of [4, 3, 2, 1]) {
    if (prompt.length <= MAX_URL_PROMPT) break;
    prompt = build(n);
  }
  return prompt.length > MAX_URL_PROMPT ? `${prompt.slice(0, MAX_URL_PROMPT - 3)}...` : prompt;
}

// ---------- Readable colors on any palette ----------

function luminance(hex) {
  const m = String(hex || '').replace('#', '').match(/^([0-9a-f]{6}|[0-9a-f]{3})$/i);
  if (!m) return 1;
  const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a, b) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

const INK = '#10241D';
const PAPER = '#FFFDF7';

/** Plain ink or paper, whichever reads better on `bg`. */
export const textOn = (bg) => (contrastRatio(INK, bg) >= contrastRatio(PAPER, bg) ? INK : PAPER);

/**
 * Most expressive palette color that is still readable on `bg` (WCAG >= min),
 * falling back to ink/paper when no palette color qualifies.
 */
export function readableAccent(bg, candidates = [], min = 4.5) {
  const ok = candidates.filter(Boolean).map((c) => ({ c, r: contrastRatio(c, bg) })).filter((x) => x.r >= min);
  return ok.length ? ok[0].c : textOn(bg);
}
