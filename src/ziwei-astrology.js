/**
 * ziwei-astrology.js — 紫微斗数「辅佐煞化星」完整安星（《紫微斗数全书》卷二·安星诀）
 *
 * 【依据】docs/协纪原文/紫微斗数全书-卷二安星诀.md（TAOBOY 古籍典藏简体文字版，2026-12-21 抓取）：
 *   安身命、起五行寅例、纳音、南北斗诸星、文昌文曲、左辅右弼、天魁天钺、
 *   天马、禄存、擎羊陀罗、火星铃星、四化、天空地劫、天刑天姚、三台八座、
 *   天哭天虚、龙池凤阁、红鸾天喜、命主身主。
 * 起例逐条有原文、算法唯一（门派异说如贵人昼夜取用，工程 guiren.js 已三派并列，此处取歌诀本）。
 * 民俗文化层，非确定性预测，不构成现实决策依据。
 */

const ZHI = '子丑寅卯辰巳午未申酉戌亥'.split('');
const GAN = '甲乙丙丁戊己庚辛壬癸'.split('');
const mod = (n, m) => ((n % m) + m) % m;
const zhiAt = (startZhi, steps) => ZHI[mod(ZHI.indexOf(startZhi) + steps, 12)]; // steps 正顺负逆

/** 由生年干支与生月、生日、生时（地支）安全部辅佐煞化星 */
export function anXing(opts = {}) {
  if (!opts || typeof opts !== 'object') opts = {};
  const yearGan = String(opts.yearGan || opts.gan || '').charAt(0);
  const yearZhi = String(opts.yearZhi || opts.zhi || '').charAt(0);
  const lunarMonth = Number(opts.lunarMonth);
  const lunarDay = Number(opts.lunarDay);
  const hourZhi = String(opts.hourZhi || '').charAt(0);
  const gender = opts.gender || '';
  const out = {};
  const put = (name, zhi, basis) => { if (zhi && ZHI.includes(zhi)) out[name] = { name, zhi, basis }; };

  // 文昌：戌起子时逆数至生时；文曲：辰起子时顺数至生时
  const hi = ZHI.indexOf(hourZhi);
  if (hi >= 0) {
    put('文昌', zhiAt('戌', -hi), `戌上起子时逆数至${hourZhi}时（卷二·文昌诀）`);
    put('文曲', zhiAt('辰', hi), `辰上起子时顺数至${hourZhi}时（卷二·文曲诀）`);
  }
  // 左辅：辰起正月顺数至生月；右弼：戌起正月逆数至生月
  if (Number.isInteger(lunarMonth) && lunarMonth >= 1 && lunarMonth <= 12) {
    put('左辅', zhiAt('辰', lunarMonth - 1), `辰上起正月顺数至${lunarMonth}月（卷二·辅弼诀）`);
    put('右弼', zhiAt('戌', -(lunarMonth - 1)), `戌上起正月逆数至${lunarMonth}月（卷二·辅弼诀）`);
    // 三台：左辅宫起初一顺数至生日；八座：右弼宫起初一逆数至生日
    if (Number.isInteger(lunarDay) && lunarDay >= 1 && lunarDay <= 30) {
      if (out['左辅']) put('三台', zhiAt(out['左辅'].zhi, lunarDay - 1), '左辅宫起初一顺数至本生日');
      if (out['右弼']) put('八座', zhiAt(out['右弼'].zhi, -(lunarDay - 1)), '右弼宫起初一逆数至本生日');
    }
  }
  // 天魁天钺：据紫微斗数全书卷二「甲戊庚牛羊、乙己鼠猴乡、六辛逢虎马、壬癸兔蛇藏、丙丁猪鸡位」
  // 丙丁=猪鸡(亥酉)。按识典南阳堂刊本四库核对修正（此前中华版作「猪狗」亥戌，系异文）；
  // 与工程 guiren.js 的协纪考原订正本属不同体系，并列不相混。
  const KUI = { '甲':['丑','未'],'戊':['丑','未'],'庚':['丑','未'],'乙':['子','申'],'己':['子','申'],'辛':['寅','午'],'壬':['卯','巳'],'癸':['卯','巳'],'丙':['亥','酉'],'丁':['亥','酉'] };
  if (KUI[yearGan]) {
    put('天魁', KUI[yearGan][0], `卷二·魁钺诀「${yearGan}」；阳贵，昼夜互易另说见 guiren.js`);
    put('天钺', KUI[yearGan][1], `卷二·魁钺诀「${yearGan}」；阴贵，昼夜互易另说见 guiren.js`);
  }
  // 禄存：甲寅乙卯丙戊巳丁己午庚申辛酉壬亥癸子
  const LU = { '甲':'寅','乙':'卯','丙':'巳','戊':'巳','丁':'午','己':'午','庚':'申','辛':'酉','壬':'亥','癸':'子' };
  const lu = LU[yearGan];
  if (lu) {
    put('禄存', lu, `卷二·禄存诀「${yearGan}生禄存${lu}」`);
    put('擎羊', zhiAt(lu, 1), '禄前一位安擎羊');
    put('陀罗', zhiAt(lu, -1), '禄后一位安陀罗');
  }
  // 火星铃星：寅午戌丑卯、申子辰寅戌、巳酉丑卯戌、亥卯未酉戌
  const HL = { '寅':['丑','卯'],'午':['丑','卯'],'戌':['丑','卯'],'申':['寅','戌'],'子':['寅','戌'],'辰':['寅','戌'],'巳':['卯','戌'],'酉':['卯','戌'],'丑':['卯','戌'],'亥':['酉','戌'],'卯':['酉','戌'],'未':['酉','戌'] };
  if (HL[yearZhi]) {
    put('火星', HL[yearZhi][0], `卷二·火铃诀「${yearZhi}」`);
    put('铃星', HL[yearZhi][1], `卷二·火铃诀「${yearZhi}」`);
  }
  // 天马：寅午戌马居申、申子辰马居寅、巳酉丑马居亥、亥卯未马居巳（卷二·天马诀）
  const TIANMA = { '寅':'申','午':'申','戌':'申','申':'寅','子':'寅','辰':'寅','巳':'亥','酉':'亥','丑':'亥','亥':'巳','卯':'巳','未':'巳' };
  if (TIANMA[yearZhi]) put('天马', TIANMA[yearZhi], `卷二·天马诀「${yearZhi}」马居${TIANMA[yearZhi]}`);
  // 四化：甲廉破武阳…逐句为禄权科忌
  const SIHUA = {
    '甲':['廉贞','破军','武曲','太阳'], '乙':['天机','天梁','紫微','太阴'],
    '丙':['天同','天机','文昌','廉贞'], '丁':['太阴','天同','天机','巨门'],
    '戊':['贪狼','太阴','右弼','天机'], '己':['武曲','贪狼','天梁','文曲'],
    '庚':['太阳','武曲','太阴','天同'], '辛':['巨门','太阳','文曲','文昌'],
    '壬':['天梁','紫微','天府','武曲'], '癸':['破军','巨门','太阴','贪狼']
  };
  const sh = SIHUA[yearGan];
  const hua = {};
  if (sh) {
    ['化禄','化权','化科','化忌'].forEach((k, i) => {
      hua[k] = sh[i];
      if (out[sh[i]]) out[sh[i]].hua = k; // 标注到已安星上（若该星已在本盘）
    });
  }
  // 天空地劫：亥上起子顺安劫、逆安空
  if (hi >= 0) {
    put('地劫', zhiAt('亥', hi), `亥上起子顺安劫至${hourZhi}时`);
    put('天空', zhiAt('亥', -hi), `亥上起子逆安空至${hourZhi}时`);
  }
  // 天刑：酉起正月顺数生月；天姚：丑起正月顺数生月
  if (Number.isInteger(lunarMonth)) {
    put('天刑', zhiAt('酉', lunarMonth - 1), '酉上起正月顺至生月');
    put('天姚', zhiAt('丑', lunarMonth - 1), '丑上起正月顺至生月');
  }
  // 天哭天虚：午宫起子，哭逆巳、虚顺未，数到生年支
  const yi = ZHI.indexOf(yearZhi);
  if (yi >= 0) {
    put('天哭', zhiAt('午', -yi), '午上起子，哭逆行至生年支（卷二·哭虚诀）');
    put('天虚', zhiAt('午', yi), '午上起子，虚顺行至生年支（卷二·哭虚诀）');
  }
  // 龙池凤阁：龙池子起顺数至生年支（龙池子顺辰）、凤阁戌起逆
  if (yi >= 0) {
    put('龙池', zhiAt('子', yi), '龙池子起顺数至生年支');
    put('凤阁', zhiAt('戌', -yi), '凤阁戌起逆数至生年支');
  }
  // 红鸾：卯上起子逆数生年支；天喜对宫
  if (yi >= 0) {
    const hl = zhiAt('卯', -yi);
    put('红鸾', hl, '卯上起子逆数至生太岁支');
    put('天喜', zhiAt(hl, 6), '红鸾对宫为天喜');
  }
  // 命主：按命宫地支取；身主：按生年支三合取
  const MINGZHU = { '子':'贪狼','丑':'巨门','亥':'巨门','寅':'禄存','戌':'禄存','卯':'文曲','酉':'文曲','申':'廉贞','辰':'廉贞','巳':'武曲','未':'武曲','午':'破军' };
  const SHENZHU = { '子':'火星','午':'火星','丑':'天相','未':'天相','寅':'天梁','申':'天梁','卯':'天同','酉':'天同','辰':'文昌','戌':'文昌','巳':'天机','亥':'天机' };
  if (opts.mingZhi && MINGZHU[opts.mingZhi]) out['命主'] = { name:'命主', star: MINGZHU[opts.mingZhi], zhi: opts.mingZhi, basis:'卷二·安命主（按命宫地支）' };
  if (SHENZHU[yearZhi]) out['身主'] = { name:'身主', star: SHENZHU[yearZhi], zhi:'—', basis:`卷二·安身主（${yearZhi}年生人）` };

  return {
    stars: out, hua, yearGan, yearZhi, lunarMonth, lunarDay, hourZhi,
    source: '《紫微斗数全书》卷二·安星诀（中华典藏网点校本）',
    note: '辅佐煞化星按卷二逐诀安放；魁钺昼夜互易等异说见 guiren.js 三派并列，四化按生年干定。'
  };
}

/** 把安星结果并入 paipan 的星列表（每星带 gong 由调用方按命宫顺排） */
export function mergeStars(panStars, anResult) {
  if (!Array.isArray(panStars) || !anResult || !anResult.stars) return [];
  const extra = Object.values(anResult.stars)
    .filter((s) => s && s.zhi && s.zhi !== '—')
    .map((s) => ({ name: s.name, zhi: s.zhi, system: '辅佐煞化', basis: s.basis, ...(s.hua ? { hua: s.hua } : {}) }));
  return [...panStars, ...extra];
}

export function boundaryNote() {
  return '辅佐煞化星安诀据《紫微斗数全书》卷二（识典南阳堂刊本/中华典藏网本互校）逐字录入。' +
    '异文并列：魁钺「丙丁猪鸡位（亥酉）」取南阳堂刊本，中华版作「猪狗（亥戌）」；' +
    '四化庚年歌诀通行本作「庚日武阴同」（太阳禄、武曲权、太阴科、天同忌），南阳堂刊本作「庚日武同相」，本模块取通行本、异文并存。' +
    '魁钺昼夜顺逆另说见 guiren.js 三派并列。星曜仅为传统命理文化层符号，格局吉凶须合三方四正与运限，非确定性预测，不构成现实决策依据。';
}

export const ZiweiAstrology = { anXing, mergeStars, boundaryNote };
export default ZiweiAstrology;
