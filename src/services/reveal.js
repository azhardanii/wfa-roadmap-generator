import { notify } from './notify';

const HEADER_OFFSET = 96;

const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function waitForElement(id, timeout = 1500) {
  if (typeof document === 'undefined' || !id) return Promise.resolve(null);
  const found = document.getElementById(id);
  if (found) return Promise.resolve(found);
  return new Promise((resolve) => {
    const started = Date.now();
    const tick = () => {
      const el = document.getElementById(id);
      if (el) return resolve(el);
      if (Date.now() - started > timeout) return resolve(null);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

export async function reveal(target, { timeout = 1500 } = {}) {
  const el = typeof target === 'string' ? await waitForElement(target, timeout) : target;
  if (!el) return false;
  el.style.scrollMarginTop = `${HEADER_OFFSET}px`;
  el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  const focusTarget = el.querySelector?.('[data-reveal-focus]') || el;
  if (!focusTarget.hasAttribute('tabindex') && !/^(A|BUTTON|INPUT|TEXTAREA|SELECT)$/.test(focusTarget.tagName)) focusTarget.setAttribute('tabindex', '-1');
  focusTarget.focus({ preventScroll: true });
  el.classList.remove('sm-reveal');
  void el.offsetWidth;
  el.classList.add('sm-reveal');
  setTimeout(() => el.classList.remove('sm-reveal'), 1800);
  return true;
}

export async function resultReady({ title, body, targetId, fallbackId, go, tone = 'success' }) {
  const el = (targetId ? await waitForElement(targetId, 1200) : null) || (fallbackId ? document.getElementById(fallbackId) : null);
  if (el) {
    reveal(el);
    notify({ title, body, tone, action: { label: 'Lihat lagi', run: () => reveal(el.id || targetId) } });
    return;
  }
  const canGo = Boolean(go || targetId);
  notify({
    title,
    body,
    tone,
    duration: canGo ? 12000 : 8000,
    action: canGo
      ? {
          label: 'Lihat hasil',
          run: async () => {
            go?.();
            const shown = targetId ? await reveal(targetId, { timeout: 4000 }) : false;
            if (!shown && fallbackId) await reveal(fallbackId, { timeout: 1500 });
          }
        }
      : undefined
  });
}

export function resultFailed(message, title = 'Proses AI gagal') {
  notify({ title, body: message, tone: 'error', duration: 10000 });
}
