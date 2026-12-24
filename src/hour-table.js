/**
 * hour-table.js — 六十甲子×十二时辰宜忌精表（文化层推演，纯函数 ESM）
 *
 * 定位：本模块提供一个「可解释的时辰吉凶精化层」，按日干支 + 时干支 + 神煞关系
 * 做文化层推演，并明确标注来源。**不冒充《协纪辨方书》古籍逐时原文**。
 * 卷三十二「日表」以神为目、以事为纲，原表远较本表精细；各书有异，原文待考。
 * 仅供文化研究与对照学习，不构成现实决策依据。
 */

import { GAN, ZHI } from './calendar.js';

// 十二时辰（子起、亥止）
const ZHIS = '子丑寅卯辰巳午未申酉戌亥'.split('');

// 五鼠遁：日干对应子时天干起点索引（甲己甲子、乙庚丙子、丙辛戊子、丁壬庚子、戊癸壬子）
const SHIGAN_START = { '甲': 0, '己': 0, '乙': 2, '庚': 2, '丙': 4, '辛': 4, '丁': 6, '壬': 6, '戊': 8, '癸': 8 };

// 地支六合 / 冲 / 害、三合局、相刑
const LIUHE = { '子': '丑', '丑': '子', '寅': '亥', '亥': '寅', '卯': '戌', '戌': '卯', '辰': '酉', '酉': '辰', '巳': '申', '申': '巳', '午': '未', '未': '午' };
const CHONG = { '子': '午', '午': '子', '丑': '未', '未': '丑', '寅': '申', '申': '寅', '卯': '酉', '酉': '卯', '辰': '戌', '戌': '辰', '巳': '亥', '亥': '巳' };
const HAI = { '子': '未', '未': '子', '丑': '午', '午': '丑', '寅': '巳', '巳': '寅', '卯': '辰', '辰': '卯', '申': '亥', '亥': '申', '酉': '戌', '戌': '酉' }; // 六害据《协纪辨方书》月害条：子未、丑午、寅巳、卯辰、申亥、酉戌
const SANHE_GROUPS = [['申', '子', '辰'], ['亥', '卯', '未'], ['寅', '午', '戌'], ['巳', '酉', '丑']];
const XING = [['子', '卯'], ['卯', '子'], ['寅', '巳'], ['巳', '申'], ['申', '寅'], ['丑', '戌'], ['戌', '未'], ['未', '丑'], ['午', '午'], ['酉', '酉'], ['亥', '亥'], ['辰', '辰']];
const isSanhe = (a, b) => SANHE_GROUPS.some((g) => g.includes(a) && g.includes(b) && a !== b);
const isXing = (a, b) => XING.some(([x, y]) => x === a && y === b);

// 天乙贵人（以日干查地支）、日禄、文昌
const TIANYI_GUI = { '甲': ['丑', '未'], '戊': ['丑', '未'], '庚': ['丑', '未'], '乙': ['子', '申'], '己': ['子', '申'], '丙': ['亥', '酉'], '丁': ['亥', '酉'], '壬': ['卯', '巳'], '癸': ['卯', '巳'], '辛': ['寅', '午'] };
const LU = { '甲': '寅', '乙': '卯', '丙': '巳', '丁': '午', '戊': '巳', '己': '午', '庚': '申', '辛': '酉', '壬': '亥', '癸': '子' };
const WENCHANG = { '甲': '巳', '乙': '午', '丙': '申', '丁': '酉', '戊': '申', '己': '酉', '庚': '亥', '辛': '子', '壬': '寅', '癸': '卯' };
// 五行生克（时干 vs 日干）
const WUXING = { '甲': '木', '乙': '木', '丙': '火', '丁': '火', '戊': '土', '己': '土', '庚': '金', '辛': '金', '壬': '水', '癸': '水' };
const SHENG = { '木': '火', '火': '土', '土': '金', '金': '水', '水': '木' }; // 我生者
const KE = { '木': '土', '土': '水', '水': '火', '火': '金', '金': '木' };   // 我克者

// 六甲旬空：旬首索引 -> 空亡二支
const XUNKONG = [
  ['戌', '亥'], ['申', '酉'], ['午', '未'], ['辰', '巳'], ['寅', '卯'], ['子', '丑']
];

// 天喜（月支三合墓）
const TIANXI = { '申': '辰', '子': '辰', '辰': '辰', '亥': '未', '卯': '未', '未': '未', '寅': '戌', '午': '戌', '戌': '戌', '巳': '丑', '酉': '丑', '丑': '丑' };

let DEFAULT_DATA = null;

/** 加载规则数据（data/hour-table.json 解析后的对象） */
export function loadData(data) {
  if (!data || typeof data !== 'object') throw new TypeError('loadData: 需传入 hour-table.json 解析后的对象');
  DEFAULT_DATA = data;
  return DEFAULT_DATA;
}

function useData(data) {
  const d = data || DEFAULT_DATA;
  if (!d || typeof d !== 'object') throw new Error('尚未加载时辰精表数据，请先调用 loadData(data)');
  return d;
}

function ruleById(list, id) {
  return Array.isArray(list) ? list.find((r) => r && r.id === id) : null;
}

/** 五鼠遁：由日干索引与时支索引求时干支字符串。时干 = (dayGanIndex%5)*2 + hourZhiIndex (mod 10) */
export function hourGanzhi(dayGanIndex, hourZhiIndex) {
  const gi = ((dayGanIndex % 5) * 2 + hourZhiIndex) % 10;
  const zi = ((hourZhiIndex % 12) + 12) % 12;
  return (GAN[gi] || '') + (ZHI[zi] || '');
}

/** 从 dayInfo 提取日干支索引与名称（兼容 ZR.fromSolar 结构化结果与简化对象） */
function dayMeta(dayInfo) {
  if (!dayInfo) throw new TypeError('dayInfo 不能为空');
  // 兼容直接传六甲干支串，如 "甲子"
  if (typeof dayInfo === 'string') {
    const gi = GAN.indexOf(dayInfo[0]);
    const zi = ZHI.indexOf(dayInfo[1]);
    if (gi < 0 || zi < 0) throw new TypeError(`无法解析日干支：${dayInfo}`);
    return { gi, zi, gan: GAN[gi], zhi: ZHI[zi] };
  }
  const day = dayInfo.ganzhi?.day || dayInfo.day || {};
  const gi = Number.isInteger(day.gi) ? day.gi : GAN.indexOf(day.gan);
  const zi = Number.isInteger(day.zi) ? day.zi : ZHI.indexOf(day.zhi);
  if (gi < 0 || gi == null || Number.isNaN(gi) || zi < 0 || zi == null || Number.isNaN(zi)) {
    throw new TypeError('dayInfo 缺少可解析的日干支（ganzhi.day.gi/zi 或 gan/zhi）');
  }
  // 旬空：以六十甲子序号判定，序号 = 满足 n%10=gi 且 n%12=zi 的 0..59
  let seq = 0;
  for (let n = 0; n < 60; n++) { if (n % 10 === gi % 10 && n % 12 === zi % 12) { seq = n; break; } }
  return { gi, zi, gan: GAN[gi], zhi: ZHI[zi], seq };
}

function toIndex(hourZhi, dayInfo) {
  if (Number.isInteger(hourZhi)) return ((hourZhi % 12) + 12) % 12;
  if (typeof hourZhi === 'string') {
    if (ZHI.indexOf(hourZhi) >= 0) return ZHI.indexOf(hourZhi);
    const m = hourZhi.match(/([子丑寅卯辰巳午未申酉戌亥])/);
    if (m) return ZHI.indexOf(m[1]);
  }
  if (hourZhi && typeof hourZhi === 'object' && Number.isInteger(hourZhi.zi)) return hourZhi.zi % 12;
  throw new TypeError(`无法解析时辰：${hourZhi}`);
}

/**
 * 综合评估某一日某一时辰的吉凶。
 * @param dayInfo ZR.fromSolar 结果或含日干支的对象/干支串
 * @param hourZhi 时支索引 0-11 或地支字符串
 * @param affair  事项名（可选，如 嫁娶/出行/开市/签约）
 * @param data    规则数据（可选，缺省用 loadData 载入的）
 * @returns {zhi, ganZhi, verdict:'吉|凶|中性', score, reasons:[{rule,verdict,note,source}], summary}
 */
export function evaluateHour(dayInfo, hourZhi, affair, data, biaoData) {
  const d = useData(data);
  const meta = dayMeta(dayInfo);
  const hi = toIndex(hourZhi, dayInfo);
  const zhi = ZHI[hi];
  const ganZhi = hourGanzhi(meta.gi, hi);
  const gan = ganZhi[0];

  const monthZhi = dayInfo?.ganzhi?.month
    ? (ZHI[dayInfo.ganzhi.month.zi] || dayInfo.ganzhi.month.zhi)
    : '';

  const reasons = [];
  let score = 50;
  // 卷三十二日表吉凶神分类（供古籍定局优先判定）
  const JI = ['天乙贵人', '天官贵人', '福星贵人', '喜神', '日禄', '日合', '日马', '青龙', '明堂', '金匮', '宝光', '玉堂', '司命', '生气'];
  const XIONG = ['五不遇', '路空', '旬空', '日破', '日害', '日刑', '天刑', '朱雀', '白虎', '天牢', '元武', '勾陈'];
  const add = (verdict, weight, rule, note, source) => {
    if (verdict === '吉') score += weight;
    else if (verdict === '凶') score -= weight;
    reasons.push({ rule, verdict, note, source: source || '文化层推演（原文待考）' });
  };
  const RULE_SOURCE = (id, fallback) => {
    const a = ruleById(d.auspiciousRules, id);
    const b = ruleById(d.inauspiciousRules, id);
    return (a || b)?.source || fallback;
  };

  // 1) 日时支关系：六合/三合吉，冲/害/刑凶
  if (LIUHE[zhi] === meta.zhi || LIUHE[meta.zhi] === zhi) {
    add('吉', 8, '日时六合时', `${zhi}与日支${meta.zhi}六合，主和合顺遂`, RULE_SOURCE('he'));
  } else if (isSanhe(zhi, meta.zhi)) {
    add('吉', 5, '日时三合时', `${zhi}与日支${meta.zhi}三合，得局中助力`, RULE_SOURCE('sanhe'));
  } else if (CHONG[zhi] === meta.zhi) {
    add('凶', 9, '时冲日', `${zhi}冲日支${meta.zhi}，主动摇不稳`, RULE_SOURCE('chong'));
  } else if (HAI[zhi] === meta.zhi || isXing(zhi, meta.zhi)) {
    add('凶', 4, '时煞', `${zhi}与日支${meta.zhi}相害/相刑，主阻滞`, RULE_SOURCE('sha'));
  }

  // 2) 月破：时支冲月建
  if (monthZhi && CHONG[zhi] === monthZhi) {
    add('凶', 6, '时冲月建（时破）', `${zhi}冲月建${monthZhi}，大事宜避`, RULE_SOURCE('yuepo'));
  }

  // 3) 神煞吉：天乙贵人 / 日禄 / 文昌（时支查日干）
  if (TIANYI_GUI[meta.gan]?.includes(zhi)) {
    add('吉', 7, '天乙贵人时', `日干${meta.gan}贵人临${zhi}时，主逢凶化吉`, RULE_SOURCE('tianyi'));
  }
  if (LU[meta.gan] === zhi) {
    add('吉', 5, '日禄时', `日干${meta.gan}禄在${zhi}，此时得禄得力`, RULE_SOURCE('lu'));
  }
  if (WENCHANG[meta.gan] === zhi) {
    add('吉', 3, '文昌时', `日干${meta.gan}文昌在${zhi}，利文书契约`, RULE_SOURCE('wenchang'));
  }
  if (monthZhi && TIANXI[monthZhi] === zhi) {
    add('吉', 3, '天喜时', `${zhi}时为天喜，利婚喜`, RULE_SOURCE('tianxi') || '通书天喜神通例（原文待考）');
  }

  // 4) 旬空凶（六甲旬空）
  if (Number.isInteger(meta.seq)) {
    const kong = XUNKONG[Math.floor(meta.seq / 10) % 6];
    if (kong && kong.includes(zhi)) {
      add('凶', 6, '旬空时', `${ganZhi}时落旬空（${kong.join('、')}），主虚耗无力`, RULE_SOURCE('kong'));
    }
  }

  // 5) 时干克日干凶（时煞之一种）
  const wg = WUXING[gan], wd = WUXING[meta.gan];
  if (wg && wd && KE[wg] === wd) {
    add('凶', 2, '时煞', `时干${gan}克日干${meta.gan}，主阻滞`, RULE_SOURCE('sha'));
  }

  // 6) 事项偏好加减分（每项带 source）
  const hint = (d.affairHints || []).find((h) => h && h.affair === affair);
  const prefSource = d._source || '文化层推演（事项偏好，原文待考）';
  if (hint) {
    const preferHit = (hint.prefer || []).some((p) => reasons.some((r) => r.verdict === '吉' && r.rule.includes(p.replace(/时$/, ''))));
    const avoidHit = (hint.avoid || []).some((a) => reasons.some((r) => r.verdict === '凶' && r.rule.includes(a.replace(/时$/, ''))));
    if (preferHit) add('吉', 4, '事项偏好', `${affair}宜${(hint.prefer || []).join('、')}，此时契合`, prefSource);
    if (avoidHit) add('凶', 4, '事项偏好', `${affair}忌${(hint.avoid || []).join('、')}，此时犯忌`, prefSource);
  }

  // 5) 卷三十二日表定局（若注入）：以古籍逐时神煞校准，优先于文化层推演
  let fromBiao = [];
  if (biaoData && biaoData.dayHourSample) {
    const dayName = meta.gan + meta.zhi;
    const sample = biaoData.dayHourSample[dayName];
    if (sample && Array.isArray(sample[zhi])) fromBiao = sample[zhi].slice();
    if (fromBiao.length) {
      const good = fromBiao.filter((x) => JI.includes(x)).length;
      const bad = fromBiao.filter((x) => XIONG.includes(x)).length;
      // 古籍定局为权威层： Give it dominant weight, mark source clearly
      score = Math.max(0, Math.min(100, Math.round(50 + good * 10 - bad * 10)));
      add(good > bad ? '吉' : bad > good ? '凶' : '中性', 0, '卷三十二日表', `《协纪》日表载${dayName}日${zhi}时：${fromBiao.join('、')}`, '《协纪辨方书》卷三十二·日表（古籍定局，优先采用）');
    }
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  // 古籍日表定局优先：有明确吉神且无凶煞时直接判吉，不受文化层阈值限制
  const biaoClearGood = fromBiao.length && JI.filter((x) => fromBiao.includes(x)).length > 0 && XIONG.filter((x) => fromBiao.includes(x)).length === 0;
  const biaoClearBad = fromBiao.length && XIONG.filter((x) => fromBiao.includes(x)).length > JI.filter((x) => fromBiao.includes(x)).length;
  const verdict = biaoClearGood ? '吉' : biaoClearBad ? '凶' : score >= 66 ? '吉' : score <= 40 ? '凶' : '中性';

  // 依据链：凶在前
  reasons.sort((a, b) => (a.verdict === '凶' ? 0 : 1) - (b.verdict === '凶' ? 0 : 1));
  const summary = `${zhi}时（${ganZhi}）${verdict}，评分 ${score}${reasons.length ? '；' + reasons.slice(0, 3).map((r) => r.rule).join('、') : '；无显著吉凶'}（${fromBiao.length ? '据卷三十二日表古籍定局' : '文化层推演，非古籍原文'}）`;

  return { zhi, ganZhi, verdict, score, reasons, summary };
}

/** 十二时辰全评估并排序，返回最佳3 / 应避免3 / 全部12 */
export function bestHours(dayInfo, affair, data, biaoData) {
  const d = useData(data);
  const meta = dayMeta(dayInfo);
  const all = ZHIS.map((_, i) => evaluateHour(dayInfo, i, affair, d, biaoData));
  const sorted = [...all].sort((a, b) => b.score - a.score);
  return {
    best: sorted.slice(0, 3),
    avoid: sorted.slice(-3).reverse(),
    all
  };
}

/** 边界说明：诚实标注本模块非古籍原文 */
export function boundaryNote() {
  const d = DEFAULT_DATA || {};
  return d._note || '本表为文化层推演，非古籍逐时原文照录。《协纪辨方书》卷三十二「日表」原表更精细；各书有异，原文待考，不构成现实决策依据。';
}

export const HourTable = { loadData, hourGanzhi, evaluateHour, bestHours, boundaryNote };
export default HourTable;
