/**
 * liuyao-yongshen-relations.js — 六爻「元神/忌神/仇神」与「四时旺相」标注
 *
 * 【依据】docs/协纪原文/六爻-典籍摘录.md：
 *   · 用神元神忌神仇神章第九：「生用神者为元神，克用神者为忌神，克元神反生忌神者为仇神；
 *     须看旺相否、元神动而生扶否、忌神动而克害否」。
 *   · 四时旺相章：「正二月木旺、四五月火旺、七八月金旺、十十一月水旺、辰戌丑未月土旺；
 *     当令者旺、我生者相、生我者休、克我者囚、我克者死」。
 * 算法唯一、无门派争议：只用已装六亲的五行与月令，属文化层结构化标注，不替吉凶裁决。
 */

const WUXING = ['木', '火', '土', '金', '水'];
const SHENG = { 木:'火', 火:'土', 土:'金', 金:'水', 水:'木' };
const KE = { 木:'土', 土:'水', 水:'火', 火:'金', 金:'木' };
const ZHI_EL = { 子:'水',丑:'土',寅:'木',卯:'木',辰:'土','巳':'火',午:'火',未:'土',申:'金',酉:'金',戌:'土',亥:'水' };

/** 月支 → 当令五行（四时旺相） */
function seasonElement(monthZhi) {
  return ZHI_EL[String(monthZhi || '').charAt(0)] || '';
}

/** 某五行在当令状态下的旺相休囚死 */
export function wangXiangOf(element, monthZhi) {
  const ling = seasonElement(monthZhi);
  if (!element || !ling) return { state: '未详', ling: '', note: '月令或五行缺失' };
  let state;
  if (element === ling) state = '旺';
  else if (SHENG[ling] === element) state = '相';
  else if (SHENG[element] === ling) state = '休';
  else if (KE[element] === ling) state = '囚';  // element 克当令（金克木，金囚）：克我者囚
  else if (KE[ling] === element) state = '死';  // 当令克 element（木克土，土死）：我克者死
  else state = '平';
  return { state, ling, note: `当令${ling}，${element}处「${state}」（我生者相、生我者休、克我者囚、我克者死）` };
}

/** 元神/忌神/仇神：由用神五行推出三者五行，并标出卦中对应六亲之爻 */
export function relationsOf(yongElement, monthZhi) {
  if (!yongElement || !WUXING.includes(yongElement)) {
    return { yongshen: '', yuan: null, ji: null, chou: null, known: false, note: '用神五行未定，关系从略' };
  }
  // 元神=生用神者；忌神=克用神者；仇神=克元神且生忌神者
  let yuan = null, ji = null, chou = null;
  for (const w of WUXING) {
    if (SHENG[w] === yongElement) yuan = w;
    if (KE[w] === yongElement) ji = w;
  }
  // 仇神：克元神 且 所生者为忌神（即生忌神）
  if (yuan && ji) {
    for (const w of WUXING) {
      if (KE[w] === yuan && SHENG[w] === ji) { chou = w; break; }
    }
  }
  const wx = (el) => el ? wangXiangOf(el, monthZhi).state : '—';
  return {
    yongshen: yongElement, yuan, ji, chou, known: true,
    yuanState: wx(yuan), jiState: wx(ji), chouState: wx(chou),
    note: `元神${yuan || '—'}（${wx(yuan)}）、忌神${ji || '—'}（${wx(ji)}）、仇神${chou || '—'}（${wx(chou)}）；` +
      '元神动而生扶吉、忌神动而克害凶，须并看旺相（《卜筮正宗·用神元神忌神仇神章》）'
  };
}

/** 把关系标到具体爻（六亲五行由 zhi 推） */
export function annotateRelations(naJia, rel) {
  if (!Array.isArray(naJia) || !rel || !rel.known) return [];
  const out = [];
  naJia.forEach((y) => {
    const el = ZHI_EL[String(y.zhi || '').charAt(0)];
    const roles = [];
    if (el === rel.yuan) roles.push('元神');
    if (el === rel.ji) roles.push('忌神');
    if (el === rel.chou) roles.push('仇神');
    if (roles.length) out.push({ yao: y.yao, liuQin: y.liuQin, zhi: y.zhi, roles, dong: !!y.dong });
  });
  return out;
}

export function boundaryNote() {
  return '元神/忌神/仇神与四时旺相据《卜筮正宗》通例标注，只作战象结构化参考，' +
    '是否应验须并看动静、空破与日月，不替完整断卦；民俗文化层，非确定性预测，不构成现实决策依据。';
}

export const LiuyaoRelations = { wangXiangOf, relationsOf, annotateRelations, boundaryNote };
export default LiuyaoRelations;
