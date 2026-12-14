/**
 * ephemeris.js — 七政四余真实天文推步（低精度近似引擎）
 *
 * 【范围与边界】
 * 本模块只做「黄经计算」，不做吉凶论断。纯 JS、零依赖、无 DOM；
 * 不 import astro.js / qizheng.js 等现有模块，避免耦合与副作用。
 *
 * 【方法与精度】
 * - 太阳：Meeus《Astronomical Algorithms》ch.25 低精度视黄经公式（~0.01°）。
 * - 月亮：Meeus ch.47 截断级数（D/M/M'/F 的 60 项主项 + 金星/木摄动主项），
 *   独立项量级 <0.003°，截断尾部总量 <0.02°，满足 0.1° 目标。
 * - 五大行星：Meeus ch.32/33 低精度轨道要素（J2000 线性外推）+ Kepler 方程迭代
 *   + Ω/I/ω 三次旋转得日心黄道坐标，再减去地球日心矢量得地心黄经；
 *   适用年段约 1800–2050，黄经误差通常 0.01°–0.1°（水星/金星略差）。
 * - 罗睺/计都：月亮升交点/降交点（Meeus 平交点公式）。
 * - 月孛：月亮远地点黄经（Meeus 平近地点 +180°；近地点 = 此值 −180°）。
 * - 紫气：虚构点，按「28 年一周天、J2000 为 0°」线性简化，流派差异极大。
 *
 * 【口径说明】
 * 对外入参 jd 为由 julianDay() 得到的世界时儒略日；本模块在 0.1° 目标下
 * 直接以 UT≈TT 使用（忽略 ΔT，现代年份引入 <0.003° 误差）。
 * 所有角度输出均为黄经（度，0–360，顺行），坐标系为当日平春分点。
 * 本推步不作权威星历依据；七政四余吉凶论断属民俗文化层，各书有异。
 */

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

/** 归一到 [0,360) */
function norm360(x) {
  const r = x % 360;
  return r < 0 ? r + 360 : r;
}

/** 归一到 [-π,π)（弧度） */
function normPi(x) {
  const r = ((x + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  return r;
}

/** 四位小数（便于展示，且保持罗睺/计都的严格互补关系） */
function round4(x) {
  return Math.round(x * 1e4) / 1e4;
}

/** 公历(UT)时刻 → 儒略日（JDN − 0.5 + h/24，自行实现，不依赖 astro.js） */
export function julianDay(y, m, d, hUT = 0) {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  const jdn = d + Math.floor((153 * mm + 2) / 5) + 365 * yy
    + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  return jdn - 0.5 + hUT / 24;
}

/* ==================== 太阳（Meeus ch.25） ==================== */

/** JD → 太阳视黄经（度，0–360） */
export function sunLongitude(jd) {
  const T = (jd - 2451545.0) / 36525;
  const L0 = norm360(280.46646 + 36000.76983 * T + 0.0003032 * T * T);
  const M = norm360(357.52911 + 35999.05029 * T - 0.0001537 * T * T) * D2R;
  const e = 0.016708634 - 0.000042037 * T - 0.0000001267 * T * T;
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M)
    + (0.019993 - 0.000101 * T) * Math.sin(2 * M)
    + 0.000289 * Math.sin(3 * M);
  const omega = (125.04 - 1934.136 * T) * D2R;
  return norm360(L0 + C - 0.00569 - 0.00478 * Math.sin(omega));
}

/* ==================== 月亮（Meeus ch.47 截断级数） ==================== */

/** 月亮黄经周期项 [D, M, M', F, 系数(1e-6°)]，取 Meeus Table 47.A 的主要 60 项 */
const MOON_LON_TERMS = [
  [0, 0, 1, 0, 6288774], [2, 0, -1, 0, 1274027], [2, 0, 0, 0, 658314],
  [0, 0, 2, 0, 213618], [0, 1, 0, 0, -185116], [0, 0, 0, 2, -114332],
  [2, 0, -2, 0, 58793], [2, -1, -1, 0, 57066], [2, 0, 1, 0, 53322],
  [2, -1, 0, 0, 45758], [0, 1, -1, 0, -40923], [1, 0, 0, 0, -34720],
  [0, 1, 1, 0, -30383], [2, 0, 0, -2, 15327], [0, 0, 1, 2, -12528],
  [0, 0, 1, -2, 10980], [4, 0, -1, 0, 10675], [0, 0, 3, 0, 10034],
  [4, 0, -2, 0, 8548], [2, 1, -1, 0, -7888], [2, 1, 0, 0, -6766],
  [1, 0, -1, 0, -5163], [1, 1, 0, 0, 4987], [2, -1, 1, 0, 4036],
  [2, 0, 2, 0, 3994], [4, 0, 0, 0, 3861], [2, 0, -3, 0, 3665],
  [0, 1, -2, 0, -2689], [2, 0, -1, 2, -2602], [2, -1, -2, 0, 2390],
  [1, 0, 1, 0, -2348], [2, -2, 0, 0, 2236], [0, 1, 2, 0, -2120],
  [0, 2, 0, 0, -2069], [2, -2, -1, 0, 2048], [2, 0, 1, -2, -1773],
  [2, 0, 0, 2, -1595], [4, -1, -1, 0, 1215], [0, 0, 2, 2, -1110],
  [3, 0, -1, 0, -892], [2, 1, 1, 0, -810], [4, -1, -2, 0, 759],
  [0, 2, -1, 0, -713], [2, 2, -1, 0, -700], [2, 1, -2, 0, 691],
  [2, -1, 0, -2, 596], [4, 0, 1, 0, 549], [0, 0, 4, 0, 537],
  [4, -1, 0, 0, 520], [1, 0, -2, 0, -487], [2, 1, 0, -2, -399],
  [0, 0, 2, -2, -381], [1, 1, -1, 0, 351], [3, 0, -2, 0, -340],
  [4, 0, -3, 0, 330], [2, -1, 2, 0, 327], [0, 2, 1, 0, -323],
  [1, 1, 1, 0, 299], [2, 0, 3, 0, 294]
];

/** JD → 月亮黄经（度，0–360；Meeus ch.47，截断级数） */
export function moonLongitude(jd) {
  const T = (jd - 2451545.0) / 36525;
  const T2 = T * T, T3 = T2 * T, T4 = T3 * T;
  // 平黄经与四个 Delaunay  arguments（Meeus 47.2–47.6）
  const Lp = 218.3164477 + 481267.88123421 * T - 0.0015786 * T2 + T3 / 538841 - T4 / 65194000;
  const D  = 297.8501921 + 445267.1114034 * T - 0.0018819 * T2 + T3 / 545868 - T4 / 113065000;
  const M  = 357.5291092 + 35999.0502909 * T - 0.0001536 * T2 + T3 / 24490000;
  const Mp = 134.9633964 + 477198.8675055 * T + 0.0087414 * T2 + T3 / 69699 - T4 / 14712000;
  const F  = 93.2720950 + 483202.0175233 * T - 0.0036539 * T2 - T3 / 3526000 + T4 / 863310000;

  const Dr = D * D2R, Mr = M * D2R, Mpr = Mp * D2R, Fr = F * D2R;
  const E = 1 - 0.002516 * T - 0.0000074 * T2; // 太阳偏心率摄动因子

  let sum = 0; // 单位：1e-6 度
  for (const [d, m, mp, f, coef] of MOON_LON_TERMS) {
    let c = coef;
    if (m === 1 || m === -1) c *= E;
    else if (m === 2 || m === -2) c *= E * E;
    sum += c * Math.sin(d * Dr + m * Mr + mp * Mpr + f * Fr);
  }
  // 金星、木星摄动主项（Meeus ch.47 附加项）
  sum += 3958 * Math.sin((119.75 + 131.849 * T) * D2R)
       + 1962 * Math.sin((53.8 + 472.56 * T) * D2R);

  return norm360(Lp + sum / 1e6);
}

/** JD → 罗睺黄经（月亮升交点，度，0–360；Meeus 平升交点公式） */
export function lunarNode(jd) {
  const T = (jd - 2451545.0) / 36525;
  const T2 = T * T, T3 = T2 * T, T4 = T3 * T;
  const omega = 125.0445479 - 1934.1362891 * T + 0.0020754 * T2
    + T3 / 467441 - T4 / 60616000;
  return norm360(omega);
}

/** JD → 月孛黄经（月亮远地点，度，0–360；近地点 = 此值 −180°） */
export function lunarApg(jd) {
  const T = (jd - 2451545.0) / 36525;
  const T2 = T * T, T3 = T2 * T, T4 = T3 * T;
  // Meeus：月亮平近地点黄经（ϖ = Ω + ω）
  const perigee = 83.3532465 + 4069.0137287 * T - 0.0103200 * T2
    - T3 / 80053 + T4 / 18999000;
  return norm360(perigee + 180); // 传统「月孛」对应远地点
}

/** JD → 紫气黄经（度，0–360；虚构点，28 年一周天简化规则，J2000 = 0°） */
export function ziQi(jd) {
  // 紫气（紫炁）非现代天文学实体；传统有 28 年一周天等说，各书起点与周期互异。
  // 此处取 J2000.0 为 0°、按 28 儒略年匀速顺行的简化口径，仅作文化层参考。
  const years = (jd - 2451545.0) / 365.2422;
  return norm360(years * (360 / 28));
}

/* ==================== 五大行星（Meeus ch.32/33 低精度要素） ==================== */

/**
 * J2000 轨道要素及每世纪线性变化（Meeus Table 32.A / JPL 近似位置表，1800–2050 适用）。
 * 单位：a=AU，I/L/peri/node=度。
 */
const PLANETS = {
  mercury: { a: 0.38709927, da: 0.00000037, e: 0.20563593, de: 0.00001906, I: 7.00497902, dI: -0.00594749, L: 252.25032350, dL: 149472.67411175, peri: 77.45779628, dPeri: 0.16047689, node: 48.33076593, dNode: -0.12534081 },
  venus:   { a: 0.72333566, da: 0.00000390, e: 0.00677672, de: -0.00004107, I: 3.39467605, dI: -0.00078890, L: 181.97909950, dL: 58517.81538729, peri: 131.60246718, dPeri: 0.00268329, node: 76.67984255, dNode: -0.27769418 },
  mars:    { a: 1.52371034, da: 0.00001847, e: 0.09339410, de: 0.00007882, I: 1.84969142, dI: -0.00813131, L: -4.55343205, dL: 19140.30268499, peri: -23.94362959, dPeri: 0.44441088, node: 49.55953891, dNode: -0.29257343 },
  jupiter: { a: 5.20288700, da: -0.00011607, e: 0.04838624, de: -0.00013253, I: 1.30439695, dI: -0.00183714, L: 34.39644051, dL: 3034.74612775, peri: 14.72847983, dPeri: 0.21252668, node: 100.47390909, dNode: 0.20469106 },
  saturn:  { a: 9.53667594, da: -0.00125060, e: 0.05386179, de: -0.00050991, I: 2.48599187, dI: 0.00193609, L: 49.95424423, dL: 1222.49362201, peri: 92.59887831, dPeri: -0.41897216, node: 113.66242448, dNode: -0.28867794 }
};

/** 地球日心轨道要素（与上表同一套 JPL/Meeus 近似表，用于地心换算） */
const EARTH = { a: 1.00000261, da: 0.00000562, e: 0.01671123, de: -0.00004392, I: -0.00001531, dI: -0.01294668, L: 100.46457166, dL: 35999.37244981, peri: 102.93768193, dPeri: 0.32327364, node: 0.0, dNode: 0.0 };

/** 解 Kepler 方程 E − e·sinE = M（M 为弧度，牛顿迭代） */
function solveKepler(M, e) {
  // 初值：M + e·sinM·(1 + e·cosM)，对 e<0.25 的行星 3–5 次即收敛
  let E = M + e * Math.sin(M) * (1 + e * Math.cos(M));
  for (let i = 0; i < 20; i++) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1 - e * Math.cos(E);
    const dE = f / fp;
    E -= dE;
    if (Math.abs(dE) < 1e-13) break;
  }
  return E;
}

/** 由轨道要素求日心黄道直角坐标（AU）；三次旋转 Ω → I → ω */
function heliocentric(el, T) {
  const a = el.a + el.da * T;
  const e = el.e + el.de * T;
  const I = (el.I + el.dI * T) * D2R;
  const L = norm360(el.L + el.dL * T);
  const peri = norm360(el.peri + el.dPeri * T);
  const node = norm360(el.node + el.dNode * T) * D2R;
  const M = norm360(L - peri) * D2R;
  const E = solveKepler(M, e);

  // 轨道平面内坐标（焦点在太阳）
  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  // 绕 z 轴转 ω = peri − node（近日点_argument）
  const w = norm360(el.peri + el.dPeri * T - (el.node + el.dNode * T)) * D2R;
  const cw = Math.cos(w), sw = Math.sin(w);
  const x1 = xp * cw - yp * sw;
  const y1 = xp * sw + yp * cw;
  // 绕 x 轴转倾角 I
  const y2 = y1 * Math.cos(I);
  const z2 = y1 * Math.sin(I);
  // 绕 z 轴转升交点 Ω
  const cn = Math.cos(node), sn = Math.sin(node);
  return {
    x: x1 * cn - y2 * sn,
    y: x1 * sn + y2 * cn,
    z: z2
  };
}

/**
 * JD → 行星地心黄经（度，0–360）。
 * @param {'mercury'|'venus'|'mars'|'jupiter'|'saturn'} planet
 */
export function planetLongitude(planet, jd) {
  const el = PLANETS[planet];
  if (!el) {
    throw new TypeError('planetLongitude: planet 须为 mercury/venus/mars/jupiter/saturn 之一');
  }
  const T = (jd - 2451545.0) / 36525;
  const p = heliocentric(el, T);
  const earth = heliocentric(EARTH, T);
  // 地心黄道矢量（黄经只需 x/y；忽略光行差与章动，量级 <0.02°）
  return norm360(Math.atan2(p.y - earth.y, p.x - earth.x) * R2D);
}

/* ==================== 汇总与边界说明 ==================== */

/** 边界说明（精度、民俗属性、紫气简化、非权威星历） */
export function boundaryNote() {
  return '本推步为低精度近似（Meeus 截断级数），行星黄经误差约0.1°；七政四余吉凶论断属民俗文化层，各书有异；紫气为虚构点取简化值；不作权威星历依据';
}

/** 某时刻七政四余黄经汇总（公历 UT 时刻） */
export function positionsAt(y, m, d, hUT = 0) {
  const jd = julianDay(y, m, d, hUT);
  const rahu = round4(lunarNode(jd));
  const sun = round4(sunLongitude(jd));
  const moon = round4(moonLongitude(jd));
  return {
    sun,
    moon,
    mercury: round4(planetLongitude('mercury', jd)),
    venus: round4(planetLongitude('venus', jd)),
    mars: round4(planetLongitude('mars', jd)),
    jupiter: round4(planetLongitude('jupiter', jd)),
    saturn: round4(planetLongitude('saturn', jd)),
    rahu,
    ketu: round4(norm360(rahu + 180)), // 计都 = 罗睺 + 180°（流派有以罗睺为降交点者）
    apogee: round4(lunarApg(jd)),      // 月孛取远地点；近地点 = apogee − 180°
    ziqi: round4(ziQi(jd)),            // 紫气：28 年周期简化值
    note: boundaryNote() + ' 罗睺按升交点、计都按降交点；月孛按远地点口径，近地点=此值−180°；行星要素适用约1800–2050年，忽略ΔT与光行差。'
  };
}

/** 统一导出对象 */
export const Ephemeris = {
  julianDay,
  sunLongitude,
  moonLongitude,
  planetLongitude,
  lunarNode,
  lunarApg,
  ziQi,
  positionsAt,
  boundaryNote
};

export default Ephemeris;
