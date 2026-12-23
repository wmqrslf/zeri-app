/**
 * shensha-xiong.js — 择日凶神方位（据《协纪辨方书》卷三·义例一逐字起例）
 *
 * 【依据】工程内 data/classics-full.json（《协纪辨方书》点校本）卷三·义例一：
 *   丧门、吊客、官符、白虎、死符/小耗、大耗、飞廉等条。
 * 【口径】只落地原文中可严格计算的方位起例（按年支查）；均为民俗文化层，
 *   官修《协纪》虽有收录但不代表预测准确，不构成现实决策依据。
 */

import { GAN, ZHI } from './calendar.js';

const yi = z => ZHI.indexOf(String(z || ''));
const at = i => ZHI[((i % 12) + 12) % 12];
const gi = g => GAN.indexOf(String(g || ''));

/** 金神方位（堪舆经，按年干五虎遁得庚辛及纳音金之位） */
const JINSHEN = {
  '甲': ['午','未','申','酉'], '己': ['午','未','申','酉'],
  '乙': ['辰','巳'], '庚': ['辰','巳'],
  '丙': ['子','丑','寅','卯','午','未'], '辛': ['子','丑','寅','卯','午','未'],
  '丁': ['寅','卯','戌','亥'], '壬': ['寅','卯','戌','亥'],
  '戊': ['申','酉','子','丑'], '癸': ['申','酉','子','丑']
};
/** 黄幡（三合墓辰，广圣历） */
const HUANGFAN = { '寅午戌':'戌', '申子辰':'辰', '亥卯未':'未', '巳酉丑':'丑' };
const sanheOf = z => ['寅午戌','申子辰','亥卯未','巳酉丑'].find(g => g.includes(z));

/** 永年凶神方位表：按年支（可选年干）返回 {name, zhi, fang, source, note} */
export function xiongShaOfYear(yearZhi, yearGan) {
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
  // 黄幡/豹尾（三合墓辰与对冲）
  const hf = HUANGFAN[sanheOf(yearZhi)];
  if (hf) {
    list.push({ name:'黄幡', zhi:hf, source:'《协纪辨方书》卷三·义例一·黄幡，引《广圣历》「寅午戌岁在戌、申子辰岁在辰、亥卯未岁在未、巳酉丑岁在丑」（三合墓辰）', note:'旌旗华盖之象，忌开门取土、嫁娶纳财。' });
    list.push({ name:'豹尾', zhi:at(yi(hf) + 6), source:'《协纪辨方书》卷三·义例一·豹尾「常居黄幡对冲」', note:'忌嫁娶、纳奴婢、进六畜及兴造。' });
  }
  // 金神（按年干，堪舆经逐干表；多支并列）
  const g = String(yearGan || '').trim();
  const jinShen = gi(g) >= 0 && JINSHEN[g]
    ? { known:true, yearGan:g, zhis:JINSHEN[g], fangs:JINSHEN[g].map(z=>z+'方'),
        source:'《协纪辨方书》卷三·义例一·金神，引《堪舆经》「甲己之年在午未申酉、乙庚之年在辰巳、丙辛之年在子丑寅卯午未、丁壬之年在寅卯戌亥、戊癸之年在申酉子丑」',
        note:'主兵戈丧乱水旱瘟疫，忌筑城池、兴工上梁、出军移徙；犯干神（天金神）其忌尤甚。' }
    : { known:false, note:'未提供年干，金神从略。' };
  return { known:true, yearZhi, yearGan:g || '', jinShen, list:list.map(x=>({ ...x, fang:x.zhi + '方' })),
    summary:`${yearZhi}年凶神：${list.map(x=>x.name + x.zhi).join('、')}` + (jinShen.known ? `；金神：${jinShen.zhis.join('、')}` : ''),
    boundary:'据《协纪辨方书》卷三义例一起例，术数文化层，官修典籍收录不代表预测准确，不构成现实决策依据。' };
}

/** 某方是否犯某年凶神 */
export function fangFanXiong(yearZhi, fangZhi, yearGan) {
  const r = xiongShaOfYear(yearZhi, yearGan);
  if (!r.known) return { known:false, note:'年支无效。' };
  const hits = r.list.filter(x=>x.zhi===fangZhi);
  const jin = r.jinShen && r.jinShen.known && r.jinShen.zhis.includes(fangZhi);
  if (jin) hits.push({ name:'金神', zhi:fangZhi, note:r.jinShen.note, source:r.jinShen.source });
  return { known:true, yearZhi, fangZhi, hits,
    verdict: hits.length ? '犯凶神' : '不犯',
    note: hits.length ? `${fangZhi}方犯${hits.map(x=>x.name).join('、')}：${hits.map(x=>x.note).join('；')}` : `${fangZhi}方未见上述年凶神。` };
}

export const ShenshaXiong = { xiongShaOfYear, fangFanXiong };
export default ShenshaXiong;
