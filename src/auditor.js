/**
 * auditor.js — 专业校验器（规则包/数据一致性/评分口径审计）
 * 输出结构化体检报告，帮助维护者发现规则条目问题与口径不一致。
 * 纯函数、无 DOM。
 */

const VERDICTS = ['宜', '忌', '吉', '凶', '中性'];
const COND_KEYS = ['all', 'any', 'not', 'shensha', 'sha', 'jianshu', 'huangdao', 'xiu', 'direction', 'lunarDay', 'trueSolarTime'];

/** 递归校验 when 条件 */
export function checkCondition(cond, path = 'when') {
  const issues = [];
  if (!cond || typeof cond !== 'object' || Array.isArray(cond)) { issues.push(`${path}: 条件须为对象`); return issues; }
  for (const k of Object.keys(cond)) {
    if (!COND_KEYS.includes(k)) { issues.push(`${path}.${k}: 不支持的条件键`); continue; }
    if (['all', 'any'].includes(k)) {
      if (!Array.isArray(cond[k])) { issues.push(`${path}.${k}: 须为数组`); continue; }
      cond[k].forEach((c, i) => issues.push(...checkCondition(c, `${path}.${k}[${i}]`)));
    } else if (k === 'not') issues.push(...checkCondition(cond.not, `${path}.not`));
  }
  return issues;
}

/** 审计单个规则包 */
export function auditPack(pack, ctx = {}) {
  const issues = [];
  const warn = [];
  if (!pack || typeof pack !== 'object') return { id: '', issues: ['规则包非对象'], warn, stats: {} };
  const rules = Array.isArray(pack.rules) ? pack.rules : [];
  if (!rules.length) issues.push('规则包无规则');
  const ids = new Set();
  const byAffair = {};
  let weightSum = 0, good = 0, bad = 0, neutral = 0;
  rules.forEach((r, i) => {
    const tag = `rules[${i}]`;
    if (!r || typeof r !== 'object') { issues.push(`${tag}: 非对象`); return; }
    const id = String(r.id || '');
    if (!id) issues.push(`${tag}: 缺 id`);
    else if (ids.has(id)) issues.push(`${tag}: 重复 id ${id}`);
    else ids.add(id);
    if (typeof r.affair !== 'string' || !r.affair) issues.push(`${tag}: affair 非法`);
    issues.push(...checkCondition(r.when, `${tag}.when`).map((e) => `${e}`));
    if (!VERDICTS.includes(r.verdict)) issues.push(`${tag}.verdict: 非法 ${r.verdict}`);
    const w = Number(r.weight);
    if (!Number.isInteger(w) || w < 1 || w > 10) issues.push(`${tag}.weight: 越界 ${r.weight}`);
    weightSum += w;
    if (/宜|吉/.test(r.verdict)) good++; else if (/忌|凶/.test(r.verdict)) bad++; else neutral++;
    if (!r.source || r.source === '未注明') warn.push(`${tag}: 出处未注明`);
    if (!r.sourceText && !r.reason) warn.push(`${tag}: 原文与理由皆空`);
    byAffair[r.affair] = (byAffair[r.affair] || 0) + 1;
  });
  // 口径审计：吉凶比例失衡提示
  const total = good + bad + neutral;
  if (total > 0 && bad / total > 0.6) warn.push(`凶象规则占比 ${(bad / total * 100).toFixed(0)}% 偏高，注意口径是否过苛`);
  if (total > 0 && good / total > 0.85) warn.push(`吉象规则占比 ${(good / total * 100).toFixed(0)}% 偏高，注意口径是否过宽`);
  return {
    id: String(pack.id || ''), name: String(pack.name || ''),
    issues, warn,
    stats: { rules: rules.length, good, bad, neutral, avgWeight: rules.length ? +(weightSum / rules.length).toFixed(2) : 0, affairs: Object.keys(byAffair).length, byAffair }
  };
}

/** 审计多个包 + 事项覆盖一致性 */
export function auditAll(packs, affairs = []) {
  const packsReport = packs.map((p) => auditPack(p));
  const issues = packsReport.flatMap((r) => r.issues.map((e) => `[${r.id}] ${e}`));
  const warn = packsReport.flatMap((r) => r.warn.map((e) => `[${r.id}] ${e}`));
  // 事项覆盖
  const ids = new Set(affairs.map((a) => a.id));
  const covered = new Set();
  packs.forEach((p) => (p.rules || []).forEach((r) => covered.add(r.affair)));
  const uncovered = [...ids].filter((id) => !covered.has(id));
  if (uncovered.length) issues.push(`事项未覆盖: ${uncovered.join('、')}`);
  // 规则 id 跨包重复
  const allIds = new Map();
  packs.forEach((p) => (p.rules || []).forEach((r) => {
    if (!r.id) return;
    if (!allIds.has(r.id)) allIds.set(r.id, new Set());
    allIds.get(r.id).add(p.id);
  }));
  const crossDup = [...allIds.entries()].filter(([, set]) => set.size > 1).map(([id, set]) => `${id}@${[...set].join(',')}`);
  if (crossDup.length) warn.push(`跨包重复规则 id(${crossDup.length}): ${crossDup.slice(0, 5).join(' ')}${crossDup.length > 5 ? '…' : ''}`);
  const score = Math.max(0, 100 - issues.length * 3 - warn.length * 0.5);
  return {
    ok: issues.length === 0,
    score: Math.round(score),
    issues, warn,
    packs: packsReport,
    coverage: { affairs: ids.size, covered: covered.size, uncovered },
    summary: `${packs.length} 个规则包，${ids.size} 事项，${issues.length} 项错误，${warn.length} 项提醒，健康度 ${Math.round(score)}。`,
    note: '校验器检查结构与口径一致性，不评判术数结论真伪；出自民俗文化层。'
  };
}

export function boundaryNote() {
  return '专业校验器检查规则包结构、事项覆盖与口径均衡，不评判术数结论真伪；规则为民俗文化层，出处与原文待考。';
}

export const Auditor = { VERDICTS, COND_KEYS, checkCondition, auditPack, auditAll, boundaryNote };
export default Auditor;
