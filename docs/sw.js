const CACHE_NAME = 'escala-pwa-v33';
const APP_ROOT = new URL('./', self.location.href);
const INDEX_URL = new URL('index.html', APP_ROOT).href;
const ASSETS = [
  '',
  'index.html',
  'styles.css',
  'manifest.json',
  'icon-192.svg',
  'icon-512.svg',
  'js/main.js',
  'js/api-client.js',
  'js/ui.js',
  'js/strings.js',
  'js/domain.js',
  'js/repository.js',
  'js/auth.js',
  'js/personnel.js',
  'js/personnel-pdf.js',
  'vendor/pdfjs/pdf.mjs',
  'vendor/pdfjs/pdf.worker.mjs',
  'prompt-ia.txt',
  'assets/fonts/BarlowSemiCondensed-Bold.ttf',
]
  .map(path => new URL(path, APP_ROOT).href);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(ASSETS);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith('escala-pwa-') && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  const url = new URL(request.url);
  if (url.pathname.startsWith(new URL('api/', APP_ROOT).pathname)) return;

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok) {
        const cache = await caches.open(CACHE_NAME);
        try { await cache.put(request, response.clone()); }
        catch (error) { console.error('Não foi possível guardar um recurso no cache offline.', error); }
      }
      return response;
    } catch (error) {
      if (request.mode === 'navigate') {
        const offlinePage = await caches.match(INDEX_URL);
        if (offlinePage) return offlinePage;
      }
      throw error;
    }
  })());
});
