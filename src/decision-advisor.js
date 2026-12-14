/**
 * decision-advisor.js — 决策类测算引擎（民俗文化层结构化参考，非确定性预测）
 *
 * 覆盖三类决策问题：
 *   ①什么时间适合投资 / 做某事 → timingAdvice()
 *   ②这个项目 / 事情是否值得参与 → projectAssessment()
 *   ③已发生之事会发展到何种地步、如何趋吉避凶 → eventOutlook()
 *
 * 【边界 · 必须严格遵守】
 *   民俗文化层结构化参考，非确定性预测，不构成现实决策依据；
 *   严禁「必然 / 一定 / 保证 / 稳赚 / 血本无归」等确定性或恐吓措辞。
 *   所有返回均带 boundary。
 *
 * 【设计约定（与本项目其他引擎一致）】
 *   - 纯函数式、无 DOM、无 fetch、无 fs；只读 import 既有模块，任一外部调用
 *     一律 try/catch 兜底，依赖缺失或抛错时用内置简化逻辑，绝不向外抛错。
 *   - ctx.deps 可显式注入模块 / 函数（dateScreener、forecast、remedy、yiji、
 *     shensha、generalTaboo、master、recommend 等），注入优先于静态 import。
 *   - 只新增本文件，不改动任何现有文件。
 */

import * as DateScreenerModule from './date-screener.js';
import * as ScenarioForecastModule from './scenario-forecast.js';
import * as DoneRemedyModule from './done-remedy.js';
import * as YijiModule from './yiji.js';
import * as ShenshaModule from './shensha.js';
import * as GeneralTabooModule from './general-taboo.js';
import * as MasterModule from './master.js';
import * as RecommendModule from './recommend.js';
import { dayInfo as calendarDayInfo } from './calendar.js';

/* ============================ 统一边界文案 ============================ */

export const BOUNDARY = '决策测算为民俗文化层结构化参考，各流派有异，非确定性预测，不构成投资/法律/医疗等现实决策依据；现实决策请基于尽调、数据与专业意见';

export function boundaryNote() {
  return BOUNDARY;
}

/* ============================ 通用小工具（自包含、不抛错） ============================ */

const asObject = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const asArray = (v) => (Array.isArray(v) ? v : []);
const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const JIANGSHU = ['建', '除', '满', '平', '定', '执', '破', '危', '成', '收', '开', '闭'];

/** 安全调用：任一依赖缺失或抛错都回落到 fallback */
function safeCall(fn, fallback, ...args) {
  if (typeof fn !== 'function') return fallback;
  try {
    const r = fn(...args);
    return r == null ? fallback : r;
  } catch (_) {
    return fallback;
  }
}

/** 把文本中的确定性/恐吓措辞替换为或然表达（所有对外文本统一净化） */
export function softenDeterminism(text) {
  if (typeof text !== 'string') return '';
  const pairs = [
    ['稳赚不赔', '收益有待验证'], ['稳赚', '收益有待验证'],
    ['血本无归', '资金压力需提前防范'],
    ['必然', '倾向'], ['一定', '宜'], ['必定', '倾向'],
    ['保证', '力求'], ['肯定', '倾向'],
    ['绝对', '相对'], ['100%', '较大概率'], ['百分百', '较大概率'],
    ['铁定', '倾向'], ['万无一失', '宜多留余地'],
    ['包赚', '收益有待验证'], ['必赚', '收益有待验证'],
    ['必赔', '需防波动'], ['不可避免', '需多留意']
  ];
  let s = text;
  for (const [from, to] of pairs) s = s.split(from).join(to);
  return s;
}

/** 解析 YYYY-MM-DD → {y,m,d}；失败返回 null */
function parseISO(raw) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(raw || '').trim());
  return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
}
/** {y,m,d} → YYYY-MM-DD */
function iso(y, m, d) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function mod(n, base) { return ((n % base) + base) % base; }

/** 内置 JDN（与 calendar/dayGanzhiIndex 同口径：2000-01-07 甲子），供历法依赖缺失时兜底 */
function jdn(y, m, d) {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}
function fallbackDayGanzhi(y, m, d) {
  const delta = jdn(y, m, d) - jdn(2000, 1, 7);
  return GAN[mod(delta, 10)] + ZHI[mod(delta, 12)];
}
function dayNameOf(dayInfo) {
  if (!dayInfo) return '';
  const p = dayInfo.ganzhi && dayInfo.ganzhi.day ? dayInfo.ganzhi.day : null;
  if (p) {
    if (typeof p === 'string') return p;
    if (p.name) return String(p.name);
    if (p.gan != null && p.zhi != null) return String(p.gan) + String(p.zhi);
  }
  return '';
}

/** 依赖解析：ctx.deps 注入优先，否则用静态 import 的只读模块 */
function resolveDeps(ctx) {
  const d = asObject(ctx && ctx.deps);
  return {
    screenDays: typeof d.screenDays === 'function' ? d.screenDays
      : (d.dateScreener && typeof d.dateScreener.screenDays === 'function' ? d.dateScreener.screenDays : DateScreenerModule.screenDays),
    forecast: typeof d.forecast === 'function' ? d.forecast
      : (d.scenarioForecast && typeof d.scenarioForecast.forecast === 'function' ? d.scenarioForecast.forecast : ScenarioForecastModule.forecast),
    remedy: typeof d.remedy === 'function' ? d.remedy
      : (d.doneRemedy && typeof d.doneRemedy.remedy === 'function' ? d.doneRemedy.remedy : DoneRemedyModule.remedy),
    yiji: d.yiji && typeof d.yiji.allEvidence === 'function' ? d.yiji : YijiModule,
    shensha: d.shensha && typeof d.shensha.calculateShensha === 'function'
      ? d.shensha : (typeof d.shensha === 'function' ? d.shensha : ShenshaModule),
    generalTaboo: d.generalTaboo && typeof d.generalTaboo.evaluate === 'function' ? d.generalTaboo : GeneralTabooModule,
    master: typeof d.masterEvaluate === 'function' ? d.masterEvaluate
      : (d.master && typeof d.master.masterEvaluate === 'function' ? d.master.masterEvaluate : MasterModule.masterEvaluate),
    recommend: typeof d.scoreDay === 'function' ? d.scoreDay
      : (d.recommend && typeof d.recommend.scoreDay === 'function' ? d.recommend.scoreDay : RecommendModule.scoreDay),
    fromSolar: typeof d.fromSolar === 'function'
      ? d.fromSolar
      : (d.ZR && typeof d.ZR.fromSolar === 'function' ? d.ZR.fromSolar : calendarDayInfo),
    tables: d.tables || {}
  };
}

/** 静态依赖的顶层 import 可能因运行环境（如未启用 ESM）整体失败，此处仅做防护性兜底 */
const FALLBACK_DEPS = {
  screenDays: () => ({ candidates: [], summary: {}, boundary: BOUNDARY }),
  forecast: () => ({ verdict: '中性', trajectory: {}, timing: {}, advice: [], boundary: BOUNDARY }),
  remedy: () => ({ symbolic: [], practical: [], cautions: [], verify: {}, boundary: BOUNDARY }),
  yiji: { allEvidence: () => [] },
  shensha: { calculateShensha: () => [] },
  generalTaboo: { evaluate: () => ({ items: [] }) },
  master: () => null,
  recommend: () => null,
  fromSolar: null,
  tables: {}
};

function depsFor(ctx) {
  let dep;
  try {
    dep = resolveDeps(ctx);
  } catch (_) {
    dep = { ...FALLBACK_DEPS };
  }
  return dep;
}

/** 从 date-screener 结果里挑高分日聚集时段与低分/硬凶日时段 */
function pickWindows(entries, from, to) {
  const good = entries.filter((e) => e.verdict === '吉' || e.verdict === '可用').sort((a, b) => b.score - a.score);
  const avoid = entries.filter((e) => e.verdict === '忌' || e.score < 58).sort((a, b) => a.score - b.score);
  const windowOf = (list) => {
    if (!list.length) return { from: '', to: '', dates: [] };
    const dates = list.map((e) => e.date).sort();
    return { from: dates[0], to: dates[dates.length - 1], dates };
  };
  // 保证即便没有高分日，也给一个基于候选/入参的保守窗口描述
  const best = windowOf(good);
  const worst = windowOf(avoid);
  if (!best.from && entries.length) {
    const dates = entries.map((e) => e.date).sort();
    best.from = dates[0]; best.to = dates[dates.length - 1]; best.dates = dates.slice(0, 3);
  }
  // 低分/硬凶日不存在时，窗口留空，由 note 说明「未见集中低分」；
  // 不拿整个区间冒充「凶日时段」，避免自相矛盾。
  return { best, worst };
}

/* ============================ 1. 时机建议 timingAdvice ============================ */

const INVEST_AFFAIR = '签约投资';
const INVEST_KEYWORDS = ['投资', '理财', '开户', '基金', '股票', '证券', '入股', '注资', '投钱'];

/** 投资类事项映射：民俗文化层常以「开市 / 交易 / 立券 / 签合同」为投资类事项取象 */
function mapAffairName(raw) {
  const name = String(raw || '').trim();
  if (!name) return '未指定事项';
  if (name === '投资' || name.includes('投资') || INVEST_KEYWORDS.some((k) => name.includes(k))) {
    return INVEST_AFFAIR;
  }
  return name;
}

/**
 * 回答「什么时间适合做某事 / 投资」。
 * @param {object} ctx {question,affairName,from,to,constraints,deps}
 */
export function timingAdvice(ctx = {}) {
  const c = asObject(ctx);
  const dep = depsFor(c);
  const affairName = mapAffairName(c.affairName || c.affairId);
  const from = String(c.from || '');
  const to = String(c.to || '');
  const question = softenDeterminism(String(c.question || `什么时间适合${affairName}？`));

  const screenCtx = {
    affairName,
    from,
    to,
    constraints: asObject(c.constraints),
    deps: asObject(c.deps),
    limit: c.limit || 10
  };

  const screen = safeCall(dep.screenDays, { candidates: [], summary: {} }, screenCtx) || {};
  const rawCandidates = asArray(screen.candidates);
  const candidates = rawCandidates.map((item) => {
    const r = asObject(item);
    const highlights = asArray(r.highlights).map((h) => asObject(h).name).filter(Boolean);
    const warnings = asArray(r.warnings).map((w) => asObject(w).name).filter(Boolean);
    const reason = softenDeterminism([
      r.note ? String(r.note).replace(/[。；]/g, '').trim() : '',
      highlights.length ? `吉象：${highlights.slice(0, 3).join('、')}` : '',
      warnings.length ? `留意：${warnings.slice(0, 3).join('、')}` : ''
    ].filter(Boolean).join('；') || '民俗文化层综合评分，非确定性。');
    return {
      date: String(r.date || ''),
      score: Number.isFinite(r.score) ? r.score : 0,
      verdict: String(r.verdict || '平'),
      reason
    };
  }).filter((c) => c.date);

  const { best, worst } = pickWindows(rawCandidates, from, to);
  const summary = {
    bestWindow: {
      from: best.from,
      to: best.to,
      dates: best.dates,
      note: best.dates.length
        ? `候选评分较高的日子集中在 ${best.from} 至 ${best.to}，民俗文化层示象为相对相宜的时段，可参。`
        : '本区间未见明显高分聚集，宜结合实际条件斟酌（可参）。'
    },
    avoidWindow: {
      from: worst.from,
      to: worst.to,
      dates: worst.dates,
      note: worst.dates.length
        ? `评分偏低或遇硬凶的日子集中在 ${worst.from} 至 ${worst.to}，民俗文化层提示宜留意（可参）。`
        : '本区间未见集中低分或硬凶日，仍宜以现实条件为准（可参）。'
    }
  };

  return {
    question,
    window: { from, to },
    affairName,
    candidates,
    summary,
    boundary: BOUNDARY
  };
}

/* ============================ 2. 项目评估 projectAssessment ============================ */

const DOMAIN_ALIASES = {
  investment: '投资', finance: '金融投资', '金融': '金融投资', '理财': '金融投资',
  tech: '科技', '科技': '科技', it: '科技',
  realestate: '房地产', '房地产': '房地产', '房产': '房地产',
  trade: '贸易', '贸易': '贸易', '商业': '贸易',
  culture: '文化', '文化': '文化', '教育': '教育',
  other: '其他', '其他': '其他'
};
function normalizeDomain(raw) {
  const s = String(raw || '').trim();
  return DOMAIN_ALIASES[s.toLowerCase()] || DOMAIN_ALIASES[s] || s || '未指定';
}

/** 项目/事项 → 用于择日取象的事项名（民俗文化层通说） */
function projectAffairOf(domain, name) {
  const d = String(domain || '');
  if (/投资|金融|理财/.test(d)) return '签约投资';
  if (/贸易|商业/.test(d)) return '交易';
  if (/房地产|房产|工程|建筑/.test(d)) return '动土';
  if (/文化|教育/.test(d)) return '入学';
  if (/签约|合同/.test(name || '')) return '签合同';
  return '交易';
}

/** 把一条证据/神煞/禁忌转成简明理由（去确定性措辞） */
function evidenceReason(source, fallbackText) {
  const s = softenDeterminism(String(source || '').trim());
  return s || softenDeterminism(fallbackText || '民俗文化层通说，流派有异（可参）。');
}

/**
 * 用宜忌 / 神煞 / 禁忌 / 综合裁决给项目多维度打分。
 * @returns {{dimensions:Array, score:number}}
 */
function assessDimensions(ctx, dep, dayInfo, shenshaList, taboo, masterResult) {
  const project = asObject(ctx.project);
  const domain = normalizeDomain(project.domain);
  const affairName = projectAffairOf(domain, project.name);
  const affair = { id: '', name: affairName };
  const dimensionDefs = [
    { name: '时令宜忌', weight: 1, basis: '建除 / 宿曜 / 黄黑道逐事项宜忌（典籍义例）' },
    { name: '神煞示象', weight: 1, basis: '吉神凶煞数量与力度（通书起例）' },
    { name: '一般禁忌', weight: 1, basis: '反支 / 上朔 / 气往亡 / 长短星 / 九丑（协纪卷九）' },
    { name: '综合裁决', weight: 1, basis: '大师级定课链路（文化层梳理）' },
    { name: '加权评分', weight: 1, basis: '智能推荐引擎多维度加权（辅助比较）' }
  ];

  // 1. 宜忌证据
  const ev = asArray(safeCall(dep.yiji.allEvidence, [], dep.tables.yiji, dayInfo, affair));
  const evGood = ev.filter((e) => asObject(e).verdict === '宜');
  const evBad = ev.filter((e) => asObject(e).verdict === '忌');

  // 2. 神煞（只计 scope 为日者；方位煞另作风险提示）
  const ssDay = shenshaList.filter((s) => asObject(s).scope !== '方');
  const goodShen = ssDay.filter((s) => asObject(s).auspicious === '吉');
  const badShen = ssDay.filter((s) => asObject(s).auspicious === '凶');
  const deShen = goodShen.filter((s) => /天德|月德|岁德|天赦|天愿|解神/.test(String(asObject(s).name || '')));
  const bigSha = badShen.filter((s) => /月破|四离|四绝|十恶大败|杨公忌|重丧|日破/.test(String(asObject(s).name || '')));

  // 3. 一般禁忌命中
  const tabooHits = asArray(asObject(taboo).hits);

  // 4. 综合裁决
  let masterText = '';
  if (masterResult) {
    masterText = evidenceReason(masterResult.summary, `裁决「${masterResult.verdict || '中性'}」，文化层梳理。`);
  }

  // 5. 加权评分（recommend.scoreDay 只读调用；无注入引擎时走其保守回退）
  const recommended = safeCall(dep.recommend, null, {}, {
    dayInfo,
    shenshaList,
    affairName,
    tables: dep.tables
  });
  const recScore = recommended && Number.isFinite(recommended.score) ? recommended.score : 62;

  const scoreOf = (base, plus, minus) => Math.max(0, Math.min(100, Math.round(base + plus - minus)));
  const verdictOf = (score) => score >= 75 ? '较宜' : score >= 55 ? '中性' : '留意';

  const dimensions = [
    {
      name: dimensionDefs[0].name,
      score: scoreOf(62, evGood.length * 6, evBad.length * 8),
      verdict: '',
      reason: evidenceReason(
        [ ...evGood.map((e) => evidenceReason(asObject(e).reason || asObject(e).rule, '宜')),
          ...evBad.map((e) => evidenceReason(asObject(e).reason || asObject(e).rule, '忌')) ].join('；'),
        `典籍宜忌：宜${evGood.length}条、忌${evBad.length}条。`
      ),
      basis: dimensionDefs[0].basis
    },
    {
      name: dimensionDefs[1].name,
      score: scoreOf(62, goodShen.length * 4 + deShen.length * 3, badShen.length * 5 + bigSha.length * 15),
      verdict: '',
      reason: evidenceReason(
        `吉神${goodShen.length}位（${goodShen.slice(0, 4).map((s) => asObject(s).name).join('、') || '未显'}）；凶煞${badShen.length}位（${badShen.slice(0, 4).map((s) => asObject(s).name).join('、') || '未显'}）${bigSha.length ? '，其中大煞宜避其锋（可参）' : ''}`,
        '神煞信息不足，此项置信偏低。'
      ),
      basis: dimensionDefs[1].basis
    },
    {
      name: dimensionDefs[2].name,
      score: scoreOf(62, 0, tabooHits.length * 8),
      verdict: '',
      reason: evidenceReason(
        tabooHits.length ? `民俗上留意：${tabooHits.join('、')}（通说，各书有异，可参）` : '未见反支、上朔、气往亡、长短星、九丑等一般禁忌集中命中（可参）。',
        '一般禁忌信息不足。'
      ),
      basis: dimensionDefs[2].basis
    },
    {
      name: dimensionDefs[3].name,
      score: masterResult ? scoreOf(62, /大吉|吉|宜|可用/.test(masterResult.verdict || '') ? 15 : 0,
        /凶|忌|慎用/.test(masterResult.verdict || '') ? 20 : 0) : 62,
      verdict: '',
      reason: masterText || '综合裁决引擎未给出明确信号，按中性处理（可参）。',
      basis: dimensionDefs[3].basis
    },
    {
      name: dimensionDefs[4].name,
      score: recScore,
      verdict: '',
      reason: evidenceReason(
        recommended && recommended.note ? recommended.note : `加权参考分${recScore}，算法辅助比较，不替师承裁决（可参）。`,
        '加权评分引擎未给出明确信号，按中性处理。'
      ),
      basis: dimensionDefs[4].basis
    }
  ];

  for (const d of dimensions) d.verdict = verdictOf(d.score);
  const total = Math.round(dimensions.reduce((s, d) => s + d.score, 0) / dimensions.length);
  return { dimensions, score: total };
}

/** 由评分生成总体裁决：宜参与 / 谨慎 / 不宜（避免确定性措辞） */
function verdictOfScore(score) {
  if (score >= 70) return '宜参与';
  if (score >= 50) return '谨慎';
  return '不宜';
}

/** 内部裁决 → scenario-forecast 使用的吉/凶/中性口径（避免否定词误判） */
function forecastGradeOf(score) {
  const v = verdictOfScore(score);
  return v === '宜参与' ? '吉' : v === '不宜' ? '凶' : '中性';
}

/** 项目类型 → 务实尽调清单 */
function domainAdvice(domain) {
  const d = String(domain || '');
  if (/投资|金融|理财|贸易|商业/.test(d)) {
    return [
      '核对项目方资质、工商登记、财务报表与现金流，完成基本尽调。',
      '把投资金额、退出机制、收益分配与风险承担写进合同，必要时请法律与财务专业人士复核。',
      '设定风险上限与止损/退出预案，避免把全部资金集中于单一项目。'
    ];
  }
  if (/房地产|房产|工程|建筑/.test(d)) {
    return [
      '核对土地/房屋权属、规划许可与施工手续，确认合规前提。',
      '明确工期、付款节点、验收标准与违约责任，保留合同与付款凭证。',
      '必要时请专业人士复查结构与安全，做好过程留痕。'
    ];
  }
  return [
    '核实项目主体、目标与资源条件，确认基本信息真实可查。',
    '把合作范围、权责分工与退出机制落成书面约定。',
    '按阶段设置复盘节点，发现偏差及时沟通调整。'
  ];
}

/** 由神煞/禁忌/宜忌生成具体风险与机会（文化层取象 + 现实提示） */
function buildRiskOpportunity(shenshaList, taboo, evBad, evGood, domain) {
  const risks = [];
  const opportunities = [];

  const badShen = shenshaList.filter((s) => asObject(s).auspicious === '凶');
  const goodShen = shenshaList.filter((s) => asObject(s).auspicious === '吉');
  const directionSha = badShen.filter((s) => asObject(s).scope === '方');
  const bigSha = badShen.filter((s) => /月破|四离|四绝|十恶大败|杨公忌|重丧|日破/.test(String(asObject(s).name || '')));
  const tabooHits = asArray(asObject(taboo).hits);

  if (bigSha.length) {
    risks.push({
      name: '择日硬凶信号', level: '高',
      reason: `民俗通说中${bigSha.slice(0, 3).map((s) => asObject(s).name).join('、')}力较强，示象为时机上宜多留余地（可参）；现实层面请更严格核查前提。`
    });
  } else if (badShen.length) {
    risks.push({
      name: '凶煞示象', level: '中',
      reason: `命中${badShen.slice(0, 3).map((s) => asObject(s).name).join('、') || '若干凶煞'}，民俗示象为过程中易有反复，宜预留缓冲（可参）。`
    });
  }
  if (directionSha.length) {
    risks.push({
      name: '方位神煞提示', level: '低',
      reason: `${directionSha.slice(0, 3).map((s) => `${asObject(s).name}在${asObject(s).value || '某方'}`).join('；')}，民俗上多为方位避忌提示；若涉及选址/坐向可参，不与现实安全标准冲突。`
    });
  }
  if (tabooHits.length) {
    risks.push({
      name: '一般禁忌命中', level: '低',
      reason: `反支/上朔/气往亡等一般禁忌中${tabooHits.join('、')}值日，民俗上提示宜审慎（各书有异，可参）。`
    });
  }
  if (evBad.length) {
    risks.push({
      name: '典籍宜忌偏忌', level: '中',
      reason: `建除/宿曜/黄黑道逐项宜忌中见${evBad.slice(0, 3).map((e) => evidenceReason(asObject(e).rule, '忌')).join('、')}，为文化层不利证据（可参）。`
    });
  }
  if (!risks.length) {
    risks.push({
      name: '信息有限的审慎提示', level: '低',
      reason: '神煞与宜忌层未见集中不利信号，但民俗参考不能替代尽调；现实风险仍以合同、资质与市场数据为准。'
    });
  }

  if (goodShen.length) {
    const des = goodShen.filter((s) => /德|赦|贵|喜|生气|禄|文昌/.test(String(asObject(s).name || '')));
    opportunities.push({
      name: '吉神助力示象',
      reason: `${(des.length ? des : goodShen).slice(0, 4).map((s) => asObject(s).name).join('、')}临日，民俗示象为易得配合与呼应（可参）；现实层面可转化为主动沟通与资源对接。`
    });
  }
  if (evGood.length) {
    opportunities.push({
      name: '典籍宜忌偏宜',
      reason: `建除/宿曜/黄黑道逐项宜忌中见${evGood.slice(0, 3).map((e) => evidenceReason(asObject(e).rule, '宜')).join('、')}，文化层倾向相宜（可参）。`
    });
  }
  opportunities.push({
    name: '现实层面的主动权',
    reason: `无论民俗示象如何，${domain || '本项目'}的成效更取决于尽调质量、条款设计与执行跟进；这些是可主动把握的部分。`
  });

  return { risks: risks.slice(0, 5), opportunities: opportunities.slice(0, 4) };
}

/**
 * 回答「这个项目 / 事情是否值得参与」。
 * @param {object} ctx {project:{name,domain,description},startDate,question,deps}
 */
export function projectAssessment(ctx = {}) {
  const c = asObject(ctx);
  const dep = depsFor(c);
  const project = asObject(c.project);
  const projectName = String(project.name || '某项目');
  const domain = normalizeDomain(project.domain);
  const description = softenDeterminism(String(project.description || ''));

  // 取日信息：起始日 → 当日日期兜底
  const parsed = parseISO(c.startDate) || parseISO(new Date().toISOString().slice(0, 10));
  const y = parsed ? parsed.y : 2026, m = parsed ? parsed.m : 1, d = parsed ? parsed.d : 1;
  const dayInfo = safeCall(dep.fromSolar, null, y, m, d);
  const dayLabel = dayNameOf(dayInfo) || fallbackDayGanzhi(y, m, d);

  // 神煞（只读调用，失败兜底空数组）
  const shenshaList = asArray(safeCall(
    typeof dep.shensha === 'function' ? dep.shensha : dep.shensha.calculateShensha,
    [], dayInfo
  ));

  // 一般禁忌
  const taboo = safeCall(dep.generalTaboo.evaluate, { items: [], hits: [] }, y, m, d) || { items: [], hits: [] };

  // 宜忌证据
  const affairName = projectAffairOf(domain, projectName);
  const ev = asArray(safeCall(dep.yiji.allEvidence, [], dep.tables.yiji, dayInfo, { id: '', name: affairName }));
  const evGood = ev.filter((e) => asObject(e).verdict === '宜');
  const evBad = ev.filter((e) => asObject(e).verdict === '忌');

  // 综合裁决（只读调用）
  const masterResult = safeCall(dep.master, null,
    {}, // 未注入引擎集合 → master 会走保守回退
    { dayInfo, shenshaList, affairName }
  );

  // 维度评分
  const { dimensions, score } = assessDimensions(c, dep, dayInfo, shenshaList, taboo, masterResult);

  // 事态起承转合：复用 scenario-forecast（预测 ctx，fallback）
  const forecastCtx = {
    ...c,
    dayInfo,
    shenshaList,
    affairName,
    grade: forecastGradeOf(score),
    masterResult
  };
  const forecast = safeCall(dep.forecast, {}, forecastCtx) || {};
  const rawTimeline = asObject(forecast.trajectory);
  const timeline = {
    start: evidenceReason(asObject(rawTimeline.start).text, `项目「${projectName}」初起，民俗示象为开局阶段，宜先把前提核实清楚（可参）。`),
    develop: evidenceReason(asObject(rawTimeline.develop).text, '推进过程中吉凶信号相当，宜稳扎稳打并预留缓冲（可参）。'),
    turn: evidenceReason(asObject(rawTimeline.turn).text, '转折点多在补齐材料、确认条款、引入专业意见等人为补足之处（可参）。'),
    result: evidenceReason(asObject(rawTimeline.result).text, '归结为倾向示象，不承诺具体结果；现实成效以尽调与执行为准。')
  };

  // 风险与机会
  const { risks, opportunities } = buildRiskOpportunity(shenshaList, taboo, evBad, evGood, domain);

  // 务实建议（优先于民俗建议）
  const advice = [
    { text: softenDeterminism(`先做尽调：核实「${projectName}」主体资质、财务与市场数据，再谈参与与否。`), priority: '优先' },
    { text: softenDeterminism('把合作范围、投入上限、退出机制与违约责任写入合同，必要时请法律/财务专业人士复核。'), priority: '优先' },
    { text: softenDeterminism('按阶段设置复盘节点，发现偏差及时沟通调整，量力而行。'), priority: '次选' },
    { text: softenDeterminism(`民俗文化层示象（日课${dayLabel}，裁决${verdictOfScore(score)}）仅供心态与时机参考，不替代现实判断。`), priority: '备选' }
  ];
  for (const t of domainAdvice(domain)) advice.push({ text: softenDeterminism(t), priority: '次选' });

  return {
    project: {
      name: projectName,
      domain,
      scale: String(project.scale || (description ? description.slice(0, 40) : '未指定'))
    },
    verdict: verdictOfScore(score),
    score,
    dimensions,
    risks,
    opportunities,
    timeline,
    advice,
    boundary: BOUNDARY
  };
}

/* ============================ 3. 事态展望 eventOutlook ============================ */

/** verdict → developTo（不承诺具体结果） */
function developToOf(verdict) {
  const v = String(verdict || '');
  if (/凶|忌|不宜|慎用/.test(v)) return '需调整';
  if (/吉|宜|可用/.test(v)) return '趋向稳定';
  return '待观察';
}

/** 事件名 → done-remedy 场景 */
function scenarioOf(eventName) {
  const s = String(eventName || '');
  if (/结婚|婚礼|嫁娶|成婚/.test(s)) return '已结婚';
  if (/动工|开工|工程|装修|起造/.test(s)) return '已动工';
  if (/签约|合同|协议|订立/.test(s)) return '已签约';
  return '其他已成事';
}

/** horizon：取 forecast.timing 的 near/mid/far 或 phases，失败给文化层通用范围 */
function buildHorizon(timing, verdict) {
  const t = asObject(timing);
  const phase = (stage, fallback) => {
    const phases = asArray(t.phases);
    const hit = phases.find((p) => asObject(p).stage === stage);
    return evidenceReason(asObject(hit).trigger || asObject(hit).note || asObject(hit).window, fallback);
  };
  const tone = verdict === '凶' ? '宜留意反复并预留缓冲（可参）'
    : verdict === '吉' ? '示象偏顺，宜把手续做实（可参）' : '宜守不宜冒进，静待条件成熟（可参）';
  return {
    near: evidenceReason(t.near || phase('即时', phase('数日', '')), `近期（数日内）：看动静与初步呼应，${tone}。`),
    mid: evidenceReason(t.mid || phase('月内', ''), `中期（月内）：看约定或手续是否落定，${tone}。`),
    far: evidenceReason(t.far || phase('季内', ''), `远期（季内）：看整体是否收束，${tone}。`)
  };
}

/** 合并 done-remedy 的象征性与务实建议 → {text,priority,type}[] */
function mergeRemedies(remedyResult, eventName) {
  const r = asObject(remedyResult);
  const out = [];
  const symbolic = asArray(r.symbolic).slice(0, 3);
  for (const s of symbolic) {
    const o = asObject(s);
    const text = [o.name, o.action, o.meaning].filter(Boolean).map((x) => softenDeterminism(String(x))).join('：');
    if (text) out.push({ text, priority: '次选', type: '象征性' });
  }
  const practical = asArray(r.practical).slice(0, 4);
  for (const p of practical) {
    const o = asObject(p);
    const text = [o.action, o.why ? `（${o.why}）` : ''].filter(Boolean).map((x) => softenDeterminism(String(x))).join('');
    if (text) out.push({ text, priority: /优先/.test(String(o.priority || '')) ? '优先' : '次选', type: '务实' });
  }
  if (!out.length) {
    out.push({
      text: softenDeterminism(`客观回顾「${eventName}」，写下可控与不可控之处，列出可补救的现实步骤逐项推进；民俗象征性缓解不构成因果判断。`),
      priority: '优先', type: '务实'
    });
  }
  const caution = asArray(r.cautions).slice(0, 1).map((x) => softenDeterminism(String(asObject(x).text || ''))).filter(Boolean)[0];
  if (caution) out.push({ text: caution, priority: '备选', type: '务实' });
  return out;
}

/**
 * 回答「已发生之事会发展到何种地步、如何趋吉避凶」。
 * @param {object} ctx {event,startDate,doneDate,deps}
 */
export function eventOutlook(ctx = {}) {
  const c = asObject(ctx);
  const dep = depsFor(c);

  // event 兼容字符串或对象
  const rawEvent = c.event;
  const eventObj = asObject(rawEvent);
  const eventName = String(eventObj.name || (typeof rawEvent === 'string' ? rawEvent : '') || '已发生之事');
  const description = softenDeterminism(String(eventObj.description || c.description || ''));

  const parsed = parseISO(c.startDate || c.doneDate) || parseISO(new Date().toISOString().slice(0, 10));
  const y = parsed ? parsed.y : 2026, m = parsed ? parsed.m : 1, d = parsed ? parsed.d : 1;
  const dayInfo = safeCall(dep.fromSolar, null, y, m, d);

  // 事态推演：复用 scenario-forecast.forecast
  const forecast = safeCall(dep.forecast, {}, {
    ...c,
    dayInfo,
    affairName: eventName,
    ...(typeof rawEvent === 'string' ? {} : rawEvent)
  }) || {};
  const verdict = String(forecast.verdict || '中性');
  const rawTrajectory = asObject(forecast.trajectory);
  const trajectory = {
    start: evidenceReason(asObject(rawTrajectory.start).text, `事体初起，${eventName}已有端倪；民俗示象为开局阶段，宜先核实前提（可参）。`),
    develop: evidenceReason(asObject(rawTrajectory.develop).text, '过程中吉凶信号相当，示象为需借力而行、收窄不确定性（可参）。'),
    turn: evidenceReason(asObject(rawTrajectory.turn).text, '转折点多在补齐材料、确认条款、坦诚沟通等人为补足之处（可参）。'),
    result: evidenceReason(asObject(rawTrajectory.result).text, '归结为倾向示象，不承诺具体结果；现实走向请通过事实核对验证。')
  };

  const horizon = buildHorizon(forecast.timing, verdict);

  // 趋吉避凶：合并 done-remedy 的象征性 + 务实建议
  const remedyResult = safeCall(dep.remedy, {}, {
    scenario: scenarioOf(eventName),
    doneDate: c.doneDate || c.startDate,
    detail: {
      affairName: eventName,
      ...(eventObj.shaList ? { shaList: eventObj.shaList } : {}),
      ...(eventObj.personA ? { personA: eventObj.personA } : {}),
      ...(eventObj.personB ? { personB: eventObj.personB } : {}),
      description
    },
    deps: asObject(c.deps)
  }) || {};
  const remedies = mergeRemedies(remedyResult, eventName);

  return {
    event: {
      name: eventName,
      startDate: String(c.startDate || c.doneDate || ''),
      description
    },
    trajectory,
    developTo: developToOf(verdict),
    horizon,
    remedies,
    boundary: BOUNDARY
  };
}

/* ============================ 导出 ============================ */

export const DecisionAdvisor = {
  timingAdvice,
  projectAssessment,
  eventOutlook,
  boundaryNote,
  BOUNDARY
};

export default DecisionAdvisor;
