/**
 * qimen-wubuyu.js — 奇门「五不遇时」与「三奇入墓」（据《协纪辨方书》点校本 L16432 烟波钓叟歌）
 *
 * 【原文】「时干来尅日干上，甲日须知时忌庚……」——时干克日干且阴阳同性为五不遇时；
 *   「甲日那堪得未时，丙丁属火火墓戌，六乙临二、星奇临六……亦同凶」——乙奇临坤二、丁奇临乾六为三奇入墓。
 * 均为文化层结构化判定，不构成现实决策依据。
 */

const GAN = '甲乙丙丁戊己庚辛壬癸'.split('');
const WUXING = { '甲':'木','乙':'木','丙':'火','丁':'火','戊':'土','己':'土','庚':'金','辛':'金','壬':'水','癸':'水' };
const YINYANG = { '甲':'阳','乙':'阴','丙':'阳','丁':'阴','戊':'阳','己':'阴','庚':'阳','辛':'阴','壬':'阳','癸':'阴' };
const KE = { '木':'土','土':'水','水':'火','火':'金','金':'木' };

/** 五不遇时：时干克日干且阴阳同性 */
export function wuBuYu(shiGan, dayGan) {
  const sg = String(shiGan || '').charAt(0), dg = String(dayGan || '').charAt(0);
  if (!GAN.includes(sg) || !GAN.includes(dg)) return { hit: false, known: false, note: '干支缺失，五不遇时从略。' };
  const hit = KE[WUXING[sg]] === WUXING[dg] && YINYANG[sg] === YINYANG[dg];
  return {
    hit, known: true, shiGan: sg, dayGan: dg,
    note: hit
      ? `${sg}(${WUXING[sg]}·${YINYANG[sg]})克${dg}(${WUXING[dg]}·${YINYANG[dg]})且阴阳同性，为五不遇时（《协纪》点校本「时干来尅日干上，甲日须知时忌庚」）。`
      : `${sg}与${dg}不成五不遇时。`
  };
}

/** 三奇入墓：乙奇临坤二宫、丁奇（星奇）临乾六宫（火墓戌） */
export function sanQiRuMu(tianPan) {
  if (!Array.isArray(tianPan)) return { hit: false, known: false, items: [], note: '天盘缺失，三奇入墓从略。' };
  const at = (g) => { const e = tianPan.find((x) => x && x.gong === g); return e && e.name !== '—' ? e.name : ''; };
  const items = [];
  if (at(2) === '乙') items.push({ gan: '乙', gong: 2, note: '乙奇临坤二宫，乙木墓于未（坤），为三奇入墓' });
  if (at(6) === '丁') items.push({ gan: '丁', gong: 6, note: '丁奇（星奇）临乾六宫，火墓戌（乾），为三奇入墓' });
  return {
    hit: items.length > 0, known: true, items,
    note: items.length ? items.map((x) => x.note).join('；') + '（《协纪》点校本「六乙临二、星奇临六」）。' : '天盘三奇未临入墓之宫。'
  };
}

export function boundaryNote() {
  return '五不遇时与三奇入墓据《协纪辨方书》点校本烟波钓叟歌判定，属奇门文化层取象，' +
    '吉凶须并看格局与用神，不构成现实决策依据。';
}

export const QimenWubuyu = { wuBuYu, sanQiRuMu, boundaryNote };
export default QimenWubuyu;
