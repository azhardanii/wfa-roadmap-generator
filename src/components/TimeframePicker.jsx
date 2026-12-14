import React, { useEffect, useState } from 'react';
import { CalendarDays, AlertTriangle } from 'lucide-react';
import { TIMEFRAME_PRESETS, formatRange, resolveTimeframe, todayYMD } from '../services/timeframe';

/**
 * Date-based timeframe selector shared by the normal roadmap form and the vision flow.
 * value: resolved timeframe { preset, start, end, days, error?, warning? }
 * onChange(resolvedTimeframe)
 */
export default function TimeframePicker({ value, onChange, compact = false }) {
  const preset = value?.preset || '3m';
  const [custom, setCustom] = useState(() => ({
    start: value?.preset === 'custom' ? value.start : todayYMD(),
    end: value?.preset === 'custom' ? value.end : ''
  }));

  // Keep custom inputs in sync when the parent swaps the value (e.g. next form prefilled).
  useEffect(() => {
    if (value?.preset === 'custom') setCustom({ start: value.start || todayYMD(), end: value.end || '' });
  }, [value?.preset, value?.start, value?.end]);

  const pick = (id) => {
    if (id === 'custom') {
      const start = value?.start || todayYMD();
      const end = value?.end || '';
      setCustom({ start, end });
      onChange(resolveTimeframe('custom', { start, end }));
    } else {
      onChange(resolveTimeframe(id));
    }
  };

  const setCustomField = (field, v) => {
    const next = { ...custom, [field]: v };
    setCustom(next);
    onChange(resolveTimeframe('custom', next));
  };

  return (
    <div className="space-y-2">
      <div className={`grid gap-1.5 ${compact ? 'grid-cols-3' : 'grid-cols-3 sm:grid-cols-6'}`}>
        {TIMEFRAME_PRESETS.map((p) => {
          const selected = preset === p.id;
          return (
            <button
              type="button"
              key={p.id}
              onClick={() => pick(p.id)}
              className={`py-2 px-1.5 rounded-xl text-[11px] leading-tight text-center transition-all ${
                selected ? 'sm-press bg-marigold-300 text-ink-900 font-extrabold' : 'sm-press-soft bg-white text-ink-700 font-semibold'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {preset === 'custom' && (
        <div className="grid grid-cols-2 gap-2 sm-live-pop">
          <label className="text-[10px] font-extrabold text-ink-500 uppercase tracking-wider">
            Mulai
            <input
              type="date"
              value={custom.start}
              onChange={(e) => setCustomField('start', e.target.value)}
              className="mt-1 w-full px-2.5 py-2 rounded-xl border-2 border-ink-900/20 focus:border-ink-900 bg-white text-xs font-bold text-ink-900 outline-none"
            />
          </label>
          <label className="text-[10px] font-extrabold text-ink-500 uppercase tracking-wider">
            Selesai
            <input
              type="date"
              value={custom.end}
              min={custom.start || undefined}
              onChange={(e) => setCustomField('end', e.target.value)}
              className="mt-1 w-full px-2.5 py-2 rounded-xl border-2 border-ink-900/20 focus:border-ink-900 bg-white text-xs font-bold text-ink-900 outline-none"
            />
          </label>
        </div>
      )}

      {value?.error ? (
        <p className="text-[11px] font-bold text-coral-600 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {value.error}
        </p>
      ) : value?.days ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 rounded-xl bg-lake-100 border-2 border-ink-900/15">
          <CalendarDays className="w-3.5 h-3.5 text-lake-500 shrink-0" />
          <span className="text-xs font-extrabold text-ink-900">{formatRange(value.start, value.end)}</span>
          <span className="text-xs font-extrabold text-ink-900 px-2 py-0.5 rounded-full bg-white border border-ink-900/20">{value.days} hari</span>
          {value.warning && <span className="basis-full text-[11px] font-bold text-coral-600">{value.warning}</span>}
        </div>
      ) : null}
    </div>
  );
}
