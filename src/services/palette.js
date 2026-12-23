// Color themes shared by the WFA ecosystem (same ids and colors as Sekolah WFA and KANA).
// The choice lives on the account in WFA Core and in the wfa_palette cookie, which every
// *.sekolahwfa.com app can read, so a theme picked in one app shows up in the others.
import { apiRequest } from './apiRequest';

export const PALETTES = [
  { id: 'wfa', name: 'Teal WFA', swatch: ['#E0F7F4', '#2AB3B0', '#26D7C4', '#147167'] },
  { id: 'pastel', name: 'Pastel', swatch: ['#F9E2E7', '#FBE7D6', '#FAF0CF', '#E3EEE0', '#E3EEF6', '#37352F'] },
  { id: 'lime', name: 'Limau', swatch: ['#E4EBC5', '#56691A', '#FFFFFF', '#F3F2EC'] },
  { id: 'pink', name: 'Merah muda', swatch: ['#F6D5DF', '#B03060', '#FFFFFF', '#F6F0EE'] },
  { id: 'yellow', name: 'Kuning madu', swatch: ['#F6E3B4', '#8A5A00', '#FFFFFF', '#F7F5EF'] },
  { id: 'sorbet', name: 'Sorbet', swatch: ['#F6BBCB', '#FFCDB8', '#F7DE7A', '#B5C98E', '#C4CDF1', '#B5246C'] },
  { id: 'citrus', name: 'Jeruk segar', swatch: ['#F8B8B8', '#FFA67E', '#E9E77F', '#D0E8F9', '#9B1349'] },
  { id: 'bubblegum', name: 'Permen karet', swatch: ['#FFDBDB', '#FDC3D1', '#FDA8BF', '#FB8CAC', '#C4245A'] },
  { id: 'berry', name: 'Beri', swatch: ['#F8C9C9', '#F7A26B', '#D3D255', '#8E1B4F'] }
];

const COOKIE = 'wfa_palette';
const SHARED_DOMAIN = 'sekolahwfa.com';

export const isPalette = (id) => PALETTES.some((p) => p.id === id);

function cookieDomain() {
  const host = window.location.hostname;
  return host === SHARED_DOMAIN || host.endsWith(`.${SHARED_DOMAIN}`) ? `; domain=.${SHARED_DOMAIN}` : '';
}

export function readPaletteCookie() {
  const match = document.cookie.match(/(?:^|;\s*)wfa_palette=([a-z]+)/);
  return match && isPalette(match[1]) ? match[1] : null;
}

/** Shows the theme now and remembers it in the shared cookie. */
export function applyPalette(id) {
  if (!isPalette(id)) return;
  document.documentElement.dataset.palette = id;
  const secure = window.location.protocol === 'https:' ? '; secure' : '';
  document.cookie = `${COOKIE}=${id}; path=/; max-age=31536000; samesite=lax${cookieDomain()}${secure}`;
}

/** Before the account loads: use the theme another app already chose. */
export function applyStoredPalette() {
  const id = readPaletteCookie();
  if (id) document.documentElement.dataset.palette = id;
}

export const savePalette = (palette) => apiRequest('/api/me/palette', { method: 'PUT', body: { palette } });
export const saveSharedProfile = (profile) => apiRequest('/api/me/profile', { method: 'PATCH', body: profile });
