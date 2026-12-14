/**
 * execution-guide.js — 日课执行指南（何时做 / 朝哪做 / 注意什么 / 失误如何补救）
 * 整合已有的时辰吉凶、奇门吉方、方位煞、神煞四维与本事项禁忌数据，
 * 给出可操作的落地建议。民俗文化层，不替师承裁决，不构成现实决策依据。
 */

let GUIDE = null;
export function loadGuide(data) { GUIDE = data || null; return GUIDE; }
function useGuide() { if (!GUIDE) throw new Error('尚未加载执行指南数据，请先 loadGuide'); return GUIDE; }

const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const LIUHE = ['午', '未', '申', '酉', '戌', '亥', '子', '丑', '寅', '卯', '辰', '巳']; // 子丑合→子之合为丑? 用六合表
const LIUHE_MAP = { '子': '丑', '丑': '子', '寅': '亥', '亥': '寅', '卯': '戌', '戌': '卯', '辰': '酉', '酉': '辰', '巳': '申', '申': '巳', '午': '未', '未': '午' };
const CHONG = { '子': '午', '午': '子', '丑': '未', '未': '丑', '寅': '申', '申': '寅', '卯': '酉', '酉': '卯', '辰': '戌', '戌': '辰', '巳': '亥', '亥': '巳' };
const SANHE = [['申', '子', '辰'], ['亥', '卯', '未'], ['寅', '午', '戌'], ['巳', '酉', '丑']];

/** 最佳时辰：优先用 Shichen 引擎评分，综合事项与贵人 */
function bestHours(ctx) {
  const { dayInfo, shenshaList = [], options = {}, tables = {} } = ctx;
  const S = options.shichenEngine;
  let list = [];
  if (S && typeof S.dayShichen === 'function' && dayInfo) {
    try { list = S.dayShichen(dayInfo).map((s) => ({ zhi: s.zhi, name: s.name, ganzhi: s.ganzhi && s.ganzhi.name, score: s.score, verdict: s.verdict, reason: (s.evidence || []).slice(0, 2).map((e) => e.rule).join('、') || s.summary, source: '时辰吉凶通例' })); } catch (e) { /* ignore */ }
  }
  if (!list.length) {
    // 无引擎时按时支与日支关系给简化评分
    const dz = dayInfo && dayInfo.ganzhi && dayInfo.ganzhi.day && (dayInfo.ganzhi.day.zhi || ZHI[dayInfo.ganzhi.day.zi]);
    list = ZHI.map((z) => {
      let score = 50, reason = '无显著吉凶';
      if (dz && LIUHE_MAP[z] === dz) { score = 70; reason = `时支${z}与日支${dz}六合`; }
      else if (dz && CHONG[z] === dz) { score = 32; reason = `时支${z}冲日支${dz}`; }
      else if (dz && SANHE.some((g) => g.includes(z) && g.includes(dz) && z !== dz)) { score = 66; reason = `时支${z}与日支${dz}三合`; }
      return { zhi: z, name: z + '时', ganzhi: '', score, verdict: score >= 66 ? '吉' : score < 45 ? '凶' : '平', reason, source: '时支与日支关系（简化）' };
    });
  }
  // 事项相关性微调：驿马/天喜/贵人时辰加分（若神煞含时辰信息由 shichen 已计）
  const sorted = [...list].sort((a, b) => b.score - a.score);
  return {
    best: sorted.slice(0, 3),
    avoid: sorted.slice(-3).reverse(),
    criteria: (useGuide().hourCriteria) || []
  };
}

/** 最佳方位：整合奇门吉方、方位煞、德神方 */
function directions(ctx) {
  const { options = {}, tables = {}, shenshaList = [], dayInfo } = ctx;
  const g = useGuide();
  const best = [], avoid = [];
  const pan = options.qimenPan;
  if (pan && options.qimenEngine && typeof options.qimenEngine.auspiciousDirections === 'function') {
    try {
      options.qimenEngine.auspiciousDirections(pan).filter((d) => /吉/.test(d.verdict || '')).slice(0, 3).forEach((d) => {
        best.push({ fang: d.gong || d.name || d.方位 || '', reason: `${d.verdict || '吉'}：${d.note || '奇门吉方'}`, source: d.source || '奇门遁甲文化层' });
      });
    } catch (e) { /* ignore */ }
  }
  // 方位煞 → 忌方
  const dirSha = shenshaList.filter((s) => s.scope === '方' && /凶/.test(s.auspicious || ''));
  dirSha.slice(0, 5).forEach((s) => avoid.push({ fang: s.value || s.name, reason: `${s.name}在${s.value || ''}，忌坐向动土`, source: s.source || '方位煞通例' }));
  // 德神方（若有）→ 宜方
  const de = shenshaList.find((s) => /德|赦/.test(s.name) && /吉/.test(s.auspicious || ''));
  if (de) best.unshift({ fang: '德神方', reason: `${de.name}临日，其方为吉，可趋之`, source: '德神解凶（民俗文化层）' });
  if (!best.length) best.push({ fang: '本方/事中位', reason: '未见显著吉方，以平常方位为之', source: '通书粗判' });
  return { best: best.slice(0, 4), avoid: avoid.slice(0, 5), criteria: g.directionCriteria || [] };
}

/** 主入口 */
export function build(ctx = {}) {
  const g = useGuide();
  const category = ctx.category || '通用';
  const taboo = (g.taboos && (g.taboos[category] || g.taboos['通用'])) || { do: [], dont: [], note: '' };
  const hours = bestHours(ctx);
  const dirs = directions(ctx);
  const remedies = g.remedies || {};
  const summary = `「${ctx.affairName || '本事项'}」日课执行：宜用${hours.best.slice(0, 2).map((h) => h.name).join('、') || '吉时'}，忌${hours.avoid.slice(0, 2).map((h) => h.name).join('、') || '凶时'}；${dirs.avoid.length ? '避' + dirs.avoid.slice(0, 2).map((d) => d.fang).join('、') + '方；' : ''}宜${taboo.do.length}条、忌${taboo.dont.length}条。`;
  return {
    date: ctx.dayInfo && ctx.dayInfo.solar && ctx.dayInfo.solar.iso,
    affairName: ctx.affairName,
    hours,
    directions: dirs,
    precautions: { do: taboo.do, dont: taboo.dont, note: taboo.note },
    remedies,
    summary,
    boundary: boundaryNote()
  };
}

export function boundaryNote() {
  return '日课执行指南（时辰/方位/注意/补救）为民俗文化层的执行建议，各书有异、原文待考；补救为心理安抚层而非确定性效果，不构成现实决策依据；重大损失请走法律、医疗、工程等现实途径。';
}

export const ExecutionGuide = { loadGuide, bestHours, directions, build, boundaryNote };
export default ExecutionGuide;
