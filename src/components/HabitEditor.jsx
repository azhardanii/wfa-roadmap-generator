import React, { useState } from 'react';
import { Plus, X, RefreshCw } from 'lucide-react';
import { HABIT_KINDS, KIND_LABELS, WEEKDAY_SHORT, MAX_AMOUNT, cleanSchedule, formatAmount, normalizeHabit, habitStats, openSlots, suggestAmount, rewriteHabitText, defaultGoal } from '../services/habits';
import { addDays, todayYMD, formatDate } from '../services/timeframe';

const field = 'w-full rounded-xl border-2 border-ink-900/20 bg-white px-3 py-2 text-sm font-bold text-ink-900 outline-none focus:border-ink-900';
const label = 'block text-xs font-extrabold text-ink-800';

const toNum = (v) => {
  const raw = String(v ?? '').trim();
  const n = Number(raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw);
  return raw && Number.isFinite(n) ? n : NaN;
};

const scheduleReady = (s) => (s.kind === 'weekly' ? s.weekdays?.length > 0 : s.kind === 'monthly' ? s.monthDays?.length > 0 : s.kind === 'dates' ? s.dates?.length > 0 : true);
const PLAN_KEYS = ['schedule', 'start', 'end', 'goalTotal'];

function previewOf(habit, d) {
  const amount = toNum(d.amount);
  const goal = d.goalTotal === '' ? null : toNum(d.goalTotal);
  if (!d.start || !d.end || d.end < d.start) return null;
  return normalizeHabit({
    log: habit?.log || {},
    pauses: habit?.pauses || [],
    pausedFrom: habit?.pausedFrom || null,
    title: d.title || 'x',
    unit: d.unit,
    amount: amount > 0 ? amount : 1,
    goalTotal: goal > 0 ? goal : null,
    schedule: cleanSchedule(d.schedule),
    start: d.start,
    end: d.end
  });
}

export default function HabitEditor({ habit, onSave, onCancel, saveLabel = 'Simpan habit' }) {
  const today = todayYMD();
  const [draft, setDraft] = useState(() => {
    const schedule = habit?.schedule || { kind: 'daily', weekdays: [], monthDays: [], dates: [] };
    const goal = habit?.goalTotal ?? (habit?.start ? defaultGoal(normalizeHabit(habit, today)) : null);
    return {
      title: habit?.title || '',
      why: habit?.why || '',
      tip: habit?.tip || '',
      amount: String(habit?.amount ?? 1).replace('.', ','),
      goalTotal: goal == null ? '' : String(goal).replace('.', ','),
      goalFilled: habit?.goalTotal == null && goal != null,
      unit: habit?.unit || '',
      schedule,
      start: habit?.start || today,
      end: habit?.end || addDays(today, 29),
      basis: { amount: habit?.amount ?? 1, schedule }
    };
  });
  const [autoAmount, setAutoAmount] = useState(true);
  const [newDate, setNewDate] = useState('');
  const [error, setError] = useState('');

  const recompute = (d, { auto = autoAmount, force = false } = {}) => {
    let next = d;
    const goal = next.goalTotal === '' ? null : toNum(next.goalTotal);
    if ((auto || force) && goal > 0 && scheduleReady(next.schedule)) {
      const preview = previewOf(habit, next);
      const suggested = preview && suggestAmount(preview, today);
      if (suggested) next = { ...next, amount: String(suggested).replace('.', ',') };
    }
    const amount = toNum(next.amount);
    const target = { unit: next.unit, amount: amount > 0 ? amount : next.basis.amount, schedule: scheduleReady(next.schedule) ? next.schedule : next.basis.schedule };
    const from = { unit: next.unit, amount: next.basis.amount, schedule: next.basis.schedule };
    const title = rewriteHabitText(next.title, from, target);
    const why = rewriteHabitText(next.why, from, target);
    const tip = rewriteHabitText(next.tip, from, target);
    const synced = next.synced || title !== next.title || why !== next.why || tip !== next.tip;
    return { ...next, title, why, tip, synced, basis: { amount: target.amount, schedule: target.schedule } };
  };
  const update = (patch, opts) =>
    setDraft((d) => {
      const merged = { ...d, ...patch };
      const planChanged = PLAN_KEYS.some((k) => k in patch);
      return recompute(merged, { ...opts, auto: planChanged && (opts?.auto ?? autoAmount) });
    });
  const set = (patch) => update(patch);
  const setAmount = (value) => {
    setAutoAmount(false);
    update({ amount: value }, { auto: false });
  };
  const recalcFromGoal = () => {
    setAutoAmount(true);
    setDraft((d) => recompute(d, { force: true }));
  };

  const amountNow = toNum(draft.amount);
  const goalNow = draft.goalTotal === '' ? null : toNum(draft.goalTotal);
  const preview = previewOf(habit, draft);
  const pstats = preview ? habitStats(preview, today) : null;
  const slots = preview ? openSlots(preview, today) : 0;
  const unitText = draft.unit ? ` ${draft.unit}` : '';
  const leftAmount = pstats && goalNow > 0 ? Math.max(0, goalNow - pstats.doneAmount) : 0;
  const sessionsLeftNeeded = amountNow > 0 ? Math.ceil(leftAmount / amountNow - 1e-9) : 0;
  const summary = !(goalNow > 0)
    ? 'Isi target total dulu. Jumlah per sesi dihitung dari target dibagi sesi yang tersedia di jadwalmu.'
    : !(amountNow > 0)
      ? 'Isi jumlah per sesi, minimal lebih dari 0.'
      : `Tiap jadwal diketuk sekali = ${formatAmount(amountNow)}${unitText}.${pstats?.doneAmount ? ` Sudah terkumpul ${formatAmount(pstats.doneAmount)}${unitText}.` : ''} Sisa ${formatAmount(leftAmount)}${unitText} butuh ${sessionsLeftNeeded} sesi, jadwalmu masih menyediakan ${slots} sesi.${sessionsLeftNeeded > slots ? ' Belum cukup: tambah hari atau naikkan jumlah per sesi.' : ''}`;
  const suggestion = goalNow > 0 && preview && scheduleReady(draft.schedule) ? suggestAmount(preview, today) : null;
  const setSchedule = (patch) => update({ schedule: { ...draft.schedule, ...patch } });
  const toggleIn = (key, value) => setSchedule({ [key]: draft.schedule[key]?.includes(value) ? draft.schedule[key].filter((v) => v !== value) : [...(draft.schedule[key] || []), value] });

  const submit = (e) => {
    e.preventDefault();
    if (!draft.title.trim()) return setError('Tulis nama habit dulu.');
    if (!draft.start || !draft.end || draft.end < draft.start) return setError('Tanggal selesai harus sama atau setelah tanggal mulai.');
    const s = draft.schedule;
    if (s.kind === 'weekly' && !s.weekdays?.length) return setError('Pilih minimal satu hari dalam seminggu.');
    if (s.kind === 'monthly' && !s.monthDays?.length) return setError('Pilih minimal satu tanggal dalam sebulan.');
    if (s.kind === 'dates' && !s.dates?.length) return setError('Tambahkan minimal satu tanggal.');
    const goal = toNum(draft.goalTotal);
    if (!(goal > 0)) return setError('Isi target total dulu, minimal lebih dari 0.');
    const amount = toNum(draft.amount);
    if (!(amount > 0)) return setError('Isi jumlah per sesi, minimal lebih dari 0.');
    setError('');
    const fields = { ...draft };
    delete fields.basis;
    delete fields.synced;
    delete fields.goalFilled;
    onSave({ ...fields, title: draft.title.trim(), amount: Math.min(MAX_AMOUNT, amount), goalTotal: goal, schedule: cleanSchedule(s) });
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <label className={label}>
        Nama habit
        <input value={draft.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} placeholder="Contoh: Upload konten" className={`${field} mt-1`} autoFocus={!habit?.title} />
      </label>
      <div className="grid grid-cols-2 sm:grid-cols-[1.4fr_1fr_1fr] gap-2 sm:items-end">
        <div className="col-span-2 sm:col-span-1 rounded-2xl border-2 border-ink-900 bg-marigold-100 p-2.5 shadow-[0_4px_0_0_rgba(16,36,29,0.9)]">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="habit-goal-total" className="text-xs font-extrabold text-ink-900">Target total</label>
            <span className="text-[11px] font-bold text-ink-700">Wajib diisi</span>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <input id="habit-goal-total" inputMode="decimal" required aria-required="true" aria-describedby="habit-goal-hint" value={draft.goalTotal} onChange={(e) => set({ goalTotal: e.target.value, goalFilled: false })} placeholder="202,7" className="min-w-0 w-full rounded-xl border-2 border-ink-900 bg-white px-3 py-2 text-lg font-extrabold tabular-nums text-ink-900 outline-none focus:ring-2 focus:ring-ink-900 focus:ring-offset-1" />
            {draft.unit && <span className="shrink-0 text-sm font-extrabold text-ink-800" aria-hidden="true">{draft.unit}</span>}
          </div>
          <p id="habit-goal-hint" className="mt-1.5 text-[11px] font-semibold text-ink-700 leading-snug">
            {draft.goalFilled ? 'Diisi dari jadwal lama. Ubah kalau targetmu beda.' : 'Total yang ingin dicapai di akhir periode. Jumlah per sesi dihitung dari sini.'}
          </p>
        </div>
        <label className={label}>
          Per sesi
          <input inputMode="decimal" value={draft.amount} onChange={(e) => setAmount(e.target.value)} placeholder="10" className={`${field} mt-1`} />
        </label>
        <label className={label}>
          Satuan
          <input value={draft.unit} maxLength={24} onChange={(e) => set({ unit: e.target.value })} placeholder="km, halaman, konten" className={`${field} mt-1`} />
        </label>
      </div>
      <div className="-mt-2 space-y-1.5" aria-live="polite">
        <p className="text-[11px] font-semibold text-ink-700 leading-relaxed">{summary}</p>
        {goalNow > 0 && autoAmount && <p className="text-[11px] font-bold text-leaf-700">Jumlah per sesi dihitung ulang otomatis tiap kali jadwal, tanggal, atau target diubah.</p>}
        {goalNow > 0 && !autoAmount && suggestion && suggestion !== amountNow && (
          <button type="button" onClick={recalcFromGoal} className="sm-press-soft inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-marigold-200 text-[11px] font-extrabold text-ink-900">
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Hitung dari target: {formatAmount(suggestion)}{unitText}/sesi
          </button>
        )}
        {draft.synced && <p className="text-[11px] font-bold text-ink-800">Nama dan catatan habit ikut disesuaikan dengan jadwal dan jumlah baru. Cek lagi sebelum simpan.</p>}
      </div>

      <fieldset>
        <legend className={label}>Jadwal</legend>
        <div className="mt-1.5 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {HABIT_KINDS.map((k) => (
            <button key={k} type="button" aria-pressed={draft.schedule.kind === k} onClick={() => setSchedule({ kind: k })} className={`rounded-xl border-2 px-2 py-2 text-[11px] font-extrabold ${draft.schedule.kind === k ? 'bg-ink-900 border-ink-900 text-white' : 'bg-white border-ink-900/15 text-ink-800 hover:border-ink-900/50'}`}>
              {KIND_LABELS[k]}
            </button>
          ))}
        </div>
        {draft.schedule.kind === 'weekly' && (
          <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Hari dalam seminggu">
            {WEEKDAY_SHORT.map((d, i) => (
              <button key={d} type="button" aria-pressed={draft.schedule.weekdays?.includes(i + 1)} onClick={() => toggleIn('weekdays', i + 1)} className={`w-11 h-11 rounded-xl border-2 text-xs font-extrabold ${draft.schedule.weekdays?.includes(i + 1) ? 'bg-marigold-200 border-ink-900 text-ink-900' : 'bg-white border-ink-900/15 text-ink-700'}`}>
                {d}
              </button>
            ))}
          </div>
        )}
        {draft.schedule.kind === 'monthly' && (
          <div className="mt-2 grid grid-cols-7 gap-1" role="group" aria-label="Tanggal dalam sebulan">
            {Array.from({ length: 31 }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" aria-pressed={draft.schedule.monthDays?.includes(n)} onClick={() => toggleIn('monthDays', n)} className={`h-10 rounded-lg border-2 text-xs font-extrabold tabular-nums ${draft.schedule.monthDays?.includes(n) ? 'bg-marigold-200 border-ink-900 text-ink-900' : 'bg-white border-ink-900/15 text-ink-700'}`}>
                {n}
              </button>
            ))}
            <p className="col-span-7 text-[11px] font-semibold text-ink-600 mt-1">Tanggal 29-31 di bulan yang lebih pendek pindah ke hari terakhir bulan itu.</p>
          </div>
        )}
        {draft.schedule.kind === 'dates' && (
          <div className="mt-2 space-y-2">
            <div className="flex gap-2">
              <label className="sr-only" htmlFor="habit-new-date">Tambah tanggal</label>
              <input id="habit-new-date" type="date" value={newDate} min={draft.start} max={draft.end} onChange={(e) => setNewDate(e.target.value)} className={field} />
              <button type="button" disabled={!newDate} onClick={() => { if (newDate) setSchedule({ dates: [...new Set([...(draft.schedule.dates || []), newDate])].sort() }); setNewDate(''); }} className="sm-press shrink-0 inline-flex items-center gap-1 rounded-xl bg-ink-900 px-3 text-xs font-extrabold text-white disabled:opacity-40 disabled:cursor-not-allowed">
                <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Tambah
              </button>
            </div>
            <ul className="flex flex-wrap gap-1.5">
              {(draft.schedule.dates || []).map((d) => (
                <li key={d} className="inline-flex items-center gap-1 rounded-full bg-paper-100 border border-ink-900/15 pl-3 pr-1 py-1 text-[11px] font-bold text-ink-800">
                  {formatDate(d)}
                  <button type="button" onClick={() => setSchedule({ dates: draft.schedule.dates.filter((x) => x !== d) })} className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-paper-300" aria-label={`Hapus ${formatDate(d)}`}>
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </fieldset>

      <div className="grid grid-cols-2 gap-2">
        <label className={label}>
          Mulai
          <input type="date" value={draft.start} onChange={(e) => set({ start: e.target.value })} className={`${field} mt-1`} />
        </label>
        <label className={label}>
          Selesai
          <input type="date" value={draft.end} min={draft.start} onChange={(e) => set({ end: e.target.value })} className={`${field} mt-1`} />
        </label>
      </div>

      <label className={label}>
        Kenapa habit ini penting <span className="font-semibold text-ink-600">(opsional)</span>
        <textarea value={draft.why} maxLength={400} rows={2} onChange={(e) => set({ why: e.target.value })} className={`${field} mt-1 resize-none`} />
      </label>
      <label className={label}>
        Tips menjalankannya <span className="font-semibold text-ink-600">(opsional)</span>
        <textarea value={draft.tip} maxLength={400} rows={2} onChange={(e) => set({ tip: e.target.value })} className={`${field} mt-1 resize-none`} />
      </label>

      {error && (
        <p className="text-xs font-bold text-coral-600" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className="px-4 py-2.5 rounded-full text-sm font-extrabold text-ink-700 hover:bg-paper-200">
            Batal
          </button>
        )}
        <button type="submit" className="sm-press px-5 py-2.5 rounded-full bg-ink-900 text-white text-sm font-extrabold hover:bg-ink-800">
          {saveLabel}
        </button>
      </div>
      <p className="text-[11px] font-semibold text-ink-600">Catatan hari yang sudah lewat tetap tersimpan walau jadwal diubah.</p>
    </form>
  );
}
