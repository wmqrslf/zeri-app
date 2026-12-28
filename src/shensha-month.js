/**
 * shensha-month.js — 协纪月神日神起例（吉神4组 + 凶神4组）
 *
 * 【依据】《钦定协纪辨方书》卷五·义例三、卷六·义例四（工程内 data/classics-full.json 点校本）：
 *   天恩、天愿、母仓、四相（吉）；四废、四忌、四穷、归忌（凶）。
 *   均为按干支/季节直接查表的可严格计算起例，不含星煞推衍或师承口传。
 * 【口径】民俗文化层，官修收录不代表预测准确，不构成现实决策依据。
 */

import { GAN, ZHI } from './calendar.js';

const gi = g => GAN.indexOf(String(g || ''));
const zi = z => ZHI.indexOf(String(z || ''));
const gAt = i => GAN[((i % 10) + 10) % 10];

/** 判断某日干支是否命中下列神煞；day = {gan, zhi} 或 '甲子' */
export function monthShenshaOf(day, monthZhi) {
  const s = typeof day === 'string' ? day : ((day && day.gan || '') + (day && day.zhi || ''));
  const g = s[0], z = s[1];
  const gi_ = gi(g), zi_ = zi(z), mz = String(monthZhi || '');
  if (gi_ < 0 || zi_ < 0) return { known:false, note:'需有效日干支（如 甲子）。' };
  const season = ['寅','卯','辰'].includes(mz) ? '春'
    : ['巳','午','未'].includes(mz) ? '夏'
    : ['申','酉','戌'].includes(mz) ? '秋'
    : ['亥','子','丑'].includes(mz) ? '冬' : '';
  const out = [];
  const add = (name, auspicious, hit, source, note) => {
    if (hit) out.push({ name, auspicious, source, note });
  };
  // 天恩：甲子(0)~戊辰(4)、己卯(15)~癸未(19)、己酉(45)~癸丑(49)，共15日
  let seq = -1;
  for (let k = 0; k < 60; k++) if (k % 10 === gi_ && k % 12 === zi_) { seq = k; break; }
  const tianEnOk = (seq >= 0 && seq <= 4) || (seq >= 15 && seq <= 19) || (seq >= 45 && seq <= 49);
  add('天恩', '吉', tianEnOk, '《协纪辨方书》卷五·义例三·天恩引《历例》「甲子至戊辰、己卯至癸未、己酉至癸丑凡一十五日」', '施恩布政、恤孤兴宴之吉辰');

  // 天愿：逐月干支表（历例）
  const TIANYUAN = { '寅':'甲午','卯':'甲戌','辰':'乙酉','巳':'丙子','午':'丁丑','未':'戊午','申':'甲寅','酉':'丙辰','戌':'辛卯','亥':'戊辰','子':'甲子','丑':'癸未' };
  add('天愿', '吉', mz && TIANYUAN[mz] === s, '《协纪辨方书》卷五·义例三·天愿引《历例》逐月干支表', '宜嫁娶、纳财、敦睦亲族');

  // 母仓：春亥子、夏寅卯、秋辰戌丑未、冬申酉、土王后巳午
  const MUCANG = { '春':['亥','子'], '夏':['寅','卯'], '秋':['辰','戌','丑','未'], '冬':['申','酉'] };
  add('母仓', '吉', season && MUCANG[season].includes(z), '《协纪辨方书》卷五·义例三·母仓引《历例》「春亥子、夏寅卯、秋辰戌丑未、冬申酉、土王后巳午」', '宜养育群畜、栽植种莳');

  // 四相：春丙丁、夏戊己、秋壬癸、冬甲乙
  const SIXIANG = { '春':['丙','丁'], '夏':['戊','己'], '秋':['壬','癸'], '冬':['甲','乙'] };
  add('四相', '吉', season && SIXIANG[season].includes(g), '《协纪辨方书》卷五·义例三·四相引《历例》「春丙丁、夏戊巳、秋壬癸、冬甲乙」', '宜修营起工、养育生财、移徙远行');

  // 四废：春庚申辛酉、夏壬子癸亥、秋甲寅乙卯、冬丙午丁巳
  const SIFEI = { '春':['庚申','辛酉'], '夏':['壬子','癸亥'], '秋':['甲寅','乙卯'], '冬':['丙午','丁巳'] };
  add('四废', '凶', season && SIFEI[season].includes(s), '《协纪辨方书》卷五·义例三·四废引《历例》「春庚申辛酉、夏壬子癸亥、秋甲寅乙卯、冬丙午丁巳」', '四时衰谢、干支俱绝，百事忌用');

  // 四忌：春甲子、夏丙子、秋庚子、冬壬子
  const SIJI = { '春':'甲子', '夏':'丙子', '秋':'庚子', '冬':'壬子' };
  add('四忌', '凶', season && SIJI[season] === s, '《协纪辨方书》卷五·义例三·四忌引《神煞起例》「春甲子、夏丙子、秋庚子、冬壬子」', '与四穷合为八龙七鸟九虎六蛇，忌迎婚嫁娶');

  // 四穷：春乙亥、夏丁亥、秋辛亥、冬癸亥
  const SIQIONG = { '春':'乙亥', '夏':'丁亥', '秋':'辛亥', '冬':'癸亥' };
  add('四穷', '凶', season && SIQIONG[season] === s, '《协纪辨方书》卷五·义例三·四穷引《总要历》「春乙亥、夏丁亥、秋辛亥、冬癸亥」', '忌远行征伐、出纳财物');

  // 归忌：孟月丑、仲月寅、季月子
  const LEVEL = ['寅','巳','申','亥'].includes(mz) ? '孟'
    : ['卯','午','酉','子'].includes(mz) ? '仲'
    : ['辰','未','戌','丑'].includes(mz) ? '季' : '';
  const GUIJI = { '孟':'丑', '仲':'寅', '季':'子' };
  add('归忌', '凶', LEVEL && GUIJI[LEVEL] === z, '《协纪辨方书》卷六·义例四·归忌引《历例》「孟月丑、仲月寅、季月子」', '忌远行归家、移徙、娶妇');

  return { known:true, day:s, monthZhi:mz, season, hits:out,
    verdict: out.some(x=>x.auspicious==='凶') ? '凶' : out.length ? '吉' : '平',
    boundary:'据《协纪辨方书》义例三/四起例，术数文化层，官修收录不代表预测准确，不构成现实决策依据。' };
}

export const ShenshaMonth = { monthShenshaOf };
export default ShenshaMonth;
