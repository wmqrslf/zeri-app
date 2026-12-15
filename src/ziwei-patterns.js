/**
 * ziwei-patterns.js — 紫微斗数「主星格局」判定（据《斗数骨髓赋》原文）
 *
 * 【为什么做这个而非补辅佐煞化星】主流软件显示「格局」（七杀朝斗、日照雷门等），
 * 但辅佐煞化星的安星规则在本工程可及的权威原文（luckclub.cn 8部紫微赋文）中
 * 未给出——那些是赋文，不是安星手册。按「起例有据、不臆造」原则，本模块不编造
 * 辅弼昌曲羊陀的安星表，而是判定**只依赖十四主星命宫分布 + 年干**、且《斗数骨髓赋》
 * 原文明确给出条件的格局。这些格局是主流软件同样展示的核心内容。
 *
 * 【依据】《斗数骨髓赋》（docs/协纪原文/紫微斗数-典籍摘录.md，
 *   luckclub.cn/ziwei/002/001/）原文逐条给出格局条件，quote 字段逐字摘录。
 *
 * 【边界】格局仅为传统命理文化层符号判定，原文强调「凶不皆凶，吉无纯吉」
 *   「须合三方四正、庙旺陷落、运限」——本模块只判主星格局、不综合全盘，
 *   不替完整命理论断，非确定性预测，不构成现实决策依据。
 */

const ZHI = '子丑寅卯辰巳午未申酉戌亥'.split('');
const mod = (n, m) => ((n % m) + m) % m;

/** 格局定义：check(pan) → 是否成立；quote 为原文逐字依据 */
const PATTERNS = [
  {
    id: 'zifu-tonggong', name: '紫府同宫', verdict: '吉',
    quote: '紫府同宫，终身福厚。如寅、申二宫安命，值天府、紫微同宫……必主富贵，终身福厚',
    check: (p) => ['寅', '申'].includes(p.mingZhi) && mingHas(p, '紫微', '天府')
  },
  {
    id: 'qisha-chaodou', name: '七杀朝斗', verdict: '吉（须无煞）',
    quote: '七杀朝斗，爵禄荣昌。假如寅申子午四宫安命、身，与七杀同垣是也……若遇恶煞冲破不足以论',
    check: (p) => ['寅', '申', '子', '午'].includes(p.mingZhi) && mingHas(p, '七杀')
  },
  {
    id: 'rizhao-leimen', name: '日照雷门', verdict: '吉',
    quote: '日照雷门，富贵荣华。卯宫安命，太阳坐守，三方更见辅、弼、昌、曲、魁、钺拱照，富贵不小',
    check: (p) => p.mingZhi === '卯' && mingHas(p, '太阳')
  },
  {
    id: 'yuelang-tianmen', name: '月朗天门', verdict: '吉',
    quote: '月朗天门，进爵封侯。亥宫安命，太阴坐守，更见三方吉拱，主大富贵',
    check: (p) => p.mingZhi === '亥' && mingHas(p, '太阴')
  },
  {
    id: 'juri-tonggong', name: '巨日同宫', verdict: '吉（寅上格）',
    quote: '巨日同宫，官封三代。寅宫安命，有二星同垣守值，复无四煞刑冲为上格',
    check: (p) => ['寅', '申'].includes(p.mingZhi) && mingHas(p, '巨门', '太阳')
  },
  {
    id: 'wutan-tonggong', name: '武贪同守', verdict: '先贫后富',
    quote: '先贫后富，武贪同身命之宫。假如命立丑或未宫，有武贪二星同守……故主先贫而后富',
    check: (p) => ['丑', '未'].includes(p.mingZhi) && mingHas(p, '武曲', '贪狼')
  },
  {
    id: 'jiyue-tongliang', name: '机月同梁', verdict: '公门吏职',
    quote: '机、月、同、梁作吏人。身、命逢此四星，务必三合遇文曲（或文昌），方主刀笔功名',
    // 原文「身、命逢此四星」——须在命宫三方四正（命宫+对宫+三合二宫）会齐，
    // 不是全盘任意位置（十四主星本就遍列12宫，全盘判会误成几乎必中）。
    check: (p) => {
      const pal = Array.isArray(p.palaces) ? p.palaces : [];
      const idxs = [0, 4, 6, 8].map((i) => mod(i, 12)).filter((i) => pal[i]);
      const set = new Set(idxs.flatMap((i) => pal[i].mainStars || []));
      return ['天机', '太阴', '天同', '天梁'].every((s) => set.has(s));
    }
  },
  {
    id: 'ziwei-juwu', name: '紫微居午', verdict: '大贵（甲丁己年）',
    quote: '紫微居午无煞凑，位至三公。假如甲丁己年生人安命午宫，与紫微星同垣，谓之入格',
    check: (p) => p.mingZhi === '午' && mingHas(p, '紫微') && ['甲', '丁', '己'].includes(p.yearGan)
  },
  {
    id: 'tianfu-linxu', name: '天府临戌', verdict: '大富贵（甲己年）',
    quote: '天府临戌有星扶，腰金衣紫。假如甲己年生人安命戌宫，值天府同守，方可依此论断',
    check: (p) => p.mingZhi === '戌' && mingHas(p, '天府') && ['甲', '己'].includes(p.yearGan)
  },
  {
    id: 'lianzhen-qisha', name: '廉贞七杀积富', verdict: '积富（廉申杀午）',
    quote: '廉贞、七杀，反为积富之人。如廉居申，杀居午，反为积富之人（注：非以廉杀同宫为论）',
    check: (p) => starAt(p, '廉贞') === '申' && starAt(p, '七杀') === '午'
  }
];

function hasStar(p, name) {
  return Array.isArray(p.stars) && p.stars.some((s) => s.name === name);
}
function starAt(p, name) {
  const s = Array.isArray(p.stars) && p.stars.find((x) => x.name === name);
  return s ? s.zhi : null;
}
function mingHas(p, ...names) {
  const ming = Array.isArray(p.palaces) && p.palaces[0];
  const set = new Set((ming && ming.mainStars) || []);
  return names.every((n) => set.has(n));
}

/**
 * 判定命盘主星格局。
 * @param pan ziwei.paipan() 的返回值（需含 mingGong.zhi / palaces / stars）；
 *            年干从 pan.lunar.year 或显式 yearGan 取（若都没有，年干相关格局不判）。
 */
export function patternsOf(pan, yearGan) {
  if (!pan || !pan.mingGong || !Array.isArray(pan.palaces)) return [];
  const gan = yearGan || (pan.lunar && pan.lunar.year && pan.lunar.year.gan) || pan.yearGan || '';
  const p = { ...pan, mingZhi: pan.mingGong.zhi, yearGan: gan };
  const out = [];
  for (const pat of PATTERNS) {
    let hit = false;
    try { hit = !!pat.check(p); } catch (e) { hit = false; }
    if (hit) out.push({
      id: pat.id, name: pat.name, verdict: pat.verdict, quote: pat.quote,
      source: '《斗数骨髓赋》（luckclub.cn/ziwei/002/001/）'
    });
  }
  return out;
}

/** 所有格局定义（供展示/核对） */
export function allPatterns() {
  return PATTERNS.map(({ id, name, verdict, quote }) => ({ id, name, verdict, quote }));
}

export function boundaryNote() {
  return '格局判定据《斗数骨髓赋》原文，仅依十四主星命宫分布与年干，不依赖本模块未排的辅佐煞化星；' +
    '原文强调「凶不皆凶，吉无纯吉」且须合三方四正、庙旺陷落与运限，本模块只判主星格局、不替完整命理裁决；' +
    '术数文化层，非确定性预测，不构成现实决策依据。';
}

export const ZiweiPatterns = { patternsOf, allPatterns, boundaryNote };
export default ZiweiPatterns;
