/**
 * da-yun-liunian.js — 大运/流年与命主喜用的损益参考（文化层，纯函数）
 *
 * 【复用而非重造】大运起运岁数与干支序列已由 hunyin.paipan() 精确计算
 * （起运岁数按出生至「节」交接天数÷3，阳男阴女顺行/阴男阳女逆行）；
 * 命主喜用/忌神由 zaoming.takeYongshen() 按日主旺衰推出；流年干支由
 * calendar.ganzhiYearIndex() 按立春换年取得。本模块只做三者结合的损益提示。
 *
 * 【口径】流年天干地支五行，落在命主喜用 → 传统视为有助；落忌神 → 视为耗；
 * 大运干支同理，且大运为十年基调、流年为当年触发。只作文化层结构化参考，
 * 不替完整命理裁决，不作确定性预测，不构成现实决策依据。
 */

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const GAN_EL = { 甲:'木',乙:'木',丙:'火',丁:'火',戊:'土',己:'土',庚:'金',辛:'金',壬:'水',癸:'水' };
const ZHI_EL = { 子:'水',丑:'土',寅:'木',卯:'木',辰:'土','巳':'火',午:'火',未:'土',申:'金',酉:'金',戌:'土',亥:'水' };

/** 由干支串取天干/地支五行 */
function gzElements(ganzhi) {
  const s = String(ganzhi || '');
  return { gan: GAN_EL[s.charAt(0)] || '', zhi: ZHI_EL[s.charAt(1)] || '' };
}

/** 喜用/忌神校验：五行落在 yongshen 记吉、jishen 记凶、其余中性 */
function elementVerdict(el, yong, ji) {
  if (!el) return '未详';
  if (Array.isArray(yong) && yong.includes(el)) return '有助';
  if (Array.isArray(ji) && ji.includes(el)) return '耗损';
  return '中性';
}

/**
 * 判定某虚岁所在的大运步。
 * sequence [{ganzhi, age}] age 为该步起始虚岁，每步10年。
 */
export function daYunAtAge(daYun, age) {
  const seq = daYun && Array.isArray(daYun.sequence) ? daYun.sequence : [];
  const n = Number(age);
  if (!seq.length || !Number.isFinite(n)) return null;
  // 取 age >= step.age 的最后一步
  let cur = null;
  for (const s of seq) {
    if (n >= Number(s.age)) cur = s; else break;
  }
  return cur || null;
}

/**
 * 流年损益参考。
 * @param opts { birthYear, targetYear, gender, daYun, yongshen, jishen, ganzhiYear }
 *   ganzhiYear: 可选，(year)=> '甲子' 的函数；缺省用内置年干支推算（以4年甲子为锚，公历年粒度）
 */
export function liunianOf(opts = {}) {
  const target = Number(opts.targetYear);
  const birth = Number(opts.birthYear);
  if (!Number.isInteger(target)) return { known: false, note: '目标年份无效。' };
  const ganzhi = typeof opts.ganzhiYear === 'function'
    ? opts.ganzhiYear(target)
    : (() => { const i = ((target - 4) % 60 + 60) % 60; return GAN[i % 10] + ZHI[i % 12]; })();
  const el = gzElements(ganzhi);
  const yong = opts.yongshen || [], ji = opts.jishen || [];
  const ganV = elementVerdict(el.gan, yong, ji);
  const zhiV = elementVerdict(el.zhi, yong, ji);
  // 虚岁：目标年 - 出生年 + 1
  const xu = Number.isInteger(birth) ? (target - birth + 1) : null;
  const dy = daYunAtAge(opts.daYun, xu);
  const dyEl = dy ? gzElements(dy.ganzhi) : null;
  const dyV = dyEl ? elementVerdict(dyEl.gan, yong, ji) : '未详';
  return {
    known: true,
    targetYear: target, ganzhi,
    ganElement: el.gan, zhiElement: el.zhi,
    ganVerdict: ganV, zhiVerdict: zhiV,
    xuAge: xu,
    daYun: dy ? { ganzhi: dy.ganzhi, age: dy.age, element: dyEl.gan, verdict: dyV } : null,
    note: `${target}年（${ganzhi}）天干${el.gan || '—'}对命主喜用${ganV}、地支${el.zhi || '—'}${zhiV}` +
      (dy ? `；当前大运${dy.ganzhi}（${dyV}，${dy.age}岁起）为十年基调，流年为当年触发` : '；大运数据不足，仅按流年干支提示') +
      '。此为文化层符号参考，须合全盘与现实条件，不作确定性预测。'
  };
}

export function boundaryNote() {
  return '大运起运与干支序列复用 hunyin.paipan 的精确推算（出生至节交接天数÷3），喜用忌神复用 zaoming.takeYongshen；' +
    '流年干支按立春换年。损益仅按干支五行与喜用忌神的生克归类，是文化层结构化参考，' +
    '各派对大运流年应期与体用细则有异，不替完整命理裁决，非确定性预测，不构成现实决策依据。';
}

export const DaYunLiunian = { daYunAtAge, liunianOf, boundaryNote };
export default DaYunLiunian;
