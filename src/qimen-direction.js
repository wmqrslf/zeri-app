/**
 * qimen-direction.js — 奇门方位综合研判（文化层纯函数）
 *
 * 【依据】奇门通说：八门吉凶（开休生吉、景平、杜伤死惊凶）、
 *   九星吉凶（天心天任天辅天禽吉、天冲天芮天柱天蓬凶）、
 *   八神吉凶（值符九天九地太阴六合吉、腾蛇白虎玄武凶）、
 *   十干克应格局断语（用户 Excel 表）。
 * 【功能】把一盘四维信息按宫综合，给出「方位可用/不可用」明确结论与理由。
 * 【边界】各流派取用有异，此为文化层简化加权，不作实战依据，不构成现实决策依据。
 */

import { QimenShigan } from './qimen-shigan.js';

const MEN = { '开门':'吉','休门':'吉','生门':'吉','景门':'平','杜门':'凶','伤门':'凶','死门':'凶','惊门':'凶' };
const XING = { '天心':'吉','天任':'吉','天辅':'吉','天禽':'吉','天冲':'凶','天芮':'凶','天柱':'凶','天蓬':'凶' };
const SHEN = { '值符':'吉','九天':'吉','九地':'吉','太阴':'吉','六合':'吉','腾蛇':'凶','白虎':'凶','玄武':'凶' };
const GUA_FANG = { 1:'西北（乾）',2:'正北（坎）',3:'东北（艮）',4:'正东（震）',5:'中宫',6:'东南（巽）',7:'正南（离）',8:'西南（坤）',9:'正西（兑）' };
const SCORE = { '吉':1, '平':0, '凶':-1 };

/** 综合研判全盘九宫方位 */
export function judgeDirections(pan = {}, shiganTable = {}) {
  if (!pan || !Array.isArray(pan.八门) || !Array.isArray(pan.九星) || !Array.isArray(pan.八神)) {
    return { known:false, note:'需传入完整奇门盘（八门/九星/八神）。' };
  }
  const find = (arr, g) => (Array.isArray(arr) ? arr.find(x => Number(x.gong)===Number(g)) : null);
  const sg = (shiganTable && shiganTable.geju) ? QimenShigan.shiGanKeYing(pan, shiganTable) : null;
  const sgMap = {};
  if (sg && sg.known) for (const x of sg.list) sgMap[x.gong] = x;

  const list = [];
  for (let g = 1; g <= 9; g++) {
    const men = find(pan.八门, g), xing = find(pan.九星, g), shen = find(pan.八神, g);
    const mn = men && men.name, xn = xing && xing.name, sn = shen && shen.name;
    if (!mn || mn === '—') continue;
    const parts = [];
    let total = 0;
    if (MEN[mn]) { total += SCORE[MEN[mn]] * 2; parts.push(`门「${mn}」${MEN[mn]}`); }
    if (XING[xn]) { total += SCORE[XING[xn]]; parts.push(`星「${xn}」${XING[xn]}`); }
    if (SHEN[sn]) { total += SCORE[SHEN[sn]]; parts.push(`神「${sn}」${SHEN[sn]}`); }
    const gx = sgMap[g];
    if (gx) {
      const gt = /吉|喜|利|升|得|成|遂|通|贵|助|赦|福/.test(gx.text) ? '吉'
        : /凶|灾|祸|亡|败|伤|讼|狱|刑|不利|不吉|阻/.test(gx.text) ? '凶' : '平';
      total += SCORE[gt]; parts.push(`格局「${gx.name}」${gt}`);
    }
    const grade = total >= 3 ? '大吉' : total >= 1 ? '吉' : total === 0 ? '平' : total >= -2 ? '凶' : '大凶';
    const usable = ['大吉','吉'].includes(grade);
    const advice = usable
      ? `${GUA_FANG[g] || ('第'+g+'宫')}可用：宜在此方办事、谈判、出行`
      : grade === '平' ? `${GUA_FANG[g] || ('第'+g+'宫')}平势：可用但无突出助力，宜守常规`
      : `${GUA_FANG[g] || ('第'+g+'宫')}不宜：重要事项避开此方，或择时辰再议`;
    list.push({ gong:g, fang:GUA_FANG[g] || ('第'+g+'宫'), men:mn, xing:xn, shen:sn,
      geju:gx ? gx.name : '', grade, score:total, usable, reason:parts.join('；'), advice });
  }
  list.sort((a,b) => b.score - a.score);
  const best = list[0] || null, worst = list[list.length-1] || null;
  const summary = best
    ? `本盘方位以「${best.fang}」为佳（${best.grade}：${best.reason}）；「${worst.fang}」最忌（${worst.grade}）。此为民俗文化层参考，不作实战依据。`
    : '本盘无可用方位数据。';
  return { known:true, list, best, worst, summary,
    boundary:'奇门方位综合研判为文化层简化加权（八门/九星/八神/十干克应），各流派取用有异，不作实战依据，不构成现实决策依据。' };
}

export const QimenDirection = { judgeDirections };
export default QimenDirection;
