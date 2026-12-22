/**
 * shensha-xiong.js — 择日凶神方位（据《协纪辨方书》卷三·义例一逐字起例）
 *
 * 【依据】工程内 data/classics-full.json（《协纪辨方书》点校本）卷三·义例一：
 *   丧门、吊客、官符、白虎、死符/小耗、大耗、飞廉等条。
 * 【口径】只落地原文中可严格计算的方位起例（按年支查）；均为民俗文化层，
 *   官修《协纪》虽有收录但不代表预测准确，不构成现实决策依据。
 */

import { ZHI } from './calendar.js';

const yi = z => ZHI.indexOf(String(z || ''));
const at = i => ZHI[((i % 12) + 12) % 12];

/** 永年凶神方位表：按年支返回 {name, zhi, fang, source, note} */
export function xiongShaOfYear(yearZhi) {
  const y = yi(yearZhi);
  if (y < 0) return { known:false, note:'需有效年支（子~亥）。' };
  const list = [
    { name:'丧门', zhi:at(y + 2), source:'《协纪辨方书》卷三·义例一·丧门，引《蓬瀛书》「子年在寅顺行十二辰」（岁前二辰）', note:'主死丧哭泣，所理之地不可兴举。' },
    { name:'吊客', zhi:at(y - 2), source:'《协纪辨方书》卷三·义例一·吊客，引《蓬瀛书》「子年在戌顺行十二辰」（岁后二辰，与官符对冲）', note:'主疾病哀泣，忌兴造、问病、吊孝。' },
    { name:'官符', zhi:at(y + 4), source:'《协纪辨方书》卷三·义例一·官符「常居岁前四辰」，曹震圭「居三合前辰」', note:'主官府词讼，所理之方不可兴土工。' },
    { name:'白虎', zhi:at(y - 4), source:'《协纪辨方书》卷三·义例一·白虎「常居岁后四辰」，曹震圭「居三合后辰」', note:'主丧服之灾，所居之地犯之宜慎。' },
    { name:'死符', zhi:at(y + 5), source:'《协纪辨方书》卷三·义例一·死符「常居岁前五辰」，曹震圭「太岁自绝之辰」', note:'主死亡，忌营冢墓、穿凿。' },
    { name:'小耗', zhi:at(y + 5), source:'《协纪辨方书》卷三·义例一·小耗「常居岁前五辰」，与死符同位', note:'主遗亡虚惊，忌运动、兴贩。' },
    { name:'大耗', zhi:at(y + 6), source:'《协纪辨方书》卷三·义例一·大耗「常居岁冲之地」，即岁破', note:'主寇贼惊恐，忌营造仓库、纳财。' },
  ];
  // 飞廉：广圣历逐支表（子申、丑酉、寅戌、卯巳、辰午、巳未、午寅、未卯、申辰、酉亥、戌子、亥丑）
  const FEILIAN = { '子':'申','丑':'酉','寅':'戌','卯':'巳','辰':'午','巳':'未','午':'寅','未':'卯','申':'辰','酉':'亥','戌':'子','亥':'丑' };
  list.push({ name:'飞廉', zhi:FEILIAN[yearZhi], source:'《协纪辨方书》卷三·义例一·飞廉，引《广圣历》「子年在申、丑年在酉……」逐支表', note:'亦名大煞，主官府口舌、疾病遗亡，忌兴工动土。' });
  return { known:true, yearZhi, list:list.map(x=>({ ...x, fang:x.zhi + '方' })),
    summary:`${yearZhi}年凶神：${list.map(x=>x.name + x.zhi).join('、')}`,
    boundary:'据《协纪辨方书》卷三义例一起例，术数文化层，官修典籍收录不代表预测准确，不构成现实决策依据。' };
}

/** 某方是否犯某年凶神 */
export function fangFanXiong(yearZhi, fangZhi) {
  const r = xiongShaOfYear(yearZhi);
  if (!r.known) return { known:false, note:'年支无效。' };
  const hits = r.list.filter(x=>x.zhi===fangZhi);
  return { known:true, yearZhi, fangZhi, hits,
    verdict: hits.length ? '犯凶神' : '不犯',
    note: hits.length ? `${fangZhi}方犯${hits.map(x=>x.name).join('、')}：${hits.map(x=>x.note).join('；')}` : `${fangZhi}方未见上述年凶神。` };
}

export const ShenshaXiong = { xiongShaOfYear, fangFanXiong };
export default ShenshaXiong;
