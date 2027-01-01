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
import { daYunAtAge } from './da-yun-liunian.js';
import { dayGanzhiIndex } from './calendar.js';
import { LIUHE, CHONG, HAI, XING, WUHE, SANHE } from './yingqi.js';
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

/** 驿马：申子辰马寅、寅午戌马申、巳酉丑马亥、亥卯未马巳（以流年支或日支起） */
const YIMA = { '申': '寅', '子': '寅', '辰': '寅', '寅': '申', '午': '申', '戌': '申', '巳': '亥', '酉': '亥', '丑': '亥', '亥': '巳', '卯': '巳', '未': '巳' };
/** 三煞（年支三合局之绝墓养位）：申子辰煞巳午未、寅午戌煞亥子丑、巳酉丑煞寅卯辰、亥卯未煞申酉戌 */
const SAN_SHA = {
  '申': ['巳','午','未'], '子': ['巳','午','未'], '辰': ['巳','午','未'],
  '寅': ['亥','子','丑'], '午': ['亥','子','丑'], '戌': ['亥','子','丑'],
  '巳': ['寅','卯','辰'], '酉': ['寅','卯','辰'], '丑': ['寅','卯','辰'],
  '亥': ['申','酉','戌'], '卯': ['申','酉','戌'], '未': ['申','酉','戌']
};

/** 节气月内逐日干支：标六合/三合可用日、月破/岁破/三煞避开日（通行合冲口径） */
function monthDayHints(startStr, endStr, monthZhi, lnZhi, sanShaSet) {
  if (!startStr || !endStr) return { goodDays: [], avoidDays: [] };
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = endStr.split('-').map(Number);
  const cur = new Date(Date.UTC(sy, sm - 1, sd));
  const end = new Date(Date.UTC(ey, em - 1, ed));
  const goodDays = [], avoidDays = [];
  let guard = 0;
  while (cur < end && guard++ < 35 && (goodDays.length < 2 || avoidDays.length < 2)) {
    const y = cur.getUTCFullYear(), m = cur.getUTCMonth() + 1, d = cur.getUTCDate();
    const g = dayGanzhiIndex(y, m, d);
    const dz = ZHI[g.zi];
    const he = inPairs(dz, monthZhi, LIUHE);
    const sanhe = SANHE.some((p) => p.includes(dz) && p.includes(monthZhi) && dz !== monthZhi);
    const yuePo = inPairs(dz, monthZhi, CHONG);
    const suiPo = inPairs(dz, lnZhi, CHONG);
    const inSha = sanShaSet.has(dz);
    const dateStr = `${y}-${m}-${d}`;
    const gz = GAN[g.gi] + dz;
    if (goodDays.length < 2 && (he || sanhe) && !yuePo && !suiPo && !inSha) {
      goodDays.push({ date: dateStr, gz, reason: he ? '日支与月支六合' : '日支与月支三合' });
    }
    if (avoidDays.length < 2 && (yuePo || suiPo || inSha)) {
      avoidDays.push({ date: dateStr, gz, reason: yuePo ? '月破日（日支冲月支）' : suiPo ? '岁破日（日支冲太岁）' : '三煞日' });
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return { goodDays, avoidDays };
}

/* ============ 涉及面判定（八领域） ============
 * 领域映射（子平取象，文化层）：正官七杀→事业官禄；正偏财→财运（劫财破耗）；印星→学业文书贵人；
 * 食伤→健康口舌表达；财星→感情机会（男命财为妻之通例简化）；官杀→女命感情（简化统示）；
 * 冲日支→自身婚姻宫动；冲年支→长辈家庭；驿马→出行变动；月令囚死→体能注意。
 */
function domainVerdict(score) { return score >= 3 ? '顺' : score >= 0 ? '平' : score >= -4 ? '注意' : '谨慎'; }

function domainsOf(ctx) {
  const { mShiShen, monthZhi, relLN, chartHits, yongHit, state, chartZ, dayZhi, yearZhi, lnZhi, isTaiSuiYear } = ctx;
  const D = [];
  const hitTypes = chartHits.map((h) => h.rel.type);
  const hitsDay = chartHits.find((h) => h.zhi === dayZhi);
  const hitsYear = chartZ.includes(yearZhi) ? chartHits.find((h) => h.zhi === yearZhi) : null;
  // 事业官禄
  let s = 0, notes = [], adv = [];
  if (mShiShen === '正官') { s += 4; notes.push('正官当值，职守名分明朗'); adv.push('推进升迁、考试、签约等名分之事'); }
  if (mShiShen === '七杀') { s -= 3; notes.push('七杀当值，竞争压力大'); adv.push('避免与人硬碰，重要决定留缓冲期'); }
  if (hitsDay && hitsDay.rel.type === '冲') { s -= 2; notes.push('月支冲日支，自身环境易变动'); adv.push('变动宜主动规划，勿被动应对'); }
  if (yongHit === '喜') { s += 2; notes.push('月令入喜用，做事得力'); }
  if (yongHit === '忌') { s -= 2; notes.push('月令入忌神，事多阻滞'); }
  D.push({ name: '事业官禄', state: domainVerdict(s), note: notes.join('；') || '常规节奏', advice: adv.join('；') || '按既定计划推进即可' });
  // 财运
  s = 0; notes = []; adv = [];
  if (mShiShen === '正财') { s += 4; notes.push('正财当值，财禄稳进'); adv.push('按计划理财进账'); }
  if (mShiShen === '偏财') { s += 2; notes.push('偏财现，机会财'); adv.push('小额尝试，见好即收'); }
  if (mShiShen === '劫财') { s -= 4; notes.push('劫财当值，破耗竞争'); adv.push('守住钱包，忌借贷担保与大额支出'); }
  if (mShiShen === '比肩') { s -= 1; notes.push('比肩分财'); adv.push('合作账目分明'); }
  if (hitsDay && hitsDay.rel.type === '冲') { s -= 1; }
  D.push({ name: '财运', state: domainVerdict(s), note: notes.join('；') || '财平', advice: adv.join('；') || '常规收支即可' });
  // 健康
  s = 0; notes = []; adv = [];
  if (state.state === '囚' || state.state === '死') { s -= 4; notes.push(`日主处${state.state}地，体能精力偏弱`); adv.push('规律作息，避免熬夜与过劳'); }
  if (hitsDay && (hitsDay.rel.type === '冲' || hitsDay.rel.type === '刑')) { s -= 3; notes.push(`月支${hitsDay.rel.type}日支（自身宫）`); adv.push('注意旧疾复发与意外磕碰，驾车出行谨慎'); }
  if (mShiShen === '伤官') { s -= 1; notes.push('伤官旺易耗神'); adv.push('控制情绪与言语，防口舌伤身'); }
  if (yongHit === '喜') { s += 2; }
  D.push({ name: '健康', state: domainVerdict(s), note: notes.join('；') || '无明显警示', advice: adv.join('；') || '保持常规锻炼作息' });
  // 感情婚姻
  s = 0; notes = []; adv = [];
  const heDay = LIUHE.some(([x, y]) => (x === monthZhi && y === dayZhi) || (x === dayZhi && y === monthZhi));
  if (heDay) { s += 3; notes.push('月支与日支（夫妻宫）六合，感情和合'); adv.push('宜增进沟通、安排相处或订婚嫁娶之事'); }
  if (hitsDay && hitsDay.rel.type === '冲') { s -= 4; notes.push('月支冲夫妻宫，感情易生波折'); adv.push('多体谅少争执，重大感情决定避开本月'); }
  if (mShiShen === '财' || mShiShen === '正财' || mShiShen === '偏财') { s += 1; notes.push('财星现（传统男命财为妻星之象）'); }
  if (mShiShen === '正官' || mShiShen === '七杀') { s += 1; notes.push('官杀现（传统女命官星为夫星之象）'); }
  D.push({ name: '感情婚姻', state: domainVerdict(s), note: notes.join('；') || '感情平稳', advice: adv.join('；') || '真诚沟通即可' });
  // 家庭六亲
  s = 0; notes = []; adv = [];
  if (hitsYear && (hitsYear.rel.type === '冲' || hitsYear.rel.type === '刑')) { s -= 3; notes.push(`月支${hitsYear.rel.type}年支（长辈宫）`); adv.push('多关心长辈健康，家事多商量'); }
  if (mShiShen === '正印') { s += 2; notes.push('印星护宅'); }
  if (isTaiSuiYear && relLN && relLN.type === '值') { s -= 1; notes.push('值太岁之年家宅宜静'); adv.push('传统有拜太岁安太岁之俗，属民俗，可作心理安顿'); }
  D.push({ name: '家庭六亲', state: domainVerdict(s), note: notes.join('；') || '家宅平稳', advice: adv.join('；') || '常联系多陪伴' });
  // 人际口舌
  s = 0; notes = []; adv = [];
  if (mShiShen === '伤官') { s -= 3; notes.push('伤官当值，口舌是非易发'); adv.push('慎言慎评，避免与人争辩签约争执'); }
  if (mShiShen === '比肩') { s += 1; notes.push('比肩当值，同辈往来多'); }
  if (hitsDay && hitsDay.rel.type === '刑') { s -= 2; notes.push('月支刑日支，易生龃龉'); adv.push('遇纠纷退一步，书面留痕'); }
  D.push({ name: '人际口舌', state: domainVerdict(s), note: notes.join('；') || '人际平顺', advice: adv.join('；') || '广结善缘即可' });
  // 学业文书
  s = 0; notes = []; adv = [];
  if (mShiShen === '正印' || mShiShen === '偏印') { s += 4; notes.push('印星当值，学业文书顺'); adv.push('宜考试、进修、签约、申请等文书之事'); }
  if (mShiShen === '食神') { s += 2; notes.push('食神吐秀，利于创作产出'); }
  if (mShiShen === '伤官') { s += 1; notes.push('伤官才华外露，利创作、考试发挥但防言多必失'); }
  D.push({ name: '学业文书', state: domainVerdict(s), note: notes.join('；') || '学业文书平稳', advice: adv.join('；') || '按学习计划推进' });
  // 出行变动
  s = 0; notes = []; adv = [];
  const yima = YIMA[yearZhi] || YIMA[dayZhi];
  if (monthZhi === yima) { s += 2; notes.push(`月支${monthZhi}为驿马（马在${yima}），出行变动多`); adv.push('出差旅行宜早定行程，变动中藏机会'); }
  if (hitsYear && hitsYear.rel.type === '冲') { s -= 2; notes.push('月支冲年支，远行注意长辈安顿'); }
  if (relLN && relLN.type === '冲') { s -= 1; }
  D.push({ name: '出行变动', state: domainVerdict(s), note: notes.join('；') || '出行常规', advice: adv.join('；') || '行程照常安排' });
  return D;
}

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

  // 大运（十年基调，复用 da-yun-liunian.daYunAtAge；起运干支来自 hunyin.paipan）
  const birthYear = chart.solar && chart.solar.y ? Number(chart.solar.y) : null;
  const xuAge = birthYear != null ? targetYear - birthYear + 1 : null;
  const dyStep = xuAge != null ? daYunAtAge(chart.daYun, xuAge) : null;
  const dyEl = dyStep ? { gan: GAN_WX[dyStep.ganzhi[0]], zhi: ZHI_WX[dyStep.ganzhi[1]] } : null;
  const dyYong = dyEl ? (yongSet.has(dyEl.gan) || yongSet.has(dyEl.zhi) ? '有助' : jiSet.has(dyEl.gan) || jiSet.has(dyEl.zhi) ? '耗损' : '中性') : '未详';
  const dyRelLN = dyStep ? zhiRel(dyStep.ganzhi[1], ZHI[ln.zi]) : null;
  const dyNext = chart.daYun && Array.isArray(chart.daYun.sequence)
    ? chart.daYun.sequence.find((s) => xuAge != null && Number(s.age) > Number(dyStep ? dyStep.age : -Infinity)) : null;
  const dySwitch = dyNext && xuAge != null && Number(dyNext.age) - xuAge <= 1;

  // 太岁总论判词
  const lnScoreBase = (lnYong === '喜' ? 6 : lnYong === '忌' ? -6 : 0) + shiShenScore(lnShiShen).v
    - (chongTaiSui ? 6 : 0) + (zhiTaiSui ? -2 : 0)
    + (lnRel.some((x) => x.rel.type === '合') ? 3 : 0)
    + (dyYong === '有助' ? 3 : dyYong === '耗损' ? -3 : 0)
    + (dyRelLN && dyRelLN.type === '冲' ? -3 : 0);
  const lnVerdict = lnScoreBase >= 5 ? '吉' : lnScoreBase >= 0 ? '平' : '慎';
  const lnSummary = `${targetYear} 年为${ln.gz}年（纳音${nayin(ln.gz)}），流年${GAN[ln.gi]}干为日主之${lnShiShen}（${shiShenScore(lnShiShen).tag}），流年五行属${lnWx}，于喜用为「${lnYong}」` +
    (dyStep ? `；虚岁${xuAge}，当前大运${dyStep.ganzhi}（${dyStep.age}岁起，十年基调，于喜用「${dyYong}」）${dyRelLN ? '，大运与流年支' + dyRelLN.note : ''}${dySwitch ? '，临近换运之年，变动宜提前规划' : ''}` : '') +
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
    // 节气区间：i=0..11 依次取本年节气 index 0,2,...,22（index 22 小寒落次年1月，
    // 故子月结束与丑月起始都用本年 index 22；丑月结束用次年立春 index 0）
    let jdStart, jdEnd;
    try {
      const termIdx = i === 11 ? 22 : 2 * i;
      jdStart = solarTermsUT(targetYear)[termIdx];
      const nextIdx = i === 11 ? 0 : 2 * (i + 1);
      const nextYear = i === 11 ? targetYear + 1 : targetYear;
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
    // 本月神煞与可用/避开日（通行合冲/破日/三煞口径）
    const sanShaSet = new Set(SAN_SHA[ZHI[ln.zi]] || []);
    const shenSha = {
      suiPo: inPairs(monthZhi, ZHI[ln.zi], CHONG),
      sanSha: sanShaSet.has(monthZhi),
      sanShaZhis: SAN_SHA[ZHI[ln.zi]] || [],
      yima: monthZhi === (YIMA[chart.ganzhi.year ? chart.ganzhi.year.name.slice(-1) : ''] || YIMA[chart.ganzhi.day ? chart.ganzhi.day.name.slice(-1) : ''])
    };
    const dayHints = monthDayHints(
      localDate ? `${localDate.y}-${localDate.m}-${localDate.d}` : null,
      nextDate ? `${nextDate.y}-${nextDate.m}-${nextDate.d}` : null,
      monthZhi, ZHI[ln.zi], sanShaSet
    );
    months.push({
      order: i + 1, gz, monthGan, monthZhi, shiShen: mShiShen, tag: mTag.tag,
      relLN, ganHeLN, chartHits, yongHit, state: state.state, score, verdict,
      localDate: localDate ? `${localDate.y}-${localDate.m}-${localDate.d}` : null,
      nextDate: nextDate ? `${nextDate.y}-${nextDate.m}-${nextDate.d}` : null,
      shenSha, dayHints,
      domains: domainsOf({
        mShiShen, monthZhi, relLN, chartHits, yongHit, state: state.state,
        chartZ, dayZhi: chart.ganzhi.day ? chart.ganzhi.day.name.slice(-1) : '',
        yearZhi: chart.ganzhi.year ? chart.ganzhi.year.name.slice(-1) : '',
        lnZhi: ZHI[ln.zi], isTaiSuiYear: zhiTaiSui
      }),
      statement: parts.join('\n')
    });
  }

  const avg = scoreSum / 12;
  const yearTrend = avg >= 4 ? '全年月运偏旺，前半年与后半年各有高点，宜把握节气旺月' : avg <= -4 ? '全年月运偏弱，冲刑与忌月较多，宜以守为主、择吉月行动' : '全年月运平稳起伏，按节气月吉凶分布安排节奏';

  // 全年涉及面重点提示
  const best = [...months].sort((a, b) => b.score - a.score)[0];
  const worst = [...months].sort((a, b) => a.score - b.score)[0];
  const yima = YIMA[chart.ganzhi.year ? chart.ganzhi.year.name.slice(-1) : ''] || YIMA[chart.ganzhi.day ? chart.ganzhi.day.name.slice(-1) : ''];
  const highlights = [];
  if (dyStep) highlights.push(`当前大运：${dyStep.ganzhi}（${dyStep.age}岁起，${chart.daYun && chart.daYun.direction || ''}，十年基调于喜用「${dyYong}」）${dyNext ? `；下一步${dyNext.ganzhi}自${dyNext.age}岁起` : ''}${dySwitch ? '——本年临近换运，宜提前规划变动' : ''}`);
  highlights.push(`最旺月：${best.gz}月（评「${best.verdict}」）——宜把全年最重要的推进安排在此月前后`);
  highlights.push(`最需谨慎月：${worst.gz}月（评「${worst.verdict}」）——重大决定避开，出行签约格外留心`);
  const hunGongChong = months.filter((m) => m.chartHits.some((h) => h.zhi === (chart.ganzhi.day ? chart.ganzhi.day.name.slice(-1) : '') && h.rel.type === '冲'));
  if (hunGongChong.length) highlights.push(`婚姻宫受冲月份：${hunGongChong.map((m) => m.gz + '月').join('、')}——感情易生波折，多沟通少争执，重大感情决定避开`);
  const yimaMonths = months.filter((m) => m.monthZhi === yima);
  if (yimaMonths.length) highlights.push(`驿马月：${yimaMonths.map((m) => m.gz + '月').join('、')}——出行变动多，差旅远行集中安排此段`);
  if (zhiTaiSui) highlights.push('值太岁之年（传统称本命年）：民俗有拜太岁安太岁之俗（文化层，可作心理安顿），行事以稳为主，忌大额投资与人保');
  if (chongTaiSui) highlights.push('冲太岁之年：传统视为变动之年，主动求变（换岗搬迁）好过被动受冲，年内健康与出行多留意');
  const cautionMonths = months.filter((m) => m.verdict === '凶' || m.verdict === '慎');
  if (cautionMonths.length && cautionMonths.length < 6) highlights.push(`谨慎月分布：${cautionMonths.map((m) => m.gz + '月').join('、')}——这些月份凡事务必留缓冲`);

  return {
    known: true, year: targetYear,
    liuNian: { gz: ln.gz, nayin: nayin(ln.gz), gi: ln.gi, zi: ln.zi, shiShen: lnShiShen, wx: lnWx, yong: lnYong, zhiTaiSui, chongTaiSui, rel: lnRel, verdict: lnVerdict, score: lnScoreBase },
    daYun: dyStep ? { ganzhi: dyStep.ganzhi, age: dyStep.age, xuAge, yong: dyYong, relLN: dyRelLN, next: dyNext ? { ganzhi: dyNext.ganzhi, age: dyNext.age } : null, isSwitchYear: dySwitch, direction: chart.daYun && chart.daYun.direction || '' } : null,
    summary: lnSummary + '。' + yearTrend,
    months,
    highlights,
    source: '子平通例：流年按立春换年、月干支按五虎遁节气月（与 calendar.ganzhiMonthIndex 同款公式）、月令旺相休囚据《协纪辨方书》卷三十四·用日法、十神据《渊海子平》·十神、地支合冲刑害为通行表、驿马为通行起法（申子辰马寅等）、三煞为年支三合局绝墓养位通行起法；逐月可用日按日支与月支六合/三合、避开月破岁破三煞日（通行合冲口径，具体宜忌以黄历与择日页为准）',
    boundary: '全年运程为子平民俗文化层结构化推演：流年应期与体用细则各派有异，评分权重为本模块口径，非确定性预测，不构成现实决策依据；涉及面判词为传统取象提示而非医疗/法律/投资建议，重大决定请综合现实条件判断。'
  };
}

export const NianYun = { nianYunOf, zhiRel, nayin };
export default NianYun;
