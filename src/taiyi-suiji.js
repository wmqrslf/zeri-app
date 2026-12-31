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

import { solarTermsUT, dateFromJDWithTZ, localMidnightJD, jdn, CHINA_TZ } from './astro.js';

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
  // 推入六纪三元法：积年去周纪360，不尽以纪法60去之，所得为纪数（算外0→第一纪），不尽为入纪年数
  //   （与原书天监三年日计自例 261÷60=4余21→入第五纪 同构同向）
  const jiShu = Math.floor(r360 / 60);
  const ruJi = r360 % 60;
  // 推计神所在法（岁计）：置积年以纪法六十去之，不尽，命起寅宫逆行十二辰，筭外
  //   （60为12的倍数，余数等价于积年 mod 12；r=0→寅，与卷三复现 723寅/724丑 吻合）
  const jiShen = ZHI12[((2 - (jinian % 12)) % 12 + 12) % 12];
  const steps = [
    { label:'传世本积年', expr:`${baseJinian} + (${y} - ${baseYear})`, value:jinian },
    { label:'三百六十周纪', expr:`${jinian} ÷ 360`, value:`商${Math.floor(jinian/360)}；余${r360}` },
    { label:'七十二元法', expr:`${r360} ÷ 72`, value:`商${Math.floor(r360/72)}；余${r72}` },
    { label:'二十四小周', expr:`${r72} ÷ 24`, value:`商${Math.floor(r72/24)}；余${r24}` },
    { label:'三年一宫', expr:`${r24} ÷ 3`, value:endpoint ? `商${q3}；余0（宫段端点，原文边界待考）` : `商${q3}；余${rem3}` },
    { label:'岁计落位', expr:'起一宫顺行外八宫、不游中五', value:endpoint ? `${gua}${gong}宫（端点待考）` : `${gua}${gong}宫 · 入宫第${rem3}年` },
    { label:'入六纪三元', expr:`${r360} ÷ 60`, value:`纪数${jiShu} ⇒ 第${jiShu + 1}纪；入纪${ruJi}年` },
    { label:'计神', expr:`积年去六十余${jinian % 12}`, value:`${jiShen}（命起寅逆行十二辰、算外）` }
  ];
  return { known:true, year:y, jinian, r360, r72, r24, q3, rem3, gong, gua, endpoint,
    jiShu, jiXu: jiShu + 1, ruJi, jiShen, steps,
    summary: endpoint
      ? `${y}年积${jinian}：逐级约后落${gua}${gong}宫（端点待考），第${jiShu + 1}纪入纪${ruJi}年、计神${jiShen}`
      : `${y}年积${jinian}：去360余${r360}、去72余${r72}、去24余${r24}，三约商${q3}余${rem3} ⇒ 岁计太乙在${gua}${gong}宫、入宫第${rem3}年；第${jiShu + 1}纪入纪${ruJi}年、计神${jiShen}`,
    source:'《太乙金镜式经》四库本卷一（识典古籍 SK1615：推上元积年、积太乙所在法、推入六纪三元法、推计神所在法、推天目所在法；开元十二年积数1937281、360/72/24/3逐级约法）与卷二〈九宫所主法〉（一乾二离三艮四震六兑七坤八坎九巽）',
    boundary:'卷一积算口径，与卷三31001基准异说并列；天目（命起武德遇阴德大武重留）因重留计数无法与卷三立成互证、未落地待考；术数文化层，不构成现实决策依据。' };
}

/** 四计口径辨析：岁/月/日/时各有起法，不可互套（据 MingSez 引《太乙金镜式经》卷一） */
export const SCALES_NOTE = {
  known: true,
  scales: [
    { name:'岁计', status:'已落地', note:'从所采上元到所求年的积年，按卷一 360/72/24/3 逐级约法求太乙落宫；开元十二年积 1,937,281 为本口径基准' },
    { name:'月计', status:'条文已得·常数待考', note:'积月=积年×章月8726÷章岁657三源文字一致；但明医岛白话「朔策29+小余26/49=真实朔望月」与「月法=朔望月折合总数」⇒ 月法应为1447（29×49+26，底本2447形近之误）、章月疑作8126（闰率闭合）——校勘有数学闭合但未经扫描件确认，按「不臆造」只存条文不落数值' },
    { name:'日计', status:'条文已得·常数待考', note:'积日=积月×月法÷日法49，落宫同360/72/24/3链、计神起寅逆行；原书天监三年自举例（积日707,501,061÷360=1,965,280余261→入第五纪）已复核吻合，因积月常数待考而链式不落地' },
    { name:'时计', status:'已落地', note:'「推冬夏二至以後太乙所在法」：时实=(二至以来日−1)×12+二至时数+所求时数，以太乙周法24去之、三约为宫数，阳遁起一宫顺行、阴遁起九宫逆行三时一移；计神=时实去12，阳遁起寅逆行、阴遁起申（行向原文未明按逆行·待考）；二至交节用现代天文推算（原书求冬至条文有脱字，明医岛白话亦注「不敢臆补」）' }
  ],
  source:'《太乙金镜式经》四库本卷一（识典古籍 SK1615 + 维基文库本 + 明医岛校注本三源交叉核对）：推太乙月计差法、推积月、推日计差法、推冬夏二至以後太乙所在法、推隂陽二遁時計計神法、推求陽遁太乙直使法、推入六紀三元法、推計神所在法、推天目所在法',
  note:'每换时间尺度都改变计数单位与起点，岁月日时各有计法不可互套；月/日计常数疑传抄之误（与原书自举例不合），按「不臆造」只存条文；时计按可严格计算条文落地。'
};

/* ============ 时计：冬夏二至以后太乙所在（《太乙金镜式经》卷一） ============ */

const ZHI12 = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const REV_OUTER = [9, 8, 7, 6, 4, 3, 2, 1]; // 阴遁起九宫逆行八宫（巽九→乾一）

/** 小时 → 时辰序（子=0…亥=11），23/0→子 */
function shiIdxOfHour(hh) {
  const h = ((Number(hh) % 24) + 24) % 24;
  return Math.floor(((h + 1) % 24) / 2);
}

/**
 * 时实 → 落宫与计神（纯算，供测试与复用）。
 * 原文：以太乙周法二十四去之，不尽者以三约之为宫数，不满为入宫时数；
 *   阳遁命起一宫顺八宫不游中五；阴遁命起九宫逆行八宫三时一移不游中五。
 *   计神：置时实各以十二去之，阳遁命起寅逆行十二辰，阴遁命起申十二辰各一时一移。
 */
export function shiJiLayout(shiShi) {
  const S = Math.floor(Number(shiShi));
  if (!Number.isFinite(S)) return { known:false, note:'时实须为整数时辰数。' };
  const r24 = ((S % 24) + 24) % 24;
  const r12 = ((S % 12) + 12) % 12;
  const q = Math.floor(r24 / 3);
  const rem = r24 % 3;
  const yg = OUTER[q % 8], ng = REV_OUTER[q % 8];
  return {
    known:true, shiShi:S, r24, q, rem, r12,
    yang: { gong: yg, gua: GONG_GUA[yg], jiShen: ZHI12[((2 - r12) % 12 + 12) % 12] },
    yin:  { gong: ng, gua: GONG_GUA[ng], jiShen: ZHI12[((8 - r12) % 12 + 12) % 12] }
  };
}

/**
 * 太乙时计（冬夏二至后）：给定公历日期与本地时（小时），求太乙落宫与计神。
 * 原文：「置冬夏二至以來，幷今日所求日减一，以十二乘之，先加冬夏二至時數，
 *   并今加所求時數，為冬夏二至後時實。」
 * 二至交节时刻由 astro.solarTermsUT（定气）现代天文推算；原书气法历算条文有阙损（待考），
 * 本实现只采用不依赖该常数的行为规则。
 */
export function shiJiOf(year, month, day, hour, opts = {}) {
  const y = Number(year), mo = Number(month), da = Number(day), hh = Number(hour);
  if (![y, mo, da, hh].every(Number.isFinite)) return { known:false, note:'需有效年月日与时辰（小时）。' };
  const tz = Number.isFinite(Number(opts.tz)) ? Number(opts.tz) : CHINA_TZ;
  const queryJD = localMidnightJD(y, mo, da, tz) + hh / 24; // 查询时刻（UT JD）
  // 收集前两年至后一年的冬至(21)/夏至(9)，取最近已过者
  let best = null;
  for (const yy of [y - 1, y, y + 1]) {
    let terms;
    try { terms = solarTermsUT(yy); } catch (e) { continue; }
    for (const [idx, dun, label] of [[21, '阳遁', '冬至'], [9, '阴遁', '夏至']]) {
      const jd = terms[idx];
      if (!Number.isFinite(jd) || jd > queryJD) continue;
      if (!best || jd > best.jd) best = { jd, dun, label };
    }
  }
  if (!best) return { known:false, note:'天文推算不可用，无法定二至。' };
  const sol = dateFromJDWithTZ(best.jd, tz);      // 交节本地时刻
  const solShi = shiIdxOfHour(sol.h);             // 二至时数（交节所在时辰）
  const qShi = shiIdxOfHour(hh);                  // 所求时数
  const daysSince = jdn(y, mo, da) - jdn(sol.y, sol.m, sol.d); // 二至以来日差（0=交节日当天）
  // 时实 = (二至以来日数 − 1)×12 + 二至时数 + 所求时数；日差 d 满足 以来日数−1 = d
  const shiShi = daysSince * 12 + solShi + qShi;
  const L = shiJiLayout(shiShi);
  const side = best.dun === '阳遁' ? L.yang : L.yin;
  const remTxt = L.rem === 0 ? '宫段端点（余0，原文未明待考）' : `入宫第${L.rem}时辰`;
  const jsNote = best.dun === '阳遁'
    ? `起寅逆行（原文明言）`
    : `起申，行向原文未明，按阳遁同例逆行（待考）`;
  const steps = [
    { label:'二至交节', expr:'astro.solarTermsUT 定气', value:`${best.label} ${sol.y}-${sol.m}-${sol.d} ${String(sol.h).padStart(2,'0')}时（本地）` },
    { label:'二至以来', expr:'交节日至所求日差', value:`${daysSince} 日` },
    { label:'二至时数＋所求时数', expr:`${solShi}（${ZHI12[solShi]}）＋ ${qShi}（${ZHI12[qShi]}）`, value:`${best.label}后时实 = ${daysSince}×12 + ${solShi} + ${qShi} = ${L.shiShi}` },
    { label:'太乙周法二十四', expr:`${L.shiShi} ÷ 24`, value:`余${L.r24}` },
    { label:'三约之', expr:`${L.r24} ÷ 3`, value:`商${L.q}；余${L.rem}（${remTxt}）` },
    { label:`${best.dun}落位`, expr: best.dun === '阳遁' ? '起一宫顺行八宫、不游中五' : '起九宫逆行八宫、不游中五', value:`${side.gua}${side.gong}宫` },
    { label:'计神', expr:`时实去十二余${L.r12}`, value:`${side.jiShen}（${jsNote}）` }
  ];
  return {
    known:true, year:y, month:mo, day:da, hour:hh,
    dun:best.dun, label:best.label, daysSince, shiShi:L.shiShi, r24:L.r24, q:L.q, rem:L.rem,
    gong:side.gong, gua:side.gua, jiShen:side.jiShen, jiShenNote:jsNote,
    steps,
    summary:`${best.label}（${sol.y}-${sol.m}-${sol.d}）后第${daysSince}日${ZHI12[qShi]}时：时实${L.shiShi}，去24余${L.r24}，三约商${L.q}余${L.rem} ⇒ ${best.dun}太乙在${side.gua}${side.gong}宫、计神${side.jiShen}（三时一移）`,
    source:'《太乙金镜式经》四库本卷一「推冬夏二至以後太乙所在法」「推隂陽二遁時計計神法」（识典古籍 SK1615；与「推求陽遁太乙直使法」冬至起乾一宫、夏至起巽九宫、计神寅/申自例互证）；二至交节用现代天文定气',
    boundary:'原书「推求冬至」气法33193等历算条文有阙损待考，本实现只取不依赖该常数的行为规则；阴遁计神行向原文未明；术数文化层，不构成现实决策依据。'
  };
}

export const TaiyiSuiji = { suijiOf, shiJiOf, shiJiLayout, BASE_YEAR, BASE_JINIAN, GONG_GUA, SCALES_NOTE };
export default TaiyiSuiji;
