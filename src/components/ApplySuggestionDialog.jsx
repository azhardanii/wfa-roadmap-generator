import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Wand2 } from 'lucide-react';

export default function ApplySuggestionDialog({ title, context, from, to, confirmText = 'Ganti', onConfirm, onClose }) {
  const boxRef = useRef(null);
  const confirmRef = useRef(null);

  useEffect(() => {
    const opener = document.activeElement;
    confirmRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
      if (e.key === 'Tab') {
        const items = boxRef.current?.querySelectorAll('button');
        if (!items?.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-3 sm:p-4 bg-ink-900/65 animate-fadeIn" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={boxRef} role="dialog" aria-modal="true" aria-labelledby="apply-suggestion-title" aria-describedby="apply-suggestion-body" className="w-full max-w-md rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-pop p-5">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 shrink-0 rounded-2xl bg-leaf-100 text-leaf-700 border-2 border-ink-900 flex items-center justify-center" aria-hidden="true">
            <Wand2 className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h3 id="apply-suggestion-title" className="font-display text-base font-extrabold text-ink-900 leading-snug">{title}</h3>
            {context && <p className="mt-0.5 text-xs font-semibold text-ink-700">{context}</p>}
          </div>
        </div>

        <div id="apply-suggestion-body" className="mt-4 space-y-2">
          <div className="rounded-2xl bg-white border-2 border-ink-900/15 px-3 py-2.5">
            <p className="text-[11px] font-extrabold text-ink-700">Sekarang</p>
            <p className="mt-0.5 text-sm font-bold text-ink-700 line-through decoration-coral-500 decoration-2 break-words">{from}</p>
          </div>
          <div className="rounded-2xl bg-leaf-100 border-2 border-ink-900 px-3 py-2.5">
            <p className="text-[11px] font-extrabold text-leaf-700">Jadi saran AI</p>
            <p className="mt-0.5 text-sm font-extrabold text-ink-900 break-words">{to}</p>
          </div>
          <p className="text-[11px] font-semibold text-ink-700">Setelah diganti, kamu masih bisa membatalkannya dari notifikasi.</p>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button type="button" onClick={onClose} className="sm-press-soft min-h-11 py-2.5 px-4 rounded-full bg-white text-ink-800 text-sm font-extrabold">
            Batal
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className="sm-press min-h-11 py-2.5 px-4 rounded-full bg-leaf-700 hover:bg-leaf-600 text-white text-sm font-extrabold"
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
