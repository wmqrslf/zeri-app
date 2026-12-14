/**
 * huangli.js — 每日黄历页数据整合（纯函数 ESM）
 * 汇总公历/农历/干支/节气/物候/彭祖百忌/值神/冲煞/宜忌，供黄历页展示。
 * 所有条目为民俗文化层，标注来源级别，不作权威裁决。
 */

let DEFAULT_TABLES = null;
export function loadTables(tables) {
  if (!tables || typeof tables !== 'object') throw new TypeError('loadTables: 需传入数据表对象');
  DEFAULT_TABLES = tables;
  return DEFAULT_TABLES;
}
function useTables(tables) {
  const t = tables || DEFAULT_TABLES;
  if (!t || typeof t !== 'object') throw new Error('尚未注入黄历数据表，请先调用 loadTables');
  return t;
}

/** 彭祖百忌：按日柱干支取 */
export function pengzuOf(dayInfo, tables) {
  const t = useTables(tables);
  const name = dayInfo && dayInfo.ganzhi && dayInfo.ganzhi.day && dayInfo.ganzhi.day.name;
  const row = (t.pengzu || []).find((x) => x.ganzhi === name);
  return row
    ? { ganTaboo: row.ganTaboo, zhiTaboo: row.zhiTaboo, note: row.note || '', source: '彭祖百忌（原文待考，流派有异）' }
    : null;
}

/** 七十二候：按节气与节后天数定候（每候约5天，节气当日为初候） */
export function houOf(dayInfo, tables) {
  const t = useTables(tables);
  const jq = dayInfo && dayInfo.jieqi;
  const jqName = jq && (typeof jq === 'string' ? jq : jq.name);
  if (!jqName) return null;
  const group = (t.hou || []).find((x) => x.term === jqName);
  if (!group || !Array.isArray(group.items)) return null;
  // 计算当日距节气交接的天数
  let days = 0;
  const ut = jq && jq.ut;
  if (ut && dayInfo.solar) {
    const a = Math.floor((14 - dayInfo.solar.m) / 12);
    const y = dayInfo.solar.y + 4800 - a;
    const m = dayInfo.solar.m + 12 * a - 3;
    const jdn = dayInfo.solar.d + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
    const utJdn = ut.y ? (() => { const aa = Math.floor((14 - ut.m) / 12); const yy = ut.y + 4800 - aa; const mm = ut.m + 12 * aa - 3; return ut.d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045; })() : jdn;
    days = Math.max(0, jdn - utJdn);
  }
  const idx = Math.min(2, Math.floor(days / 5));
  const item = group.items[idx];
  return item ? { term: jqName, houIndex: item.houIndex, name: item.name, note: `节气「${jqName}」后第${days}天，第${item.houIndex}候。`, source: '七十二候（原文待考，流派有异）' } : null;
}

/** 值神：按当日黄黑道十二神 */
export function zhishenOf(dayInfo, tables) {
  const t = useTables(tables);
  const shen = dayInfo && (dayInfo.huangdaoShen || (dayInfo.huangdao && dayInfo.huangdao.shen));
  const row = (t.zhishen || []).find((x) => x.name === shen);
  if (row) return { name: row.name, 吉凶: row.吉凶, 宜忌摘要: row.宜忌摘要, source: '黄黑道十二神（原文待考，流派有异）' };
  // 兜底：按黄黑道 name 自推
  return shen ? { name: shen, 吉凶: dayInfo.huangdao === '黄道' ? '吉' : '凶', 宜忌摘要: '黄黑道值神，黄道多宜、黑道多忌。', source: '黄黑道十二神' } : null;
}

/** 冲煞：日支六冲 + 三煞方提示 */
export function chongshaOf(dayInfo) {
  const t = useTables();
  const zi = dayInfo && dayInfo.ganzhi && dayInfo.ganzhi.day && dayInfo.ganzhi.day.zi;
  const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  const CHONG = ['午', '未', '申', '酉', '戌', '亥', '子', '丑', '寅', '卯', '辰', '巳'];
  if (zi == null) return null;
  return {
    冲: `冲${CHONG[zi]}（${ZHI[zi]}日冲${CHONG[zi]}）`,
    煞: '',
    note: (t && t.chongsha && t.chongsha.note) || '冲按地支六冲推定，煞方见方位页。',
    source: (t && t.chongsha && t.chongsha.source) || '传统通书（流派有异）'
  };
}

/** 宜忌摘要：从已评估的规则包结果取（避免循环依赖，由调用方传入 results） */
export function yijiOf(results = []) {
  const arr = Array.isArray(results) ? results : [];
  const good = [], bad = [];
  for (const r of arr) {
    const ev = (r && r.evidence) || [];
    for (const e of ev) {
      const label = e.reason || e.ruleId || e.rule || e.sourceText || '';
      if (!label) continue;
      const v = String(e.verdict || '');
      if (/宜|吉/.test(v)) good.push(label);
      else if (/忌|凶/.test(v)) bad.push(label);
    }
  }
  return { 宜: [...new Set(good)].slice(0, 12), 忌: [...new Set(bad)].slice(0, 12), source: '各流派规则包（并列呈现）' };
}

/** 完整黄历页数据 */
export function buildHuangli(dayInfo, opts = {}) {
  const t = useTables(opts.tables);
  const o = opts || {};
  return {
    date: dayInfo && dayInfo.solar && dayInfo.solar.iso,
    solar: dayInfo && dayInfo.solar,
    lunar: dayInfo && dayInfo.lunar,
    ganzhi: dayInfo && dayInfo.ganzhi,
    zodiac: dayInfo && dayInfo.zodiac,
    jieqi: (dayInfo && dayInfo.jieqi && (typeof dayInfo.jieqi === 'string' ? dayInfo.jieqi : dayInfo.jieqi.name)) || '',
    hou: houOf(dayInfo, t),
    pengzu: pengzuOf(dayInfo, t),
    zhishen: zhishenOf(dayInfo, t),
    chongsha: chongshaOf(dayInfo),
    yiji: yijiOf(o.packResults || []),
    sourceGrade: (t && t.yijiSource) || '',
    note: (t && t._note) || ''
  };
}

export function boundaryNote() {
  return '黄历条目为民俗文化层，各版本宜忌有异，彭祖百忌与七十二候按通行版本整理，原文待考，不编页码，不作现实决策依据。';
}

export const Huangli = { loadTables, pengzuOf, houOf, zhishenOf, chongshaOf, yijiOf, buildHuangli, boundaryNote };
export default Huangli;
