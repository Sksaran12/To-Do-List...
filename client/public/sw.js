/* Service worker: caches the app shell and hashed assets, and gives offline
   fallbacks for read-only API requests. Never caches mutations. */

// Bump on every deploy that changes cached assets or API behavior so old
// app-shell/API caches on phones are purged during the activate event.
const VERSION = 'v3';
const SHELL = `${VERSION}-shell`;
const STATIC = `${VERSION}-static`;
const API = `${VERSION}-api`;
const MAX_ENTRIES = 40;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.addAll(['/', '/index.html', '/manifest.webmanifest', '/icon.svg']))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= max) return;
  await Promise.all(keys.slice(0, keys.length - max).map((key) => cache.delete(key)));
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;

  const response = await fetch(request);
  if (response.ok) {
    cache.put(request, response.clone());
    trim(cacheName, MAX_ENTRIES);
  }
  return response;
}

async function networkFirst(request, cacheName, timeoutMs = 3000, fallback = null) {
  const cache = await caches.open(cacheName);
  try {
    const response = await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), timeoutMs)),
    ]);
    if (response.ok) {
      cache.put(request, response.clone());
      trim(cacheName, MAX_ENTRIES);
    }
    return response;
  } catch {
    const hit = (await cache.match(request)) || (fallback ? await cache.match(fallback) : null);
    if (hit) return hit;
    throw new Error('offline');
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith('/api/')) {
    event.respondWith(networkFirst(request, API, 2500));
  } else if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, SHELL, 2500, '/index.html'));
  } else {
    event.respondWith(cacheFirst(request, STATIC));
  }
});
