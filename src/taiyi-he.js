/**
 * taiyi-he.js — 太乙「阴阳和/不和」与主客胜负倾向（《太乙金镜式经》卷二·推阴遁和不和）
 *
 * 【依据】docs/协纪原文/太乙金镜式经-起局立成摘录.md 及卷二原文：
 *   「下目立正宫为阳，立间神为阴。立阳算得奇为重阳，立阴算得偶为重阴，则不和」；
 *   「太乙在阳宫算得奇者为重阳之数，八三四九为阳宫；太乙阴宫算得偶者为重阴之数，二七六一为阴宫，皆不和」；
 *   阳数十一、十三、十七、十九、三十一、三十三、三十七、三十九；阴数二十二、二十四、二十六、二十八；
 *   上和十四、十八、三十三；次和二十三、二十九、三十二；下和十二、十六、二十七、三十四、三十八；
 *   「太乙天目立阴阳位，算阳多者利为客，阴多者利为主」。
 * 卷三「立成胜败铃」表格网页OCR行列错位，不臆造录入，标注待考。
 * 民俗文化层，非确定性预测，不构成现实决策依据。
 */

const YANG_GONG = [8,3,4,9];
const YIN_GONG = [2,7,6,1];
const YANG_NUMS = [11,13,17,19,31,33,37,39];
const YIN_NUMS = [22,24,26,28];
const SHANG_HE = [14,18,33], CI_HE = [23,29,32], XIA_HE = [12,16,27,34,38];
// 十六神：正宫（支）与间神（四维艮巽坤乾）区分——下目立正宫为阳、间神为阴
const JIAN_SHEN = ['艮','巽','坤','乾']; // 间神（四维）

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
  const xiaMu = String(ctx.xiaMu || ctx.tianMu || '');
  const xiaYY = JIAN_SHEN.includes(xiaMu) ? '阴' : '阳'; // 下目立间神为阴、正宫为阳
  const isOdd = (n) => Math.abs(n) % 2 === 1;
  const src = '《太乙金镜式经》卷二·推阴遁和不和';

  // 下目重阳/重阴不和：立阳算奇为重阳、立阴算偶为重阴
  let xiaState = '和';
  if (xiaYY === '阳' && isOdd(zhu)) xiaState = '重阳（不和）';
  else if (xiaYY === '阴' && !isOdd(zhu)) xiaState = '重阴（不和）';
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

  const he = xiaState.includes('不和') || taiyiState.includes('不和') ? '不和' : '和';
  return {
    known: true, taiyiGong: g, gongYinYang: gongYY, xiaMu, xiaYinYang: xiaYY,
    zhuSuan: zhu, keSuan: ke, zhuHe, keHe, he, xiaState, taiyiState,
    benefit: li, source: src,
    note: `太乙${g}宫（${gongYY}）、下目${xiaMu || '—'}（${xiaYY}）；主算${zhu}${zhuHe}、客算${ke}${keHe}；` +
      `下目${xiaState}、太乙${taiyiState}，整体${he}；${li === '未分' ? '主客未分' : '算' + (li === '客' ? '阳多利客' : '阴多利主')}。`,
    caveats: '卷三「立成胜败铃」表格网页OCR行列错位（判语格数与胜负格数不符），本模块不据错位表定胜负，只按卷二原文的和/不和与利主利客判定，其余待考。'
  };
}

export function boundaryNote() {
  return '太乙阴阳和否据《太乙金镜式经》卷二·推阴遁和不和逐字实现（重阳/重阴不和、上中下和、算阳多利客阴多利主）；' +
    '卷三立成胜败铃网页OCR错位未录入，胜负细判待考。民俗文化层，非确定性预测，不构成现实决策依据。';
}

export const TaiyiHe = { yinYangHe, boundaryNote };
export default TaiyiHe;
