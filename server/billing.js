// In-app credit purchase. The app never sees the Lynk.id key: it asks this server
// for a checkout, shows the QRIS / virtual account / e-wallet link it gets back,
// and polls the order here. Credits are added once per Lynk.id order, whichever
// arrives first: the payment.received webhook or a status check.
import { HttpError, getAdmin, verifyUser, ensureAppUser } from './account.js';
import { getCore, ensureCoreAccount, grantCoreEnergy, callCore, CORE_APP } from './core.js';
import { quoteCredits } from './plans.js';
import { getPricing } from './ops.js';
import { createCheckout, getCheckout, getOrder, listPaymentMethods } from './lynkApi.js';
import { recordCommission } from './affiliates.js';
import { voucherMessage } from './vouchers.js';

const OPEN = new Set(['CREATING', 'PROCESSING', 'PENDING']);
// Lynk.id allows 60 reads a minute per key, shared by every buyer: check each order at most this often.
const CHECK_EVERY_MS = 8000;
const RETRYABLE = new Set(['NETWORK', 'RATE_LIMITED', 'INTERNAL_ERROR', 'CHECKOUT_UNAVAILABLE', 'CHECKOUT_DISABLED']);

const REFUSALS = {
  MINIMUM_PAYMENT: 'Nominal ini di bawah minimum metode pembayaran tersebut. Pilih metode lain.',
  PAYMENT_METHOD_UNAVAILABLE: 'Metode pembayaran ini sedang tidak tersedia. Pilih metode lain.',
  PAYMENT_METHOD_LINK_ONLY: 'Metode ini tidak bisa dibayar di dalam aplikasi. Pilih metode lain.',
  BID_REQUIRED: 'Produk Energy di Lynk.id harus berjenis "bayar sesukamu" (pay as you wish).',
  BID_BELOW_MINIMUM: 'Nominal di bawah harga minimum produk Energy di Lynk.id. Turunkan harga minimum produknya.',
  BUYER_INVALID: 'Lynk.id menolak data pembeli. Matikan kewajiban nomor HP di produk Energy.',
  CHECKOUT_LINK_ONLY: 'Produk Energy di Lynk.id belum bisa dibayar lewat API (checkout mode masih "link").',
  CHECKOUT_NOT_ENABLED: 'API key Lynk.id ini mode "link". Aktifkan checkout API di Lynk.id.',
  BLOCK_NOT_FOUND: 'Produk Energy tidak ditemukan di Lynk.id. Cek LYNK_CREDIT_BLOCK_ID.',
  BLOCK_UNPUBLISHED: 'Produk Energy di Lynk.id belum dipublikasikan.',
  BLOCK_TYPE_UNSUPPORTED: 'Jenis produk Energy di Lynk.id tidak bisa dibeli lewat API. Pakai produk digital.',
  INVALID_API_KEY: 'LYNK_API_KEY tidak valid atau sudah dicabut.',
  API_KEY_EXPIRED: 'LYNK_API_KEY sudah kedaluwarsa. Buat key baru di Lynk.id.',
  API_ACCESS_DISABLED: 'Akses API belum aktif untuk akun Lynk.id ini.',
  PRICE_CHANGED: 'Harga berubah saat order dibuat. Coba lagi.'
};

const nowIso = () => new Date().toISOString();

function refusalMessage(res) {
  return REFUSALS[res.code] || (RETRYABLE.has(res.code) || res.status === 0
    ? 'Lynk.id sedang tidak bisa dihubungi. Coba lagi sebentar.'
    : `Pembayaran tidak bisa dibuat (${res.code || res.status}).`);
}

/** What the app may see of an order. */
export function publicOrder(row) {
  if (!row) return null;
  return {
    id: row.id,
    status: row.status,
    credits: row.credits,
    price: row.price,
    method: row.payment_method,
    grandTotal: row.grand_total,
    expiresAt: row.expires_at,
    vaNumber: row.va_number,
    qrString: row.qr_string,
    paymentUrl: row.payment_url,
    balance: row.balance_after,
    error: row.status === 'FAILED' || row.error_code ? row.error_message : null,
    createdAt: row.created_at
  };
}

const voucherRef = (row) => `order:ara:${row.id}`;
const VOUCHER_CODE = /^[A-Z0-9_-]{3,32}$/;

/** The purchase voucher attached to an order in WFA Core, or null. */
async function orderVoucher(env, row) {
  const core = getCore(env);
  if (!core || !row) return null;
  const { data } = await core.select('voucher_claims', [['order_ref', 'eq', voucherRef(row)]], 'energy,status,vouchers(code)', { limit: 1 });
  const c = data?.[0];
  return c ? { code: c.vouchers?.code || '', bonus: c.energy, status: c.status } : null;
}

/** publicOrder plus the attached voucher bonus, for the app. */
export async function orderWithVoucher(env, row) {
  const order = publicOrder(row);
  if (!order) return order;
  const v = await orderVoucher(env, row).catch(() => null);
  return v ? { ...order, voucherCode: v.code, bonus: v.bonus } : order;
}

async function patch(admin, row, changes) {
  const { data, error } = await admin.update('credit_orders', [['id', 'eq', row.id]], { ...changes, updated_at: nowIso() });
  if (error) throw new HttpError(500, `Gagal menyimpan order: ${error.message}`);
  return data || { ...row, ...changes };
}

/** Adds purchased Energy to the WFA Core wallet. Returns the Core balance, or null without Core. */
export async function grantPurchaseInCore(admin, env, userId, credits, ref) {
  const core = getCore(env);
  if (!core || !(credits > 0)) return null;
  const { data: user, error } = await admin.selectOne('app_users', [['id', 'eq', userId]]);
  if (error || !user?.email) throw new HttpError(500, 'Akun pembeli tidak ditemukan untuk WFA Core.');
  await ensureCoreAccount(core, user.email, user.full_name);
  return grantCoreEnergy(core, user.email, credits, 'purchase', ref);
}

/** Adds the order's credits once (the ledger's unique purchase ref makes a repeat a no-op). */
export async function fulfillOrder(admin, row, env) {
  const { data: araBalance, error } = await admin.rpc('grant_credits', {
    p_user: row.user_id,
    p_delta: row.credits,
    p_reason: 'purchase',
    p_ref: `lynk:${row.order_id}`
  });
  if (error) throw new HttpError(500, `Gagal menambah Energy: ${error.message}`);
  // With WFA Core the Energy that counts is the shared wallet. Same ref, so it is added once.
  let balance = (await grantPurchaseInCore(admin, env, row.user_id, row.credits, `lynk:${row.order_id}`)) ?? araBalance;
  const core = getCore(env);
  let buyerEmail = null;
  if (core) {
    buyerEmail = (await admin.selectOne('app_users', [['id', 'eq', row.user_id]])).data?.email || null;
    // A purchase voucher attached at checkout adds its bonus now, once.
    const bonus = await callCore(core, 'core_voucher_fulfill', { p_order_ref: voucherRef(row) }).catch((err) => {
      console.error('[voucher] bonus gagal untuk', voucherRef(row), err?.message);
      return null;
    });
    if (bonus && typeof bonus.balance === 'number') balance = bonus.balance;
  }
  await recordCommission(admin, row.user_id, `lynk:${row.order_id}`, row.price, env, buyerEmail).catch((err) => console.warn('[affiliate]', err?.message || err));
  if (row.status === 'PAID') return { ...row, balance_after: row.balance_after ?? balance };
  return patch(admin, row, { status: 'PAID', paid_at: nowIso(), balance_after: balance, error_code: null, error_message: null });
}

/** Stores what POST /v1/checkouts or GET /v1/checkouts/{id} answered. */
async function applyCheckoutAnswer(admin, row, res, env) {
  const d = res.data || {};
  if ((res.status === 200 || res.status === 201) && d.order_id) {
    const next = await patch(admin, row, {
      status: 'PENDING',
      checkout_id: d.checkout_id || row.checkout_id,
      order_id: d.order_id,
      grand_total: d.grand_total ?? null,
      expires_at: d.expires_at ?? null,
      va_number: d.va_number ?? null,
      qr_string: d.qr_string ?? null,
      payment_url: d.payment_url ?? null,
      error_code: null,
      error_message: null,
      last_checked_at: nowIso()
    });
    return d.status === 'PAID' ? fulfillOrder(admin, next, env) : next;
  }
  if (res.status === 202) {
    return patch(admin, row, { status: 'PROCESSING', checkout_id: d.checkout_id || row.checkout_id, last_checked_at: nowIso() });
  }
  if (res.status === 0 || res.status === 429 || res.status >= 500) {
    // Nothing was created, or the outcome is unknown: keep the same Idempotency-Key and retry later.
    return patch(admin, row, { error_code: res.code || String(res.status), error_message: refusalMessage(res), last_checked_at: nowIso() });
  }
  console.warn('[billing] Checkout ditolak:', res.status, res.code, res.message, res.requestId || '');
  return patch(admin, row, { status: 'FAILED', error_code: res.code || String(res.status), error_message: refusalMessage(res) });
}

/** Moves an open order forward by asking Lynk.id, at most once per CHECK_EVERY_MS unless forced. */
export async function refreshOrder(admin, env, row, { force = false } = {}) {
  if (!OPEN.has(row.status)) return row;
  const last = row.last_checked_at ? Date.parse(row.last_checked_at) : 0;
  if (!force && Date.now() - last < CHECK_EVERY_MS) return row;

  if (row.status === 'CREATING') {
    // Lynk.id never answered. Same key and same body, so at most one order exists.
    if (Date.now() - Date.parse(row.created_at) > 60 * 60 * 1000) {
      return patch(admin, row, { status: 'FAILED', error_message: 'Pembayaran tidak sempat dibuat. Silakan ulangi.' });
    }
    return applyCheckoutAnswer(admin, row, await createCheckout(env, row.request, row.idempotency_key), env);
  }
  if (row.status === 'PROCESSING') {
    if (!row.checkout_id) return row;
    return applyCheckoutAnswer(admin, row, await getCheckout(env, row.checkout_id), env);
  }

  const res = await getOrder(env, row.order_id);
  if (res.status !== 200) return patch(admin, row, { last_checked_at: nowIso() });
  const status = res.data?.status;
  if (status === 'PAID') return fulfillOrder(admin, row, env);
  if (status === 'EXPIRED' || status === 'FAILED') {
    return patch(admin, row, { status, last_checked_at: nowIso(), error_message: status === 'EXPIRED' ? 'Batas waktu pembayaran habis.' : 'Pembayaran gagal.' });
  }
  return patch(admin, row, { last_checked_at: nowIso() });
}

/** Checks the user's recent unpaid orders (called on app load), so credits arrive even without the webhook. True if one got paid. */
export async function reconcileUser(admin, env, userId) {
  if (!(env.LYNK_API_KEY || '').trim()) return false;
  let paid = false;
  const since = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
  const { data } = await admin.select('credit_orders', [
    ['user_id', 'eq', userId],
    ['status', 'in', '(CREATING,PROCESSING,PENDING)'],
    ['created_at', 'gte', since]
  ], '*', { order: 'created_at.desc', limit: 3 });
  for (const row of data || []) {
    try {
      paid = (await refreshOrder(admin, env, row)).status === 'PAID' || paid;
    } catch (err) {
      console.warn('[billing] Cek order gagal:', err?.message || err);
    }
  }
  return paid;
}

async function currentUser(request, env) {
  const identity = await verifyUser(request, env);
  const admin = getAdmin(env);
  const user = await ensureAppUser(admin, identity, env);
  return { identity, admin, user };
}

/** GET /api/billing/options: prices, whether checkout is set up, and an unpaid order to resume. */
export async function handleBillingOptions(request, env) {
  const { admin, user } = await currentUser(request, env);
  const { data } = await admin.select('credit_orders', [
    ['user_id', 'eq', user.id],
    ['status', 'in', '(PROCESSING,PENDING)']
  ], '*', { order: 'created_at.desc', limit: 1 });
  let pending = data?.[0] || null;
  if (pending) pending = await refreshOrder(admin, env, pending).catch(() => pending);
  const stillOpen = pending && OPEN.has(pending.status) && (!pending.expires_at || Date.parse(pending.expires_at) > Date.now());
  return {
    configured: !!((env.LYNK_API_KEY || '').trim() && (env.LYNK_CREDIT_BLOCK_ID || '').trim()),
    pricing: await getPricing(env),
    email: user.email,
    pending: stillOpen ? await orderWithVoucher(env, pending) : null
  };
}

/** GET /api/billing/methods?amount=10000 */
export async function handlePaymentMethods(request, env) {
  await verifyUser(request, env);
  const amount = Math.floor(Number(new URL(request.url).searchParams.get('amount')));
  if (!Number.isFinite(amount) || amount < 1000 || amount > 100000000) throw new HttpError(400, 'Nominal tidak valid.');
  return listPaymentMethods(env, amount);
}

/** POST /api/billing/checkout { packId | credits, method, intentId } */
export async function handleCreateCheckout(request, env, body) {
  const blockId = (env.LYNK_CREDIT_BLOCK_ID || '').trim();
  if (!blockId) throw new HttpError(503, 'Isi ulang Energy belum diatur (LYNK_CREDIT_BLOCK_ID kosong).');

  const intentId = String(body.intentId || '');
  if (!/^[0-9a-f-]{16,64}$/i.test(intentId)) throw new HttpError(400, 'intentId tidak valid.');
  const method = String(body.method || '').toUpperCase();
  if (!/^[A-Z0-9]{1,10}$/.test(method)) throw new HttpError(400, 'Pilih metode pembayaran.');
  let quote;
  try {
    quote = quoteCredits(body, await getPricing(env));
  } catch (err) {
    throw new HttpError(400, err.message);
  }

  const { identity, admin, user } = await currentUser(request, env);
  const key = `ara-${intentId}`;

  // A purchase voucher is checked before anything is created, then attached to the order.
  const voucherCode = body.voucherCode ? String(body.voucherCode).trim().toUpperCase() : '';
  const core = getCore(env);
  if (voucherCode) {
    if (!core || !VOUCHER_CODE.test(voucherCode)) throw new HttpError(404, voucherMessage('not_found'));
    await ensureCoreAccount(core, user.email, user.full_name);
    const check = await callCore(core, 'core_voucher_check', { p_email: user.email, p_code: voucherCode });
    if (check?.status !== 'ok') throw new HttpError(400, voucherMessage(check?.status));
    if (check.kind !== 'purchase') throw new HttpError(400, voucherMessage('not_purchase'));
    if (quote.price < (check.min_spend || 0)) {
      throw new HttpError(400, `Voucher ${voucherCode} berlaku untuk isi ulang minimal Rp${Number(check.min_spend).toLocaleString('id-ID')}.`);
    }
  }

  let { data: row } = await admin.selectOne('credit_orders', [['idempotency_key', 'eq', key]]);
  if (row && row.user_id !== user.id) throw new HttpError(409, 'Order ini milik akun lain.');

  if (!row) {
    const name = String(user.full_name || identity.name || '').trim().slice(0, 100);
    const request = {
      block_id: blockId,
      quantity: 1,
      bid_price: quote.price,
      payment_method: method,
      buyer: { email: user.email, ...(name ? { name } : {}) }
    };
    const inserted = await admin.insert('credit_orders', {
      user_id: user.id,
      idempotency_key: key,
      pack: quote.pack,
      credits: quote.credits,
      price: quote.price,
      payment_method: method,
      request
    });
    if (inserted.error?.code === '23505') ({ data: row } = await admin.selectOne('credit_orders', [['idempotency_key', 'eq', key]]));
    else if (inserted.error) throw new HttpError(500, `Gagal membuat order: ${inserted.error.message}`);
    else row = inserted.data;
  }

  if (voucherCode && row.status !== 'PAID') {
    const reserved = await callCore(core, 'core_voucher_reserve', { p_email: user.email, p_code: voucherCode, p_app: CORE_APP, p_order_ref: voucherRef(row), p_amount: row.price });
    if (reserved?.status !== 'reserved') throw new HttpError(400, voucherMessage(reserved?.status));
  }

  // A repeat of the same intent continues where the first one stopped.
  row = await refreshOrder(admin, env, row, { force: true });
  // Lynk.id answered 202: give it a few seconds before handing the wait to the app.
  for (let i = 0; i < 3 && row.status === 'PROCESSING'; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    row = await refreshOrder(admin, env, row, { force: true });
  }

  if (row.status === 'FAILED') throw new HttpError(422, row.error_message || 'Pembayaran tidak bisa dibuat.', { order: publicOrder(row) });
  if (row.status === 'CREATING') throw new HttpError(503, row.error_message || 'Lynk.id sedang sibuk. Coba lagi.', { retryable: true });
  return { order: await orderWithVoucher(env, row) };
}

/** GET /api/billing/orders/:id */
export async function handleOrderStatus(request, env, id) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, 'Order tidak ditemukan.');
  const { admin, user } = await currentUser(request, env);
  const { data: row } = await admin.selectOne('credit_orders', [['id', 'eq', id], ['user_id', 'eq', user.id]]);
  if (!row) throw new HttpError(404, 'Order tidak ditemukan.');
  return { order: await orderWithVoucher(env, await refreshOrder(admin, env, row)) };
}
