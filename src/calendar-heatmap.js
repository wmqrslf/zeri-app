/**
 * calendar-heatmap.js — 月历热力图引擎（民俗文化层，非确定性评分）
 *
 * 只新增本文件，不改动任何现有文件。生成整月日历网格（每天吉凶着色数据）
 * + 当天详情，作为可视化载体；可与候选吉日筛选联动。
 *
 * 【边界】本模块评分为多源证据的简化加权和，非确定性预测，不构成现实决策依据。
 *   事项宜忌证据：yiji.js（建除/宿曜/黄黑道逐项宜忌表，数据由调用方注入）；
 *   神煞吉凶：shensha.js（按流芳阁点校本 2026-12 校订口径）；
 *   建除吉凶：除危定执成开吉、建破平收满闭凶（点校本口径）；
 *   黄黑道：黄道吉、黑道凶（十二神起例已按《协纪》卷七校订）；
 *   一般禁忌：general-taboo.js（反支/上朔/气往亡/长短星/九丑）。
 *
 * 可只读 import：calendar.js / yiji.js / shensha.js / general-taboo.js。
 * 不依赖 date-screener.js（可能由另一 agent 同时新建）——自实现简化单日评分。
 * 所有外部调用均 try/catch + ctx.deps 注入 + 兜底，保证不抛错。
 */

import * as CalendarMod from './calendar.js';
import * as YijiMod from './yiji.js';
import * as ShenshaMod from './shensha.js';
import * as GeneralTabooMod from './general-taboo.js';

/** 统一边界声明（所有返回都必须带） */
export const BOUNDARY = '月历热力图为民俗文化层简化评分，各流派口径有异，非确定性预测，不构成现实决策依据';
export function boundaryNote() { return BOUNDARY; }

const LEGEND = [
  { level: 'good', label: '吉' },
  { level: 'ok', label: '可用' },
  { level: 'neutral', label: '平' },
  { level: 'bad', label: '忌' },
  { level: 'empty', label: '空（上月/下月占位）' }
];

const MONTH_CN = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];

/* ============================ 通用小工具 ============================ */
const asObject = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const asArray = (v) => (Array.isArray(v) ? v : []);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** 注入依赖优先，回退到 import 模块；调用一律 try/catch */
function dep(ctx, name) { return asObject(ctx && ctx.deps)[name] || null; }
function tryCall(mod, name, ...args) {
  if (!mod) return null;
  try {
    const fn = typeof mod === 'function' ? mod : mod[name];
    if (typeof fn !== 'function') return null;
    return fn(...args) ?? null;
  } catch (_) { return null; }
}
/** 模块函数：注入对象（函数或含同名方法）优先，再 import 模块 */
function call(fnName, ctx, ...args) {
  const injected = dep(ctx, fnName);
  if (injected) {
    const r = tryCall(injected, fnName, ...args);
    if (r != null) return r;
  }
  return tryCall(MODULE_OF[fnName], fnName, ...args);
}
const MODULE_OF = {
  dayInfo: CalendarMod, fromSolar: CalendarMod,
  allEvidence: YijiMod, yijiEvidence: YijiMod,
  calculateShensha: ShenshaMod,
  tabooEvaluate: GeneralTabooMod
};

/** 统一吉凶归一化 */
function toVerdict(v) {
  const s = String(v == null ? '' : v);
  if (/大吉|^吉|吉|宜/.test(s)) return '吉';
  if (/大凶|凶|忌|不可用/.test(s)) return '凶';
  return '中性';
}
function levelOf(score) {
  if (score >= 75) return { verdict: '吉', level: 'good' };
  if (score >= 60) return { verdict: '可用', level: 'ok' };
  if (score >= 45) return { verdict: '平', level: 'neutral' };
  return { verdict: '忌', level: 'bad' };
}

/** 取日期：支持 fromSolar(y,m,d) 或 dayInfo(y,m,d) 两种口径 */
function getDayInfo(ctx, y, m, d) {
  // 显式注入的完整 dayInfo 生成器优先（date-screener 等可注入）
  const injected = dep(ctx, 'dayInfoForDate') || dep(ctx, 'getDayInfo');
  if (injected) {
    const a = tryCall(injected, 'dayInfoForDate', y, m, d) || tryCall(injected, 'getDayInfo', y, m, d);
    if (a) return a;
  }
  // 题设接口：fromSolar(y,m,d) → info
  const fromSolar = dep(ctx, 'fromSolar');
  let info = fromSolar ? tryCall(fromSolar, 'fromSolar', y, m, d) : null;
  if (!info) info = tryCall(CalendarMod, 'fromSolar', y, m, d);
  if (!info) info = tryCall(CalendarMod, 'dayInfo', y, m, d);
  return info;
}

/** 推断建除名（兼容 name/字符串/索引） */
function jianshuNameOf(info) {
  const j = info && info.jianshu;
  if (!j) return '';
  if (typeof j === 'string') return j.replace('日', '').trim();
  return String(j.name || '').trim();
}
/** 干支名 */
function ganzhiOf(info) {
  const g = info && info.ganzhi && (info.ganzhi.day || info.ganzhi);
  if (!g) return '';
  if (typeof g === 'string') return g;
  return String(g.name || (g.gan != null && g.zhi != null ? g.gan + g.zhi : '') || '').trim();
}
/** 黄道黑道名/类型 */
function huangdaoOf(info) {
  const h = info && info.huangdao;
  if (!h) return { type: '', name: '' };
  if (typeof h === 'string') return { type: h.includes('黑') ? '黑道' : h.includes('黄') ? '黄道' : '', name: '' };
  const type = String(h.type || (h.index != null ? (h.index % 2 === 0 ? '黄道' : '黑道') : '') || '');
  return { type, name: String(h.shen || h.name || '') };
}
/** 神煞命中列表（兼容数组 / {list/hits/shensha} 包装） */
function shenshaListOf(r) {
  if (Array.isArray(r)) return r;
  const o = asObject(r);
  return asArray(o.list || o.hits || o.shensha || o.entries || o.items);
}
function shenNameOf(s) {
  if (s == null) return '';
  if (typeof s === 'string') return s.trim();
  const o = asObject(s);
  return String(o.name || o.title || o.label || o.id || '').trim();
}
function shenVerdictOf(s) {
  const o = asObject(s);
  const raw = String(o.auspicious || o.verdict || o.level || o.result || '');
  const basic = toVerdict(raw);
  if (basic !== '中性') return basic;
  const name = shenNameOf(s);
  if (/吉|喜|德|贵|天赦|生气|解神|除神|三合|六合/.test(name)) return '吉';
  if (/凶|煞|破|刑|冲|害|死|墓|耗|败|忌|祸|月破|岁破|四离|四绝|十恶|杨公|重丧/.test(name)) return '凶';
  return '中性';
}

/** 只保留日级神煞：calculateShensha 的 include 匹配的是 id/name 而非 scope，
 *  故在结果上按 scope 过滤，避免太岁/岁破/三煞等方煞（仅与坐向相关）压倒单日评分。 */
function dayScopeShensha(list) {
  const all = asArray(list);
  const dayScope = all.filter((s) => {
    const scope = asObject(s).scope;
    return !scope || scope === '日';
  });
  return dayScope.length ? dayScope : all; // 注入的简化神煞无 scope 时全部保留
}

/** 事项对象：affairId + affairName + 注入的 affairs 数据 */
function affairOf(ctx) {
  const name = String((ctx && ctx.affairName) || '').trim();
  let id = String((ctx && ctx.affairId) || '').trim();
  const injected = asObject(ctx && ctx.deps).affairs;
  let row = null;
  if (Array.isArray(injected)) row = injected.find((a) => a && (a.id === id || a.name === name));
  else if (injected && typeof injected === 'object') row = injected[id] || injected[name] || null;
  if (row) { id = id || String(row.id || ''); }
  return { id, name: name || (row && row.name) || '', row };
}

/** 宜忌表：注入优先（deps.yijiTables 形如 {jianshu,xiu,huangdao}），不读文件 */
function tablesOf(ctx) {
  const d = asObject(ctx && ctx.deps);
  return asObject(d.yijiTables || d.tables || d.yijiData);
}

/* ============================ 建除吉凶（点校本口径） ============================ */
const JI_GOOD = new Set(['除', '危', '定', '执', '成', '开']);
const JI_BAD = new Set(['建', '破', '平', '收', '满', '闭']);

/* ============================ 简化单日评分 ============================ */

/**
 * 核心评分：宜忌证据加权 + 神煞吉凶 + 建除 + 黄黑道 + 一般禁忌。
 * score 0-100；返回 evidence 供 dayDetail 展示。
 * 本函数自包含，不依赖 date-screener.js。
 */
export function scoreDay(ctx, info, y, m, d) {
  const affair = affairOf(ctx);
  const lines = [];
  let raw = 60; // 基准分：无证据时视为「平」偏上

  const add = (rule, verdict, weight, reason, source) => {
    if (!rule || !weight) return;
    const v = toVerdict(verdict);
    if (v === '吉') raw += weight;
    else if (v === '凶') raw -= weight;
    lines.push({
      rule: String(rule), verdict: v, weight: num(weight),
      reason: String(reason || ''), source: String(source || '')
    });
  };

  // 1) 宜忌证据（yiji.js：建除/宿曜/黄黑道逐项宜忌表）
  let evidence = [];
  const tbl = tablesOf(ctx);
  if (Object.keys(tbl).length) {
    const r = call('allEvidence', ctx, tbl, info, { id: affair.id, name: affair.name });
    evidence = asArray(r);
  }
  // 未注入表时，退化为按建除/宿曜/黄黑道「泛宜忌」关键词匹配（简化兜底）
  if (!evidence.length) evidence = fallbackEvidence(info, affair);
  for (const e of evidence) {
    const o = asObject(e);
    add(o.rule, o.verdict, o.weight, o.reason || o.sourceText, o.source || o.sourceText);
  }

  // 2) 神煞吉凶（shensha.js，按点校本口径）
  let sha = dayScopeShensha(shenshaListOf(call('calculateShensha', ctx, info)));
  for (const s of sha) {
    const v = shenVerdictOf(s);
    if (v === '中性') continue;
    // 只取前若干条，避免神煞过多压倒其它维度
    add(`神煞·${shenNameOf(s)}`, v, v === '吉' ? 2 : 3, s.desc || s.gloss || '', s.source || '神煞引擎');
  }
  const top = sha
    .filter((s) => shenVerdictOf(s) !== '中性')
    .sort((a, b) => (shenVerdictOf(b) === '凶' ? 1 : 0) - (shenVerdictOf(a) === '凶' ? 1 : 0))
    .slice(0, 3)
    .map((s) => ({ name: shenNameOf(s), verdict: shenVerdictOf(s) }));

  // 3) 建除吉凶（除危定执成开吉、建破平收满闭凶）
  const js = jianshuNameOf(info);
  if (JI_GOOD.has(js)) add(`建除·${js}（吉日）`, '吉', 4, `${js}日属除危定执成开，通书多作吉。`, '建除十二神·点校本口径');
  else if (JI_BAD.has(js)) add(`建除·${js}（凶日）`, '凶', 4, `${js}日属建破平收满闭，通书多作凶。`, '建除十二神·点校本口径');

  // 4) 黄黑道
  const hd = huangdaoOf(info);
  if (hd.type) add(`黄黑道·${hd.type}${hd.name ? '（' + hd.name + '）' : ''}`, hd.type === '黄道' ? '吉' : '凶', 3,
    hd.type === '黄道' ? '黄道值日，民俗多视为吉。' : '黑道值日，民俗多视为凶。', '黄道黑道十二神起例（《协纪》卷七校订）');

  // 5) 一般禁忌（general-taboo.js：反支/上朔/气往亡/长短星/九丑）
  const taboo = call('tabooEvaluate', ctx, y, m, d);
  const tabooItems = asObject(taboo).items;
  if (Array.isArray(tabooItems)) {
    for (const t of tabooItems) {
      if (!t || !t.isHit || toVerdict(t.verdict) !== '凶') continue;
      add(`一般禁忌·${t.name}`, '凶', t.name === '上朔' || t.name === '气往亡' ? 5 : 4,
        t.note || '', t.source || '《协纪辨方书》');
    }
  }

  const score = clamp(Math.round(raw), 0, 100);
  const lv = levelOf(score);
  const goodLines = lines.filter((l) => l.verdict === '吉');
  const badLines = lines.filter((l) => l.verdict === '凶');
  const note = badLines.length
    ? `留意：${badLines.slice(0, 2).map((l) => l.rule).join('、')}${goodLines.length ? `；亦可参：${goodLines.slice(0, 2).map((l) => l.rule).join('、')}` : ''}。`
    : goodLines.length
      ? `可参：${goodLines.slice(0, 3).map((l) => l.rule).join('、')}。`
      : '各项证据不显，民俗视为平。';

  return { score, ...lv, evidence: lines, shenshaTop: top, note, tabooSummary: asObject(taboo).summary || '' };
}

/** 未注入逐项宜忌表时的兜底：按事项名与建除/宿曜/黄黑道通用条目关键词匹配 */
function fallbackEvidence(info, affair) {
  const out = [];
  const name = affair.name || affair.id;
  if (!name) return out;
  const match = (list) => asArray(list).some((x) => {
    const s = String(x).replace(/（.*?）/, '').trim();
    return s && (s === name || name.includes(s) || s.includes(name));
  });
  // 建除泛宜忌（通例）
  const JS_GENERAL = {
    成: { 宜: ['签合同', '签约', '交易', '嫁娶', '开市', '入学'], 忌: ['诉讼'] },
    开: { 宜: ['签合同', '签约', '交易', '祭祀', '入学', '开市'], 忌: ['安葬'] },
    定: { 宜: ['签合同', '订婚', '祭祀', '入学'], 忌: ['诉讼', '分娩'] },
    除: { 宜: ['祭祀', '出行', '移徙'], 忌: ['求嗣', '嫁娶'] },
    破: { 宜: ['拆卸', '破屋'], 忌: ['签合同', '嫁娶', '开市', '交易'] },
    闭: { 宜: ['安葬', '筑堤'], 忌: ['签合同', '开市', '交易', '出行'] }
  };
  const js = jianshuNameOf(info);
  const jg = JS_GENERAL[js];
  if (jg) {
    if (match(jg.宜)) out.push({ rule: `建除·${js}宜（泛例）`, verdict: '宜', weight: 4, reason: `${js}日宜${name}`, source: '建除通例（简化兜底，流派有异）' });
    if (match(jg.忌)) out.push({ rule: `建除·${js}忌（泛例）`, verdict: '忌', weight: 5, reason: `${js}日忌${name}`, source: '建除通例（简化兜底，流派有异）' });
  }
  // 黄黑道泛宜忌
  const hd = huangdaoOf(info);
  if (hd.type === '黑道' && /签合同|签约|交易|嫁娶|开业|出行|搬家/.test(name)) {
    out.push({ rule: `黄黑道·黑道${hd.name}（泛例）`, verdict: '忌', weight: 3, reason: `黑道值日，${name}多避。`, source: '黄黑道通例（简化兜底）' });
  }
  return out;
}

/* ============================ 导出：monthGrid ============================ */

/**
 * 整月日历网格：每天含 date/day/weekday/score/verdict/level/ganzhi/jianshu/shenshaTop/note。
 * 月初前的空格用 level:'empty'（date:null, day:null）占位，使网格从周日起对齐。
 * ctx={year,month,affairId,affairName,deps}
 */
export function monthGrid(ctx = {}) {
  const c = asObject(ctx);
  let y = num(c.year, 2026);
  let m = num(c.month, 1);
  y = Math.trunc(y); m = Math.trunc(m);
  if (m < 1 || m > 12) { y += Math.floor((m - 1) / 12); m = ((m - 1) % 12 + 12) % 12 + 1; }

  let total = 0;
  try { total = num(tryCall(CalendarMod, 'daysInMonth', y, m)); } catch (_) { total = 0; }
  if (!total) { try { total = new Date(y, m, 0).getDate(); } catch (_) { total = 30; } }
  if (!Number.isFinite(total) || total < 28 || total > 31) total = 30;

  // 占位对齐：Date(y, m-1, 1).getDay()，0=周日
  let lead = 0;
  try { lead = new Date(y, m - 1, 1).getDay(); } catch (_) { lead = 0; }
  lead = clamp(lead, 0, 6);

  const days = [];
  for (let i = 0; i < lead; i++) {
    days.push({
      date: null, day: null, weekday: i, score: null, verdict: '空', level: 'empty',
      ganzhi: '', jianshu: '', shenshaTop: [], note: ''
    });
  }

  const stats = { good: 0, ok: 0, neutral: 0, bad: 0 };
  for (let d = 1; d <= total; d++) {
    const date = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    let weekday = 0;
    try { weekday = new Date(y, m - 1, d).getDay(); } catch (_) { weekday = (lead + d - 1) % 7; }
    let info = null;
    try { info = getDayInfo(c, y, m, d); } catch (_) { info = null; }
    info = info || {};
    let r;
    try { r = scoreDay(c, info, y, m, d); }
    catch (_) {
      const lv = levelOf(60);
      r = { score: 60, ...lv, evidence: [], shenshaTop: [], note: '评分降级为平。', tabooSummary: '' };
    }
    stats[r.level] = (stats[r.level] || 0) + 1;
    days.push({
      date, day: d, weekday,
      score: r.score, verdict: r.verdict, level: r.level,
      ganzhi: ganzhiOf(info), jianshu: jianshuNameOf(info),
      shenshaTop: asArray(r.shenshaTop), note: String(r.note || '')
    });
  }

  return {
    year: y, month: m,
    monthCN: MONTH_CN[m - 1] || `${m}月`,
    days,
    legend: LEGEND.map((x) => ({ ...x })),
    stats,
    affairName: String(c.affairName || ''),
    affairId: String(c.affairId || ''),
    boundary: BOUNDARY
  };
}

/* ============================ 导出：dayDetail ============================ */

/**
 * 当天详情：复用历法/神煞/宜忌/禁忌引擎，供热力图点击某天展示。
 * ctx={year,month,day,affairId,affairName,deps,date?}
 */
export function dayDetail(ctx = {}) {
  const c = asObject(ctx);
  let y = num(c.year, 2026), m = num(c.month, 1), d = num(c.day, 1);
  if (c.date) {
    const mm = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(c.date).trim());
    if (mm) { y = +mm[1]; m = +mm[2]; d = +mm[3]; }
  }
  y = Math.trunc(y); m = Math.trunc(m); d = Math.trunc(d);
  if (m < 1 || m > 12) { y += Math.floor((m - 1) / 12); m = ((m - 1) % 12 + 12) % 12 + 1; }

  const date = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  let info = null;
  try { info = getDayInfo(c, y, m, d); } catch (_) { info = null; }
  info = info || {};

  const lunar0 = asObject(info.lunar);
  const hd = huangdaoOf(info);
  const xiu0 = info && info.xiu;
  const xiuName = typeof xiu0 === 'string' ? xiu0.replace('宿', '') : (asObject(xiu0).name || '');
  const jq = info && info.jieqi;
  const detailInfo = {
    ganzhi: ganzhiOf(info),
    jianshu: jianshuNameOf(info),
    huangdao: hd.type ? `${hd.type}${hd.name ? '·' + hd.name : ''}` : '',
    xiu: xiuName,
    lunar: lunar0.monthCN && lunar0.dayCN ? `${lunar0.monthCN}${lunar0.dayCN}` : (lunar0.monthCN || lunar0.dayCN || ''),
    jieqi: jq ? (typeof jq === 'string' ? jq : (jq.name || '')) : ''
  };

  let sha = dayScopeShensha(shenshaListOf(call('calculateShensha', c, info)));
  const shensha = sha.slice(0, 12).map((s) => {
    const o = asObject(s);
    return {
      name: shenNameOf(s), verdict: shenVerdictOf(s),
      value: String(o.value || ''), note: String(o.desc || o.gloss || '')
    };
  });

  let r;
  try { r = scoreDay(c, info, y, m, d); }
  catch (_) {
    const lv = levelOf(60);
    r = { score: 60, ...lv, evidence: [], shenshaTop: [], note: '评分降级为平。', tabooSummary: '' };
  }
  const evidence = asArray(r.evidence).map((e) => ({
    rule: e.rule, verdict: e.verdict, reason: e.reason, source: e.source
  }));

  return {
    date,
    info: detailInfo,
    shensha,
    evidence,
    verdict: r.verdict,
    score: r.score,
    note: `${r.note}${r.tabooSummary ? ' ' + r.tabooSummary : ''}`.trim(),
    boundary: BOUNDARY
  };
}

/* ============================ 导出汇总 ============================ */

export const CalendarHeatmap = {
  monthGrid, dayDetail, scoreDay, boundaryNote,
  BOUNDARY, LEGEND
};
export default CalendarHeatmap;
