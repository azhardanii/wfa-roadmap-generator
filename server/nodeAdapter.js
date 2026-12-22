// Runs the Fetch-API router (server/api.js) inside Node http servers
// (Vite dev/preview middleware, Vercel-style functions).
import { handleApi } from './api.js';

async function toRequest(req) {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers || {})) {
    if (value == null) continue;
    if (Array.isArray(value)) value.forEach((v) => headers.append(key, v));
    else headers.set(key, String(value));
  }
  const hasBody = !['GET', 'HEAD'].includes((req.method || 'GET').toUpperCase());
  let body;
  if (hasBody) {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    body = Buffer.concat(chunks);
  }
  const host = req.headers?.host || 'localhost';
  return new Request(`http://${host}${req.url || '/'}`, { method: req.method, headers, body });
}

/** Handles /api/* and returns true, or returns false for any other path. */
export async function handleNodeApi(req, res, env) {
  const pathname = (req.url || '').split('?')[0];
  if (!pathname.startsWith('/api/')) return false;
  const response = await handleApi(await toRequest(req), env);
  res.statusCode = response.status;
  response.headers.forEach((value, key) => res.setHeader(key, value));
  res.end(Buffer.from(await response.arrayBuffer()));
  return true;
}
