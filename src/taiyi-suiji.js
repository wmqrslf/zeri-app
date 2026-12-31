/**
 * taiyi-suiji.js — 太乙岁计积算（《太乙金镜式经》四库本卷一/卷二）
 *
 * 【依据】MingSez《太乙：曆算、主客與三式傳統》所引四库本卷一开元年例与卷二〈九宫所主法〉：
 *   卷一：开元十二年甲子岁积数 1,937,281；先去三百六十周纪余 121，
 *     再去七十二元法余 49，再去二十四小周余 1，最后以三约之，商零余一，
 *     即太乙在一宫、入宫一年。
 *   卷二宫序：一乾、二离、三艮、四震、六兑、七坤、八坎、九巽（与洛书后天方位数不同，一宫在乾）。
 * 【口径】此为卷一积算基准（1937281），与工程 taiyi-classic.js 的卷三基准（31001）不同，
 *   属传世文本层次差异，异说并列、不覆盖；只做可复核算术，不宣称预测效力。
 * 【边界】术数文化层，不构成现实决策依据。
 */

export const BASE_YEAR = 724;          // 开元十二年甲子
export const BASE_JINIAN = 1937281;    // 卷一明列积数
// 卷二〈九宫所主法〉太乙宫序（外八宫，不游中五）
export const GONG_GUA = { 1:'乾', 2:'离', 3:'艮', 4:'震', 6:'兑', 7:'坤', 8:'坎', 9:'巽' };
const OUTER = [1, 2, 3, 4, 6, 7, 8, 9];

/** 按卷一逐级约法求岁计太乙落宫与入宫年数 */
export function suijiOf(year, opts = {}) {
  const y = Number(year);
  if (!Number.isFinite(y)) return { known:false, note:'需有效年份。' };
  const baseJinian = Number.isFinite(Number(opts.baseJinian)) ? Number(opts.baseJinian) : BASE_JINIAN;
  const baseYear = Number.isFinite(Number(opts.baseYear)) ? Number(opts.baseYear) : BASE_YEAR;
  const jinian = baseJinian + (y - baseYear);
  if (jinian < 0) return { known:false, note:'积年为负，超出本口径适用范围。' };
  const r360 = jinian % 360;
  const r72 = r360 % 72;
  const r24 = r72 % 24;
  const q3 = Math.floor(r24 / 3);   // 完整三年宫段数
  const rem3 = r24 % 3;             // 入宫年数（1/2，0 为端点待考）
  const gong = OUTER[q3 % 8];
  const gua = GONG_GUA[gong];
  const endpoint = rem3 === 0;
  const steps = [
    { label:'传世本积年', expr:`${baseJinian} + (${y} - ${baseYear})`, value:jinian },
    { label:'三百六十周纪', expr:`${jinian} ÷ 360`, value:`商${Math.floor(jinian/360)}；余${r360}` },
    { label:'七十二元法', expr:`${r360} ÷ 72`, value:`商${Math.floor(r360/72)}；余${r72}` },
    { label:'二十四小周', expr:`${r72} ÷ 24`, value:`商${Math.floor(r72/24)}；余${r24}` },
    { label:'三年一宫', expr:`${r24} ÷ 3`, value:endpoint ? `商${q3}；余0（宫段端点，原文边界待考）` : `商${q3}；余${rem3}` },
    { label:'岁计落位', expr:'起一宫顺行外八宫、不游中五', value:endpoint ? `${gua}${gong}宫（端点待考）` : `${gua}${gong}宫 · 入宫第${rem3}年` }
  ];
  return { known:true, year:y, jinian, r360, r72, r24, q3, rem3, gong, gua, endpoint, steps,
    summary: endpoint
      ? `${y}年积${jinian}：逐级约后落${gua}${gong}宫，余0属宫段端点（原文未明，待考）`
      : `${y}年积${jinian}：去360余${r360}、去72余${r72}、去24余${r24}，三约商${q3}余${rem3} ⇒ 岁计太乙在${gua}${gong}宫、入宫第${rem3}年`,
    source:'《太乙金镜式经》四库本卷一（开元十二年积数1937281、360/72/24/3逐级约法）与卷二〈九宫所主法〉（一乾二离三艮四震六兑七坤八坎九巽）',
    boundary:'卷一积算口径，与卷三31001基准异说并列；术数文化层，不构成现实决策依据。' };
}

export const TaiyiSuiji = { suijiOf, BASE_YEAR, BASE_JINIAN, GONG_GUA };
export default TaiyiSuiji;
