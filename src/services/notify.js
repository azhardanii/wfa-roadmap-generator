const listeners = new Set();
let seq = 0;

export function notify(toast) {
  const item = { id: ++seq, tone: 'success', duration: 8000, ...toast };
  listeners.forEach((fn) => fn({ type: 'add', toast: item }));
  return item.id;
}

export function dismissToast(id) {
  listeners.forEach((fn) => fn({ type: 'remove', id }));
}

export function subscribeNotify(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
