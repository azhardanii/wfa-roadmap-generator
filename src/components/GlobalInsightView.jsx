import React, { useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  Loader2,
  RefreshCw,
  CheckCircle2,
  Flag,
  Flame,
  Map as MapIcon,
  PauseCircle,
  Star,
  TrendingUp,
  Heart,
  Compass,
  Target,
  CalendarRange,
  Activity,
  Clock,
  AlertTriangle,
  FlaskConical,
  ListChecks,
  CalendarCheck,
  PartyPopper,
  Search
} from 'lucide-react';
import { RANGE_PRESETS, resolveRange, rangeLabel, buildAggregate } from '../services/analytics';
import { getGlobalInsight, summarizeRoadmapForAI, MOODS } from '../services/insights';
import { listItems } from '../services/library';
import { getAllActivity, computeHabitStats, recentActivityLines, logActivity } from '../services/activity';
import { dbGet, dbPut, STORES } from '../services/db';
import { InsightSection, InsightList, ScoreMeter, scoreLabel, formatInsightDate } from './InsightBlocks';
import { resultReady } from '../services/reveal';
import { habitsForTracker } from '../services/habits';
import EnergyCost from './EnergyCost';
import AiWorking from './AiWorking';
import { isRoadmapItem } from '../services/itemTypes';

const todayISO = () => new Date().toISOString().slice(0, 10);

function StatTile({ icon: Icon, value, label, tone = 'bg-white' }) {
  return (
    <div className={`rounded-2xl border-2 border-ink-900 shadow-edge-sm p-3 ${tone}`}>
      <Icon className="w-4 h-4 text-ink-700 mb-1" />
      <div className="font-display text-2xl font-extrabold text-ink-900 leading-none">{value}</div>
      <div className="text-[11px] font-bold text-ink-600 mt-0.5">{label}</div>
    </div>
  );
}

function WeeklyBars({ series }) {
  if (!series.length) return <p className="text-xs text-ink-500 font-semibold py-6 text-center">Belum ada tugas selesai di rentang ini.</p>;
  const last = series.slice(-16);
  const max = Math.max(...last.map((s) => s.count), 1);
  return (
    <div>
      <div className="flex items-end gap-1 h-28">
        {last.map((s) => (
          <div key={s.week} className="flex-1 flex flex-col items-center justify-end h-full group" title={`Minggu ${s.week}: ${s.count} tugas`}>
            <span className="text-[9px] font-extrabold text-ink-600 opacity-0 group-hover:opacity-100">{s.count}</span>
            <div className="w-full rounded-t-md bg-leaf-500 border border-ink-900/60" style={{ height: `${Math.max(6, (s.count / max) * 100)}%` }} />
          </div>
        ))}
      </div>
      <div className="flex justify-between text-[9px] font-bold text-ink-400 mt-1">
        <span>{new Date(last[0].week).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}</span>
        <span>{new Date(last[last.length - 1].week).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}</span>
      </div>
    </div>
  );
}

function MoodStrip({ moodCount }) {
  const entries = Object.entries(moodCount);
  const total = entries.reduce((n, [, c]) => n + c, 0);
  if (!total) return <p className="text-xs text-ink-500 font-semibold">Belum ada catatan perasaan. Mood tercatat saat kamu meminta Insight AI di fase yang tuntas.</p>;
  return (
    <div className="space-y-1.5">
      {entries
        .sort((a, b) => b[1] - a[1])
        .map(([label, count]) => {
          const m = MOODS.find((x) => x.label === label);
          return (
            <div key={label} className="flex items-center gap-2">
              <span className="w-6 text-lg leading-none">{m?.emoji || '•'}</span>
              <span className="w-28 text-[11px] font-bold text-ink-700 truncate">{label}</span>
              <div className="flex-1 h-3 rounded-full bg-paper-200 overflow-hidden border border-ink-900/15">
                <div className="h-full bg-coral-400" style={{ width: `${(count / total) * 100}%` }} />
              </div>
              <span className="w-6 text-right text-[11px] font-extrabold text-ink-800">{count}</span>
            </div>
          );
        })}
    </div>
  );
}

const VERDICT_TONE = {
  aman: 'bg-leaf-100 text-leaf-700',
  selesai: 'bg-leaf-100 text-leaf-700',
  'perlu perhatian': 'bg-marigold-100 text-ink-900',
  kritis: 'bg-coral-100 text-coral-600'
};

export default function GlobalInsightView({ refreshKey, onOpenActivity, onOpenInsights }) {
  const [preset, setPreset] = useState('month');
  const [custom, setCustom] = useState({ start: '', end: todayISO() });
  const [data, setData] = useState({ items: [], activity: [] });
  const [loadingData, setLoadingData] = useState(true);
  const [ai, setAi] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoadingData(true);
    Promise.all([listItems(), getAllActivity()])
      .then(([items, activity]) => !cancelled && setData({ items, activity }))
      .finally(() => !cancelled && setLoadingData(false));
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const range = useMemo(() => resolveRange(preset, custom), [preset, custom]);
  const label = rangeLabel(preset, range);
  const aggregate = useMemo(() => buildAggregate({ ...data, range }), [data, range]);
  const habits = useMemo(() => computeHabitStats(data.activity, range), [data, range]);
  const cacheKey = `${preset}|${range.start.toISOString().slice(0, 10)}|${range.end.toISOString().slice(0, 10)}`;

  useEffect(() => {
    let cancelled = false;
    setAi(null);
    setError('');
    dbGet(STORES.INSIGHT_CACHE, cacheKey)
      .then((rec) => !cancelled && rec && setAi(rec))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [cacheKey]);

  const generate = async () => {
    setError('');
    setAiLoading(true);
    try {
      const { hasData, ...payload } = aggregate;
      const inRange = data.activity.filter((a) => {
        const t = new Date(a.at).getTime();
        return t >= range.start.getTime() && t <= range.end.getTime();
      });
      const roadmapDetails = data.items
        .filter((it) => isRoadmapItem(it) && !it.isLegacyStub)
        .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
        .slice(0, 10)
        .map((it) => summarizeRoadmapForAI(it));
      const { result, modelUsed } = await getGlobalInsight({ rangeLabel: label, aggregate: payload, habits, recentLog: recentActivityLines(inRange, 40), roadmapDetails, habitTracker: habitsForTracker(data.items) });
      logActivity('global_insight', null, { range: label });
      const rec = { key: cacheKey, createdAt: new Date().toISOString(), rangeLabel: label, result, modelUsed };
      await dbPut(STORES.INSIGHT_CACHE, rec);
      setAi(rec);
      resultReady({ title: 'Analisis mendalam siap', body: `Skor ${result.score}/100 · ${scoreLabel(result.score, 'global')}`, targetId: 'global-insight-result', go: onOpenInsights });
    } catch (err) {
      setError(err.message || 'Gagal membuat ringkasan.');
    } finally {
      setAiLoading(false);
    }
  };

  const t = aggregate.totals;
  const r = ai?.result;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[11px] font-extrabold uppercase tracking-wider text-leaf-700">Insight Menyeluruh</p>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ink-900">Gimana perjalananmu sejauh ini?</h1>
      </div>

      {/* Range picker */}
      <div className="rounded-3xl bg-paper-50 border-2 border-ink-900/20 p-3.5 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {RANGE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              className={`px-3 py-1.5 rounded-full border-2 text-xs font-extrabold ${
                preset === p.id ? 'bg-ink-900 text-white border-ink-900' : 'bg-white text-ink-700 border-ink-900/15 hover:border-ink-900/50'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {preset === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-ink-700">
            <CalendarRange className="w-4 h-4" />
            <input type="date" value={custom.start} max={custom.end || undefined} onChange={(e) => setCustom((c) => ({ ...c, start: e.target.value }))} className="px-2.5 py-1.5 rounded-xl border-2 border-ink-900/20 bg-white" />
            <span>s/d</span>
            <input type="date" value={custom.end} min={custom.start || undefined} onChange={(e) => setCustom((c) => ({ ...c, end: e.target.value }))} className="px-2.5 py-1.5 rounded-xl border-2 border-ink-900/20 bg-white" />
          </div>
        )}
        <p className="text-[11px] font-semibold text-ink-500">{label}</p>
      </div>

      {loadingData ? (
        <div className="flex items-center gap-2 text-sm text-ink-600 font-semibold py-10 justify-center">
          <Loader2 className="w-4 h-4 animate-spin" /> Menghitung aktivitas...
        </div>
      ) : (
        <>
          {/* Local stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <StatTile icon={CheckCircle2} value={t.tasksCompleted} label="tugas selesai" tone="bg-leaf-100" />
            <StatTile icon={Flag} value={t.phasesCompleted} label="fase tuntas" tone="bg-marigold-100" />
            <StatTile icon={Flame} value={`${t.longestStreakDays} hari`} label="streak terpanjang" tone="bg-coral-100" />
            <StatTile icon={Star} value={t.visionGoalsAchieved} label="impian tercapai" tone="bg-lake-100" />
            <StatTile icon={MapIcon} value={t.roadmapsCreated} label="roadmap dibuat" />
            <StatTile icon={Target} value={t.roadmapsFinished} label="roadmap selesai" />
            <StatTile icon={PauseCircle} value={t.roadmapsStalled} label="roadmap macet (>14 hari)" />
            <StatTile icon={Sparkles} value={t.visionBoards} label="vision board aktif" />
          </div>
          {t.tasksCompletedApproximate > 0 && (
            <p className="text-[11px] font-semibold text-ink-500">
              {t.tasksCompletedApproximate} tugas lama tanggalnya diperkirakan dari waktu update roadmap (tercatat sebelum fitur ini ada).
            </p>
          )}

          <div className="grid md:grid-cols-2 gap-3">
            <div className="rounded-3xl bg-white border-2 border-ink-900/20 p-4">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-ink-600 mb-3 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5" /> Tugas selesai per minggu
              </p>
              <WeeklyBars series={aggregate.weeklySeries} />
            </div>
            <div className="rounded-3xl bg-white border-2 border-ink-900/20 p-4">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-ink-600 mb-3 flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5" /> Perasaanmu saat menuntaskan fase
              </p>
              <MoodStrip moodCount={aggregate.moodCount} />
            </div>
          </div>

          {/* AI summary */}
          <div className="rounded-3xl bg-pine-950 text-white border-2 border-ink-900 shadow-pop p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-display text-lg font-extrabold">Analisis mendalam</p>
                <p className="text-xs text-leaf-200 font-medium max-w-md">
                  {ai ? `Dibuat ${formatInsightDate(ai.createdAt)}` : 'ARA membaca semua roadmap, vision board, dan kebiasaanmu, lalu menilai tiap roadmap dan menyusun rencana 7 hari ke depan.'}
                </p>
              </div>
              <button
                type="button"
                onClick={generate}
                disabled={aiLoading || !aggregate.hasData}
                className="sm-press inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-marigold-300 hover:bg-marigold-200 text-ink-900 text-xs font-extrabold disabled:opacity-40"
              >
                {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : ai ? <RefreshCw className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
                {aiLoading ? 'Menganalisis...' : ai ? 'Perbarui' : 'Buat Analisis Mendalam'}
                <EnergyCost action="global_insight" />
              </button>
            </div>
            {!aggregate.hasData && <p className="text-xs text-leaf-200 mt-3">Belum ada aktivitas di rentang ini. Coba rentang lain atau Lifetime.</p>}
            {error && <p className="text-xs font-bold text-coral-300 mt-3">{error}</p>}
            {aiLoading && (
              <AiWorking
                tone="dark"
                className="mt-3"
                title="ARA sedang menganalisis seluruh perjalananmu..."
                hints={['Membaca semua roadmap dan vision board', 'Mencari pola dari kebiasaanmu', 'Mengevaluasi tiap roadmap', 'Menyusun rencana 7 hari ke depan']}
              />
            )}
          </div>

          {r && (
            <div className="space-y-2.5 sm-enter">
              <div id="global-insight-result" className="space-y-2.5 rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-edge-sm p-4">
                <p data-reveal-focus className="font-display text-base sm:text-lg font-extrabold text-ink-900 leading-snug">{r.headline}</p>
                <ScoreMeter score={r.score} kind="global" reason={r.scoreReason} />
              </div>
              {r.celebrate?.length > 0 && (
                <InsightSection icon={PartyPopper} title="Layak dirayakan" tone="leaf"><InsightList items={r.celebrate} marker="★" /></InsightSection>
              )}
              {r.perRoadmap?.length > 0 && (
                <div className="rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-edge-sm p-4 space-y-2.5">
                  <h3 className="font-display text-base font-extrabold text-ink-900 flex items-center gap-2">
                    <ListChecks className="w-4 h-4 text-leaf-700" aria-hidden="true" /> Penilaian tiap roadmap
                  </h3>
                  <ul className="grid gap-2 md:grid-cols-2">
                    {r.perRoadmap.map((p, i) => (
                      <li key={i} className="rounded-2xl bg-white border-2 border-ink-900/10 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-extrabold text-ink-900 leading-snug">{p.title}</p>
                          {p.verdict && (
                            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${VERDICT_TONE[p.verdict] || 'bg-paper-200 text-ink-700'}`}>{p.verdict}</span>
                          )}
                        </div>
                        {p.evidence && <p className="text-xs font-semibold text-ink-600 mt-1 leading-relaxed">{p.evidence}</p>}
                        {p.nextAction && (
                          <p className="text-xs font-bold text-ink-800 mt-1.5">
                            <span className="text-leaf-700">Langkah berikutnya:</span> {p.nextAction}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {r.rootCauses?.length > 0 && (
                <InsightSection icon={Search} title="Yang paling menghambat" tone="coral"><InsightList items={r.rootCauses} /></InsightSection>
              )}
              {r.weekPlan?.length > 0 && (
                <InsightSection icon={CalendarCheck} title="Rencana 7 hari ke depan" tone="lake">
                  <ol className="space-y-1.5">
                    {r.weekPlan.map((d, i) => (
                      <li key={i} className="flex gap-2">
                        <span className="shrink-0 w-14 font-extrabold text-ink-900">{d.day}</span>
                        <span>
                          <b>{d.focus}</b>
                          {d.why ? <span className="text-ink-600">. {d.why}</span> : null}
                        </span>
                      </li>
                    ))}
                  </ol>
                </InsightSection>
              )}
              <div className="grid md:grid-cols-2 gap-2.5">
                {r.highlights.length > 0 && (
                  <InsightSection icon={Star} title="Sorotan" tone="leaf"><InsightList items={r.highlights} marker="★" /></InsightSection>
                )}
                {r.patterns.length > 0 && (
                  <InsightSection icon={TrendingUp} title="Pola yang terlihat" tone="lake"><InsightList items={r.patterns} /></InsightSection>
                )}
                {r.moodStory && <InsightSection icon={Heart} title="Cerita perasaanmu" tone="coral">{r.moodStory}</InsightSection>}
                {r.visionProgress && <InsightSection icon={Sparkles} title="Progres vision board" tone="marigold">{r.visionProgress}</InsightSection>}
              </div>
              {r.stalledItems.length > 0 && (
                <InsightSection icon={PauseCircle} title="Yang perlu dihidupkan lagi" tone="marigold">
                  <ul className="space-y-1.5">
                    {r.stalledItems.map((s, i) => (
                      <li key={i}><b>{s.title}</b>{s.suggestion ? `: ${s.suggestion}` : ''}</li>
                    ))}
                  </ul>
                </InsightSection>
              )}
              {r.nextFocus.length > 0 && (
                <InsightSection icon={Compass} title="Fokus berikutnya"><InsightList items={r.nextFocus} marker="num" /></InsightSection>
              )}
              {r.habits && (r.habits.rhythm || r.habits.patterns?.length > 0) && (
                <div className="rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-edge-sm p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-base font-extrabold text-ink-900 flex items-center gap-2">
                      <Activity className="w-4 h-4 text-lake-500" /> Kebiasaan & prediksi pola
                    </h3>
                    {onOpenActivity && (
                      <button type="button" onClick={onOpenActivity} className="text-[11px] font-extrabold text-leaf-700 hover:underline">
                        Lihat log aktivitas
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] font-semibold text-ink-500">Dihitung dari {habits.totalActions} aksi tercatat di {habits.activeDays} hari aktif.</p>
                  {r.habits.rhythm && <InsightSection icon={Clock} title="Ritme kamu" tone="lake">{r.habits.rhythm}</InsightSection>}
                  <div className="grid md:grid-cols-2 gap-2.5">
                    {r.habits.patterns.length > 0 && (
                      <InsightSection icon={TrendingUp} title="Pola dari data" tone="paper"><InsightList items={r.habits.patterns} /></InsightSection>
                    )}
                    {r.habits.prediction && <InsightSection icon={Compass} title="Prediksi" tone="marigold">{r.habits.prediction}</InsightSection>}
                    {r.habits.risks.length > 0 && (
                      <InsightSection icon={AlertTriangle} title="Risiko kebiasaan" tone="coral"><InsightList items={r.habits.risks} /></InsightSection>
                    )}
                    {r.habits.experiments.length > 0 && (
                      <InsightSection icon={FlaskConical} title="Coba minggu ini" tone="leaf"><InsightList items={r.habits.experiments} marker="num" /></InsightSection>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
