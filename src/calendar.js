/**
 * calendar.js — 历法引擎（公历/农历/干支/节气/建除/黄黑道/二十八宿/真太阳时）
 * 全部基于 astro.js 的天文结果，纯函数。
 */

import {
  jdn, dateFromJdn, jdUT, dateFromJD, solarTermsUT, newMoonUT,
  kFromJDUT, localDateFromJD, localMidnightJD, CHINA_TZ,
  equationOfTime as astroEquationOfTime, trueSolarOffsetMinutes as astroTrueSolarOffset,
  solarTermsByMode
} from './astro.js';

// 精确均时差/真太阳时校正由 astro.js（Meeus ch.28）提供，此处 re-export 保持 API 兼容
export const equationOfTime = astroEquationOfTime;
export const trueSolarOffsetMinutes = astroTrueSolarOffset;

export const GAN = '甲乙丙丁戊己庚辛壬癸';
export const ZHI = '子丑寅卯辰巳午未申酉戌亥';
export const ZHI_ANIMALS = '鼠牛虎兔龙蛇马羊猴鸡狗猪';
export const JIANGSHU = ['建', '除', '满', '平', '定', '执', '破', '危', '成', '收', '开', '闭'];
export const HUANGDAO = ['青龙', '明堂', '天刑', '朱雀', '金匮', '天德', '白虎', '玉堂', '天牢', '玄武', '司命', '勾陈'];
export const XIU = ['角', '亢', '氐', '房', '心', '尾', '箕', '斗', '牛', '女', '虚', '危', '室', '壁', '奎', '娄', '胃', '昴', '毕', '觜', '参', '井', '鬼', '柳', '星', '张', '翼', '轸'];
export const XIU_ANIMAL = ['蛟', '龙', '貉', '兔', '狐', '虎', '豹', '獬', '牛', '蝠', '鼠', '燕', '猪', '貐', '狼', '狗', '雉', '鸡', '乌', '猴', '猿', '犴', '羊', '獐', '马', '鹿', '蛇', '蚓'];
export const XIU_YAO = ['木', '金', '土', '日', '月', '火', '水']; // 七曜，二十八宿逐宿循环

const cnNum = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
export function cnNumber(n) {
  if (n <= 10) return cnNum[n];
  if (n < 20) return '十' + cnNum[n - 10];
  if (n < 100) return cnNum[Math.floor(n / 10)] + '十' + (n % 10 ? cnNum[n % 10] : '');
  return String(n);
}

/** 干支序号 → 名称 */
export function ganName(i) { return GAN[((i % 10) + 10) % 10]; }
export function zhiName(i) { return ZHI[((i % 12) + 12) % 12]; }
export function ganzhiName(gi, zi) { return ganName(gi) + zhiName(zi); }

/** 公历日 → 日干支序号（JDN 偏移，可验证） */
export function dayGanzhiIndex(y, m, d) {
  const j = jdn(y, m, d);
  // 1949-10-01 甲子? 用已知锚点：2000-01-07 为甲子日（学界常用校验点）
  const anchor = jdn(2000, 1, 7); // 甲子日
  const delta = j - anchor;
  return { gi: ((delta % 10) + 10) % 10, zi: ((delta % 12) + 12) % 12 };
}

/** 该公历日处于哪一「节」月（节气月，正月=寅月） */
export function ganzhiMonthIndex(y, m, d, tz = CHINA_TZ) {
  // 月建：以「节」为界。立春(索引0)前一日属丑月(上一年的十二月)。
  // 节索引：0立春=寅月,1惊蛰=卯月,2清明=辰月,3立夏=巳月,4芒种=午月,5小暑=未月,
  //         6立秋=申月,7白露=酉月,8寒露=戌月,9立冬=亥月,10大雪=子月,11小寒=丑月
  const jdLocalNoon = jdUT(y, m, d, 12);
  // 取前后两年节气，找到最后一个已过的「节」
  const terms = [...solarTermsUT(y - 1), ...solarTermsUT(y), ...solarTermsUT(y + 1)];
  // terms 中每 2 个索引里偶数索引是「节」(0立春,2惊蛰,...22大雪)，奇数索引是「中气」
  let bestIndex = null; let bestJD = -Infinity;
  for (let yy = y - 1; yy <= y + 1; yy++) {
    const arr = solarTermsUT(yy);
    for (let i = 0; i < 24; i += 2) { // 只取节
      const jdLocal = arr[i] + tz / 24;
      if (jdLocal <= jdLocalNoon && jdLocal > bestJD) { bestJD = jdLocal; bestIndex = i; }
    }
  }
  // i=0 立春 → 寅月(地支2)；i=2 惊蛰→卯月(3)... i=22 大雪→子月(0)
  const monthZhi = bestIndex === null ? 2 : ((bestIndex / 2 + 2) % 12);
  // 月干：年干五虎遁（寅月起丙寅/戊寅/庚寅/壬寅/甲寅）
  const yearGan = ganzhiYearIndex(y, m, d, tz).gi;
  // 五虎遁：甲己→丙寅,乙庚→戊寅,丙辛→庚寅,丁壬→壬寅,戊癸→甲寅
  const firstGan = [2, 4, 6, 8, 0][yearGan % 5]; // 寅月月干
  const monthGan = (firstGan + ((monthZhi - 2 + 12) % 12)) % 10;
  return { gi: monthGan, zi: monthZhi };
}

/** 年干支（以立春为界） */
export function ganzhiYearIndex(y, m, d, tz = CHINA_TZ) {
  const lichunUT = solarTermsUT(y)[0] + tz / 24;
  const thisNoon = jdUT(y, m, d, 12);
  const year = thisNoon < lichunUT ? y - 1 : y;
  const gi = ((year - 4) % 10 + 10) % 10;
  const zi = ((year - 4) % 12 + 12) % 12;
  return { gi, zi, year };
}

/** 二十八宿配日：以已知锚点推算。2000-01-07 甲子日为「危」宿（通书常用校验点），逐日顺行。 */
export function xiuIndex(y, m, d) {
  const anchor = jdn(2000, 1, 7); // 危宿
  const anchorXiu = 11; // 危
  const delta = jdn(y, m, d) - anchor;
  return ((anchorXiu + delta) % 28 + 28) % 28;
}

/** 黄道黑道十二神起例（据《协纪辨方书》卷七·考原定本，流芳阁点校本 2026-12-13 校订）
 *  考原：「寅申青龙起子、卯酉起寅、辰戌起辰、巳亥起午、子午起申、丑未起戌，顺行十二辰。」
 *  即青龙起始日支由月建地支所属组决定，非"青龙起月建"。
 *  【校订】旧实现 (dayZhi - monthZhi) 把寅月子日算作司命，与定本（寅月起子、子日青龙）不符。
 */
export function huangdaoIndex(monthZhi, dayZhi) {
  const m = ((monthZhi % 12) + 12) % 12;
  // 月支 → 青龙起始日支：寅申→子、卯酉→寅、辰戌→辰、巳亥→午、子午→申、丑未→戌
  const START = { 2:0, 8:0, 3:2, 9:2, 4:4, 10:4, 5:6, 11:6, 0:8, 6:8, 1:10, 7:10 };
  const start = START[m] != null ? START[m] : m; // 缺表时回落旧口径
  return (((dayZhi - start) % 12) + 12) % 12;
}

/** 建除十二神：月建地支同支之日为「建」，顺行。 */
export function jiangshuIndex(monthZhi, dayZhi) {
  return ((dayZhi - monthZhi) % 12 + 12) % 12;
}

/** "YYYY-MM-DD" 字符串 → {y,m,d} */
export function parseISO(s) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s).trim());
  if (!m) throw new Error('日期格式应为 YYYY-MM-DD');
  return { y: +m[1], m: +m[2], d: +m[3] };
}
export function iso(y, m, d) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/**
 * 农历推算（无中气置闰，以中国标准时 UTC+8 为准）
 * 返回 {year, month, day, isLeap, monthCN, dayCN, gongli}
 */
const LunarInfoCache = new Map();
function lunarYearInfo(year) {
  if (LunarInfoCache.has(year)) return LunarInfoCache.get(year);
  // 正月朔 = 冬至（含冬至之月）后的第二个朔。冬至索引为 21（0=立春…21=冬至）。
  const prevWinter = solarTermsUT(year - 1)[21] + 8 / 24; // 上年冬至（本地时刻）
  let k = kFromJDUT(prevWinter - 8 / 24);
  // 找到含冬至的那个朔（其朔 ≤ 冬至 < 下一朔）
  while (newMoonUT(k) > prevWinter) k--;
  while (newMoonUT(k + 1) <= prevWinter) k++;
  // 其后第二个朔即正月朔
  k += 2;
  const firstMonth = newMoonUT(k);
  // 该年从 firstMonth 起，到次年 firstMonth 前，共 12/13 个朔望月
  const months = [];
  let kk = k;
  const nextYearTerms = solarTermsUT(year + 1);
  // 下一年正月朔：该年冬至后第二个朔
  const thisWinter = solarTermsUT(year)[21] + 8 / 24;
  let nk = kFromJDUT(thisWinter - 8 / 24);
  while (newMoonUT(nk) > thisWinter) nk--;
  while (newMoonUT(nk + 1) <= thisWinter) nk++;
  nk += 2;
  const end = newMoonUT(nk);
  while (kk < nk) {
    const start = newMoonUT(kk);
    const stop = newMoonUT(kk + 1);
    // 该朔望月是否含「中气」：节气索引 1,3,5,...,23 为中气
    const midTerms = [solarTermsUT(year - 1), solarTermsUT(year), solarTermsUT(year + 1)];
    let hasZhongqi = false;
    for (const arr of midTerms) {
      for (let i = 1; i < 24; i += 2) {
        const t = arr[i] + 8 / 24;
        if (t >= start && t < stop) { hasZhongqi = true; break; }
      }
      if (hasZhongqi) break;
    }
    months.push({ k: kk, start, stop, hasZhongqi });
    kk++;
    if (kk - k > 14) break; // 防御
  }
  // 置闰：两个冬至之间的月数若为13，则第一个不含中气的月为闰月（闰前一月号）
  let leapAt = -1;
  if (months.length === 13) {
    const idx = months.findIndex((mm, i) => i > 0 && !mm.hasZhongqi);
    if (idx >= 0) leapAt = idx;
  }
  const info = { year, firstMonth, months, leapAt };
  LunarInfoCache.set(year, info);
  return info;
}

export function lunarFromDate(y, m, d, tz = CHINA_TZ) {
  const jdNoon = jdUT(y, m, d, 12);
  // 跨年查找：可能是 y-1 农历年的末尾
  for (const yy of [y - 1, y]) {
    const info = lunarYearInfo(yy);
    for (let i = 0; i < info.months.length; i++) {
      const mo = info.months[i];
      const startLocal = mo.start + tz / 24;
      const stopLocal = mo.stop + tz / 24;
      if (jdNoon >= startLocal && jdNoon < stopLocal) {
        let monthNum, isLeap = false;
        if (info.leapAt < 0) {
          monthNum = i + 1;
        } else if (i === info.leapAt) {
          monthNum = i; isLeap = true;
        } else if (i > info.leapAt) {
          monthNum = i;
        } else {
          monthNum = i + 1;
        }
        const lunarDay = Math.floor(jdNoon - startLocal) + 1;
        return {
          year: yy, month: monthNum, day: lunarDay, isLeap,
          monthCN: (isLeap ? '闰' : '') + (monthNum === 1 ? '正' : cnNumber(monthNum)) + '月',
          dayCN: lunarDay === 1 ? '初一' : lunarDay <= 10 ? '初' + cnNumber(lunarDay) : lunarDay <= 19 ? '十' + cnNumber(lunarDay - 10) : lunarDay <= 29 ? cnNumber(Math.floor(lunarDay / 10)) + '十' + (lunarDay % 10 ? cnNumber(lunarDay % 10) : '') : '三十'
        };
      }
    }
  }
  return null;
}

/** 计算某公历日的完整择日基础信息 */
export function dayInfo(y, m, d, options = {}) {
  const { tz = CHINA_TZ, longitude = 120, trueSolarTime = false, ziMode = 'ziZheng', termMode = 'dingqi' } = options;
  const termsForYear = (yy) => solarTermsByMode(yy, termMode);
  const info = lunarFromDate(y, m, d, tz);
  const yG = ganzhiYearIndex(y, m, d, tz);
  const mG = ganzhiMonthIndex(y, m, d, tz);

  // 子初换日精确判定：真太阳时 ≥ 23:00 时日柱进一位（次日子时）
  let dayY = y, dayM = m, dayD = d;
  let correctedHour = null;
  const hourOpt = options.hour != null ? Number(options.hour) : null;
  if (hourOpt != null) {
    correctedHour = hourOpt;
    if (trueSolarTime && longitude != null) {
      correctedHour += trueSolarOffsetMinutes(longitude, jdUT(y, m, d, hourOpt)) / 60;
    }
    if (ziMode === 'ziChu' && correctedHour >= 23) {
      const next = dateFromJdn(jdn(y, m, d) + 1);
      dayY = next.y; dayM = next.m; dayD = next.d;
    }
  }
  const dG = dayGanzhiIndex(dayY, dayM, dayD);
  const ji = jiangshuIndex(mG.zi, dG.zi);
  const hi = huangdaoIndex(mG.zi, dG.zi);
  const xi = xiuIndex(y, m, d);

  // 节气（当天是否有节气交接，以及当天是否为某节气前一日——四离四绝用）
  let jieqi = null;
  let jieqiEve = null;
  const TERM_NAMES = ['立春', '雨水', '惊蛰', '春分', '清明', '谷雨', '立夏', '小满', '芒种', '夏至', '小暑', '大暑', '立秋', '处暑', '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪', '冬至', '小寒', '大寒'];
  for (let yy = y - 1; yy <= y + 1; yy++) {
    const arr = termsForYear(yy);
    for (let i = 0; i < 24; i++) {
      const local = dateFromJD(arr[i] + tz / 24);
      if (local.y === y && local.m === m && local.d === d) {
        jieqi = { name: TERM_NAMES[i], index: i, isJie: i % 2 === 0, ut: dateFromJD(arr[i]) };
      }
      // 节气前一日：若节气的本地日期 = 当天 + 1，则当天为该节气之前一日
      const eve = dateFromJD(arr[i] + tz / 24 - 1);
      if (eve.y === y && eve.m === m && eve.d === d) {
        jieqiEve = { name: TERM_NAMES[i], index: i };
      }
    }
  }

  // 真太阳时校正说明
  const jdNoon = jdUT(y, m, d, 12);
  const solaOffset = trueSolarOffsetMinutes(longitude, jdNoon);
  // 时辰边界换日策略：子初换日(23:00) vs 子正换日(00:00)；传入 hour 时日柱可精确进至次日。
  let dayGanzhiNote = '';
  if (ziMode === 'ziChu') dayGanzhiNote = hourOpt != null
    ? `子初换日模式：真太阳时 ${correctedHour != null ? correctedHour.toFixed(2) : hourOpt} 时，日柱已按${correctedHour >= 23 ? '次日' : '当日'}计（23:00 起算次日）`
    : '子初换日模式：23:00–24:00 已属次日日柱（列表按公历日给，晚子时请传入 hour 精算）';
  else dayGanzhiNote = '子正换日模式：以 00:00 为日界';

  return {
    solar: { y, m, d, iso: iso(y, m, d), ganzhiDate: { y: dayY, m: dayM, d: dayD }, correctedHour },
    lunar: info,
    ganzhi: {
      year: { gi: yG.gi, zi: yG.zi, name: ganzhiName(yG.gi, yG.zi), year: yG.year, animal: ZHI_ANIMALS[yG.zi] },
      month: { gi: mG.gi, zi: mG.zi, name: ganzhiName(mG.gi, mG.zi) },
      day: { gi: dG.gi, zi: dG.zi, name: ganzhiName(dG.gi, dG.zi) }
    },
    jianshu: { index: ji, name: JIANGSHU[ji] },
    huangdao: { index: hi, name: hi % 2 === 0 ? '黄道' : '黑道', shen: HUANGDAO[hi] },
    xiu: { index: xi, name: XIU[xi], animal: ['角', '亢', '氐', '房', '心', '尾', '箕'][0], yao: XIU_YAO[xi % 7], animalName: XIU_ANIMAL[xi] },
    jieqi,
    jieqiEve,
    trueSolar: { enabled: trueSolarTime, offsetMinutes: solaOffset, longitude },
    notes: [dayGanzhiNote, termMode === 'pingqi' ? '平气法节气（古法，供典籍复原对照）' : '定气法节气（今法，默认）'],
    meta: { engine: '协纪历法引擎 v1', tz, termMode }
  };
}
