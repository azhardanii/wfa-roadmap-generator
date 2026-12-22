// In-app credit purchase. Talks only to this app's server, which holds the Lynk.id key.
import { getAccessToken } from './supabase';

async function request(path, { method = 'GET', body } = {}) {
  const token = await getAccessToken();
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
  } catch {
    const err = new Error('Tidak ada koneksi internet.');
    err.retryable = true;
    throw err;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Gagal (${res.status}).`);
    err.status = res.status;
    err.retryable = !!data.retryable || res.status >= 500;
    err.order = data.order || null;
    throw err;
  }
  return data;
}

export const getBillingOptions = () => request('/api/billing/options');
export const getPaymentMethods = (amount) => request(`/api/billing/methods?amount=${amount}`);
export const createCreditCheckout = (body) => request('/api/billing/checkout', { method: 'POST', body });
export const getCreditOrder = (id) => request(`/api/billing/orders/${id}`);

export const formatRupiah = (n) => `Rp${Math.round(Number(n) || 0).toLocaleString('id-ID')}`;

export function newIntentId() {
  if (crypto?.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}
