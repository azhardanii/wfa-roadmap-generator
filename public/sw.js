const CACHE = 'ara-shell-v1';
const SHELL = ['/', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];
const MAX_ASSETS = 80;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function trim(cache) {
  const keys = await cache.keys();
  const assets = keys.filter((r) => new URL(r.url).pathname.startsWith('/assets/'));
  for (const r of assets.slice(0, Math.max(0, assets.length - MAX_ASSETS))) await cache.delete(r);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(CACHE).then((c) => c.put('/', res.clone()));
          return res;
        })
        .catch(() => caches.match('/').then((r) => r || Response.error()))
    );
    return;
  }

  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy).then(() => trim(c)));
            }
            return res;
          })
      )
    );
  }
});

function readReminder() {
  return new Promise((resolve) => {
    const open = indexedDB.open('ara_sw', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('kv');
    open.onerror = () => resolve(null);
    open.onsuccess = () => {
      const db = open.result;
      const get = db.transaction('kv', 'readonly').objectStore('kv').get('reminder');
      get.onsuccess = () => resolve(get.result || null);
      get.onerror = () => resolve(null);
    };
  });
}

function localYMD(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

async function reminderMessage() {
  const summary = await readReminder();
  const day = summary?.days?.[localYMD()];
  if (!day) return { title: 'Cek rencanamu hari ini', body: 'Buka Ara dan centang satu langkah kecil hari ini.' };
  if (day.count > 0) {
    const late = day.overdue ? ` ${day.overdue} tugas lain sudah lewat jadwal.` : '';
    return { title: `${day.count} tugas untuk hari ini`, body: `Mulai dari: ${day.first}.${late}` };
  }
  if (day.overdue > 0) return { title: `${day.overdue} tugas lewat jadwal`, body: 'Kerjakan satu yang paling ringan dulu.' };
  return { title: 'Hari ini kosong dari jadwal', body: 'Mau maju selangkah di roadmap-mu? Buka Ara.' };
}

self.addEventListener('push', (event) => {
  event.waitUntil(
    reminderMessage().then(({ title, body }) =>
      self.registration.showNotification(title, { body, icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', tag: 'ara-daily', renotify: false, data: { url: '/' } })
    )
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => new URL(c.url).origin === self.location.origin);
      if (open) return open.focus();
      return self.clients.openWindow(event.notification.data?.url || '/');
    })
  );
});
