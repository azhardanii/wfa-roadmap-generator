import { HttpError } from './account.js';
import { currentUser, requireAdmin } from './users.js';
import { mirrorGrantToCore, getCore, ensureCoreAccount, CORE_APP } from './core.js';
import { notifyAdmins } from './notify.js';
import { getPricing } from './ops.js';

const CODE_RE = /^[A-Z0-9]{4,20}$/;
const STATUSES = ['pending', 'approved', 'rejected', 'suspended'];

function round2(n) {
  return Math.round(Number(n) * 100) / 100;
}

export function rateFor(invited, baseRate, tiers) {
  let rate = Number(baseRate) || 0;
  for (const t of [...(tiers || [])].sort((a, b) => a.min - b.min)) {
    if (invited >= t.min) rate = Number(t.rate);
  }
  return rate;
}

function nextTier(invited, tiers) {
  return [...(tiers || [])].sort((a, b) => a.min - b.min).find((t) => invited < t.min) || null;
}

function parseRate(value, label) {
  const n = round2(value);
  if (!Number.isFinite(n) || n < 0 || n > 100) throw new HttpError(400, `${label} harus antara 0 dan 100.`);
  return n;
}

function parseTiers(value) {
  if (!Array.isArray(value) || value.length !== 3) throw new HttpError(400, 'Tingkat komisi harus 3.');
  const tiers = value.map((t, i) => {
    const min = Number(t?.min);
    if (!Number.isInteger(min) || min < 1 || min > 1000000) throw new HttpError(400, `Jumlah pengguna tingkat ${i + 1} harus bilangan bulat positif.`);
    return { min, rate: parseRate(t?.rate, `Komisi tingkat ${i + 1}`) };
  });
  for (let i = 1; i < tiers.length; i++) {
    if (tiers[i].min <= tiers[i - 1].min) throw new HttpError(400, 'Jumlah pengguna tiap tingkat harus makin besar.');
  }
  return tiers;
}

function cleanText(value, max) {
  const s = String(value ?? '').trim().replace(/\s+/g, ' ');
  return s ? s.slice(0, max) : '';
}

function parsePayout(body) {
  const method = cleanText(body?.method, 40);
  const accountName = cleanText(body?.accountName, 80);
  const accountNumber = String(body?.accountNumber ?? '').replace(/[\s-]/g, '');
  if (!method) throw new HttpError(400, 'Pilih bank atau e-wallet.');
  if (accountName.length < 2) throw new HttpError(400, 'Isi nama pemilik rekening.');
  if (!/^\+?\d{5,30}$/.test(accountNumber)) throw new HttpError(400, 'Nomor rekening atau e-wallet hanya angka, 5 sampai 30 digit.');
  return { method, accountName, accountNumber };
}

function maskEmail(email) {
  const [name, domain] = String(email || '').split('@');
  if (!domain) return 'Pengguna terhapus';
  const keep = name.length <= 2 ? name.slice(0, 1) : name.slice(0, 2);
  return `${keep}${'*'.repeat(Math.max(2, Math.min(6, name.length - keep.length)))}@${domain}`;
}

/**
 * Where the affiliate program lives. In Core mode it is the one program shared with
 * Sekolah WFA (tables in WFA Core, keyed by the Core user id); otherwise ARA's own tables.
 */
async function programFor(env, admin, user) {
  const core = getCore(env);
  if (!core) return { db: admin, core: null, uid: user?.id ?? null };
  const uid = user ? (await ensureCoreAccount(core, user.email, user.full_name))?.user_id : null;
  return { db: core, core, uid };
}

const USER_JOIN = (core) => (core ? 'User!affiliates_user_id_fkey(email,name,image)' : 'app_users!affiliates_user_id_fkey(email,full_name,avatar_url)');
const joinedUser = (row) => {
  const u = row.User || row.app_users || {};
  return { email: u.email || '', name: u.name || u.full_name || null, avatar: u.image || u.avatar_url || null };
};

async function readSettings(admin) {
  const { data, error } = await admin.selectOne('affiliate_settings', [['id', 'eq', 'true']]);
  if (error) throw new HttpError(500, `Gagal membaca pengaturan afiliasi: ${error.message}`);
  return {
    baseRate: Number(data?.base_rate ?? 10),
    tiers: data?.tiers || [],
    minWithdrawal: data?.min_withdrawal ?? 50000,
    minWithdrawalEnergy: data?.min_withdrawal_energy ?? 10000
  };
}

async function readOverview(admin, userId = null, core = null) {
  const { data, error } = core ? await core.rpc('core_affiliate_overview', { p_user: userId }) : await admin.rpc('affiliate_overview', { p_user: userId });
  if (error) throw new HttpError(500, `Gagal menghitung afiliasi: ${error.message}`);
  const map = new Map();
  for (const r of data || []) {
    map.set(r.user_id, {
      invited: Number(r.invited) || 0,
      signups: Number(r.signups) || 0,
      earned: Number(r.earned) || 0,
      paid: Number(r.paid) || 0,
      pending: Number(r.pending) || 0
    });
  }
  return map;
}

function affiliateView(row, stats = {}) {
  const s = { invited: 0, signups: 0, earned: 0, paid: 0, pending: 0, ...stats };
  const tiers = row.tiers || [];
  const baseRate = Number(row.base_rate);
  return {
    userId: row.user_id,
    code: row.code,
    status: row.status,
    note: row.note || '',
    adminNote: row.admin_note || '',
    baseRate,
    tiers,
    currentRate: rateFor(s.invited, baseRate, tiers),
    nextTier: nextTier(s.invited, tiers),
    ...s,
    available: s.earned - s.paid - s.pending,
    payout: {
      method: row.payout_method || '',
      accountName: row.payout_account_name || '',
      accountNumber: row.payout_account_number || ''
    },
    createdAt: row.created_at,
    approvedAt: row.approved_at || null
  };
}

function withdrawalView(row) {
  return {
    id: row.id,
    affiliateId: row.affiliate_id,
    amount: row.amount,
    kind: row.kind || 'cash',
    energy: row.energy || null,
    status: row.status,
    method: row.payout_method,
    accountName: row.payout_account_name,
    accountNumber: row.payout_account_number,
    transferRef: row.transfer_ref || '',
    adminNote: row.admin_note || '',
    processedBy: row.processed_by || '',
    requestedAt: row.requested_at,
    processedAt: row.processed_at || null
  };
}

async function findAffiliate(admin, userId) {
  const { data, error } = await admin.selectOne('affiliates', [['user_id', 'eq', userId]]);
  if (error) throw new HttpError(500, `Gagal membaca afiliasi: ${error.message}`);
  return data;
}

/** Commission for one paid order. In Core mode pass env and the buyer's email. */
export async function recordCommission(admin, buyerId, orderRef, amount, env = null, buyerEmail = null) {
  const core = env ? getCore(env) : null;
  if (core) {
    if (!buyerEmail || !orderRef || !(amount > 0)) return null;
    const { data, error } = await core.rpc('core_record_commission', { p_email: buyerEmail, p_app: CORE_APP, p_order_ref: orderRef, p_amount: Math.floor(amount) });
    if (error) throw new HttpError(500, `Gagal mencatat komisi afiliasi: ${error.message}`);
    return data;
  }
  if (!buyerId || !orderRef || !(amount > 0)) return null;
  const { data, error } = await admin.rpc('record_affiliate_commission', { p_buyer: buyerId, p_order_ref: orderRef, p_amount: Math.floor(amount) });
  if (error) throw new HttpError(500, `Gagal mencatat komisi afiliasi: ${error.message}`);
  return data;
}

export async function handleMyAffiliate(request, env) {
  const { admin: araAdmin, user } = await currentUser(request, env);
  const { db: admin, core, uid } = await programFor(env, araAdmin, user);
  const settings = await readSettings(admin);
  const row = await findAffiliate(admin, uid);
  const limits = { minWithdrawal: settings.minWithdrawal, minWithdrawalEnergy: settings.minWithdrawalEnergy, energyPrice: (await getPricing(env)).pricePerCredit };
  if (!row) return { ...limits, defaults: { baseRate: settings.baseRate, tiers: settings.tiers }, affiliate: null, commissions: [], withdrawals: [] };

  const stats = (await readOverview(admin, uid, core)).get(uid);
  const [{ data: commissions, error: cErr }, { data: withdrawals, error: wErr }] = await Promise.all([
    admin.select('affiliate_commissions', [['affiliate_id', 'eq', uid]], 'id,buyer_email,amount,rate,commission,first_purchase,created_at', { order: 'created_at.desc,id.desc', limit: 100 }),
    admin.select('affiliate_withdrawals', [['affiliate_id', 'eq', uid]], '*', { order: 'requested_at.desc', limit: 50 })
  ]);
  if (cErr || wErr) throw new HttpError(500, `Gagal membaca riwayat afiliasi: ${(cErr || wErr).message}`);
  return {
    ...limits,
    defaults: { baseRate: settings.baseRate, tiers: settings.tiers },
    affiliate: affiliateView(row, stats),
    commissions: (commissions || []).map((c) => ({
      id: c.id,
      buyer: maskEmail(c.buyer_email),
      amount: c.amount,
      rate: Number(c.rate),
      commission: c.commission,
      firstPurchase: c.first_purchase,
      createdAt: c.created_at
    })),
    withdrawals: (withdrawals || []).map(withdrawalView)
  };
}

export async function handleAffiliateApply(request, env, body) {
  const { admin: araAdmin, user } = await currentUser(request, env);
  const { db: admin, uid } = await programFor(env, araAdmin, user);
  const code = String(body?.code || '').trim().toUpperCase();
  if (!CODE_RE.test(code)) throw new HttpError(400, 'Kode afiliasi 4 sampai 20 huruf atau angka, tanpa spasi.');
  const payout = parsePayout({ method: body?.bank, accountName: body?.fullName, accountNumber: body?.accountNumber });
  const existing = await findAffiliate(admin, uid);
  if (existing && existing.status !== 'rejected') throw new HttpError(409, 'Kamu sudah terdaftar sebagai afiliator.');

  const { data: taken } = await admin.selectOne('affiliates', [['code', 'eq', code]]);
  if (taken && taken.user_id !== uid) throw new HttpError(409, 'Kode itu sudah dipakai. Coba kode lain.');

  const settings = await readSettings(admin);
  const now = new Date().toISOString();
  const fields = {
    code,
    note: null,
    payout_method: payout.method,
    payout_account_name: payout.accountName,
    payout_account_number: payout.accountNumber,
    status: 'pending',
    base_rate: settings.baseRate,
    tiers: settings.tiers,
    admin_note: null,
    updated_at: now
  };
  const { error } = existing
    ? await admin.update('affiliates', [['user_id', 'eq', uid]], fields)
    : await admin.insert('affiliates', { user_id: uid, ...fields, created_at: now });
  if (error) {
    if (error.code === '23505') throw new HttpError(409, 'Kode itu sudah dipakai. Coba kode lain.');
    throw new HttpError(500, `Gagal mendaftar afiliasi: ${error.message}`);
  }
  await notifyAdmins(env, `Pendaftar afiliasi baru: ${user.email} (kode ${code}). Setujui atau tolak di halaman admin, tab Afiliasi.`);
  return handleMyAffiliate(request, env);
}

export async function handleAffiliatePayout(request, env, body) {
  const { admin: araAdmin, user } = await currentUser(request, env);
  const { db: admin, uid } = await programFor(env, araAdmin, user);
  const row = await findAffiliate(admin, uid);
  if (!row) throw new HttpError(404, 'Kamu belum terdaftar sebagai afiliator.');
  const p = parsePayout(body);
  const { error } = await admin.update('affiliates', [['user_id', 'eq', uid]], {
    payout_method: p.method,
    payout_account_name: p.accountName,
    payout_account_number: p.accountNumber,
    updated_at: new Date().toISOString()
  });
  if (error) throw new HttpError(500, `Gagal menyimpan rekening: ${error.message}`);
  return handleMyAffiliate(request, env);
}

const WITHDRAW_ERRORS = {
  not_affiliate: [403, 'Akun afiliasimu belum aktif.'],
  no_payout: [400, 'Isi rekening atau e-wallet tujuan dulu.'],
  pending_exists: [409, 'Masih ada penarikan yang sedang diproses. Tunggu sampai selesai.']
};

export async function handleAffiliateWithdraw(request, env, body) {
  const { admin: araAdmin, user } = await currentUser(request, env);
  const { db: admin, core, uid } = await programFor(env, araAdmin, user);
  const amount = Math.floor(Number(body?.amount));
  const kind = body?.kind === 'energy' ? 'energy' : 'cash';
  if (!Number.isFinite(amount) || amount <= 0) throw new HttpError(400, 'Isi jumlah penarikan.');
  const price = (await getPricing(env)).pricePerCredit;
  const { data, error } = core
    ? await core.rpc('core_request_payout', { p_user: uid, p_amount: amount, p_kind: kind, p_price_per_energy: price, p_app: CORE_APP })
    : await admin.rpc('request_affiliate_payout', { p_user: uid, p_amount: amount, p_kind: kind, p_price_per_energy: price });
  if (error) throw new HttpError(500, `Gagal mengajukan penarikan: ${error.message}`);
  if (data?.error) {
    if (data.error === 'below_min') throw new HttpError(400, `Minimal ${kind === 'energy' ? 'tukar ke Energy' : 'penarikan'} Rp${Number(data.min).toLocaleString('id-ID')}.`);
    if (data.error === 'insufficient') throw new HttpError(400, `Komisi yang bisa ditarik Rp${Number(data.available).toLocaleString('id-ID')}.`);
    const [status, message] = WITHDRAW_ERRORS[data.error] || [400, 'Penarikan tidak bisa diajukan.'];
    throw new HttpError(status, message);
  }
  if (kind === 'cash') {
    await notifyAdmins(env, `Permintaan penarikan komisi Rp${amount.toLocaleString('id-ID')} dari ${user.email}. Transfer lalu tandai selesai di halaman admin, tab Afiliasi.`);
  }
  const energy = Number(data.energy) || 0;
  // Core already added the Energy inside core_request_payout.
  const coreBalance = kind === 'energy' && !core ? await mirrorGrantToCore(env, user, energy, 'commission', `commission:ara:${data.id || crypto.randomUUID()}`) : null;
  const result = await handleMyAffiliate(request, env);
  return { ...result, payout: { kind, amount: Number(data.amount) || amount, energy, balance: coreBalance ?? data.balance ?? null } };
}

export async function handleAttachReferral(request, env, body) {
  const { admin, user } = await currentUser(request, env);
  const code = String(body?.code || '').trim().toUpperCase();
  if (!CODE_RE.test(code)) return { status: 'invalid' };
  const core = getCore(env);
  if (core) await ensureCoreAccount(core, user.email, user.full_name);
  const { data, error } = core ? await core.rpc('core_attach_referral', { p_email: user.email, p_code: code }) : await admin.rpc('attach_referral', { p_user: user.id, p_code: code });
  if (error) throw new HttpError(500, `Gagal mencatat link afiliasi: ${error.message}`);
  return { status: data };
}

export async function adminAlerts(admin, env = null) {
  const core = env ? getCore(env) : null;
  const { data, error } = core ? await core.rpc('core_admin_alerts', {}) : await admin.rpc('admin_alerts', {});
  if (error) return { affiliates: 0, withdrawals: 0 };
  return { affiliates: Number(data?.affiliates) || 0, withdrawals: Number(data?.withdrawals) || 0 };
}

export async function handleAdminAffiliates(request, env) {
  const { admin: araAdmin } = await requireAdmin(request, env);
  const { db: admin, core } = await programFor(env, araAdmin, null);
  const [settings, stats] = await Promise.all([readSettings(admin), readOverview(admin, null, core)]);
  const [{ data: rows, error: aErr }, { data: pending, error: pErr }, { data: done, error: dErr }] = await Promise.all([
    admin.select('affiliates', [], `*,${USER_JOIN(core)}`, { order: 'created_at.desc', limit: 2000 }),
    admin.select('affiliate_withdrawals', [['status', 'eq', 'pending']], '*', { order: 'requested_at.asc', limit: 500 }),
    admin.select('affiliate_withdrawals', [['status', 'neq', 'pending']], '*', { order: 'processed_at.desc', limit: 50 })
  ]);
  if (aErr || pErr || dErr) throw new HttpError(500, `Gagal membaca afiliasi: ${(aErr || pErr || dErr).message}`);
  const affiliates = (rows || []).map((r) => ({
    ...affiliateView(r, stats.get(r.user_id)),
    ...joinedUser(r)
  }));
  const byId = new Map(affiliates.map((a) => [a.userId, a]));
  const decorate = (w) => {
    const a = byId.get(w.affiliate_id);
    return { ...withdrawalView(w), email: a?.email || '', code: a?.code || '' };
  };
  return { settings, affiliates, withdrawals: { pending: (pending || []).map(decorate), recent: (done || []).map(decorate) } };
}

export async function handleAdminAffiliateSettings(request, env, body) {
  const { admin: araAdmin, user } = await requireAdmin(request, env);
  const { db: admin, core } = await programFor(env, araAdmin, null);
  const baseRate = parseRate(body?.baseRate, 'Komisi awal');
  const tiers = parseTiers(body?.tiers);
  const minWithdrawal = Math.floor(Number(body?.minWithdrawal));
  if (!Number.isFinite(minWithdrawal) || minWithdrawal < 1000 || minWithdrawal > 100000000) throw new HttpError(400, 'Minimal penarikan rupiah antara Rp1.000 dan Rp100.000.000.');
  const minWithdrawalEnergy = Math.floor(Number(body?.minWithdrawalEnergy));
  const energyPrice = (await getPricing(env)).pricePerCredit;
  if (!Number.isFinite(minWithdrawalEnergy) || minWithdrawalEnergy < energyPrice || minWithdrawalEnergy > 100000000) {
    throw new HttpError(400, `Minimal tukar ke Energy antara Rp${energyPrice.toLocaleString('id-ID')} dan Rp100.000.000.`);
  }
  const { error } = await admin.update('affiliate_settings', [['id', 'eq', 'true']], {
    base_rate: baseRate,
    tiers,
    min_withdrawal: minWithdrawal,
    min_withdrawal_energy: minWithdrawalEnergy,
    updated_at: new Date().toISOString(),
    ...(core ? { updated_by: user.email } : {})
  });
  if (error) throw new HttpError(500, `Gagal menyimpan pengaturan afiliasi: ${error.message}`);
  return { settings: { baseRate, tiers, minWithdrawal, minWithdrawalEnergy } };
}

export async function handleAdminUpdateAffiliate(request, env, userId, body) {
  const { admin: araAdmin } = await requireAdmin(request, env);
  const { db: admin, core } = await programFor(env, araAdmin, null);
  const row = await findAffiliate(admin, userId);
  if (!row) throw new HttpError(404, 'Afiliator tidak ditemukan.');
  const patch = { updated_at: new Date().toISOString() };
  if (body?.status !== undefined) {
    if (!STATUSES.includes(body.status)) throw new HttpError(400, 'Status tidak dikenal.');
    patch.status = body.status;
    if (body.status === 'approved' && !row.approved_at) patch.approved_at = patch.updated_at;
  }
  if (body?.baseRate !== undefined) patch.base_rate = parseRate(body.baseRate, 'Komisi awal');
  if (body?.tiers !== undefined) patch.tiers = parseTiers(body.tiers);
  if (body?.code !== undefined) {
    const code = String(body.code || '').trim().toUpperCase();
    if (!CODE_RE.test(code)) throw new HttpError(400, 'Kode afiliasi 4 sampai 20 huruf atau angka, tanpa spasi.');
    patch.code = code;
  }
  if (body?.adminNote !== undefined) patch.admin_note = cleanText(body.adminNote, 300) || null;
  const { data, error } = await admin.update('affiliates', [['user_id', 'eq', userId]], patch);
  if (error) {
    if (error.code === '23505') throw new HttpError(409, 'Kode itu sudah dipakai afiliator lain.');
    throw new HttpError(500, `Gagal menyimpan afiliator: ${error.message}`);
  }
  const stats = (await readOverview(admin, userId, core)).get(userId);
  return { affiliate: affiliateView(data, stats) };
}

export async function handleAdminUpdateWithdrawal(request, env, id, body) {
  const { admin: araAdmin, user } = await requireAdmin(request, env);
  const { db: admin } = await programFor(env, araAdmin, null);
  const status = body?.status;
  if (!['paid', 'rejected'].includes(status)) throw new HttpError(400, 'Pilih selesai ditransfer atau ditolak.');
  const adminNote = cleanText(body?.adminNote, 300);
  if (status === 'rejected' && !adminNote) throw new HttpError(400, 'Tulis alasan penolakan supaya afiliator tahu.');
  const { data, error } = await admin.update('affiliate_withdrawals', [
    ['id', 'eq', id],
    ['status', 'eq', 'pending']
  ], {
    status,
    transfer_ref: cleanText(body?.transferRef, 120) || null,
    admin_note: adminNote || null,
    processed_by: user.email,
    processed_at: new Date().toISOString()
  });
  if (error) throw new HttpError(500, `Gagal menyimpan penarikan: ${error.message}`);
  if (!data) throw new HttpError(409, 'Penarikan ini sudah diproses.');
  return { withdrawal: withdrawalView(data) };
}

export async function handleAdminAffiliateReferrals(request, env, userId) {
  const { admin: araAdmin } = await requireAdmin(request, env);
  const { db: admin, core } = await programFor(env, araAdmin, null);
  const [{ data: rawUsers, error: uErr }, { data: rows, error: cErr }] = await Promise.all([
    core
      ? admin.select('User', [['referredBy', 'eq', userId]], 'id,email,name,referredAt', { order: 'referredAt.desc', limit: 2000 })
      : admin.select('app_users', [['referred_by', 'eq', userId]], 'id,email,full_name,referred_at', { order: 'referred_at.desc', limit: 2000 }),
    admin.select('affiliate_commissions', [['affiliate_id', 'eq', userId]], 'buyer_id,buyer_email,amount,commission,created_at', { order: 'created_at.asc', limit: 10000 })
  ]);
  if (uErr || cErr) throw new HttpError(500, `Gagal membaca referral: ${(uErr || cErr).message}`);
  const users = (rawUsers || []).map((u) => ({ id: u.id, email: u.email, full_name: u.full_name ?? u.name, referred_at: u.referred_at ?? u.referredAt }));
  const totals = new Map();
  for (const c of rows || []) {
    const key = c.buyer_id || `deleted:${c.buyer_email}`;
    const t = totals.get(key) || { topups: 0, spent: 0, commission: 0, lastAt: null, email: c.buyer_email };
    t.topups += 1;
    t.spent += c.amount;
    t.commission += c.commission;
    t.lastAt = c.created_at;
    totals.set(key, t);
  }
  const list = users.map((u) => {
    const t = totals.get(u.id) || { topups: 0, spent: 0, commission: 0, lastAt: null };
    totals.delete(u.id);
    return { id: u.id, email: u.email, name: u.full_name || null, joinedAt: u.referred_at, topups: t.topups, spent: t.spent, commission: t.commission, lastTopupAt: t.lastAt };
  });
  for (const [key, t] of totals) {
    list.push({ id: key, email: t.email || 'Pengguna terhapus', name: null, joinedAt: null, deleted: true, topups: t.topups, spent: t.spent, commission: t.commission, lastTopupAt: t.lastAt });
  }
  return { referrals: list };
}
