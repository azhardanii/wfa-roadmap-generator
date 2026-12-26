import React, { useMemo, useState } from 'react';
import { Plus, Search, Copy, Trash2, Map as MapIcon, Sparkles, Flame } from 'lucide-react';
import { HabitTapButton, HabitStrip, HabitPlant, HabitProgress } from './HabitPlant';
import { isHabitItem, habitStats, habitStatus, formatSchedule, isDueOn, lastNDays } from '../services/habits';
import { todayYMD, formatDate } from '../services/timeframe';

const FILTERS = [
  { id: 'active', label: 'Aktif' },
  { id: 'upcoming', label: 'Akan datang' },
  { id: 'completed', label: 'Tercapai' },
  { id: 'ended', label: 'Periode habis' },
  { id: 'paused', label: 'Dijeda' },
  { id: 'all', label: 'Semua' }
];

export default function HabitListView({ items = [], onOpen, onNew, onTap, onDuplicate, onDelete }) {
  const today = todayYMD();
  const [filter, setFilter] = useState('active');
  const [query, setQuery] = useState('');
  const habits = useMemo(() => items.filter(isHabitItem).map((h) => ({ habit: h, stats: habitStats(h, today), status: habitStatus(h, today) })), [items, today]);
  const dueToday = habits.filter((r) => isDueOn(r.habit, today));
  const doneToday = dueToday.filter((r) => r.stats.todayDone).length;
  const strip = lastNDays(today, 14);
  const q = query.trim().toLowerCase();
  const shown = habits
    .filter((r) => filter === 'all' || r.status === filter)
    .filter((r) => !q || r.habit.title.toLowerCase().includes(q))
    .sort((a, b) => String(b.habit.updatedAt || '').localeCompare(String(a.habit.updatedAt || '')));

  return (
    <div className="space-y-5 pb-6">
      <section className="sm-enter relative overflow-hidden rounded-[28px] border-2 border-ink-900 shadow-pop p-5 sm:p-6 bg-gradient-to-br from-leaf-100 via-marigold-100 to-paper-50">
        <HabitPlant stage={5} className="absolute right-4 top-3 w-16 h-16 sm-float-slow" />
        <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-ink-600">Kebiasaan harian</p>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ink-900 mt-1">Habit</h1>
        <p className="text-sm font-semibold text-ink-600 mt-1">
          {habits.length} habit{dueToday.length > 0 && ` · hari ini ${doneToday}/${dueToday.length} tuntas`}
        </p>
        <button type="button" onClick={onNew} className="sm-press mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-ink-900 text-white text-xs font-extrabold">
          <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Habit baru
        </button>
      </section>

      {habits.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-ink-900/25 bg-paper-50 p-8 text-center">
          <HabitPlant stage={1} className="w-16 h-16 mx-auto" />
          <p className="mt-2 text-sm font-extrabold text-ink-900">Belum ada habit.</p>
          <p className="mt-1 text-xs font-semibold text-ink-600 max-w-sm mx-auto">Buat sendiri, atau nyalakan tombol Habit di task roadmap. Bisa juga dibuat langsung dari impian di vision board.</p>
          <button type="button" onClick={onNew} className="sm-press mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-ink-900 text-white text-xs font-extrabold">
            <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Buat habit pertama
          </button>
        </div>
      ) : (
        <>
          {dueToday.length > 0 && (
            <section aria-labelledby="habit-today-title" className="rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-edge-sm p-4">
              <h2 id="habit-today-title" className="font-display text-lg font-extrabold text-ink-900">
                Hari ini · {formatDate(today, { year: false })}
              </h2>
              <p className="text-xs font-semibold text-ink-600">Ketuk tanaman untuk mencatat. Hari yang lewat tidak bisa diisi lagi.</p>
              <ul className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {dueToday.map(({ habit }) => (
                  <li key={habit.id} className="rounded-2xl bg-white border-2 border-ink-900/15 p-3">
                    <button type="button" onClick={() => onOpen(habit.id)} className="block w-full text-left text-sm font-extrabold text-ink-900 hover:underline truncate">
                      {habit.title}
                    </button>
                    <div className="mt-2">
                      <HabitTapButton habit={habit} today={today} onTap={(d) => onTap(habit.id, d)} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-ink-600" aria-hidden="true" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari habit..." aria-label="Cari habit" className="w-full pl-8 pr-3 py-2 rounded-full border-2 border-ink-900/15 focus:border-ink-900 bg-white text-xs font-semibold outline-none" />
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Saring habit">
              {FILTERS.map((f) => (
                <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} className={`px-2.5 py-1 rounded-full border-2 text-[11px] font-extrabold ${filter === f.id ? 'bg-ink-900 border-ink-900 text-white' : 'bg-white border-ink-900/15 text-ink-700 hover:border-ink-900'}`}>
                  {f.label} <span className="tabular-nums opacity-80">{f.id === 'all' ? habits.length : habits.filter((r) => r.status === f.id).length}</span>
                </button>
              ))}
            </div>
          </div>

          {shown.length === 0 ? (
            <p className="text-sm font-semibold text-ink-600 text-center py-8">Tidak ada habit di bagian ini.</p>
          ) : (
            <ul className="grid gap-3.5 md:grid-cols-2">
              {shown.map(({ habit, stats }) => (
                <li key={habit.id} className="group relative">
                  <button type="button" onClick={() => onOpen(habit.id)} className="w-full text-left rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-edge-sm p-4 hover:-translate-y-1 hover:shadow-pop transition-all">
                    <div className="flex items-start gap-3">
                      <span className="shrink-0 w-14 h-14 rounded-2xl bg-white border-2 border-ink-900/15 flex items-center justify-center">
                        <HabitPlant stage={stats.stage} className="w-11 h-11" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-display text-base font-extrabold text-ink-900 leading-snug pr-20">{habit.title}</p>
                        <p className="text-[11px] font-bold text-ink-600 mt-0.5">
                          {formatSchedule(habit)} · s/d {formatDate(habit.end, { year: false })}
                        </p>
                        <div className="mt-1.5">
                          <HabitProgress habit={habit} stats={stats} />
                        </div>
                      </div>
                    </div>
                    <div className="mt-2.5">
                      <HabitStrip habit={habit} days={strip} today={today} size="w-5 h-5" />
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold">
                      <span className="px-2 py-0.5 rounded-full bg-white border border-ink-900/15 text-ink-800">{stats.adherence == null ? 'Belum mulai' : `Konsisten ${stats.adherence}%`}</span>
                      {stats.streak > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-marigold-100 border border-marigold-400 text-ink-800">
                          <Flame className="w-3 h-3" aria-hidden="true" /> {stats.streak} sesi beruntun
                        </span>
                      )}
                      {stats.missed > 0 && <span className="px-2 py-0.5 rounded-full bg-coral-100 border border-coral-300 text-coral-600">{stats.missed} bolong</span>}
                      {habit.source?.roadmapId && (
                        <span className="inline-flex items-center gap-1 text-ink-600">
                          <MapIcon className="w-3 h-3" aria-hidden="true" /> dari roadmap
                        </span>
                      )}
                      {habit.source?.visionId && (
                        <span className="inline-flex items-center gap-1 text-coral-600">
                          <Sparkles className="w-3 h-3" aria-hidden="true" /> dari vision
                        </span>
                      )}
                    </div>
                  </button>
                  <div className="absolute top-3 right-3 z-10 flex gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 group-hover:-translate-y-1 transition-all">
                    <button type="button" onClick={() => onDuplicate(habit.id)} className="w-9 h-9 rounded-full bg-white border-2 border-ink-900/20 hover:border-ink-900 flex items-center justify-center" title="Duplikat" aria-label={`Duplikat ${habit.title}`}>
                      <Copy className="w-3.5 h-3.5 text-ink-700" aria-hidden="true" />
                    </button>
                    <button type="button" onClick={() => onDelete(habit.id, habit.title)} className="w-9 h-9 rounded-full bg-white border-2 border-ink-900/20 hover:border-coral-500 hover:bg-coral-100 flex items-center justify-center" title="Hapus" aria-label={`Hapus ${habit.title}`}>
                      <Trash2 className="w-3.5 h-3.5 text-coral-600" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
