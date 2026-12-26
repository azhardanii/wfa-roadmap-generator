import { SignJWT, jwtVerify } from 'jose';
import { HttpError, getAdmin, verifyUser, ensureAppUser } from './account.js';
import { readOps, resolveFlags } from './ops.js';
import { desiredEvents, diffEvents, GCAL_CALENDAR_NAME } from '../src/shared/gcalEvents.js';

const SCOPE = 'openid email https://www.googleapis.com/auth/calendar.app.created';
const CAL_API = 'https://www.googleapis.com/calendar/v3';
const BATCH_SIZE = 50;
const MIN_GAP_MS = 10000;
const CRON_USERS = 8;
const RETRY_STATUSES = new Set([403, 429, 500, 502, 503]);

export const gcalConfigured = (env) => Boolean(String(env.GOOGLE_CLIENT_ID || '').trim() && String(env.GOOGLE_CLIENT_SECRET || '').trim() && String(env.GCAL_TOKEN_KEY || '').trim());

const enc = new TextEncoder();
const toB64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));

async function secretBytes(env, purpose) {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(`${purpose}:${String(env.GCAL_TOKEN_KEY || '').trim()}`));
  return new Uint8Array(digest);
}

async function aesKey(env) {
  return crypto.subtle.importKey('raw', await secretBytes(env, 'token'), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function encryptToken(env, plain) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(env), enc.encode(plain)));
  return `${toB64(iv)}.${toB64(data)}`;
}

export async function decryptToken(env, packed) {
  const [iv, data] = String(packed || '').split('.');
  if (!iv || !data) throw new Error('Token Google rusak.');
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv) }, await aesKey(env), fromB64(data));
  return new TextDecoder().decode(plain);
}

export function wibToday(now = new Date()) {
  return new Date(now.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

function budgetFetch(budget) {
  return (url, init) => {
    if (budget.left <= 0) throw new Error('budget');
    budget.left -= 1;
    return fetch(url, init);
  };
}

async function googleToken(env, params, gfetch) {
  const res = await gfetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: String(env.GOOGLE_CLIENT_ID).trim(), client_secret: String(env.GOOGLE_CLIENT_SECRET).trim(), ...params }).toString()
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error_description || data.error || `Google menolak (HTTP ${res.status}).`);
    err.code = data.error;
    throw err;
  }
  return data;
}

async function calFetch(gfetch, token, path, { method = 'GET', body } = {}) {
  const res = await gfetch(`${CAL_API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  return { status: res.status, ok: res.ok, data };
}

async function createCalendar(gfetch, token) {
  const r = await calFetch(gfetch, token, '/calendars', {
    method: 'POST',
    body: { summary: GCAL_CALENDAR_NAME, description: 'Task roadmap dan habit dari ARA. Diperbarui otomatis, ubah lewat ARA.', timeZone: 'Asia/Jakarta' }
  });
  if (!r.ok) throw new Error(r.data?.error?.message || 'Gagal membuat kalender ARA.');
  return r.data.id;
}

async function listEvents(gfetch, token, calendarId) {
  const out = [];
  let pageToken = '';
  for (let page = 0; page < 6; page += 1) {
    const q = new URLSearchParams({ maxResults: '2500', showDeleted: 'false', fields: 'items(id,status,extendedProperties),nextPageToken' });
    if (pageToken) q.set('pageToken', pageToken);
    const r = await calFetch(gfetch, token, `/calendars/${encodeURIComponent(calendarId)}/events?${q}`);
    if (r.status === 404 || r.status === 410) return null;
    if (!r.ok) throw new Error(r.data?.error?.message || `Gagal membaca kalender (HTTP ${r.status}).`);
    out.push(...(r.data?.items || []));
    pageToken = r.data?.nextPageToken || '';
    if (!pageToken) break;
  }
  return out;
}

export function buildBatchBody(calendarId, ops, boundary) {
  const cal = encodeURIComponent(calendarId);
  const parts = ops.map((op, i) => {
    const path = op.kind === 'insert' ? `/calendar/v3/calendars/${cal}/events` : `/calendar/v3/calendars/${cal}/events/${op.id}`;
    const method = op.kind === 'insert' ? 'POST' : op.kind === 'update' ? 'PUT' : 'DELETE';
    const body = op.body ? `Content-Type: application/json\r\n\r\n${JSON.stringify(op.body)}` : '\r\n';
    return `--${boundary}\r\nContent-Type: application/http\r\nContent-ID: <item${i}>\r\n\r\n${method} ${path} HTTP/1.1\r\n${body}\r\n`;
  });
  return `${parts.join('')}--${boundary}--`;
}

export function parseBatchResponse(text, contentType) {
  const boundary = /boundary=([^;]+)/i.exec(contentType || '')?.[1]?.replace(/"/g, '');
  const result = new Map();
  if (!boundary) return result;
  String(text)
    .split(`--${boundary}`)
    .forEach((part) => {
      const id = /Content-ID:\s*<response-item(\d+)>/i.exec(part);
      const status = /HTTP\/1\.1\s+(\d{3})/.exec(part);
      if (!id || !status) return;
      const jsonStart = part.indexOf('{');
      let message = '';
      if (jsonStart >= 0) {
        try {
          message = JSON.parse(part.slice(jsonStart, part.lastIndexOf('}') + 1))?.error?.message || '';
        } catch {
          message = '';
        }
      }
      result.set(Number(id[1]), { status: Number(status[1]), message });
    });
  return result;
}

async function runBatch(gfetch, token, calendarId, ops) {
  const boundary = `ara_${Math.random().toString(36).slice(2)}`;
  const res = await gfetch('https://www.googleapis.com/batch/calendar/v3', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/mixed; boundary=${boundary}` },
    body: buildBatchBody(calendarId, ops, boundary)
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Batch Google gagal (HTTP ${res.status}).`);
  return parseBatchResponse(text, res.headers.get('content-type'));
}

async function readItems(admin, authUserId) {
  const { data, error } = await admin.select('user_records', [['user_id', 'eq', authUserId], ['store', 'eq', 'items'], ['deleted', 'eq', false]], 'data');
  if (error) throw new Error(`Gagal membaca data ARA: ${error.message}`);
  return (data || []).map((r) => r.data).filter(Boolean);
}

async function saveLink(admin, userId, patch) {
  await admin.update('gcal_links', [['user_id', 'eq', userId]], { ...patch, updated_at: new Date().toISOString() });
}

export async function syncUser(env, admin, link, { budget = { left: 30 }, now = new Date() } = {}) {
  const gfetch = budgetFetch(budget);
  let token;
  try {
    token = (await googleToken(env, { grant_type: 'refresh_token', refresh_token: await decryptToken(env, link.refresh_token_enc) }, gfetch)).access_token;
  } catch (err) {
    const revoked = err.code === 'invalid_grant';
    await saveLink(admin, link.user_id, { status: revoked ? 'revoked' : 'error', last_error: revoked ? 'Izin Google Calendar dicabut. Hubungkan lagi.' : String(err.message).slice(0, 300) });
    return { ok: false, revoked };
  }

  try {
    let calendarId = link.calendar_id;
    let existing = calendarId ? await listEvents(gfetch, token, calendarId) : null;
    if (!existing) {
      calendarId = await createCalendar(gfetch, token);
      existing = [];
    }
    const items = await readItems(admin, link.auth_user_id);
    const desired = desiredEvents(items, { today: wibToday(now), appUrl: link.app_origin || '' });
    const { insert, update, remove } = diffEvents(desired, existing);
    let queue = [...remove.map((id) => ({ kind: 'delete', id })), ...update.map((e) => ({ kind: 'update', id: e.id, body: e.body })), ...insert.map((e) => ({ kind: 'insert', id: e.id, body: e.body }))];
    let failed = 0;
    let firstError = '';
    let retryLater = false;
    while (queue.length) {
      if (budget.left <= 1) {
        retryLater = true;
        break;
      }
      const chunk = queue.slice(0, BATCH_SIZE);
      queue = queue.slice(BATCH_SIZE);
      const results = await runBatch(gfetch, token, calendarId, chunk);
      chunk.forEach((op, i) => {
        const r = results.get(i);
        if (!r) {
          retryLater = true;
          return;
        }
        if (r.status < 300 || (op.kind === 'delete' && (r.status === 404 || r.status === 410))) return;
        if (op.kind === 'insert' && r.status === 409) {
          queue.push({ ...op, kind: 'update' });
          return;
        }
        if (RETRY_STATUSES.has(r.status)) retryLater = true;
        else failed += 1;
        if (!firstError) firstError = r.message || `HTTP ${r.status}`;
      });
    }
    await saveLink(admin, link.user_id, {
      calendar_id: calendarId,
      status: 'active',
      pending: retryLater,
      last_sync_at: now.toISOString(),
      last_error: failed ? `${failed} event gagal: ${firstError}`.slice(0, 300) : null,
      events_count: desired.length
    });
    return { ok: true, events: desired.length, inserted: insert.length, updated: update.length, removed: remove.length, failed, pending: retryLater };
  } catch (err) {
    const outOfBudget = err?.message === 'budget';
    await saveLink(admin, link.user_id, { pending: true, ...(outOfBudget ? {} : { last_error: String(err?.message || err).slice(0, 300) }) });
    return { ok: false, pending: true };
  }
}

async function currentUser(request, env) {
  const identity = await verifyUser(request, env);
  const admin = getAdmin(env);
  const user = await ensureAppUser(admin, identity, env);
  return { admin, user };
}

async function requireEnabled(env, user) {
  if (!gcalConfigured(env)) throw new HttpError(503, 'Sinkron Google Calendar belum diaktifkan di server.');
  const flags = resolveFlags(await readOps(env), user.role || 'member');
  if (flags.gcal === false) throw new HttpError(403, 'Sinkron Google Calendar sedang dimatikan.');
}

async function stateKey(env) {
  return secretBytes(env, 'state');
}

const originOf = (request) => new URL(request.url).origin;

export async function handleGcalStatus(request, env) {
  const { admin, user } = await currentUser(request, env);
  const { data: link } = await admin.selectOne('gcal_links', [['user_id', 'eq', user.id]]);
  const flags = resolveFlags(await readOps(env), user.role || 'member');
  return {
    configured: gcalConfigured(env),
    enabled: gcalConfigured(env) && flags.gcal !== false,
    connected: Boolean(link),
    email: link?.google_email || '',
    status: link?.status || null,
    lastSyncAt: link?.last_sync_at || null,
    lastError: link?.last_error || '',
    pending: Boolean(link?.pending),
    eventsCount: link?.events_count || 0
  };
}

export async function handleGcalConnect(request, env) {
  const { user } = await currentUser(request, env);
  await requireEnabled(env, user);
  const origin = originOf(request);
  const state = await new SignJWT({ uid: user.id, origin }).setProtectedHeader({ alg: 'HS256' }).setAudience('gcal').setExpirationTime('15m').sign(await stateKey(env));
  const params = new URLSearchParams({
    client_id: String(env.GOOGLE_CLIENT_ID).trim(),
    redirect_uri: `${origin}/api/gcal/callback`,
    response_type: 'code',
    scope: SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'false',
    login_hint: user.email || '',
    state
  });
  return { url: `https://accounts.google.com/o/oauth2/v2/auth?${params}` };
}

const redirect = (origin, status) => new Response(null, { status: 302, headers: { Location: `${origin}/pengaturan?gcal=${status}` } });

function emailFromIdToken(idToken) {
  try {
    const payload = JSON.parse(new TextDecoder().decode(fromB64(String(idToken).split('.')[1])));
    return String(payload.email || '');
  } catch {
    return '';
  }
}

export async function handleGcalCallback(request, env) {
  const url = new URL(request.url);
  const origin = url.origin;
  if (!gcalConfigured(env)) return redirect(origin, 'error');
  let uid;
  try {
    const { payload } = await jwtVerify(url.searchParams.get('state') || '', await stateKey(env), { audience: 'gcal' });
    uid = payload.uid;
  } catch {
    return redirect(origin, 'error');
  }
  if (url.searchParams.get('error')) return redirect(origin, 'denied');
  const code = url.searchParams.get('code');
  if (!code) return redirect(origin, 'error');

  const admin = getAdmin(env);
  const budget = { left: 30 };
  const gfetch = budgetFetch(budget);
  try {
    const tokens = await googleToken(env, { grant_type: 'authorization_code', code, redirect_uri: `${origin}/api/gcal/callback` }, gfetch);
    if (!String(tokens.scope || '').includes('calendar.app.created')) return redirect(origin, 'scope');
    if (!tokens.refresh_token) return redirect(origin, 'error');
    const { data: appUser } = await admin.selectOne('app_users', [['id', 'eq', uid]]);
    if (!appUser?.auth_user_id) return redirect(origin, 'error');
    const { data: old } = await admin.selectOne('gcal_links', [['user_id', 'eq', uid]]);
    const email = emailFromIdToken(tokens.id_token);
    const row = {
      user_id: uid,
      auth_user_id: appUser.auth_user_id,
      google_email: email,
      refresh_token_enc: await encryptToken(env, tokens.refresh_token),
      calendar_id: old && old.google_email === email ? old.calendar_id : null,
      app_origin: origin,
      status: 'active',
      pending: true,
      last_error: null,
      updated_at: new Date().toISOString()
    };
    const saved = old ? await admin.update('gcal_links', [['user_id', 'eq', uid]], row) : await admin.insert('gcal_links', row);
    if (saved.error) throw new Error(saved.error.message);
    await syncUser(env, admin, saved.data || row, { budget });
    return redirect(origin, 'connected');
  } catch (err) {
    console.warn('[gcal] callback gagal:', err?.message || err);
    env.reportError?.(err, { where: 'gcal_callback' });
    return redirect(origin, 'error');
  }
}

export async function handleGcalSync(request, env) {
  const { admin, user } = await currentUser(request, env);
  await requireEnabled(env, user);
  const { data: link } = await admin.selectOne('gcal_links', [['user_id', 'eq', user.id]]);
  if (!link) throw new HttpError(404, 'Google Calendar belum terhubung.');
  if (link.status === 'revoked') throw new HttpError(409, 'Izin Google Calendar dicabut. Hubungkan lagi.');
  if (link.last_sync_at && Date.now() - new Date(link.last_sync_at).getTime() < MIN_GAP_MS) {
    await saveLink(admin, user.id, { pending: true });
    return { ok: true, queued: true };
  }
  const result = await syncUser(env, admin, link);
  return { ...result, lastSyncAt: new Date().toISOString() };
}

export async function handleGcalDisconnect(request, env, body) {
  const { admin, user } = await currentUser(request, env);
  return revokeGcalLink(env, admin, user.id, { deleteCalendar: Boolean(body?.deleteCalendar) });
}

export async function revokeGcalLink(env, admin, userId, { deleteCalendar = false } = {}) {
  const { data: link } = await admin.selectOne('gcal_links', [['user_id', 'eq', userId]]);
  if (!link) return { ok: true, calendarRemoved: false };
  const gfetch = budgetFetch({ left: 6 });
  let calendarRemoved = false;
  if (gcalConfigured(env)) {
    try {
      const refresh = await decryptToken(env, link.refresh_token_enc);
      if (deleteCalendar && link.calendar_id) {
        const { access_token: token } = await googleToken(env, { grant_type: 'refresh_token', refresh_token: refresh }, gfetch);
        const r = await calFetch(gfetch, token, `/calendars/${encodeURIComponent(link.calendar_id)}`, { method: 'DELETE' });
        calendarRemoved = r.ok || r.status === 404 || r.status === 410;
      }
      await gfetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refresh)}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    } catch (err) {
      console.warn('[gcal] putus koneksi:', err?.message || err);
    }
  }
  const { error } = await admin.remove('gcal_links', [['user_id', 'eq', userId]]);
  if (error) throw new HttpError(500, `Gagal memutus Google Calendar: ${error.message}`);
  return { ok: true, calendarRemoved };
}

export async function syncPendingGcal(env, now = new Date()) {
  if (!gcalConfigured(env)) return { skipped: true };
  const admin = getAdmin(env);
  const { data, error } = await admin.rpc('gcal_due_links', { p_limit: CRON_USERS });
  if (error) throw new Error(error.message);
  const budget = { left: Number(env.GCAL_CRON_BUDGET) || 25 };
  let synced = 0;
  for (const link of data || []) {
    if (budget.left < 6) break;
    const r = await syncUser(env, admin, link, { budget, now }).catch(() => ({ ok: false }));
    if (r.ok) synced += 1;
  }
  return { due: (data || []).length, synced };
}
