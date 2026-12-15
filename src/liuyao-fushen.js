/**
 * liuyao-fushen.js — 六爻伏神/飞神（用神不上卦时取伏，京房八宫通例）
 *
 * 【规则】六爻排盘中，若所需六亲（用神）在本卦六爻中不见，则取本宫首卦
 * （八纯卦，如乾宫取「乾为天」）中该六亲所在的爻，作为「伏神」，伏藏于
 * 本卦同一爻位之下；本卦该爻即「飞神」。伏神须得飞神生扶、或值日辰月建、
 * 或得动爻生扶，方为有力；伏神被飞神克、被日月冲克则愈弱。
 *
 * 【可严格推算】伏神位置由三项结构化数据唯一确定，无门派争议：
 *   · 本宫归属（data/liuyao-tables.json 的 baGong：每宫8卦，含「本宫」八纯卦）
 *   · 八纯卦纳甲（naJia：上下卦各三爻地支）
 *   · 六亲取法（卦宫五行 vs 爻支五行生克）
 * 本模块只推「伏神/飞神是谁、在本卦何爻位、五行生克关系」，不替吉凶裁决；
 * 各派对伏神「得日月生扶、出伏、飞神生克」等应期细则有异，本模块不涉及。
 *
 * 民俗文化层，不构成现实决策依据。
 */

import { relationOfZhi as relationDetailOfZhi } from './liuyao-fushen-detail.js';

const SHENG = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
const KE = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
const ZHI_EL = { 子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', '巳': '火', 午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水' };

/** 六亲名 → 与「我」(宫五行) 的关系（按 liuyao.js liuQinOf 同口径） */
function liuQinOf(selfEl, zhi, tables) {
  const el = ZHI_EL[zhi];
  if (!el || !selfEl) return '兄弟';
  if (el === selfEl) return '兄弟';
  if (SHENG[el] === selfEl) return '父母';   // 生我
  if (SHENG[selfEl] === el) return '子孙';   // 我生
  if (KE[el] === selfEl) return '官鬼';      // 克我
  if (KE[selfEl] === el) return '妻财';      // 我克
  return '兄弟';
}

/**
 * 取本宫八纯卦（本宫卦）纳甲六爻的六亲列表。
 * 返回 [{ yao:1..6, zhi, liuQin }] 或 null。
 */
export function benGongLiuQin(gong, tables) {
  if (!tables || !tables.baGong) return null;
  let pure = null, palaceElement = null;
  // 结构一：按宫分组（data/liuyao-tables.json：{gong,element,guas:[8卦]}）
  const palace = tables.baGong.find((p) => p.gong === gong && Array.isArray(p.guas));
  if (palace) {
    pure = (palace.guas || []).find((g) => g.type === '本宫') || palace.guas[0];
    palaceElement = palace.element;
  } else {
    // 结构二：扁平 64 卦表（内嵌 FALLBACK：{name,upper,lower,gong,element,type}）
    const sameGong = tables.baGong.filter((g) => g.gong === gong);
    if (!sameGong.length) return null;
    pure = sameGong.find((g) => g.type === '本宫') || sameGong[0];
    palaceElement = pure.element;
  }
  if (!pure) return null;
  const triNa = (t) => {
    const row = (tables.naJia && tables.naJia[t]) || {};
    const inner = row.inner || {};
    const outer = row.outer || {};
    const iz = Array.isArray(inner) ? inner : (inner.zhi || []);
    const oz = Array.isArray(outer) ? outer : (outer.zhi || []);
    return [iz, oz];
  };
  const [inZhi, outZhi] = triNa(pure.lower);
  const [inZhi2, outZhi2] = triNa(pure.upper);
  // 本宫卦上下卦相同（八纯卦），取内卦三爻+外卦三爻
  const zhis = [...inZhi.slice(0, 3), ...outZhi2.slice(0, 3)];
  if (zhis.length < 6 || zhis.some((z) => !z)) return null;
  return zhis.map((zhi, i) => ({ yao: i + 1, zhi, liuQin: liuQinOf(palaceElement || (tables.naJia && tables.naJia[pure.upper] && tables.naJia[pure.upper].element), zhi, tables) }));
}

/**
 * 伏神：用神六亲不上本卦时，取本宫纯卦中该六亲所在爻。
 * @param gong 本宫名
 * @param yongLiuQin 用神六亲名
 * @param naJia 本卦六爻（[{yao,zhi,liuQin,dong,...}]）
 * @param tables 数据表
 * @returns null（用神已上卦或不可推）或 { fuYao, fuZhi, fuLiuQin, feiYao, feiZhi, feiLiuQin, relation, note }
 */
export function fushenOf(gong, yongLiuQin, naJia, tables) {
  if (!Array.isArray(naJia) || !yongLiuQin) return null;
  if (naJia.some((y) => y.liuQin === yongLiuQin)) return null; // 用神已上卦，不取伏
  const pure = benGongLiuQin(gong, tables);
  if (!pure) return null;
  const fu = pure.find((y) => y.liuQin === yongLiuQin);
  if (!fu) return null;
  const fei = naJia[fu.yao - 1] || null;
  const fuEl = ZHI_EL[fu.zhi], feiEl = fei ? ZHI_EL[fei.zhi] : '';
  let relation = '平';
  if (feiEl) {
    if (SHENG[feiEl] === fuEl) relation = '飞生伏';
    else if (KE[feiEl] === fuEl) relation = '飞克伏';
    else if (SHENG[fuEl] === feiEl) relation = '伏生飞';
    else if (KE[fuEl] === feiEl) relation = '伏克飞';
    else relation = '比和';
  }
  // 典籍定名（卜筮正宗第二篇）：飞来生伏/泄气/出暴/入墓绝，优先于简化五行关系名
  const detail = fei && fei.zhi ? relationDetailOfZhi(fu.zhi, fei.zhi) : null;
  return {
    fuYao: fu.yao, fuZhi: fu.zhi, fuLiuQin: fu.liuQin,
    feiYao: fei ? fei.yao : fu.yao, feiZhi: fei ? fei.zhi : '', feiLiuQin: fei ? fei.liuQin : '',
    relation,
    relationDetail: detail ? detail.full : relation,
    note: `用神「${yongLiuQin}」不上本卦，取本宫「${gong}」纯卦第${fu.yao}爻「${fu.liuQin}·${fu.zhi}」为伏神，伏于本卦第${fu.yao}爻「${fei ? fei.liuQin + '·' + fei.zhi : '—'}」（飞神）之下；飞伏关系：${detail ? detail.full : relation}。`
  };
}

export function boundaryNote() {
  return '伏神/飞神据京房八宫通例：用神不上卦时取本宫八纯卦中该六亲所在爻为伏神，伏于本卦同爻位（飞神）之下，并以五行生克标飞伏关系。' +
    '各派对伏神值日月、出伏、飞神生克与应期细则有异，本模块只推伏飞位置与生克关系、不替吉凶裁决；民俗文化层，不构成现实决策依据。';
}

export const LiuyaoFushen = { benGongLiuQin, fushenOf, boundaryNote };
export default LiuyaoFushen;
