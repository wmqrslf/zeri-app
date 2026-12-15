/**
 * sunrise.js — 日出日落方位与民用晨昏蒙影（纯函数 ESM）
 *
 * 【范围与边界】
 * 本模块只做天文几何计算与古籍口径对照，不作吉凶论断。纯 JS、零依赖（仅引用
 * 只读的 ephemeris.js 太阳视黄经），无 DOM。现代算法采用 Meeus《Astronomical
 * Algorithms》低精度近似：太阳赤纬、均时差、日出日落时角、日出方位角、民用蒙影。
 *
 * 【方法与精度】
 * - 太阳视黄经 λ：复用 ephemeris.sunLongitude（Meeus ch.25，~0.01°）。
 * - 黄赤交角 ε：Meeus 22.2/22.3 平黄赤交角 + 章动主项（真黄赤交角）。
 * - 赤纬：sin δ = sin ε · sin λ。
 * - 均时差：Meeus ch.28，E = L0 − 0.0057183 − α + Δψ·cos ε（度），×4 得分钟，
 *   现代年份误差通常 < 1 分钟。
 * - 日出日落时角：标准式 cos H0 = (sin h0 − sinφ·sinδ)/(cosφ·cosδ)。
 *   几何式 cos H0 = −tanφ·tanδ 是 h0=0（太阳中心恰在地平线）的特例；
 *   标准日出定义取 h0 = −0.833°（太阳上边缘切地平线，含大气折射与日半径）。
 * - 方位角：日出 A = acos(sinδ/cosφ)（自正北顺时针，0°北/90°东），日落 = 360°−A。
 * - 民用蒙影：h0 = −6°（太阳中心地平下 6°）同一套时角公式。
 *
 * 【口径说明】
 * 经度东经为正；东八区 tz=8。时间按民用时钟（当地时区）输出 HH:MM，
 * 未做 ΔT 精细修正（现代年份影响在分钟量级内）。古籍《协纪辨方书》卷十二按
 * 京师纬度（北纬39°55′），方位用十二地支/八卦方，仅作文化层对照，不作权威依据。
 */

import { sunLongitude, julianDay } from './ephemeris.js';

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;
const OBLIQ_BASE = 23 + 26 / 60 + 21.448 / 3600; // 23°26′21.448″（J2000 平黄赤交角）

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const norm360 = (x) => ((x % 360) + 360) % 360;
const round2 = (x) => Math.round(x * 100) / 100;

/** J2000 起算的儒略世纪数 */
function centuries(jd) {
  return (jd - 2451545.0) / 36525;
}

/** 平黄赤交角（度，Meeus 22.2） */
function meanObliquity(jd) {
  const T = centuries(jd);
  return OBLIQ_BASE - (46.8150 * T + 0.00059 * T * T - 0.001813 * T * T * T) / 3600;
}

/** 真黄赤交角（度，Meeus 22.3，含章动主项） */
function trueObliquity(jd) {
  const T = centuries(jd);
  const omega = (125.04 - 1934.136 * T) * D2R;
  return meanObliquity(jd) + 0.00256 * Math.cos(omega);
}

/* ==================== 导出函数 ==================== */

/** 太阳赤纬（度）：sin δ = sin ε · sin λ，λ 取 ephemeris 视黄经 */
export function solarDeclination(jd) {
  const lambda = sunLongitude(jd) * D2R;
  const eps = trueObliquity(jd) * D2R;
  return Math.asin(clamp(Math.sin(eps) * Math.sin(lambda), -1, 1)) * R2D;
}

/**
 * 均时差（分钟，Meeus ch.28）。
 * E(度) = L0 − 0.0057183 − α + Δψ·cos ε；分钟 = E × 4。
 * 正号表示真太阳时超前平太阳时（钟表需「加」）。
 */
export function equationOfTimeMinutes(jd) {
  const T = centuries(jd);
  const L0 = norm360(280.46646 + 36000.76983 * T + 0.0003032 * T * T); // 几何平黄经
  const lambdaRad = sunLongitude(jd) * D2R;                              // 视黄经
  const eps = trueObliquity(jd) * D2R;
  // 视赤经 α = atan2(cos ε · sin λ, cos λ)
  const alpha = norm360(Math.atan2(Math.cos(eps) * Math.sin(lambdaRad), Math.cos(lambdaRad)) * R2D);
  // 黄经章动主项 Δψ ≈ −17.20″·sinΩ（度）
  const omega = (125.04 - 1934.136 * T) * D2R;
  const dPsi = -0.004778 * Math.sin(omega);
  let E = L0 - 0.0057183 - alpha + dPsi * Math.cos(eps);
  E = ((E + 180) % 360 + 360) % 360 - 180; // 归到 [-180,180)
  return E * 4;
}

/** 十进制小时 → HH:MM（就近到分，跨日归一到当天 00:00–23:59） */
function fmtHM(hourDecimal) {
  let totalMin = Math.round(hourDecimal * 60);
  totalMin = ((totalMin % 1440) + 1440) % 1440;
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/**
 * 某日、某地、某地平高度 h0 下的日出/日落时角与民用时钟时刻。
 * cos H0 = (sin h0 − sinφ·sinδ) / (cosφ·cosδ)
 */
function horizonTimes(jd, latitude, longitude, tz, h0Deg) {
  const phi = latitude * D2R;
  const decDeg = solarDeclination(jd);
  const dec = decDeg * D2R;
  const h0 = h0Deg * D2R;
  const denom = Math.cos(phi) * Math.cos(dec);
  const cosH = (Math.sin(h0) - Math.sin(phi) * Math.sin(dec)) / denom;

  if (cosH > 1) return { polar: 'night', decDeg };
  if (cosH < -1) return { polar: 'day', decDeg };

  const H = Math.acos(clamp(cosH, -1, 1)) * R2D;
  const lonH = longitude / 15;                       // 经度时差（小时，东经为正）
  const eotH = equationOfTimeMinutes(jd) / 60;      // 均时差（小时）
  // 当地时钟 = 12:00 UT ± H0/15 − 经度时差 − EoT + 时区
  const rise = 12 - H / 15 - lonH - eotH + tz;
  const set = 12 + H / 15 - lonH - eotH + tz;
  return { polar: null, rise, set, H, decDeg };
}

/** 日出方位角（自正北顺时针度）：cos A = sin δ / cos φ（h=0 几何地平） */
function sunriseAzimuth(latitude, decDeg) {
  const cosA = Math.sin(decDeg * D2R) / Math.cos(latitude * D2R);
  return Math.acos(clamp(cosA, -1, 1)) * R2D;
}

/**
 * 日出日落（民用时钟）。
 * @param {number} y 公历年
 * @param {number} m 公历月
 * @param {number} d 公历日
 * @param {number} latitude 纬度（北纬为正）
 * @param {number} longitude 经度（东经为正）
 * @param {number} [tz=8] 时区偏移小时（东八区为 8）
 * @returns {{sunrise:string|null, sunset:string|null, sunriseAzimuth:number|null,
 *           sunsetAzimuth:number|null, dayLength:number|null, note:string}}
 */
export function sunriseSunset(y, m, d, latitude, longitude, tz = 8) {
  if (![y, m, d, latitude, longitude, tz].every(Number.isFinite)) {
    throw new TypeError('sunriseSunset: 年/月/日/纬度/经度/时区须为有限数字');
  }
  if (Math.abs(latitude) > 90) throw new RangeError('sunriseSunset: 纬度须在 [-90,90]');

  // 以「当地正午对应的 UT 儒略日」为初值；日出日落时刻再精算一次（赤纬/均时差随时变）
  const jd0 = julianDay(y, m, d, 12) - tz / 24;
  const H0 = -0.833; // 标准日出：太阳上边缘切地平线（中心 −0.833°，含折射与日半径）
  let first = horizonTimes(jd0, latitude, longitude, tz, H0);
  if (first.polar) {
    return {
      sunrise: null, sunset: null, sunriseAzimuth: null, sunsetAzimuth: null, dayLength: null,
      note: first.polar === 'day'
        ? '极昼：该日太阳全天不落到 −0.833° 以下，无日出日落；方位角无定义。'
        : '极夜：该日太阳全天不升到 −0.833° 以上，无日出日落；方位角无定义。'
    };
  }

  // 一次迭代：用初算出的 UT 时刻重算赤纬与均时差（提高至分钟级）
  const jdRise = julianDay(y, m, d, first.rise - tz);
  const jdSet = julianDay(y, m, d, first.set - tz);
  let riseEv = horizonTimes(jdRise, latitude, longitude, tz, H0);
  let setEv = horizonTimes(jdSet, latitude, longitude, tz, H0);
  if (riseEv.polar) riseEv = first;
  if (setEv.polar) setEv = first;

  let dayLen = setEv.set - riseEv.rise;
  if (dayLen < 0) dayLen += 24; // 跨零点保护

  const azRise = sunriseAzimuth(latitude, riseEv.decDeg);
  const azSet = norm360(360 - azRise);

  return {
    sunrise: fmtHM(riseEv.rise),
    sunset: fmtHM(setEv.set),
    sunriseAzimuth: round2(azRise),
    sunsetAzimuth: round2(azSet),
    dayLength: round2(dayLen),
    note: `日出/日落按太阳上边缘切地平线（中心 h0=−0.833°，含大气折射与日半径）；几何式 cos H0=−tanφ·tanδ 为中心恰在地平线的特例。方位角自正北顺时针计（0°北/90°东/180°南/270°西），日出≈东偏北 ${round2(90 - azRise)}°（负数为偏南）。结果为 Meeus 近似，未计地形、海拔与实时大气折射，不作权威历法依据。`
  };
}

/**
 * 民用晨昏蒙影（民用时钟）。民用蒙影：太阳中心在地平下 6°（h0=−6°）。
 * @returns {{dawn:string|null, dusk:string|null, civil:boolean, note:string}}
 *          civil=true 表示当地当日存在民用晨昏蒙影；极昼/极夜时为 false。
 */
export function twilight(y, m, d, lat, lon, tz = 8, horizon = -6) {
  if (![y, m, d, lat, lon, tz].every(Number.isFinite)) {
    throw new TypeError('twilight: 年/月/日/纬度/经度/时区须为有限数字');
  }
  if (Math.abs(lat) > 90) throw new RangeError('twilight: 纬度须在 [-90,90]');

  const jd0 = julianDay(y, m, d, 12) - tz / 24;
  const h = Number.isFinite(horizon) ? horizon : -6;
  const isAstro = h <= -18;
  const first = horizonTimes(jd0, lat, lon, tz, h);
  if (first.polar) {
    return {
      dawn: null, dusk: null, civil: false,
      note: first.polar === 'day'
        ? `极昼：太阳全日不降到 ${h}° 以下，无${isAstro ? '天文' : '民用'}晨昏蒙影。`
        : `极夜：太阳全日不升到 ${h}° 以上，无${isAstro ? '天文' : '民用'}晨昏蒙影。`
    };
  }
  const jdDawn = julianDay(y, m, d, first.rise - tz);
  const jdDusk = julianDay(y, m, d, first.set - tz);
  let dawnEv = horizonTimes(jdDawn, lat, lon, tz, h);
  let duskEv = horizonTimes(jdDusk, lat, lon, tz, h);
  if (dawnEv.polar) dawnEv = first;
  if (duskEv.polar) duskEv = first;

  return {
    dawn: fmtHM(dawnEv.rise),
    dusk: fmtHM(duskEv.set),
    civil: true,
    horizon: h,
    note: isAstro
      ? '天文蒙影按太阳中心位于地平下 18° 计算（《协纪辨方书》卷十二「朦影限」：太阳未出先、已入后距地平下一十八度皆有光）；实际可见时段受天气、地形影响，仅供民俗文化层参考。'
      : '民用蒙影按太阳中心位于地平下 6° 计算（晨始/昏终）；civil 表示当地当日存在民用蒙影（极昼/极夜为 false）。实际可见时段受天气、地形、大气透明度影响，仅供民俗文化层参考，不作权威历法依据。'
  };
}

/** 二十四节气名 → [太阳视黄经(度), 2024 年近似日期(月/日)]，日期用于免除数值反解发散 */
const TERMS = [
  ['立春', 315, 2, 4], ['雨水', 330, 2, 19], ['惊蛰', 345, 3, 5], ['春分', 0, 3, 20],
  ['清明', 15, 4, 4], ['谷雨', 30, 4, 19], ['立夏', 45, 5, 5], ['小满', 60, 5, 20],
  ['芒种', 75, 6, 5], ['夏至', 90, 6, 21], ['小暑', 105, 7, 6], ['大暑', 120, 7, 22],
  ['立秋', 135, 8, 7], ['处暑', 150, 8, 22], ['白露', 165, 9, 7], ['秋分', 180, 9, 22],
  ['寒露', 195, 10, 8], ['霜降', 210, 10, 23], ['立冬', 225, 11, 7], ['小雪', 240, 11, 22],
  ['大雪', 255, 12, 7], ['冬至', 270, 12, 21], ['小寒', 285, 1, 6], ['大寒', 300, 1, 20]
];
const CAPITAL_LAT = 39 + 55 / 60; // 京师北纬 39°55′

/** 《协纪辨方书》卷十二「日出入方位」全文（京师北纬39°55′）：二十四气逐气原文，
 *  据 data/classics-full.json 卷十二点校本逐条录入（非四节气摘要）。 */
const ANCIENT_TEXTS = {
  '冬至': '冬至日出辰方，正东偏南三十一度十八分；日入申方，正西偏南三十一度十八分。',
  '小寒': '小寒日出辰方，正东偏南三十度八分；日入申方，正西偏南三十度八分。',
  '大寒': '大寒日出辰方，正东偏南二十六度四十五分；日入申方，正西偏南二十六度四十五分。',
  '立春': '立春日出乙方，正东偏南二十一度三十三分；日入庚方，正西偏南二十一度三十三分。',
  '雨水': '雨水日出乙方，正东偏南十五度三分；日入庚方，正西偏南十五度三分。',
  '惊蛰': '惊蛰日出乙方，正东偏南七度四十四分；日入庚方，正西偏南七度四十四分。',
  '春分': '春分日出正东卯方，日入正西酉方。',
  '清明': '清明日出甲方，正东偏北七度四十四分；日入辛方，正西偏北七度四十四分。',
  '谷雨': '谷雨日出甲方，正东偏北十五度三分；日入辛方，正西偏北十五度三分。',
  '立夏': '立夏日出甲方，正东偏北二十一度三十三分；日入辛方，正西偏北二十一度三十三分。',
  '小满': '小满日出寅方，正东偏北二十六度四十五分；日入戌方，正西偏北二十六度四十五分。',
  '芒种': '芒种日出寅方，正东偏北三十度八分；日入戌方，正西偏北三十度八分。',
  '夏至': '夏至日出寅方，正东偏北三十一度十八分；日入戌方，正西偏北三十一度十八分。',
  '小暑': '小暑日出寅方，正东偏北三十度八分；日入戌方，正西偏北三十度八分。',
  '大暑': '大暑日出寅方，正东偏北二十六度四十五分；日入戌方，正西偏北二十六度四十五分。',
  '立秋': '立秋日出甲方，正东偏北二十一度三十三分；日入辛方，正西偏北二十一度三十三分。',
  '处暑': '处暑日出甲方，正东偏北十五度三分；日入辛方，正西偏北十五度三分。',
  '白露': '白露日出甲方，正东偏北七度四十四分；日入辛方，正西偏北七度四十四分。',
  '秋分': '秋分日出正东卯方，日入正西酉方。',
  '寒露': '寒露日出乙方，正东偏南七度四十四分；日入庚方，正西偏南七度四十四分。',
  '霜降': '霜降日出乙方，正东偏南十五度三分；日入庚方，正西偏南十五度三分。',
  '立冬': '立冬日出乙方，正东偏南二十一度三十三分；日入庚方，正西偏南二十一度三十三分。',
  '小雪': '小雪日出辰方，正东偏南二十六度四十五分；日入申方，正西偏南二十六度四十五分。',
  '大雪': '大雪日出辰方，正东偏南三十度八分；日入申方，正西偏南三十度八分。'
};
// 卷十二「朦影限」：太阳距地平下18°；逐气京师朦影刻分（古刻，1刻=14.4分）
const ANCIENT_TWILIGHT = { '冬至':[6,12],'小寒':[6,12],'大雪':[6,12],'大寒':[6,10],'小雪':[6,10],'立春':[6,7],'立冬':[6,7],'雨水':[6,5],'霜降':[6,5],'惊蛰':[6,4],'寒露':[6,4],'春分':[6,5],'秋分':[6,5],'清明':[6,8],'白露':[6,8],'谷雨':[6,13],'处暑':[6,13],'立夏':[7,5],'立秋':[7,5],'小满':[7,13],'大暑':[7,13],'芒种':[8,5],'小暑':[8,5],'夏至':[8,9] };

/** 由节气近似日期（2024）在 ±8 天内二分搜索太阳黄经达目标值的 UT 儒略日 */
function jdOfTerm(termTuple) {
  const [, targetLon, month, day] = termTuple;
  const jdMid = julianDay(2024, month, day, 12);
  let lo = jdMid - 8, hi = jdMid + 8; // 太阳每日约行 1°，±8° 覆盖全部节气
  // 角差（带符号，[-180,180)）：目标 − 当前
  const diff = (jd) => ((targetLon - sunLongitude(jd) + 540) % 360) - 180;
  // 保持 lo 处 diff ≤ 0（太阳未到目标）、hi 处 diff ≥ 0（已过目标）
  if (diff(lo) > 0) return jdMid; // 理论上不会发生，安全兜底
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (diff(mid) < 0) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * 古籍对照：输入节气名或儒略日，返回《协纪辨方书》卷十二所载京师日出方位原文
 * 与现代算法在京师纬度（39°55′）算得的日出方位角。
 * @param {string|number} input 节气名（如「夏至」）或 UT 儒略日
 * @returns {{term:string, ancientText:string, modernAzimuth:number, note:string}}
 */
export function ancientCompare(input) {
  let term, jd;
  if (typeof input === 'number' && Number.isFinite(input)) {
    jd = input;
    const lon = sunLongitude(jd);
    let best = TERMS[0], bestDiff = 1e9;
    for (const t of TERMS) {
      const diff = Math.abs(((lon - t[1] + 540) % 360) - 180);
      if (diff < bestDiff) { bestDiff = diff; best = t; }
    }
    term = best[0];
  } else if (typeof input === 'string') {
    const name = input.trim();
    const hit = TERMS.find(([n]) => n === name);
    if (!hit) throw new TypeError(`ancientCompare: 未知节气「${name}」，可用 ${TERMS.map((t) => t[0]).join('、')} 或儒略日`);
    term = hit[0];
    jd = jdOfTerm(hit);
  } else {
    throw new TypeError('ancientCompare: 参数须为节气名字符串或 UT 儒略日');
  }

  const dec = solarDeclination(jd);
  const modernAzimuth = round2(sunriseAzimuth(CAPITAL_LAT, dec));
  const ancientText = ANCIENT_TEXTS[term]
    ? `${ANCIENT_TEXTS[term]}（据《协纪辨方书》卷十二·公规，京师纬度）`
    : '《协纪辨方书》卷十二摘录未载此气日出方位原文；古法以十二地支分八方，仅有「卯正东、酉正西、寅方、辰方」等概称。';

  return {
    term,
    ancientText,
    modernAzimuth,
    note: `现代按京师北纬 39°55′、当日太阳赤纬 ${round2(dec)}° 算日出方位 ${modernAzimuth}°（自正北顺时针，即东偏北 ${round2(90 - modernAzimuth)}°）；古籍以地支方位表述，口径不同只作对照。民俗文化层参考，非权威历法依据。`
  };
}

/** 边界说明：现代算法 vs 古籍京师纬度、方位角口径、蒙影受影响、民俗参考 */
export function boundaryNote() {
  return '本模块用现代天文算法（Meeus 近似）算任意地点/日期的日出日落方位与民用蒙影；古籍《协纪辨方书》卷十二按京师纬度（北纬39°55′），方位用十二地支/八卦方，古今口径不同，仅作文化对照。方位角一律自正北顺时针计（0°北、90°东、180°南、270°西）。民用晨昏蒙影按太阳中心地平下6°算，实际可见时段受天气、地形、大气透明度影响。以上均属民俗文化层参考，不作权威历法依据，不作实际决策依据。';
}

/** 统一导出对象 */
export const Sunrise = {
  solarDeclination,
  equationOfTimeMinutes,
  sunriseSunset,
  twilight,
  ancientCompare,
  boundaryNote
};

export default Sunrise;
