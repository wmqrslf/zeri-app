/**
 * fenjin-guxu.js — 罗盘分金孤虚 / 龟甲空亡 / 旺相判定
 *
 * 【依据】《新镌徐氏家藏罗经顶门针》卷上（识典古籍 CADAL02055458）：
 *   「每坐向分金五位中除去甲壬乙癸之孤虚，及去戊巳之龟甲，而独取丙丁庚辛为旺相，彼此适相表里。」
 *   「乾坤坎离既属孤虚，而甲乙壬癸申辰寅戌之纳气于此者亦从之；艮兑震巽既属旺相，
 *     而丙丁庚辛亥未巳丑之纳气于此者亦从之。大抵阳皆孤虚，阴皆旺相。」
 * 【功能】按分金天干逐格判定，纯查表可严格计算；不含罗盘实测与施工指导。
 * 【边界】民俗文化层，师承与派别有异，不作施工或现实决策依据。
 */

export const GU_XU = ['甲','乙','壬','癸'];    // 孤虚（忌）
export const GUI_JIA = ['戊','己'];            // 龟甲空亡（忌）
export const WANG_XIANG = ['丙','丁','庚','辛']; // 旺相（可用）

/** 判某个分金干支（如 丁亥）的孤虚/龟甲/旺相 */
export function fenjinGuxuOf(ganzhi) {
  const s = String(ganzhi || '').trim();
  const gan = s[0];
  if (!gan) return { known:false, note:'需分金干支（如 丁亥）。' };
  if (GU_XU.includes(gan)) return { known:true, ganzhi:s, gan, kind:'孤虚', usable:false,
    source:'《新镌徐氏家藏罗经顶门针》卷上「每坐向分金五位中除去甲壬乙癸之孤虚」',
    note:'甲壬乙癸属孤虚，坐向分金忌用' };
  if (GUI_JIA.includes(gan)) return { known:true, ganzhi:s, gan, kind:'龟甲空亡', usable:false,
    source:'《新镌徐氏家藏罗经顶门针》卷上「及去戊巳之龟甲」',
    note:'戊己属龟甲空亡，坐向分金忌用' };
  if (WANG_XIANG.includes(gan)) return { known:true, ganzhi:s, gan, kind:'旺相', usable:true,
    source:'《新镌徐氏家藏罗经顶门针》卷上「而独取丙丁庚辛为旺相」',
    note:'丙丁庚辛属旺相，为分金可用之位' };
  return { known:false, note:'分金天干无效。' };
}

/** 批量标注 120 分金通表（fenjin-tables.json 的 fenjin120） */
export function annotateFenjin120(fenjin120) {
  if (!Array.isArray(fenjin120)) return { known:false, note:'需 120 分金表。' };
  const rows = [];
  for (const shan of fenjin120) {
    for (const f of (shan.fenjin || [])) {
      const j = fenjinGuxuOf(f.ganzhi);
      rows.push({ shan:shan.shan, zhi:shan.zhi, ganzhi:f.ganzhi, degrees:f.degrees,
        kind:j.kind, usable:j.usable, source:j.source });
    }
  }
  const good = rows.filter(x=>x.usable).length;
  return { known:true, total:rows.length, good, bad:rows.length-good, rows,
    summary:`120分金中旺相可用 ${good} 位、孤虚/龟甲忌用 ${rows.length-good} 位（每山5位取丙丁庚辛）`,
    source:'《新镌徐氏家藏罗经顶门针》卷上（识典古籍 CADAL02055458）',
    boundary:'据《罗经顶门针》起例逐格判定，民俗文化层，流派与师承有异，不作施工或现实决策依据。' };
}

export const FenjinGuxu = { fenjinGuxuOf, annotateFenjin120, GU_XU, GUI_JIA, WANG_XIANG };
export default FenjinGuxu;
