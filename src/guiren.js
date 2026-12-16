/**
 * guiren.js — 协纪卷七·精确贵人吉时体系（纯函数 ESM）
 *
 * 据《钦定协纪辨方书》卷七「义例五」起例：天乙贵人（阳贵/阴贵）、
 * 天官贵人、福星贵人、喜神方、截路空亡。数据时 data/guiren-tables.json
 * 注入（loadData），白话时辰用 plain-terms.hour() 转译。
 *
 * 【边界】天乙贵人阳贵阴贵有蠡海集顺取、曹震圭逆取、考原订正三说，
 * 本模块采用卷七考原订正「阳贵起未顺行、阴贵起丑逆行，辰戌魁罡不临」，
 * 遇歌诀冲突以考原表为准并逐项标注版本差异。原文待考，属民俗文化层，
 * 不构成现实决策依据。口径校正由 lead 另行处理，本模块不改动任何现有文件。
 */

import { jdn } from './astro.js';
import { hour as plainHour, direction as plainDirection } from './plain-terms.js';

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';

// 六十甲子锚点：2000-01-07 为甲子日
const ANCHOR_JDN = jdn(2000, 1, 7);

let DEFAULT_DATA = null;

const mod = (n, m) => ((n % m) + m) % m;

/** 注入数据表（fetch 后的 guiren-tables.json 解析对象） */
export function loadData(data) {
  if (!data || typeof data !== 'object') throw new TypeError('loadData: 需传入 guiren-tables.json 解析后的对象');
  DEFAULT_DATA = data;
  return DEFAULT_DATA;
}

function useData(data) {
  const d = data || DEFAULT_DATA;
  if (!d || typeof d !== 'object') throw new Error('尚未加载贵人数据表，请先调用 loadData(data) 或显式传入 data');
  return d;
}

/** 把「甲」或日干序号 0-9 统一成干字 */
function ganChar(gan) {
  if (typeof gan === 'number') return GAN[mod(gan, 10)];
  const s = String(gan || '').trim();
  const i = GAN.indexOf(s.charAt(0));
  if (i >= 0) return GAN[i];
  throw new TypeError(`无法解析日干：${gan}`);
}

/** 公历日期 → 日干序号（十干 0..9） */
export function dayGanIndex(y, m, d) {
  return mod(jdn(y, m, d) - ANCHOR_JDN, 10);
}

/** 公历日期 → 日支序号（十二支 0..11） */
function dayZhiIndex(y, m, d) {
  return mod(jdn(y, m, d) - ANCHOR_JDN, 12);
}

/** 把表中的地支串（如 "丑未"、"巳申酉"）逐字拆成地支数组 */
function zhiList(zhiStr) {
  const s = String(zhiStr || '');
  return Array.from(s).filter((ch) => ZHI.includes(ch));
}

/** 由地支串生成白话时辰短语（多个用「、」并列） */
function modernHours(zhiStr) {
  const list = zhiList(zhiStr);
  if (!list.length) return '';
  return list.map((z) => plainHour(z + '时').modern).join('、');
}

/**
 * 统一结构组装：{zhi, name, modern, note, source}
 * name 为吉神名，modern 用 plain-terms.hour() 转白话时辰；喜神方另用 direction()。
 */
function shape(cell, name, data, kind) {
  const zhi = cell.zhi || '';
  let modern;
  if (kind === 'direction') {
    const gua = cell.gua || '';
    const dir = plainDirection(gua + '方');
    modern = `${dir.modern}（${gua}方·${zhi}）`;
  } else {
    modern = modernHours(zhi);
  }
  return {
    zhi,
    name,
    modern,
    note: cell.note || (data._note || ''),
    source: cell.source || data._source || '《协纪辨方书》卷七·义例五（民俗文化层，原文待考）'
  };
}

/**
 * 天乙贵人：阳贵（昼用）/阴贵（夜用）。
 * @param dayGan 日干（'甲'…'癸' 或 0-9）
 * @param useYang true=阳贵（昼用），false=阴贵（夜用）
 * @returns {zhi, name, modern, note, source}
 */
export function tianyiOf(dayGan, useYang = true, data) {
  const d = useData(data);
  const gan = ganChar(dayGan);
  const table = d.tianyi || {};
  const branch = useYang ? (table.yang || {}) : (table.yin || {});
  const cell = branch[gan] || {};
  const name = `天乙${useYang ? '阳贵（昼贵）' : '阴贵（夜贵）'}`;
  const result = shape(cell, name, table, 'hour');
  // 卷七两说差异随每条带上，保证「版本差异」可见
  const diff = table._versionDiff || '';
  result.note = [cell.note || '', diff && '卷七考原订正为准；' + diff].filter(Boolean).join(' ');
  return result;
}

/** 天官贵人（日干→地支） */
export function tianguanOf(dayGan, data) {
  const d = useData(data);
  const table = d.tianguan || {};
  return shape(table[ganChar(dayGan)] || {}, '天官贵人', table, 'hour');
}

/** 福星贵人（日干→时支） */
export function fuxingOf(dayGan, data) {
  const d = useData(data);
  const table = d.fuxing || {};
  return shape(table[ganChar(dayGan)] || {}, '福星贵人', table, 'hour');
}

/** 喜神方（日干→方位，白话由 plain-terms.direction() 转） */
export function xishenOf(dayGan, data) {
  const d = useData(data);
  const table = d.xishen || {};
  return shape(table[ganChar(dayGan)] || {}, '喜神方', table, 'direction');
}

/** 截路空亡（日干→时支，遇壬癸水） */
export function jieluKongOf(dayGan, data) {
  const d = useData(data);
  const table = d.jielu || {};
  return shape(table[ganChar(dayGan)] || {}, '截路空亡', table, 'hour');
}

/**
 * 综合评估一日贵人吉时体系。
 * @param y 公历年
 * @param m 公历月
 * @param d 公历日
 * @returns {date,ganzhi,guiren:{tianyiYang,tianyiYin,tianguan,fuxing,xishen,jielu},summary,note}
 */
export function evaluateDay(y, m, d, data) {
  const ds = useData(data);
  const gi = dayGanIndex(y, m, d);
  const zi = dayZhiIndex(y, m, d);
  const gan = GAN[gi];
  const zhi = ZHI[zi];

  const tianyiYang = tianyiOf(gan, true, ds);
  const tianyiYin = tianyiOf(gan, false, ds);
  const tianguan = tianguanOf(gan, ds);
  const fuxing = fuxingOf(gan, ds);
  const xishen = xishenOf(gan, ds);
  const jielu = jieluKongOf(gan, ds);

  const guiren = { tianyiYang, tianyiYin, tianguan, fuxing, xishen, jielu };
  const date = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const summary = `${date}（${gan}${zhi}日）：天乙阳贵${tianyiYang.zhi}时、阴贵${tianyiYin.zhi}时；天官${tianguan.zhi}、福星${fuxing.zhi}时、喜神${xishen.zhi}方、截路空亡${jielu.zhi}时（民俗文化层，原文待考）。`;

  return {
    date,
    ganzhi: gan + zhi,
    guiren,
    summary,
    note: ds._note || boundaryNote()
  };
}

/** 诚实标注本模块的考据边界（尤其天乙贵人两说） */
export function boundaryNote() {
  return '本模块据《协纪辨方书》卷七·义例五起例，天乙贵人阳贵阴贵有蠡海集顺取、曹震圭逆取、考原订正三说：本模块采用卷七考原订正「阳贵起未顺行、阴贵起丑逆行，辰戌魁罡贵人不临」，遇歌诀冲突以考原表为准。《三命通会》卷三·论天乙贵人亦载「辰戌魁罡之地，贵人不临，寄火贵于酉亥、水贵于卯巳」及寅申分阴阳、冬至后阳贵夏至后阴贵诸说，与本模块口径相合，异说并列。天官/福星/喜神/截路空亡亦多异文，属民俗文化层，不构成现实决策依据。';
}

export const Guiren = {
  loadData,
  dayGanIndex,
  tianyiOf,
  tianguanOf,
  fuxingOf,
  xishenOf,
  jieluKongOf,
  evaluateDay,
  boundaryNote
};

export default Guiren;
