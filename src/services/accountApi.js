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
  global_insight: 'Insight keseluruhan',
  vision_insight: 'Cek realistis vision',
  phase_insight: 'Insight fase',
  refine_step: 'Bantu AI per langkah'
};

export function describeLedger(entry) {
  switch (entry.reason) {
    case 'welcome':
      return 'Bonus akun baru';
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
    default:
      return 'Penyesuaian';
  }
}

export function formatDateTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
