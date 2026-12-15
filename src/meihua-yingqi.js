/**
 * meihua-yingqi.js — 梅花易数「卦气应期」与「行坐动静应期」（《梅花易数》卷二/卷三原文）
 *
 * 【依据】docs/协纪原文/梅花易数-典籍摘录.md：
 *   · 占卦诀：「看卦中有生体之卦则吉事应之必速……生体是用卦则事即成、互卦则渐成、变卦则稍迟」；
 *     「事应于生体卦气之日、事败于克体卦气之日」。
 *   · 占卜克应之诀：「行则半其成卦之数、坐则倍其、立则用成卦之数」。
 * 卦气地支：乾兑金→申酉、震巽木→寅卯、坎水→亥子、离火→巳午、坤艮土→辰戌丑未。
 * 仅作文化层结构化参考，不构成现实决策依据。
 */

const GUA_EL = {
  '乾':'金','兑':'金','离':'火','震':'木','巽':'木','坎':'水','艮':'土','坤':'土'
};
const EL_ZHI = { '金':['申','酉'], '木':['寅','卯'], '水':['亥','子'], '火':['巳','午'], '土':['辰','戌','丑','未'] };
const SHENG = { '木':'火','火':'土','土':'金','金':'水','水':'木' };
const KE = { '木':'土','土':'水','水':'火','火':'金','金':'木' };

/** 某卦气对应的应期地支（月/日） */
export function guaQi(guName) {
  const el = GUA_EL[String(guName || '').charAt(0)] || '';
  return { gu: guName, element: el, zhi: EL_ZHI[el] || [] };
}

/**
 * 卦气应期：生体之卦在体用互变哪一层，决定迟速。
 * @param tiEl 体卦五行
 * @param layers { yong, hu, bian } 用/互/变卦名
 */
export function qiYingqi(tiEl, layers = {}) {
  if (!tiEl || !EL_ZHI[tiEl]) return { known: false, note: '体卦五行未定，卦气应期从略。' };
  const items = [];
  for (const [key, label, speed] of [['yong','用卦','即应'],['hu','互卦','渐应'],['bian','变卦','迟应']]) {
    const gu = layers[key];
    const el = GUA_EL[String(gu || '').charAt(0)];
    if (!el) continue;
    if (SHENG[el] === tiEl) items.push({ layer: label, gu, relation: '生体', speed, zhi: EL_ZHI[el] });
    else if (KE[el] === tiEl) items.push({ layer: label, gu, relation: '克体', speed: '事败', zhi: EL_ZHI[el] });
  }
  return {
    known: true, items,
    note: items.length
      ? items.map((x) => `${x.layer}「${x.gu}」${x.relation}→${x.speed}（应于${x.zhi.join('、')}月日）`).join('；') + '。据《梅花易数》占卦诀「生体是用卦则事即成、互卦则渐成、变卦则稍迟」。'
      : '用互变三卦与体卦无显著生克，卦气应期不显。'
  };
}

/**
 * 行坐动静应期：行半之、坐倍之、立用成卦之数。
 * @param total 成卦之数（上卦+下卦+动爻）
 * @param posture '行'|'坐'|'立'
 */
export function postureYingqi(total, posture) {
  const n = Math.abs(Number(total) || 0);
  if (!n) return { known: false, note: '成卦之数无效。' };
  const p = ['行','坐','立'].includes(posture) ? posture : '立';
  const factor = p === '行' ? 0.5 : p === '坐' ? 2 : 1;
  const days = Math.max(1, Math.round(n * factor));
  return {
    known: true, posture: p, total: n, days,
    note: `${p}则${p === '行' ? '半' : p === '坐' ? '倍' : '用'}成卦之数 ${n} → 约 ${days} 日（据《梅花易数》占卜克应之诀：行则半其成卦之数、坐则倍其、立则用成卦之数）。`
  };
}

export function boundaryNote() {
  return '卦气应期与行坐动静应期据《梅花易数》卷二/卷三原文，仅给「迟速与卦气地支」的结构化参考，' +
    '非时间点预测，实际迟速受事项性质与现实条件影响；民俗文化层，不构成现实决策依据。';
}

export const MeihuaYingqi = { guaQi, qiYingqi, postureYingqi, boundaryNote };
export default MeihuaYingqi;
