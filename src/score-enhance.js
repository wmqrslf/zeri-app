/**
 * score-enhance.js — 日课评分增强层
 * 将七曜值日、月将配合、建除歌诀等文化层结论转成可并入日课评分的 evidence，
 * 使这些体系不再只是「展示」，而是真正参与评分（仍标注民俗参考、不作权威）。
 */

/**
 * 七曜值日对事项的评分证据
 * @param qizheng Qizheng 引擎
 * @param weekday 0-6（周日=0）
 * @param affairName 事项中文名
 * @param tables 七政数据表（可选，已 loadTables 时可省）
 */
export function qizhengEvidence(qizheng, weekday, affairName, tables) {
  if (!qizheng || typeof qizheng.evaluateSevenYao !== 'function') return [];
  try {
    const r = qizheng.evaluateSevenYao(weekday, affairName, tables);
    const yao = r.yao && (r.yao.name || r.yao.yao) || '';
    return (r['宜忌'] || []).map((x) => ({
      rule: `七曜·${yao}曜值日`,
      verdict: x.verdict === '宜' ? '吉' : x.verdict === '忌' ? '凶' : '中性',
      weight: x.verdict === '宜' ? 3 : x.verdict === '忌' ? 3 : 0,
      reason: x.reason || '',
      sourceText: `${yao}曜：${(r.yao && (r.yao['宜'] || []).join('、')) || ''}；忌：${(r.yao && (r.yao['忌'] || []).join('、')) || ''}`,
      source: x.source || r.source || '传统七曜值日（流派有异，原文待考）',
      layer: '文化层·七曜值日'
    }));
  } catch (e) { return []; }
}

/**
 * 月将配合建除对事项的评分证据
 * @param yuejiang Yuejiang 引擎
 * @param lunarMonth 农历月（1-12）
 * @param jianshuName 建除名
 * @param affairName 事项中文名
 * @param tables 月将数据表（可选）
 */
export function yuejiangEvidence(yuejiang, lunarMonth, jianshuName, affairName, tables) {
  if (!yuejiang || typeof yuejiang.evaluateWithJianshu !== 'function' || !lunarMonth) return [];
  try {
    const r = yuejiang.evaluateWithJianshu(lunarMonth, jianshuName, affairName, tables);
    const yj = typeof yuejiang.yuejiangOfMonth === 'function' ? yuejiang.yuejiangOfMonth(lunarMonth, tables) : null;
    const name = yj && (yj.name || '') || '';
    return [{
      rule: `月将·${name}配建除${jianshuName}`,
      verdict: r.verdict === '吉' ? '吉' : r.verdict === '凶' ? '凶' : '中性',
      weight: r.verdict === '吉' ? 3 : r.verdict === '凶' ? 3 : 0,
      reason: r.note || '',
      sourceText: '',
      source: (r.points && r.points[0] && r.points[0].source) || '《协纪辩方书·月将》/传统通书（流派有异）',
      layer: '文化层·月将'
    }];
  } catch (e) { return []; }
}

/** 合并文化层证据到规则包 evidence 列表 */
export function mergeCulturalEvidence(baseEvidence = [], ...groups) {
  const out = [...baseEvidence];
  for (const g of groups) if (Array.isArray(g)) out.push(...g);
  return out;
}

export const ScoreEnhance = { qizhengEvidence, yuejiangEvidence, mergeCulturalEvidence };
export default ScoreEnhance;
