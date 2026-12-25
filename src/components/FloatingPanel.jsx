import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const GAP = 8;
const EDGE = 8;

function place(anchor, panel, align) {
  const a = anchor.getBoundingClientRect();
  const w = panel.offsetWidth;
  const h = panel.offsetHeight;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let left = align === 'left' ? a.left : align === 'center' ? a.left + a.width / 2 - w / 2 : a.right - w;
  left = Math.max(EDGE, Math.min(left, vw - w - EDGE));
  const below = vh - a.bottom - GAP - EDGE;
  const above = a.top - GAP - EDGE;
  const up = h > below && above > below;
  const top = up ? Math.max(EDGE, a.top - GAP - h) : a.bottom + GAP;
  const maxHeight = Math.max(160, up ? above : below);
  return { top, left, maxHeight, up };
}

export default function FloatingPanel({ anchorRef, open, onClose, align = 'right', className = '', role, label, children, ...rest }) {
  const panelRef = useRef(null);
  const [pos, setPos] = useState(null);

  const update = useCallback(() => {
    if (!anchorRef.current || !panelRef.current) return;
    setPos(place(anchorRef.current, panelRef.current, align));
  }, [anchorRef, align]);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return undefined;
    }
    update();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    if (ro && panelRef.current) ro.observe(panelRef.current);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, update]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (panelRef.current?.contains(e.target) || anchorRef.current?.contains(e.target)) return;
      onClose?.();
    };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose?.();
      const el = anchorRef.current;
      (el?.matches?.('button, [tabindex]') ? el : el?.querySelector?.('button, [tabindex]'))?.focus?.();
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open, onClose, anchorRef]);

  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div
      {...rest}
      ref={panelRef}
      role={role}
      aria-label={label}
      data-floating-panel=""
      className={`fixed z-[90] overflow-y-auto overscroll-contain ${pos ? 'sm-live-pop' : 'invisible'} ${className}`}
      style={{ top: pos?.top ?? 0, left: pos?.left ?? 0, maxHeight: pos?.maxHeight, maxWidth: `calc(100vw - ${EDGE * 2}px)`, transformOrigin: pos?.up ? 'bottom' : 'top' }}
    >
      {children}
    </div>,
    document.body
  );
}
