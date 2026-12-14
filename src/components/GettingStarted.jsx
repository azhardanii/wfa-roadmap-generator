import React, { useMemo } from 'react';
import { Check, ArrowRight, Sparkles, Map as MapIcon, CalendarDays, CheckSquare, BarChart3 } from 'lucide-react';
import { isValidTimeframe } from '../services/timeframe';

const DEMO_ID = 'demo-sehat-90-hari';

/**
 * First-run guide on the dashboard. Shown while the user has no vision board or no roadmap
 * of their own (the bundled demo roadmap does not count).
 */
export default function GettingStarted({ items = [], onNewVision, onNewRoadmap, onOpenItem, onNavigate, onOpenCalendar }) {
  const state = useMemo(() => {
    const visions = items.filter((i) => i.type === 'vision');
    const roadmaps = items.filter((i) => i.type !== 'vision' && !i.isLegacyStub && i.id !== DEMO_ID);
    const demo = items.find((i) => i.id === DEMO_ID) || null;
    const tasks = roadmaps.flatMap((r) => (r.steps || []).flatMap((s) => s.tasks || []));
    const hasInsight =
      visions.some((v) => (v.insights || []).length || (v.roadmapInsights || []).length) ||
      roadmaps.some((r) => (r.steps || []).some((s) => (s.insights || []).length));
    return {
      visions,
      roadmaps,
      demo,
      hasVision: visions.length > 0,
      hasRoadmap: roadmaps.length > 0,
      hasDated: roadmaps.some((r) => isValidTimeframe(r.timeframe)),
      hasDone: tasks.some((t) => t.completed),
      hasInsight
    };
  }, [items]);

  if (state.hasVision && state.hasRoadmap) return null;

  const firstVision = state.visions[0];
  const steps = [
    {
      key: 'vision',
      icon: Sparkles,
      emoji: '🌈',
      title: 'Tulis impianmu di vision board',
      desc: 'Mulai dari gambaran besar: apa yang ingin kamu capai tahun ini, per area hidup (karier, kesehatan, keuangan, dll). Wizard akan memandumu langkah demi langkah.',
      done: state.hasVision,
      actions: state.hasVision
        ? [{ label: 'Buka vision board', onClick: () => onOpenItem(firstVision.id) }]
        : [{ label: 'Buat vision board', primary: true, onClick: onNewVision }]
    },
    {
      key: 'roadmap',
      icon: MapIcon,
      emoji: '🗺️',
      title: 'Ubah impian jadi roadmap',
      desc: state.hasVision
        ? 'Di vision board, klik "Generate Roadmap": AI menyusun fase dan tugas harian untuk tiap impian, sekaligus menyimpannya di satu folder.'
        : 'Punya satu target yang jelas? Buat roadmap langsung: tulis tujuan, pilih jangka waktu, AI menyusun fase dan tugasnya.',
      done: state.hasRoadmap,
      actions: state.hasVision
        ? [
            { label: 'Generate dari vision', primary: true, onClick: () => onOpenItem(firstVision.id) },
            { label: 'Roadmap manual', onClick: onNewRoadmap }
          ]
        : [{ label: 'Buat roadmap', primary: !state.hasRoadmap && state.hasVision, onClick: onNewRoadmap }]
    },
    {
      key: 'calendar',
      icon: CalendarDays,
      emoji: '📅',
      title: 'Cek jadwal di kalender',
      desc: 'Setiap tugas otomatis dapat tanggal dari jangka waktu roadmap. Kalau ada yang terlalu padat, ubah durasinya di kalender atau di kartu tugas.',
      done: state.hasDated,
      actions: [{ label: 'Buka kalender', onClick: onOpenCalendar }]
    },
    {
      key: 'task',
      icon: CheckSquare,
      emoji: '✅',
      title: 'Centang tugas pertamamu',
      desc: 'Agenda hari ini ada di Beranda. Centang tugas yang selesai: progres, streak, dan status jadwal ikut terupdate, dan impian tercentang sendiri saat roadmap-nya tuntas.',
      done: state.hasDone,
      actions: []
    },
    {
      key: 'insight',
      icon: BarChart3,
      emoji: '🔮',
      title: 'Minta insight AI',
      desc: 'Setelah ada progres, buka Insight untuk ringkasan kebiasaan dan prediksi pola, atau "Evaluasi Roadmap" di vision board.',
      done: state.hasInsight,
      actions: [{ label: 'Buka Insight', onClick: () => onNavigate('insights') }]
    }
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const currentIdx = steps.findIndex((s) => !s.done);

  return (
    <section className="sm-enter relative overflow-hidden rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-edge-sm p-4 sm:p-5">
      <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-marigold-200/50 blur-2xl pointer-events-none" aria-hidden="true" />
      <div className="relative flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-leaf-700">Mulai dari sini</p>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-ink-900 leading-tight mt-0.5">Panduan langkah pertama</h2>
          <p className="text-xs font-semibold text-ink-500 mt-1">
            Alurnya: Impian → Roadmap → Kalender → Centang tugas → Insight.
            {state.demo && !state.hasRoadmap && ' Roadmap contoh "Hidup Lebih Sehat" boleh dipakai untuk coba-coba.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-28 h-2.5 rounded-full bg-paper-200 border border-ink-900/15 overflow-hidden">
            <div className="sm-grow-x h-full rounded-full bg-leaf-500" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
          </div>
          <span className="text-[11px] font-extrabold text-ink-700 tabular-nums">
            {doneCount}/{steps.length}
          </span>
        </div>
      </div>

      <ol className="relative grid gap-2.5 md:grid-cols-5 sm-stagger">
        {steps.map((s, i) => {
          const current = i === currentIdx;
          return (
            <li
              key={s.key}
              className={`relative flex md:flex-col gap-3 rounded-2xl border-2 p-3 transition-all ${
                s.done
                  ? 'bg-leaf-100/70 border-leaf-500/50'
                  : current
                  ? 'bg-white border-ink-900 shadow-edge-sm ring-4 ring-marigold-300/40 md:-translate-y-1'
                  : 'bg-white/70 border-ink-900/15'
              }`}
            >
              <div className="flex md:items-center gap-2 shrink-0">
                <span
                  className={`relative w-10 h-10 rounded-2xl border-2 border-ink-900 flex items-center justify-center text-lg ${
                    s.done ? 'bg-leaf-400' : current ? 'bg-marigold-300' : 'bg-paper-100'
                  }`}
                >
                  {s.done ? <Check className="w-5 h-5 text-ink-900 sm-check-stamp" /> : <span className={current ? 'sm-sticker-bob inline-block' : ''}>{s.emoji}</span>}
                  {current && <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-coral-500 border-2 border-white sm-beacon" />}
                </span>
                <span className="hidden md:inline text-[10px] font-extrabold uppercase tracking-wider text-ink-400">Langkah {i + 1}</span>
              </div>
              <div className="min-w-0 flex-1 flex flex-col">
                <p className={`text-sm font-extrabold leading-snug ${s.done ? 'text-ink-500 line-through decoration-leaf-600' : 'text-ink-900'}`}>
                  <span className="md:hidden text-ink-400 mr-1">{i + 1}.</span>
                  {s.title}
                </p>
                {!s.done && <p className="text-[11px] font-semibold text-ink-600 leading-snug mt-1">{s.desc}</p>}
                {!s.done && s.actions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2.5 md:mt-auto md:pt-2.5">
                    {s.actions.map((a) => (
                      <button
                        key={a.label}
                        type="button"
                        onClick={a.onClick}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-extrabold transition-colors ${
                          current && (a.primary || s.actions.length === 1)
                            ? 'sm-press bg-ink-900 text-white hover:bg-pine-800'
                            : 'bg-paper-200 text-ink-800 hover:bg-paper-300'
                        }`}
                      >
                        {a.label} <ArrowRight className="w-3 h-3" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
