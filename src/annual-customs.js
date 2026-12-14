/**
 * annual-customs.js — 岁时纪事（据《协纪辩方书》卷十二·公规）
 * 龙治水、得辛、二社、三伏、霉天、分龙、入伏、九九、三九等岁时民俗节点。
 * 民俗文化层，各书有异，不构成现实决策依据。
 */

import { jdn, dateFromJdn } from './astro.js';
import { GAN, ZHI } from './calendar.js';

/** 公历 y 年元旦干支序（日干支：以甲子日锚点推算） */
function dayGzIndex(y, m, d) {
  const anchor = jdn(2000, 1, 7); // 甲子日
  const delta = jdn(y, m, d) - anchor;
  return { gi: ((delta % 10) + 10) % 10, zi: ((delta % 12) + 12) % 12, idx: ((delta % 60) + 60) % 60 };
}

/** 第 n 天（从元旦起第 n 天，1-based）的日期 */
function nthDay(y, n) {
  return dateFromJdn(jdn(y, 1, 1) + n - 1);
}

/** 龙治水：元旦后第几个辰日 → 几龙治水 */
export function longZhishui(y) {
  for (let n = 1; n <= 15; n++) {
    const dt = nthDay(y, n);
    const gz = dayGzIndex(dt.y, dt.m, dt.d);
    if (ZHI[gz.zi] === '辰') {
      return { count: n, text: `${n}龙治水`, note: `元旦后第${n}日为辰日（${dt.m}月${dt.d}日），俗谓「${n}龙治水」，主该年雨水多寡之象。`, source: '《协纪辩方书》卷十二·岁时纪事（民俗文化层）' };
    }
  }
  return null;
}

/** 得辛：正月上旬第几日值辛 → 几日得辛 */
export function deXin(y) {
  for (let n = 1; n <= 10; n++) {
    const dt = nthDay(y, n);
    const gz = dayGzIndex(dt.y, dt.m, dt.d);
    if (GAN[gz.gi] === '辛') {
      return { count: n, text: `${n}日得辛`, note: `正月初${n}日为辛日，俗谓「${n}日得辛」，主岁丰歉之象。`, source: '《协纪辩方书》卷十二·岁时纪事（民俗文化层）' };
    }
  }
  return null;
}

/** 二社：二分前后近戊为社（春社/秋社） */
export function erShe(y) {
  // 简化：以春分(约3/20)、秋分(约9/23)前后最近戊日
  const findNearWu = (my, mm, dd) => {
    const target = jdn(my, mm, dd);
    let best = null, bestDiff = 999;
    for (let off = -10; off <= 10; off++) {
      const dt = dateFromJdn(target + off);
      const gz = dayGzIndex(dt.y, dt.m, dt.d);
      if (GAN[gz.gi] === '戊' && Math.abs(off) < bestDiff) { best = dt; bestDiff = Math.abs(off); }
    }
    return best;
  };
  const spring = findNearWu(y, 3, 20);
  const autumn = findNearWu(y, 9, 23);
  const fmt = (dt) => dt ? `${dt.m}月${dt.d}日` : '未定';
  return {
    spring: fmt(spring), autumn: fmt(autumn),
    text: `春社 ${fmt(spring)}，秋社 ${fmt(autumn)}`,
    note: '「二分前后近戊为社」，春社在春分前后、秋社在秋分前后，祭社神祈年。',
    source: '《协纪辩方书》卷十二·岁时纪事（民俗文化层）'
  };
}

/** 三伏：夏至后三庚初伏、四庚中伏，立秋后初庚末伏 */
export function sanFu(y) {
  const gengCountAfter = (fromY, fromM, fromD, n) => {
    const start = jdn(fromY, fromM, fromD);
    let cnt = 0;
    for (let off = 0; off <= 70; off++) {
      const dt = dateFromJdn(start + off);
      const gz = dayGzIndex(dt.y, dt.m, dt.d);
      if (GAN[gz.gi] === '庚') {
        cnt++;
        if (cnt === n) return dt;
      }
    }
    return null;
  };
  const chu = gengCountAfter(y, 6, 21, 3);   // 夏至后第三庚（近似夏至6/21）
  const zhong = gengCountAfter(y, 6, 21, 4);
  const mo = gengCountAfter(y, 8, 7, 1);     // 立秋后第一庚（近似8/7）
  const fmt = (dt) => dt ? `${dt.m}月${dt.d}日` : '未定';
  return {
    chu: fmt(chu), zhong: fmt(zhong), mo: fmt(mo),
    text: `初伏 ${fmt(chu)}，中伏 ${fmt(zhong)}，末伏 ${fmt(mo)}`,
    note: '夏至后三庚为初伏、四庚为中伏，立秋后初庚为末伏；庚日夏至即为初庚，庚日立秋即为末伏。',
    source: '《协纪辩方书》卷十二·岁时纪事（民俗文化层）'
  };
}

/** 霉天（梅雨）：芒种后逢丙/壬入，小暑后逢未/庚出（两说并列） */
export function meiTian(y) {
  const findAfter = (my, mm, dd, gan, limit = 60) => {
    const start = jdn(my, mm, dd);
    for (let off = 0; off <= limit; off++) {
      const dt = dateFromJdn(start + off);
      const gz = dayGzIndex(dt.y, dt.m, dt.d);
      if (GAN[gz.gi] === gan) return `${dt.m}月${dt.d}日`;
    }
    return '未定';
  };
  return {
    shenshu: { in: findAfter(y, 6, 5, '丙'), out: findAfter(y, 7, 7, '未') },
    suijin: { in: findAfter(y, 6, 5, '壬'), out: findAfter(y, 6, 21, '庚') },
    text: `霉天（梅雨）：神枢经说 芒种后丙入(${findAfter(y, 6, 5, '丙')})、小暑后未出(${findAfter(y, 7, 7, '未')})；碎金说 芒种后壬入(${findAfter(y, 6, 5, '壬')})、夏至后庚出(${findAfter(y, 6, 21, '庚')})`,
    note: '两说并列，各书有异；实际梅雨以气象为准。',
    source: '《协纪辩方书》卷十二·岁时纪事（民俗文化层）'
  };
}

/** 分龙：五月二十日为分龙 */
export function fenLong(y) {
  return { date: `5月20日`, text: '五月二十日·分龙', note: '俗谓五月二十为分龙日，此后雨水分别龙主之，主雨水不均之象。', source: '《协纪辩方书》卷十二·岁时纪事（民俗文化层）' };
}

/** 九九与三九：冬至后九九八十一日，第三个九为三九最冷 */
export function jiuJiu(y) {
  // 冬至约12/21，跨年
  const winter = jdn(y, 12, 21);
  const jiuStart = (n) => {
    const dt = dateFromJdn(winter + (n - 1) * 9);
    return `${dt.m}月${dt.d}日`;
  };
  return {
    start: jiuStart(1), sanJiu: `${jiuStart(3)}–${jiuStart(4)}前`, end: jiuStart(9),
    text: `一九起于${jiuStart(1)}，三九${jiuStart(3)}起（最冷），九九终于${jiuStart(9)}`,
    note: '冬至后九日为一九，凡九九八十一天；三九为第三个九日，俗谓最冷。',
    source: '《协纪辩方书》卷十二·岁时纪事（民俗文化层）'
  };
}

/** 汇总某年岁时纪事 */
export function annualCustoms(y) {
  return {
    year: y,
    items: [longZhishui(y), deXin(y), erShe(y), sanFu(y), meiTian(y), fenLong(y), jiuJiu(y)].filter(Boolean),
    note: '岁时纪事为传统民俗文化层，各书口径有异，实际农事气象以科学为准。',
    source: '《协纪辩方书》卷十二·公规一（四库全书本）'
  };
}

export function boundaryNote() {
  return '岁时纪事（龙治水/得辛/二社/三伏/霉天/分龙/九九）为《协纪辩方书》所载民俗文化层内容，各书有异、原文待考，不构成现实决策或气象依据。';
}

export const AnnualCustoms = { longZhishui, deXin, erShe, sanFu, meiTian, fenLong, jiuJiu, annualCustoms, boundaryNote };
export default AnnualCustoms;
