// Lynk.id Open API client (https://api.lynk.id/docs). Server only: the key is the
// seller's secret. Every answer has the envelope { status, code, message, data }.
import { HttpError } from './account.js';

const BASE = 'https://api.lynk.id';

function apiKey(env) {
  const key = (env.LYNK_API_KEY || '').trim();
  if (!key) throw new HttpError(500, 'LYNK_API_KEY belum diisi.');
  return key;
}

/** Calls the API. Never throws for an HTTP status; network failures come back as status 0. */
async function call(env, method, path, { body, idempotencyKey } = {}) {
  try {
    const res = await fetch(BASE + path, {
      method,
      headers: {
        Authorization: `Bearer ${apiKey(env)}`,
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    });
    const json = await res.json().catch(() => null);
    return { status: res.status, code: json?.code || '', message: json?.message || '', data: json?.data ?? null, requestId: json?.request_id };
  } catch (err) {
    if (err instanceof HttpError) throw err;
    return { status: 0, code: 'NETWORK', message: err?.message || 'network', data: null };
  }
}

export const createCheckout = (env, body, idempotencyKey) => call(env, 'POST', '/v1/checkouts', { body, idempotencyKey });
export const getCheckout = (env, checkoutId) => call(env, 'GET', `/v1/checkouts/${encodeURIComponent(checkoutId)}`);
export const getOrder = (env, orderId) => call(env, 'GET', `/v1/orders/${encodeURIComponent(orderId)}`);

// Payment methods change rarely; cache per amount inside this server instance.
const methodCache = new Map();
const METHOD_TTL_MS = 10 * 60 * 1000;
// Card payments need the buyer's browser on lynk.id, so they are never offered in the app.
const LINK_ONLY_METHODS = new Set(['VC', 'MC']);

export async function listPaymentMethods(env, amount) {
  const hit = methodCache.get(amount);
  if (hit && Date.now() - hit.at < METHOD_TTL_MS) return hit.value;
  const res = await call(env, 'GET', `/v1/payment-methods?amount=${amount}`);
  if (res.status !== 200) throw new HttpError(502, `Metode pembayaran tidak bisa dimuat (${res.code || res.status}).`);
  const items = (res.data?.items || [])
    .filter((m) => m?.code && !LINK_ONLY_METHODS.has(String(m.code).toUpperCase()))
    .map((m) => ({ code: m.code, name: m.name, category: m.category, flow: m.payment_flow, fee: Number(m.fee) || 0, image: m.image_url }));
  const value = { items, feePaidBySeller: !!res.data?.fee_paid_by_seller };
  methodCache.set(amount, { at: Date.now(), value });
  return value;
}
