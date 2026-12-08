import { executeGeminiFallback } from './geminiHandler.js';

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8'
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/gemini') {
      if (request.method !== 'POST') {
        return jsonResponse({ error: 'Method not allowed' }, 405);
      }

      try {
        const body = await request.json().catch(() => null);
        if (!body || typeof body !== 'object') {
          return jsonResponse({ error: 'Format JSON request tidak valid.' }, 400);
        }

        const result = await executeGeminiFallback(body, env);
        return jsonResponse(result, 200);
      } catch (err) {
        const status = err?.statusCode || 500;
        return jsonResponse({ error: err?.message || 'Gagal memproses permintaan AI.' }, status);
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not found', { status: 404 });
  }
};
