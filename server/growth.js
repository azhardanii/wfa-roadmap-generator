import { HttpError } from './account.js';
import { currentUser, requireAdmin } from './users.js';
import { CREDITS } from './plans.js';
import { mirrorGrantToCore } from './core.js';

export async function onboardingClaimed(admin, userId) {
  const { data } = await admin.select('credit_ledger', [['user_id', 'eq', userId], ['reason', 'eq', 'onboarding']], 'id', { limit: 1 });
  return Boolean(data && data.length);
}

export async function affiliateBrief(admin, userId) {
  const { data } = await admin.selectOne('affiliates', [['user_id', 'eq', userId]]);
  return data ? { status: data.status, code: data.code } : null;
}

export async function handleClaimOnboarding(request, env) {
  const { admin, user } = await currentUser(request, env);
  const { data, error } = await admin.rpc('claim_onboarding_bonus', { p_user: user.id, p_amount: CREDITS.onboardingBonus });
  if (error) throw new HttpError(500, `Gagal memberi bonus: ${error.message}`);
  const row = data || {};
  if (row.status === 'ok') {
    const coreBalance = await mirrorGrantToCore(env, user, Number(row.energy) || 0, 'onboarding', `onboarding:ara:${user.id}`);
    return { status: 'ok', energy: row.energy, balance: coreBalance ?? row.balance };
  }
  if (row.status === 'already') return { status: 'already' };
  if (row.status === 'incomplete') return { status: 'incomplete', progress: row.progress || {} };
  throw new HttpError(400, 'Bonus belum bisa diberikan.');
}

export async function handleAdminStats(request, env) {
  const { admin } = await requireAdmin(request, env);
  const days = Math.floor(Number(new URL(request.url).searchParams.get('days')) || 30);
  const { data, error } = await admin.rpc('admin_daily_stats', { p_days: days });
  if (error) throw new HttpError(500, `Gagal menghitung statistik: ${error.message}`);
  return data || {};
}
