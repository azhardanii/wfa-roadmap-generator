import { Toucan } from 'toucan-js';
import { handleApi } from './api.js';
import { withSecurityHeaders } from './security.js';
import { sendReminders } from './push.js';
import { syncPendingGcal } from './gcal.js';

function monitor(env, ctx, request) {
  if (!env.SENTRY_DSN_SERVER) return null;
  return new Toucan({
    dsn: env.SENTRY_DSN_SERVER,
    context: ctx,
    request,
    environment: env.ARA_ENV || 'production',
    requestDataOptions: { allowedHeaders: ['user-agent', 'cf-ray'], allowedSearchParams: /^(?!code$|state$)/ },
    beforeSend: (event) => {
      if (event.request) delete event.request.data;
      return event;
    }
  });
}

export default {
  async fetch(request, env, ctx) {
    const sentry = monitor(env, ctx, request);
    const scoped = sentry ? { ...env, reportError: (err, extra) => sentry.captureException(err, { data: extra }) } : env;
    try {
      const apiResponse = await handleApi(request, scoped);
      if (apiResponse) return withSecurityHeaders(apiResponse, env);
      const asset = env.ASSETS ? await env.ASSETS.fetch(request) : new Response('Not found', { status: 404 });
      return withSecurityHeaders(asset, env);
    } catch (err) {
      sentry?.captureException(err);
      return withSecurityHeaders(new Response(JSON.stringify({ error: 'Terjadi kesalahan server.' }), { status: 500, headers: { 'Content-Type': 'application/json' } }), env);
    }
  },

  async scheduled(event, env, ctx) {
    const sentry = monitor(env, ctx);
    try {
      const result = await sendReminders(env, new Date(event.scheduledTime));
      console.log('[cron] pengingat', JSON.stringify(result));
    } catch (err) {
      sentry?.captureException(err);
      console.error('[cron] pengingat gagal:', err?.message || err);
    }
    try {
      const result = await syncPendingGcal(env, new Date(event.scheduledTime));
      console.log('[cron] google calendar', JSON.stringify(result));
    } catch (err) {
      sentry?.captureException(err);
      console.error('[cron] google calendar gagal:', err?.message || err);
    }
  }
};
