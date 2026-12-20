const CACHE_NAME = 'ekartu-kb-pwa-v7';
const CACHE_PREFIX = 'ekartu-kb-pwa-';

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/icon.svg'
];

const EXTERNAL_CDN_ASSETS = [
  'https://cdn.tailwindcss.com',
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'
];

async function cacheAppShell(cache, assets) {
  try {
    await cache.addAll(assets);
  } catch (_) {
    await Promise.allSettled(assets.map(async (asset) => {
      const response = await fetch(asset, { cache: 'reload' });
      if (response && response.ok) {
        await cache.put(asset, response);
      }
    }));
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cacheAppShell(cache, APP_SHELL_ASSETS);

    await Promise.allSettled(EXTERNAL_CDN_ASSETS.map(async (url) => {
      const response = await fetch(url, { mode: 'no-cors', cache: 'reload' });
      if (response && (response.ok || response.type === 'opaque')) {
        await cache.put(url, response);
      }
    }));

    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put('./index.html', response.clone());
        }
        return response;
      } catch (_) {
        return (await caches.match('./index.html')) || Response.error();
      }
    })());
    return;
  }

  const cachePromise = caches.open(CACHE_NAME);
  const refreshPromise = cachePromise.then((cache) => fetch(request).then(async (response) => {
    if (response && (response.ok || response.type === 'opaque')) {
      await cache.put(request, response.clone());
    }
    return response;
  }).catch(() => null));

  event.waitUntil(refreshPromise.then(() => undefined));
  event.respondWith(cachePromise.then(async (cache) => {
    const cached = await cache.match(request);
    return cached || (await refreshPromise) || Response.error();
  }));
});