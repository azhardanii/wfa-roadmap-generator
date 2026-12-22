// One router for every /api/* route, written against the Fetch API so the same
// code runs in the Cloudflare Worker and in the Vite dev/preview server.
import { executeGeminiFallback } from './geminiHandler.js';
import { HttpError, getAdmin, verifyUser, ensureAppUser, creditSummary } from './account.js';
import { handleLynkWebhook } from './lynk.js';
import { CREDITS, ACTION_COSTS, usageWindow } from './plans.js';

const MAX_PROMPT_CHARS = 60000;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

async function readJson(request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Format JSON request tidak valid.');
  return body;
}

async function handleMe(request, env) {
  const identity = await verifyUser(request, env);
  const admin = getAdmin(env);
  const user = await ensureAppUser(admin, identity);
  const credits = await creditSummary(admin, user);
  return json({
    user: { email: user.email, name: user.full_name || identity.name, avatar: identity.avatar || user.avatar_url },
    credits,
    costs: ACTION_COSTS
  });
}

async function handleAi(request, env) {
  const identity = await verifyUser(request, env);
  const body = await readJson(request);

  const action = String(body.action || '');
  const cost = ACTION_COSTS[action];
  if (cost == null) throw new HttpError(400, `Aksi AI tidak dikenal: ${action || '(kosong)'}`);
  if (typeof body.prompt !== 'string' || body.prompt.length > MAX_PROMPT_CHARS) {
    throw new HttpError(413, 'Permintaan terlalu panjang.');
  }

  const admin = getAdmin(env);
  const user = await ensureAppUser(admin, identity);
  const summary = await creditSummary(admin, user);
  const { dayStart } = usageWindow();

  const { data, error } = await admin.rpc('spend_credits', {
    p_user: user.id,
    p_action: action,
    p_cost: cost,
    p_daily_limit: CREDITS.dailyActions,
    p_day_since: dayStart.toISOString()
  });
  if (error) throw new HttpError(500, `Gagal mengecek kredit: ${error.message}`);
  const row = Array.isArray(data) ? data[0] : data;
  const credits = (balance) => ({ ...summary, balance });

  if (!row?.allowed) {
    const dailyHit = row && row.today >= CREDITS.dailyActions;
    throw new HttpError(
      402,
      dailyHit
        ? `Batas ${CREDITS.dailyActions} aksi AI per hari sudah tercapai. Coba lagi besok.`
        : `Kredit tidak cukup: butuh ${cost}, sisa ${row?.balance ?? 0}. Isi ulang kredit untuk lanjut.`,
      { code: dailyHit ? 'daily_limit' : 'no_credits', cost, credits: credits(row?.balance ?? summary.balance) }
    );
  }

  try {
    const result = await executeGeminiFallback(body, env);
    return json({ ...result, cost, credits: credits(row.balance) });
  } catch (err) {
    // The AI failed: give the credits back.
    await admin.rpc('refund_credits', { p_ledger_id: row.ledger_id });
    throw err;
  }
}

/** Returns a Response for /api/* paths, or null for anything else. */
export async function handleApi(request, env) {
  const { pathname } = new URL(request.url);
  if (!pathname.startsWith('/api/')) return null;

  try {
    if (pathname === '/api/me' && request.method === 'GET') return await handleMe(request, env);
    if (pathname === '/api/gemini' && request.method === 'POST') return await handleAi(request, env);
    if (pathname === '/api/webhooks/lynk' && request.method === 'POST') return json(await handleLynkWebhook(request, env));
    return json({ error: 'Not found' }, 404);
  } catch (err) {
    const status = err?.statusCode || 500;
    if (status >= 500) console.error('[api]', pathname, err?.message || err);
    return json({ error: err?.message || 'Terjadi kesalahan server.', ...(err?.extra || {}) }, status);
  }
}
