// Offline shell for the study app. Precaches the build (sw-manifest.json written by vite.config.js),
// serves same-origin GETs stale-while-revalidate, never touches /api/*. Cache name carries the build hash.
const scope = self.registration.scope; // .../app/
const PREFIX = 'rehlti-shell-';
const PYODIDE_CACHE = 'rehlti-pyodide-__PYODIDE_VERSION__'; // placeholder replaced at build (vite.config.js); self-hosted Pyodide, cache-first
let versionPromise;
const loadManifest = () => (versionPromise ||= fetch(new URL('sw-manifest.json', scope), { cache: 'no-store' }).then(r => r.json()).catch(() => ({ version: 'dev', assets: [] })));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const { version, assets } = await loadManifest();
    const cache = await caches.open(PREFIX + version);
    const urls = [scope, ...assets.map(a => new URL(a, scope).href), new URL('../study-days-data.js', scope).href];
    await Promise.all(urls.map(u => cache.add(new Request(u, { cache: 'reload' })).catch(() => {}))); // best effort: misses fill in on first fetch
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const { version } = await loadManifest();
    for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== PREFIX + version) // rehlti-pyodide-* caches are never deleted here
       await caches.delete(k);
    await self.clients.claim();
  })());
});

const isApi = url => /(^|\/)api\//.test(url.pathname);

self.addEventListener('fetch', event => {
  const req = event.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || isApi(url) || req.headers.has('range')) return; // network only
  if (url.pathname.includes('/pyodide/')) { // big, immutable per package version: cache-first, filled on first use
    event.respondWith((async () => {
      const cache = await caches.open(PYODIDE_CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') await cache.put(req, res.clone());
      return res;
    })());
    return;
  }
  event.respondWith((async () => {
    const { version } = await loadManifest();
    const cache = await caches.open(PREFIX + version);
    // Page loads are keyed to the scope root so /app/, /app/index.html and /app/?x all share one entry.
    const key = req.mode === 'navigate' ? scope : req;
    const hit = await cache.match(key, { ignoreSearch: req.mode === 'navigate' });
    const refresh = fetch(req).then(res => {
      const size = +res.headers.get('content-length') || 0;
      if (res.ok && res.type === 'basic' && size < 25_000_000) cache.put(key, res.clone());
      return res;
    });
    if (hit) { event.waitUntil(refresh.catch(() => {})); return hit; }
    try { return await refresh; } catch (e) { if (req.mode === 'navigate') { const shell = await cache.match(scope); if (shell) return shell; } throw e; }
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const mine = all.find(c => c.url.startsWith(scope));
    if (mine) await mine.focus(); else await self.clients.openWindow(scope);
  })());
});
