import { HttpError } from './account.js';
import { currentUser, requireAdmin } from './users.js';
import { mirrorGrantToCore } from './core.js';

const CODE_RE = /^[A-Z0-9_-]{3,32}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const CLAIM_ERRORS = {
  not_found: [404, 'Kode voucher tidak ditemukan. Cek lagi ejaannya.'],
  inactive: [410, 'Voucher ini sudah tidak aktif.'],
  expired: [410, 'Voucher ini sudah kedaluwarsa.'],
  used_up: [410, 'Kuota voucher ini sudah habis.'],
  already: [409, 'Kamu sudah pernah memakai voucher ini.'],
  no_user: [404, 'Akun tidak ditemukan.']
};

function voucherView(row) {
  const claims = Array.isArray(row.voucher_claims) ? Number(row.voucher_claims[0]?.count) || 0 : 0;
  const expired = Boolean(row.expires_at && Date.now() > new Date(row.expires_at).getTime());
  const usedUp = row.max_claims != null && claims >= row.max_claims;
  return {
    id: row.id,
    code: row.code,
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

export async function handleClaimVoucher(request, env, body) {
  const { admin, user } = await currentUser(request, env);
  const code = String(body?.code || '').trim().toUpperCase();
  if (!CODE_RE.test(code)) throw new HttpError(404, CLAIM_ERRORS.not_found[1]);
  const { data, error } = await admin.rpc('claim_voucher', { p_user: user.id, p_code: code });
  if (error) throw new HttpError(500, `Gagal memakai voucher: ${error.message}`);
  if (data?.status !== 'ok') {
    const [status, message] = CLAIM_ERRORS[data?.status] || [400, 'Voucher tidak bisa dipakai.'];
    throw new HttpError(status, message);
  }
  const coreBalance = await mirrorGrantToCore(env, user, Number(data.energy) || 0, 'voucher', `voucher:${data.code}:${user.id}`);
  return { code: data.code, energy: data.energy, balance: coreBalance ?? data.balance };
}

async function readVoucher(admin, id) {
  const { data, error } = await admin.select('vouchers', [['id', 'eq', id]], '*,voucher_claims(count)');
  if (error) throw new HttpError(500, `Gagal membaca voucher: ${error.message}`);
  if (!data?.[0]) throw new HttpError(404, 'Voucher tidak ditemukan.');
  return data[0];
}

export async function handleAdminVouchers(request, env) {
  const { admin } = await requireAdmin(request, env);
  const { data, error } = await admin.select('vouchers', [], '*,voucher_claims(count)', { order: 'created_at.desc', limit: 1000 });
  if (error) throw new HttpError(500, `Gagal membaca voucher: ${error.message}`);
  return { vouchers: (data || []).map(voucherView) };
}

export async function handleAdminCreateVoucher(request, env, body) {
  const { admin, user } = await requireAdmin(request, env);
  const code = String(body?.code || '').trim().toUpperCase();
  if (!CODE_RE.test(code)) throw new HttpError(400, 'Kode voucher 3 sampai 32 karakter: huruf, angka, - atau _.');
  const energy = Number(body?.energy);
  if (!Number.isInteger(energy) || energy <= 0 || energy > 1000000) throw new HttpError(400, 'Energy voucher harus bilangan bulat 1 sampai 1.000.000.');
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
  const { data, error } = await admin.insert('vouchers', { code, energy, max_claims: maxClaims, expires_at: expiresAt, created_by: user.email });
  if (error) {
    if (error.code === '23505') throw new HttpError(409, 'Kode voucher itu sudah ada.');
    throw new HttpError(500, `Gagal membuat voucher: ${error.message}`);
  }
  return { voucher: voucherView({ ...data, voucher_claims: [{ count: 0 }] }) };
}

export async function handleAdminUpdateVoucher(request, env, id, body) {
  const { admin } = await requireAdmin(request, env);
  if (typeof body?.active !== 'boolean') throw new HttpError(400, 'Tidak ada perubahan.');
  const { error } = await admin.update('vouchers', [['id', 'eq', id]], { active: body.active, updated_at: new Date().toISOString() });
  if (error) throw new HttpError(500, `Gagal menyimpan voucher: ${error.message}`);
  return { voucher: voucherView(await readVoucher(admin, id)) };
}

export async function handleAdminDeleteVoucher(request, env, id) {
  const { admin } = await requireAdmin(request, env);
  const v = voucherView(await readVoucher(admin, id));
  if (v.claims > 0) throw new HttpError(409, 'Voucher yang sudah dipakai tidak bisa dihapus. Nonaktifkan saja.');
  const { error } = await admin.remove('vouchers', [['id', 'eq', id]]);
  if (error) throw new HttpError(500, `Gagal menghapus voucher: ${error.message}`);
  return { deleted: true };
}

export async function handleAdminVoucherClaims(request, env, id) {
  const { admin } = await requireAdmin(request, env);
  const { data, error } = await admin.select('voucher_claims', [['voucher_id', 'eq', id]], 'id,email,energy,claimed_at', { order: 'claimed_at.desc', limit: 500 });
  if (error) throw new HttpError(500, `Gagal membaca pemakai voucher: ${error.message}`);
  return { claims: (data || []).map((c) => ({ id: c.id, email: c.email, energy: c.energy, claimedAt: c.claimed_at })) };
}
