// Service worker d'Au taf : app disponible hors ligne + notifications push.
const SHELL = 'autaf-shell-v2';
const STATIC = 'autaf-static-v2';
const PRECACHE = [
  '/',
  '/manifest.webmanifest',
  '/fonts/Robinco.otf',
  '/fonts/Switzer-Regular.otf',
  '/fonts/Switzer-Medium.otf',
  '/fonts/Switzer-Semibold.otf',
  '/fonts/Switzer-Bold.otf',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/badge-96.png',
];

/** Met en cache la page d'accueil et tous les fichiers JS/CSS qu'elle charge. */
async function cacheShell() {
  const res = await fetch('/', { cache: 'no-store', credentials: 'same-origin' });
  if (!res.ok) return;
  const html = await res.clone().text();
  const shell = await caches.open(SHELL);
  await shell.put('/', res);
  const assets = [...new Set(html.match(/\/_next\/static\/[^"'\s)\\]+/g) || [])];
  const stat = await caches.open(STATIC);
  await Promise.all(
    assets.map(async (url) => {
      if (await stat.match(url)) return;
      try {
        const r = await fetch(url);
        if (r.ok) await stat.put(url, r);
      } catch (e) {}
    }),
  );
  // Supprime les fichiers d'anciennes versions.
  const keepSet = new Set(assets.map((u) => new URL(u, self.location.origin).href));
  for (const req of await stat.keys()) if (!keepSet.has(req.url)) await stat.delete(req);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL);
      await Promise.all(PRECACHE.map((u) => shell.add(u).catch(() => {})));
      await cacheShell().catch(() => {});
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = [SHELL, STATIC];
      for (const key of await caches.keys()) if (!keep.includes(key)) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'refresh-shell') event.waitUntil(cacheShell().catch(() => {}));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // L'API est gérée par l'app elle-même (données locales + file d'attente).
  if (url.pathname.startsWith('/api/')) return;

  // Pages : réseau d'abord, version enregistrée si pas de connexion.
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          if (res.ok) {
            const shell = await caches.open(SHELL);
            await shell.put('/', res.clone());
          }
          return res;
        } catch (e) {
          return (await caches.match('/')) || new Response('Hors ligne', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
        }
      })(),
    );
    return;
  }

  // Fichiers versionnés de Next, polices, icônes : cache d'abord.
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/fonts/') || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/splash/')) {
    event.respondWith(
      (async () => {
        const hit = await caches.match(req);
        if (hit) return hit;
        try {
          const res = await fetch(req);
          if (res.ok) {
            const cache = await caches.open(url.pathname.startsWith('/_next/') ? STATIC : SHELL);
            await cache.put(req, res.clone());
          }
          return res;
        } catch (e) {
          return new Response('', { status: 504 });
        }
      })(),
    );
    return;
  }

  // Le reste (manifest, favicon…) : réseau, sinon cache.
  event.respondWith(fetch(req).catch(async () => (await caches.match(req)) || new Response('', { status: 504 })));
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: 'Au taf', body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'Au taf';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      tag: data.tag || 'au-taf',
      renotify: true,
      requireInteraction: Boolean(data.urgent),
      vibrate: data.urgent ? [200, 100, 200, 100, 400] : [120, 60, 120],
      data: { url: data.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) {
          client.navigate(url);
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
