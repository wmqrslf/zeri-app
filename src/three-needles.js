/**
 * three-needles.js — 罗盘三针（正针／中针／缝针）方位换算引擎
 *
 * 典籍依据：《协纪辨方书》卷二·本原二
 * 「地理家有三针：一曰正针，乃二十四山之正位，定向用之；一曰中针，
 *   其子位在正针壬子二位之中（先半位），格龙用之；一曰缝针，其子位在
 *   子癸二位之缝（後半位），消砂纳水用之。故中针与缝针差一位。在中针
 *   则曰双山五行，在缝针则曰三合五行，其实皆双山法也。」
 * 原文地址：https://www.diancangwang.cn/xuanxuewushu/b4f4d36d8c8a/75efc554c881.html
 *
 * 【边界】本模块只做传统罗盘文化层的方位换算与五行配属提示，属民俗文化层，
 * 各流派有异；格龙、消砂纳水须实地罗盘核定，非确定性结论，不作施工依据。
 */

/** 正针二十四山顺序：子 0°，每山 15°（子山居中于 0°，区间 352.5°–7.5°） */
export const SHAN_ORDER = ['子', '癸', '丑', '艮', '寅', '甲', '卯', '乙', '辰', '巽', '巳', '丙', '午', '丁', '未', '坤', '申', '庚', '酉', '辛', '戌', '乾', '亥', '壬'];

const SOURCE = '《协纪辨方书》卷二·本原二（中华典藏网：https://www.diancangwang.cn/xuanxuewushu/b4f4d36d8c8a/75efc554c881.html）';

/** 内置兜底表（前端未 fetch JSON 时仍可独立调用；传入 tables 优先） */
const FALLBACK_TABLES = {
  needles: [
    { id: 'zheng', name: '正针', offset: 0, use: '定向', description: '二十四山之正位，定向用之。' },
    { id: 'zhong', name: '中针', offset: -7.5, use: '格龙', description: '子位在壬子之中（先半位），格龙用之，配双山五行。' },
    { id: 'feng', name: '缝针', offset: 7.5, use: '消砂纳水', description: '子位在子癸之缝（後半位），消砂纳水用之，配三合五行。' }
  ],
  shanOrder: SHAN_ORDER,
  shanGong: {
    子: '坎', 癸: '坎', 丑: '艮', 艮: '艮', 寅: '艮', 甲: '震', 卯: '震', 乙: '震',
    辰: '巽', 巽: '巽', 巳: '巽', 丙: '离', 午: '离', 丁: '离', 未: '坤', 坤: '坤',
    申: '坤', 庚: '兑', 酉: '兑', 辛: '兑', 戌: '乾', 乾: '乾', 亥: '乾', 壬: '坎'
  },
  shuangshanPairs: [
    { pair: ['坤', '申'], element: '水', ju: '水局' },
    { pair: ['壬', '子'], element: '水', ju: '水局' },
    { pair: ['乙', '辰'], element: '水', ju: '水局' },
    { pair: ['乾', '亥'], element: '木', ju: '木局' },
    { pair: ['甲', '卯'], element: '木', ju: '木局' },
    { pair: ['丁', '未'], element: '木', ju: '木局' },
    { pair: ['艮', '寅'], element: '火', ju: '火局' },
    { pair: ['丙', '午'], element: '火', ju: '火局' },
    { pair: ['辛', '戌'], element: '火', ju: '火局' },
    { pair: ['巽', '巳'], element: '金', ju: '金局' },
    { pair: ['庚', '酉'], element: '金', ju: '金局' },
    { pair: ['癸', '丑'], element: '金', ju: '金局' }
  ]
};

/** 模块默认表（与工程其它模块一致的 loadTables 注入风格） */
let DEFAULT_TABLES = null;

export function loadTables(tables) {
  if (!tables || typeof tables !== 'object') throw new TypeError('loadTables: 需传入数据表对象');
  DEFAULT_TABLES = tables;
  return DEFAULT_TABLES;
}

function resolveTables(tables) {
  const t = tables || DEFAULT_TABLES || {};
  return {
    needles: Array.isArray(t.needles) && t.needles.length === 3 ? t.needles : FALLBACK_TABLES.needles,
    shanOrder: Array.isArray(t.shanOrder) && t.shanOrder.length === 24 ? t.shanOrder : SHAN_ORDER,
    shanGong: t.shanGong && typeof t.shanGong === 'object' ? t.shanGong : FALLBACK_TABLES.shanGong,
    shuangshanPairs: Array.isArray(t.shuangshanPairs) && t.shuangshanPairs.length === 12 ? t.shuangshanPairs : FALLBACK_TABLES.shuangshanPairs
  };
}

const normalize = (d) => ((d % 360) + 360) % 360;

/** 按「山居中于整 15°」取山；交界处统一左闭右开、归下一山（半位归右） */
function shanAt(degree, tables) {
  const d = normalize(degree);
  const order = tables.shanOrder;
  // 子山以 0° 为中心（区间 352.5°–7.5°），故令 t = d + 7.5 后取 floor(t/15)：
  // t∈[0,15) → 子、[15,30) → 癸、……、[345,360) → 壬。
  const t = normalize(d + 7.5);
  const index = Math.floor(t / 15) % 24;
  const shan = order[index];
  const residue = t % 15;
  const onBoundary = residue < 1e-6;
  return { shan, gong: tables.shanGong[shan] || '', index, effectiveDegree: d, onBoundary };
}

function pairOf(shan, tables) {
  const found = tables.shuangshanPairs.find((p) => Array.isArray(p.pair) && p.pair.includes(shan));
  if (!found) return null;
  return {
    pair: [found.pair[0], found.pair[1]],
    element: found.element,
    ju: found.ju || `${found.element}局`,
    source: SOURCE
  };
}

/**
 * 给定正针方位角，返回三针下的山、卦与五行配属。
 * @param {number} degree 正针方位角（0–360）
 * @param {object} [tables] 数据表；缺省用 loadTables 注入值或内置兜底表
 */
export function needlesOf(degree, tables) {
  if (!Number.isFinite(degree)) throw new TypeError('needlesOf: degree 需为有限数值（0–360）');
  const t = resolveTables(tables);
  const d = normalize(degree);
  const config = {};
  for (const n of t.needles) config[n.id] = n;

  const zhengCfg = config.zheng || FALLBACK_TABLES.needles[0];
  const zhongCfg = config.zhong || FALLBACK_TABLES.needles[1];
  const fengCfg = config.feng || FALLBACK_TABLES.needles[2];

  const zRaw = shanAt(d + zhengCfg.offset, t);
  const zRawZhong = shanAt(d + zhongCfg.offset, t);
  const zRawFeng = shanAt(d + fengCfg.offset, t);

  const zheng = {
    shan: zRaw.shan, gong: zRaw.gong, use: zhengCfg.use || '定向', offset: zhengCfg.offset
  };
  const zhong = {
    shan: zRawZhong.shan, gong: zRawZhong.gong, use: zhongCfg.use || '格龙', offset: zhongCfg.offset,
    shuangshan: pairOf(zRawZhong.shan, t)
  };
  const feng = {
    shan: zRawFeng.shan, gong: zRawFeng.gong, use: fengCfg.use || '消砂纳水', offset: fengCfg.offset,
    sanhe: pairOf(zRawFeng.shan, t)
  };

  const boundaryParts = [];
  if (zRaw.onBoundary) boundaryParts.push(`正针归算 ${fmt(zRaw.effectiveDegree)}° 在两山交界`);
  if (zRawZhong.onBoundary) boundaryParts.push(`中针归算 ${fmt(zRawZhong.effectiveDegree)}° 在两山交界（壬—子交界）`);
  if (zRawFeng.onBoundary) boundaryParts.push(`缝针归算 ${fmt(zRawFeng.effectiveDegree)}° 在两山交界（子—癸交界）`);
  const boundary = boundaryParts.length
    ? `${boundaryParts.join('；')}，本模块按「半位归右」（左闭右开）归入下一山；交界归属各流派有异，须实地罗盘核定。`
    : '三针归算度数均未落在两山交界；半位交界处的归属各流派有异，仍须实地罗盘核定。';

  return {
    degree: d,
    zheng, zhong, feng,
    note: `正针定向、中针格龙（双山五行）、缝针消砂纳水（三合五行），中针与缝针差一位。${boundaryNote()}`,
    source: SOURCE,
    boundary
  };
}

function fmt(n) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/**
 * 给定山名，返回其双山配对与三合五行局（中针双山、缝针三合同用此表）。
 * @param {string} shan 二十四山之一，如 '壬'
 */
export function shuangshanOf(shan, tables) {
  if (typeof shan !== 'string' || !shan) throw new TypeError('shuangshanOf: shan 需为山名字符串');
  const t = resolveTables(tables);
  const result = pairOf(shan, t);
  if (!result) throw new RangeError(`shuangshanOf: 未知山名「${shan}」`);
  return {
    ...result,
    note: `「${result.pair.join('')}」双山相配，属${result.ju}；正五行乃五行之质，双山五行乃五行之气，推龙气之生旺用双山而不用正五行也。${boundaryNote()}`
  };
}

/** 三针说明（含用途与五行系统） */
export function listNeedles() {
  const t = resolveTables(DEFAULT_TABLES);
  const elementSystem = { zheng: '正五行', zhong: '双山五行', feng: '三合五行' };
  return t.needles.map((n) => ({
    id: n.id,
    name: n.name,
    offset: n.offset,
    use: n.use || '',
    element_system: elementSystem[n.id] || '',
    note: `${n.description || ''} ${boundaryNote()}`.trim()
  }));
}

/** 边界声明：民俗文化层、各流派有异、格龙消砂纳水须实地罗盘、非确定性、不作施工依据 */
export function boundaryNote() {
  return '民俗文化层、各流派有异、格龙消砂纳水须实地罗盘、非确定性、不作施工依据。三针仅作传统方位配属的文化层参考，实际坐向与龙水须由专业人员现场核定。';
}

export const ThreeNeedles = {
  needlesOf, shuangshanOf, listNeedles, boundaryNote, loadTables,
  SHAN_ORDER, source: SOURCE
};

export default ThreeNeedles;
