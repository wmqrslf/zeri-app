/**
 * meihua-yao.js — 梅花易数「六爻逐爻动变取象」（据《梅花易数》卷二）
 *
 * 【原文依据】luckclub.cn/meihua/002/004/（卷二·体用生克篇）：
 *   「大抵占卜之法，成卦之后先看《周易》爻辞……又问乾上坤下第一爻动，便是生体之义，
 *     变为震木，互见巽艮，俱是生成之义，是谓不灾……第二爻动，是变为坎水，乃泄体败金之义……
 *     第三爻动，坤变艮土，俱在生体之义……第四爻动，乾变巽木，金木俱有克体之义……
 *     第五爻动，乾变离，反能生体……第六爻动，乾变兑，则能泄体……余卦皆仿此断。」
 *   原文明言「余卦皆仿此断」，给出的是可推广的逐爻动变取象法。
 *
 * 【本模块做法】对某卦六爻，逐爻假设该爻动，翻转其所在经卦得变卦，
 *   取变卦五行与「体卦五行」的生克关系，给该爻一个取象标签。
 *   此为原文方法的核心简化（原文还参互卦与外应，本模块不涉及），
 *   各派逐爻取象与应期有异，异说并列、不替完整断卦。
 *
 * 民俗文化层，非确定性预测，不构成现实决策依据。
 */

const TRI_BITS = {
  乾:[1,1,1], 兑:[1,1,0], 离:[1,0,1], 震:[1,0,0],
  巽:[0,1,1], 坎:[0,1,0], 艮:[0,0,1], 坤:[0,0,0]
};
const BITS_NAME = Object.fromEntries(Object.entries(TRI_BITS).map(([k,v])=>[v.join(''),k]));
const TRI_EL = { 乾:'金', 兑:'金', 离:'火', 震:'木', 巽:'木', 坎:'水', 艮:'土', 坤:'土' };
const SHENG = { 木:'火', 火:'土', 土:'金', 金:'水', 水:'木' };
const KE = { 木:'土', 土:'水', 水:'火', 火:'金', 金:'木' };

/** 六爻自下而上：初..三属下卦，四..六属上卦 */
function bitsOf(upper, lower) {
  const l = TRI_BITS[lower], u = TRI_BITS[upper];
  if (!l || !u) return null;
  return [...l, ...u];
}
function nameOfBits(bits) { return BITS_NAME[bits.join('')] || null; }

/** 翻转某爻（1-6）所在经卦后，该经卦变成什么卦 */
function flippedTrigram(upper, lower, yao) {
  const bits = bitsOf(upper, lower);
  if (!bits || !Number.isInteger(yao) || yao < 1 || yao > 6) return null;
  const i = yao - 1;
  const nb = bits.slice();
  nb[i] ^= 1;
  // 取该爻所在经卦的三位（下卦=0..2，上卦=3..5），用翻转后的位替换
  const tri = i < 3 ? nb.slice(0, 3) : nb.slice(3, 6);
  return nameOfBits(tri);
}

/** 变卦五行对体卦五行的关系（体为主） */
function relationToTi(changedEl, tiEl) {
  if (!changedEl || !tiEl) return '未详';
  if (KE[changedEl] === tiEl) return '克体';
  if (SHENG[changedEl] === tiEl) return '生体';
  if (changedEl === tiEl) return '比和';
  if (SHENG[tiEl] === changedEl) return '体生之（泄气）';
  if (KE[tiEl] === changedEl) return '体克之';
  return '关系不显';
}

/**
 * 逐爻取象：返回六爻各自动变后的卦与对体关系。
 * @param upper 上卦名
 * @param lower 下卦名
 * @param tiSide 体卦所在侧：'上'|'下'（动爻在另一侧为用，体不动）
 */
export function yaoImages(upper, lower, tiSide) {
  const bits = bitsOf(upper, lower);
  if (!bits) return [];
  const tiName = tiSide === '上' ? upper : lower;
  const tiEl = TRI_EL[tiName];
  const YAO_CN = ['初', '二', '三', '四', '五', '上'];
  return Array.from({ length: 6 }, (_, i) => {
    const yao = i + 1;
    const changed = flippedTrigram(upper, lower, yao);
    const el = TRI_EL[changed] || '';
    const rel = relationToTi(el, tiEl);
    return {
      yao, yaoName: YAO_CN[i] + '爻',
      changedTrigram: changed, changedElement: el,
      relation: rel,
      note: `${YAO_CN[i]}爻动，${(i < 3 ? lower : upper)}卦变为${changed || '—'}（${el || '—'}），于体卦「${tiName}·${tiEl}」为${rel}`
    };
  });
}

/** 原文否卦（乾上坤下）逐爻示例，供核对（体为坤土时按上表推） */
export function piGuaExample() {
  return { upper: '乾', lower: '坤', source: '《梅花易数》卷二·疾病占：乾上坤下第一爻动变震…第六爻动变兑，余卦仿此' };
}

export function boundaryNote() {
  return '六爻逐爻动变取象据《梅花易数》卷二「乾上坤下」逐爻示例归纳（初爻变震、二爻变坎、三爻变艮、四爻变巽、五爻变离、六爻变兑），' +
    '原文「余卦皆仿此断」，本模块按动爻所在经卦翻转后对体卦的生克简化取象，未参互卦与外应；' +
    '各派逐爻取象与应期有异，只作取象参考、不替完整断卦；民俗文化层，不构成确定性预测，不作为现实决策依据。';
}

export const MeihuaYao = { yaoImages, piGuaExample, boundaryNote };
export default MeihuaYao;
