/* MyEnglish Service Worker（离线优先 PWA）
 * 构建时由 vite.config.ts 注入版本号与预缓存清单（两个占位符）。
 * 规则：
 *  - 只缓存应用静态资源；用户句子数据只在 IndexedDB，绝不放入 Cache；
 *  - 缓存版本化：myenglish-app-<VERSION>；
 *  - install 只做预缓存；activate 保留「上一代」缓存、删除更旧版本；
 *  - fetch：导航 → 当前版本缓存的 index.html；静态资源 → 缓存 → 网络（写回）。
 */
const VERSION = __ME_SW_VERSION__;
const CACHE_PREFIX = 'myenglish-app-';
const CACHE = CACHE_PREFIX + VERSION;
const META_KEY = '__me_meta__';
const PRECACHE = __ME_SW_PRECACHE__;

function readMeta(cacheName) {
  return caches
    .open(cacheName)
    .then((cache) => cache.match(META_KEY))
    .then((res) => (res ? res.json() : null))
    .then((data) => (data && typeof data.createdAt === 'number' ? data.createdAt : 0))
    .catch(() => 0);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const failures = [];
      await Promise.all(
        PRECACHE.map(async (url) => {
          try {
            const res = await fetch(new Request(url, { cache: 'reload' }));
            if (!res || !res.ok) throw new Error('HTTP ' + (res ? res.status : '0'));
            await cache.put(url, res);
          } catch (err) {
            failures.push(url + '（' + (err && err.message ? err.message : String(err)) + '）');
          }
        }),
      );
      if (failures.length > 0) {
        try {
          await caches.delete(CACHE);
        } catch (e) {
          /* ignore */
        }
        throw new Error(
          '[MyEnglish-SW ' + VERSION + '] 预缓存失败 ' + failures.length + '/' + PRECACHE.length + '：' + failures.join('；'),
        );
      }
      await cache.put(
        META_KEY,
        new Response(JSON.stringify({ version: VERSION, createdAt: Date.now() }), {
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      const appCaches = keys.filter((k) => k.indexOf(CACHE_PREFIX) === 0 && k !== CACHE);
      let previous = null;
      let previousAt = -1;
      for (const name of appCaches) {
        const at = await readMeta(name);
        if (at > previousAt) {
          previousAt = at;
          previous = name;
        }
      }
      const toDelete = appCaches.filter((k) => k !== previous);
      await Promise.all(toDelete.map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

async function matchAppAsset(req) {
  const current = await caches.open(CACHE);
  const hit = await current.match(req);
  if (hit) return hit;
  const others = (await caches.keys()).filter((k) => k.indexOf(CACHE_PREFIX) === 0 && k !== CACHE);
  for (const name of others) {
    const old = await caches.open(name);
    const res = await old.match(req);
    if (res) return res;
  }
  return undefined;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const cached = await cache.match('./index.html');
        if (cached) return cached;
        try {
          return await fetch(req);
        } catch (err) {
          return new Response('当前离线，且应用壳尚未缓存。请在有网络时成功打开一次后再离线使用。', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        }
      })(),
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cached = await matchAppAsset(req);
      if (cached) return cached;
      try {
        const res = await fetch(req);
        if (res && res.status === 200) {
          const cache = await caches.open(CACHE);
          cache.put(req, res.clone());
        }
        return res;
      } catch (err) {
        return new Response('', { status: 504, statusText: 'offline' });
      }
    })(),
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') self.skipWaiting();
  if (data.type === 'GET_VERSION' && event.source) {
    event.source.postMessage({ type: 'VERSION', version: VERSION });
  }
});
