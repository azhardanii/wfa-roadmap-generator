import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { HABIT_KINDS, KIND_LABELS, WEEKDAY_SHORT, MAX_AMOUNT, cleanSchedule, dueDays, formatAmount } from '../services/habits';
import { addDays, todayYMD, formatDate } from '../services/timeframe';

const field = 'w-full rounded-xl border-2 border-ink-900/20 bg-white px-3 py-2 text-sm font-bold text-ink-900 outline-none focus:border-ink-900';
const label = 'block text-xs font-extrabold text-ink-800';

const toNum = (v) => {
  const raw = String(v ?? '').trim();
  const n = Number(raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw);
  return raw && Number.isFinite(n) ? n : NaN;
};

export default function HabitEditor({ habit, onSave, onCancel, saveLabel = 'Simpan habit' }) {
  const today = todayYMD();
  const [draft, setDraft] = useState(() => ({
    title: habit?.title || '',
    why: habit?.why || '',
    tip: habit?.tip || '',
    amount: habit?.amount ?? 1,
    goalTotal: habit?.goalTotal ?? '',
    unit: habit?.unit || '',
    schedule: habit?.schedule || { kind: 'daily', weekdays: [], monthDays: [], dates: [] },
    start: habit?.start || today,
    end: habit?.end || addDays(today, 29)
  }));
  const [newDate, setNewDate] = useState('');
  const [error, setError] = useState('');
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const amountNow = toNum(draft.amount);
  const goalNow = draft.goalTotal === '' ? null : toNum(draft.goalTotal);
  const sessionsAvail = draft.start && draft.end && draft.end >= draft.start ? dueDays({ start: draft.start, end: draft.end, schedule: cleanSchedule(draft.schedule), pauses: [], pausedFrom: null }).length : 0;
  const unitText = draft.unit ? ` ${draft.unit}` : '';
  const summary = !(amountNow > 0)
    ? 'Tiap jadwal cukup diketuk sekali. Isi jumlah per sesi dulu.'
    : goalNow > 0
      ? `Tiap jadwal diketuk sekali = ${formatAmount(amountNow)}${unitText}. Target ${formatAmount(goalNow)}${unitText} butuh ${Math.ceil(goalNow / amountNow)} sesi, jadwalmu menyediakan ${sessionsAvail} sesi.${Math.ceil(goalNow / amountNow) > sessionsAvail ? ' Belum cukup: tambah hari atau naikkan jumlah per sesi.' : ''}`
      : `Tiap jadwal diketuk sekali = ${formatAmount(amountNow)}${unitText}. Tanpa target total, bunga mekar saat semua ${sessionsAvail} sesi di jadwal tercatat.`;
  const setSchedule = (patch) => setDraft((d) => ({ ...d, schedule: { ...d.schedule, ...patch } }));
  const toggleIn = (key, value) => setSchedule({ [key]: draft.schedule[key]?.includes(value) ? draft.schedule[key].filter((v) => v !== value) : [...(draft.schedule[key] || []), value] });

  const submit = (e) => {
    e.preventDefault();
    if (!draft.title.trim()) return setError('Tulis nama habit dulu.');
    if (!draft.start || !draft.end || draft.end < draft.start) return setError('Tanggal selesai harus sama atau setelah tanggal mulai.');
    const s = draft.schedule;
    if (s.kind === 'weekly' && !s.weekdays?.length) return setError('Pilih minimal satu hari dalam seminggu.');
    if (s.kind === 'monthly' && !s.monthDays?.length) return setError('Pilih minimal satu tanggal dalam sebulan.');
    if (s.kind === 'dates' && !s.dates?.length) return setError('Tambahkan minimal satu tanggal.');
    setError('');
    const amount = toNum(draft.amount);
    if (!(amount > 0)) return setError('Isi jumlah per sesi, minimal lebih dari 0.');
    const goal = draft.goalTotal === '' ? null : toNum(draft.goalTotal);
    if (goal != null && !(goal > 0)) return setError('Target total harus lebih dari 0, atau kosongkan.');
    onSave({ ...draft, title: draft.title.trim(), amount: Math.min(MAX_AMOUNT, amount), goalTotal: goal, schedule: cleanSchedule(s) });
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <label className={label}>
        Nama habit
        <input value={draft.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} placeholder="Contoh: Upload konten" className={`${field} mt-1`} autoFocus={!habit?.title} />
      </label>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <label className={label}>
          Per sesi
          <input inputMode="decimal" value={draft.amount} onChange={(e) => set({ amount: e.target.value })} placeholder="10" className={`${field} mt-1`} />
        </label>
        <label className={label}>
          Satuan
          <input value={draft.unit} maxLength={24} onChange={(e) => set({ unit: e.target.value })} placeholder="km, halaman, konten" className={`${field} mt-1`} />
        </label>
        <label className={`${label} col-span-2 sm:col-span-1`}>
          Target total <span className="font-semibold text-ink-600">(opsional)</span>
          <input inputMode="decimal" value={draft.goalTotal} onChange={(e) => set({ goalTotal: e.target.value })} placeholder="202,7" className={`${field} mt-1`} />
        </label>
      </div>
      <p className="text-[11px] font-semibold text-ink-700 -mt-2 leading-relaxed">{summary}</p>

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
