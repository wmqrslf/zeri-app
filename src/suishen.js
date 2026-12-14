/**
 * suishen.js — 岁神体系与干支雅称（文化展示层）
 *
 * 【典籍依据】
 *   《协纪辨方书》卷一·甲历：岁阳、岁名、月阳、月名雅称（十干/十二支/十二月之古称）。
 *   《协纪辨方书》卷三·义例一：岁德、岁德合、岁干合、岁枝德、大将军、奏书、博士、
 *     力士、太岁、岁破等岁神。原文谓岁干合、岁枝德「今历日岁转吉神无此条」，
 *     《协纪》存其目而辨析之——本模块据典籍存目录出，标注为「典籍存目、非通行历日神煞」。
 *
 * 【口径声明】
 *   - 岁神起例各书有异（尤其大将军、奏书、博士、力士的岁支顺行排布），本模块取一种通例
 *     并逐项标注，不假称唯一权威起例。
 *   - 岁阳/岁名/月阳/月名为古代雅称，属文化展示，不作吉凶判断。
 *   - 全部结论为民俗文化层，不构成现实决策依据；详见 boundaryNote()。
 *
 * 纯函数、无 DOM；方位白话借 plain-terms.js 的 direction() 转译。
 */

import { direction } from './plain-terms.js';

/** 典籍来源标注 */
const SOURCE_JIA = '《协纪辨方书》卷一·甲历（岁阳/岁名/月阳/月名雅称）';
const SOURCE_YILI = '《协纪辨方书》卷三·义例一（岁神起例，各书有异）';
const SOURCE_CUNMU = SOURCE_YILI + '：原文「今历日岁转吉神无此条」，典籍存目、非通行历日神煞';
const SOURCE_TONG_LI = SOURCE_YILI + '：取通例、各书有异';

/** 天干 / 地支（序号 0 起，与 calendar.js 一致） */
const GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];

/**
 * 岁阳（卷一·甲历）：甲阏逢、乙旃蒙、丙柔兆、丁强圉、戊著雍、己屠维、
 * 庚上章、辛重光、壬玄黓、癸昭阳。
 */
export const SUIYANG = Object.freeze({
  '甲': '阏逢', '乙': '旃蒙', '丙': '柔兆', '丁': '强圉', '戊': '著雍',
  '己': '屠维', '庚': '上章', '辛': '重光', '壬': '玄黓', '癸': '昭阳'
});

/**
 * 岁名（卷一·甲历）：子困敦、丑赤奋若、寅摄提格、卯单阏、辰执徐、巳大荒落、
 * 午敦牂、未协洽、申涒滩、酉作噩、戌阉茂、亥大渊献。
 */
export const SUIMING = Object.freeze({
  '子': '困敦', '丑': '赤奋若', '寅': '摄提格', '卯': '单阏', '辰': '执徐', '巳': '大荒落',
  '午': '敦牂', '未': '协洽', '申': '涒滩', '酉': '作噩', '戌': '阉茂', '亥': '大渊献'
});

/**
 * 月阳（卷一·甲历）：甲毕、乙橘、丙修、丁圉、戊厉、己则、庚窒、辛塞、壬终、癸极。
 * 注：月阳配月干，非年干；此处列全表供查用。
 */
export const YUEYANG = Object.freeze({
  '甲': '毕', '乙': '橘', '丙': '修', '丁': '圉', '戊': '厉',
  '己': '则', '庚': '窒', '辛': '塞', '壬': '终', '癸': '极'
});

/**
 * 月名（卷一·甲历；「正」指正月）：正月娵、二月如、三月寎、四月余、五月皋、六月且、
 * 七月相、八月壮、九月玄、十月阳、十一月辜、十二月涂。
 * 键用农历月序 1–12，便于按月份取用。
 */
export const YUEMING = Object.freeze({
  1: '娵', 2: '如', 3: '寎', 4: '余', 5: '皋', 6: '且',
  7: '相', 8: '壮', 9: '玄', 10: '阳', 11: '辜', 12: '涂'
});

/** 年干支序号：与 src/calendar.js 的 ganzhiYearIndex 同口径（立春换年，年=year 时 (year-4) 取模） */
export function yearGanzhiIndex(year) {
  const y = Math.floor(Number(year));
  if (!Number.isInteger(y)) return null;
  return { gi: ((y - 4) % 10 + 10) % 10, zi: ((y - 4) % 12 + 12) % 12 };
}

/** 由序号取雅称：干→岁阳、支→岁名、合成「岁阳岁名」古称 */
export function ganzhiElegant(year) {
  const idx = yearGanzhiIndex(year);
  const y = Math.floor(Number(year));
  if (!idx) {
    return { year, ganzhi: '', suiyang: '', suiming: '', elegant: '', note: '年份无效，无法推算干支雅称。', source: SOURCE_JIA };
  }
  const gan = GAN[idx.gi];
  const zhi = ZHI[idx.zi];
  const ganzhi = gan + zhi;
  const suiyang = SUIYANG[gan];
  const suiming = SUIMING[zhi];
  return {
    year: y,
    ganzhi,
    suiyang,
    suiming,
    elegant: suiyang + suiming,
    note: `${y} 年（${ganzhi}）岁阳「${suiyang}」配岁名「${suiming}」，雅称「${suiyang}${suiming}」。此为《协纪辨方书》卷一甲历所载古代雅称，属文化展示。`,
    source: SOURCE_JIA
  };
}

/** 农历月雅称（配合 YUEYANG/YUEMING 使用；month 1–12，gan 为月干） */
export function monthElegant(month, gan) {
  const m = Number(month);
  const g = GAN.indexOf(String(gan || '').trim());
  if (!Number.isInteger(m) || m < 1 || m > 12) return null;
  const yueyang = g >= 0 ? YUEYANG[GAN[g]] : '';
  const yueming = YUEMING[m];
  return {
    month: m,
    gan: g >= 0 ? GAN[g] : null,
    yueyang,
    yueming,
    elegant: (yueyang || '') + (yueming || ''),
    note: `农历${m}月${g >= 0 ? '（月干' + GAN[g] + '）' : ''}：月阳「${yueyang || '—'}」、月名「${yueming}」，雅称「${(yueyang || '') + yueming}」。属文化展示。`,
    source: SOURCE_JIA
  };
}

/* ------------------------------------------------------------------ *
 * 岁德等起例表
 * ------------------------------------------------------------------ */

/** 岁德：阳干自处（甲德在甲…）、阴干取合（乙德在庚…）。键为年干，值为德神所在天干。 */
const SUI_DE_GAN = Object.freeze({
  '甲': '甲', '乙': '庚', '丙': '丙', '丁': '壬', '戊': '戊',
  '己': '甲', '庚': '庚', '辛': '丙', '壬': '壬', '癸': '戊'
});

/** 岁德合：岁德之合神所在天干（甲年在己、乙年在乙…）。 */
const SUI_DE_HE_GAN = Object.freeze({
  '甲': '己', '乙': '乙', '丙': '辛', '丁': '丁', '戊': '癸',
  '己': '己', '庚': '乙', '辛': '辛', '壬': '丁', '癸': '癸'
});

/** 岁干合：与岁干相合之干（甲己、乙庚、丙辛、丁壬、戊癸，阳干配正，阴干取上一轮）。 */
const GAN_HE = Object.freeze({
  '甲': '己', '乙': '庚', '丙': '辛', '丁': '壬', '戊': '癸',
  '己': '甲', '庚': '乙', '辛': '丙', '壬': '丁', '癸': '戊'
});

/** 天干对应二十四山方（岁德等以干方表述） */
const GAN_FANG = Object.freeze({
  '甲': '甲方', '乙': '乙方', '丙': '丙方', '丁': '丁方', '戊': '中方',
  '己': '中方', '庚': '庚方', '辛': '辛方', '壬': '壬方', '癸': '癸方'
});

/** 地支对应方位（太岁、岁破、大将军等以支方表述） */
const ZHI_FANG = Object.freeze({
  '子': '子方', '丑': '丑方', '寅': '寅方', '卯': '卯方', '辰': '辰方', '巳': '巳方',
  '午': '午方', '未': '未方', '申': '申方', '酉': '酉方', '戌': '戌方', '亥': '亥方'
});

/** 白话方位：统一借 plain-terms.js 的 direction() 转译 */
function modernOf(fang) {
  const d = direction(fang);
  return d && d.modern ? d.modern : String(fang || '未指明');
}

/** 分支：年支 + offset 取地支（如 +5 岁枝德、+6 岁破、+7 大将军通例） */
function zhiAt(zi, offset) {
  return ZHI[((zi + offset) % 12 + 12) % 12];
}

/** 组装一条岁神条目 */
function item(name, fang, verdict, note, source) {
  return { name, fang, modern: modernOf(fang), verdict, note, source };
}

/**
 * 十项岁神（以公历年推年干支，立春换年口径同 calendar.js）。
 * 每项含 name / fang（方位术语）/ modern（白话方位）/ verdict / note / source。
 */
export function suiShen(year) {
  const idx = yearGanzhiIndex(year);
  const y = Math.floor(Number(year));
  if (!idx) {
    return { year, items: [{ name: '太岁', fang: '未指明', modern: '未指明', verdict: '中性', note: '年份无效，无法推算岁神。', source: SOURCE_YILI }] };
  }
  const gan = GAN[idx.gi];
  const zhi = ZHI[idx.zi];

  // 1) 岁德：阳干自处、阴干取合 → 德神所在天干方
  const deGan = SUI_DE_GAN[gan];
  // 2) 岁德合：岁德之合神所在天干方
  const deHeGan = SUI_DE_HE_GAN[gan];
  // 3) 岁干合：与岁干相合之干方（典籍存目）
  const ganHe = GAN_HE[gan];
  // 4) 岁枝德：从太岁向前五辰（年支 +5）（典籍存目）
  const zhiDe = zhiAt(idx.zi, 5);
  // 5) 大将军：取通例「太岁前七辰」（年支 +7，子年→未方）；各书有异
  const daJiangJun = zhiAt(idx.zi, 7);
  // 6) 奏书：取通例「岁支顺行一位」（年支 +1）；各书有异
  const zouShu = zhiAt(idx.zi, 1);
  // 7) 博士：取通例「岁支顺行三位」（年支 +3）；各书有异
  const boShi = zhiAt(idx.zi, 3);
  // 8) 力士：取通例「岁支顺行五位」（年支 +5）；各书有异
  const liShi = zhiAt(idx.zi, 5);
  // 9) 太岁 = 年支方；10) 岁破 = 年支冲方（年支 +6）
  const taiSui = zhi;
  const suiPo = zhiAt(idx.zi, 6);

  const items = [
    item('岁德', GAN_FANG[deGan], '吉',
      `${gan}年岁德在${deGan}方（${modernOf(GAN_FANG[deGan])}）：阳干自处、阴干取合。岁德为岁中德神，主吉。`, SOURCE_YILI),
    item('岁德合', GAN_FANG[deHeGan], '吉',
      `${gan}年岁德合在${deHeGan}方（${modernOf(GAN_FANG[deHeGan])}），为岁德之合神，主吉。`, SOURCE_YILI),
    item('岁干合', GAN_FANG[ganHe], '中性',
      `${gan}年岁干合在${ganHe}方（${modernOf(GAN_FANG[ganHe])}），取与岁干相合之干。《协纪》原文「今历日岁转吉神无此条」，此为典籍存目、非通行历日神煞。`, SOURCE_CUNMU),
    item('岁枝德', ZHI_FANG[zhiDe], '中性',
      `${gan}${zhi}年岁枝德在${zhiDe}方（${modernOf(ZHI_FANG[zhiDe])}），从太岁向前五辰取（年支+5）。《协纪》原文「今历日岁转吉神无此条」，此为典籍存目、非通行历日神煞。`, SOURCE_CUNMU),
    item('大将军', ZHI_FANG[daJiangJun], '中性',
      `${zhi}年大将军在${daJiangJun}方（${modernOf(ZHI_FANG[daJiangJun])}）：取通例「太岁前七辰」（年支+7，子年在未方）。各书起例有异，此为其中一种通例。`, SOURCE_TONG_LI),
    item('奏书', ZHI_FANG[zouShu], '中性',
      `${zhi}年奏书在${zouShu}方（${modernOf(ZHI_FANG[zouShu])}）：取通例「岁支顺行一位」。各书起例有异，此为其中一种通例。`, SOURCE_TONG_LI),
    item('博士', ZHI_FANG[boShi], '中性',
      `${zhi}年博士在${boShi}方（${modernOf(ZHI_FANG[boShi])}）：取通例「岁支顺行三位」。各书起例有异，此为其中一种通例。`, SOURCE_TONG_LI),
    item('力士', ZHI_FANG[liShi], '中性',
      `${zhi}年力士在${liShi}方（${modernOf(ZHI_FANG[liShi])}）：取通例「岁支顺行五位」。各书起例有异，此为其中一种通例。`, SOURCE_TONG_LI),
    item('太岁', ZHI_FANG[taiSui], '中性',
      `${zhi}年太岁在${taiSui}方（${modernOf(ZHI_FANG[taiSui])}），即年支方，为一年之主。`, SOURCE_YILI),
    item('岁破', ZHI_FANG[suiPo], '凶',
      `${zhi}年岁破在${suiPo}方（${modernOf(ZHI_FANG[suiPo])}），即与太岁相冲之方（年支+6）。旧历以岁破方为忌，属民俗文化层说法。`, SOURCE_YILI)
  ];

  return { year: y, items };
}

/** 边界声明：必须在任何使用该模块的界面显著位置或说明中体现 */
export function boundaryNote() {
  return '岁神起例各书有异（大将军、奏书、博士、力士等排布尤其不一），本模块取一种通例并逐项标注；岁干合、岁枝德为《协纪辨方书》卷三·义例一「存目」（原文「今历日岁转吉神无此条」），非通行历日神煞。岁阳/岁名/月阳/月名雅称属文化展示。以上均为民俗文化层，不构成现实决策依据。';
}

/** 具名对象汇总 */
export const Suishen = {
  SUIYANG, SUIMING, YUEYANG, YUEMING,
  yearGanzhiIndex, ganzhiElegant, monthElegant, suiShen, boundaryNote
};

export default Suishen;
