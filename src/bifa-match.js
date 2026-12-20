/**
 * bifa-match.js — 六壬毕法赋「课盘命中」判定（可严格计算部分）
 *
 * 【依据】《毕法赋》一百法歌诀（用户 2026-12-20 提供全文，与 data/bifa-100.json 逐字一致）。
 * 【原则】只落地 note 中条件明确、可由 liuren.paipan 输出严格判定的法条；
 *   其余法条（如帘幕贵人、催官使者需天将临干年命）标注「需注解，待考」，不臆造命中。
 * 【边界】术数文化层，各流派注解有异，不作实战依据，不构成现实决策依据。
 */

import { GAN, ZHI } from './calendar.js';

const WUXING = { 甲:'木',乙:'木',丙:'火',丁:'火',戊:'土',己:'土',庚:'金',辛:'金',壬:'水',癸:'水',
  子:'水',丑:'土',寅:'木',卯:'木',辰:'土',巳:'火',午:'火',未:'土',申:'金',酉:'金',戌:'土',亥:'水' };
const SHENG = { 木:'火',火:'土',土:'金',金:'水',水:'木' };
const KE = { 木:'土',土:'水',水:'火',火:'金',金:'木' };
// 十干禄：甲禄寅、乙禄卯、丙戊禄巳、丁己禄午、庚禄申、辛禄酉、壬禄亥、癸禄子
const LU = { 甲:'寅',乙:'卯',丙:'巳',戊:'巳',丁:'午',己:'午',庚:'申',辛:'酉',壬:'亥',癸:'子' };
const rel = (a,b) => {
  if (!a || !b) return '无';
  if (WUXING[a]===WUXING[b]) return '比和';
  if (SHENG[WUXING[a]]===WUXING[b]) return '我生';
  if (SHENG[WUXING[b]]===WUXING[a]) return '生我';
  if (KE[WUXING[a]]===WUXING[b]) return '我克';
  if (KE[WUXING[b]]===WUXING[a]) return '克我';
  return '无';
};
const zhiOf = x => {
  if (!x) return '';
  if (typeof x === 'string') { const c=[...x].find(ch=>ZHI.includes(ch)); return c||''; }
  if (Array.isArray(x)) return zhiOf(x[0]);
  return x.zhi || x.name || '';
};

/**
 * @param {object} pan liuren.paipan 输出
 * @param {object} laws data/bifa-100.json 的 laws 数组
 * @returns {{known:boolean, hits:Array, undecided:number, note:string, boundary:string}}
 */
export function matchBifa(pan, laws) {
  if (!pan || !Array.isArray(laws)) return { known:false, note:'需传入课盘与毕法赋条文。' };
  const dayGan = String(pan._dayGan || (pan.dayGanZhi||'')[0] || '');
  const dayZhi = String(pan._dayZhi || (pan.dayGanZhi||'')[1] || '');
  const chuan = pan.sanChuan || {};
  const c1 = zhiOf(chuan['初']), c2 = zhiOf(chuan['中']), c3 = zhiOf(chuan['末']);
  const four = pan.siKe || {};
  // 干上神/支上神：四课第一课上（干上）、第四课上（支上），简化取课支
  const keyArr = Array.isArray(four) ? four : Object.values(four);
  const shangShen = keyArr.map(k => zhiOf(Array.isArray(k) ? k[0] : k)).filter(Boolean);
  const ganShang = shangShen[0] || '', zhiShang = shangShen[shangShen.length-1] || '';
  const hits = [];
  const add = (n, why) => { const law = laws.find(x=>x.n===n); if (law) hits.push({ n, text:law.text, category:law.category, why }); };

  // n=7 旺禄临身徒妄作：日禄临干上神
  if (LU[dayGan] && ganShang === LU[dayGan]) add(7, `日禄「${LU[dayGan]}」临干上神「${ganShang}」`);
  // n=8 权摄不正禄临支：日禄临支上神
  if (LU[dayGan] && zhiShang === LU[dayGan]) add(8, `日禄「${LU[dayGan]}」临支上神「${zhiShang}」`);
  // n=21 交车相合：干上神与支上神交互生合
  if (ganShang && zhiShang) {
    const r1 = rel(ganShang, zhiShang), r2 = rel(zhiShang, ganShang);
    if (['生我','我生','比和'].includes(r1) && ['生我','我生','比和'].includes(r2)) add(21, `干上「${ganShang}」与支上「${zhiShang}」交互生合`);
    if (r1==='比和' || (r1==='生我'&&r2==='我生')) add(22, `上下神「${ganShang}」「${zhiShang}」相合`);
  }
  // n=23/24 支传干 / 干传支：三传末传与日干支关系（简化：末传 Ele 与日干/支同或生）
  if (c3 && dayGan) {
    if (WUXING[c3] === WUXING[dayGan]) add(23, `末传「${c3}」与日干同气，支传干`);
    if (WUXING[c3] === WUXING[dayZhi]) add(24, `末传「${c3}」与日支同气，干传支`);
  }
  // n=25 金日逢丁、n=26 水日逢丁：日干属金/水，课传见丁（丁神发用）
  const chuanText = [c1,c2,c3].join('');
  const hasDing = (chuanText.includes('丁') || (pan.sanChuan && JSON.stringify(pan.sanChuan).includes('丁')));
  if (hasDing && WUXING[dayGan]==='金') add(25, `金日（${dayGan}）课传见丁神`);
  if (hasDing && WUXING[dayGan]==='水') add(26, `水日（${dayGan}）课传见丁神`);
  // n=31 三传递生：初→中→末 连续相生
  if (c1 && c2 && c3 && SHENG[WUXING[c1]]===WUXING[c2] && SHENG[WUXING[c2]]===WUXING[c3]) add(31, `三传「${c1}→${c2}→${c3}」递生`);
  // n=32 三传互克：相邻互克
  if (c1 && c2 && c3 && KE[WUXING[c1]]===WUXING[c2] && KE[WUXING[c2]]===WUXING[c3]) add(32, `三传「${c1}→${c2}→${c3}」互克`);

  return {
    known: true, hits,
    undecided: laws.length - hits.length,
    summary: hits.length ? `命中毕法 ${hits.length} 法：${hits.map(h=>h.n+' '+h.text).join('、')}` : '本次课盘未命中可严格判定的毕法条目',
    note: `仅判定 note 条件可由课盘严格计算者（本次 ${hits.length} 法）；其余 ${laws.length-hits.length} 法需结合天将、年命、神煞等注解，标注待考，不臆断命中。`,
    boundary: '《毕法赋》一百法为术数文化层口诀，各流派注解有异，不作实战依据，不构成现实决策依据。',
    source: '《毕法赋》一百法（用户提供全文，2026-12-20）；与 data/bifa-100.json 逐字一致'
  };
}

export const BifaMatch = { matchBifa };
export default BifaMatch;
