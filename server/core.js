// WFA Core: the shared account of the Sekolah WFA ecosystem (Energy wallet, welcome
// bonus, admins, color theme, profile). It lives in the sekolahwfa.com Supabase project
// and is reached through its SQL functions (see sekolah-wfa/prisma/core.sql).
//
// Core mode is on when CORE_SUPABASE_URL and CORE_SUPABASE_SECRET_KEY are set.
// Without them ARA keeps using its own credit tables, as before.
// Uses a secret key: server only, never import from src/.
import { createRestClient } from './supabaseRest.js';
import { HttpError } from './account.js';

export const CORE_APP = 'ara';

export const PALETTES = ['wfa', 'sorbet', 'citrus', 'bubblegum', 'berry', 'pastel', 'lime', 'pink', 'yellow'];

const clients = new Map();

/** The Core client, or null when Core mode is off. */
export function getCore(env) {
  const url = (env?.CORE_SUPABASE_URL || '').trim();
  const key = (env?.CORE_SUPABASE_SECRET_KEY || '').trim();
  if (!url || !key) return null;
  const cacheKey = `${url}|${key}`;
  if (!clients.has(cacheKey)) clients.set(cacheKey, createRestClient(url, key));
  return clients.get(cacheKey);
}

async function call(core, fn, args) {
  const { data, error } = await core.rpc(fn, args);
  if (error) throw new HttpError(502, `WFA Core tidak bisa dihubungi (${fn}): ${error.message}`);
  return data;
}

/**
 * Finds or creates the Core account for this email. A brand-new email (never seen by
 * Sekolah WFA, ARA or KANA) gets the welcome bonus once, inside Core.
 * Returns { user_id, email, name, image, niche, bio, balance, palette, is_admin, profile, is_new }.
 */
export function ensureCoreAccount(core, email, name) {
  return call(core, 'core_ensure_user', { p_email: email, p_name: name || null, p_app: CORE_APP });
}

/** Spends Energy for one AI action at the Core price. `ref` must be unique per request. */
export async function spendCoreEnergy(core, email, action, ref) {
  const result = await call(core, 'core_spend_energy', { p_email: email, p_app: CORE_APP, p_action: action, p_ref: ref });
  return result || { ok: false, error: 'tanpa_jawaban' };
}

export async function refundCoreEnergy(core, ref) {
  try {
    await call(core, 'core_refund_energy', { p_ref: ref });
  } catch (err) {
    // The AI already failed; a lost refund is logged so an admin can fix it by hand.
    console.error('[core] refund gagal untuk', ref, err?.message);
  }
}

/**
 * Adds Energy in Core (purchase, voucher, bonus). With a ref it happens once,
 * so a retried webhook or a double click never pays twice.
 */
export async function grantCoreEnergy(core, email, amount, reason, ref) {
  const result = await call(core, 'core_grant_energy', { p_email: email, p_app: CORE_APP, p_amount: amount, p_reason: reason, p_ref: ref || null });
  if (!result?.ok) throw new HttpError(500, `Energy gagal ditambahkan di WFA Core: ${result?.error || 'tanpa jawaban'}`);
  return result.balance;
}

/** Admin correction (+/-) in Core. Only emails in core_admins may do this. */
export async function adjustCoreEnergy(core, email, delta, adminEmail, note) {
  const result = await call(core, 'core_adjust_energy', { p_email: email, p_app: CORE_APP, p_delta: delta, p_admin_email: adminEmail, p_note: note || null });
  if (!result?.ok) throw new HttpError(404, 'Akun ini belum ada di WFA Core.');
  return result.balance;
}

export async function setCorePalette(core, email, palette) {
  if (!PALETTES.includes(palette)) throw new HttpError(400, 'Tema warna tidak dikenal.');
  await call(core, 'core_set_palette', { p_email: email, p_palette: palette });
}

/** Updates the shared profile. Pass undefined to leave a field unchanged. */
export function updateCoreProfile(core, email, { displayName, niche, bio }) {
  return call(core, 'core_update_profile', {
    p_email: email,
    p_display_name: displayName === undefined ? null : displayName,
    p_niche: niche === undefined ? null : niche,
    p_bio: bio === undefined ? null : bio
  });
}

/** Shared settings and the price list (energy_rules, energy_pricing, prices, admins). */
export function readCoreConfig(core) {
  return call(core, 'core_config', {});
}

/** Plain-language message for a refused Core spend. */
export function spendRefusal(result, cost) {
  if (result?.error === 'batas_harian') {
    return { status: 402, code: 'daily_limit', message: `Batas ${result.limit} aksi AI per hari sudah tercapai. Coba lagi besok.` };
  }
  if (result?.error === 'energy_kurang') {
    return { status: 402, code: 'no_credits', message: `Energy tidak cukup: butuh ${result.cost ?? cost}, sisa ${result.balance ?? 0}. Isi ulang Energy untuk lanjut.` };
  }
  if (result?.error === 'aksi_tidak_dikenal') {
    return { status: 400, code: 'unknown_action', message: 'Aksi AI ini belum punya harga di WFA Core.' };
  }
  return { status: 500, code: 'core_error', message: 'Energy tidak bisa dicek sekarang. Coba lagi sebentar lagi.' };
}

const APP_NAMES = { sekolah: 'Sekolah WFA', ara: 'ARA', kana: 'KANA', fina: 'FINA', admin: 'Admin' };

/**
 * Energy history from Core, shaped like ARA's own ledger entries so the
 * existing history screens keep working. `app` says where it happened.
 */
export async function readCoreLedger(core, email, limit = 100) {
  const rows = (await call(core, 'core_ledger', { p_email: email, p_limit: limit })) || [];
  return rows.map((row) => {
    const [kind, ...rest] = String(row.reason || '').split(':');
    const detail = rest.join(':');
    const reason = kind === 'spend' ? 'ai' : kind === 'bonus' ? (detail === 'daftar' ? 'welcome' : 'bonus') : kind;
    return {
      id: row.id,
      delta: row.delta,
      reason,
      action: kind === 'spend' ? detail : kind === 'refund' ? detail.replace(/^spend:/, '') : null,
      note: kind === 'admin' ? rest.slice(1).join(':') || null : null,
      balanceAfter: row.balance_after,
      createdAt: row.created_at,
      app: row.app,
      appName: APP_NAMES[row.app] || row.app
    };
  });
}

/**
 * After ARA's own table recorded a grant (voucher, onboarding bonus, commission
 * swapped to Energy), adds the same amount to the WFA Core wallet.
 * Returns the Core balance, or null when Core mode is off.
 */
export async function mirrorGrantToCore(env, user, amount, reason, ref) {
  const core = getCore(env);
  if (!core || !(amount > 0)) return null;
  await ensureCoreAccount(core, user.email, user.full_name);
  return grantCoreEnergy(core, user.email, amount, reason, ref);
}

/**
 * Calls a Core function for admin work. A refusal written in the SQL
 * (raise exception, code P0001) reaches the admin as a plain 400 message;
 * anything else means Core could not be reached.
 */
export async function callCore(core, fn, args) {
  const { data, error } = await core.rpc(fn, args);
  if (error) {
    if (error.code === 'P0001') throw new HttpError(400, error.message);
    throw new HttpError(502, `WFA Core tidak bisa dihubungi (${fn}): ${error.message}`);
  }
  return data;
}

/** Every account in the ecosystem with its Core balance (the same number the navbar shows). */
export async function listCoreUsers(core) {
  return (await callCore(core, 'core_admin_users', { p_limit: 5000 })) || [];
}

/** One Core account by its Core id, or a 404. */
export async function findCoreUser(core, id) {
  const row = (await listCoreUsers(core)).find((u) => u.id === id);
  if (!row) throw new HttpError(404, 'Pengguna tidak ditemukan.');
  return row;
}

/** Saves a shared setting (energy_rules, energy_pricing or ops). Only Core admins may. */
export function saveCoreSetting(core, key, value, adminEmail) {
  return callCore(core, 'core_set_setting', { p_key: key, p_value: value, p_admin_email: adminEmail });
}
