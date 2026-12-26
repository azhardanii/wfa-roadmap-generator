import { HttpError, getAdmin, verifyUser, ensureAppUser, grantWelcome } from './account.js';
import { revokeGcalLink } from './gcal.js';
import { DELETE_ACCOUNT_PHRASE, AI_CONTEXT_MAX, ROLES } from './accountRules.js';
import { getCore, ensureCoreAccount, adjustCoreEnergy, readCoreLedger, setCorePalette, updateCoreProfile, callCore, listCoreUsers, findCoreUser } from './core.js';

const IMAGE_BUCKET = 'user-images';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USER_COLUMNS = 'id,email,full_name,avatar_url,role,credit_balance,created_at,last_login_at,auth_user_id,referred_by';

function ledgerEntry(row, { withActor = false } = {}) {
  return {
    id: row.id,
    delta: row.delta,
    reason: row.reason,
    action: row.action || null,
    note: row.note || null,
    balanceAfter: row.balance_after,
    createdAt: row.created_at,
    ...(row.reason === 'voucher' ? { code: row.ref || null } : {}),
    ...(withActor && row.reason === 'admin' ? { by: row.ref || null } : {})
  };
}

function publicUser(row) {
  return {
    id: row.id,
    email: row.email,
    name: row.full_name || null,
    avatar: row.avatar_url || null,
    role: row.role || 'member',
    balance: row.credit_balance ?? 0,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at || null,
    linked: Boolean(row.auth_user_id),
    referredBy: row.referred_by || null
  };
}

/** A Core account shaped like ARA's own user rows, so the admin screens stay the same. */
function publicCoreUser(row) {
  return {
    id: row.id,
    email: row.email,
    name: row.name || null,
    avatar: row.image || null,
    role: row.is_admin ? 'admin' : 'member',
    balance: Number(row.balance) || 0,
    createdAt: row.created_at,
    lastLoginAt: row.last_active || null,
    linked: true,
    referredBy: null,
    referrerCode: row.referrer_code || null,
    affiliateStatus: row.affiliate_status || null,
    registeredVia: row.registered_via || 'sekolah',
    apps: Array.isArray(row.apps) ? row.apps : []
  };
}

async function refreshCoreUser(core, id) {
  return publicCoreUser(await findCoreUser(core, id));
}

/** Keeps ARA's own role column in step with Core, so both admin checks agree. */
async function syncAraRole(admin, email, role) {
  const { error } = await admin.update('app_users', [['email', 'eq', email]], { role, updated_at: new Date().toISOString() });
  if (error) console.warn('[users] role ARA tidak ikut berubah:', error.message);
}

export async function currentUser(request, env) {
  const identity = await verifyUser(request, env);
  const admin = getAdmin(env);
  const user = await ensureAppUser(admin, identity, env);
  return { identity, admin, user };
}

async function readLedger(admin, userId, limit = 100) {
  const { data, error } = await admin.select('credit_ledger', [['user_id', 'eq', userId]], 'id,delta,reason,action,ref,note,balance_after,created_at', {
    order: 'created_at.desc,id.desc',
    limit
  });
  if (error) throw new HttpError(500, `Gagal membaca riwayat Energy: ${error.message}`);
  return data || [];
}

async function deleteAccount(admin, row, env) {
  if (env) await revokeGcalLink(env, admin, row.id).catch((err) => console.warn('[users] gagal mencabut Google Calendar:', err?.message || err));
  if (row.auth_user_id) {
    const { error: imgErr } = await admin.removeFolder(IMAGE_BUCKET, row.auth_user_id);
    if (imgErr) console.warn('[users] gagal menghapus foto:', imgErr.message);
    const { error } = await admin.deleteAuthUser(row.auth_user_id);
    if (error) throw new HttpError(500, `Gagal menghapus login akun: ${error.message}`);
  }
  const { error } = await admin.remove('app_users', [['id', 'eq', row.id]]);
  if (error) throw new HttpError(500, `Gagal menghapus akun: ${error.message}`);
  if (row.auth_user_id) {
    const { error: markErr } = await admin.insert('deleted_accounts', { email: row.email, deleted_at: new Date().toISOString() });
    if (markErr && markErr.code !== '23505') console.warn('[users] gagal mencatat akun terhapus:', markErr.message);
  }
}

export async function handleUpdateMe(request, env, body) {
  const { admin, user } = await currentUser(request, env);
  if (typeof body.aiContext !== 'string') throw new HttpError(400, 'Isi tentang dirimu tidak valid.');
  const text = body.aiContext.trim();
  if (text.length > AI_CONTEXT_MAX) throw new HttpError(400, `Maksimal ${AI_CONTEXT_MAX} karakter.`);
  const { error } = await admin.update('app_users', [['id', 'eq', user.id]], { ai_context: text || null, updated_at: new Date().toISOString() });
  if (error) throw new HttpError(500, `Gagal menyimpan: ${error.message}`);
  return { aiContext: text };
}

export async function handleMyLedger(request, env) {
  const { admin, user } = await currentUser(request, env);
  const core = getCore(env);
  if (core) return { entries: await readCoreLedger(core, user.email) };
  return { entries: (await readLedger(admin, user.id)).map((r) => ledgerEntry(r)) };
}

export async function handleDeleteMe(request, env, body) {
  const { admin, user } = await currentUser(request, env);
  if (String(body.confirm || '').trim() !== DELETE_ACCOUNT_PHRASE) {
    throw new HttpError(400, `Ketik "${DELETE_ACCOUNT_PHRASE}" untuk menghapus akun.`);
  }
  await deleteAccount(admin, user, env);
  return { deleted: true };
}

/** True for ARA's own admins and for the ecosystem admins kept in WFA Core. */
export async function isAdminUser(env, user) {
  if (user.role === 'admin') return true;
  const core = getCore(env);
  if (!core) return false;
  const account = await ensureCoreAccount(core, user.email, user.full_name);
  return Boolean(account?.is_admin);
}

export async function requireAdmin(request, env) {
  const ctx = await currentUser(request, env);
  if (!(await isAdminUser(env, ctx.user))) throw new HttpError(403, 'Halaman ini khusus admin.');
  return ctx;
}

const PROFILE_LIMITS = { displayName: 60, niche: 80, bio: 500 };

/** Color theme, shared with Sekolah WFA and KANA. */
export async function handleSetPalette(request, env, body) {
  const { user } = await currentUser(request, env);
  const core = getCore(env);
  if (!core) throw new HttpError(503, 'Tema bersama belum aktif di server ini.');
  const palette = String(body?.palette || '');
  await setCorePalette(core, user.email, palette);
  return { palette };
}

/** Profile (name shown, niche, short bio), shared with Sekolah WFA and KANA. */
export async function handleUpdateProfile(request, env, body) {
  const { user } = await currentUser(request, env);
  const core = getCore(env);
  if (!core) throw new HttpError(503, 'Profil bersama belum aktif di server ini.');
  const patch = {};
  for (const [key, max] of Object.entries(PROFILE_LIMITS)) {
    if (body?.[key] === undefined) continue;
    const value = String(body[key] ?? '').trim();
    if (value.length > max) throw new HttpError(400, `Maksimal ${max} karakter.`);
    if (key === 'displayName' && !value) throw new HttpError(400, 'Nama tampilan wajib diisi.');
    patch[key] = value;
  }
  await updateCoreProfile(core, user.email, patch);
  const account = await ensureCoreAccount(core, user.email, user.full_name);
  return { profile: { displayName: account?.name || '', niche: account?.niche || '', bio: account?.bio || '' } };
}

async function findUser(admin, id) {
  const { data, error } = await admin.selectOne('app_users', [['id', 'eq', id]]);
  if (error) throw new HttpError(500, `Gagal membaca akun: ${error.message}`);
  if (!data) throw new HttpError(404, 'Pengguna tidak ditemukan.');
  return data;
}

export async function handleAdminUsers(request, env) {
  const { admin } = await requireAdmin(request, env);
  const core = getCore(env);
  if (core) return { users: (await listCoreUsers(core)).map(publicCoreUser), source: 'core' };
  const [{ data, error }, { data: affs }] = await Promise.all([
    admin.select('app_users', [], USER_COLUMNS, { order: 'created_at.desc', limit: 2000 }),
    admin.select('affiliates', [], 'user_id,code,status')
  ]);
  if (error) throw new HttpError(500, `Gagal membaca pengguna: ${error.message}`);
  const codes = new Map((affs || []).map((a) => [a.user_id, a]));
  return {
    users: (data || []).map((row) => {
      const u = publicUser(row);
      const own = codes.get(row.id);
      return { ...u, referrerCode: codes.get(row.referred_by)?.code || null, affiliateStatus: own?.status || null };
    })
  };
}

export async function handleAdminAddUser(request, env, body) {
  const { admin } = await requireAdmin(request, env);
  const email = String(body.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Alamat email tidak valid.');
  const role = ROLES.includes(body.role) ? body.role : 'member';
  const core = getCore(env);
  if (core) {
    const { user: me } = await currentUser(request, env);
    const account = await ensureCoreAccount(core, email, null);
    if (!account?.is_new) throw new HttpError(409, 'Email ini sudah terdaftar di WFA Core.');
    if (role === 'admin') await callCore(core, 'core_set_admin', { p_email: email, p_on: true, p_admin_email: me.email });
    return { user: await refreshCoreUser(core, account.user_id) };
  }
  const { data: existing } = await admin.selectOne('app_users', [['email', 'eq', email]]);
  if (existing) throw new HttpError(409, 'Email ini sudah terdaftar.');
  const { data, error } = await admin.insert('app_users', { email, role });
  if (error) {
    if (error.code === '23505') throw new HttpError(409, 'Email ini sudah terdaftar.');
    throw new HttpError(500, `Gagal menambah pengguna: ${error.message}`);
  }
  const balance = await grantWelcome(admin, data.id, email, env);
  return { user: publicUser({ ...data, credit_balance: balance ?? data.credit_balance }) };
}

export async function handleAdminUpdateUser(request, env, id, body) {
  const { admin, user: me } = await requireAdmin(request, env);
  const core = getCore(env);
  if (core) {
    const target = await findCoreUser(core, id);
    if (body.role !== undefined) {
      if (!ROLES.includes(body.role)) throw new HttpError(400, 'Role tidak dikenal.');
      await callCore(core, 'core_set_admin', { p_email: target.email, p_on: body.role === 'admin', p_admin_email: me.email });
      await syncAraRole(admin, target.email, body.role);
    }
    if (body.energyDelta !== undefined) {
      const delta = Math.trunc(Number(body.energyDelta));
      if (!Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 1000000) throw new HttpError(400, 'Jumlah Energy tidak valid.');
      await adjustCoreEnergy(core, target.email, delta, me.email, String(body.note || '').trim().slice(0, 200));
    }
    return { user: await refreshCoreUser(core, id) };
  }
  const target = await findUser(admin, id);
  let next = target;

  if (body.role !== undefined) {
    if (!ROLES.includes(body.role)) throw new HttpError(400, 'Role tidak dikenal.');
    if (target.id === me.id && body.role !== 'admin') throw new HttpError(400, 'Kamu tidak bisa melepas role admin milikmu sendiri.');
    const { data, error } = await admin.update('app_users', [['id', 'eq', id]], { role: body.role, updated_at: new Date().toISOString() });
    if (error) throw new HttpError(500, `Gagal mengubah role: ${error.message}`);
    next = data || next;
  }

  if (body.energyDelta !== undefined) {
    const delta = Math.trunc(Number(body.energyDelta));
    if (!Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 1000000) throw new HttpError(400, 'Jumlah Energy tidak valid.');
    const note = String(body.note || '').trim().slice(0, 200);
    const core = getCore(env);
    if (core) {
      const balance = await adjustCoreEnergy(core, target.email, delta, me.email, note);
      return { user: publicUser({ ...next, credit_balance: balance }) };
    }
    const { data, error } = await admin.rpc('admin_adjust_credits', { p_user: id, p_delta: delta, p_admin_email: me.email, p_note: note || null });
    if (error) throw new HttpError(500, `Gagal mengubah Energy: ${error.message}`);
    next = { ...next, credit_balance: data };
  }

  return { user: publicUser(next) };
}

export async function handleAdminUserLedger(request, env, id) {
  const { admin } = await requireAdmin(request, env);
  const core0 = getCore(env);
  if (core0) return { entries: await readCoreLedger(core0, (await findCoreUser(core0, id)).email) };
  const target = await findUser(admin, id);
  const core = getCore(env);
  if (core) return { entries: await readCoreLedger(core, target.email) };
  return { entries: (await readLedger(admin, id)).map((r) => ledgerEntry(r, { withActor: true })) };
}

export async function handleAdminDeleteUser(request, env, id) {
  const { admin, user: me } = await requireAdmin(request, env);
  const core = getCore(env);
  if (core) {
    const target = await findCoreUser(core, id);
    if (target.email.toLowerCase() === me.email.toLowerCase()) throw new HttpError(400, 'Hapus akunmu sendiri lewat halaman Pengaturan.');
    await callCore(core, 'core_delete_user', { p_email: target.email, p_admin_email: me.email });
    const { data: araRow } = await admin.selectOne('app_users', [['email', 'eq', target.email.toLowerCase()]]);
    if (araRow) await deleteAccount(admin, araRow, env);
    return { deleted: true };
  }
  if (id === me.id) throw new HttpError(400, 'Hapus akunmu sendiri lewat halaman Pengaturan.');
  const target = await findUser(admin, id);
  await deleteAccount(admin, target, env);
  return { deleted: true };
}
