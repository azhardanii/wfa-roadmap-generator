// Tiny Supabase REST client for the server (PostgREST + Auth), using fetch only.
// Works the same in Cloudflare Workers and in Node's Vite dev server.

function isLegacyJwtKey(key) {
  return key.split('.').length === 3;
}

export function createRestClient(url, secretKey) {
  const base = url.replace(/\/$/, '');
  // New sb_secret_ keys go in `apikey` only; legacy service_role JWTs also as Bearer.
  const keyHeaders = { apikey: secretKey, ...(isLegacyJwtKey(secretKey) ? { Authorization: `Bearer ${secretKey}` } : {}) };

  const query = (filters = []) =>
    filters.map(([col, op, value]) => `${encodeURIComponent(col)}=${op}.${encodeURIComponent(String(value))}`).join('&');

  async function request(path, { method = 'GET', body, prefer } = {}) {
    try {
      const res = await fetch(`${base}${path}`, {
        method,
        headers: {
          ...keyHeaders,
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(prefer ? { Prefer: prefer } : {})
        },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
      const text = await res.text();
      const data = text ? JSON.parse(text) : null;
      if (!res.ok) {
        return { data: null, error: { code: data?.code || String(res.status), message: data?.message || data?.msg || `HTTP ${res.status}` } };
      }
      return { data, error: null };
    } catch (err) {
      return { data: null, error: { code: 'network', message: err?.message || 'Gagal menghubungi Supabase.' } };
    }
  }

  return {
    /** Rows matching filters: [[column, 'eq'|'gte'|..., value], ...] */
    select(table, filters, columns = '*', { order, limit } = {}) {
      const extra = `${order ? `&order=${encodeURIComponent(order)}` : ''}${limit ? `&limit=${limit}` : ''}`;
      return request(`/rest/v1/${table}?select=${encodeURIComponent(columns)}${filters?.length ? `&${query(filters)}` : ''}${extra}`);
    },
    async selectOne(table, filters) {
      const { data, error } = await this.select(table, filters);
      return { data: Array.isArray(data) ? data[0] || null : null, error };
    },
    async insert(table, row) {
      const { data, error } = await request(`/rest/v1/${table}`, { method: 'POST', body: row, prefer: 'return=representation' });
      return { data: Array.isArray(data) ? data[0] || null : data, error };
    },
    async update(table, filters, patch) {
      const { data, error } = await request(`/rest/v1/${table}?${query(filters)}`, { method: 'PATCH', body: patch, prefer: 'return=representation' });
      return { data: Array.isArray(data) ? data[0] || null : data, error };
    },
    remove(table, filters) {
      return request(`/rest/v1/${table}?${query(filters)}`, { method: 'DELETE' });
    },
    rpc(fn, args) {
      return request(`/rest/v1/rpc/${fn}`, { method: 'POST', body: args });
    },
    async deleteAuthUser(authUserId) {
      const { error } = await request(`/auth/v1/admin/users/${encodeURIComponent(authUserId)}`, { method: 'DELETE' });
      if (error && error.code !== '404' && error.code !== 'user_not_found') return { error };
      return { error: null };
    },
    async removeFolder(bucket, prefix) {
      const names = [];
      for (;;) {
        const { data, error } = await request(`/storage/v1/object/list/${bucket}`, {
          method: 'POST',
          body: { prefix, limit: 1000, offset: 0 }
        });
        if (error) return { error };
        const batch = (data || []).filter((o) => o?.name).map((o) => `${prefix}/${o.name}`);
        if (!batch.length) break;
        const { error: delErr } = await request(`/storage/v1/object/${bucket}`, { method: 'DELETE', body: { prefixes: batch } });
        if (delErr) return { error: delErr };
        names.push(...batch);
        if (batch.length < 1000) break;
      }
      return { error: null, removed: names.length };
    },
    /** Asks Supabase Auth who owns this access token. */
    async getUser(accessToken) {
      try {
        const res = await fetch(`${base}/auth/v1/user`, { headers: { apikey: secretKey, Authorization: `Bearer ${accessToken}` } });
        if (!res.ok) return { data: null, error: { message: `HTTP ${res.status}` } };
        return { data: await res.json(), error: null };
      } catch (err) {
        return { data: null, error: { message: err?.message || 'network' } };
      }
    }
  };
}
