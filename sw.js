/**
 * Service Worker leve — Turma da Beba Quebra-Cabeça (PWA instalável + offline)
 */
const CACHE_NAME = "beba-puzzle-v5";
const APP_SHELL = [
  "./",
  "./index.html",
  "./css/style.css",
  "./js/puzzles-data.js",
  "./js/sound.js",
  "./js/jigsaw.js",
  "./js/app.js",
  "./manifest.webmanifest",
  "./assets/icon.svg",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/fonts/LilitaOne-Regular.ttf",
  "./assets/fonts/Fredoka.ttf",
  "./assets/fonts/Nunito.ttf",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Imagens WebP, PNG, fontes TTF e áudios MP3: cache-first para máxima leveza e modo offline
  const isMedia = /\.(webp|png|svg|mp3|ttf)$/i.test(url.pathname);
  if (isMedia) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        });
      })
    );
    return;
  }

  // HTML / CSS / JS: network-first com fallback offline no cache
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((c) => c || caches.match("./index.html")))
  );
});
