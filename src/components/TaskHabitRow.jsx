import React from 'react';
import { Loader2, Sprout, ExternalLink } from 'lucide-react';
import EnergyCost from './EnergyCost';
import { HabitTapButton } from './HabitPlant';
import { habitStats, formatSchedule } from '../services/habits';
import { todayYMD } from '../services/timeframe';

export default function TaskHabitRow({ task, habit, busy, onAction, onTapHabit, onOpenItem }) {
  const on = Boolean(task.habitOn || task.habitId);
  const today = todayYMD();
  const stats = habit ? habitStats(habit, today) : null;
  return (
    <div id={`task-habit-${task.id}`} className="mt-1.5 flex flex-wrap items-center gap-1.5 rounded-xl">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={() => onAction(on ? 'off' : 'on')}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-extrabold transition-colors ${on ? 'bg-leaf-100 border-leaf-600 text-leaf-700' : 'bg-white border-ink-900/20 text-ink-600 hover:border-ink-900/50'}`}
        title={task.habitSuggested && !on ? 'AI menilai task ini cocok jadi habit' : 'Jadikan task ini habit berulang'}
      >
        <span className={`relative w-6 h-3.5 rounded-full transition-colors ${on ? 'bg-leaf-600' : 'bg-ink-300'}`} aria-hidden="true">
          <span className={`absolute top-0.5 w-2.5 h-2.5 rounded-full bg-white transition-all ${on ? 'left-3' : 'left-0.5'}`} />
        </span>
        Habit{task.habitSuggested && !habit ? ' · disarankan AI' : ''}
      </button>
      {on && !habit && !task.completed && (
        <button
          type="button"
          disabled={busy}
          onClick={() => onAction('create')}
          className="sm-press inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-2.5 py-1 text-[10px] font-extrabold text-white disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {busy ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" /> : <Sprout className="w-3 h-3" aria-hidden="true" />}
          {busy ? 'Membuat habit...' : 'Buat habit'}
          {!busy && <EnergyCost action="habit_from_task" tone="dark" />}
        </button>
      )}
      {habit && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-leaf-100/60 border border-leaf-500/30 px-2 py-1">
          <HabitTapButton habit={habit} today={today} onTap={(d) => onTapHabit(habit.id, d)} size="sm" />
          <span className="text-[10px] font-bold text-ink-700">
            {formatSchedule(habit)}
            {stats?.adherence != null ? ` · konsisten ${stats.adherence}%` : ''}
          </span>
          <button type="button" onClick={() => onOpenItem(habit.id)} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-extrabold text-ink-800 hover:bg-white" aria-label={`Buka habit ${habit.title}`}>
            <ExternalLink className="w-3 h-3" aria-hidden="true" /> Lihat
          </button>
        </div>
      )}
      {on && task.habitId && !habit && <span className="text-[10px] font-bold text-ink-600">Habit-nya sudah dihapus</span>}
    </div>
  );
}
