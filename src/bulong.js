/**
 * bulong.js — 补龙·扶山·相主（造葬择日心法三维损益）
 * 造葬择日以「补龙为本、扶山为用、相主为验」；三者兼顾为全吉，冲克为大忌。
 * 本模块按坐山/日课干支的五行生克做理气层损益评估，属民俗文化层。
 */

import { GAN, ZHI } from './calendar.js';
import { WUXING, ZHI_WUXING, SHENG, KE } from './hunyin.js';
import { sanheBulong as sanheBulongEngine } from './bulong-sanhe.js';

const ZHI_ORDER = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const LIUHE = { '子': '丑', '丑': '子', '寅': '亥', '亥': '寅', '卯': '戌', '戌': '卯', '辰': '酉', '酉': '辰', '巳': '申', '申': '巳', '午': '未', '未': '午' };
const CHONG = { '子': '午', '午': '子', '丑': '未', '未': '丑', '寅': '申', '申': '寅', '卯': '酉', '酉': '卯', '辰': '戌', '戌': '辰', '巳': '亥', '亥': '巳' };
const SANHE = [['申', '子', '辰'], ['亥', '卯', '未'], ['寅', '午', '戌'], ['巳', '酉', '丑']];
const GANHE = { '甲': '己', '己': '甲', '乙': '庚', '庚': '乙', '丙': '辛', '辛': '丙', '丁': '壬', '壬': '丁', '戊': '癸', '癸': '戊' };
const SEASON_WANG = { '春': '木', '夏': '火', '秋': '金', '冬': '水' };
// 月支（寅卯辰春、巳午未夏、申酉戌秋、亥子丑冬）
function seasonOfMonth(monthZhi) {
  if (['寅', '卯', '辰'].includes(monthZhi)) return '春';
  if (['巳', '午', '未'].includes(monthZhi)) return '夏';
  if (['申', '酉', '戌'].includes(monthZhi)) return '秋';
  return '冬';
}
/** 山/五行在季节的旺衰：当令旺、我生相、生我休、我克囚、克我死 */
function wangShuai(el, seasonEl) {
  if (el === seasonEl) return '旺';
  if (SHENG[seasonEl] === el) return '相';
  if (SHENG[el] === seasonEl) return '休';
  if (KE[seasonEl] === el) return '囚';
  if (KE[el] === seasonEl) return '死';
  return '平';
}

/** 由「X山」取山的地支与五行 */
function shanInfo(shan) {
  const zhi = String(shan || '').replace('山', '').slice(-1);
  const z = ZHI_ORDER.includes(zhi) ? zhi : null;
  return { zhi: z, element: z ? ZHI_WUXING[z] : null };
}

/** 四柱干支的五行集合 */
function pillarElements(pillars) {
  const out = [];
  for (const k of ['year', 'month', 'day', 'hour']) {
    const p = pillars && pillars[k];
    if (!p) continue;
    const g = p.gan || (p.gi != null ? GAN[p.gi] : null);
    const z = p.zhi || (p.zi != null ? ZHI[p.zi] : null);
    if (g && WUXING[g]) out.push({ pillar: k, type: '干', name: g, element: WUXING[g] });
    if (z && ZHI_WUXING[z]) out.push({ pillar: k, type: '支', name: z, element: ZHI_WUXING[z] });
  }
  return out;
}

/**
 * 补龙：日课四柱干支五行对坐山的补益
 * 生山（生我）与同山（比和）为补，山生（泄）、山克（耗）、克山（损）为损。
 */
export function bulong(shan, pillars) {
  const s = shanInfo(shan);
  if (!s.element) return { score: 0, verdict: '中性', points: [], note: '坐山未识别，补龙从略。' };
  const els = pillarElements(pillars);
  let sheng = 0, bi = 0, xie = 0, hao = 0, ke = 0;
  for (const e of els) {
    if (SHENG[e.element] === s.element) sheng++;
    else if (e.element === s.element) bi++;
    else if (SHENG[s.element] === e.element) xie++;
    else if (KE[s.element] === e.element) hao++;
    else if (KE[e.element] === s.element) ke++;
  }
  const score = sheng * 6 + bi * 4 - xie * 3 - hao * 2 - ke * 7;
  const verdict = ke > sheng + bi ? '凶' : score > 8 ? '吉' : score >= 0 ? '中性' : '凶';
  const points = [];
  if (sheng) points.push({ rule: '课干支生山（补龙）', verdict: '吉', note: `四柱中 ${sheng} 个字生坐山${s.element}，` + '生我为补，来龙得养。', source: '传统补龙扶山通例（原文待考，流派有异）' });
  if (bi) points.push({ rule: '课干支比和山', verdict: '吉', note: `${bi} 个字与坐山${s.element}比和，山气得助。`, source: '传统补龙扶山通例（原文待考）' });
  if (xie) points.push({ rule: '山生课（泄气）', verdict: '凶', note: `${xie} 个字为坐山${s.element}所生，泄山之气。`, source: '传统补龙扶山通例（原文待考）' });
  if (ke) points.push({ rule: '课克山（损龙）', verdict: '凶', note: `${ke} 个字克坐山${s.element}，损来龙之气，造葬大忌。`, source: '传统补龙扶山通例（原文待考，流派有异）' });
  // 卷33三合局主判（据点校本「论补龙」）：地支力重于天干，三合局成局优先于字级生克
  let sanhe = null;
  try { sanhe = sanheBulongEngine(s.element, pillars); } catch (e) { /* 数据不足时以字级生克为准 */ }
  let finalScore = score, finalVerdict = verdict;
  if (sanhe && sanhe.known && sanhe.best) {
    finalScore = sanhe.score * 6 + Math.round(score * 0.3); // 三合局为主、字级为辅
    finalVerdict = sanhe.verdict === '凶' && verdict === '凶' ? '凶'
      : sanhe.verdict === '吉' ? (verdict === '凶' ? '平' : '吉') : verdict;
    points.unshift({
      rule: '三合局补龙（卷33主判）', verdict: sanhe.verdict === '吉' ? '吉' : sanhe.verdict === '凶' ? '凶' : '中性',
      note: sanhe.note, source: sanhe.source
    });
  }
  return {
    score: finalScore, verdict: finalVerdict, points, sanhe,
    note: `坐山${s.zhi}属${s.element}：生山${sheng}、比和${bi}、泄山${xie}、耗山${hao}、克山${ke}。` +
      (sanhe && sanhe.known ? `卷33三合局：${sanhe.note}` : '补龙以生扶坐山为本。'),
    counts: { sheng, bi, xie, hao, ke }
  };
}

/**
 * 扶山：坐山在月令的旺衰 + 日辰地支对山的关系
 */
export function fushan(shan, pillars, dayInfo) {
  const s = shanInfo(shan);
  if (!s.element) return { score: 0, verdict: '中性', points: [], note: '坐山未识别，扶山从略。' };
  const mz = pillars && pillars.month && (pillars.month.zhi || (pillars.month.zi != null ? ZHI[pillars.month.zi] : null));
  const season = mz ? seasonOfMonth(mz) : (dayInfo && dayInfo.jieqi ? null : null);
  const seasonEl = season ? SEASON_WANG[season] : null;
  const wang = seasonEl ? wangShuai(s.element, seasonEl) : '平';
  const points = [];
  let score = 0;
  const wangScore = { 旺: 14, 相: 10, 休: 2, 囚: -6, 死: -10, 平: 0 }[wang] || 0;
  score += wangScore;
  points.push({ rule: `坐山月令旺衰·${wang}`, verdict: wangScore >= 0 ? '吉' : '凶', note: `坐山${s.element}生于${season || '当令'}月，为「${wang}」；${wangScore >= 0 ? '山得令，吉' : '山失令，宜课力扶之'}。`, source: '传统扶山旺衰通例（原文待考，流派有异）' });
  // 日辰地支对山
  const dz = pillars && pillars.day && (pillars.day.zhi || (pillars.day.zi != null ? ZHI[pillars.day.zi] : null));
  if (dz && s.zhi) {
    if (dz === s.zhi) { score += 8; points.push({ rule: '日支与坐山同气', verdict: '吉', note: `日支${dz}与坐山${s.zhi}同支，山得日辰扶助。`, source: '传统扶山通例（原文待考）' }); }
    else if (LIUHE[dz] === s.zhi || LIUHE[s.zhi] === dz) { score += 6; points.push({ rule: '日支与坐山六合', verdict: '吉', note: `日支${dz}与坐山${s.zhi}六合，山得辅助。`, source: '传统扶山通例（原文待考）' }); }
    else if (CHONG[dz] === s.zhi || CHONG[s.zhi] === dz) { score -= 12; points.push({ rule: '日支冲坐山', verdict: '凶', note: `日支${dz}冲坐山${s.zhi}，日课与山相战，造葬大忌。`, source: '传统扶山通例（原文待考，流派有异）' }); }
    else if (SANHE.some((g) => g.includes(dz) && g.includes(s.zhi) && dz !== s.zhi)) { score += 5; points.push({ rule: '日支与坐山三合', verdict: '吉', note: `日支${dz}与坐山${s.zhi}同三合局。`, source: '传统扶山通例（原文待考）' }); }
  }
  const verdict = score >= 12 ? '吉' : score >= 0 ? '中性' : '凶';
  return { score, verdict, points, wang, note: `扶山以山得令、得地、得势为上；本山月令「${wang}」，日辰与山关系见上。` };
}

/**
 * 相主：主命（仙命/年命）地支与日课干支的相生相合、不冲不克
 * @param mingZhi 主命地支（年命支）
 */
export function xiangzhu(mingZhi, pillars) {
  if (!ZHI_ORDER.includes(mingZhi)) return { score: 0, verdict: '中性', points: [], note: '未提供主命/仙命地支，相主从略。' };
  const els = pillarElements(pillars);
  const mingEl = ZHI_WUXING[mingZhi];
  let sheng = 0, bi = 0, ke = 0, chong = 0, he = 0;
  for (const e of els) {
    if (SHENG[e.element] === mingEl) sheng++;
    else if (e.element === mingEl) bi++;
    else if (KE[e.element] === mingEl) ke++;
  }
  const dzs = ['year', 'month', 'day', 'hour'].map((k) => { const p = pillars && pillars[k]; return p && (p.zhi || (p.zi != null ? ZHI[p.zi] : null)); }).filter(Boolean);
  for (const dz of dzs) {
    if (CHONG[dz] === mingZhi) chong++;
    if (LIUHE[dz] === mingZhi) he++;
  }
  const score = sheng * 5 + bi * 3 + he * 6 - ke * 5 - chong * 12;
  const verdict = chong > 0 ? '凶' : score >= 10 ? '吉' : score >= 0 ? '中性' : '凶';
  const points = [];
  if (he) points.push({ rule: '课支与主命六合', verdict: '吉', note: `${he} 个课支与主命${mingZhi}六合，主命和顺。`, source: '传统相主通例（原文待考，流派有异）' });
  if (sheng) points.push({ rule: '课干支生主命', verdict: '吉', note: `${sheng} 个字生主命${mingEl}，主命得生。`, source: '传统相主通例（原文待考）' });
  if (ke) points.push({ rule: '课干支克主命', verdict: '凶', note: `${ke} 个字克主命${mingEl}，主命受伤。`, source: '传统相主通例（原文待考）' });
  if (chong) points.push({ rule: '课支冲主命', verdict: '凶', note: `${chong} 个课支冲主命${mingZhi}，相主大忌。`, source: '传统相主通例（原文待考，流派有异）' });
  return { score, verdict, points, note: `主命${mingZhi}（${mingEl}）：生${sheng}、比${bi}、合${he}、克${ke}、冲${chong}。相主以不冲不克、生合为吉。` };
}

/** 三维损益总评：补龙为本、扶山为用、相主为验 */
export function evaluateBulongFushanXiangzhu(shan, pillars, options = {}) {
  const bl = bulong(shan, pillars);
  const fs = fushan(shan, pillars, options.dayInfo);
  const xz = options.mingZhi ? xiangzhu(options.mingZhi, pillars) : null;
  const dims = [bl, fs, xz].filter(Boolean);
  const weights = [0.45, 0.35, 0.20].slice(0, dims.length);
  let total = 0, wsum = 0;
  dims.forEach((d, i) => { if (Number.isFinite(d.score)) { total += d.score * weights[i]; wsum += weights[i]; } });
  const score = wsum ? Math.round(total / wsum) : 0;
  const fatal = dims.some((d) => d.verdict === '凶');
  const verdict = fatal ? '凶' : score >= 20 ? '吉' : score >= 8 ? '中性' : '凶';
  const summary = fatal
    ? `补龙/扶山/相主中有维度判凶（${dims.filter((d) => d.verdict === '凶').length} 项），造葬课须避。`
    : `补龙${bl.verdict}、扶山${fs.verdict}${xz ? '、相主' + xz.verdict : ''}，综合「${verdict}」。`;
  return {
    verdict, score, summary,
    dimensions: { bulong: bl, fushan: fs, xiangzhu: xz },
    note: '补龙扶山相主为造葬择日心法；本模块按坐山与四柱干支做理气层损益推算，来龙须峦头实测，仙命/主命流派有异，仅供文化研究，不作施工依据。'
  };
}

export const Bulong = { bulong, fushan, xiangzhu, evaluateBulongFushanXiangzhu };
export default Bulong;
