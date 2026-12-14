/**
 * najia-sanhe.js — 八卦纳甲三合（存而不取·典籍辨析，据《协纪辨方书》）
 *
 * 卷二·本原二「八卦纳甲三合」条原文：
 *   「干纳甲、坎纳癸申辰、艮纳丙、震纳庚亥未、巽纳辛、离纳壬寅戌、坤纳乙、兑纳丁己丑。
 *    坎离不纳戊己者，二十四山无戊己，故离纳干之壬、坎纳坤之癸。
 *    其四正卦兼纳八支，取与本卦支为三合局，地理家之坐山九星净阴净阳皆起于此。」
 *
 * 即先天纳甲本例：乾纳甲壬、坤纳乙癸、坎纳戊离纳己（先天）；而二十四山无戊己，
 * 选择家改以离纳壬、坎纳癸（后天），四正卦再兼纳地支三合局：
 *   震(卯)纳庚＋亥未(卯木局)、离(午)纳壬＋寅戌(午火局)、
 *   兑(酉)纳丁＋己丑(酉金局)、坎(子)纳癸＋申辰(子水局)。
 *
 * 【《协纪》立场：存而不取】卷三十一（阴府太岁条按语）明斥：
 *   「至于纳甲三合与两干合化全无干涉，则又附会支离之尤甚而必不可从者，今图订正……」
 *   「今台官用卦不用干，遵行已久，姑存其旧；用干虽属有理，然其义本非亲切，故亦不取也。」
 * 故本模块**只作文献辨析与表格呈现**，不据此判定吉凶、不生成择日建议：
 *   · fengShui() 给出四正卦兼纳三合支（地理家净阴净阳所本，文献层）；
 *   · naJiaOf() 给出二十四山纳甲（含四正借纳、无戊己的处理）；
 *   · stance() 逐字给出《协纪》批评立场；
 * 全部标注「民俗文化层、典籍存而不取、不构成现实决策依据」。
 */

/** 先天纳甲本例（文献层）：乾甲壬、坤乙癸、坎戊、离己、震庚、巽辛、艮丙、兑丁 */
export const NA_JIA_XIANTIAN = {
  乾: ['甲', '壬'], 坤: ['乙', '癸'],
  坎: ['戊'], 离: ['己'],
  震: ['庚'], 巽: ['辛'], 艮: ['丙'], 兑: ['丁']
};

/** 选择家二十四山纳甲：无戊己，离纳壬、坎纳癸；四正卦兼纳三合局支 */
export const NA_JIA_24 = {
  乾: ['甲'], 坎: ['癸', '申', '辰'], 艮: ['丙'], 震: ['庚', '亥', '未'],
  巽: ['辛'], 离: ['壬', '寅', '戌'], 坤: ['乙'], 兑: ['丁', '己', '丑']
};

/** 四正卦兼纳八支（取与本卦支为三合局）：子=坎、午=离、卯=震、酉=兑 */
export const FOUR_CARDINAL_SANHE = {
  坎: { zhi: '子', sanhe: '申子辰', branch: ['申', '辰'], note: '水局，坎纳癸，兼纳申辰' },
  离: { zhi: '午', sanhe: '寅午戌', branch: ['寅', '戌'], note: '火局，离纳壬，兼纳寅戌' },
  震: { zhi: '卯', sanhe: '亥卯未', branch: ['亥', '未'], note: '木局，震纳庚，兼纳亥未' },
  兑: { zhi: '酉', sanhe: '巳酉丑', branch: ['巳', '丑'], note: '金局，兑纳丁，兼纳己丑（己寄丑）' }
};

/** 任一四正卦三合兼纳支（丑巳等虽归四维地元，但以兼纳支入纳甲表） */
const SANHE_BRANCHES = new Set(
  Object.values(FOUR_CARDINAL_SANHE).flatMap(v => v.branch)
);

/** 山名 → 归属卦（纳甲前先归卦；四维八干十二支共二十四山） */
const SHAN_TO_GUA = {
  戌: '乾', 乾: '乾', 亥: '乾',
  壬: '坎', 子: '坎', 癸: '坎',
  丑: '艮', 艮: '艮', 寅: '艮',
  甲: '震', 卯: '震', 乙: '震',
  辰: '巽', 巽: '巽', 巳: '巽',
  丙: '离', 午: '离', 丁: '离',
  未: '坤', 坤: '坤', 申: '坤',
  庚: '兑', 酉: '兑', 辛: '兑'
};

/**
 * 天干纳甲本家（选择家二十四山口径，与先天纳甲"甲壬乾、乙癸坤"不同）：
 * 先天为甲壬乾乙癸坤、坎戊离己；二十四山无戊己，故离纳壬、坎纳癸。
 * 甲→乾、乙→坤、丙→艮、丁→兑、庚→震、辛→巽、壬→离、癸→坎。
 */
const GAN_TO_NAJIA_GUA = {
  甲: '乾', 乙: '坤', 丙: '艮', 丁: '兑',
  庚: '震', 辛: '巽', 壬: '离', 癸: '坎'
};

/** 给定山名，返回其纳甲归属与三合兼纳（文献层，不作断语） */
export function naJiaOf(shan) {
  const s = String(shan || '').replace(/山$/, '').charAt(0);
  // 天干按纳甲本家卦（甲→乾、乙→坤、壬→坎…），地支与四维按二十四山归卦
  const gua = GAN_TO_NAJIA_GUA[s] || SHAN_TO_GUA[s];
  if (!gua) return { shan: s, gua: null, known: false, note: '未识别的二十四山之一' };
  const gan = NA_JIA_24[gua] || [];
  const cardinal = FOUR_CARDINAL_SANHE[gua];
  const known = GAN_TO_NAJIA_GUA[s]
    ? gan.includes(s) // 天干：须在其纳甲本家卦的干表内
    : (gan.includes(s) || (cardinal && cardinal.zhi === s) || SANHE_BRANCHES.has(s) || SHAN_TO_GUA[s] === s);
  return {
    shan: s, gua, diYuanGua: SHAN_TO_GUA[s] || null,
    naJia: gan,
    sanhe: cardinal ? cardinal.sanhe : null,
    known: !!known,
    note: known
      ? `${s}归${gua}宫，纳甲${gan.join('')}${cardinal ? `，属${cardinal.sanhe}局（四正兼纳三合支）` : ''}`
      : `${s}归${gua}宫，纳甲表中未直接列此山（四维卦统三山，纳甲以干为主）`,
    source: '《协纪辨方书》卷二本原二·八卦纳甲三合',
    stance: '存而不取：本功能仅作文献辨析，不据此判吉凶'
  };
}

/** 四正卦兼纳三合局支总表（地理家净阴净阳所本，文献层） */
export function fengShui() {
  return Object.entries(FOUR_CARDINAL_SANHE).map(([gua, v]) => ({
    gua, zhi: v.zhi, sanhe: v.sanhe, branch: v.branch.slice(), note: v.note
  }));
}

/** 《协纪》批评立场：原文逐句摘录，不改写为已见 */
export function stance() {
  return {
    quote: '至于纳甲三合与两干合化全无干涉，则又附会支离之尤甚而必不可从者，今图订正……今台官用卦不用干，遵行已久，姑存其旧；用干虽属有理，然其义本非亲切，故亦不取也。',
    source: '《协纪辨方书》阴府太岁条按语（卷三十一，见流芳阁点校本"纳甲三合与两干合化全无干涉"句）',
    conclusion: '存而不取：表格照录原文以供考据，不作为择日断语',
    boundary: '本模块为文献辨析层，不据此判定吉凶、不生成择日建议；各书有异、原文待考，不构成现实决策依据。'
  };
}

export function boundaryNote() {
  return '八卦纳甲三合据《协纪辨方书》卷二本原二照录原文表格，并并列卷三十一按语「与两干合化全无干涉……必不可从」；' +
    '典籍立场为存而不取，仅供文献考据与民俗文化研究，不据此判吉凶、不构成现实决策依据。';
}

export const NajiaSanhe = { NA_JIA_XIANTIAN, NA_JIA_24, FOUR_CARDINAL_SANHE, naJiaOf, fengShui, stance, boundaryNote };
export default NajiaSanhe;
