// Cloudflare Pages Function entry kept for compatibility; same login + quota checks as the Worker.
import { handleApi } from '../../server/api.js';

export async function onRequest(context) {
  return (await handleApi(context.request, context.env)) || new Response('Not found', { status: 404 });
}
