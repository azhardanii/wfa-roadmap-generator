import { executeGeminiFallback } from '../../server/geminiHandler.js';

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8'
    }
  });
}

/**
 * Cloudflare Pages Function for POST /api/gemini
 * Reads GEMINI_API_KEY_PRIMARY, GEMINI_API_KEY_BACKUP, and GEMINI_MODELS from context.env
 */
export async function onRequestPost(context) {
  try {
    const body = await context.request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonResponse({ error: 'Format JSON request tidak valid.' }, 400);
    }

    const result = await executeGeminiFallback(body, context.env);
    return jsonResponse(result, 200);
  } catch (err) {
    const status = err?.statusCode || 500;
    return jsonResponse({ error: err?.message || 'Gagal memproses permintaan AI.' }, status);
  }
}

export async function onRequest(context) {
  if (context.request.method === 'POST') {
    return onRequestPost(context);
  }
  return jsonResponse({ error: 'Method not allowed' }, 405);
}
