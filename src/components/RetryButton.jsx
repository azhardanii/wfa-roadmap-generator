import React from 'react';
import { RefreshCw } from 'lucide-react';

export default function RetryButton({ onClick }) {
  return (
    <button type="button" onClick={onClick} className="sm-press-soft inline-flex items-center gap-1.5 rounded-full bg-paper-200 hover:bg-paper-300 px-3 py-1.5 text-xs font-extrabold text-ink-800">
      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Coba lagi
    </button>
  );
}
