/**
 * zaozang.js — 造葬专项目课评估（坐山 + 分金 + 日课 三位一体）
 * 依据：造葬择日以「日课为主、坐山分金为辅」；三者合参，缺一不可。
 * 本模块整合 Fangwei（方位）、Fenjin（分金）、RuleEngine（日课辩证裁决），
 * 所有结论标注民俗文化层，不作实际动土下葬施工依据。
 */

/**
 * 三位一体评估
 * @param deps {fangwei, fenjin, ruleEngine, yiji, zhou?}
 * @param ctx {tables:{fangwei,fenjin,...}, zuoshan, dayInfo, shenshaList, affair, options:{fenjinName,yun,affairName,folkGujue}}
 */
export function evaluateZaozang(deps, ctx) {
  const { fangwei, fenjin, ruleEngine } = deps;
  const { tables = {}, zuoshan, dayInfo, shenshaList = [], options = {} } = ctx;
  if (!dayInfo) throw new Error('缺少日课日期信息');
  if (!zuoshan) return { verdict: '中性', score: 0, layers: [], summary: '未指定坐山，无法评估三位一体。', note: '造葬须先定坐山。' };

  const layers = [];
  const zuoshanText = zuoshan;

  // 1. 坐山层（方位煞）
  let fwResult = null;
  if (fangwei && typeof fangwei.evaluateZuoshan === 'function' && tables.fangwei) {
    try { fwResult = fangwei.evaluateZuoshan(tables.fangwei, zuoshanText, dayInfo, shenshaList); } catch (e) { /* ignore */ }
  }
  if (fwResult) {
    layers.push({
      layer: '坐山', verdict: fwResult.verdict, score: fwResult.score,
      points: (fwResult.points || []).map((p) => ({ ...p, layer: '坐山' })),
      summary: fwResult.summary
    });
  }

  // 2. 分金层（坐度）
  let fjResult = null;
  if (fenjin && typeof fenjin.evaluateFenjin === 'function' && tables.fenjin) {
    try {
      fjResult = fenjin.evaluateFenjin(tables.fenjin, zuoshanText, dayInfo, { fenjinName: options.fenjinName, yun: options.yun });
    } catch (e) { /* ignore */ }
  }
  if (fjResult) {
    layers.push({
      layer: '分金', verdict: fjResult.verdict, score: fjResult.score,
      points: (fjResult.points || []).map((p) => ({ ...p, layer: '分金' })),
      summary: fjResult.summary
    });
  }

  // 3. 日课层（辩证裁决）
  let djResult = null;
  if (ruleEngine && typeof ruleEngine.dialecticalJudge === 'function') {
    try {
      djResult = ruleEngine.dialecticalJudge(shenshaList, {
        affairName: options.affairName || options.affair || '',
        folkGujue: options.folkGujue || null
      });
    } catch (e) { /* ignore */ }
  }
  if (djResult) {
    layers.push({
      layer: '日课', verdict: djResult.verdict, score: djResult.score,
      points: (djResult.reasoning || []).map((p) => ({
        rule: p.rule, verdict: p.verdict === '化解' ? '吉' : p.verdict,
        note: p.detail, source: p.source, layer: '日课·' + p.step
      })),
      summary: djResult.summary
    });
  }

  // 三位一体综合：日课权重最高，坐山次之，分金再次；任一「大凶/忌」触发总凶
  const weights = { 日课: 0.5, 坐山: 0.35, 分金: 0.15 };
  let total = 0, wsum = 0;
  for (const l of layers) {
    const w = weights[l.layer] || 0.2;
    if (Number.isFinite(l.score)) { total += l.score * w; wsum += w; }
  }
  const score = wsum ? Math.round(total / wsum) : 0;
  const fatal = layers.some((l) => /大凶|忌/.test(l.verdict)) || (djResult && djResult.descriptor && djResult.descriptor.bigSha.length);
  const verdict = fatal ? '凶' : score >= 80 ? '大吉' : score >= 66 ? '吉' : score >= 50 ? '可用' : '慎用';

  const fatalLayers = layers.filter((l) => /大凶|忌/.test(l.verdict)).map((l) => l.layer);
  const summary = fatal
    ? `三位一体中有${fatalLayers.length}层出现大凶/忌（${fatalLayers.join('、')}），传统口径判为凶，宜另择日课或另选坐山。`
    : `坐山、分金、日课三层合参，综合「${verdict}」；日课为主、坐山分金为辅。`;

  return {
    verdict, score, layers, summary,
    zuoshan: zuoshanText,
    fenjinName: options.fenjinName || '',
    yun: options.yun || null,
    note: '造葬择日涉及师承口传、罗盘实测与玄空飞星精确排盘，本 APP 仅作通书文化层的粗判与提示，绝不作实际动土、下葬、施工的依据。歌诀原文待考，流派有异。',
    method: '三位一体：坐山（方位煞）× 分金（坐度）× 日课（辩证裁决），日课为主、坐山分金为辅'
  };
}

export const Zaozang = { evaluateZaozang };
export default Zaozang;
