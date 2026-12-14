/**
 * wuhuang.js — 五黄廉贞年飞星精确排布（替换年支简化表）
 * 口径：三元九运年紫白——上元甲子(1864)一白入中、中元甲子(1924)四绿入中、
 * 下元甲子(1984)七赤入中，逐年入中星逆退（减1，周行九星）；五黄随洛书顺飞定宫。
 * 各派紫白口诀有异（有以立春换年、有以正月换年），本文取立春换年、下元甲子七赤起例，
 * 属文化层精确排盘，不宣称权威、不作施工依据。
 */

const FEI_PATH = [5, 6, 7, 8, 9, 1, 2, 3, 4]; // 洛书顺飞宫序：中→乾→兑→艮→离→坎→坤→震→巽
const GONG_FANG = { 1: '正北', 2: '西南', 3: '正东', 4: '东南', 5: '中宫', 6: '西北', 7: '正西', 8: '东北', 9: '正南' };

/** 由公历年取三元九运（1-9） */
export function yunOfYear(year) {
  // 1864 上元一运起，每运20年，1984 下元七运
  const y = Number(year);
  if (!Number.isInteger(y)) return null;
  return (((Math.floor((y - 1864) / 20) % 9) + 9) % 9) + 1;
}

/** 年入中星：1984(甲子下元)七赤，逐年逆退；上元一白/中元四绿/下元七赤各起甲子 */
export function yearCenterStar(year) {
  const y = Number(year);
  const yun = yunOfYear(y);
  if (yun == null) return null;
  // 甲子年（y%60==4，即1984=甲子）入中星：上元1、中元4、下元7 = 3*元+1
  const yuan = Math.floor((yun - 1) / 3); // 0上 1中 2下
  const baseJiazi = 1 + yuan * 3;         // 甲子年入中星
  // 距最近甲子年（1984、1924、1864）的年数差，逆退
  const jiaziYear = 1864 + yuan * 60 + (Math.floor((y - (1864 + yuan * 60)) / 60) * 60);
  const offset = y - jiaziYear;
  return (((baseJiazi - offset - 1) % 9 + 9) % 9) + 1;
}

/** 五黄（廉贞9? 视为星5）在年飞星盘中所落宫位 */
export function wuhuangGong(year) {
  const center = yearCenterStar(year);
  if (center == null) return null;
  // 入中星 center 顺飞：第 k 步落 FEI_PATH[k]，星号 = ((center-1+k)%9)+1
  // 求星5落在哪个宫：((center-1+k)%9)+1 == 5 → k ≡ (5-center) mod 9
  const k = (((5 - center) % 9) + 9) % 9;
  return { gong: FEI_PATH[k], fang: GONG_FANG[FEI_PATH[k]], centerStar: center, year, method: '三元九运年紫白·五黄顺飞（立春换年，各派有异）' };
}

/** 全年九宫飞星盘（宫1-9 → 星1-9） */
export function yearFeiPan(year) {
  const center = yearCenterStar(year);
  if (center == null) return null;
  const out = {};
  for (let k = 0; k < 9; k++) out[FEI_PATH[k]] = ((center - 1 + k) % 9) + 1;
  return out;
}

/** 与年支简化表对照，给出是否一致与说明 */
export function compareWithFolk(year, folkValue) {
  const precise = wuhuangGong(year);
  const folk = String(folkValue || '').replace('方', '');
  const match = precise && (precise.fang === folk || precise.fang.includes(folk) || folk.includes(precise.fang.replace('正', '')));
  return {
    year, precise: precise && precise.fang, folk: folk || null, match: !!match,
    note: match ? '年紫白精确盘与民俗简化表方位一致。' : '年紫白精确盘与民俗年支简化表不一致，宜以所属元运的飞星盘为准；民俗简化表仅作粗略参考。'
  };
}

export const Wuhuang = { yunOfYear, yearCenterStar, wuhuangGong, yearFeiPan, compareWithFolk, GONG_FANG };
export default Wuhuang;
