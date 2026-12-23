// Supabase access for the server: verifying the browser's login and reading or
// creating the matching app_users row. Uses the secret key, so never import from src/.
import { createRestClient } from './supabaseRest.js';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { CREDITS } from './plans.js';
import { getCore, ensureCoreAccount } from './core.js';

export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.statusCode = status;
    this.extra = extra;
  }
}

const adminCache = new Map();
export function getAdmin(env) {
  const url = (env.SUPABASE_URL || '').trim();
  const key = (env.SUPABASE_SECRET_KEY || '').trim();
  if (!url || !key) throw new HttpError(500, 'Server belum dikonfigurasi: SUPABASE_URL atau SUPABASE_SECRET_KEY kosong.');
  const cacheKey = `${url}|${key}`;
  if (!adminCache.has(cacheKey)) {
    adminCache.set(cacheKey, createRestClient(url, key));
  }
  return adminCache.get(cacheKey);
}

const jwksCache = new Map();
function getJwks(url) {
  if (!jwksCache.has(url)) jwksCache.set(url, createRemoteJWKSet(new URL(url)));
  return jwksCache.get(url);
}

function bearerToken(request) {
  const header = request.headers.get('authorization') || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

function identityFrom({ sub, email, meta }) {
  if (!sub || !email) throw new HttpError(401, 'Sesi login tidak valid. Silakan masuk lagi.');
  return {
    authUserId: sub,
    email: String(email).trim().toLowerCase(),
    name: meta?.full_name || meta?.name || null,
    avatar: meta?.avatar_url || meta?.picture || null
  };
}

/**
 * Verifies the Supabase access token sent by the browser.
 * Uses the project's JWKS (fast, no network after the first fetch); falls back to
 * asking Supabase Auth when the project still signs with a shared secret.
 */
export async function verifyUser(request, env) {
  const token = bearerToken(request);
  if (!token) throw new HttpError(401, 'Silakan masuk dengan Google dulu.');

  const jwksUrl = (env.SUPABASE_JWKS_URL || '').trim();
  if (jwksUrl) {
    try {
      const { payload } = await jwtVerify(token, getJwks(jwksUrl), {
        issuer: `${(env.SUPABASE_URL || '').trim().replace(/\/$/, '')}/auth/v1`,
        audience: 'authenticated'
      });
      return identityFrom({ sub: payload.sub, email: payload.email, meta: payload.user_metadata });
    } catch (err) {
      if (err?.code === 'ERR_JWT_EXPIRED') throw new HttpError(401, 'Sesi login berakhir. Silakan masuk lagi.');
      // Unknown key or HS256 project: let Supabase Auth decide below.
    }
  }

  const { data, error } = await getAdmin(env).getUser(token);
  if (error || !data?.id) throw new HttpError(401, 'Sesi login tidak valid. Silakan masuk lagi.');
  return identityFrom({ sub: data.id, email: data.email, meta: data.user_metadata });
}

/**
 * Returns the app_users row for this login, creating it on first login or linking
 * it to a row a Lynk.id purchase created earlier for the same email.
 */
export async function ensureAppUser(admin, identity, env) {
  const now = new Date().toISOString();

  const { data: byAuth, error: e1 } = await admin.selectOne('app_users', [['auth_user_id', 'eq', identity.authUserId]]);
  if (e1) throw new HttpError(500, `Gagal membaca akun: ${e1.message}`);
  if (byAuth) {
    // Light touch: refresh login time at most every 10 minutes.
    if (!byAuth.last_login_at || Date.now() - new Date(byAuth.last_login_at).getTime() > 10 * 60 * 1000) {
      await admin.update('app_users', [['id', 'eq', byAuth.id]], { last_login_at: now, updated_at: now });
    }
    return byAuth;
  }

  const { data: byEmail, error: e2 } = await admin.selectOne('app_users', [['email', 'eq', identity.email]]);
  if (e2) throw new HttpError(500, `Gagal membaca akun: ${e2.message}`);

  if (byEmail) {
    const { data, error } = await admin.update('app_users', [['id', 'eq', byEmail.id]], {
      auth_user_id: identity.authUserId,
      full_name: byEmail.full_name || identity.name,
      avatar_url: identity.avatar || byEmail.avatar_url,
      last_login_at: now,
      updated_at: now
    });
    if (error) throw new HttpError(500, `Gagal menautkan akun: ${error.message}`);
    return data;
  }

  const { data, error } = await admin.insert('app_users', {
    email: identity.email,
    auth_user_id: identity.authUserId,
    full_name: identity.name,
    avatar_url: identity.avatar,
    last_login_at: now
  });
  if (error) {
    // Two first requests at once: the other one created it.
    if (error.code === '23505') return ensureAppUser(admin, identity, env);
    throw new HttpError(500, `Gagal membuat akun: ${error.message}`);
  }
  const balance = await grantWelcome(admin, data.id, identity.email, env, identity.name);
  return { ...data, credit_balance: balance ?? data.credit_balance };
}

/**
 * One-time welcome credits for a new account (no-op if already given).
 * With WFA Core the bonus belongs to Core: it is given once per email for the whole
 * ecosystem, so an account that started on Sekolah WFA or KANA gets nothing extra here.
 */
export async function grantWelcome(admin, userId, email, env, name) {
  const core = getCore(env);
  if (core) {
    if (email) await ensureCoreAccount(core, email, name);
    return null;
  }
  if (!CREDITS.welcome) return null;
  if (email) {
    const { data: gone } = await admin.selectOne('deleted_accounts', [['email', 'eq', String(email).toLowerCase()]]);
    if (gone) return null;
  }
  const { data, error } = await admin.rpc('grant_credits', { p_user: userId, p_delta: CREDITS.welcome, p_reason: 'welcome', p_ref: null });
  if (error) console.warn('[account] welcome credits gagal:', error.message);
  return error ? null : data;
}

/**
 * Reports the balance for /api/me and the AI route. There is no monthly free top-up any more.
 * With WFA Core the balance, theme, profile and admin flag come from the shared account.
 */
export async function creditSummary(_admin, user, env) {
  const core = getCore(env);
  if (!core) return { balance: user.credit_balance ?? 0, monthlyFree: 0, nextFreeTopUpAt: null };
  const account = await ensureCoreAccount(core, user.email, user.full_name);
  return { balance: account?.balance ?? 0, monthlyFree: 0, nextFreeTopUpAt: null, core: account };
}
