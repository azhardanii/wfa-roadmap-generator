// Vercel-style entry kept for compatibility; same login + quota checks as the Worker.
import { handleNodeApi } from '../server/nodeAdapter.js';

export default async function handler(req, res) {
  const handled = await handleNodeApi(req, res, process.env);
  if (!handled) {
    res.statusCode = 404;
    res.end('Not found');
  }
}
