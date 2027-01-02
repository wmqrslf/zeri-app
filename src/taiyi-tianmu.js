/**
 * taiyi-tianmu.js — 太乙天目（文昌）十八周法（《太乙淘金歌》＋《古今图书集成》144局立成反证）
 *
 * 【依据】《钦定古今图书集成·博物汇编·艺术典》第687卷《太乙淘金歌》：
 *   「天目文昌，自上元甲子岁起《武德》，顺行十六神，阳遁至乾坤重留一算，
 *     阴局至艮巽重留一算，俱十八年一周天。以太乙入局之数，用十八累除之……
 *     阳遁乾坤重留一算，阴遁遇艮巽重留一算」；又「夏至后用《阴遁》……
 *     天目起寅亦顺行，遇艮㢲重留一算」。
 *   《太乙统宗宝鉴》卷一「时计夏至后用阴局天目，命起吕申，过大炅、和德、巽、艮之宫，重留一算」。
 * 【反证】用《集成》689–696卷时计阴阳遁各72局立成所载「文昌」逐局核对：
 *   阳遁18项与阴遁18项与原文所有可解析文昌逐项吻合，重留体现为相邻两算同宫
 *   （阳遁乾/阴德占第4、5算；坤/大武占第17、18算；阴遁巽/太炅占第4、5算；艮/和德占第17、18算）。
 * 【口径】tianMuOf(ju, dun)：以入局数 ju 取 (ju−1) mod 18 查对应遁18项表，返回天目神名、宫位/地支、
 *   是否重留算。此表即十六神顺行＋阴阳重留的完整展开，无需另行推步。
 * 【边界】术数文化层，不构成现实决策依据。
 */

// 太乙十六神顺行序（自申武德起；配地支/卦与太乙正宫）
export const SHEN16 = [
  { name:'武德', zhi:'申', gua:'坤', gong:null },
  { name:'太蔟', zhi:'酉', gua:'兑', gong:6 },
  { name:'阴主', zhi:'戌', gua:'乾', gong:null },
  { name:'阴德', zhi:'乾', gua:'乾', gong:1 },
  { name:'大义', zhi:'亥', gua:'乾', gong:null },
  { name:'地主', zhi:'子', gua:'坎', gong:8 },
  { name:'阳德', zhi:'丑', gua:'艮', gong:null },
  { name:'和德', zhi:'艮', gua:'艮', gong:3 },
  { name:'吕申', zhi:'寅', gua:'艮', gong:null },
  { name:'高丛', zhi:'卯', gua:'震', gong:4 },
  { name:'太阳', zhi:'辰', gua:'巽', gong:null },
  { name:'太炅', zhi:'巽', gua:'巽', gong:9 },
  { name:'太神', zhi:'巳', gua:'巽', gong:null },
  { name:'大威', zhi:'午', gua:'离', gong:2 },
  { name:'天道', zhi:'未', gua:'坤', gong:null },
  { name:'大武', zhi:'坤', gua:'坤', gong:7 }
];

// 阳遁：起武德（idx0）顺行，阴德(乾,idx3)与大武(坤,idx15)各重留一算 → 18项
const YANG_ORDER = [0, 1, 2, 3, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 15];
// 阴遁：起吕申（idx8）顺行，太炅(巽,idx11)与和德(艮,idx7)各重留一算 → 18项
const YIN_ORDER = [8, 9, 10, 11, 11, 12, 13, 14, 15, 0, 1, 2, 3, 4, 5, 6, 7, 7];

/** 按入局数与阴阳遁求天目文昌 */
export function tianMuOf(ju, dun = '阳') {
  const n = Number(ju);
  if (!Number.isInteger(n) || n < 1) return { known: false, note: '需有效入局数（正整数）。' };
  const order = dun === '阴' ? YIN_ORDER : YANG_ORDER;
  const idx18 = (n - 1) % 18;
  const s = SHEN16[order[idx18]];
  const prev = idx18 > 0 ? SHEN16[order[idx18 - 1]] : null;
  return {
    known: true, ju: n, dun, idx18, shen: s.name, zhi: s.zhi, gong: s.gong,
    isDouble: Boolean(prev && prev.name === s.name), // 该算为重留的第二算
    summary: `第${n}局（${dun}遁）：入局${n}去十八余${idx18 + 1} ⇒ 天目文昌在${s.name}${s.gong ? '（' + s.gong + '宫）' : '（' + s.zhi + '间神）'}` +
      (prev && prev.name === s.name ? '〔重留一算〕' : ''),
    source: '《太乙淘金歌》（《古今图书集成》艺术典第687卷）「阳遁至乾坤重留一算，阴局至艮巽重留一算，俱十八年一周天」，与《集成》689–696卷阴阳遁72局立成文昌逐局反证吻合',
    boundary: '阴遁起吕申、遇艮巽重留（《统宗宝鉴》卷一「命起吕申，过大炅、和德、巽、艮之宫，重留一算」）；术数文化层，不构成现实决策依据。'
  };
}

export function tianMuTable(dun = '阳') {
  const order = dun === '阴' ? YIN_ORDER : YANG_ORDER;
  return order.map((idx, i) => ({ idx: i + 1, ...SHEN16[idx], isDouble: i > 0 && order[i - 1] === idx }));
}

export const TaiyiTianmu = { tianMuOf, tianMuTable, SHEN16 };
export default TaiyiTianmu;
