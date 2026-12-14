/**
 * hongfan.js — 洪范五行（山家五行）与年月克山家
 * 依据：《协纪辨方书》卷二·本原二「洪范五行／墓龙变运／年月尅山家」
 *
 * 【2026-12 口径校订】原文墓龙变运之法：
 *   ① 年干五鼠遁起子时干支，顺数至丑、辰、未、戌四墓，各得墓运干支；
 *   ② 取该墓运干支的纳音五行；
 *   ③ 年（或月）纳音五行克某山墓运纳音，即为「年月克山家」。
 *   例：甲子年纳音属金，本年水土山墓运戊辰属木，金克木 →
 *       本年克「甲寅辰巽戌坎辛申」八水山、「丑癸坤庚未」五土山。
 *   又例：乙庚年墓运丁丑属水（即金运）；壬申年四墓无木运，
 *       惟冬至后金山墓运癸丑属木受年纳音金克 → 克干亥兑丁四金山。
 *   【2026-12-续】冬至后换运已落实：仅金山（墓在丑）重变，用下一组年干五子元遁推丑墓
 *       （甲己→丁丑水、乙庚→己丑火、丙辛→辛丑土、丁壬→癸丑木、戊癸→乙丑金）；
 *       原文「岁君未更而墓运已改丑为金墓」，故只在冬至后丑月生效，年柱仍属旧岁。
 *   旧版按「年干纳音克山洪范五行」近似，与本条不合，今改正。
 *
 * 墓库：水/土墓辰、火墓戌、木墓未、金墓丑（原文水土同墓，同用一墓运干支）。
 * 适用范围（原文）：新建宅舍、新立坟茔论之；拆修竖造不动地基、旧茔附葬者皆不论。
 * 边界：民俗文化层，原文待考、各书有异，不构成现实决策依据。
 */

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';

/** 六十甲子纳音（每两支共用一纳音；末字即五行） */
const NAYIN = [
  '海中金', '炉中火', '大林木', '路旁土', '剑锋金',
  '山头火', '涧下水', '城头土', '白蜡金', '杨柳木',
  '泉中水', '屋上土', '霹雳火', '松柏木', '长流水',
  '砂中金', '山下火', '平地木', '壁上土', '金箔金',
  '覆灯火', '天河水', '大驿土', '钗钏金', '桑柘木',
  '大溪水', '沙中土', '天上火', '石榴木', '大海水'
];

/** 24 山洪范五行（原文：甲寅辰巽戌坎辛申八山属水、离壬丙乙属火、震艮巳属木、乾亥兑丁属金、丑癸坤庚未属土） */
const HONGFAN = {
  '甲': '水', '寅': '水', '辰': '水', '巽': '水', '戌': '水', '坎': '水', '辛': '水', '申': '水',
  '离': '火', '壬': '火', '丙': '火', '乙': '火',
  '震': '木', '艮': '木', '巳': '木',
  '乾': '金', '亥': '金', '兑': '金', '丁': '金',
  '丑': '土', '癸': '土', '坤': '土', '庚': '土', '未': '土'
};
// 四正山以卦名入原表（子=坎、午=离、卯=震、酉=兑），故 24 山全覆盖，无需兜底
const ALIAS = { '子': '坎', '午': '离', '卯': '震', '酉': '兑' };
const MU_OF = { '水': '辰', '土': '辰', '火': '戌', '木': '未', '金': '丑' };
const GROUP_OF = {
  '水': '甲寅辰巽戌坎辛申八水山',
  '土': '丑癸坤庚未五土山',
  '木': '震艮巳三木山',
  '火': '离壬丙乙四火山',
  '金': '乾亥兑丁四金山'
};
const KE = { '木': '土', '土': '水', '水': '火', '火': '金', '金': '木' };
// 自子时起顺数至四墓的支序偏移
const MU_OFFSET = [['丑', 1], ['辰', 4], ['未', 7], ['戌', 10]];

/** 归一化年（或月）干支输入：'甲子' / {gan,zhi} / '甲'（仅干，纳音不可得） */
export function normPillar(input) {
  if (input && typeof input === 'object') {
    const g = String(input.gan || input.yearGan || input.ganzhi || '').charAt(0);
    const z = String(input.zhi || input.yearZhi || '').charAt(0);
    return { gan: GAN.includes(g) ? g : '', zhi: ZHI.includes(z) ? z : '' };
  }
  const s = String(input == null ? '' : input);
  const g = s.charAt(0), z = s.charAt(1);
  return { gan: GAN.includes(g) ? g : '', zhi: ZHI.includes(z) ? z : '' };
}

/** 干支 → 六十甲子序（0-59），不合干支者 -1 */
function gzIndex(gan, zhi) {
  const g = GAN.indexOf(gan), z = ZHI.indexOf(zhi);
  if (g < 0 || z < 0) return -1;
  for (let i = 0; i < 60; i++) if (i % 10 === g && i % 12 === z) return i;
  return -1;
}

/** 干支纳音：{ ganzhi, name, element } */
export function nayinOf(gan, zhi) {
  const i = gzIndex(gan, zhi);
  if (i < 0) return null;
  const name = NAYIN[i >> 1];
  return { ganzhi: gan + zhi, name, element: name.slice(-1) };
}

/** 年干五鼠遁起子：子时天干序 = 年干序×2 mod 10（甲己甲子、乙庚丙子、丙辛戊子、丁壬庚子、戊癸壬子） */
export function ziShiGan(gan) {
  const g = GAN.indexOf(gan);
  return g < 0 ? '' : GAN[(g * 2) % 10];
}

/**
 * 该年干下的四墓墓运：{ 丑:{ganzhi,name,element}, 辰:{...}, 未:{...}, 戌:{...} }
 * @param afterDongzhi 冬至后：仅丑墓（金山）改用「下一组年干」重推（原文：冬至后丑月岁君未更而墓运已改）
 */
export function muYunOf(gan, afterDongzhi = false) {
  const zg = ziShiGan(gan);          // 本年五鼠遁子时干
  if (!zg) return null;
  const gi = GAN.indexOf(gan);
  // 冬至后：丑墓（金山）改用「下一组年干」五子元遁重推。下一组即年干+1（甲→乙、己→庚，进入乙庚组），
  // 原文「甲巳年…冬至后属乙庚年用乙庚年五子元遁自丙子顺数得丁丑」；余三墓仍用本年干。
  const nextZg = afterDongzhi ? ziShiGan(GAN[(gi + 1) % 10]) : '';
  const out = {};
  for (const [zhi, off] of MU_OFFSET) {
    const base = (afterDongzhi && zhi === '丑' && nextZg) ? nextZg : zg;
    const g = GAN[(GAN.indexOf(base) + off) % 10];
    const n = nayinOf(g, zhi);
    out[zhi] = n ? { ganzhi: n.ganzhi, name: n.name, element: n.element } : null;
  }
  return out;
}

/** 冬至后金山（丑墓）墓运：语义化封装，等价于 muYunOf(gan, true).丑 */
export function dongzhiMuYunOf(gan) {
  const y = muYunOf(gan, true);
  return y ? y['丑'] : null;
}

/**
 * 由 dayInfo 判定是否处于「冬至后墓运已改」的丑月。
 * 原文「今年冬至即属明年」，冬至当日 (jieqi.index 21) 起即按下一年干重推墓运；
 * 若 dayInfo 无 jieqi（非交割当天），按节气月支为丑（zi=1，小寒→立春）判定。
 * @returns {boolean|null} 无法判定时返回 null（调用方按常规处理并提示）
 */
export function isAfterDongzhi(dayInfo) {
  if (!dayInfo || typeof dayInfo !== 'object') return null;
  const jq = dayInfo.jieqi;
  if (jq && (jq.name === '冬至' || jq.index === 21)) return true;
  const m = dayInfo.ganzhi && dayInfo.ganzhi.month;
  if (m && Number.isInteger(m.zi)) return m.zi === 1; // 丑月
  const jn = dayInfo.lunar && dayInfo.lunar.jieqiName;
  return jn === '冬至' ? true : null;
}

/** 24 山洪范五行 + 墓库支 */
export function hongfanOf(shan, data) {
  const s0 = String(shan || '').replace(/山$/, '').charAt(0);
  const s = ALIAS[s0] || s0;
  const el = HONGFAN[s];
  const mu = el ? MU_OF[el] : '';
  return {
    shan: s, input: s0, element: el || '未详', mu,
    group: el ? GROUP_OF[el] : '',
    note: el ? `${s}山洪范五行属${el}，墓在${mu}` : '未识别的山',
    source: '《协纪辨方书》卷二·本原二·洪范五行（山家大五行）'
  };
}

/** 单次克山家判定：pillar 的纳音 克 该山墓运纳音 → 忌 */
function judgeKe(pillar, yu, hf, scope, afterDongzhi = false) {
  const p = normPillar(pillar);
  const yn = p.gan && p.zhi ? nayinOf(p.gan, p.zhi) : null;
  const my = yu && hf.element ? yu[hf.mu] : null;
  const known = !!(yn && my && hf.element && hf.element !== '未详');
  const hit = known ? KE[yn.element] === my.element : false;
  const head = p.gan && p.zhi ? `${p.gan}${p.zhi}` : (p.gan || '？');
  const dongzhiTag = afterDongzhi && hf.element === '金' ? '（冬至后金山换运）' : '';
  let note;
  if (!known) {
    note = `${head}${scope}缺完整干支（纳音不可得），无法判定克山家；补全年支后重算。`;
  } else if (hit) {
    note = `${head}${scope}纳音属${yn.element}（${yn.name}），本年${hf.element}山墓运${dongzhiTag}${my.ganzhi}属${my.element}（${my.name}），` +
      `${yn.element}克${my.element}即为「年月克山家」：克${hf.group}，造葬忌` +
      `（原文：新建宅舍、新立坟茔论之，拆修竖造不动地基及旧茔附葬者皆不论）`;
  } else {
    note = `${head}${scope}纳音属${yn.element}（${yn.name}），本年${hf.element}山墓运${my.ganzhi}属${my.element}，不相克（平）`;
  }
  return {
    pillar: p.gan + (p.zhi || ''),
    shan: hf.shan, shanElement: hf.element, mu: hf.mu, group: hf.group,
    pillarNayin: yn ? { name: yn.name, element: yn.element } : null,
    muYun: my ? { ganzhi: my.ganzhi, name: my.name, element: my.element } : null,
    known, isHit: hit, verdict: !known ? '未详' : hit ? '忌' : '平', note, afterDongzhi: !!afterDongzhi,
    applicability: '新建宅舍、新立坟茔论之；拆修竖造不动地基、旧茔附葬不论',
    source: '《协纪辨方书》卷二·本原二·墓龙变运/年月克山家'
  };
}

/** 年月克山家：year 可传 '甲子' / {gan,zhi} / 年干；shan 为二十四山之一；options.afterDongzhi 传冬至后标志 */
export function yearKeShan(year, shan, data, options = {}) {
  const hf = hongfanOf(shan, data);
  const Y = normPillar(year);
  const ad = !!(options && options.afterDongzhi);
  return judgeKe(Y.gan + (Y.zhi || ''), Y.gan ? muYunOf(Y.gan, ad) : null, hf, '年', ad);
}

/** 月克山家：墓运随年干，克者取月柱纳音（原文「甲子年…丙寅丁卯甲戌乙亥月纳音属火…克乾亥兑丁四金山」） */
export function monthKeShan(year, monthPillar, shan, data, options = {}) {
  const hf = hongfanOf(shan, data);
  const Y = normPillar(year);
  const ad = !!(options && options.afterDongzhi);
  return judgeKe(monthPillar, Y.gan ? muYunOf(Y.gan, ad) : null, hf, '月', ad);
}

/** 该年（pillar）被克的全部山组（按五行去重） */
export function keShanGroups(year, options = {}) {
  const Y = normPillar(year);
  const ad = !!(options && options.afterDongzhi);
  const yu = Y.gan ? muYunOf(Y.gan, ad) : null;
  const els = ['水', '土', '木', '火', '金'];
  return els.map((el) => {
    const hf = { shan: GROUP_OF[el], element: el, mu: MU_OF[el], group: GROUP_OF[el] };
    const r = judgeKe(Y.gan + (Y.zhi || ''), yu, hf, '年', ad);
    return { element: el, group: GROUP_OF[el], isHit: r.isHit, known: r.known };
  }).filter((r) => r.isHit);
}

/** 24 山洪范五行总表（含四正山卦名归并） */
export function allShan() {
  return Object.entries(HONGFAN).map(([shan, element]) => ({
    shan, element, mu: MU_OF[element], group: GROUP_OF[element]
  }));
}

export function boundaryNote() {
  return '洪范五行（山家大五行）与墓龙变运／年月克山家据《协纪辨方书》卷二本原二：' +
    '以年干五鼠遁顺数丑辰未戌得墓运干支，取纳音，年月纳音克之即为克山家；' +
    '冬至后仅金山（墓在丑）改用下一组年干重推墓运（甲己→丁丑水、乙庚→己丑火、丙辛→辛丑土、丁壬→癸丑木、戊癸→乙丑金），' +
    '如壬申年常规无克、冬至后金山癸丑木受年纳音金克则克四金山；此层仅在冬至后丑月生效、岁君仍属旧岁；' +
    '各书有异，水土同墓、附葬旧茔不论；属民俗文化层，不构成现实决策依据。';
}

export const Hongfan = {
  hongfanOf, yearKeShan, monthKeShan, keShanGroups, muYunOf, dongzhiMuYunOf, isAfterDongzhi,
  nayinOf, ziShiGan, normPillar, allShan, boundaryNote
};
export default Hongfan;
