/**
 * shichen-jiuxing.js — 协纪卷九·时神测算（纯函数 ESM）
 *
 * 据《钦定协纪辨方书》卷九「立成」时神篇：贵登天门时、四大吉时、
 * 五不遇时、路空。数据时 data/jiuxing-tables.json 注入（loadData）。
 *
 * 【边界】各书起例有异，贵登天门时/四大吉时口径尤其不一；本模块取一种
 * 通例并逐项标注，原文待考。属民俗文化层，不构成现实决策依据。
 */

import { jdn } from './astro.js';
import { hour as plainHour } from './plain-terms.js';

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';

// 五行 / 阴阳（用于五不遇：时干克日干且阴阳同性）
const WUXING = { '甲': '木', '乙': '木', '丙': '火', '丁': '火', '戊': '土', '己': '土', '庚': '金', '辛': '金', '壬': '水', '癸': '水' };
const YINYANG = { '甲': '阳', '乙': '阴', '丙': '阳', '丁': '阴', '戊': '阳', '己': '阴', '庚': '阳', '辛': '阴', '壬': '阳', '癸': '阴' };
const KE = { '木': '土', '土': '水', '水': '火', '火': '金', '金': '木' }; // 我克者

// 六十甲子锚点：2000-01-07 为甲子日
const ANCHOR_JDN = jdn(2000, 1, 7);

let DEFAULT_DATA = null;

/** 注入数据表（fetch 后的 jiuxing-tables.json 解析对象） */
export function loadData(data) {
  if (!data || typeof data !== 'object') throw new TypeError('loadData: 需传入 jiuxing-tables.json 解析后的对象');
  DEFAULT_DATA = data;
  return DEFAULT_DATA;
}

function useData(data) {
  const d = data || DEFAULT_DATA;
  if (!d || typeof d !== 'object') throw new Error('尚未加载时神数据表，请先调用 loadData(data) 或显式传入 data');
  return d;
}

const mod = (n, m) => ((n % m) + m) % m;

/** 甘支序号 → 六十甲子序号（0..59） */
function ganzhiSeq(ganIdx, zhiIdx) {
  const g = mod(ganIdx, 10);
  const z = mod(zhiIdx, 12);
  for (let n = 0; n < 60; n++) if (n % 10 === g && n % 12 === z) return n;
  return 0;
}

/** 公历日期 → 日干序号（十干 0..9） */
export function dayGanIndex(y, m, d) {
  return mod(jdn(y, m, d) - ANCHOR_JDN, 10);
}

/** 公历日期 → 日支序号（十二支 0..11） */
function dayZhiIndex(y, m, d) {
  return mod(jdn(y, m, d) - ANCHOR_JDN, 12);
}

/** 五鼠遁：时干序号 = (日干序号%5)*2 + 时支序号 (mod 10) */
export function hourGanIndex(dayGanIdx, hourZhiIdx) {
  return mod((mod(dayGanIdx, 5) * 2) + hourZhiIdx, 10);
}

/** 把「甲」或日干序号 0-9 统一成干字 */
function ganChar(gan) {
  if (typeof gan === 'number') return GAN[mod(gan, 10)];
  const s = String(gan || '').trim();
  const i = GAN.indexOf(s.charAt(0));
  if (i >= 0) return GAN[i];
  throw new TypeError(`无法解析日干：${gan}`);
}

/**
 * 贵登天门时：按日干取旦/夕二支，并给出白话时间。
 * @param dayGan 日干（'甲'…'癸' 或 0-9）
 * @returns {dan,xi,modernDan,modernXi,note,source}
 */
export function tianguiDamen(dayGan, data) {
  const d = useData(data);
  const gan = ganChar(dayGan);
  const table = d.tianguiDamen || {};
  const cell = table[gan] || {};
  const dan = cell.dan || '';
  const xi = cell.xi || '';
  return {
    dan,
    xi,
    modernDan: dan ? plainHour(dan + '时').modern : '',
    modernXi: xi ? plainHour(xi + '时').modern : '',
    note: cell.note || table._note || '贵登天门时各书起例有异，此为通例，原文待考。',
    source: table._source || d._source || '《协纪辨方书》卷九·立成·时神（民俗文化层）'
  };
}

/**
 * 五不遇时：时干克日干，且阴阳同性（阳克阳、阴克阴）。
 * @param dayGanIdx 日干序号 0-9
 * @param hourGanIdx 时干序号 0-9
 */
export function wubuyu(dayGanIdx, hourGanIdx, data) {
  const d = useData(data);
  const rule = d.wubuyu || {};
  const dayGan = GAN[mod(dayGanIdx, 10)];
  const hourGan = GAN[mod(hourGanIdx, 10)];
  // 时干克日干：时干之五行「所克者」等于日干之五行；且阴阳同性
  const isHit = KE[WUXING[hourGan]] === WUXING[dayGan]
    && YINYANG[hourGan] === YINYANG[dayGan];
  return {
    isHit,
    reason: `${hourGan}(${WUXING[hourGan]}·${YINYANG[hourGan]}) ${isHit ? '克' : '不克'} ${dayGan}(${WUXING[dayGan]}·${YINYANG[dayGan]})，阴阳${YINYANG[hourGan] === YINYANG[dayGan] ? '同性' : '异性'}${isHit ? '，故为五不遇' : '，故非五不遇'}`,
    note: rule.note || '五不遇时：时干克日干且阴阳同性，择时多避（民俗文化层）。',
    source: rule.source || d._source || '《协纪辨方书》卷九·立成·五不遇时（民俗文化层）'
  };
}

/**
 * 路空：时支落入日柱所在旬的空亡二支。
 * 旬按六十甲子序号 // 10 取（甲子/甲戌/甲申/甲午/甲辰/甲寅）。
 * @param dayGanIdx 日干序号 0-9
 * @param dayZhiIdx 日支序号 0-11
 * @param hourZhiIdx 时支序号 0-11
 */
export function lukong(dayGanIdx, dayZhiIdx, hourZhiIdx, data) {
  const d = useData(data);
  const rule = d.lukong || {};
  const seq = ganzhiSeq(dayGanIdx, dayZhiIdx);
  const xun = Math.floor(seq / 10);
  const xunTable = rule['旬空表'] || {};
  const keys = Object.keys(xunTable); // 表顺序：甲子、甲戌、甲申、甲午、甲辰、甲寅
  const key = keys[xun];
  const kongBranches = (key && Array.isArray(xunTable[key])) ? xunTable[key] : [];
  const hourZhi = ZHI[mod(hourZhiIdx, 12)];
  const isHit = kongBranches.includes(hourZhi);
  return {
    isHit,
    kongBranches,
    note: rule.note || '路空：时支落日柱旬空（民俗文化层）。',
    source: rule.source || d._source || '《协纪辨方书》卷九·立成·路空（民俗文化层）'
  };
}

/** 解析 dayInfo → {gi, zi}（兼容 ZR.fromSolar 结构、{ganzhi.day}、干支字符串） */
function dayMeta(dayInfo) {
  if (!dayInfo) throw new TypeError('dayInfo 不能为空');
  if (typeof dayInfo === 'string') {
    const gi = GAN.indexOf(dayInfo.charAt(0));
    const zi = ZHI.indexOf(dayInfo.charAt(1));
    if (gi < 0 || zi < 0) throw new TypeError(`无法解析日干支：${dayInfo}`);
    return { gi, zi };
  }
  const day = dayInfo.ganzhi?.day || dayInfo.day || {};
  const gi = Number.isInteger(day.gi) ? day.gi : GAN.indexOf(day.gan);
  const zi = Number.isInteger(day.zi) ? day.zi : ZHI.indexOf(day.zhi);
  if (gi < 0 || gi == null || Number.isNaN(gi) || zi < 0 || zi == null || Number.isNaN(zi)) {
    throw new TypeError('dayInfo 缺少可解析的日干支（ganzhi.day.gi/zi 或 gan/zhi）');
  }
  return { gi: mod(gi, 10), zi: mod(zi, 12) };
}

/**
 * 综合评估一日十二时辰。
 * @param dayInfo ZR.fromSolar(...) 结果，或含日干支的对象/干支字符串
 * @returns 12 项 [{zhi,ganZhi,verdict,tags:[{name,verdict,note,source}],summary}]
 */
export function evaluateHours(dayInfo, data) {
  const d = useData(data);
  const { gi, zi } = dayMeta(dayInfo);
  const tg = tianguiDamen(GAN[gi], d);
  const sida = d.sidaJishi || {};

  return Array.from({ length: 12 }, (_, hi) => {
    const zhi = ZHI[hi];
    const hgi = hourGanIndex(gi, hi);
    const ganZhi = GAN[hgi] + zhi;
    const tags = [];

    // 1) 贵登天门时：旦/夕二支为吉
    const isDamen = zhi === tg.dan || zhi === tg.xi;
    if (isDamen) {
      tags.push({
        name: '贵登天门',
        verdict: '吉',
        note: `${zhi}时为${GAN[gi]}日贵登天门之${zhi === tg.dan ? '旦' : '夕'}时（${plainHour(zhi + '时').modern}）；${tg.note}`,
        source: tg.source
      });
    }

    // 2) 四大吉时（简化标注）：以贵人临此支作近似，不逐时精排月将盘
    if (isDamen) {
      tags.push({
        name: '四大吉时（简化）',
        verdict: '吉',
        note: `${sida.rule || '月将加时，视天乙贵人所临之宫为吉时'}；本模块未精排月将盘，仅以贵人所临之支（${zhi}）近似标注为吉，原文待考。`,
        source: sida.source || d._source || '《协纪辨方书》卷九·立成·四大吉时（民俗文化层）'
      });
    }

    // 3) 五不遇时：凶
    const wu = wubuyu(gi, hgi, d);
    if (wu.isHit) {
      tags.push({ name: '五不遇时', verdict: '凶', note: wu.reason, source: wu.source });
    }

    // 4) 路空：凶
    const lu = lukong(gi, zi, hi, d);
    if (lu.isHit) {
      tags.push({
        name: '路空',
        verdict: '凶',
        note: `${zhi}时落${GAN[gi]}${ZHI[zi]}日旬空（${lu.kongBranches.join('、')}）；${lu.note}`,
        source: lu.source
      });
    }

    // 汇总：凶煞一票否决，其次吉，否则中性（与工程「辩证裁决」口径一致）
    let verdict = '中性';
    if (tags.some((t) => t.verdict === '凶')) verdict = '凶';
    else if (tags.some((t) => t.verdict === '吉')) verdict = '吉';

    const summary = tags.length
      ? `${ganZhi}时：${tags.map((t) => t.name + '（' + t.verdict + '）').join('、')}；综合判为${verdict}。`
      : `${ganZhi}时：无时神吉凶标注，判为中性。`;

    return { zhi, ganZhi, verdict, tags, summary };
  });
}

/** 诚实标注本模块的考据边界 */
export function boundaryNote() {
  return '时神测算据《协纪辨方书》卷九「立成」时神篇，各书起例有异，贵登天门时/四大吉时口径尤其不一。本模块取一种通例并逐项标注版本差异，原文待考，属民俗文化层，不构成现实决策依据。';
}

export const ShichenJiuxing = {
  loadData,
  dayGanIndex,
  hourGanIndex,
  tianguiDamen,
  wubuyu,
  lukong,
  evaluateHours,
  boundaryNote
};

export default ShichenJiuxing;
