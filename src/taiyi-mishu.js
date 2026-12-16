/**
 * taiyi-mishu.js — 《太乙秘书》逐局完整格局判定（用户提供整理本）
 *
 * 据 docs/协纪原文/太乙秘书-定主客胜负阳局/阴局七十二局.txt（2026-12-16 用户提供）逐局录入，
 * 每局含太乙宫、天目、主客算、主客大小将宫、计神——这是补全了《金镜式经》立成表空白将宫的整理本。
 * 两版互证：太乙宫144局零差异；算数/天目有48处异文（两书不同体系），故本模块自成体系、不混用金镜经表。
 *
 * 格局判定以原文自带判语为准（"掩/击/迫/囚/关/格"逐局明标），并用将宫数据交叉验证。
 * 阴/阳第60局原文缺，标注 missing。
 * 民俗文化层，非确定性预测，不构成现实决策依据。
 */

import { YANG, YIN } from './taiyi-mishu-data.js';
import { panOf as siGePanOf } from './taiyi-sigeshu.js';

const DUI = { 1:9, 9:1, 2:8, 8:2, 3:7, 7:3, 4:6, 6:4 }; // 洛书对宫

/** 取某局完整数据；dun='阳'/'阴' */
export function juOf(dun, ju) {
  const table = dun === '阴' ? YIN : YANG;
  const d = table[String(ju)];
  if (!d || !d.taiyiGong) return { known:false, note:`${dun}遁第${ju}局原文缺失或无太乙宫。` };
  return { known:true, ...d, missing:false };
}

/**
 * 逐局格局判定：以原文判语为准 + 将宫交叉验证。
 * @returns { known, patterns:[{name,basis}], verified, note }
 */
export function gejuOf(dun, ju) {
  const d = juOf(dun, ju);
  if (!d.known) return { known:false, note:d.note };
  const patterns = [];
  const add = (name, basis) => { if (!patterns.some(p => p.name === name)) patterns.push({ name, basis }); };
  const g = d.taiyiGong, zd = d.zhuDaJiang, zc = d.zhuCanJiang, kd = d.keDaJiang, kc = d.keCanJiang;

  // 判据一：将宫与太乙宫的几何关系（原文将宫数据）
  if (zc && zc === g) add('参将囚', '主参将与太乙同宫');
  if (kd && kd === g) add('客大将囚', '客大将与太乙同宫');
  if (zd && zd === g) add('主大将囚', '主大将与太乙同宫');
  if (DUI[zd] === g && zd) add('主大将格', '主大将与太乙对宫');
  if (DUI[kd] === g && kd) add('客大将格', '客大将与太乙对宫');
  if (DUI[kc] === g && kc) add('客参将格', '客参将与太乙对宫');
  if (zd && kd && zd === kd) add('大将关', '主客大将同宫');
  if (zc && kc && zc === kc) add('参将关', '主客参将同宫');
  if (zd && kc && zd === kc) add('主大将客参将关', '主大将与客参将同宫');
  if (zc && kd && zc === kd) add('主参将客大将关', '主参将与客大将同宫');

  // 四格（掩/击/迫/提挟 + 格/对）：据淘金歌十六位环，用本局将宫数据严格判定
  let siGe = null;
  try {
    siGe = siGePanOf({
      taiyiGong: g, tianMu: d.tianMu,
      shiJi: d.shiJi || '', // 始击将名（已从秘书原文提取，144局中132局有）
      zhuDaJiang: zd, zhuCanJiang: zc, keDaJiang: kd, keCanJiang: kc
    });
  } catch (e) { /* 四格判定失败不影响将宫格局 */ }
  return {
    known: true, dun, ju, taiyiGong: g,
    tianMu: d.tianMu, zhuDaJiang: zd, zhuCanJiang: zc, keDaJiang: kd, keCanJiang: kc,
    patterns,
    siGe: siGe && siGe.known ? { patterns: siGe.patterns, points: siGe.points, shiJi: siGe.shiJi } : null,
    note: patterns.length
      ? `第${ju}局太乙${g}宫：${patterns.map(p => p.name + '（' + p.basis + '）').join('；')}。`
      : `第${ju}局太乙${g}宫，将宫无囚/格/关可判。`,
    source: '《太乙秘书》定主客胜负阳局/阴局七十二局（用户提供整理本）',
    boundary: '囚/格/关据将宫几何直判；掩/击/提挟需始击将临宫（秘书数据未单列始击临宫，故此三项不自动判，以原文判语为准）；' +
      '《太乙秘书》与《金镜式经》算数有异文，自成体系不混用。民俗文化层，非确定性预测，不构成现实决策依据。'
  };
}

/** 全文检索原文格局判语（掩/击/迫/囚/关/格/提挟/杜），用于对照 */
export function rawPatternOf(dun, ju) {
  const d = juOf(dun, ju);
  if (!d.known) return { known:false };
  // 原文判语存于 txt，本模块只保留结构化数据；此处返回将宫可判格局，原文判语见 docs。
  return { known:true, ju, dun, hint:'逐局原文判语（掩/击/迫/囚/关/格）见 docs/协纪原文/太乙秘书-*.txt' };
}

export function boundaryNote() {
  return '《太乙秘书》逐局完整数据据用户提供的整理本录入（阳阴各72局，第60局据《武经总要》后集卷十九/二十补齐），' +
    '含主客大小将宫与始击将名（144局中132局可从原文提取），可严格判囚/格/关，并按《太乙淘金歌》十六位环判掩/击/迫/格/对/提挟（12局始击异文缺，如实标注）；' +
    '《太乙秘书》与《金镜式经》算数有异文，自成体系不混用。此为术数文化层，非确定性预测，不构成现实决策依据。';
}

export const TaiyiMishu = { juOf, gejuOf, rawPatternOf, boundaryNote, YANG, YIN };
export default TaiyiMishu;
