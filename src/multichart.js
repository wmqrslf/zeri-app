/**
 * multichart.js — 多命主合择（双八字喜用交集/冲突/双补评分）
 * 嫁娶、签约、合作往往涉及双方：日课宜同时补益双方喜用，避免只益一方、损另一方。
 * 民俗文化层，流派有异，不构成现实决策依据。
 */

/** 从命盘取喜用（兼容已 enhance 的 yongshen 字段或现算） */
function yongshenOf(chart, deps = {}) {
  if (!chart) return { yongshen: [], jishen: [] };
  if (Array.isArray(chart.yongshen) && chart.yongshen.length) return { yongshen: chart.yongshen, jishen: chart.jishen || [] };
  if (deps.zaoming && typeof deps.zaoming.takeYongshen === 'function') return deps.zaoming.takeYongshen(chart);
  return { yongshen: [], jishen: [] };
}

/** 四柱干支五行集合 */
function dayElements(dayPillars) {
  const GAN = '甲乙丙丁戊己庚辛壬癸', ZHI = '子丑寅卯辰巳午未申酉戌亥';
  const WUXING = { '甲': '木', '乙': '木', '丙': '火', '丁': '火', '戊': '土', '己': '土', '庚': '金', '辛': '金', '壬': '水', '癸': '水' };
  const ZW = { '子': '水', '丑': '土', '寅': '木', '卯': '木', '辰': '土', '巳': '火', '午': '火', '未': '土', '申': '金', '酉': '金', '戌': '土', '亥': '水' };
  const out = [];
  for (const k of ['year', 'month', 'day', 'hour']) {
    const p = dayPillars && dayPillars[k];
    if (!p) continue;
    const g = p.gan || (p.gi != null ? GAN[p.gi] : null);
    const z = p.zhi || (p.zi != null ? ZHI[p.zi] : null);
    if (g && WUXING[g]) out.push({ pillar: k, el: WUXING[g] });
    if (z && ZW[z]) out.push({ pillar: k, el: ZW[z] });
  }
  return out;
}

/**
 * 双命合择评估
 * @param charts 命盘数组（1 或 2 个）
 * @param dayPillars 日课四柱
 * @param options {zaoming}
 */
export function evaluateMulti(charts = [], dayPillars = {}, options = {}) {
  const list = (charts || []).filter((c) => c && (c.ganzhi || c.yongshen));
  if (!list.length) return { verdict: '中性', score: 50, points: [], summary: '未提供命主八字，合择从略。', perChart: [], boundary: boundaryNote() };
  if (list.length === 1) {
    return {
      verdict: '中性', score: 50, points: [], perChart: [], single: true,
      summary: '仅一位命主：请用单命造命评估（Zaoming.evaluateZaoming），合择需两位命主。',
      boundary: boundaryNote()
    };
  }

  const a = yongshenOf(list[0], options);
  const b = yongshenOf(list[1], options);
  const shared = a.yongshen.filter((x) => b.yongshen.includes(x));
  const onlyA = a.yongshen.filter((x) => !b.yongshen.includes(x));
  const onlyB = b.yongshen.filter((x) => !a.yongshen.includes(x));
  // 一方喜用恰为另一方忌神 → 冲突
  const conflicts = [];
  for (const x of a.yongshen) if (b.jishen.includes(x)) conflicts.push({ element: x, for: '甲命喜', against: '乙命忌', note: `${x}为第一命主喜用却为第二命主忌神，日课用此为两难。` });
  for (const x of b.yongshen) if (a.jishen.includes(x)) conflicts.push({ element: x, for: '乙命喜', against: '甲命忌', note: `${x}为第二命主喜用却为第一命主忌神，日课用此为两难。` });

  const els = dayElements(dayPillars);
  const hitShared = els.filter((e) => shared.includes(e.el)).length;
  const hitA = els.filter((e) => a.yongshen.includes(e.el)).length;
  const hitB = els.filter((e) => b.yongshen.includes(e.el)).length;
  const hitConflict = els.filter((e) => conflicts.some((c) => c.element === e.el)).length;

  let score = 50;
  score += hitShared * 6;            // 共同喜用得生，双方受益
  score += Math.min(hitA, hitB) * 3; // 双方各自喜用都得照顾
  score -= hitConflict * 8;          // 触及一方喜一方忌，扣分
  score -= conflicts.length * 3;     // 命局本身有喜忌冲突
  score = Math.max(0, Math.min(100, Math.round(score)));

  const points = [];
  points.push({ rule: '共同喜用', verdict: shared.length ? '吉' : '中性', note: shared.length ? `双方共同喜用：${shared.join('、')}；优先取此为日课五行。` : '双方无共同喜用，宜找各自都能接受的五行（通关）。', source: '多命合择（民俗文化层，流派有异）' });
  if (onlyA.length || onlyB.length) points.push({ rule: '各自喜用差异', verdict: '中性', note: `第一命主独喜：${onlyA.join('、') || '无'}；第二命主独喜：${onlyB.join('、') || '无'}。`, source: '多命合择（民俗文化层）' });
  for (const c of conflicts) points.push({ rule: `喜忌冲突·${c.element}`, verdict: '凶', note: c.note, source: '多命合择（民俗文化层，原文待考）' });
  if (hitShared) points.push({ rule: '日课补共同喜用', verdict: '吉', note: `日课四柱有 ${hitShared} 个字落在双方共同喜用上，两命受益。`, source: '造命通例引申' });
  if (hitConflict) points.push({ rule: '日课触及喜忌冲突', verdict: '凶', note: `日课有 ${hitConflict} 个字触及一方喜一方忌的五行，需斟酌。`, source: '造命通例引申' });

  const verdict = conflicts.length && hitConflict ? '凶' : score >= 72 ? '吉' : score >= 48 ? '中性' : '凶';
  const nameOf = (c, i) => (c.name || c.ganzhi && c.ganzhi.day && c.ganzhi.day.name) || `第${i + 1}命主`;
  const perChart = list.map((c, i) => {
    const y = yongshenOf(c, options);
    const hits = els.filter((e) => y.yongshen.includes(e.el)).length;
    return { name: nameOf(c, i), verdict: hits >= 2 ? '吉' : hits === 0 ? '凶' : '中性', score: 50 + hits * 8 };
  });

  const summary = `双命合择：共同喜用[${shared.join('、') || '无'}]，喜忌冲突 ${conflicts.length} 处；日课补共同喜用 ${hitShared} 处、触冲突 ${hitConflict} 处，综合「${verdict}」（${score}分）。`;

  return {
    verdict, score, sharedYongshen: shared, onlyA, onlyB, conflicts,
    points, summary, perChart, boundary: boundaryNote()
  };
}

export function boundaryNote() {
  return '多命合择为民俗文化层：双命喜用取象流派差异极大，喜忌冲突仅为文化层提示，非确定性预测，不构成婚恋、合作等现实决策依据。';
}

export const MultiChart = { evaluateMulti, boundaryNote };
export default MultiChart;
