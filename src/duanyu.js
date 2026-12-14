/**
 * duanyu.js — 分事项判词断语库（纯函数 ESM，无 DOM / 无副作用）
 *
 * 数据由 data/duanyu-tables.json 提供，前端 fetch 后通过 loadTables(tables) 注入。
 * 断语按事项分别撰写：签合同的断语谈条款签约、嫁娶的断语谈婚嫁、
 * 安葬的断语谈茔域——即「所选事项只出现对应事项的断语」。
 *
 * 【边界】断语为民俗文化层的话术，非确定性预测，不构成现实决策依据。
 */

/** 模块默认持有的数据表（由 loadTables 注入） */
let DEFAULT_TABLES = null;

export function loadTables(tables) {
  if (!tables || typeof tables !== 'object') throw new TypeError('loadTables: 需传入数据表对象');
  DEFAULT_TABLES = tables;
  return DEFAULT_TABLES;
}

function useTables(tables) {
  const t = tables || DEFAULT_TABLES;
  if (!t || typeof t !== 'object') {
    throw new Error('尚未注入数据表，请先调用 loadTables(tables) 或向函数显式传入 tables');
  }
  return t;
}

/**
 * 取某事项的忌讳字词（保留供其它功能参考；断语生成本身不做过滤，
 * 因为断语数据已按事项撰写，天然贴合所选事项）。
 */
export function tabooOf(affairId, category, tables) {
  const t = useTables(tables);
  const out = [];
  const seen = new Set();
  const add = (list) => {
    if (!Array.isArray(list)) return;
    for (const w of list) {
      if (typeof w !== 'string') continue;
      const s = w.trim();
      if (s && !seen.has(s)) { seen.add(s); out.push(s); }
    }
  };
  const specific = t.matterSpecific && t.matterSpecific[affairId];
  if (specific) add(specific.taboo);
  if (category && t.categories && t.categories[category]) add(t.categories[category].taboo);
  return out;
}

/** 兼容旧接口：检测文本中是否出现某些词（不再用于断语过滤） */
export function containsTaboo(text, tabooList) {
  const s = String(text == null ? '' : text);
  const hits = [];
  if (!Array.isArray(tabooList)) return { has: false, hits };
  for (const w of tabooList) {
    if (typeof w !== 'string' || !w) continue;
    if (s.includes(w) && !hits.includes(w)) hits.push(w);
  }
  return { has: hits.length > 0, hits };
}

/** 兼容旧接口：原样返回文本（不再做雅词替换） */
export function sanitize(text) {
  return String(text == null ? '' : text);
}

/** 占位符替换：{事项}/{日期}/{grade} */
function fillPlaceholders(text, ctx, grade, affairName) {
  const date = ctx && (ctx.date || ctx.day) ? String(ctx.date || ctx.day) : '';
  return String(text == null ? '' : text)
    .replace(/\{事项\}/g, affairName)
    .replace(/\{日期\}/g, date)
    .replace(/\{grade\}/g, String(grade))
    .replace(/\{[^{}]+\}/g, '');
}

/**
 * 生成所选事项的判词断语。
 * 直接取该事项、该等级的成品断语（断语数据已按事项分别撰写），
 * 不做忌讳字词过滤——只为「断语只对应所选事项」。
 * @returns {{text:string, affair:string, grade:string, source:string}}
 */
export function generate(affairId, category, grade, context, tables) {
  const t = useTables(tables);
  const ctx = context || {};
  const specific = (t.matterSpecific && t.matterSpecific[affairId]) || null;
  const affairName = ctx.affairName || (specific && specific.name) || affairId || '';

  let raw = specific && specific.sampleVerdicts && specific.sampleVerdicts[grade];
  let source = 'sample';
  if (!raw) {
    const templates = (t.verdicts && t.verdicts[grade] && t.verdicts[grade].templates) || [];
    raw = templates.length ? templates[0] : '{事项}择此日，宜从容斟酌而行。';
    source = 'template';
  }
  if (Array.isArray(raw)) raw = raw[0] || '';

  return {
    text: fillPlaceholders(raw, ctx, grade, affairName),
    affair: affairName,
    grade: String(grade),
    source
  };
}

export function listCategories(tables) {
  return Object.keys(useTables(tables).categories || {});
}

/** 列出数据中所有事项 id（供界面校验） */
export function listMatters(tables) {
  return Object.keys(useTables(tables).matterSpecific || {});
}

export function boundaryNote() {
  return '断语为民俗文化层的话术，按所选事项分别撰写、只出对应事项的断语；非确定性预测，不构成现实决策依据。';
}

export const Duanyu = {
  loadTables, tabooOf, containsTaboo, sanitize, generate,
  listCategories, listMatters, boundaryNote
};
export default Duanyu;
