/* Axiom Math PWA Service Worker — 100% Offline Core + Bulletproof KaTeX & mathjs Caching */
const CACHE_NAME = 'axiom-math-pwa-v3';

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './pwa-styles.css',
  './pwa-math.js',
  './pwa-app.js',
  './pwa-icon.svg',
  './pwa-icon-192.png',
  './pwa-icon-512.png'
];

const KATEX_BASE = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist';
const CDN_ASSETS = [
  'https://cdn.jsdelivr.net/npm/mathjs@13.2.0/lib/browser/math.min.js',
  `${KATEX_BASE}/katex.min.css`,
  `${KATEX_BASE}/katex.min.js`,
  // All KaTeX WOFF2 web fonts so equations & math symbols never break offline
  `${KATEX_BASE}/fonts/KaTeX_AMS-Regular.woff2`,
  `${KATEX_BASE}/fonts/KaTeX_Caligraphic-Bold.woff2`,
  `${KATEX_BASE}/fonts/KaTeX_Caligraphic-Regular.woff2`,
  `${KATEX_BASE}/fonts/KaTeX_Fraktur-Bold.woff2`,
  `${KATEX_BASE}/fonts/KaTeX_Fraktur-Regular.woff2`,
  `${KATEX_BASE}/fonts/KaTeX_Main-Bold.woff2`,
  `${KATEX_BASE}/fonts/KaTeX_Main-BoldItalic.woff2`,
  `${KATEX_BASE}/fonts/KaTeX_Main-Italic.woff2`,
  `${KATEX_BASE}/fonts/KaTeX_Main-Regular.woff2`,
  `${KATEX_BASE}/fonts/KaTeX_Math-BoldItalic.woff2`,
  `${KATEX_BASE}/fonts/KaTeX_Math-Italic.woff2`,
  `${KATEX_BASE}/fonts/KaTeX_SansSerif-Bold.woff2`,
  `${KATEX_BASE}/fonts/KaTeX_SansSerif-Italic.woff2`,
  `${KATEX_BASE}/fonts/KaTeX_SansSerif-Regular.woff2`,
  `${KATEX_BASE}/fonts/KaTeX_Script-Regular.woff2`,
  `${KATEX_BASE}/fonts/KaTeX_Size1-Regular.woff2`,
  `${KATEX_BASE}/fonts/KaTeX_Size2-Regular.woff2`,
  `${KATEX_BASE}/fonts/KaTeX_Size3-Regular.woff2`,
  `${KATEX_BASE}/fonts/KaTeX_Size4-Regular.woff2`,
  `${KATEX_BASE}/fonts/KaTeX_Typewriter-Regular.woff2`
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // Cache critical local shell first so install never fails
      await cache.addAll(APP_SHELL_ASSETS);
      // Pre-cache mathjs, KaTeX, and all KaTeX fonts in parallel (resilient per-file)
      await Promise.allSettled(
        CDN_ASSETS.map(async (url) => {
          try {
            const req = new Request(url, { mode: 'cors' });
            const res = await fetch(req);
            if (res && (res.ok || res.type === 'opaque')) {
              await cache.put(url, res);
            }
          } catch (_) {
            // Will be cached dynamically on next online visit
          }
        })
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never cache Gemini API calls — always hit live network
  if (url.hostname.includes('generativelanguage.googleapis.com')) {
    return;
  }

  // Navigation requests: Network-first with instant cached index.html fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', clone));
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Static assets, KaTeX, mathjs, and web fonts: Cache-first + background cache fill
  event.respondWith(
    caches.match(request, { ignoreSearch: false }).then((cached) => {
      if (cached) {
        return cached;
      }
      return fetch(request)
        .then((response) => {
          if (response && (response.ok || response.type === 'opaque')) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => {
          if (request.destination === 'document') {
            return caches.match('./index.html');
          }
          return new Response('', { status: 503, statusText: 'Offline' });
        });
    })
  );
});
