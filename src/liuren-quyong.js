/**
 * liuren-quyong.js — 大六壬「四课取用」完整规则（《注解大六壬指南》卷一·心印赋）
 *
 * 【依据】docs/协纪原文/大六壬指南-心印赋课式判定摘录.md（中华典藏网点校本逐字录入）：
 *   贼克（元首/重审）→ 比用 → 涉害（见机/察微）→ 遥克（蒿矢/弹射）→ 昴星 → 别责 → 八专 → 伏吟/返吟。
 * 输入四课（每课 [上神, 下神]）、日干、日支、天盘（地支→上神），返回发用（初传地支）与课式名。
 * 民俗文化层，非确定性预测，不构成现实决策依据。
 */

const ZHI = '子丑寅卯辰巳午未申酉戌亥'.split('');
const YANG_GAN = ['甲','丙','戊','庚','壬'];
const YANG_ZHI = ['子','寅','辰','午','申','戌'];
const MENG = ['寅','申','巳','亥'];   // 孟神：见机
const ZHONG = ['子','午','卯','酉'];  // 仲神：察微
const GAN_HE = { '甲':'己','己':'甲','乙':'庚','庚':'乙','丙':'辛','辛':'丙','丁':'壬','壬':'丁','戊':'癸','癸':'戊' };
const SANHE_QIAN = { '酉':'丑','丑':'巳','未':'亥','亥':'卯','卯':'未','巳':'酉' }; // 三合前一位：酉日丑、丑日巳、未日亥…

const el = (z) => ({ '子':'水','丑':'土','寅':'木','卯':'木','辰':'土','巳':'火','午':'火','未':'土','申':'金','酉':'金','戌':'土','亥':'水' })[z] || '';
const ke = (from, to) => ({ '木':'土','土':'水','水':'火','火':'金','金':'木' })[from] === to; // from 克 to

/**
 * @param ctx { siKe: {一课:[上,下],二课,三课,四课}, dayGan, dayZhi, tianPan:{地支:上神}, isFuYin, isFanYin }
 */
export function quYong(input = {}) {
  const ctx = input && typeof input === 'object' ? input : {};
  const { siKe, dayGan, dayZhi, tianPan } = ctx;
  if (!siKe || !dayGan || !dayZhi) return { known: false, note: '四课或日干支缺失，取用从略。' };
  const kes = [siKe['一课'], siKe['二课'], siKe['三课'], siKe['四课']].filter(Array.isArray);
  const isYangDay = YANG_GAN.includes(dayGan);
  const src = '《注解大六壬指南》卷一·心印赋';
  const result = (name, yong, detail) => ({ known: true, keShi: name, yong, detail, source: src });

  // 伏吟/返吟优先（原文：伏吟无克阳日干上、阴日辰上；返吟取克/井栏）
  if (ctx.isFuYin) {
    const zei = kes.filter((k) => ke(el(k[1]), el(k[0]))); // 下贼上
    const yong = zei.length ? zei[0][0] : (isYangDay ? kes[0][0] : kes[2][0]);
    return result('伏吟', yong, '诸神归位；有克取克，无克阳日自干上、阴日自辰上发传');
  }
  if (ctx.isFanYin) {
    const zei = kes.filter((k) => ke(el(k[1]), el(k[0])));
    const yong = zei.length ? zei[0][0] : kes[0][0];
    return result('返吟', yong, '神临冲位；取克，无依者井栏冲射');
  }

  // 1. 贼克：下克上为贼、上克下为克
  const zeiList = kes.filter((k) => ke(el(k[1]), el(k[0])));
  const keList = kes.filter((k) => ke(el(k[0]), el(k[1])));
  if (zeiList.length === 1 && keList.length === 0) return result('重审', zeiList[0][0], '一下贼上、余课无克，重审主迟');
  if (keList.length === 1 && zeiList.length === 0) return result('元首', keList[0][0], '一上克下、余课无贼，元首主速');

  // 2. 比用：贼克多，取上神阴阳与日干比者
  const all = [...zeiList, ...keList];
  if (all.length > 1) {
    const yy = isYangDay ? '阳' : '阴';
    const bi = all.find((k) => (YANG_ZHI.includes(k[0]) ? '阳' : '阴') === yy);
    if (bi) return result('知一（比用）', bi[0], '克贼纷纷，取与日干阴阳比和之上神');
    // 3. 涉害：孟神见机、仲神察微、季神
    const meng = all.find((k) => MENG.includes(k[0]));
    if (meng) return result('见机', meng[0], '涉害深，孟神（寅申巳亥）上乘之神发用');
    const zhong = all.find((k) => ZHONG.includes(k[0]));
    if (zhong) return result('察微', zhong[0], '涉害浅，仲神（子午卯酉）上乘之神发用');
    return result('涉害', all[0][0], '涉害取孟仲季为准，不以涉害深浅为义');
  }

  // 4. 遥克：无克贼，上神克日干为蒿矢、日干克上神为弹射
  const uppers = kes.map((k) => k[0]);
  const dayEl = ({ '甲':'木','乙':'木','丙':'火','丁':'火','戊':'土','己':'土','庚':'金','辛':'金','壬':'水','癸':'水' })[dayGan] || '';
  const hao = uppers.find((u) => ke(el(u), dayEl));
  if (hao) return result('蒿矢', hao, '神遥克日，遥伤于我，力绵');
  const tan = uppers.find((u) => ke(dayEl, el(u)));
  if (tan) return result('弹射', tan, '日遥克神，我能遥伤于彼');

  // 5. 昴星：无克无遥，阳日取酉上、阴日取酉下
  if (tianPan) {
    const youUp = tianPan['酉'];
    return result('昴星', isYangDay ? youUp : (youUp ? ZHI[(ZHI.indexOf(youUp) + 6) % 12] : ''),
      isYangDay ? '阳日仰视酉上神发用' : '阴日俯视酉下神（酉上对宫）发用');
  }

  // 6. 别责：四课不备（首尾相同等）无遥，阳日干合上神、阴日支三合前一位
  const uniq = new Set(uppers);
  if (uniq.size < 4) {
    if (isYangDay && GAN_HE[dayGan]) return result('别责', tianPan[GAN_HE[dayGan]] || '', '阳日以天干合位上乘者为用');
    if (SANHE_QIAN[dayZhi]) return result('别责', SANHE_QIAN[dayZhi], '阴日以地支三合前一位为用');
  }
  // 7. 八专：干支同位，阳顺干上三、阴逆支上三
  return result('八专', (isYangDay ? kes[0][0] : kes[2][0]), '干支同位四课不备，阳顺阴逆三神');
}

export function boundaryNote() {
  return '大六壬取用据《注解大六壬指南》卷一心印赋（贼克、比用、涉害、遥克、昴星、别责、八专、伏返），' +
    '课式仅为传统符号框架，吉凶须并看天将神煞与现实条件；民俗文化层，非确定性预测，不构成现实决策依据。';
}

export const LiurenQuyong = { quYong, boundaryNote };
export default LiurenQuyong;
