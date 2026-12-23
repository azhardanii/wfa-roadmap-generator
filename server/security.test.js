import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy, securityHeaders, withSecurityHeaders } from './security.js';

describe('security headers', () => {
  const env = { SUPABASE_URL: 'https://abc.supabase.co', SENTRY_DSN_BROWSER: 'https://k@o1.ingest.sentry.io/1' };

  it('allows only the origins the app uses', () => {
    const csp = contentSecurityPolicy(env);
    expect(csp).toMatch(/default-src 'self'/);
    expect(csp).toMatch(/script-src 'self'(;|$)/);
    expect(csp).toContain('https://abc.supabase.co');
    expect(csp).toContain('wss://abc.supabase.co');
    expect(csp).toContain('ingest.sentry.io');
    expect(csp).toContain("frame-ancestors 'none'");
    expect(contentSecurityPolicy({})).toContain('wss://*.supabase.co');
  });

  it('sets the basic hardening headers', () => {
    const h = securityHeaders(env);
    expect(h['X-Content-Type-Options']).toBe('nosniff');
    expect(h['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(h['X-Frame-Options']).toBe('DENY');
  });

  it('wraps responses without overriding existing headers', async () => {
    const res = withSecurityHeaders(new Response('ok', { status: 201, headers: { 'Referrer-Policy': 'no-referrer' } }), env);
    expect(res.status).toBe(201);
    expect(res.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(res.headers.get('Content-Security-Policy')).toContain("default-src 'self'");
    expect(await res.text()).toBe('ok');
  });
});
