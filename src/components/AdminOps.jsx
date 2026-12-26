import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, PauseCircle, PlayCircle, Megaphone, ToggleLeft, Tag, Plus, Trash2 } from 'lucide-react';
import RetryButton from './RetryButton';
import NumberInput from './NumberInput';
import { Tile, DailyBars } from './AdminStats';
import { adminOps, adminUpdateOps, adminAiUsage, formatRupiah } from '../services/accountApi';
import { addDays, todayYMD } from '../services/timeframe';

const ACTION_LABELS = {
  roadmap: 'Buat roadmap',
  refine_step: 'Perbaiki langkah',
  habit_from_task: 'Habit dari task',
  habits_from_goal: 'Habit dari vision',
  habit_insight: 'Insight habit',
  phase_insight: 'Insight fase',
  vision_insight: 'Insight vision',
  global_insight: 'Insight global',
  vision_roadmaps_insight: 'Evaluasi roadmap vision',
  reschedule: 'Jadwal ulang'
};
const FLAG_OPTIONS = [
  { value: 'all', label: 'Semua pengguna' },
  { value: 'admin', label: 'Admin saja' },
  { value: 'off', label: 'Mati' }
];
const num = (n) => Number(n || 0).toLocaleString('id-ID');
const usd = (n) => (n == null ? '-' : `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`);

const card = 'rounded-[24px] bg-paper-50 border-2 border-ink-900/15 p-5 sm:p-6';
const input = 'w-full rounded-xl border-2 border-ink-900/20 bg-white px-3 py-2 text-sm font-semibold text-ink-900 focus:border-ink-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-marigold-400';

const MAX_PACKS = 6;

const toDraft = (p) => ({
  pricePerCredit: String(p.pricePerCredit),
  min: String(p.custom.min),
  packs: p.packs.map((x, i) => ({ key: `${x.id}-${i}`, credits: String(x.credits), price: String(x.price) }))
});

const fromDraft = (d) => ({
  pricePerCredit: Number(d.pricePerCredit),
  custom: { min: Number(d.min) },
  packs: d.packs.map((x) => ({ credits: Number(x.credits), price: Number(x.price) }))
});

function PricingEditor({ pricing, defaults, saving, onSave }) {
  const [draft, setDraft] = useState(() => toDraft(pricing));
  useEffect(() => setDraft(toDraft(pricing)), [pricing]);
  const unit = Number(draft.pricePerCredit) || 0;
  const changed = JSON.stringify(fromDraft(draft)) !== JSON.stringify(fromDraft(toDraft(pricing)));
  const setPack = (i, field, value) => setDraft((d) => ({ ...d, packs: d.packs.map((p, j) => (j === i ? { ...p, [field]: value } : p)) }));
  const field = 'w-full rounded-xl border-2 border-ink-900/20 bg-white px-3 py-2 text-sm font-bold text-ink-900 focus:border-ink-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-marigold-400';

  return (
    <section className={`${card} lg:col-span-2`} aria-labelledby="pricing-title">
      <h2 id="pricing-title" className="font-display text-lg font-extrabold text-ink-900 flex items-center gap-2">
        <Tag className="w-5 h-5 text-leaf-700" aria-hidden="true" /> Harga Energy
      </h2>
      <p className="mt-1 text-sm font-semibold text-ink-600 leading-relaxed">
        Berlaku untuk isi ulang di aplikasi, paling lama 30 detik setelah disimpan. Badge hemat dihitung otomatis dari harga per Energy. Produk yang dibeli langsung di halaman Lynk.id dapat Energy paket hanya kalau harganya sama persis dengan paket di sini.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 max-w-xl">
        <label className="text-xs font-extrabold text-ink-700" htmlFor="price-unit">
          Harga per Energy (Rp)
          <NumberInput id="price-unit" value={draft.pricePerCredit} onChange={(v) => setDraft((d) => ({ ...d, pricePerCredit: v }))} maxDigits={7} className={`${field} mt-1`} />
        </label>
        <label className="text-xs font-extrabold text-ink-700" htmlFor="price-min">
          Minimal isi sendiri (Energy)
          <NumberInput id="price-min" value={draft.min} onChange={(v) => setDraft((d) => ({ ...d, min: v }))} maxDigits={6} className={`${field} mt-1`} />
          <span className="mt-1 block font-semibold text-ink-600">= {formatRupiah((Number(draft.min) || 0) * unit)}, jumlah bebas tanpa kelipatan</span>
        </label>
      </div>

      <p className="mt-5 text-xs font-extrabold text-ink-700">Paket</p>
      <ul className="mt-2 grid gap-2">
        {draft.packs.map((p, i) => {
          const credits = Number(p.credits) || 0;
          const save = credits * unit - (Number(p.price) || 0);
          return (
            <li key={p.key} className="grid grid-cols-[1fr_1fr_auto] sm:grid-cols-[9rem_11rem_1fr_auto] items-end gap-2 rounded-2xl bg-paper-100 p-2.5">
              <label className="text-[11px] font-extrabold text-ink-700" htmlFor={`pack-credits-${i}`}>
                Energy
                <NumberInput id={`pack-credits-${i}`} value={p.credits} onChange={(v) => setPack(i, 'credits', v)} maxDigits={7} className={`${field} mt-1`} />
              </label>
              <label className="text-[11px] font-extrabold text-ink-700" htmlFor={`pack-price-${i}`}>
                Harga (Rp)
                <NumberInput id={`pack-price-${i}`} value={p.price} onChange={(v) => setPack(i, 'price', v)} maxDigits={9} className={`${field} mt-1`} />
              </label>
              <p className={`col-span-3 sm:col-span-1 order-last sm:order-none pb-2 text-xs font-bold ${save > 0 ? 'text-leaf-700' : save < 0 ? 'text-coral-600' : 'text-ink-600'}`}>
                {!credits || !unit ? '' : save > 0 ? `Badge: Hemat ${formatRupiah(save)} (${Math.round((save / (credits * unit)) * 100)}%)` : save < 0 ? `Lebih mahal ${formatRupiah(-save)} dari harga satuan` : 'Sama dengan harga satuan, tanpa badge'}
              </p>
              <button
                type="button"
                onClick={() => setDraft((d) => ({ ...d, packs: d.packs.filter((_, j) => j !== i) }))}
                aria-label={`Hapus paket ${p.credits || 'baru'} Energy`}
                className="sm-press mb-0.5 w-10 h-10 rounded-xl text-ink-600 hover:bg-coral-100 hover:text-coral-600 flex items-center justify-center"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </li>
          );
        })}
        {!draft.packs.length && <li className="text-sm font-semibold text-ink-600">Belum ada paket. Pengguna hanya bisa isi sendiri.</li>}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {draft.packs.length < MAX_PACKS && (
          <button
            type="button"
            onClick={() => setDraft((d) => ({ ...d, packs: [...d.packs, { key: `new-${Date.now()}`, credits: '', price: '' }] }))}
            className="sm-press inline-flex items-center gap-1.5 rounded-full bg-paper-200 px-4 py-2 text-sm font-extrabold text-ink-900 hover:bg-paper-300"
          >
            <Plus className="w-4 h-4" aria-hidden="true" /> Tambah paket
          </button>
        )}
        <button
          type="button"
          onClick={() => setDraft(toDraft(defaults))}
          className="sm-press rounded-full px-4 py-2 text-sm font-extrabold text-ink-700 hover:bg-paper-200"
        >
          Isi harga bawaan
        </button>
        <button
          type="button"
          disabled={!changed || saving}
          onClick={() => onSave(fromDraft(draft))}
          className="sm-press ml-auto inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-4 py-2 text-sm font-extrabold text-white hover:bg-ink-800 disabled:opacity-45 disabled:cursor-not-allowed"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />} Simpan harga
        </button>
      </div>
    </section>
  );
}

function OpsControls() {
  const [state, setState] = useState({ loading: true, error: '', data: null });
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    adminOps()
      .then((data) => {
        setState({ loading: false, error: '', data });
        setDraft({ pauseMessage: data.aiPause.message, text: data.announcement.text, tone: data.announcement.tone });
      })
      .catch((err) => setState({ loading: false, error: err.message, data: null }));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (key, patch, done) => {
    setSaving(key);
    setMessage('');
    try {
      const data = await adminUpdateOps(patch);
      setState({ loading: false, error: '', data });
      setMessage(done);
    } catch (err) {
      setMessage(`Gagal: ${err.message}`);
    } finally {
      setSaving('');
    }
  };

  if (state.loading && !state.data) {
    return (
      <p className="flex items-center gap-2 text-sm font-semibold text-ink-600" role="status">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Memuat pengaturan...
      </p>
    );
  }
  if (state.error) {
    return (
      <div className="flex flex-wrap items-center gap-2" role="alert">
        <p className="text-sm font-bold text-coral-600">{state.error}</p>
        <RetryButton onClick={load} />
      </div>
    );
  }

  const { aiPause, announcement, flagDefs, pricing, defaultPricing } = state.data;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className={`${card} ${aiPause.paused ? 'border-marigold-400 bg-marigold-100' : ''}`} aria-labelledby="ai-pause-title">
        <h2 id="ai-pause-title" className="font-display text-lg font-extrabold text-ink-900 flex items-center gap-2">
          {aiPause.paused ? <PauseCircle className="w-5 h-5 text-marigold-700" aria-hidden="true" /> : <PlayCircle className="w-5 h-5 text-leaf-700" aria-hidden="true" />}
          Bantuan AI {aiPause.paused ? 'sedang dihentikan' : 'menyala'}
        </h2>
        <p className="mt-1 text-sm font-semibold text-ink-600 leading-relaxed">
          Saat dihentikan, semua permintaan AI ditolak sebelum Energy dipotong. Pengguna melihat pesan di bawah sebagai banner. Berlaku paling lama 30 detik setelah disimpan.
        </p>
        <label className="mt-3 block text-xs font-extrabold text-ink-700">
          Pesan untuk pengguna
          <input className={`${input} mt-1`} maxLength={240} value={draft?.pauseMessage || ''} onChange={(e) => setDraft((d) => ({ ...d, pauseMessage: e.target.value }))} placeholder="Contoh: Kami sedang memperbaiki gangguan dari penyedia AI. Coba lagi sekitar jam 15.00." />
        </label>
        <button
          type="button"
          disabled={saving === 'pause'}
          onClick={() => save('pause', { aiPause: { paused: !aiPause.paused, message: draft.pauseMessage } }, aiPause.paused ? 'Bantuan AI dinyalakan lagi.' : 'Bantuan AI dihentikan.')}
          className={`sm-press mt-3 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-extrabold text-white disabled:opacity-45 disabled:cursor-not-allowed ${aiPause.paused ? 'bg-leaf-600 hover:bg-leaf-700' : 'bg-coral-600 hover:bg-ink-900'}`}
        >
          {saving === 'pause' && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
          {aiPause.paused ? 'Nyalakan lagi' : 'Hentikan bantuan AI'}
        </button>
      </section>

      <section className={card} aria-labelledby="announce-title">
        <h2 id="announce-title" className="font-display text-lg font-extrabold text-ink-900 flex items-center gap-2">
          <Megaphone className="w-5 h-5 text-leaf-700" aria-hidden="true" /> Pengumuman
        </h2>
        <p className="mt-1 text-sm font-semibold text-ink-600 leading-relaxed">Tampil di atas halaman untuk semua pengguna sampai mereka menutupnya. Kosongkan untuk mencabut.</p>
        <label className="mt-3 block text-xs font-extrabold text-ink-700">
          Isi pengumuman
          <textarea className={`${input} mt-1 min-h-[76px]`} maxLength={280} value={draft?.text || ''} onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))} />
        </label>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="text-xs font-extrabold text-ink-700 flex items-center gap-2">
            Nada
            <select className={`${input} w-auto py-1.5`} value={draft?.tone || 'info'} onChange={(e) => setDraft((d) => ({ ...d, tone: e.target.value }))}>
              <option value="info">Info (hijau)</option>
              <option value="warning">Peringatan (merah)</option>
            </select>
          </label>
          <button
            type="button"
            disabled={saving === 'announce' || ((draft?.text || '') === announcement.text && (draft?.tone || 'info') === announcement.tone)}
            onClick={() => save('announce', { announcement: { text: draft.text, tone: draft.tone } }, draft.text.trim() ? 'Pengumuman tayang.' : 'Pengumuman dicabut.')}
            className="sm-press inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-4 py-2 text-sm font-extrabold text-white hover:bg-ink-800 disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {saving === 'announce' && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />} Simpan pengumuman
          </button>
        </div>
      </section>

      {pricing && <PricingEditor pricing={pricing} defaults={defaultPricing || pricing} saving={saving === 'pricing'} onSave={(next) => save('pricing', { pricing: next }, 'Harga Energy disimpan.')} />}

      <section className={`${card} lg:col-span-2`} aria-labelledby="flags-title">
        <h2 id="flags-title" className="font-display text-lg font-extrabold text-ink-900 flex items-center gap-2">
          <ToggleLeft className="w-5 h-5 text-leaf-700" aria-hidden="true" /> Fitur bertahap
        </h2>
        <p className="mt-1 text-sm font-semibold text-ink-600">Nyalakan fitur baru untuk admin dulu, lalu buka ke semua pengguna. Pengguna perlu memuat ulang halaman.</p>
        <ul className="mt-3 divide-y divide-ink-900/10">
          {flagDefs.map((f) => (
            <li key={f.name} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
              <span className="text-sm font-extrabold text-ink-900">{f.label}</span>
              <select
                aria-label={`Status ${f.label}`}
                className={`${input} w-auto py-1.5`}
                value={f.value}
                disabled={saving === f.name}
                onChange={(e) => save(f.name, { flags: { [f.name]: e.target.value } }, `${f.label}: ${FLAG_OPTIONS.find((o) => o.value === e.target.value)?.label}.`)}
              >
                {FLAG_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      </section>

      {message && (
        <p className="lg:col-span-2 text-sm font-bold text-ink-800" role="status">
          {message}
        </p>
      )}
    </div>
  );
}

function AiCost() {
  const [days, setDays] = useState(30);
  const [state, setState] = useState({ loading: true, error: '', data: null });

  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    adminAiUsage(days)
      .then((data) => setState({ loading: false, error: '', data }))
      .catch((err) => setState({ loading: false, error: err.message, data: null }));
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  const view = useMemo(() => {
    const data = state.data;
    if (!data) return null;
    const today = todayYMD();
    const series = Array.from({ length: data.days }, (_, i) => ({ day: addDays(today, i - data.days + 1), tokens: 0, cost: 0 }));
    const byDay = Object.fromEntries(series.map((d) => [d.day, d]));
    const byAction = {};
    let calls = 0;
    let failed = 0;
    let tokens = 0;
    let cost = 0;
    let costKnown = false;
    for (const r of data.daily) {
      const t = r.inputTokens + r.outputTokens;
      if (byDay[r.day]) {
        byDay[r.day].tokens += t;
        byDay[r.day].cost += r.costUsd || 0;
      }
      const a = (byAction[r.action] ||= { action: r.action, calls: 0, failed: 0, tokens: 0, cost: 0, costKnown: false });
      a.calls += r.calls;
      a.failed += r.failed;
      a.tokens += t;
      if (r.costUsd != null) {
        a.cost += r.costUsd;
        a.costKnown = true;
        costKnown = true;
      }
      calls += r.calls;
      failed += r.failed;
      tokens += t;
      cost += r.costUsd || 0;
    }
    return { series, actions: Object.values(byAction).sort((a, b) => b.tokens - a.tokens), calls, failed, tokens, cost: costKnown ? cost : null };
  }, [state.data]);

  const idr = (n) => (n == null || !state.data?.usdToIdr ? null : formatRupiah(n * state.data.usdToIdr));

  return (
    <section className="space-y-4" aria-labelledby="ai-cost-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="ai-cost-title" className="font-display text-xl font-extrabold text-ink-900">
          Biaya AI
        </h2>
        <div className="flex gap-1 rounded-full bg-paper-200 p-1" role="group" aria-label="Rentang hari">
          {[7, 30, 90].map((d) => (
            <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)} className={`rounded-full px-3 py-1.5 text-xs font-extrabold ${days === d ? 'bg-ink-900 text-white' : 'text-ink-600 hover:text-ink-900'}`}>
              {d} hari
            </button>
          ))}
        </div>
      </div>

      {state.loading && !view ? (
        <p className="flex items-center gap-2 text-sm font-semibold text-ink-600" role="status">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Memuat pemakaian AI...
        </p>
      ) : state.error ? (
        <div className="flex flex-wrap items-center gap-2" role="alert">
          <p className="text-sm font-bold text-coral-600">{state.error}</p>
          <RetryButton onClick={load} />
        </div>
      ) : view && view.calls === 0 ? (
        <p className="rounded-2xl bg-paper-200 px-4 py-3 text-sm font-semibold text-ink-700">Belum ada pemakaian AI tercatat dalam {days} hari terakhir. Catatan dimulai sejak versi ini dipasang.</p>
      ) : view ? (
        <>
          {!state.data.pricesSet && (
            <p className="rounded-2xl border-2 border-marigold-400 bg-marigold-100 px-4 py-3 text-sm font-semibold text-ink-800">
              Harga model belum diatur, jadi biaya belum bisa dihitung. Isi secret <code className="font-mono font-bold">GEMINI_PRICES</code> di Cloudflare (harga USD per 1 juta token).
            </p>
          )}
          <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
            <Tile focal label={`Biaya ${days} hari`} value={view.cost == null ? '-' : idr(view.cost) || usd(view.cost)} sub={view.cost != null && idr(view.cost) ? usd(view.cost) : undefined} />
            <Tile label="Permintaan AI" value={num(view.calls)} sub={view.failed ? `${num(view.failed)} gagal` : 'Tidak ada yang gagal'} />
            <Tile label="Token" value={num(view.tokens)} />
            <Tile label="Rata-rata token per permintaan" value={num(Math.round(view.tokens / Math.max(1, view.calls)))} />
          </div>
          <DailyBars days={view.series} metric={{ key: 'tokens', title: 'Token AI per hari', format: (n) => `${num(n)} token`, note: 'Termasuk token berpikir model dan percobaan ulang ke model cadangan.' }} />
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl bg-white border-2 border-ink-900/10 p-4">
              <h3 className="text-sm font-extrabold text-ink-900">Per aksi</h3>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[11px] text-ink-600">
                      <th className="py-1.5 pr-3 font-bold">Aksi</th>
                      <th className="py-1.5 pr-3 font-bold text-right">Permintaan</th>
                      <th className="py-1.5 pr-3 font-bold text-right">Token</th>
                      <th className="py-1.5 font-bold text-right">Biaya</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-900/[0.07]">
                    {view.actions.map((a) => (
                      <tr key={a.action}>
                        <td className="py-2 pr-3 font-extrabold text-ink-900">{ACTION_LABELS[a.action] || a.action}</td>
                        <td className="py-2 pr-3 text-right font-bold tabular-nums">
                          {num(a.calls)}
                          {a.failed > 0 && <span className="text-coral-600"> ({num(a.failed)} gagal)</span>}
                        </td>
                        <td className="py-2 pr-3 text-right font-bold tabular-nums">{num(a.tokens)}</td>
                        <td className="py-2 text-right font-bold tabular-nums">{a.costKnown ? idr(a.cost) || usd(a.cost) : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="rounded-2xl bg-white border-2 border-ink-900/10 p-4">
              <h3 className="text-sm font-extrabold text-ink-900">20 pengguna terbesar</h3>
              {!state.data.topUsers.length ? (
                <p className="mt-2 text-xs font-semibold text-ink-600">Belum ada data.</p>
              ) : (
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-[11px] text-ink-600">
                        <th className="py-1.5 pr-3 font-bold">Pengguna</th>
                        <th className="py-1.5 pr-3 font-bold text-right">Permintaan</th>
                        <th className="py-1.5 pr-3 font-bold text-right">Token</th>
                        <th className="py-1.5 font-bold text-right">Biaya</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink-900/[0.07]">
                      {state.data.topUsers.map((u) => (
                        <tr key={u.userId}>
                          <td className="py-2 pr-3 font-bold text-ink-900 max-w-[180px] truncate" title={u.email}>
                            {u.email || u.userId}
                          </td>
                          <td className="py-2 pr-3 text-right font-bold tabular-nums">{num(u.calls)}</td>
                          <td className="py-2 pr-3 text-right font-bold tabular-nums">{num(u.tokens)}</td>
                          <td className="py-2 text-right font-bold tabular-nums">{u.costUsd == null ? '-' : idr(u.costUsd) || usd(u.costUsd)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </>
      ) : null}
    </section>
  );
}

export default function AdminOps() {
  return (
    <div className="space-y-8">
      <OpsControls />
      <AiCost />
    </div>
  );
}
