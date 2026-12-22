// Lynk.id payment webhook (event "payment.received").
// Spec: https://documenter.getpostman.com/view/3211564/2sB2cVf2Kp
// Signature = lowercase hex SHA-256 of grandTotal + refId + message_id + merchant key.
import { getAdmin, HttpError } from './account.js';
import { planGrantForProducts } from './plans.js';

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

function addDays(date, days) {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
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

  const titles = (Array.isArray(order.items) ? order.items : []).map((i) => String(i?.title || '')).filter(Boolean);
  const grant = planGrantForProducts(titles, env);
  const admin = getAdmin(env);

  // 1) Record the order. ref_id is unique, so Lynk retries are recorded once.
  const { data: purchase, error: purchaseErr } = await admin.insert('purchases', {
      provider: 'lynk',
      ref_id: refId,
      message_id: messageId,
      email,
      customer_name: order.customer?.name || null,
      product_titles: titles,
      amount: Number.isFinite(Number(grandTotal)) ? Math.round(Number(grandTotal)) : null,
      plan_granted: grant.plan,
      plan_days: grant.days,
      // Keep the order but not the buyer's phone number.
      raw: { ...body, data: { ...data, message_data: { ...order, customer: { name: order.customer?.name, email } } } }
  });
  if (purchaseErr) {
    if (purchaseErr.code === '23505') return { ok: true, duplicate: true };
    throw new HttpError(500, `Gagal mencatat pembelian: ${purchaseErr.message}`);
  }

  // 2) Create or upgrade the user (matched by email; linked to Google on first login).
  const now = new Date();
  const { data: existing, error: readErr } = await admin.selectOne('app_users', [['email', 'eq', email]]);
  if (readErr) throw new HttpError(500, `Gagal membaca akun: ${readErr.message}`);

  const alreadyLifetime = existing?.plan === 'pro' && !existing.plan_expires_at;
  let expiresAt = null;
  if (!alreadyLifetime && grant.days != null) {
    const currentEnd = existing?.plan === 'pro' && existing.plan_expires_at ? new Date(existing.plan_expires_at) : null;
    const base = currentEnd && currentEnd > now ? currentEnd : now;
    expiresAt = addDays(base, grant.days).toISOString();
  }

  const patch = {
    plan: 'pro',
    plan_source: 'lynk',
    plan_started_at: existing?.plan === 'pro' && existing.plan_started_at ? existing.plan_started_at : now.toISOString(),
    plan_expires_at: alreadyLifetime ? null : expiresAt,
    updated_at: now.toISOString()
  };

  let userId;
  if (existing) {
    const { error } = await admin.update('app_users', [['id', 'eq', existing.id]], patch);
    if (error) throw new HttpError(500, `Gagal mengaktifkan paket: ${error.message}`);
    userId = existing.id;
  } else {
    const { data: created, error } = await admin.insert('app_users', { email, full_name: order.customer?.name || null, ...patch });
    if (error) throw new HttpError(500, `Gagal membuat akun pembeli: ${error.message}`);
    userId = created.id;
  }

  await admin.update('purchases', [['id', 'eq', purchase.id]], { app_user_id: userId });
  return { ok: true, email, plan: 'pro', expiresAt: patch.plan_expires_at };
}
