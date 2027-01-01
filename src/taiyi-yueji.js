/**
 * taiyi-yueji.js — 太乙岁计/月计（统宗宝鉴系：《太乙统宗宝鉴》卷一 +《古今图书集成·艺术典》第688卷《太乙局》实算例）
 *
 * 【依据】
 *  - 《太乙统宗宝鉴》卷一（CADAL 电子本 cialloshushu.com/library/CADAL02055529，2026-12-31 抓取）：
 *    「求太乙积年术：置演上元甲子距大元大德七年癸卯，岁积一千零一十五万五千二百一十九年」（≈天皇上元甲子系）；
 *    「求月计入太乙纪元局法：置天正十一月气应积月加所求月为实积月，以周纪法三百六十去之，不尽为周纪余，
 *      以纪法六十约之……又置周纪余以元法七十二约之而一，所得为元数，不满为入元以来月数，命起一局即得所在」；
 *    「求四计入太乙所在宫次术：以太乙小周法二十四去之，不尽以太乙行宫率三约之……命起一宫顺行八宫不入中五」。
 *  - 《古今图书集成·艺术典》第688卷《太乙局》（维基文库，2026-12-31 抓取）天启四年（1624）实算两例：
 *    岁计：积 10,155,541 年，周法 360 余 301，七十二元法除四次剩 13 → 第五壬子元十三局，
 *      宫法「乾离艮震各留三算剩一算」→ 太乙入兑宫（阳遁十三局，理天）；
 *    月计：正月丙寅，月积 (岁积−1)×12 = 121,866,480 算，周法除尽无余，另加十一月十二月正月三数 →
 *      丙寅月太乙入第一甲子元三局，乾一宫（阳遁三局）。
 *  - 运转堂词条（yzt61.cn，2026-12-31）：「积数除以七十二取余数为局数；年计月计日计都取阳遁，
 *      只有时计按冬至/夏至分阴阳遁」——与集成「阳遁三局」标注一致。
 * 【体系说明】本系与《太乙金镜式经》三约体系并列（金镜：360→72→24→三约，章岁章月求积月；
 *   宝鉴：实积月→360→纪60→元72→局，历法气应积月；局→宫公式同「三年徙一宫」）。两家月计并存不裁决。
 * 【验证】集成两例逐字复现 ✓✓。
 * 【边界】计神/文昌/始击的月计定位（集成例计神坎宫）与金镜式经「算外」口径存在歧异，待考不落地；
 *   月序按农历（正月=1…十一月=11、十二月=12），闰月随前月（原文无闰月细则，标注）。
 *   术数文化层，不构成现实决策依据。
 */

export const TZ_BASE = { baseYear: 1624, jinian: 10155541 }; // 天皇上元甲子（集成/宝鉴系）
import { dayGanzhiIndex } from './calendar.js';
const YUAN_NAMES = ['甲子', '丙子', '戊子', '庚子', '壬子'];   // 第一~第五元
const GONG_GUA = { 1: '乾', 2: '离', 3: '艮', 4: '震', 6: '兑', 7: '坤', 8: '坎', 9: '巽' };
const OUTER = [1, 2, 3, 4, 6, 7, 8, 9];
const GANZHI60 = (() => {
  const G = ['甲','乙','丙','丁','戊','己','庚','辛','壬','癸'];
  const Z = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
  return Array.from({ length: 60 }, (_, i) => G[i % 10] + Z[i % 12]);
})();

/** 农历月 → 自天正十一月（子月）起的月序：11月→1、12月→2、正月→3……十月→12 */
export function yueXuOf(month) {
  const m = Math.round(Number(month));
  if (!(m >= 1 && m <= 12)) return null;
  return m >= 11 ? m - 10 : m + 2;
}

/**
 * 统宗宝鉴系岁计/月计：year=公历年，month=农历月（1-12，缺省为岁计）。
 * 岁计：实积 = 岁积；月计：实积月 = (岁积−1)×12 + 月序。
 * 周纪余 mod 360 → 元数 floor(÷72)（算外第一元）→ 局 = 入元余 +1（命起一局）。
 * 宫：阳遁，局1-3→一宫、4-6→二宫……（三年/三月徙一宫，不游中五）。
 */
export function tongZongOf(year, month, opts = {}) {
  const bY = Number.isFinite(Number(opts.baseYear)) ? Number(opts.baseYear) : TZ_BASE.baseYear;
  const bJ = Number.isFinite(Number(opts.jinian)) ? Number(opts.jinian) : TZ_BASE.jinian;
  const y = Number(year);
  const K = bJ + (y - bY);
  if (!Number.isFinite(K) || K < 1) return { known: false, note: '需有效年份。' };
  const isYue = month != null;
  let shiJi, lei, mx = null;
  if (isYue) {
    mx = yueXuOf(month);
    if (!mx) return { known: false, note: '农历月须为 1-12。' };
    shiJi = (K - 1) * 12 + mx;             // 实积月
    lei = '月计';
  } else {
    shiJi = K;                              // 岁计实积年
    lei = '岁计';
  }
  const r360 = shiJi % 360;
  const jiShu = Math.floor(r360 / 60);      // 纪数（算外第一纪）
  const ruJi = r360 % 60;
  const yuanIdx = Math.floor(r360 / 72);    // 0-4 → 第一~第五元
  const ruYuan = r360 % 72;                 // 入元以来月（年）数
  const ju = ruYuan === 0 ? 72 : ruYuan;    // 局数（余数即局：余13→十三局；余0→七十二局）
  const gongIdx = Math.floor((ju - 1) / 3) % 8;
  const gong = OUTER[gongIdx];
  const yuanName = YUAN_NAMES[yuanIdx] || `第${yuanIdx + 1}元`;
  const dun = '阳遁';
  const steps = [
    { label: '演纪积年（天皇上元甲子）', expr: `${bJ} + (${y} − ${bY})`, value: K },
    ...(isYue ? [{ label: '实积月', expr: `(岁积−1)×12 + 月序${mx}`, value: `${(K - 1) * 12} + ${mx} = ${shiJi}` }] : []),
    { label: '周纪法三百六十', expr: `${shiJi} ÷ 360`, value: `余${r360}` },
    { label: '纪法六十', expr: `${r360} ÷ 60`, value: `纪数${jiShu}（第${jiShu + 1}纪）；入纪${ruJi}` },
    { label: '元法七十二', expr: `${r360} ÷ 72`, value: `第${yuanIdx + 1}元（${yuanName}元）；余${ruYuan}` },
    { label: '命起一局', expr: `余${ruYuan} 即局数`, value: `${dun}第${ju}局` },
    { label: '太乙行宫（三月徙一宫）', expr: `局${ju} → 每3局一宫`, value: `${GONG_GUA[gong]}${gong}宫` }
  ];
  return {
    known: true, lei, year: y, month: isYue ? Number(month) : null,
    jinian: K, shiJi, r360, jiShu, ruJi, yuanIdx, yuanName, ruYuan, ju, dun, gong, gua: GONG_GUA[gong],
    summary: `${lei}：积${K}${isYue ? `（实积月${shiJi}）` : ''}，去360余${r360} ⇒ 第${yuanIdx + 1}${yuanName}元第${ju}局（${dun}），太乙在${GONG_GUA[gong]}${gong}宫`,
    steps,
    source: '《太乙统宗宝鉴》卷一「求月计入太乙纪元局法」（CADAL 电子本）+《古今图书集成·艺术典》第688卷《太乙局》天启四年（1624）岁计/月计实算例（维基文库）',
    boundary: '本系与《太乙金镜式经》三约体系并列不裁决；月计恒取阳遁（运转堂口径与集成标注一致）；闰月细则原文未详随前月；计神/文昌月计定位存在算外语义歧异待考；术数文化层，不构成现实决策依据。'
  };
}

/* ============ 日计（统宗宝鉴系）：「求日计入太乙纪元局法：置气朔积日加所求日为实，所求同月计」 ============ */

// 日计截法历元锚：《集成》688卷实算例——天启三年（1623）十一月初八甲子日，实积日 438,301
//（魏太武始光元年起1200年历推：14842月×日平法29.5306=438,293算，闰十月三十丙辰（余53算外），加初八日8算）
// 锚日公历（1623年12月甲子日）由 calendar.dayGanzhiIndex 自动定位，不硬编码历表。

/** 实积日 → 局与宫（集成例：438301 → mod360=181 → 37局 → mod24=13 → 兑六宫） */
export function riJiFromJiri(shiJiRi) {
  const j = Math.floor(Number(shiJiRi));
  if (!Number.isFinite(j) || j < 1) return { known: false, note: '实积日须为正整数。' };
  const r360 = j % 360;
  const yuanIdx = Math.floor(r360 / 72);        // 0-4 → 第一~第五元
  const ruYuan = r360 % 72;
  const ju = ruYuan === 0 ? 72 : ruYuan;
  const gongStep = ju % 24;                      // 宫法二十四（0 视作 24）
  const s = gongStep === 0 ? 24 : gongStep;
  const gong = OUTER[Math.floor((s - 1) / 3) % 8];
  const riGanZhi = GANZHI60[mod(j - 1, 60)];     // 日辰（算外：余1=甲子）
  return { known: true, shiJiRi: j, r360, yuanIdx, yuanName: YUAN_NAMES[yuanIdx], ruYuan, ju,
    gongStep: s, gong, gua: GONG_GUA[gong], riGanZhi, dun: '阳遁' };
}

/** 日计：公历日期 → 实积日（锚日差分）→ 局与宫 */
export function riJiOf(year, month, day, opts = {}) {
  const y = Number(year), m = Number(month), d = Number(day);
  if (![y, m, d].every(Number.isFinite)) return { known: false, note: '需有效公历日期。' };
  // 锚：1623年12月的甲子日（天启三年十一月初八，实积日 438,301）
  let anchorJDN = null, anchorDate = null;
  for (let dd = 1; dd <= 31; dd++) {
    const g = dayGanzhiIndex(1623, 12, dd);
    if (g.gi === 0 && g.zi === 0) { anchorDate = { y: 1623, m: 12, d: dd }; break; }
  }
  if (!anchorDate) return { known: false, note: '锚日推算失败。' };
  const JDN = (yy, mm, dd2) => Math.floor((Date.UTC(yy, mm - 1, dd2) / 86400000)) + 2440588;
  const anchor = JDN(anchorDate.y, anchorDate.m, anchorDate.d);
  const cur = JDN(y, m, d);
  const shiJiRi = 438301 + (cur - anchor);
  const r = riJiFromJiri(shiJiRi);
  if (!r.known) return r;
  return { ...r, year: y, month: m, day: d, anchorDate,
    summary: `日计：实积日${r.shiJiRi}（${r.riGanZhi}日），去360余${r.r360} ⇒ 第${r.yuanIdx + 1}${r.yuanName}元第${r.ju}局（阳遁），太乙在${r.gua}${r.gong}宫`,
    steps: [
      { label: '截法历元锚', value: `天启三年十一月初八甲子日（${anchorDate.y}-${anchorDate.m}-${anchorDate.d}），实积日438,301（《集成》688卷实算例）` },
      { label: '实积日', expr: `438301 + (所求日 − 锚日)`, value: String(r.shiJiRi) },
      { label: '日辰', expr: `(${r.shiJiRi} − 1) mod 60`, value: r.riGanZhi },
      { label: '大小周法三百六十', expr: `${r.shiJiRi} ÷ 360`, value: `余${r.r360}` },
      { label: '局法七十二', expr: `${r.r360} ÷ 72`, value: `第${r.yuanIdx + 1}${r.yuanName}元；第${r.ju}局` },
      { label: '宫法二十四', expr: `${r.ju} mod 24 = ${r.gongStep}`, value: `${GONG_GUA[r.gong]}${r.gong}宫` }
    ],
    source: '《古今图书集成·艺术典》第688卷《太乙局》日计实算例（天启三年十一月初八甲子日：余181、第三戊子元三十七局、宫法剩十三兑六宫）+《太乙统宗宝鉴》卷一「求日计入太乙纪元局法」',
    boundary: '截法历元按《集成》实算例锚定（原文「魏太武始光元年起1200年」历推），锚日公历由干支自动定位，跨历法换算或有一日之差；术数文化层，不构成现实决策依据。'
  };
}

function mod(a, b) { return ((a % b) + b) % b; }

export const TaiyiYueji = { tongZongOf, yueXuOf, riJiOf, riJiFromJiri, TZ_BASE, YUAN_NAMES };
export default TaiyiYueji;
