/**
 * tiaohou.js — 调候与通关喜用修正（可选增强层）
 *
 * 定位：在 zaoming.js 的 takeYongshen 已有简化调候（冬火夏水等）之上，补入
 * 「寒暖燥湿」与「五行相战通关」的精细口径，对喜用做**加权修正**而非推翻：
 * 保留原喜用，把调候/通关喜用插入或提到前列，并返回完整解释链（adjustments）。
 *
 * 本模块为民俗文化层：子平调候/通关流派差异极大、原文待考，不宣称权威，
 * 不构成现实决策依据，不替代命理师判断。只新增本文件，不改动任何现有文件。
 */

import { GAN, ZHI } from './calendar.js';
import { WUXING, ZHI_WUXING, SHENG, KE } from './hunyin.js';

const WUXING_LIST = ['木', '火', '土', '金', '水'];
const EARTH_ZHI = ['辰', '戌', '丑', '未'];

/** 月支 → 季节（子平通行简化口径：寅卯辰春、巳午未夏、申酉戌秋、亥子丑冬；流派有异） */
const SEASON_OF_ZHI = {
  '寅': '春', '卯': '春', '辰': '春',
  '巳': '夏', '午': '夏', '未': '夏',
  '申': '秋', '酉': '秋', '戌': '秋',
  '亥': '冬', '子': '冬', '丑': '冬'
};

/**
 * 四季寒暖燥湿表（子平调候通例的极简骨架）。
 * 值用传统气象词：春温、夏热（燥）、秋凉、冬寒；辰戌丑未土月偏湿。
 * note 为口径说明，不是季节键；查表时请忽略此键。
 */
export const SEASON_CLIMATE = {
  春: '温',
  夏: '热',
  秋: '凉',
  冬: '寒',
  '辰戌丑未月': '湿',
  note: '四季寒暖燥湿简表：春温、夏热、秋凉、冬寒，辰戌丑未土月偏湿。子平调候通例，流派有异，原文待考，民俗参考。'
};

// 传统气象词 → 本模块统一口径（寒/暖/燥/湿/和）
const RAW_TO_CLIMATE = { '温': '暖', '热': '燥', '凉': '和', '寒': '寒', '湿': '湿' };

// 调候喜用通例：寒局喜火、暖/燥局喜水、湿局喜土，气候平和则从略（流派有异）
const CLIMATE_ELEMENTS = {
  '寒': ['火'],
  '暖': ['水'],
  '燥': ['水'],
  '湿': ['土'],
  '和': []
};

const SOURCE_CLIMATE = '子平调候通例（寒喜火、暖燥喜水、湿喜土；寒暖燥湿参月令；民俗参考，流派有异，原文待考）';
const SOURCE_TONGGUAN = '子平通关通例（相战泄化：克方所生且生被克方者为通关之五行；民俗参考，流派有异，原文待考）';

/** 边界声明：诚实标注，不宣称权威 */
export function boundaryNote() {
  return '调候与通关为子平命理民俗文化层的精细口径，流派差异极大，原文待考，不构成现实决策依据；本模块仅作喜用加权修正的解释链，不宣称权威，不替代命理师判断。';
}

/** 取月支，兼容 paipan 的 ganzhi.month.zhi 与 gi/zi 索引形式 */
function monthZhiOf(chart) {
  const g = (chart && chart.ganzhi) || chart || {};
  const m = g.month || {};
  if (m.zhi) return m.zhi;
  if (m.zi != null && ZHI[m.zi]) return ZHI[m.zi];
  return null;
}

/** 四柱干支与五行（兼容字符串/索引两种形式） */
function pillarsOf(chart) {
  const g = (chart && chart.ganzhi) || chart || {};
  return ['year', 'month', 'day', 'hour'].map((k) => {
    const p = g[k];
    if (!p) return null;
    const gan = p.gan || (p.gi != null ? GAN[p.gi] : null);
    const zhi = p.zhi || (p.zi != null ? ZHI[p.zi] : null);
    return {
      key: k, gan, zhi,
      ganEl: gan ? WUXING[gan] : null,
      zhiEl: zhi ? ZHI_WUXING[zhi] : null
    };
  }).filter(Boolean);
}

/** 命局五行分布（天干 + 地支本气；与 zaoming.wuxingDistribution 同口径，不改动其文件） */
function distribution(chart) {
  const count = { '木': 0, '火': 0, '土': 0, '金': 0, '水': 0 };
  for (const p of pillarsOf(chart)) {
    if (p.ganEl) count[p.ganEl] += 1;
    if (p.zhiEl) count[p.zhiEl] += 1;
  }
  return count;
}

/**
 * 由月支定季节与寒暖燥湿，给出调候喜用。
 * @returns {{season:string|null, climate:'寒'|'暖'|'燥'|'湿'|'和', elements:string[], need:string, note:string, source:string}}
 */
export function analyzeClimate(chart) {
  const zhi = monthZhiOf(chart);
  const season = SEASON_OF_ZHI[zhi] || null;
  const isEarthMonth = EARTH_ZHI.includes(zhi);
  const raw = isEarthMonth ? '湿' : (season ? SEASON_CLIMATE[season] : null);
  const climate = RAW_TO_CLIMATE[raw] || '和';

  let elements = (CLIMATE_ELEMENTS[climate] || []).slice();
  // 寒湿兼夹：冬月土湿带寒，调候火土并用（火暖寒土）；夏月湿土晦火，仍以土燥湿为先。
  if (isEarthMonth && season === '冬' && !elements.includes('火')) elements.unshift('火');

  const need = elements.length ? `调候喜${elements.join('、')}` : '气候平和，调候从略';
  const seasonText = season ? `${season}月` : (zhi ? `${zhi}月` : '月令不明');
  const detail = isEarthMonth
    ? `${zhi}月属土，湿气偏重，${season}令${climate === '湿' ? '湿中带寒/燥' : ''}；${need}（土燥湿${season === '冬' ? '，兼取火暖寒土' : season === '夏' ? '，夏土燥可参水润' : ''}）`
    : `${seasonText}气${raw}（${climate}），${need}${climate === '燥' ? '，燥甚可取金为生水之源（参考）' : ''}`;
  const note = `${detail}。${SEASON_CLIMATE.note} 仅为民俗参考，流派有异。`;

  return { season, zhi: zhi || null, climate, elements, need, note, source: SOURCE_CLIMATE };
}

/**
 * 检测命局五行明显阻隔（相战/旺弱悬殊），给出通关五行。
 * 通关取「克方所生、且又生被克方」之五行：金木战→水，水火战→木，
 * 火金战→土，木土战→火，土水战→金（化克为生的简化通例）。
 * @returns {{blocked:Array<{a:string,b:string,element:string}>, suggestions:Array<{element:string,reason:string}>, note:string, source:string}}
 */
export function analyzeTongguan(chart, baseYongshen) {
  const dist = distribution(chart);
  const blocked = [];
  const suggestions = [];
  const seen = new Set();

  for (const a of WUXING_LIST) {
    const b = KE[a];                 // a 克 b
    if (!b) continue;
    const ca = dist[a], cb = dist[b];
    if (ca < 1 || cb < 1) continue;  // 一方不至，不构成相战
    if (ca < 2 && cb < 2) continue;  // 双方皆不旺，不算明显阻隔
    const bridge = SHENG[a];         // a 生 bridge 生 b
    if (!bridge || SHENG[bridge] !== b) continue;

    const pattern = Math.min(ca, cb) <= 1 ? '旺弱悬殊' : '相战';
    const reason = `${a}(${ca})与${b}(${cb})${pattern}，${a}克${b}；用${bridge}通关：${a}生${bridge}、${bridge}生${b}，化克为生`;
    blocked.push({ a, b, element: bridge, counts: { [a]: ca, [b]: cb }, reason });
    if (!seen.has(bridge)) {
      seen.add(bridge);
      suggestions.push({ element: bridge, reason });
    }
  }

  const distText = WUXING_LIST.map((w) => `${w}${dist[w]}`).join('、');
  const note = blocked.length
    ? `命局五行分布[${distText}]，检出${blocked.length}处明显阻隔：${blocked.map((x) => `${x.a}${x.b}用${x.element}`).join('；')}。通关仅为民俗参考，流派有异。`
    : `命局五行分布[${distText}]，未见明显相战阻隔（简化判据：相克双方均现且至少一方≥2），通关从略。`;

  return { blocked, suggestions, note, source: SOURCE_TONGGUAN };
}

/** 兼容 takeYongshen 的结果对象、元素数组或空值 */
function normalizeBase(baseYongshen) {
  if (Array.isArray(baseYongshen)) return { yongshen: baseYongshen.slice(), jishen: [], note: '' };
  if (baseYongshen && typeof baseYongshen === 'object') {
    return {
      yongshen: Array.isArray(baseYongshen.yongshen) ? baseYongshen.yongshen.slice() : [],
      jishen: Array.isArray(baseYongshen.jishen) ? baseYongshen.jishen.slice() : [],
      note: typeof baseYongshen.note === 'string' ? baseYongshen.note : ''
    };
  }
  return { yongshen: [], jishen: [], note: '' };
}

/**
 * 调候与通关加权修正：保留原喜用，把调候/通关喜用插入或提到前列，返回解释链。
 * @param chart 命盘（Hunyin.paipan 结果或含 ganzhi 的对象）
 * @param baseYongshen takeYongshen 结果对象 / 五行数组
 */
export function refineYongshen(chart, baseYongshen) {
  const base = normalizeBase(baseYongshen);
  const climate = analyzeClimate(chart);
  const tongguan = analyzeTongguan(chart, base.yongshen);

  // 调候优先、通关次之；按元素去重，保留先出现者（调候项）
  const priority = [];
  for (const el of climate.elements) {
    priority.push({
      element: el,
      tag: '调候',
      reason: `${climate.season || (climate.zhi || '月令')}令气候${climate.climate}，${climate.need}：${climate.note.split('。')[0]}`,
      source: SOURCE_CLIMATE
    });
  }
  for (const s of tongguan.suggestions) {
    priority.push({ element: s.element, tag: '通关', reason: s.reason, source: SOURCE_TONGGUAN });
  }
  const raised = [];
  for (const c of priority) {
    if (!raised.some((x) => x.element === c.element)) raised.push(c);
  }

  // 加权而非推翻：调候/通关元素置前，其余原喜用按原顺序保留
  const yongshen = [...raised.map((c) => c.element), ...base.yongshen.filter((el) => !raised.some((c) => c.element === el))];
  const adjustments = raised.map((c, idx) => {
    const oldIdx = base.yongshen.indexOf(c.element);
    let from, to;
    if (oldIdx < 0) {
      from = '未列喜用';
      to = `第${idx + 1}位（新增）`;
    } else if (oldIdx !== idx) {
      from = `原第${oldIdx + 1}位`;
      to = `第${idx + 1}位（前移）`;
    } else {
      from = `原第${oldIdx + 1}位`;
      to = `第${idx + 1}位（${c.tag}加权，位次不变）`;
    }
    return { from, to, reason: c.reason, source: `${c.tag}：${c.source}` };
  });

  const jishen = base.jishen.filter((el) => !yongshen.includes(el));
  const raisedText = raised.length ? raised.map((c) => `${c.element}(${c.tag})`).join('、') : '无';
  const note = [
    base.note,
    `本层为加权修正而非推翻原喜用：保留原喜用[${base.yongshen.join('、') || '无'}]，将调候/通关喜用[${raisedText}]插入或提至前列，得修正后喜用[${yongshen.join('、') || '无'}]。`,
    climate.note,
    tongguan.note,
    boundaryNote()
  ].filter(Boolean).join(' ');

  return { yongshen, jishen, adjustments, climate, tongguan, note };
}

export const Tiaohou = {
  SEASON_CLIMATE,
  analyzeClimate,
  analyzeTongguan,
  refineYongshen,
  boundaryNote
};

export default Tiaohou;
