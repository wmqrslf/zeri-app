/**
 * lunar-convert.js — 农历 → 公历换算引擎（反向查表法）
 *
 * 不另建历法表：直接复用 calendar.js 的 lunarFromDate（无中气置闰、UTC+8），
 * 在公历日期区间内逐日比对农历字段，找到第一个匹配的公历日。
 *
 * 所有导出均为纯函数/常量，无 DOM、无 fetch、无副作用；1900–2100 范围内可用。
 */

import { lunarFromDate as coreLunarFromDate } from './calendar.js';
import { jdn, dateFromJdn, CHINA_TZ } from './astro.js';

const BOUNDARY_NOTE = '农历换算据历法推算，置闰以无中气为准，与官方农历在个别年份可能有差异，重要用途请核对官方历书';

/** lunarFromDate 的字符/字段容错：按源码实际字段 {year, month, day, isLeap} 比对 */
function lunarFields(l) {
  if (!l || typeof l !== 'object') return null;
  const year = l.year != null ? l.year : l.lunarYear;
  const month = l.month != null ? l.month : l.lunarMonth;
  const day = l.day != null ? l.day : l.lunarDay;
  const isLeap = l.isLeap != null ? l.isLeap : l.leap;
  if ([year, month, day].some((v) => v == null || !Number.isFinite(Number(v)))) return null;
  return {
    year: Number(year),
    month: Number(month),
    day: Number(day),
    isLeap: Boolean(isLeap)
  };
}

function matches(l, year, month, day, isLeap) {
  const f = lunarFields(l);
  return !!f && f.year === year && f.month === month && f.day === day && f.isLeap === isLeap;
}

function failResult(year, month, day, isLeap, note) {
  return {
    y: null, m: null, d: null, iso: null,
    lunar: { year, month, day, isLeap: Boolean(isLeap) },
    found: false,
    note
  };
}

/**
 * 农历年月日 → 公历日期。
 * @param {number} year  农历年（数字年，如 1990）
 * @param {number} month 农历月 1–12
 * @param {number} day   农历日 1–30
 * @param {boolean} isLeap 是否闰月
 * @param {object} options {tz?, lunarFromDate?, startYear?, endYear?, maxDays?}
 * @returns {{y:number|null,m:number|null,d:number|null,iso:string|null,
 *            lunar:{year:number,month:number,day:number,isLeap:boolean},
 *            found:boolean,note:string}}
 */
export function lunarToSolar(year, month, day, isLeap = false, options = {}) {
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  const leap = Boolean(isLeap);

  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d) ||
      m < 1 || m > 12 || d < 1 || d > 30) {
    return failResult(y, m, d, leap, '输入不合法：农历年须为整数，月 1–12，日 1–30');
  }

  const lunarFromDate = typeof options.lunarFromDate === 'function' ? options.lunarFromDate : coreLunarFromDate;
  // 公历 [year-01-01, (year+2)-12-31]；农历年与公历年最多差约 1 个月，留两年窗口保险。
  const fromYear = options.startYear != null ? Number(options.startYear) : y - 1;
  const toYear = options.endYear != null ? Number(options.endYear) : y + 2;
  const tz = options.tz != null ? Number(options.tz) : CHINA_TZ;
  const maxDays = options.maxDays != null ? Number(options.maxDays) : (jdn(toYear, 12, 31) - jdn(fromYear, 1, 1) + 1);

  const startJdn = jdn(fromYear, 1, 1);
  for (let offset = 0; offset < maxDays; offset++) {
    const { y: sy, m: sm, d: sd } = dateFromJdn(startJdn + offset);
    const l = lunarFromDate(sy, sm, sd, tz);
    if (matches(l, y, m, d, leap)) {
      return {
        y: sy, m: sm, d: sd,
        iso: `${sy}-${String(sm).padStart(2, '0')}-${String(sd).padStart(2, '0')}`,
        lunar: { year: y, month: m, day: d, isLeap: leap },
        found: true,
        note: BOUNDARY_NOTE
      };
    }
  }
  return failResult(y, m, d, leap, '未找到对应公历日期（该农历日期可能不存在，或超出引擎历法范围）');
}

/**
 * 列出某农历年的月份选项（供 UI 下拉）：12 个正常月 + 如该年有闰月则插入「闰X月」。
 * 闰月探测：对每月检查 isLeap=true 是否有合法日（以 lunarToSolar 反查）。
 */
export function lunarMonthOptions(year, options = {}) {
  const y = Number(year);
  if (!Number.isInteger(y)) return [];
  const list = [];
  for (let m = 1; m <= 12; m++) {
    list.push({ value: String(m), label: m === 1 ? '正月' : cnMonth(m), leap: false });
    // 探测该月是否有闰：任取一日（如十五）能反查成功即认为有闰。
    if (lunarToSolar(y, m, 15, true, options).found) {
      list.push({ value: `${m}-1`, label: `闰${cnMonth(m)}`, leap: true });
    }
  }
  return list;
}

function cnMonth(m) {
  const CN = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  if (m <= 10) return CN[m] + '月';
  if (m === 11) return '十一月';
  if (m === 12) return '十二月';
  return m + '月';
}

/** 农历日选项：初一…三十（value 为数字 1–30）。 */
export function lunarDayOptions() {
  const CN = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  const cnDay = (n) => {
    if (n === 1) return '初一';
    if (n <= 10) return '初' + CN[n];
    if (n < 20) return '十' + CN[n - 10];
    if (n === 20) return '二十';
    if (n < 30) return '二十' + CN[n - 20];
    return '三十';
  };
  return Array.from({ length: 30 }, (_, i) => ({ value: i + 1, label: cnDay(i + 1) }));
}

export function boundaryNote() {
  return BOUNDARY_NOTE;
}

export const LunarConvert = { lunarToSolar, lunarMonthOptions, lunarDayOptions, boundaryNote };
export default LunarConvert;
