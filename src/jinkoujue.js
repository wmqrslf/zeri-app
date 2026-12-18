/**
 * jinkoujue.js — 大六壬金口诀（文化层纯函数模块）
 *
 * 【依据】《新编大六壬金口诀》第二章起法、第三章断解方法
 *   （国学典籍网 ab.newdu.com/book/mb4352.html，用户提供，2026-12-18 抓取）。
 * 【口径】只落地原文中可严格计算的起式与五行生克判定：
 *   四位（地分/月将/星座/人元）起法、定用爻、五动（妻动/官动/贼动/财动…）生克断法。
 *   分类断事（婚姻/求财/疾病）的具体口诀只作民俗话术，不新增测算。
 * 【边界】金口诀属术数文化层，与大六壬（liuren.js）同源但起式不同，不参与择日。
 *   本模块不 import 任何评分/报告/择日模块；干支与月将由调用方传入。
 */

import { GAN, ZHI } from './calendar.js';

export const BOUNDARY = '大六壬金口诀（文化层）：据《新编大六壬金口诀》起式与生克断法，民俗文化层参考，与大六壬三式体系不同，不参与择日，不构成现实决策依据';

const WUXING = { 甲:'木',乙:'木',丙:'火',丁:'火',戊:'土',己:'土',庚:'金',辛:'金',壬:'水',癸:'水',
  子:'水',丑:'土',寅:'木',卯:'木',辰:'土',巳:'火',午:'火',未:'土',申:'金',酉:'金',戌:'土',亥:'水' };
const SHENG = { 木:'火',火:'土',土:'金',金:'水',水:'木' };
const KE = { 木:'土',土:'水',水:'火',火:'金',金:'木' };
// 十二贵神顺序（起星座用）：贵人→腾蛇→朱雀→六合→勾陈→青龙→天空→白虎→太常→玄武→太阴→天后
const GUISHEN = ['贵人','腾蛇','朱雀','六合','勾陈','青龙','天空','白虎','太常','玄武','太阴','天后'];
const GUISHEN_ZHI = ['丑','寅','卯','辰','巳','午','未','申','酉','戌','亥','子'];
// 贵人起点（按日干，白昼顺行/夜晚逆行）：甲戊庚牛羊(丑未)、乙己鼠猴(子申)、丙丁猪鸡(亥酉)、壬癸蛇兔(巳卯)、六辛马虎(午寅)
const GUIREN_START = { 甲:['丑','未'],戊:['丑','未'],庚:['丑','未'],乙:['子','申'],己:['子','申'],
  丙:['亥','酉'],丁:['亥','酉'],壬:['巳','卯'],癸:['巳','卯'],辛:['午','寅'] };
// 五鼠遁：日干→子时天干
const WUSHU = { 甲:'甲',己:'甲',乙:'丙',庚:'丙',丙:'戊',辛:'戊',丁:'庚',壬:'庚',戊:'壬',癸:'壬' };
const zhIdx = z => ZHI.indexOf(String(z||'').replace(/时$/,''));
const gIdx = g => GAN.indexOf(String(g||'').trim());

function rel(a, b) {
  if (!a || !b) return '无';
  if (WUXING[a] === WUXING[b]) return '比和';
  if (SHENG[WUXING[a]] === WUXING[b]) return '我生';
  if (SHENG[WUXING[b]] === WUXING[a]) return '生我';
  if (KE[WUXING[a]] === WUXING[b]) return '我克';
  if (KE[WUXING[b]] === WUXING[a]) return '克我';
  return '无';
}

/**
 * 起预测式（四位）
 * @param {object} c {diFen(地分地支), yueJiangZhi(当月月将地支), hourZhi(时辰地支),
 *                     dayGan(日干), isNight(是否夜间)}
 */
export function paiShi(c = {}) {
  if (!c || typeof c !== 'object') c = {};
  const di = zhIdx(c.diFen), yj = zhIdx(c.yueJiangZhi), hr = zhIdx(c.hourZhi);
  if (di < 0 || yj < 0 || hr < 0) throw new TypeError('需提供地分、月将、时辰的地支（如 午、戌、申）');
  const dayGan = String(c.dayGan || '').trim();
  if (gIdx(dayGan) < 0) throw new TypeError('需提供日干（甲~癸）');
  // 月将加时：月将放时辰上，顺数到地分
  const yueJiang = ZHI[((yj + (di - hr)) % 12 + 12) % 12];
  // 星座：按日干定贵人起点，白昼顺/夜晚逆，数到地分
  const pair = GUIREN_START[dayGan] || ['丑','未'];
  const startZhi = pair[c.isNight ? 1 : 0];
  const dir = c.isNight ? -1 : 1;
  const step = ((di - zhIdx(startZhi)) * dir % 12 + 12) % 12;
  const shenIdx = (GUISHEN_ZHI.indexOf(startZhi) + step) % 12;
  const xingZuo = GUISHEN[shenIdx];
  // 人元：五鼠遁日上起时，从子时天干起，数到地分
  const ziGan = WUSHU[dayGan];
  const renYuan = GAN[((gIdx(ziGan) + di) % 10 + 10) % 10];
  const four = [
    { name:'人元', value:renYuan, element:WUXING[renYuan], role:'君祖元首天气客外' },
    { name:'星座', value:xingZuo, element:WUXING[GUISHEN_ZHI[shenIdx]], role:'官禄大臣父亲主' },
    { name:'月将', value:yueJiang, element:WUXING[yueJiang], role:'己身妻妾亲戚内' },
    { name:'地分', value:ZHI[di], element:WUXING[ZHI[di]], role:'子孙田宅六畜车马' },
  ];
  // 定用爻：三阴一阳取阳、三阳一阴取阴、二阴二阳取将、纯阴反阳取阳、纯阳反阴取星
  const yang = four.filter(x => ['木','火','金'].includes(x.element) || (x.name==='人元' && ['甲','丙','戊','庚','壬'].includes(x.value))).length;
  // 简化阴阳判定：以五行属性 + 地支阴阳综合（地支阳：子寅辰午申戌）
  const isYang = x => {
    if (x.name === '人元') return ['甲','丙','戊','庚','壬'].includes(x.value);
    if (x.name === '星座') return ['贵人','腾蛇','朱雀','勾陈','青龙','天空','白虎','太常'].includes(x.value); // 阳贵神
    const z = x.name === '月将' ? x.value : x.value;
    return ['子','寅','辰','午','申','戌'].includes(z);
  };
  const yangCount = four.filter(isYang).length;
  let yongYao, yongRule;
  if (yangCount === 1) { yongYao = four.find(x => !isYang(x)); yongRule = '三阴一阳，以阳为用（原文：三阴一阳以阳为用）'; }
  else if (yangCount === 3) { yongYao = four.find(x => !isYang(x)); yongRule = '三阳一阴，以阴为用（原文：三阳一阴以阴为用）'; }
  else if (yangCount === 2) { yongYao = four.find(x => x.name === '月将'); yongRule = '二阴二阳，以将为用'; }
  else if (yangCount === 0) { yongYao = four.find(isYang); yongYao = yongYao || four[0]; yongRule = '纯阴反阳，以阳为用'; }
  else { yongYao = four.find(x => x.name === '星座'); yongRule = '纯阳反阴，以星为用'; }
  const summary = `四位（自上而下）：${four.map(x=>x.name+x.value).join('、')}。${yongRule}，用爻为${yongYao.name}「${yongYao.value}」。`;
  return { four, yongYao, yongRule, summary, boundary:BOUNDARY,
    _detail:{ diFen:ZHI[di], yueJiangInput:yueJiang, hourZhi:ZHI[hr], dayGan, isNight:!!c.isNight, yangCount } };
}

/** 五动断（据第三章生克关系） */
export function wuDong(shi = {}) {
  if (!shi || !Array.isArray(shi.four) || shi.four.length !== 4) return { known:false, note:'请先起预测式。' };
  const f = {}; for (const x of shi.four) f[x.name] = x;
  const r = (a,b) => rel(f[a] && f[a].value, f[b] && f[b].value);
  const renKeFang = r('人元','地分');
  const xingKeRen = r('星座','人元');
  const xingKeJiang = r('星座','月将');
  const jiangKeXing = r('月将','星座');
  const dongs = [];
  if (renKeFang === '我克') dongs.push({ name:'妻动', rule:'干克方', text:'干克方为妻动：求财不利而有损折，访人受阻、防口舌。' });
  if (xingKeRen === '我克') dongs.push({ name:'官动', rule:'星克干', text:'星克干为官动：利求官、逢禄位迁；常人有公府之事。' });
  if (xingKeJiang === '我克') dongs.push({ name:'贼动', rule:'星克将', text:'星克将为贼动：主内贼生、财物有失、谋望难成。' });
  if (jiangKeXing === '我克') dongs.push({ name:'财动', rule:'将克星', text:'将克星为财动：求财必得，但须防暗损。' });
  if (!dongs.length) dongs.push({ name:'无动', rule:'四位无上述生克', text:'四位间未见五动格局，以用爻与月将旺衰细断。' });
  const verdict = dongs.some(x=>['贼动','妻动'].includes(x.name)) ? '凶' : dongs.some(x=>['财动','官动'].includes(x.name)) ? '吉' : '平';
  const summary = `五动：${dongs.map(x=>x.name+'（'+x.rule+'）').join('、')}。综合倾向「${verdict}」。`;
  return { known:true, dongs, verdict, summary, boundary:BOUNDARY,
    source:'《新编大六壬金口诀》第三章·五动爻诵（干克方妻动、星克干官动、星克将贼动、将克星财动）' };
}

export function boundaryNote() { return BOUNDARY; }
export const Jinkoujue = { paiShi, wuDong, boundaryNote };
export default Jinkoujue;
