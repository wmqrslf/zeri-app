/**
 * yanjian.js — 二十种厌建硬凶日引擎（纯函数 ESM）
 *
 * 据《协纪辨方书》卷四·义例二：行狠、了戾、孤辰、单阴、纯阴、孤阳、纯阳、
 * 岁薄、逐阵、阴阳交破、阴阳击冲、阳破阴冲、阴道冲阳、阴位、三阴、阳错、
 * 阴错、阴阳俱错、绝阴、绝阳，共二十种厌建硬凶日。
 * 原文明言「虽遇天德月德玉堂生气黄道吉星值日亦不可用……百事不宜」，
 * 是比寻常大煞更硬的禁忌层：命中任一即一票否决（veto），吉星不能解。
 *
 * 阳错/阴错 2026-12 按卷四起例推全十月（五月十一月二建会子午、无阴阳错，
 * 另立阴阳俱错丙午/壬子），与原文逐月列表 12 月吻合（见 yancuo.js）；
 * 阴道冲阳/阴位/三阴原文月宿条件明确（月宿在卯酉/辰戌/酉卯方），
 * 本引擎按干支串判定、不推算月宿（黄经换二十八宿涉流派，超出本模块范围）。
 *
 * 出自堪舆家厌建体系，各书有异、原文待考，属民俗文化层，不作现实决策依据。
 */

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';

// 六十甲子锚点：2000-01-07 为甲子日（与 astro.jdn / calendar 口径一致）
// 本模块自带 jdn 实现以免除运行期依赖，便于 node --check / 独立加载。
function jdn(y, m, d) {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}
const ANCHOR = jdn(2000, 1, 7);

let DEFAULT_DATA = null;

/** 注入数据表（data/yanjian-tables.json 解析结果） */
export function loadData(data) {
  if (!data || typeof data !== 'object') throw new TypeError('loadData: 需传入数据表对象');
  DEFAULT_DATA = data;
  return DEFAULT_DATA;
}

function useData(data) {
  const t = data || DEFAULT_DATA;
  if (!t || typeof t !== 'object') throw new Error('尚未注入厌建数据表，请先调用 loadData');
  if (!t.days || typeof t.days !== 'object') throw new Error('数据表缺少 days 对象');
  return t;
}

/** 公历日期 → 干支日字符串（JDN 偏移，2000-01-07 甲子锚点） */
export function dayGanZhi(y, m, d) {
  const delta = jdn(Number(y), Number(m), Number(d)) - ANCHOR;
  const gi = ((delta % 10) + 10) % 10;
  const zi = ((delta % 12) + 12) % 12;
  return GAN[gi] + ZHI[zi];
}

/** 命中哪些硬凶日：返回 [{name,list,note,source}] */
export function check(ganzhiStr, data) {
  const t = useData(data);
  if (typeof ganzhiStr !== 'string' || !ganzhiStr) return [];
  const out = [];
  for (const [name, entry] of Object.entries(t.days)) {
    if (!entry || typeof entry !== 'object' || !Array.isArray(entry.list)) continue;
    if (!entry.list.includes(ganzhiStr)) continue;
    out.push({ name, list: entry.list, note: entry.note, source: entry.source });
  }
  return out;
}

/** 命中任一硬凶日即 veto（一票否决，吉星不解） */
export function isVeto(ganzhiStr, data) {
  return check(ganzhiStr, data).length > 0;
}

/** 综合评估某公历日 */
export function evaluate(y, m, d, data) {
  const t = useData(data);
  const ganzhi = dayGanZhi(y, m, d);
  const hits = check(ganzhi, t);
  const veto = hits.length > 0;
  const names = hits.map((h) => h.name);
  const summary = veto
    ? `${ganzhi}日犯厌建硬凶日「${names.join('、')}」，虽遇天德月德亦不可用（原文：虽遇天德月德玉堂生气黄道吉星值日亦不可用，百事不宜），一票否决。`
    : `${ganzhi}日未犯二十种厌建硬凶日，此层无 veto。`;
  return {
    date: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    ganzhi,
    hits,
    veto,
    verdict: veto ? '凶' : '中性',
    summary,
    note: t._note || boundaryNote()
  };
}

/** 流派边界说明 */
export function boundaryNote() {
  return '二十种厌建硬凶日出自《协纪辨方书》卷四·义例二堪舆家厌建体系，原文谓虽遇天德月德玉堂生气黄道吉星值日亦不可用、百事不宜，属比大煞更硬的一票否决层；阳错/阴错按起例（阳建寅顺行、阴建戌逆行、各配所近之干）推全十月，五月十一月二建会子午故无、另立阴阳俱错丙午/壬子，与原文逐月列表吻合；阴道冲阳/阴位/三阴之原文月宿条件明确（分别月宿在卯酉、辰戌、酉卯方），本引擎只按干支列示、不推算月宿（黄经换二十八宿涉流派，超出本模块范围），不据此断言已验。各书有异、原文待考，属民俗文化层，不作现实决策依据。';
}

export const Yanjian = { loadData, dayGanZhi, check, isVeto, evaluate, boundaryNote };
export default Yanjian;
