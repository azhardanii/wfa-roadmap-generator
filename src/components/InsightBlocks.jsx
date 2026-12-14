import React from 'react';
import { ChevronRight } from 'lucide-react';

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
export function InsightDropdown({ title, subtitle, open, onToggle, children, accent = 'leaf' }) {
  const accents = {
    leaf: 'border-leaf-500/50 bg-leaf-100/40',
    marigold: 'border-marigold-400/60 bg-marigold-100/40',
    lake: 'border-lake-300/70 bg-lake-100/40'
  };
  return (
    <div className={`rounded-2xl border-2 ${accents[accent] || accents.leaf}`}>
      <button
        type="button"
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
