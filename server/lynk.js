// Lynk.id webhook (events "payment.received" and "payment.expired").
// Docs: https://api.lynk.id/docs ("Verify webhooks", "Payment Received Webhook").
// Signature v2: hex HMAC-SHA256(merchant key, X-Lynk-Timestamp + "\n" + raw body).
// Signature v1 (deprecated, used only when v2 headers are absent):
//   hex SHA-256 of grandTotal + refId + message_id + merchant key.
import { getAdmin, HttpError, grantWelcome } from './account.js';
import { creditsForOrder, creditItemsAmount } from './plans.js';
import { getPricing } from './ops.js';
import { recordCommission } from './affiliates.js';
import { fulfillOrder, grantPurchaseInCore } from './billing.js';
import { getOrder } from './lynkApi.js';

const MAX_CLOCK_SKEW_S = 300;

async function hmacHex(key, text) {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, enc.encode(text));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function handleLynkWebhook(request, env) {
  const merchantKey = (env.LYNK_MERCHANT_KEY || '').trim();
  if (!merchantKey) throw new HttpError(500, 'LYNK_MERCHANT_KEY belum diisi.');

  const raw = await request.text();
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'Body bukan JSON.');
  }

  const data = body?.data || {};
  const order = data.message_data || {};
  const refId = String(order.refId || '');
  const messageId = String(data.message_id || '');
  const grandTotal = order.totals?.grandTotal;

  // Verify before trusting anything in the body.
  const sigV2 = (request.headers.get('x-lynk-signature-v2') || '').trim().toLowerCase();
  const timestamp = (request.headers.get('x-lynk-timestamp') || '').trim();
  if (sigV2) {
    const fresh = /^\d+$/.test(timestamp) && Math.abs(Date.now() / 1000 - Number(timestamp)) <= MAX_CLOCK_SKEW_S;
    if (!fresh || !safeEqual(sigV2, await hmacHex(merchantKey, `${timestamp}\n${raw}`))) {
      console.warn('[lynk] Signature v2 tidak cocok atau kedaluwarsa untuk refId', refId || '(kosong)');
      throw new HttpError(401, 'Signature tidak valid.');
    }
  } else {
    const signature = (request.headers.get('x-lynk-signature') || request.headers.get('x-signature') || '').trim().toLowerCase();
    const expected = await sha256Hex(`${grandTotal ?? ''}${refId}${messageId}${merchantKey}`);
    if (!signature || !safeEqual(signature, expected)) {
      console.warn('[lynk] Signature tidak cocok untuk refId', refId || '(kosong)');
      throw new HttpError(401, 'Signature tidak valid.');
    }
  }

  // The sample sent by "Test URL" in the Lynk.id dashboard: answer 200, add nothing.
  if (data.message_title === 'TEST Webhook POST') return { ok: true, test: true };

  const admin = getAdmin(env);
  const { data: appOrder } = refId ? await admin.selectOne('credit_orders', [['order_id', 'eq', refId]]) : { data: null };

  if (body.event === 'payment.expired') {
    if (appOrder && appOrder.status === 'PENDING') {
      await admin.update('credit_orders', [['id', 'eq', appOrder.id]], { status: 'EXPIRED', error_message: 'Batas waktu pembayaran habis.', updated_at: new Date().toISOString() });
    }
    return { ok: true, expired: true };
  }
  if (body.event !== 'payment.received' || (data.message_action && data.message_action !== 'SUCCESS')) {
    return { ok: true, ignored: `event ${body.event || '?'} / ${data.message_action || '?'}` };
  }

  // An order made in the app: its credits were fixed when it was created.
  if (appOrder) return fulfillAppOrder(env, admin, appOrder, order);

  const email = String(order.customer?.email || '').trim().toLowerCase();
  if (!refId || !email) throw new HttpError(400, 'refId atau email pembeli kosong.');

  const items = Array.isArray(order.items) ? order.items : [];
  const titles = items.map((i) => String(i?.title || '')).filter(Boolean);
  const pricing = await getPricing(env);
  const credits = creditsForOrder(items, env, pricing);

  // 1) Record the order once per refId. A retried webhook continues with the
  //    stored order, so a delivery that failed halfway still ends with the credits.
  let { data: purchase, error: purchaseErr } = await admin.insert('purchases', {
    provider: 'lynk',
    ref_id: refId,
    message_id: messageId,
    email,
    customer_name: order.customer?.name || null,
    product_titles: titles,
    amount: Number.isFinite(Number(grandTotal)) ? Math.round(Number(grandTotal)) : null,
    credits_granted: credits,
    // Keep the order but not the buyer's phone number.
    raw: { ...body, data: { ...data, message_data: { ...order, customer: { name: order.customer?.name, email } } } }
  });
  if (purchaseErr?.code === '23505') {
    ({ data: purchase, error: purchaseErr } = await admin.selectOne('purchases', [
      ['provider', 'eq', 'lynk'],
      ['ref_id', 'eq', refId]
    ]));
  }
  if (purchaseErr || !purchase) throw new HttpError(500, `Gagal mencatat pembelian: ${purchaseErr?.message || 'tidak ditemukan'}`);

  // 2) Find or create the user (matched by email; linked to Google on first login).
  const { data: existing, error: readErr } = await admin.selectOne('app_users', [['email', 'eq', email]]);
  if (readErr) throw new HttpError(500, `Gagal membaca akun: ${readErr.message}`);

  let userId = existing?.id;
  if (!userId) {
    const { data: created, error } = await admin.insert('app_users', { email, full_name: order.customer?.name || null });
    if (error) throw new HttpError(500, `Gagal membuat akun pembeli: ${error.message}`);
    userId = created.id;
    await grantWelcome(admin, userId, email, env, order.customer?.name || null);
  }

  // 3) Add the credits. The ledger's unique purchase ref makes this happen once per order.
  let balance = null;
  if (credits > 0) {
    const { data: newBalance, error } = await admin.rpc('grant_credits', { p_user: userId, p_delta: credits, p_reason: 'purchase', p_ref: `lynk:${refId}` });
    if (error) throw new HttpError(500, `Gagal menambah Energy: ${error.message}`);
    balance = (await grantPurchaseInCore(admin, env, userId, credits, `lynk:${refId}`)) ?? newBalance;
    await recordCommission(admin, userId, `lynk:${refId}`, creditItemsAmount(items, env, pricing), env, email);
  } else {
    console.warn('[lynk] Produk tidak dikenali, kredit 0. Atur LYNK_CREDIT_PACKS. Judul:', titles.join(' | '));
  }

  await admin.update('purchases', [['id', 'eq', purchase.id]], { app_user_id: userId });
  return { ok: true, credits, balance, ...(credits ? {} : { warning: 'Produk tidak dikenali, tidak ada Energy ditambahkan.' }) };
}

/**
 * payment.received for an order created in the app. Lynk.id's own order status
 * confirms the payment; if the API cannot be reached, the signed amount must match.
 */
async function fulfillAppOrder(env, admin, appOrder, order) {
  const res = await getOrder(env, appOrder.order_id);
  let paid = res.status === 200 && res.data?.status === 'PAID';
  if (res.status !== 200) {
    const customerPay = Number(order.totals?.customerPay);
    paid = Number.isFinite(customerPay) && appOrder.grand_total != null && customerPay === Number(appOrder.grand_total);
    if (!paid) throw new HttpError(503, 'Status order belum bisa dipastikan. Kirim ulang webhook nanti.');
  }
  if (!paid) {
    console.warn('[lynk] Webhook payment.received tapi status order di Lynk.id:', res.data?.status, appOrder.order_id);
    return { ok: true, ignored: `status ${res.data?.status || '?'}` };
  }
  const done = await fulfillOrder(admin, appOrder, env);
  await admin.insert('purchases', {
    provider: 'lynk',
    ref_id: appOrder.order_id,
    email: String(order.customer?.email || '').toLowerCase() || 'unknown',
    customer_name: order.customer?.name || null,
    product_titles: (order.items || []).map((i) => String(i?.title || '')).filter(Boolean),
    amount: Number.isFinite(Number(order.totals?.grandTotal)) ? Math.round(Number(order.totals.grandTotal)) : null,
    credits_granted: appOrder.credits,
    app_user_id: appOrder.user_id
  }); // duplicate on resend is fine
  return { ok: true, credits: appOrder.credits, balance: done.balance_after };
}
