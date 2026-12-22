import React, { useEffect, useState } from 'react';

const DEFAULT_HINTS = ['Membaca rencanamu', 'Menimbang langkah yang paling masuk akal', 'Merapikan jawabannya'];

export default function AiWorking({ title = 'ARA sedang memproses...', hints = DEFAULT_HINTS, tone = 'light', compact = false, className = '' }) {
  const [i, setI] = useState(0);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % hints.length), 2600);
    const s = setTimeout(() => setSlow(true), 20000);
    return () => {
      clearInterval(t);
      clearTimeout(s);
    };
  }, [hints.length]);

  const dark = tone === 'dark';
  return (
    <div
      role="status"
      aria-live="polite"
      className={`relative overflow-hidden rounded-2xl border-2 ${dark ? 'border-white/20 bg-white/10 text-white' : 'border-ink-900 bg-paper-50 text-ink-900 shadow-edge-sm'} ${compact ? 'px-3 py-2.5' : 'px-4 py-3.5'} ${className}`}
    >
      <div className="flex items-center gap-2.5">
        <span className="sm-ai-hop flex items-end gap-1 h-4 shrink-0" aria-hidden="true">
          <span className="w-2 h-2 rounded-full bg-leaf-500" />
          <span className="w-2 h-2 rounded-full bg-marigold-400" />
          <span className="w-2 h-2 rounded-full bg-coral-500" />
        </span>
        <div className="min-w-0">
          <p className={`${compact ? 'text-xs' : 'text-sm'} font-extrabold leading-snug`}>{title}</p>
          <p className={`text-[11px] font-semibold leading-snug ${dark ? 'text-leaf-100' : 'text-ink-600'}`}>
            {slow ? 'Masih berjalan, sebentar lagi selesai. Jangan tutup halaman ini.' : `${hints[i]}...`}
          </p>
        </div>
      </div>
      <div className={`mt-2.5 h-1.5 rounded-full overflow-hidden ${dark ? 'bg-white/15' : 'bg-paper-200'}`} aria-hidden="true">
        <div className={`sm-ai-bar h-full w-2/5 rounded-full ${dark ? 'bg-marigold-300' : 'bg-leaf-500'}`} />
      </div>
    </div>
  );
}
