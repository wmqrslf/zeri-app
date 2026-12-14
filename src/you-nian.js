/**
 * you-nian.js — 大/小游年变卦推演（据《协纪辨方书》卷二·本原二）
 *
 * 本模块把现行八宅游年「查表」升级为「从卦爻推演」，使典籍依据可复现、可核验：
 *   · 大游年（相宅家用）：以爻变组合定八星。原文总纲——
 *       「翻卦之法皆以上一爻变为生气贪狼，下二爻变为天医巨门，三爻俱变为延年武曲，
 *         三爻俱不变为伏位辅弼……外此则老少交错相配故为凶。」
 *       自下而上三位爻变组合 → 伏位(不变)/生气(上)/祸害(下)/绝命(中)/
 *       天医(下中)/六煞(上下)/五鬼(中上)/延年(全变)，共八种，恰生成八卦。
 *   · 小游年（九曜翻卦，地理家格龙消砂纳水用）：从本宫卦按固定爻序
 *       上→中→下→中→上→中→下→中 依次翻爻，得贪狼/巨门/禄存/文曲/廉贞/
 *       武曲/破军/辅弼，第八步复归本宫。原文天父卦(乾起)、地母卦(坤起)、
 *       兑卦、巽卦四例均已逐爻核验一致。
 *
 * 星名对应（原文大游年条）：生气=贪狼、天医=巨门、延年=武曲(小游之绝体)、
 *   六煞=文曲、祸害=禄存(小游之五鬼)、五鬼=廉贞(小游之巨门)、绝命=破军、伏位=辅弼。
 *   【校订】现行 data/minggua-tables.json 的 starMeta 把「五鬼」注为「中爻变」，
 *   按本推演中爻变实为「绝命」、五鬼为中上二爻变；方位值无误，仅描述文字须更正。
 *
 * 吉凶口径（原文引「其取义各自不同」）：
 *   地理家：贪狼、巨门、武曲、廉贞为吉；禄存、文曲、破军、辅弼为凶。
 *   选择家：贪狼、巨门、武曲、文曲为吉；禄存、廉贞、破军、辅弼为凶。
 * 边界：民俗文化层，各书有异、原文待考，不构成现实决策依据。
 */

/** 八卦爻象：自下而上 [下,中,上]，1阳 0阴（先天卦形，与洛书数无关） */
export const YAO_PATTERN = {
  乾: [1, 1, 1], 兑: [1, 1, 0], 离: [1, 0, 1], 震: [1, 0, 0],
  巽: [0, 1, 1], 坎: [0, 1, 0], 艮: [0, 0, 1], 坤: [0, 0, 0]
};
const NAME_OF_BITS = Object.fromEntries(
  Object.entries(YAO_PATTERN).map(([name, bits]) => [bits.join(''), name])
);
const NUM_TO_NAME = { 1: '坎', 2: '坤', 3: '震', 4: '巽', 6: '乾', 7: '兑', 8: '艮', 9: '离' };
const NAME_TO_NUM = Object.fromEntries(Object.entries(NUM_TO_NAME).map(([n, g]) => [g, Number(n)]));

/** 大游年：爻变组合(bits 自下而上 1=翻转) → 八星 */
const BIG_MAP = {
  '000': '伏位', '001': '生气', '100': '祸害', '010': '绝命',
  '110': '天医', '101': '六煞', '011': '五鬼', '111': '延年'
};
/** 大游年星 → 现代名与吉凶 */
const BIG_META = {
  生气: { fullName: '贪狼', verdict: '大吉', yao: '上一爻变' },
  天医: { fullName: '巨门', verdict: '吉', yao: '下二爻变' },
  延年: { fullName: '武曲', verdict: '吉', yao: '三爻俱变' },
  伏位: { fullName: '辅弼', verdict: '平', yao: '三爻不变' },
  绝命: { fullName: '破军', verdict: '最凶', yao: '中爻变' },
  五鬼: { fullName: '廉贞', verdict: '凶', yao: '中上二爻变' },
  六煞: { fullName: '文曲', verdict: '凶', yao: '上下二爻变' },
  祸害: { fullName: '禄存', verdict: '凶', yao: '下爻变' }
};
const BIG_STAR_ORDER = ['生气', '天医', '延年', '伏位', '绝命', '五鬼', '六煞', '祸害'];
const BIG_STARS = Object.keys(BIG_META); // 星名清单（用于按星名索引，勿用 BIG_MAP 的位串键）

/** 小游年九曜：星名 + 九宫色 + 五星（原文「贪狼为一白属水……右弼为九紫属火」） */
const SMALL_STARS = [
  { star: '贪狼', jiuGong: '一白', fiveElement: '水', fullName: '生气' },
  { star: '巨门', jiuGong: '二黑', fiveElement: '土', fullName: '天医' },
  { star: '禄存', jiuGong: '三碧', fiveElement: '木', fullName: '绝体' },
  { star: '文曲', jiuGong: '四绿', fiveElement: '木', fullName: '游魂' },
  { star: '廉贞', jiuGong: '五黄', fiveElement: '土', fullName: '五鬼' },
  { star: '武曲', jiuGong: '六白', fiveElement: '金', fullName: '福德' },
  { star: '破军', jiuGong: '七赤', fiveElement: '金', fullName: '绝命' },
  { star: '辅弼', jiuGong: '八白·九紫', fiveElement: '土·火', fullName: '伏位' }
];
/** 固定翻爻顺序：0下 1中 2上 —— 上中下中上中下中 */
const FLIP_ORDER = [2, 1, 0, 1, 2, 1, 0, 1];
const SCHOOL_GOOD = {
  地理: ['贪狼', '巨门', '武曲', '廉贞'],
  选择: ['贪狼', '巨门', '武曲', '文曲']
};

/** 归一化本宫卦入参：卦名 / 洛书数 1-9 / 带「命宫方」后缀 */
export function normGua(input) {
  if (typeof input === 'number') return NUM_TO_NAME[input] || null;
  const s = String(input == null ? '' : input).replace(/[命宫方]/g, '').trim();
  return YAO_PATTERN[s] ? s : (NUM_TO_NAME[s] || null);
}

/** 翻一爻后的卦名（bit: 0下 1中 2上） */
function flipYao(guaName, bit) {
  const bits = [...YAO_PATTERN[guaName]];
  bits[bit] ^= 1;
  return NAME_OF_BITS[bits.join('')] || null;
}

/**
 * 大游年推演：本宫卦 → 八星八方（四吉四凶），全部由爻变生成，不查硬编码表。
 * 返回 { benGong, gua, stars:{ 星:{star,gua,fang,verdict,fullName,yao,good} }, good:[], bad:[], source }。
 */
export function bigYouNian(input) {
  const benGong = normGua(input);
  if (!benGong) throw new TypeError('bigYouNian: 本宫须为八卦名或洛书数（1/2/3/4/6/7/8/9）');
  const base = YAO_PATTERN[benGong];
  const stars = {};
  for (const [bitsKey, star] of Object.entries(BIG_MAP)) {
    const bits = bitsKey.split('').map(Number);
    const target = NAME_OF_BITS[base.map((b, i) => b ^ bits[i]).join('')];
    const meta = BIG_META[star];
    stars[star] = {
      star, gua: target, fang: target + '方', fullName: meta.fullName,
      verdict: meta.verdict, yao: meta.yao,
      good: ['生气', '天医', '延年', '伏位'].includes(star),
      yaoBits: bitsKey
    };
  }
  return {
    benGong,
    gua: NAME_TO_NUM[benGong],
    stars,
    good: BIG_STAR_ORDER.slice(0, 4).map((s) => stars[s]),
    bad: BIG_STAR_ORDER.slice(4).map((s) => stars[s]),
    source: '《协纪辨方书》卷二本原二·大游年变卦（爻变推演，可复现通行八宅表）'
  };
}

/**
 * 小游年九曜翻卦：本宫卦 → 八步翻卦链（贪狼…辅弼，末步复本宫）。
 * school: '地理'（贪狼巨门武曲廉贞为吉）| '选择'（贪狼巨门武曲文曲为吉）。
 */
export function smallYouNian(input, school = '地理') {
  const benGong = normGua(input);
  if (!benGong) throw new TypeError('smallYouNian: 本宫须为八卦名或洛书数');
  const sc = school === '选择' ? '选择' : '地理';
  const good = SCHOOL_GOOD[sc];
  let cur = benGong;
  const chain = SMALL_STARS.map((meta, i) => {
    cur = flipYao(cur, FLIP_ORDER[i]);
    return {
      step: i + 1, star: meta.star, gua: cur, fang: cur + '方',
      jiuGong: meta.jiuGong, fiveElement: meta.fiveElement, fullName: meta.fullName,
      verdict: good.includes(meta.star) ? '吉' : '凶', school: sc
    };
  });
  return {
    benGong, school: sc,
    chain,
    returnsToBenGong: chain[chain.length - 1].gua === benGong,
    tianfu: benGong === '乾', dimu: benGong === '坤',
    source: '《协纪辨方书》卷二本原二·小游年变卦（九曜翻卦，天父卦乾起、地母卦坤起）'
  };
}

/** 天父卦（从乾起）与地母卦（从坤起）：原文两例的语义化封装 */
export function tianFuGua() { return smallYouNian('乾', '地理'); }
export function diMuGua() { return smallYouNian('坤', '地理'); }

/**
 * 核验用：把大游年推演与现行 data/minggua-tables.json 的通行八宅表逐项对比。
 * @returns {Array<{gua, star, derived, table, same}>} 仅返回不一致项（空数组即完全一致）
 */
export function compareWithBazhai(bazhai) {
  const diffs = [];
  if (!bazhai || typeof bazhai !== 'object') return diffs;
  for (const [num, name] of Object.entries(NUM_TO_NAME)) {
    const cell = bazhai[num] || bazhai[String(num)];
    if (!cell) continue;
    const table = { ...(cell.good || {}), ...(cell.bad || {}) };
    const derived = bigYouNian(name).stars;
    for (const star of BIG_STARS) {
      if (derived[star].gua !== table[star]) {
        diffs.push({ gua: name, star, derived: derived[star].gua, table: table[star] || '', same: false });
      }
    }
  }
  return diffs;
}

export function boundaryNote() {
  return '大/小游年变卦据《协纪辨方书》卷二本原二推演：大游年以爻变组合定八星，小游年按上中下中上中下中翻爻成九曜；' +
    '原文自言「其取义各自不同」，地理家与选择家吉凶口径并列不合并；八宅表各书有异（尤其坤命五鬼），' +
    '九曜与八宅星的对应亦有多说；属民俗文化层，不构成现实决策依据。';
}

export const YouNian = {
  YAO_PATTERN, normGua, bigYouNian, smallYouNian, tianFuGua, diMuGua,
  compareWithBazhai, boundaryNote
};
export default YouNian;
