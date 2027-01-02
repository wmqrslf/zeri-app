/**
 * taiyi-he.js — 太乙「阴阳和/不和」与主客胜负倾向（《太乙金镜式经》卷二·推阴阳和不和）
 *
 * 【依据】维基文库四库本《太乙金镜式经》卷二·推阴阳和不和、推太乙运式法：
 *   「下目立正宫为阳，立间神为阴。立阳算得奇为重阳，立阴算得偶为重阴，则不和」；
 *   卷二算例「太乙在九宫，大义为天目：后大义一算，地主八算，和德三，高丛四，计得十六」——
 *   自证「大义=间神计1；地主(子/八宫)、和德(艮/三宫)、高丛(卯/四宫)=正宫计本数」，
 *   故正宫/间神须按十六神环区分（不可把艮巽坤乾四维一概当间神）；
 *   「太乙在阳宫算得奇者为重阳之数，八三四九为阳宫；太乙阴宫算得偶者为重阴之数，二七六一为阴宫，皆不和」；
 *   阳数十一、十三、十七、十九、三十一、三十三、三十七、三十九；阴数二十二、二十四、二十六、二十八；
 *   上和十四、十八、三十三；次和二十三、二十九、三十二；下和十二、十六、二十七、三十四、三十八；
 *   「太乙天目立阴阳位，算阳多者利为客，阴多者利为主」。
 * 【两源异文】《古今图书集成》689–696卷时计立成中「主算十二」三例（阴14、阴57、阳60局）
 *   均标「上和」，与卷二王希明表「十二…为下和」不合；本模块维持卷二原表，如实标注异文不臆改。
 *   卷三「立成胜败铃」表格网页OCR行列错位，不臆造录入，标注待考。
 * 民俗文化层，非确定性预测，不构成现实决策依据。
 */

import { SEQ16, shenFromText } from './taiyi-zhusuan.js';

const YANG_GONG = [8,3,4,9];
const YIN_GONG = [2,7,6,1];
const YANG_NUMS = [11,13,17,19,31,33,37,39];
const YIN_NUMS = [22,24,26,28];
const SHANG_HE = [14,18,33], CI_HE = [23,29,32], XIA_HE = [12,16,27,34,38];
// 正宫/间神：按卷二「推太乙运式法」算例自证的十六神环
const JIAN_SHEN = SEQ16.filter(s => s.jian).flatMap(s => [s.n, s.zhi]);
const ZHENG_SHEN = SEQ16.filter(s => !s.jian).flatMap(s => [s.n, s.zhi]);
export const HETERODOXY_12 = '《古今图书集成》689–696卷时计立成阴14、阴57、阳60局「主算十二」标「上和」；' +
  '《太乙金镜式经》卷二王希明表作「十二…为下和」。本模块从卷二原表，异文并存待考。';

/**
 * @param ctx { taiyiGong 太乙宫数, tianMu 天目神名, xiaMu 下目(文昌)神名, zhuSuan 主算, keSuan 客算 }
 */
export function yinYangHe(ctx = {}) {
  if (!ctx || typeof ctx !== 'object') ctx = {};
  const g = Number(ctx.taiyiGong);
  const zhu = Number(ctx.zhuSuan), ke = Number(ctx.keSuan);
  if (!Number.isFinite(g) || !Number.isFinite(zhu) || !Number.isFinite(ke)) {
    return { known: false, note: '太乙宫或主客算缺失，和否从略。' };
  }
  const gongYY = YANG_GONG.includes(g) ? '阳' : YIN_GONG.includes(g) ? '阴' : '中';
  const xiaRaw = String(ctx.xiaMu || ctx.tianMu || '');
  const xiaMu = shenFromText(xiaRaw) || xiaRaw;
  const xiaYY = JIAN_SHEN.includes(xiaMu) ? '阴' : ZHENG_SHEN.includes(xiaMu) ? '阳' : '待考'; // 下目立间神为阴、正宫为阳
  const isOdd = (n) => Math.abs(n) % 2 === 1;
  const src = '《太乙金镜式经》卷二·推阴阳和不和';

  // 下目重阳/重阴不和：立阳算奇为重阳、立阴算偶为重阴
  let xiaState = '和';
  if (xiaYY === '阳' && isOdd(zhu)) xiaState = '重阳（不和）';
  else if (xiaYY === '阴' && !isOdd(zhu)) xiaState = '重阴（不和）';
  else if (xiaYY === '待考') xiaState = '待考（下目正宫/间神未定）';
  // 太乙宫重阳/重阴不和
  let taiyiState = '和';
  if (gongYY === '阳' && isOdd(zhu)) taiyiState = '重阳（不和）';
  else if (gongYY === '阴' && !isOdd(zhu)) taiyiState = '重阴（不和）';

  // 和之等级（按主算/客算查表）
  const gradeOf = (n) => SHANG_HE.includes(n) ? '上和' : CI_HE.includes(n) ? '次和' : XIA_HE.includes(n) ? '下和' : '常';
  const zhuHe = gradeOf(zhu), keHe = gradeOf(ke);
  const isYangNum = (n) => YANG_NUMS.includes(n);
  const isYinNum = (n) => YIN_NUMS.includes(n);

  // 利主/利客：算阳多者利为客，阴多者利为主
  const yangCount = (isYangNum(zhu) ? 1 : 0) + (isYangNum(ke) ? 1 : 0);
  const yinCount = (isYinNum(zhu) ? 1 : 0) + (isYinNum(ke) ? 1 : 0);
  const li = yangCount > yinCount ? '客' : yinCount > yangCount ? '主' : '未分';

  const he = xiaState.includes('不和') || taiyiState.includes('不和') ? '不和'
    : xiaState.includes('待考') ? '待考' : '和';
  return {
    known: true, taiyiGong: g, gongYinYang: gongYY, xiaMu, xiaYinYang: xiaYY,
    zhuSuan: zhu, keSuan: ke, zhuHe, keHe, he, xiaState, taiyiState,
    benefit: li, source: src,
    note: `太乙${g}宫（${gongYY}）、下目${xiaMu || '—'}（${xiaYY}）；主算${zhu}${zhuHe}、客算${ke}${keHe}；` +
      `下目${xiaState}、太乙${taiyiState}，整体${he}；${li === '未分' ? '主客未分' : '算' + (li === '客' ? '阳多利客' : '阴多利主')}。` +
      (zhu === 12 ? '【异文：主算十二，卷二作下和，《集成》立成阴14/阴57/阳60局作上和】' : ''),
    caveats: '卷三「立成胜败铃」表格网页OCR错位（判语格数与胜负格数不符），本模块不据错位表定胜负，只按卷二原文的和/不和与利主利客判定，其余待考。' +
      ' ' + HETERODOXY_12
  };
}

export function boundaryNote() {
  return '太乙阴阳和否据《太乙金镜式经》卷二·推阴遁和不和逐字实现（重阳/重阴不和、上中下和、算阳多利客阴多利主）；' +
    '正宫/间神按卷二运式法算例（大义间神1、和德艮正宫3）区分；' +
    '卷三立成胜败铃网页OCR错位未录入、主算十二两源异文并存，胜负细判待考。民俗文化层，非确定性预测，不构成现实决策依据。';
}

export const TaiyiHe = { yinYangHe, boundaryNote, YANG_GONG, YIN_GONG, YANG_NUMS, YIN_NUMS, SHANG_HE, CI_HE, XIA_HE, HETERODOXY_12 };
export default TaiyiHe;
