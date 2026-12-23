import { SignJWT, importJWK } from 'jose';
import { HttpError, getAdmin, verifyUser, ensureAppUser } from './account.js';

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const MAX_FAILURES = 5;
const MAX_PER_USER = 5;

export const vapidPublicKey = (env) => String(env.VAPID_PUBLIC_KEY || '').trim();

function b64urlToBytes(s) {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function bytesToB64url(bytes) {
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

let keyCache = null;
async function signingKey(env) {
  const pub = vapidPublicKey(env);
  const priv = String(env.VAPID_PRIVATE_KEY || '').trim();
  if (!pub || !priv) return null;
  if (keyCache?.pub === pub) return keyCache.key;
  const raw = b64urlToBytes(pub);
  if (raw.length !== 65 || raw[0] !== 4) throw new Error('VAPID_PUBLIC_KEY tidak valid.');
  const key = await importJWK({ kty: 'EC', crv: 'P-256', x: bytesToB64url(raw.slice(1, 33)), y: bytesToB64url(raw.slice(33)), d: priv }, 'ES256');
  keyCache = { pub, key };
  return key;
}

async function vapidHeader(env, endpoint, key) {
  const audience = new URL(endpoint).origin;
  const subject = String(env.VAPID_SUBJECT || 'mailto:lab@sekolahwfa.com');
  const jwt = await new SignJWT({}).setProtectedHeader({ alg: 'ES256', typ: 'JWT' }).setAudience(audience).setSubject(subject).setExpirationTime('12h').sign(key);
  return `vapid t=${jwt}, k=${vapidPublicKey(env)}`;
}

function validSubscription(sub) {
  if (!sub || typeof sub.endpoint !== 'string' || !/^https:\/\//.test(sub.endpoint) || sub.endpoint.length > 1000) return false;
  return typeof sub.keys?.p256dh === 'string' && typeof sub.keys?.auth === 'string' && sub.keys.p256dh.length < 200 && sub.keys.auth.length < 100;
}

async function currentUser(request, env) {
  const identity = await verifyUser(request, env);
  const admin = getAdmin(env);
  return { admin, user: await ensureAppUser(admin, identity, env) };
}

export async function handlePushStatus(request, env) {
  const { admin, user } = await currentUser(request, env);
  const { data } = await admin.select('push_subscriptions', [['user_id', 'eq', user.id]], 'endpoint,remind_hour');
  return { enabled: Boolean(vapidPublicKey(env)), subscriptions: (data || []).map((r) => ({ endpoint: r.endpoint, hour: r.remind_hour })) };
}

export async function handlePushSubscribe(request, env, body) {
  if (!vapidPublicKey(env)) throw new HttpError(503, 'Notifikasi belum diaktifkan di server.');
  if (!validSubscription(body.subscription)) throw new HttpError(400, 'Data langganan notifikasi tidak valid.');
  const hour = Math.round(Number(body.hour));
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) throw new HttpError(400, 'Jam pengingat harus 0 sampai 23.');
  const { admin, user } = await currentUser(request, env);
  const { endpoint, keys } = body.subscription;
  const { data: mine } = await admin.select('push_subscriptions', [['user_id', 'eq', user.id]], 'endpoint');
  if ((mine || []).length >= MAX_PER_USER && !(mine || []).some((r) => r.endpoint === endpoint)) {
    throw new HttpError(400, `Maksimal ${MAX_PER_USER} perangkat untuk pengingat.`);
  }
  const { data: existing } = await admin.selectOne('push_subscriptions', [['endpoint', 'eq', endpoint]]);
  const row = { user_id: user.id, endpoint, p256dh: keys.p256dh, auth: keys.auth, remind_hour: hour, failures: 0 };
  const res = existing ? await admin.update('push_subscriptions', [['endpoint', 'eq', endpoint]], row) : await admin.insert('push_subscriptions', row);
  if (res.error) throw new HttpError(500, `Gagal menyimpan pengingat: ${res.error.message}`);
  return { ok: true, hour };
}

export async function handlePushUnsubscribe(request, env, body) {
  const { admin, user } = await currentUser(request, env);
  const endpoint = String(body.endpoint || '');
  const { error } = await admin.remove('push_subscriptions', [
    ['user_id', 'eq', user.id],
    ['endpoint', 'eq', endpoint]
  ]);
  if (error) throw new HttpError(500, `Gagal mematikan pengingat: ${error.message}`);
  return { ok: true };
}

export async function sendReminders(env, now = new Date()) {
  const key = await signingKey(env).catch((err) => {
    console.warn('[push] kunci VAPID gagal dibaca:', err?.message || err);
    return null;
  });
  if (!key) return { sent: 0, skipped: 'vapid_missing' };
  const admin = getAdmin(env);
  const wib = new Date(now.getTime() + WIB_OFFSET_MS);
  const hour = wib.getUTCHours();
  const today = wib.toISOString().slice(0, 10);
  const { data, error } = await admin.select('push_subscriptions', [['remind_hour', 'eq', hour]], 'endpoint,last_sent_on,failures', { limit: 2000 });
  if (error) throw new Error(`Gagal membaca langganan: ${error.message}`);
  let sent = 0;
  let removed = 0;
  for (const sub of (data || []).filter((s) => s.last_sent_on !== today)) {
    try {
      const res = await fetch(sub.endpoint, {
        method: 'POST',
        headers: { Authorization: await vapidHeader(env, sub.endpoint, key), TTL: '10800', Urgency: 'normal', 'Content-Length': '0' }
      });
      if (res.status === 404 || res.status === 410) {
        await admin.remove('push_subscriptions', [['endpoint', 'eq', sub.endpoint]]);
        removed += 1;
      } else if (res.ok) {
        await admin.update('push_subscriptions', [['endpoint', 'eq', sub.endpoint]], { last_sent_on: today, failures: 0 });
        sent += 1;
      } else if ((sub.failures || 0) + 1 >= MAX_FAILURES) {
        await admin.remove('push_subscriptions', [['endpoint', 'eq', sub.endpoint]]);
        removed += 1;
      } else {
        await admin.update('push_subscriptions', [['endpoint', 'eq', sub.endpoint]], { failures: (sub.failures || 0) + 1 });
      }
    } catch (err) {
      console.warn('[push] gagal mengirim pengingat:', err?.message || err);
    }
  }
  return { sent, removed, hour };
}
