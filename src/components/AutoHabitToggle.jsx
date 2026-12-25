import React from 'react';
import { Sprout } from 'lucide-react';
import { useActionCost } from './EnergyCost';

export default function AutoHabitToggle({ checked, onChange, id = 'auto-habit' }) {
  const roadmapCost = useActionCost('roadmap');
  const habitCost = useActionCost('habit_from_task');
  return (
    <div className={`rounded-2xl border-2 p-3 ${checked ? 'bg-leaf-100/70 border-leaf-600' : 'bg-white border-ink-900/15'}`}>
      <div className="flex items-start gap-2.5">
        <button
          id={id}
          type="button"
          role="switch"
          aria-checked={checked}
          onClick={() => onChange(!checked)}
          className={`relative mt-0.5 w-11 h-6 shrink-0 rounded-full border-2 border-ink-900 transition-colors ${checked ? 'bg-leaf-600' : 'bg-paper-200'}`}
        >
          <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white border border-ink-900 transition-all ${checked ? 'left-5' : 'left-0.5'}`} aria-hidden="true" />
          <span className="sr-only">Buat habit otomatis</span>
        </button>
        <label htmlFor={id} className="min-w-0 cursor-pointer">
          <span className="flex items-center gap-1.5 text-xs font-extrabold text-ink-900">
            <Sprout className="w-3.5 h-3.5 text-leaf-700" aria-hidden="true" /> Buat habit otomatis untuk task berulang
          </span>
          <span className="block text-[11px] font-semibold text-ink-700 mt-0.5 leading-relaxed">
            {checked
              ? `${roadmapCost}⚡ untuk roadmap, lalu ${habitCost}⚡ per habit yang ditemukan AI. Jumlahnya baru ketahuan setelah roadmap jadi.`
              : 'Mati: task yang cocok jadi habit tetap ditandai, dan kamu bisa membuat habitnya satu per satu nanti.'}
          </span>
        </label>
      </div>
    </div>
  );
}
