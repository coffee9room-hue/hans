/* 준영이 오락실 서비스 워커 — 항상 네트워크 우선(늘 최신), 오프라인일 때만 캐시로 보여 줌 */
const CACHE = 'junyoung-arcade-v9';
const PRECACHE = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './games.json',
  './manifest.webmanifest',
  './assets/thumb_chicken.webp',
  './assets/thumb_chicken.png',
  './assets/thumb_muscle_chicken.webp',
  './assets/thumb_paper_defense.webp',
  './assets/thumb_whale_jump.webp',
  './assets/thumb_allstars_battle.webp',
  './assets/thumb_paper_rocket_v32.webp',
  './assets/thumb_turbo_yellow.webp',
  './assets/thumb_cyber_arena.webp',
  './assets/thumb_card_match_40.webp',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-maskable-512.png',
  './assets/apple-touch-icon.png',
  './assets/favicon-32.png'
];
const SCOPE_PATH = new URL('./', self.location.href).pathname;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf(SCOPE_PATH) !== 0) return; // 이 포털 폴더 안의 요청만 다룸

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: true }).then((hit) => {
          if (hit) return hit;
          if (req.mode === 'navigate') return caches.match('./index.html');
          return undefined;
        })
      )
  );
});
