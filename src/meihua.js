/**
 * meihua.js — 梅花易数起卦与体用解读（文化层纯函数模块，ESM）
 *
 * 数据源：data/meihua-tables.json（前端 fetch 后可 loadTables 注入）；
 * 本模块内嵌等价简化回退表，未注入数据时 cast() 亦可调用。
 * 典籍依据：见 docs/协纪原文/梅花易数-典籍摘录.md
 *   《梅花易数》卷一·象数易理篇（卦以八除、爻以六除、互卦起例、年月日时起例、字占），
 *   卷二·体用生克篇（占卜总诀、先天后天论、体用总诀、人事占、求财占），
 *   卷三·断总诀篇（体用互变之诀、占卦诀、占卜克应之诀、变卦式八则），
 *   luckclub.cn 在线原文（luckclub.cn/meihua/002/003、004、005）。
 *
 * 【所用口径 / 简化说明】
 * 1) 报数起卦：卦以八除（余 1..8 → 乾兑离震巽坎艮坤，余 0 作 8=坤）；
 *    动爻按两数之和以六除取余（余 0 作 6）。
 * 2) 时间起卦：年支数 + 月数 + 日数 以八除取余作上卦；再加时辰数（2 小时为一时辰，
 *    子=1…亥=12）取余作下卦；总数以六除取余作动爻。年支经 calendar.js 按节气年
 *    （立春换年）取，比公历折算更贴近原典；月日取公历，未换算农历——已在 note 标注。
 * 3) 文字起卦：字数均分（不匀则少字为上卦、多字为下卦），或按 ctx.strokes 注入的
 *    笔画数起卦；非原典的平仄声音调，属简化代理，已在 note 标注。
 * 4) 体用：动爻在上卦则上卦为用、下卦为体；在下卦则下卦为用、上卦为体
 *    （原典「动者为用，静者为体」）。体用五行生克按卷二体用总诀给倾向。
 * 5) 互卦：去初爻与上爻，中四爻分两卦（下互=2,3,4 爻，上互=3,4,5 爻）；
 *    乾坤无互时提示「互其变卦」。变卦翻转动爻所在经卦。
 * 6) 应期：按卦数/动爻数给「数日/数周/数月」宽泛范围，文化层通说，非时间点预测。
 *
 * 【边界】梅花易数为术数文化层，非确定性预测，不构成现实决策依据。
 */

import { ganzhiYearIndex, lunarFromDate, ZHI } from './calendar.js';
import { qiYingqi as qiYingqiEngine, postureYingqi as postureYingqiEngine } from './meihua-yingqi.js';

const FALLBACK_TABLES = {
  baGua: {
    乾: { element: '金', image: '天', nature: '刚健', number: 1, bits: '111' },
    兑: { element: '金', image: '泽', nature: '悦/口舌', number: 2, bits: '110' },
    离: { element: '火', image: '火', nature: '明/丽', number: 3, bits: '101' },
    震: { element: '木', image: '雷', nature: '动', number: 4, bits: '100' },
    巽: { element: '木', image: '风', nature: '入/渐', number: 5, bits: '011' },
    坎: { element: '水', image: '水', nature: '陷/险', number: 6, bits: '010' },
    艮: { element: '土', image: '山', nature: '止', number: 7, bits: '001' },
    坤: { element: '土', image: '地', nature: '顺/厚载', number: 8, bits: '000' },
  },
  gua64: [
    ['乾为天', '乾', '乾'], ['天风姤', '乾', '巽'], ['天山遁', '乾', '艮'], ['天地否', '乾', '坤'],
    ['风地观', '巽', '坤'], ['山地剥', '艮', '坤'], ['火地晋', '离', '坤'], ['火天大有', '离', '乾'],
    ['坎为水', '坎', '坎'], ['水泽节', '坎', '兑'], ['水雷屯', '坎', '震'], ['水火既济', '坎', '离'],
    ['泽火革', '兑', '离'], ['雷火丰', '震', '离'], ['地火明夷', '坤', '离'], ['地水师', '坤', '坎'],
    ['艮为山', '艮', '艮'], ['山火贲', '艮', '离'], ['山天大畜', '艮', '乾'], ['山泽损', '艮', '兑'],
    ['火泽睽', '离', '兑'], ['天泽履', '乾', '兑'], ['风泽中孚', '巽', '兑'], ['风山渐', '巽', '艮'],
    ['震为雷', '震', '震'], ['雷地豫', '震', '坤'], ['雷水解', '震', '坎'], ['雷风恒', '震', '巽'],
    ['地风升', '坤', '巽'], ['水风井', '坎', '巽'], ['泽风大过', '兑', '巽'], ['泽雷随', '兑', '震'],
    ['巽为风', '巽', '巽'], ['风天小畜', '巽', '乾'], ['风火家人', '巽', '离'], ['风雷益', '巽', '震'],
    ['天雷无妄', '乾', '震'], ['火雷噬嗑', '离', '震'], ['山雷颐', '艮', '震'], ['山风蛊', '艮', '巽'],
    ['离为火', '离', '离'], ['火山旅', '离', '艮'], ['火风鼎', '离', '巽'], ['火水未济', '离', '坎'],
    ['山水蒙', '艮', '坎'], ['风水涣', '巽', '坎'], ['天水讼', '乾', '坎'], ['天火同人', '乾', '离'],
    ['坤为地', '坤', '坤'], ['地雷复', '坤', '震'], ['地泽临', '坤', '兑'], ['地天泰', '坤', '乾'],
    ['雷天大壮', '震', '乾'], ['泽天夬', '兑', '乾'], ['水天需', '坎', '乾'], ['水地比', '坎', '坤'],
    ['兑为泽', '兑', '兑'], ['泽水困', '兑', '坎'], ['泽地萃', '兑', '坤'], ['泽山咸', '兑', '艮'],
    ['水山蹇', '坎', '艮'], ['地山谦', '坤', '艮'], ['雷山小过', '震', '艮'], ['雷泽归妹', '震', '兑'],
  ].map(([name, upper, lower]) => ({ name, upper, lower })),
  zhiToNumber: { 子: 1, 丑: 2, 寅: 3, 卯: 4, 辰: 5, 巳: 6, 午: 7, 未: 8, 申: 9, 酉: 10, 戌: 11, 亥: 12 },
  wuxing: {
    SHENG: { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' },
    KE: { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' },
  },
  tiYongRules: {
    relations: {
      体克用: { verdict: '吉', score: 1 },
      用生体: { verdict: '吉', score: 1 },
      比和: { verdict: '平', score: 0 },
      体生用: { verdict: '平偏耗', score: -0.5 },
      用克体: { verdict: '凶', score: -1 },
    },
    huBianWeight: { hu: 0.25, bian: 0.35 },
  },
  _source: 'luckclub.cn《梅花易数》在线原文，见 docs/协纪原文/梅花易数-典籍摘录.md',
};

/** 模块默认数据表（loadTables 注入）；为 null 时用内嵌 FALLBACK */
let DEFAULT_TABLES = null;

/** 注入/替换数据表（前端 fetch 后调用；返回注入的表） */
export function loadTables(tables) {
  if (!tables || typeof tables !== 'object' || Array.isArray(tables)) {
    throw new TypeError('loadTables: 需传入梅花易数数据表对象');
  }
  DEFAULT_TABLES = tables;
  return DEFAULT_TABLES;
}

function useTables(tables) {
  if (tables && typeof tables === 'object') return tables;
  if (DEFAULT_TABLES && typeof DEFAULT_TABLES === 'object') return DEFAULT_TABLES;
  return FALLBACK_TABLES;
}

/** 边界说明（所有返回统一携带） */
export function boundaryNote() {
  return [
    '【边界说明】梅花易数属术数文化层研究，非确定性预测，不构成现实决策依据。',
    '本实现为有典籍依据的实用简化版：依据《梅花易数》卷一至卷三的卦数、起卦、互卦、体用生克与应期通说；时间起卦年支按节气年（立春换年）、月日取公历，文字起卦按字数或注入笔画代理，未复原平仄声音调与农历换算等细则。',
    '应期仅给数日/数周/数月的宽泛范围，不作时间点推断；同一卦象不同流派可有不同结论。',
    '所有吉凶倾向与建议仅供文化理解与结构化思考参考，不作实战依据；不可用于医疗、投资、婚姻、法律、工程安全等现实决策。原文待考，不编页码，不宣称权威。',
  ].join('');
}
const BOUNDARY = boundaryNote();

const SOURCE = [
  'luckclub.cn《梅花易数》卷一·象数易理篇（卦以八除/爻以六除/互卦起例/年月日时起例/字占）',
  '卷二·体用生克篇（占卜总诀/体用总诀/人事占/求财占）',
  '卷三·断占总诀篇（体用互变之诀/占卦诀/占卜克应之诀）',
].join('；');

const SHENG = FALLBACK_TABLES.wuxing.SHENG;
const KE = FALLBACK_TABLES.wuxing.KE;
const TRI = FALLBACK_TABLES.baGua;
const GUA64 = FALLBACK_TABLES.gua64;
const NUM_TO_GUA = { 1: '乾', 2: '兑', 3: '离', 4: '震', 5: '巽', 6: '坎', 7: '艮', 8: '坤' };
const ZHI_TO_NUM = FALLBACK_TABLES.zhiToNumber;

/** 余数归一到 1..8 / 1..6（余 0 视作满数） */
function modBy(n, base) {
  const r = ((n % base) + base) % base;
  return r === 0 ? base : r;
}

/** 取上/下卦数对应的卦名 */
function byNumber(n) {
  return NUM_TO_GUA[modBy(n, 8)];
}

/** 由上下卦查六十四卦名（优先用注入表的 gua64） */
function guaName(upper, lower, tables) {
  const list = Array.isArray(tables.gua64) && tables.gua64.length ? tables.gua64 : GUA64;
  const row = list.find((x) => x.upper === upper && x.lower === lower);
  if (row && row.name) return row.name;
  return upper + '之' + lower;
}

/** 阳=1 阴=0，自下而上；TRI.bits 为自上而下，故 Reverse */
function triBitsBottomUp(name) {
  const bits = (TRI[name] && TRI[name].bits) || '000';
  return bits.split('').reverse().join('');
}

/** 六爻自下而上：下卦三爻 + 上卦三爻；动爻（1..6）翻转其阴阳 */
function sixYao(upper, lower, changingYao) {
  const arr = (triBitsBottomUp(lower) + triBitsBottomUp(upper)).split('').map(Number);
  const idx = Math.max(1, Math.min(6, changingYao)) - 1;
  arr[idx] = arr[idx] === 1 ? 0 : 1;
  return arr;
}

/** 由三爻（自下而上）取卦名 */
function nameFromBits(bits) {
  const key = bits.join('');
  const found = Object.keys(TRI).find((k) => triBitsBottomUp(k) === key);
  return found || '坤';
}

/** 互卦：去初爻与上爻，取中四爻（2,3,4 为下互，3,4,5 为上互） */
function huGua(upper, lower, changingYao) {
  const y = sixYao(upper, lower, changingYao);
  const lowerBits = [y[1], y[2], y[3]];
  const upperBits = [y[2], y[3], y[4]];
  const huLower = nameFromBits(lowerBits);
  const huUpper = nameFromBits(upperBits);
  const special = huUpper === '乾' && huLower === '乾' ? '（乾坤无互，古法互其变卦；此处按简化中四爻法列出）' : '';
  return {
    name: guaName(huUpper, huLower, useTables(null)),
    upper: huUpper,
    lower: huLower,
    note: special,
    bits: y.slice(1, 5).join(''),
  };
}

/** 变卦：翻转动爻所在经卦 */
function bianGua(upper, lower, changingYao, tables) {
  const y = sixYao(upper, lower, changingYao);
  const newLower = nameFromBits(y.slice(0, 3));
  const newUpper = nameFromBits(y.slice(3, 6));
  return { name: guaName(newUpper, newLower, tables), upper: newUpper, lower: newLower };
}

/** 五行关系：从 from 到 to 的作用 */
function relationOf(from, to) {
  if (!from || !to) return '无关';
  if (from === to) return '比和';
  if (SHENG[from] === to) return '生';
  if (KE[from] === to) return '克';
  if (SHENG[to] === from) return '被生';
  if (KE[to] === from) return '被克';
  return '无关';
}

/** 体用关系 → 卷二体用总诀的断语（relation 仅取 生|克|比和） */
function tiYongVerdict(tiEl, yongEl, tables) {
  const relRaw = relationOf(yongEl, tiEl); // 用对体的作用
  let key;
  let relation;
  if (relRaw === '生') { key = '用生体'; relation = '生'; }
  else if (relRaw === '克') { key = '用克体'; relation = '克'; }
  else if (relRaw === '比和') { key = '比和'; relation = '比和'; }
  else {
    const tiToYong = relationOf(tiEl, yongEl);
    if (tiToYong === '生') { key = '体生用'; relation = '生'; }
    else if (tiToYong === '克') { key = '体克用'; relation = '克'; }
    else { key = '比和'; relation = '比和'; }
  }
  const rules = tables.tiYongRules && tables.tiYongRules.relations;
  const rule = (rules && rules[key]) || { verdict: '平', score: 0, note: '体用生克关系不明确，按平势处理（文化层简化）。' };
  return {
    relation, // 契约字段：生|克|比和（以用对体为主，兼顾体对用）
    key,
    verdict: rule.verdict,
    score: typeof rule.score === 'number' ? rule.score : 0,
    note: rule.note || '',
  };
}

/** 应期：按卦数/动爻数取宽泛范围（文化层通说） */
function yingqiOf(upperNum, lowerNum, changingYao, tables) {
  const total = upperNum + lowerNum + changingYao;
  const cfg = (tables.tiYongRules && tables.tiYongRules.yingqi) || {};
  const rows = Array.isArray(cfg.byNumber) ? cfg.byNumber : [];
  const row = rows.find((x) => total <= x.max) || null;
  const range = row ? row.range : (cfg.beyond || '约 2–3 月或更久');
  return {
    total,
    range,
    note: (cfg.note || '仅为文化层宽泛范围，非时间点预测；实际迟速受事项性质与现实条件影响。')
      + `（取卦数 ${upperNum}+${lowerNum} 与动爻 ${changingYao}，总数 ${total}）`,
  };
}

/** 解析日期 YYYY-MM-DD；无效回退系统当日 */
function parseDate(dateStr) {
  if (typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-').map(Number);
    if (y >= 1900 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) return { y, m, d };
  }
  const now = new Date();
  return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
}

/** 起卦核心：返回 {upperNum, lowerNum, changingYao, method, numbers, note} */
function castCore(c, tables, yearNum) {
  const method = String(c.method || 'random');
  const notes = [];
  let upperNum;
  let lowerNum;
  let changingYao;

  if (method === 'number') {
    const a = Number(c.a);
    const b = Number(c.b !== undefined ? c.b : (Array.isArray(c.numbers) ? c.numbers[1] : undefined));
    const n1 = Number.isFinite(a) && a !== 0 ? Math.abs(Math.trunc(a)) : 1;
    const n2 = Number.isFinite(b) && b !== 0 ? Math.abs(Math.trunc(b)) : 8;
    upperNum = modBy(n1, 8);
    lowerNum = modBy(n2, 8);
    changingYao = modBy(n1 + n2, 6);
    notes.push(`报数起卦：上数 ${n1} 取八余 ${upperNum}，下数 ${n2} 取八余 ${lowerNum}，两数和 ${n1 + n2} 取六余 ${changingYao}。`);
    if (!Number.isFinite(a) || !Number.isFinite(b)) notes.push('未给有效双数，已用缺省 1/8 起卦；请检查输入。');
  } else if (method === 'time') {
    const { y, m: gm, d: gd } = parseDate(c.date);
    // 原典年月日时起例用农历月日（《梅花易数》卷一）；工程历法引擎可严格换算
    let m = gm, d = gd, lunarInfo = null;
    try {
      if (typeof lunarFromDate === 'function') {
        lunarInfo = lunarFromDate(y, gm, gd);
        if (lunarInfo && Number.isInteger(lunarInfo.month) && Number.isInteger(lunarInfo.day)) {
          m = lunarInfo.month; d = lunarInfo.day; // 闰月按该月序取数，原文未另立闰月法
        }
      }
    } catch (e) { /* 历法异常时回落公历并标注 */ }
    let hourNum = 1;
    if (c.time !== undefined && c.time !== null && c.time !== '') {
      const t = Number(c.time);
      if (Number.isFinite(t)) hourNum = modBy(Math.floor(t) + 1, 12);
    } else {
      hourNum = modBy(new Date().getHours() + 1, 12);
    }
    const upperSum = yearNum + m + d;
    const total = upperSum + hourNum;
    upperNum = modBy(upperSum, 8);
    lowerNum = modBy(total, 8);
    changingYao = modBy(total, 6);
    notes.push(`时间起卦：年支数 ${yearNum}、月 ${m}、日 ${d} 之和 ${upperSum} 取八余 ${upperNum} 为上卦；加时数 ${hourNum} 总 ${total} 取八余 ${lowerNum} 为下卦、取六余 ${changingYao} 为动爻。`);
    notes.push(lunarInfo
      ? `年支数取节气年地支（立春换年），月日按农历：农历${m}月${d}日${lunarInfo.isLeap ? '（闰月，按该月序取数）' : ''}，合原典「年月日时起例」。`
      : '历法换算不可用，月日暂按公历；非严格复原原典历法。');
  } else if (method === 'text') {
    const text = String(c.text || '').trim();
    const chars = Array.from(text);
    let n1;
    let n2;
    if (Array.isArray(c.strokes) && c.strokes.length >= 2) {
      const s1 = c.strokes.slice(0, Math.ceil(c.strokes.length / 2)).reduce((a2, b2) => a2 + (Number(b2) || 0), 0);
      const s2 = c.strokes.slice(Math.ceil(c.strokes.length / 2)).reduce((a2, b2) => a2 + (Number(b2) || 0), 0);
      n1 = s1; n2 = s2;
      notes.push('文字起卦：按注入的 strokes 笔画数分上下（前一半为上卦、后一半为下卦）。');
    } else if (chars.length >= 2) {
      const half = Math.ceil(chars.length / 2);
      n1 = half;
      n2 = chars.length - half;
      notes.push('文字起卦：按字数均分，不匀时少字为上卦、多字为下卦（天轻清、地重浊）；未用原典的平仄声音调，属简化代理。');
    } else {
      n1 = 1; n2 = 8;
      notes.push('文字不足二字，已用缺省 1/8 起卦；请检查输入。');
    }
    upperNum = modBy(n1, 8);
    lowerNum = modBy(n2, 8);
    changingYao = modBy(n1 + n2, 6);
  } else {
    const a = Math.floor(Math.random() * 8) + 1;
    const b = Math.floor(Math.random() * 8) + 1;
    upperNum = a;
    lowerNum = b;
    changingYao = modBy(a + b, 6);
    notes.push('随机起卦：以本机伪随机数取两卦数与动爻；非传统蓍草/铜钱摇卦的随机性来源。');
  }

  return {
    method,
    upperNum,
    lowerNum,
    changingYao,
    numbers: { upper: upperNum, lower: lowerNum, total: upperNum + lowerNum + changingYao },
    note: notes.join(' '),
  };
}

/** 综合吉凶倾向：体用主判 + 互/变加权（文化层） */
function overallVerdict(base, hu, bian, tiEl, tables) {
  const w = (tables.tiYongRules && tables.tiYongRules.huBianWeight) || { hu: 0.25, bian: 0.35 };
  const relScore = (g) => {
    if (!g || !g.upper || !g.lower) return 0;
    const el = (TRI[g.upper] && TRI[g.upper].element) || '';
    const r = relationOf(el, tiEl); // 他卦对体的作用
    if (r === '生' || r === '比和') return 1;
    if (r === '克') return -1;
    if (r === '被生') return -0.5;
    if (r === '被克') return 0.5;
    return 0;
  };
  let total = base.score + relScore(hu) * Number(w.hu || 0.25) + relScore(bian) * Number(w.bian || 0.35);
  total = Math.max(-2, Math.min(2, total));
  if (total >= 0.75) return '吉';
  if (total <= -0.75) return '凶';
  return '平';
}

/** 白话解读：卦象 + 体用 + 互变 + 应期串成一段（无确定性措辞） */
function buildText(ctx, info) {
  const q = String(ctx.question || '').trim();
  const methodName = { number: '报数', time: '时间', text: '文字', random: '随机' }[info.method] || info.method;
  const { gu, tiYong, hu, bian, verdict, yingqi, huRelation, bianRelation } = info;
  const ti = info.tiSide === '上' ? gu.upper : gu.lower;
  const yong = info.tiSide === '上' ? gu.lower : gu.upper;
  const parts = [];
  parts.push(`本次按${methodName}起卦得到${gu.name}（${gu.upper}上${gu.lower}下），动爻在第 ${info.changingYao} 爻，变卦为「${bian.name}」，中间互卦为「${hu.name}」。`);
  parts.push(`体用上以${info.tiSide}卦「${ti}」（五行${tiYong.tiElement}）为体、${info.yongSide}卦「${yong}」（五行${tiYong.yongElement}）为用；二者关系取「${info.tiYongKey}」，对应五行关系「${tiYong.relation}」。`);
  parts.push(`互卦「${hu.name}」提示事态中间阶段的取象，变卦「${bian.name}」提示结尾阶段的取象；本简化版仅按它们与体的生克做加权参照${huRelation ? `（互与体：${huRelation}）` : ''}${bianRelation ? `（变与体：${bianRelation}）` : ''}。`);
  parts.push(`综合以上符号关系，倾向判为「${verdict}」；${q ? `就所问「${q}」而言，` : ''}应期参考为${yingqi.range}，属文化层宽泛说法，不作时间点推断。`);
  parts.push('此为术数文化层的结构性解读，可能有变数，宜结合现实条件与专业意见另行细断，并非确定性结论。');
  return parts.join('');
}

/** 分阶段解读（文化层象意，非时间点预测） */
function buildTimeline(info) {
  const { gu, tiYong, hu, bian, verdict, yingqi, changingYao } = info;
  const ti = info.tiSide === '上' ? gu.upper : gu.lower;
  const yong = info.tiSide === '上' ? gu.lower : gu.upper;
  return {
    start: `起卦当下：本卦「${gu.name}」，体「${ti}」（${tiYong.tiElement}）、用「${yong}」（${tiYong.yongElement}）呈「${tiYong.key}」关系；先看清所问之事的核心诉求与可掌控条件。`,
    develop: `中间阶段：互卦「${hu.name}」作为事态过渡的取象，提示推进过程中留意关系变化与外力生克；动爻在第 ${changingYao} 爻，表示事态存在变数。`,
    turn: `转折参照：变卦「${bian.name}」作为结尾取象，提示可能的发展方向；原典以「用为即应、互为中间、变为终应」，本简化版未展开逐爻细节。`,
    result: `结果倾向「${verdict}」：仅代表文化层符号推演的倾向性，非确定结局；应期参考${yingqi.range}，现实结果取决于具体条件与人的作为，请以务实判断与专业意见为准。`,
  };
}

/**
 * cast(ctx) → 完整梅花易数对象
 * ctx = { method:'number'|'time'|'text'|'random', a, b, numbers, date:'YYYY-MM-DD', time:12, text, question, strokes?, tables? }
 */
export function cast(ctx = {}) {
  const c = ctx && typeof ctx === 'object' ? ctx : {};
  const tables = useTables(c.tables);

  // 原典年支按立春换年，本简化版调用 calendar.js 的节气年干支（比公历折算更贴近原典）
  let yearNum = 1;
  if (/^\d{4}-\d{2}-\d{2}$/.test(c.date || '')) {
    try {
      const [yy, mm, dd] = c.date.split('-').map(Number);
      const yi = ganzhiYearIndex(yy, mm, dd);
      const zhi = ZHI[yi.zi] || '';
      if (ZHI_TO_NUM[zhi]) yearNum = ZHI_TO_NUM[zhi];
    } catch (e) { /* 回退：年支取 1（子） */ }
  }

  const core = castCore(c, tables, yearNum);

  const upperName = byNumber(core.upperNum);
  const lowerName = byNumber(core.lowerNum);
  const gu = { name: guaName(upperName, lowerName, tables), upper: upperName, lower: lowerName };

  // 体用：动爻在上卦（第 4-6 爻）则上为用、下为体；否则下为用、上为体
  const tiSide = core.changingYao > 3 ? '下' : '上';
  const yongSide = core.changingYao > 3 ? '上' : '下';
  const tiName = tiSide === '上' ? upperName : lowerName;
  const yongName = yongSide === '上' ? upperName : lowerName;
  const tiEl = TRI[tiName].element;
  const yongEl = TRI[yongName].element;
  const tiYongRaw = tiYongVerdict(tiEl, yongEl, tables);
  const hu = huGua(upperName, lowerName, core.changingYao);
  const bian = bianGua(upperName, lowerName, core.changingYao, tables);
  const huEl = TRI[hu.upper].element;
  const bianEl = TRI[bian.upper].element;
  const relationText = (el) => {
    const r = relationOf(el, tiEl);
    return r === '生' ? '生体' : r === '克' ? '克体' : r === '比和' ? '比和' : r === '被生' ? '体生之（泄气）' : r === '被克' ? '体克之' : '关系不显';
  };
  const huRelation = relationText(huEl);
  const bianRelation = relationText(bianEl);
  const verdict = overallVerdict(tiYongRaw, { ...hu, element: huEl }, { ...bian, element: bianEl }, tiEl, tables);
  const yingqi = yingqiOf(core.upperNum, core.lowerNum, core.changingYao, tables);
  // 卦气应期 + 行坐动静应期（《梅花易数》卷二/卷三原文）
  let yingqiDetail = null;
  try {
    const qi = qiYingqiEngine(tiEl, { yong: yongName, hu: hu.upper, bian: bian.upper });
    const post = postureYingqiEngine(core.upperNum + core.lowerNum + core.changingYao, c.posture);
    yingqiDetail = { qi, posture: post };
  } catch (e) { /* 应期细化失败不影响主结果 */ }

  const tiYong = {
    ti: tiName,
    tiElement: tiEl,
    yong: yongName,
    yongElement: yongEl,
    relation: tiYongRaw.relation,
    verdict: tiYongRaw.verdict,
  };

  const info = {
    method: core.method,
    changingYao: core.changingYao,
    gu, tiYong, hu, bian, verdict, yingqi,
    tiSide, yongSide, tiYongKey: tiYongRaw.key, huRelation, bianRelation,
  };
  const text = buildText(c, info);
  const timeline = buildTimeline(info);

  const note = core.note + ' 互卦/变卦按简化中四爻法与动爻翻转取，权重为简化设定；应期仅为宽泛范围。';

  return {
    method: core.method,
    numbers: core.numbers,
    gu,
    changingYao: core.changingYao,
    tiYong,
    hu: { name: hu.name },
    bian: { name: bian.name },
    verdict,
    yingqi: yingqi.range,
    yingqiDetail,
    text,
    timeline,
    source: SOURCE,
    boundary: BOUNDARY,
    note,
  };
}

/** 具名导出 + Meihua 对象 + default（与工程内 Liuyao/Qimen 等模块风格一致） */
export const Meihua = { cast, boundaryNote, loadTables };
export default Meihua;
