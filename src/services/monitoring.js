let sentry = null;
let starting = null;
const queue = [];
const MAX_QUEUE = 30;

function push(fn) {
  if (sentry) return fn(sentry);
  if (queue.length < MAX_QUEUE) queue.push(fn);
}

function scrubEvent(event) {
  if (event.request?.data) delete event.request.data;
  if (event.extra) {
    for (const key of Object.keys(event.extra)) {
      if (/prompt|note|text|goal|catatan/i.test(key)) event.extra[key] = '[disaring]';
    }
  }
  return event;
}

export function initMonitoring({ dsn, release, environment } = {}) {
  if (!dsn || starting) return starting;
  starting = import('./sentryClient')
    .then((mod) => {
      mod.init({
        dsn,
        release,
        environment: environment || 'production',
        sendDefaultPii: false,
        beforeSend: scrubEvent,
        beforeBreadcrumb: (crumb) => (crumb.category === 'console' && crumb.level !== 'error' ? null : crumb)
      });
      sentry = mod;
      queue.splice(0).forEach((fn) => fn(mod));
      return mod;
    })
    .catch((err) => {
      console.warn('[monitoring] Sentry gagal dimuat:', err?.message || err);
      return null;
    });
  return starting;
}

export function setMonitoringUser(id) {
  push((s) => s.setUser(id ? { id } : null));
}

export function captureError(error, context = {}) {
  console.error(error);
  push((s) => s.captureException(error, { extra: context }));
}

export function reportProblem(message, context = {}) {
  console.warn(`[ara] ${message}`, context);
  push((s) => s.captureMessage(message, { level: 'warning', extra: context }));
}

export function addTrail(message, data) {
  push((s) => s.addBreadcrumb({ category: 'ara', message, data, level: 'info' }));
}
