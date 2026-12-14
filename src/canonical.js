/**
 * canonical.js — 典籍立场（据《钦定协纪辨方书》校订）
 * 把神煞/事项分为典籍义例、民俗通行、典籍辨伪三级，给判词加「典籍立场」标注。
 * 属文献考据层，不宣称术数权威；与民俗口径并列呈现，不替用户裁决。
 */

let DATA = null;
export function loadStance(data) { DATA = data || null; return DATA; }
function useData() { if (!DATA) throw new Error('尚未加载典籍立场数据，请先 loadStance'); return DATA; }

const LEVEL_LABEL = { canonical: '典籍义例', folk: '民俗通行', apocryphal: '典籍辨伪' };

/** 给神煞名/ id 定级 */
export function stanceOf(nameOrId, data) {
  const d = data || useData();
  const s = String(nameOrId || '').trim();
  if (d.canonicalItems.includes(s)) return { level: 'canonical', label: LEVEL_LABEL.canonical, note: '《协纪辩方书》正文采纳的义例。', source: d._source };
  const folkHit = d.folkItems.find((x) => x.id === s || x.name === s || s.includes(x.name));
  if (folkHit) return { level: 'folk', label: LEVEL_LABEL.folk, note: folkHit.note, source: d._source };
  const apoHit = d.apocryphalItems.find((x) => x.id === s || x.name === s || (x.name.length > 2 && s.includes(x.name)));
  if (apoHit) return { level: 'apocryphal', label: LEVEL_LABEL.apocryphal, note: apoHit.note, source: d._source };
  return { level: 'unknown', label: '未考', note: '典籍立场未考，按民俗规则收录。', source: d._source };
}

/** 为神煞列表附典籍立场 */
export function annotate(shenshaList = [], data) {
  const d = data || useData();
  return shenshaList.map((s) => ({ ...s, stance: stanceOf(s.name || s.id, d), canonicalLevel: stanceOf(s.name || s.id, d).level }));
}

/** 生成一段判词的典籍立场提示（用于白话/报告） */
export function stanceNote(text, data) {
  const d = data || useData();
  const hits = [];
  for (const x of d.folkItems) if (text && text.includes(x.name)) hits.push(x);
  for (const x of d.apocryphalItems) if (text && text.includes(x.name)) hits.push(x);
  if (!hits.length) return null;
  return {
    hits: hits.map((h) => ({ name: h.name, note: h.note })),
    text: hits.map((h) => `【${h.name}】${h.note}`).join(' '),
    source: d._source
  };
}

/** 全书基本信息与核心义例 */
export function bookInfo(data) {
  const d = data || useData();
  return { ...d.book, levels: d.levels, keyRules: d.keyRules, jianshuJishen: d.jianshuJishen, source: d._source, note: d._note };
}

export function boundaryNote() {
  return '典籍立场为文献考据层：据《钦定协纪辨方书》卷十宜忌、卷三十六辨讹整理，与民俗口径并列呈现；不宣称术数权威，不构成现实决策依据。';
}

export const Canonical = { loadStance, stanceOf, annotate, stanceNote, bookInfo, boundaryNote };
export default Canonical;
