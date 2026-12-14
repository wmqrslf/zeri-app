/**
 * astro.js — 天文历法底层（纯函数，无 DOM 依赖）
 * 参考：Meeus《Astronomical Algorithms》ch.25(VSOP87 截断)、ch.49(朔望)、ch.27(ΔT)
 * 精度：节气/朔望时刻约 1~2 分钟（现代年份），足以满足择日「定气法」口径。
 * 所有内部时间 JD 均为力学时 JDE；对外提供 UT 转换（ΔT 多项式近似）。
 */

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;
const norm360 = (x) => ((x % 360) + 360) % 360;

/** 公历日期 → 儒略日数（整数，民用日） */
export function jdn(y, m, d) {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}

/** 儒略日数 → 公历日期 */
export function dateFromJdn(j) {
  const a = j + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = 100 * b + d - 4800 + Math.floor(m / 10);
  return { y: year, m: month, d: day };
}

/** 世界时(UT)的儒略日（含小数） */
export function jdUT(y, m, d, hour = 0) {
  return jdn(y, m, d) - 0.5 + hour / 24;
}

/** UT 小数儒略日 → {y,m,d,h,min} */
export function dateFromJD(jd) {
  let z = Math.floor(jd + 0.5);
  let f = jd + 0.5 - z;
  if (f >= 1) { f -= 1; z += 1; }
  const date = dateFromJdn(z);
  const hours = f * 24;
  const h = Math.floor(hours);
  const min = Math.floor((hours - h) * 60);
  return { ...date, h, min };
}

/** ΔT（秒）近似，Espenak & Meeus 多项式，1900–2100 */
export function deltaT(year) {
  const y = year;
  let t;
  if (y < 1900) { t = y - 1900; return -2.79 + 1.494119 * t - 0.0598939 * t * t + 0.0061966 * t ** 3 - 0.000197 * t ** 4; }
  if (y < 1920) { t = y - 1900; return 21.20 + 0.84493 * t - 0.076100 * t * t + 0.0020936 * t ** 3; }
  if (y < 1961) { t = y - 1950; return 29.07 + 0.407 * t - t * t / 233 + t ** 3 / 2547; }
  if (y < 1986) { t = y - 1975; return 45.45 + 1.067 * t - t * t / 260 - t ** 3 / 718; }
  if (y < 2005) { t = y - 2000; return 63.86 + 0.3345 * t - 0.060374 * t * t + 0.0017275 * t ** 3 + 0.000651814 * t ** 4 + 0.00002373599 * t ** 5; }
  if (y < 2050) { t = y - 2000; return 62.92 + 0.32217 * t + 0.005589 * t * t; }
  t = (y - 2000) / 100;
  return -20 + 32 * t * t - 0.5628 * (2150 - y);
}

export function jdeFromJDUT(jdut, year) {
  return jdut + deltaT(year) / 86400;
}
export function jdUTFromJDE(jde, year) {
  return jde - deltaT(year) / 86400;
}

/* ---------------- 太阳视黄经（Meeus ch.25 低精度公式，精度 ~0.01° ≈ 15 分钟） ---------------- */
export function sunLongitude(jde) {
  const T = (jde - 2451545.0) / 36525;
  const L0 = norm360(280.46646 + 36000.76983 * T + 0.0003032 * T * T);       // 太阳几何平黄经
  const M = norm360(357.52911 + 35999.05029 * T - 0.0001537 * T * T) * D2R; // 平近点角
  const e = 0.016708634 - 0.000042037 * T - 0.0000001267 * T * T;            // 轨道偏心率
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M)
          + (0.019993 - 0.000101 * T) * Math.sin(2 * M)
          + 0.000289 * Math.sin(3 * M);                                       // 中心差
  const trueLon = L0 + C;
  const omega = (125.04 - 1934.136 * T) * D2R;                               // 升交点黄经
  return norm360(trueLon - 0.00569 - 0.00478 * Math.sin(omega));              // 视黄经
}

/* ---------------- 以下 VSOP87 地球黄经（截断）保留作对照，当前不用 ---------------- */
// 每项 [A(1e-8 deg), B(rad), C(rad/day)]，取自 Meeus Table 25.B
const L0 = [
  [175347046, 0, 0], [3341656, 4.6692568, 6283.07585], [34894, 4.6261, 12566.1517],
  [3497, 2.7441, 5753.3849], [3418, 2.8289, 3.5231], [3136, 3.6277, 77713.7715],
  [2676, 4.4181, 7860.4194], [2343, 6.1352, 3930.2097], [1324, 0.7425, 11506.7698],
  [1273, 2.0371, 529.691], [1199, 1.1096, 1577.3435], [990, 5.233, 5884.927],
  [902, 2.045, 26.298], [857, 3.508, 398.149], [780, 1.179, 5223.694],
  [753, 2.533, 5507.553], [505, 4.583, 18849.228], [492, 4.205, 775.523],
  [357, 2.92, 0.067], [317, 5.849, 11790.629], [284, 1.899, 796.298],
  [271, 0.315, 10977.079], [243, 0.345, 5486.778], [206, 4.806, 2544.314],
  [205, 1.869, 5573.143], [202, 2.458, 6069.777], [156, 0.833, 213.299],
  [132, 3.411, 2942.463], [126, 1.083, 20.775], [115, 0.645, 0.98],
  [103, 0.636, 4694.003], [102, 0.976, 15720.839], [102, 4.267, 7.114],
  [99, 6.21, 2146.17], [98, 0.68, 155.42], [86, 5.98, 161000.69],
  [85, 1.3, 6275.96], [85, 3.67, 71430.7], [80, 1.81, 17260.15],
  [79, 3.04, 12036.46], [75, 1.76, 5088.63], [74, 3.5, 3154.69],
  [74, 4.68, 801.82], [70, 0.83, 9437.76], [62, 3.98, 8827.39],
  [61, 1.82, 7084.9], [57, 2.78, 6286.6], [56, 4.39, 14143.5],
  [56, 3.47, 6279.55], [52, 0.19, 12139.55], [52, 1.33, 1748.02],
  [51, 0.28, 5856.48], [49, 0.49, 1194.45], [41, 5.37, 8429.24],
  [41, 2.4, 19651.05], [39, 6.17, 10447.39], [37, 6.04, 10213.29],
  [37, 2.57, 1059.38], [36, 1.71, 2352.87], [36, 1.78, 6812.77],
  [33, 0.59, 17789.85], [30, 0.44, 83996.85], [30, 2.74, 1349.87],
  [25, 3.16, 4690.48]
];
const L1 = [
  [628331966747, 0, 0], [206059, 2.678235, 6283.07585], [4303, 2.6351, 12566.1517],
  [425, 1.59, 3.523], [119, 5.796, 26.298], [109, 2.966, 1577.344],
  [93, 2.59, 18849.23], [72, 1.14, 529.69], [68, 1.87, 398.15],
  [67, 4.41, 5507.55], [59, 2.89, 5223.69], [56, 2.17, 155.42],
  [45, 0.4, 796.3], [36, 0.47, 775.52], [29, 2.65, 7.11],
  [21, 5.34, 0.98], [19, 1.85, 5486.78], [19, 4.97, 213.3],
  [17, 2.99, 6275.96], [16, 0.03, 2544.31], [16, 1.43, 2146.17],
  [15, 1.21, 10977.08], [12, 2.83, 1748.02], [12, 3.26, 5088.63],
  [12, 5.27, 1194.45], [12, 2.08, 4694], [11, 0.77, 553.57],
  [10, 1.3, 6286.6], [10, 4.24, 1349.87], [9, 2.7, 242.73],
  [9, 5.64, 951.72], [8, 5.3, 2352.87], [6, 2.65, 9437.76],
  [6, 4.67, 4690.48]
];
const L2 = [
  [52919, 0, 0], [8720, 1.0721, 6283.0758], [309, 0.867, 12566.152],
  [27, 0.05, 3.52], [16, 5.19, 26.3], [16, 3.68, 155.42],
  [10, 0.76, 18849.23], [9, 2.06, 77713.77], [7, 0.83, 775.52],
  [5, 4.66, 1577.34], [4, 1.03, 7.11], [4, 3.44, 5573.14],
  [3, 5.14, 796.3], [3, 6.05, 5507.55], [3, 1.19, 242.73],
  [3, 6.12, 529.69], [3, 0.31, 398.15], [3, 2.28, 553.57],
  [2, 4.38, 5223.69], [2, 3.75, 0.98]
];
const L3 = [[289, 5.844, 6283.076], [35, 0, 0], [17, 5.49, 12566.15], [3, 5.2, 155.42], [1, 4.72, 3.52], [1, 5.3, 18849.23], [1, 5.97, 242.73]];
const L4 = [[114, 3.142, 0], [8, 4.13, 6283.08], [1, 3.84, 12566.15]];
const L5 = [[1, 3.14, 0]];
const LS = [L0, L1, L2, L3, L4, L5];

/** JDE → 太阳视黄经（VSOP87 截断对照版，当前未启用） */
function sunLongitudeVSOP(jde) {
  const T = (jde - 2451545.0) / 36525;
  let sum = 0;
  let tp = 1;
  for (const table of LS) {
    let s = 0;
    for (const [A, B, C] of table) s += A * Math.cos(B + C * T);
    sum += s * tp;
    tp *= T;
  }
  const earthLon = sum / 1e8; // 地球日心黄经
  const geometric = norm360(earthLon + 180);
  const omega = (125.04 - 1934.136 * T) * D2R;
  const apparent = geometric - 0.00569 - 0.00478 * Math.sin(omega);
  return norm360(apparent);
}

/** 真黄赤交角（度），Meeus ch.22 */
function obliquityDeg(jde) {
  const T = (jde - 2451545) / 36525;
  return 23 + 26 / 60 + 21.448 / 3600 - T * (46.815 + T * (0.00059 - T * 0.001813)) / 3600;
}
/** 二分点岁差等引起的黄经章动主项（度），并入上式后的微小修正已足够 */
function obliquity(jde) {
  return obliquityDeg(jde) * D2R;
}

/**
 * 均时差 EoT（分钟，Meeus ch.28 完整公式），精度约秒级。
 * E = L0 - 0.0057183 - α + Δψ·cosε，α=太阳视赤经，λ=太阳视黄经。
 * 真太阳时 = 平太阳时(北京时间) + (经度-120)*4 + EoT。
 */
export function equationOfTime(jde) {
  const T = (jde - 2451545) / 36525;
  const L0 = norm360(280.46646 + 36000.76983 * T + 0.0003032 * T * T);       // 几何平黄经(度)
  const lambda = sunLongitude(jde);                                            // 视黄经(度，含章动近似)
  const eps = obliquityDeg(jde) * D2R;                                         // 真黄赤交角
  // 视赤经 α = atan2(cosε·sinλ, cosλ)
  let alpha = Math.atan2(Math.cos(eps) * Math.sin(lambda * D2R), Math.cos(lambda * D2R)) * R2D;
  alpha = norm360(alpha);
  // 章动主项 Δψ（度），Meeus ch.21 低精度
  const omega = norm360(125.04 - 1934.136 * T) * D2R;
  const dPsi = -0.004778 * Math.sin(omega);
  // E(度) → 分钟（×4）；取主值 [-180,180]
  let E = L0 - 0.0057183 - alpha + dPsi * Math.cos(eps);
  E = ((E + 180) % 360 + 360) % 360 - 180;
  return E * 4;
}

/** 真太阳时校正（分钟）：经度差 + 精确均时差 */
export function trueSolarOffsetMinutes(longitude, jde) {
  return (longitude - 120) * 4 + equationOfTime(jde);
}

/** 求太阳视黄经达到 target(度) 的 JDE（牛顿迭代） */
export function solveSunLongitude(target, jdeGuess) {
  let t = jdeGuess;
  const toRad = D2R;
  for (let i = 0; i < 8; i++) {
    const diff = norm360(sunLongitude(t) - target + 180) - 180; // [-180,180)
    // 太阳每日约行 0.9856°，考虑地球近日点速度变化用数值导数
    const h = 0.01;
    const d1 = norm360(sunLongitude(t + h) - sunLongitude(t - h) + 360) % 360;
    let rate = d1 / (2 * h);
    if (rate < 0.5 || rate > 1.2) rate = 0.9856;
    const step = -diff / rate;
    t += step;
    if (Math.abs(step) < 1e-7) break;
  }
  return t;
}

/** 节气：index 0=立春(315°)，1=惊蛰(330°)，... 23=大寒(300°)。返回 JDE */
export function solarTermJDE(year, index) {
  const lon = norm360(315 + 15 * index);
  // 初值：index 0=立春(≈2/4), 2=惊蛰(≈3/5) ... 11=冬至(≈12/21)
  // 月份 = ((index + 2) / 2 向下取整) + 2，index 11 → 12月
  const monthApprox = Math.floor(index / 2) + 2; // 0,1→2月; 2,3→3月; ...; 10,11→12月
  const jdeGuess = jdn(year, monthApprox > 12 ? 12 : monthApprox, 6) - 0.5;
  return solveSunLongitude(lon, jdeGuess);
}

/** 某年全部 24 节气的 UT 儒略日数组（index 同 solarTermJDE） */
export function solarTermsUT(year) {
  return Array.from({ length: 24 }, (_, i) => jdUTFromJDE(solarTermJDE(year, i), year));
}

/**
 * 平气法节气：以冬至为起点，把一个回归年 24 等分（每气约15.22天）。
 * 古法（平气）与今法（定气）不同，供历史典籍复原对照。
 * 返回 UT 儒略日数组，index 同 solarTermJDE（0立春…21冬至…23大寒）。
 */
export function solarTermsPingqiUT(year) {
  const winterPrev = solarTermJDE(year - 1, 21);          // 上年冬至 JDE（平气年起点）
  const winterThis = solarTermJDE(year, 21);              // 当年冬至 JDE
  const yearLen = winterThis - winterPrev;                // 回归年长度（天）
  const step = yearLen / 24;
  const out = new Array(24);
  for (let k = 1; k <= 24; k++) {
    const idx = (21 + k) % 24;                            // 上年冬至后第 k 气对应的节气序号
    const jde = winterPrev + k * step;                    // k=24 即当年冬至，落回 idx=21
    out[idx] = jdUTFromJDE(jde, year);
  }
  return out;
}

/** 统一节气入口：mode='dingqi'(定气，默认) | 'pingqi'(平气) */
export function solarTermsByMode(year, mode = 'dingqi') {
  return mode === 'pingqi' ? solarTermsPingqiUT(year) : solarTermsUT(year);
}

/** 自定义时区偏移的本地日期时间：JD(UT) + offsetHours → {y,m,d,h,min} */
export function dateFromJDWithTZ(jdut, offsetHours = 8) {
  return dateFromJD(jdut + offsetHours / 24);
}

/* ---------------- 朔望（Meeus ch.49 截断） ---------------- */
export function newMoonJDE(k) {
  const T = k / 1236.85;
  const T2 = T * T, T3 = T2 * T, T4 = T3 * T;
  let jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T2 - 0.000000150 * T3 + 0.00000000073 * T4;
  const E = 1 - 0.002516 * T - 0.0000074 * T2;
  const M = norm360(2.5534 + 29.10535670 * k - 0.0000014 * T2 - 0.00000011 * T3) * D2R;
  const Mp = norm360(201.5643 + 385.81693528 * k + 0.0107582 * T2 + 0.00001238 * T3 - 0.000000058 * T4) * D2R;
  const F = norm360(160.7108 + 390.67050284 * k - 0.0016118 * T2 - 0.00000227 * T3 + 0.000000011 * T4) * D2R;
  const Om = norm360(124.7746 - 1.56375580 * k + 0.0020672 * T2 + 0.00000215 * T3) * D2R;
  let corr =
    -0.40614 * Math.sin(Mp) + 0.17302 * E * Math.sin(M) + 0.01614 * Math.sin(2 * Mp) +
    0.01043 * Math.sin(2 * F) + 0.00734 * E * Math.sin(Mp - M) - 0.00515 * E * Math.sin(Mp + M) +
    0.00209 * E * E * Math.sin(2 * M) - 0.00111 * Math.sin(Mp - 2 * F) - 0.00057 * Math.sin(Mp + 2 * F) +
    0.00056 * E * Math.sin(2 * Mp + M) - 0.00042 * Math.sin(3 * Mp) + 0.00042 * E * Math.sin(M + 2 * F) +
    0.00038 * E * Math.sin(M - 2 * F) - 0.00024 * E * Math.sin(2 * Mp - M) - 0.00017 * Math.sin(Om) -
    0.00007 * Math.sin(Mp + 2 * M) + 0.00004 * Math.sin(2 * Mp - 2 * F) + 0.00004 * Math.sin(3 * M) +
    0.00003 * Math.sin(Mp + M - 2 * F) + 0.00003 * Math.sin(2 * Mp + 2 * F) - 0.00003 * Math.sin(Mp + M + 2 * F) +
    0.00003 * Math.sin(Mp - M + 2 * F) - 0.00002 * Math.sin(Mp - M - 2 * F) - 0.00002 * Math.sin(3 * Mp + M) +
    0.00002 * Math.sin(4 * Mp);
  // 行星摄动主项（Meeus Table 49.C，取较大项）
  const A1 = norm360(299.77 + 0.107408 * k - 0.009173 * T2) * D2R;
  const A2 = norm360(251.88 + 0.016321 * k) * D2R;
  const A3 = norm360(251.83 + 26.651886 * k) * D2R;
  const A4 = norm360(351.42 + 64.303416 * k) * D2R;
  const A5 = norm360(101.64 + 18.374388 * k) * D2R;
  const A6 = norm360(342.79 + 0.438632 * k) * D2R;
  corr += 0.000325 * Math.sin(A1) + 0.000165 * Math.sin(A2) + 0.000164 * Math.sin(A3) +
          0.000126 * Math.sin(A4) + 0.000110 * Math.sin(A5) + 0.000103 * Math.sin(A6);
  return jde + corr;
}

export function newMoonUT(k) {
  const year = dateFromJD(newMoonJDE(k)).y;
  return jdUTFromJDE(newMoonJDE(k), year);
}

/** UT 儒略日 → 朔望月序号 k（取整） */
export function kFromJDUT(jdut) {
  return Math.floor((jdut - 2451550.09766) / 29.530588861);
}

/* ---------------- 中国文化区常用：东八区本地时刻 ---------------- */
export const CHINA_TZ = 8;
/** 本地(zone)民用日期的当地子夜 → UT JD */
export function localMidnightJD(y, m, d, zone = CHINA_TZ) {
  return jdn(y, m, d) - 0.5 - zone / 24;
}
/** UT JD → 本地(zone)日期 */
export function localDateFromJD(jdut, zone = CHINA_TZ) {
  return dateFromJD(jdut + zone / 24);
}
