/**
 * wangxiang.js — 用日旺相休囚法（据《协纪辨方书》卷三十四·利用二）
 * 日干旺相得令为上吉、休囚无气为凶。用于择日精度校准，民俗文化层。
 */

import { GAN, ZHI } from './calendar.js';

// 五行
const WX = { '甲': '木', '乙': '木', '丙': '火', '丁': '火', '戊': '土', '己': '土', '庚': '金', '辛': '金', '壬': '水', '癸': '水' };
const ZWX = { '寅': '木', '卯': '木', '巳': '火', '午': '火', '申': '金', '酉': '金', '亥': '水', '子': '水', '辰': '土', '戌': '土', '丑': '土', '未': '土' };
const SHENG = { '木': '火', '火': '土', '土': '金', '金': '水', '水': '木' };
const KE = { '木': '土', '土': '水', '水': '火', '火': '金', '金': '木' };

/** 月令（节气月地支→季节五行）。简化：寅卯月春木、巳午夏火、申酉秋金、亥子冬水、辰戌丑未土旺 */
function monthElement(monthZhi) {
  return ZWX[monthZhi] || '土';
}

/**
 * 日干在月令的旺相休囚死状态（卷三十四原文）：
 * 当令者旺、受生者相、生月令者休、克月令者囚、受克于月令者死。
 */
export function dayGanState(dayGan, monthZhi) {
  const g = WX[dayGan], m = monthElement(monthZhi);
  if (!g) return { state: '未知', verdict: '中性', note: '日干无法解析' };
  let state, verdict, note;
  if (g === m) { state = '旺'; verdict = '吉'; note = `${dayGan}干当${m}令而旺，上吉`; }
  else if (SHENG[m] === g) { state = '相'; verdict = '吉'; note = `${dayGan}干受月令${m}所生而相，吉`; }
  else if (SHENG[g] === m) { state = '休'; verdict = '中性'; note = `${dayGan}干生月令${m}而休，力弱`; }
  else if (KE[g] === m) { state = '囚'; verdict = '凶'; note = `${dayGan}干克月令${m}而囚，不吉`; }
  else { state = '死'; verdict = '凶'; note = `${dayGan}干受月令${m}克而死，凶`; }
  return { state, verdict, note, dayGan, monthElement: m, source: '《协纪辨方书》卷三十四·用日法（旺相休囚）' };
}

/** 得禄：日干禄在何支（甲禄寅、乙禄卯…），卷三十四"寅月甲日、卯月乙日得令又得禄，吉上加吉" */
const LU = { '甲': '寅', '乙': '卯', '丙': '巳', '丁': '午', '戊': '巳', '己': '午', '庚': '申', '辛': '酉', '壬': '亥', '癸': '子' };
export function deLu(dayGan, monthZhi) {
  const hit = LU[dayGan] === monthZhi;
  return { hit, lu: LU[dayGan], note: hit ? `${dayGan}日得禄于${monthZhi}月，得令又得禄，吉上加吉` : `${dayGan}禄在${LU[dayGan]}，本月非禄`, source: '《协纪辨方书》卷三十四·用日法' };
}

/** 综合评估某日干支在给定月的旺相 */
export function evaluate(dayGan, monthZhi) {
  const st = dayGanState(dayGan, monthZhi);
  const lu = deLu(dayGan, monthZhi);
  let score = 50;
  if (st.state === '旺') score += 20;
  else if (st.state === '相') score += 12;
  else if (st.state === '休') score -= 4;
  else if (st.state === '囚') score -= 12;
  else if (st.state === '死') score -= 18;
  if (lu.hit) score += 10;
  score = Math.max(0, Math.min(100, score));
  const verdict = score >= 72 ? '吉' : score <= 38 ? '凶' : '中性';
  return {
    dayGan, monthZhi, state: st.state, deLu: lu.hit, score, verdict,
    summary: `${dayGan}日于${monthZhi}月${st.state}${lu.hit ? '·得禄' : ''}，综合「${verdict}」（${score}分）`,
    note: st.note + '；' + lu.note,
    source: st.source,
    boundary: '旺相休囚为民俗文化层择日参考，各书有异，原文待考，不构成现实决策依据。'
  };
}

export function boundaryNote() {
  return '用日旺相休囚法据《协纪辨方书》卷三十四·利用二，日干旺相得令为吉、休囚无气为凶；民俗文化层，各书有异，原文待考，不构成现实决策依据。';
}

export const Wangxiang = { dayGanState, deLu, evaluate, boundaryNote };
export default Wangxiang;
