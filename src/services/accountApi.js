import { apiRequest } from './apiRequest';

export const getMyLedger = () => apiRequest('/api/me/ledger');
export const saveAiContext = (aiContext) => apiRequest('/api/me', { method: 'PATCH', body: { aiContext } });
export const deleteMyAccount = (confirm) => apiRequest('/api/me', { method: 'DELETE', body: { confirm } });

export const adminListUsers = () => apiRequest('/api/admin/users');
export const adminAddUser = (email, role) => apiRequest('/api/admin/users', { method: 'POST', body: { email, role } });
export const adminUpdateUser = (id, patch) => apiRequest(`/api/admin/users/${id}`, { method: 'PATCH', body: patch });
export const adminUserLedger = (id) => apiRequest(`/api/admin/users/${id}/ledger`);
export const adminDeleteUser = (id) => apiRequest(`/api/admin/users/${id}`, { method: 'DELETE' });

export const OPEN_PAGE_EVENT = 'ara:open-page';
export const openPage = (page) => window.dispatchEvent(new CustomEvent(OPEN_PAGE_EVENT, { detail: page }));

const ACTION_LABELS = {
  roadmap: 'Membuat roadmap',
  vision_roadmaps_insight: 'Evaluasi roadmap vision',
  reschedule: 'Susun ulang jadwal',
  global_insight: 'Insight keseluruhan',
  vision_insight: 'Cek realistis vision',
  phase_insight: 'Insight fase',
  habit_insight: 'Insight habit',
  refine_step: 'Bantu AI per langkah',
  // Energy is shared with the other apps of the ecosystem (WFA Core).
  idea: 'Ide konten (KANA)',
  script: 'Naskah konten (KANA)',
  evaluate: 'Evaluasi konten (KANA)'
};

export function describeLedger(entry) {
  switch (entry.reason) {
    case 'welcome':
      return 'Bonus akun baru';
    case 'bonus':
      return entry.appName ? `Bonus dari ${entry.appName}` : 'Bonus Energy';
    case 'monthly_free':
      return 'Isi ulang gratis bulanan';
    case 'purchase':
      return 'Isi ulang Energy';
    case 'ai':
      return ACTION_LABELS[entry.action] || 'Bantuan AI';
    case 'refund':
      return `Dikembalikan: ${ACTION_LABELS[entry.action] || 'bantuan AI gagal'}`;
    case 'admin':
      return entry.delta > 0 ? 'Tambahan dari admin' : 'Penyesuaian dari admin';
    case 'onboarding':
      return 'Bonus menyelesaikan panduan awal';
    case 'voucher':
      return entry.code ? `Voucher ${entry.code}` : 'Voucher Energy';
    case 'commission':
      return 'Komisi afiliasi ditukar jadi Energy';
    default:
      return 'Penyesuaian';
  }
}

export function formatDateTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export const claimVoucher = (code) => apiRequest('/api/vouchers/claim', { method: 'POST', body: { code } });

export const getMyAffiliate = () => apiRequest('/api/affiliate');
export const applyAffiliate = (form) => apiRequest('/api/affiliate', { method: 'POST', body: form });
export const saveAffiliatePayout = (payout) => apiRequest('/api/affiliate/payout', { method: 'PUT', body: payout });
export const requestWithdrawal = (amount, kind = 'cash') => apiRequest('/api/affiliate/withdrawals', { method: 'POST', body: { amount, kind } });

export const claimOnboardingBonus = () => apiRequest('/api/me/onboarding-bonus', { method: 'POST' });
export const adminStats = (days = 30) => apiRequest(`/api/admin/stats?days=${days}`);

export const adminListAffiliates = () => apiRequest('/api/admin/affiliates');
export const adminSaveAffiliateSettings = (settings) => apiRequest('/api/admin/affiliates/settings', { method: 'PUT', body: settings });
export const adminUpdateAffiliate = (userId, patch) => apiRequest(`/api/admin/affiliates/${userId}`, { method: 'PATCH', body: patch });
export const adminAffiliateReferrals = (userId) => apiRequest(`/api/admin/affiliates/${userId}/referrals`);
export const adminProcessWithdrawal = (id, patch) => apiRequest(`/api/admin/withdrawals/${id}`, { method: 'PATCH', body: patch });

export const adminListVouchers = () => apiRequest('/api/admin/vouchers');
export const adminCreateVoucher = (voucher) => apiRequest('/api/admin/vouchers', { method: 'POST', body: voucher });
export const adminSetVoucherActive = (id, active) => apiRequest(`/api/admin/vouchers/${id}`, { method: 'PATCH', body: { active } });
export const adminDeleteVoucher = (id) => apiRequest(`/api/admin/vouchers/${id}`, { method: 'DELETE' });
export const adminVoucherClaims = (id) => apiRequest(`/api/admin/vouchers/${id}/claims`);

const REF_KEY = 'ara_ref_code';
const REF_RE = /^[A-Za-z0-9]{4,20}$/;

export function captureReferralFromUrl() {
  try {
    const url = new URL(window.location.href);
    const code = url.searchParams.get('aff');
    if (!code) return;
    if (REF_RE.test(code)) localStorage.setItem(REF_KEY, code.toUpperCase());
    url.searchParams.delete('aff');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  } catch {
    return;
  }
}

export async function submitStoredReferral() {
  let code = null;
  try {
    code = localStorage.getItem(REF_KEY);
  } catch {
    return;
  }
  if (!code) return;
  try {
    await apiRequest('/api/me/referral', { method: 'POST', body: { code } });
    localStorage.removeItem(REF_KEY);
  } catch (err) {
    if (err?.status && err.status < 500) localStorage.removeItem(REF_KEY);
  }
}

export const affiliateLink = (code) => `${window.location.origin}/?aff=${encodeURIComponent(code)}`;

export const formatNumber = (n) => Math.round(Number(n) || 0).toLocaleString('id-ID');
export const formatRupiah = (n) => `Rp${Math.round(Number(n) || 0).toLocaleString('id-ID')}`;

export const formatRate = (n) => `${Number(n).toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`;

export function formatDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

export const acceptTerms = () => apiRequest('/api/me/consent', { method: 'POST', body: { accepted: true } });
export const adminOps = () => apiRequest('/api/admin/ops');
export const adminUpdateOps = (patch) => apiRequest('/api/admin/ops', { method: 'PUT', body: patch });
export const adminAiUsage = (days = 30) => apiRequest(`/api/admin/ai-usage?days=${days}`);
