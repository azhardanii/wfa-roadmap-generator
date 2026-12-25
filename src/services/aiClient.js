// Single entry for every AI call: attaches the login token and the action name
// (the server charges credits per action) and reports quota changes to the app.
import { getAccessToken } from './supabase';
import { resultFailed } from './reveal';

let lastFailure = { message: '', at: 0 };
function failed(message, Kind = Error) {
  const now = Date.now();
  if (message !== lastFailure.message || now - lastFailure.at > 15000) resultFailed(message);
  lastFailure = { message, at: now };
  return new Kind(message);
}

export const ACCOUNT_EVENT = 'ara:account';
export const QUOTA_EVENT = 'ara:quota';

export class QuotaError extends Error {
  constructor(message, detail) {
    super(message);
    this.name = 'QuotaError';
    this.detail = detail;
  }
}

export async function callAIProxy({ action, input, images }) {
  const token = await getAccessToken();
  let response;
  try {
    response = await fetch(`/api/ai/${encodeURIComponent(action)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify({
      action,
      input,
      ...(images && images.length ? { images } : {})
    })
  });
  } catch {
    throw failed('Koneksi ke layanan AI terputus. Energy tidak terpotong, coba lagi saat internet stabil.', TypeError);
  }

  const data = await response.json().catch(() => ({}));

  if (response.status === 402) {
    window.dispatchEvent(new CustomEvent(QUOTA_EVENT, { detail: data }));
    if (data?.credits) window.dispatchEvent(new CustomEvent(ACCOUNT_EVENT, { detail: { credits: data.credits } }));
    throw new QuotaError(data?.error || 'Energy habis.', data);
  }
  if (response.status === 401) {
    throw failed(data?.error || 'Sesi login berakhir. Muat ulang halaman lalu masuk lagi.');
  }
  if (!response.ok) {
    throw failed(data?.error || `HTTP ${response.status}: Gagal menghubungi layanan AI.`);
  }
  if (!data?.text) {
    throw failed('Respons AI kosong. Silakan coba kembali.');
  }

  if (data.credits) window.dispatchEvent(new CustomEvent(ACCOUNT_EVENT, { detail: { credits: data.credits } }));
  return data;
}
