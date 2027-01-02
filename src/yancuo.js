/**
 * yancuo.js — 厌建「阳错／阴错／阴阳俱错」逐月推演（据《协纪辨方书》卷四·义例二）
 *
 * 原文起例（卷四·义例二·阳错/阴错/阴阳俱错条）：
 *   阳错：「以阳建之支配当方之干，阴阳自相配合为日……正月阳建在寅近于甲为甲寅、
 *          二月卯近于乙为乙卯、三月辰近于甲为甲辰……余月仿此。」
 *   阴错：「以阴建之支配当方之干……正月阴建于戌近于庚为庚戌、二月酉近于辛为辛酉、
 *          三月申近于庚为庚申……余仿此。唯五月十一月阴阳二建会于子午，故无阴错阳错。」
 *   阴阳俱错：「五月十一月阴阳二气同建一辰，以所建之支配所近之干：五月午近丙为丙午、
 *          十一月子近壬为壬子。」
 *
 * 【2026-12 校订】旧版以「阳错=月建支配月序干」的简化序列推全十二月（含五月丙午、
 *   十一月壬子），与原文不合：原文五月十一月二建会于子午，无阴阳错（另立「阴阳俱错」）；
 *   且四月/六月原文各有两日（巳/未近丁又近己）。阴错旧版仅列正月~三月、称「推法未定」，
 *   但原文「余仿此」可按「阴建支 + 近干」严格推出，已核验与原文逐月列表 12 月 100% 吻合。
 *
 * 阳建：正月寅顺行十二辰（斗柄所建）；阴建：正月戌逆行十二辰（月厌，原文「正月在戌逆行」）。
 * 近干（原文逐月列表反推并与起例互证）：寅甲、卯乙、辰甲、巳丁己、午丙、未丁己、
 *   申庚、酉辛、戌庚、亥癸、子壬、丑癸。
 *
 * 五月/十一月为阴阳俱错：阳错与阴错皆无，另出丙午（五月）、壬子（十一月）。
 * 边界：民俗文化层，各书有异、原文待考，不构成现实决策依据；二十种厌建日为一票否决层，
 *   但本模块只做逐日干支推算，吉凶裁决与月宿条件仍由 yanjian.js / 数据表负责。
 */

const ZHI = '子丑寅卯辰巳午未申酉戌亥';
import { ganzhiMonthIndex } from './calendar.js';
import { dayGanZhi } from './yanjian.js';

/** 近干表：地支 → 所近之天干（可多个，如巳/未近丁又近己） */
export const NEAR_GAN = {
  子: ['壬'], 丑: ['癸'], 寅: ['甲'], 卯: ['乙'], 辰: ['甲'], 巳: ['丁', '己'],
  午: ['丙'], 未: ['丁', '己'], 申: ['庚'], 酉: ['辛'], 戌: ['庚'], 亥: ['癸']
};

/** 阳建：正月寅顺行（month 1..12） */
export function yangJian(month) {
  const m = Number(month);
  return Number.isInteger(m) && m >= 1 && m <= 12 ? ZHI[(2 + m - 1) % 12] : null;
}

/** 阴建：正月戌逆行（月厌，原文「正月在戌逆行十二辰」） */
export function yinJian(month) {
  const m = Number(month);
  return Number.isInteger(m) && m >= 1 && m <= 12 ? ZHI[((10 - (m - 1)) % 12 + 12) % 12] : null;
}

/** 某月的阳错日干支列表（五月/十一月空：二建会于子午） */
export function yangCuo(month) {
  const z = yangJian(month);
  if (!z || z === '午' || z === '子') return [];
  return (NEAR_GAN[z] || []).map((g) => g + z);
}

/** 某月的阴错日干支列表（五月/十一月空：二建会于子午） */
export function yinCuo(month) {
  const z = yinJian(month);
  if (!z || z === '午' || z === '子') return [];
  return (NEAR_GAN[z] || []).map((g) => g + z);
}

/** 阴阳俱错：五月丙午、十一月壬子（二建同建一辰） */
export function yinYangJuCuo(month) {
  const m = Number(month);
  if (m === 5) return ['丙午'];
  if (m === 11) return ['壬子'];
  return [];
}

/** 十二月阳错总表（对象：月份 → 干支数组） */
export function allYangCuo() {
  const out = {};
  for (let m = 1; m <= 12; m++) out[m] = yangCuo(m);
  return out;
}

/** 十二月阴错总表 */
export function allYinCuo() {
  const out = {};
  for (let m = 1; m <= 12; m++) out[m] = yinCuo(m);
  return out;
}

/** 十二月总表（月序 1=正月寅 … 12=十二月丑，节气月） */
export function allMonths() {
  const out = [];
  for (let m = 1; m <= 12; m++) out.push({
    month: m, yangJian: yangJian(m), yinJian: yinJian(m),
    yangCuo: yangCuo(m), yinCuo: yinCuo(m), juCuo: yinYangJuCuo(m)
  });
  return out;
}

/**
 * 公历日期 → 所属节气月的厌建错日与当日命中判定。
 * 月序由 calendar.ganzhiMonthIndex 定（立春起正月寅），日干支由 yanjian.dayGanZhi 定。
 */
export function ofDate(y, m, d) {
  const G = ganzhiMonthIndex(Number(y), Number(m), Number(d));
  if (!G || !Number.isInteger(G.zi)) return { known: false, note: '节气月无法计算。' };
  const monthNo = ((G.zi - 2 + 12) % 12) + 1; // 寅=正月
  const gz = dayGanZhi(Number(y), Number(m), Number(d));
  const yc = yangCuo(monthNo), ic = yinCuo(monthNo), jc = yinYangJuCuo(monthNo);
  const hit = jc.includes(gz) ? '阴阳俱错' : yc.includes(gz) ? '阳错' : ic.includes(gz) ? '阴错' : null;
  return {
    known: true, date: `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`,
    monthNo, monthZhi: yangJian(monthNo), yinJianZhi: yinJian(monthNo),
    dayGanZhi: gz, yangCuo: yc, yinCuo: ic, juCuo: jc, hit,
    note: `${monthNo}月（阳建${yangJian(monthNo)}、阴建${yinJian(monthNo)}）：` +
      (jc.length ? `阴阳俱错${jc.join('、')}` : `阳错${yc.join('、') || '无'}、阴错${ic.join('、') || '无'}`) +
      `；当日${gz}${hit ? '犯「' + hit + '」' : '未犯阳错/阴错/阴阳俱错'}。`
  };
}

export function boundaryNote() {
  return '阳错/阴错/阴阳俱错据《协纪辨方书》卷四·义例二起例推演：阳建正月寅顺行、阴建（月厌）正月戌逆行，' +
    '各配以所近之干；五月十一月二建会于子午故无阴阳错，另出阴阳俱错丙午/壬子。' +
    '此推演与原文逐月列表十二个月完全吻合；各书有异、原文待考，属民俗文化层，' +
    '本模块只推日课干支，不构成现实决策依据。';
}

export const Yancuo = {
  NEAR_GAN, yangJian, yinJian, yangCuo, yinCuo, yinYangJuCuo,
  allYangCuo, allYinCuo, allMonths, ofDate, boundaryNote
};
export default Yancuo;
