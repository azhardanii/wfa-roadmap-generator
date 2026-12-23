import { describe, expect, it, vi } from 'vitest';

const sentry = vi.hoisted(() => ({ init: vi.fn(), captureException: vi.fn(), captureMessage: vi.fn(), setUser: vi.fn(), addBreadcrumb: vi.fn(), browserTracingIntegration: vi.fn(() => ({})) }));
vi.mock('./sentryClient', () => sentry);

describe('monitoring', () => {
  it('does nothing without a DSN', async () => {
    const m = await import('./monitoring');
    expect(m.initMonitoring({})).toBeNull();
  });

  it('queues calls, starts Sentry and scrubs personal text', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const m = await import('./monitoring');
    m.captureError(new Error('boom'), { note: 'rahasia', page: 'x' });
    m.reportProblem('rusak', { goal: 'impian' });
    m.addTrail('klik');
    m.setMonitoringUser('u1');
    await m.initMonitoring({ dsn: 'https://k@o1.ingest.sentry.io/1', release: 'test' });
    const opts = sentry.init.mock.calls[0][0];
    expect(opts).toMatchObject({ dsn: 'https://k@o1.ingest.sentry.io/1', sendDefaultPii: false, release: 'test' });
    expect(sentry.captureException).toHaveBeenCalled();
    expect(sentry.captureMessage).toHaveBeenCalledWith('rusak', expect.anything());
    expect(sentry.setUser).toHaveBeenCalledWith({ id: 'u1' });
    const scrubbed = opts.beforeSend({ request: { data: 'body' }, extra: { note: 'rahasia', goal: 'impian', page: 'x' } });
    expect(scrubbed.request.data).toBeUndefined();
    expect(scrubbed.extra).toEqual({ note: '[disaring]', goal: '[disaring]', page: 'x' });
    expect(opts.beforeBreadcrumb({ category: 'console', level: 'log' })).toBeNull();
  });
});
