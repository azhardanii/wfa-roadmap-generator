import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Search,
  Map as MapIcon,
  CheckSquare,
  Sparkles,
  Bot,
  FolderOpen,
  Circle,
  Loader2,
  ExternalLink,
  Clock,
  CalendarDays,
  Flame,
  BarChart3, Sprout } from 'lucide-react';
import { getAllActivity, describeActivity, activityCategory, ACTIVITY_CATEGORIES, computeHabitStats } from '../services/activity';
import { addDays, formatDate, parseYMD, todayYMD, toYMD } from '../services/timeframe';

const CAT_STYLE = {
  roadmap: { icon: MapIcon, chip: 'bg-leaf-100 border-leaf-400' },
  task: { icon: CheckSquare, chip: 'bg-lake-100 border-lake-300' },
  vision: { icon: Sparkles, chip: 'bg-coral-100 border-coral-300' },
  habit: { icon: Sprout, chip: 'bg-leaf-100 border-leaf-500' },
  ai: { icon: Bot, chip: 'bg-marigold-100 border-marigold-400' },
  library: { icon: FolderOpen, chip: 'bg-paper-200 border-ink-900/20' },
  app: { icon: Circle, chip: 'bg-white border-ink-900/15' }
};
const DOW = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
// Sequential single hue (leaf), light -> dark. Empty days use the paper surface.
const HEAT = ['#EEF2EC', '#B9E6CF', '#7FD0A8', '#3DAF7A', '#1E7A52'];

const dayLabel = (ymd, today) => {
  if (ymd === today) return 'Hari ini';
  if (ymd === addDays(today, -1)) return 'Kemarin';
  const d = parseYMD(ymd);
  return `${['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][d.getDay()]}, ${formatDate(ymd)}`;
};
const hhmm = (iso) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

function Heatmap({ countsByDay, today }) {
  const [hover, setHover] = useState(null);
  const weeks = 18;
  const end = today;
  const startMonday = addDays(end, -((parseYMD(end).getDay() + 6) % 7) - (weeks - 1) * 7);
  const cols = Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(startMonday, w * 7 + d)));
  const max = Math.max(1, ...Object.values(countsByDay));
  const level = (n) => (n ? Math.min(4, 1 + Math.floor(((n - 1) / max) * 4)) : 0);
  return (
    <div>
      <div className="relative flex gap-[3px] overflow-x-auto pb-1" role="img" aria-label={`Peta aktivitas ${weeks} minggu terakhir`}>
        <div className="flex flex-col gap-[3px] pr-1 text-[8px] font-bold text-ink-400">
          {['Sen', '', 'Rab', '', 'Jum', '', 'Min'].map((d, i) => (
            <span key={i} className="h-3 leading-3">{d}</span>
          ))}
        </div>
        {cols.map((col, ci) => (
          <div key={ci} className="flex flex-col gap-[3px] sm-stagger">
            {col.map((d) => {
              const future = d > end;
              const n = countsByDay[d] || 0;
              return (
                <span
                  key={d}
                  onMouseEnter={() => setHover({ d, n })}
                  onMouseLeave={() => setHover(null)}
                  className={`w-3 h-3 rounded-[3px] transition-transform hover:scale-125 ${future ? 'opacity-0' : ''} ${d === today ? 'ring-1 ring-ink-900' : ''}`}
                  style={{ background: HEAT[level(n)] }}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between mt-2 gap-2 min-h-[20px]">
        <span className="text-[10px] font-bold text-ink-600">{hover ? `${formatDate(hover.d)}: ${hover.n} aksi` : 'Arahkan ke kotak untuk detail'}</span>
        <span className="flex items-center gap-1 text-[9px] font-bold text-ink-500">
          Sedikit
          {HEAT.map((c) => (
            <span key={c} className="w-2.5 h-2.5 rounded-[3px]" style={{ background: c }} />
          ))}
          Banyak
        </span>
      </div>
    </div>
  );
}

function HourBars({ byHour }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...byHour);
  return (
    <div>
      <div className="relative h-24 flex items-end gap-[2px] border-b-2 border-ink-900/15" role="img" aria-label="Aksi per jam">
        {byHour.map((n, h) => (
          <div key={h} className="relative flex-1 h-full flex items-end" onMouseEnter={() => setHover(h)} onMouseLeave={() => setHover(null)}>
            {hover === h && (
              <span className={`absolute -top-1 -translate-y-full z-10 whitespace-nowrap px-2 py-1 rounded-lg bg-ink-900 text-white text-[10px] font-extrabold sm-live-pop ${h > 18 ? 'right-0' : h < 5 ? 'left-0' : 'left-1/2 -translate-x-1/2'}`}>
                {String(h).padStart(2, '0')}:00 · {n} aksi
              </span>
            )}
            <div
              className={`sm-grow-y w-full rounded-t-[3px] ${hover === h ? 'bg-lake-500' : 'bg-lake-400'}`}
              style={{ height: `${n ? Math.max(4, (n / max) * 100) : 1.5}%`, opacity: n ? 1 : 0.3, animationDelay: `${h * 20}ms` }}
            />
          </div>
        ))}
      </div>
      <div className="flex justify-between text-[9px] font-bold text-ink-400 mt-1">
        <span>00</span>
        <span>06</span>
        <span>12</span>
        <span>18</span>
        <span>23</span>
      </div>
    </div>
  );
}

export default function ActivityLogView({ refreshKey, existingIds, onOpenItem }) {
  const today = todayYMD();
  const [log, setLog] = useState(null);
  const [cat, setCat] = useState('all');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(80);

  useEffect(() => {
    let off = false;
    getAllActivity().then((a) => !off && setLog([...a].sort((x, y) => y.at.localeCompare(x.at))));
    return () => {
      off = true;
    };
  }, [refreshKey]);

  const stats = useMemo(() => (log ? computeHabitStats(log, { start: new Date(Date.now() - 90 * 86400000), end: new Date() }) : null), [log]);
  const countsByDay = useMemo(() => {
    const m = {};
    (log || []).forEach((a) => {
      if (a.type === 'app_opened') return;
      const d = toYMD(new Date(a.at));
      m[d] = (m[d] || 0) + (a.count || 1);
    });
    return m;
  }, [log]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (log || []).filter((a) => (cat === 'all' || activityCategory(a) === cat) && (!q || describeActivity(a).toLowerCase().includes(q)));
  }, [log, cat, query]);

  const groups = useMemo(() => {
    const out = [];
    filtered.slice(0, limit).forEach((a) => {
      const d = toYMD(new Date(a.at));
      if (!out.length || out[out.length - 1].day !== d) out.push({ day: d, items: [] });
      out[out.length - 1].items.push(a);
    });
    return out;
  }, [filtered, limit]);

  if (!log) {
    return (
      <div className="flex items-center justify-center gap-2 py-24 text-sm font-semibold text-ink-600">
        <Loader2 className="w-4 h-4 animate-spin" /> Memuat aktivitas...
      </div>
    );
  }

  const catCount = (id) => (log || []).filter((a) => activityCategory(a) === id).length;

  return (
    <div className="space-y-5 pb-6">
      <section className="sm-enter relative overflow-hidden rounded-[28px] border-2 border-ink-900 shadow-pop bg-gradient-to-br from-pine-950 via-pine-900 to-pine-800 text-white p-5 sm:p-6">
        <div className="absolute inset-0 roadmap-grid-bg-dark opacity-30 pointer-events-none" aria-hidden="true" />
        <span className="absolute right-6 top-5 text-4xl sm-float-slow select-none" aria-hidden="true">📒</span>
        <div className="relative">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-marigold-300">Jejak kamu</p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold mt-1 flex items-center gap-2">
            <Activity className="w-6 h-6" /> Log aktivitas
          </h1>
          <p className="text-sm text-paper-100/85 font-medium mt-1.5 max-w-xl">
            Semua yang kamu lakukan di Ara tercatat di sini. Data ini juga dipakai Insight AI untuk membaca kebiasaanmu secara objektif.
          </p>
        </div>
        {stats && stats.totalActions > 0 && (
          <div className="relative grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
            {[
              { icon: BarChart3, v: stats.totalActions, l: 'aksi (90 hari)' },
              { icon: CalendarDays, v: stats.activeDays, l: `hari aktif · ${stats.consistencyPct}% konsisten` },
              { icon: Clock, v: stats.peakHour?.slice(0, 5) || '-', l: 'jam paling aktif' },
              { icon: Flame, v: stats.peakWeekday || '-', l: 'hari paling aktif' }
            ].map((s, i) => (
              <div key={i} className="rounded-2xl bg-white/10 border border-white/15 px-3 py-2.5 sm-live-rise" style={{ animationDelay: `${i * 60}ms` }}>
                <s.icon className="w-4 h-4 text-marigold-300" />
                <div className="font-display text-xl font-extrabold mt-1 leading-none">{s.v}</div>
                <div className="text-[10px] font-bold text-paper-100/75 mt-1">{s.l}</div>
              </div>
            ))}
          </div>
        )}
      </section>

      {log.length > 0 && (
        <div className="grid lg:grid-cols-[1.4fr_1fr] gap-5">
          <section className="rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-edge-sm p-4">
            <h2 className="font-display text-base font-extrabold text-ink-900 mb-3">Peta aktivitas harian</h2>
            <Heatmap countsByDay={countsByDay} today={today} />
          </section>
          <section className="rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-edge-sm p-4">
            <h2 className="font-display text-base font-extrabold text-ink-900 mb-3">Aksi per jam (90 hari)</h2>
            <HourBars byHour={stats.byHour} />
          </section>
        </div>
      )}

      <section className="rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-edge-sm p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari aktivitas..."
              className="w-full pl-8 pr-3 py-2 rounded-full border-2 border-ink-900/15 focus:border-ink-900 bg-white text-xs font-semibold outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[{ id: 'all', label: 'Semua' }, ...ACTIVITY_CATEGORIES].map((c) => {
              const n = c.id === 'all' ? log.length : catCount(c.id);
              if (c.id !== 'all' && !n) return null;
              const Icon = CAT_STYLE[c.id]?.icon;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCat(c.id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border-2 text-[11px] font-extrabold transition-colors ${
                    cat === c.id ? 'bg-ink-900 border-ink-900 text-white' : 'bg-white border-ink-900/15 text-ink-700 hover:border-ink-900'
                  }`}
                >
                  {Icon && <Icon className="w-3 h-3" />} {c.label} <span className="opacity-60 tabular-nums">{n}</span>
                </button>
              );
            })}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="text-center py-10">
            <p className="text-3xl sm-sticker-bob inline-block" aria-hidden="true">🕊️</p>
            <p className="text-sm font-bold text-ink-700 mt-2">{log.length ? 'Tidak ada aktivitas yang cocok.' : 'Belum ada aktivitas tercatat.'}</p>
          </div>
        ) : (
          <div className="space-y-5">
            {groups.map((g) => (
              <div key={g.day}>
                <p className="sticky top-16 z-[1] inline-block mb-2 px-2.5 py-0.5 rounded-full bg-paper-200 text-[10px] font-extrabold uppercase tracking-wider text-ink-600">
                  {dayLabel(g.day, today)}
                </p>
                <ol className="relative ml-3 border-l-2 border-dashed border-ink-900/15 space-y-1 sm-stagger">
                  {g.items.map((a) => {
                    const c = activityCategory(a);
                    const st = CAT_STYLE[c] || CAT_STYLE.app;
                    const canOpen = a.itemId && existingIds?.has(a.itemId);
                    return (
                      <li key={a.id} className="relative pl-5 group">
                        <span className={`absolute -left-[11px] top-2 w-5 h-5 rounded-full border-2 flex items-center justify-center ${st.chip}`}>
                          <st.icon className="w-2.5 h-2.5 text-ink-800" />
                        </span>
                        <div className="flex items-start gap-2 py-1.5 px-2 rounded-xl group-hover:bg-white transition-colors">
                          <span className="text-[10px] font-extrabold text-ink-400 tabular-nums pt-0.5 w-9 shrink-0">{hhmm(a.at)}</span>
                          <p className="flex-1 min-w-0 text-xs font-semibold text-ink-800 leading-snug">{describeActivity(a)}</p>
                          {canOpen && (
                            <button
                              type="button"
                              onClick={() => onOpenItem(a.itemId)}
                              className="shrink-0 inline-flex items-center gap-1 text-[10px] font-extrabold text-leaf-700 opacity-70 group-hover:opacity-100 hover:underline"
                            >
                              <ExternalLink className="w-3 h-3" /> Buka
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
            {filtered.length > limit && (
              <button type="button" onClick={() => setLimit((l) => l + 120)} className="sm-press-soft w-full py-2 rounded-full bg-white text-xs font-extrabold text-ink-800">
                Tampilkan lebih banyak ({filtered.length - limit} lagi)
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
