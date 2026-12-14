/**
 * wedding-schedule.js — 合婚 → 婚嫁日程联动引擎（民俗文化层）
 *
 * 把「合婚应期」(hunyin-timing.buildAdvice，只给月份窗口) 与「合婚择日」
 * (marry-date-match.matchDay，只给具体候选日) 打通，输出
 * 「定亲 → 嫁娶 → 安床」三阶段的具体日期建议（Top3 + primary）。
 *
 * 设计约定（与本项目其他引擎一致）：
 * - 纯函数式、无 DOM、无 fetch。外部能力从 ctx.deps 注入；注入缺失或调用
 *   失败时按内置同口径兜底，任何单项失败都不向外抛错。
 * - 不 import index.js 的 fromSolar（避免循环依赖）：公历→农历优先用
 *   ctx.deps.fromSolar / ctx.deps.dayInfo，否则读 calendar.dayInfo。
 * - 硬否决（双方天克地冲忌日、月破等）剔除；评分与措辞全部为民俗文化层
 *   的或然表达，零「必然/一定/保证」，不恐吓、不暗示"不合就凶"。
 */

import { dayInfo as coreDayInfo, lunarFromDate as coreLunarFromDate } from './calendar.js';
import * as HunyinTimingModule from './hunyin-timing.js';
import * as MarryDateMatchModule from './marry-date-match.js';

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const CN_MONTH = { 1: '正月', 2: '二月', 3: '三月', 4: '四月', 5: '五月', 6: '六月', 7: '七月', 8: '八月', 9: '九月', 10: '十月', 11: '十一月', 12: '十二月' };
const MONTH_NO = Object.fromEntries(Object.entries(CN_MONTH).map(([n, name]) => [name, Number(n)]));

const safe = (fn, fallback) => { try { const v = fn(); return v == null ? fallback : v; } catch (e) { return fallback; } };
const parseISO = (s) => {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s || '').trim());
  return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
};
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const jdn = (y, m, d) => {
  const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + yy * 365 + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
};
const dateFromJdn = (n) => {
  const a = n + 32044, b = Math.floor((4 * a + 3) / 146097), c = a - Math.floor(146097 * b / 4);
  const d = Math.floor((4 * c + 3) / 1461), e = c - Math.floor(1461 * d / 4), m = Math.floor((5 * e + 2) / 153);
  return { y: 100 * b + d - 4800 + Math.floor((m + 2) / 12), m: m + 3 - 12 * Math.floor((m + 2) / 12), d: e - Math.floor((153 * m + 2) / 5) + 1 };
};
const daysBetween = (aIso, bIso) => {
  const a = parseISO(aIso), b = parseISO(bIso);
  if (!a || !b) return null;
  return jdn(b.y, b.m, b.d) - jdn(a.y, a.m, a.d);
};
const validGanzhi = (s) => typeof s === 'string' && /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/.test(s.trim());

/** 边界声明：与 HunyinTiming.boundaryNote() 同口径，附「非确定性」措辞（本模块额外）。 */
function boundaryNote() {
  const base = safe(() => HunyinTimingModule.boundaryNote(), '')
    || '合婚与应期均为民俗文化层，《协纪》辨讹对大利月等有驳正；所有结论并列标注来源，不替现实决策。';
  return `${base}本引擎的具体日期建议为非确定性民俗参考，不构成现实决策依据；不恐吓，不以民俗评级断言关系吉凶。`;
}

/** 依赖解析：buildAdvice / adviceLevel / matchDay / fromSolar / dayInfo 全可注入。 */
function resolveDeps(ctx) {
  const d = (ctx && ctx.deps && typeof ctx.deps === 'object') ? ctx.deps : {};
  return {
    buildAdvice: typeof d.buildAdvice === 'function' ? d.buildAdvice : HunyinTimingModule.buildAdvice,
    adviceLevel: typeof d.adviceLevel === 'function' ? d.adviceLevel : HunyinTimingModule.adviceLevel,
    matchDay: typeof d.matchDay === 'function' ? d.matchDay : MarryDateMatchModule.matchDay,
    dayInfo: typeof d.dayInfo === 'function' ? d.dayInfo : coreDayInfo,
    fromSolar: typeof d.fromSolar === 'function' ? d.fromSolar : null,
    lunarFromDate: typeof d.lunarFromDate === 'function' ? d.lunarFromDate : coreLunarFromDate
  };
}

/** 公历日期 → 农历月次（1–12，闰月并入本月），失败返回 null。 */
function lunarMonthOf(dateStr, dep) {
  const p = parseISO(dateStr);
  if (!p) return null;
  // 优先注入的 fromSolar（index.fromSolar 适配后的扁平结构）
  const adapted = safe(() => dep.fromSolar ? dep.fromSolar(p.y, p.m, p.d) : null, null);
  if (adapted) {
    const lm = adapted.lunar || adapted;
    const n = Number(lm.month != null ? lm.month : lm.lunarMonth);
    if (Number.isInteger(n) && n >= 1 && n <= 12) return n;
  }
  const l = safe(() => dep.lunarFromDate(p.y, p.m, p.d), null);
  if (l && Number.isInteger(l.month) && l.month >= 1 && l.month <= 12) return l.month;
  // 最后用 dayInfo 的 lunar 字段兜底
  const info = safe(() => dep.dayInfo(p.y, p.m, p.d), null);
  const n2 = info && info.lunar && Number(info.lunar.month);
  return Number.isInteger(n2) && n2 >= 1 && n2 <= 12 ? n2 : null;
}

/** 建除十二神（月破=建除「破」），用于硬否决。 */
function jianshuOf(dateStr, dep) {
  const p = parseISO(dateStr);
  if (!p) return '';
  const adapted = safe(() => dep.fromSolar ? dep.fromSolar(p.y, p.m, p.d) : null, null);
  const js = (adapted && adapted.jianshu) || (safe(() => dep.dayInfo(p.y, p.m, p.d), null) || {}).jianshu;
  if (!js) return '';
  return typeof js === 'string' ? js : (js.name || '');
}

/** 从 timeline 的 when 文案里解析「建议农历月」序号集合。 */
function parseMonths(text) {
  const s = String(text || '');
  const out = new Set();
  // 显式中文月名（正月/六月/十一月…）："2027年六月及喜用月"
  for (const [name, no] of Object.entries(MONTH_NO)) if (s.includes(name)) out.add(no);
  // "X–Y 个月" 是间隔描述（如定亲提前3-12个月），不是月份序号，不在此解析。
  return out;
}

/** 解析 timeline.when 为阶段扫描窗口 {months:Set, minOffset, maxOffset, raw}。 */
function parseWindow(when, rawAdvice) {
  const s = String(when || '');
  const months = parseMonths(s);
  // 若建议文案没点名具体月份，退到 seasons.favorableMonths（取前两个，与 buildAdvice 口径一致）
  if (!months.size && rawAdvice && rawAdvice.seasons && Array.isArray(rawAdvice.seasons.favorableMonths)) {
    for (const f of rawAdvice.seasons.favorableMonths.slice(0, 2)) {
      const n = MONTH_NO[f.month] || Number(f.month);
      if (Number.isInteger(n) && n >= 1 && n <= 12) months.add(n);
    }
  }
  const range = /前\s*(\d+)\s*[–\-至~～]\s*(\d+)\s*个月/.exec(s);
  const minOffset = range ? -Number(range[2]) : null;
  const maxOffset = range ? -Number(range[1]) : null;
  // 安床："前数日至当日" → 婚期前 0–7 日（数日的保守取法）
  const near = /前数日至|前数日|嫁娶当日/.test(s);
  return { months, minOffset, maxOffset, near, raw: s };
}

/** 生成 [from,to] 内的全部公历日期 ISO（上限 400 天，避免极端输入拖慢）。 */
function datesBetween(from, to) {
  const a = parseISO(from), b = parseISO(to);
  if (!a || !b) return [];
  const s = jdn(a.y, a.m, a.d), e = jdn(b.y, b.m, b.d);
  if (e < s) return [];
  const total = Math.min(e - s + 1, 400);
  const out = [];
  for (let i = 0; i < total; i++) {
    const d = dateFromJdn(s + i);
    out.push(iso(d.y, d.m, d.d));
  }
  return out;
}

/** 候选日生成：月份窗口 ∩ from/to；安床阶段按 anchor（嫁娶 primary）前后偏移收窄。 */
function candidateDates(stage, from, to, dep, anchor) {
  let list = datesBetween(from, to);
  const w = stage.windowInfo;
  if (stage.stage === '安床' && anchor) {
    const d0 = parseISO(anchor);
    if (d0) {
      const start = dateFromJdn(jdn(d0.y, d0.m, d0.d) - 7);
      const end = dateFromJdn(jdn(d0.y, d0.m, d0.d) + 1);
      const a = iso(start.y, start.m, start.d), b = iso(end.y, end.m, end.d);
      list = list.filter((x) => x >= a && x <= b);
    }
  } else if (w.months.size) {
    list = list.filter((x) => w.months.has(lunarMonthOf(x, dep)));
  } else if (w.minOffset != null && anchor) {
    const a = parseISO(anchor);
    if (a) {
      const s = dateFromJdn(jdn(a.y, a.m, a.d) + w.minOffset);
      const e = dateFromJdn(jdn(a.y, a.m, a.d) + w.maxOffset);
      const lo = iso(s.y, s.m, s.d), hi = iso(e.y, e.m, e.d);
      list = list.filter((x) => x >= lo && x <= hi);
    }
  }
  return list;
}

/** 单阶段扫描：matchDay 评分 + 硬否决（忌 / 月破），取 Top limit。 */
function scanStage(ctx, dep, stageDef, from, to, anchor) {
  const dates = candidateDates(stageDef, from, to, dep, anchor);
  const limit = Math.max(0, Math.min(20, Number(ctx.limitPerStage) || 3));
  const affairName = stageDef.affair;
  const evaluated = [];
  const rejected = [];
  for (const date of dates) {
    const r = safe(() => dep.matchDay({
      male: ctx.male, female: ctx.female, date, affairName,
      matchResult: ctx.matchResult, schoolsResult: ctx.schoolsResult, deps: ctx.deps || {}
    }), null);
    if (!r) { rejected.push({ date, reason: '单日匹配不可用，从略' }); continue; }
    const hardReasons = [];
    if (r.verdict === '忌') hardReasons.push('当日匹配为忌（含双方天克地冲忌日或不宜事项）');
    if (jianshuOf(date, dep) === '破') hardReasons.push('月破日（建除「破」，诸事多忌）');
    if (Array.isArray(r.taboos) && r.taboos.length) {
      hardReasons.push(`双方年命天克地冲忌日：${r.taboos.map((t) => t.reason || t.for).join('、')}`);
    }
    if (hardReasons.length) { rejected.push({ date, reason: hardReasons.join('；') }); continue; }
    const score = Number(r.score);
    evaluated.push({
      date,
      ganzhi: r.dayGanzhi || '',
      score: Number.isFinite(score) ? score : 0,
      verdict: r.verdict || '平',
      reason: (r.reason || '').replace(/\s*民俗文化层参考，非确定性预测，不构成现实决策依据。?\s*$/, '')
    });
  }
  evaluated.sort((a, b) => (b.score - a.score) || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const candidates = evaluated.slice(0, limit);
  const primary = candidates.length ? {
    date: candidates[0].date, ganzhi: candidates[0].ganzhi,
    score: candidates[0].score, reason: candidates[0].reason
  } : null;
  const note = stageDef.note
    + (dates.length ? `（在拟定窗口内扫描 ${dates.length} 日，保留 ${evaluated.length} 个可用日）`
      : '（拟定窗口与给定日期范围无交集，已提示放宽）');
  return { stage: stageDef.stage, window: stageDef.window, candidates, primary, note, _rejected: rejected };
}

/** 三阶段间隔合理性：定亲→嫁娶、嫁娶→安床。 */
function buildGaps(stages) {
  const out = [];
  const get = (name) => stages.find((s) => s.stage === name);
  const betrothal = get('定亲'), marry = get('嫁娶'), bed = get('安床');
  const pairs = [
    { fromStage: '定亲', toStage: '嫁娶', a: betrothal && betrothal.primary, b: marry && marry.primary,
      ideal: '定亲宜在嫁娶前约 3–12 个月', check: (n) => n >= 90 && n <= 365 },
    // 安床在婚期「前」，故用「嫁娶日 − 安床日」度量提前量（0=当日，正数=提前天数）。
    { fromStage: '嫁娶', toStage: '安床', a: bed && bed.primary, b: marry && marry.primary,
      ideal: '安床宜在婚期前数日至当日', check: (n) => n >= 0 && n <= 15 }
  ];
  for (const p of pairs) {
    if (!p.a || !p.b) {
      out.push({ from: p.a ? p.a.date : null, to: p.b ? p.b.date : null, days: null,
        note: `${p.fromStage}→${p.toStage}：尚缺一端的具体日期，间隔待定（${p.ideal}，仅供参考，可调整）` });
      continue;
    }
    const span = daysBetween(p.a.date, p.b.date);
    const days = span == null ? null : Math.abs(span);
    const ok = days != null && p.check(days);
    out.push({
      from: p.a.date, to: p.b.date, days,
      note: `${p.fromStage}→${p.toStage} 相隔 ${days} 日；${p.ideal}。${ok ? '落在常见范围内，可作为民俗参考。' : '与常见范围有出入，可结合现实安排调整（民俗参考，非硬性要求）。'}`
    });
  }
  return out;
}

/** 按等级组织语气（上等/中等/待磨合），统一强调顺序与现实安排优先。 */
function buildSummary(level, marriageLevel, stages, hasConflict) {
  const primaryOf = (n) => { const s = stages.find((x) => x.stage === n); return s && s.primary ? s.primary.date : '待定'; };
  const order = '建议顺序：定亲 → 嫁娶 → 安床';
  const dates = `定亲 ${primaryOf('定亲')}、嫁娶 ${primaryOf('嫁娶')}、安床 ${primaryOf('安床')}`;
  const tail = '日期为民俗文化层参考，具体时点请以双方意愿与现实安排为先，可随时调整。'
    + (hasConflict ? '部分阶段暂无理想候选日，建议放宽月份或以现实安排为先。' : '');
  if (level === '上等') {
    return `合婚等级「${marriageLevel}」（${level}）：${order}，${dates}。三阶段可循序推进，${tail}`;
  }
  if (level === '中等') {
    return `合婚等级「${marriageLevel}」（${level}）：${order}，${dates}。宜循序渐进、先观察相处，月份与日期供参考而不必强求，${tail}`;
  }
  return `合婚等级「${marriageLevel}」（待磨合）：${order}仅备轮廓，${dates}民俗参考从略；重点在现实相处与沟通，无需因评级焦虑，${tail}`;
}

/**
 * 主入口：合婚结果 → 定亲/嫁娶/安床三阶段的具体日期建议。
 * ctx = {male, female, year, matchResult, schoolsResult, from, to, deps, limitPerStage:3}
 */
export function schedule(ctx = {}) {
  const dep = resolveDeps(ctx);
  const boundary = boundaryNote();
  const male = ctx.male || {}, female = ctx.female || {};
  const year = ctx.year;
  const from = String(ctx.from || '').trim() || (Number.isInteger(Number(year)) ? `${year}-01-01` : '');
  const to = String(ctx.to || '').trim() || (Number.isInteger(Number(year)) ? `${year}-12-31` : '');

  // 1) 应期建议链（含 timeline / 忌日 / 等级）
  const advice = safe(() => dep.buildAdvice(male, female, year, ctx.matchResult || {}, ctx.schoolsResult || {}), null);
  const timeline = (advice && Array.isArray(advice.timeline)) ? advice.timeline : [];
  const levelInfo = safe(() => dep.adviceLevel(ctx.matchResult || {}, ctx.schoolsResult || {}), null);
  const level = (advice && advice.level) || (levelInfo && levelInfo.level) || '待磨合';
  const marriageLevel = (advice && advice.grade) || (ctx.matchResult && ctx.matchResult.grade)
    || (Number.isFinite(Number(ctx.matchResult && ctx.matchResult.totalScore))
      ? (Number(ctx.matchResult.totalScore) >= 80 ? '上等' : Number(ctx.matchResult.totalScore) >= 60 ? '中等' : '待磨合')
      : '未提供');

  // 2) 三阶段定义（事项名与 buildAdvice timeline 对齐）
  const affairMap = { 定亲: '订盟/纳采', 嫁娶: '嫁娶', 安床: '安床' };
  const definitions = ['定亲', '嫁娶', '安床'].map((name) => {
    const t = timeline.find((x) => x && x.stage && x.stage.includes(name))
      || { stage: name, when: `${year}年内（由双方商定）`, note: '' };
    const windowInfo = parseWindow(t.when, advice);
    return {
      stage: name,
      window: t.when || '',
      windowInfo,
      affair: affairMap[name],
      note: (t.note || '') + (windowInfo.months.size
        ? ` 建议月份：${[...windowInfo.months].sort((a, b) => a - b).map((n) => CN_MONTH[n]).join('、')}。`
        : '')
    };
  });

  // 3) 扫候选：嫁娶先定，安床以嫁娶 primary 为锚点
  const marryStage = scanStage(ctx, dep, definitions[1], from, to, null);
  const anchor = marryStage.primary ? marryStage.primary.date : null;
  const stages = [
    scanStage(ctx, dep, definitions[0], from, to, anchor),
    marryStage,
    scanStage(ctx, dep, definitions[2], from, to, anchor)
  ].map(({ _rejected, ...rest }) => rest);

  // 4) 间隔与冲突
  const gaps = buildGaps(stages);
  const conflicts = [];
  for (const s of stages) {
    if (!s.primary) {
      conflicts.push({ stage: s.stage, reason: '该阶段无理想日，建议放宽月份或以现实安排为先（民俗参考，非硬性要求）。' });
    }
  }
  if (!datesBetween(from, to).length) {
    conflicts.push({ stage: '全部', reason: '给定日期范围无效或为空，请检查 from/to（YYYY-MM-DD）。' });
  }
  const noOverlap = stages.filter((s) => /无交集/.test(s.note)).map((s) => s.stage);
  if (noOverlap.length) {
    conflicts.push({ stage: noOverlap.join('、'), reason: '建议月份与给定日期范围无交集，已退化为范围内全扫；可放宽日期范围或以现实安排为先。' });
  }

  const summary = buildSummary(level, marriageLevel, stages, conflicts.length > 0);
  return {
    couple: {
      male: { name: male.name || '', yearGanZhi: (male.yearGanZhi && validGanzhi(male.yearGanZhi) ? male.yearGanZhi : '') },
      female: { name: female.name || '', yearGanZhi: (female.yearGanZhi && validGanzhi(female.yearGanZhi) ? female.yearGanZhi : '') }
    },
    marriageLevel,
    adviceLevel: level,
    anchorYear: year,
    stages,
    integrated: { order: '定亲→嫁娶→安床', gaps },
    conflicts,
    summary,
    boundary
  };
}

export const WeddingSchedule = { schedule, boundaryNote };
export default WeddingSchedule;
