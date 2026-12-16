/**
 * qimen-jieqi.js — 节气交接精确时刻（天文推算，供奇门三法起局）
 *
 * 复用 astro.js 的 Meeus 太阳黄经解算：solarTermsUT(year) 得24节气 UT 儒略日（index 0立春…21冬至…23大寒）。
 * 「节」为偶数索引（立春0、惊蛰2、清明4、立夏6、芒种8、小暑10、立秋12、白露14、寒露16、立冬18、大雪20、小寒22），
 * 中气为奇数索引。奇门三元/置闰以「节」为界，故取目标日之前最近的「节」交接时刻。
 * 纯天文计算，非术数结论；民俗文化层不变量。
 */

import { solarTermsUT, jdUT, dateFromJDWithTZ } from './astro.js';

const TERM_NAMES = ['立春','雨水','惊蛰','春分','清明','谷雨','立夏','小满','芒种','夏至','小暑','大暑','立秋','处暑','白露','秋分','寒露','霜降','立冬','小雪','大雪','冬至','小寒','大寒'];
const CN_TZ = 8;

/**
 * 目标日期（北京时）所在「节」的精确交接时刻。
 * @returns { term, index, jdUT, localDate, daysSince, daysToNext, note }
 */
export function jieOfDate(year, month, day) {
  const y = Number(year), m = Number(month), d = Number(day);
  if (![y,m,d].every(Number.isFinite)) return { known:false, note:'日期无效' };
  const targetJD = jdUT(y, m, d, 12); // 当日正午 UT 作为比较点
  // 取当年与前一年全部节气的精确 JD（跨年边界）
  const terms = [];
  for (const yy of [y - 1, y, y + 1]) {
    const arr = solarTermsUT(yy);
    arr.forEach((jd, idx) => terms.push({ year: yy, idx, name: TERM_NAMES[idx], jd, isJie: idx % 2 === 0 }));
  }
  terms.sort((a, b) => a.jd - b.jd);
  // 找 <= targetJD 的最近「节」（偶数索引）
  const jieList = terms.filter((t) => t.isJie && t.jd <= targetJD);
  if (!jieList.length) return { known:false, note:'未找到节气交接' };
  const cur = jieList[jieList.length - 1];
  const next = terms.find((t) => t.isJie && t.jd > targetJD) || null;
  const loc = dateFromJDWithTZ(cur.jd, CN_TZ);
  const localStr = `${loc.y}-${String(loc.m).padStart(2,'0')}-${String(loc.d).padStart(2,'0')} ${String(loc.h).padStart(2,'0')}:${String(loc.min).padStart(2,'0')}`;
  return {
    known: true,
    term: cur.name, index: cur.idx, year: cur.year,
    jdUT: cur.jd,
    localDate: localStr,
    daysSince: targetJD - cur.jd,
    daysToNext: next ? next.jd - targetJD : null,
    nextTerm: next ? next.name : null,
    note: `${cur.name}（节）精确交接于 UT JD ${cur.jd.toFixed(5)}（北京时 ${localStr}），目标日距该节 ${(targetJD - cur.jd).toFixed(2)} 天。天文推算（Meeus），非术数结论。`
  };
}

export function boundaryNote() {
  return '节气交接时刻由 Meeus 太阳黄经算法精确推算（astro.solarTermsUT），供奇门三元与置闰判定使用；' +
    '此为天文计算，不含术数吉凶判断，流派起局差异见 qimen-methods.js。';
}

export const QimenJieqi = { jieOfDate, TERM_NAMES, boundaryNote };
export default QimenJieqi;
