import React, { useState } from 'react';
import { AlertTriangle, Info, PauseCircle, X } from 'lucide-react';

const DISMISS_KEY = 'ara_announcement_dismissed';

export default function StatusBanner({ status }) {
  const text = status?.announcement?.text || '';
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) || '';
    } catch {
      return '';
    }
  });

  const showAnnouncement = text && dismissed !== text;
  if (!status?.aiPaused && !showAnnouncement) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, text);
    } catch {
      return setDismissed(text);
    }
    setDismissed(text);
  };

  const warning = status?.announcement?.tone === 'warning';

  return (
    <div className="max-w-6xl w-full mx-auto px-3 sm:px-6 pt-3 space-y-2">
      {status?.aiPaused && (
        <div className="flex items-start gap-2.5 rounded-2xl border-2 border-marigold-400 bg-marigold-100 px-4 py-3" role="status">
          <PauseCircle className="w-5 h-5 shrink-0 text-marigold-700 mt-0.5" aria-hidden="true" />
          <p className="text-sm font-semibold text-ink-800 leading-relaxed">
            <span className="font-extrabold">Bantuan AI sedang dihentikan sementara.</span> {status.aiPauseMessage || 'Semua fitur lain tetap jalan dan Energy kamu tidak dipotong.'}
          </p>
        </div>
      )}
      {showAnnouncement && (
        <div className={`flex items-start gap-2.5 rounded-2xl border-2 px-4 py-3 ${warning ? 'border-coral-300 bg-coral-100' : 'border-leaf-300 bg-leaf-100'}`} role="status">
          {warning ? <AlertTriangle className="w-5 h-5 shrink-0 text-coral-600 mt-0.5" aria-hidden="true" /> : <Info className="w-5 h-5 shrink-0 text-leaf-700 mt-0.5" aria-hidden="true" />}
          <p className="flex-1 text-sm font-semibold text-ink-800 leading-relaxed">{text}</p>
          <button type="button" onClick={dismiss} aria-label="Tutup pengumuman" className="-m-2 w-10 h-10 shrink-0 rounded-full hover:bg-paper-50/70 flex items-center justify-center text-ink-700">
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
