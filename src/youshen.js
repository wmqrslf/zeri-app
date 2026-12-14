/**
 * youshen.js — 日游神 / 鹤神出游方位（执行指南方位避忌·文化层）
 *
 * 据《协纪辨方书》卷三·义例一：
 *   日游神：以癸巳日起在室（中宫）共十六日，至己酉日出游四方共四十四日；
 *           安产室、安床不宜抵向日游神。
 *   鹤神：以癸巳日上天十六日，至己酉日下地巡历四方四十四日；
 *           起巳方顺时针，居四正则少一日、居四维则多一日，亥子丑（北方）居之最久；
 *           出行不宜犯鹤神。
 *
 * 【口径声明】本模块只做简化但自洽的文化层推演：以六十甲子序号定 16/44 日两段，
 * 出游段按八方平均（约 5–6 日/方）分配；鹤神另按「四维多、四正少、北方最久」加权。
 * 不假称精确复原古籍逐日表——古籍逐日表更细，各本亦有异，不作现实决策依据。
 */

import { jdn } from './astro.js';
import { direction } from './plain-terms.js';

const SOURCE = '《协纪辨方书》卷三·义例一（日游神/鹤神，文化层简化推演）';
const SOURCE_ADVICE = SOURCE + '：安产室、安床不宜抵向日游神，出行不宜犯鹤神';
const SIMPLIFIED = '简化口径，古籍逐日表更细';

const GUI_SI = 29; // 癸巳：干序9、支序5 → 六十甲子序号 29
const JI_YOU = 45; // 己酉：干序5、支序9 → 六十甲子序号 45；29→44 恰十六日，45 起四十四日归零

/** 八方（顺时针，起巽=巳方所属）：巽(东南)→离(南)→坤(西南)→兑(西)→乾(西北)→坎(北)→艮(东北)→震(东) */
const FANG_CW = ['巽', '离', '坤', '兑', '乾', '坎', '艮', '震'];

/** 日游神出游 44 日：四维 6 日、四正 5 日（6*4+5*4=44），每方约 5–6 日 */
const RIYOU_DAYS = [6, 5, 6, 5, 6, 5, 6, 5];
/** 鹤神巡方 44 日：四维 6 日、四正 4 日（坎例外 7 日）；艮(丑)亦属北方再加一日
 *  4*6+4+4+4+7+7 = 44；北方乾6+坎7+艮7=20 日，应「亥子丑居之最久」 */
const HESHEN_DAYS = [6, 4, 6, 4, 6, 7, 7, 4];

/** 按每天数把 44 日分配到八方 → 第 day(0-based) 天所在方 */
function fangAtDay(day, days) {
  let rest = day;
  for (let i = 0; i < FANG_CW.length; i++) {
    if (rest < days[i]) return FANG_CW[i];
    rest -= days[i];
  }
  return FANG_CW[FANG_CW.length - 1]; // 防御：44 日封顶
}

/** 公历日期 → 六十甲子序号 0–59（甲子=0；锚点 2000-01-07 甲子日，同 annual-customs.js） */
export function dayGzIndex(year, month, day) {
  const anchor = jdn(2000, 1, 7);
  const delta = jdn(Number(year), Number(month), Number(day)) - anchor;
  return ((delta % 60) + 60) % 60;
}

/** 由六十甲子序号 → 自癸巳日起的相位 0–59（0–15 在室/上天，16–59 出游/巡方） */
function phaseOf(gzIdx) {
  const idx = ((Math.floor(Number(gzIdx)) % 60) + 60) % 60;
  return ((idx - GUI_SI) % 60 + 60) % 60;
}

/** 白话方位：借 plain-terms.js 的 direction() 转换 */
function modernOf(fang) {
  const d = direction(fang);
  return d && d.modern ? d.modern : String(fang || '未指明');
}

/** 日游神方位：癸巳起十六日在室（中宫），己酉起四十四日出游八方 */
export function riyouPosition(gzIdx) {
  const idx = ((Math.floor(Number(gzIdx)) % 60) + 60) % 60;
  const phase = phaseOf(idx);
  if (phase < 16) {
    return {
      location: '在室', phase: '在室', dayInPhase: phase,
      fang: '中宫', modern: modernOf('中宫') + '（屋室中央）',
      note: `癸巳日起十六日（第${phase + 1}/16日）日游神在室、居${modernOf('中宫')}：安产室、安床不宜抵向；${SIMPLIFIED}。`,
      source: SOURCE
    };
  }
  const tourDay = phase - 16; // 0–43
  const fang = fangAtDay(tourDay, RIYOU_DAYS);
  return {
    location: '出游', phase: '出游', dayInPhase: tourDay,
    fang, modern: modernOf(fang),
    note: `己酉日起四十四日（出游第${tourDay + 1}/44日）日游神出游，本简化表按八方轮流、每方约5–6日（四维6日、四正5日）；${SIMPLIFIED}。`,
    source: SOURCE
  };
}

/** 鹤神方位：癸巳起十六日上天，己酉起四十四日下地巡方，起巳（巽）方顺时针 */
export function heshenPosition(gzIdx) {
  const idx = ((Math.floor(Number(gzIdx)) % 60) + 60) % 60;
  const phase = phaseOf(idx);
  if (phase < 16) {
    return {
      location: '在室', phase: '上天', dayInPhase: phase,
      fang: '中宫', modern: modernOf('中宫') + '（上天，不主方位）',
      note: `癸巳日起十六日（第${phase + 1}/16日）鹤神上天、不临方位（对应日游神「在室」阶段）；${SIMPLIFIED}。`,
      source: SOURCE
    };
  }
  const tourDay = phase - 16; // 0–43
  const fang = fangAtDay(tourDay, HESHEN_DAYS);
  return {
    location: '出游', phase: '巡方', dayInPhase: tourDay,
    fang, modern: modernOf(fang),
    note: `己酉日起四十四日（巡方第${tourDay + 1}/44日）鹤神下地，起巳（巽）方顺时针；本简化表四维6日、四正4日、坎7日，乾坎艮（亥子丑）共20日最久；${SIMPLIFIED}。`,
    source: SOURCE
  };
}

/** 事项避忌：安产室/安床忌抵日游神方，出行忌犯鹤神方；返回白话方位 */
export function avoidAdvice(position, affairName) {
  const name = typeof affairName === 'string'
    ? affairName
    : (affairName && (affairName.name || affairName.title)) || '';
  const pos = position && typeof position === 'object' ? position : null;
  const avoid = [];
  const notes = [];

  if (/安产|产室|安床|床/.test(name)) {
    if (!pos) {
      notes.push('未给定日游神方位，无法判断抵向之忌。');
    } else if (pos.location === '在室') {
      avoid.push('中宫');
      notes.push(`此时日游神在室（${modernOf('中宫')}）：安产室、安床不宜抵向中宫。`);
    } else if (pos.fang) {
      avoid.push(modernOf(pos.fang));
      notes.push(`此时日游神出游至${modernOf(pos.fang)}：安产室、安床不宜抵向此方。`);
    }
  }

  if (/出行|远行|出远门|旅行|出门/.test(name)) {
    if (!pos) {
      notes.push('未给定鹤神方位，无法判断出行之忌。');
    } else if (pos.phase === '上天' || pos.location === '在室') {
      notes.push('此时鹤神上天、不临方位，出行无「犯鹤神方」之忌（简化口径）。');
    } else if (pos.fang) {
      avoid.push(modernOf(pos.fang));
      notes.push(`此时鹤神巡方至${modernOf(pos.fang)}：出行不宜犯此方。`);
    }
  }

  if (!notes.length) notes.push('此事项古籍未载日游神/鹤神方位之忌，无须据此避忌。');

  return {
    avoid: Array.from(new Set(avoid)),
    note: notes.join(' '),
    source: SOURCE_ADVICE
  };
}

/** 边界声明：民俗文化层、简化推演、古籍逐日表有异、不作现实依据 */
export function boundaryNote() {
  return '日游神/鹤神出游方位属《协纪辨方书》所载民俗文化层；本模块以六十甲子作简化推演（16日在室/上天、44日出游/巡方，八方约5–6日一轮），古籍逐日表更细、各本有异。仅供文化了解，不作安床、出行等现实决策依据。';
}

export const Youshen = {
  dayGzIndex, riyouPosition, heshenPosition, avoidAdvice, boundaryNote,
  GUI_SI, JI_YOU, FANG_CW, RIYOU_DAYS, HESHEN_DAYS
};
export default Youshen;
