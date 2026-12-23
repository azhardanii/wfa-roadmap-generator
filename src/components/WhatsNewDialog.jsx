import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Gift, X } from 'lucide-react';
import { CHANGELOG, LATEST_CHANGE_ID } from '../shared/changelog';

const SEEN_KEY = 'ara_whats_new_seen';

export function hasUnseenChanges() {
  try {
    return localStorage.getItem(SEEN_KEY) !== LATEST_CHANGE_ID;
  } catch {
    return false;
  }
}

export function markChangesSeen() {
  try {
    localStorage.setItem(SEEN_KEY, LATEST_CHANGE_ID);
  } catch {
    return;
  }
}

export default function WhatsNewDialog({ onClose }) {
  const closeRef = useRef(null);

  useEffect(() => {
    markChangesSeen();
    closeRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center p-3 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="whatsnew-title">
      <button type="button" className="absolute inset-0 bg-ink-900/50 cursor-default" aria-label="Tutup" tabIndex={-1} onClick={onClose} />
      <div className="relative w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-[28px] bg-paper-50 border-2 border-ink-900 shadow-pop p-5 sm:p-7 sm-live-pop">
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Tutup" className="absolute right-3 top-3 w-10 h-10 rounded-full hover:bg-paper-200 flex items-center justify-center text-ink-700">
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
        <span className="w-12 h-12 rounded-2xl bg-marigold-200 border-2 border-ink-900 flex items-center justify-center text-ink-900">
          <Gift className="w-6 h-6" aria-hidden="true" />
        </span>
        <h2 id="whatsnew-title" className="font-display text-2xl font-extrabold text-ink-900 mt-4">
          Yang baru di Ara
        </h2>
        <div className="mt-4 space-y-5">
          {CHANGELOG.map((entry, i) => (
            <section key={entry.id} aria-labelledby={`cl-${entry.id}`}>
              <p className="text-[11px] font-extrabold text-ink-600">{entry.date}</p>
              <h3 id={`cl-${entry.id}`} className={`font-display font-extrabold text-ink-900 ${i === 0 ? 'text-lg' : 'text-base'}`}>
                {entry.title}
              </h3>
              <ul className="mt-1.5 space-y-1.5">
                {entry.items.map((item) => (
                  <li key={item} className="flex gap-2 text-[13px] font-semibold text-ink-700 leading-relaxed">
                    <span className="mt-[7px] w-1.5 h-1.5 shrink-0 rounded-full bg-leaf-500" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <button type="button" onClick={onClose} className="sm-press mt-6 w-full rounded-full bg-ink-900 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-ink-800">
          Oke, lanjut
        </button>
      </div>
    </div>,
    document.body
  );
}
