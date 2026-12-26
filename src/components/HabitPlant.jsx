import React from 'react';
import { Check, Undo2, X } from 'lucide-react';
import { dayState, isDueOn, habitStats, progressLabel, LAST_STAGE, STAGE_NAMES } from '../services/habits';
import { todayYMD } from '../services/timeframe';

const INK = '#10241D';

function Pot({ wilted }) {
  return (
    <g>
      <path d="M12 33h24l-3 12H15z" className={wilted ? 'fill-ink-300' : 'fill-coral-500'} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
      <rect x="10" y="30" width="28" height="5" rx="1.5" className={wilted ? 'fill-ink-200' : 'fill-coral-400'} stroke={INK} strokeWidth="1.6" />
      <ellipse cx="24" cy="30.5" rx="11" ry="1.6" fill="#5B3A29" />
    </g>
  );
}

function Leaf({ d, wilted }) {
  return <path d={d} className={wilted ? 'fill-ink-300' : 'fill-leaf-500'} stroke={INK} strokeWidth="1.3" strokeLinejoin="round" />;
}

export function HabitPlant({ stage = 0, wilted = false, className = 'w-12 h-12', title }) {
  const s = Math.max(0, Math.min(LAST_STAGE, stage));
  const stem = wilted ? 'stroke-ink-400' : 'stroke-leaf-700';
  const top = [30, 24, 19, 15, 12, 12][s];
  return (
    <svg viewBox="0 0 48 48" className={className} role={title ? 'img' : undefined} aria-hidden={title ? undefined : 'true'} aria-label={title}>
      {s === 0 && <ellipse cx="24" cy="28.6" rx="3" ry="2" className={wilted ? 'fill-ink-400' : 'fill-marigold-700'} stroke={INK} strokeWidth="1.2" />}
      {s >= 1 && <path d={`M24 30 V${top}`} className={stem} strokeWidth="2.2" fill="none" strokeLinecap="round" />}
      {s === 1 && (
        <>
          <Leaf wilted={wilted} d="M24 25 C20 25 18.5 22.5 19 21 C21.5 21 23.5 22.5 24 25 Z" />
          <Leaf wilted={wilted} d="M24 25 C28 25 29.5 22.5 29 21 C26.5 21 24.5 22.5 24 25 Z" />
        </>
      )}
      {s >= 2 && <Leaf wilted={wilted} d="M24 26 C18 27 14.5 23 15 20 C19.5 20 23 22 24 26 Z" />}
      {s >= 2 && <Leaf wilted={wilted} d="M24 23 C30 24 33.5 20 33 17 C28.5 17 25 19 24 23 Z" />}
      {s >= 3 && <Leaf wilted={wilted} d="M24 19 C19 19 16.5 15.5 17 13 C20.5 13.5 23.5 15.5 24 19 Z" />}
      {s === 4 && <path d="M24 13 C21 12 21 7.5 24 5.5 C27 7.5 27 12 24 13 Z" className={wilted ? 'fill-ink-300' : 'fill-coral-400'} stroke={INK} strokeWidth="1.3" strokeLinejoin="round" />}
      {s === 5 && (
        <g>
          {[0, 72, 144, 216, 288].map((deg) => (
            <ellipse key={deg} cx="24" cy="5.5" rx="3.6" ry="4.6" transform={`rotate(${deg} 24 10)`} className={wilted ? 'fill-ink-300' : 'fill-coral-400'} stroke={INK} strokeWidth="1.2" />
          ))}
          <circle cx="24" cy="10" r="3" className={wilted ? 'fill-ink-400' : 'fill-marigold-300'} stroke={INK} strokeWidth="1.2" />
        </g>
      )}
      <Pot wilted={wilted} />
    </svg>
  );
}

export function HabitProgress({ habit, stats, size = 'md' }) {
  const pct = stats.progressPct;
  return (
    <div className={size === 'lg' ? 'w-full' : 'min-w-0'}>
      <p className={`font-display font-extrabold tabular-nums leading-none ${size === 'lg' ? 'text-2xl' : 'text-sm'} ${stats.goalReached ? 'text-leaf-700' : 'text-ink-900'}`}>{progressLabel(habit, stats)}</p>
      <div className={`mt-1.5 h-2 rounded-full bg-paper-200 overflow-hidden ${size === 'lg' ? 'w-full' : 'w-28'}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`Progres ${habit.title}`}>
        <div className="h-full rounded-full bg-leaf-600 transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1 text-[11px] font-bold text-ink-600">
        {pct}% · {STAGE_NAMES[stats.stage]}
      </p>
    </div>
  );
}

export function HabitTapButton({ habit, today = todayYMD(), onTap, size = 'md' }) {
  const stats = habitStats(habit, today);
  const due = isDueOn(habit, today);
  const done = stats.todayDone;
  const plantSize = { sm: 'w-10 h-10', md: 'w-14 h-14', lg: 'w-28 h-28' }[size];
  const box = { sm: 'w-12 h-12', md: 'w-16 h-16', lg: 'w-32 h-32' }[size];
  const reason = habit.pausedFrom ? 'Sedang dijeda' : today > habit.end ? 'Periode selesai' : today < habit.start ? 'Belum mulai' : 'Tidak ada jadwal hari ini';
  const sessionText = `${habit.amount !== 1 || habit.unit ? `${habit.amount.toLocaleString('id-ID')}${habit.unit ? ` ${habit.unit}` : ''}` : 'sesi'}`;
  return (
    <div className={`flex items-center gap-3 ${size === 'lg' ? 'flex-wrap' : ''}`}>
      <button
        type="button"
        onClick={() => due && !done && onTap(1)}
        disabled={!due || done}
        aria-label={done ? `${habit.title}: sesi hari ini sudah dicatat` : due ? `Catat sesi hari ini untuk ${habit.title} (${sessionText})` : `${habit.title}: ${reason}`}
        className={`sm-press relative shrink-0 rounded-2xl border-2 flex items-center justify-center transition-colors ${box} ${done ? 'bg-leaf-100 border-leaf-600 cursor-default' : due ? 'bg-white border-ink-900 hover:bg-marigold-100' : 'bg-paper-100 border-ink-900/15 cursor-default'}`}
      >
        <span key={stats.stage} className="sm-live-pop inline-flex">
          <HabitPlant stage={stats.stage} className={plantSize} />
        </span>
        {done && (
          <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-leaf-700 border-2 border-ink-900 text-white flex items-center justify-center" aria-hidden="true">
            <Check className="w-3.5 h-3.5 stroke-[3]" />
          </span>
        )}
      </button>
      <div className="min-w-0">
        <HabitProgress habit={habit} stats={stats} size={size === 'lg' ? 'lg' : 'md'} />
        {due ? (
          done ? (
            <button type="button" onClick={() => onTap(-1)} className="mt-1 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-extrabold text-ink-600 hover:bg-paper-200 hover:text-ink-900" aria-label={`Batalkan catatan hari ini untuk ${habit.title}`}>
              <Undo2 className="w-3 h-3" aria-hidden="true" /> Hari ini tercatat · batalkan
            </button>
          ) : (
            <p className="mt-1 text-[11px] font-extrabold text-ink-800">Ketuk tanaman: {sessionText} hari ini</p>
          )
        ) : (
          <p className="mt-1 text-[11px] font-bold text-ink-600">{reason}</p>
        )}
      </div>
    </div>
  );
}

const STATE_LABEL = { done: 'tercatat', missed: 'bolong', open: 'belum dicatat', upcoming: 'nanti', off: 'tidak terjadwal' };

export function DayMark({ state, size = 'w-6 h-6' }) {
  if (state === 'done')
    return (
      <span className={`${size} rounded-full bg-leaf-600 border-2 border-ink-900 text-white flex items-center justify-center`} aria-hidden="true">
        <Check className="w-3/5 h-3/5 stroke-[3]" />
      </span>
    );
  if (state === 'missed')
    return (
      <span className={`${size} rounded-full bg-coral-100 border-2 border-coral-500 text-coral-600 flex items-center justify-center`} aria-hidden="true">
        <X className="w-3/5 h-3/5 stroke-[3]" />
      </span>
    );
  if (state === 'open') return <span className={`${size} rounded-full border-2 border-dashed border-ink-900 bg-white`} aria-hidden="true" />;
  if (state === 'upcoming') return <span className={`${size} rounded-full border-2 border-ink-900/25 bg-white/60`} aria-hidden="true" />;
  return (
    <span className={`${size} flex items-center justify-center`} aria-hidden="true">
      <span className="w-1 h-1 rounded-full bg-ink-300" />
    </span>
  );
}

export function HabitStrip({ habit, days, today = todayYMD(), size = 'w-5 h-5' }) {
  return (
    <ol className="flex flex-wrap gap-1" aria-label="Riwayat hari terakhir">
      {days.map((ymd) => {
        const state = dayState(habit, ymd, today);
        return (
          <li key={ymd} title={`${ymd}: ${STATE_LABEL[state]}`} aria-label={`${ymd}: ${STATE_LABEL[state]}`} className={`rounded-full ${ymd === today ? 'ring-2 ring-marigold-400 ring-offset-1' : ''}`}>
            <DayMark state={state} size={size} />
          </li>
        );
      })}
    </ol>
  );
}
