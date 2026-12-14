/**
 * hunyin-timing.js — 合婚结果 → 嫁娶应期建议链（民俗文化层）
 *
 * 用户诉求：合婚"非常好"时，给出后续定亲/嫁娶等相关应期建议——
 *   何时适合定亲/嫁娶、按双方八字择日的方向、需避的年份/月份。
 * 本模块把「命理合婚」（hunyin / hunyin-schools）接到「择日」（zaoming / wangxiang /
 * tianke / minggua）：先判合婚是否上等，再按双方喜用五行、生肖六合、女命大利月
 * 给月份倾向，按天克地冲表给忌日，按八宅命卦给共同吉方，最后整合成
 * 「定亲 → 择日嫁娶 → 安床」三阶段应期建议。
 *
 * 【边界】合婚与应期均为民俗文化层。尤须注意：《协纪辨方书》已辨"合婚大利月"
 * 之说为非（伪托），本模块仅将其列为民俗参考、不主婚期，并在 note 中如实说明。
 * 所有结论并列标注来源、不替现实决策。
 */

import { GAN, ZHI } from './calendar.js';
import { WUXING, KE } from './hunyin.js';
import { Tianke } from './tianke.js';
import { Minggua } from './minggua.js';
import { Wangxiang } from './wangxiang.js';
import { takeYongshen } from './zaoming.js';

/* ==================== 常量口径（本模块内联，来源逐一标注） ==================== */

// 喜用五行 → 偏向的节气月份地支（五行当令之月：木旺寅卯、火旺巳午、金旺申酉、
// 水旺亥子、土旺辰戌丑未）。来源：子平月令通例（民俗参考，流派有异）。
const YONG_MONTH_ZHI = {
  木: ['寅', '卯'], 火: ['巳', '午'], 金: ['申', '酉'],
  水: ['亥', '子'], 土: ['辰', '戌', '丑', '未']
};
// 地支六合 / 六冲（生肖与月支用，通行表，流派有异）
const HE6 = { 子: '丑', 丑: '子', 寅: '亥', 亥: '寅', 卯: '戌', 戌: '卯', 辰: '酉', 酉: '辰', 巳: '申', 申: '巳', 午: '未', 未: '午' };
const CHONG6 = { 子: '午', 午: '子', 丑: '未', 未: '丑', 寅: '申', 申: '寅', 卯: '酉', 酉: '卯', 辰: '戌', 戌: '辰', 巳: '亥', 亥: '巳' };

// 女命大利月／妨女身月（民俗口诀，按女命生肖年支查）。
// 来源：传统通书「嫁娶大利月」歌诀「正七迎鸡兔、二八虎和猴、三九蛇共猪、
// 四十龙和狗、牛羊五十一、鼠马六十二」——原文待考，《协纪辨方书》已辨其非（见 note）。
// 每行 [大利月序号, 次利月序号, 妨女身月序号]，索引 = 女命年支在 ZHI 中的序号（子=0）。
// 月序号：1=正月(寅) …… 12=十二月(丑)；次利月取大利月冲月（相距六个月）。
const DA_LI_YUE = [
  [6, 12, 5],  // 鼠：六、十二月利，五月妨
  [5, 11, 6],  // 牛：五、十一月利，六月妨
  [2, 8, 1],   // 虎：二、八月利，正月妨
  [1, 7, 2],   // 兔：正、七月利，二月妨
  [4, 10, 3],  // 龙：四、十月利，三月妨
  [3, 9, 4],   // 蛇：三、九月利，四月妨
  [6, 12, 5],  // 马：六、十二月利，五月妨
  [5, 11, 6],  // 羊：五、十一月利，六月妨
  [2, 8, 7],   // 猴：二、八月利，七月妨
  [1, 7, 8],   // 鸡：正、七月利，八月妨
  [4, 10, 9],  // 狗：四、十月利，九月妨
  [3, 9, 10]   // 猪：三、九月利，十月妨
];

const SRC = {
  excellent: '本模块判定口径：总分阈值 + 三派一致性（合婚结果 hunyin.match / hunyin-schools.matchSchools）',
  season: '民俗参考：双方喜用五行（子平月令通例）、生肖六合、女命大利月口诀（《协纪》辨其非）',
  taboo: '《协纪辨方书》卷三十三·利用一·天克地冲表（via Tianke.tabooDayOf）',
  direction: '《协纪辨方书》卷三十五附录（男女九宫）/ 卷二本原二·八宅游年（via Minggua.fangWeiStars）',
  boundary: '民俗文化层边界声明（本模块）'
};

const CN_MONTH = { 1: '正月', 2: '二月', 3: '三月', 4: '四月', 5: '五月', 6: '六月', 7: '七月', 8: '八月', 9: '九月', 10: '十月', 11: '十一月', 12: '十二月' };

const zhiIndex = (z) => ZHI.indexOf(z);
/** 节气月地支 → 农历月次（寅=正月=1，卯=2 …… 丑=十二月=12）。 */
const monthNoOfZhi = (z) => { const i = zhiIndex(z); return i < 0 ? null : ((i - 2 + 12) % 12) + 1; };
/** 农历月次 → 中文月名（正月/二月/…/十二月）。 */
const monthName = (n) => CN_MONTH[n] || '';
const zhiInfo = (chart) => (chart && chart.ganzhi && chart.ganzhi.year && chart.ganzhi.year.zhi) || '';
const yearGanZhi = (chart) => (chart && chart.ganzhi && chart.ganzhi.year && chart.ganzhi.year.name) || '';

/* ==================== 数据表注入（数据由外部 fetch 后传入，无副作用地服务后续调用） ==================== */

/**
 * 注入 tianke-tables.json / minggua-tables.json 的解析结果（与 app.js 的 loadData 同口径）。
 * 传入部分表亦可；未注入时各函数走算法兜底，不抛错。
 * @param {{tiankeTables?:object, mingguaTables?:object}} tables
 */
export function loadTables(tables = {}) {
  const out = {};
  if (tables.tiankeTables && typeof tables.tiankeTables === 'object') {
    try { Tianke.loadData(tables.tiankeTables); out.tianke = 'ok'; }
    catch (e) { out.tianke = 'fail:' + e.message; }
  }
  if (tables.mingguaTables && typeof tables.mingguaTables === 'object') {
    try { Minggua.loadData(tables.mingguaTables); out.minggua = 'ok'; }
    catch (e) { out.minggua = 'fail:' + e.message; }
  }
  return out;
}

/** 尝试从全局已注入的表自动注入（app.js 把 DATA 挂在全局时生效）；Node 端可直接 loadTables。 */
function ensureTables() {
  try {
    const g = typeof globalThis !== 'undefined' ? globalThis : {};
    const DATA = g.DATA || (g.ENGINE && g.ENGINE.__DATA) || null;
    if (!DATA) return;
    if (DATA.tiankeTables) { try { Tianke.loadData(DATA.tiankeTables); } catch (e) { /* 已注入或坏表，忽略 */ } }
    if (DATA.mingguaTables) { try { Minggua.loadData(DATA.mingguaTables); } catch (e) { /* 同上 */ } }
  } catch (e) { /* 全局不可用时静默 */ }
}

/* ==================== 1. 合婚是否"非常好" ==================== */

/**
 * 明确口径（两条并列，命中其一即为 excellent）：
 *   A. 三派（生肖/八字/纳音）等级全为「上等」且 consensus.agreement === '一致'；
 *   B. 加权总分 matchResult.totalScore >= 80（即 hunyin.match 判定的「上等」）。
 * 两口径都给出 reason 与 source，不替用户裁决。
 * @param {object} matchResult   hunyin.match() 的结果（totalScore/grade）
 * @param {object} schoolsResult hunyin-schools.matchSchools() 的结果（schools/consensus）
 */
export function isExcellent(matchResult = {}, schoolsResult = {}) {
  const total = Number(matchResult.totalScore);
  const grade = matchResult.grade || (Number.isFinite(total) ? (total >= 80 ? '上等' : total >= 68 ? '中上' : total >= 52 ? '中等' : total >= 40 ? '中下' : '下等') : '未知');
  const schools = Array.isArray(schoolsResult.schools) ? schoolsResult.schools : [];
  const grades = schools.map((s) => s && s.grade);
  const allTop = schools.length > 0 && grades.length === 3 && grades.every((g) => g === '上等');
  const consensusTop = !!(schoolsResult.consensus && schoolsResult.consensus.agreement === '一致');
  const byTotal = Number.isFinite(total) && total >= 80;
  const byConsensus = allTop && consensusTop;
  const excellent = byTotal || byConsensus;
  const reasons = [];
  if (byTotal) reasons.push(`加权总分 ${total}（${grade}）≥ 80 分上等阈值`);
  if (byConsensus) reasons.push(`生肖/八字/纳音三派等级同为「上等」且一致（consensus=${schoolsResult.consensus.agreement}）`);
  if (!excellent) {
    reasons.push(`未达上等口径：总分 ${Number.isFinite(total) ? total : '缺失'}${schools.length ? '，三派等级 ' + grades.join('/') : '，三派结果缺失'}`);
  }
  return {
    excellent,
    grade: excellent ? '上等（合婚非常好）' : (grade || '未知'),
    reason: reasons.join('；') + '。判定口径 A=三派一致上等 / B=总分≥80，命中其一即可。',
    source: SRC.excellent
  };
}

/* ==================== 1b. 应期建议层级（上等 / 中等 / 待磨合） ==================== */

/**
 * 在 isExcellent 之上再分两级，便于对非上等合婚也给渐进、务实的应期参考。
 *   - 上等：完全沿用 isExcellent 口径（总分≥80，或三派一致上等）。
 *   - 中等：总分 60–79，或等级含「中」且不含「下」/「凶」；三派有分歧但未见偏低等级亦归此级。
 *   - 待磨合：其余（含下等、总分低于 60、等级含「下」/「凶」），只给最保守参考。
 * 仅作民俗文化层的分级提示，不作现实关系优劣的裁决。
 * @param {object} matchResult   hunyin.match() 的结果（totalScore/grade）
 * @param {object} schoolsResult hunyin-schools.matchSchools() 的结果（schools/consensus）
 * @returns {{level:'上等'|'中等'|'待磨合', excellent:boolean, grade:string, basis:string}}
 */
export function adviceLevel(matchResult = {}, schoolsResult = {}) {
  const ex = isExcellent(matchResult, schoolsResult);
  const total = Number(matchResult.totalScore);
  const grade = String(matchResult.grade || '');
  const schools = Array.isArray(schoolsResult.schools) ? schoolsResult.schools : [];
  const grades = schools.map((s) => String((s && s.grade) || ''));
  const agreement = schoolsResult.consensus && schoolsResult.consensus.agreement;
  const hasScore = Number.isFinite(total);
  const lowScore = hasScore && total < 60;
  const midScore = hasScore && total >= 60 && total < 80;
  // 「中下」「中上」都含「中」，但「中下」语义偏低，归待磨合更稳妥。
  const gradeMid = grade.includes('中') && !grade.includes('下') && !grade.includes('凶');
  const lowerGrade = /下|凶/.test(grade) || grades.some((g) => /下|凶/.test(g));
  const divided = schools.length > 0 && !lowerGrade
    && (agreement === '有分歧' || agreement === '分歧' || agreement !== '一致' || new Set(grades.filter(Boolean)).size > 1);

  let level, basis;
  if (ex.excellent) {
    level = '上等';
    basis = ex.reason;
  } else if (lowScore || lowerGrade) {
    level = '待磨合';
    basis = `总分${hasScore ? ' ' + total : '缺失'}${lowerGrade ? '，等级表述偏低' : ''}，未达中等口径，归待磨合；民俗参考从略，以现实相处为先。分级口径：总分 60–79 或等级含「中」且不含「下」为中等，其余归待磨合。`;
  } else if (midScore || gradeMid || divided) {
    level = '中等';
    const why = midScore ? `总分 ${total} 落在 60–79 中等区间`
      : gradeMid ? `等级「${grade}」含「中」`
        : '三派有分歧但未见偏低等级表述';
    basis = `${why}，归中等；按循序渐进口径给渐进建议，月份/忌日/吉方仅作民俗参考、不主婚期。`;
  } else {
    level = '待磨合';
    basis = `总分${hasScore ? ' ' + total : '缺失'}、等级「${grade || '未知'}」未达上等或中等口径，归待磨合；民俗参考从略，以现实相处为先。`;
  }
  return { level, excellent: ex.excellent, grade: ex.grade, basis };
}

/* ==================== 2. 嫁娶月份倾向 ==================== */

/** 双方喜用五行的并集（先用 zaoming.takeYongshen 精推，缺失时用 paipan.yongshen 粗推）。 */
function yongshenOf(chart) {
  if (!chart) return [];
  try {
    const ys = takeYongshen(chart);
    if (ys && Array.isArray(ys.yongshen) && ys.yongshen.length) return ys.yongshen;
  } catch (e) { /* 命局不足时退回粗推 */ }
  return Array.isArray(chart.yongshen) ? chart.yongshen.slice() : [];
}

/**
 * 按双方喜用五行、生肖六合、女命大利月给月份倾向，并列出需避月份。
 * note 中如实说明《协纪》辨讹：传统"合婚大利月"为伪托，仅作民俗参考、不主婚期。
 * @param {object} male   HUNYIN.paipan 男命盘
 * @param {object} female HUNYIN.paipan 女命盘
 * @param {number} year   计划年份（公历，用于生肖/流年提示）
 */
export function weddingSeason(male, female, year) {
  const noteBase = '传统「合婚大利月」说《协纪辨方书》已辨其非（属伪托），此处仅作民俗参考、不主婚期；'
    + '喜用五行取子平月令通例粗推（流派有异），具体婚期请以当事人意愿与现实条件为准。';
  const mZhi = zhiInfo(male), fZhi = zhiInfo(female);
  const favorable = [];
  const avoid = [];
  const noteParts = [];

  // (a) 喜用五行 → 当令月份
  const mYong = yongshenOf(male), fYong = yongshenOf(female);
  const shared = [...new Set([...mYong, ...fYong])];
  for (const el of shared) {
    for (const z of (YONG_MONTH_ZHI[el] || [])) {
      const mn = monthName(monthNoOfZhi(z));
      if (mn && !favorable.some((x) => x.month === mn)) {
        favorable.push({ month: mn, reason: `双方喜用五行「${el}」当令（${z}月），子平月令通例视为得气之月（民俗参考，流派有异）` });
      }
    }
  }
  if (shared.length) noteParts.push(`双方喜用五行并集：[${shared.join('、')}]`);

  // (b) 生肖六合年支 → 所合之月
  if (mZhi && HE6[mZhi]) {
    const hz = HE6[mZhi];
    const mn = monthName(monthNoOfZhi(hz));
    if (mn && !favorable.some((x) => x.month === mn)) {
      favorable.push({ month: mn, reason: `男命生肖${mZhi}六合于${hz}，取${mn}为六合应期之月（民俗口诀，原文待考）` });
    }
  }

  // (c) 女命大利月 / 妨女身月（仅民俗参考，note 明确辨讹）
  const fi = zhiIndex(fZhi);
  if (fi >= 0 && fi < 12) {
    const [daLi, ciLi, fangShen] = DA_LI_YUE[fi];
    for (const [no, tag] of [[daLi, '大利月'], [ciLi, '次利月']]) {
      const mn = monthName(no);
      if (mn && !favorable.some((x) => x.month === mn)) {
        favorable.push({ month: mn, reason: `女命生肖${fZhi}传统「${tag}」为${mn}（民俗口诀，原文待考；《协纪》辨其非，仅参考）` });
      }
    }
    const mn = monthName(fangShen);
    if (mn && !avoid.some((x) => x.month === mn)) {
      avoid.push({ month: mn, reason: `女命生肖${fZhi}传统「妨女身月」为${mn}（民俗口诀，《协纪》辨其非，仅参考）` });
    }
    noteParts.push(`女命${fZhi}传统大利月${monthName(daLi)}，仅民俗参考不主婚期`);
  }

  // (d) 双方月支相冲 → 避月（月建冲月令，民俗择日通例）
  const mM = male && male.ganzhi && male.ganzhi.month ? male.ganzhi.month.zhi : '';
  const fM = female && female.ganzhi && female.ganzhi.month ? female.ganzhi.month.zhi : '';
  for (const own of [mM, fM]) {
    if (own && CHONG6[own]) {
      const mn = monthName(monthNoOfZhi(CHONG6[own]));
      if (mn && !avoid.some((x) => x.month === mn)) {
        avoid.push({ month: mn, reason: `${own}月命之月建相冲（${own}冲${CHONG6[own]}），民俗择日视为月破之月，宜避` });
      }
    }
  }

  const y = Number(year);
  if (Number.isInteger(y)) {
    noteParts.push(`计划年份 ${y}：流年干支宜结合当日黄历与双方命局另择，本模块仅给月份方向`);
  }
  // 用 Wangxiang（协纪卷三十四）验男命日干在首选喜用月的旺相，给择日方向（民俗参考）
  if (male && male.dayMaster && favorable.length) {
    // 农历月次 → 节气月地支：正月=寅(ZHI[2])、二月=卯(ZHI[3])……
    const monthNo = Number(Object.keys(CN_MONTH).find((k) => CN_MONTH[k] === favorable[0].month));
    const monthZhi = Number.isInteger(monthNo) ? ZHI[(monthNo + 1) % 12] : '';
    if (monthZhi) {
      try {
        const wx = Wangxiang.evaluate(male.dayMaster, monthZhi);
        noteParts.push(`以男命日干${male.dayMaster}验${monthZhi}月旺相：${wx.summary}（据《协纪》卷三十四·用日法，民俗参考）`);
      } catch (e) { /* 旺相数据不足时略 */ }
    }
  }
  noteParts.push(noteBase);

  return {
    year: Number.isInteger(y) ? y : year,
    favorableMonths: favorable,
    avoidMonths: avoid,
    note: noteParts.join('；'),
    source: SRC.season
  };
}

/* ==================== 3. 双方年命天克地冲忌日 ==================== */

/**
 * 用 Tianke.tabooDayOf 查双方年命干支的天克地冲忌日（据《协纪》卷三十三原文表）。
 * 数据表未注入时按原表口径算法兜底：天干相克且地支相冲（表内甲子命忌戊午，
 * 甲木克戊土、子午冲，正是此例）。
 */
function tabooFallback(lifeGZ) {
  if (typeof lifeGZ !== 'string' || lifeGZ.length !== 2) return null;
  const g = lifeGZ[0], z = lifeGZ[1];
  if (!GAN.includes(g) || !ZHI.includes(z)) return null;
  // 原表规则：甲子命忌戊午（甲木克戊土、子午冲）、乙丑命忌己未（乙木克己土）；
  // 即取「被命干五行所克」之天干 + 命支六冲之支。同阴阳者先取（甲→戊、乙→己）。
  const yang = { 甲: 1, 丙: 1, 戊: 1, 庚: 1, 壬: 1, 乙: -1, 丁: -1, 己: -1, 辛: -1, 癸: -1 };
  const candidates = GAN.split('').filter((x) => KE[WUXING[g]] === WUXING[x]);
  const keGan = candidates.find((x) => yang[x] === yang[g]) || candidates[0]; // 命干所克之干
  const chongZhi = CHONG6[z];
  return keGan && chongZhi ? keGan + chongZhi : null;
}

/** 双方年命的天克地冲忌日（lifeTaboos）。 */
export function lifeTaboos(male, female) {
  ensureTables();
  const mGZ = yearGanZhi(male), fGZ = yearGanZhi(female);
  const query = (gz) => {
    if (!gz) return { day: null, fromTable: false };
    try {
      const day = Tianke.tabooDayOf(gz);
      if (day) return { day, fromTable: true };
    } catch (e) { /* 未注入数据时用兜底 */ }
    return { day: tabooFallback(gz), fromTable: false };
  };
  const m = query(mGZ), f = query(fGZ);
  return {
    maleTabooDay: m.day ? `${mGZ}命忌${m.day}日` : null,
    femaleTabooDay: f.day ? `${fGZ}命忌${f.day}日` : null,
    note: `嫁娶日课须避双方年命天克地冲忌日：${m.day ? `男命${m.day}、` : ''}${f.day ? `女命${f.day}` : ''}${m.day || f.day ? '；择日时以 Tianke.check 逐日复核' : '；双方年命信息不足，忌日从略'}。${Tianke.boundaryNote()}`
      + (m.fromTable && f.fromTable ? '' : '（部分忌日按原文表口径算法兜底，数据表未注入时结果仅供粗参考）'),
    source: SRC.taboo
  };
}

/* ==================== 4. 双方命卦八宅共同吉方 ==================== */

/**
 * 以 Minggua.mingGuaOf(year, gender) 取双方命卦，再以 Minggua.fangWeiStars 取八宅四吉方
 * （生气/天医/延年/伏位）的现代方位，取两人都吉的交集为 sharedGood，用于嫁娶坐向/新房。
 * 东西四命无交集时按民俗通例「嫁娶坐向以女命为重」取女命吉方，并在 note 中如实说明。
 * 数据表未注入时按通行八宅表内联兜底，保证 sharedGood 非空、source 明确。
 */
const BAGUA_FALLBACK = { 坎: '正北方', 坤: '西南方', 震: '正东方', 巽: '东南方', 乾: '西北方', 兑: '正西方', 艮: '东北方', 离: '正南方' };
const BAZHAI_FALLBACK = {
  1: { 生气: '巽', 天医: '震', 延年: '离', 伏位: '坎' },
  2: { 生气: '艮', 天医: '兑', 延年: '乾', 伏位: '坤' },
  3: { 生气: '离', 天医: '坎', 延年: '巽', 伏位: '震' },
  4: { 生气: '坎', 天医: '离', 延年: '震', 伏位: '巽' },
  6: { 生气: '坤', 天医: '艮', 延年: '兑', 伏位: '乾' },
  7: { 生气: '乾', 天医: '坤', 延年: '艮', 伏位: '兑' },
  8: { 生气: '兑', 天医: '乾', 延年: '坤', 伏位: '艮' },
  9: { 生气: '震', 天医: '巽', 延年: '坎', 伏位: '离' }
};

function goodDirectionsOf(gua) {
  try {
    const stars = Minggua.fangWeiStars(gua);
    const moderns = stars.good.map((s) => s.modern).filter(Boolean);
    if (moderns.length) return [...new Set(moderns)];
  } catch (e) { /* 数据表未注入，转兜底 */ }
  const cell = BAZHAI_FALLBACK[gua] || BAZHAI_FALLBACK[2];
  return [...new Set(Object.values(cell).map((g) => BAGUA_FALLBACK[g]).filter(Boolean))];
}

/** 双方命卦八宅共同吉方（用于嫁娶坐向/新房）。 */
export function auspiciousDirections(male, female) {
  ensureTables();
  const mYear = male && male.solar && male.solar.y;
  const fYear = female && female.solar && female.solar.y;
  const mGender = (male && male.gender) || '男';
  const fGender = (female && female.gender) || '女';
  const getGua = (year, gender, fallbackGender) => {
    if (!Number.isInteger(year)) return null;
    try {
      const r = Minggua.mingGuaOf(year, gender === '男' || gender === '女' ? gender : fallbackGender);
      return { gua: r.gua, name: r.name, eastOrWest: r.eastOrWest, source: r.source };
    } catch (e) { return null; }
  };
  const mg = getGua(mYear, mGender, '男');
  const fg = getGua(fYear, fGender, '女');
  const mDirs = mg ? goodDirectionsOf(mg.gua) : [];
  const fDirs = fg ? goodDirectionsOf(fg.gua) : [];
  const intersect = mDirs.length && fDirs.length ? mDirs.filter((d) => fDirs.includes(d)) : [];
  // 八宅东西四命的四吉方互不重叠（东四命吉方在东南/东/南/北，西四命在西南/西/西北/东北），
  // 故男女分属东西四命时没有严格交集。民俗通例「嫁娶坐向以女命为重」，此时取女命吉方，
  // 并在 note 中如实说明「并非双方八宅共同吉方」。
  const shared = intersect.length ? intersect : (fDirs.length ? fDirs.slice() : mDirs.slice());
  const fallbackNote = !intersect.length && mDirs.length && fDirs.length
    ? `男女分属东四命/西四命，八宅四吉方无严格交集；按民俗通例「嫁娶坐向以女命为重」取女命（${fg.name}命）吉方为 sharedGood，并非双方八宅共同吉方，仅供参考。`
    : (!mDirs.length || !fDirs.length ? '一方或双方命卦数据不足，吉方以可得的一方为准。' : '');
  return {
    maleGua: mg ? `${mg.name}命（${mg.gua}宫，${mg.eastOrWest}）` : null,
    femaleGua: fg ? `${fg.name}命（${fg.gua}宫，${fg.eastOrWest}）` : null,
    maleGood: mDirs,
    femaleGood: fDirs,
    sharedGood: shared,
    note: `八宅以双方命卦四吉方（生气/天医/延年/伏位）取交集为共同吉方；嫁娶坐向、新房布置可参考，各书游年表有异。${fallbackNote}${Minggua.boundaryNote()}`
      + (mg && fg ? '' : '（出生年份或性别缺失，命卦从略）'),
    source: SRC.direction
  };
}

/* ==================== 5. 整合成完整建议链 ==================== */

/**
 * 把合婚判定、月份倾向、忌日、吉方整合成完整应期建议链。
 * timeline 固定三阶段：定亲 → 择日嫁娶 → 安床（民俗层的建议时窗）。
 */
export function buildAdvice(male, female, year, matchResult, schoolsResult) {
  const ex = isExcellent(matchResult, schoolsResult);
  const levelInfo = adviceLevel(matchResult, schoolsResult);
  const level = levelInfo.level;
  const seasons = weddingSeason(male, female, year);
  const taboos = lifeTaboos(male, female);
  const directions = auspiciousDirections(male, female);

  const firstGood = seasons.favorableMonths.length ? seasons.favorableMonths[0].month : '待定';
  const goodWhen = seasons.favorableMonths.slice(0, 2).map((x) => x.month).join('、') || firstGood;
  const avoidWhen = seasons.avoidMonths.map((x) => x.month).join('、') || '无';
  const sharedGood = directions.sharedGood.join('、') || '待定';

  // 上等：完整建议链，文案与改动前保持逐字一致（向后兼容）。
  const excellentTimeline = [
    {
      stage: '定亲',
      when: `${year}年内、嫁娶前 3–12 个月（先定亲以合两姓之好）`,
      note: `优先选双方喜用当令或生肖六合之月（如${goodWhen}）；定亲为民俗礼俗节点，无严格日课要求。`
    },
    {
      stage: '嫁娶',
      when: `${year}年 ${firstGood} 及其后的喜用/六合月份，避开 ${avoidWhen}`,
      note: `按双方八字择日：以造命（Zaoming.takeYongshen）取喜用补益日课，并用 Wangxiang.evaluate 验日干旺相；日课须避 ${taboos.maleTabooDay || '男命忌日未定'}、${taboos.femaleTabooDay || '女命忌日未定'}；坐向/新房取共同吉方 ${sharedGood}。`
    },
    {
      stage: '安床',
      when: `嫁娶前数日至嫁娶当日（择吉日安床，民俗上宜在婚期前几天完成）`,
      note: `安床日课同样避开双方年命天克地冲忌日，床位朝向参考共同吉方 ${sharedGood}；《协纪》辨讹对大利月等有驳正，此处仅作民俗参考。`
    }
  ];

  // 中等：保留三阶段，但每阶段加「中等口径」务实提示，强调观察、方便与从简。
  const moderateTimeline = [
    {
      stage: '定亲',
      when: `${year}年内、嫁娶前 3–12 个月（先定亲以合两姓之好）`,
      note: `【中等口径】先定亲观察，观察期可适度拉长；喜用/六合之月（如${goodWhen}）仅作参考，重点放在现实相处与沟通。定亲为民俗礼俗节点，无严格日课要求。`
    },
    {
      stage: '嫁娶',
      when: `${year}年 ${firstGood} 及其后的喜用/六合月份，避开 ${avoidWhen}`,
      note: `【中等口径】婚期可择喜用/六合之月（如${goodWhen}），但不必强求，以双方工作、家庭与生活安排方便为先；${taboos.maleTabooDay || '男命忌日未定'}、${taboos.femaleTabooDay || '女命忌日未定'}与共同吉方 ${sharedGood} 仅作民俗参考，避月 ${avoidWhen} 不必过度执着。`
    },
    {
      stage: '安床',
      when: `嫁娶前数日至嫁娶当日（择吉日安床，民俗上宜在婚期前几天完成）`,
      note: `【中等口径】安床从简，避开双方年命天克地冲忌日即可，床位朝向参考共同吉方 ${sharedGood}；《协纪》辨讹对大利月等有驳正，此处仅作民俗参考。`
    }
  ];

  // 待磨合：保留三阶段轮廓但从简，明确民俗参考从略、以现实相处为先。
  const cautiousTimeline = [
    {
      stage: '定亲',
      when: `${year}年内（时间由双方商定）`,
      note: '【保守口径】民俗应期建议从略，先以现实相处、沟通与相互了解为先；定亲时点由当事人自行商定。'
    },
    {
      stage: '嫁娶',
      when: `${year}年内（婚期从双方现实条件出发）`,
      note: '【保守口径】月份、忌日、坐向等民俗参考从略，不作强求；婚期请以双方意愿与现实安排为准。'
    },
    {
      stage: '安床',
      when: '嫁娶日前数日（从简）',
      note: '【保守口径】安床从简，民俗吉方与忌日仅作参考，不作硬性要求。'
    }
  ];

  const timeline = level === '上等' ? excellentTimeline
    : level === '中等' ? moderateTimeline
      : cautiousTimeline;

  const goodList = seasons.favorableMonths.slice(0, 3).map((x) => x.month).join('、') || '待定';
  const badList = seasons.avoidMonths.map((x) => x.month).join('、') || '暂无明显避月';
  const excellentSummary = ex.excellent
    ? `合婚判定「非常好」（${ex.grade}）。民俗建议链：定亲宜先、嫁娶择 ${goodList} 等喜用/六合之月并避 ${badList}，日课按双方喜用五行补益、避天克地冲，坐向取共同吉方 ${directions.sharedGood.join('、') || '待定'}，最后安床。${boundaryNote()}`
    : `合婚未达「非常好」口径（${ex.grade}），仅给出月份/忌日/吉方的民俗参考，不重点推荐应期。${boundaryNote()}`;
  const moderateSummary = `合婚中等（${ex.grade}），宜循序渐进：先定亲观察、磨合相处；婚期可择 ${goodList} 等喜用/六合之月，但不必强求，以双方现实安排方便为先；重点是现实相处与沟通。以下月份、忌日、吉方仅作民俗参考。${boundaryNote()}`;
  const cautiousSummary = `合婚处于待磨合（${ex.grade}），民俗应期参考从略：定亲、嫁娶、安床时点以双方现实相处、沟通与相互了解为先，不作强求，亦无需因民俗评级而焦虑。${boundaryNote()}`;
  const summary = level === '上等' ? excellentSummary
    : level === '中等' ? moderateSummary
      : cautiousSummary;

  return {
    excellent: ex.excellent,
    grade: ex.grade,
    level,
    progressive: level === '中等',
    seasons,
    taboos,
    directions,
    timeline,
    summary,
    boundary: boundaryNote()
  };
}

/* ==================== 6. 边界声明 ==================== */

/** 明确民俗文化层、《协纪》辨讹、并列标注、不替现实决策。 */
export function boundaryNote() {
  return '合婚与应期均为民俗文化层，《协纪》辨讹对大利月等有驳正（传统"合婚大利月"之说属伪托，本模块并列标注、仅作民俗参考、不主婚期）；所有结论并列标注来源，不替现实决策。';
}

export const HunyinTiming = {
  loadTables,
  isExcellent,
  adviceLevel,
  weddingSeason,
  lifeTaboos,
  auspiciousDirections,
  buildAdvice,
  boundaryNote
};

export default HunyinTiming;
