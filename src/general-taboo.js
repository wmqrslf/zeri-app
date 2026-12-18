/**
 * general-taboo.js — 通用禁忌（据《协纪辩方书》卷十所忌 + 四库提要刊误）
 * 反支、上朔、人神所在日等通用禁忌提示。民俗文化层，起例各书有异。
 */

import { GAN, ZHI, lunarFromDate } from './calendar.js';
import { jdn, dateFromJdn, solarTermsByMode } from './astro.js';

function dayGz(y, m, d) {
  const anchor = jdn(2000, 1, 7);
  const delta = jdn(y, m, d) - anchor;
  return { gi: ((delta % 10) + 10) % 10, zi: ((delta % 12) + 12) % 12 };
}

/** 反支：以月朔地支定本月反支日（子丑朔六日、寅卯五日、辰巳四日、午未三日、申酉二日、戌亥一日），忌上表章/陈词讼 */
export function fanZhi(y, m, d) {
  const first = dateFromJdn(jdn(y, m, 1));
  const zi = dayGz(first.y, first.m, first.d).zi;
  // 反支起点日数：子丑→6、寅卯→5、辰巳→4、午未→3、申酉→2、戌亥→1（即每月朔后第 n 日为反支，每6日一轮）
  const group = [6, 6, 5, 5, 4, 4, 3, 3, 2, 2, 1, 1][zi];
  const isFan = ((d - 1) % 6) === (group - 1) % 6;
  return {
    name: '反支', isHit: isFan, group, days: `${group}日一反支`,
    verdict: isFan ? '凶' : '中性',
    note: isFan ? `本月${ZHI[zi]}朔，${group}日一反支，今日值反支，传统忌上表章、陈词讼。` : `本月${ZHI[zi]}朔，${group}日一反支，今日不值。`,
    source: '《协纪辨方书》卷十·所忌·反支（流芳阁点校本：子丑朔六日、寅卯朔五日、辰巳朔四日、午未朔三日、申酉朔二日、戌亥朔一日；忌陈词讼、上表章）'
  };
}

/** 上朔：据《协纪辨方书》卷九立成精确表（甲年癸亥、乙年己巳…） */
const SHANGSHUO_TABLE = ['癸亥', '己巳', '乙亥', '辛巳', '丁亥', '癸巳', '己亥', '乙巳', '辛亥', '丁巳']; // 甲乙丙丁戊己庚辛壬癸年
export function shangShuo(y, m, d) {
  const yearGanIdx = ((y - 4) % 10 + 10) % 10; // 甲年=0
  const target = SHANGSHUO_TABLE[yearGanIdx];
  const gz = dayGz(y, m, d);
  const dayName = GAN[gz.gi] + ZHI[gz.zi];
  const isHit = dayName === target;
  return {
    name: '上朔', isHit, target, dayName,
    verdict: isHit ? '凶' : '中性',
    note: isHit ? `${GAN[yearGanIdx]}年上朔为${target}日，今日值之，传统忌作乐、宴会、嫁娶。` : `今日（${dayName}）非${GAN[yearGanIdx]}年上朔（上朔为${target}日）。`,
    source: '《协纪辨方书》卷九·立成·上朔表（四库全书本，已校正旧简化口径）'
  };
}

/** 人神所在：据《协纪辨方书》卷三十五附录·逐日/干支/时辰人神，忌针灸手术 */
const RENSHEN_DAYS = [
  '足大指', '外踝', '股内', '腰', '口', '手', '内踝', '腕', '尻', '腰背',
  '鼻柱', '发际', '牙齿', '胃脘', '徧身', '胷', '气冲', '股内', '足', '内踝',
  '手小指', '外踝', '肝及足', '手阳明', '足阳明', '胷', '膝', '阴', '膝胫', '足趺'
]; // 初一至三十，据卷三十五附录原文
const RENSHEN_GAN = { '甲': '头', '乙': '项', '丙': '肩背', '丁': '胸胁', '戊': '腹', '己': '背', '庚': '膝', '辛': '脾', '壬': '肾', '癸': '足' };
const RENSHEN_ZHI = { '子': '目', '丑': '耳', '寅': '胸', '卯': '鼻', '辰': '腰', '巳': '手', '午': '心腹', '未': '足', '申': '头', '酉': '背', '戌': '头', '亥': '项' };
const RENSHEN_HOUR = { '子': '踝', '丑': '头', '寅': '耳', '卯': '面', '辰': '项', '巳': '乳', '午': '胸', '未': '腹', '申': '心', '酉': '膝', '戌': '腰', '亥': '股' };
export function renShen(y, m, d) {
  // 人神逐日表按「农历初一至三十」（卷三十五附录），故用历法引擎取农历日；
  // 取不到时回落公历日并如实标注，不臆断。
  let lunarDay = null, lunarCN = '';
  try {
    const lm = lunarFromDate(Number(y), Number(m), Number(d));
    if (lm && Number.isInteger(lm.day)) { lunarDay = lm.day; lunarCN = lm.dayCN || ''; }
  } catch (e) { /* 历法异常时回落公历日 */ }
  const isLunar = lunarDay != null;
  const dayNo = isLunar ? lunarDay : Number(d);
  const idx = (dayNo - 1) % RENSHEN_DAYS.length;
  const gz = dayGz(y, m, d);
  const gan = GAN[gz.gi], zhi = ZHI[gz.zi];
  /* 需要时辰时另调 renShenHour */
  return {
    name: '人神所在', position: RENSHEN_DAYS[idx], day: dayNo, lunarDay: isLunar ? dayNo : null, lunarCN,
    ganPosition: RENSHEN_GAN[gan], zhiPosition: RENSHEN_ZHI[zhi], gan, zhi,
    verdict: '中性',
    note: `俗谓${isLunar ? '农历' + (lunarCN || dayNo) : '公历' + dayNo + '日（农历换算失败，以此日代）'}人神在「${RENSHEN_DAYS[idx]}」，日干${gan}人神在${RENSHEN_GAN[gan]}、日支${zhi}在${RENSHEN_ZHI[zhi]}，传统忌针灸、手术伤及其处。`,
    source: '《协纪辨方书》卷三十五·附录·逐日/十干十二支人神所在（四库全书本）'
  };
}
/** 时辰人神：据卷三十五附录·十二时人神 */
export function renShenHour(hourZhi) {
  const z = String(hourZhi || '').charAt(0);
  return { name: '时辰人神', zhi: z, position: RENSHEN_HOUR[z] || '未详',
    note: z ? `${z}时人神在${RENSHEN_HOUR[z] || '未详'}，忌此时针灸伤及其处。` : '未指定时辰',
    source: '《协纪辨方书》卷三十五·附录·十二时人神所在' };
}

/** 长星/短星：据《协纪辨方书》卷九立成，按月内特定日数（传统忌嫁娶等） */
const CHANGXING = { 1:[7],2:[4],3:[1],4:[9],5:[15],6:[10],7:[8],8:[2,5],9:[3,4],10:[1],11:[12],12:[9] };
const DUANXING = { 1:[21],2:[19],3:[16],4:[25],5:[25],6:[20],7:[22],8:[18,19],9:[16,17],10:[14],11:[22],12:[25] };
export function changxingDuanxing(m, d) {
  const cx = (CHANGXING[m] || []).includes(d);
  const dx = (DUANXING[m] || []).includes(d);
  const name = cx ? '长星' : dx ? '短星' : null;
  return { name: name || '长星短星', isHit: cx || dx, which: cx ? '长星' : dx ? '短星' : '不值',
    verdict: (cx || dx) ? '凶' : '中性',
    note: (cx || dx) ? `${m}月${d}日为${cx ? '长星' : '短星'}，传统视为凶日，忌嫁娶等事。` : `${m}月${d}日不值长星短星。`,
    source: '《协纪辨方书》卷九·立成·长星短星（四库全书本）' };
}

/** 九丑：据卷九立成，特定干支日（忌嫁娶） */
const JIUCHOU = ['戊子','戊午','壬子','壬午','乙卯','己卯','辛卯','乙酉','己酉','辛酉'];
export function jiuChou(y, m, d) {
  const gz = dayGz(y, m, d);
  const dayName = GAN[gz.gi] + ZHI[gz.zi];
  const isHit = JIUCHOU.includes(dayName);
  return { name: '九丑', isHit, dayName, verdict: isHit ? '凶' : '中性',
    note: isHit ? `${dayName}日为九丑，传统忌嫁娶。` : `今日${dayName}非九丑。`,
    source: '《协纪辨方书》卷九·立成·九丑（四库全书本）' };
}

/** 气往亡：据《协纪辨方书》卷九立成，按节气后特定日数（出行/移徙/赴任忌） */
const QIWANG_MAP = {
  0: 7,   // 立春后七日
  2: 14,  // 惊蛰后十四日
  4: 21,  // 清明后二十一日
  6: 8,   // 立夏后八日
  8: 16,  // 芒种后十六日
  10: 24, // 小暑后二十四日
  12: 9,  // 立秋后九日
  14: 18, // 白露后十八日
  16: 27, // 寒露后二十七日
  18: 10, // 立冬后十日
  22: 30, // 小寒后三十日（据卷六义例四更正；旧误作小雪后三十日）
  20: 20  // 大雪后二十日
};
const TERM_NAMES = ['立春','雨水','惊蛰','春分','清明','谷雨','立夏','小满','芒种','夏至','小暑','大暑','立秋','处暑','白露','秋分','寒露','霜降','立冬','小雪','大雪','冬至','小寒','大寒'];
export function qiWangWang(y, m, d, tz = 8) {
  const targetJDN = jdn(y, m, d);
  for (const year of [y - 1, y, y + 1]) {
    const terms = solarTermsByMode(year, 'dingqi');
    for (const [idxStr, after] of Object.entries(QIWANG_MAP)) {
      const idx = Number(idxStr);
      const termJD = terms[idx] + tz / 24; // 本地儒略日
      const wangJD = termJD + after;
      if (Math.floor(wangJD) === targetJDN) {
        return { name: '气往亡', isHit: true, term: TERM_NAMES[idx], afterDays: after, verdict: '凶',
          note: `${TERM_NAMES[idx]}后第${after}日为气往亡，传统忌出行、移徙、赴任。`,
          source: '《协纪辨方书》卷九·立成·气往亡（四库全书本）' };
      }
    }
  }
  return { name: '气往亡', isHit: false, verdict: '中性', note: '今日非气往亡。', source: '《协纪辨方书》卷九·立成' };
}

/** 四库提要刊误校订提示 */
export const CORRECTIONS = [
  { item: '天德', error: '子月、巳月天德，旧通书误', ourStance: '本 APP 天德按逐月干支表，子月/巳月依《协纪》改驳口径', source: '四库提要·协纪辨方书谨案' },
  { item: '月恩', error: '五月、十二月月恩，旧通书误（旧通书五月丙戌日、十二月甲子日误载）', ourStance: '本 APP 月恩按《协纪》卷五历例定本：正丙二丁三庚四己五戊六辛七壬八癸九庚十乙十一甲十二辛——五月戊、十二月辛，与提要改驳相合（shensha.js YUEEN_GAN 同此）', source: '四库提要·协纪辨方书谨案 + 卷五·义例三·月恩历例' },
  { item: '喜神', error: '甲日丑时为喜神，旧通书误', ourStance: '本 APP 不采用该误说（未设喜神时功能）', source: '四库提要·协纪辨方书谨案' },
  { item: '复日', error: '正月庚日、七月甲日为复日，旧通书误', ourStance: '本 APP 复日作泛化提示，不采用此二误日', source: '四库提要·协纪辨方书谨案' },
  { item: '九空大败', error: '九空、大败等日起例误', ourStance: '按《协纪》改驳口径，旧通书起例有异，已标注待考', source: '四库提要·协纪辨方书谨案' }
];

/**
 * 神在日：通书以三十五日为「神在日」，其日宜祭祀。
 * 据《协纪辨方书·辨讹·神在》条逐字照录通书三十五日表（含原文重复的乙卯，照录不擅改）。
 * 【典籍立场】《协纪》引曹震圭/明原/选择宗镜皆不能通，并引道藏《玉匣记》许真君三十一日说，
 * 断为「根本于玉匣记而又加之以传譌」「玉匣记出道续藏乃明嘉靖年所添…荒诞不经莫此为甚」。
 * 故本项为「民俗通行」级，非典籍采纳；仅作文化层展示，不用于任何评分或决策。
 */
const SHENZAI_DAYS = [
  '甲子', '乙丑', '丁卯', '戊辰', '辛未', '壬申', '癸酉', '甲戌', '丁丑', '己卯',
  '庚辰', '壬午', '甲申', '乙酉', '丙戌', '丁亥', '己丑', '辛卯', '甲午', '乙未',
  '丙申', '丁酉', '乙巳', '丙午', '丁未', '戊申', '己酉', '庚戌', '乙卯', '丙辰',
  '丁巳', '戊午', '己未', '辛酉', '癸亥'
];
export function shenZai(y, m, d) {
  const gz = dayGz(y, m, d);
  const dayName = GAN[gz.gi] + ZHI[gz.zi];
  const isHit = SHENZAI_DAYS.includes(dayName);
  return {
    name: '神在日', isHit, dayName,
    verdict: isHit ? '宜祭祀（民俗）' : '中性',
    level: 'folk', // 典籍辨伪级：见 source
    note: isHit
      ? `今日${dayName}在通书「神在日」三十五日之内，传统谓诸神在人间地府、祭祀受福，其日宜祭祀。此说本于道藏《玉匣记》，《协纪·辨讹》斥为荒诞不经，仅作民俗文化了解。`
      : `今日${dayName}不在通书「神在日」三十五日之内。`,
    source: '《协纪辨方书·辨讹·神在》条照录通书三十五日表；同条辨伪：本于道藏《玉匣记》（明嘉靖年所添），「荒诞不经莫此为甚」，非典籍采纳。'
  };
}

export function evaluate(y, m, d) {
  const fz = fanZhi(y, m, d);
  const ss = shangShuo(y, m, d);
  const rs = renShen(y, m, d);
  const sz = shenZai(y, m, d);
  const qw = qiWangWang(y, m, d);
  const cx = changxingDuanxing(m, d);
  const jc = jiuChou(y, m, d);
  return {
    date: `${y}-${m}-${d}`,
    items: [fz, ss, qw, cx, jc, rs, sz],
    hits: [fz, ss, qw, cx, jc].filter((x) => x.isHit).map((x) => x.name),
    summary: `反支${fz.isHit ? '值' : '不值'}、上朔${ss.isHit ? '值' : '不值'}、气往亡${qw.isHit ? '值' : '不值'}、长短星${cx.isHit ? cx.which + '值' : '不值'}、九丑${jc.isHit ? '值' : '不值'}、人神在${rs.position}、神在日${sz.isHit ? '值（民俗）' : '不值'}。`,
    corrections: CORRECTIONS,
    note: '通用禁忌民俗文化层，起例各书有异、原文待考，不构成现实决策依据。'
  };
}

export function boundaryNote() {
  return '反支/上朔/人神所在日为民俗文化层通用禁忌，原文待考、起例各书有异、人神日简化以公历代农历；神在日据《协纪·辨讹》照录通书三十五日表，同条明辨其本于道藏《玉匣记》、荒诞不经，列为民俗通行级而非典籍采纳；四库刊误据提要校订，均不构成现实决策依据。';
}

export const GeneralTaboo = { fanZhi, shangShuo, renShen, renShenHour, qiWangWang, changxingDuanxing, jiuChou, shenZai, CORRECTIONS, evaluate, boundaryNote };
export default GeneralTaboo;
