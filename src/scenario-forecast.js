/**
 * scenario-forecast.js — 事态推演引擎（民俗文化层的结构化解读，非确定性预测）
 *
 * 把现有碎片（判词 / 白话 / 应期 / 风险 / 综合裁决）串成一条完整链：
 *   精准预测(定性) + 白话详解 + 分阶段应期 + 起承转合的事态走向 + 可参建议。
 *
 * 【边界 · 必须遵守】
 *   事态推演为民俗文化层结构化解读，各流派有异，非确定性预测，不构成现实决策依据。
 *   全文一律用「倾向 / 示象 / 可参」等或然措辞，严禁「必然 / 一定 / 保证」等确定性措辞。
 *   起承转合、应期、生克取象均为文化层通说，注明为通说非权威。
 *
 * 【只新增本文件，不改动任何现有文件】
 *   可只读 import 的现有模块：duanyu / explanation / yingqi / yingqi-precision /
 *   risk-audit / master / calendar。这些模块多数依赖 loadData / loadTables 注入，
 *   本模块只调用其纯函数接口，且全部以 try/catch 包裹；缺依赖时用内置简化逻辑兜底，
 *   不抛错。ctx.deps 可显式注入依赖（便于测试与多实现替换）。
 */

import * as DuanyuMod from './duanyu.js';
import * as ExplanationMod from './explanation.js';
import * as YingqiMod from './yingqi.js';
import * as YingqiPrecisionMod from './yingqi-precision.js';
import * as RiskAuditMod from './risk-audit.js';
import * as MasterMod from './master.js';

/** 统一边界声明（所有返回都必须带，且 explainVerdict 末尾也会附上） */
export const BOUNDARY = '事态推演为民俗文化层结构化解读，各流派有异，非确定性预测，不构成现实决策依据';

export function boundaryNote() {
  return BOUNDARY;
}

/* ============================ 通用小工具（自包含、不抛错） ============================ */

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const GAN_SET = new Set(GAN);
const ZHI_SET = new Set(ZHI);

const asObject = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const asArray = (v) => (Array.isArray(v) ? v : []);

/** 取地支字：兼容单字 / 干支串（末字） / {zhi,zi,name} 对象 / 索引数字 */
function zhiChar(x) {
  if (x == null) return '';
  if (typeof x === 'number') return ZHI[((x % 12) + 12) % 12] || '';
  if (typeof x === 'object') {
    if (x.zhi != null) return zhiChar(x.zhi);
    if (x.zi != null) return zhiChar(x.zi);
    if (typeof x.name === 'string') return zhiChar(x.name);
    return '';
  }
  const s = String(x).trim();
  if (!s) return '';
  const ch = s.slice(-1);
  return ZHI_SET.has(ch) ? ch : '';
}

/** 取天干字：兼容单字 / 干支串（首字） / {gan,gi,name} 对象 / 索引数字 */
function ganChar(x) {
  if (x == null) return '';
  if (typeof x === 'number') return GAN[((x % 10) + 10) % 10] || '';
  if (typeof x === 'object') {
    if (x.gan != null) return ganChar(x.gan);
    if (x.gi != null) return ganChar(x.gi);
    if (typeof x.name === 'string') return ganChar(x.name);
    return '';
  }
  const s = String(x).trim();
  if (!s) return '';
  const ch = s[0];
  return GAN_SET.has(ch) ? ch : '';
}

/** 从 dayInfo 取日柱干支（兼容 ZR.fromSolar 结果与简化对象 / 干支串） */
function dayPillarOf(dayInfo) {
  if (!dayInfo) return { gan: '', zhi: '', name: '' };
  if (typeof dayInfo === 'string') {
    const s = dayInfo.trim();
    return { gan: ganChar(s[0]), zhi: zhiChar(s.slice(-1)), name: s };
  }
  const p = (dayInfo.ganzhi && dayInfo.ganzhi.day) || dayInfo.dayPillar || dayInfo.dayGanzhi || dayInfo;
  if (typeof p === 'string') return dayPillarOf(p);
  const o = asObject(p);
  const gan = ganChar(o.gan != null ? o.gan : o.gi) || ganChar(o.name);
  const zhi = zhiChar(o.zhi != null ? o.zhi : o.zi) || zhiChar(o.name);
  return { gan, zhi, name: o.name || (gan && zhi ? gan + zhi : '') };
}

/** 神煞名（字符串或对象） */
function shenName(s) {
  if (s == null) return '';
  if (typeof s === 'string') return s.trim();
  const o = asObject(s);
  return String(o.name || o.label || o.title || o.id || '').trim();
}

/** 神煞吉凶判定：优先明确字段，其次名称关键词（民俗文化层关键词近似） */
function shenVerdict(s) {
  const o = asObject(s);
  const raw = o.auspicious || o.verdict || o.level || o.result || '';
  const field = String(raw).trim();
  if (/吉|宜/.test(field)) return '吉';
  if (/凶|忌/.test(field)) return '凶';
  const name = shenName(s);
  if (DE_SHEN_WORDS.some((w) => name.includes(w))) return '吉';
  if (DA_SHA_WORDS.some((w) => name.includes(w))) return '凶';
  if (/吉|喜|德|贵|天赦|生气|三合|六合/.test(name)) return '吉';
  if (/凶|煞|破|刑|冲|害|死|墓|耗|败|忌|祸/.test(name)) return '凶';
  return '中性';
}

/** 结果等级 → 吉/凶/中性 归一化（master 返回「大吉/吉/可用/慎用/忌」等） */
function verdictOf(v) {
  const s = String(v == null ? '' : v);
  if (/大吉|吉|宜|可用/.test(s)) return '吉';
  if (/大凶|凶|忌|不可用/.test(s)) return '凶';
  return '中性';
}

const DE_SHEN_WORDS = ['天德', '月德', '岁德', '天赦', '天愿', '天喜', '生气', '解神', '除神'];
const DA_SHA_WORDS = ['月破', '四离', '四绝', '十恶大败', '杨公忌', '重丧', '岁破', '日破'];

/* ---------- 精细化辅助：事项验证点 / 阶段化留意与行动 ---------- */

/**
 * 事项 → 贴近现实的验证点（民俗文化层的「看什么」示象，非对结果的承诺）。
 * 用于 near / mid / far 的「何时验证什么」描述，按 affairName 定制。
 * 每项：{ early: 数日内看什么, mid: 月内看什么, late: 季内看什么 }
 */
const AFFAIR_VALIDATION = {
  嫁娶: { early: '媒约是否回应、双方家长是否松口', mid: '婚期/聘礼/喜帖是否敲定', late: '婚礼筹备与双方家庭是否磨合到位' },
  结婚: { early: '媒约是否回应、双方是否回应', mid: '婚期与聘礼是否敲定', late: '婚礼筹备与家庭磨合是否到位' },
  婚嫁: { early: '媒约是否回应、双方是否回应', mid: '婚期与聘礼是否敲定', late: '婚礼筹备与家庭磨合是否到位' },
  订婚: { early: '对方是否回应订婚意向', mid: '聘礼与订婚日期是否敲定', late: '婚约是否稳定推进' },
  签合同: { early: '对方是否回复、条款是否有异议', mid: '条款是否谈妥、是否回签', late: '款项是否到账、合同是否履行' },
  合同: { early: '对方是否回复、条款是否有异议', mid: '条款是否谈妥、是否回签', late: '款项是否到账、合同是否履行' },
  签约: { early: '对方是否回复、条款是否有异议', mid: '条款是否谈妥、是否回签', late: '款项是否到账、合同是否履行' },
  求职: { early: '简历是否通过、有无面试通知', mid: '面试结果或 offer 是否下来', late: '入职与岗位是否稳定' },
  面试: { early: '是否收到面试通知', mid: '面试结果或 offer 是否下来', late: '入职与岗位是否稳定' },
  出行: { early: '行程是否确认、票务是否落实', mid: '旅途是否平顺、有无改期', late: '往返是否如期、有无后续安排' },
  旅游: { early: '行程是否确认、票务是否落实', mid: '旅途是否平顺、有无改期', late: '往返是否如期、有无后续安排' },
  搬家: { early: '车辆与人手是否约好', mid: '物品是否安顿妥当', late: '新居生活是否步入正轨' },
  动土: { early: '动土时机与手续是否确认', mid: '工程是否按计划推进', late: '结构是否稳固、后续工序是否衔接' },
  安葬: { early: '动土/下葬时机与坟地手续是否确认', mid: '下葬仪式是否如期完成', late: '坟地是否安稳、后人是否安宁' },
  造葬: { early: '动土/下葬时机是否确认', mid: '工程与仪式是否如期', late: '坟地是否安稳、后续是否顺遂' },
  修造: { early: '动土时机与施工手续是否确认', mid: '工程是否按计划推进', late: '房屋是否安稳、后续是否顺遂' },
  开业: { early: '开业日期与筹备是否确认', mid: '客流与口碑是否起来', late: '经营是否步入稳定' },
  交易: { early: '对方是否回应、价格是否谈拢', mid: '合同与款项是否交割', late: '交易是否完成、有无后续纠纷' }
};

const DEFAULT_VALIDATION = { early: '相关方是否回应、有无初步动静', mid: '约定或手续是否落定', late: '整体是否收束、结果是否平稳' };

/** 取该事项的验证点（支持名称包含匹配，如「签合同（张三）」） */
function validationOf(affairName) {
  if (!affairName) return DEFAULT_VALIDATION;
  const name = String(affairName);
  if (AFFAIR_VALIDATION[name]) return AFFAIR_VALIDATION[name];
  for (const k of Object.keys(AFFAIR_VALIDATION)) if (name.includes(k)) return AFFAIR_VALIDATION[k];
  return DEFAULT_VALIDATION;
}

/** 把数组收束为 1–3 条字符串（去空、去重） */
function packWatch(items) {
  const seen = new Set();
  const out = [];
  for (const s of asArray(items)) {
    const t = String(s || '').trim();
    if (t && !seen.has(t)) { seen.add(t); out.push(t); }
    if (out.length >= 3) break;
  }
  return out;
}

/** 阶段置信说明：等级 + 理由（一律或然措辞） */
function stageConfidence(level, why) {
  return `${level}：${why}`;
}

/* ============================ 依赖调用（缺依赖时优雅兜底） ============================ */

function dep(ctx, name) {
  const d = asObject(ctx && ctx.deps);
  if (d[name]) return d[name];
  return null;
}

/** 尝试调用注入依赖或 import 模块的某个同名方法，失败返回 null */
function tryCall(mod, name, ...args) {
  if (!mod) return null;
  try {
    const fn = typeof mod === 'function' ? mod : mod[name];
    if (typeof fn !== 'function') return null;
    return fn(...args) ?? null;
  } catch (_) {
    return null;
  }
}

/** 取 yingqi 关系：优先注入 deps.yingqi.relationOfBranch，其次内置表 */
function relationOf(a, b, ctx) {
  const yq = dep(ctx, 'yingqi') || YingqiMod;
  const r = tryCall(yq, 'relationOfBranch', a, b);
  if (r) return r;
  const liuhe = [['子', '丑'], ['寅', '亥'], ['卯', '戌'], ['辰', '酉'], ['巳', '申'], ['午', '未']];
  const sanhe = [['申', '子', '辰'], ['亥', '卯', '未'], ['寅', '午', '戌'], ['巳', '酉', '丑']];
  const chong = [['子', '午'], ['丑', '未'], ['寅', '申'], ['卯', '酉'], ['辰', '戌'], ['巳', '亥']];
  const pair = (list) => list.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
  if (pair(liuhe)) return '六合';
  if (a !== b && sanhe.some((g) => g.includes(a) && g.includes(b))) return '三合';
  if (pair(chong)) return '冲';
  return null;
}

/** 用 yingqi-precision 取时辰级窗口；失败时用内置简化窗口兜底 */
function getWindows(ctx, day) {
  // ctx.yingqiWindows 可由调用方直接给成品
  if (Array.isArray(ctx.yingqiWindows)) return normalizeWindows(ctx.yingqiWindows);
  const yp = dep(ctx, 'yingqiPrecision') || YingqiPrecisionMod;
  const r = tryCall(yp, 'preciseWindows', ctx);
  if (r && Array.isArray(r.windows) && r.windows.length) return normalizeWindows(r.windows);
  return fallbackWindows(day);
}

/** 统一窗口字段：{type, from, to, zhi, reason, confidence} */
function normalizeWindows(list) {
  return asArray(list).map((w) => {
    const o = asObject(w);
    return {
      type: String(o.type || '时辰窗口'),
      from: String(o.from || ''),
      to: String(o.to || ''),
      zhi: zhiChar(o.zhi),
      reason: String(o.reason || ''),
      confidence: String(o.confidence || '中')
    };
  }).filter((w) => w.reason || w.zhi);
}

/** 无精准引擎时的兜底时辰窗口（简化，仅示象） */
function fallbackWindows(day) {
  const out = [];
  const push = (type, zhi, reason, confidence) => {
    const r = SHICHEN_RANGE[zhi];
    if (r) out.push({ type, from: r.from, to: r.to, zhi, reason, confidence, note: r.crossDay ? '子时跨日' : '按北京时间（东八区）' });
  };
  // 吉象：日支六合/三合之支所临时辰，示象「和合、呼应」
  if (day.zhi) {
    const he = { 子: '丑', 丑: '子', 寅: '亥', 亥: '寅', 卯: '戌', 戌: '卯', 辰: '酉', 酉: '辰', 巳: '申', 申: '巳', 午: '未', 未: '午' };
    if (he[day.zhi]) push('应事窗口', he[day.zhi], `日支${day.zhi}与${he[day.zhi]}六合，合神临时，民俗示象为和合呼应（简化口径）。`, '中');
    const sanhe = [['申', '子', '辰'], ['亥', '卯', '未'], ['寅', '午', '戌'], ['巳', '酉', '丑']];
    const g = sanhe.find((x) => x.includes(day.zhi));
    if (g) {
      const t = g.find((x) => x !== day.zhi);
      push('吉时窗口', t, `日支${day.zhi}属${g.join('')}三合局，${t}时为局中牵引之时，示象众人合力（简化口径）。`, '低');
    }
    const chong = { 子: '午', 午: '子', 丑: '未', 未: '丑', 寅: '申', 申: '寅', 卯: '酉', 酉: '卯', 辰: '戌', 戌: '辰', 巳: '亥', 亥: '巳' };
    if (chong[day.zhi]) push('避忌时辰', chong[day.zhi], `时支冲日支${day.zhi}，示象动荡反复，可参避忌（简化口径）。`, '低');
  }
  if (!out.length) {
    push('吉时窗口', '卯', '未得日课干支时，姑以卯时（日出、气清）作文化层参考起点，非定法。', '低');
  }
  return out.sort((a, b) => ({ 应事窗口: 0, 吉时窗口: 1, 避忌时辰: 2 }[a.type] - { 应事窗口: 0, 吉时窗口: 1, 避忌时辰: 2 }[b.type]));
}

const SHICHEN_RANGE = {
  子: { from: '23:00', to: '01:00', crossDay: true }, 丑: { from: '01:00', to: '03:00' },
  寅: { from: '03:00', to: '05:00' }, 卯: { from: '05:00', to: '07:00' },
  辰: { from: '07:00', to: '09:00' }, 巳: { from: '09:00', to: '11:00' },
  午: { from: '11:00', to: '13:00' }, 未: { from: '13:00', to: '15:00' },
  申: { from: '15:00', to: '17:00' }, 酉: { from: '17:00', to: '19:00' },
  戌: { from: '19:00', to: '21:00' }, 亥: { from: '21:00', to: '23:00' }
};

/* ============================ 1. 综合定性 ============================ */

/**
 * 定性依据：grade / masterResult.verdict / 神煞吉凶数量 / （可选）风险审计 / 规则包
 * 证据越多置信越高，但最高只到「高」，不宣称 100%。
 */
function decideVerdict(ctx, ss, mr, audit) {
  const gradeV = verdictOf(ctx.grade);
  const good = ss.filter((s) => shenVerdict(s) === '吉').length;
  const bad = ss.filter((s) => shenVerdict(s) === '凶').length;
  const scoreboard = { 吉: 0, 凶: 0, 中性: 0 };
  if (gradeV !== '中性') scoreboard[gradeV] += 2; // grade 权重较高
  if (mr) scoreboard[verdictOf(mr.verdict)] += 2;
  if (bad > good) scoreboard['凶'] += 1;
  else if (good > bad) scoreboard['吉'] += 1;

  // 风险审计（若存在）作为额外证据
  if (audit && audit.verdict === '不可用') scoreboard['凶'] += 2;
  else if (audit && audit.verdict === '可用') scoreboard['吉'] += 1;

  // 规则包（各派并列）作为弱证据
  for (const p of asArray(ctx.packResults)) {
    const v = verdictOf(asObject(p).verdict);
    if (v !== '中性') scoreboard[v] += 0.5;
  }

  const verdict = scoreboard['吉'] > scoreboard['凶'] ? '吉'
    : scoreboard['凶'] > scoreboard['吉'] ? '凶' : '中性';

  // 置信度：独立证据类别数（grade / master / 神煞 / 风险 / 规则包）
  let evidence = 0;
  if (gradeV !== '中性') evidence += 1;
  if (mr) evidence += 1;
  if (ss.length) evidence += 1;
  if (audit && audit.verdict && audit.verdict !== '不适用') evidence += 1;
  if (asArray(ctx.packResults).length) evidence += 1;
  const confidence = evidence >= 4 ? '高' : evidence >= 2 ? '中' : '低';

  return { verdict, confidence, scoreboard };
}

/* ============================ 2. 白话详解 ============================ */

/** 把判定术语翻成白话，并逐条说明「是什么 + 为什么这样判」 */
function buildPlain(ctx, ss, mr, v) {
  const details = [];
  // layer 归属阶段：起/承/转/合/总；depth 简要分层说明，使条目可归类、条理更清晰。
  const add = (term, plain, why, layer = '总', depth = '') => details.push({ term, plain, why, layer, depth });

  const gradeV = verdictOf(ctx.grade);
  if (gradeV !== '中性') {
    add(`综合等级「${ctx.grade}」`,
      gradeV === '吉' ? '传统口径倾向认为此日对这件事比较合适。' : '传统口径倾向提示此日有不利信号。',
      `来自日课筛选的等级判定（${ctx.grade}）；等级是各流派加减后的展示口径，并非定论。`,
      '总', '先给出整体倾向，作为后续起承转合各阶段的基调。');
  }

  if (ctx.affairName) {
    add(`事项「${ctx.affairName}」`,
      '推演围绕你选定的这件事展开，换一件事口径会不同。',
      '择日讲究「事项对应」，同一日对不同事项宜忌有别，故先锁定事项再谈吉凶。',
      '起', '锁定事项是起点的第一步，后续验证点都围绕这件事展开。');
  }

  const good = ss.filter((s) => shenVerdict(s) === '吉');
  const bad = ss.filter((s) => shenVerdict(s) === '凶');
  for (const s of good.slice(0, 4)) {
    const o = asObject(s);
    add(shenName(s) || '吉神',
      o.gloss || '传统视为带来助力的吉象，示象为有贵人、有喜庆或事情易有呼应。',
      o.desc || `按通书起例，此神属吉神一类；本案命中${o.value ? '（' + o.value + '）' : ''}，故计入有利证据。`,
      '承', '吉神是「承」阶段的有利依据，示象过程中易得助力与呼应。');
  }
  for (const s of bad.slice(0, 4)) {
    const o = asObject(s);
    add(shenName(s) || '凶煞',
      o.gloss || '传统视为带来阻力的凶象，示象为易有波折、反复或需防患。',
      o.desc || `按通书起例，此煞属凶煞一类；本案命中${o.value ? '（' + o.value + '）' : ''}，故计入不利证据。`,
      '承', '凶煞是「承」阶段的阻力依据，示象过程中可能有反复需预留缓冲。');
  }
  if (!ss.length) {
    add('神煞信息', '本案未提供神煞明细，故吉凶数量这一项未能参与判断。', '缺项时按「不适用」处理，不以「无神煞即吉」论；故置信度相应下调。',
      '承', '缺项时按「不适用」处理，相关阶段的判断置信度相应下调。');
  }

  if (mr) {
    const mv = verdictOf(mr.verdict);
    add(`大师定课裁决「${mr.verdict}」`,
      mv === '吉' ? '完整定课流程倾向给出正面结论。' : mv === '凶' ? '完整定课流程倾向给出避开信号。' : '完整定课流程未给出明确倾向，属可斟酌。',
      `综合九步链路（大煞/德神/课格/造命等）得出：${String(mr.summary || '').slice(0, 60)}；属文化层梳理，供参考。`,
      '总', '定课裁决综合多步流程，是对整体倾向的加权参考。');
  }

  // 引用 explanation.js 的术语词典作补充白话（缺依赖时跳过）
  const exp = dep(ctx, 'explanation') || ExplanationMod;
  const ex = tryCall(exp, 'explain', { ...ctx, verdict: ctx.grade || '' });
  if (ex && Array.isArray(ex.sections)) {
    for (const sec of ex.sections) {
      for (const it of asArray(sec.items).slice(0, 1)) {
        if (!it || !it.term) continue;
        add(it.term, it.plain || '', it.why || '传统通例，原文待考，流派有异。',
          '转', '术语词典补充，多在转折讨论时用来说明条件变化。');
      }
    }
  }

  // 判词断语：有依赖和数据时取成品断语作为白话素材；缺省不引入任何编造文本
  const dy = dep(ctx, 'duanyu') || DuanyuMod;
  const dyText = (() => {
    if (!ctx.affairId && !ctx.deps?.duanyuTables) return '';
    const r = tryCall(dy, 'generate', ctx.affairId || '', ctx.category || '', ctx.grade || '', { affairName: ctx.affairName }, ctx.deps?.duanyuTables);
    return r && r.text ? String(r.text) : '';
  })();
  if (dyText) add('判词断语', dyText, '为该事项按等级 prepared 的传统断语话术；属文化层表达，非对具体结果的承诺。',
    '合', '判词断语是收束时的文化层话术，提示结果倾向而非承诺。');

  const summaryMap = {
    吉: `综合看，本案倾向偏有利：${good.length}个吉神对${bad.length}个凶煞，等级与裁决信号相容；若再配合有利时辰与方位，更为稳妥（可参）。`,
    凶: `综合看，本案倾向需谨慎：${bad.length}个凶煞对${good.length}个吉神，存在不利信号；传统口径多建议另择或至少避开相关时辰（可参）。`,
    中性: `综合看，本案倾向平常：吉凶信号相当或资料不足，未见明显大凶亦无突出吉象，可按实际情况斟酌（可参）。`
  };
  const summary = summaryMap[v.verdict];
  details.push({
    term: '综合结论', plain: summary,
    why: '把定性、神煞比例与时辰窗口合并后的整体说法，供通盘参考（可参）。',
    layer: '总', depth: '总览全局，把起承转合各阶段的信号收束为一句整体倾向。'
  });
  return { summary, details };
}

/* ============================ 3. 分阶段应期 ============================ */

/** near / mid / far 用三合/六合/冲日支的民俗通说给范围（标注简化） */
function buildTiming(ctx, day, windows) {
  const zhi = day.zhi;
  const parts = [];
  const he = { 子: '丑', 丑: '子', 寅: '亥', 亥: '寅', 卯: '戌', 戌: '卯', 辰: '酉', 酉: '辰', 巳: '申', 申: '巳', 午: '未', 未: '午' };
  const chong = { 子: '午', 午: '子', 丑: '未', 未: '丑', 寅: '申', 申: '寅', 卯: '酉', 酉: '卯', 辰: '戌', 戌: '辰', 巳: '亥', 亥: '巳' };
  const sanhe = [['申', '子', '辰'], ['亥', '卯', '未'], ['寅', '午', '戌'], ['巳', '酉', '丑']];
  const g = sanhe.find((x) => x.includes(zhi));

  if (zhi && he[zhi]) parts.push(`日支${zhi}与${he[zhi]}六合，民俗通说主和合呼应，近期多在这些地支值日/值时见动静`);
  if (g) parts.push(`日支${zhi}属${g.join('')}三合局，通说主众人合力、事须酝酿，端倪多在局中支值日时显现`);
  if (zhi && chong[zhi]) parts.push(`日支${zhi}冲${chong[zhi]}，通说主动荡变数，冲日前后宜防反复`);
  const basis = parts.length
    ? `按六合/三合/冲日支的民俗通说简化取象：${parts.join('；')}。`
    : '日课干支不足，仅给通用文化层范围（三日看动静、一月看进展、一季看结果）。';

  const goodW = windows.filter((w) => w.type !== '避忌时辰');
  const first = goodW.find((w) => w.type === '应事窗口' && w.confidence === '高') || goodW[0] || null;
  const immediate = first
    ? `近期（时辰级）：${first.zhi}时（${first.from}–${first.to}）示象为${first.type}${first.reason ? '，' + first.reason.slice(0, 24) : ''}。`
    : '近期（时辰级）：本日未见明确吉时窗口，宜另择时辰；此为文化层示象，非定法。';

  // 精细化：在保留四个字符串字段的前提下，新增结构化 phases 数组，
  // 每个阶段给出「时段 / 触发验证信号 / 依据 / 留意点 / 注」，验证点按事项定制。
  const val = validationOf(ctx.affairName);
  const wLabel = first ? `${first.zhi}时（${first.from}–${first.to}）` : '本日吉时未显';
  const hePart = zhi && he[zhi] ? `日支${zhi}与${he[zhi]}六合` : '';
  const sanhePart = g ? `日支${zhi}属${g.join('')}三合局` : '';
  const chongPart = zhi && chong[zhi] ? `日支${zhi}冲${chong[zhi]}` : '';
  const relParts = [hePart, sanhePart, chongPart].filter(Boolean);
  const relEvidence = relParts.length
    ? `按六合/三合/冲的民俗通说：${relParts.join('；')}，示象不同时间的呼应、合力与反复（简化口径）。`
    : '日课干支不足，仅给通用文化层范围（三日看动静、一月看进展、一季看结果）。';

  const phases = [
    {
      stage: '即时',
      window: first ? `本日${wLabel}` : '本日（吉时未显，宜另择时辰）',
      trigger: first ? `观察${wLabel}前后是否有初步呼应（${val.early}）` : `观察本日是否有初步动静（${val.early}）`,
      evidence: first ? `${first.type}：${first.reason || '时辰示象'}` : '本日未见明确吉时窗口，姑以时辰级示象作参考（非定法）。',
      watch: packWatch([`${val.early}是否初见端倪`, first ? `${wLabel}前后的即时反应` : '吉时未显，宜稳行勿急']),
      note: immediate
    },
    {
      stage: '数日',
      window: '三日左右看动静、七日左右看进展',
      trigger: `近几日重点看：${val.early}`,
      evidence: hePart ? `${hePart}，六合主和合呼应，通说主近期见动静（简化口径）。` : `${relEvidence} 近期三日看动静、七日看进展。`,
      watch: packWatch([val.early, '消息回复是否及时', '有无临时变动信号']),
      note: `数日内：以三日左右看动静、七日左右看进展（${basis}）+ 简化口径，非确定性。`
    },
    {
      stage: '月内',
      window: '约一月内',
      trigger: `月内重点看：${val.mid}`,
      evidence: sanhePart ? `${sanhePart}，三合主众人合力、事须酝酿，通说主月内渐有眉目（简化口径）。` : `${relEvidence} 月内看条款/媒约/手续是否落定。`,
      watch: packWatch([val.mid, '约定或手续是否落定', '配合方是否到位']),
      note: `月内：约一月内看条款/媒约/手续等是否落定（${basis}）+ 简化口径，非确定性。`
    },
    {
      stage: '季内',
      window: '约一季内',
      trigger: `季内重点看：${val.late}`,
      evidence: chongPart ? `${chongPart}，冲主动荡变数，通说主需防反复后再稳（简化口径）。` : `${relEvidence} 季内看整体推移与结果是否平稳。`,
      watch: packWatch([val.late, '整体是否收束', '有无后续反复']),
      note: `季内：约一季内看整体推移与结果是否圆满（${basis}）+ 简化口径，非确定性。`
    }
  ];

  return {
    immediate,
    near: `数日内：以三日左右看动静、七日左右看进展（${basis}）+ 简化口径，非确定性。`,
    mid: `月内：约一月内看条款/媒约/手续等是否落定（${basis}）+ 简化口径，非确定性。`,
    far: `季内：约一季内看整体推移与结果是否圆满（${basis}）+ 简化口径，非确定性。`,
    phases,
    windows
  };
}

/* ============================ 4. 起承转合事态走向 ============================ */

/**
 * 用「当下神煞示象 + 吉凶比例/生克 + 德神解凶/大煞否决/贵登天门」的文化层通说推演，
 * 明确为文化层取象，非三传真实排盘结论。
 */
function buildTrajectory(ctx, day, ss, v, windows) {
  const good = ss.filter((s) => shenVerdict(s) === '吉');
  const bad = ss.filter((s) => shenVerdict(s) === '凶');
  const firstGod = good[0] || bad[0] || null;
  const dayLabel = day.name || (day.gan + day.zhi) || '本日';
  const affair = ctx.affairName || '所择事项';
  const val = validationOf(ctx.affairName);

  // 吉神/凶煞名单，供 basis 具体化（哪条神煞得出的判断）
  const goodNames = good.map((s) => shenName(s)).filter(Boolean);
  const badNames = bad.map((s) => shenName(s)).filter(Boolean);
  const goodLabel = goodNames.length ? goodNames.join('、') : '吉神未显';
  const badLabel = badNames.length ? badNames.join('、') : '凶煞未显';

  // 起：当下日课与首现吉凶神
  const startText = firstGod
    ? `事体初起，${shenName(firstGod)}临日（${dayLabel}），示象为${shenVerdict(firstGod) === '吉' ? '开局有助力、事情易有呼应' : '开局即有阻力信号，宜先做足准备'}。`
    : `事体初起，${dayLabel}未见显著吉凶神临日，示象为开局平顺、无特殊助力也无明显阻拦。`;
  const startSignal = firstGod
    ? `开局${shenVerdict(firstGod) === '吉' ? '有助力' : '见阻力'}，${shenName(firstGod)}临日。`
    : '开局平顺，未见特殊吉凶信号。';
  const startBasis = firstGod
    ? `依据首现神煞「${shenName(firstGod)}」（${shenVerdict(firstGod)}）与日课${dayLabel}取象。`
    : `依据日课${dayLabel}未见显著吉凶神临日取象。`;
  const start = {
    text: startText,
    note: '「起」取当下日课与首现吉凶神，为文化层取象通说，非三传排盘定论。',
    signal: startSignal,
    basis: startBasis,
    watch: packWatch([
      `${affair}起步阶段的初步动静`,
      firstGod && shenVerdict(firstGod) === '凶' ? '开局阻力信号是否显现' : '开局呼应是否出现',
      val.early
    ]),
    actions: packWatch([
      firstGod && shenVerdict(firstGod) === '凶' ? '先做足准备、核实前提再启动' : '借开局呼应之势启动关键第一步',
      `确认${affair}的参与方与基本条件`
    ]),
    confidence: stageConfidence('中', `起阶段主要看首现神煞与日课，${ss.length ? '有神煞明细可依' : '本次缺神煞明细，仅按日课取象'}，置信有限。`)
  };

  // 承：看吉凶比例与生克，示象过程平顺/有阻/需借力
  const rel = day.zhi && ctx.masterYearZhi ? relationOf(day.zhi, ctx.masterYearZhi, ctx) : null;
  const relText = rel === '六合' ? '六合（和合呼应）' : rel === '三合' ? '三合（众人合力）' : rel === '冲' ? '相冲（内有变动）' : '无明显合冲关系';
  let developText;
  let developSignal;
  let developBasis;
  let developWatch;
  let developActions;
  if (bad.length > good.length) {
    developText = '过程中凶象多于吉象，示象为推进有阻、易反复，宜稳扎稳打并预留缓冲。';
    developSignal = '推进有阻、易反复，宜稳扎稳打。';
    developBasis = `依据凶煞多于吉神（凶${bad.length}：吉${good.length}，凶煞${badLabel}），且日支与命主${relText}。`;
    developWatch = ['阻力是否集中爆发', '有无反复或临时变动', val.mid];
    developActions = ['稳扎稳打、预留时间与资源缓冲', '遇阻时先核对凭证与条款再推进'];
  } else if (good.length > bad.length) {
    if (rel === '六合' || rel === '三合') {
      developText = `过程中吉象占优，且日支与命主${rel === '六合' ? '六合' : '三合'}，示象为大体平顺、易得人或事配合。`;
      developSignal = `吉象占优，日支与命主${rel === '六合' ? '六合' : '三合'}，易得配合。`;
      developBasis = `依据吉神多于凶煞（吉${good.length}：凶${bad.length}，吉神${goodLabel}），且日支${day.zhi || '—'}与命主${relText}，示象借力有条件。`;
      developWatch = ['借力时机是否出现', '配合方是否到位', val.mid];
      developActions = ['确认中间人/引荐是否落实', '补齐材料、把配合条款写明'];
    } else if (rel === '冲') {
      developText = '过程中吉象占优但日支与命主相冲，示象为表面顺、内里有变动，宜防中途生枝。';
      developSignal = '表面顺、内里有变动，宜防中途生枝。';
      developBasis = `依据吉神多于凶煞（吉${good.length}：凶${bad.length}，吉神${goodLabel}），但日支与命主${relText}，示象外顺内动。`;
      developWatch = ['表面顺利下的变动苗头', '中途是否生枝', val.mid];
      developActions = ['关键步骤双重确认', '预留备选方案以防中途变动'];
    } else {
      developText = '过程中吉象占优，示象为过程较平顺；若遇阻滞多可借力化解（可参）。';
      developSignal = '吉象占优，过程较平顺，阻滞多可借力化解。';
      developBasis = `依据吉神多于凶煞（吉${good.length}：凶${bad.length}，吉神${goodLabel}），日支与命主${relText}。`;
      developWatch = ['过程是否维持平顺', '遇阻时是否有可借之力', val.mid];
      developActions = ['遇阻时借凭证/中间人化解', '按既定节奏推进关键步骤'];
    }
  } else {
    developText = '过程中吉凶相当，示象为需借力而行：靠条款、凭证、中间人等把不确定性收窄（可参）。';
    developSignal = '吉凶相当，需借力而行、收窄不确定性。';
    developBasis = `依据吉神与凶煞数量相当（吉${good.length}：凶${bad.length}，吉神${goodLabel}／凶煞${badLabel}），日支与命主${relText}。`;
    developWatch = ['借力条件是否具备', '条款/凭证/中间人是否落实', val.mid];
    developActions = ['把口头约定落成书面条款', '找中间人或凭证把不确定性收窄'];
  }
  const develop = {
    text: developText,
    note: '「承」按吉凶神比例与日支-命主生克取象，为民俗通说简化，流派有异。',
    signal: developSignal,
    basis: developBasis,
    watch: packWatch(developWatch),
    actions: packWatch(developActions),
    confidence: stageConfidence(ss.length ? '中' : '低', `承阶段依据吉凶比例${ss.length ? '与命主合冲关系' : '（本次缺神煞明细，比例不可依）'}取象，属简化口径。`)
  };

  // 转：德神解凶 / 大煞否决 / 贵登天门 → 何时何事为转机
  const hasDe = good.some((s) => DE_SHEN_WORDS.some((w) => shenName(s).includes(w)));
  const hasBig = bad.some((s) => DA_SHA_WORDS.some((w) => shenName(s).includes(w)));
  const hasGui = windows.some((w) => w.type === '应事窗口' || /贵登天门|贵人/.test(w.reason || ''));
  const hit = [];
  let turnText;
  let turnSignal;
  let turnBasis;
  let turnWatch;
  let turnActions;
  let turnConfLevel = '中';
  let turnConfWhy = '转机依据德神/大煞/贵登等通说取象，流派有异。';
  if (hasBig) {
    hit.push('大煞临日');
    turnText = '转机点多在「另择无大煞之日」：传统口径认为大煞力强，德神亦难解，示象为换日比在此日硬行更妥（可参）。';
    turnSignal = '转机在「换日」，不宜在此日硬行。';
    turnBasis = `依据大煞临日（${bad.filter((s) => DA_SHA_WORDS.some((w) => shenName(s).includes(w))).map((s) => shenName(s)).join('、') || '大煞'}），通说主其力强。`;
    turnWatch = ['是否有可替换的日期', '硬行是否带来反复', val.early];
    turnActions = ['优先另择无大煞之日', '若时间不可改，先化解关键环节再行'];
    turnConfLevel = '中';
    turnConfWhy = '大煞通说在民俗中较明确，但「换日更妥」仍属参考倾向。';
  } else if (hasDe && bad.length) {
    hit.push('德神解凶');
    turnText = '转机点是「德神化解小煞」：有贵人/文书/制度性力量介入时，前期小阻可望缓和（可参），大煞不在此列。';
    turnSignal = '转机在德神化解：贵人/文书介入可缓和前期小阻。';
    turnBasis = `依据德神临日（${good.filter((s) => DE_SHEN_WORDS.some((w) => shenName(s).includes(w))).map((s) => shenName(s)).join('、') || '德神'}）兼有小煞（${badLabel}），通说主德神解小煞。`;
    turnWatch = ['贵人/文书/制度性力量是否介入', '小阻是否缓和', val.mid];
    turnActions = ['主动引入中间人或制度性凭证', '备齐文书以助化解小阻'];
    turnConfLevel = '中';
    turnConfWhy = '德神解凶为文化层通说，是否应验仍看现实配合。';
  } else if (hasGui) {
    const w = windows.find((x) => x.type === '应事窗口' || /贵登天门|贵人/.test(x.reason || ''));
    hit.push('贵登天门/贵人临门');
    turnText = `转机点多落在${w.zhi}时（${w.from}–${w.to}）贵人得力之机：示象为有人引荐、条款松动或关键回复，宜把握此时推进（可参）。`;
    turnSignal = `转机多在${w.zhi}时（${w.from}–${w.to}）贵人得力之机。`;
    turnBasis = `依据应事窗口/贵登信号（${w.zhi}时：${w.reason || '贵人得力'}），通说主有人引荐或关键回复。`;
    turnWatch = [`${w.zhi}时前后是否有人引荐`, '条款是否松动、关键回复是否出现', val.early];
    turnActions = [`把握${w.zhi}时窗口推进关键沟通`, '提前备好材料以便贵人得力时能接上'];
    turnConfLevel = '低';
    turnConfWhy = '贵登/贵人窗口依赖时辰精度，置信偏低，宜结合现实验证。';
  } else {
    turnText = '未见明显德神、大煞或贵登信号，转机示象偏「靠人为补足」：补齐材料、确认条款、找中间人，是较稳的转机点（可参）。';
    turnSignal = '转机偏靠人为补足：补材料、确认条款、找中间人。';
    turnBasis = `德神、大煞、贵登信号均未显著（${hit.length ? hit.join('、') : '无'}），故按「人为补足」取象。`;
    turnWatch = ['材料是否补齐', '条款是否确认、中间人是否到位', val.mid];
    turnActions = ['补齐缺失材料与凭证', '找中间人并确认关键条款'];
    turnConfLevel = '中';
    turnConfWhy = '无显著转机神煞时以人为补足为通说，属稳妥建议而非定论。';
  }
  const turn = {
    text: turnText,
    note: `「转」据${hit.length ? hit.join('、') : '德神/大煞/贵登均不显著'}等通说取象，指「何时何事可能为转折」，仅为可能示象，不作定论。`,
    signal: turnSignal,
    basis: turnBasis,
    watch: packWatch(turnWatch),
    actions: packWatch(turnActions),
    confidence: stageConfidence(turnConfLevel, turnConfWhy)
  };

  // 合：看末传/结果神煞示象（取列表末位作结果神；无则按定性收束）
  const resultGod = ss.length ? ss[ss.length - 1] : null;
  const rv = resultGod ? shenVerdict(resultGod) : v.verdict;
  let resultText;
  let resultSignal;
  let resultBasis;
  let resultWatch;
  let resultActions;
  if (v.verdict === '吉') {
    resultText = resultGod && rv === '吉'
      ? `归结：${shenName(resultGod)}收尾，示象趋向圆满，${affair}可望顺利落定（仅为倾向示象）。`
      : `归结：整体信号偏吉，${affair}示象趋向圆满；末尾神煞平平，宜把手续做实以固成果（可参）。`;
    resultSignal = `整体偏吉，${affair}示象趋向圆满，宜把手续做实。`;
    resultBasis = resultGod && rv === '吉'
      ? `依据末位结果神煞「${shenName(resultGod)}」（吉）与整体定性「吉」收束。`
      : `依据整体定性「吉」（末位神煞${resultGod ? shenName(resultGod) : '未显'}不显），示象偏吉。`;
    resultWatch = ['手续是否做实', val.late, '成果是否稳住'];
    resultActions = ['把契约/凭证做实以巩固成果', '按既定安排收束关键步骤'];
  } else if (v.verdict === '凶') {
    resultText = resultGod && rv === '凶'
      ? `归结：${shenName(resultGod)}收尾带凶象，示象为需调整方案或另择时机，${affair}不宜硬行（倾向）。`
      : `归结：整体信号偏凶，${affair}示象需调整后再行；勉强推进易留后患（可参）。`;
    resultSignal = `整体偏凶，${affair}示象需调整后再行，不宜硬行。`;
    resultBasis = resultGod && rv === '凶'
      ? `依据末位结果神煞「${shenName(resultGod)}」（凶）与整体定性「凶」收束。`
      : `依据整体定性「凶」（末位神煞${resultGod ? shenName(resultGod) : '未显'}不显），示象需调整。`;
    resultWatch = ['是否调整方案或另择时机', val.late, '勉强推进是否留后患'];
    resultActions = ['优先调整方案或另择时机', '若须推进先评估风险并备好退路'];
  } else {
    resultText = `归结：信号平和，${affair}示象宜守不宜冒进：按部就班、留好凭证，静待条件成熟（可参）。`;
    resultSignal = `信号平和，${affair}宜守不宜冒进，按部就班。`;
    resultBasis = `依据整体定性「中性」${resultGod ? `与末位神煞「${shenName(resultGod)}」` : ''}收束，吉凶信号相当。`;
    resultWatch = ['条件是否趋于成熟', val.late, '凭证是否留好'];
    resultActions = ['按部就班、留好凭证', '静待条件成熟再定后续'];
  }
  const result = {
    text: resultText,
    note: '「合」以结果神煞/整体定性收束，为文化层示象，不承诺具体结果。',
    signal: resultSignal,
    basis: resultBasis,
    watch: packWatch(resultWatch),
    actions: packWatch(resultActions),
    confidence: stageConfidence(v.confidence === '高' ? '中' : v.confidence,
      `合阶段以整体定性与结果神煞收束，整体置信度${v.confidence}，此处保守下调一档为倾向示象。`)
  };

  return { start, develop, turn, result };
}

/* ============================ 5. 可参建议 ============================ */

function buildAdvice(ctx, v, trajectory, windows) {
  const a = [];
  // 每条建议保留 text/note（向后兼容），新增 stage 归属与 priority 优先级。
  const add = (text, note, stage = '总', priority = '次选') => a.push({ text, note, stage, priority });
  const goodW = windows.filter((w) => w.type !== '避忌时辰');
  const avoidW = windows.filter((w) => w.type === '避忌时辰');

  if (v.verdict === '凶') {
    add('本日倾向不宜硬行，可另择日课或至少避开不利时辰。', '择日通说为文化层参考；现实决策请以专业意见为准（可参）。', '起', '优先');
  } else if (v.verdict === '吉') {
    add('可在此日推进，并优先选用有利时辰办理关键步骤。', '吉为倾向示象，仍须把现实条款、资质、安全逐一核实（可参）。', '起', '优先');
  } else {
    add('可按实际需要斟酌使用，关键步骤尽量配合有利时辰。', '中性为资料不足或信号相当时的保守示象，非「无事发生」（可参）。', '起', '优先');
  }
  if (goodW.length) {
    const w = goodW[0];
    add(`关键动作可参放在${w.zhi}时（${w.from}–${w.to}）。`, '时辰为日课之「目」，仅作辅助，不单凭时辰定吉凶（可参）。', '承', '次选');
  }
  if (avoidW.length) {
    add(`${avoidW.slice(0, 2).map((w) => w.zhi + '时').join('、')}示象有阻，可参回避重要环节。`, '避忌来自五不遇/路空/旬空/冲日支等通说简化，流派有异（可参）。', '承', '次选');
  }
  // 结合事态走向的「转」「合」阶段给出一条收束性建议
  const turn = asObject(trajectory.turn);
  if (turn.signal) {
    add(`转折阶段可参：${turn.signal}`, '此为转机示象，可结合现实验证（可参）。', '转', '次选');
  }
  add('无论定性如何，契约、婚期、工程等请以法律、安全与现实条件为最终依据。', boundaryNote(), '合', '备选');
  return a;
}

/* ============================ 主入口 ============================ */

/**
 * 事态推演主入口。
 * @param {object} ctx 可含 {dayInfo, shenshaList, affairName, grade, packResults,
 *   masterResult, yingqiWindows, deps, category, affairId, masterYearZhi, ...}
 * @returns {{verdict,confidence,plain,timing,trajectory,advice,boundary}}
 */
export function forecast(ctx = {}) {
  const c = asObject(ctx);
  const ss = asArray(c.shenshaList);
  const day = dayPillarOf(c.dayInfo);

  // 风险审计：优先用调用方给的 auditResult，否则尝试 auditContext
  let audit = c.auditResult || null;
  if (!audit) {
    const ra = dep(c, 'riskAudit') || RiskAuditMod;
    audit = tryCall(ra, 'auditContext', c);
  }

  const v = decideVerdict(c, ss, c.masterResult || null, audit);
  const windows = getWindows(c, day);
  const plain = buildPlain(c, ss, c.masterResult || null, v);
  const timing = buildTiming(c, day, windows);
  const trajectory = buildTrajectory(c, day, ss, v, windows);
  const advice = buildAdvice(c, v, trajectory, windows);

  return {
    verdict: v.verdict,
    confidence: v.confidence,
    plain,
    timing,
    trajectory,
    advice,
    boundary: boundaryNote()
  };
}

/* ============================ 纯白话叙述 ============================ */

/** 把 verdict / plain / trajectory 串成普通人能懂的一段话（纯白话，不堆术语） */
export function explainVerdict(forecastResult) {
  const r = asObject(forecastResult);
  const verdict = r.verdict || '中性';
  const plain = asObject(r.plain);
  const traj = asObject(r.trajectory);
  const t = (x) => String(asObject(x).text || '');

  const lead = verdict === '吉'
    ? '整体看，这件事倾向比较顺，传统口径里有利的信号占了上风。'
    : verdict === '凶'
      ? '整体看，这件事倾向要谨慎些，传统口径里不利的信号比较突出。'
      : '整体看，这件事倾向平常，有利和不利的信号都不明显，可以按实际情况斟酌。';

  // 分段白话：总体 → 起 → 承 → 转 → 合 → 建议 → 边界，每段一行，条理清晰、不堆术语。
  const lines = [];
  lines.push(`【总体】${lead}${plain.summary ? ' ' + String(plain.summary) : ''}`);

  const stageLine = (label, stage) => {
    const st = asObject(traj[stage]);
    const sig = String(st.signal || '').trim();
    const txt = String(st.text || '').trim();
    return sig ? `${sig}${txt ? ' ' + txt : ''}` : txt;
  };

  const startLine = stageLine('起', 'start');
  if (startLine) lines.push(`【起】${startLine}`);
  const developLine = stageLine('承', 'develop');
  if (developLine) lines.push(`【承】${developLine}`);
  const turnLine = stageLine('转', 'turn');
  if (turnLine) lines.push(`【转】${turnLine}`);
  const resultLine = stageLine('合', 'result');
  if (resultLine) lines.push(`【合】${resultLine}`);

  // 建议：取优先级为「优先」的一条作白话提示
  const advice = asArray(r.advice);
  const top = advice.find((a) => asObject(a).priority === '优先') || advice[0] || null;
  if (top) {
    const at = String(asObject(top).text || '').trim();
    if (at) lines.push(`【建议】${at}`);
  }

  lines.push(`【边界】以上只是把传统说法翻成白话、按起承转合串起来供你参考，不承诺具体结果；${boundaryNote()}。`);
  return lines.filter(Boolean).join('\n');
}

/* ============================ 导出 ============================ */

export const ScenarioForecast = { forecast, explainVerdict, boundaryNote, BOUNDARY };
export default ScenarioForecast;
