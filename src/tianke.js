/**
 * tianke.js — 六十甲子天克地冲忌日表引擎（纯函数 ESM，无 DOM / 无副作用）
 *
 * 据《协纪辨方书》卷三十三·利用一·天克地冲表：命主/亡命的生年干支与
 * 日课干支构成「天干相克、地支相冲」时忌用（如甲子命忌庚午日）。
 * 表由 data/tianke-tables.json 提供，前端 fetch 后通过 loadData(data) 注入；
 * 所有函数均可显式传入 data（便于测试与多表替换）。
 *
 * 【口径】本模块严格以原文表为准，不自行推演天干五行相克：
 * 原文表甲子命所列忌日为「戊午」而非示例中的「庚午」
 * （甲木克戊土、子午冲，亦合天克地冲之例），故 check('甲子','庚午')
 * 按原文表判为不忌。调用方若需按示例口径，请显式传入自定义表。
 * 各书有异、原文待考，属民俗文化层，不作现实决策依据。
 */

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';

/** 自带 JDN（民用日）算法，与 astro.js / calendar.js 同口径，免运行期依赖 */
function jdn(y, m, d) {
  y = Number(y); m = Number(m); d = Number(d);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d) || m < 1 || m > 12 || d < 1 || d > 31) {
    throw new TypeError('jdn: 无效公历日期 ' + [y, m, d].join('-'));
  }
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}

const mod = (n, base) => ((n % base) + base) % base;
const ANCHOR = jdn(2000, 1, 7); // 2000-01-07 甲子日（学界常用校验锚点）

/** 模块默认持有的数据（由 loadData 注入） */
let DEFAULT_DATA = null;

/** 注入/替换数据表；返回所注入的数据，便于链式调用 */
export function loadData(data) {
  if (!data || typeof data !== 'object') throw new TypeError('loadData: 需传入 tianke-tables.json 解析后的对象');
  if (!data.tiankeDiChong || typeof data.tiankeDiChong !== 'object') {
    throw new TypeError('loadData: 数据需含 tiankeDiChong 对象');
  }
  DEFAULT_DATA = data;
  return DEFAULT_DATA;
}

/** 取得本次调用使用的数据：显式 data > 已注入 > 抛错提示 */
function useData(data) {
  const t = data || DEFAULT_DATA;
  if (!t || !t.tiankeDiChong || typeof t.tiankeDiChong !== 'object') {
    throw new Error('尚未加载天克地冲数据，请先调用 loadData(data) 或显式传入 data');
  }
  return t;
}

/** 公历日 → 日干支字符串（JDN 锚点 2000-01-07 甲子，十干/十二支分别循环，含壬癸） */
export function dayGanZhi(y, m, d) {
  const delta = jdn(y, m, d) - ANCHOR;
  return GAN[mod(delta, 10)] + ZHI[mod(delta, 12)];
}

/** 干支串规范化：接受「甲子」等两字串，非法返回 null */
function normalizeGanzhi(s) {
  if (typeof s !== 'string') return null;
  const v = s.trim();
  return v.length === 2 && GAN.includes(v[0]) && ZHI.includes(v[1]) ? v : null;
}

/** 该命主/亡命干支的忌用日干支字符串；表中未收录返回 null */
export function tabooDayOf(lifeGanzhi, data) {
  const t = useData(data);
  const gz = normalizeGanzhi(lifeGanzhi);
  if (!gz) throw new TypeError('tabooDayOf: 命主干支格式应为如「甲子」的两字串');
  const taboo = t.tiankeDiChong[gz];
  return typeof taboo === 'string' && taboo ? taboo : null;
}

/**
 * 单命主 × 单日课判定。
 * 返回 {isHit, lifeGanzhi, tabooDay, verdict:'忌'|'平', note, source}
 */
export function check(lifeGanzhi, dayGanzhiStr, data) {
  const t = useData(data);
  const gz = normalizeGanzhi(lifeGanzhi);
  const day = normalizeGanzhi(dayGanzhiStr);
  if (!gz) throw new TypeError('check: 命主干支格式应为如「甲子」的两字串');
  if (!day) throw new TypeError('check: 日课干支格式应为如「庚午」的两字串');
  const taboo = tabooDayOf(gz, t);
  const isHit = taboo != null && day === taboo;
  const source = t._source || '《协纪辨方书》卷三十三·利用一·天克地冲表';
  const note = isHit
    ? `${gz}命忌${taboo}日；日课${day}正犯天克地冲，传统忌用。${t._note || boundaryNote()}`
    : (taboo != null
        ? `${gz}命天克地冲忌日为${taboo}；日课${day}未犯此忌。${t._note || boundaryNote()}`
        : `原表未收录${gz}命的天克地冲忌日，无法判定。${t._note || boundaryNote()}`);
  return { isHit, lifeGanzhi: gz, tabooDay: taboo, verdict: isHit ? '忌' : '平', note, source };
}

/**
 * 多命主（如合婚双方 / 亡命 + 祭主）逐一查同一日课。
 * 返回 {hits:[{life,taboo,source}], verdict:'忌'|'平', summary, note}
 */
export function evaluate(lifeGanZhiList, dayGanzhiStr, data) {
  const t = useData(data);
  const day = normalizeGanzhi(dayGanzhiStr);
  if (!day) throw new TypeError('evaluate: 日课干支格式应为如「庚午」的两字串');
  if (!Array.isArray(lifeGanZhiList)) throw new TypeError('evaluate: 命主干支应为数组');
  const hits = [];
  const details = [];
  for (const life of lifeGanZhiList) {
    const r = check(life, day, t);
    details.push(r);
    if (r.isHit) hits.push({ life: r.lifeGanzhi, taboo: r.tabooDay, source: r.source });
  }
  const verdict = hits.length ? '忌' : '平';
  const source = t._source || '《协纪辨方书》卷三十三·利用一·天克地冲表';
  const summary = hits.length
    ? `日课${day}犯${hits.map((h) => `${h.life}命忌${h.taboo}`).join('；')}，天克地冲，传统忌用。`
    : `日课${day}未犯所查${details.length}位命主的天克地冲忌日。`;
  return {
    hits,
    verdict,
    summary,
    note: t._note || boundaryNote(),
    source
  };
}

/** 边界说明：各书有异、原文待考、民俗文化层 */
export function boundaryNote() {
  return '六十甲子天克地冲忌日表照录《协纪辨方书》卷三十三·利用一原文，命主/亡命生年干支与日课干支天干相克且地支相冲时传统忌用；各书有异、原文待考，属民俗文化层，仅供文化研究与娱乐，不构成现实决策依据。';
}

export const Tianke = {
  loadData, dayGanZhi, tabooDayOf, check, evaluate, boundaryNote
};
export default Tianke;
