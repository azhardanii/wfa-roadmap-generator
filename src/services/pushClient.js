import { apiRequest } from './apiRequest';
import { loadRuntimeConfig } from './runtimeConfig';

function keyBytes(base64url) {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

export function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export async function pushSupport() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || typeof Notification === 'undefined') {
    return isIos() && !isStandalone() ? 'needs_install' : 'unsupported';
  }
  const cfg = await loadRuntimeConfig();
  if (!cfg?.vapidPublicKey) return 'server_off';
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return 'no_worker';
  if (Notification.permission === 'denied') return 'blocked';
  return 'ok';
}

export async function currentSubscription() {
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

export async function reminderStatus() {
  const [server, sub] = await Promise.all([apiRequest('/api/push'), currentSubscription().catch(() => null)]);
  const mine = sub ? server.subscriptions.find((s) => s.endpoint === sub.endpoint) : null;
  return { active: Boolean(mine), hour: mine?.hour ?? 7, devices: server.subscriptions.length };
}

export async function enableReminder(hour) {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Izin notifikasi tidak diberikan. Aktifkan dari pengaturan browser kalau berubah pikiran.');
  const cfg = await loadRuntimeConfig();
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(cfg.vapidPublicKey) }));
  await apiRequest('/api/push', { method: 'POST', body: { subscription: sub.toJSON(), hour } });
}

export async function disableReminder() {
  const sub = await currentSubscription();
  if (!sub) return;
  await apiRequest('/api/push', { method: 'DELETE', body: { endpoint: sub.endpoint } });
  await sub.unsubscribe().catch(() => {});
}
