/**
 * qizheng.js — 七政四余纯函数模块（文化层面静态说明 + 七曜值日查询）
 *
 * 数据由 data/qizheng-siyu.json 提供，前端 fetch 后通过 loadTables(tables) 注入；
 * 所有函数均可显式传入 tables（便于测试与多表替换）。
 *
 * 【边界】七政四余在择日中属较高阶星象体系，本模块不实现真实星历推步；
 * 四余为虚构天文点/神煞，吉凶流派差异极大。所有结论带 source 标注，不作权威依据。
 */

/** 模块默认持有的数据表（由 loadTables 注入） */
let DEFAULT_TABLES = null;

/** 七曜配星期：0=周日…6=周六 → 日、月、火、水、木、金、土（通书常见口径） */
const YAO_BY_WEEKDAY = ['日', '月', '火', '水', '木', '金', '土'];

/** 注入/替换数据表（前端 fetch 后传入；返回所注入的表，便于链式调用） */
export function loadTables(tables) {
  if (!tables || typeof tables !== 'object' || Array.isArray(tables)) {
    throw new TypeError('loadTables: 需传入七政四余数据表对象');
  }
  DEFAULT_TABLES = tables;
  return DEFAULT_TABLES;
}

/** 取得本次调用使用的数据表：显式 tables > 已注入表 > 抛错提示 */
function useTables(tables) {
  const t = tables || DEFAULT_TABLES;
  if (!t || typeof t !== 'object') {
    throw new Error('尚未注入数据表，请先调用 loadTables(tables) 或向函数显式传入 tables');
  }
  return t;
}

/** 从事项名/id 或对象取字符串名 */
function affairName(affair) {
  if (affair && typeof affair === 'object') return affair.name || affair.id || '';
  return typeof affair === 'string' ? affair : '';
}

/** 将条目 宜/忌 列表与事项名匹配（兼容括号附注与包含写法） */
function inList(list, name) {
  if (!Array.isArray(list) || !name) return false;
  return list.some((x) => {
    const s = String(x).replace(/（.*?）/, '').trim();
    return s === name || s.includes(name) || name.includes(s);
  });
}

/**
 * 按星期序号取值日曜。
 * @param {number} weekday0to6 0=周日, 1=周一, …, 6=周六
 * @param {object} tables 可选，显式数据表
 * @returns {object|null} 七曜条目 {name, planet, yao, weekday, ...}
 */
export function yaoOfWeekday(weekday0to6, tables) {
  const t = useTables(tables);
  const w = typeof weekday0to6 === 'string' && /^\d+$/.test(weekday0to6) ? Number(weekday0to6) : weekday0to6;
  if (!Number.isInteger(w) || w < 0 || w > 6) return null;
  const yao = YAO_BY_WEEKDAY[w];
  const list = Array.isArray(t.qizheng) ? t.qizheng : [];
  return list.find((r) => r.yao === yao || r.name === yao) || null;
}

/**
 * 按名称取七曜条目（兼容「日」「日曜」「日曜日」「太阳」等写法）。
 * @param {string} name 曜名
 * @param {object} tables 可选，显式数据表
 * @returns {object|null}
 */
export function yaoInfo(name, tables) {
  const t = useTables(tables);
  if (typeof name !== 'string') return null;
  const raw = name.trim();
  const q = raw.replace(/曜日?$/, '').trim();
  const list = Array.isArray(t.qizheng) ? t.qizheng : [];
  // 匹配曜名、七曜名，或行星名（含「金星（太白）」括号中的别名「太白」）
  return list.find((r) => {
    if (r.name === q || r.yao === q || r.planet === q || r.planet === raw) return true;
    const aliases = String(r.planet || '').match(/（(.+?)）/g) || [];
    return aliases.some((a) => a.slice(1, -1) === q);
  }) || null;
}

/** 四余列表（返回原表条目的浅拷贝，不修改原表） */
export function siyuList(tables) {
  const t = useTables(tables);
  return Array.isArray(t.siyu) ? t.siyu.map((r) => ({ ...r })) : [];
}

/**
 * 七曜值日 × 事项评估（文化层面，不推步星历）。
 * @param {number} weekday 0=周日…6=周六
 * @param {string|object} affairName 事项名或事项对象
 * @param {object} tables 可选，显式数据表
 * @returns {{yao:object, 宜忌:Array, note:string, source:string}}
 */
export function evaluateSevenYao(weekday, affair, tables) {
  const t = useTables(tables);
  const yao = yaoOfWeekday(weekday, t);
  if (!yao) {
    return {
      yao: null,
      宜忌: [],
      note: `星期序号 ${weekday} 无效或无对应七曜条目。${boundaryNote(t)}`,
      source: '传统七曜值日通书（流派有异；原文待考）'
    };
  }

  const aff = affairName(affair);
  const yiji = [];
  if (aff) {
    if (inList(yao['宜'], aff)) {
      yiji.push({ verdict: '宜', name: aff, reason: `${yao.name}曜（${yao.weekday}）传统列宜${aff}，民俗文化参考。`, source: yao.source || '' });
    }
    if (inList(yao['忌'], aff)) {
      yiji.push({ verdict: '忌', name: aff, reason: `${yao.name}曜（${yao.weekday}）传统列忌${aff}，民俗文化参考。`, source: yao.source || '' });
    }
  }
  if (yiji.length === 0) {
    yiji.push({
      verdict: '中性',
      name: aff || '通用',
      reason: `本表未列出「${aff || '该事项'}」与${yao.name}曜的明确宜忌，按中性处理；七曜吉凶流派有异，原文待考。`,
      source: yao.source || ''
    });
  }

  const note = `${yao.weekday}值${yao.name}曜（${yao.planet}，${yao.element}）：${yao.nature || ''} ${yao.note || ''} ${boundaryNote(t)}`;
  return { yao, 宜忌: yiji, note, source: yao.source || '传统七曜值日通书（流派有异；原文待考）' };
}

/** 返回整体边界说明字符串（明确不实现真实星历推步、不作权威依据） */
export function boundaryNote(tables) {
  const t = tables || DEFAULT_TABLES;
  return (t && typeof t.note === 'string' && t.note)
    ? t.note
    : '七政四余在择日中属较高阶的星象体系，本 APP 仅提供文化层面的静态说明与七曜值日查询，不实现真实星历推步；精确七政四余排盘需专业星历，本模块不作权威依据。';
}

export const Qizheng = {
  loadTables,
  yaoOfWeekday,
  yaoInfo,
  siyuList,
  evaluateSevenYao,
  boundaryNote
};
export default Qizheng;
