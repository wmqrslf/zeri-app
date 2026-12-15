/**
 * liuyao-fushen-detail.js — 伏神/飞神关系的典籍定名（据《卜筮正宗》第二篇）
 *
 * 【原文依据】docs/协纪原文/六爻-典籍摘录.md 所引《卜筮正宗》第二篇
 * 「卦爻呈象并飞伏神卦身定例」（luckclub.cn/liuyao/001/006/）：
 *   「木长生在亥，亥水是飞神，水生木谓之飞来生伏得长生。」
 *   「子水是伏神，水墓在辰，谓之伏神入墓于飞爻也。」
 *   「亥水是飞神，午火是伏神，火绝在亥，谓之伏神绝于飞爻也。」
 *   「申金是伏神，金长生在巳，谓之伏下长生遇引即出。」
 *   「寅木是伏神，木生火，谓之伏去生飞，名为泄气。」
 *   「午火是飞神，亥水是伏神，水克火，谓之伏克飞神为出暴。」
 *
 * 【关系定名】飞神与伏神五行生克 + 伏神五行在飞神地支上的长生/墓/绝：
 *   · 飞神生伏神：飞来生伏（若飞支恰为伏神长生位 → 飞来生伏得长生）
 *   · 伏神生飞神：伏去生飞（泄气）
 *   · 飞神克伏神：飞来克伏
 *   · 伏神克飞神：伏克飞神（出暴）
 *   · 比和：比和
 *   · 叠加：伏神五行「墓」在飞支 → 入墓于飞爻；「绝」在飞支 → 绝于飞爻
 *
 * 【十二长生（通行口径）】五行 → {长生, 墓, 绝}：
 *   木 长生亥、墓未、绝申；火 长生寅、墓戌、绝亥；
 *   金 长生巳、墓丑、绝寅；水 长生申、墓辰、绝巳；土 同水（长生申、墓辰、绝巳）。
 *   各派对土的长生寄宫有异（有寄火、有寄水），本模块取通行水土同宫，并列标注。
 *
 * 只做「关系定名」，不替吉凶裁决；民俗文化层，不构成现实决策依据。
 */

const SHENG = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
const KE = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
const ZHI_EL = { 子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', '巳': '火', 午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水' };

/** 十二长生关键位（长生/墓/绝），水土同宫 */
const CHANG_SHENG = {
  木: { 长生: '亥', 墓: '未', 绝: '申' },
  火: { 长生: '寅', 墓: '戌', 绝: '亥' },
  金: { 长生: '巳', 墓: '丑', 绝: '寅' },
  水: { 长生: '申', 墓: '辰', 绝: '巳' },
  土: { 长生: '申', 墓: '辰', 绝: '巳' }
};

/**
 * 飞伏关系典籍定名。
 * @param fuEl 伏神五行
 * @param feiEl 飞神五行
 * @param feiZhi 飞神地支
 * @returns { main, special, full, source } 或 null
 */
export function fushenRelation(fuEl, feiEl, feiZhi) {
  if (!fuEl || !feiEl || !ZHI_EL[feiZhi]) return null;
  let main;
  if (SHENG[feiEl] === fuEl) main = '飞来生伏';
  else if (SHENG[fuEl] === feiEl) main = '伏去生飞（泄气）';
  else if (KE[feiEl] === fuEl) main = '飞来克伏';
  else if (KE[fuEl] === feiEl) main = '伏克飞神（出暴）';
  else main = '比和';
  // 伏神五行在飞神地支上的长生/墓/绝
  const cs = CHANG_SHENG[fuEl] || {};
  let special = '';
  if (feiZhi === cs['墓']) special = '伏神入墓于飞爻';
  else if (feiZhi === cs['绝']) special = '伏神绝于飞爻';
  else if (feiZhi === cs['长生'] && main === '飞来生伏') special = '飞来生伏得长生';
  else if (feiZhi === cs['长生']) special = '伏神长生（遇引即出）';
  return { main, special, full: special ? `${main}，${special}` : main, fuEl, feiEl, feiZhi };
}

/** 由伏神/飞神地支直接定名（更常用的入口） */
export function relationOfZhi(fuZhi, feiZhi) {
  return fushenRelation(ZHI_EL[fuZhi], ZHI_EL[feiZhi], feiZhi);
}

export function boundaryNote() {
  return '伏神关系定名据《卜筮正宗》第二篇：飞来生伏/伏去生飞(泄气)/飞来克伏/伏克飞神(出暴)/比和，并以伏神五行在飞神地支的长生墓绝叠加「得长生/入墓/绝于飞爻」。' +
    '十二长生取水土同宫通行口径，各派对土长生寄宫与伏神应期有异；本模块只作关系定名，不替吉凶裁决；民俗文化层，不构成现实决策依据。';
}

export const LiuyaoFushenDetail = { CHANG_SHENG, fushenRelation, relationOfZhi, boundaryNote };
export default LiuyaoFushenDetail;
