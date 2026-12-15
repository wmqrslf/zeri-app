/**
 * liuyao-enhance.js — 六爻主流软件标配的爻级状态：旬空、月破、暗动
 *
 * 【为什么做】主流六爻排盘软件（无论门派）都会在每爻标注「空亡/月破/暗动」，
 * 这是判断用神是否有力的基础项。本 APP 的 liuyao.js 明确标注「未纳入旬空、月破、
 * 暗动……」，属与主流软件的明显差距。这三项起例无门派争议，可严格计算，故补之。
 *
 * 【规则（京房/火珠林通例，《卜筮正宗》《增删卜易》）】
 *  · 旬空（空亡）：六十甲子分六旬，每旬十日，本旬缺的两支即空亡。
 *      甲子旬空戌亥、甲戌旬空申酉、甲申旬空午未、甲午旬空辰巳、
 *      甲辰旬空寅卯、甲寅旬空子丑。以「日干支」定；爻支落空即空亡。
 *  · 月破：月支所冲之支为月破（子↔午、丑↔未、寅↔申、卯↔酉、辰↔戌、巳↔亥）。
 *      爻支被月冲即月破，主该爻无力、事情难成或反复。
 *  · 暗动：静爻（不发动）被日辰冲，且非旬空、非月破者，为暗动（暗中被推动）。
 *      动爻被日冲不称暗动；空亡/月破之爻被冲亦不论暗动。
 *
 * 【边界】本模块只做三项「爻状态标记」，不替六爻吉凶裁决；
 * 各派对空亡填实/出空、月破轻重、暗动应期等细则有异，本模块不涉及，
 * 属民俗文化层，不构成现实决策依据。
 */

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';

/** 六十甲子（索引 0=甲子，每 10 为一旬） */
const JIAZI = Array.from({ length: 60 }, (_, i) => GAN[i % 10] + ZHI[i % 12]);
/** 六旬表：旬首 → 空亡两支（该旬十干支之外的两支） */
const XUN_KONG = {
  甲子: ['戌', '亥'], 甲戌: ['申', '酉'], 甲申: ['午', '未'],
  甲午: ['辰', '巳'], 甲辰: ['寅', '卯'], 甲寅: ['子', '丑']
};
/** 地支六冲 */
const CHONG = { 子: '午', 丑: '未', 寅: '申', 卯: '酉', 辰: '戌', 巳: '亥', 午: '子', 未: '丑', 申: '寅', 酉: '卯', 戌: '辰', 亥: '巳' };

/** 由日干支求旬空两支（输入 '甲子' 或 {gan,zhi}） */
export function xunKongOf(gan, zhi) {
  const g = typeof gan === 'string' ? gan.charAt(0) : (gan && gan.gan) || '';
  const z = typeof zhi === 'string' ? zhi.charAt(0) : (zhi && zhi.zhi) || '';
  const idx = JIAZI.indexOf(g + z);
  if (idx < 0) return null;
  const xun = JIAZI[Math.floor(idx / 10) * 10]; // 本旬旬首（甲子/甲戌/甲申/甲午/甲辰/甲寅）
  return { xun, kong: (XUN_KONG[xun] || []).slice() };
}

/** 月破之支 = 月支所冲 */
export function monthPoOf(monthZhi) {
  const z = String(monthZhi || '').charAt(0);
  return CHONG[z] || null;
}

/**
 * 给每爻标注状态。
 * @param yaos [{yao, zhi, dong, ...}]（liuyao.cast 的 naJia）
 * @param dayGan 日天干
 * @param dayZhi 日地支
 * @param monthZhi 月地支
 * @returns { xunKong:[支,支], xun, monthPo, yaos:[{...,kong,po,anDong,status}] }
 */
export function annotateYaos(yaos, dayGan, dayZhi, monthZhi) {
  const xk = xunKongOf(dayGan, dayZhi);
  const kong = xk ? xk.kong : [];
  const po = monthPoOf(monthZhi);
  const out = (Array.isArray(yaos) ? yaos : []).map((y) => {
    const isKong = kong.includes(y.zhi);
    const isPo = !!po && y.zhi === po;
    // 暗动：静爻被日辰冲，且非空亡、非月破
    const riChong = !!y.zhi && CHONG[y.zhi] === String(dayZhi || '').charAt(0);
    const anDong = !y.dong && riChong && !isKong && !isPo;
    const tags = [];
    if (isKong) tags.push('旬空');
    if (isPo) tags.push('月破');
    if (anDong) tags.push('暗动');
    return { ...y, kong: isKong, po: isPo, anDong, status: tags };
  });
  return { xun: xk ? xk.xun : null, xunKong: kong, monthPo: po, yaos: out };
}

/** 用神（指定爻位）是否受空亡/月破影响，供解读提示 */
export function yongShenState(annotated, yao) {
  const y = annotated && Array.isArray(annotated.yaos)
    ? annotated.yaos.find((r) => r.yao === yao) : null;
  if (!y) return null;
  return { yao, status: y.status.slice(), kong: y.kong, po: y.po, anDong: y.anDong };
}

export function boundaryNote() {
  return '旬空、月破、暗动据京房/火珠林通例（《卜筮正宗》《增删卜易》）标注：旬空以日干支定本旬所缺两支，月破为月支所冲之支，暗动为静爻被日冲且非空破。' +
    '各派对空亡填实/出空、月破轻重、暗动应期等细则有异，本模块只标状态、不替吉凶裁决；民俗文化层，不构成现实决策依据。';
}

export const LiuyaoEnhance = { XUN_KONG, CHONG, xunKongOf, monthPoOf, annotateYaos, yongShenState, boundaryNote };
export default LiuyaoEnhance;
