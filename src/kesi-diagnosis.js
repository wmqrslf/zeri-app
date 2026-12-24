/**
 * kesi-diagnosis.js — 课式结构诊断（大师级）
 * 专业择师拿到日课，先看四柱自身结构：天干生化是否成链、地支是否和顺、
 * 清浊纯杂、格局成败、十神组合——再谈宜忌。本模块做结构层诊断，不替师承裁决。
 * 民俗文化层，流派有异，不构成现实决策依据。
 */

const GAN = '甲乙丙丁戊己庚辛壬癸', ZHI = '子丑寅卯辰巳午未申酉戌亥';
const WX = { '甲': '木', '乙': '木', '丙': '火', '丁': '火', '戊': '土', '己': '土', '庚': '金', '辛': '金', '壬': '水', '癸': '水' };
const ZWX = { '子': '水', '丑': '土', '寅': '木', '卯': '木', '辰': '土', '巳': '火', '午': '火', '未': '土', '申': '金', '酉': '金', '戌': '土', '亥': '水' };
const SHENG = { '木': '火', '火': '土', '土': '金', '金': '水', '水': '木' };
const KE = { '木': '土', '土': '水', '水': '火', '火': '金', '金': '木' };
const LIUHE = { '子': '丑', '丑': '子', '寅': '亥', '亥': '寅', '卯': '戌', '戌': '卯', '辰': '酉', '酉': '辰', '巳': '申', '申': '巳', '午': '未', '未': '午' };
const CHONG = { '子': '午', '午': '子', '丑': '未', '未': '丑', '寅': '申', '申': '寅', '卯': '酉', '酉': '卯', '辰': '戌', '戌': '辰', '巳': '亥', '亥': '巳' };
const HAI = { '子': '未', '未': '子', '丑': '午', '午': '丑', '寅': '巳', '巳': '寅', '卯': '辰', '辰': '卯', '申': '亥', '亥': '申', '酉': '戌', '戌': '酉' }; // 六害据《协纪辨方书》月害条
const SANHE = [['申', '子', '辰'], ['亥', '卯', '未'], ['寅', '午', '戌'], ['巳', '酉', '丑']];
const GANHE = { '甲': '己', '己': '甲', '乙': '庚', '庚': '乙', '丙': '辛', '辛': '丙', '丁': '壬', '壬': '丁', '戊': '癸', '癸': '戊' };

function pillarParts(p) {
  if (!p) return null;
  const g = p.gan || (p.gi != null ? GAN[p.gi] : null);
  const z = p.zhi || (p.zi != null ? ZHI[p.zi] : null);
  return { gan: g, zhi: z, name: p.name || (g && z ? g + z : ''), gel: g ? WX[g] : null, zel: z ? ZWX[z] : null };
}
function relation(g, from, to) { return SHENG[from] === to ? '生' : KE[from] === to ? '克' : from === to ? '比和' : SHENG[to] === from ? '被生' : KE[to] === from ? '被克' : '无关'; }

/** 天干生化链：四柱天干顺次看相邻关系，是否形成连环相生 */
function analyzeStems(pillars) {
  const gs = ['year', 'month', 'day', 'hour'].map((k) => pillarParts(pillars[k])).filter((p) => p && p.gan);
  const chain = [];
  let shengCount = 0, keCount = 0;
  for (let i = 0; i < gs.length - 1; i++) {
    const a = gs[i], b = gs[i + 1];
    const rel = relation(null, a.gel, b.gel);
    const type = rel === '生' ? `${a.gan}生${b.gan}` : rel === '被生' ? `${b.gan}生${a.gan}` : rel === '克' ? `${a.gan}克${b.gan}` : rel === '被克' ? `${b.gan}克${a.gan}` : rel === '比和' ? `${a.gan}${b.gan}比和` : '无直接作用';
    chain.push({ from: a.gan, to: b.gan, type, verdict: rel === '生' || rel === '被生' ? '吉' : rel === '克' || rel === '被克' ? '凶' : '中性' });
    if (rel === '生' || rel === '被生') shengCount++;
    if (rel === '克' || rel === '被克') keCount++;
  }
  // 天干五合
  for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) {
    if (GANHE[gs[i].gan] === gs[j].gan) chain.push({ from: gs[i].gan, to: gs[j].gan, type: `${gs[i].gan}${gs[j].gan}五合`, verdict: '吉' });
  }
  const quality = shengCount >= keCount && shengCount >= 2 ? '生化成链，气机流通' : keCount > shengCount ? '克伐交战，气机不畅' : shengCount === 1 ? '略有生化，未成全链' : '天干少直接作用，平淡';
  return { chain, quality, shengCount, keCount, note: '天干以相邻两柱看生克，五合为吉；生化成链者课式顺畅（民俗文化层）。' };
}

/** 地支关系网络：六合/三合/冲/害/刑 */
function analyzeBranches(pillars) {
  const zs = ['year', 'month', 'day', 'hour'].map((k) => pillarParts(pillars[k])).filter((p) => p && p.zhi);
  const relations = [];
  for (let i = 0; i < zs.length; i++) for (let j = i + 1; j < zs.length; j++) {
    const a = zs[i].zhi, b = zs[j].zhi;
    if (a === b) { relations.push({ a, b, type: '自刑/重复', verdict: '凶' }); continue; }
    let type = null, verdict = '中性';
    if (LIUHE[a] === b) { type = '六合'; verdict = '吉'; }
    else if (CHONG[a] === b) { type = '六冲'; verdict = '凶'; }
    else if (HAI[a] === b) { type = '相害'; verdict = '凶'; }
    else if (SANHE.some((g) => g.includes(a) && g.includes(b))) { type = '三合半局'; verdict = '吉'; }
    if (type) relations.push({ a, b, type, verdict });
  }
  const good = relations.filter((r) => r.verdict === '吉').length;
  const bad = relations.filter((r) => r.verdict === '凶').length;
  const network = bad > good ? '冲刑害多，地支不和' : good >= 2 ? '合局成势，地支和顺' : relations.length ? '有好有忌，需权衡' : '地支少直接作用';
  return { relations, network, good, bad, note: '地支以六合三合为吉、冲害刑为凶；四柱地支全者网络完整（民俗文化层）。' };
}

/** 清浊纯杂：天干是否一气、正偏混杂 */
function analyzePurity(pillars) {
  const gs = ['year', 'month', 'day', 'hour'].map((k) => pillarParts(pillars[k])).filter((p) => p && p.gan);
  const elements = gs.map((p) => WX[p.gan]);
  const unique = [...new Set(elements)];
  const factors = [];
  let score = 50, level = '清';
  if (unique.length === 1) { level = '纯'; score = 85; factors.push('四干同一五行，一气纯清'); }
  else if (unique.length === 2) { score = 70; factors.push('四干两行，较为清纯'); }
  else if (unique.length >= 4) { level = '浊'; score = 35; factors.push('四干四行俱全，气杂'); }
  else { level = '杂'; score = 55; factors.push('四干三行，稍杂'); }
  const hasSheng = analyzeStems(pillars).shengCount >= 2;
  if (hasSheng) { score += 8; factors.push('天干生化成链，减杂增清'); }
  score = Math.max(0, Math.min(100, score));
  return { level, score, factors, note: '一气为纯、四行为浊，生化成链可减杂；清浊为课式结构指标（民俗文化层）。' };
}

/** 格局成败：基于课格识别 + 结构加减 */
function analyzePattern(pillars, deps, tables) {
  let top = null;
  if (deps && deps.kege && tables && tables.kege && typeof deps.kege.analyzeKege === 'function') {
    try { top = deps.kege.analyzeKege(pillars, tables.kege).topPattern; } catch (e) { /* ignore */ }
  }
  if (!top) return { name: '未识别格局', verdict: '中性', success: '无特殊格局', note: '四柱未构成经典格局，按常格论。', source: '课格通例' };
  const good = /吉/.test(top.verdict || '');
  return {
    name: top.name || '未命名格局',
    verdict: top.verdict || '中性',
    success: good ? '格局有成，课式得力' : '格局有忌，须权衡',
    note: top.note || top.judge || '',
    source: top.source || '传统选择课格通例（流派有异，原文待考）'
  };
}

/** 十神组合：以日干为主看其余天干十神 */
function analyzeTenGods(pillars, deps) {
  const d = pillarParts(pillars.day);
  if (!d || !d.gan) return { items: [], note: '日柱不明，十神从略。' };
  const items = [];
  for (const k of ['year', 'month', 'hour']) {
    const p = pillarParts(pillars[k]);
    if (!p || !p.gan) continue;
    let name = '比和', verdict = '中性';
    const rel = relation(null, WX[p.gan], WX[d.gan]);
    if (rel === '生') { name = '印（生身）'; verdict = '吉'; }
    else if (rel === '被生') { name = '食伤（我生）'; verdict = '中性'; }
    else if (rel === '克') { name = '官杀（克身）'; verdict = '中性'; }
    else if (rel === '被克') { name = '财（我克）'; verdict = '吉'; }
    else if (rel === '比和') { name = '比劫（同我）'; verdict = '中性'; }
    items.push({ name, position: { year: '年', month: '月', hour: '时' }[k], verdict, note: `${({ year: '年', month: '月', hour: '时' })[k]}干${p.gan}对日主${d.gan}为${name}。` });
  }
  const good = items.filter((i) => i.verdict === '吉').length;
  return { items, note: good >= 2 ? '财官印食得位，组合较佳（民俗文化层）' : '十神组合平平，按常格论。', source: '子平十神通例（流派有异）' };
}

/** 主入口 */
export function analyze(dayInfo, options = {}) {
  const g = (dayInfo && dayInfo.ganzhi) || {};
  const pillars = options.pillars || g;
  const stems = analyzeStems(pillars);
  const branches = analyzeBranches(pillars);
  const purity = analyzePurity(pillars);
  const pattern = analyzePattern(pillars, options.deps, options.tables);
  const tenGods = analyzeTenGods(pillars, options.deps);
  const patternBonus = pattern.verdict === '吉' ? 10 : pattern.verdict === '凶' ? -10 : 0;
  const rawScore = purity.score * 0.4 + (branches.good - branches.bad) * 6 + 50 * 0.2 + patternBonus;
  const score = Math.max(0, Math.min(100, Math.round(rawScore)));
  const verdict = branches.bad >= 2 || pattern.verdict === '凶' ? '凶' : score >= 72 ? '吉' : score >= 50 ? '中性' : '慎用';
  const summary = `课式结构：天干${stems.quality}，地支${branches.network}，${purity.level}（${purity.score}分），格局「${pattern.name}」${pattern.success}。综合「${verdict}」（${score}分）。`;
  return {
    pillars: {
      year: pillarParts(pillars.year) && pillarParts(pillars.year).name,
      month: pillarParts(pillars.month) && pillarParts(pillars.month).name,
      day: pillarParts(pillars.day) && pillarParts(pillars.day).name,
      hour: pillarParts(pillars.hour) && pillarParts(pillars.hour).name,
    },
    stems, branches, purity, pattern, tenGods,
    overall: { verdict, score, summary },
    boundary: '课式结构诊断为民俗文化层的课式分析，不替师承裁决，不构成现实决策依据。'
  };
}

export function boundaryNote() {
  return '课式结构诊断为民俗文化层：天干生化、地支网络、清浊纯杂、格局成败、十神组合各派取法有异，原文待考，不替师承裁决，不构成现实决策依据。';
}

export const KesiDiagnosis = { analyze, boundaryNote };
export default KesiDiagnosis;
