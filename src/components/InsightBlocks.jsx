import React, { useState } from 'react';
import { ChevronRight, ChevronDown } from 'lucide-react';

// Shared building blocks for rendering parsed AI insight JSON in the papercraft style.

export function InsightSection({ icon: Icon, title, tone = 'paper', children }) {
  const tones = {
    paper: 'bg-white border-ink-900/15',
    leaf: 'bg-leaf-100/70 border-leaf-500/40',
    marigold: 'bg-marigold-100/80 border-marigold-400/50',
    coral: 'bg-coral-100/70 border-coral-300/60',
    lake: 'bg-lake-100/70 border-lake-300/60'
  };
  return (
    <div className={`rounded-2xl border-2 p-3 ${tones[tone] || tones.paper}`}>
      <div className="flex items-center gap-1.5 mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-ink-600">
        {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
        <span>{title}</span>
      </div>
      <div className="text-xs sm:text-[13px] text-ink-800 leading-relaxed">{children}</div>
    </div>
  );
}

export function InsightList({ items, marker = '•' }) {
  if (!items?.length) return null;
  return (
    <ul className="space-y-1">
      {items.map((it, i) => (
        <li key={i} className="flex gap-2">
          <span className="font-extrabold text-ink-500 shrink-0">{marker === 'num' ? `${i + 1}.` : marker}</span>
          <span>{it}</span>
        </li>
      ))}
    </ul>
  );
}

const SCORE_BANDS = [
  { min: 80, bar: 'bg-leaf-700', chip: 'bg-leaf-700 text-white' },
  { min: 60, bar: 'bg-leaf-500', chip: 'bg-leaf-100 text-leaf-700 border border-leaf-500' },
  { min: 40, bar: 'bg-marigold-400', chip: 'bg-marigold-100 text-marigold-700 border border-marigold-400' },
  { min: 0, bar: 'bg-coral-500', chip: 'bg-coral-100 text-coral-600 border border-coral-300' }
];

export const SCORE_LABELS = {
  realism: {
    title: 'Skor realistis',
    labels: ['Sangat realistis', 'Cukup realistis', 'Perlu penyesuaian', 'Perlu dirombak'],
    meaning: 'Seberapa masuk akal semua impian ini dicapai dalam setahun dengan waktu dan tenaga yang wajar.'
  },
  roadmaps: {
    title: 'Skor kemajuan',
    labels: ['Sesuai jalur', 'Cukup terjaga', 'Sebagian tertinggal', 'Banyak yang tertinggal'],
    meaning: 'Seberapa sesuai kemajuan roadmap dari vision ini dibanding jadwalnya.'
  },
  habit: {
    title: 'Skor habit',
    labels: ['Sesuai jalur', 'Cukup terjaga', 'Mulai tertinggal', 'Perlu strategi baru'],
    meaning: 'Gabungan konsistensi jadwal yang sudah lewat, cukup tidaknya sisa jadwal untuk target, dan tren beberapa minggu terakhir.'
  },
  global: {
    title: 'Skor periode ini',
    labels: ['Sangat baik', 'Baik', 'Mulai jalan', 'Perlu perhatian'],
    meaning: 'Gabungan konsistensi, tugas yang selesai, dan ketepatan jadwal di periode yang dipilih.'
  }
};

export function scoreBand(score) {
  const n = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
  const idx = SCORE_BANDS.findIndex((b) => n >= b.min);
  return { n, idx, ...SCORE_BANDS[idx] };
}

export function scoreLabel(score, kind = 'realism') {
  return (SCORE_LABELS[kind] || SCORE_LABELS.realism).labels[scoreBand(score).idx];
}

export function ScoreMeter({ score, kind = 'realism', reason }) {
  const [open, setOpen] = useState(false);
  const meta = SCORE_LABELS[kind] || SCORE_LABELS.realism;
  const band = scoreBand(score);
  const ranges = ['80-100', '60-79', '40-59', '0-39'];
  return (
    <div className="rounded-2xl border-2 border-ink-900/15 bg-white p-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <p className="leading-none" aria-label={`${meta.title} ${band.n} dari 100, ${meta.labels[band.idx]}`}>
          <span className="font-display text-3xl font-extrabold text-ink-900">{band.n}</span>
          <span className="text-sm font-extrabold text-ink-600">/100</span>
        </p>
        <span className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold ${band.chip}`}>{meta.labels[band.idx]}</span>
        <span className="text-[10px] font-extrabold uppercase tracking-wider text-ink-600">{meta.title}</span>
      </div>
      <div className="relative mt-2.5 h-2.5 rounded-full bg-paper-200 overflow-hidden" aria-hidden="true">
        <div className="absolute inset-y-0 left-0 flex w-full">
          <span className="w-[40%] bg-coral-100" />
          <span className="w-[20%] bg-marigold-100" />
          <span className="w-[20%] bg-leaf-100" />
          <span className="w-[20%] bg-leaf-200" />
        </div>
        <div className={`absolute inset-y-0 left-0 rounded-full ${band.bar}`} style={{ width: `${band.n}%` }} />
      </div>
      {reason && <p className="mt-2 text-xs font-semibold text-ink-800 leading-relaxed">{reason}</p>}
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-extrabold text-ink-700 hover:text-ink-900">
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" /> Cara membaca skor
      </button>
      {open && (
        <div className="mt-1.5 space-y-1.5">
          <p className="text-[11px] font-semibold text-ink-700">{meta.meaning}</p>
          <ul className="grid gap-1">
            {meta.labels.map((label, i) => (
              <li key={label} className={`flex items-center gap-2 text-[11px] font-bold ${i === band.idx ? 'text-ink-900' : 'text-ink-600'}`}>
                <span className={`w-2.5 h-2.5 rounded-full ${SCORE_BANDS[i].bar}`} aria-hidden="true" />
                <span className="w-14 tabular-nums">{ranges[i]}</span>
                <span>{label}</span>
                {i === band.idx && <span className="text-[10px] font-extrabold text-ink-900">← kamu di sini</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function ScoreBadge({ score, label = 'Skor' }) {
  const color = score >= 75 ? 'bg-leaf-400' : score >= 50 ? 'bg-marigold-300' : 'bg-coral-300';
  return (
    <div className={`inline-flex flex-col items-center justify-center w-16 h-16 rounded-2xl border-2 border-ink-900 shadow-edge-sm ${color} shrink-0`}>
      <span className="font-display text-xl font-extrabold leading-none text-ink-900">{score}</span>
      <span className="text-[9px] font-extrabold uppercase tracking-wider text-ink-800">{label}</span>
    </div>
  );
}

const REALISM_STYLE = {
  realistis: 'bg-leaf-100 text-leaf-700 border-leaf-500',
  menantang: 'bg-marigold-100 text-marigold-700 border-marigold-400',
  'kurang realistis': 'bg-coral-100 text-coral-600 border-coral-300'
};

export function RealismBadge({ value }) {
  return (
    <span className={`whitespace-nowrap px-2 py-0.5 rounded-full border text-[10px] font-extrabold capitalize ${REALISM_STYLE[value] || REALISM_STYLE.menantang}`}>
      {value}
    </span>
  );
}

/** Collapsible dropdown used to store insights on a card. */
export function InsightDropdown({ id, title, subtitle, open, onToggle, children, accent = 'leaf' }) {
  const accents = {
    leaf: 'border-leaf-500/50 bg-leaf-100/40',
    marigold: 'border-marigold-400/60 bg-marigold-100/40',
    lake: 'border-lake-300/70 bg-lake-100/40'
  };
  return (
    <div id={id} className={`rounded-2xl border-2 ${accents[accent] || accents.leaf}`}>
      <button
        type="button"
        data-reveal-focus
        onClick={onToggle}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left"
      >
        <span className="min-w-0">
          <span className="block text-xs font-extrabold text-ink-900 truncate">{title}</span>
          {subtitle && <span className="block text-[11px] font-semibold text-ink-500 truncate">{subtitle}</span>}
        </span>
        <ChevronRight className={`w-4 h-4 text-ink-600 shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && <div className="px-3 pb-3 space-y-2 sm-enter">{children}</div>}
    </div>
  );
}

export const formatInsightDate = (iso) =>
  new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
