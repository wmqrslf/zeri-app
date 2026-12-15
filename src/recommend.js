/**
 * recommend.js — 智能日课推荐引擎
 * 给定事项、日期范围、坐山、主命，对每日做全维度评估并排序，输出最优候选与依据链。
 * 算法辅助比较，不替师承裁决；多维度加权、依据链可追溯。
 */

/** 各维度默认权重（1.0 为基准；用户可在「我的→推荐权重」调整） */
export const DEFAULT_WEIGHTS = {
  packs: 1.0, dialectical: 1.2, yiji: 1.0, cultural: 0.5,
  kege: 0.8, bulong: 1.0, taiyang: 0.8, zaozang: 1.0, zaoming: 1.0,
  fangwei: 0.8, shichen: 0.6
};
/** 权重取值合法化：0-3 的数字 */
export function normalizeWeights(input) {
  const out = { ...DEFAULT_WEIGHTS };
  if (input && typeof input === 'object') {
    for (const k of Object.keys(out)) {
      const v = Number(input[k]);
      if (Number.isFinite(v) && v >= 0 && v <= 3) out[k] = v;
    }
  }
  return out;
}

/**
 * 单日全维度评估（供排序）
 * @param deps 引擎集合
 * @param ctx {dayInfo, shenshaList, affairName, zuoshan, mingZhi, tables, options}
 */
export function scoreDay(deps, ctx) {
  const { dayInfo, shenshaList = [], affairName = '', zuoshan, mingZhi, tables = {}, options = {} } = ctx;
  const parts = [];
  const add = (key, label, verdict, score, note) => parts.push({ key, label, verdict, score, note });
  const kind = (v) => /大吉|吉|宜/.test(v || '') ? 'good' : /大凶|凶|忌|慎用/.test(v || '') ? 'bad' : 'neutral';

  // 1. 辩证裁决（大煞否决）
  let dj = null;
  if (deps.ruleEngine && deps.ruleEngine.dialecticalJudge) {
    dj = deps.ruleEngine.dialecticalJudge(shenshaList, { affairName, folkGujue: options.folkGujue || null });
    const fatal = dj.descriptor.bigSha.length > 0;
    add('dialectical', '辩证裁决', fatal ? '忌' : dj.verdict, fatal ? -100 : dj.score - 62, dj.summary);
  }

  // 2. 建除逐项宜忌（典籍义例）
  if (deps.yiji && options.affairObj && tables.yiji) {
    try {
      const ev = deps.yiji.allEvidence(tables.yiji, dayInfo, options.affairObj);
      const good = ev.filter((e) => e.verdict === '宜').length;
      const bad = ev.filter((e) => e.verdict === '忌').length;
      add('yiji', '典籍宜忌', bad > good ? '凶' : good > bad ? '吉' : '中性', good * 4 - bad * 6, `宜${good}忌${bad}`);
    } catch (e) { /* ignore */ }
  }

  // 3. 补龙扶山相主（造葬/择方）
  if (deps.bulong && zuoshan && dayInfo.ganzhi) {
    try {
      const bl = deps.bulong.evaluateBulongFushanXiangzhu(zuoshan, dayInfo.ganzhi, { mingZhi, dayInfo });
      add('bulong', '补龙扶山相主', bl.verdict, Math.round(bl.score * 0.5), bl.summary);
    } catch (e) { /* ignore */ }
  }

  // 4. 太阳制煞
  if (deps.taiyang && tables.taiyang && zuoshan) {
    try {
      const ty = deps.taiyang.evaluateTaiyang(tables.taiyang, dayInfo, zuoshan, options);
      add('taiyang', '太阳制煞', ty.verdict, ty.verdict === '吉' ? 8 : ty.verdict === '凶' ? -6 : 0, ty.summary);
    } catch (e) { /* ignore */ }
  }

  // 5. 七曜 + 月将（文化层）
  if (deps.scoreEnhance) {
    try {
      const dt = options.weekday != null ? options.weekday : 0;
      const ev7 = deps.scoreEnhance.qizhengEvidence(deps.qizheng, dt, affairName, tables.qizheng);
      const yjName = dayInfo.jianshu && (dayInfo.jianshu.name || dayInfo.jianshu);
      const evY = deps.scoreEnhance.yuejiangEvidence(deps.yuejiang, dayInfo.lunar && dayInfo.lunar.month, yjName, affairName, tables.yuejiang);
      const evs = [...ev7, ...evY].filter((e) => e.verdict !== '中性');
      const s = evs.reduce((a, e) => a + (e.verdict === '吉' ? 2 : -2), 0);
      add('cultural', '七曜月将', s > 0 ? '吉' : s < 0 ? '凶' : '中性', s, `${evs.length} 条文化层证据`);
    } catch (e) { /* ignore */ }
  }

  // 6. 课格（若提供四柱）
  if (deps.kege && tables.kege && ctx.dayPillars) {
    try {
      const kg = deps.kege.analyzeKege(ctx.dayPillars, tables.kege);
      const top = kg.topPattern;
      add('kege', '课格', top && top.verdict || '中性', top ? Math.round((top.score || 50) * 0.1) - 5 : 0, kg.summary);
    } catch (e) { /* ignore */ }
  }

  // 6b. 造命（以命择日）：提供命主八字时，评估日课是否补益命局喜用
  if (deps.zaoming && typeof deps.zaoming.evaluateZaoming === 'function' && (options.birthChart || ctx.birthChart)) {
    try {
      const chart = options.birthChart || ctx.birthChart;
      const zm = deps.zaoming.evaluateZaoming(chart, dayInfo.ganzhi, options);
      add('zaoming', '造命补益', zm.verdict, zm.verdict === '吉' ? 10 : zm.verdict === '凶' ? -10 : 0, zm.summary);
    } catch (e) { /* ignore */ }
  }

  // 7. 三位一体（造葬专用）
  if (deps.zaozang && zuoshan && tables.fangwei && tables.fenjin) {
    try {
      const zz = deps.zaozang.evaluateZaozang(
        { fangwei: deps.fangwei, fenjin: deps.fenjin, ruleEngine: deps.ruleEngine },
        { tables: { fangwei: tables.fangwei, fenjin: tables.fenjin }, zuoshan, dayInfo, shenshaList, options: { ...options, affairName } }
      );
      add('zaozang', '三位一体', zz.verdict, /凶|忌/.test(zz.verdict) ? -60 : Math.round((zz.score - 50) * 0.4), zz.summary);
    } catch (e) { /* ignore */ }
  }

  // 综合：大煞/致命项直接淘汰；否则按用户权重加权求和（越正越吉）
  const fatal = parts.some((p) => p.score <= -100) || (dj && dj.descriptor.bigSha.length);
  const weights = normalizeWeights(options.recWeights);
  for (const p of parts) p.weight = weights[p.key] != null ? weights[p.key] : 1;
  const raw = parts.reduce((a, p) => a + p.score * p.weight, 0);
  const score = fatal ? 0 : Math.max(0, Math.min(100, Math.round(62 + raw)));
  const verdict = fatal ? '忌' : score >= 82 ? '大吉' : score >= 70 ? '吉' : score >= 55 ? '可用' : score >= 42 ? '慎用' : '凶';

  return { date: dayInfo.solar.iso, verdict, score, parts, fatal, dialectical: dj, ganzhi: dayInfo.ganzhi.day.name, lunar: dayInfo.lunar && dayInfo.lunar.monthCN + dayInfo.lunar.dayCN };
}

/**
 * 日期范围推荐
 * @param deps 引擎集合
 * @param ctx {from,to, dates?: string[] , affairName, zuoshan, mingZhi, tables, options}
 */
export function recommendDates(deps, ctx) {
  const { from, to, dates, affairName, zuoshan, mingZhi, tables = {}, options = {} } = ctx;
  const list = [];
  if (Array.isArray(dates)) {
    for (const ds of dates) list.push(ds);
  } else if (from && to) {
    const start = new Date(from), end = new Date(to);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      list.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    }
  } else {
    throw new Error('需提供 from/to 或 dates');
  }
  const results = [];
  for (const ds of list) {
    try {
      const dayInfo = deps.zr.fromSolar(+ds.slice(0, 4), +ds.slice(5, 7), +ds.slice(8, 10));
      const ss = deps.zr.shensha(dayInfo);
      const r = scoreDay(deps, { ...ctx, dayInfo, shenshaList: ss, options });
      results.push(r);
    } catch (e) { /* 跳过无法计算的日期 */ }
  }
  results.sort((a, b) => b.score - a.score);
  const top = results.slice(0, 8);
  const excluded = results.filter((r) => r.fatal);
  return {
    affairName, zuoshan, range: { from, to, count: results.length },
    top,
    excluded: excluded.map((r) => ({ date: r.date, reason: r.parts.filter((p) => p.score <= -100).map((p) => p.label) })),
    all: results,
    summary: `在 ${results.length} 个候选中，推荐 ${top.filter((r) => !r.fatal).length} 个较吉日；${excluded.length} 日因大煞/致命项排除。算法辅助比较，不替师承裁决。`,
    note: '智能推荐为多维度加权辅助，依据链可追溯；民俗文化层，不构成现实决策依据。'
  };
}

/**
 * 多方案逐维对比：对 2-3 个候选日分别评估，按维度横向对照
 * @param deps 引擎集合
 * @param ctx {dates:string[], affairName, zuoshan, mingZhi, tables, options}
 */
export function compareDates(deps, ctx = {}) {
  const { dates = [], affairName = '', zuoshan, mingZhi, tables = {}, options = {}, baseScores } = ctx;
  const list = Array.isArray(dates) ? dates.slice(0, 5) : [];
  if (list.length < 2) return { rows: [], best: null, note: '请至少选择两个日期进行对比。' };
  // 一致性口径：若前端传入候选卡片的 date-screener 评分（baseScores），
  // 则 day 级 score/verdict/best 一律以它为准，避免同一天两处结论冲突；
  // Recommend 的维度分解仅作「调权参考」，不改变最终结论（用户标准：结果一致、判词可异）。
  const base = baseScores && typeof baseScores === 'object' ? baseScores : null;
  const rows = [];
  for (const ds of list) {
    try {
      const dayInfo = deps.zr.fromSolar(+ds.slice(0, 4), +ds.slice(5, 7), +ds.slice(8, 10));
      const ss = deps.zr.shensha(dayInfo);
      const r = scoreDay(deps, { ...ctx, dayInfo, shenshaList: ss, options });
      const b = base && base[ds];
      const useBase = b && Number.isFinite(Number(b.score));
      rows.push({
        date: ds,
        score: useBase ? Number(b.score) : r.score,
        verdict: useBase ? (b.grade || b.verdict || r.verdict) : r.verdict,
        fatal: useBase ? !!b.veto : r.fatal,
        ganzhi: r.ganzhi, lunar: r.lunar,
        dimsScore: r.score, dimsVerdict: r.verdict,
        dimensions: r.parts.map((p) => ({ key: p.key, label: p.label, score: p.score, weighted: Math.round(p.score * p.weight * 10) / 10, weight: p.weight, verdict: p.verdict, note: p.note }))
      });
    } catch (e) { /* 跳过无效日期 */ }
  }
  const candidates = rows.filter((r) => !r.fatal).sort((a, b) => b.score - a.score);
  const best = candidates[0] || null;
  return {
    dates: list, affairName, zuoshan,
    rows, best,
    note: base
      ? '本表结论（评分/等级/最优）与候选卡片一致，取自 date-screener 规则包综合分；下方维度分解含您的权重，仅作调权参考（流派/权重差异只影响判词，不改变结论）。民俗文化层，不构成现实决策依据。'
      : '逐维对比展示各候选日的维度得分（含用户权重）；最优项为加权总分最高者。算法辅助比较，不替师承裁决，民俗文化层不构成现实决策依据。'
  };
}

export const Recommend = { DEFAULT_WEIGHTS, normalizeWeights, scoreDay, recommendDates, compareDates };
export default Recommend;
