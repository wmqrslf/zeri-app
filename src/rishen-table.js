/**
 * rishen-table.js — 卷九·日神一定干支精表（纯函数 ESM）
 * 依据《协纪辨方书》卷九「立成」所列按六十甲子精确分类的日神，
 * 供择日精算使用；所有条目属民俗文化层，流派有异、原文待考，不作现实决策依据。
 */

import { jdn } from './astro.js';

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';

/** 六十甲子锚点：2000-01-07 为甲子日 */
const ANCHOR = jdn(2000, 1, 7);

let DEFAULT_DATA = null;

/** 注入数据表（rishen-tables.json 解析结果） */
export function loadData(data) {
  if (!data || typeof data !== 'object') throw new TypeError('loadData: 需传入数据表对象');
  DEFAULT_DATA = data;
  return DEFAULT_DATA;
}

function useData(data) {
  const t = data || DEFAULT_DATA;
  if (!t || typeof t !== 'object') throw new Error('尚未注入日神数据表，请先调用 loadData');
  return t;
}

/** 公历日期 → 干支日字符串（JDN 偏移，2000-01-07 甲子锚点） */
export function dayName(y, m, d) {
  const delta = jdn(y, m, d) - ANCHOR;
  const gi = ((delta % 10) + 10) % 10;
  const zi = ((delta % 12) + 12) % 12;
  return GAN[gi] + ZHI[zi];
}

/** 某日命中的所有日神分类 */
export function classify(dayNameStr, data) {
  const t = useData(data);
  if (typeof dayNameStr !== 'string' || !dayNameStr) return [];
  const out = [];
  for (const [type, entry] of Object.entries(t)) {
    if (type.startsWith('_')) continue;
    if (!entry || typeof entry !== 'object' || !Array.isArray(entry.list)) continue;
    if (!entry.list.includes(dayNameStr)) continue;
    out.push({
      type,
      verdict: entry.verdict,
      governs: entry.governs,
      note: entry.note,
      source: entry.source
    });
  }
  return out;
}

/** 综合裁决：命中吉类加分、凶类减分 */
export function evaluate(y, m, d, data) {
  const t = useData(data);
  const name = dayName(y, m, d);
  const classes = classify(name, t);
  const GOOD = ['天恩', '鸣吠', '鸣吠对', '宝日', '义日', '制日', '专日'];
  const BAD = ['伐日', '八专', '触水龙', '无禄', '重日'];
  let score = 0;
  for (const c of classes) {
    if (GOOD.includes(c.type) || c.verdict === '吉') score += 1;
    if (BAD.includes(c.type) || c.verdict === '凶') score -= 1;
  }
  const verdict = score > 0 ? '吉' : score < 0 ? '凶' : '中性';
  const summary = classes.length
    ? `${name}日命中：${classes.map((c) => c.type).join('、')}（综合判为${verdict}）`
    : `${name}日未命中卷九所列日神分类（中性）`;
  return {
    date: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    dayName: name,
    classes,
    verdict,
    summary,
    note: t._note || boundaryNote()
  };
}

/** 某干支日对特定事项的宜忌 suitability */
export function mingfeiSuitability(dayNameStr, affair, data) {
  const t = useData(data);
  const types = classify(dayNameStr, t).map((c) => c.type);
  const src = t._source || '《协纪辨方书》卷九·立成';
  let suitable = true;
  let note = '';

  if (/葬|破土|埋|丧|掘|坟/.test(affair)) {
    if (types.includes('鸣吠') || types.includes('鸣吠对')) {
      suitable = true;
      note = `${dayNameStr}日值鸣吠/鸣吠对，宜安葬破土，葬事大吉。`;
    } else {
      suitable = false;
      note = `${dayNameStr}日非鸣吠/鸣吠对，安葬破土等葬事不取。`;
    }
  } else if (/嫁娶|婚|结.?婚|纳采|娶/.test(affair)) {
    const taboo = types.filter((x) => x === '八专' || x === '无禄' || x === '重日');
    if (taboo.length) {
      suitable = false;
      note = `${dayNameStr}日值${taboo.join('、')}，嫁娶忌之。`;
    } else {
      note = `${dayNameStr}日未犯八专/无禄/重日，于嫁娶无忌。`;
    }
  } else if (/舟|船|渡|水|航|涉/.test(affair)) {
    if (types.includes('触水龙')) {
      suitable = false;
      note = `${dayNameStr}日值触水龙，忌乘船渡水。`;
    } else {
      note = `${dayNameStr}日非触水龙，乘船渡水无此忌。`;
    }
  } else {
    note = `${dayNameStr}日命中有${types.length ? types.join('、') : '无日神分类'}，未针对「${affair}」作专项宜忌判定。`;
  }

  return { suitable, note, source: src };
}

/** 流派边界说明 */
export function boundaryNote() {
  return '卷九日神干支精表依《协纪辨方书》卷九「立成」逐字照录，按六十甲子精确分类；各版本流传有异，部分条目（如五合作寅卯）原文待考，属民俗文化层，不作现实决策依据。';
}

export const RishenTable = {
  loadData,
  dayName,
  classify,
  evaluate,
  mingfeiSuitability,
  boundaryNote
};

export default RishenTable;
