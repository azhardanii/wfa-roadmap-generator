import { apiRequest as request } from './apiRequest';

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
