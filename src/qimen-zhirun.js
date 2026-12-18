/**
 * qimen-zhirun.js — 奇门「超神/接气/置闰」判定（《奇门遁甲统宗》卷一）
 *
 * 【依据】docs/协纪原文/奇门统宗-置闰超接与起例.md（中华典藏网点校本逐字录入）：
 *   「符头先到节气未至→超；节气先到符头未到→接」；「置闰在芒种、大雪之后，冬至、夏至之前；
 *   超至九日十日十一日则置闰；三候一终即为接气」。
 * 符头＝甲子、己卯、甲午、己酉（六十甲子中每五日一元之上元首）。
 * 本模块只做「距符头超接天数 + 置闰提示」的结构化判定，局数仍由 qimen.js 72 局表给出。
 * 民俗文化层，非确定性预测，不构成现实决策依据。
 */

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
/** 符头天干地支组合（上元）：甲子、己卯、甲午、己酉 */
const FUTOU = new Set(['甲子','己卯','甲午','己酉']);
const RUN_JIE = ['芒种', '大雪'];   // 置闰节之后
const ER_ZHI = ['冬至', '夏至'];    // 二至之前

/** 六十甲子序号（甲子=0） */
function gzIndex(gan, zhi) {
  for (let i = 0; i < 60; i++) if (i % 10 === gan && i % 12 === zhi) return i;
  return -1;
}
/** 某干支日距最近符头的天数：正=符头已过（超），负=符头未到（接，待符头） */
function daysToFutou(ganIdx, zhiIdx) {
  const idx = gzIndex(ganIdx, zhiIdx);
  if (idx < 0) return null;
  // 向上找最近符头（含当日）：甲子/己卯/甲午/己酉间隔 15 日，故 0-14 天内必有
  for (let d = 0; d < 15; d++) {
    const k = (idx - d + 60) % 60;
    if (FUTOU.has(GAN[k % 10] + ZHI[k % 12])) return d; // d=0 当日即符头，d>0 符头在 d 天前（超 d 日）
  }
  return null;
}

/**
 * @param ctx { jieQi 节气名, jieDay:{gan,zhi} 节气交节日干支, fuDay:{gan,zhi} 用于起局的符头日干支(当前元符头) }
 * @returns { state:'正授'|'超神'|'接气'|'置闰', superDays, note, source }
 */
export function zhiRunOf(ctx = {}) {
  if (!ctx || typeof ctx !== 'object') ctx = {};
  const jq = String(ctx.jieQi || '');
  const jd = ctx.jieDay, fd = ctx.fuDay;
  if (!jd || !fd) return { known: false, note: '节气日/符头日干支缺失，超接从略。' };
  const jgi = GAN.indexOf(String(jd.gan || '').charAt(0));
  const jzi = ZHI.indexOf(String(jd.zhi || '').charAt(0));
  const fgi = GAN.indexOf(String(fd.gan || '').charAt(0));
  const fzi = ZHI.indexOf(String(fd.zhi || '').charAt(0));
  if (jgi < 0 || jzi < 0 || fgi < 0 || fzi < 0) return { known: false, note: '干支无效，超接从略。' };
  const superDays = daysToFutou(jgi, jzi); // 节气日距符头的超日数
  if (superDays == null) return { known: false, note: '符头推算失败，超接从略。' };
  const src = '《奇门遁甲统宗》卷一·论超接之法/置闰法';
  let state, note;
  if (superDays === 0) {
    state = '正授';
    note = `节气「${jq}」交节日恰为符头，为正授（甲己日气交），本日即用本节气上局。`;
  } else if (RUN_JIE.includes(jq)) {
    // 芒种/大雪之后置闰：超 9-11 日则置闰
    state = superDays >= 9 ? '置闰' : '超神';
    note = superDays >= 9
      ? `节气「${jq}」后符头已超 ${superDays} 日（≥9），依「置闰在芒种/大雪后、二至前」当置闰：重复本节气上中下三局（三候），三候终乃接气。`
      : `节气「${jq}」符头先到 ${superDays} 日（未及九日），为超神，用未来节气上局。`;
  } else if (ER_ZHI.includes(jq)) {
    state = superDays >= 9 ? '置闰' : '超神';
    note = superDays >= 9
      ? `节气「${jq}」为二至，符头超 ${superDays} 日，依「二至前置闰」当置闰。`
      : `节气「${jq}」符头先到 ${superDays} 日，超神。`;
  } else {
    // 他节虽超至十日不可置闰
    state = superDays >= 9 ? '超神（不置闰）' : '超神';
    note = `节气「${jq}」符头超 ${superDays} 日；他节虽超至十日亦不可置闰，仍从符头用局。`;
  }
  return { known: true, jieQi: jq, superDays, state, note, source: src };
}

/** 阴阳遁起例歌：节气 → [上,中,下] 三元局数 */
const JU_GE = {
  '冬至':[1,7,4],'惊蛰':[1,7,4],'小寒':[2,8,5],'小暑':[8,2,5],
  '大寒':[3,9,6],'春分':[3,9,6],'大暑':[7,1,4],'秋分':[7,1,4],
  '芒种':[6,3,9],'立秋':[2,5,8],'谷雨':[5,2,8],'小满':[5,2,8],
  '夏至':[9,3,6],'白露':[9,3,6],
  '霜降':[5,8,2],'小雪':[5,8,2],'立春':[8,5,2],'大雪':[4,7,1],
  '清明':[4,1,7],'立夏':[4,1,7],'处暑':[1,4,7],'雨水':[9,6,3],
  '立冬':[6,9,3],'寒露':[6,9,3]
};
export function juGeOf(jieQi, yuan) {
  const ge = JU_GE[String(jieQi || '')];
  if (!ge) return null;
  const i = yuan === '中' ? 1 : yuan === '下' ? 2 : 0;
  return ge[i];
}

export function boundaryNote() {
  return '超神接气置闰据《奇门遁甲统宗》卷一（符头先到为超、节气先到为接、九日以上芒种大雪后置闰），' +
    '并以阴阳二遁起例歌校核三元局数；此为奇门文化层结构化判定，各派起局有异，非确定性预测，不构成现实决策依据。';
}

export const QimenZhiRun = { zhiRunOf, juGeOf, JU_GE, FUTOU, boundaryNote };
export default QimenZhiRun;
