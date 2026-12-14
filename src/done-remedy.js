/**
 * done-remedy.js — 「已成之事化解 / 补救」引擎（民俗文化层，非确定性、非因果）
 *
 * 适用场景：事已办了（已结婚 / 已动工 / 已签约 / 其他已成事），
 * 给出「文化层可参的象征性缓解 + 现实层面的务实建议」。
 *
 * 【最重要的边界（必须严格遵守）】
 * - 严禁恐吓、严禁暗示「不化解就有灾」、严禁承诺「化解能改变现实结果」。
 * - 定位为：民俗文化层的象征性缓解 + 现实层面的务实建议
 *   （沟通、复盘、补救手续、心态调适）。
 * - 所有返回都带统一的 boundary 声明。
 * - 全文只用「可参 / 民俗上 / 象征性 / 宜」等或然措辞，
 *   不出现恐吓或确定性措辞。
 *
 * 【设计约定（与本项目其他引擎一致）】
 * - 纯函数式、无 DOM、无 fetch、无 fs；外部能力一律经 ctx.deps 注入，
 *   注入缺失或调用失败时用内置简化方法表兜底，任何单项失败都不向外抛错。
 * - 可只读 import：zhisha（loadData / levelOf / remedyOf / strategy / boundaryNote）、
 *   calendar.dayInfo。不 import index.js，避免循环依赖。
 * - tables 只从 ctx.deps 注入；无注入时用内置简化方法表兜底，不读文件。
 * - 【只新增本文件，不改动任何现有文件。】
 */

import { levelOf as coreLevelOf, remedyOf as coreRemedyOf, strategy as coreStrategy } from './zhisha.js';
import { dayInfo as calendarDayInfo } from './calendar.js';

/** 统一边界声明（所有返回都必须带） */
export const BOUNDARY = '已成之事的化解建议为民俗文化层象征性参考，不构成现实决策依据，不承诺改变已发生之事；现实问题请通过沟通与专业途径解决';

/** 固定基调：已成之事重在接纳与调适，不在追悔 */
export const STANCE = '已成之事重在接纳与调适，不在追悔';

export function boundaryNote() {
  return BOUNDARY;
}

/* ============================ 通用小工具（自包含、不抛错） ============================ */

const asObject = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const asArray = (v) => (Array.isArray(v) ? v : []);

/** 安全调用：任一依赖缺失或抛错都回落到 fallback，不向外抛错 */
function safeCall(fn, fallback, ...args) {
  if (typeof fn !== 'function') return fallback;
  try {
    const r = fn(...args);
    return r == null ? fallback : r;
  } catch (_) {
    return fallback;
  }
}

/** 场景归一化：只接受四种场景，其他归一为「其他已成事」 */
function normalizeScenario(raw) {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (s === '已结婚' || s === '已动工' || s === '已签约' || s === '其他已成事') return s;
  // 常见别名宽松兼容；不再映射的归为通用
  if (/结婚|成婚|婚礼|嫁娶/.test(s)) return '已结婚';
  if (/动工|开工|兴建|起造|装修/.test(s)) return '已动工';
  if (/签约|签合同|订立|签署/.test(s)) return '已签约';
  return '其他已成事';
}

/** 取出 shaList（兼容数组 / 逗号分隔字符串） */
function shaListOf(value) {
  if (Array.isArray(value)) return value.filter((x) => typeof x === 'string' && x.trim());
  if (typeof value === 'string') return value.split(/[,，、]/).map((x) => x.trim()).filter(Boolean);
  return [];
}

/** 解析 doneDate：兼容 {y,m,d} / {year,month,day} / 'YYYY-MM-DD' / Date；失败返回 null */
function parseDoneDate(raw) {
  if (!raw) return null;
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    return { y: raw.getFullYear(), m: raw.getMonth() + 1, d: raw.getDate() };
  }
  if (typeof raw === 'object') {
    const y = Number(raw.y != null ? raw.y : raw.year);
    const m = Number(raw.m != null ? raw.m : raw.month);
    const d = Number(raw.d != null ? raw.d : raw.day);
    return y && m && d ? { y, m, d } : null;
  }
  const m = String(raw).match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
  return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
}

/* ============================ 内置简化方法表（无 tables 注入时兜底） ============================ */

/** 与 zhisha-tables.json 的 level 分级一致的最小兜底表 */
const FALLBACK_LEVELS = {
  '太岁': '大', '岁破': '不可制', '三煞': '大', '大月建': '不可制',
  '小月建': '小', '小耗': '小', '病符': '小', '死符': '小', '独火': '小',
  '月游火': '小', '浮天空亡': '小', '五鬼': '小',
  '阴府': '中', '官符': '中', '天官符': '中', '地官符': '中', '打头火': '中',
  '金神': '中', '巡山罗睺': '中', '黄幡': '中', '豹尾': '中', '灸退': '中',
  '破败五鬼': '中', '羊刃': '中', '都天': '中', '戊己煞': '中'
};

const LEVEL_TEXT = {
  '大': '民俗上多主张避其锋；已成之事可参温和的象征性缓解，不必追悔。',
  '中': '民俗上可用象征性方式略作缓解；已成之事以调适为主。',
  '小': '民俗上小煞不必过拘；已成之事按常例安心即可。',
  '不可制': '民俗上例无制法；已成之事不宜执着于「解」，重在接纳与后续务实处理。'
};

const FALLBACK_METHODS = [
  { id: 'jingxin', name: '择日静心', desc: '择一清静之日静心片刻，象征性地安顿情绪。' },
  { id: 'zhenli', name: '整理居室', desc: '整理居住与工作空间，象征性地梳理心绪。' },
  { id: 'buli', name: '补行小礼', desc: '依当地礼俗补行一个简单小礼，象征性表达重视。' }
];

/* ============================ 依赖解析（全部经 deps 注入，失败兜底） ============================ */

/**
 * 解析 zhisha 方法与 tables。
 * - 优先使用注入的 deps.zhisha 上的同名纯函数（调用方自行负责其数据）；
 * - 否则用静态 import 的 zhisha 纯函数，并把注入 tables 作为显式 data 参数传入；
 * - 无 tables 时调用会失败 → 由 safeCall 兜底。
 */
function resolveZhisha(deps) {
  const z = asObject(deps.zhisha);
  const tables = deps.tables != null ? deps.tables : null;
  const hasTables = !!tables && typeof tables === 'object';

  const levelOf = (name) => {
    const fn = z.levelOf || deps.levelOf;
    if (typeof fn === 'function') return safeCall(fn, null, name, hasTables ? tables : undefined);
    return safeCall(coreLevelOf, null, name, hasTables ? tables : null);
  };
  const remedyOf = (name) => {
    const fn = z.remedyOf || deps.remedyOf;
    if (typeof fn === 'function') return safeCall(fn, null, name, hasTables ? tables : undefined);
    return safeCall(coreRemedyOf, null, name, hasTables ? tables : null);
  };
  const strategy = (list) => {
    const fn = z.strategy || deps.strategy;
    if (typeof fn === 'function') return safeCall(fn, null, list, hasTables ? tables : undefined);
    return safeCall(coreStrategy, null, list, hasTables ? tables : null);
  };
  return { levelOf, remedyOf, strategy, hasTables };
}

function resolveDayInfo(deps) {
  const fn = deps.fromSolar || (deps.calendar && deps.calendar.dayInfo) || calendarDayInfo;
  return (y, m, d) => safeCall(fn, null, y, m, d);
}

/* ============================ 文案温和处理（去恐吓、去确定性措辞） ============================ */

/** 把可能出现的恐吓/确定性措辞换成温和的可参表达 */
function soften(text) {
  if (typeof text !== 'string') return '';
  const pairs = [
    ['灾祸难免', '需多留意'],
    ['必然', '倾向'],
    ['一定', '宜'],
    ['保证', '力求'],
    ['破财', '用度波动'],
    ['血光', '身体不适'],
    ['反为祸', '反失其宜'],
    ['最凶', '力度较强'],
    ['大凶', '宜避'],
    ['勿犯', '宜避']
  ];
  let s = text;
  for (const [from, to] of pairs) s = s.split(from).join(to);
  return s;
}

/** 由 zhisha.remedyOf 的返回构造单条（统一带 level / methods / remedy / source） */
function normalizeRemedy(sha, r) {
  const box = asObject(r);
  const level = typeof box.level === 'string' && box.level ? box.level : '中';
  const methods = asArray(box.methods).filter((m) => m && typeof m === 'object').map((m) => ({
    id: m.id || '',
    name: String(m.name || ''),
    desc: soften(m.desc || '')
  }));
  const remedy = typeof box.remedy === 'string' && box.remedy.trim()
    ? soften(box.remedy)
    : (typeof box.note === 'string' ? soften(box.note) : '民俗上可按常例安顿心绪，重在当下与后续调适。');
  const source = typeof box.source === 'string' && box.source ? box.source : '制煞方法专家系统（民俗文化层）';
  return { sha, level, methods, remedy, source };
}

/** 兜底：从内置简化表构造一条 */
function fallbackRemedy(sha) {
  const level = FALLBACK_LEVELS[sha] || '中';
  return {
    sha,
    level,
    methods: FALLBACK_METHODS.map((m) => ({ id: m.id, name: m.name, desc: m.desc })),
    remedy: LEVEL_TEXT[level] || LEVEL_TEXT['中'],
    source: '内置简化方法表（民俗文化层，原文待考）'
  };
}

/** 查单个煞：zhisha 优先，失败用内置兜底 */
function lookupSha(sha, z) {
  const item = safeCall(z.remedyOf, null, sha);
  return item && asObject(item).level ? normalizeRemedy(sha, item) : fallbackRemedy(sha);
}

/* ============================ 导出：bySha ============================ */

/**
 * 对具体凶煞给出 zhisha 方法（民俗象征性）
 * @param {string[]} shaList 煞名数组
 * @param {object} deps 注入 { zhisha, tables }；也可直接传 tables 本体
 * @returns {{remedies:Array, note:string, boundary:string}}
 */
export function bySha(shaList, deps) {
  let injected = asObject(deps);
  // 兼容第二参数直接是 tables 本体（形如 { shaRemedies, methods, ... }）
  if (injected.shaRemedies && !injected.zhisha && !injected.tables) injected = { tables: injected };

  const z = resolveZhisha(injected);
  const list = shaListOf(shaList);
  const seen = new Set();
  const remedies = [];
  for (const sha of list) {
    if (seen.has(sha)) continue;
    seen.add(sha);
    remedies.push(lookupSha(sha, z));
  }

  return {
    remedies,
    note: '以上为民俗文化层象征性参考，各书有异、原文待考；已成之事重在接纳与调适，不必执着于「解」，现实问题请循沟通与专业途径。',
    boundary: BOUNDARY
  };
}

/* ============================ 各场景内容模板 ============================ */

/** 民俗象征性缓解（每条都注明「象征性、非因果」） */
const SYMBOLIC = {
  '已结婚': [
    {
      name: '择日补行小礼',
      action: '择双方喜用当令之日（民俗上认为相宜的日子），补行一个简单的小礼，如共同敬茶、互赠小物。',
      meaning: '象征性地表达对这段关系的重视与祝福（象征性、非因果）。',
      source: '民俗文化层·嫁娶礼俗通说（可参）'
    },
    {
      name: '整理新房',
      action: '择一清静之日共同整理新房、添置一处温馨小物。',
      meaning: '象征性地营造和合氛围，安顿共同生活的心绪（象征性、非因果）。',
      source: '民俗文化层·居处安顿通说（可参）'
    },
    {
      name: '共做和合之事',
      action: '共同做一件和合之事，如一起完成一餐饭、共同照一张合影。',
      meaning: '象征性地留下共同经营的好兆头（象征性、非因果）。',
      source: '民俗文化层·和合象征通说（可参）'
    }
  ],
  '已动工': [
    {
      name: '安土净场仪式',
      action: '择吉时举行一个简单的安土／净场仪式，如清理场地、焚香告知（依当地礼俗，从简即可）。',
      meaning: '象征性地表达对工程顺利与场所安顿的愿望（象征性、非因果）。',
      source: '民俗文化层·营造安土通说（可参）'
    },
    {
      name: '整理场地与凭证',
      action: '择日整理工程图纸、施工凭证与现场环境。',
      meaning: '象征性地梳理头绪，给后续事务一个清爽起点（象征性、非因果）。',
      source: '民俗文化层·居处安顿通说（可参）'
    }
  ],
  '已签约': [
    {
      name: '归档留痕',
      action: '择日整理合同文本、扫描归档、备份留痕。',
      meaning: '象征性地为已定之事留下清晰印记，安顿心绪（象征性、非因果）。',
      source: '民俗文化层·文书留痕通说（可参）'
    },
    {
      name: '静心复盘',
      action: '择一清静之日静心片刻，回看签约初衷与后续安排。',
      meaning: '象征性地把注意力从追悔转向后续经营（象征性、非因果）。',
      source: '民俗文化层·静心安顿通说（可参）'
    }
  ],
  '其他已成事': [
    {
      name: '择日静心',
      action: '择一清静之日静心片刻，整理思绪。',
      meaning: '象征性地安顿情绪，回到当下（象征性、非因果）。',
      source: '民俗文化层·静心安顿通说（可参）'
    },
    {
      name: '整理居室',
      action: '整理居住与工作空间，象征性地梳理心绪。',
      meaning: '象征性地给后续事务一个清爽起点（象征性、非因果）。',
      source: '民俗文化层·居处安顿通说（可参）'
    }
  ]
};

/** 现实务实建议（具体、有优先级） */
const PRACTICAL = {
  '已结婚': [
    { action: '安排一次平和沟通，把彼此的沟通方式与相处边界谈清楚。', why: '合婚只是文化参考，婚姻质量取决于日常相处。', priority: '优先' },
    { action: '核对双方财务与目标，明确共同生活的分工与预期。', why: '把现实层面的分歧前置厘清，胜过追悔日期。', priority: '优先' },
    { action: '有需要时寻求婚姻咨询或法律咨询，了解沟通与权益边界。', why: '通过专业途径处理现实问题更稳妥。', priority: '次选' },
    { action: '约定定期复盘关系，给彼此留出表达与调整的空间。', why: '关系质量重在长期经营，不在某一日。', priority: '次选' },
    { action: '与双方家庭保持适度边界，减少外部压力对相处的影响。', why: '现实中的支持系统宜以尊重为前提。', priority: '备选' }
  ],
  '已动工': [
    { action: '核对施工安全与合规手续，确认现场防护到位。', why: '现实工程以安全与合规为先。', priority: '优先' },
    { action: '保留合同、验收与付款凭证，做好工程留痕。', why: '留痕便于后续核对与维权。', priority: '优先' },
    { action: '与施工方、物业及相关方确认责任边界与工期节点。', why: '明确边界可减少后续争议。', priority: '优先' },
    { action: '必要时请专业人士复查关键工序与结构安全。', why: '专业复查能发现肉眼难察的问题。', priority: '次选' },
    { action: '记录施工进度与变更，便于复盘与验收。', why: '过程记录是后续核对的依据。', priority: '备选' }
  ],
  '已签约': [
    { action: '复核合同条款与履约节点，确认双方权利义务。', why: '签约后的复核能减少理解偏差。', priority: '优先' },
    { action: '保留合同原件、往来记录与交付证据。', why: '证据是后续沟通与维权的基础。', priority: '优先' },
    { action: '明确履约时间表与责任人，设置提醒。', why: '节点清晰便于按约推进。', priority: '优先' },
    { action: '有争议时及时咨询法律专业人士。', why: '专业意见有助于理性处理分歧。', priority: '次选' },
    { action: '定期复盘履约情况，发现偏差早沟通早调整。', why: '持续跟进胜过事后追悔。', priority: '备选' }
  ],
  '其他已成事': [
    { action: '客观回顾已发生之事，写下可控与不可控之处。', why: '接纳事实，把注意力转向可行动的部分。', priority: '优先' },
    { action: '列出可补救的现实步骤，按优先级逐项推进。', why: '务实的行动比追悔更有意义。', priority: '优先' },
    { action: '与相关方坦诚沟通，争取理解与协作。', why: '沟通常能打开现实层面的余地。', priority: '次选' },
    { action: '必要时寻求专业咨询或求助。', why: '专业途径能提供更稳妥的支持。', priority: '备选' }
  ]
};

/** 已发生之事的注意点（不恐吓） */
const CAUTIONS = {
  '已结婚': [
    { text: '合婚与择日只是文化参考，婚姻质量取决于相处，宜把重心放在沟通与经营。', source: '民俗文化层·合婚边界说明（可参）' },
    { text: '过去之日不可改，宜接纳并经营当下，不必因日期而自责或互相归因。', source: '已成之事通用注意点（理性提醒）' }
  ],
  '已动工': [
    { text: '民俗象征性缓解不改变工程本身，安全与合规以现实核查为准。', source: '民俗文化层·营造边界说明（可参）' },
    { text: '过去之日不可改，宜把注意力放在后续施工管理与凭证留痕。', source: '已成之事通用注意点（理性提醒）' }
  ],
  '已签约': [
    { text: '择日与象征性整理不改变合同条款，权利义务以文本与法律为准。', source: '民俗文化层·文书边界说明（可参）' },
    { text: '过去之日不可改，宜把注意力放在履约跟进与证据保留。', source: '已成之事通用注意点（理性提醒）' }
  ],
  '其他已成事': [
    { text: '过去不可改，重点在当下与后续；民俗建议仅供心态安顿，不构成因果判断。', source: '已成之事通用注意点（理性提醒）' },
    { text: '若涉及现实权益与安全，请循沟通与专业途径处理。', source: '已成之事通用注意点（理性提醒）' }
  ]
};

/** 一句「这件事需要现实验证吗」的理性提醒 */
const VERIFY = {
  '已结婚': { question: '这段关系需要现实验证吗？', answer: '需要。日期与合婚属文化参考，关系质量请通过日常沟通、相处观察与必要时专业咨询来验证。' },
  '已动工': { question: '这项工程需要现实验证吗？', answer: '需要。仪式属象征性表达，安全、合规与质量请以现场核查、验收与专业复查为准。' },
  '已签约': { question: '这份合同需要现实验证吗？', answer: '需要。归档属象征性整理，条款理解、履约情况与权益请以文本核对与法律专业意见为准。' },
  '其他已成事': { question: '这件事需要现实验证吗？', answer: '需要。民俗建议只安顿心绪，现实结果请通过事实核对、沟通与专业途径验证。' }
};

/* ============================ 导出：remedy ============================ */

/**
 * 对已成之事给出文化层象征性缓解 + 现实务实建议
 * @param {object} ctx
 * @param {'已结婚'|'已动工'|'已签约'|'其他已成事'} ctx.scenario 场景
 * @param {*} ctx.doneDate 已办日期（可选，用于可参地取日背景；解析失败也不影响返回）
 * @param {object} ctx.detail {personA,personB,affairName,shaList:[...]}
 * @param {object} ctx.deps 依赖注入 { zhisha, tables, fromSolar, calendar }
 * @returns {{scenario,stance,symbolic,practical,cautions,verify,boundary}}
 */
export function remedy(ctx) {
  const c = asObject(ctx);
  const scenario = normalizeScenario(c.scenario);
  const detail = asObject(c.detail);
  const deps = asObject(c.deps);
  const z = resolveZhisha(deps);
  const dayInfo = resolveDayInfo(deps);

  // 若给出 doneDate，尝试用 calendar.dayInfo 取一次日信息作为「可参」背景。
  // 不成功不影响返回；也不据此作任何确定性判断。
  const done = parseDoneDate(c.doneDate);
  let dayContext = '';
  if (done) {
    const info = dayInfo(done.y, done.m, done.d);
    const gz = info && info.ganzhi && info.ganzhi.day && info.ganzhi.day.name;
    if (typeof gz === 'string' && gz) dayContext = `（事发日干支 ${gz}，民俗上仅作背景参考）`;
  }

  // 对 detail.shaList 中的煞取 zhisha 象征性方法，并入 symbolic（限量，避免冗长）。
  const shaList = shaListOf(detail.shaList);
  const extraSymbolic = [];
  if (shaList.length) {
    const seen = new Set();
    for (const sha of shaList) {
      if (seen.has(sha) || extraSymbolic.length >= 2) break;
      seen.add(sha);
      const norm = lookupSha(sha, z);
      const methodName = norm.methods.length ? norm.methods.map((m) => m.name).join('、') : '吉星照临／静心安顿';
      extraSymbolic.push({
        name: `民俗参考·${sha}`,
        action: `民俗上可参：${norm.remedy}（可参方法：${methodName}）${dayContext}`,
        meaning: '以上为象征性文化参考，非因果、不承诺改变已发生之事（象征性、非因果）。',
        source: norm.source
      });
    }
  }

  const symbolic = (SYMBOLIC[scenario] || SYMBOLIC['其他已成事']).slice();
  const practical = (PRACTICAL[scenario] || PRACTICAL['其他已成事']).slice();
  const cautions = (CAUTIONS[scenario] || CAUTIONS['其他已成事']).slice();

  // 若有双方姓名，补一条更具体的务实沟通建议
  if ((detail.personA || detail.personB) && scenario === '已结婚') {
    practical.push({
      action: `以${detail.personA || '一方'}与${detail.personB || '另一方'}的名义，约定一次不带指责的沟通。`,
      why: '把注意力放在具体相处细节，胜过争辩某个日期。',
      priority: '次选'
    });
  }

  return {
    scenario,
    stance: STANCE,
    symbolic: symbolic.concat(extraSymbolic),
    practical,
    cautions,
    verify: VERIFY[scenario] || VERIFY['其他已成事'],
    boundary: BOUNDARY
  };
}

/** DoneRemedy 对象（具名集合） */
export const DoneRemedy = { remedy, bySha, boundaryNote, BOUNDARY, STANCE };

export default DoneRemedy;
