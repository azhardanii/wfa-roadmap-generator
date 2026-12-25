import React from 'react';
import { Minus } from 'lucide-react';
import { growthStage, dayState, countOn, isDueOn, LAST_STAGE } from '../services/habits';
import { todayYMD } from '../services/timeframe';

const STAGE_NAMES = ['biji', 'tunas', 'daun', 'kuncup', 'mekar'];

function Pot({ wilted }) {
  return (
    <g>
      <path d="M12 33h24l-3 12H15z" className={wilted ? 'fill-ink-300' : 'fill-coral-500'} stroke="#10241D" strokeWidth="1.6" strokeLinejoin="round" />
      <rect x="10" y="30" width="28" height="5" rx="1.5" className={wilted ? 'fill-ink-200' : 'fill-coral-400'} stroke="#10241D" strokeWidth="1.6" />
      <ellipse cx="24" cy="30.5" rx="11" ry="1.6" fill="#5B3A29" />
    </g>
  );
}

function Leaf({ d, wilted }) {
  return <path d={d} className={wilted ? 'fill-ink-300' : 'fill-leaf-500'} stroke="#10241D" strokeWidth="1.3" strokeLinejoin="round" />;
}

export function HabitPlant({ stage = 0, wilted = false, className = 'w-12 h-12', title }) {
  const s = Math.max(0, Math.min(LAST_STAGE, stage));
  const stem = wilted ? 'stroke-ink-400' : 'stroke-leaf-700';
  return (
    <svg viewBox="0 0 48 48" className={className} role={title ? 'img' : undefined} aria-hidden={title ? undefined : 'true'} aria-label={title}>
      {s === 0 && <ellipse cx="24" cy="28.6" rx="3" ry="2" className={wilted ? 'fill-ink-400' : 'fill-marigold-700'} stroke="#10241D" strokeWidth="1.2" />}
      {s >= 1 && (
        <path
          d={wilted ? 'M24 30 C24 25 25 22 29 20' : s === 1 ? 'M24 30 V24' : s === 2 ? 'M24 30 V18' : 'M24 30 V13'}
          className={stem}
          strokeWidth="2.2"
          fill="none"
          strokeLinecap="round"
        />
      )}
      {s === 1 && (
        <>
          <Leaf wilted={wilted} d="M24 25 C20 25 18.5 22.5 19 21 C21.5 21 23.5 22.5 24 25 Z" />
          <Leaf wilted={wilted} d="M24 25 C28 25 29.5 22.5 29 21 C26.5 21 24.5 22.5 24 25 Z" />
        </>
      )}
      {s >= 2 && (
        <>
          <Leaf wilted={wilted} d="M24 24 C18 25 14.5 21 15 18 C19.5 18 23 20 24 24 Z" />
          <Leaf wilted={wilted} d="M24 21 C30 22 33.5 18 33 15 C28.5 15 25 17 24 21 Z" />
        </>
      )}
      {s === 3 && <path d="M24 14 C21 13 21 8.5 24 6.5 C27 8.5 27 13 24 14 Z" className={wilted ? 'fill-ink-300' : 'fill-coral-400'} stroke="#10241D" strokeWidth="1.3" strokeLinejoin="round" />}
      {s === 4 && (
        <g>
          {[0, 72, 144, 216, 288].map((deg) => (
            <ellipse key={deg} cx="24" cy="6.5" rx="3.6" ry="4.6" transform={`rotate(${deg} 24 11)`} className={wilted ? 'fill-ink-300' : 'fill-coral-400'} stroke="#10241D" strokeWidth="1.2" />
          ))}
          <circle cx="24" cy="11" r="3" className={wilted ? 'fill-ink-400' : 'fill-marigold-300'} stroke="#10241D" strokeWidth="1.2" />
        </g>
      )}
      <Pot wilted={wilted} />
    </svg>
  );
}

export function plantForDay(habit, ymd, today = todayYMD()) {
  const state = dayState(habit, ymd, today);
  const count = countOn(habit, ymd);
  return { state, count, stage: growthStage(count, habit.target), wilted: state === 'missed' };
}

export function HabitTapButton({ habit, today = todayYMD(), onTap, size = 'md' }) {
  const due = isDueOn(habit, today);
  const { state, count, stage } = plantForDay(habit, today, today);
  const done = state === 'done';
  const unit = habit.unit || 'kali';
  const sizes = { sm: 'w-10 h-10', md: 'w-14 h-14', lg: 'w-24 h-24' };
  if (!due) {
    const reason = habit.pausedFrom ? 'Sedang dijeda' : today > habit.end ? 'Periode selesai' : today < habit.start ? 'Belum mulai' : 'Libur hari ini';
    return (
      <div className="inline-flex items-center gap-2 text-ink-600">
        <HabitPlant stage={0} className={`${sizes[size]} opacity-60`} />
        <span className="text-[11px] font-bold">{reason}</span>
      </div>
    );
  }
  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={() => onTap(1)}
        disabled={done}
        aria-label={done ? `${habit.title}: target hari ini tercapai, ${count} dari ${habit.target}` : `Catat 1 ${unit} untuk ${habit.title}. Sekarang ${count} dari ${habit.target}`}
        className={`sm-press relative shrink-0 rounded-2xl border-2 flex items-center justify-center transition-colors ${done ? 'bg-leaf-100 border-leaf-600 cursor-default' : 'bg-white border-ink-900 hover:bg-marigold-100'} ${size === 'lg' ? 'w-28 h-28' : size === 'sm' ? 'w-12 h-12' : 'w-16 h-16'}`}
      >
        <span key={stage} className="sm-live-pop inline-flex">
          <HabitPlant stage={stage} className={sizes[size]} />
        </span>
      </button>
      <div className="min-w-0">
        <p className={`font-display font-extrabold tabular-nums leading-none ${size === 'lg' ? 'text-3xl' : 'text-base'} ${done ? 'text-leaf-700' : 'text-ink-900'}`}>
          {count}/{habit.target}
        </p>
        <p className="text-[11px] font-bold text-ink-600 mt-0.5">{done ? 'Mekar! Hari ini tuntas' : `${unit} · ${STAGE_NAMES[stage]}`}</p>
        {count > 0 && (
          <button type="button" onClick={() => onTap(-1)} className="mt-1 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-extrabold text-ink-600 hover:bg-paper-200 hover:text-ink-900" aria-label={`Batalkan 1 catatan ${habit.title}`}>
            <Minus className="w-3 h-3" aria-hidden="true" /> Batal 1
          </button>
        )}
      </div>
    </div>
  );
}

const STATE_LABEL = { done: 'tuntas', partial: 'sebagian', missed: 'bolong', open: 'belum dicatat', upcoming: 'nanti', off: 'tidak terjadwal' };

export function HabitStrip({ habit, days, today = todayYMD(), size = 'w-6 h-6' }) {
  return (
    <ol className="flex flex-wrap gap-0.5" aria-label="Riwayat hari terakhir">
      {days.map((ymd) => {
        const p = plantForDay(habit, ymd, today);
        return (
          <li key={ymd} title={`${ymd}: ${STATE_LABEL[p.state]}${p.count ? ` (${p.count}/${habit.target})` : ''}`} className={`rounded-md ${ymd === today ? 'ring-2 ring-marigold-400' : ''}`}>
            {p.state === 'off' ? (
              <span role="img" className={`${size} flex items-center justify-center`} aria-label={`${ymd} tidak terjadwal`}>
                <span className="w-1 h-1 rounded-full bg-ink-300" />
              </span>
            ) : (
              <HabitPlant stage={p.state === 'upcoming' ? 0 : p.stage} wilted={p.wilted} className={`${size} ${p.state === 'upcoming' ? 'opacity-40' : ''}`} title={`${ymd}: ${STATE_LABEL[p.state]}`} />
            )}
          </li>
        );
      })}
    </ol>
  );
}
