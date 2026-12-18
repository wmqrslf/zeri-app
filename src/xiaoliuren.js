/**
 * xiaoliuren.js — 民间掐指「小六壬」文化层引擎（纯函数 ESM，独立模块）
 *
 * 【严格隔离 / 边界】
 * 小六壬是民间掐指占法，正统典籍（《协纪辨方书》）不载，与大六壬（liuren.js，
 * 属三式之一）完全不同。本模块**仅作民俗文化了解，不参与任何择日判断**：
 *   1) 本文件不 import 任何模块（包括 calendar.js / 评分 / 报告 / 择日模块）；
 *      农历月、日、时辰由调用方传入，避免与择日历法链产生任何耦合。
 *   2) 不导出任何评分、吉凶折算、宜忌或择日判断接口；返回对象一律带 boundary 字段。
 *   3) 所有吉凶、断语均为民俗文化层话术，不构成现实决策依据。
 *
 * 【算法：掐指六神（可解释的简化口径）】
 * 六神循环顺序：大安、留连、速喜、赤口、小吉、空亡（1~6 位）。
 * 1) 月上起日：农历正月起「大安」，按月数顺数到占月 → 得「月宫」（起例月位）。
 *    月宫序号 = ((农历月 - 1) % 6) + 1。
 * 2) 再从月宫起日：农历初一落在月宫，按日数顺数到占日 → 得「日宫」。
 *    日宫序号 = ((农历月 + 农历日 - 2) % 6) + 1。
 * 3) 日上起时：从日宫起子时，按时辰序号（子=0、丑=1……亥=11）顺数到该时辰 → 得「时宫」。
 *    时宫序号 = ((日宫序号 - 1 + 时辰序号) % 6) + 1。
 * 4) chain 为依次落定的三宫：[月宫, 日宫, 时宫]。
 *
 * 【口径声明】起例各家有异，此为民间简化版：只取「正月起大安、月上起日、日上起时」
 * 一条通行骨架，不涉及年上起月、六神旺衰、应期细断等异说；亦不宣称典籍依据。
 */

/** 显著边界声明：所有返回均携带此字段，且措辞固定、不可关闭 */
export const BOUNDARY = '诸葛亮行军课（民间称小六壬／马前课／六壬时课），民间传说为诸葛亮所创，《协纪》不载，不属本APP择日体系，仅供民俗文化了解，不构成现实决策依据';

/** 六神顺序（掐指循环，索引 0~5 分别对应第 1~6 宫） */
const GOD_ORDER = ['大安', '留连', '速喜', '赤口', '小吉', '空亡'];
/** 十二地支序号：子=0、丑=1 …… 亥=11 */
const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];

/** 模块默认持有的数据表（由 loadData 注入） */
let DEFAULT_DATA = null;

/** 注入/替换数据表（返回所注入数据，便于链式调用） */
export function loadData(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new TypeError('loadData: 需传入小六壬数据表对象');
  }
  if (!Array.isArray(data.gods) || data.gods.length !== 6) {
    throw new TypeError('loadData: 数据表须含 gods 数组且恰为六神六条');
  }
  DEFAULT_DATA = data;
  return DEFAULT_DATA;
}

/** 取本次调用使用的数据：显式 tables > 已注入 data > 抛错提示 */
function useData(tables) {
  const d = tables || DEFAULT_DATA;
  if (!d || typeof d !== 'object' || Array.isArray(d) || !Array.isArray(d.gods) || d.gods.length !== 6) {
    throw new Error('尚未注入数据表，请先调用 loadData(data) 或向 paiPan 显式传入 tables');
  }
  return d;
}

/** 按六神名取条目；缺失则报错，避免静默编造释义 */
function godOf(data, name) {
  const row = data.gods.find((x) => x && x.name === name);
  if (!row) throw new Error(`数据表缺少六神「${name}」条目，请检查 gods 表`);
  return {
    name: row.name,
    element: row.element || '',
    shen: row.shen || '',        // 六神：青龙/朱雀/六合/白虎/勾陈/玄武
    verdict: row.verdict || '',
    theme: row.theme || '',      // 格局主题：身不动时/卒未归时…
    numbers: Array.isArray(row.numbers) ? row.numbers.slice() : [], // 应期数理
    meaning: row.meaning || '',
    verse: row.verse || '',      // 六宫断辞诗
    note: row.note || '',
  };
}

/** 校验并规范化时辰名（接受「辰」或「辰时」） */
function hourIndexOf(hourZhi) {
  const s = String(hourZhi == null ? '' : hourZhi).trim().replace(/时$/, '');
  const idx = ZHI.indexOf(s);
  if (idx < 0) throw new TypeError(`hourZhi 须为十二地支之一（如「辰」），收到：${hourZhi}`);
  return idx;
}

/** 校验整数区间 */
function intInRange(v, min, max, label) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new TypeError(`${label} 须为 ${min}~${max} 的整数，收到：${v}`);
  }
  return n;
}

/**
 * 排盘：月上起日、日上起时，得月宫/日宫/时宫。
 * @param {{lunarMonth:number, lunarDay:number, hourZhi:string}} opts 农历月、农历日、时辰地支
 * @param {object} tables 可选，显式数据表（缺省用 loadData 注入的数据）
 * @returns {{dayGod:object, hourGod:object, chain:string[], summary:string, boundary:string, note:string}}
 */
export function paiPan(opts, tables) {
  const data = useData(tables);
  if (!opts || typeof opts !== 'object') throw new TypeError('paiPan: 需传入排盘参数对象');
  const lunarMonth = intInRange(opts.lunarMonth, 1, 12, 'lunarMonth');
  const lunarDay = intInRange(opts.lunarDay, 1, 30, 'lunarDay');
  const hIdx = hourIndexOf(opts.hourZhi);

  // 三宫序号（1~6）：月上起日 → 日上起时
  const monthPos = ((lunarMonth - 1) % 6) + 1;
  const dayPos = ((lunarMonth + lunarDay - 2) % 6) + 1;
  const hourPos = ((dayPos - 1 + hIdx) % 6) + 1;

  const monthName = GOD_ORDER[monthPos - 1];
  const dayName = GOD_ORDER[dayPos - 1];
  const hourName = GOD_ORDER[hourPos - 1];
  const monthGod = godOf(data, monthName);
  const dayGod = godOf(data, dayName);
  const hourGod = godOf(data, hourName);
  const chain = [monthName, dayName, hourName];
  // 日加时组合断语（仅取通行可核者，未记录则留空，不臆造）
  const comboKey = `${dayName}加${hourName}`;
  const combo = (data.comboPairs && data.comboPairs[comboKey]) || '';

  const summary = [
    `农历${lunarMonth}月${lunarDay}日、${ZHI[hIdx]}时：月上起日，月宫落「${monthName}」，顺数至日得日宫「${dayName}」（${dayGod.verdict}）；`,
    `日上起时，自「${dayName}」顺数至${ZHI[hIdx]}时得时宫「${hourName}」（${hourGod.verdict}）。`,
    `三宫 [${chain.join(' → ')}]；日为事体、时为去向，此为民俗掐指简化排盘，不作择日判断。`,
  ].join('');
  // 明确判词：吉宫吉时→吉，凶宫凶时→凶，其余按民俗说法给"先顺后逆/先难后易"
  const verdict = dayGod.verdict === '吉' && hourGod.verdict === '吉' ? '吉'
    : dayGod.verdict === '凶' && hourGod.verdict === '凶' ? '凶'
      : dayGod.verdict === '吉' ? '先吉后凶' : dayGod.verdict === '凶' ? '先凶后吉' : '平';

  const note = [
    '【起例】正月起大安，按月数顺数到占月得月宫；再从月宫起初一，按农历日数顺数到占日得日宫；从日宫起子时，按时辰顺数到该时辰得时宫。',
    '起例各家有异，此为民间简化版：只取「月上起日、日上起时」通行骨架，不含年上起月及旺衰、应期细断等异说。',
    '小六壬非《协纪辨方书》所载，与大六壬（三式之一）无关；本结果仅供民俗文化了解，不参与择日判断。',
  ].join('');

  return {
    monthGod,
    dayGod,
    hourGod,
    chain,
    verdict,
    combo,
    aliases: Array.isArray(data._aliases) ? data._aliases.slice() : [],
    origin: data._origin ? JSON.parse(JSON.stringify(data._origin)) : null,
    summary,
    boundary: BOUNDARY,
    note,
    // 附加可解释明细，不提供任何评分/择日字段
    _detail: { lunarMonth, lunarDay, hourZhi: ZHI[hIdx], monthPos, dayPos, hourPos, comboKey },
  };
}

/**
 * 数字起卦（民间另一路起课法，与月日时法并列，不混用）
 * 规则（据用户资料）：取三个数，从大安起顺时针数，每数从上一落宫继续（起点算一）；
 * 第三数所落之宫即判断宫。一卦只测一事，数字由占者随意取（第一感觉为准）。
 * @param {number[]} nums 三个正整数
 * @param {object} tables 可选数据表
 */
export function paiPanByNumbers(nums, tables) {
  const data = useData(tables);
  if (!Array.isArray(nums) || nums.length !== 3) throw new TypeError('paiPanByNumbers: 需传入三个数字组成的数组');
  const ns = nums.map((v) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1) throw new TypeError(`数字须为正整数，收到：${v}`);
    return n;
  });
  const pos = [];
  let cur = 1; // 大安为起点
  for (const n of ns) { cur = ((cur - 1 + (n - 1)) % 6) + 1; pos.push(cur); }
  const chain = pos.map((p) => GOD_ORDER[p - 1]);
  const gods = chain.map((name) => godOf(data, name));
  const finalGod = gods[2];
  const shenInfo = data.sixShen && data.sixShen[finalGod.shen];
  return {
    method: '数字起卦',
    numbers: ns,
    chain,
    finalGod,
    verdict: finalGod.verdict === '吉' ? '吉' : finalGod.verdict === '凶' ? '凶' : '平',
    shenDetail: shenInfo ? { name: finalGod.shen, element: shenInfo.element, meaning: shenInfo.meaning } : null,
    summary: `取数 ${ns.join('、')}：自大安起顺数，三宫依次为 ${chain.join(' → ')}；末宫「${finalGod.name}」为判断宫（${finalGod.verdict}）。一卦只测一事，此为民俗掐指简化起法，不作择日判断。`,
    boundary: BOUNDARY,
    note: [
      '【起法】取三个数（随意取或第一感觉），从大安顺时针数，每数从上一落宫起算（起点算一），第三数所落即判断宫。',
      '数字起卦与月日时起卦为民间两路起课法，彼此独立、不混用；起例各家有异，此为通行简化版。',
      '一卦只测一事，求测者未问之事不套断辞；此为民俗文化层，不参与任何择日判断。',
    ].join(''),
    _detail: { pos, nums: ns },
  };
}

/** 吉凶字（兼容「吉」「凶」「平」三态） */
function toneOf(verdict) {
  const v = String(verdict || '').trim();
  if (v.includes('吉') && !v.includes('凶')) return '吉';
  if (v.includes('凶')) return '凶';
  return '平';
}

/** 日宫（事体）+ 时宫（去向）组合的民俗说法 */
function comboOf(dayTone, hourTone) {
  if (dayTone === '吉' && hourTone === '吉') return '两宫皆吉，民俗说法视为先顺后亦顺、事多顺遂';
  if (dayTone === '凶' && hourTone === '凶') return '两宫皆凶，民俗说法视为前后多阻、宜暂缓守静';
  if (dayTone === '吉' && hourTone === '凶') return '日吉时凶，民俗说法视为先顺后逆、初易终难，宜防后着';
  if (dayTone === '凶' && hourTone === '吉') return '日凶时吉，民俗说法视为先难后易、久后转机，宜耐心以待';
  return '吉凶不明或作平论，民俗说法视为吉凶不显、随缘自处';
}

/**
 * 白话断语（民俗口径）：把日宫 + 时宫组合成一段话，并显著重申边界。
 * @param {object} result paiPan 返回的排盘对象
 * @param {string} question 可选，所问之事（只用于措辞，不参与任何判断）
 * @returns {{text:string, boundary:string, note:string}}
 */
export function interpret(result, question = '') {
  if (!result || typeof result !== 'object' || !result.dayGod || !result.hourGod) {
    throw new TypeError('interpret: 需传入 paiPan 返回的排盘对象');
  }
  const d = result.dayGod;
  const h = result.hourGod;
  const dTone = toneOf(d.verdict);
  const hTone = toneOf(h.verdict);
  const asked = String(question == null ? '' : question).trim();
  const lead = asked ? `关于「${asked}」，按民间掐指小六壬的说法：` : '按民间掐指小六壬的说法：';

  const text = [
    lead,
    `日宫落「${d.name}」（${d.element}·${d.shen || '六神未详'}，${d.verdict}）：${d.meaning}`,
    d.verse ? `其断辞曰：${d.verse}` : '',
    `时宫落「${h.name}」（${h.element}·${h.shen || '六神未详'}，${h.verdict}）：${h.meaning}`,
    `日宫主事体、时宫主去向，合而观之——${comboOf(dTone, hTone)}。`,
    result.combo ? `日加时「${result.combo}」` : '',
    d.numbers && d.numbers.length ? `应期数理主 ${d.numbers.join('、')}（可参时日、数量、距离，灵活变通，不可死套）。` : '',
    '以上为民俗文化层的话术，不构成现实决策依据。',
    BOUNDARY,
  ].filter(Boolean).join('');

  const note = [
    '断语由日宫与时宫的民俗释义拼合，吉凶组合仅为民间通说，不参与任何择日评分、宜忌或日期判断。',
    '起例各家有异，此为民间简化版；question 仅用于措辞，不影响排盘结果。',
  ].join('');

  return { text, boundary: BOUNDARY, note };
}

/** 显著边界声明（固定文案，与所有返回的 boundary 字段一致） */
export function boundaryNote() {
  return BOUNDARY;
}

/** Xiaoliuren 对象（仅文化层接口，无任何评分/择日接口） */
export const Xiaoliuren = {
  loadData,
  paiPan,
  paiPanByNumbers,
  interpret,
  boundaryNote,
};

export default Xiaoliuren;
