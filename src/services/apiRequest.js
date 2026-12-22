import { getAccessToken } from './supabase';

export async function apiRequest(path, { method = 'GET', body } = {}) {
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
