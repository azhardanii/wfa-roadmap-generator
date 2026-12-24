import { HttpError } from './account.js';
import { currentUser, requireAdmin } from './users.js';
import { mirrorGrantToCore, getCore, ensureCoreAccount, callCore, CORE_APP } from './core.js';

const CODE_RE = /^[A-Z0-9_-]{3,32}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const CLAIM_ERRORS = {
  not_found: [404, 'Kode voucher tidak ditemukan. Cek lagi ejaannya.'],
  inactive: [410, 'Voucher ini sudah tidak aktif.'],
  expired: [410, 'Voucher ini sudah kedaluwarsa.'],
  used_up: [410, 'Kuota voucher ini sudah habis.'],
  already: [409, 'Kamu sudah pernah memakai voucher ini.'],
  below_min: [400, 'Belanja belum mencapai minimal voucher ini.'],
  not_purchase: [400, 'Voucher ini langsung menambah Energy, pakai lewat tombol voucher.'],
  no_user: [404, 'Akun tidak ditemukan.']
};

function voucherView(row) {
  const claims = Array.isArray(row.voucher_claims) ? Number(row.voucher_claims[0]?.count) || 0 : 0;
  const expired = Boolean(row.expires_at && Date.now() > new Date(row.expires_at).getTime());
  const usedUp = row.max_claims != null && claims >= row.max_claims;
  return {
    id: row.id,
    code: row.code,
    kind: row.kind === 'purchase' ? 'purchase' : 'instant',
    minSpend: row.min_spend || 0,
    energy: row.energy,
    maxClaims: row.max_claims,
    expiresAt: row.expires_at || null,
    active: row.active,
    claims,
    state: !row.active ? 'inactive' : expired ? 'expired' : usedUp ? 'used_up' : 'live',
    createdBy: row.created_by || '',
    createdAt: row.created_at
  };
}

function endOfDayWib(date) {
  return new Date(`${date}T23:59:59+07:00`).toISOString();
}

function refuse(data) {
  const [status, message] = CLAIM_ERRORS[data?.status] || [400, 'Voucher tidak bisa dipakai.'];
  throw new HttpError(status, message);
}

/** Checks a voucher for this person. Used by checkout before attaching a purchase voucher. */
export function voucherMessage(status) {
  return (CLAIM_ERRORS[status] || [400, 'Voucher tidak bisa dipakai.'])[1];
}

export async function handleClaimVoucher(request, env, body) {
  const { admin, user } = await currentUser(request, env);
  const code = String(body?.code || '').trim().toUpperCase();
  if (!CODE_RE.test(code)) throw new HttpError(404, CLAIM_ERRORS.not_found[1]);
  const core = getCore(env);
  if (core) {
    await ensureCoreAccount(core, user.email, user.full_name);
    const data = await callCore(core, 'core_claim_voucher', { p_email: user.email, p_code: code, p_app: CORE_APP });
    if (data?.status === 'purchase') return { kind: 'purchase', code: data.code, energy: data.energy, minSpend: data.min_spend || 0 };
    if (data?.status !== 'ok') refuse(data);
    return { kind: 'instant', code: data.code, energy: data.energy, balance: data.balance };
  }
  const { data, error } = await admin.rpc('claim_voucher', { p_user: user.id, p_code: code });
  if (error) throw new HttpError(500, `Gagal memakai voucher: ${error.message}`);
  if (data?.status !== 'ok') {
    const [status, message] = CLAIM_ERRORS[data?.status] || [400, 'Voucher tidak bisa dipakai.'];
    throw new HttpError(status, message);
  }
  const coreBalance = await mirrorGrantToCore(env, user, Number(data.energy) || 0, 'voucher', `voucher:${data.code}:${user.id}`);
  return { code: data.code, energy: data.energy, balance: coreBalance ?? data.balance };
}

/** Core mode keeps vouchers in WFA Core (shared with Sekolah WFA); otherwise ARA's own tables. */
function store(env, admin) {
  return getCore(env) || admin;
}

const WITH_CLAIMS = '*,voucher_claims(count)';
const CLAIMED_ONLY = (env) => (getCore(env) ? [['voucher_claims.status', 'eq', 'claimed']] : []);

async function readVoucher(admin, id, env) {
  const { data, error } = await store(env, admin).select('vouchers', [['id', 'eq', id], ...CLAIMED_ONLY(env)], WITH_CLAIMS);
  if (error) throw new HttpError(500, `Gagal membaca voucher: ${error.message}`);
  if (!data?.[0]) throw new HttpError(404, 'Voucher tidak ditemukan.');
  return data[0];
}

export async function handleAdminVouchers(request, env) {
  const { admin } = await requireAdmin(request, env);
  const { data, error } = await store(env, admin).select('vouchers', CLAIMED_ONLY(env), WITH_CLAIMS, { order: 'created_at.desc', limit: 1000 });
  if (error) throw new HttpError(500, `Gagal membaca voucher: ${error.message}`);
  return { vouchers: (data || []).map(voucherView) };
}

export async function handleAdminCreateVoucher(request, env, body) {
  const { admin, user } = await requireAdmin(request, env);
  const code = String(body?.code || '').trim().toUpperCase();
  if (!CODE_RE.test(code)) throw new HttpError(400, 'Kode voucher 3 sampai 32 karakter: huruf, angka, - atau _.');
  const energy = Number(body?.energy);
  if (!Number.isInteger(energy) || energy <= 0 || energy > 1000000) throw new HttpError(400, 'Energy voucher harus bilangan bulat 1 sampai 1.000.000.');
  const kind = body?.kind === 'purchase' ? 'purchase' : 'instant';
  let minSpend = null;
  if (kind === 'purchase') {
    if (!getCore(env)) throw new HttpError(400, 'Voucher bonus setelah beli butuh WFA Core aktif.');
    minSpend = Number(body?.minSpend ?? 0);
    if (!Number.isInteger(minSpend) || minSpend < 0 || minSpend > 100000000) throw new HttpError(400, 'Minimal belanja harus Rp0 sampai Rp100.000.000.');
  }
  let maxClaims = null;
  if (body?.maxClaims !== undefined && body?.maxClaims !== null && body?.maxClaims !== '') {
    maxClaims = Number(body.maxClaims);
    if (!Number.isInteger(maxClaims) || maxClaims <= 0) throw new HttpError(400, 'Batas pemakaian harus bilangan bulat positif.');
  }
  let expiresAt = null;
  if (body?.expiresOn) {
    if (!DATE_RE.test(body.expiresOn)) throw new HttpError(400, 'Tanggal berakhir tidak valid.');
    expiresAt = endOfDayWib(body.expiresOn);
    if (Date.now() > new Date(expiresAt).getTime()) throw new HttpError(400, 'Tanggal berakhir sudah lewat.');
  }
  const row = { code, energy, max_claims: maxClaims, expires_at: expiresAt, created_by: user.email, ...(getCore(env) ? { kind, min_spend: minSpend } : {}) };
  const { data, error } = await store(env, admin).insert('vouchers', row);
  if (error) {
    if (error.code === '23505') throw new HttpError(409, 'Kode voucher itu sudah ada.');
    throw new HttpError(500, `Gagal membuat voucher: ${error.message}`);
  }
  return { voucher: voucherView({ ...data, voucher_claims: [{ count: 0 }] }) };
}

export async function handleAdminUpdateVoucher(request, env, id, body) {
  const { admin } = await requireAdmin(request, env);
  if (typeof body?.active !== 'boolean') throw new HttpError(400, 'Tidak ada perubahan.');
  const { error } = await store(env, admin).update('vouchers', [['id', 'eq', id]], { active: body.active, updated_at: new Date().toISOString() });
  if (error) throw new HttpError(500, `Gagal menyimpan voucher: ${error.message}`);
  return { voucher: voucherView(await readVoucher(admin, id, env)) };
}

export async function handleAdminDeleteVoucher(request, env, id) {
  const { admin } = await requireAdmin(request, env);
  const v = voucherView(await readVoucher(admin, id, env));
  if (v.claims > 0) throw new HttpError(409, 'Voucher yang sudah dipakai tidak bisa dihapus. Nonaktifkan saja.');
  const { error } = await store(env, admin).remove('vouchers', [['id', 'eq', id]]);
  if (error) throw new HttpError(500, `Gagal menghapus voucher: ${error.message}`);
  return { deleted: true };
}

export async function handleAdminVoucherClaims(request, env, id) {
  const { admin } = await requireAdmin(request, env);
  const core = getCore(env);
  const columns = core ? 'id,email,energy,claimed_at,app,status,amount' : 'id,email,energy,claimed_at';
  const { data, error } = await (core || admin).select('voucher_claims', [['voucher_id', 'eq', id]], columns, { order: 'claimed_at.desc', limit: 500 });
  if (error) throw new HttpError(500, `Gagal membaca pemakai voucher: ${error.message}`);
  return {
    claims: (data || []).map((c) => ({ id: c.id, email: c.email, energy: c.energy, claimedAt: c.claimed_at, app: c.app || 'ara', status: c.status || 'claimed', amount: c.amount ?? null }))
  };
}
