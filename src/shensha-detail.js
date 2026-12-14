/**
 * shensha-detail.js — 神煞四维精细化（主事领域 / 影响强度 / 化解方式）
 * 把神煞从「吉/凶」标签升级为「管什么、多强、怎么解」，并按事项分类过滤。
 * 四维数据来自 data/shensha-dimensions.json（民俗文化层，各书有异）。
 */

let DIMENSIONS = null;
export function loadDimensions(data) {
  if (!data || typeof data !== 'object') throw new TypeError('loadDimensions: 需传入四维数据对象');
  DIMENSIONS = data;
  return DIMENSIONS;
}
function useData() {
  if (!DIMENSIONS) throw new Error('尚未注入神煞四维数据，请先调用 loadDimensions');
  return DIMENSIONS;
}

const DEFAULT = { intensity: '中', domains: ['通用'], governs: '', resolve: '各书化解方式不同，宜参本派通书。', note: '' };

/** 给单条神煞附加四维信息 */
export function annotateOne(hit, category, data) {
  const d = data || useData();
  const meta = (d.items && d.items[hit.id]) || DEFAULT;
  const domains = Array.isArray(meta.domains) ? meta.domains : ['通用'];
  const relevant = !category || domains.includes('通用') || domains.includes(category);
  return {
    ...hit,
    intensity: meta.intensity || DEFAULT.intensity,
    domains,
    governs: meta.governs || DEFAULT.governs,
    resolve: meta.resolve || DEFAULT.resolve,
    note: meta.note || '',
    relevant
  };
}

/** 为神煞列表附加四维信息 */
export function annotate(shenshaList = [], category = '', data) {
  const d = data || useData();
  return shenshaList.map((h) => annotateOne(h, category, d));
}

/** 只保留与当前事项相关的神煞（含通用） */
export function filterRelevant(shenshaList = [], category = '', data) {
  return annotate(shenshaList, category, data).filter((h) => h.relevant);
}

/** 神煞概要统计与化解建议 */
export function summary(shenshaList = [], category = '', data) {
  const d = data || useData();
  const list = annotate(shenshaList, category, d);
  const relevant = list.filter((h) => h.relevant);
  const count = (lv) => relevant.filter((h) => h.intensity === lv).length;
  const big = count('大'), mid = count('中'), small = count('小');
  const advice = [];
  const bigBad = relevant.filter((h) => h.intensity === '大' && /凶/.test(h.auspicious || ''));
  if (bigBad.length) advice.push(`大煞[${bigBad.slice(0, 3).map((h) => h.name).join('、')}]当避，德神难解。`);
  const midBad = relevant.filter((h) => h.intensity === '中' && /凶/.test(h.auspicious || ''));
  if (midBad.length) advice.push(`中煞可参化解方式斟酌：${midBad[0].resolve}`);
  const de = relevant.filter((h) => /吉/.test(h.auspicious || '') && /德|赦/.test(h.name));
  if (de.length) advice.push(`有德神[${de[0].name}]临日，可解小煞。`);
  if (!advice.length) advice.push('未见显著与该事项相关的凶煞，按常规择日即可。');
  return {
    big, mid, small,
    relevantCount: relevant.length,
    total: list.length,
    advice: advice.slice(0, 4),
    source: (d && d._note) || '神煞四维数据（民俗文化层）'
  };
}

export function boundaryNote() {
  return '神煞主事领域、影响强度与化解方式均为民俗文化层的整理，各书有异、原文待考，不构成现实决策依据。';
}

export const ShenshaDetail = { loadDimensions, annotateOne, annotate, filterRelevant, summary, boundaryNote };
export default ShenshaDetail;
