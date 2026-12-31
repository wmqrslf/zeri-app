/**
 * qimen-methods.js — 奇门「三法起局并列」对照（文化层纯函数模块，ESM）
 *
 * 只新增本文件，不改 qimen.js / 其它任何现有文件。
 * 复用 data/qimen-tables.json（juRules：24 节气×上中下三元局数）与
 * src/qimen.js 的 Qimen.paiPan / Qimen.fuTouOfDay / Qimen.juNumber。
 *
 * 【三法起局口径（并列对照，均为简化近似，流派有异）】
 *  1. 拆补法：直接复用 Qimen.fuTouOfDay 的符头逻辑（最近甲己符头日定三元），
 *     再由 Qimen.paiPan 不传显式 ju/yuan 得到盘（其自身即拆补法符头起局）。
 *  2. 置闰法：超神/接气/置闰的完整规则涉及符头与节气交接的闰奇推步，各家细则有异；
 *     本模块简化为「符头在节气前 9 天以上用上元、在节气后用下元、否则中元」近似。
 *  3. 茅山法：以节气交接时刻定三元的完整推步各家有异；
 *     本模块简化为「日干支序号 % 3 取上/中/下」近似。
 *
 * 三法都产出合法的 dun/ju/yuan 并调用 Qimen.paiPan 得到盘；
 * 调用 paiPan 时传显式 ju/yuan（避免 paiPan 以拆补法符头逻辑覆盖本法的 ju/yuan）。
 *
 * 【边界】三法起局为不同流派口径，本 APP 提供简化对照，符头/闰奇细则各家有异，
 * 原文待考，不作实战依据。详情见 boundaryNote() 与 qimen.js 的 boundaryNote()。
 */

import { Qimen } from './qimen.js';
import { dayGanzhiIndex, GAN, ZHI } from './calendar.js';
import { jieOfDate as jieOfDateEngine } from './qimen-jieqi.js';
import { dateFromJDWithTZ } from './astro.js';
import { zhiRunOf as zhiRunOfEngine } from './qimen-zhirun.js';

/** 本模块持有的数据表（loadTables 注入），显式 tables 参数优先 */
let DEFAULT_TABLES = null;

/** 具名导出：注入/替换数据表（返回所注入的表，便于链式调用） */
export function loadTables(tables) {
  if (!tables || typeof tables !== 'object' || Array.isArray(tables)) {
    throw new TypeError('loadTables: 需传入奇门遁甲数据表对象');
  }
  DEFAULT_TABLES = tables;
  // 同步注入 Qimen，使其 paiPan/juNumber 使用同一份表（不改 qimen.js 源码）
  Qimen.loadTables(tables);
  return DEFAULT_TABLES;
}

/** 取本次调用的数据表：显式 tables > 本模块已注入表 > Qimen 已注入表 > 抛错 */
function useTables(tables) {
  const t = tables || DEFAULT_TABLES;
  if (!t || typeof t !== 'object') {
    throw new Error('尚未注入数据表，请先调用 loadTables(tables) 或向函数显式传入 tables');
  }
  return t;
}

const METHOD_NAMES = ['拆补法', '置闰法', '茅山法'];
const YUANS = ['上', '中', '下'];

/** 节气名归一化（与 qimen.js 的 normTerm 同口径的粗容错） */
function normTerm(name) {
  if (typeof name !== 'string') return '';
  return name.trim().replace(/^(奇门遁甲|节气)[:：\s]*/, '').trim();
}

/** 校验 ctx 必填字段，返回规范化后的 {year,month,day,hour,termName} */
function normalizeCtx(ctx) {
  if (!ctx || typeof ctx !== 'object') throw new TypeError('需传入 ctx={year,month,day,hour,termName}');
  const { year, month, day, hour, termName } = ctx;
  if (![year, month, day].every((v) => Number.isInteger(v))) {
    throw new TypeError('ctx 的 year/month/day 需为整数');
  }
  const term = normTerm(termName);
  if (!term) throw new TypeError('ctx 的 termName 不能为空');
  return { year, month, day, hour, termName: term };
}

/** 合法化局数：不是 1-9 则抛错（保证三法均产出合法 ju） */
function validJu(ju, method, term, yuan) {
  const n = Number(ju);
  if (!Number.isInteger(n) || n < 1 || n > 9) {
    throw new Error(`${method}: 节气「${term}」${yuan}元局数非法（${ju}），应为 1-9`);
  }
  return n;
}

/** 由节气+三元从 juRules 取局数与阴阳遁（不依赖 paiPan 的符头覆盖逻辑） */
function ruleFor(term, yuan, tables) {
  const rule = tables.juRules && tables.juRules[term];
  if (!rule || !rule.ju || !rule.ju[yuan]) {
    throw new Error(`节气「${term}」${yuan}元无局数规则`);
  }
  const dun = rule.dun === '阴遁' ? '阴遁' : '阳遁';
  return { dun, ju: validJu(rule.ju[yuan], '起局', term, yuan) };
}

/** 公历日 → 甲子纪日干支序 0-59（甲子=0，与 qimen.js fuTouOfDay.dayNumber 同口径） */
function dayNumber(y, m, d) {
  const g = dayGanzhiIndex(y, m, d);
  for (let n = 0; n < 60; n += 1) {
    if (n % 10 === g.gi && n % 12 === g.zi) return n;
  }
  return 0; // 理论上不可达
}

/** 取甲的旬首日干支序（该日干支序往前推到最近的甲），用于置闰法符头定位 */
function jiaXunShou(dayNum) {
  return dayNum - (dayNum % 10);
}

/** 符头干支名（按甲子纪日序 0-59 还原，序 0=甲子） */
function futouGanzhiAndDate(dayNum) {
  const n = ((dayNum % 60) + 60) % 60;
  return { ganzhi: GAN[n % 10] + ZHI[n % 12], dayNumber: n };
}

/**
 * 拆补法：复用 Qimen.fuTouOfDay 的符头逻辑（最近甲己符头日定三元）。
 * 不传显式 ju/yuan 给 paiPan——paiPan 自身即以拆补法符头起局。
 * 之后从盘上取回 dun/ju/yuan，确保与 pan 一致。
 */
function methodChaibu(c, tables) {
  const futou = Qimen.fuTouOfDay(c.year, c.month, c.day);
  const pan = Qimen.paiPan({
    year: c.year, month: c.month, day: c.day, hour: c.hour, termName: c.termName,
  }, tables);
  return {
    method: '拆补法',
    dun: pan.dun,
    ju: validJu(pan.ju, '拆补法', c.termName, futou.yuan),
    yuan: futou.yuan,
    futou: {
      ganzhi: futou.ganzhi,
      dayNumber: futou.dayNumber,
      yuan: futou.yuan,
      note: futou.note,
    },
    pan,
    note: `拆补法：以真实日干支回推最近甲己符头日 ${futou.ganzhi}（${futou.yuan}元），节气「${c.termName}」${pan.dun}${pan.ju}局。复用 Qimen.fuTouOfDay/paiPan 的符头精确起局；符头微调细则（拆/补在节气交接前后）各家有异。`,
    source: 'qimen.js 拆补法符头精确起局（复用 fuTouOfDay / paiPan）；奇门通说，原文待考',
  };
}

/**
 * 置闰法（简化近似）：超神/接气/置闰的完整推步各家细则有异，此处简化为
 *   - 符头在节气前 9 天以上 → 上元（超神）
 *   - 符头在节气后 → 下元（接气/置闰后）
 *   - 否则 → 中元
 * 符头取最近甲（旬首）日；日期差按甲子纪日序之差计，节气交接日按 ctx 给定日期近似。
 */
function methodZhiriun(c, tables) {
  const dayNum = dayNumber(c.year, c.month, c.day);
  const fuNum = jiaXunShou(dayNum);
  const fu = futouGanzhiAndDate(fuNum);
  // 精确节气交接（天文推算）：给出该「节」的精确 JD 与北京时，供超接判定核对
  let jieInfo = null;
  try { jieInfo = jieOfDateEngine(c.year, c.month, c.day); } catch (e) { /* 天文推算失败不影响起局 */ }
  // 简化口径：以 ctx 给定日期近似为节气交接日；diff=当日-符头日（天）
  // 正数=符头在节气前（超神），负数=符头在节气后（接气/置闰）
  const diff = dayNum - fuNum;
  let yuan;
  let phase;
  let zhirun = null;
  if (jieInfo && jieInfo.known) {
    // 精确化：由节气交接精确 JD 取交接日干支，据《奇门遁甲统宗》zhiRunOf 判正授/超神/接气/置闰
    try {
      const loc = dateFromJDWithTZ(jieInfo.jdUT, 8);
      const jg = dayGanzhiIndex(loc.y, loc.m, loc.d);
      zhirun = zhiRunOfEngine({
        jieQi: jieInfo.term,
        jieDay: { gan: GAN[jg.gi], zhi: ZHI[jg.zi] },
        fuDay: { gan: fu.ganzhi.charAt(0), zhi: fu.ganzhi.charAt(1) }
      });
    } catch (e) { /* 典籍推算失败则回落近似 */ }
  }
  if (zhirun && zhirun.known) {
    const s = zhirun.state;
    if (s === '正授' || s.startsWith('超神')) { yuan = '上'; phase = `${s}（符头先到节气，用未来节气上局）`; }
    else if (s === '置闰') { yuan = '上'; phase = `置闰（超${zhirun.superDays}日，闰奇接气）`; }
    else { yuan = '下'; phase = `${s}（符头在节气后，用本节气下局）`; }
  } else {
    if (diff > 9) { yuan = '上'; phase = '超神（符头在节气前9天以上，近似）'; }
    else if (diff < 0) { yuan = '下'; phase = '接气/置闰（符头在节气后，近似）'; }
    else { yuan = '中'; phase = '符头近节气（9天内，近似）'; }
  }
  const rule = ruleFor(c.termName, yuan, tables);
  const pan = Qimen.paiPan({
    year: c.year, month: c.month, day: c.day, hour: c.hour,
    termName: c.termName, yuan, ju: rule.ju,
  }, tables);
  return {
    method: '置闰法',
    dun: rule.dun,
    ju: rule.ju,
    yuan,
    futou: {
      ganzhi: fu.ganzhi,
      dayNumber: fu.dayNumber,
      yuan,
      note: `甲旬首符头 ${fu.ganzhi}；${zhirun && zhirun.known ? zhirun.note : '距节气约 ' + diff + ' 天（近似）'}`,
    },
    pan,
    zhirun: zhirun && zhirun.known ? {
      known: true, state: zhirun.state, superDays: zhirun.superDays, jieQi: zhirun.jieQi,
      note: zhirun.note, source: zhirun.source, juGeNote: zhirun.juGeNote
    } : null,
    jieQi: jieInfo && jieInfo.known ? {
      known: true, term: jieInfo.term, jdUT: jieInfo.jdUT, localDate: jieInfo.localDate,
      daysSince: jieInfo.daysSince, daysToNext: jieInfo.daysToNext, nextTerm: jieInfo.nextTerm,
      note: jieInfo.note
    } : null,
    note: `置闰法：${phase}，取${yuan}元；节气「${c.termName}」${rule.dun}${rule.ju}局（${zhirun && zhirun.known ? '节气交接JD天文精确+统宗超接规则' : '天文/典籍不可用，近似fallback'}）。流派有异，不作实战依据。`,
    source: '置闰法据《奇门遁甲统宗》卷一超接置闰规则（符头先到为超、节气先到为接、九日以上芒种大雪后置闰、三候接气，详见 qimen-zhirun.js）；节气交接时刻由 astro.solarTermsUT 天文精确推算；不可用时有近似fallback，不作实战依据',
  };
}

/**
 * 茅山法（简化近似）：以节气交接时刻定三元的完整推步各家有异，此处简化为
 *   yuan = ['上','中','下'][日干支序号 % 3]
 * （「日干支序号」取甲子纪日序 0-59，与 qimen.js dayNumber 同口径。）
 */
function methodMaoshan(c, tables) {
  const dayNum = dayNumber(c.year, c.month, c.day);
  // 茅山法（据用户提供的《茅山法起局的核心是.docx》）：交节即用该节上元，
  // 连续 60 个时辰（5 日）换中元，再 60 个时辰换下元；下元用尽仍沿用至新节，
  // 下元未用尽而新节至则立即换新节上元。不以甲己符头定元，不置闰。
  let idx = ((dayNum % 3) + 3) % 3; // 天文失败兜底
  let jieInfo = null;
  let elapsedShichen = null;
  try {
    jieInfo = jieOfDateEngine(c.year, c.month, c.day);
    if (jieInfo && jieInfo.known && Number.isFinite(jieInfo.daysSince)) {
      elapsedShichen = Math.floor(Math.max(0, jieInfo.daysSince) * 12 + 1e-6); // 每日12时辰
      idx = Math.min(2, Math.floor(elapsedShichen / 60)); // 0-59上、60-119中、≥120下
    }
  } catch (e) { /* 天文推算失败时保留兜底 */ }
  const yuan = YUANS[idx];
  const rule = ruleFor(c.termName, yuan, tables);
  const pan = Qimen.paiPan({
    year: c.year, month: c.month, day: c.day, hour: c.hour,
    termName: c.termName, yuan, ju: rule.ju,
  }, tables);
  return {
    method: '茅山法',
    dun: rule.dun,
    ju: rule.ju,
    yuan,
    futou: {
      ganzhi: '不以符头定元',
      dayNumber: dayNum,
      yuan,
      note: elapsedShichen != null
        ? `交节后第 ${elapsedShichen} 个时辰 → ${yuan}元（每 60 时辰换元，不以甲己符头定元、不置闰）`
        : `天文交接时刻不可用，按 %3 兜底 → ${yuan}元`,
    },
    shichenSinceJie: elapsedShichen,
    pan,
    jieQi: jieInfo && jieInfo.known ? {
      known: true, term: jieInfo.term, jdUT: jieInfo.jdUT, localDate: jieInfo.localDate,
      daysSince: jieInfo.daysSince, nextTerm: jieInfo.nextTerm, note: jieInfo.note
    } : null,
    note: `茅山法：本节「${jieInfo && jieInfo.known ? jieInfo.term : c.termName}」交节后第 ${elapsedShichen != null ? elapsedShichen : '—'} 个时辰（每 60 时辰换元，下元用尽仍沿用至新节、遇新节即换上元）→ ${yuan}元；「${c.termName}」${rule.dun}${rule.ju}局。`,
    source: '用户提供的《茅山法起局的核心是.docx》：交节起上元、六十时辰换中元、再六十换下元，不以甲己符头定元也不置闰；局数表与《奇门统宗》起例歌一致，交节时刻由 astro.solarTermsUT 天文推算',
  };
}

const IMPL = {
  拆补法: methodChaibu,
  置闰法: methodZhiriun,
  茅山法: methodMaoshan,
};

/**
 * 单法起局。
 * @param {'拆补法'|'置闰法'|'茅山法'} methodName
 * @param {{year:number,month:number,day:number,hour:number,termName:string}} ctx
 * @param {object} tables 可选数据表
 * @returns {{method:string,dun:string,ju:number,yuan:string,futou:object,pan:object,note:string,source:string}}
 */
export function methodOf(methodName, ctx, tables) {
  const t = useTables(tables);
  const c = normalizeCtx(ctx);
  const name = typeof methodName === 'string' ? methodName.trim() : '';
  const fn = IMPL[name];
  if (!fn) throw new Error(`methodOf: 未知起局法「${methodName}」，可用：${METHOD_NAMES.join('、')}`);
  return fn(c, t);
}

/**
 * 三法并列对照：局数/阴阳遁是否一致；不一致时标注「起局法差异，各法并列」。
 * @returns {{methods:Array,agreements:{sameJu:boolean,sameDun:boolean},note:string}}
 */
export function compareMethods(ctx, tables) {
  const t = useTables(tables);
  const methods = METHOD_NAMES.map((name) => methodOf(name, ctx, t));
  const [first] = methods;
  const sameJu = methods.every((m) => m.ju === first.ju);
  const sameDun = methods.every((m) => m.dun === first.dun);
  const diff = !sameJu || !sameDun;
  return {
    methods,
    agreements: { sameJu, sameDun },
    note: [
      diff ? '起局法差异，各法并列：三法局数或阴阳遁不一致，按各自流派口径并列展示。'
        : '三法局数与阴阳遁一致（本次日期恰在简化口径下趋同）。',
      '三法起局为不同流派口径，本 APP 提供简化对照，符头/闰奇细则各家有异，原文待考，不作实战依据。',
    ].join(''),
  };
}

/**
 * 边界说明：明确三法为不同流派口径，简化对照，不作实战依据。
 */
export function boundaryNote() {
  return [
    '【三法起局并列·边界说明】三法起局为不同流派口径，本 APP 提供简化对照，符头/闰奇细则各家有异，原文待考，不作实战依据。',
    '拆补法复用 qimen.js 的符头精确起局（最近甲己符头日定三元）；置闰法以「符头在节气前9天以上用上元、在节气后用下元、否则中元」近似超神/接气/置闰；茅山法以日干支序号%3取上/中/下近似节气交接定三元。',
    '三法均按节气与三元查 juRules 定局数（1-9），以显式 ju/yuan 调 Qimen.paiPan 得盘（避免拆补法符头逻辑覆盖）；置闰法与茅山法为简化近似，不代表各流派权威推步。',
    '奇门排盘大门/九星/八神/格局为文化层展示，仅作文化演示，不作实战依据；不编页码，不宣称权威。',
  ].join('');
}

/** QimenMethods 对象（便于整体引用） */
export const QimenMethods = {
  loadTables,
  methodOf,
  compareMethods,
  boundaryNote,
};

export default QimenMethods;
