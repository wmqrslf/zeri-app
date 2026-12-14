/**
 * packio.js — 规则包导入/导出与校验（纯函数，无 DOM）
 * 用户自定义规则包 JSON 的结构校验、规范化、合并，供前端文件导入导出使用。
 */

/** 条件语法允许的键 */
const COND_KEYS = ['all', 'any', 'not', 'shensha', 'sha', 'jianshu', 'huangdao', 'xiu', 'direction', 'lunarDay', 'trueSolarTime'];
/** verdict 合法值 */
const VERDICTS = ['宜', '忌', '吉', '凶', '中性'];

/** 校验单个 when 条件（递归） */
export function validateCondition(cond, path = 'when') {
  if (!cond || typeof cond !== 'object' || Array.isArray(cond)) return `${path}: 条件须为对象`;
  const keys = Object.keys(cond);
  for (const k of keys) {
    if (!COND_KEYS.includes(k)) return `${path}.${k}: 不支持的条件键`;
    if (['all', 'any'].includes(k) && !Array.isArray(cond[k])) return `${path}.${k}: 须为数组`;
    if (['all', 'any'].includes(k)) {
      for (let i = 0; i < cond[k].length; i++) {
        const e = validateCondition(cond[k][i], `${path}.${k}[${i}]`);
        if (e) return e;
      }
    }
    if (k === 'not') {
      const e = validateCondition(cond.not, `${path}.not`);
      if (e) return e;
    }
  }
  return null;
}

/** 校验并规范化一个规则包 */
export function validatePack(input) {
  const errors = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, errors: ['规则包须为对象'], pack: null };
  const p = input;
  if (typeof p.id !== 'string' || !/^[a-zA-Z0-9_\u4e00-\u9fa5-]{1,40}$/.test(p.id)) errors.push('id: 须为1-40位字母数字下划线汉字或连字符');
  if (typeof p.name !== 'string' || !p.name.trim()) errors.push('name: 须为非空字符串');
  if (!Array.isArray(p.rules) || p.rules.length === 0) errors.push('rules: 须为非空数组');
  const seen = new Set();
  const rules = [];
  if (Array.isArray(p.rules)) {
    p.rules.forEach((r, i) => {
      if (!r || typeof r !== 'object') { errors.push(`rules[${i}]: 须为对象`); return; }
      const rid = typeof r.id === 'string' ? r.id : `R${i + 1}`;
      if (seen.has(rid)) errors.push(`rules[${i}].id: 重复 id ${rid}`);
      seen.add(rid);
      if (typeof r.affair !== 'string') errors.push(`rules[${i}].affair: 须为字符串`);
      const ce = validateCondition(r.when, `rules[${i}].when`);
      if (ce) errors.push(ce);
      if (!VERDICTS.includes(r.verdict)) errors.push(`rules[${i}].verdict: 须为 ${VERDICTS.join('/')} 之一`);
      const w = Number(r.weight);
      if (!Number.isInteger(w) || w < 1 || w > 10) errors.push(`rules[${i}].weight: 须为1-10的整数`);
      rules.push({
        id: rid,
        affair: String(r.affair || ''),
        when: r.when,
        verdict: r.verdict,
        weight: w,
        reason: String(r.reason || ''),
        sourceText: String(r.sourceText || ''),
        source: String(r.source || '')
      });
    });
  }
  const pack = {
    id: String(p.id || ''), name: String(p.name || ''),
    source: String(p.source || ''), version: String(p.version || ''),
    note: String(p.note || ''), rules,
    imported: true, importedAt: new Date().toISOString()
  };
  return { ok: errors.length === 0, errors, pack };
}

/** 导出规则包为 JSON 字符串（去掉导入元数据，便于再导入） */
export function exportPack(pack) {
  if (!pack || typeof pack !== 'object') throw new TypeError('exportPack: 须传入规则包对象');
  const { id, name, source, version, note, rules } = pack;
  const clean = { id, name, source: source || '', version: version || '', note: note || '', rules: Array.isArray(rules) ? rules : [] };
  return JSON.stringify(clean, null, 2);
}

/** 合并导入包到现有包列表：同 id 覆盖（标注 replaced），否则追加 */
export function mergePack(packs, imported) {
  const list = Array.isArray(packs) ? packs.slice() : [];
  const idx = list.findIndex((p) => p && p.id === imported.id);
  if (idx >= 0) { list[idx] = imported; return { packs: list, replaced: true }; }
  list.push(imported);
  return { packs: list, replaced: false };
}

export const PackIO = { COND_KEYS, VERDICTS, validateCondition, validatePack, exportPack, mergePack };
export default PackIO;
