// Lynk.id payment webhook (event "payment.received").
// Spec: https://documenter.getpostman.com/view/3211564/2sB2cVf2Kp
// Signature = lowercase hex SHA-256 of grandTotal + refId + message_id + merchant key.
import { getAdmin, HttpError, grantWelcome } from './account.js';
import { creditsForOrder } from './plans.js';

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
  const signature = (request.headers.get('x-lynk-signature') || request.headers.get('x-signature') || '').trim().toLowerCase();
  const expected = await sha256Hex(`${grandTotal ?? ''}${refId}${messageId}${merchantKey}`);
  if (!signature || !safeEqual(signature, expected)) {
    console.warn('[lynk] Signature tidak cocok untuk refId', refId || '(kosong)');
    throw new HttpError(401, 'Signature tidak valid.');
  }

  if (body.event !== 'payment.received' || (data.message_action && data.message_action !== 'SUCCESS')) {
    return { ok: true, ignored: `event ${body.event || '?'} / ${data.message_action || '?'}` };
  }

  const email = String(order.customer?.email || '').trim().toLowerCase();
  if (!refId || !email) throw new HttpError(400, 'refId atau email pembeli kosong.');

  const items = Array.isArray(order.items) ? order.items : [];
  const titles = items.map((i) => String(i?.title || '')).filter(Boolean);
  const credits = creditsForOrder(items, env);
  const admin = getAdmin(env);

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
    await grantWelcome(admin, userId);
  }

  // 3) Add the credits. The ledger's unique purchase ref makes this happen once per order.
  let balance = null;
  if (credits > 0) {
    const { data: newBalance, error } = await admin.rpc('grant_credits', { p_user: userId, p_delta: credits, p_reason: 'purchase', p_ref: `lynk:${refId}` });
    if (error) throw new HttpError(500, `Gagal menambah kredit: ${error.message}`);
    balance = newBalance;
  } else {
    console.warn('[lynk] Produk tidak dikenali, kredit 0. Atur LYNK_CREDIT_PACKS. Judul:', titles.join(' | '));
  }

  await admin.update('purchases', [['id', 'eq', purchase.id]], { app_user_id: userId });
  return { ok: true, credits, balance, ...(credits ? {} : { warning: 'Produk tidak dikenali, tidak ada kredit ditambahkan.' }) };
}
