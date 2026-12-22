// Single entry for every AI call: attaches the login token and the action name
// (the server charges credits per action) and reports quota changes to the app.
import { getAccessToken } from './supabase';

export const ACCOUNT_EVENT = 'ara:account';
export const QUOTA_EVENT = 'ara:quota';

export class QuotaError extends Error {
  constructor(message, detail) {
    super(message);
    this.name = 'QuotaError';
    this.detail = detail;
  }
}

export async function callAIProxy({ action, prompt, temperature, responseMimeType = 'application/json', images }) {
  const token = await getAccessToken();
  const response = await fetch('/api/gemini', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify({
      action,
      prompt,
      temperature,
      responseMimeType,
      ...(images && images.length ? { images } : {})
    })
  });

  const data = await response.json().catch(() => ({}));

  if (response.status === 402) {
    window.dispatchEvent(new CustomEvent(QUOTA_EVENT, { detail: data }));
    if (data?.credits) window.dispatchEvent(new CustomEvent(ACCOUNT_EVENT, { detail: { credits: data.credits } }));
    throw new QuotaError(data?.error || 'Kredit AI habis.', data);
  }
  if (response.status === 401) {
    throw new Error(data?.error || 'Sesi login berakhir. Muat ulang halaman lalu masuk lagi.');
  }
  if (!response.ok) {
    throw new Error(data?.error || `HTTP ${response.status}: Gagal menghubungi layanan AI.`);
  }
  if (!data?.text) {
    throw new Error('Respons AI kosong. Silakan coba kembali.');
  }

  if (data.credits) window.dispatchEvent(new CustomEvent(ACCOUNT_EVENT, { detail: { credits: data.credits, plan: data.plan } }));
  return data;
}
