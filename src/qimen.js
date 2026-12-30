/**
 * qimen.js — 奇门遁甲择时择方（文化层纯函数模块，ESM）
 *
 * 数据由 data/qimen-tables.json 提供，前端 fetch 后通过 loadTables(tables) 注入；
 * 所有函数均可显式传入 tables（便于测试与多表替换）。
 *
 * 【所用口径 / 简化说明】
 * 1) 起局：已升级为「拆补法符头精确起局」——以真实日干支（calendar.js 的
 *    dayGanzhiIndex）向前找最近甲己日为符头，符头地支归上/中/下三元，
 *    节气定阴阳遁，三元+节气查 juRules 定局数。juNumber 简表函数保留作对照。
 *    以局数为地盘起宫，阳遁顺行九宫、阴遁逆行九宫布三奇六仪。
 * 2) 时干支：由真实历法干支（calendar.js 的 dayGanzhiIndex 取日柱）+ 五鼠遁推算，
 *    时支按真实小时定（23-1 子、1-3 丑…），用于取值符值使。
 * 3) 值符值使：以时干（遁甲六仪）在地盘之宫为值符位，时支对应地盘宫为值使位；
 *    天盘九星、八门、八神随时干/时支地盘宫起，阳遁顺转、阴遁逆转。
 * 4) 中宫无门星神，中五寄坤二宫；吉凶判断按八门（开休生吉）、九星（天心天辅等吉）、
 *    八神（值符九天九地六合吉）综合，仅作文化展示，不作实战依据。
 *
 * 【边界】奇门遁甲流派极多（拆补、置闰、茅山等）；已升级为拆补法符头精确起局，
 * 以真实日干支定三元，仅符头微调细则（「拆」「补」在节气交接前后的处理）各家有异。
 * 时干支由真实历法干支+五鼠遁推算；本模块取一种简化口径做文化层排盘演示。
 * 原文待考，不编页码，不宣称权威。
 */

import {
  dayGanzhiIndex as realDayGanzhiIndex,
  ganzhiYearIndex as realGanzhiYearIndex,
  ganzhiMonthIndex as realGanzhiMonthIndex,
  GAN as CAL_GAN, ZHI as CAL_ZHI
} from './calendar.js';
import { jdn as astroJdn, dateFromJdn as astroDateFromJdn } from './astro.js';
import { wuBuYu as wuBuYuEngine, sanQiRuMu as sanQiRuMuEngine } from './qimen-wubuyu.js';
import { zhiRunOf as zhiRunOfEngine, juGeOf as juGeOfEngine, boundaryNote as zhiRunBoundary } from './qimen-zhirun.js';

/** 模块默认持有的数据表（由 loadTables 注入） */
let DEFAULT_TABLES = null;

/** 洛书九宫顺行次序（阳遁顺布、阴遁逆布用） */
const GONG_ORDER = [1, 2, 3, 4, 5, 6, 7, 8, 9];
/** 八宫（不含中宫）顺行次序：地盘门星神落宫只用此八宫 */
const PALACE_ORDER = [1, 2, 3, 4, 6, 7, 8, 9];

/** 九星地盘原始序（蓬、任、冲、辅、英、芮、心、柱、禽），配坎一…离九，禽寄坤二中五 */
const STAR_BASE = ['天蓬', '天任', '天冲', '天辅', '天英', '天芮', '天心', '天柱', '天禽'];
/** 八门地盘原始序（休、生、伤、杜、景、死、惊、开），配坎一…乾六… */
const DOOR_BASE = ['休门', '生门', '伤门', '杜门', '景门', '死门', '惊门', '开门'];
/** 八神地盘原始序（值符起），阳遁顺、阴遁逆 */
const GOD_BASE = ['值符', '腾蛇', '太阴', '六合', '白虎', '玄武', '九地', '九天'];

/** 格局识别常量（文化层通行口径，流派有异） */
const AUSPICIOUS_GODS = ['值符', '太阴', '六合', '九地', '九天']; // 吉神
const AUSPICIOUS_DOORS = ['生门', '休门', '开门'];                  // 三吉门
const SANQI = ['乙', '丙', '丁'];                                  // 三奇
// 门五行（通说）：休水、生土、伤木、杜木、景火、死土、惊金、开金
const DOOR_ELEMENT = { 休门: '水', 生门: '土', 伤门: '木', 杜门: '木', 景门: '火', 死门: '土', 惊门: '金', 开门: '金' };
// 宫五行：一坎水、二坤土、三震木、四巽木、五中土、六乾金、七兑金、八艮土、九离火
const GONG_ELEMENT = { 1: '水', 2: '土', 3: '木', 4: '木', 5: '土', 6: '金', 7: '金', 8: '土', 9: '火' };
// 五行相克：克者 → 被克者（门克宫为门迫）
const KE = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
// 击刑：地盘六仪加临之宫（通说：戊震三、己坤二、庚艮八、辛离九、壬巽四、癸巽四）
const JIXING_GONG = { 戊: 3, 己: 2, 庚: 8, 辛: 9, 壬: 4, 癸: 4 };
// 入墓：天盘干临墓库之宫（通说，辰戌丑未：乙坤二、丙丁乾六、庚辛艮八、壬癸戊己巽四）
const RUMU_GONG = { 乙: 2, 丙: 6, 丁: 6, 戊: 4, 己: 4, 庚: 8, 辛: 8, 壬: 4, 癸: 4 };
const DUICHONG = { 1: 9, 2: 8, 3: 7, 4: 6, 6: 4, 7: 3, 8: 2, 9: 1 }; // 宫对冲

/** 由时干支求旬空地支（甲子旬戌亥空、甲戌旬申酉空……简化口径） */
function xunKongZhi(gan, zhi) {
  const gi = GAN_INDEX[gan];
  const zi = ZHI.indexOf(zhi);
  if (!Number.isInteger(gi) || !Number.isInteger(zi)) return [];
  let n = 0;
  while (n < 60 && !(n % 10 === gi && n % 12 === zi)) n += 1;
  if (n >= 60) return [];
  const shouZhi = (Math.floor(n / 10) * 10) % 12; // 旬首（甲）地支索引
  return [ZHI[(shouZhi + 10) % 12], ZHI[(shouZhi + 11) % 12]];
}

/** 地支→地盘宫（子坎一、丑寅艮八、卯震三、辰巳巽四、午离九、未申坤二、酉兑七、戌亥乾六） */
const ZHI_GONG = {
  子: 1, 丑: 8, 寅: 8, 卯: 3, 辰: 4, 巳: 4,
  午: 9, 未: 2, 申: 2, 酉: 7, 戌: 6, 亥: 6,
};
// 宫 → 所辖地支（由 ZHI_GONG 反推，用于旬空落宫判断）
const GONG_ZHIS = {};
Object.keys(ZHI_GONG).forEach((z) => {
  const g = ZHI_GONG[z];
  (GONG_ZHIS[g] = GONG_ZHIS[g] || []).push(z);
});

/** 天干序号（甲…癸 → 0…9），甲子戊之「甲」用地盘戊表示 */
const GAN_INDEX = { 甲: 0, 乙: 1, 丙: 2, 丁: 3, 戊: 4, 己: 5, 庚: 6, 辛: 7, 壬: 8, 癸: 9 };
// 天干/地支字符表统一取自真实历法引擎 calendar.js（导出为字符串，按索引取单字）
const GAN = CAL_GAN;
const ZHI = CAL_ZHI;

/** 阳遁/阴遁季令（按节气名集合，与 tables.juRules 一致） */
const YANG_TERMS = new Set([
  '冬至', '小寒', '大寒', '立春', '雨水', '惊蛰',
  '春分', '清明', '谷雨', '立夏', '小满', '芒种',
]);
const YIN_TERMS = new Set([
  '夏至', '小暑', '大暑', '立秋', '处暑', '白露',
  '秋分', '寒露', '霜降', '立冬', '小雪', '大雪',
]);

/** 注入/替换数据表（前端 fetch 后传入；返回所注入的表，便于链式调用） */
export function loadTables(tables) {
  if (!tables || typeof tables !== 'object' || Array.isArray(tables)) {
    throw new TypeError('loadTables: 需传入奇门遁甲数据表对象');
  }
  DEFAULT_TABLES = tables;
  return DEFAULT_TABLES;
}

/** 取得本次调用使用的数据表：显式 tables > 已注入表 > 抛错提示 */
function useTables(tables) {
  const t = tables || DEFAULT_TABLES;
  if (!t || typeof t !== 'object') {
    throw new Error('尚未注入数据表，请先调用 loadTables(tables) 或向函数显式传入 tables');
  }
  return t;
}

/** 名称归一化：去空格、兼容「奇门遁甲」前缀（粗容错） */
function normTerm(name) {
  if (typeof name !== 'string') return '';
  return name.trim().replace(/^(奇门遁甲|节气)[:：\s]*/, '').trim();
}

/** 地盘顺/逆移动 n 宫：阳遁 +n，阴遁 -n；中宫五寄坤二，仅八宫循环 */
function shiftPalace(startGong, steps, dun) {
  const s = startGong === 5 ? 2 : startGong;
  const idx = PALACE_ORDER.indexOf(s);
  const base = idx >= 0 ? idx : 0;
  const n = ((steps % 8) + 8) % 8;
  const dir = dun === '阳遁' ? 1 : -1;
  return PALACE_ORDER[(base + dir * n + 8) % 8];
}

/**
 * 按节气名返回阴阳遁。
 * @param {string} termName 节气名（如「冬至」「夏至」）
 * @param {object} tables 可选，显式数据表
 * @returns {'阳遁'|'阴遁'}
 */
export function yinYangDun(termName, tables) {
  const t = useTables(tables);
  const name = normTerm(termName);
  if (YANG_TERMS.has(name)) return '阳遁';
  if (YIN_TERMS.has(name)) return '阴遁';
  // 回退：查表 juRules 中的 dun 字段
  const rule = t.juRules && t.juRules[name];
  if (rule && (rule.dun === '阳遁' || rule.dun === '阴遁')) return rule.dun;
  throw new Error(`yinYangDun: 无法识别节气「${termName}」`);
}

/**
 * 按节气与三元取局数（1-9）。保留作「节气三元简表」对照口径。
 * 精确起局请用 juByFutou(termName, fuTou)。
 * @param {string} termName 节气名
 * @param {'上'|'中'|'下'} yuan 三元
 * @param {object} tables 可选，显式数据表
 * @returns {number} 局数 1-9
 */
export function juNumber(termName, yuan, tables) {
  const t = useTables(tables);
  const name = normTerm(termName);
  const y = typeof yuan === 'string' ? yuan.trim().charAt(0) : '';
  const rule = t.juRules && t.juRules[name];
  if (!rule || !rule.ju || !rule.ju[y]) {
    throw new Error(`juNumber: 节气「${termName}」三元「${yuan}」无局数规则`);
  }
  const ju = Number(rule.ju[y]);
  if (!Number.isInteger(ju) || ju < 1 || ju > 9) {
    throw new Error(`juNumber: 局数非法（${ju}），应为 1-9`);
  }
  return ju;
}

/**
 * 拆补法符头：由当日日干支向前找最近的「甲」或「己」日（每旬 10 天中必有甲己日），
 * 符头地支定三元：
 *   上元：甲子、甲午、己卯、己酉（子午卯酉）
 *   中元：甲寅、甲申、己巳、己亥（寅申巳亥）
 *   下元：甲辰、甲戌、己丑、己未（辰戌丑未）
 * 简化实现：按最近甲己符头日归三元即可；「拆」（符头在节前用上元）与
 * 「补」（符头在节后用下元）的微调细则各家有异，此处不展开。
 * @param {number} year 公历年
 * @param {number} month 公历月 1-12
 * @param {number} day 公历日
 * @returns {{ganzhi:string, dayNumber:number, yuan:'上'|'中'|'下', note:string}}
 */
export function fuTouOfDay(year, month, day) {
  const date = dayGanzhi(year, month, day); // 先校验年月日为整数
  const jd = astroJdn(date.y, date.m, date.d);
  // 甲己日每隔 5 天必现（甲子、己巳、甲戌、己卯…），最多回退 9 天必遇符头。
  for (let back = 0; back <= 9; back += 1) {
    const dt = astroDateFromJdn(jd - back);
    const g = realDayGanzhiIndex(dt.y, dt.m, dt.d);
    if (g.gi === 0 || g.gi === 5) { // 0=甲, 5=己
      // 甲子纪日 60 循环：甲日序为 子0/寅10/辰20/午30/申40/戌50；己日序为 丑5/卯15/巳25/未35/酉45/亥55
      const dayNumber = g.gi === 0 ? (g.zi / 2) * 10 : ((((g.zi - 1) + 12) % 12) / 2) * 10 + 5;
      const ganzhi = GAN[g.gi] + ZHI[g.zi];
      let yuan;
      // ZHI 索引：子0丑1寅2卯3辰4巳5午6未7申8酉9戌10亥11
      if ([0, 6, 3, 9].includes(g.zi)) yuan = '上';       // 子午卯酉 → 上元
      else if ([2, 8, 5, 11].includes(g.zi)) yuan = '中'; // 寅申巳亥 → 中元
      else yuan = '下';                                   // 辰戌丑未 → 下元
      const note = [
        `当日 ${GAN[date.gi]}${ZHI[date.zi]}，向前${back === 0 ? '当日即' : `回退${back}天得`}甲己符头日 ${ganzhi}（${dt.y}-${dt.m}-${dt.d}），地支${ZHI[g.zi]}归${yuan}元；`,
        '已升级为拆补法符头精确起局（以真实日干支定三元），仅符头微调细则（拆/补在节气交接前后的处理）各家有异。',
        'dayNumber 为甲子纪日干支序 0-59（甲子=0，己巳=5，甲戌=10……）。',
      ].join('');
      return { ganzhi, dayNumber, yuan, note };
    }
  }
  // 理论上不可达
  throw new Error('fuTouOfDay: 未能找到甲己符头日');
}

/**
 * 按节气 + 符头三元查 juRules 得局数（复用现有节气×三元表）。
 * @param {string} termName 节气名
 * @param {{yuan:'上'|'中'|'下'}|string} fuTou fuTouOfDay 返回值或其 yuan
 * @param {object} tables 可选，显式数据表
 * @returns {number} 局数 1-9
 */
export function juByFutou(termName, fuTou, tables) {
  const yuan = typeof fuTou === 'string' ? fuTou.trim().charAt(0)
    : (fuTou && fuTou.yuan ? String(fuTou.yuan).trim().charAt(0) : '');
  return juNumber(termName, yuan, tables);
}

/** 公历日期 → 日干支（直接复用 calendar.js 真实历法引擎，返回 {gi,zi}） */
function dayGanzhi(year, month, day) {
  const y = Number(year), m = Number(month), d = Number(day);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) {
    throw new TypeError('dayGanzhi: 年月日须为整数');
  }
  return { ...realDayGanzhiIndex(y, m, d), y, m, d };
}

/** 五鼠遁：日干序号 → 子时天干序号（甲己→甲子=0，乙庚→丙子=2，丙辛→戊子=4，丁壬→庚子=6，戊癸→壬子=8） */
function hourGanStart(dayGanIndex) {
  const map = { 0: 0, 5: 0, 1: 2, 6: 2, 2: 4, 7: 4, 3: 6, 8: 6, 4: 8, 9: 8 };
  return map[dayGanIndex] == null ? 0 : map[dayGanIndex];
}

/** 由公历日期与小时（0-23）取时干支：日柱取真实历法，时支按真实小时定，时干按五鼠遁推算 */
function hourGanzhi(year, month, day, hour) {
  const dG = dayGanzhi(year, month, day);
  const dayGan = dG.gi;
  const h = Number(hour);
  if (!Number.isInteger(h) || h < 0 || h > 23) throw new TypeError('hourGanzhi: hour 须为 0-23 整数');
  const zhiIdx = Math.floor(((h + 1) % 24) / 2); // 23→0(子), 0→0(子), 1→0(子), 2→1(丑)…
  const ganIdx = (hourGanStart(dayGan) + zhiIdx) % 10;
  return { gan: GAN[ganIdx], zhi: ZHI[zhiIdx], ganIdx, zhiIdx, dayGan };
}

/** 时干→遁甲六仪（甲隐遁：甲子→戊、甲戌→己…），非甲干直接返回 */
function hourGanToYi(gan) {
  const map = { 甲: '戊', 乙: '乙', 丙: '丙', 丁: '丁', 戊: '戊', 己: '己', 庚: '庚', 辛: '辛', 壬: '壬', 癸: '癸' };
  return map[gan] || gan;
}

/**
 * 核心排盘。
 * 口径：已升级为拆补法符头精确起局——提供年月日且未显式给 ju/yuan 时，
 * 以真实日干支求符头（fuTouOfDay）定三元，节气定阴阳遁，三元+节气查局数（juByFutou）；
 * 显式 ju / yuan 覆盖能力保留（向后兼容，旧调用按节气三元简表定局）。
 * 按局数阳顺阴逆布三奇六仪于地盘；时干（遁甲后）定天盘值符起宫、
 * 时支定值使八门起宫；天盘九星、八门、八神均随时干/时支宫阳顺阴逆旋转。
 *
 * @param {object} opts {year,month,day,hour,termName,yuan,ju}
 * @param {object} tables 可选，显式数据表
 * @returns {{dun:string,ju:number,futou:object|null,地盘:object[],天盘:object[],八门:object[],九星:object[],八神:object[],note:string}}
 */
export function paiPan(opts, tables) {
  const t = useTables(tables);
  if (!opts || typeof opts !== 'object') throw new TypeError('paiPan: 需传入排盘参数对象');

  const term = normTerm(opts.termName);
  const dun = yinYangDun(term, t);
  const hasDate = [opts.year, opts.month, opts.day].every((v) => v !== undefined && v !== null && v !== '');
  const explicitJu = Number.isInteger(opts.ju) && opts.ju >= 1 && opts.ju <= 9;
  const explicitYuan = typeof opts.yuan === 'string' && ['上', '中', '下'].includes(opts.yuan.trim().charAt(0));
  // 提供年月日且未显式给 ju/yuan → 拆补法符头精确起局；否则回落简表/显式覆盖（向后兼容）
  const futou = hasDate && !explicitJu && !explicitYuan ? fuTouOfDay(opts.year, opts.month, opts.day) : null;
  const ju = explicitJu ? opts.ju
    : futou ? juByFutou(term, futou, t)
      : juNumber(term, opts.yuan, t);
  const hg = hourGanzhi(opts.year, opts.month, opts.day, opts.hour);

  // —— 地盘：三奇六仪共九位，按局数起宫顺/逆布入九宫（阳遁顺、阴遁逆）——
  // 序列：戊、己、庚、辛、壬、癸、丁、乙、丙（六仪后接丁奇、乙奇、丙奇）
  const seq = ['戊', '己', '庚', '辛', '壬', '癸', '丁', '乙', '丙'];
  const earthRaw = {};
  for (let i = 0; i < seq.length; i += 1) {
    const gong = ((ju - 1 + (dun === '阳遁' ? i : -i)) % 9 + 9) % 9 + 1;
    earthRaw[gong] = seq[i];
  }
  const 地盘 = GONG_ORDER.map((g) => ({ gong: g, name: earthRaw[g] || '—' }));

  // —— 值符/值使宫：时干（遁甲后）在地盘宫为值符位，时支地盘宫为值使位 ——
  const hourYi = hourGanToYi(hg.gan);
  let zhiFuGong = 1;
  Object.keys(earthRaw).forEach((g) => { if (earthRaw[g] === hourYi) zhiFuGong = Number(g); });
  const zhiShiGong = ZHI_GONG[hg.zhi] || 1;

  // —— 天盘：九星地盘宫随时干宫旋转（值符随时干），天盘干随星转 ——
  // 地盘九星：蓬坎一、任坤二、冲震三、辅巽四、英中五、芮乾六、心兑七、柱艮八、禽离九（禽寄坤二）
  const starAtGong = {}; // 地盘宫 → 星名（蓬一、任二、冲三、辅四、英五、芮六、心七、柱八、禽九）
  STAR_BASE.forEach((name, i) => { starAtGong[GONG_ORDER[i]] = name; });
  // 中宫五之天英星：寄坤二，故坤二兼有天任、天英（本简化取天任为主，天英不独立落宫）
  delete starAtGong[5];

  // 旋转量：值符星（地盘时干宫的星）落到时干宫本身，即天盘=地盘不转？
  // 主流简化：值符随时干——时干在地盘何宫，该宫之星即为值符星，天盘整体以时干宫为基准旋转，
  // 使值符星加临时干宫（即时干宫的星转到时干宫）。为体现旋转，按时支宫相对时干宫的位移旋转天盘。
  const shift = ((PALACE_ORDER.indexOf(zhiShiGong === 5 ? 2 : zhiShiGong) -
    PALACE_ORDER.indexOf(zhiFuGong === 5 ? 2 : zhiFuGong)) % 8 + 8) % 8;

  const starAt = {};
  const ganAt = {};
  Object.keys(starAtGong).forEach((gStr) => {
    const g = Number(gStr);
    const target = shiftPalace(g, shift, dun);
    starAt[target] = starAtGong[g];
    ganAt[target] = earthRaw[g];
  });
  // 九星数组按 1-9 宫列全（中宫五为「—」，天芮/天禽等寄坤二宫者已在八宫中体现）
  const 九星 = GONG_ORDER.map((g) => ({ gong: g, name: g === 5 ? '—' : (starAt[g] || '—') }));
  const 天盘 = GONG_ORDER.map((g) => ({ gong: g, name: g === 5 ? '—' : (ganAt[g] || '—') }));

  // —— 八门：值使门随时支宫，地盘八门按八宫原始位，随时支宫旋转 ——
  // 休坎一、生坤二、伤震三、杜巽四、景离九、死乾六、惊兑七、开艮八
  const doorBaseGong = [1, 2, 3, 4, 9, 6, 7, 8];
  const doorAtGong = {};
  DOOR_BASE.forEach((name, i) => { doorAtGong[doorBaseGong[i]] = name; });
  const doorAt = {};
  Object.keys(doorAtGong).forEach((gStr) => {
    const g = Number(gStr);
    doorAt[shiftPalace(g, shift, dun)] = doorAtGong[g];
  });
  const 八门 = GONG_ORDER.map((g) => ({ gong: g, name: g === 5 ? '—' : (doorAt[g] || '—') }));

  // —— 八神：值符随时干宫起，阳遁顺、阴遁逆布八宫 ——
  const godAt = {};
  GOD_BASE.forEach((name, i) => {
    godAt[shiftPalace(zhiFuGong, i, dun)] = name;
  });
  const 八神 = GONG_ORDER.map((g) => ({ gong: g, name: g === 5 ? '—' : (godAt[g] || '—') }));

  const juKou = futou
    ? `拆补法符头精确起局：符头${futou.ganzhi}（地支定${futou.yuan}元），节气「${term}」${dun}${ju}局；已升级为拆补法符头精确起局（以真实日干支定三元），仅符头微调细则各家有异。`
    : `口径：节气「${term}」${dun}${ju}局（显式 ju/yuan 或节气三元简表对照口径，未推符头）；已升级为拆补法符头精确起局（以真实日干支定三元），仅符头微调细则各家有异。`;
  const note = [
    juKou,
    `时干支 ${hg.gan}${hg.zhi}（真实历法干支+五鼠遁），时干遁「${hourYi}」定值符宫${zhiFuGong}，时支定值使宫${zhiShiGong}；`,
    '阳遁顺布、阴遁逆布，中五寄坤二。',
    (t._note || ''),
  ].join('');

  const pan = {
    dun, ju, futou, 地盘, 天盘, 八门, 九星, 八神, note, tables: t,
    shiGanzhi: { gan: hg.gan, zhi: hg.zhi, name: `${hg.gan}${hg.zhi}`, ganIdx: hg.ganIdx, zhiIdx: hg.zhiIdx },
    _hourGanzhi: `${hg.gan}${hg.zhi}`, _zhiFuGong: zhiFuGong, _zhiShiGong: zhiShiGong,
  };
  // 五不遇时（时干克日干）与三奇入墓（乙临坤二、丁临乾六），据协纪点校本
  try {
    pan.wuBuYu = wuBuYuEngine(hg.gan, CAL_GAN[hg.dayGan] || '');
    pan.sanQiRuMu = sanQiRuMuEngine(天盘);
  } catch (e) { /* 附加判定失败不影响主盘 */ }
  // 典籍置闰/起例（《奇门遁甲统宗》卷二/三）：据节气干支与符头判超接置闰，并以起例歌校核三元局数
  try {
    const jie = String(opts.termName || '');
    const realDay = dayGanzhi(opts.year, opts.month, opts.day); // 真实日干支（非时干支）
    const dayGZ = { gan: CAL_GAN[realDay.gi], zhi: ZHI[realDay.zi] };
    const fu = futou && futou.ganzhi ? { gan: futou.ganzhi.charAt(0), zhi: futou.ganzhi.charAt(1) } : null;
    const zr = fu ? zhiRunOfEngine({ jieQi: jie, jieDay: dayGZ, fuDay: fu }) : null;
    pan.classic = zr && zr.known ? {
      ...zr,
      juGe: juGeOfEngine(jie, '上'),
      juGeNote: '此「起例歌」三元局数出自《奇门遁甲统宗》置闰法体系（如冬至一七四、小寒二八五），与主盘采用的拆补法三元递加表（如冬至一二三、小寒二三四）不同，属两派异说并列，非计算错误；本 APP 不裁决流派，仅并列供参。',
      boundary: zhiRunBoundary()
    } : null;
  } catch (e) { /* 典籍附加判定失败不影响主盘 */ }
  // 新功能：格局精断（文化层）——在盘上挂 patterns，保持对外契约兼容（note 字段不变）
  try {
    pan.patterns = recognizePatterns(pan, t);
  } catch (_e) {
    pan.patterns = [];
  }
  return pan;
}

/** 查表：按名称取门/星/神条目 */
function findEntry(list, name) {
  if (!Array.isArray(list)) return null;
  return list.find((e) => e && e.name === name) || null;
}

/** 吉方判断分值：门 + 星 + 神 */
function gongScore(pan, gong, t) {
  const door = (pan.八门 || []).find((x) => x.gong === gong);
  const star = (pan.九星 || []).find((x) => x.gong === gong);
  const god = (pan.八神 || []).find((x) => x.gong === gong);
  const d = findEntry(t.bamen, door && door.name);
  const s = findEntry(t.jiuxing, star && star.name);
  const g = findEntry(t.bashen, god && god.name);
  let score = 0;
  const reasons = [];
  if (d) {
    const w = { 吉: 2, 平: 0, 凶: -2 }[d.吉凶] || 0;
    score += w;
    if (w > 0) reasons.push(`${d.name}吉`);
    if (w < 0) reasons.push(`${d.name}凶`);
  }
  if (s) {
    const w = { 吉: 1, 平: 0, 凶: -1 }[s.吉凶] || 0;
    score += w;
    if (w > 0) reasons.push(`${s.name}吉`);
    if (w < 0) reasons.push(`${s.name}凶`);
  }
  if (g) {
    const w = { 吉: 1, 平: 0, 凶: -1 }[g.吉凶] || 0;
    score += w;
    if (w > 0) reasons.push(`${g.name}吉`);
    if (w < 0) reasons.push(`${g.name}凶`);
  }
  return { score, reasons, door: door && door.name, star: star && star.name, god: god && god.name };
}

/**
 * 综合八门（开休生吉）、九星（天心天辅等吉）、八神（值符九天九地六合吉）给吉方。
 * @param {object} pan paiPan 返回的盘
 * @param {object} tables 可选，显式数据表
 * @returns {Array<{gong:number,方位:string,verdict:string,note:string,source:string,score:number}>}
 */
export function auspiciousDirections(pan, tables) {
  const t = useTables(tables);
  if (!pan || !Array.isArray(pan.八门)) throw new TypeError('auspiciousDirections: 需传入 paiPan 返回的盘');
  const fang = Array.isArray(t.jiufang) ? t.jiufang : [];
  return GONG_ORDER.filter((g) => g !== 5).map((gong) => {
    const r = gongScore(pan, gong, t);
    const f = fang.find((x) => x.gong === gong);
    const verdict = r.score >= 3 ? '大吉' : r.score >= 1 ? '吉' : r.score >= 0 ? '平' : r.score >= -2 ? '凶' : '大凶';
    return {
      gong,
      方位: f ? f.方位 : `第${gong}宫`,
      verdict,
      note: `${r.door || '—'} / ${r.star || '—'} / ${r.god || '—'}：${r.reasons.join('，') || '吉凶参半'}（综合分值 ${r.score}）。${f ? f.note : ''}`,
      source: '奇门通说·八门/九星/八神综合（文化层简化，流派有异）',
      score: r.score,
    };
  }).sort((a, b) => b.score - a.score);
}

/**
 * 给出该局中较吉的时辰方位组合简表（按时辰地支对应地盘宫，逐时辰评其方位）。
 * @param {object} pan paiPan 返回的盘
 * @param {object} tables 可选，显式数据表
 * @returns {Array<{时辰:string,方位:string,门:string,星:string,神:string,verdict:string,source:string}>}
 */
export function auspiciousHours(pan, tables) {
  const t = useTables(tables);
  if (!pan || !Array.isArray(pan.八门)) throw new TypeError('auspiciousHours: 需传入 paiPan 返回的盘');
  const fang = Array.isArray(t.jiufang) ? t.jiufang : [];
  const zhiHours = [['子', '23-1'], ['丑', '1-3'], ['寅', '3-5'], ['卯', '5-7'], ['辰', '7-9'], ['巳', '9-11'],
    ['午', '11-13'], ['未', '13-15'], ['申', '15-17'], ['酉', '17-19'], ['戌', '19-21'], ['亥', '21-23']];
  return zhiHours.map(([zhi, span]) => {
    const gong = ZHI_GONG[zhi];
    const r = gongScore(pan, gong, t);
    const f = fang.find((x) => x.gong === gong);
    const verdict = r.score >= 3 ? '大吉' : r.score >= 1 ? '吉' : r.score >= 0 ? '平' : r.score >= -2 ? '凶' : '大凶';
    return {
      时辰: `${zhi}时（${span}点）`,
      方位: f ? f.方位 : `第${gong}宫`,
      门: r.door || '—', 星: r.star || '—', 神: r.god || '—',
      verdict,
      source: '奇门通说·时支落宫吉凶简评（文化层简化，流派有异）',
    };
  });
}

/**
 * 格局识别（文化层）：基于地盘/天盘三奇六仪、八门、九星、八神做字符串与位置判断。
 * 匹配真实可运行：遍历八宫收集证据，按各 pattern.id 逐条判定；匹配不出给中性结论。
 * @param {object} pan paiPan 返回的盘
 * @param {object} tables 可选，显式数据表（需含 patterns 数组）
 * @returns {Array<{id,name,type,judge,ying,source,evidence}>}
 */
export function recognizePatterns(pan, tables) {
  const t = useTables(tables);
  if (!pan || !Array.isArray(pan.地盘) || !Array.isArray(pan.天盘)) {
    throw new TypeError('recognizePatterns: 需传入 paiPan 返回的盘');
  }
  const patterns = Array.isArray(t.patterns) ? t.patterns : [];
  const at = (list, gong) => {
    const e = (list || []).find((x) => x && x.gong === gong);
    return e && e.name !== '—' ? e.name : '—';
  };
  const gongs = [1, 2, 3, 4, 6, 7, 8, 9]; // 八宫（中五不独立参与格局）

  // 逐宫收集：天盘干、地盘干、门、星、神
  const info = {};
  gongs.forEach((g) => {
    info[g] = {
      gong: g,
      sky: at(pan.天盘, g),
      earth: at(pan.地盘, g),
      door: at(pan.八门, g),
      star: at(pan.九星, g),
      god: at(pan.八神, g),
    };
  });
  const infoOf = (g) => info[g] || { gong: g, sky: '—', earth: '—', door: '—', star: '—', god: '—' };
  const gongOf = (gan, layer) => gongs.find((g) => infoOf(g)[layer] === gan) || null;
  const loc = (g) => (g ? `第${g}宫` : '—');
  const isGoodGod = (god) => AUSPICIOUS_GODS.includes(god);
  const gongLabel = (g) => {
    const i = infoOf(g);
    return `${loc(g)}[天盘${i.sky}/地盘${i.earth} ${i.door}·${i.star}·${i.god}]`;
  };

  // 证据累加器：id → [{text,gong}]；同一格局多条命中都记录
  const hits = {};
  const hit = (id, text, gong) => {
    (hits[id] = hits[id] || []).push({ text, gong });
  };

  // —— 逐格判定（奇仪/门/星/神/伏吟反吟门迫击刑入墓空亡）——
  const pair = (a, b) => gongs.some((g) => infoOf(g).sky === a && infoOf(g).earth === b);
  const pairEither = (a, b) => pair(a, b) || pair(b, a);

  // 青龙返首：丙加戊
  gongs.forEach((g) => { if (infoOf(g).sky === '丙' && infoOf(g).earth === '戊') hit('qinglong-fanshou', `天盘丙加地盘戊（第${g}宫）`, g); });
  // 飞鸟跌穴：丁加己
  gongs.forEach((g) => { if (infoOf(g).sky === '丁' && infoOf(g).earth === '己') hit('feiniao-diexue', `天盘丁加地盘己（第${g}宫）`, g); });

  // 九遁：天遁(丙+生门+太阴/九天)、地遁(乙+开门+九地)、人遁(丁+休门+太阴/六合)、风遁(乙+巽四+生门/开门)
  gongs.forEach((g) => {
    const i = infoOf(g);
    if (i.sky === '丙' && i.door === '生门' && (i.god === '太阴' || i.god === '九天')) hit('tiandun', `丙奇临生门、逢${i.god}（第${g}宫）`, g);
    if (i.sky === '乙' && i.door === '开门' && i.god === '九地') hit('didun', `乙奇临开门、逢九地（第${g}宫）`, g);
    if (i.sky === '丁' && i.door === '休门' && (i.god === '太阴' || i.god === '六合')) hit('rendun', `丁奇临休门、逢${i.god}（第${g}宫）`, g);
    if (i.sky === '乙' && g === 4 && ['生门', '开门'].includes(i.door)) hit('fengdun', `乙奇临巽四宫、${i.door}（第${g}宫）`, g);
  });

  // 三奇得使 / 玉女守门 / 庚格分支
  gongs.forEach((g) => {
    const i = infoOf(g);
    if (SANQI.includes(i.sky) && AUSPICIOUS_DOORS.includes(i.door) && isGoodGod(i.god)) {
      hit('sanqi-deshi', `${i.sky}奇临${i.door}、逢吉神${i.god}（第${g}宫）`, g);
    }
    if (i.sky === '丁' && ['开门', '休门'].includes(i.door) && ['太阴', '六合'].includes(i.god)) {
      hit('yunv-shoumen', `丁奇临${i.door}、逢${i.god}（第${g}宫）`, g);
    }
    // 庚格：庚与三奇同宫（互为加临）
    if ((i.sky === '庚' && SANQI.includes(i.earth)) || (SANQI.includes(i.sky) && i.earth === '庚')) {
      hit('gengge', `天盘${i.sky}加地盘${i.earth}（庚与${i.sky === '庚' ? i.earth : i.sky}奇相格，第${g}宫）`, g);
      const qi = i.sky === '庚' ? i.earth : i.sky;
      if (qi === '乙') hit('qinglong-ge', `${i.sky}加${i.earth}，乙奇被格（第${g}宫）`, g);
      if (qi === '丙') hit('baihu-ge', `${i.sky}加${i.earth}，丙奇被格（第${g}宫）`, g);
      if (qi === '丁') hit('xuanwu-ge', `${i.sky}加${i.earth}，丁奇被格（第${g}宫）`, g);
    }
    // 庚与白虎/玄武/惊门/天柱/杜门/天蓬同宫的辅助取象
    if (i.sky === '庚' && ['白虎', '玄武'].includes(i.god)) {
      hit(i.god === '白虎' ? 'baihu-ge' : 'xuanwu-ge', `天盘庚逢${i.god}（第${g}宫）`, g);
    }
    if (i.sky === '庚' && i.door === '惊门') hit('baihu-ge', `天盘庚临惊门（第${g}宫）`, g);
    if (i.sky === '庚' && i.door === '杜门') hit('xuanwu-ge', `天盘庚临杜门（第${g}宫）`, g);
    if (i.sky === '庚' && i.star === '天柱') hit('baihu-ge', `天盘庚临天柱（第${g}宫）`, g);
    if (i.sky === '庚' && i.star === '天蓬') hit('xuanwu-ge', `天盘庚临天蓬（第${g}宫）`, g);

    // 门迫：门克宫
    if (KE[DOOR_ELEMENT[i.door]] === GONG_ELEMENT[g]) {
      hit('menpo', `${i.door}（${DOOR_ELEMENT[i.door]}）克第${g}宫（${GONG_ELEMENT[g]}），为门迫`, g);
    }
    // 击刑：地盘六仪落其击刑之宫（按地盘干取，天盘干同落亦可参照）
    if (JIXING_GONG[i.earth] === g) hit('jixing', `地盘${i.earth}落第${g}宫，为击刑`, g);
    // 入墓：天盘干临墓库宫
    if (RUMU_GONG[i.sky] === g) hit('rumu', `天盘${i.sky}临第${g}宫（墓库），为入墓`, g);
  });

  // 伏吟：天盘干与地盘干同位（同宫相同）的宫数过半
  const fuYinGongs = gongs.filter((g) => infoOf(g).sky !== '—' && infoOf(g).sky === infoOf(g).earth);
  if (fuYinGongs.length >= 5) {
    fuYinGongs.forEach((g) => hit('fuyin', `天盘${infoOf(g).sky}与地盘同位（第${g}宫）`, g));
  }
  // 反吟：天盘干落宫与其地盘干本宫对冲的宫数过半
  const fanYinGongs = gongs.filter((g) => {
    const sky = infoOf(g).sky;
    if (sky === '—') return false;
    const home = gongOf(sky, 'earth');
    return home && DUICHONG[home] === g;
  });
  if (fanYinGongs.length >= 5) {
    fanYinGongs.forEach((g) => hit('fanyin', `天盘${infoOf(g).sky}落对冲之位（第${g}宫）`, g));
  }

  // 空亡：时柱旬空地支所落之宫，若临三奇/吉门/值符则提示
  const hg = pan.shiGanzhi || {};
  const kongZhi = xunKongZhi(hg.gan, hg.zhi);
  kongZhi.forEach((z) => {
    gongs.forEach((g) => {
      if (!(GONG_ZHIS[g] || []).includes(z)) return;
      const i = infoOf(g);
      if (SANQI.includes(i.sky) || AUSPICIOUS_DOORS.includes(i.door) || i.god === '值符') {
        hit('kongwang', `旬空${z}落第${g}宫，临${i.sky}·${i.door}·${i.god}`, g);
      }
    });
  });

  // —— 按表顺序组装输出；未命中给中性结论；每条带 evidence ——
  const result = patterns.map((p) => {
    const base = {
      id: p.id,
      name: p.name,
      type: p.type,
      judge: p.judge,
      ying: p.ying,
      source: p.source,
    };
    const hs = hits[p.id] || [];
    if (p.id === 'pingchang') {
      // 中性结论：仅当无任何其它格局命中时给出
      const anyOther = Object.keys(hits).some((k) => k !== 'pingchang' && hits[k].length > 0);
      if (!anyOther) {
        return { ...base, evidence: '遍历八宫未命中上述格局，为常格（未成格局）。' };
      }
      return null;
    }
    if (!hs.length) return null;
    const uniq = [];
    hs.forEach((h) => { if (!uniq.includes(h.text)) uniq.push(h.text); });
    const gongNums = [...new Set(hs.map((h) => h.gong).filter((g) => g != null))];
    return { ...base, evidence: `${uniq.slice(0, 6).join('；')}${uniq.length > 6 ? '等' : ''}。落宫：${gongNums.map((g) => loc(g)).join('、') || '—'}。` };
  }).filter(Boolean);

  if (!result.length) {
    const neutral = patterns.find((p) => p.id === 'pingchang') || patterns[0];
    if (neutral) {
      result.push({
        id: neutral.id,
        name: neutral.name,
        type: neutral.type || '平格',
        judge: neutral.judge || '未见特殊格局。',
        ying: neutral.ying || '按门星神通说综合参考即可。',
        source: neutral.source || '奇门通说（文化层）',
        evidence: '遍历八宫未命中已知格局，给中性结论。',
        neutral: true,
      });
    }
  }
  return result;
}

/** 边界说明字符串：诚实标注简化口径与不作权威依据 */
export function boundaryNote() {
  return [
    '【边界说明】奇门遁甲排盘流派极多（拆补法、置闰法、茅山法等）。',
    '本模块已升级为拆补法符头精确起局：以真实日干支定三元、节气定阴阳遁、三元+节气查局数；仅符头微调细则（拆/补在节气交接前后的处理）各家有异。juNumber 简表函数保留作对照，显式 ju/yuan 可覆盖（向后兼容）。',
    '时干支由真实历法干支+五鼠遁推算、阳遁顺布阴遁逆布、值符随时干值使随时支、中五寄坤二。',
    '吉凶判断按八门/九星/八神通说综合，并已含「格局精断」（青龙返首、飞鸟跌穴、九遁、三奇得使、玉女守门、庚格、伏吟反吟、门迫击刑入墓空亡等），格局应事提示为民俗文化层，仅供文化展示与择时择方思路演示，不作实战依据。',
    '原文待考，不编页码，不宣称权威。',
  ].join('');
}

/** Qimen 对象（便于整体引用） */
export const Qimen = {
  loadTables,
  yinYangDun,
  juNumber,
  fuTouOfDay,
  juByFutou,
  paiPan,
  recognizePatterns,
  auspiciousDirections,
  auspiciousHours,
  boundaryNote,
};

export default Qimen;
