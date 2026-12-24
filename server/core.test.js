// ARA with WFA Core switched on (CORE_SUPABASE_URL + CORE_SUPABASE_SECRET_KEY set):
// Energy, the daily cap, admins and the welcome bonus come from the shared account.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = {};

function fakeAdmin() {
  return {
    calls: [],
    async select(table) {
      this.calls.push(['select', table]);
      return { data: [], error: null };
    },
    async selectOne(table) {
      this.calls.push(['selectOne', table]);
      return { data: null, error: null };
    },
    async insert(table, row) {
      this.calls.push(['insert', table, row]);
      return { data: row, error: null };
    },
    async update(table, filter, row) {
      this.calls.push(['update', table, row]);
      return { data: row, error: null };
    },
    async rpc(name, args) {
      this.calls.push(['rpc', name, args]);
      return { data: null, error: null };
    }
  };
}

function fakeCore() {
  return {
    calls: [],
    async rpc(name, args) {
      this.calls.push([name, args]);
      if (name === 'core_spend_energy') return { data: state.spend, error: null };
      if (name === 'core_ensure_user') return { data: { email: args.p_email, name: 'Ana', balance: 33, palette: 'berry', is_admin: state.coreAdmin, niche: 'Kuliner', bio: '' }, error: null };
      if (name === 'core_admin_users') {
        return { data: [{ id: 'cm_ana', email: 'a@b.c', name: 'Ana', image: null, registered_via: 'sekolah', balance: 1014, is_admin: true, created_at: '2026-12-01T00:00:00Z', last_active: null, apps: ['sekolah', 'ara'], referrer_code: null, affiliate_status: null }], error: null };
      }
      if (name === 'core_ledger') return { data: [{ id: 9, app: 'kana', delta: -2, reason: 'spend:idea', balance_after: 31, created_at: '2026-12-20T03:00:00Z' }], error: null };
      return { data: { ok: true, balance: 40 }, error: null };
    }
  };
}

vi.mock('./supabaseRest.js', () => ({ createRestClient: () => state.core }));

vi.mock('./account.js', async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    getAdmin: () => state.admin,
    verifyUser: async () => ({ authUserId: 'auth-1', email: 'a@b.c' }),
    ensureAppUser: async () => ({ id: 'user-1', email: 'a@b.c', full_name: 'Ana', ai_context: '', credit_balance: 999, role: 'member', terms_accepted_at: null })
  };
});

vi.mock('./geminiHandler.js', () => ({
  executeGeminiFallback: vi.fn(async () => {
    if (state.geminiFails) {
      const err = new Error('Model sibuk');
      err.statusCode = 503;
      throw err;
    }
    return { text: '{"ok":true}', modelUsed: 'gemini-test', usage: { input: 10, output: 5, attempts: 1 } };
  })
}));

const ENV = { SUPABASE_URL: 'https://ara.supabase.co', SUPABASE_SECRET_KEY: 'x', CORE_SUPABASE_URL: 'https://core.supabase.co', CORE_SUPABASE_SECRET_KEY: 'y' };

async function call(path, { method = 'POST', body } = {}) {
  const { handleApi } = await import('./api.js');
  const init = { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer t' } };
  if (body) init.body = JSON.stringify(body);
  const res = await handleApi(new Request(`https://ara.test${path}`, init), ENV);
  return { status: res.status, data: await res.json() };
}

beforeEach(() => {
  vi.resetModules();
  Object.assign(state, { admin: fakeAdmin(), core: fakeCore(), spend: { ok: true, cost: 5, balance: 28 }, geminiFails: false, coreAdmin: false });
});

describe('ARA with WFA Core', () => {
  it('spends Energy in Core at the Core price, not in ARA', async () => {
    const { status, data } = await call('/api/ai/roadmap', { body: { input: { goal: 'Lari 10K' } } });
    expect(status).toBe(200);
    expect(data).toMatchObject({ cost: 5, credits: { balance: 28 } });
    const spend = state.core.calls.find((c) => c[0] === 'core_spend_energy')[1];
    expect(spend).toMatchObject({ p_email: 'a@b.c', p_app: 'ara', p_action: 'roadmap' });
    expect(spend.p_ref).toMatch(/^ara:/);
    expect(state.admin.calls.some((c) => c[1] === 'spend_credits')).toBe(false);
  });

  it('refunds the same ref in Core when the AI fails', async () => {
    state.geminiFails = true;
    expect((await call('/api/ai/roadmap', { body: { input: { goal: 'x' } } })).status).toBe(503);
    const ref = state.core.calls.find((c) => c[0] === 'core_spend_energy')[1].p_ref;
    expect(state.core.calls).toContainEqual(['core_refund_energy', { p_ref: ref }]);
  });

  it('explains the daily cap and an empty wallet', async () => {
    state.spend = { ok: false, error: 'batas_harian', limit: 60, balance: 10 };
    let res = await call('/api/ai/roadmap', { body: { input: { goal: 'x' } } });
    expect(res.status).toBe(402);
    expect(res.data.code).toBe('daily_limit');

    state.spend = { ok: false, error: 'energy_kurang', cost: 5, balance: 2 };
    res = await call('/api/ai/roadmap', { body: { input: { goal: 'x' } } });
    expect(res.data).toMatchObject({ code: 'no_credits', credits: { balance: 2 } });
    expect(res.data.error).toContain('sisa 2');
  });

  it('reports the Core balance, theme, profile and admin flag in /api/me', async () => {
    state.coreAdmin = true;
    const { status, data } = await call('/api/me', { method: 'GET' });
    expect(status).toBe(200);
    expect(data.credits.balance).toBe(33);
    expect(data.user.role).toBe('admin');
    expect(data.ecosystem).toEqual({ palette: 'berry', profile: { displayName: 'Ana', niche: 'Kuliner', bio: '' } });
  });

  it('lets a Core admin into admin routes and refuses everyone else', async () => {
    expect((await call('/api/admin/users', { method: 'GET' })).status).toBe(403);
    state.coreAdmin = true;
    const { status, data } = await call('/api/admin/users', { method: 'GET' });
    expect(status).toBe(200);
    // The admin list shows the Core wallet, the same number as the navbar.
    expect(data.users[0]).toMatchObject({ id: 'cm_ana', balance: 1014, role: 'admin', apps: ['sekolah', 'ara'] });
  });

  it('reads history from Core, with the app it came from', async () => {
    const { data } = await call('/api/me/ledger', { method: 'GET' });
    expect(data.entries[0]).toMatchObject({ delta: -2, reason: 'ai', action: 'idea', appName: 'KANA' });
  });

  it('saves the shared theme and profile', async () => {
    expect((await call('/api/me/palette', { method: 'PUT', body: { palette: 'lime' } })).status).toBe(200);
    expect(state.core.calls).toContainEqual(['core_set_palette', { p_email: 'a@b.c', p_palette: 'lime' }]);
    expect((await call('/api/me/palette', { method: 'PUT', body: { palette: 'neon' } })).status).toBe(400);

    expect((await call('/api/me/profile', { method: 'PATCH', body: { displayName: '' } })).status).toBe(400);
    const ok = await call('/api/me/profile', { method: 'PATCH', body: { displayName: 'Ana W', niche: 'Kuliner' } });
    expect(ok.status).toBe(200);
    expect(state.core.calls.find((c) => c[0] === 'core_update_profile')[1]).toMatchObject({ p_display_name: 'Ana W', p_niche: 'Kuliner', p_bio: null });
  });
});
