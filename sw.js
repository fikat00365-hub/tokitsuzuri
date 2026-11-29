// 時綴りの鞄 v0.1 — オフラインでも開けるようにする仕組み（Service Worker）
//
// 決まり（仕様書 7章-6）
// - キャッシュするのは、画面のコード（下の SHELL）だけ
// - 記録（日誌・日記・挿絵）は扱わない。記録は IndexedDB にあり、ここを通らない
// - 外へは何も送らない。このリポジトリのパスの外のリクエストには関わらない
//
// 画面のコードを更新したときは、VERSION を上げる（古いキャッシュが消え、新しいコードに入れ替わる）

const VERSION = '0.1.4';
const CACHE = `tokitsuzuri-shell-${VERSION}`;
const SHELL = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './md.js',
  './zip.js',
  './sample-data.js',
  './manifest.webmanifest',
  './icons/emblem.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './fonts/ZenMaruGothic-Regular.woff2',
  './fonts/ZenMaruGothic-Bold.woff2',
];

const SCOPE = new URL('./', self.location).href;
const SHELL_URLS = new Set(SHELL.map((p) => new URL(p, SCOPE).href));
const INDEX_URL = new URL('./index.html', SCOPE).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL.map((p) => new Request(new URL(p, SCOPE).href, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('tokitsuzuri-shell-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  url.hash = '';
  url.search = '';
  if (!url.href.startsWith(SCOPE)) return; // 範囲の外は触らない

  if (req.mode === 'navigate') {
    // 画面を開くときは、キャッシュした index.html を返す（機内モードでも開ける）
    event.respondWith(caches.match(INDEX_URL).then((hit) => hit || fetch(req)));
    return;
  }
  if (SHELL_URLS.has(url.href)) {
    event.respondWith(caches.match(url.href).then((hit) => hit || fetch(req)));
  }
  // それ以外（画面のコード以外）は扱わない
});
