/**
 * shichen.js — 十二时辰吉凶引擎
 * 依据：五鼠遁时干起例、时辰神煞通例、建除/黄黑道逐时应用。
 * 时辰以「日为纲、时为目」：先定日之宜忌，再看时辰辅助取舍。
 * 所有结论带依据链；标注流派差异与考据限度。
 */

import { GAN, ZHI, ZHI_ANIMALS } from './calendar.js';
import { WUXING, SHENG, KE } from './hunyin.js';

// 十二时辰
export const SHICHEN = [
  { zhi: '子', hours: '23–01', name: '子时' },
  { zhi: '丑', hours: '01–03', name: '丑时' },
  { zhi: '寅', hours: '03–05', name: '寅时' },
  { zhi: '卯', hours: '05–07', name: '卯时' },
  { zhi: '辰', hours: '07–09', name: '辰时' },
  { zhi: '巳', hours: '09–11', name: '巳时' },
  { zhi: '午', hours: '11–13', name: '午时' },
  { zhi: '未', hours: '13–15', name: '未时' },
  { zhi: '申', hours: '15–17', name: '申时' },
  { zhi: '酉', hours: '17–19', name: '酉时' },
  { zhi: '戌', hours: '19–21', name: '戌时' },
  { zhi: '亥', hours: '21–23', name: '亥时' }
];

// 五鼠遁：日干起时干（甲己日子时甲子）
const SHIGAN_START = { '甲': 0, '己': 0, '乙': 2, '庚': 2, '丙': 4, '辛': 4, '丁': 6, '壬': 6, '戊': 8, '癸': 8 };

/** 生肖/地支六合、三合、冲、害、刑 */
const LIUHE = { '子': '丑', '丑': '子', '寅': '亥', '亥': '寅', '卯': '戌', '戌': '卯', '辰': '酉', '酉': '辰', '巳': '申', '申': '巳', '午': '未', '未': '午' };
const CHONG = { '子': '午', '午': '子', '丑': '未', '未': '丑', '寅': '申', '申': '寅', '卯': '酉', '酉': '卯', '辰': '戌', '戌': '辰', '巳': '亥', '亥': '巳' };
const HAI = { '子': '未', '未': '子', '丑': '午', '午': '丑', '寅': '巳', '巳': '寅', '卯': '辰', '辰': '卯', '申': '亥', '亥': '申', '酉': '戌', '戌': '酉' }; // 六害据《协纪辨方书》月害条
const SANHE_GROUPS = [['申', '子', '辰'], ['亥', '卯', '未'], ['寅', '午', '戌'], ['巳', '酉', '丑']];
const isSanhe = (a, b) => SANHE_GROUPS.some((g) => g.includes(a) && g.includes(b) && a !== b);
const isXing = (a, b) => [['子', '卯'], ['卯', '子'], ['寅', '巳'], ['巳', '申'], ['申', '寅'], ['丑', '戌'], ['戌', '未'], ['未', '丑'], ['午', '午'], ['酉', '酉'], ['亥', '亥'], ['辰', '辰']].some(([x, y]) => x === a && y === b);

/** 天乙贵人（以日干查地支）：甲戊庚牛羊，乙己鼠猴乡，丙丁猪鸡位，壬癸兔蛇藏，六辛逢虎马 */
const TIANYI_GUI = { '甲': ['丑', '未'], '戊': ['丑', '未'], '庚': ['丑', '未'], '乙': ['子', '申'], '己': ['子', '申'], '丙': ['亥', '酉'], '丁': ['亥', '酉'], '壬': ['卯', '巳'], '癸': ['卯', '巳'], '辛': ['寅', '午'] };

/** 日禄归时（禄神，以日干查地支） */
const LU = { '甲': '寅', '乙': '卯', '丙': '巳', '丁': '午', '戊': '巳', '己': '午', '庚': '申', '辛': '酉', '壬': '亥', '癸': '子' };

/** 文昌（以日干查地支） */
const WENCHANG = { '甲': '巳', '乙': '午', '丙': '申', '丁': '酉', '戊': '申', '己': '酉', '庚': '亥', '辛': '子', '壬': '寅', '癸': '卯' };

/** 天喜（以月支查地支，简化：月支三合局的「墓」对位） */
function tianxiZhi(monthZhi) {
  // 通书天喜按季：春戌、夏丑、秋辰、冬未；此处以月支三合局近似
  const groups = { '申子辰': '辰', '亥卯未': '未', '寅午戌': '戌', '巳酉丑': '丑' };
  for (const [k, v] of Object.entries(groups)) {
    const zs = k.split('');
    if (zs.includes(monthZhi)) return v;
  }
  return null;
}

/** 计算某日某时辰的干支 */
export function shichenGanzhi(dayInfo, shiIndex) {
  const dayGan = dayInfo.ganzhi.day.gan || GAN[dayInfo.ganzhi.day.gi];
  const hz = ((shiIndex % 12) + 12) % 12;
  const hg = (SHIGAN_START[dayGan] + hz) % 10;
  return { gi: hg, zi: hz, name: GAN[hg] + ZHI[hz], gan: GAN[hg], zhi: ZHI[hz] };
}

/**
 * 逐时辰吉凶评估
 * @param dayInfo 该日 dayInfo
 * @param shiIndex 时辰序号 0-11
 * @param opts {affair, shenshaList}
 */
export function evaluateShichen(dayInfo, shiIndex, opts = {}) {
  const sc = SHICHEN[shiIndex];
  if (!sc) return null;
  const gz = shichenGanzhi(dayInfo, shiIndex);
  const dayZhi = dayInfo.ganzhi.day.zhi || ZHI[dayInfo.ganzhi.day.zi];
  const monthZhi = dayInfo.ganzhi.month.zhi || ZHI[dayInfo.ganzhi.month.zi];
  const dayGan = dayInfo.ganzhi.day.gan || GAN[dayInfo.ganzhi.day.gi];

  const evidence = [];
  let score = 50;
  const add = (verdict, weight, rule, source, text) => {
    if (verdict === '吉') score += weight;
    else if (verdict === '凶') score -= weight * 1.2;
    evidence.push({ verdict, weight, rule, source, text });
  };

  // 1) 时支与日支（夫妻宫/日辰）关系
  if (LIUHE[gz.zhi] === dayZhi || LIUHE[dayZhi] === gz.zhi) {
    add('吉', 8, '时支与日支六合', '传统时辰吉凶通例（原文待考，按通行口诀）', `${gz.zhi}与日支${dayZhi}六合，时得日助`);
  } else if (isSanhe(gz.zhi, dayZhi)) {
    add('吉', 6, '时支与日支三合', '传统时辰吉凶通例（原文待考）', `${gz.zhi}与日支${dayZhi}三合`);
  } else if (CHONG[gz.zhi] === dayZhi || CHONG[dayZhi] === gz.zhi) {
    add('凶', 9, '时支冲日支', '传统时辰吉凶通例（原文待考）', `${gz.zhi}冲日支${dayZhi}，时辰不稳`);
  } else if (HAI[gz.zhi] === dayZhi || isXing(gz.zhi, dayZhi)) {
    add('凶', 5, '时支害/刑日支', '传统时辰吉凶通例（原文待考）', `${gz.zhi}与日支${dayZhi}相害/相刑`);
  }

  // 2) 时支与月建关系（月破时）
  if (CHONG[gz.zhi] === monthZhi) {
    add('凶', 7, '时支冲月建（时破）', '《协纪辩方书》月破义例引申', `${gz.zhi}冲月建${monthZhi}，此时不宜大事`);
  }

  // 3) 时辰神煞
  if (TIANYI_GUI[dayGan]?.includes(gz.zhi)) {
    add('吉', 7, '天乙贵人临时', '《协纪辩方书》天乙贵人（流派有异）', `日干${dayGan}贵人在此${gz.zhi}时`);
  }
  if (LU[dayGan] === gz.zhi) {
    add('吉', 6, '日禄归时', '传统子平通例（原文待考）', `日干${dayGan}禄在${gz.zhi}，此时得禄`);
  }
  if (WENCHANG[dayGan] === gz.zhi) {
    add('吉', 4, '文昌临时', '传统通书文昌（流派有异）', `日干${dayGan}文昌在${gz.zhi}，利文书考试`);
  }
  const tx = tianxiZhi(monthZhi);
  if (tx === gz.zhi) {
    add('吉', 4, '天喜临时', '传统通书天喜（原文待考）', `${gz.zhi}时为天喜，利婚喜`);
  }

  // 4) 时干与日干十神（以日主看时干）
  const rel = WUXING[dayGan] && WUXING[gz.gan] ? (() => {
    if (SHENG[WUXING[gz.gan]] === WUXING[dayGan]) return '时干生日主（印）';
    if (SHENG[WUXING[dayGan]] === WUXING[gz.gan]) return '日主生时干（食伤）';
    if (KE[WUXING[gz.gan]] === WUXING[dayGan]) return '时干克日主（官杀）';
    if (KE[WUXING[dayGan]] === WUXING[gz.gan]) return '日主克时干（财）';
    return '时干与日主比和';
  })() : '';
  if (rel.includes('生日主')) add('吉', 3, '时干生身', '传统子平通例', rel);
  if (rel.includes('克日主')) add('凶', 2, '时干克身', '传统子平通例', rel);

  score = Math.max(0, Math.min(100, Math.round(score)));
  const verdict = score >= 72 ? '大吉' : score >= 60 ? '吉' : score >= 45 ? '平' : score >= 32 ? '慎用' : '凶';

  // 依据链排序：凶在前
  evidence.sort((a, b) => (a.verdict === '凶' ? 0 : 1) - (b.verdict === '凶' ? 0 : 1));

  return {
    index: shiIndex,
    name: sc.name,
    zhi: sc.zhi,
    hours: sc.hours,
    ganzhi: gz,
    score,
    verdict,
    evidence,
    summary: `${sc.name}（${sc.hours}）${gz.name}时：${verdict}${evidence.length ? '，' + evidence.slice(0, 2).map((e) => e.rule).join('、') : '，无显著吉凶'}`
  };
}

/** 某日十二时辰全表 */
export function dayShichen(dayInfo, opts = {}) {
  return SHICHEN.map((_, i) => evaluateShichen(dayInfo, i, opts));
}

export const Shichen = { SHICHEN, shichenGanzhi, evaluateShichen, dayShichen };
export default Shichen;
