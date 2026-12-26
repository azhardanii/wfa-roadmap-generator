import React, { useMemo, useState } from 'react';
import { Search, Plus, Sparkles, Copy, Trash2, Folder, CalendarDays, ArrowUpDown, Check } from 'lucide-react';
import { PaceBadge } from './VisionRoadmapsInsightPanel';
import { computePace, formatRange } from '../services/timeframe';
import { isRoadmapItem } from '../services/itemTypes';

const SORTS = {
  updated: { label: 'Terakhir diubah', fn: (a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')) },
  created: { label: 'Terbaru dibuat', fn: (a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')) },
  progress: { label: 'Progres', fn: (a, b) => b.pct - a.pct },
  title: { label: 'Judul A-Z', fn: (a, b) => (a.title || '').localeCompare(b.title || '', 'id') }
};

const ROADMAP_FILTERS = [
  { id: 'all', label: 'Semua' },
  { id: 'running', label: 'Berjalan' },
  { id: 'behind', label: 'Tertinggal' },
  { id: 'done', label: 'Selesai' },
  { id: 'undated', label: 'Tanpa jadwal' }
];

function ProgressRing({ pct, color = '#22A06B' }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 40 40" className="w-11 h-11 shrink-0 -rotate-90" aria-hidden="true">
      <circle cx="20" cy="20" r={r} fill="none" stroke="#E7E1D3" strokeWidth="5" />
      <circle cx="20" cy="20" r={r} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (pct / 100) * c} className="transition-all duration-700" />
      <text x="20" y="20" transform="rotate(90 20 20)" textAnchor="middle" dominantBaseline="central" fontSize="10" fontWeight="800" fill="#10241D">
        {pct}
      </text>
    </svg>
  );
}

export default function LibraryListView({ type, items = [], folders = [], onOpen, onNew, onDuplicate, onDelete }) {
  const isVision = type === 'vision';
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('updated');
  const folderName = useMemo(() => new Map(folders.map((f) => [f.id, f.name])), [folders]);

  const rows = useMemo(() => {
    const list = items.filter((i) => (isVision ? i.type === 'vision' : isRoadmapItem(i) && !i.isLegacyStub));
    return list.map((i) => {
      if (isVision) {
        const goals = (i.areas || []).flatMap((a) => (a.goals || []).filter((g) => (g.period || 'mendatang') !== 'lalu'));
        const done = goals.filter((g) => g.status === 'tercapai').length;
        const linked = goals.filter((g) => g.roadmapId && items.some((x) => x.id === g.roadmapId)).length;
        return { ...i, goalsTotal: goals.length, done, linked, pct: goals.length ? Math.round((done / goals.length) * 100) : 0 };
      }
      const tasks = (i.steps || []).flatMap((s) => s.tasks || []);
      const done = tasks.filter((t) => t.completed).length;
      return { ...i, done, total: tasks.length, phases: (i.steps || []).length, pct: tasks.length ? Math.round((done / tasks.length) * 100) : 0, paceStatus: computePace(i)?.status || null };
    });
  }, [items, isVision]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .filter((r) => !q || `${r.title} ${r.goal || ''} ${(r.words || []).join(' ')}`.toLowerCase().includes(q))
      .filter((r) => {
        if (isVision || filter === 'all') return true;
        const dated = r.timeframe && typeof r.timeframe === 'object' && r.timeframe.start;
        if (filter === 'done') return r.total > 0 && r.pct === 100;
        if (filter === 'undated') return !dated;
        if (filter === 'running') return r.pct < 100;
        if (filter === 'behind') return ['tertinggal', 'lewat tenggat'].includes(r.paceStatus);
        return true;
      })
      .sort(SORTS[sort].fn);
  }, [rows, query, filter, sort, isVision]);

  return (
    <div className="space-y-5 pb-6">
      <section className={`sm-enter relative overflow-hidden rounded-[28px] border-2 border-ink-900 shadow-pop p-5 sm:p-6 ${isVision ? 'bg-gradient-to-br from-coral-100 via-marigold-100 to-paper-50' : 'bg-gradient-to-br from-leaf-100 via-paper-50 to-lake-100'}`}>
        <span className="absolute right-6 top-4 text-4xl sm-float-slow select-none" aria-hidden="true">{isVision ? '✨' : '🗺️'}</span>
        <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-ink-500">{isVision ? 'Impian besarmu' : 'Semua perjalananmu'}</p>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ink-900 mt-1">{isVision ? 'Vision board' : 'Roadmap'}</h1>
        <p className="text-sm font-semibold text-ink-600 mt-1">
          {rows.length} {isVision ? 'vision board' : 'roadmap'}
          {!isVision && rows.length > 0 && ` · ${rows.filter((r) => r.total > 0 && r.pct === 100).length} selesai`}
        </p>
        <button type="button" onClick={onNew} className="sm-press mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-ink-900 text-white text-xs font-extrabold">
          <Plus className="w-3.5 h-3.5" /> {isVision ? 'Vision board baru' : 'Roadmap baru'}
        </button>
      </section>

      {rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isVision ? 'Cari vision board...' : 'Cari roadmap...'}
              className="w-full pl-8 pr-3 py-2 rounded-full border-2 border-ink-900/15 focus:border-ink-900 bg-white text-xs font-semibold outline-none"
            />
          </div>
          {!isVision && (
            <div className="flex flex-wrap gap-1.5">
              {ROADMAP_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`px-2.5 py-1 rounded-full border-2 text-[11px] font-extrabold transition-colors ${filter === f.id ? 'bg-ink-900 border-ink-900 text-white' : 'bg-white border-ink-900/15 text-ink-700 hover:border-ink-900'}`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border-2 border-ink-900/15 text-[11px] font-extrabold text-ink-700">
            <ArrowUpDown className="w-3 h-3" />
            <select value={sort} onChange={(e) => setSort(e.target.value)} className="bg-transparent outline-none font-extrabold">
              {Object.entries(SORTS).map(([id, s]) => (
                <option key={id} value={id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {rows.length === 0 ? (
        <button type="button" onClick={onNew} className="w-full py-14 px-6 rounded-3xl border-2 border-dashed border-ink-900/25 hover:border-ink-900 bg-paper-50 text-center">
          <span className="text-4xl sm-sticker-bob inline-block" aria-hidden="true">{isVision ? '🌈' : '🧭'}</span>
          <span className="block text-sm font-extrabold text-ink-800 mt-2">{isVision ? 'Belum ada vision board. Tulis impian pertamamu.' : 'Belum ada roadmap. Buat yang pertama.'}</span>
        </button>
      ) : shown.length === 0 ? (
        <p className="text-sm font-semibold text-ink-500 text-center py-10">Tidak ada yang cocok.</p>
      ) : (
        <ul className={`grid gap-3.5 sm-stagger ${isVision ? 'sm:grid-cols-2 lg:grid-cols-3' : 'md:grid-cols-2'}`}>
          {shown.map((r, i) => (
            <li key={r.id} className="group relative">
              {isVision ? (
                <button
                  type="button"
                  onClick={() => onOpen(r.id)}
                  className={`w-full text-left rounded-3xl border-2 border-ink-900 shadow-edge-sm p-4 hover:-translate-y-1 hover:shadow-pop transition-all ${i % 2 ? 'rotate-[0.5deg]' : '-rotate-[0.5deg]'} hover:rotate-0`}
                  style={{ background: r.palette?.colors?.[3] || '#FFF1CC' }}
                >
                  <div className="flex items-center gap-1 mb-3 pr-20" aria-hidden="true">
                    {(r.palette?.colors || ['#FFD166', '#F08060', '#E05E3B']).slice(0, 3).map((c, k) => (
                      <span key={k} className="w-5 h-5 rounded-full border-2 border-ink-900/40" style={{ background: c }} />
                    ))}
                    <span className="ml-auto text-2xl">{r.moodEmoji || '✨'}</span>
                  </div>
                  <p className="font-display text-lg font-extrabold text-ink-900 leading-tight pr-14">{r.title}</p>
                  {(r.words || []).filter(Boolean).length > 0 && <p className="text-[11px] font-bold text-ink-600 mt-1 truncate">{r.words.filter(Boolean).join(' · ')}</p>}
                  <div className="mt-3 flex items-center gap-2">
                    <div className="flex-1 h-2 rounded-full bg-white/80 border border-ink-900/15 overflow-hidden">
                      <div className="sm-grow-x h-full bg-leaf-500" style={{ width: `${r.pct}%` }} />
                    </div>
                    <span className="text-[10px] font-extrabold text-ink-700 tabular-nums">{r.done}/{r.goalsTotal}</span>
                  </div>
                  <p className="text-[10px] font-bold text-ink-600 mt-1.5 flex flex-wrap gap-x-2">
                    <span>{r.linked} roadmap terhubung</span>
                    {r.folderId && folderName.get(r.folderId) && (
                      <span className="inline-flex items-center gap-1">
                        <Folder className="w-3 h-3" /> {folderName.get(r.folderId)}
                      </span>
                    )}
                    {r.isDraft && <span className="text-coral-600">draft</span>}
                  </p>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpen(r.id)}
                  className="w-full text-left rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-edge-sm p-4 hover:-translate-y-1 hover:shadow-pop transition-all flex gap-3"
                >
                  <ProgressRing pct={r.pct} color={r.pct === 100 ? '#1E7A52' : '#22A06B'} />
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-base font-extrabold text-ink-900 leading-snug pr-20">{r.title}</p>
                    {(r.goal || r.summary) && <p className="text-[11px] font-semibold text-ink-500 mt-0.5 line-clamp-2">{r.goal || r.summary}</p>}
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      {r.pct === 100 && r.total > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-leaf-700 text-white text-[10px] font-extrabold">
                          <Check className="w-3 h-3" /> Selesai
                        </span>
                      ) : (
                        <PaceBadge status={r.paceStatus || 'tanpa jadwal'} />
                      )}
                      {r.timeframe?.start && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-paper-200 text-[10px] font-bold text-ink-700">
                          <CalendarDays className="w-3 h-3" /> {formatRange(r.timeframe.start, r.timeframe.end)}
                        </span>
                      )}
                      <span className="text-[10px] font-bold text-ink-500">
                        {r.phases} fase · {r.done}/{r.total} tugas
                      </span>
                      {r.sourceVisionId && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-coral-600">
                          <Sparkles className="w-3 h-3" /> dari vision
                        </span>
                      )}
                      {r.folderId && folderName.get(r.folderId) && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-ink-500">
                          <Folder className="w-3 h-3" /> {folderName.get(r.folderId)}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              )}
              <div className="absolute top-3 right-3 z-10 flex gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 group-hover:-translate-y-1 transition-all">
                <button type="button" onClick={() => onDuplicate(r.id)} className="w-9 h-9 rounded-full bg-white border-2 border-ink-900/20 hover:border-ink-900 flex items-center justify-center" title="Duplikat" aria-label={`Duplikat ${r.title}`}>
                  <Copy className="w-3.5 h-3.5 text-ink-700" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => onDelete(r.id, r.title)} className="w-9 h-9 rounded-full bg-white border-2 border-ink-900/20 hover:border-coral-500 hover:bg-coral-100 flex items-center justify-center" title="Hapus" aria-label={`Hapus ${r.title}`}>
                  <Trash2 className="w-3.5 h-3.5 text-coral-600" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
