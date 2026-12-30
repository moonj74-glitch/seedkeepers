// Seedkeepers service worker. Scoped to this game's folder; caches only its own files.
// Updates wait until the page asks (after the player accepts and progress is saved).
const VERSION = '0.1.16-garden-de741cb6c2eb';
const FILES = [
  "./",
  "icons/icon-180.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon.svg",
  "index.html",
  "js/core/engine.js",
  "js/core/model.js",
  "js/core/rng.js",
  "js/core/state.js",
  "js/edition.js",
  "js/runtime/import-job.js",
  "js/runtime/session.js",
  "js/save/canonical.js",
  "js/save/import-worker.js",
  "js/save/keep.js",
  "js/save/pin.js",
  "js/save/savecode.js",
  "js/save/schema.js",
  "js/save/security-policy.js",
  "js/save/seedcode.js",
  "js/save/sha256.js",
  "js/save/storage.js",
  "js/save/validate.js",
  "js/ui/app.js",
  "js/ui/art.js",
  "js/ui/audio.js",
  "js/ui/dom.js",
  "js/ui/story.js",
  "js/ui/text.js",
  "js/ui/views.js",
  "manifest.webmanifest",
  "styles.css"
];
const SCOPE = self.registration.scope;
const CACHE = `seedkeepers-${VERSION}-${SCOPE}`;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(new URL(f, SCOPE), { cache: 'reload' })))));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('seedkeepers-') && key.endsWith(SCOPE) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  const m = event.data || {};
  if (m.type === 'skipWaiting') self.skipWaiting();
  if (m.type === 'status' && event.ports[0]) {
    event.waitUntil((async () => {
      const cache = await caches.open(CACHE);
      let complete = true;
      for (const f of FILES) if (!(await cache.match(new URL(f, SCOPE)))) { complete = false; break; }
      event.ports[0].postMessage({ complete, version: VERSION });
    })());
  }
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(SCOPE)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const url = new URL(req.url);
    url.search = '';
    const hit = await cache.match(url);
    if (hit) return hit;
    if (req.mode === 'navigate') {
      const index = await cache.match(new URL('index.html', SCOPE));
      if (index) return index;
    }
    return fetch(req);
  })());
});
