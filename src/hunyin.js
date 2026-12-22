/**
 * hunyin.js — 八字排盘与合婚引擎（纯函数，无 DOM 依赖）
 * 依据：传统子平命理通例（《渊海子平》《三命通会》体系）与民间合婚民俗。
 * 所有结论加权呈现 + 依据链；不替用户裁决，标注流派差异与考据限度。
 */

import {
  GAN, ZHI, ZHI_ANIMALS,
  ganzhiYearIndex, ganzhiMonthIndex, dayGanzhiIndex,
  trueSolarOffsetMinutes
} from './calendar.js';
import { solarTermsUT, jdUT, jdUTFromJDE, jdn, dateFromJdn, CHINA_TZ } from './astro.js';
// 喜用精推复用 zaoming（通根/透干/合化/调候）。二者存在循环 import，但函数调用发生在运行时、
// 此时本模块常量已初始化，ESM 循环安全；若精推不可用则保留下方 inferYongshen 兜底。
import { takeYongshen as zaomingTakeYongshen } from './zaoming.js';

// 五行
export const WUXING = { '甲': '木', '乙': '木', '丙': '火', '丁': '火', '戊': '土', '己': '土', '庚': '金', '辛': '金', '壬': '水', '癸': '水' };
export const ZHI_WUXING = { '子': '水', '丑': '土', '寅': '木', '卯': '木', '辰': '土', '巳': '火', '午': '火', '未': '土', '申': '金', '酉': '金', '戌': '土', '亥': '水' };
export const GAN_YINYANG = { '甲': 1, '乙': -1, '丙': 1, '丁': -1, '戊': 1, '己': -1, '庚': 1, '辛': -1, '壬': 1, '癸': -1 };
export const SHENG = { '木': '火', '火': '土', '土': '金', '金': '水', '水': '木' };   // 我生
export const KE = { '木': '土', '土': '水', '水': '火', '火': '金', '金': '木' };     // 我克
export const BEISHENG = Object.fromEntries(Object.entries(SHENG).map(([a, b]) => [b, a]));
export const BEIKE = Object.fromEntries(Object.entries(KE).map(([a, b]) => [b, a]));

// 六十甲子纳音（索引 = 干支序号0-59；每两项共一纳音，共30组）
const NAYIN_GROUPS = [
  '海中金', '炉中火', '大林木', '路旁土', '剑锋金', '山头火',
  '涧下水', '城头土', '白蜡金', '杨柳木', '泉中水', '屋上土',
  '霹雳火', '松柏木', '长流水', '沙中金', '山下火', '平地木',
  '壁上土', '金箔金', '覆灯火', '天河水', '大驿土', '钗钏金',
  '桑柘木', '大溪水', '沙中土', '天上火', '石榴木', '大海水'
];
export const NAYIN = NAYIN_GROUPS.flatMap((x) => [x, x]);

/** 六十甲子序号：甲子=0 */
function gzIndex(gi, zi) {
  for (let i = 0; i < 60; i++) if (i % 10 === gi && i % 12 === zi) return i;
  return 0;
}
export function naYin(gi, zi) { return NAYIN[gzIndex(gi, zi)]; }

/** 旬空（空亡）：以日柱所在旬查缺失的地支 */
export function kongWang(gi, zi) {
  const idx = gzIndex(gi, zi);
  const xunStart = Math.floor(idx / 10) * 10;
  const used = new Set();
  for (let i = xunStart; i < xunStart + 10; i++) used.add(i % 12);
  const missing = [];
  for (let z = 0; z < 12; z++) if (!used.has(z)) missing.push(ZHI[z]);
  return missing.join('');
}

/** 十神：以日主 me 相对 other 天干 */
export function shiShen(meGan, otherGan) {
  const meEl = WUXING[meGan], otEl = WUXING[otherGan];
  const sameYin = GAN_YINYANG[meGan] === GAN_YINYANG[otherGan];
  if (meEl === otEl) return sameYin ? '比肩' : '劫财';
  if (SHENG[meEl] === otEl) return sameYin ? '食神' : '伤官';
  if (KE[meEl] === otEl) return sameYin ? '偏财' : '正财';
  if (BEISHENG[meEl] === otEl) return sameYin ? '偏印' : '正印';
  if (BEIKE[meEl] === otEl) return sameYin ? '七杀' : '正官';
  return '?';
}

/**
 * 月令五行（按节气月地支，简化）：寅卯木旺、巳午火旺、申酉金旺、亥子水旺、辰戌丑未土旺。
 * 春木、夏火、秋金、冬水、四季土——此为子平「月令」的通行简化口径（流派有异）。
 */
export const ZHI_SEASON_EL = {
  '寅': '木', '卯': '木', '辰': '土', '巳': '火', '午': '火', '未': '土',
  '申': '金', '酉': '金', '戌': '土', '亥': '水', '子': '水', '丑': '土'
};
/**
 * 日主五行在月令的旺衰（旺/相/休/囚/死）简化判定：
 * 同我者旺、我生者相、生我者休、克我者囚、我克者死。
 * 依据《子平》「旺相休囚死」取月令。
 */
export function wangShuai(dayEl, monthEl) {
  if (dayEl === monthEl) return '旺';
  if (SHENG[dayEl] === monthEl) return '相';   // 我生月令 → 相（月令泄我）
  if (BEISHENG[dayEl] === monthEl) return '休'; // 生月令者 → 休
  if (BEIKE[dayEl] === monthEl) return '囚';   // 克月令者 → 囚
  if (KE[dayEl] === monthEl) return '死';      // 被月令克 → 死
  return '休';
}
/** 得令/失令：旺、相为得令，休囚死为失令（子平简化） */
export const isDeLing = (ws) => ws === '旺' || ws === '相';

/**
 * 由日主旺衰推断喜用五行（子平简化通例，民俗参考、流派有异）：
 *   身旺（得令）喜克泄耗 → 官杀（克我）、食伤（我生/泄）、财（我克/耗）；
 *   身弱（失令）喜生扶   → 印（生我）、比劫（同我/扶）。
 * 边界：本函数仅按「日主在月令的旺相休囚死」取喜用，未计通根、透干、合化、
 * 调候等，不可视为命理师定型结论。
 */
export function inferYongshen(dayElement, deLingFlag) {
  if (deLingFlag) {
    return [BEIKE[dayElement], SHENG[dayElement], KE[dayElement]].filter(Boolean);
  }
  return [BEISHENG[dayElement], dayElement].filter(Boolean);
}

// 地支藏干（简化：本气+中气+余气，取通行表；用于十神扩展，流派有异）
const ZHI_CANGGAN = {
  '子': ['癸'], '丑': ['己', '癸', '辛'], '寅': ['甲', '丙', '戊'], '卯': ['乙'],
  '辰': ['戊', '乙', '癸'], '巳': ['丙', '戊', '庚'], '午': ['丁', '己'], '未': ['己', '丁', '乙'],
  '申': ['庚', '壬', '戊'], '酉': ['辛'], '戌': ['戊', '辛', '丁'], '亥': ['壬', '甲']
};

/** 时辰 → 地支序号 */
const HOUR_ZHI = [
  [23, 1, 0], [1, 3, 1], [3, 5, 2], [5, 7, 3], [7, 9, 4], [9, 11, 5],
  [11, 13, 6], [13, 15, 7], [15, 17, 8], [17, 19, 9], [19, 21, 10], [21, 23, 11]
];
function hourZhiIndex(hour) {
  if (hour >= 23 || hour < 1) return 0;
  for (const [a, b, z] of HOUR_ZHI) if (hour >= a && hour < b) return z;
  return 0;
}
/** 五鼠遁：日干起时干（甲己日子时甲子，乙庚日丙子…） */
const SHIGAN_START = { '甲': 0, '己': 0, '乙': 2, '庚': 2, '丙': 4, '辛': 4, '丁': 6, '壬': 6, '戊': 8, '癸': 8 };
function hourGanIndex(dayGanStr, hourZhiIdx) {
  return (SHIGAN_START[dayGanStr] + hourZhiIdx) % 10;
}

function gzObj(gi, zi, extra = {}) {
  return {
    gi, zi,
    name: GAN[gi] + ZHI[zi],
    gan: GAN[gi], zhi: ZHI[zi],
    naYin: naYin(gi, zi),
    wuxing: WUXING[GAN[gi]],
    zhiWuxing: ZHI_WUXING[ZHI[zi]],
    ...extra
  };
}

/**
 * 起运岁数：出生时刻 → 顺/逆方向最近的「节」交接时刻的天数 ÷ 3（3 天 = 1 岁）。
 * 阳男阴女顺行取下一节，阴男阳女逆行取上一节。
 * 24 节气中偶数索引（0立春,2惊蛰,…22大雪）为「节」，奇数索引为「中气」，不作起运界。
 * @param {number} y 出生年（公历）
 * @param {number} m 出生月
 * @param {number} d 出生日
 * @param {number} hour 出生小时（可含真太阳时校正后的小数）
 * @param {boolean} forward 顺行（阳男阴女）true / 逆行（阴男阳女）false
 * @returns {{startAge:number, target:{jd:number,name:string}, days:number}}
 */
function startAgeFromJie(y, m, d, hour, forward) {
  // 出生时刻（UT JD）：传入 hour 为北京时间，减去东八区偏移；真太阳时校正可先并入 hour
  const birthJD = jdUT(y, m, d, hour) - CHINA_TZ / 24;

  // 收集前后三年的全部「节」（索引 0,2,4,...,22）
  const jieList = [];
  for (const yy of [y - 1, y, y + 1]) {
    const terms = solarTermsUT(yy);
    for (let i = 0; i < 24; i += 2) {
      jieList.push({ jd: terms[i], name: ['立春', '惊蛰', '清明', '立夏', '芒种', '小暑', '立秋', '白露', '寒露', '立冬', '大雪', '小寒'][i / 2] });
    }
  }
  jieList.sort((a, b) => a.jd - b.jd);

  // 顺行取出生后的第一节，逆行取出生前的上一节
  let target = null;
  if (forward) {
    target = jieList.find((j) => j.jd > birthJD) || jieList[jieList.length - 1];
  } else {
    for (let i = jieList.length - 1; i >= 0; i -= 1) {
      if (jieList[i].jd < birthJD) { target = jieList[i]; break; }
    }
    if (!target) target = jieList[0];
  }

  const days = Math.abs(target.jd - birthJD);
  // 3 天 = 1 岁；差为 0 给 1 岁；范围 0-10
  let startAge = Math.round(days / 3);
  if (startAge <= 0) startAge = 1;
  if (startAge > 10) startAge = 10;
  return { startAge, target, days };
}

/**
 * 四柱排盘
 * @param p {name,gender,year,month,day,hour,minute,longitude,trueSolarTime,ziShiMode,hourUnknown}
 */
export function paipan(p = {}) {
  const notes = [];
  let { year: y, month: m, day: d } = p;
  if (![y, m, d].every((x) => Number.isInteger(x))) throw new Error('请提供公历年月日');

  // 真太阳时：按经度与均时差校正（只影响时柱与临界日）
  let hour = p.hour == null ? 12 : Number(p.hour);
  const minute = p.minute == null ? 0 : Number(p.minute);
  if (p.trueSolarTime && p.longitude != null) {
    const off = trueSolarOffsetMinutes(Number(p.longitude), jdUT(y, m, d, hour + minute / 60));
    hour += off / 60;
    notes.push(`已按经度 ${p.longitude}° 与均时差校正，真太阳时约 ${Math.floor(hour)}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')}`);
  }

  // 子初换日：23:00-24:00 日柱进一位
  const ziMode = p.ziShiMode || 'ziZheng';
  let dayOffset = 0;
  if (ziMode === 'ziChu' && hour >= 23) {
    dayOffset = 1;
    notes.push('子初换日模式：23:00 后日柱按次日计');
  }
  // 日柱（用原公历日 JDN 加偏移）
  const baseJdn = jdn(y, m, d) + dayOffset;
  const base = dateFromJdn(baseJdn);
  const dG = dayGanzhiIndex(base.y, base.m, base.d);
  // 年柱、月柱（按校正后日期；这里用原日期，节气切换点由 ganzhiYearIndex 内部按中午判定）
  const yG = ganzhiYearIndex(y, m, d, 8);
  const mG = ganzhiMonthIndex(y, m, d, 8);

  const hourUnknown = !!p.hourUnknown || p.hour == null;
  const hz = hourUnknown ? null : hourZhiIndex(hour);
  const dayGanStr = GAN[dG.gi];
  const hg = hourUnknown ? null : hourGanIndex(dayGanStr, hz);
  if (hourUnknown) notes.push('时辰未知：时柱留空，合婚中「日支/日干」维度仍可参与，涉及时柱的维度自动跳过');

  const pillars = {
    year: gzObj(yG.gi, yG.zi),
    month: gzObj(mG.gi, mG.zi),
    day: gzObj(dG.gi, dG.zi),
    hour: hourUnknown ? null : gzObj(hg, hz)
  };

  const dayMaster = GAN[dG.gi];
  const dayMasterElement = WUXING[dayMaster];
  const kw = kongWang(dG.gi, dG.zi);

  // 十神（其余七字相对日主）
  const tenGods = {
    year: shiShen(dayMaster, pillars.year.gan),
    month: shiShen(dayMaster, pillars.month.gan),
    hour: pillars.hour ? shiShen(dayMaster, pillars.hour.gan) : null
  };

  // 【新增字段】日主在月令的旺衰（旺/相/休/囚/死）与得令/失令（子平简化，流派有异）
  const monthEl = ZHI_SEASON_EL[pillars.month.zhi] || WUXING[pillars.month.gan];
  const wangsui = wangShuai(dayMasterElement, monthEl);
  const deLing = isDeLing(wangsui);
  // 喜用：先复用 zaoming 精推（通根/透干/合化/调候），不可用才回落日主旺衰粗推
  let yongshen = inferYongshen(dayMasterElement, deLing);
  let yongshenDetail = null;
  try {
    const zy = zaomingTakeYongshen({ ...pillars, dayMaster });
    if (zy && zy.strong != null && Array.isArray(zy.yongshen) && zy.yongshen.length) {
      yongshen = zy.yongshen;
      yongshenDetail = zy;
    }
  } catch (e) { /* 精推不可用（循环依赖/数据不全）时用粗推 */ }

  // 【新增字段】四柱天干十神 + 日支藏干十神（简化，藏干表流派有异）
  const shiShenFull = {
    year: tenGods.year,
    month: tenGods.month,
    day: '日主',
    hour: tenGods.hour,
    dayZhiHidden: (ZHI_CANGGAN[pillars.day.zhi] || []).map((gan) => ({ gan, shen: shiShen(dayMaster, gan) })),
    note: '地支藏干取本气/中气/余气简化表，仅用于合婚「十神互补」维度参考，流派有异'
  };

  // 大运（阳男阴女顺行，阴男阳女逆行；起运岁数按出生至下一/上一「节」交接天数 ÷3 精确推算）
  let daYun = { startAge: null, sequence: [], note: '时辰未知或性别未明时大运从略' };
  if (!hourUnknown && p.gender && ['男', '女'].includes(p.gender)) {
    const yang = GAN_YINYANG[pillars.month.gan] === 1;
    const forward = (p.gender === '男' && yang) || (p.gender === '女' && !yang);
    const monthIdx = gzIndex(mG.gi, mG.zi);
    // 出生时刻（小时已含真太阳时校正，见上文；再补上分钟），用于节气交接差
    const birthHour = hour + minute / 60;
    const { startAge, target, days } = startAgeFromJie(y, m, d, birthHour, forward);
    const seq = [];
    for (let i = 1; i <= 8; i++) {
      const idx = ((monthIdx + (forward ? i : -i)) % 60 + 60) % 60;
      seq.push({ ganzhi: GAN[idx % 10] + ZHI[idx % 12], age: startAge + i * 10 });
    }
    daYun = {
      startAge,
      sequence: seq,
      direction: forward ? '顺行' : '逆行',
      note: `起运岁数按出生至节气交接天数÷3 精确推算（真太阳时可选），非粗法：${forward ? '下一节' : '上一节'}「${target ? target.name : '—'}」距出生约 ${days.toFixed(2)} 天 → ${startAge} 岁起运`
    };
  }
  // 【新增字段】大运数据是否可用于合婚「大运同步性」维度（时辰未知/性别未明时不可用）
  const dayunQuality = daYun.startAge != null && Array.isArray(daYun.sequence) && daYun.sequence.length > 0
    ? 'available'
    : 'unavailable';

  return {
    name: p.name || '',
    gender: p.gender || '',
    solar: { y, m, d, hour: p.hour ?? null, minute },
    lunar: (() => {
      // 农历文本由调用方可由 ZR.lunar 获取，这里给干支纪年+生肖占位
      return { yearGZ: pillars.year.name, animal: ZHI_ANIMALS[yG.zi] };
    })(),
    ganzhi: pillars,
    zodiac: ZHI_ANIMALS[yG.zi],
    dayMaster,
    dayMasterElement,
    kongWang: kw,
    naYin: { year: pillars.year.naYin, month: pillars.month.naYin, day: pillars.day.naYin, hour: pillars.hour?.naYin || '' },
    tenGods,
    wangsui,
    deLing,
    monthEl,
    yongshen,
    yongshenDetail,
    shiShenFull,
    daYun,
    dayunQuality,
    notes
  };
}

/* ==================== 合婚 ==================== */

const HE6 = { '子': '丑', '丑': '子', '寅': '亥', '亥': '寅', '卯': '戌', '戌': '卯', '辰': '酉', '酉': '辰', '巳': '申', '申': '巳', '午': '未', '未': '午' }; // 六合
const CHONG6 = { '子': '午', '午': '子', '丑': '未', '未': '丑', '寅': '申', '申': '寅', '卯': '酉', '酉': '卯', '辰': '戌', '戌': '辰', '巳': '亥', '亥': '巳' }; // 六冲
const HAI = { '子': '未', '未': '子', '丑': '午', '午': '丑', '寅': '巳', '巳': '寅', '卯': '辰', '辰': '卯', '申': '亥', '亥': '申', '酉': '戌', '戌': '酉' }; // 相害（六害：子未、丑午、寅巳、卯辰、申亥、酉戌；据《协纪辨方书》月害条引曹震圭）

const XING = [['子', '卯'], ['卯', '子'], ['寅', '巳'], ['巳', '申'], ['申', '寅'], ['丑', '戌'], ['戌', '未'], ['未', '丑'], ['午', '午'], ['酉', '酉'], ['亥', '亥'], ['辰', '辰']];
const isXing = (a, b) => XING.some(([x, y]) => x === a && y === b);
const SANHE = [
  ['申', '子', '辰'], ['亥', '卯', '未'], ['寅', '午', '戌'], ['巳', '酉', '丑']
];
const isSanhe = (a, b) => SANHE.some((g) => g.includes(a) && g.includes(b) && a !== b);
const GANHE = { '甲': '己', '己': '甲', '乙': '庚', '庚': '乙', '丙': '辛', '辛': '丙', '丁': '壬', '壬': '丁', '戊': '癸', '癸': '戊' };
const WUXING_SHENGKE = (a, b) => {
  if (SHENG[a] === b) return '相生';
  if (KE[a] === b) return '相克';
  if (BEISHENG[a] === b) return '被生';
  if (BEIKE[a] === b) return '被克';
  if (a === b) return '比和';
  return '无直接作用';
};

const ev = (rule, source, text) => ({ rule, source, text });

/**
 * 合婚评分
 */
export function match(male, female) {
  const items = [];
  const add = (key, title, score, maxScore, verdict, detail, evidence) => {
    items.push({ key, title, score, maxScore, verdict, detail, evidence });
  };

  if (!male || !female) throw new Error('请提供双方命盘');
  const m = male.ganzhi, f = female.ganzhi;

  // 1. 生肖（年支）
  {
    const a = m.year.zhi, b = f.year.zhi;
    let score = 8, verdict = '中性', detail = '', evidence = [];
    if (HE6[a] === b) { score = 20; verdict = '吉'; detail = '双方生肖六合，传统认为婚配和顺。'; evidence = [ev('生肖六合', '《协纪辨方书》引《蠡海集》：子丑、寅亥、卯戌、辰酉、巳申、午未六合', `${a}${b}相合`)]; }
    else if (isSanhe(a, b)) { score = 17; verdict = '吉'; detail = '生肖三合，传统认为有缘。'; evidence = [ev('生肖三合', '《协纪辨方书》引《考原》：申子辰水局、亥卯未木局、寅午戌火局、巳酉丑金局', `${a}${b}同局`)]; }
    else if (CHONG6[a] === b) { score = 2; verdict = '凶'; detail = '生肖六冲，传统认为易有冲克，需结合其他维度。'; evidence = [ev('生肖六冲', '传统通书·六冲歌（原文待考）', `${a}${b}相冲`)]; }
    else if (HAI[a] === b) { score = 5; verdict = '凶'; detail = '生肖相害，传统认为易有暗损。'; evidence = [ev('生肖相害（六害）', '《协纪辨方书》月害条引曹震圭：子未、丑午、寅巳、卯辰、申亥、酉戌', `${a}${b}相害`)]; }
    else if (isXing(a, b)) { score = 5; verdict = '凶'; detail = '生肖相刑，传统认为易生刑伤争执。'; evidence = [ev('生肖相刑', '《协纪辨方书》引《考原》翼氏三刑：巳酉丑刑申酉戌、寅午戌刑巳午未、申子辰刑寅卯辰、亥卯未刑亥子丑（含自刑）', `${a}${b}相刑`)]; }
    else { detail = '生肖无明显的合冲刑害，属中性。'; }
    add('zodiac', '生肖（年支）', score, 20, verdict, detail, evidence);
  }

  // 2. 日干（日主）
  {
    const a = m.day.gan, b = f.day.gan;
    let score = 10, verdict = '中性', detail = '', evidence = [];
    if (GANHE[a] === b) { score = 20; verdict = '吉'; detail = '双方日干五合，传统认为夫妻和合、情意相投。'; evidence = [ev('日干五合', '《渊海子平》合婚通例（流派有异）', `${a}${b}相合`)]; }
    else {
      const rel = WUXING_SHENGKE(WUXING[a], WUXING[b]);
      if (rel === '相生' || rel === '被生') { score = 15; verdict = '吉'; detail = `日主五行${rel}，传统认为可互补。`; evidence = [ev('日主五行相生', '传统子平通例', `${a}(${WUXING[a]}) ${b}(${WUXING[b]})`)]; }
      else if (rel === '相克' || rel === '被克') { score = 7; verdict = '凶'; detail = `日主五行${rel}，传统认为需调和。`; evidence = [ev('日主五行相克', '传统子平通例', `${a}(${WUXING[a]}) ${b}(${WUXING[b]})`)]; }
      else { detail = '日主五行比和或无直接作用，中性。'; }
    }
    add('dayGan', '日主天干', score, 20, verdict, detail, evidence);
  }

  // 3. 日支（夫妻宫）
  {
    const a = m.day.zhi, b = f.day.zhi;
    let score = 8, verdict = '中性', detail = '', evidence = [];
    if (HE6[a] === b) { score = 20; verdict = '吉'; detail = '日支（夫妻宫）六合，传统认为夫妻宫相合，婚姻稳固。'; evidence = [ev('日支六合', '传统子平·夫妻宫论（原文待考）', `${a}${b}相合`)]; }
    else if (isSanhe(a, b)) { score = 16; verdict = '吉'; detail = '日支三合，夫妻宫同气。'; evidence = [ev('日支三合', '传统子平·夫妻宫论', `${a}${b}同局`)]; }
    else if (CHONG6[a] === b) { score = 2; verdict = '凶'; detail = '日支六冲，夫妻宫相冲，传统认为婚变风险高。'; evidence = [ev('日支六冲', '传统子平·夫妻宫论', `${a}${b}相冲`)]; }
    else if (HAI[a] === b || isXing(a, b)) { score = 5; verdict = '凶'; detail = '夫妻宫相害/相刑，传统认为易生龃龉。'; evidence = [ev('夫妻宫刑害', '传统子平·夫妻宫论', `${a}${b}`)]; }
    else { detail = '夫妻宫无明显合冲刑害，中性。'; }
    add('dayZhi', '日支夫妻宫', score, 20, verdict, detail, evidence);
  }

  // 4. 纳音五行
  {
    const a = m.day.naYin, b = f.day.naYin;
    const elA = a.replace(/[上中下].*$/, ''), elB = b.replace(/[上中下].*$/, '');
    const ELS = ['金', '木', '水', '火', '土'];
    const rel = WUXING_SHENGKE(ELS.find((e) => elA.includes(e)) || elA, ELS.find((e) => elB.includes(e)) || elB);
    let score = 10, verdict = '中性', detail = '', evidence = [];
    if (rel === '相生' || rel === '被生') { score = 16; verdict = '吉'; detail = `纳音${rel}，传统认为家运相生。`; evidence = [ev('纳音相生', '传统通书·纳音合婚歌（原文待考，按通行口诀）', `${a} ${b}`)]; }
    else if (rel === '相克' || rel === '被克') { score = 6; verdict = '凶'; detail = `纳音${rel}，传统认为需化解。`; evidence = [ev('纳音相克', '传统通书·纳音合婚歌（原文待考）', `${a} ${b}`)]; }
    else { detail = `纳音比和（${a}/${b}），中性。`; }
    add('nayin', '纳音五行', score, 16, verdict, detail, evidence);
  }

  // 5. 五行互补（一方日主之所需，另一方能补）
  {
    const ea = male.dayMasterElement, eb = female.dayMasterElement;
    let score = 12, verdict = '中性', detail = '', evidence = [];
    if (SHENG[ea] === eb || SHENG[eb] === ea) { score = 18; verdict = '吉'; detail = '双方日主五行相生，传统认为互补性强。'; evidence = [ev('五行相生互补', '传统子平通例', `${ea}生${eb}`)]; }
    else if (KE[ea] === eb || KE[eb] === ea) { score = 9; verdict = '凶'; detail = '日主五行相克，传统认为性格易有张力。'; evidence = [ev('五行相克', '传统子平通例', `${ea}克${eb}`)]; }
    else { detail = '五行比和，中性。'; }
    add('elements', '五行互补', score, 18, verdict, detail, evidence);
  }

  // 6. 神煞参考（桃花/红鸾等，简化）
  {
    const a = m.day.zhi, b = f.day.zhi;
    const peach = (z) => ({ '申': '酉', '子': '酉', '辰': '酉', '寅': '卯', '午': '卯', '戌': '卯', '巳': '午', '酉': '午', '丑': '午', '亥': '子', '卯': '子', '未': '子' }[z]);
    let score = 6, verdict = '中性', detail = '', evidence = [];
    if (peach(a) === b || peach(b) === a) { score = 10; verdict = '吉'; detail = '双方日支互为桃花位，传统认为有吸引力（但桃花亦主外缘，宜辩证看）。'; evidence = [ev('桃花互见', '咸池桃花歌（申子辰酉、寅午戌卯、巳酉丑午、亥卯未子）——民俗通说，《协纪辨方书》未收起例，原文待考，流派有异', `${a}见${b}`)]; }
    else { detail = '未见明显的桃花互见，中性。'; }
    add('shensha', '神煞参考', score, 10, verdict, detail, evidence);
  }

  // 7.【新增】月令生肖之家世环境：双方月支（节气月）的六合/三合/冲/害关系，max 10
  //    与「日支夫妻宫」不同：月支代表成长环境/家世背景，故单列。
  {
    const a = m.month.zhi, b = f.month.zhi;
    let score = 5, verdict = '中性', detail = '', evidence = [];
    if (HE6[a] === b) { score = 10; verdict = '吉'; detail = `双方月支六合（${a}${b}），传统认为家世环境相契、双方家庭易融洽。`; evidence = [ev('月支六合', '传统子平合婚通例（民俗参考，流派有异）', `${a}${b}相合`)]; }
    else if (isSanhe(a, b)) { score = 8; verdict = '吉'; detail = `双方月支三合（${a}${b}），家世气场同局。`; evidence = [ev('月支三合', '传统子平合婚通例（民俗参考，流派有异）', `${a}${b}同局`)]; }
    else if (CHONG6[a] === b) { score = 1; verdict = '凶'; detail = `双方月支相冲（${a}${b}），传统认为家世背景差异较大、易有家庭阻力。`; evidence = [ev('月支相冲', '传统子平合婚通例（民俗参考，流派有异）', `${a}${b}相冲`)]; }
    else if (HAI[a] === b) { score = 3; verdict = '凶'; detail = `双方月支相害（${a}${b}），家庭协作易有暗损。`; evidence = [ev('月支相害', '传统子平合婚通例（民俗参考，流派有异）', `${a}${b}相害`)]; }
    else { detail = `双方月支无明显合冲刑害（${a}/${b}），家世环境中性。`; }
    add('monthZhi', '月令家世环境', score, 10, verdict, detail, evidence);
  }

  // 8.【新增】日主强弱互补：双方日主五行在「对方月令」的旺衰（得令/失令），max 8
  //    简化：得令者强、失令者弱；一强一弱为传统所谓互补，两强/两弱各有所忌。
  {
    const maEl = male.dayMasterElement, faEl = female.dayMasterElement;
    const mEl = male.monthEl || ZHI_SEASON_EL[m.month.zhi]; // 男月令五行
    const fEl = female.monthEl || ZHI_SEASON_EL[f.month.zhi]; // 女月令五行
    const mA = wangShuai(maEl, fEl); // 男日主在女月令
    const fA = wangShuai(faEl, mEl); // 女日主在男月令
    const mDe = isDeLing(mA), fDe = isDeLing(fA);
    let score = 4, verdict = '中性', detail = '', evidence = [];
    if (mDe !== fDe) {
      score = 8; verdict = '吉';
      detail = `男日主在女月令${mA}（${mDe ? '得令' : '失令'}）、女日主在男月令${fA}（${fDe ? '得令' : '失令'}），一强一弱，传统认为可互补。`;
      evidence = [ev('日主强弱互补', '传统子平合婚通例（民俗参考，流派有异）', `${mA}/${fA}`)];
    } else if (mDe && fDe) {
      score = 3; verdict = '中性';
      detail = `双方日主在对方月令皆得令（${mA}/${fA}），传统认为两强相持，宜以他项调和。`;
      evidence = [ev('双方得令', '传统子平合婚通例（民俗参考，流派有异）', `${mA}/${fA}`)];
    } else {
      score = 3; verdict = '中性';
      detail = `双方日主在对方月令皆失令（${mA}/${fA}），传统认为均偏弱，宜他项扶助。`;
      evidence = [ev('双方失令', '传统子平合婚通例（民俗参考，流派有异）', `${mA}/${fA}`)];
    }
    add('strength', '日主强弱互补', score, 8, verdict, detail, evidence);
  }

  // 9.【新增】十神互补：双方日主阴阳与五行生克形成的十神关系，max 8
  //    简化：以「对方日干相对于本方日干」的十神取象，一方正官一方正财为传统佳配。
  {
    const a = m.day.gan, b = f.day.gan;
    const shenA = shiShen(a, b); // 男看女
    const shenB = shiShen(b, a); // 女看男
    let score = 4, verdict = '中性', detail = '', evidence = [];
    const goodPairs = ['正官', '正财', '正印', '食神'];
    if (goodPairs.includes(shenA) && goodPairs.includes(shenB)) {
      score = 8; verdict = '吉';
      detail = `男方视女方为「${shenA}」、女方视男方为「${shenB}」，皆属传统所谓和顺之象（正官/正财/正印/食神）。`;
      evidence = [ev('十神相配', '《渊海子平》·十神（正官「阴阳配合成其道」、正财「吾妻之财」、印绶「生我者」、食神「生我财神」；合婚为民俗推演）', `${shenA}/${shenB}`)];
    } else if (shenA === '七杀' || shenA === '伤官' || shenB === '七杀' || shenB === '伤官') {
      score = 2; verdict = '凶';
      detail = `男方视女方为「${shenA}」、女方视男方为「${shenB}」，传统认为偏激之象（七杀/伤官）需调和。`;
      evidence = [ev('十神偏激', '《渊海子平》·十神（「伤官见官，为祸百端」、七杀「身弱无制为七杀」；合婚取象为民俗推演）', `${shenA}/${shenB}`)];
    } else {
      detail = `男方视女方为「${shenA}」、女方视男方为「${shenB}」，中性。`;
      evidence = [ev('十神关系', '《渊海子平》·十神（十神取象定义；合婚为民俗推演，流派有异）', `${shenA}/${shenB}`)];
    }
    add('shiShen', '十神互补', score, 8, verdict, detail, evidence);
  }

  // 10.【新增】神煞合参：天乙贵人、天喜互见（按年支或日支查），max 8
  //     与第6项「桃花互见」区分：本项取天乙贵人、天喜两类吉神互见。
  //     【考据】协纪辨方书卷中辨伪：「红鸾天喜星命家用之亦无紧要……观其起例大抵亦术士所推衍」，
  //     故天喜仅作民俗参考，不作确定性依据；工程未实现红鸾，原注释「红鸾」为笔误，已删。
  {
    const tianyi = (z) => ({ '子': ['丑', '未'], '丑': ['子', '申'], '寅': ['丑', '未'], '卯': ['子', '申'], '辰': ['丑', '未'], '巳': ['寅', '午'], '午': ['寅', '午'], '未': ['子', '申'], '申': ['子', '申'], '酉': ['寅', '午'], '戌': ['丑', '未'], '亥': ['寅', '午'] }[z] || []);
    const tianxi = (z) => ({ '子': '申', '申': '子', '丑': '酉', '酉': '丑', '寅': '戌', '戌': '寅', '卯': '亥', '亥': '卯', '辰': '午', '午': '辰', '巳': '未', '未': '巳' }[z]); // 天喜（年支起，三合对冲取）
    const a = m.year.zhi, b = f.year.zhi; // 以年支（生肖）互见为主
    const ad = m.day.zhi, bd = f.day.zhi; // 日支亦参
    let score = 2, verdict = '中性', detail = '', evidence = [];
    const hits = [];
    if (tianyi(a).includes(b) || tianyi(b).includes(a)) hits.push('天乙贵人互见');
    if (tianyi(ad).includes(bd) || tianyi(bd).includes(ad)) hits.push('日支天乙贵人互见');
    if (tianxi(a) === b || tianxi(b) === a) hits.push('天喜互见');
    if (tianxi(ad) === bd || tianxi(bd) === ad) hits.push('日支天喜互见');
    if (hits.length >= 2) {
      score = 8; verdict = '吉';
      detail = `双方年/日支互见吉神：${hits.join('、')}，传统视为姻缘有助。`;
      evidence = [ev('神煞合参吉', '天乙贵人：传统通例；天喜：《协纪辨方书》辨伪「星命家用之亦无紧要，术士所推衍」，民俗参考', hits.join('、'))];
    } else if (hits.length === 1) {
      score = 5; verdict = '吉';
      detail = `双方年/日支互见吉神：${hits[0]}，略吉。`;
      evidence = [ev('神煞合参吉', '天乙贵人：传统通例；天喜：《协纪辨方书》辨伪「术士所推衍」，民俗参考', hits[0])];
    } else {
      detail = '双方年/日支未见天乙贵人、天喜互见，中性。';
      evidence = [ev('神煞合参', '天乙贵人：传统通例；天喜：《协纪辨方书》辨伪「术士所推衍」，民俗参考', '无吉神互见')];
    }
    add('shenshaPlus', '神煞合参', score, 8, verdict, detail, evidence);
  }

  // 11.【新增】大运同步性：比较双方起运岁数接近程度与大运顺逆是否协调，max 8
  //     传统认为起运岁数相近、大运走势相合者节律同步（民俗参考、流派有异）。
  //     任一方时辰未知或大运无数据时给中性分，detail 说明「时辰未知，大运从略」。
  {
    const mdy = male.daYun || {}, fdy = female.daYun || {};
    const usable = male.dayunQuality !== 'unavailable' && female.dayunQuality !== 'unavailable'
      && mdy.startAge != null && fdy.startAge != null
      && mdy.direction && fdy.direction;
    let score = 4, verdict = '中性', detail = '', evidence = [];
    if (!usable) {
      detail = '时辰未知，大运从略：任一方起运岁数或顺逆不可确定，本维度按中性计。';
      evidence = [ev('大运同步性从略', '传统子平合婚通例（民俗参考，流派有异）', '时辰未知/大运数据缺失')];
    } else {
      const diff = Math.abs(Number(mdy.startAge) - Number(fdy.startAge));
      const sameDir = mdy.direction === fdy.direction;
      // 中性基础 4：起运差≤2 岁 +3、≤5 岁 +1、>5 岁 -1；顺逆相同 +1、相悖 -1；夹在 1-8
      score = 4;
      if (diff <= 2) score += 3;
      else if (diff <= 5) score += 1;
      else score -= 1;
      score += sameDir ? 1 : -1;
      score = Math.max(1, Math.min(8, score));
      verdict = score >= 7 ? '吉' : score <= 3 ? '凶' : '中性';
      detail = `男方起运 ${mdy.startAge} 岁（${mdy.direction}）、女方起运 ${fdy.startAge} 岁（${fdy.direction}），起运岁数相差 ${diff} 岁；大运走势${sameDir ? '同为' + mdy.direction + '，传统认为节律相合' : '一顺一逆，传统认为节律相悖'}。起运岁数按出生至节气交接天数÷3 精确推算（真太阳时可选），非粗法（民俗参考，流派有异）。`;
      evidence = [ev('大运起运与顺逆同步', '传统子平合婚通例（民俗参考，流派有异）', `起运差${diff}岁/${mdy.direction}·${fdy.direction}`)];
    }
    add('dayunSync', '大运同步性', score, 8, verdict, detail, evidence);
  }

  // 12.【新增】五行喜用互补：按双方日主旺衰推断喜用，看一方喜用能否由对方日主五行补益，max 8
  //     身旺喜克泄耗（官杀/食伤/财）、身弱喜生扶（印/比劫）；对方日主五行恰为我方喜用、
  //     或能生扶我方喜用，视为互补加分。仅按旺衰粗推，未计通根透干合化（民俗参考、流派有异）。
  {
    const mYong = male.yongshen || inferYongshen(male.dayMasterElement, male.deLing);
    const fYong = female.yongshen || inferYongshen(female.dayMasterElement, female.deLing);
    // otherEl 直接落入我方喜用，或 otherEl 生扶我方某一喜用五行 → 能补
    const supplies = (yongs, otherEl) =>
      Array.isArray(yongs) && (yongs.includes(otherEl) || yongs.some((ye) => BEISHENG[ye] === otherEl));
    const mSupplied = supplies(mYong, female.dayMasterElement); // 女方日主五行能否补男方喜用
    const fSupplied = supplies(fYong, male.dayMasterElement);   // 男方日主五行能否补女方喜用
    let score = 2, verdict = '中性', detail = '', evidence = [];
    if (mSupplied) score += 3;
    if (fSupplied) score += 3;
    verdict = score >= 7 ? '吉' : '中性'; // 无互补只是不加分，不判为凶
    detail = `男方日主${male.dayMaster}(${male.dayMasterElement})，粗推喜用 ${(mYong || []).join('、') || '未定'}；女方日主${female.dayMaster}(${female.dayMasterElement})，粗推喜用 ${(fYong || []).join('、') || '未定'}。`
      + `女方日主五行${mSupplied ? '能补益男方喜用' : '未能补益男方喜用'}，男方日主五行${fSupplied ? '能补益女方喜用' : '未能补益女方喜用'}，`
      + `${mSupplied && fSupplied ? '双方喜用互为补益' : mSupplied || fSupplied ? '单方得到补益' : '双方喜用未得对方日主五行补益'}。`
      + '喜用仅按日主旺衰粗推，未计通根、透干、合化，须由命理师综合判断（民俗参考，流派有异）。';
    evidence = [ev('五行喜用互补', '传统子平合婚通例（民俗参考，流派有异）',
      `男喜用[${(mYong || []).join('、')}]/女日主${female.dayMasterElement}；女喜用[${(fYong || []).join('、')}]/男日主${male.dayMasterElement}`)];
    add('yongshen', '五行喜用互补', score, 8, verdict, detail, evidence);
  }

  // maxTotal 不再写死，按各维度 maxScore 动态求和（原十维=138，新增两维=16，合计 154）
  const maxTotal = items.reduce((s, i) => s + i.maxScore, 0);
  const raw = items.reduce((s, i) => s + i.score, 0);
  // grade 阈值保持 80/68/52/40 的百分比逻辑（按新总分比例）
  const totalScore = Math.max(0, Math.min(100, Math.round(raw / maxTotal * 100)));
  const grade = totalScore >= 80 ? '上等' : totalScore >= 68 ? '中上' : totalScore >= 52 ? '中等' : totalScore >= 40 ? '中下' : '下等';
  const bad = items.filter((i) => i.verdict === '凶').length;
  const summary = `综合得分 ${totalScore}（${grade}）。${bad >= 2 ? '有多项传统口径显示相冲相克，民俗上认为需多加斟酌；' : bad === 1 ? '有一项传统口径显示不利，可结合其余维度看；' : '各维度传统口径总体和顺。'}本结果仅为民俗文化参考。`;
  const caveats = [
    '合婚各维度传统结论常互相矛盾，本 APP 采用加权汇总并逐项给出依据链，不替用户裁决。',
    '时辰未知会跳过时柱相关维度，评分仅供参考。',
    '纳音、桃花、神煞等条目口诀多口头传承，原文待考、流派有异。',
    '生肖/日支合冲刑害属于民俗 belief，不构成婚恋决策依据。',
    '新增的「月令家世环境」「日主强弱互补」「十神互补」「神煞合参」「大运同步性」「五行喜用互补」六维均为子平合婚民俗简化推演，各派取象与权重差异极大，原文待考，仅作文化参考。',
    '「日主强弱互补」以五行在月令旺衰（旺相休囚死）简化判定，未计通根、透干、合化等，实际强弱须由命理师综合判断。',
    '「大运同步性」的起运岁数已按出生至「节」交接时刻的天数÷3 精确推算（真太阳时可选），非粗法；时辰未知时中性从略（民俗参考，流派有异）。',
    '「五行喜用互补」的喜用神仅按日主旺衰粗推，未计通根、透干、合化、调候等，不可视为命理师定型的喜用结论。'
  ];
  return { totalScore, grade, items, summary, caveats, maxTotal, raw };
}

/** 完整流程：排盘 + 合婚 */
export function matchByProfiles(maleProfile, femaleProfile) {
  const male = paipan(maleProfile);
  const female = paipan(femaleProfile);
  return { male, female, result: match(male, female) };
}

export const Hunyin = {
  paipan, match, matchByProfiles, naYin, kongWang, shiShen,
  wangShuai, ZHI_SEASON_EL, isDeLing, inferYongshen,
  WUXING, ZHI_WUXING, NAYIN
};
export default Hunyin;
