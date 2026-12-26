import { HttpError, getAdmin, verifyUser, ensureAppUser } from './account.js';
import { requireAdmin } from './users.js';
import { TERMS_VERSION } from './accountRules.js';
import { CREDIT_PRICING, ACTION_COSTS, normalizePricing } from './plans.js';
import { getCore, readCoreConfig, saveCoreSetting } from './core.js';

export const FLAG_DEFAULTS = {
  reminders: { label: 'Pengingat tugas harian (notifikasi)', value: 'all' },
  whatsNew: { label: 'Kotak "Yang baru" setelah update', value: 'all' },
  gcal: { label: 'Sinkron Google Calendar', value: 'all' }
};
const FLAG_VALUES = ['all', 'admin', 'off'];
const CACHE_MS = 30000;
let cache = { at: 0, value: null };

function emptySettings() {
  return { aiPause: { paused: false, message: '' }, announcement: { text: '', tone: 'info' }, flags: {}, pricing: CREDIT_PRICING, costs: ACTION_COSTS, source: 'ara' };
}

function applyAppOps(value, ara) {
  if (!ara || typeof ara !== 'object') return;
  if (ara.aiPause) value.aiPause = { paused: Boolean(ara.aiPause.paused), message: String(ara.aiPause.message || '') };
  if (ara.announcement) value.announcement = { text: String(ara.announcement.text || ''), tone: ara.announcement.tone === 'warning' ? 'warning' : 'info' };
  if (ara.flags && typeof ara.flags === 'object') value.flags = ara.flags;
}

/**
 * With WFA Core the switches live in core_settings "ops" (key ara), the Energy
 * packs in "energy_pricing" and the action costs in energy_prices: the same values
 * Ruang Arsip (sekolahwfa.com) edits. Without Core, ARA's own app_settings.
 */
async function readCoreOps(core, value) {
  const config = await readCoreConfig(core);
  applyAppOps(value, config?.settings?.ops?.ara);
  if (config?.settings?.energy_pricing) {
    try {
      value.pricing = normalizePricing(config.settings.energy_pricing);
    } catch (err) {
      console.warn('[ops] harga Energy di WFA Core tidak valid, pakai bawaan:', err.message);
    }
  }
  const costs = {};
  for (const p of config?.prices || []) if (p.app === 'ara') costs[p.action] = Number(p.cost);
  if (Object.keys(costs).length) value.costs = costs;
  value.source = 'core';
  value.ops = config?.settings?.ops || {};
}

export async function readOps(env, { fresh = false } = {}) {
  if (!fresh && cache.value && Date.now() - cache.at < CACHE_MS) return cache.value;
  const value = emptySettings();
  const core = getCore(env);
  if (core) {
    try {
      await readCoreOps(core, value);
      cache = { at: Date.now(), value };
      return value;
    } catch (err) {
      console.warn('[ops] WFA Core tidak terbaca, pakai pengaturan ARA:', err?.message || err);
    }
  }
  try {
    const admin = getAdmin(env);
    const { data } = await admin.select('app_settings', [['key', 'in', '(ai_pause,announcement,flags,pricing)']]);
    for (const row of data || []) {
      if (row.key === 'ai_pause' && row.value) value.aiPause = { paused: Boolean(row.value.paused), message: String(row.value.message || '') };
      if (row.key === 'announcement' && row.value) value.announcement = { text: String(row.value.text || ''), tone: row.value.tone === 'warning' ? 'warning' : 'info' };
      if (row.key === 'flags' && row.value && typeof row.value === 'object') value.flags = row.value;
      if (row.key === 'pricing' && row.value) {
        try {
          value.pricing = normalizePricing(row.value);
        } catch (err) {
          console.warn('[ops] harga Energy tersimpan tidak valid, pakai bawaan:', err.message);
        }
      }
    }
  } catch (err) {
    console.warn('[ops] gagal membaca pengaturan:', err?.message || err);
  }
  cache = { at: Date.now(), value };
  return value;
}

export async function getPricing(env) {
  return (await readOps(env)).pricing;
}

export function resolveFlags(ops, role) {
  const out = {};
  for (const [name, def] of Object.entries(FLAG_DEFAULTS)) {
    const v = FLAG_VALUES.includes(ops.flags?.[name]) ? ops.flags[name] : def.value;
    out[name] = v === 'all' || (v === 'admin' && role === 'admin');
  }
  return out;
}

export function publicStatus(ops) {
  return {
    aiPaused: ops.aiPause.paused,
    aiPauseMessage: ops.aiPause.paused ? ops.aiPause.message : '',
    announcement: ops.announcement.text ? ops.announcement : null
  };
}

async function writeSetting(admin, key, value, email) {
  const existing = await admin.selectOne('app_settings', [['key', 'eq', key]]);
  const row = { value, updated_at: new Date().toISOString(), updated_by: email };
  const res = existing.data ? await admin.update('app_settings', [['key', 'eq', key]], row) : await admin.insert('app_settings', { key, ...row });
  if (res.error) throw new HttpError(500, `Gagal menyimpan: ${res.error.message}`);
}

export async function handleAdminOps(request, env) {
  await requireAdmin(request, env);
  const { ops: _all, ...ops } = await readOps(env, { fresh: true });
  return {
    ...ops,
    defaultPricing: CREDIT_PRICING,
    flagDefs: Object.entries(FLAG_DEFAULTS).map(([name, def]) => ({ name, label: def.label, value: FLAG_VALUES.includes(ops.flags?.[name]) ? ops.flags[name] : def.value }))
  };
}

async function updateCoreOps(core, env, body, email) {
  const current = await readOps(env, { fresh: true });
  const ara = { aiPause: current.aiPause, announcement: current.announcement, flags: { ...(current.flags || {}) } };
  if (body.aiPause) ara.aiPause = { paused: Boolean(body.aiPause.paused), message: String(body.aiPause.message || '').trim().slice(0, 240) };
  if (body.announcement) ara.announcement = { text: String(body.announcement.text || '').trim().slice(0, 280), tone: body.announcement.tone === 'warning' ? 'warning' : 'info' };
  if (body.flags && typeof body.flags === 'object') {
    for (const [name, value] of Object.entries(body.flags)) if (FLAG_DEFAULTS[name] && FLAG_VALUES.includes(value)) ara.flags[name] = value;
  }
  if (body.aiPause || body.announcement || body.flags) await saveCoreSetting(core, 'ops', { ...(current.ops || {}), ara }, email);
  if (body.pricing) {
    let pricing;
    try {
      pricing = normalizePricing(body.pricing);
    } catch (err) {
      throw new HttpError(400, err.message);
    }
    // Core keeps packs without ids (Sekolah WFA reads the same list).
    await saveCoreSetting(core, 'energy_pricing', { pricePerCredit: pricing.pricePerCredit, packs: pricing.packs.map(({ credits, price }) => ({ credits, price })), custom: { min: pricing.custom.min, max: pricing.custom.max } }, email);
  }
}

export async function handleAdminUpdateOps(request, env, body) {
  const { admin, user } = await requireAdmin(request, env);
  const core = getCore(env);
  if (core) {
    await updateCoreOps(core, env, body, user.email);
    cache = { at: 0, value: null };
    return handleAdminOps(request, env);
  }
  if (body.aiPause) {
    const message = String(body.aiPause.message || '').trim().slice(0, 240);
    await writeSetting(admin, 'ai_pause', { paused: Boolean(body.aiPause.paused), message }, user.email);
  }
  if (body.announcement) {
    const text = String(body.announcement.text || '').trim().slice(0, 280);
    await writeSetting(admin, 'announcement', { text, tone: body.announcement.tone === 'warning' ? 'warning' : 'info' }, user.email);
  }
  if (body.flags && typeof body.flags === 'object') {
    const current = (await readOps(env, { fresh: true })).flags || {};
    const next = { ...current };
    for (const [name, value] of Object.entries(body.flags)) {
      if (FLAG_DEFAULTS[name] && FLAG_VALUES.includes(value)) next[name] = value;
    }
    await writeSetting(admin, 'flags', next, user.email);
  }
  if (body.pricing) {
    let pricing;
    try {
      pricing = normalizePricing(body.pricing);
    } catch (err) {
      throw new HttpError(400, err.message);
    }
    await writeSetting(admin, 'pricing', pricing, user.email);
  }
  cache = { at: 0, value: null };
  return handleAdminOps(request, env);
}

function priceTable(env) {
  try {
    const parsed = JSON.parse(env.GEMINI_PRICES || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function costUsd(env, model, usage) {
  const prices = priceTable(env);
  const p = prices[model] || prices['*'];
  if (!p || !usage) return null;
  const input = Number(p.input);
  const output = Number(p.output);
  if (!Number.isFinite(input) || !Number.isFinite(output)) return null;
  return Number((((usage.input || 0) * input + (usage.output || 0) * output) / 1e6).toFixed(6));
}

export async function logAiUsage(admin, env, { userId, ledgerId, action, model, usage, ok, startedAt }) {
  const row = {
    user_id: userId,
    ledger_id: ledgerId || null,
    action,
    model: model || null,
    input_tokens: usage?.input || 0,
    output_tokens: usage?.output || 0,
    attempts: usage?.attempts || 0,
    cost_usd: costUsd(env, model, usage),
    ok,
    duration_ms: startedAt ? Date.now() - startedAt : null
  };
  const { error } = await admin.insert('ai_usage', row);
  if (error) console.warn('[ops] gagal mencatat pemakaian AI:', error.message);
}

export async function handleAdminAiUsage(request, env) {
  const { admin } = await requireAdmin(request, env);
  const url = new URL(request.url);
  const days = Math.min(90, Math.max(1, Number(url.searchParams.get('days')) || 30));
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const [daily, top] = await Promise.all([admin.rpc('ai_usage_daily', { p_since: since }), admin.rpc('ai_usage_top_users', { p_since: since, p_limit: 20 })]);
  if (daily.error) throw new HttpError(500, `Gagal membaca pemakaian AI: ${daily.error.message}`);
  if (top.error) throw new HttpError(500, `Gagal membaca pemakaian AI: ${top.error.message}`);
  const rate = Number(env.USD_IDR);
  return {
    days,
    usdToIdr: Number.isFinite(rate) && rate > 0 ? rate : null,
    pricesSet: Object.keys(priceTable(env)).length > 0,
    daily: (daily.data || []).map((r) => ({
      day: r.day,
      action: r.action,
      calls: Number(r.calls) || 0,
      inputTokens: Number(r.input_tokens) || 0,
      outputTokens: Number(r.output_tokens) || 0,
      costUsd: r.cost_usd == null ? null : Number(r.cost_usd),
      failed: Number(r.failed) || 0
    })),
    topUsers: (top.data || []).map((r) => ({
      userId: r.user_id,
      email: r.email,
      calls: Number(r.calls) || 0,
      tokens: (Number(r.input_tokens) || 0) + (Number(r.output_tokens) || 0),
      costUsd: r.cost_usd == null ? null : Number(r.cost_usd)
    }))
  };
}

export async function handleConsent(request, env, body) {
  if (body?.accepted !== true) throw new HttpError(400, 'Persetujuan tidak valid.');
  const identity = await verifyUser(request, env);
  const admin = getAdmin(env);
  const user = await ensureAppUser(admin, identity, env);
  const { error } = await admin.update('app_users', [['id', 'eq', user.id]], { terms_accepted_at: new Date().toISOString(), terms_version: TERMS_VERSION });
  if (error) throw new HttpError(500, `Gagal menyimpan persetujuan: ${error.message}`);
  return { accepted: true, version: TERMS_VERSION };
}

export async function handleHealth(env) {
  const started = Date.now();
  let db = 'ok';
  try {
    const { error } = await getAdmin(env).select('app_settings', [], 'key', { limit: 1 });
    if (error) db = 'error';
  } catch {
    db = 'error';
  }
  return { ok: db === 'ok', db, ms: Date.now() - started, time: new Date().toISOString() };
}
