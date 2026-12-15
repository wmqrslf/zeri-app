/**
 * liuyao-jin-tui.js — 六爻动爻「进神／退神」判定（京房/火珠林通例）
 *
 * 【主流软件标配】用神或世爻发动，变出的爻与原爻同五行而按十二长生次序前进/后退：
 *   · 进神：寅→卯、申→酉、巳→午、亥→子、丑→辰、未→戌（同类而旺，主 progression）
 *   · 退神：卯→寅、酉→申、午→巳、子→亥、辰→丑、戌→未（同类而衰，主退减）
 * 另有「回头克」（变爻克原爻）、「化墓绝」等，本模块只做进退神，不替吉凶裁决。
 *
 * 【依据】进神/退神为六爻通行口诀（《卜筮正宗》《增删卜易》均载），起例无门派争议；
 * 各派对「进退神应期、动化墓绝、昴日进退」等细则有异，本模块不涉及。
 *
 * 民俗文化层，非确定性预测，不构成现实决策依据。
 */

const ZHI = '子丑寅卯辰巳午未申酉戌亥'.split('');
const ZHI_EL = { 子:'水', 丑:'土', 寅:'木', 卯:'木', 辰:'土', '巳':'火', 午:'火', 未:'土', 申:'金', 酉:'金', 戌:'土', 亥:'水' };
/** 进神：本支 → 进后支（同五行、气渐旺） */
const JIN = { 寅:'卯', 申:'酉', 巳:'午', 亥:'子', 丑:'辰', 未:'戌' };
/** 退神：进神的逆映射 */
const TUI = Object.fromEntries(Object.entries(JIN).map(([a,b]) => [b,a]));

/**
 * 判定某爻由 fromZhi 动化 toZhi 的进退神。
 * @returns {type:'进神'|'退神'|null, from, to, element, note}
 */
export function jinTuiOf(fromZhi, toZhi) {
  const a = String(fromZhi || '').charAt(0), b = String(toZhi || '').charAt(0);
  if (!ZHI.includes(a) || !ZHI.includes(b) || a === b) return null;
  const el = ZHI_EL[a];
  if (JIN[a] === b) return { type: '进神', from: a, to: b, element: el,
    note: `${a}动化${b}，同类而气渐旺，为进神（传统视为进展、增益之象，须合旺衰与应期参看）` };
  if (TUI[a] === b) return { type: '退神', from: a, to: b, element: el,
    note: `${a}动化${b}，同类而气渐衰，为退神（传统视为减退、退守之象，须合旺衰与应期参看）` };
  return null; // 非同五行进退（如回头克、化墓绝等）不在本模块判定范围
}

/**
 * 逐爻标注动化进退。
 * @param naJia 本卦六爻 [{yao, zhi, dong, liuQin, ...}]
 * @param changedZhi 变卦六爻地支数组（长度6，按爻位；静爻可与本卦同）
 * @returns [{yao, from, to, dong, type, note}] 仅含发动且有进退者
 */
export function annotateJinTui(naJia, changedZhi) {
  const out = [];
  if (!Array.isArray(naJia) || !Array.isArray(changedZhi)) return out;
  naJia.forEach((y, i) => {
    if (!y || !y.dong) return;
    const to = changedZhi[i];
    const r = jinTuiOf(y.zhi, to);
    if (r) out.push({ yao: y.yao || i + 1, from: y.zhi, to, liuQin: y.liuQin || '', ...r });
  });
  return out;
}

export function boundaryNote() {
  return '进神/退神据京房六爻通例（寅卯、申酉、巳午、亥子、丑辰、未戌同类进退）判定动爻化出之爻，' +
    '只标进退之象，不替吉凶裁决；各派对应期、化墓绝与昴日进退等细则有异，本模块不涉及；' +
    '民俗文化层，非确定性预测，不构成现实决策依据。';
}

export const LiuyaoJinTui = { JIN, TUI, jinTuiOf, annotateJinTui, boundaryNote };
export default LiuyaoJinTui;
