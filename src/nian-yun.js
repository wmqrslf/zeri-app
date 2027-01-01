/**
 * nian-yun.js — 全年运程（流年总论 + 十二节气月逐月运程，子平通例，文化层纯函数）
 *
 * 【依据】子平通例：流年干支按立春换年（与 da-yun-liunian.js 同口径）；月干支按节气（五虎遁，
 *   与 calendar.ganzhiMonthIndex 同款公式）；月令旺相休囚据《协纪辨方书》卷三十四·用日法
 *   （wangxiang.dayGanState）；十神据《渊海子平》·十神（hunyin.shiShen）；地支合冲刑害为通行表
 *   （yingqi.js 导出）。纳音为六十甲子通行表。
 * 【口径】流年总论：流年干十神、流年支与命局四柱的值太岁/冲太岁/合/刑害、流年五行与喜用忌神损益
 *   （口径同 DaYunLiunian）。逐月：月干十神、月支与流年支及命局支的合冲刑害、月令旺相、月五行喜忌，
 *   合成评分与白话判词（判词+依据+建议）。
 * 【边界】各派对大运流年应期与体用细则有异，评分权重为本模块结构化口径，非确定性预测；
 *   闰月/节气交接时刻由天文引擎（定气）计算。术数文化层，不构成现实决策依据。
 */

import { shiShen } from './hunyin.js';
import { LIUHE, CHONG, HAI, XING, WUHE } from './yingqi.js';
import { solarTermsUT, dateFromJDWithTZ, CHINA_TZ } from './astro.js';
import { dayGanState } from './wangxiang.js';

const GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const GAN_WX = { '甲': '木', '乙': '木', '丙': '火', '丁': '火', '戊': '土', '己': '土', '庚': '金', '辛': '金', '壬': '水', '癸': '水' };
const ZHI_WX = { '子': '水', '丑': '土', '寅': '木', '卯': '木', '辰': '土', '巳': '火', '午': '火', '未': '土', '申': '金', '酉': '金', '戌': '土', '亥': '水' };

// 六十甲子纳音（通行表，30对）
const NAYIN = [
  '海中金', '炉中火', '大林木', '路旁土', '剑锋金', '山头火', '涧下水', '城头土', '白蜡金', '杨柳木',
  '泉中水', '屋上土', '霹雳火', '松柏木', '长流水', '沙中金', '山下火', '平地木', '壁上土', '金箔金',
  '覆灯火', '天河水', '大驿土', '钗钏金', '桑柘木', '大溪水', '沙中土', '天上火', '石榴木', '大海水'
];
function nayin(ganZhi) {
  const G = ['甲','乙','丙','丁','戊','己','庚','辛','壬','癸'];
  const Z = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
  const i = G.indexOf(ganZhi[0]), j = Z.indexOf(ganZhi[1]);
  if (i < 0 || j < 0 || i % 2 !== j % 2) return '';
  for (let n = 0; n < 60; n++) {
    if (n % 10 === i && n % 12 === j) return NAYIN[Math.floor(n / 2)] || '';
  }
  return '';
}

function mod(a, b) { return ((a % b) + b) % b; }
function inPairs(a, b, pairs) { return pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a)); }

/** 地支关系（优先级：冲>刑>害>合），返回 {type, note} */
export function zhiRel(a, b) {
  if (!a || !b) return null;
  if (a === b) return { type: '值', note: `${a}值太岁（同支）` };
  if (inPairs(a, b, CHONG)) return { type: '冲', note: `${a}${b}六冲` };
  const xingPair = XING.find((p) => p.includes(a) && p.includes(b) && a !== b && p.length === 3);
  if (xingPair) return { type: '刑', note: `${a}${b}相刑（${xingPair.join('')} ${xingPair[0] === '寅' ? '无恩' : '恃势'}之刑）` };
  // 自刑（辰午酉亥同支）已在 a===b 值太岁分支截获，不单独判
  if (a === '子' && b === '卯') return { type: '刑', note: '子卯相刑（无礼之刑）' };
  if (inPairs(a, b, HAI)) return { type: '害', note: `${a}${b}相害` };
  if (inPairs(a, b, LIUHE)) return { type: '合', note: `${a}${b}六合` };
  return null;
}
function ganHe(a, b) { return inPairs(a, b, WUHE) ? `${a}${b}五合` : null; }

/** 十神吉凶归类（子平取象，用于评分） */
function shiShenScore(shen) {
  const good = ['正官', '正财', '正印', '食神', '偏财'];
  const bad = ['七杀', '伤官', '劫财'];
  if (good.includes(shen)) return { v: 3, tag: '吉神' };
  if (bad.includes(shen)) return { v: -3, tag: '凶神' };
  return { v: 0, tag: '平神' }; // 偏印/比肩
}

/** 命局四柱地支提取（chart.ganzhi.*.name 末字） */
function chartZhis(chart) {
  const g = chart.ganzhi || {};
  return ['year', 'month', 'day', 'hour'].map((k) => {
    const name = g[k] && g[k].name;
    return name ? name.slice(-1) : '';
  }).filter(Boolean);
}

/** 流年干支（立春换年）：targetYear 立春后即 targetYear 年干支 */
function liuNianGanzhi(year) {
  const gi = mod(year - 4, 10);
  const zi = mod(year - 4, 12);
  return { gi, zi, gz: GAN[gi] + ZHI[zi] };
}

/**
 * 全年运程：chart（Hunyin.paipan 结果）+ 目标流年（公历年，立春换年）。
 * 返回 {known, liuNian, months[12], summary, boundary}
 */
export function nianYunOf(chart, targetYear, opts = {}) {
  const tz = Number.isFinite(Number(opts.tz)) ? Number(opts.tz) : CHINA_TZ;
  if (!chart || !chart.ganzhi || !chart.dayMaster) return { known: false, note: '需八字排盘结果（命局四柱与日主）。' };
  const g = chart.ganzhi;
  const dayGan = String(chart.dayMaster || '')[0];
  if (!GAN_WX[dayGan]) return { known: false, note: '日主天干无法解析。' };
  const chartZ = chartZhis(chart);
  const yongSet = new Set((chart.yongshen || []).filter((x) => typeof x === 'string' && ZHI_WX[x]));
  const jiSet = new Set((chart.jishen || []).filter((x) => typeof x === 'string' && ZHI_WX[x]));

  // 流年（立春换年）
  const ln = liuNianGanzhi(targetYear);
  const lnShiShen = shiShen(dayGan, GAN[ln.gi]);
  // 流年支与命局四柱关系（按关系去重）
  const lnRelRaw = chartZ.map((z) => ({ zhi: z, rel: zhiRel(z, ZHI[ln.zi]) })).filter((x) => x.rel);
  const seenRel = new Set();
  const lnRel = lnRelRaw.filter((x) => { const k = x.rel.note; if (seenRel.has(k)) return false; seenRel.add(k); return true; });
  const zhiTaiSui = chartZ.includes(ZHI[ln.zi]);
  const chongTaiSui = chartZ.some((z) => inPairs(z, ZHI[ln.zi], CHONG));
  const lnWx = GAN_WX[GAN[ln.gi]];
  const lnYong = yongSet.has(lnWx) ? '喜' : jiSet.has(lnWx) ? '忌' : '中';

  // 太岁总论判词
  const lnScoreBase = (lnYong === '喜' ? 6 : lnYong === '忌' ? -6 : 0) + shiShenScore(lnShiShen).v
    - (chongTaiSui ? 6 : 0) + (zhiTaiSui ? -2 : 0)
    + (lnRel.some((x) => x.rel.type === '合') ? 3 : 0);
  const lnVerdict = lnScoreBase >= 5 ? '吉' : lnScoreBase >= 0 ? '平' : '慎';
  const lnSummary = `${targetYear} 年为${ln.gz}年（纳音${nayin(ln.gz)}），流年${GAN[ln.gi]}干为日主之${lnShiShen}（${shiShenScore(lnShiShen).tag}），流年五行属${lnWx}，于喜用为「${lnYong}」` +
    (zhiTaiSui ? '；命局年支值太岁，传统视为本命年，宜稳不宜进' : '') +
    (chongTaiSui ? '；命局有支冲太岁，传统视为冲太岁之年，宜守不宜攻' : '') +
    (lnRel.length ? `；与命局地支${lnRel.map((x) => x.rel.note).join('、')}` : '') +
    `。全年基调评「${lnVerdict}」`;

  // 十二节气月：i=0..11 = 寅月..丑月（流年 targetYear 立春起）
  const months = [];
  let scoreSum = 0;
  for (let i = 0; i < 12; i++) {
    const monthZhi = ZHI[mod(2 + i, 12)];
    const firstGan = [2, 4, 6, 8, 0][ln.gi % 5]; // 五虎遁（流年干）
    const monthGanIdx = mod(firstGan + i, 10);
    const monthGan = GAN[monthGanIdx];
    const gz = monthGan + monthZhi;
    // 节气区间：i=0..10 用本年节（index 2i），i=11（丑月）用次年小寒（index 22）
    let jdStart, jdEnd;
    try {
      const termIdx = i === 11 ? 22 : 2 * i;
      const termYear = i === 11 ? targetYear + 1 : targetYear;
      jdStart = solarTermsUT(termYear)[termIdx];
      const nextIdx = i === 10 ? 22 : 2 * (i + 1);
      const nextYear = i === 10 ? targetYear + 1 : termYear;
      jdEnd = solarTermsUT(nextYear)[nextIdx];
    } catch (e) { jdStart = null; jdEnd = null; }
    const localDate = jdStart ? dateFromJDWithTZ(jdStart, tz) : null;
    const nextDate = jdEnd ? dateFromJDWithTZ(jdEnd, tz) : null;

    // 关系
    const relLN = zhiRel(monthZhi, ZHI[ln.zi]);
    const ganHeLN = ganHe(monthGan, GAN[ln.gi]);
    const chartHitsRaw = chartZ.map((z) => ({ zhi: z, rel: zhiRel(z, monthZhi) })).filter((x) => x.rel && x.rel.type !== '值');
    const seenH = new Set();
    const chartHits = chartHitsRaw.filter((h) => { const k = h.zhi + h.rel.type; if (seenH.has(k)) return false; seenH.add(k); return true; });
    const mShiShen = shiShen(dayGan, monthGan);
    const mTag = shiShenScore(mShiShen);
    const mWx = ZHI_WX[monthZhi];
    const yongHit = yongSet.has(mWx) ? '喜' : jiSet.has(mWx) ? '忌' : '中';
    const state = dayGanState(dayGan, monthZhi);

    // 评分
    let score = 0;
    if (relLN) score += relLN.type === '合' ? 5 : relLN.type === '冲' ? -7 : -4;
    if (ganHeLN) score += 3;
    score += chartHits.reduce((s, h) => s + (h.rel.type === '合' ? 4 : h.rel.type === '冲' ? -6 : -3), 0);
    score += yongHit === '喜' ? 6 : yongHit === '忌' ? -6 : 0;
    score += mTag.v;
    score += state.state === '旺' ? 4 : state.state === '相' ? 3 : state.state === '休' ? 0 : -4;
    scoreSum += score;
    const verdict = score >= 8 ? '吉' : score >= 3 ? '小吉' : score >= -2 ? '平' : score >= -8 ? '慎' : '凶';

    // 白话判词（判词+依据+建议）
    const parts = [];
    parts.push(`${gz}月（约${localDate ? `${localDate.m}月${localDate.d}日起` : '节气定月'}）：运势评「${verdict}」`);
    const reason = [];
    reason.push(`${monthGan}干为日主之${mShiShen}（${mTag.tag}）`);
    if (relLN) reason.push(`月支与流年支${relLN.note}`);
    if (ganHeLN) reason.push(`月干与流年干${ganHeLN}`);
    if (chartHits.length) reason.push(`月支与命局${chartHits.map((h) => `${h.zhi}${h.rel.type}`).join('、')}`);
    reason.push(`月令${mWx}于喜用为「${yongHit}」`);
    reason.push(state.note);
    parts.push('依据：' + reason.join('；') + '。');
    // 建议（按十神取象 + 吉凶方向）
    const adviceMap = {
      '正官': '宜专注职守名分之事，考试升迁文书可推进',
      '七杀': '压力与竞争并存，宜守成避险，避免与人硬碰',
      '正财': '财禄稳进，宜按计划理财，忌急扩',
      '偏财': '机会财现，宜小额尝试，见好即收',
      '正印': '贵人文书之月，宜学习签约拜师',
      '偏印': '思虑偏重，宜整理规划，忌多疑空想',
      '食神': '口福创作之月，宜产出作品、修养身心',
      '伤官': '口舌才艺并发，宜创作表达，忌顶撞争辩',
      '比肩': '同辈合作之月，宜共事协商，忌独行',
      '劫财': '破耗竞争之月，宜守住钱包，忌借贷担保'
    };
    const dir = verdict === '凶' || verdict === '慎' ? '，凡事以稳为主，重大决定宜避开本月' : verdict === '吉' ? '，宜乘势推进重要事项' : '，按常规节奏安排即可';
    parts.push('建议：' + (adviceMap[mShiShen] || '按常规节奏安排') + dir + '。');
    months.push({
      order: i + 1, gz, monthGan, monthZhi, shiShen: mShiShen, tag: mTag.tag,
      relLN, ganHeLN, chartHits, yongHit, state: state.state, score, verdict,
      localDate: localDate ? `${localDate.y}-${localDate.m}-${localDate.d}` : null,
      nextDate: nextDate ? `${nextDate.y}-${nextDate.m}-${nextDate.d}` : null,
      statement: parts.join('\n')
    });
  }

  const avg = scoreSum / 12;
  const yearTrend = avg >= 4 ? '全年月运偏旺，前半年与后半年各有高点，宜把握节气旺月' : avg <= -4 ? '全年月运偏弱，冲刑与忌月较多，宜以守为主、择吉月行动' : '全年月运平稳起伏，按节气月吉凶分布安排节奏';
  return {
    known: true, year: targetYear,
    liuNian: { gz: ln.gz, nayin: nayin(ln.gz), gi: ln.gi, zi: ln.zi, shiShen: lnShiShen, wx: lnWx, yong: lnYong, zhiTaiSui, chongTaiSui, rel: lnRel, verdict: lnVerdict, score: lnScoreBase },
    summary: lnSummary + '。' + yearTrend,
    months,
    source: '子平通例：流年按立春换年、月干支按五虎遁节气月（与 calendar.ganzhiMonthIndex 同款公式）、月令旺相休囚据《协纪辨方书》卷三十四·用日法、十神据《渊海子平》·十神、地支合冲刑害为通行表',
    boundary: '全年运程为子平民俗文化层结构化推演：流年应期与体用细则各派有异，评分权重为本模块口径，非确定性预测，不构成现实决策依据；重大决定请综合现实条件判断。'
  };
}

export const NianYun = { nianYunOf, zhiRel, nayin };
export default NianYun;
