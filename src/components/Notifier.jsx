import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';
import { subscribeNotify } from '../services/notify';

const TONES = {
  success: { icon: CheckCircle2, box: 'bg-paper-50 border-ink-900', iconCls: 'text-leaf-700' },
  error: { icon: AlertTriangle, box: 'bg-coral-100 border-coral-600', iconCls: 'text-coral-600' },
  info: { icon: Info, box: 'bg-paper-50 border-ink-900', iconCls: 'text-ink-700' }
};

function Toast({ toast, remove }) {
  const timer = useRef(null);
  const onClose = useCallback(() => remove(toast.id), [remove, toast.id]);
  const [hover, setHover] = useState(false);
  useEffect(() => {
    if (hover || !toast.duration) return undefined;
    timer.current = setTimeout(onClose, toast.duration);
    return () => clearTimeout(timer.current);
  }, [hover, toast.duration, onClose]);
  const tone = TONES[toast.tone] || TONES.success;
  const Icon = tone.icon;
  return (
    <div
      role={toast.tone === 'error' ? 'alert' : 'status'}
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
      className={`pointer-events-auto w-full sm:w-[360px] rounded-2xl border-2 shadow-pop p-3 flex items-start gap-2.5 sm-live-pop ${tone.box}`}
    >
      <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${tone.iconCls}`} aria-hidden="true" />
      <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-28">
          <p className="text-sm font-extrabold text-ink-900">{toast.title}</p>
          {toast.body && <p className="mt-0.5 text-xs font-semibold text-ink-700 leading-relaxed break-words">{toast.body}</p>}
        </div>
        {toast.action && (
          <button
            type="button"
            onClick={() => {
              toast.action.run();
              onClose();
            }}
            className="sm-press shrink-0 inline-flex items-center min-h-[36px] px-3.5 py-1.5 rounded-full bg-ink-900 text-white text-xs font-extrabold hover:bg-ink-800"
          >
            {toast.action.label}
          </button>
        )}
      </div>
      <button type="button" onClick={onClose} className="w-8 h-8 -mr-1 -mt-1 shrink-0 rounded-full flex items-center justify-center text-ink-600 hover:bg-paper-200 hover:text-ink-900" aria-label="Tutup notifikasi">
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export default function Notifier() {
  const [toasts, setToasts] = useState([]);
  const remove = useCallback((id) => setToasts((list) => list.filter((x) => x.id !== id)), []);
  useEffect(
    () =>
      subscribeNotify((ev) => {
        if (ev.type === 'add') setToasts((list) => [...list, ev.toast].slice(-3));
        if (ev.type === 'remove') setToasts((list) => list.filter((t) => t.id !== ev.id));
      }),
    []
  );
  return (
    <div aria-live="polite" className="pointer-events-none fixed z-[95] inset-x-3 bottom-[calc(80px+env(safe-area-inset-bottom))] sm:inset-x-auto sm:right-5 md:bottom-5 flex flex-col items-stretch sm:items-end gap-2">
      {toasts.map((t) => (
        <Toast key={t.id} toast={t} remove={remove} />
      ))}
    </div>
  );
}
