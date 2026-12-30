/**
 * liuyao.js — 六爻纳甲排盘与解读（文化层纯函数模块，ESM）
 *
 * 数据源：data/liuyao-tables.json（前端 fetch 后可用 loadTables 注入）；
 * 本模块同时内嵌一份等价的简化回退表，保证未注入数据时 cast() 仍可直接调用。
 * 典籍依据：见 docs/协纪原文/六爻-典籍摘录.md
 *   《卜筮正宗》第一篇启蒙节要/第二篇卦爻呈象、《增删卜易》卷之一、
 *   《黄金策·总断千金赋》、《卜筮全书》卷之一启蒙节要（luckclub.cn 在线原文）。
 *
 * 【所用口径 / 简化说明】
 * 1) 起卦：lines 六爻自下而上，可用文字（老阴/少阳/少阴/老阳）或数（6/7/8/9）。
 *    老阴=6（阴动）、少阳=7（阳静）、少阴=8（阴静）、老阳=9（阳动）；动爻变Its反之爻成变卦。
 *    未给 lines 时按「日期时间数」起卦：取年月日时数字之和模 4（0=老阴、1=少阳、
 *    2=少阴、3=老阳）逐爻生成——这是简化的时间数起卦法，非传统蓍草/铜钱摇卦，
 *    在 note 中明确标注。
 * 2) 本卦：八宫六十四卦表由上卦+下卦唯一确定（64 种组合全覆盖）。
 * 3) 纳甲：京房纳甲通说，按上/下卦各装三爻地支与天干（自下而上）。
 * 4) 六亲：以卦宫五行为「我」，按爻支五行生克定（生我父母、我生子孙、克我官鬼、
 *    我克妻财、比和兄弟）；世爻仍按此安六亲，另以世爻代表问卦者自身。
 * 5) 六神：按占卦日天干起（甲乙青龙、丙丁朱雀、戊勾陈、己螣蛇、庚辛白虎、
 *    壬癸玄武），自初爻顺行。六神仅为附和之神，不单以之定吉凶。
 * 6) 世应：八宫卦简化表（本宫世六、一世世初……游魂世四、归魂世三），应爻隔世三位。
 * 7) 用神：按所问事项映射六亲（求财→妻财、官司→官鬼、婚姻→妻财/官鬼、
 *    健康→子孙/父母等）；旺衰只看月建、日辰、动爻对用神五行的生克，属简化加权。
 *
 * 【边界】六爻流派极多，本模块为有典籍依据的实用简化版，非严格复原任何一家之法；
 * 所有吉凶倾向为文化参考，非确定性预测，不构成现实决策依据。
 */

import { dayGanzhiIndex, ganzhiMonthIndex, GAN, ZHI } from './calendar.js';
import { annotateYaos as enhanceAnnotateYaos } from './liuyao-enhance.js';
import { fushenOf as fushenOfEngine } from './liuyao-fushen.js';
import { guaShenOf as guaShenOfEngine } from './gua-shen.js';
import { annotateJinTui as annotateJinTuiEngine } from './liuyao-jin-tui.js';
import { relationsOf as relationsOfEngine, annotateRelations as annotateRelationsEngine } from './liuyao-yongshen-relations.js';
import { yingqiOf as liuyaoYingqiEngine } from './liuyao-yingqi.js';

/** 模块默认数据表（loadTables 注入）；为 null 时用内嵌 FALLBACK */
let DEFAULT_TABLES = null;

/** 注入/替换数据表（前端 fetch 后调用；返回注入的表） */
export function loadTables(tables) {
  if (!tables || typeof tables !== 'object' || Array.isArray(tables)) {
    throw new TypeError('loadTables: 需传入六爻数据表对象');
  }
  DEFAULT_TABLES = tables;
  return DEFAULT_TABLES;
}

/** 取得数据表：显式 > 已注入 > 内嵌回退 */
function useTables(tables) {
  if (tables && typeof tables === 'object') return tables;
  if (DEFAULT_TABLES && typeof DEFAULT_TABLES === 'object') return DEFAULT_TABLES;
  return FALLBACK_TABLES;
}

const SHENG = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
const KE = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
const ZHI_EL = { 子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', '巳': '火', 午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水' };
const MONTH_EL = { 寅: '木', 卯: '木', 辰: '土', '巳': '火', 午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水', 子: '水', 丑: '土' };
const LIUSHEN_ORDER = ['青龙', '朱雀', '勾陈', '螣蛇', '白虎', '玄武'];
const LIUSHEN_START = { 甲: 0, 乙: 0, 丙: 1, 丁: 1, 戊: 2, 己: 3, 庚: 4, 辛: 4, 壬: 5, 癸: 5 };

/** 八卦三爻编码：阳=1、阴=0，自下而上（卦象口诀见《卜筮正宗》八卦象例） */
const TRI = {
  乾: [1, 1, 1], // 三连
  兑: [1, 1, 0], // 上缺：初、二阳，上爻阴
  离: [1, 0, 1], // 中虚
  震: [1, 0, 0], // 仰盂：初爻阳，二、三阴
  巽: [0, 1, 1], // 下断：初爻阴，二、三阳
  坎: [0, 1, 0], // 中满
  艮: [0, 0, 1], // 覆碗：初、二阴，上爻阳
  坤: [0, 0, 0], // 六断
};
const TRI_NAME_BY_BITS = {};
Object.keys(TRI).forEach((k) => { TRI_NAME_BY_BITS[TRI[k].join('')] = k; });

/** 八宫六十四卦：[卦名, 上卦, 下卦, 宫, 宫五行, 宫类型] */
const PALACE_GUA = [
  // 乾宫（金）
  ['乾为天', '乾', '乾', '乾', '金', '本宫'], ['天风姤', '乾', '巽', '乾', '金', '一世'],
  ['天山遯', '乾', '艮', '乾', '金', '二世'], ['天地否', '乾', '坤', '乾', '金', '三世'],
  ['风地观', '巽', '坤', '乾', '金', '四世'], ['山地剥', '艮', '坤', '乾', '金', '五世'],
  ['火地晋', '离', '坤', '乾', '金', '游魂'], ['火天大有', '离', '乾', '乾', '金', '归魂'],
  // 坎宫（水）
  ['坎为水', '坎', '坎', '坎', '水', '本宫'], ['水泽节', '坎', '兑', '坎', '水', '一世'],
  ['水雷屯', '坎', '震', '坎', '水', '二世'], ['水火既济', '坎', '离', '坎', '水', '三世'],
  ['泽火革', '兑', '离', '坎', '水', '四世'], ['雷火丰', '震', '离', '坎', '水', '五世'],
  ['地火明夷', '坤', '离', '坎', '水', '游魂'], ['地水师', '坤', '坎', '坎', '水', '归魂'],
  // 艮宫（土）
  ['艮为山', '艮', '艮', '艮', '土', '本宫'], ['山火贲', '艮', '离', '艮', '土', '一世'],
  ['山天大畜', '艮', '乾', '艮', '土', '二世'], ['山泽损', '艮', '兑', '艮', '土', '三世'],
  ['火泽睽', '离', '兑', '艮', '土', '四世'], ['天泽履', '乾', '兑', '艮', '土', '五世'],
  ['风泽中孚', '巽', '兑', '艮', '土', '游魂'], ['风山渐', '巽', '艮', '艮', '土', '归魂'],
  // 震宫（木）
  ['震为雷', '震', '震', '震', '木', '本宫'], ['雷地豫', '震', '坤', '震', '木', '一世'],
  ['雷水解', '震', '坎', '震', '木', '二世'], ['雷风恒', '震', '巽', '震', '木', '三世'],
  ['地风升', '坤', '巽', '震', '木', '四世'], ['水风井', '坎', '巽', '震', '木', '五世'],
  ['泽风大过', '兑', '巽', '震', '木', '游魂'], ['泽雷随', '兑', '震', '震', '木', '归魂'],
  // 巽宫（木）
  ['巽为风', '巽', '巽', '巽', '木', '本宫'], ['风天小畜', '巽', '乾', '巽', '木', '一世'],
  ['风火家人', '巽', '离', '巽', '木', '二世'], ['风雷益', '巽', '震', '巽', '木', '三世'],
  ['天雷无妄', '乾', '震', '巽', '木', '四世'], ['火雷噬嗑', '离', '震', '巽', '木', '五世'],
  ['山雷颐', '艮', '震', '巽', '木', '游魂'], ['山风蛊', '艮', '巽', '巽', '木', '归魂'],
  // 离宫（火）
  ['离为火', '离', '离', '离', '火', '本宫'], ['火山旅', '离', '艮', '离', '火', '一世'],
  ['火风鼎', '离', '巽', '离', '火', '二世'], ['火水未济', '离', '坎', '离', '火', '三世'],
  ['山水蒙', '艮', '坎', '离', '火', '四世'], ['风水涣', '巽', '坎', '离', '火', '五世'],
  ['天水讼', '乾', '坎', '离', '火', '游魂'], ['天火同人', '乾', '离', '离', '火', '归魂'],
  // 坤宫（土）
  ['坤为地', '坤', '坤', '坤', '土', '本宫'], ['地雷复', '坤', '震', '坤', '土', '一世'],
  ['地泽临', '坤', '兑', '坤', '土', '二世'], ['地天泰', '坤', '乾', '坤', '土', '三世'],
  ['雷天大壮', '震', '乾', '坤', '土', '四世'], ['泽天夬', '兑', '乾', '坤', '土', '五世'],
  ['水天需', '坎', '乾', '坤', '土', '游魂'], ['水地比', '坎', '坤', '坤', '土', '归魂'],
  // 兑宫（金）
  ['兑为泽', '兑', '兑', '兑', '金', '本宫'], ['泽水困', '兑', '坎', '兑', '金', '一世'],
  ['泽地萃', '兑', '坤', '兑', '金', '二世'], ['泽山咸', '兑', '艮', '兑', '金', '三世'],
  ['水山蹇', '坎', '艮', '兑', '金', '四世'], ['地山谦', '坤', '艮', '兑', '金', '五世'],
  ['雷山小过', '震', '艮', '兑', '金', '游魂'], ['雷泽归妹', '震', '兑', '兑', '金', '归魂'],
];

/** 纳甲地支（自下而上）：乾子寅辰/午申戌，坤未巳卯/丑亥酉等，京房通说 */
const NA_JIA = {
  乾: { inner: ['子', '寅', '辰'], outer: ['午', '申', '戌'], ganIn: '甲', ganOut: '壬' },
  坎: { inner: ['寅', '辰', '午'], outer: ['申', '戌', '子'], ganIn: '戊', ganOut: '戊' },
  艮: { inner: ['辰', '午', '申'], outer: ['戌', '子', '寅'], ganIn: '丙', ganOut: '丙' },
  震: { inner: ['子', '寅', '辰'], outer: ['午', '申', '戌'], ganIn: '庚', ganOut: '庚' },
  巽: { inner: ['丑', '亥', '酉'], outer: ['未', '巳', '卯'], ganIn: '辛', ganOut: '辛' },
  离: { inner: ['卯', '丑', '亥'], outer: ['酉', '未', '巳'], ganIn: '己', ganOut: '己' },
  坤: { inner: ['未', '巳', '卯'], outer: ['丑', '亥', '酉'], ganIn: '乙', ganOut: '癸' },
  兑: { inner: ['巳', '卯', '丑'], outer: ['亥', '酉', '未'], ganIn: '丁', ganOut: '丁' },
};

const SHI_BY_TYPE = { 本宫: 6, 一世: 1, 二世: 2, 三世: 3, 四世: 4, 五世: 5, 游魂: 4, 归魂: 3 };

/** 事项关键词 → 用神六亲（《增删卜易·用神章》取舍，简化） */
const YONGSHEN_RULES = [
  { keys: ['求财', '财运', '买卖', '交易', '投资', '生意', '讨债', '钱财', '利润', '赚钱'], primary: '妻财', alternate: ['子孙'], avoid: ['兄弟'],
    note: '占金银买卖皆以妻财为用神；兄弟为劫财之神，持世难求财；子孙为财源，可作辅助参照。' },
  { keys: ['官司', '诉讼', '求官', '功名', '求职', '赴任', '考试', '面试', '升职', '官职', '官非'], primary: '官鬼', alternate: [], avoid: ['子孙'],
    note: '占功名、官府以官鬼为用神；子孙为制鬼之福神，占功名忌子孙持世；若问忧患防灾则反以子孙为用。' },
  { keys: ['婚姻', '感情', '嫁娶', '求婚', '订婚', '恋爱'], primary: '妻财', alternate: ['官鬼'], avoid: ['兄弟'],
    note: '妻占夫以官鬼为用、夫占妻以妻财为用；本简化表以妻财为主、官鬼为辅，流派有异。' },
  { keys: ['健康', '疾病', '求医', '医药', '看病', '病', '养生'], primary: '子孙', alternate: ['父母'], avoid: ['官鬼'],
    note: '子孙为福德、解忧、制鬼之神，占病求医见子孙为喜；父母为庇护可作辅助参照。占疾病不以此作医疗判断。' },
  { keys: ['父母', '文书', '学业', '读书', '考试文书', '房屋', '宅舍', '车', '舟', '合同', '证件'], primary: '父母', alternate: [], avoid: ['妻财'],
    note: '占文章、文书、宅舍、舟车以父母为用神；财动克文书。' },
  { keys: ['兄弟', '朋友', '合伙', '竞争', '同事'], primary: '兄弟', alternate: [], avoid: ['妻财'],
    note: '占兄弟姐妹、结拜弟兄以兄弟爻为用神；兄弟为劫财之神，占财见兄弟为忌。' },
  { keys: ['子女', '生产', '生育', '出行', '旅游', '出门', '六畜'], primary: '子孙', alternate: ['世爻'], avoid: ['官鬼'],
    note: '子孙为福德之神，占子女、出行以子孙为用；世爻为自身可作辅助参照。' },
];

const SRC = {
  naJia: '《卜筮正宗》启蒙节要·纳甲装卦歌 /《卜筮全书》卷一·纳甲歌（luckclub.cn）',
  liuQin: '《卜筮正宗》启蒙节要·六亲相生相克 /《增删卜易》卷一·六亲歌',
  shiYing: '《卜筮正宗》安世应诀 /《卜筮全书》安放世应歌 /《增删卜易》世应章（八宫简化表）',
  liuShen: '《卜筮正宗》六兽歌 /《增删卜易》六神章（按日干起，自下而上）',
  yongShen: '《增删卜易》卷一·用神章、用神元神忌神仇神章',
  judge: '《黄金策·总断千金赋》：世为己应为人、生扶拱合、克害刑冲、用神旺衰；《卜筮正宗》诸爻持世诀、世应生克诀',
  boundary: '六爻纳甲文化层简化版：非确定性预测，不构成现实决策依据；流派有异，原文待考，不编页码。',
};

/** 内嵌数据表：与 data/liuyao-tables.json 同源同口径，供未注入表时回退 */
const FALLBACK_TABLES = {
  baGua: {}, naJia: {}, liuQinRules: {}, yongShenMap: {}, liuShen: {}, wuxing: {},
  baGong: PALACE_GUA.map(([name, upper, lower, gong, element, type]) => ({ name, upper, lower, gong, element, type })),
  shiYingByType: SHI_BY_TYPE,
  _source: SRC.naJia,
  _note: '内嵌回退表，口径同 data/liuyao-tables.json。',
};

/** 边界说明（所有返回统一携带） */
export function boundaryNote() {
  return [
    '【边界说明】六爻纳甲属术数文化层研究，非确定性预测，不构成现实决策依据。',
    '本实现为有典籍依据的实用简化版：依据《卜筮正宗》《增删卜易》《黄金策》《卜筮全书》的纳甲、六亲、世应、六神与用神取法；世应用八宫简化表，旺衰只取月建/日辰/动爻对用神的简化生克加权。',
    '旬空、月破、暗动已按京房/火珠林通例标注（见 liuyao-enhance.js）；伏神/飞神在用神不上卦时按京房八宫通例取本宫纯卦对应爻（见 liuyao-fushen.js）；动爻进退神按同类支进退标注（见 liuyao-jin-tui.js）；各派对上述应期细则有异；卦身、三合、应期等细则仍未纳入；同一卦象不同流派可有不同结论。',
    '所有吉凶倾向与建议仅供文化理解与结构化思考参考，不作实战依据；不可用于医疗、投资、婚姻、法律、工程安全等现实决策。原文待考，不编页码，不宣称权威。',
  ].join('');
}
const BOUNDARY = boundaryNote();

/** 解析日期 'YYYY-MM-DD'；无效时回退当天 */
function parseDate(dateStr) {
  if (typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-').map(Number);
    if (y >= 1900 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) return { y, m, d };
  }
  const now = new Date();
  return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
}

/** 爻值标准化：文字或 6/7/8/9 → {val, yin, dong, valid} */
function normYao(v) {
  if (v === 6 || v === '6' || v === '老阴' || v === '交') return { val: 6, yin: true, dong: true, valid: true };
  if (v === 7 || v === '7' || v === '少阳' || v === '单') return { val: 7, yin: false, dong: false, valid: true };
  if (v === 8 || v === '8' || v === '少阴' || v === '拆') return { val: 8, yin: true, dong: false, valid: true };
  if (v === 9 || v === '9' || v === '老阳' || v === '重') return { val: 9, yin: false, dong: true, valid: true };
  return { val: 8, yin: true, dong: false, valid: false }; // 无法识别时按少阴处理并在 note 标注
}

/** 日期时间数起卦（简化口径）：年月日时数字和依次取模四 */
function castByDateTime({ y, m, d }, dateStr) {
  const hour = new Date().getHours();
  const seed = y + m + d + hour;
  const vals = [];
  for (let i = 0; i < 6; i += 1) {
    const r = (seed + i * 7) % 4; // 0老阴 1少阳 2少阴 3老阳
    vals.push([6, 7, 8, 9][r]);
  }
  return {
    lines: vals,
    note: `未提供 lines，按日期时间数起卦（简化口径：取年+月+日+时数字和 ${seed} 依次递推取模四；非传统铜钱摇卦/蓍草法）。占卦时刻按本机时间 ${String(hour).padStart(2, '0')} 时，日期 ${dateStr}。`,
  };
}

/** 六亲：按卦宫五行与爻支五行的生克关系定 */
function liuQinOf(gongEl, zhi, tables) {
  const el = ZHI_EL[zhi];
  if (!el || !gongEl) return '兄弟';
  const rules = tables.liuQinRules && tables.liuQinRules.byElement;
  const map = (rules && rules[gongEl]) || null;
  if (map) {
    for (const key of Object.keys(map)) if (map[key] === el) return key;
  }
  if (el === gongEl) return '兄弟';
  if (SHENG[gongEl] === el) return '子孙';
  if (SHENG[el] === gongEl) return '父母';
  if (KE[gongEl] === el) return '妻财';
  if (KE[el] === gongEl) return '官鬼';
  return '兄弟';
}

/** 由上下卦名查八宫卦（优先用注入表的 baGong，缺失用内嵌 PALACE_GUA） */
function findGua(upper, lower, tables) {
  let palace = PALACE_GUA;
  if (tables && Array.isArray(tables.baGong) && tables.baGong.length) {
    const flat = [];
    tables.baGong.forEach((g) => {
      if (Array.isArray(g.guas) && g.guas.length) {
        g.guas.forEach((x) => flat.push([x.name, x.upper, x.lower, g.gong || '', g.element || '', x.type]));
      } else if (g.name) {
        flat.push([g.name, g.upper, g.lower, g.gong || '', g.element || '', g.type]);
      }
    });
    if (flat.length) palace = flat;
  }
  const row = palace.find((x) => x[1] === upper && x[2] === lower);
  if (row) return { name: row[0], upper, lower, gong: row[3], element: row[4], type: row[5] };
  // 回退：按三爻 bits 找同组合的任一卦（理论上不会发生，因 64 组合全覆盖）
  const key = TRI[upper].join('') + '|' + TRI[lower].join('');
  const alt = palace.find((x) => TRI[x[1]].join('') + '|' + TRI[x[2]].join('') === key);
  return alt
    ? { name: alt[0], upper: alt[1], lower: alt[2], gong: alt[3], element: alt[4], type: alt[5] }
    : { name: upper + lower, upper, lower, gong: '乾', element: '金', type: '本宫' };
}

/** 事项识别 + 用神选取 */
function pickYongShen(question, tables) {
  const q = String(question || '').trim();
  let rule = null;
  // 优先用注入表的 yongShenMap / yongShenMeta（若有）
  const map = tables && tables.yongShenMap;
  const meta = tables && tables.yongShenMeta;
  if (map && q) {
    const hit = Object.keys(map).find((k) => k !== '其他' && (q.includes(k) || k.includes(q)));
    if (hit) {
      const m = (meta && meta[hit]) || {};
      rule = { primary: m.primary || map[hit], alternate: m.alternate || [], avoid: m.avoid || [], note: m.note || `按事项「${hit}」取用神（文化层简化）。` };
    }
  }
  if (!rule) rule = YONGSHEN_RULES.find((r) => r.keys.some((k) => q.includes(k) || k.includes(q))) || null;
  if (!rule) {
    rule = { primary: '世爻', alternate: [], avoid: [],
      note: '未识别事项类型，按自占吉凶以世爻为主象的简化口径，解读偏中性。' };
  }
  return { ...rule, question: q || '自占吉凶（未指定事项，默认按世爻取象）' };
}

/** 用神旺衰与生克打分（简化：-3…+3 级） */
function scoreYongShen(pan, yongRule, tables) {
  const primary = yongRule.primary;
  const yaoIdx = primary === '世爻' ? pan.shiYing.shi - 1 : pan.naJia.findIndex((x) => x.liuQin === primary);
  if (yaoIdx < 0) {
    return { found: false, yao: 0, score: -1, level: '用神不上卦（取本宫伏神另见）',
      month: '', day: '', moving: [], reasons: ['卦中未见该六亲用神；已按京房八宫通例尝试取本宫伏神（见 yongShen.fushen），伏神力度须参飞神生克与日月。'] };
  }
  const yao = pan.naJia[yaoIdx];
  const el = ZHI_EL[yao.zhi];
  const reasons = [];
  let score = 0;
  const monthEl = MONTH_EL[pan.monthZhi] || '';
  const rel = (from, to) => {
    if (!from || !to) return '无关';
    if (from === to) return '比和';
    if (SHENG[from] === to) return '生';
    if (KE[from] === to) return '克';
    if (SHENG[to] === from) return '被生';
    if (KE[to] === from) return '被克';
    return '无关';
  };
  const mRel = rel(monthEl, el);
  const dRel = rel(pan.dayEl, el);
  if (mRel === '生' || mRel === '比和') { score += 1; reasons.push(`月建「${pan.monthZhi}」${mRel === '生' ? '生' : '比和帮扶'}用神`); }
  else if (mRel === '克' || mRel === '被克') { score -= 1; reasons.push(`月建「${pan.monthZhi}」${mRel === '克' ? '克' : '泄'}用神`); }
  if (dRel === '生' || dRel === '比和') { score += 1; reasons.push(`日辰「${pan.dayGan}${pan.dayZhi}」${dRel === '生' ? '生' : '比和帮扶'}用神`); }
  else if (dRel === '克' || dRel === '被克') { score -= 1; reasons.push(`日辰「${pan.dayGan}${pan.dayZhi}」${dRel === '克' ? '克' : '泄'}用神`); }
  const moving = [];
  pan.naJia.forEach((x, i) => {
    if (!x.dong || i === yaoIdx) return;
    const el2 = ZHI_EL[x.zhi];
    const r = rel(el2, el);
    if (r === '生' || r === '克') {
      moving.push({ yao: x.yao, liuQin: x.liuQin, zhi: x.zhi, relation: r });
      score += r === '生' ? 1 : -1;
      reasons.push(`动爻${x.yao}「${x.liuQin}·${x.zhi}」${r}用神`);
    }
  });
  if (yao.dong) { score += 1; reasons.push('用神自身发动（《卜筮正宗》用神发动诀：纵值休囚亦不凶）'); }
  if (primary === '世爻') { score += 0; reasons.push('以世爻为主象，自占吉凶的简化口径'); }
  const level = score >= 3 ? '用神旺相得多助' : score >= 1 ? '用神偏旺、略有助力'
    : score === 0 ? '用神旺衰平平' : score >= -2 ? '用神偏弱、助力不足' : '用神受制、力弱';
  return { found: true, yao: yao.yao, score, level, month: monthEl, day: pan.dayEl, moving,
    reasons: reasons.length ? reasons : ['月建、日辰与动爻对用神五行无显著生克。'] };
}

/** 世应关系（简化）：世应五行生克，应动主他人变 */
function shiYingRelation(pan) {
  const shiIdx = Number(pan.shiYing.shi);
  const yingIdx = Number(pan.shiYing.ying);
  const shi = pan.naJia[shiIdx - 1];
  const ying = pan.naJia[yingIdx - 1];
  if (!shi || !ying) {
    return { rel: '未详', score: 0, text: '世应位置信息不足，此项不作加权（文化层简化）' };
  }
  const a = ZHI_EL[shi.zhi], b = ZHI_EL[ying.zhi];
  let rel = '比和';
  if (a === b) rel = '比和';
  else if (SHENG[b] === a || SHENG[a] === b) rel = '相生';
  else if (KE[a] === b || KE[b] === a) rel = '相克';
  let score = rel === '相生' ? 1 : rel === '比和' ? 0 : -1;
  const notes = [`世爻「${shi.liuQin}·${shi.zhi}」、应爻「${ying.liuQin}·${ying.zhi}」${rel}`];
  if (ying.dong) { score -= 1; notes.push('应爻发动，主他人或外部情势易变（《卜筮正宗》世应诀）'); }
  if (shi.dong) { notes.push('世爻发动，主问卦者心意或自身处境有变'); }
  // 世应空破：《黄金策》「应空他意难同、世空世动我心慵」
  if (shi.kong || shi.po) { score -= 1; notes.push(`世爻${shi.kong ? '旬空' : '月破'}，主问卦者心意难定`); }
  if (ying.kong || ying.po) { score -= 1; notes.push(`应爻${ying.kong ? '旬空' : '月破'}，主他人或对方情势不实`); }
  return { rel, score, text: notes.join('；') };
}

/** 综合吉凶倾向：用神(60%) + 世应(25%) + 动爻数(15%) —— 文化层加权，非预测 */
function overallVerdict(yong, shiYing, pan) {
  const dongCount = pan.gu.changing.length;
  let total = yong.score * 0.6 + shiYing.score * 0.25 + (dongCount === 0 ? 0.2 : dongCount <= 2 ? 0 : -0.3);
  if (!yong.found) total -= 1.2;
  if (total >= 1.4) return '吉';
  if (total <= -1.4) return '凶';
  // 不用无结论的模糊档：按倾向给出分级断语，直接可判。
  if (total > 0.15) return '小吉';
  if (total < -0.15) return '小凶';
  return '平';
}

/** 白话解读文本（不出现确定性措辞） */
function buildDetail(pan, yongRule, yong, shiYing, verdict) {
  const parts = [];
  parts.push(`本卦「${pan.gu.name}」（${pan.gu.upper}上${pan.gu.lower}下，${pan.gong}宫·五行${pan.gongElement}，${pan.guaType}），变卦「${pan.bianGua.name}」。`);
  parts.push(`世爻在第${pan.shiYing.shi}爻「${pan.naJia[pan.shiYing.shi - 1].liuQin}」，应爻在第${pan.shiYing.ying}爻「${pan.naJia[pan.shiYing.ying - 1].liuQin}」；${shiYing.text}。`);
  parts.push(`所问「${yongRule.question}」，按文化层取象以「${yongRule.primary}」为用神：${yong.found ? `在第${yong.yao}爻，${yong.level}` : yong.level}。${yong.reasons.join('；')}。`);
  parts.push(`用神取法说明：${yongRule.note}`);
  parts.push(`动爻${pan.gu.changing.length ? `在第${pan.gu.changing.join('、')}爻` : '未见（安静卦）'}；${dongSummary(pan)}`);
  parts.push(`综合以上简化生克关系，倾向判为「${verdict}」——此为文化层结构性参考，可能有变数，宜结合现实条件细断，不作确定性结论。`);
  return parts.join('');
}
function dongSummary(pan) {
  const ds = pan.naJia.filter((x) => x.dong);
  if (!ds.length) return '安静之卦，可按《卜筮正宗》六爻安静诀先看用神与日月。';
  return ds.map((x) => `${x.yao}爻「${x.liuQin}·${x.zhi}」发动（${x.liuShen}）`).join('，') + '；动爻生克用神已计入上项。';
}

/** 分阶段解读（开始/发展/转折/结果）——文化层象意，非时间点预测 */
/** 回头克：动爻动化之爻克原爻（《黄金策》「最忌主事爻动而化回头克」），据变卦逐爻纳甲严格判定 */
function huiTouKeOf(pan) {
  const bn = pan && pan.bianGua && pan.bianGua.naJia;
  if (!Array.isArray(bn)) return [];
  const out = [];
  (pan.gu && pan.gu.changing || []).forEach((yao) => {
    const y = pan.naJia[yao - 1], to = bn[yao - 1];
    if (!y || !to) return;
    const fromEl = ZHI_EL[y.zhi], toEl = ZHI_EL[to.zhi];
    if (fromEl && toEl && KE[toEl] === fromEl) {
      out.push({ yao, liuQin: y.liuQin, from: y.zhi, to: to.zhi, fromElement: fromEl, toElement: toEl,
        note: `第${yao}爻「${y.liuQin}·${y.zhi}」动化${to.zhi}，变爻${toEl}克原爻${fromEl}，为回头克` });
    }
  });
  return out;
}

function buildTimeline(pan, yongRule, verdict) {
  const first = pan.gu.changing[0] || pan.shiYing.shi;
  const bian = pan.bianGua.name;
  const huiTouKe = huiTouKeOf(pan);
  return {
    start: `起卦当下：本卦「${pan.gu.name}」，用神「${yongRule.primary}」${yongRule.primary === '世爻' ? `落第${pan.shiYing.shi}爻` : '状态见上'}；先看清所问之事的核心诉求与可掌控的条件。`,
    develop: `推进阶段：${pan.gu.changing.length ? `第${first}爻发动显示事态有变数` : '卦象安静，事态多沿现有格局推移'}；${yongRule.avoid.length ? `留意「${yongRule.avoid.join('、')}」所代表的不利取象` : '留意用神与世应的力量对比'}。`,
    turn: `转折参照：变卦「${bian}」提示可能的发展方向；《黄金策》以「动为始、变为终」，最忌主事爻动而化回头克。` +
      (huiTouKe.length ? `本案第${huiTouKe.map((x) => x.yao).join('、')}爻动化回头克，须留意。` : '本案动爻未见明显回头克。'),
    result: `结果倾向「${verdict}」：仅代表文化层符号推演的倾向性，非确定结局；现实结果取决于具体条件与人的作为，请以务实判断与专业意见为准。`,
  };
}

/**
 * cast(ctx) → 完整排盘对象
 * ctx = { question, lines, date:'YYYY-MM-DD', name, tables? }
 * lines：自下而上六爻，值为 '老阴'|'少阳'|'少阴'|'老阳' 或 6/7/8/9
 */
export function cast(ctx = {}) {
  const c = ctx && typeof ctx === 'object' ? ctx : {};
  const tables = useTables(c.tables);
  const d = parseDate(c.date);
  const dateStr = `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
  let lines = Array.isArray(c.lines) && c.lines.length === 6 ? c.lines.slice() : null;
  let castNote = '';
  let invalidYao = false;
  if (!lines) {
    const r = castByDateTime(d, dateStr);
    lines = r.lines;
    castNote = r.note;
  } else {
    invalidYao = lines.some((v) => !normYao(v).valid);
  }
  const yaos = lines.map(normYao);

  // 本卦、变卦
  const lowerBits = yaos.slice(0, 3).map((x) => (x.yin ? 0 : 1)).join('');
  const upperBits = yaos.slice(3, 6).map((x) => (x.yin ? 0 : 1)).join('');
  const lower = TRI_NAME_BY_BITS[lowerBits] || '坤';
  const upper = TRI_NAME_BY_BITS[upperBits] || '坤';
  const guInfo = findGua(upper, lower, tables);
  const changing = [];
  yaos.forEach((x, i) => { if (x.dong) changing.push(i + 1); });
  const changed = yaos.map((x) => (x.dong ? { val: x.yin ? 7 : 8, yin: !x.yin, dong: false } : x));
  const lower2 = changed.slice(0, 3).map((x) => (x.yin ? 0 : 1)).join('');
  const upper2 = changed.slice(3, 6).map((x) => (x.yin ? 0 : 1)).join('');
  const bianInfo = findGua(TRI_NAME_BY_BITS[upper2] || '坤', TRI_NAME_BY_BITS[lower2] || '坤', tables);

  // 干支：真实日柱（来自 calendar.js）+ 月柱地支（节气月）
  // 注意：须在装六神之前算好日干，六神按日干起。
  let dayIdx = { gi: 0, zi: 0 };
  let monthZhi = '寅';
  try { dayIdx = dayGanzhiIndex(d.y, d.m, d.d); } catch (e) { /* 回退甲子 */ }
  try { monthZhi = ZHI[ganzhiMonthIndex(d.y, d.m, d.d).zi] || '寅'; } catch (e) { /* 回退寅月 */ }
  const dayGan = GAN[dayIdx.gi] || '甲';
  const dayZhi = ZHI[dayIdx.zi] || '子';
  const dayEl = ZHI_EL[dayZhi] || '土';

  // 装六爻：纳甲、六亲、六神、动爻
  const shiRow = (tables && tables.shiYingByType && tables.shiYingByType[guInfo.type]) || null;
  const shi = Number(shiRow && typeof shiRow === 'object' ? shiRow.shi : shiRow) || SHI_BY_TYPE[guInfo.type];
  const ying = ((shi - 1 + 3) % 6) + 1;
  const liuShenStart = LIUSHEN_START[dayGan] !== undefined ? LIUSHEN_START[dayGan] : 0;
  const naJia = yaos.map((x, i) => {
    const isInner = i < 3;
    const trigram = isInner ? guInfo.lower : guInfo.upper;
    const row = (tables && tables.naJia && tables.naJia[trigram]) || {};
    const side = isInner ? (row.inner || {}) : (row.outer || {});
    // 表内两种写法均兼容：inner.zhi=[...] 或 inner=[...]
    const zhiList = (Array.isArray(side) ? side : (side.zhi || NA_JIA[trigram][isInner ? 'inner' : 'outer']));
    const fallbackZhi = NA_JIA[trigram][isInner ? 'inner' : 'outer'];
    const zhi = zhiList[i % 3] || fallbackZhi[i % 3];
    const gan = (Array.isArray(side) ? undefined : (side.gan || row.gan)) || NA_JIA[trigram][isInner ? 'ganIn' : 'ganOut'];
    return {
      yao: i + 1,
      gan,
      zhi,
      liuQin: liuQinOf(guInfo.element, zhi, tables),
      liuShen: LIUSHEN_ORDER[(liuShenStart + i) % 6],
      dong: x.dong,
    };
  });

  // 动爻进退神：按变卦上下卦纳甲取变爻地支，与本卦动爻地支比较（主流软件标配）
  let jinTui = [];
  if (changing.length && bianInfo && bianInfo.upper && bianInfo.lower) {
    try {
      const naOf = (trigram, isInner, pos) => {
        const row = (tables && tables.naJia && tables.naJia[trigram]) || {};
        const side = isInner ? (row.inner || {}) : (row.outer || {});
        const zhiList = (Array.isArray(side) ? side : (side.zhi || NA_JIA[trigram][isInner ? 'inner' : 'outer']));
        return zhiList[pos % 3] || NA_JIA[trigram][isInner ? 'inner' : 'outer'][pos % 3];
      };
      const changedZhi = naJia.map((y, i) => i < 3
        ? naOf(bianInfo.lower, true, i)
        : naOf(bianInfo.upper, false, i - 3));
      jinTui = annotateJinTuiEngine(naJia, changedZhi);
    } catch (e) { /* 变卦纳甲缺失时跳过，不影响排盘 */ }
  }

  // 2026-12 补强：主流六爻软件标配的旬空/月破/暗动（规则无门派争议，见 liuyao-enhance.js）
  const enhance = enhanceAnnotateYaos(naJia, dayGan, dayZhi, monthZhi);
  enhance.yaos.forEach((y, i) => { naJia[i].kong = y.kong; naJia[i].po = y.po; naJia[i].anDong = y.anDong; naJia[i].status = y.status; });
  const yaoStateSummary = (() => {
    const kong = enhance.yaos.filter((y) => y.kong).map((y) => y.yao);
    const po = enhance.yaos.filter((y) => y.po).map((y) => y.yao);
    const ad = enhance.yaos.filter((y) => y.anDong).map((y) => y.yao);
    return { kong, po, anDong: ad,
      text: `旬空（${enhance.xun || '未详'}旬空${enhance.xunKong.join('、') || '—'}）：${kong.length ? '第' + kong.join('、') + '爻空亡' : '无'}；月破（${enhance.monthPo || '—'}）：${po.length ? '第' + po.join('、') + '爻月破' : '无'}；暗动：${ad.length ? '第' + ad.join('、') + '爻暗动' : '无'}。` };
  })();

  const pan = {
    gu: { name: guInfo.name, upper: guInfo.upper, lower: guInfo.lower, changing },
    bianGua: {
      name: bianInfo.name,
      upper: bianInfo.upper, lower: bianInfo.lower,
      // 变卦逐爻纳甲：按变卦上下卦装地支，六亲仍以本卦宫五行为「我」（京房通例）
      naJia: Array.from({ length: 6 }, (_, i) => {
        const isInner = i < 3;
        const trigram = isInner ? bianInfo.lower : bianInfo.upper;
        const row = (tables && tables.naJia && tables.naJia[trigram]) || {};
        const side = isInner ? (row.inner || {}) : (row.outer || {});
        const zhiList = (Array.isArray(side) ? side : (side.zhi || NA_JIA[trigram][isInner ? 'inner' : 'outer']));
        const zhi = zhiList[i % 3] || NA_JIA[trigram][isInner ? 'inner' : 'outer'][i % 3];
        return { yao: i + 1, zhi, liuQin: liuQinOf(guInfo.element, zhi, tables), dong: false };
      })
    },
    naJia,
    shiYing: { shi, ying },
    dayGan, dayZhi, dayEl, monthZhi,
    gong: guInfo.gong,
    gongElement: guInfo.element,
    guaType: guInfo.type,
    yaoState: { xun: enhance.xun, xunKong: enhance.xunKong, monthPo: enhance.monthPo, kong: yaoStateSummary.kong, po: yaoStateSummary.po, anDong: yaoStateSummary.anDong },
    question: String(c.question || ''),
    name: String(c.name || ''),
    date: dateStr,
  };
  pan.huiTouKe = huiTouKeOf(pan); // 变卦逐爻纳甲已就绪，严格判定回头克

  // 卦身（卜筮正宗第二篇逐卦定例）：前端可传 guaShenTable 注入；无表则不显示、不臆补
  let guaShen = null;
  if (c.guaShenTable) {
    try { guaShen = guaShenOfEngine(guInfo.name, c.guaShenTable); } catch (e) { /* 表缺失时跳过 */ }
  }

  // 用神与判断
  const yongRule = pickYongShen(c.question, tables);
  const yongScore = scoreYongShen(pan, yongRule, tables);
  // 用神不上卦 → 取本宫伏神（主流软件标配；位置由八宫纯卦严格推出）
  let fushen = null;
  if (!yongScore.found) {
    try { fushen = fushenOfEngine(pan.gong, yongRule.primary, naJia, tables); } catch (e) { /* 数据表不全时跳过 */ }
  }
  const sy = shiYingRelation(pan);
  const verdict = overallVerdict(yongScore, sy, pan);
  const yongShen = {
    name: yongRule.primary,
    yao: yongScore.yao,
    verdict: `${yongScore.level}（简化评分 ${yongScore.score > 0 ? '+' : ''}${yongScore.score}）`,
    fushen: fushen || null,
  };
  if (fushen) {
    yongShen.verdict = `用神不上卦，伏神第${fushen.fuYao}爻「${fushen.fuLiuQin}·${fushen.fuZhi}」（飞神「${fushen.feiLiuQin || '—'}·${fushen.feiZhi || '—'}」，${fushen.relationDetail || fushen.relation}）`;
  }
  // 元神/忌神/仇神 + 四时旺相（《卜筮正宗》章第九/四时旺相章），主流软件标配
  let relations = null, relYaos = [];
  try {
    const yYao = yongScore.found ? naJia[yongScore.yao - 1] : (fushen ? { zhi: fushen.fuZhi } : null);
    const yEl = yYao && ZHI_EL[String(yYao.zhi || '').charAt(0)];
    relations = relationsOfEngine(yEl, monthZhi);
    relYaos = annotateRelationsEngine(naJia, relations);
  } catch (e) { /* 关系标注失败不影响主结果 */ }
  yongShen.relations = relations;
  yongShen.relationYaos = relYaos;
  // 应期（《增删卜易·各門類應期總注章》）：用神静逢值冲、动逢合值、旺墓衰生、空破填冲、进退值合
  let yingqi = null;
  try {
    const yYao = yongScore.found ? naJia[yongScore.yao - 1] : (fushen ? { zhi: fushen.fuZhi, dong: false, kong: false, po: false } : null);
    if (yYao) {
      const jt = jinTui.find((x) => Number(x.yao) === Number(yongScore.yao));
      yingqi = liuyaoYingqiEngine({
        yaoZhi: yYao.zhi, dong: !!yYao.dong, kong: !!yYao.kong, po: !!yYao.po,
        he: false, ruMu: false,
        strong: yongScore.score >= 2 ? '旺' : yongScore.score <= -2 ? '衰' : '平',
        huaJin: jt ? (jt.type === '进神' ? '进' : '退') : null,
        scope: '近'
      });
    }
  } catch (e) { /* 应期推断失败不影响主结果 */ }
  yongShen.yingqi = yingqi;
  const detail = {
    text: buildDetail(pan, yongRule, yongScore, sy, verdict),
    reason: [
      `用神取法：${yongRule.note}`,
      ...(fushen ? [`伏神：${fushen.note}`] : []),
      `旺衰依据：${yongScore.reasons.join('；')}`,
      ...(relations && relations.known ? [`元忌仇与旺相：${relations.note}。`] : []),
      ...(yingqi && yingqi.known ? [`应期参照（增删卜易）：${yingqi.note}`] : []),
      `世应依据：${sy.text}`,
      `动爻依据：${dongSummary(pan)}`,
      ...(jinTui.length ? [`动化进退：${jinTui.map((x) => `第${x.yao}爻${x.from}化${x.to}为${x.type}`).join('；')}（只标进退之象，不替吉凶，各派应期细则有异）。`] : []),
      `爻状态（旬空/月破/暗动）：${yaoStateSummary.text}`,
      `典籍口径：纳甲（${SRC.naJia}）；六亲（${SRC.liuQin}）；世应（${SRC.shiYing}）；六神（${SRC.liuShen}）；用神（${SRC.yongShen}）；吉凶权衡（${SRC.judge}）。`,
    ].join('\n'),
    source: [SRC.naJia, SRC.liuQin, SRC.shiYing, SRC.liuShen, SRC.yongShen, SRC.judge].join('；'),
  };
  const timeline = buildTimeline(pan, yongRule, verdict);

  const notes = [];
  if (castNote) notes.push(castNote);
  if (invalidYao) notes.push('有爻值未能识别，已按少阴（阴静）处理，请检查输入。');
  notes.push('随机起卦与时间数起卦均为简化口径，不等同于传统铜钱摇卦的随机性来源。');

  return {
    gu: pan.gu,
    bianGua: pan.bianGua,
    naJia,
    shiYing: { shi, ying },
    yongShen,
    verdict,
    dayGan, dayZhi, monthZhi,
    gong: guInfo.gong, gongElement: guInfo.element, guaType: guInfo.type,
    yaoState: pan.yaoState,
    guaShen,
    jinTui,
    huiTouKe: pan.huiTouKe,
    detail,
    timeline,
    note: notes.join(' '),
    source: detail.source,
    boundary: BOUNDARY,
  };
}

/**
 * interpretGu(pan, question) → 白话解卦 + 可参建议
 * pan 可为 cast() 的返回值（含隐藏的 _pan 时优先），也可为普通排盘对象。
 */
export function interpretGu(pan, question) {
  const p = pan && typeof pan === 'object' ? pan : {};
  const q = String(question || p.question || '').trim();
  const tables = useTables(p.tables);
  const rule = pickYongShen(q || p.question, tables);
  const verdict = p.verdict || '平';
  const yong = p.yongShen || { name: rule.primary, verdict: '未详' };
  const name = p.gu && p.gu.name ? p.gu.name : '本卦';
  const bian = p.bianGua && p.bianGua.name ? p.bianGua.name : '变卦';
  const sy = p.shiYing || {};
  const advice = [];
  advice.push(`先明确所问「${q || '事项'}」的真实诉求：本模块按文化层取象以「${yong.name || rule.primary}」为用神，这只是传统符号框架，不代表事情必然如此。`);
  advice.push(`可参：用神状态「${yong.verdict || '未详'}」提示留意核心条件是否充分；从务实角度，先盘点手中可控资源与关键缺口，再决定是否推进。`);
  if (rule.avoid && rule.avoid.length) advice.push(`可参：传统取象中「${rule.avoid.join('、')}」为该类事项的不利象；现实中可理解为竞争、干扰或资源损耗因素，宜提前预案。`);
  if (sy.shi && sy.ying) advice.push(`可参：世在第${sy.shi}爻、应在第${sy.ying}爻，提示自方与他方的互动；沟通与信息核对往往比卦象本身更影响结果。`);
  if (p.gu && Array.isArray(p.gu.changing) && p.gu.changing.length) {
    advice.push(`可参：第${p.gu.changing.join('、')}爻发动、变卦为「${bian}」，提示事态可能有阶段性变化；保持弹性方案比一次性押注更稳妥。`);
  } else {
    advice.push(`可参：卦象安静、变卦为「${bian}」，提示按现有格局推进；但安静不代表无风险，仍需持续观察外部条件。`);
  }
  advice.push('边界提醒：六爻纳甲为术数文化层内容，非确定性预测；医疗、投资、婚姻、法律、工程安全等请以专业意见、法律法规与现实条件为准，本解读不构成决策依据。');
  const text = `「${name}」变「${bian}」：综合倾向为「${verdict}」。${(p.detail && p.detail.text) ? p.detail.text : '排盘细节见 cast() 返回的 detail。'} 以上为文化层结构性解读，可能有变数，请结合实际另行细断。`;
  return { text, advice, source: (p.source || [SRC.yongShen, SRC.judge].join('；')), boundary: BOUNDARY };
}

/** 具名导出 + Liuyao 对象 + default（与工程内 Qimen/Liuren 等模块风格一致） */
export const Liuyao = { cast, interpretGu, boundaryNote, loadTables };
export default Liuyao;
