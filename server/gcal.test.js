import { describe, it, expect, vi, afterEach } from 'vitest';
import { encryptToken, decryptToken, buildBatchBody, parseBatchResponse, syncUser, wibToday } from './gcal.js';

const env = { GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'csecret', GCAL_TOKEN_KEY: 'test-key-0123456789' };

function fakeAdmin(records) {
  const updates = [];
  return {
    updates,
    select: async () => ({ data: records.map((data) => ({ data })), error: null }),
    update: async (table, filters, patch) => {
      updates.push(patch);
      return { data: patch, error: null };
    }
  };
}

const roadmap = {
  id: 'rm-1',
  type: 'roadmap',
  title: 'Belajar gitar',
  createdAt: '2027-01-01T00:00:00Z',
  timeframe: { preset: 'custom', start: '2027-01-04', end: '2027-01-10', days: 7 },
  steps: [{ id: 's1', title: 'Dasar', plannedStart: '2027-01-04', plannedEnd: '2027-01-10', tasks: [{ id: 't1', text: 'Hafal kunci C' }] }]
};

afterEach(() => vi.unstubAllGlobals());

describe('token encryption', () => {
  it('round-trips and never stores the plain token', async () => {
    const packed = await encryptToken(env, '1//refresh-token');
    expect(packed).not.toContain('refresh');
    expect(await decryptToken(env, packed)).toBe('1//refresh-token');
    await expect(decryptToken({ ...env, GCAL_TOKEN_KEY: 'other' }, packed)).rejects.toThrow();
  });
});

describe('batch helpers', () => {
  it('builds one HTTP part per operation and reads statuses back', () => {
    const body = buildBatchBody('cal@group.calendar.google.com', [{ kind: 'insert', body: { id: 'ara1' } }, { kind: 'delete', id: 'ara2' }], 'b1');
    expect(body).toContain('POST /calendar/v3/calendars/cal%40group.calendar.google.com/events HTTP/1.1');
    expect(body).toContain('DELETE /calendar/v3/calendars/cal%40group.calendar.google.com/events/ara2 HTTP/1.1');
    expect(body.endsWith('--b1--')).toBe(true);
    const res = '--r1\r\nContent-Type: application/http\r\nContent-ID: <response-item0>\r\n\r\nHTTP/1.1 200 OK\r\n\r\n{}\r\n--r1\r\nContent-Type: application/http\r\nContent-ID: <response-item1>\r\n\r\nHTTP/1.1 409 Conflict\r\n\r\n{"error":{"message":"duplicate"}}\r\n--r1--';
    const map = parseBatchResponse(res, 'multipart/mixed; boundary=r1');
    expect(map.get(0)).toEqual({ status: 200, message: '' });
    expect(map.get(1)).toEqual({ status: 409, message: 'duplicate' });
  });

  it('uses the Jakarta date', () => {
    expect(wibToday(new Date('2027-01-04T18:30:00Z'))).toBe('2027-01-05');
  });
});

describe('syncUser', () => {
  it('marks the link revoked when Google rejects the refresh token', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 })));
    const admin = fakeAdmin([]);
    const link = { user_id: 'u1', auth_user_id: 'a1', refresh_token_enc: await encryptToken(env, 'r'), calendar_id: 'cal1' };
    const r = await syncUser(env, admin, link);
    expect(r).toEqual({ ok: false, revoked: true });
    expect(admin.updates[0].status).toBe('revoked');
  });

  it('inserts missing events in one batch and records the result', async () => {
    const calls = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, init) => {
        calls.push({ url: String(url), method: init?.method || 'GET' });
        if (String(url).includes('oauth2')) return new Response(JSON.stringify({ access_token: 'at' }), { status: 200 });
        if (String(url).includes('/events?')) return new Response(JSON.stringify({ items: [{ id: 'aragone', extendedProperties: { private: { araKey: 'task:x', araHash: 'h' } } }] }), { status: 200 });
        if (String(url).includes('/batch/')) {
          const parts = String(init.body).match(/Content-ID: <item(\d+)>/g).map((_, i) => `--z\r\nContent-ID: <response-item${i}>\r\n\r\nHTTP/1.1 200 OK\r\n\r\n{}\r\n`);
          return new Response(`${parts.join('')}--z--`, { status: 200, headers: { 'content-type': 'multipart/mixed; boundary=z' } });
        }
        return new Response('{}', { status: 404 });
      })
    );
    const admin = fakeAdmin([roadmap]);
    const link = { user_id: 'u1', auth_user_id: 'a1', refresh_token_enc: await encryptToken(env, 'r'), calendar_id: 'cal1', app_origin: 'https://ara.test' };
    const r = await syncUser(env, admin, link, { now: new Date('2027-01-04T01:00:00Z') });
    expect(r).toMatchObject({ ok: true, events: 1, inserted: 1, removed: 1, failed: 0, pending: false });
    expect(calls.filter((c) => c.url.includes('/batch/'))).toHaveLength(1);
    expect(admin.updates.at(-1)).toMatchObject({ status: 'active', pending: false, events_count: 1, last_error: null });
  });
});
