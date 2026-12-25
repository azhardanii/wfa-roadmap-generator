import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { Check, ArrowRight, Zap, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { claimOnboardingBonus } from '../services/accountApi';
import { isValidTimeframe } from '../services/timeframe';
import { saveSyncedSetting } from '../services/cloudSync';
import { isRoadmapItem } from '../services/itemTypes';

const GUIDE_KEY = 'jalur_guide_state'; // 'active' once shown, 'done' after all steps
const readGuide = () => {
  try {
    return localStorage.getItem(GUIDE_KEY);
  } catch {
    return null;
  }
};
const writeGuide = (v) => {
  try {
    saveSyncedSetting(GUIDE_KEY, v);
  } catch {
    // ignore
  }
};

/**
 * First-run guide on the dashboard. Shown while the user has no vision board or no roadmap yet.
 */
export default function GettingStarted({ items = [], onNewVision, onNewRoadmap, onOpenItem, onNavigate, onOpenCalendar }) {
  const state = useMemo(() => {
    const visions = items.filter((i) => i.type === 'vision');
    const roadmaps = items.filter((i) => isRoadmapItem(i) && !i.isLegacyStub);
    const tasks = roadmaps.flatMap((r) => (r.steps || []).flatMap((s) => s.tasks || []));
    const hasInsight =
      visions.some((v) => (v.insights || []).length || (v.roadmapInsights || []).length) ||
      roadmaps.some((r) => (r.steps || []).some((s) => (s.insights || []).length));
    return {
      visions,
      roadmaps,
      hasVision: visions.length > 0,
      hasRoadmap: roadmaps.length > 0,
      hasDated: roadmaps.some((r) => isValidTimeframe(r.timeframe)),
      hasDone: tasks.some((t) => t.completed),
      hasInsight
    };
  }, [items]);

  const allDone = state.hasVision && state.hasRoadmap && state.hasDated && state.hasDone && state.hasInsight;
  const guideState = readGuide();
  // Shown to new users (no vision or no roadmap yet) and kept until all five steps are done.
  const visible = !allDone && guideState !== 'done' && (guideState === 'active' || !state.hasVision || !state.hasRoadmap);

  useEffect(() => {
    if (allDone) {
      if (readGuide() === 'active') writeGuide('done');
    } else if (visible && readGuide() !== 'active') writeGuide('active');
  }, [allDone, visible]);

  const { account, refreshAccount } = useAuth();
  const bonus = account?.onboarding || null;
  const [claimed, setClaimed] = useState(null);
  const claimingRef = useRef(false);

  useEffect(() => {
    if (!allDone || !bonus || bonus.claimed || claimingRef.current) return undefined;
    claimingRef.current = true;
    let alive = true;
    let timer = null;
    const attempt = async (left) => {
      try {
        const res = await claimOnboardingBonus();
        if (!alive) return;
        if (res.status === 'ok') {
          setClaimed({ energy: res.energy });
          confetti({ particleCount: 90, spread: 80, origin: { y: 0.35 }, disableForReducedMotion: true, colors: ['#22A06B', '#FFD166', '#F08060', '#FFFDF7'] });
          refreshAccount();
        } else if (res.status === 'already') {
          refreshAccount();
        } else if (res.status === 'incomplete' && left > 0) {
          timer = setTimeout(() => attempt(left - 1), 6000);
        } else {
          claimingRef.current = false;
        }
      } catch {
        claimingRef.current = false;
      }
    };
    attempt(4);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [allDone, bonus, refreshAccount]);

  if (claimed) {
    return (
      <section className="sm-enter relative overflow-hidden rounded-[28px] bg-marigold-100 border-2 border-ink-900 shadow-edge-sm p-4 sm:p-5 flex items-center gap-3" role="status">
        <span className="sm-check-stamp shrink-0 w-12 h-12 rounded-2xl bg-white border-2 border-ink-900 flex items-center justify-center text-2xl" aria-hidden="true">
          🎁
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-base sm:text-lg font-extrabold text-ink-900 leading-snug">Kelima langkah beres! Bonus {claimed.energy} Energy sudah masuk.</p>
          <p className="text-xs font-semibold text-ink-600 mt-0.5">Pakai untuk minta insight atau bikin roadmap baru kapan saja.</p>
        </div>
        <button type="button" onClick={() => setClaimed(null)} className="shrink-0 p-2 rounded-full hover:bg-white/70 text-ink-600" aria-label="Tutup">
          <X className="w-4 h-4" />
        </button>
      </section>
    );
  }

  if (!visible) return null;

  const firstVision = state.visions[0];
  const steps = [
    {
      key: 'vision',
      emoji: '🌈',
      title: 'Tulis impianmu',
      desc: 'Apa saja yang ingin kamu capai tahun ini?',
      done: state.hasVision,
      actions: state.hasVision
        ? [{ label: 'Lihat impian', onClick: () => onOpenItem(firstVision.id) }]
        : [{ label: 'Mulai tulis', primary: true, onClick: onNewVision }]
    },
    {
      key: 'roadmap',
      emoji: '🗺️',
      title: 'Buat rencananya',
      desc: 'AI memecah impianmu jadi langkah-langkah kecil.',
      done: state.hasRoadmap,
      actions: state.hasVision
        ? [
            { label: 'Buat dari impian', primary: true, onClick: () => onOpenItem(firstVision.id) },
            { label: 'Buat sendiri', onClick: onNewRoadmap }
          ]
        : [{ label: 'Buat rencana', onClick: onNewRoadmap }]
    },
    {
      key: 'calendar',
      emoji: '📅',
      title: 'Lihat jadwalmu',
      desc: 'Cek tugas yang perlu dikerjakan tiap hari.',
      done: state.hasDated,
      actions: [{ label: 'Buka kalender', onClick: onOpenCalendar }]
    },
    {
      key: 'task',
      emoji: '✅',
      title: 'Kerjakan tugas pertama',
      desc: 'Centang tugas yang sudah selesai.',
      done: state.hasDone,
      actions: [{ label: 'Tugas hari ini', onClick: onOpenCalendar }]
    },
    {
      key: 'insight',
      emoji: '🔮',
      title: 'Lihat kemajuanmu',
      desc: 'Dapatkan saran dari AI.',
      done: state.hasInsight,
      actions: [{ label: 'Buka Insight', onClick: () => onNavigate('insights') }]
    }
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const currentIdx = steps.findIndex((s) => !s.done);

  return (
    <section className="sm-enter relative overflow-hidden rounded-[28px] bg-white/80 ring-1 ring-ink-900/[0.06] shadow-[0_12px_32px_-18px_rgba(16,36,29,0.28)] p-4 sm:p-6">
      <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-marigold-200/50 blur-2xl pointer-events-none" aria-hidden="true" />
      <div className="relative flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-leaf-700">Mulai dari sini</p>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-ink-900 leading-tight mt-0.5">Yuk, mulai!</h2>
          <p className="text-xs font-semibold text-ink-500 mt-1">Ikuti 5 langkah ini, satu per satu.</p>
          {bonus && !bonus.claimed && (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-marigold-100 border border-marigold-400 px-2.5 py-1 text-[11px] font-extrabold text-ink-900">
              <Zap className="w-3.5 h-3.5 fill-marigold-400 text-marigold-600" aria-hidden="true" />
              Tuntaskan kelimanya, dapat bonus {bonus.bonus} Energy
            </p>
          )}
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
              className={`relative flex md:flex-col gap-3 rounded-2xl p-3 transition-all ${
                s.done
                  ? 'bg-leaf-100/60'
                  : current
                  ? 'bg-white ring-2 ring-marigold-300 shadow-[0_10px_26px_-14px_rgba(16,36,29,0.4)] md:-translate-y-1'
                  : 'bg-paper-100/60'
              }`}
            >
              <div className="flex md:items-center gap-2 shrink-0">
                <span
                  className={`relative w-10 h-10 rounded-full flex items-center justify-center text-lg ${
                    s.done ? 'bg-leaf-200' : current ? 'bg-marigold-200' : 'bg-white'
                  }`}
                >
                  <span className={current ? 'sm-sticker-bob inline-block' : ''}>{s.emoji}</span>
                  {s.done && (
                    <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-leaf-700 border-2 border-white flex items-center justify-center sm-check-stamp">
                      <Check className="w-3 h-3 text-white stroke-[3]" />
                    </span>
                  )}
                  {current && <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-coral-500 border-2 border-white sm-beacon" />}
                </span>
                <span className={`hidden md:inline text-[10px] font-extrabold uppercase tracking-wider ${s.done ? 'text-leaf-700' : 'text-ink-600'}`}>{s.done ? 'Selesai' : `Langkah ${i + 1}`}</span>
              </div>
              <div className="min-w-0 flex-1 flex flex-col">
                <p className={`text-sm font-extrabold leading-snug ${s.done ? 'text-ink-600' : 'text-ink-900'}`}>
                  <span className="md:hidden text-ink-400 mr-1">{i + 1}.</span>
                  {s.title}
                </p>
                <p className="text-[11px] font-semibold text-ink-500 leading-snug mt-1">{s.done ? 'Sudah beres 👍' : s.desc}</p>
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
