/* =============================================================================
 * 择日 APP · Service Worker
 * 缓存核心静态资源，离线可用；数据文件与引擎采用「运行时缓存」。
 * 引擎全部 src 模块与数据文件逐个 add，失败也不阻塞安装。
 * ========================================================================== */

const CACHE = 'zerri-v5';

const CORE = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './icons/icon.svg',
];

// 数据与引擎：存在则缓存，不存在也不影响安装
const OPTIONAL = [
  './src/index.js',
  './src/astro.js',
  './src/calendar.js',
  './src/shensha.js',
  './src/engine.js',
  './src/hunyin.js',
  './data/affairs.json',
  './data/shensha-defs.json',
  './data/rule-packs/xieji.json',
  './data/rule-packs/通行黄历.json',
  './data/rule-packs/陈子性藏书.json',
  // 典籍补强批次的引擎与数据（2026-12）：加入预缓存，手机端升级后离线也可用新功能
  './src/ziwei-astrology.js', './src/liuyao-yingqi.js', './src/liuren-quyong.js',
  './src/qimen-zhirun.js', './src/qimen-jieqi.js', './src/tiaohou-classic.js',
  './src/taiyi-classic.js', './src/taiyi-he.js', './src/taiyi-zhuke.js',
  './src/taiyi-suan.js', './src/taiyi-geju.js', './src/taiyi-mishu.js',
  './src/taiyi-mishu-data.js', './src/taiyi-sigeshu.js',
  './src/plain-reading.js', './src/term-explainer.js',
  './data/kangxi-strokes.json', './data/liuyao-tables.json',
  './data/ziwei-tables.json', './data/taiyi-tables.json',
  './data/qimen-tables.json', './data/naming-tables.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const url of CORE) {
      try { await cache.add(new Request(url, { cache: 'reload' })); }
      catch (e) { console.warn('[SW] 核心资源缓存失败：', url, e); }
    }
    for (const url of OPTIONAL) {
      try { await cache.add(new Request(url, { cache: 'reload' })); }
      catch (e) { /* 可选资源尚未生成，忽略 */ }
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 不处理外部请求

  // 页面导航：网络优先，失败回退缓存的首页
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        const cache = await caches.open(CACHE);
        cache.put('./index.html', res.clone()).catch(() => {});
        return res;
      } catch (e) {
        const cache = await caches.open(CACHE);
        return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
      }
    })());
    return;
  }

  // 静态资源与数据：网络优先，后台写缓存；离线时回退缓存
  // （避免旧缓存版本导致「加载中…」卡死：文件更新后必须优先拿最新版）
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const network = fetch(req).then((res) => {
      if (res && (res.ok || res.type === 'opaque')) {
        cache.put(req, res.clone()).catch(() => {});
      }
      return res;
    }).catch(() => null);

    const res = await network;
    if (res) return res;
    const cached = await cache.match(req);
    if (cached) return cached;
    return new Response('', { status: 503, statusText: '离线且无缓存' });
  })());
});
