// Страница и модель: сначала сеть, при сбое — сохранённое. Портреты: сначала сохранённые.
const C = 'bs-picks-v3';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== C).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.startsWith('/player/')) return;
  const img = u.hostname === 'cdn.brawlify.com' || /\/maps\/\d+\.png$/.test(u.pathname), own = u.origin === location.origin, model = u.hostname === 'raw.githubusercontent.com';
  if (!img && !own && !model) return;
  const put = (r) => { if (r.ok || r.type === 'opaque') { const c = r.clone(); caches.open(C).then((k) => k.put(e.request, c)); } return r; };
  e.respondWith(img ? caches.match(e.request).then((h) => h || fetch(e.request).then(put)) : fetch(e.request).then(put).catch(() => caches.match(e.request).then((h) => h || Response.error())));
});
