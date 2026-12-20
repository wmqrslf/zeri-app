/**
 * qimen-shigan.js — 奇门十干克应格局查表（纯函数）
 *
 * 【依据】用户提供的奇门十干克应格局表图片（天盘干×地盘干 81格，格局名+断语），
 *   数据见 data/qimen-shigan.json。传统奇门通说，各流派文字略异，原文待考。
 * 【功能】输入 qimen.paiPan 输出，按宫取天盘干+地盘干查表，给出该宫格局与断语。
 *   key = 天盘干 + 地盘干（如 天盘戊、地盘丙 → 戊丙 → 青龙返首）。
 * 【边界】术数文化层，不构成现实决策依据。
 */

export const BOUNDARY = '奇门十干克应格局：据用户提供的天盘干×地盘干81格表照录，传统奇门通说，各流派文字略异，原文待考，术数文化层，不构成现实决策依据';

/** 取某宫的十干克应格局 */
export function gongGeju(pan = {}, table = {}, gong) {
  const tian = (Array.isArray(pan.天盘) ? pan.天盘 : []).find(x => Number(x.gong) === Number(gong));
  const di = (Array.isArray(pan.地盘) ? pan.地盘 : []).find(x => Number(x.gong) === Number(gong));
  const tg = tian && tian.name, dg = di && di.name;
  if (!tg || !dg || tg === '—' || !/^[甲乙丙丁戊己庚辛壬癸]$/.test(tg) || !/^[甲乙丙丁戊己庚辛壬癸]$/.test(dg)) {
    return { known:false, gong, note:`第${gong}宫天盘「${tg||'—'}」或地盘「${dg||'—'}」无干，格局从略` };
  }
  const key = tg + dg;
  const g = table.geju && table.geju[key];
  if (!g) return { known:false, gong, key, note:`格局表未收录「${key}」组合，不臆造` };
  return { known:true, gong, key, tianGan:tg, diGan:dg, name:g.name, text:g.text, source:'奇门十干克应格局表（用户提供）' };
}

/** 全盘九宫格局 */
export function shiGanKeYing(pan = {}, table = {}) {
  if (!pan || !Array.isArray(pan.天盘) || !Array.isArray(pan.地盘) || !table || !table.geju) {
    return { known:false, note:'需传入奇门盘与十干克应表。' };
  }
  const list = [];
  for (let g = 1; g <= 9; g++) {
    const r = gongGeju(pan, table, g);
    if (r.known) list.push(r);
  }
  // 吉格/凶格粗分（依断语关键词，仅作提示，不作确定性判定）
  const good = list.filter(x => /吉|喜|利|升|得|成|遂|通|贵|助|赦|福/.test(x.text));
  const bad = list.filter(x => /凶|灾|祸|亡|败|伤|讼|狱|刑|不利|不吉|阻/.test(x.text));
  const summary = list.length
    ? `九宫格局：${list.map(x=>`第${x.gong}宫${x.name}`).join('、')}。其中吉象${good.length}宫、凶象${bad.length}宫（按断语关键词粗分，仅供参考）。`
    : '本盘无可查格局（天盘或地盘无干）。';
  return { known:true, list, good, bad, summary, boundary:BOUNDARY,
    source:'奇门十干克应格局表（用户提供，81格照录）' };
}

export const QimenShigan = { gongGeju, shiGanKeYing, boundaryNote:()=>BOUNDARY };
export default QimenShigan;
