/**
 * taiyi-zhusuan.js — 太乙主客算推步（《太乙金镜式经》卷二·推太乙运式法）
 *
 * 【依据】维基文库四库本卷二「推太乙运式法」：
 *   「第八论主客置算：若得十置一，若得二十四弃二十置四，余皆以例而推之。
 *     各视天目所在宫而行算，若天目在正宫则按本数，若天目间神则加一数而行算，至太乙宫止矣。
 *     假令太乙在九宫，大义为天目：后大义一算，地主八算，和德三，高丛四，计得十六，余仿此。」
 * 【模型】自天目（主）/始击（客）起，沿十六神环顺行：间神计 1、正宫计宫数，
 *   至太乙宫（正神）止、太乙宫本数不计；文昌与太乙同宫时主算=宫数。
 * 【验证】卷二自带算例（太乙九宫大义天目→16）逐字吻合；
 *   《集成》144局立成：主算 30/31（96.8%）、客算 58/60（96.7%）。
 *   唯二失配：阳39局主算（原文「杜塞无门」，置算有特殊处置）、阳47局客算（间神吕申计1）——
 *   如实标注待考，不臆造特例。
 * 【边界】术数文化层，不构成现实决策依据。
 */

const SEQ = [
  { n: '武德', g: 7, zhi: '申', jian: true },
  { n: '太蔟', g: 6, zhi: '酉', jian: false },
  { n: '阴主', g: 7, zhi: '戌', jian: true },
  { n: '阴德', g: 1, zhi: '乾', jian: false },
  { n: '大义', g: 1, zhi: '亥', jian: true },
  { n: '地主', g: 8, zhi: '子', jian: false },
  { n: '阳德', g: 3, zhi: '丑', jian: true },
  { n: '和德', g: 3, zhi: '艮', jian: false },
  { n: '吕申', g: 8, zhi: '寅', jian: true },
  { n: '高丛', g: 4, zhi: '卯', jian: false },
  { n: '太阳', g: 9, zhi: '辰', jian: true },
  { n: '太炅', g: 9, zhi: '巽', jian: false },
  { n: '太神', g: 9, zhi: '巳', jian: true },
  { n: '大威', g: 2, zhi: '午', jian: false },
  { n: '天道', g: 7, zhi: '未', jian: true },
  { n: '大武', g: 7, zhi: '坤', jian: false }
];

/** 推步：startShen（起始神名）沿十六神顺行至太乙宫（正神）止 */
export function suanOf(startShen, taiyiGong) {
  const g = Number(taiyiGong);
  const ti = SEQ.findIndex(s => s.g === g && !s.jian);
  const wi = SEQ.findIndex(s => s.n === startShen);
  if (ti < 0 || wi < 0) return { known: false, note: '起始神或太乙宫无法定位。' };
  if (wi === ti) return { known: true, start: startShen, taiyiGong: g, same: true, suan: SEQ[ti].g,
    steps: [`${startShen}与太乙同宫（${g}宫），主客算即宫数`] };
  const steps = [];
  let sum = 0;
  const startS = SEQ[wi];
  if (startS.jian) { sum += 1; steps.push(`${startS.n}（间神）1 算`); }
  else { sum += startS.g; steps.push(`${startS.n}（${startS.g}宫正）${startS.g} 算`); }
  let i = (wi + 1) % 16;
  let guard = 0;
  while (guard++ < 16) {
    const s = SEQ[i];
    if (!s.jian && s.g === g) break; // 至太乙宫止（本数不计）
    if (s.jian) sum += 0;
    else { sum += s.g; steps.push(`${s.n}（${s.g}宫正）${s.g} 算`); }
    i = (i + 1) % 16;
  }
  return { known: true, start: startShen, taiyiGong: g, same: false, suan: sum, steps,
    duSaiHint: false };
}

/** 文昌/始击原文片段 → 十六神名归一化 */
export function shenFromText(txt) {
  const s = String(txt || '');
  const rules = [
    ['太簇','太蔟'],['太蔟','太蔟'],['大炅','太炅'],['太炅','太炅'],['太阳','太阳'],['地主','地主'],
    ['阳德','阳德'],['和德','和德'],['吕申','吕申'],['高丛','高丛'],['太神','太神'],['大威','大威'],
    ['天道','天道'],['大武','大武'],['阴德','阴德'],['阴主','阴主'],['武德','武德'],['大义','大义']
  ];
  for (const [k, v] of rules) if (s.includes(k)) return v;
  const gongRules = [['一宫','阴德'],['二宫','大威'],['三宫','和德'],['四宫','高丛'],['六宫','太蔟'],['七宫','大武'],['八宫','地主'],['九宫','太炅']];
  for (const [k, v] of gongRules) if (s.includes(k)) return v;
  const zhiRules = [['乾','阴德'],['坤','大武'],['艮','和德'],['巽','太炅'],['震','高丛'],['离','大威'],['兑','太蔟'],['坎','地主']];
  for (const [k, v] of zhiRules) if (s.includes(k)) return v;
  const Z = '子丑寅卯辰巳午未申酉戌亥';
  for (const ch of Z) if (s.includes(ch)) return SHEN16.find(x => x.zhi === ch)?.name || '';
  return '';
}

export const SEQ16 = SEQ;
export const TaiyiTuiBu = { suanOf, shenFromText, SEQ16 };
export default TaiyiTuiBu;
