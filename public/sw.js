// Offline shell for the installable web app. API calls and member media are never cached.
const VERSION = '__BUILD_ID__';
const CACHE = `smd-${VERSION}`;
const SHELL = ['./', './assets/app.js', './src/css/styles.css', './public/manifest.webmanifest', './public/icons/icon-192.png', './public/offline.html'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  const scope = new URL(self.registration.scope);
  if (request.method !== 'GET' || url.origin !== scope.origin) return;
  const path = url.pathname.slice(scope.pathname.length);
  if (!(path === '' || path === 'index.html' || /^(assets|src|public)\//.test(path))) return;
  const keep = (res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(request, copy)); }
    return res;
  };
  // Hashed chunks never change. Everything else prefers the network so updates arrive.
  if (path.startsWith('assets/chunks/')) {
    e.respondWith(caches.match(request).then((hit) => hit || fetch(request).then(keep)));
    return;
  }
  e.respondWith(fetch(request).then(keep).catch(async () => (await caches.match(request))
    || (request.mode === 'navigate' ? (await caches.match('./')) || caches.match('./public/offline.html') : Response.error())));
});

// Web push: the text is generic on purpose, so a lock screen reveals nothing private.
self.addEventListener('push', (e) => {
  let data = {};
  try { data = e.data?.json() || {}; } catch { /* ignore */ }
  e.waitUntil(self.registration.showNotification('Single Mom & Dad', {
    body: data.body || 'You have a new notification.', icon: './public/icons/icon-192.png', badge: './public/icons/icon-192.png', data: { path: data.path || '/chats' },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const path = /^\/[a-z][\w/-]*$/i.test(e.notification.data?.path || '') ? e.notification.data.path : '/chats';
  const target = `${self.registration.scope}#${path}`;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((list) => (list[0] ? list[0].focus().then((c) => c.navigate?.(target)) : self.clients.openWindow(target))));
});
