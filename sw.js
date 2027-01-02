/* =============================================================================
 * 择日 APP · Service Worker
 * 缓存全部核心/引擎/数据静态资源，手机端离线可用；网络优先，后台写缓存。
 * 安装时全量预缓存采用分批并发，单个失败不阻塞安装。
 * ========================================================================== */

const CACHE = 'zerri-v49';

const CORE = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './icons/icon.svg',
];

// 全部 src 模块与 data 数据表（自动生成，覆盖 100% 运行文件）
const OPTIONAL = [
  './src/annual-customs.js', './src/annual-overview.js',
  './src/api.js', './src/applicability.js',
  './src/astro.js', './src/auditor.js',
  './src/backup.js', './src/bifa-match.js',
  './src/bulong-sanhe.js', './src/bulong.js',
  './src/calendar-heatmap.js', './src/calendar.js',
  './src/canonical.js', './src/cases.js',
  './src/chunniu.js', './src/classics.js',
  './src/compass-sensor-math.js', './src/compass.js',
  './src/da-yun-liunian.js', './src/dahui.js',
  './src/dashboard.js', './src/date-screener.js',
  './src/decision-advisor.js', './src/document.js',
  './src/done-remedy.js', './src/dream.js',
  './src/duanyu.js', './src/engine.js',
  './src/ephemeris.js', './src/execution-guide.js',
  './src/explanation.js', './src/exporter.js',
  './src/fangwei.js', './src/fenjin.js',
  './src/general-taboo.js', './src/gua-shen.js',
  './src/guiren.js', './src/hongfan.js',
  './src/hour-table.js', './src/huangli.js',
  './src/hunyin-schools.js', './src/hunyin-timing.js',
  './src/hunyin.js', './src/ics.js',
  './src/index.js', './src/jinkoujue.js',
  './src/ke-archive.js', './src/kege.js',
  './src/kesi-diagnosis.js', './src/knowledge.js',
  './src/liuren-jingduan.js', './src/liuren-quyong.js',
  './src/liuren.js', './src/liuyao-enhance.js',
  './src/liuyao-fushen-detail.js', './src/liuyao-fushen.js',
  './src/liuyao-jin-tui.js', './src/liuyao-yingqi.js',
  './src/liuyao-yongshen-relations.js', './src/liuyao.js',
  './src/longshui.js', './src/lunar-convert.js',
  './src/marry-date-match.js', './src/master.js',
  './src/meihua-yao.js', './src/meihua-yingqi.js',
  './src/meihua.js', './src/minggua.js',
  './src/multi-affair.js', './src/multichart.js',
  './src/najia-sanhe.js', './src/naming.js',
  './src/packio.js', './src/plain-reading.js',
  './src/plain-terms.js', './src/plugins.js',
  './src/qili-atlas.js', './src/qimen-direction.js',
  './src/qimen-jieqi.js', './src/qimen-methods.js',
  './src/qimen-shigan.js', './src/qimen-wubuyu.js',
  './src/qimen-zhirun.js', './src/qimen.js',
  './src/qizheng-app.js', './src/qizheng.js',
  './src/recommend.js', './src/report.js',
  './src/ri-biao.js', './src/rishen-table.js',
  './src/risk-audit.js', './src/scenario-forecast.js',
  './src/score-enhance.js', './src/shensha-detail.js',
  './src/shensha-month.js', './src/shensha-lookup.js', './src/shensha-xiong.js', './src/fenjin-guxu.js', './src/taiyi-suiji.js', './src/taiyi-ji.js', './src/taiyi-men.js', './src/taiyi-yangjiu.js', './src/taiyi-zhushi.js', './src/taiyi-yueji.js', './src/nian-yun.js', './src/taiyi-shiji.js', './src/taiyi-tianmu.js', './src/taiyi-zhusuan.js',
  './src/shensha.js', './src/shichen-jiuxing.js',
  './src/shichen.js', './src/suishen.js',
  './src/sunrise.js', './src/taiyang.js',
  './src/taiyi-classic.js', './src/taiyi-geju.js',
  './src/taiyi-he.js', './src/taiyi-mishu-data.js',
  './src/taiyi-mishu.js', './src/taiyi-sigeshu.js',
  './src/taiyi-suan.js', './src/taiyi-zhuke.js',
  './src/taiyi.js', './src/term-explainer.js',
  './src/three-needles.js', './src/tianke.js',
  './src/tiaohou-classic.js', './src/tiaohou.js',
  './src/wangxiang.js', './src/wedding-schedule.js',
  './src/wuhuang.js', './src/xiaoliuren.js',
  './src/xiuzao.js', './src/xuankong.js',
  './src/yancuo.js', './src/yanjian.js',
  './src/yiji.js', './src/yingqi-precision.js',
  './src/yingqi.js', './src/you-nian.js',
  './src/youshen.js', './src/yuejiang.js',
  './src/zaofu-gods.js', './src/zaoming.js',
  './src/zaozang.js', './src/zhisha.js',
  './src/zhouyi-yaoci.js', './src/ziwei-astrology.js',
  './src/ziwei-patterns.js', './src/ziwei.js',
  './data/affairs.json', './data/bifa-100.json',
  './data/canonical-stance.json', './data/cases.json',
  './data/classics-corpus.json', './data/classics-full.json',
  './data/dahui-tables.json', './data/document-templates.json',
  './data/dream-tables.json', './data/duanyu-tables.json',
  './data/execution-guide.json', './data/fangwei-tables.json',
  './data/fenjin-tables.json', './data/gua-shen-table.json',
  './data/guiren-tables.json', './data/hour-table.json',
  './data/huangdao-yiji.json', './data/huangli-tables.json',
  './data/jianshu-gujue.json', './data/jianshu-yiji.json',
  './data/jiuxing-tables.json', './data/kangxi-strokes.json',
  './data/kb-index.json', './data/kege-tables.json',
  './data/liuren-jingduan-tables.json', './data/liuren-tables.json',
  './data/liuyao-tables.json', './data/longshui-tables.json',
  './data/meihua-tables.json', './data/minggua-tables.json',
  './data/naming-tables.json', './data/qili-atlas.json',
  './data/qimen-shigan.json', './data/fenjin-tables.json', './data/qimen-tables.json',
  './data/qizheng-siyu.json', './data/ri-biao.json',
  './data/rishen-tables.json', './data/rule-packs/xieji.json',
  './data/rule-packs/协纪用事.json', './data/rule-packs/通行黄历.json',
  './data/rule-packs/陈子性藏书.json', './data/shensha-defs.json',
  './data/shensha-dimensions.json', './data/shichen-yiji.json',
  './data/taiyang-tables.json', './data/taiyi-tables.json',
  './data/three-needles-tables.json', './data/tianke-tables.json',
  './data/xiaoliuren-tables.json', './data/xiu-yiji.json',
  './data/xiuzao-tables.json', './data/xuankong-tables.json',
  './data/yanjian-tables.json', './data/yuejiang.json',
  './data/zaofu-gods-raw.json', './data/zhisha-tables.json',
  './data/zhouyi-yaoci.json', './data/ziwei-tables.json', './data/ziwei-brightness.json', './data/ziwei-aux-brightness.json', './data/taiyi-shiji-72.json', './data/taiyi-shiji-yang72.json', './data/classics-sources.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const url of CORE) {
      try { await cache.add(new Request(url, { cache: 'reload' })); }
      catch (e) { console.warn('[SW] 核心资源缓存失败：', url, e); }
    }
    // 分批并发，兼顾速度与弱网稳定性
    const BATCH = 24;
    for (let i = 0; i < OPTIONAL.length; i += BATCH) {
      await Promise.allSettled(OPTIONAL.slice(i, i + BATCH).map(
        (url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
      ));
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
  if (url.origin !== self.location.origin) return;

  // 页面导航：网络优先，失败回退缓存首页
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

  // 静态资源与数据：网络优先，后台写缓存；离线回退缓存
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // no-store 绕过浏览器 HTTP 缓存，保证发布后立刻拿到最新版；离线时仍回退 SW 缓存
    const network = fetch(req, { cache: 'no-store' }).then((res) => {
      if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()).catch(() => {});
      return res;
    }).catch(() => null);
    const res = await network;
    if (res) return res;
    const cached = await cache.match(req);
    if (cached) return cached;
    return new Response('', { status: 503, statusText: '离线且无缓存' });
  })());
});
