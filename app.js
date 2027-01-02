/* =============================================================================
 * 择日 APP · 前端交互
 * -----------------------------------------------------------------------------
 * 纯静态 PWA，无构建步骤。本文件只负责：界面渲染、交互、状态持久化、PWA 注册。
 * 历法与规则算法由他人提供的引擎负责，本文件不重写算法。
 *
 * 【引擎适配点】
 *   动态 import('./src/index.js')，失败则显示降级占位，页面其余部分照常可用。
 *   用到三个入口（按约定，若引擎命名略有差异见 getShensha/evaluatePack 的兼容分支）：
 *     ZR.fromSolar(y, m, d)                    -> dayInfo
 *     ZR.shensha(dayInfo)                      -> [{id,name,category,auspicious,value,gloss,source}]
 *     RuleEngine.evaluatePack(pack, dayInfo, shenshaList, options)
 *                                              -> {verdict,score,evidence:[{ruleId,verdict,weight,reason,sourceText,source}]}
 *   options 传入：{trueSolarTime, ziShiMode, longitude, latitude, ming, zuoshan}
 *   第十批：ENGINE.Explanation.explain(ctx) → 日课白话详解
 *           ENGINE.Document.buildDocument(ctx, format, tables) / .toText / .toPrintHtml → 出具择日文书
 *   方位时辰白话：ENGINE.PlainTerms.direction(term) / .hour(term) / .translateText(text)
 *           .directionTable() / .hourTable() → 术语小词典；缺失时保留原文，不崩
 *   事态推演：ENGINE.ScenarioForecast.forecast(ctx) / .explainVerdict(result)
 *           ctx 含 {dayInfo, shenshaList, affairName, grade, packResults, masterResult, yingqiWindows, deps}
 *           → {verdict, confidence, plain, timing, trajectory, advice, boundary}；引擎缺失显示占位，不自行推演。
  *   平台三模块：ENGINE.Ziwei.paipan(ctx) / .palaceReading(pan, name)（async）
  *           ENGINE.Liuyao.cast(ctx) / .interpretGu(pan, question)
  *           ENGINE.DecisionAdvisor.timingAdvice / projectAssessment / eventOutlook
  *           三引擎由 src/index.js 导出，缺失时相关视图显示占位，不影响其余功能。
   *   阶段二五模块：ENGINE.Naming.analyzeName(ctx)/suggestNames(ctx)（需命名表 loadTables）
   *           ENGINE.Dream.interpret(ctx)（需梦境表 loadData）
   *           ENGINE.Meihua.cast(ctx)（需梅花表 loadTables，内嵌回退表）
   *           ENGINE.Huangli.buildHuangli(dayInfo, opts)（复用日历页黄历数据）
   *           ENGINE.Fangwei/Compass/Xuankong/Minggua/AnnualOverview/ZaofuGods
   *           （风水居家方位视图，缺引擎优雅降级，全部不承诺结果）
  *   日课体用与制煞：ENGINE.Wangxiang.evaluate(dayGan, monthZhi)
  *           ENGINE.Zhisha.strategy(shaNames)（data/zhisha-tables.json 由 loadData 注入）
  *           ENGINE.Tianke.check(lifeYearGanzhi, dayGanzhi)（data/tianke-tables.json 由 loadData 注入）
  *   精准应期 / 合婚嫁娶应期：ENGINE.YingqiPrecision.preciseWindows/affairTiming/describe
  *           ENGINE.HunyinTiming.loadTables/isExcellent/buildAdvice（tianke/minggua 表由 loadData 注入）
  *
  * 【数据适配点】
 *   data/affairs.json                       -> [{id,name,category,desc}]
 *   data/shensha-defs.json                  -> [{id,name,category,auspicious,scope,source,formula,gloss}]
 *   data/rule-packs/xieji.json              -> {id,name,source,version,note,rules:[]}
 *   data/rule-packs/通行黄历.json
 *   data/rule-packs/陈子性藏书.json
 *   data/rule-packs/协纪用事.json (id=xieji-yongshi，第四个内置包)
 *   ENGINE.AnnualCustoms.annualCustoms(year) / ENGINE.Sunrise.*（岁时纪事 / 日出日落方位）
 *   规则对象：{id,affair,when,verdict,weight,reason,sourceText,source}
 * ========================================================================== */

/* ------------------------------------------------------------------ 基础工具 */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const pad2 = (n) => String(n).padStart(2, '0');
const fmtDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const parseDate = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
  if (!m) return new Date();
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
};
const addDays = (d, n) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() + n);
  return x;
};
const esc = (v) => String(v == null ? '' : v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/* ------------------------------------------------------------------ 方位时辰白话化（PlainTerms 安全封装） */

/**
 * 统一取 PlainTerms 引擎：优先已加载的 ENGINE.PlainTerms，
 * 缺失/异常一律返回 null，由各包装函数保留原文，绝不抛错到渲染层。
 */
function getPlainTerms() {
  const P = ENGINE && ENGINE.PlainTerms;
  if (!P || typeof P !== 'object') return null;
  return P;
}
/** 判词/断语等文本白话化；引擎缺失或异常时原样返回 */
function plainText(v) {
  const text = String(v == null ? '' : v);
  if (!text) return text;
  const P = getPlainTerms();
  if (!P || typeof P.translateText !== 'function') return text;
  try {
    const out = P.translateText(text);
    return typeof out === 'string' && out ? out : text;
  } catch (e) { console.warn('方位时辰白话化失败（保留原文）', e); return text; }
}
/** 单个方位术语 → { modern, detail, note }；引擎缺失或异常时保留原文 */
function plainDirection(term) {
  const t = String(term == null ? '' : term).trim();
  const P = getPlainTerms();
  if (!t || !P || typeof P.direction !== 'function') return { modern: t, detail: t, note: '' };
  try {
    const r = P.direction(t);
    if (r && typeof r === 'object' && r.modern) return r;
  } catch (e) { console.warn('方位白话化失败（保留原文）', e); }
  return { modern: t, detail: t, note: '' };
}
/** 单个时辰术语 → { modern, detail, note }；引擎缺失或异常时保留原文 */
function plainHour(term) {
  const t = String(term == null ? '' : term).trim();
  const P = getPlainTerms();
  if (!t || !P || typeof P.hour !== 'function') return { modern: t, detail: t, note: '' };
  try {
    const r = P.hour(t);
    if (r && typeof r === 'object' && r.modern) return r;
  } catch (e) { console.warn('时辰白话化失败（保留原文）', e); }
  return { modern: t, detail: t, note: '' };
}
/** 术语小词典全量表；引擎缺失或异常时返回空结构（由调用方隐藏该节） */
function plainTables() {
  const P = getPlainTerms();
  if (!P || typeof P.directionTable !== 'function' || typeof P.hourTable !== 'function') return null;
  try {
    const dir = P.directionTable();
    const hour = P.hourTable();
    if (!dir || !hour) return null;
    return { dir, hour };
  } catch (e) { console.warn('术语对照表读取失败（已跳过）', e); return null; }
}

const STORE_KEY = 'zerri.state.v1';

/* ------------------------------------------------------------------ 全局状态 */

const state = {
  view: 'calendar',
  selectedDate: fmtDate(new Date()),
  affairId: '',
  // 四个内置包并列默认勾选（新用户）；老存档缺项时在 loadPersisted 中补齐
  packIds: ['xieji', 'tongxing', 'chenzixing', 'xieji-yongshi'],
  profile: { name: '', birthDate: '', birthHour: '', ming: '', zuoshan: '', longitude: '', latitude: '' },
  settings: { trueSolarTime: false, ziShiMode: 'ziChu', theme: 'light', termMode: 'dingqi', cascadeDate: false, a11y: { large: false, contrast: false, speak: false } },
  recWeights: {}, // 推荐维度权重（0-20），由 Recommend.DEFAULT_WEIGHTS 提供默认值
  hunyinHistory: [],
  cache: {},
  // 纯界面状态（不持久化）
  ui: {
    calYear: new Date().getFullYear(),
    calMonth: new Date().getMonth(),
    wizardStep: 1,
    affairKeyword: '',
    affairCategory: '全部',
    ssFilter: 'all',
    dirMode: 'year',
    masterShiIndex: null,
    rulePackId: '',
    ruleAffairId: '',
    ruleKeyword: '',
    ruleId: '',
    hyChartOpen: { male: false, female: false },
    hlDate: fmtDate(new Date()),   // 每日黄历页选定日期
    shichenDate: fmtDate(new Date()), // 择时向导选定日期
    // 择日决策模块界面态（不持久化）
    decision: {
      hmYear: new Date().getFullYear(), hmMonth: new Date().getMonth() + 1,
      hmAffairId: '', hmSelectedDate: '',
      coAffairIds: [],
    },
    // 择日决策「落地闭环」界面态（不持久化，复用现有档案/ICS/Recommend 引擎）
    pendingIcs: [],               // 待导出日历项：{date, title, description, affairName, event}
    decisionComparePick: [],      // 决策候选对比：{date,affairName,score,verdict,source}（最多 5 个）
    decisionCompareOpen: false,   // 决策对比区是否展开
    comparePick: [],              // 向导多方案对比勾选的日期（最多 3 个，与决策对比互不干扰）
    compareView: false,           // 是否显示对比视图
    caseKeyword: '',              // 案例库搜索关键词
    caseCategory: '',             // 案例库分类筛选
    caseTag: '',                  // 案例库标签筛选
    suishenYear: new Date().getFullYear(), // 岁神与干支雅称输入年份
    chunniuYear: new Date().getFullYear(), // 春牛经·芒神输入年份
    caseId: '',                   // 当前展开的案例 id
    caseRecommendAffair: '',      // 案例推荐事项（空=跟随当前事项）
    caseComparePick: [],          // 案例对照勾选（最多 3 个）
    keArchiveOpenId: '',          // 日课档案当前展开条目的 id
    knowledgeTopic: '',           // 知识中心当前主题（空=全部）
    knowledgeOpenId: '',          // 知识中心当前展开条目 id
    // 小六壬独立隔离卡：仅界面态，绝不进入 state.cache / packResults / 任何择日计算
    xlrsLoaded: false,            // 引擎 + 数据是否已注入
    xlrsLoading: false,           // 防止重复注入
    xlrsLast: null,               // 最近一次展示结果（仅本卡读取）
    ljdLoading: false,            // 大六壬课式精断表惰性注入防重入
    // 平台三模块 UI 态（纯界面，不持久化）
    navOpen: false,               // 导航抽屉展开态
    navGroups: {                  // 板块展开态
      'zerri': true, 'mingli': true, 'decision': true, 'tools': true
    },
    ziweiLast: null,              // 最近一次紫微排盘结果
    ziweiPalace: '',              // 当前解读宫位
    liuyaoLast: null,             // 最近一次六爻排盘结果
    decisionTab: 'timing',        // 决策测算当前 Tab：timing/project/outlook
    // 阶段二五模块 UI 态（纯界面，不持久化）
    nmLast: null,                 // 起名最近一次分析结果
    nmSuggestions: null,          // 起名最近一次候选名结果
    drLast: null,                 // 梦境最近一次解读结果
    mhMethod: 'number',           // 梅花当前起卦方式
    mhLast: null,                 // 梅花最近一次起卦结果
    hl2Date: fmtDate(new Date()), // 黄历独立视图日期
    fsLast: null,                 // 风水最近一次查询结果
  },
  favorites: [],
  history: [],
  /** 第八批：插件注册表（由 Plugins.loadFromStorage 恢复；纯内存，持久化在 zr_plugins） */
  pluginsRegistry: null,
};

const DATA = { affairs: [], shenshaDefs: [], packs: [], missing: [], yiji: { jianshu: [], xiu: [], huangdao: [], shichen: [] }, hourTable: null, jiuxingTables: null };
const ENGINE = { ZR: null, Shensha: null, ShenshaDetail: null, RuleEngine: null, Hunyin: null, HunyinSchools: null, CalendarModes: null, QimenMethods: null, Compass: null, Shichen: null, Yiji: null, Fangwei: null, Yuejiang: null, Qizheng: null, QizhengApp: null, ScoreEnhance: null, Fenjin: null, Zaozang: null, Bulong: null, Master: null, Taiyang: null, Kege: null, Zaoming: null, Ephemeris: null, Report: null, Recommend: null, Qimen: null, Xuankong: null, Wuhuang: null, Applicability: null, Duanyu: null, Huangli: null, Longshui: null, Liuren: null, LiurenJingduan: null, Taiyi: null, Cases: null, Auditor: null, Dashboard: null, Plugins: null, Exporter: null, ICS: null, PackIO: null, Backup: null, Explanation: null, Document: null, MultiChart: null, Yingqi: null, Tiaohou: null, KesiDiagnosis: null, RiskAudit: null, ExecutionGuide: null, PlainTerms: null, Canonical: null, AnnualCustoms: null, Sunrise: null, GeneralTaboo: null, Youshen: null, HourTable: null, Suishen: null, Chunniu: null, ShichenJiuxing: null, RishenTable: null, QiliAtlas: null, Classics: null, KeArchive: null, Knowledge: null, Dahui: null, Yanjian: null, Guiren: null, Xiuzao: null, RiBiao: null, Tianke: null, Zhisha: null, Wangxiang: null, Hongfan: null, Minggua: null, YouNian: null, NajiaSanhe: null, CompassSensorMath: null, YingqiPrecision: null, HunyinTiming: null, AnnualOverview: null, ZaofuGods: null, Xiaoliuren: null, ScenarioForecast: null, DateScreener: null, CalendarHeatmap: null, MultiAffair: null, LunarConvert: null, WeddingSchedule: null, DecisionAdvisor: null, Ziwei: null, ZiweiPatterns: null, Liuyao: null, Naming: null, Dream: null, Meihua: null, MeihuaYao: null, ThreeNeedles: null, Yancuo: null, LiuyaoEnhance: null, LiuyaoFushen: null, LiuyaoFushenDetail: null, GuaShen: null, DaYunLiunian: null, TaiyiSuiji: null, TaiyiJi: null, TaiyiMen: null, TaiyiYangjiu: null, TaiyiZhuShi: null, TaiyiYueji: null, NianYun: null, TaiyiShiji: null, TaiyiTianmu: null, TaiyiTuiBu: null, TaiyiHe: null, ready: false, error: null };

const PACK_SOURCES = [
  { id: 'xieji', name: '协纪辩方书', file: 'data/rule-packs/xieji.json' },
  { id: 'tongxing', name: '通行黄历', file: 'data/rule-packs/通行黄历.json' },
  { id: 'chenzixing', name: '陈子性藏书', file: 'data/rule-packs/陈子性藏书.json' },
  { id: 'xieji-yongshi', name: '协纪用事（卷十一）', file: 'data/rule-packs/协纪用事.json' },
];

/** 日课档案持久化 key（引擎 KeArchive 使用，JSON 数组） */
const KE_ARCHIVE_KEY = 'zr_ke_archive';
/** 自定义规则包持久化 key（与内置 PACK_SOURCES 完全分离） */
const CUSTOM_PACKS_KEY = 'zr_custom_packs';
/** 第八批：插件注册表持久化 key（与自定义规则包分离） */
const PLUGINS_STORAGE_KEY = 'zr_plugins';
/** 内置四包 id 集合，导入包不得覆盖 */
const BUILTIN_PACK_IDS = PACK_SOURCES.map((p) => p.id);

/** 读取本机自定义规则包：仅接受 {id,name,rules[]} 合规条目，异常时优雅降级为空 */
function loadCustomPacks() {
  try {
    const raw = localStorage.getItem(CUSTOM_PACKS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter((p) => p && typeof p.id === 'string' && p.id && typeof p.name === 'string' && p.name && Array.isArray(p.rules));
  } catch (e) {
    console.warn('读取自定义规则包失败，已忽略', e);
    return [];
  }
}

/** 保存自定义规则包（仅指用户导入的包，不含内置四包） */
function saveCustomPacks(packs) {
  try {
    localStorage.setItem(CUSTOM_PACKS_KEY, JSON.stringify(packs));
    return true;
  } catch (e) {
    console.warn('保存自定义规则包失败', e);
    toast('保存失败：本机存储空间不足或被禁用');
    return false;
  }
}

/* ------------------------------------------------------------------ 持久化 */

function loadPersisted() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return;
    const s = JSON.parse(raw);
    if (s.profile) Object.assign(state.profile, s.profile);
    if (s.settings) Object.assign(state.settings, s.settings);
    // 无障碍设置：逐项归一化，缺失回落默认关闭
    {
      const a = (s.settings && s.settings.a11y) || {};
      state.settings.a11y = {
        large: Boolean(a.large),
        contrast: Boolean(a.contrast),
        speak: Boolean(a.speak),
      };
    }
    // 历法口径只接受引擎支持的两种值，异常值回落默认定气
    if (state.settings.termMode !== 'dingqi' && state.settings.termMode !== 'pingqi') state.settings.termMode = 'dingqi';
    if (s.recWeights && typeof s.recWeights === 'object') state.recWeights = { ...s.recWeights };
    if (Array.isArray(s.packIds) && s.packIds.length) {
      state.packIds = s.packIds.slice();
      // 老存档未含第四个内置包时补齐，保证协纪用事默认与其他三包并列勾选
      if (!state.packIds.includes('xieji-yongshi')) state.packIds.push('xieji-yongshi');
    }
    if (Array.isArray(s.favorites)) state.favorites = s.favorites;
    if (Array.isArray(s.history)) state.history = s.history;
    if (Array.isArray(s.hunyinHistory)) state.hunyinHistory = s.hunyinHistory;
    if (s.selectedDate && /^\d{4}-\d{2}-\d{2}$/.test(s.selectedDate)) state.selectedDate = s.selectedDate;
  } catch (e) {
    console.warn('读取本地设置失败，使用默认值', e);
  }
}

function persist() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({
      profile: state.profile,
      settings: state.settings,
      recWeights: state.recWeights,
      packIds: state.packIds,
      favorites: state.favorites,
      history: state.history,
      hunyinHistory: state.hunyinHistory,
      selectedDate: state.selectedDate,
    }));
  } catch (e) {
    console.warn('保存本地设置失败', e);
  }
}

/* ------------------------------------------------------------------ 提示条 */

let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('is-show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('is-show'), 2200);
}

function showBanner(text, canRetry = true) {
  const b = $('#engineBanner');
  if (!b) return;
  $('#engineBannerText').textContent = text;
  $('#engineBannerRetry').hidden = !canRetry;
  b.hidden = false;
}
function hideBanner() {
  const b = $('#engineBanner');
  if (b) b.hidden = true;
}
function refreshBanner() {
  if (!ENGINE.ready) {
    showBanner('引擎加载中或缺失，历法推算暂不可用（其余功能仍可浏览）');
  } else if (state.view === 'hunyin' && !ENGINE.Hunyin) {
    showBanner('合婚引擎加载中或缺失，合婚计算暂不可用（其余功能仍可浏览）', false);
  } else if (DATA.missing.length) {
    showBanner(`部分数据缺失：${DATA.missing.join('、')}，相关页面显示占位`, false);
  } else {
    hideBanner();
  }
}

/* ------------------------------------------------------------------ 引擎与数据加载 */

async function loadEngine() {
  // 约定入口；额外备选路径仅为容错，未找到即降级，不自行实现算法。
  const candidates = ['./src/index.js'];
  for (const path of candidates) {
    try {
      const mod = await import(/* @vite-ignore */ path);
      if (mod && (mod.ZR || mod.RuleEngine || mod.Shensha)) {
        ENGINE.ZR = mod.ZR || null;
        ENGINE.Shensha = mod.Shensha || null;
        // 第十一批：神煞主事/强度/化解引擎；缺失时保持 null，UI 走优雅降级
        ENGINE.ShenshaDetail = mod.ShenshaDetail || null;
        ENGINE.RuleEngine = mod.RuleEngine || null;
        ENGINE.Hunyin = mod.Hunyin || null;
        ENGINE.HunyinSchools = mod.HunyinSchools || null;
        ENGINE.CalendarModes = mod.CalendarModes || null;
        ENGINE.QimenMethods = mod.QimenMethods || null;
        ENGINE.Compass = mod.Compass || null;
        ENGINE.Shichen = mod.Shichen || null;
        ENGINE.Yiji = mod.Yiji || null;
        ENGINE.Fangwei = mod.Fangwei || null;
        ENGINE.Yuejiang = mod.Yuejiang || null;
        ENGINE.Qizheng = mod.Qizheng || null;
        ENGINE.QizhengApp = mod.QizhengApp || null;
        ENGINE.ScoreEnhance = mod.ScoreEnhance || null;
        ENGINE.Fenjin = mod.Fenjin || null;
        ENGINE.Zaozang = mod.Zaozang || null;
        ENGINE.Bulong = mod.Bulong || null;
        ENGINE.Master = mod.Master || null;
        ENGINE.Taiyang = mod.Taiyang || null;
        ENGINE.Kege = mod.Kege || null;
        ENGINE.Zaoming = mod.Zaoming || null;
        ENGINE.Ephemeris = mod.Ephemeris || null;
        ENGINE.Report = mod.Report || null;
        ENGINE.Recommend = mod.Recommend || null;
        ENGINE.Qimen = mod.Qimen || null;
        ENGINE.Xuankong = mod.Xuankong || null;
        ENGINE.Wuhuang = mod.Wuhuang || null;
        ENGINE.Applicability = mod.Applicability || null;
        ENGINE.Duanyu = mod.Duanyu || null;
        ENGINE.Huangli = mod.Huangli || null;
        ENGINE.Longshui = mod.Longshui || null;
        ENGINE.Liuren = mod.Liuren || null;
        // 大六壬课式精断（《六壬大全》课经集）：独立引擎挂载，缺失时 UI 走优雅降级
        ENGINE.LiurenJingduan = mod.LiurenJingduan || null;
        ENGINE.Taiyi = mod.Taiyi || null;
        ENGINE.Cases = mod.Cases || null;
        ENGINE.Auditor = mod.Auditor || null;
        ENGINE.Dashboard = mod.Dashboard || null;
        ENGINE.Plugins = mod.Plugins || null;
        // 第九批：新引擎按约定挂在 index.js；缺失时保持 null，UI 走优雅降级
        ENGINE.Exporter = mod.Exporter || null;
        ENGINE.ICS = mod.ICS || null;
        ENGINE.Backup = mod.Backup || null;
        // 第十批：白话详解 / 文书引擎；缺失时保持 null，UI 走优雅降级
        ENGINE.Explanation = mod.Explanation || null;
        ENGINE.Document = mod.Document || null;
        // 第十批补充：多命合择 / 应期 / 调候通关引擎；缺失时保持 null，UI 走优雅降级
        ENGINE.MultiChart = mod.MultiChart || null;
        ENGINE.Yingqi = mod.Yingqi || null;
        ENGINE.Tiaohou = mod.Tiaohou || null;
        // 大师级：课式结构诊断 / 定课风险自查；缺失时保持 null，UI 走优雅降级
        ENGINE.KesiDiagnosis = mod.KesiDiagnosis || null;
        ENGINE.RiskAudit = mod.RiskAudit || null;
        // 日课执行指南；缺失时保持 null，UI 走优雅降级
        ENGINE.ExecutionGuide = mod.ExecutionGuide || null;
        // 方位/时辰白话化；缺失时保持 null，UI 保留原文不崩
        ENGINE.PlainTerms = mod.PlainTerms || null;
        // 典籍立场（协纪辨方书校订）；缺失时保持 null，UI 优雅降级
        ENGINE.Canonical = mod.Canonical || null;
        // 协纪新增：岁时纪事 / 日出日落方位；缺失时保持 null，UI 优雅降级
        ENGINE.AnnualCustoms = mod.AnnualCustoms || null;
        ENGINE.Sunrise = mod.Sunrise || null;
        // 协纪第三轮：通用禁忌刊误 / 日游神鹤神 / 十二时辰宜忌精表；缺失时保持 null，UI 走优雅降级
        ENGINE.GeneralTaboo = mod.GeneralTaboo || null;
        ENGINE.Youshen = mod.Youshen || null;
        ENGINE.HourTable = mod.HourTable || null;
        // 岁神体系/干支雅称 / 春牛经·芒神；缺失时保持 null，UI 走优雅降级
        ENGINE.Suishen = mod.Suishen || null;
        ENGINE.Chunniu = mod.Chunniu || null;
        // 协纪卷九·时神测算（贵登天门 / 四大吉时 / 五不遇 / 路空）；缺失时 UI 走优雅降级
        ENGINE.ShichenJiuxing = mod.ShichenJiuxing || null;
        // 协纪卷九·日神干支精表（六十甲子逐日分类）；缺失时 UI 走优雅降级
        ENGINE.RishenTable = mod.RishenTable || null;
        // 神煞起例图谱 / 典籍原文检索；缺失时 UI 走优雅降级
        ENGINE.QiliAtlas = mod.QiliAtlas || null;
        ENGINE.Classics = mod.Classics || null;
        // 日课档案 / 知识中心引擎；缺失时保持 null，UI 走优雅降级
        ENGINE.KeArchive = mod.KeArchive || null;
        ENGINE.Knowledge = mod.Knowledge || null;
        // 协纪卷四：阴阳大小会（Dahui）/ 二十种厌建硬凶日（Yanjian）；缺失时保持 null，UI 走优雅降级
        ENGINE.Dahui = mod.Dahui || null;
        ENGINE.Yanjian = mod.Yanjian || null;
        // 协纪卷七·贵人吉时 / 卷八·修造择方；缺失时保持 null，UI 走优雅降级
        ENGINE.Guiren = mod.Guiren || null;
        ENGINE.Xiuzao = mod.Xiuzao || null;
        ENGINE.RiBiao = mod.RiBiao || null;
        // 协纪卷三十三/三十四：天克地冲忌日 / 制煞专家 / 旺相休囚；缺失时保持 null，UI 走优雅降级
        ENGINE.Tianke = mod.Tianke || null;
        ENGINE.Zhisha = mod.Zhisha || null;
        ENGINE.Wangxiang = mod.Wangxiang || null;
        // 洪范五行山家 / 男女九宫命卦八宅（纯函数 + minggua-tables.json 数据注入）；缺失时 UI 走优雅降级
        ENGINE.Hongfan = mod.Hongfan || null;
        ENGINE.Minggua = mod.Minggua || null;
        // 大小游年变卦推演（协纪卷二：大游年爻变定八星，小游年九曜翻卦）
        ENGINE.YouNian = mod.YouNian || null;
        // 八卦纳甲三合（存而不取·典籍辨析，协纪卷二/卷三十一）
        ENGINE.NajiaSanhe = mod.NajiaSanhe || null;
        // 罗盘传感器换算与平滑（磁北/真北厘清）
        ENGINE.CompassSensorMath = mod.CompassSensorMath || null;
        // 精准应期 / 合婚嫁娶应期建议；缺失时保持 null，UI 走优雅降级
        ENGINE.YingqiPrecision = mod.YingqiPrecision || null;
        ENGINE.HunyinTiming = mod.HunyinTiming || null;
        // 已成之事化解补救（文化层象征性+务实建议）；缺失时保持 null，UI 走优雅降级
        ENGINE.DoneRemedy = mod.DoneRemedy || null;
        // 年度方位总览（协纪年表算法汇总）；缺失时保持 null，UI 走优雅降级
        ENGINE.AnnualOverview = mod.AnnualOverview || null;
        // 年度修造吉神（协纪年表四组吉神方）；缺失时保持 null，UI 走优雅降级
        ENGINE.ZaofuGods = mod.ZaofuGods || null;
        // 小六壬（民间占法·非择日）：独立引擎挂载，仅本卡使用，不参与任何择日计算
        ENGINE.Xiaoliuren = mod.Xiaoliuren || null;
        // 事态推演（白话·应期·走向）；缺失时保持 null，日详情卡显示占位
        ENGINE.ScenarioForecast = mod.ScenarioForecast || null;
        // 择日决策三引擎（候选筛选 / 月历热力图 / 多事项合择）；缺失时保持 null，决策模块显示占位降级
        ENGINE.DateScreener = mod.DateScreener || null;
        ENGINE.CalendarHeatmap = mod.CalendarHeatmap || null;
        ENGINE.MultiAffair = mod.MultiAffair || null;
        // 农历→公历换算引擎；缺失时保持 null，合婚农历输入优雅降级回公历
        ENGINE.LunarConvert = mod.LunarConvert || null;
        // 合婚→婚嫁日程联动（定亲/嫁娶/安床三阶段）；缺失时保持 null，UI 走优雅降级
        ENGINE.WeddingSchedule = mod.WeddingSchedule || null;
        // 平台三模块：紫微斗数 / 六爻纳甲 / 决策测算；缺失时保持 null，UI 走优雅降级
        ENGINE.Ziwei = mod.Ziwei || null;
        ENGINE.ZiweiPatterns = mod.ZiweiPatterns || null;
        ENGINE.DaYunLiunian = mod.DaYunLiunian || null;
        ENGINE.MeihuaYao = mod.MeihuaYao || null;
        ENGINE.PackIO = mod.PackIO || null;
        ENGINE.Liuyao = mod.Liuyao || null;
        ENGINE.DecisionAdvisor = mod.DecisionAdvisor || null;
        // 阶段二：起名/梦境/梅花；黄历、方位、玄空、命卦、年度总览、修造吉神已在上文挂载
        ENGINE.Naming = mod.Naming || null;
        ENGINE.Dream = mod.Dream || null;
        ENGINE.Meihua = mod.Meihua || null;
        // 罗盘三针（正针定向/中针格龙/缝针消砂纳水）引擎；缺失时 UI 走优雅降级
        ENGINE.ThreeNeedles = mod.ThreeNeedles || null;
        // 2026-12 新增纯函数引擎（厌建阴错阳错、六爻主流标配补强、卦身）
        ENGINE.Yancuo = mod.Yancuo || null;
        ENGINE.LiuyaoEnhance = mod.LiuyaoEnhance || null;
        ENGINE.LiuyaoFushen = mod.LiuyaoFushen || null;
        ENGINE.LiuyaoFushenDetail = mod.LiuyaoFushenDetail || null;
        ENGINE.GuaShen = mod.GuaShen || null;
        // 太乙典籍深化引擎（卷一/二/四/五/七/十与统宗宝鉴系）与全年运程引擎
        ENGINE.TaiyiSuiji = mod.TaiyiSuiji || null;
        ENGINE.TaiyiJi = mod.TaiyiJi || null;
        ENGINE.TaiyiMen = mod.TaiyiMen || null;
        ENGINE.TaiyiYangjiu = mod.TaiyiYangjiu || null;
        ENGINE.TaiyiZhuShi = mod.TaiyiZhuShi || null;
        ENGINE.TaiyiYueji = mod.TaiyiYueji || null;
        ENGINE.NianYun = mod.NianYun || null;
        ENGINE.TaiyiShiji = mod.TaiyiShiji || null;
        ENGINE.TaiyiTianmu = mod.TaiyiTianmu || null;
        ENGINE.TaiyiTuiBu = mod.TaiyiTuiBu || null;
        ENGINE.TaiyiHe = mod.TaiyiHe || null;
        if (ENGINE.Document && typeof ENGINE.Document.loadTables === 'function' && DATA.documentTables) {
          try { ENGINE.Document.loadTables(DATA.documentTables); } catch (e) { console.warn('文书模板注入失败', e); }
        }
        ENGINE.ready = Boolean(ENGINE.ZR || ENGINE.RuleEngine);
        ENGINE.error = null;
        return ENGINE.ready;
      }
    } catch (e) {
      ENGINE.error = e;
    }
  }
  ENGINE.ready = false;
  return false;
}

async function fetchJson(path) {
  // 静态数据用浏览器默认 HTTP 缓存（本地服务器返回 Last-Modified，刷新走 304），
  // 避免每次启动强制重下 ~1.5MB 数据；Service Worker 已禁用，不存在陈旧缓存风险。
  // 2026-12 首屏优化：同路径只发一次请求，结果以 Promise 缓存；
  // 配合 prefetchDataFiles() 在 loadData 开头并行点火全部数据请求，
  // 后续逐行 await 命中缓存，请求并行而处理顺序/依赖完全不变。
  if (!FETCH_CACHE.has(path)) {
    FETCH_CACHE.set(path, (async () => {
      const res = await fetch(path);
      if (!res.ok) throw new Error(`${path} HTTP ${res.status}`);
      return res.json();
    })());
  }
  return FETCH_CACHE.get(path);
}

/** 同路径 fetch 的 Promise 缓存（首屏并行预取用） */
const FETCH_CACHE = new Map();

/** loadData 开头点火：并行发起全部静态数据请求，不等待结果（失败由各自 await 处 catch 兜底） */
function prefetchDataFiles() {
  const files = [
    'data/affairs.json','data/shensha-defs.json','data/shensha-dimensions.json',
    'data/jianshu-yiji.json','data/xiu-yiji.json','data/huangdao-yiji.json','data/shichen-yiji.json',
    'data/fangwei-tables.json','data/yuejiang.json','data/qizheng-siyu.json','data/jianshu-gujue.json',
    'data/canonical-stance.json','data/document-templates.json','data/execution-guide.json',
    'data/fenjin-tables.json','data/three-needles-tables.json','data/taiyang-tables.json',
    'data/kege-tables.json','data/qimen-tables.json','data/xuankong-tables.json','data/duanyu-tables.json',
    'data/huangli-tables.json','data/longshui-tables.json','data/liuren-tables.json',
    'data/ziwei-tables.json','data/ziwei-brightness.json','data/ziwei-aux-brightness.json','data/taiyi-shiji-72.json','data/taiyi-shiji-yang72.json','data/liuyao-tables.json','data/naming-tables.json','data/kangxi-strokes.json','data/dream-tables.json',
    'data/meihua-tables.json','data/liuren-jingduan-tables.json','data/bifa-100.json','data/qimen-shigan.json','data/zhouyi-yaoci.json',
    'data/taiyi-tables.json','data/cases.json','data/hour-table.json','data/ri-biao.json',
    'data/jiuxing-tables.json','data/rishen-tables.json','data/qili-atlas.json',
    'data/guiren-tables.json','data/xiuzao-tables.json','data/tianke-tables.json',
    'data/zhisha-tables.json','data/minggua-tables.json','data/kb-index.json',
    'data/classics-corpus.json','data/classics-full.json','data/classics-sources.json','data/zaofu-gods-raw.json',
    'data/yanjian-tables.json','data/dahui-tables.json','data/gua-shen-table.json'
  ];
  for (const f of files) {
    try { void fetchJson(f).catch(() => {}); } catch (e) { /* 点火失败由正式 await 处兜底 */ }
  }
}

async function loadData() {
  // 首屏优化：先并行点火全部静态数据请求，下方逐行 await 时命中缓存，请求不再串行等待
  prefetchDataFiles();
  DATA.affairs = [];
  DATA.shenshaDefs = [];
  DATA.packs = [];
  DATA.missing = [];
  DATA.canonicalStance = null;
  DATA.hourTable = null;
  DATA.riBiao = null;
  DATA.jiuxingTables = null;
  DATA.rishenTables = null;
  DATA.qiliAtlas = null;
  DATA.classicsCorpus = null;
  DATA.classicsFull = null;
  DATA.kbIndex = null;
  DATA.guirenTables = null;
  DATA.xiuzaoTables = null;
  DATA.tiankeTables = null;
  DATA.zhishaTables = null;
  DATA.mingguaTables = null;
  DATA.ziweiTables = null;
  DATA.liuyaoTables = null;
  DATA.guaShenTable = null;

  try {
    const a = await fetchJson('data/affairs.json');
    DATA.affairs = Array.isArray(a) ? a : [];
  } catch (e) { DATA.missing.push('事项表'); }

  try {
    const s = await fetchJson('data/shensha-defs.json');
    DATA.shenshaDefs = Array.isArray(s) ? s : [];
  } catch (e) { DATA.missing.push('神煞表'); }

  // 第十一批：神煞主事领域/强度/化解维度表 → 注入 ShenshaDetail 引擎
  try {
    const dims = await fetchJson('data/shensha-dimensions.json');
    DATA.shenshaDimensions = dims;
    if (ENGINE.ShenshaDetail && typeof ENGINE.ShenshaDetail.loadDimensions === 'function') {
      try { ENGINE.ShenshaDetail.loadDimensions(dims); }
      catch (e) { console.warn('神煞维度数据注入失败', e); }
    }
  } catch (e) { /* 维度表缺失时神煞列表维持原样，不写入 missing 以免误报 */ }

  // 典籍逐项宜忌表（建除/宿曜/黄黑道/时辰）——用于增强证据链
  const YIJI_FILES = [
    ['jianshu', 'data/jianshu-yiji.json'],
    ['xiu', 'data/xiu-yiji.json'],
    ['huangdao', 'data/huangdao-yiji.json'],
    ['shichen', 'data/shichen-yiji.json'],
  ];
  await Promise.all(YIJI_FILES.map(async ([k, file]) => {
    try {
      const rows = await fetchJson(file);
      DATA.yiji[k] = Array.isArray(rows) ? rows : [];
    } catch (e) { /* 宜忌表缺失时证据链退化为仅规则包，不影响主功能 */ }
  }));

  // 方位深化数据表 → 注入 Fangwei 引擎
  try {
    const fw = await fetchJson('data/fangwei-tables.json');
    DATA.fangweiTables = fw;
    if (ENGINE.Fangwei && typeof ENGINE.Fangwei.loadTables === 'function') ENGINE.Fangwei.loadTables(fw);
  } catch (e) { /* 方位表缺失时方位页退化为占位 */ }

  // 月将 / 七政四余 / 建除民间歌诀 → 注入引擎
  try {
    const yj = await fetchJson('data/yuejiang.json');
    DATA.yuejiangTables = yj;
    if (ENGINE.Yuejiang && typeof ENGINE.Yuejiang.loadTables === 'function') ENGINE.Yuejiang.loadTables(yj);
  } catch (e) { /* 月将缺失时不影响主功能 */ }
  try {
    const qz = await fetchJson('data/qizheng-siyu.json');
    DATA.qizhengTables = qz;
    if (ENGINE.Qizheng && typeof ENGINE.Qizheng.loadTables === 'function') ENGINE.Qizheng.loadTables(qz);
  } catch (e) { /* 七政四余缺失时不影响主功能 */ }
  try { DATA.jianshuGujue = await fetchJson('data/jianshu-gujue.json'); }
  catch (e) { DATA.jianshuGujue = []; }
  // 典籍立场数据（协纪辨方书校订）→ 注入 Canonical 引擎；缺失时相关 UI 优雅降级
  try {
    const stance = await fetchJson('data/canonical-stance.json');
    DATA.canonicalStance = stance;
    if (ENGINE.Canonical && typeof ENGINE.Canonical.loadStance === 'function') {
      try { ENGINE.Canonical.loadStance(stance); }
      catch (e) { console.warn('典籍立场数据注入失败', e); }
    }
  } catch (e) { DATA.canonicalStance = null; }
  // 第十批：文书格式模板（正式择日书 / 简明课单 / 告白文书）；缺失时引擎内置兜底
  try {
    DATA.documentTables = await fetchJson('data/document-templates.json');
    if (ENGINE.Document && typeof ENGINE.Document.loadTables === 'function') ENGINE.Document.loadTables(DATA.documentTables);
  } catch (e) { DATA.documentTables = null; }
  // 日课执行指南数据：时辰/方位/禁忌/补救口径表；缺失时引擎走内置兜底或 UI 显示占位
  try {
    DATA.executionGuide = await fetchJson('data/execution-guide.json');
    if (ENGINE.ExecutionGuide && typeof ENGINE.ExecutionGuide.loadGuide === 'function') {
      try { ENGINE.ExecutionGuide.loadGuide(DATA.executionGuide); }
      catch (e) { console.warn('执行指南数据注入失败', e); }
    }
  } catch (e) { DATA.executionGuide = null; }
  try {
    const fj = await fetchJson('data/fenjin-tables.json');
    DATA.fenjinTables = fj;
    if (ENGINE.Fenjin && typeof ENGINE.Fenjin.loadTables === 'function') ENGINE.Fenjin.loadTables(fj);
  } catch (e) { DATA.fenjinTables = null; }
  // 罗盘模拟器：二十四山（方位表）+ 分金 / 兼向表 → 注入 Compass 引擎
  if (ENGINE.Compass && typeof ENGINE.Compass.loadTables === 'function' && DATA.fangweiTables && DATA.fenjinTables) {
    try {
      ENGINE.Compass.loadTables({ fangwei: DATA.fangweiTables, fenjin: DATA.fenjinTables });
    } catch (e) { console.warn('罗盘数据表注入失败', e); }
  }
  // 罗盘三针：三针定义 + 双山/三合五行局表 → 注入 ThreeNeedles 引擎（缺失时 UI 优雅降级）
  try {
    DATA.threeNeedlesTables = await fetchJson('data/three-needles-tables.json');
    if (ENGINE.ThreeNeedles && typeof ENGINE.ThreeNeedles.loadTables === 'function') {
      try { ENGINE.ThreeNeedles.loadTables(DATA.threeNeedlesTables); }
      catch (e) { console.warn('罗盘三针数据表注入失败', e); }
    }
  } catch (e) { DATA.threeNeedlesTables = null; }
  // 大师级定课所需：太阳到山 / 课格 表
  try {
    const ty = await fetchJson('data/taiyang-tables.json');
    DATA.taiyangTables = ty;
    if (ENGINE.Taiyang && typeof ENGINE.Taiyang.loadTables === 'function') ENGINE.Taiyang.loadTables(ty);
  } catch (e) { DATA.taiyangTables = null; }
  try {
    const kg = await fetchJson('data/kege-tables.json');
    DATA.kegeTables = kg;
    if (ENGINE.Kege && typeof ENGINE.Kege.loadTables === 'function') ENGINE.Kege.loadTables(kg);
  } catch (e) { DATA.kegeTables = null; }
  try {
    const qm = await fetchJson('data/qimen-tables.json');
    DATA.qimenTables = qm;
    if (ENGINE.Qimen && typeof ENGINE.Qimen.loadTables === 'function') ENGINE.Qimen.loadTables(qm);
  } catch (e) { DATA.qimenTables = null; }
  try {
    const xk = await fetchJson('data/xuankong-tables.json');
    DATA.xuankongTables = xk;
    if (ENGINE.Xuankong && typeof ENGINE.Xuankong.loadTables === 'function') ENGINE.Xuankong.loadTables(xk);
  } catch (e) { DATA.xuankongTables = null; }
  try {
    const dy = await fetchJson('data/duanyu-tables.json');
    DATA.duanyuTables = dy;
    if (ENGINE.Duanyu && typeof ENGINE.Duanyu.loadTables === 'function') ENGINE.Duanyu.loadTables(dy);
  } catch (e) { DATA.duanyuTables = null; }
  // 每日黄历表（彭祖百忌 / 七十二候 / 值神 / 冲煞 / 宜忌来源说明）
  try {
    const hl = await fetchJson('data/huangli-tables.json');
    DATA.huangliTables = hl;
    if (ENGINE.Huangli && typeof ENGINE.Huangli.loadTables === 'function') ENGINE.Huangli.loadTables(hl);
  } catch (e) { DATA.huangliTables = null; }

  // 第七批：三式择时与来龙水法 / 案例库数据表 → 注入各自引擎
  try {
    const ls = await fetchJson('data/longshui-tables.json');
    DATA.longshuiTables = ls;
    if (ENGINE.Longshui && typeof ENGINE.Longshui.loadTables === 'function') ENGINE.Longshui.loadTables(ls);
  } catch (e) { DATA.longshuiTables = null; }
  try {
    const lr = await fetchJson('data/liuren-tables.json');
    DATA.liurenTables = lr;
    if (ENGINE.Liuren && typeof ENGINE.Liuren.loadTables === 'function') ENGINE.Liuren.loadTables(lr);
  } catch (e) { DATA.liurenTables = null; }
  // 平台三模块数据表：紫微斗数（引擎内嵌同源回退）/ 六爻纳甲（loadTables 注入）
  try { DATA.ziweiTables = await fetchJson('data/ziwei-tables.json'); }
  catch (e) { DATA.ziweiTables = null; }
  // 辅星亮度表（《全书》卷三成表：禄存/擎羊/陀罗/火星/铃星/文昌/文曲）→ 注入 Ziwei.loadAuxBrightness
  try {
    DATA.ziweiAuxBrightness = await fetchJson('data/ziwei-aux-brightness.json');
    if (ENGINE.Ziwei && typeof ENGINE.Ziwei.loadAuxBrightness === 'function') {
      try { ENGINE.Ziwei.loadAuxBrightness(DATA.ziweiAuxBrightness); }
      catch (e) { console.warn('辅星亮度表注入失败', e); }
    }
  } catch (e) { DATA.ziweiAuxBrightness = null; }
  // 太乙时计阴遁七十二局立成（《古今图书集成》689-692卷）→ 注入 TaiyiShiji.loadShiji72
  try {
    DATA.taiyiShiji72 = await fetchJson('data/taiyi-shiji-72.json');
    DATA.taiyiShijiYang72 = await fetchJson('data/taiyi-shiji-yang72.json');
    if (ENGINE.TaiyiShiji && typeof ENGINE.TaiyiShiji.loadShiji72 === 'function') {
      try { ENGINE.TaiyiShiji.loadShiji72(DATA.taiyiShiji72, DATA.taiyiShijiYang72); }
      catch (e) { console.warn('时计立成注入失败', e); }
    }
  } catch (e) { DATA.taiyiShiji72 = null; DATA.taiyiShijiYang72 = null; }
  try {
    DATA.liuyaoTables = await fetchJson('data/liuyao-tables.json');
    if (ENGINE.Liuyao && typeof ENGINE.Liuyao.loadTables === 'function') {
      try { ENGINE.Liuyao.loadTables(DATA.liuyaoTables); }
      catch (e) { console.warn('六爻数据表注入失败', e); }
    }
  } catch (e) { DATA.liuyaoTables = null; }
  // 卦身逐卦表（卜筮正宗第二篇）→ 注入 GuaShen 引擎
  try {
    DATA.guaShenTable = await fetchJson('data/gua-shen-table.json');
    if (ENGINE.GuaShen && typeof ENGINE.GuaShen.loadData === 'function') ENGINE.GuaShen.loadData(DATA.guaShenTable);
  } catch (e) { DATA.guaShenTable = null; }
  // 阶段二三模块数据表：起名五格/字表、梦境意象表、梅花卦表 → 注入各自引擎；
  // 缺失时相关视图显示占位或由引擎内嵌回退表兜底，不影响其余功能。
  try {
    DATA.namingTables = await fetchJson('data/naming-tables.json');
    if (ENGINE.Naming && typeof ENGINE.Naming.loadTables === 'function') {
      try { ENGINE.Naming.loadTables(DATA.namingTables); }
      catch (e) { console.warn('起名数据表注入失败', e); }
    }
    // 康熙字典笔画（取名专用站点校）：合并进笔画表，康熙笔画优先于简化表
    try {
      const kx = await fetchJson('data/kangxi-strokes.json');
      if (kx && ENGINE.Naming && typeof ENGINE.Naming.mergeKangxiStrokes === 'function') {
        DATA.kangxiStrokes = ENGINE.Naming.mergeKangxiStrokes(kx);
      }
    } catch (e) { console.warn('康熙笔画表加载失败，沿用简化笔画表', e); }
  } catch (e) { DATA.namingTables = null; }
  try {
    DATA.dreamTables = await fetchJson('data/dream-tables.json');
    if (ENGINE.Dream && typeof ENGINE.Dream.loadData === 'function') {
      try { ENGINE.Dream.loadData(DATA.dreamTables); }
      catch (e) { console.warn('梦境数据表注入失败', e); }
    }
  } catch (e) { DATA.dreamTables = null; }
  try {
    DATA.meihuaTables = await fetchJson('data/meihua-tables.json');
    if (ENGINE.Meihua && typeof ENGINE.Meihua.loadTables === 'function') {
      try { ENGINE.Meihua.loadTables(DATA.meihuaTables); }
      catch (e) { console.warn('梅花数据表注入失败', e); }
    }
  } catch (e) { DATA.meihuaTables = null; }
  // 大六壬课式精断表 → 注入精断引擎；缺失时精断区显示占位，不影响排盘主流程
  try {
    const ljd = await fetchJson('data/liuren-jingduan-tables.json');
    DATA.liurenJingduanTables = ljd;
    if (ENGINE.LiurenJingduan && typeof ENGINE.LiurenJingduan.loadData === 'function') ENGINE.LiurenJingduan.loadData(ljd);
    const bifa = await fetchJson('data/bifa-100.json');
    DATA.bifaData = bifa;
    if (ENGINE.LiurenJingduan && typeof ENGINE.LiurenJingduan.loadBifa === 'function') ENGINE.LiurenJingduan.loadBifa(bifa);
    DATA.qimenShigan = await fetchJson('data/qimen-shigan.json');
    DATA.zhouyiYaoci = await fetchJson('data/zhouyi-yaoci.json');
  } catch (e) { DATA.liurenJingduanTables = null; }
  try {
    const ty = await fetchJson('data/taiyi-tables.json');
    DATA.taiyiTables = ty;
    if (ENGINE.Taiyi && typeof ENGINE.Taiyi.loadTables === 'function') ENGINE.Taiyi.loadTables(ty);
  } catch (e) { DATA.taiyiTables = null; }
  try {
    const cs = await fetchJson('data/cases.json');
    DATA.casesData = cs;
    if (ENGINE.Cases && typeof ENGINE.Cases.loadData === 'function') ENGINE.Cases.loadData(cs);
  } catch (e) { DATA.casesData = null; }
  // 协纪第三轮：十二时辰宜忌精表数据 → 注入 HourTable 引擎；缺失时 UI 走优雅降级
  try {
    const ht = await fetchJson('data/hour-table.json');
    DATA.hourTable = ht;
    if (ENGINE.HourTable && typeof ENGINE.HourTable.loadData === 'function') {
      try { ENGINE.HourTable.loadData(ht); }
      catch (e) { console.warn('时辰精表数据注入失败', e); }
    }
  } catch (e) { DATA.hourTable = null; }
  // 协纪卷三十二·日表定局 → 注入 RiBiao 引擎，并用于校准 HourTable 时辰评估
  try {
    const rb = await fetchJson('data/ri-biao.json');
    DATA.riBiao = rb;
    if (ENGINE.RiBiao && typeof ENGINE.RiBiao.loadData === 'function') {
      try { ENGINE.RiBiao.loadData(rb); } catch (e) { console.warn('日表定局数据注入失败', e); }
    }
  } catch (e) { DATA.riBiao = null; }
  // 协纪卷九·时神测算数据表 → 注入 ShichenJiuxing 引擎；缺失时相关 UI 走优雅降级
  try {
    const jx = await fetchJson('data/jiuxing-tables.json');
    DATA.jiuxingTables = jx;
    if (ENGINE.ShichenJiuxing && typeof ENGINE.ShichenJiuxing.loadData === 'function') {
      try { ENGINE.ShichenJiuxing.loadData(jx); }
      catch (e) { console.warn('时神测算数据注入失败', e); }
    }
  } catch (e) { DATA.jiuxingTables = null; }
  // 协纪卷九·日神干支精表数据 → 注入 RishenTable 引擎；缺失时相关 UI 走优雅降级
  try {
    const rs = await fetchJson('data/rishen-tables.json');
    DATA.rishenTables = rs;
    if (ENGINE.RishenTable && typeof ENGINE.RishenTable.loadData === 'function') {
      try { ENGINE.RishenTable.loadData(rs); }
      catch (e) { console.warn('日神干支精表数据注入失败', e); }
    }
  } catch (e) { DATA.rishenTables = null; }
  // 神煞起例图谱数据（卷九立成分类）→ 注入 QiliAtlas 引擎；缺失时 UI 走优雅降级
  try {
    const qa = await fetchJson('data/qili-atlas.json');
    DATA.qiliAtlas = qa;
    if (ENGINE.QiliAtlas && typeof ENGINE.QiliAtlas.loadData === 'function') {
      try { ENGINE.QiliAtlas.loadData(qa); }
      catch (e) { console.warn('起例图谱数据注入失败', e); }
    }
  } catch (e) { DATA.qiliAtlas = null; }
  // 典籍原文语料 → 注入 Classics 引擎；缺失时 UI 走优雅降级
  try {
    const cc = await fetchJson('data/classics-corpus.json');
    DATA.classicsCorpus = cc;
    if (ENGINE.Classics && typeof ENGINE.Classics.loadData === 'function') {
      try { ENGINE.Classics.loadData(cc); }
      catch (e) { console.warn('典籍语料数据注入失败', e); }
    }
  } catch (e) { DATA.classicsCorpus = null; }
  // 点校本全文语料（36卷完整原文，约 788KB）→ 注入 Classics.loadFull；失败时点校本模式显示占位
  try {
    const cf = await fetchJson('data/classics-full.json');
    DATA.classicsFull = cf;
    if (ENGINE.Classics && typeof ENGINE.Classics.loadFull === 'function') {
      try { ENGINE.Classics.loadFull(cf); }
      catch (e) { console.warn('点校本全文注入失败', e); }
    }
  } catch (e) { DATA.classicsFull = null; }
  // 典籍溯源：35篇已落地典籍原文与校核记录
  try { DATA.classicsSources = await fetchJson('data/classics-sources.json'); }
  catch (e) { DATA.classicsSources = null; }
  // 知识中心索引（文档索引 + 摘要）→ 注入 Knowledge 引擎；缺失时 UI 走优雅降级，APP 内不读 md 原文
  try {
    DATA.kbIndex = await fetchJson('data/kb-index.json');
    if (ENGINE.Knowledge && typeof ENGINE.Knowledge.loadData === 'function') {
      try { ENGINE.Knowledge.loadData(DATA.kbIndex); }
      catch (e) { console.warn('知识索引注入失败', e); }
    }
  } catch (e) { DATA.kbIndex = null; }

  // 协纪卷四：阴阳大小会 / 二十种厌建硬凶日数据表 → 注入 Dahui / Yanjian 引擎；缺失时 UI 优雅降级
  try {
    const dh = await fetchJson('data/dahui-tables.json');
    DATA.dahuiTables = dh;
    if (ENGINE.Dahui && typeof ENGINE.Dahui.loadData === 'function') {
      try { ENGINE.Dahui.loadData(dh); }
      catch (e) { console.warn('阴阳大小会数据注入失败', e); }
    }
  } catch (e) { DATA.dahuiTables = null; }
  try {
    const yj = await fetchJson('data/yanjian-tables.json');
    DATA.yanjianTables = yj;
    if (ENGINE.Yanjian && typeof ENGINE.Yanjian.loadData === 'function') {
      try { ENGINE.Yanjian.loadData(yj); }
      catch (e) { console.warn('厌建硬凶日数据注入失败', e); }
    }
  } catch (e) { DATA.yanjianTables = null; }

  // 协纪卷三十三/三十四：天克地冲忌日表 / 制煞方法表 → 注入 Tianke / Zhisha 引擎；缺失时相关 UI 优雅降级
  try {
    DATA.tiankeTables = await fetchJson('data/tianke-tables.json');
    if (ENGINE.Tianke && typeof ENGINE.Tianke.loadData === 'function') {
      try { ENGINE.Tianke.loadData(DATA.tiankeTables); }
      catch (e) { console.warn('天克地冲数据注入失败', e); }
    }
  } catch (e) { DATA.tiankeTables = null; }
  try {
    DATA.zhishaTables = await fetchJson('data/zhisha-tables.json');
    if (ENGINE.Zhisha && typeof ENGINE.Zhisha.loadData === 'function') {
      try { ENGINE.Zhisha.loadData(DATA.zhishaTables); }
      catch (e) { console.warn('制煞数据注入失败', e); }
    }
  } catch (e) { DATA.zhishaTables = null; }

  // 协纪卷七·贵人吉时 / 卷八·修造择方数据表 → 注入 Guiren / Xiuzao 引擎；缺失时相关 UI 优雅降级
  try {
    DATA.guirenTables = await fetchJson('data/guiren-tables.json');
    if (ENGINE.Guiren && typeof ENGINE.Guiren.loadData === 'function') {
      try { ENGINE.Guiren.loadData(DATA.guirenTables); }
      catch (e) { console.warn('贵人吉时数据注入失败', e); }
    }
  } catch (e) { DATA.guirenTables = null; }
  try {
    DATA.xiuzaoTables = await fetchJson('data/xiuzao-tables.json');
    if (ENGINE.Xiuzao && typeof ENGINE.Xiuzao.loadData === 'function') {
      try { ENGINE.Xiuzao.loadData(DATA.xiuzaoTables); }
      catch (e) { console.warn('修造择方数据注入失败', e); }
    }
  } catch (e) { DATA.xiuzaoTables = null; }

  // 年度方位总览：注入修造择方 / 贵人年神表（xiuzao / guiren 兼容双字段名）；
  // 引擎或数据缺失时跳过，overview() 各源函数自带回退，UI 走优雅降级。
  if (ENGINE.AnnualOverview && typeof ENGINE.AnnualOverview.loadTables === 'function') {
    try {
      ENGINE.AnnualOverview.loadTables({
        xiuzao: DATA.xiuzaoTables || undefined,
        xiuzaoTables: DATA.xiuzaoTables || undefined,
        guiren: DATA.guirenTables || undefined,
        guirenTables: DATA.guirenTables || undefined
      });
    } catch (e) { console.warn('年度方位总览数据注入失败', e); }
  }

  // 年度修造吉神方（协纪年表四组吉神）：原始数据 → 注入 ZaofuGods 引擎；
  // fetch 失败时引擎未持数据，相关 UI 显示占位（节点有内置规律推算兜底），不影响其余功能。
  try {
    const zg = await fetchJson('data/zaofu-gods-raw.json');
    DATA.zaofuGodsRaw = zg;
    if (ENGINE.ZaofuGods && typeof ENGINE.ZaofuGods.loadData === 'function') {
      try { ENGINE.ZaofuGods.loadData(zg); }
      catch (e) { console.warn('修造吉神数据注入失败', e); }
    }
  } catch (e) { DATA.zaofuGodsRaw = null; }

  // 男女九宫命卦与八宅游年表 → 注入 Minggua 引擎；缺失时相关卡片优雅降级
  try {
    DATA.mingguaTables = await fetchJson('data/minggua-tables.json');
    if (ENGINE.Minggua && typeof ENGINE.Minggua.loadData === 'function') {
      try { ENGINE.Minggua.loadData(DATA.mingguaTables); }
      catch (e) { console.warn('命卦八宅数据注入失败', e); }
    }
  } catch (e) { DATA.mingguaTables = null; }

  // 合婚→嫁娶应期建议：把已有的天克地冲 / 命卦八宅表注入 HunyinTiming 引擎；缺失时引擎走算法兜底
  if (ENGINE.HunyinTiming && typeof ENGINE.HunyinTiming.loadTables === 'function') {
    try {
      ENGINE.HunyinTiming.loadTables({
        tianke: DATA.tiankeTables, tiankeTables: DATA.tiankeTables,
        minggua: DATA.mingguaTables, mingguaTables: DATA.mingguaTables,
      });
    } catch (e) { console.warn('合婚应期数据表注入失败', e); }
  }

  await Promise.all(PACK_SOURCES.map(async (src) => {
    try {
      const p = await fetchJson(src.file);
      DATA.packs.push({
        id: p.id || src.id,
        name: p.name || src.name,
        source: p.source || '',
        version: p.version || '',
        note: p.note || '',
        rules: Array.isArray(p.rules) ? p.rules : [],
      });
    } catch (e) {
      DATA.missing.push(src.name);
      DATA.packs.push({ id: src.id, name: src.name, source: '', version: '', note: '规则数据缺失', rules: [] });
    }
  }));

  // 自定义规则包（用户导入，持久化于 localStorage）——不覆盖内置四包
  DATA.customPacks = loadCustomPacks();
  DATA.customPacks.forEach((p) => {
    if (!DATA.packs.some((x) => x.id === p.id)) DATA.packs.push(normalizePack(p));
  });

  // 保持 PACK_SOURCES 的顺序（自定义包排在内置包之后）
  const order = PACK_SOURCES.map((p) => p.id);
  DATA.packs.sort((a, b) => {
    const ia = order.indexOf(a.id), ib = order.indexOf(b.id);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return 0;
  });
  state.packIds = state.packIds.filter((id) => DATA.packs.some((p) => p.id === id));
}

/** 规则包对象归一化：保证 id/name/source/version/note/rules 字段齐全 */
function normalizePack(p) {
  return {
    id: String(p.id || ''),
    name: String(p.name || p.id || '未命名规则包'),
    source: String(p.source || ''),
    version: String(p.version || ''),
    note: String(p.note || ''),
    rules: Array.isArray(p.rules) ? p.rules : [],
  };
}

/* ------------------------------------------------------------------ 「我的」典籍依据卡片 */
/** bookInfo() → 典籍依据折叠卡；引擎/数据缺失优雅降级 */
function renderCanonicalBookCard() {
  const box = $('#canonBookContent');
  if (!box) return;
  const C = getCanonical();
  if (!C || typeof C.bookInfo !== 'function') {
    box.innerHTML = '<div class="empty-state">典籍立场引擎或数据未加载，典籍依据暂不可用；其余功能不受影响。</div>';
    return;
  }
  let b;
  try { b = C.bookInfo(); } catch (e) { console.warn('典籍依据读取失败', e); box.innerHTML = '<div class="empty-state">典籍依据暂不可用。</div>'; return; }
  if (!b || typeof b !== 'object') { box.innerHTML = '<div class="empty-state">典籍依据暂不可用。</div>'; return; }
  const kv = (k, v) => `<div class="canon-book__row"><span class="canon-book__k">${esc(k)}</span><span class="canon-book__v">${v}</span></div>`;
  const url = b.url ? String(b.url) : '';
  const urlHtml = url
    ? `<a class="canon-book__url" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(url)} ↗</a>`
    : '<span class="canon-book__v">未提供在线链接</span>';
  const structured = [
    kv('成书年代', `${esc(b.era || '')}（${esc(b.year || '')} 年）`.trim()),
    kv('卷数', esc(b.volumes || '') + ' 卷'),
    kv('结构', esc(b.structure || '')),
    kv('核心立场', esc(b.stance || '')),
    kv('Online URL', urlHtml),
  ].join('');
  const levels = b.levels && typeof b.levels === 'object' ? b.levels : {};
  const levelHtml = Object.keys(levels).map((k) => {
    const lv = levels[k] || {};
    return `<li class="canon-level"><span class="canon-badge canon-badge--${esc(canonicalClass(k))}">${esc(lv.label || k)}</span><span>${esc(lv.desc || '')}</span></li>`;
  }).join('');
  const rules = Array.isArray(b.keyRules) && b.keyRules.length
    ? '<ol class="canon-rules">' + b.keyRules.map((r) => `<li>${esc(r)}</li>`).join('') + '</ol>'
    : '<p class="hint">典籍要点数据未提供。</p>';
  const jss = b.jianshuJishen && typeof b.jianshuJishen === 'object' && Object.keys(b.jianshuJishen).length
    ? '<details class="canon-jss"><summary>建除吉神对照</summary><ul class="canon-jss__list">' +
      Object.keys(b.jianshuJishen).map((k) => `<li><strong>${esc(k)}日</strong>：${esc((b.jianshuJishen[k] || []).join('、'))}</li>`).join('') +
      '</ul></details>'
    : '';
  box.innerHTML =
    `<p class="canon-book__name">《${esc(b.name || '钦定协纪辨方书')}》</p>` +
    kv('作者', esc(b.author || '')) +
    structured +
    `<div class="canon-block"><p class="canon-block__title">三级典籍立场</p><ul class="canon-levels">${levelHtml || '<li class="hint">立场分级数据未提供。</li>'}</ul></div>` +
    `<div class="canon-block"><p class="canon-block__title">核心义例要点 <small>keyRules</small></p>${rules}</div>` +
    jss +
    (b.note ? `<p class="canon-book__note">${esc(b.note)}</p>` : '') +
    (b.source ? `<p class="canon-book__source">校订依据：${esc(b.source)}</p>` : '') +
    `<p class="canon-book__disclaimer">成书年代以清乾隆四年（1739）为准（旧文档误作雍正，已纠正）。典籍立场属文献考据层，与民俗口径并列呈现，不宣称术数权威，不构成现实决策依据。</p>`;
}

/* ------------------------------------------------------------------ 命卦八宅 / 洪范五行山家（文化层） */

/**
 * 取 Minggua 引擎：未加载或数据表未注入一律返回 null，由渲染层优雅降级。
 * 数据表随模块 loadData 注入；引擎缺失或 fetch 失败时卡片显示占位，不影响其余功能。
 */
function getMinggua() {
  const M = ENGINE && ENGINE.Minggua;
  if (!M || typeof M.mingGuaOf !== 'function' || typeof M.fangWeiStars !== 'function') return null;
  return M;
}
/** 取 Hongfan 引擎：纯函数无数据依赖，未加载时返回 null */
function getHongfan() {
  const H = ENGINE && ENGINE.Hongfan;
  if (!H || typeof H.hongfanOf !== 'function' || typeof H.yearKeShan !== 'function') return null;
  return H;
}

/**
 * 四正山（子午卯酉）在卷二原表即以卦名（坎离震兑）列入洪范五行，24 山全覆盖，故不再做展示层兜底。
 * 年月克山家统一由引擎按卷二「墓龙变运」判定：年干五鼠遁顺数丑辰未戌得墓运干支，取其纳音，
 * 年（月）纳音克之即为克该山组；旧版「年干纳音克山洪范五行」近似表已删除（2026-12 校订）。
 */

/** 命卦折叠卡默认年份：优先档案生日年，否则当前年；非法年份回退当前年 */
function mingguaDefaultYear() {
  const m = /^(\d{4})-\d{2}-\d{2}$/.exec(String(state.profile.birthDate || ''));
  const y = m ? Number(m[1]) : new Date().getFullYear();
  return Number.isInteger(y) && y >= 1900 && y <= 2100 ? y : new Date().getFullYear();
}

/**
   * 渲染「命卦与八宅方位」折叠卡（我的页）：
   * mingGuaOf → X命卦（东四命/西四命）+ 三元；fangWeiStars → 四吉方/四凶方（绿色/红色），
   * 每条显示 modern 白话方位 + note/source；并按《协纪》卷二大游年爻变推演并列异说
   * （通行表与推演不同的星，在 note 中如实标明「推演作X方，各书有异」，不裁决）。
   * 引擎/数据缺失优雅降级。
 */
function renderMingguaCard() {
  const box = $('#mingguaContent');
  if (!box) return;
  const M = getMinggua();
  if (!M || !DATA.mingguaTables) {
    box.innerHTML = '<div class="empty-state">命卦引擎或八宅数据表未加载，命卦与八宅方位暂不可用；其余功能不受影响。</div>';
    return;
  }
  const yearEl = $('#mingguaYear');
  const genderEl = $('#mingguaGender');
  const year = parseInt((yearEl && yearEl.value) || '', 10);
  if (!Number.isInteger(year) || year < 1900 || year > 2100) {
    box.innerHTML = '<div class="empty-state">请输入 1900–2100 之间的出生年份。</div>';
    return;
  }
  const gender = genderEl && genderEl.value === '女' ? '女' : '男';
  let mg, stars, yuan;
  try {
    mg = M.mingGuaOf(year, gender);
    if (!mg || typeof mg !== 'object') throw new Error('空结果');
    stars = M.fangWeiStars(mg.gua);
    if (!stars || !Array.isArray(stars.good) || !Array.isArray(stars.bad)) throw new Error('八宅表为空');
    yuan = typeof M.yuanOf === 'function' ? M.yuanOf(year) : '';
  } catch (e) {
    console.warn('命卦八宅评估失败', e);
    box.innerHTML = '<div class="empty-state">命卦或八宅表暂不可用，请检查年份/性别或稍后重试；其余功能不受影响。</div>';
    return;
  }
  const eastWest = /东四/.test(String(mg.eastOrWest)) ? 'tag--good' : 'tag--bad';
  // 协纪卷二大游年推演：与通行八宅表并列的另一口径（异说不裁决）
  let derived = null;
  try {
    const Y = ENGINE && ENGINE.YouNian;
    if (Y && typeof Y.bigYouNian === 'function') {
      derived = Y.bigYouNian(mg.gua).stars;
    }
  } catch (e) { console.warn('大游年推演不可用，异说并列跳过', e); }
  const head =
    `<div class="mg-verdict">` +
      `<span class="mg-verdict__name">${esc(mg.name || '中')}命卦（${esc(mg.eastOrWest || '—')}）</span>` +
      `<span class="mg-verdict__yuan">${esc(yuan ? yuan + '元' : '')} · ${esc(year)} 年出生 · ${esc(gender)}命</span>` +
      `<span class="tag ${eastWest}">${esc(mg.eastOrWest || '')}</span>` +
    `</div>`;
  const group = (title, list, good, badgeClass) => {
    const items = Array.isArray(list) ? list : [];
    return `<div class="mg-group">` +
      `<p class="mg-group__head">${esc(title)} <span class="tag ${badgeClass}">${items.length} 方</span></p>` +
      `<div class="mg-list">` + items.map((s) => {
        const fang = String(s.fang || '—');
        const modern = String(s.modern || fang);
        const d = derived && derived[s.star];
        const alt = d && d.gua && d.gua + '方' !== fang
          ? `《协纪》卷二大游年爻变推演作「${d.gua}方」（${d.yao}）；此处列通行八宅表，两说并列、各书有异，不裁决。`
          : '';
        return `<details class="mg-item ${good ? 'mg-item--good' : 'mg-item--bad'}">` +
          `<summary class="mg-item__head"><span><span class="mg-item__star">${esc(s.star || '')}</span>` +
            `<span class="mg-item__fang">${esc(fang)} · ${esc(modern)}</span>` +
            `<span class="tag ${good ? 'tag--good' : 'tag--bad'}">${esc(s.verdict || '')}</span></span></summary>` +
          `<div class="mg-item__body">` +
            `<p class="mg-item__note">${esc(s.note || '')}</p>` +
            (alt ? `<p class="mg-item__note">${esc(alt)}</p>` : '') +
            `<p class="mg-item__source">出处：${esc(s.source || '未注明')}</p>` +
          `</div>` +
        `</details>`;
      }).join('') + `</div>` +
    `</div>`;
  };
  box.innerHTML = head +
    group('四吉方（生气 · 天医 · 延年 · 伏位）', stars.good, true, 'tag--good') +
    group('四凶方（绝命 · 五鬼 · 六煞 · 祸害）', stars.bad, false, 'tag--bad') +
    (mg.note || stars.note ? `<p class="mg-note">${esc([mg.note, stars.note].filter(Boolean).join(' '))}</p>` : '');
}

/** 当前年份完整干支：优先历法引擎（按立春换年），缺失时按公历近似（文化层，不细分立春前后） */
function hongfanYearPillar(dateStr) {
  const GAN = '甲乙丙丁戊己庚辛壬癸';
  const ZHI = '子丑寅卯辰巳午未申酉戌亥';
  const info = getDayInfo(dateStr || state.selectedDate);
  const g = info && info.ganzhi && info.ganzhi.year;
  let gan = '';
  let zhi = '';
  if (g) {
    if (typeof g.gan === 'string' && GAN.includes(g.gan)) gan = g.gan;
    else if (Number.isInteger(g.gi)) gan = GAN[((g.gi % 10) + 10) % 10];
    const z0 = typeof g.zhi === 'string' ? g.zhi.charAt(0) : '';
    if (z0 && ZHI.includes(z0)) zhi = z0;
    else if (Number.isInteger(g.zi)) zhi = ZHI[((g.zi % 12) + 12) % 12];
  }
  if (!gan || !zhi) {
    const d = parseDate(dateStr || state.selectedDate);
    const y = d.getFullYear();
    if (!gan) gan = GAN[(((y - 4) % 10) + 10) % 10];
    if (!zhi) zhi = ZHI[(((y - 4) % 12) + 12) % 12];
  }
  return { gan, zhi, name: gan + zhi };
}

/** 渲染方位页「山家洪范五行」小卡：hongfanOf + yearKeShan（墓龙变运口径）；引擎缺失优雅降级 */
function renderHongfanCard(dateStr) {
  const box = $('#hongfanContent');
  if (!box) return;
  const H = getHongfan();
  if (!H) {
    box.innerHTML = '<div class="empty-state">洪范五行引擎未加载，山家五行与年月克山家暂不可用；其余功能不受影响。</div>';
    return;
  }
  const sel = $('#hongfanShan');
  const shan = (sel && sel.value) || '子';
  let hf, ke, year, afterDongzhi = false;
  try {
    hf = H.hongfanOf(shan);
    year = hongfanYearPillar(dateStr);
    const day = getDayInfo(dateStr || state.selectedDate);
    afterDongzhi = typeof H.isAfterDongzhi === 'function' ? !!H.isAfterDongzhi(day) : false;
    ke = H.yearKeShan(year, shan, undefined, { afterDongzhi });
  } catch (e) {
    console.warn('洪范五行评估失败', e);
    box.innerHTML = '<div class="empty-state">洪范五行计算失败，请重试；其余功能不受影响。</div>';
    return;
  }
  if (!hf || typeof hf !== 'object' || !hf.element || hf.element === '未详') {
    box.innerHTML = '<div class="empty-state">未识别的山，请选择二十四山之一。</div>';
    return;
  }
  const hit = !!(ke && ke.isHit);
  const known = !!(ke && ke.known);
  const my = ke && ke.muYun;
  const yn = ke && ke.pillarNayin;
  const verdict = !known ? ' · 干支不全 · 未详' : hit ? ' · 年月克山家 · 忌' : ' · 不克山家 · 平';
  box.innerHTML =
    `<div class="hf-head">` +
      `<span class="hf-head__shan">${esc(hf.shan || shan)}山</span>` +
      `<span class="hf-head__el">洪范五行 · ${esc(hf.element || '未详')}</span>` +
      `<span class="hf-head__mu">墓库 · ${esc(hf.mu || '—')}</span>` +
    `</div>` +
    `<div class="hf-head" style="margin-top:6px">` +
      `<span class="hf-head__el">${esc(year.name)}年 · 纳音${esc((yn && yn.name) || '—')}${yn ? '（' + esc(yn.element) + '）' : ''}</span>` +
      `<span class="hf-head__mu">墓运 · ${esc(my ? my.ganzhi + '（' + my.name + '·' + my.element + '）' : '—')}</span>` +
      (afterDongzhi ? `<span class="hf-head__el">冬至后 · 金山换运（岁君仍属${esc(year.name)}年）</span>` : '') +
    `</div>` +
    `<p class="hf-ke ${hit ? 'hf-ke--hit' : 'hf-ke--plain'}">` +
      `<strong>${esc(year.name)}年${verdict}</strong>` +
      `<span class="hf-ke__note">${esc((ke && ke.note) || '')}</span>` +
      `<span class="hf-ke__source">出处：${esc((ke && ke.source) || (hf.source || '未注明'))}</span>` +
    `</p>`;
}

/** 渲染方位页「八卦纳甲三合」辨析卡：原文照录 + 协纪按语「存而不取」（文献层，不判吉凶） */
function renderNajiaCard() {
  const box = $('#najiaContent');
  if (!box) return;
  const N = ENGINE && ENGINE.NajiaSanhe;
  if (!N || typeof N.fengShui !== 'function') {
    box.innerHTML = '<div class="empty-state">纳甲三合辨析引擎未加载；不影响其余功能。</div>';
    return;
  }
  let rows, st;
  try {
    rows = N.fengShui();
    st = N.stance();
  } catch (e) {
    console.warn('纳甲三合辨析失败', e);
    box.innerHTML = '<div class="empty-state">纳甲三合辨析暂不可用；不影响其余功能。</div>';
    return;
  }
  const table = (Array.isArray(rows) ? rows : []).map(r =>
    `<div class="nj-row"><span class="nj-row__gua">${esc(r.gua)}（${esc(r.zhi)}）</span>` +
    `<span class="nj-row__sanhe">${esc(r.sanhe)}</span>` +
    `<span class="nj-row__note">${esc(r.note)}</span></div>`
  ).join('');
  box.innerHTML =
    `<p class="nj-lead">四正卦兼纳八支（取与本卦支为三合局，地理家净阴净阳所本）：</p>` +
    `<div class="nj-table">${table}</div>` +
    `<blockquote class="nj-quote">${esc((st && st.quote) || '')}</blockquote>` +
    `<p class="nj-stance"><strong>${esc((st && st.conclusion) || '存而不取')}</strong>　出处：${esc((st && st.source) || '未注明')}</p>`;
}

/* ------------------------------------------------------------------ 「我的」神煞起例图谱 / 典籍原文检索 */

/** 典籍检索当前模式：'extract'（摘录，原有行为）/ 'full'（点校本全文） */
let classicsMode = 'extract';

/** 取 QiliAtlas 引擎：未加载或方法缺失一律返回 null，由渲染层优雅降级 */
function getQiliAtlas() {
  const A = ENGINE && ENGINE.QiliAtlas;
  if (!A || typeof A !== 'object' || typeof A.allCategories !== 'function') return null;
  return A;
}
/** 取 Classics 引擎：未加载时返回 null，由渲染层优雅降级 */
function getClassics() {
  const C = ENGINE && ENGINE.Classics;
  if (!C || typeof C !== 'object') return null;
  return C;
}

/**
 * 神煞 id → 中文展示名。优先级：
 *   1) shensha-defs.json 中 id 完全一致；
 *   2) 去前缀后与 defs 的 id/name 比对（图谱 id 如 js-建 / hd-青龙 / xiu-角 与 defs 的 jc_jian / huangdao_qinglong / xiu_jiao 命名不同）；
 *   3) 取 id 中「-」后的中文部分（如 tian-she → 天赦、shi-e-da-bai → （十日））；
 *   4) 回退 id 本身。
 * 注意：维度表 items[].name 是「主事领域」描述，绝不当作名称。
 */
function shenshaName(id) {
  const key = String(id == null ? '' : id).trim();
  if (!key) return '';
  const defs = DATA.shenshaDefs || [];
  const exact = defs.find((d) => d && String(d.id) === key);
  if (exact && exact.name) return String(exact.name);

  // 归一化：小写、去 _ - 与常见英文前缀，取尾部中文/拼音段
  const norm = (s) => String(s || '').toLowerCase().replace(/[_-]/g, '');
  const tail = key.replace(/^[a-z]+-/i, '');           // js-建 → 建；hd-青龙 → 青龙；xiu-角 → 角
  const normTail = norm(tail);
  const byNorm = defs.find((d) => d && (norm(d.id) === norm(key) || norm(d.id) === normTail || norm(d.name) === normTail));
  if (byNorm && byNorm.name) return String(byNorm.name);
  const byTail = defs.find((d) => d && d.name && String(d.name) === tail);
  if (byTail) return String(byTail.name);

  // 常见简写映射（图谱 id 与 defs id 体系不同且无法归一化匹配者）
  const ALIAS = {
    'tian-she': '天赦', 'tianyi-guiren': '天乙贵人', 'lvshen': '禄神', 'shi-e-da-bai': '十恶大败',
    'chongri': '冲日', 'zhongsang': '重丧', 'xiao-hao': '小耗', 'da-hao': '大耗',
    'tufu-symbol': '土符', 'dihuang': '地囊', 'zaisha': '灾煞', 'yinyangcuo': '阴阳差错',
    'yanggongji': '杨公忌', 'furi': '复日', 'shengqi': '生气', 'hongsha': '红沙', 'shousi': '受死',
    'yima': '驿马', 'tiancang': '天仓', 'tianwu': '天巫', 'fude': '福厚', 'xueren': '血刃',
    'siqi': '死气', 'sijue': '四绝', 'sili': '四离', 'suisha': '岁煞', 'jiesha': '劫煞',
    'sansha': '三煞', 'wuhuang': '五黄', 'yuesha': '月煞', 'tiande': '天德', 'tiandehe': '天德合',
    'yuede': '月德', 'yuedehe': '月德合', 'yueen': '月恩', 'yuekong': '月空', 'yuepo': '月破',
    'taisui': '太岁', 'suipo': '岁破', 'suide': '岁德', 'suidehe': '岁德合', 'huangfan': '黄幡', 'baowei': '豹尾',
  };
  if (ALIAS[key]) return ALIAS[key];

  // 末段含中文：取「-」后最后一段作为展示名（js-建 → 建；hd-玄武 → 玄武；xiu-角 → 角）
  const parts = key.split('-');
  const last = parts[parts.length - 1];
  if (/[\u4e00-\u9fa5]/.test(last)) return last;
  return key;
}

/**
 * 读取 stats()：引擎实返 {total(类目数), byGroup, mapped(已映射神煞数), unmapped}。
 * 兼容旧命名 mappedCount/totalCount 等；totals 表示类目数，mapped 表示神煞映射数，含义不可互换。
 */
function atlasStats(st) {
  if (!st || typeof st !== 'object') return null;
  const pick = (obj, keys) => {
    for (const k of keys) if (obj[k] != null && Number.isFinite(Number(obj[k]))) return Number(obj[k]);
    return null;
  };
  const mapped = pick(st, ['mapped', 'mappedCount', 'mappingCount', 'mappedNum']);
  const total = pick(st, ['total', 'totalCount', 'categories', 'totalNum']);
  const unmapped = pick(st, ['unmapped', 'unmappedCount']);
  const byGroup = st.byGroup && typeof st.byGroup === 'object' ? st.byGroup : null;
  return mapped != null || total != null ? { mapped, total, unmapped, byGroup } : null;
}

/** 当前选中的图谱分组（内存态，默认年神） */
let qiliAtlasGroup = '年神';

/** 渲染神煞起例图谱：stats + 四组 tab + 各类起例（名称/说明/神煞列表）+ 近似归类标注 */
function renderQiliAtlas() {
  const statsBox = $('#qiliAtlasStats');
  const tabsBox = $('#qiliAtlasTabs');
  const box = $('#qiliAtlasContent');
  if (!statsBox || !box) return;
  const A = getQiliAtlas();
  if (!A) {
    statsBox.innerHTML = '';
    if (tabsBox) tabsBox.hidden = true;
    box.innerHTML = '<div class="empty-state">起例图谱引擎或数据未加载，图谱暂不可用；其余功能不受影响。</div>';
    return;
  }
  let st = null;
  try { st = atlasStats(A.stats ? A.stats() : null); }
  catch (e) { console.warn('起例图谱统计读取失败', e); }
  if (st) {
    const num = (v) => v == null ? '—' : String(v);
    statsBox.innerHTML =
      `<div class="qili-stat"><span class="qili-stat__num">${num(st.total)}</span><span class="qili-stat__label">起例类目数</span></div>` +
      `<div class="qili-stat"><span class="qili-stat__num">${num(st.mapped)}</span><span class="qili-stat__label">已归类神煞（映射数）</span></div>` +
      (st.unmapped != null
        ? `<div class="qili-stat"><span class="qili-stat__num">${num(st.unmapped)}</span><span class="qili-stat__label">未映射神煞</span></div>` : '');
  } else {
    statsBox.innerHTML = '';
  }

  // 分组 tab 选中态（按引擎实际 groups() 的键裁剪，缺省四类均给）
  let groups = null;
  try { groups = typeof A.groups === 'function' ? A.groups() : null; } catch (e) { console.warn('起例图谱分组读取失败', e); }
  const GROUPS = ['年神', '月神', '日神', '时神'];
  const available = GROUPS.filter((g) => !groups || Object.prototype.hasOwnProperty.call(groups, g));
  if (tabsBox) {
    tabsBox.hidden = false;
    $$('.seg__btn', tabsBox).forEach((b) => {
      const on = b.dataset.group === qiliAtlasGroup;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.hidden = !available.includes(b.dataset.group);
    });
    if (!available.includes(qiliAtlasGroup)) qiliAtlasGroup = available[0] || '年神';
    $$('.seg__btn', tabsBox).forEach((b) => {
      const on = b.dataset.group === qiliAtlasGroup;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }

  // 该类下的类别列表：优先按分类条目逐个列，其次用 groups() 的分组数组
  let cats = [];
  try {
    if (typeof A.allCategories === 'function') {
      const all = A.allCategories() || [];
      const raw = groups && groups[qiliAtlasGroup];
      const ids = Array.isArray(raw) ? raw.map((c) => (typeof c === 'string' ? c : c && (c.id || c.categoryId || c.name))).filter(Boolean) : null;
      cats = Array.isArray(all) ? all.filter((c) => c && c.group === qiliAtlasGroup && (!ids || ids.includes(c.id))) : [];
      if (!cats.length && ids) cats = ids.map((id) => ({ id, name: id }));
    } else if (groups && Array.isArray(groups[qiliAtlasGroup])) {
      cats = groups[qiliAtlasGroup];
    }
  } catch (e) { console.warn('起例图谱分类读取失败', e); }
  if (!cats.length) {
    box.innerHTML = `<div class="empty-state">「${esc(qiliAtlasGroup)}」暂无起例条目，可切换其他分组查看。</div>`;
    return;
  }

  const catHtml = cats.map((c, i) => {
    const id = typeof c === 'string' ? c : (c && (c.id || c.categoryId || c.name));
    if (!id) return '';
    const name = (c && typeof c === 'object' && c.name) ? String(c.name) : String(id);
    const desc = (c && c.desc) ? String(c.desc) : '';
    const source = (c && c.source) ? String(c.source) : '';
    let detail = null;
    try { detail = typeof A.byCategory === 'function' ? A.byCategory(id) : null; }
    catch (e) { console.warn('起例图谱神煞列表读取失败', e); }
    // 引擎实返 {category, ids, items:[{id,name,note}]}；兼容数组/ids 形态
    let ss = [];
    if (Array.isArray(detail)) ss = detail;
    else if (detail && Array.isArray(detail.items)) ss = detail.items;
    else if (detail && Array.isArray(detail.ids)) ss = detail.ids;
    const ssTags = ss.map((x) => {
      const sid = typeof x === 'string' ? x : (x && (x.id || x.shenshaId || x.name));
      // items[].name 由引擎回传为 id（dims 的 name 是主事描述），中文名一律按 id 从 shensha-defs.json 取
      const nm = shenshaName(sid);
      const note = (x && typeof x === 'object' && x.note) ? String(x.note) : '';
      return `<span class="qili-ss"${note ? ` title="${esc(note)}"` : ''}>${esc(nm)}<span class="qili-ss__note">·文化层归类</span></span>`;
    }).join('');
    return '<details class="qili-cat"' + (i === 0 ? ' open' : '') + '>' +
        '<summary class="qili-cat__head"><span class="qili-cat__caret" aria-hidden="true">▾</span>' +
          `<span class="qili-cat__title">${esc(name)}</span><span class="qili-cat__count">${ss.length} 位</span></summary>` +
        (desc ? `<p class="qili-cat__desc">${esc(desc)}</p>` : '') +
        `<div class="qili-cat__ss">${ssTags || '<span class="hint">暂无归类神煞</span>'}</div>` +
        (source ? `<p class="qili-cat__source">出处：${esc(source)}</p>` : '') +
      '</details>';
  }).filter(Boolean).join('');
  box.innerHTML = `<div class="qili-group__head"><span>${esc(qiliAtlasGroup)}</span><span class="qili-group__count">共 ${cats.length} 类起例</span></div>` +
    (catHtml || '<div class="empty-state">该类暂无起例条目。</div>') +
    '<p class="qili-atlas__tag">以上按各起例归类，各派取舍有异，非通行定论</p>';
}

/** 取原文来源链接：优先命中条目的 source/url，其次按卷从 volumes() 取 url */
function classicsLink(hit, volumes) {
  let url = hit && (hit.url || (hit.sourceUrl)) ? (hit.url || hit.sourceUrl) : '';
  if (!url && hit && hit.source && /^https?:\/\//.test(String(hit.source))) url = hit.source;
  if (!url) {
    const v = (volumes || []).find((x) => x && x.vol === (hit && hit.vol));
    url = v && v.url ? v.url : '';
  }
  return typeof url === 'string' && /^https?:\/\//.test(url) ? url : '';
}

/** 渲染典籍检索结果：命中段落（卷次+标题+原文摘录+来源链接）或按卷原文 */
function renderClassicsResult(hits, fullText) {
  const box = $('#classicsResult');
  if (!box) return;
  const C = getClassics();
  let volumes = [];
  try { volumes = (C && typeof C.volumes === 'function') ? (C.volumes() || []) : []; } catch (e) { /* 忽略 */ }
  if (fullText) {
    box.innerHTML = '<div class="classics-reader">' +
      `<p class="classics-reader__title">${esc(fullText.vol || '')} · ${esc(fullText.title || '')}</p>` +
      `<p class="classics-reader__body">${esc(fullText.text || '')}</p>` +
      (fullText.url ? `<a class="classics-hit__source" href="${esc(fullText.url)}" target="_blank" rel="noopener noreferrer">在线原文 ↗</a>` : '') +
      '</div>';
    return;
  }
  if (!Array.isArray(hits) || !hits.length) {
    box.innerHTML = '<div class="empty-state">未命中相关原文段落，请换关键词或按卷浏览。</div>';
    return;
  }
  box.innerHTML = `<div class="classics-hit__meta"><span class="qili-group__count">共 ${hits.length} 条命中</span></div>` + hits.map((h) => {
    const url = classicsLink(h, volumes);
    const src = h && h.source ? String(h.source) : '《协纪辨方书》';
    const link = url
      ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(src)} ↗</a>`
      : `<span>${esc(src)}</span>`;
    return '<div class="classics-hit">' +
      '<div class="classics-hit__meta">' +
        `<span class="classics-hit__vol">${esc(h && h.vol || '')}</span>` +
        `<span class="classics-hit__title">${esc(h && h.title || '')}</span>` +
      '</div>' +
      `<p class="classics-hit__text">${esc(h && h.text || '')}</p>` +
      `<span class="classics-hit__source">来源：${link}</span>` +
      '</div>';
  }).join('');
}

/** 刷新典籍卷次下拉 + 边界说明 */
function renderClassicsMeta() {
  const C = getClassics();
  const sel = $('#classicsVolumeSelect');
  const noteBox = $('#classicsBoundary');
  const resultBox = $('#classicsResult');
  if (!C) {
    if (sel) { sel.innerHTML = '<option value="">— 选择卷次 —</option>'; sel.disabled = true; }
    if (noteBox) noteBox.hidden = true;
    if (resultBox) resultBox.innerHTML = '<div class="empty-state">典籍引擎或语料未加载，检索暂不可用；其余功能不受影响。</div>';
    return;
  }
  if (sel) {
    sel.disabled = false;
    let vols = [];
    try { vols = (typeof C.volumes === 'function') ? (C.volumes() || []) : []; } catch (e) { /* 忽略 */ }
    const cur = sel.value;
    sel.innerHTML = '<option value="">— 选择卷次 —</option>' + vols.map((v) =>
      `<option value="${esc(v.vol)}">${esc(v.vol)}${v.title ? ' · ' + esc(v.title) : ''}</option>`).join('');
    if (cur && Array.from(sel.options).some((o) => o.value === cur)) sel.value = cur;
  }
  if (noteBox) {
    let note = '';
    try { note = (typeof C.boundaryNote === 'function') ? String(C.boundaryNote() || '') : ''; } catch (e) { /* 忽略 */ }
    if (note) { noteBox.textContent = note; noteBox.hidden = false; }
    else noteBox.hidden = true;
  }
}

/** 关键词检索：Classics.search(query) → {query,total,results:[{vol,title,text,source}],note} */
function runClassicsSearch() {
  const input = $('#classicsSearchInput');
  const q = String(input && input.value || '').trim();
  const box = $('#classicsResult');
  if (!q) { if (box) box.innerHTML = '<div class="empty-state">请输入关键词或选择卷次。</div>'; return; }
  const C = getClassics();
  if (!C || typeof C.search !== 'function') {
    if (box) box.innerHTML = '<div class="empty-state">典籍引擎或语料未加载，检索暂不可用。</div>';
    return;
  }
  let data = null;
  try { data = C.search(q); }
  catch (e) { console.warn('典籍检索失败', e); if (box) box.innerHTML = '<div class="empty-state">检索失败，请稍后重试。</div>'; return; }
  // 兼容对象 {results} 与直接数组两种返回形态
  const hits = Array.isArray(data) ? data : (data && Array.isArray(data.results) ? data.results : []);
  renderClassicsResult(hits);
}

/** 按卷浏览：Classics.byVolume(vol) → {vol,title,text} */
function runClassicsVolume() {
  const sel = $('#classicsVolumeSelect');
  const vol = String(sel && sel.value || '').trim();
  const box = $('#classicsResult');
  if (!vol) { renderClassicsResult([]); return; }
  const C = getClassics();
  if (!C || typeof C.byVolume !== 'function') {
    if (box) box.innerHTML = '<div class="empty-state">典籍引擎或语料未加载，按卷浏览暂不可用。</div>';
    return;
  }
  let data = null;
  try { data = C.byVolume(vol); } catch (e) { console.warn('按卷读取原文失败', e); }
  renderClassicsResult(null, data || { vol, title: '', text: '' });
}

/* ------------------------------ 典籍原文检索 · 点校本全文模式 ------------------------------ */

/** 取支持点校本全文接口（loadFull/fullVolumes/byVolumeFull/searchFull/fullStats）的 Classics 引擎，否则返回 null */
function getClassicsFull() {
  const C = getClassics();
  if (!C || typeof C.fullVolumes !== 'function' || typeof C.byVolumeFull !== 'function' ||
      typeof C.searchFull !== 'function' || typeof C.fullStats !== 'function') return null;
  return C;
}

/** 点校本是否已加载卷次数据（fullVolumes 有返回即视为已加载） */
function classicsFullReady(C) {
  try { return Array.isArray(C.fullVolumes()) && C.fullVolumes().length > 0; }
  catch (e) { return false; }
}

/** 刷新点校本统计条：显示卷数与总字数 */
function renderClassicsFullStats() {
  const box = $('#classicsFullStats');
  if (!box) return;
  const C = getClassicsFull();
  if (!C || !classicsFullReady(C)) {
    box.innerHTML = '<div class="empty-state">点校本数据未加载（data/classics-full.json 读取失败或引擎未就绪）。</div>';
    return;
  }
  let st = null;
  try { st = C.fullStats() || {}; } catch (e) { st = {}; }
  const vols = Number(st.volumes) || 0;
  const chars = Number(st.chars) || 0;
  box.innerHTML =
    '<div class="classics-full-stat"><span class="classics-full-stat__num">' + vols + '</span><span class="classics-full-stat__label">卷</span></div>' +
    '<div class="classics-full-stat"><span class="classics-full-stat__num">' + (chars ? (chars / 10000).toFixed(1) + '万' : '—') + '</span><span class="classics-full-stat__label">字</span></div>';
}

/** 刷新点校本卷次下拉（按 fullVolumes：卷次 + 标题） */
function renderClassicsFullMeta() {
  const sel = $('#classicsFullVolumeSelect');
  renderClassicsFullStats();
  if (!sel) return;
  const C = getClassicsFull();
  if (!C || !classicsFullReady(C)) {
    sel.innerHTML = '<option value="">— 数据未加载 —</option>';
    sel.disabled = true;
    return;
  }
  let vols = [];
  try { vols = C.fullVolumes() || []; } catch (e) { vols = []; }
  const cur = sel.value;
  sel.disabled = false;
  sel.innerHTML = '<option value="">— 选择卷次 —</option>' + vols.map((v) =>
    `<option value="${esc(v.vol)}">卷${esc(v.vol)} · ${esc(v.title || '')}</option>`).join('');
  if (cur && Array.from(sel.options).some((o) => o.value === cur)) sel.value = cur;
}

/** 渲染点校本按卷全文：<pre> 可滚动阅读；长文本截断显示前若干字 + 提示 */
function runClassicsFullVolume() {
  const sel = $('#classicsFullVolumeSelect');
  const vol = String(sel && sel.value || '').trim();
  const box = $('#classicsFullResult');
  if (!box) return;
  if (!vol) { box.innerHTML = '<div class="empty-state">请选择卷次浏览全文，或输入关键词检索定位。</div>'; return; }
  const C = getClassicsFull();
  if (!C || !classicsFullReady(C)) {
    box.innerHTML = '<div class="empty-state">点校本数据未加载，无法按卷浏览。</div>';
    return;
  }
  let data = null;
  try { data = C.byVolumeFull(vol); } catch (e) { console.warn('点校本按卷读取失败', e); }
  if (!data || !data.text) {
    box.innerHTML = '<div class="empty-state">' + esc((data && data.note) || '未找到该卷全文') + '</div>';
    return;
  }
  const MAX = 2000;
  const long = String(data.text).length > MAX;
  const body = long ? String(data.text).slice(0, MAX) + '\n……（已截断，全文共约 ' + String(data.text).length + ' 字）' : String(data.text);
  box.innerHTML = '<div class="classics-full-reader">' +
    `<p class="classics-full-reader__title">卷${esc(data.vol || vol)} · ${esc(data.title || '')}</p>` +
    `<pre class="classics-full-reader__pre">${esc(body)}</pre>` +
    (long ? '<p class="classics-full-reader__hint">完整文本长，可搜索定位——在上方搜索框输入关键词，在全文中检索相关段落。</p>' : '') +
    (data.source ? `<span class="classics-full-reader__source">来源：${esc(data.source)}</span>` : '') +
    '</div>';
}

/** 渲染点校本全文检索命中列表：卷次 + 标题 + 上下文摘录 + 来源，每条可展开看更多 */
function renderClassicsFullResult(data) {
  const box = $('#classicsFullResult');
  if (!box) return;
  const hits = data && Array.isArray(data.results) ? data.results : [];
  if (!hits.length) {
    box.innerHTML = '<div class="empty-state">' + esc((data && data.note) || '未命中相关原文，请换关键词（可试异体字：嵗=岁、隂=阴、寳=宝、夘=卯）。') + '</div>';
    return;
  }
  box.innerHTML = '<div class="classics-hit__meta"><span class="qili-group__count">共 ' + hits.length + ' 条命中' +
    (data.total && data.total !== hits.length ? '（本次最多显示 ' + hits.length + ' 条）' : '') + '</span></div>' +
    hits.map((h) => {
      const ctx = String(h && h.text || '');
      const src = h && h.source ? String(h.source) : '《钦定协纪辨方书》';
      const brief = ctx.length > 110 ? ctx.slice(0, 110) + '…（展开看更多）' : ctx;
      return '<details class="classics-full-hit">' +
        '<summary class="classics-full-hit__toggle">' +
          '<span class="classics-full-hit__meta">' +
            `<span class="classics-hit__vol">卷${esc(h && h.vol || '')}</span>` +
            `<span class="classics-hit__title">${esc(h && h.title || '')}</span>` +
            '<span class="classics-full-hit__caret" aria-hidden="true">▾</span>' +
          '</span>' +
          `<p class="classics-full-hit__text">${esc(brief)}</p>` +
        '</summary>' +
        (ctx.length > 110 ? '<p class="classics-full-hit__more">' + esc(ctx) + '</p>' : '') +
        `<span class="classics-full-hit__source">来源：${esc(src)}</span>` +
        '</details>';
    }).join('');
  // 未被浏览器原生 details 默认折叠干扰：显式折叠（details 默认即为折叠，此处仅兜底）
  Array.prototype.forEach.call(box.querySelectorAll('details.classics-full-hit'), (d) => { d.open = false; });
}

/** 点校本全文关键词检索：Classics.searchFull(query, {limit}) */
function runClassicsFullSearch() {
  const input = $('#classicsFullSearchInput');
  const q = String(input && input.value || '').trim();
  const box = $('#classicsFullResult');
  if (!q) { if (box) box.innerHTML = '<div class="empty-state">请输入关键词，或选择卷次浏览全文。</div>'; return; }
  const C = getClassicsFull();
  if (!C || !classicsFullReady(C)) {
    if (box) box.innerHTML = '<div class="empty-state">点校本数据未加载，无法全文检索。</div>';
    return;
  }
  let data = null;
  try { data = C.searchFull(q, { limit: 60 }); }
  catch (e) { console.warn('点校本全文检索失败', e); if (box) box.innerHTML = '<div class="empty-state">检索失败，请稍后重试。</div>'; return; }
  renderClassicsFullResult(data || { results: [], note: '未命中' });
}

/** 切换典籍检索模式并重绘对应面板 */
function setClassicsMode(mode) {
  classicsMode = (mode === 'full') ? 'full' : 'extract';
  const extractPane = $('#classicsExtractPane');
  const fullPane = $('#classicsFullPane');
  const tabExtract = $('#classicsModeExtract');
  const tabFull = $('#classicsModeFull');
  const isFull = classicsMode === 'full';
  if (extractPane) extractPane.hidden = isFull;
  if (fullPane) fullPane.hidden = !isFull;
  if (tabExtract) {
    tabExtract.classList.toggle('is-active', !isFull);
    tabExtract.setAttribute('aria-selected', String(!isFull));
  }
  if (tabFull) {
    tabFull.classList.toggle('is-active', isFull);
    tabFull.setAttribute('aria-selected', String(isFull));
  }
  if (isFull) renderClassicsFullMeta();
  else renderClassicsMeta();
}

/* ------------------------------------------------------------------ 协纪新增：岁时纪事 / 日出日落方位 */

/** 取 AnnualCustoms 引擎：未加载/方法缺失一律返回 null，由渲染层优雅降级 */
function getAnnualCustoms() {
  const A = ENGINE && ENGINE.AnnualCustoms;
  if (!A || typeof A !== 'object' || typeof A.annualCustoms !== 'function') return null;
  return A;
}
/** 取 Sunrise 引擎：三个方法须齐备才视为可用 */
function getSunrise() {
  const S = ENGINE && ENGINE.Sunrise;
  if (!S || typeof S !== 'object') return null;
  if (typeof S.sunriseSunset !== 'function' || typeof S.twilight !== 'function') return null;
  return S;
}

/**
 * 渲染岁时纪事：输入年份 → AnnualCustoms.annualCustoms(year) → 逐条 text + note（可折叠）。
 * 两个入口（日历页 / 我的页）共用，年份分别持久化到 state.ui。
 */
function renderAnnualCustoms(which = 'calendar') {
  const isProfile = which === 'profile';
  const yearSel = isProfile ? '#annualYearProfile' : '#annualYear';
  const boxSel = isProfile ? '#annualCustomsProfileContent' : '#annualCustomsContent';
  const key = isProfile ? 'annualYearProfile' : 'annualYear';
  const yearEl = $(yearSel), box = $(boxSel);
  if (!yearEl || !box) return;

  const curYear = new Date().getFullYear();
  const y = Number(yearEl.value);
  const year = Number.isFinite(y) && y >= 1900 && y <= 2100 ? Math.floor(y) : curYear;
  state.ui[key] = year;

  const A = getAnnualCustoms();
  if (!A) {
    box.innerHTML = '<div class="empty-state">岁时纪事引擎未加载或缺失，当前年份推算暂不可用；其余功能不受影响。</div>';
    return;
  }
  let data;
  try { data = A.annualCustoms(year); }
  catch (e) {
    console.warn('岁时纪事推算失败', e);
    box.innerHTML = '<div class="empty-state">岁时纪事推算失败：' + esc(e.message || String(e)) + '</div>';
    return;
  }
  if (!data || !Array.isArray(data.items) || !data.items.length) {
    box.innerHTML = '<div class="empty-state">该年岁时数据暂无条目。</div>';
    return;
  }
  const items = data.items.map((it, i) => {
    const text = String(it && it.text || '').trim() || `条目 ${i + 1}`;
    const note = String(it && it.note || '').trim();
    const source = String(it && it.source || '').trim();
    return `<details class="annual-item" ${i === 0 ? 'open' : ''}>` +
      `<summary><span>${esc(text)}</span><span class="annual-item__caret" aria-hidden="true">▾</span></summary>` +
      `<div class="annual-item__body">` +
        (note ? `<p>${esc(note)}</p>` : '<p class="hint">暂无说明。</p>') +
        (source ? `<div class="annual-item__source">出处：${esc(source)}</div>` : '') +
      `</div>` +
      `</details>`;
  }).join('');
  box.innerHTML = `<div class="annual-list__year">${esc(String(data.year || year))} 年 · 共 ${data.items.length} 条</div>` + items;
}

/* ------------------------------------------------------------------ 岁神体系 / 干支雅称 / 春牛经·芒神 */

/** 取 Suishen 引擎：未加载或方法缺失一律返回 null，由渲染层优雅降级 */
function getSuishen() {
  const S = ENGINE && ENGINE.Suishen;
  if (!S || typeof S !== 'object' || typeof S.ganzhiElegant !== 'function' || typeof S.suiShen !== 'function') return null;
  return S;
}
/** 取 Chunniu 引擎：未加载或方法缺失一律返回 null，由渲染层优雅降级 */
function getChunniu() {
  const C = ENGINE && ENGINE.Chunniu;
  if (!C || typeof C !== 'object' || typeof C.buildChunniu !== 'function') return null;
  return C;
}
/** 从年份输入框取合法公历年（1900–2100），缺省返回当前年 */
function uiYear(input) {
  const cur = new Date().getFullYear();
  const y = Number(input && input.value);
  return Number.isFinite(y) && y >= 1900 && y <= 2100 ? Math.floor(y) : cur;
}

/** 颜色字 → CSS 色值；仅认引擎返回的五行色字，未收录一律回落为中性灰，避免注入任意样式 */
const CHUNNIU_COLORS = Object.freeze({ '青': '#2e8b57', '红': '#c0392b', '黄': '#d4a017', '白': '#ecf0f1', '黑': '#2c3e50' });
function chunniuColor(word) { return CHUNNIU_COLORS[String(word).trim()] || '#899497'; }

/**
 * 「我的 → 岁神与干支雅称」：年份 → ganzhiElegant 显示雅称，suiShen 显示十项岁神表格。
 * 岁干合/岁枝德单独标注典籍存目。引擎缺失时给出占位，不崩。
 */
function renderSuishenCard() {
  const box = $('#suishenContent');
  if (!box) return;
  const year = uiYear($('#suishenYear'));
  state.ui.suishenYear = year;
  const S = getSuishen();
  if (!S) {
    box.innerHTML = '<div class="empty-state">岁神引擎未加载或缺失，当前年份推算暂不可用；其余功能不受影响。</div>';
    return;
  }
  let elegant, shen;
  try {
    elegant = S.ganzhiElegant(year);
    shen = S.suiShen(year);
  } catch (e) {
    console.warn('岁神推算失败', e);
    box.innerHTML = '<div class="empty-state">岁神推算失败：' + esc(e && e.message ? e.message : String(e)) + '</div>';
    return;
  }
  const gz = String(elegant && elegant.ganzhi || '').trim();
  const elegantName = String(elegant && elegant.elegant || '').trim();
  const head = `<div class="suishen-head"><strong>${esc(String(elegant && elegant.year || year))} 年 · ${esc(gz)}${elegantName ? ' · ' + esc(elegantName) : ''}</strong>` +
    (gz && elegantName ? `<span class="suishen-head__elegant">${esc(gz)}·${esc(elegantName)}</span>` : '') + '</div>';
  const meta = [
    elegant && elegant.suiyang ? `<span>岁阳：${esc(elegant.suiyang)}</span>` : '',
    elegant && elegant.suiming ? `<span>岁名：${esc(elegant.suiming)}</span>` : '',
  ].filter(Boolean).join('');
  const metaHtml = meta ? `<div class="suishen-meta">${meta}</div>` : '';
  const noteHtml = elegant && elegant.note ? `<p class="suishen-note">${esc(elegant.note)}</p>` : '';
  const srcHtml = elegant && elegant.source ? `<p class="suishen-source">出处：${esc(elegant.source)}</p>` : '';

  const items = Array.isArray(shen && shen.items) ? shen.items : [];
  let table = '<div class="empty-state">该年岁神暂无条目。</div>';
  if (items.length) {
    const rows = items.map((it, i) => {
      const name = String(it && it.name || '').trim();
      const fang = String(it && it.fang || '').trim();
      const modern = String(it && it.modern || '').trim();
      const verdict = String(it && it.verdict || '').trim();
      const note = String(it && it.note || '').trim();
      const source = String(it && it.source || '').trim();
      const cunmu = name === '岁干合' || name === '岁枝德';
      const verdictCls = /吉/.test(verdict) ? 'ss-good' : /凶/.test(verdict) ? 'ss-bad' : 'ss-neutral';
      const detail = `<details class="suishen-item" ${i === 0 ? 'open' : ''}>` +
        `<summary><span class="suishen-item__name">${esc(name)}</span>` +
        `<span class="suishen-item__pos">${esc(modern || fang || '未指明')}</span>` +
        `<span class="suishen-item__verdict ${verdictCls}">${esc(verdict || '—')}</span>` +
        `<span class="suishen-item__caret" aria-hidden="true">▾</span></summary>` +
        `<div class="suishen-item__body">` +
          `<p>方位术语：${esc(fang || '未指明')}${modern && modern !== fang ? `（白话：${esc(modern)}）` : ''}</p>` +
          (cunmu ? '<p class="suishen-item__cunmu">典籍存目、非通行历日神煞：《协纪》原文「今历日岁转吉神无此条」，仅存其目并辨析，不作为通行历日神煞使用。</p>' : '') +
          (note ? `<p>${esc(note)}</p>` : '') +
          (source ? `<div class="suishen-item__source">出处：${esc(source)}</div>` : '') +
        `</div></details>`;
      return detail;
    }).join('');
    table = `<div class="suishen-table" role="table" aria-label="十项岁神">${rows}</div>`;
  }
  const boundary = (typeof S.boundaryNote === 'function' ? String(S.boundaryNote() || '') : '') ||
    '岁神起例各书有异，本模块取一种通例并逐项标注；岁干合、岁枝德为典籍存目、非通行历日神煞。民俗文化层，不构成现实决策依据。';
  box.innerHTML = head + metaHtml + noteHtml + srcHtml +
    `<div class="suishen-table__head"><span>名称</span><span>白话方位</span><span>吉凶</span></div>` +
    table +
    `<p class="suishen-cunmu-note"><strong>特别标注：</strong>岁干合、岁枝德为典籍存目、非通行历日神煞。</p>` +
    `<p class="disclaimer">${esc(boundary)}</p>`;
}

/** 颜色小方块 + 颜色字（inline style 仅取引擎颜色字映射的 CSS 色值） */
function colorChip(word) {
  const w = String(word == null ? '' : word).trim() || '未定';
  return `<span class="cn-color"><i class="cn-color__swatch" style="background:${chunniuColor(w)}"></i>${esc(w)}</span>`;
}

/**
 * 春牛经·芒神：年份 → buildChunniu → 彩色色块 + 尺寸/左右缴/口/芒神形制 + summary/note。
 * 明确「岁时民俗展示，与择日吉凶无关」；引擎缺失优雅降级。
 */
function renderChunniuCard() {
  const box = $('#chunniuContent');
  if (!box) return;
  const year = uiYear($('#chunniuYear'));
  state.ui.chunniuYear = year;
  const C = getChunniu();
  if (!C) {
    box.innerHTML = '<div class="empty-state">春牛经引擎未加载或缺失，当前年份展示暂不可用；其余功能不受影响。</div>';
    return;
  }
  let d;
  try { d = C.buildChunniu(year); }
  catch (e) {
    console.warn('春牛经推算失败', e);
    box.innerHTML = '<div class="empty-state">春牛经推算失败：' + esc(e && e.message ? e.message : String(e)) + '</div>';
    return;
  }
  if (!d || typeof d !== 'object') {
    box.innerHTML = '<div class="empty-state">该年春牛经暂无数据。</div>';
    return;
  }
  const colorRows = [
    ['牛头', d.head], ['牛身', d.body], ['牛腹', d.belly],
    ['角耳尾', d.hornEarTail], ['牛胫', d.shin], ['牛蹄', d.hoof]
  ];
  const colorsHtml = `<div class="cn-colors">${colorRows.map(([k, v]) =>
    `<div class="cn-color-row"><span class="cn-color-row__k">${esc(k)}</span>${colorChip(v)}</div>`).join('')}</div>`;

  const m = d.mang && typeof d.mang === 'object' ? d.mang : {};
  const kv = [
    ['牛尾尺寸', d.tailLength], ['缴（左右）', d.jiao], ['口开合', d.kou],
    ['芒神身高', m.height], ['芒神老少', m.age], ['芒神衣色', m.clothes], ['芒神腰带', m.belt],
    ['芒神发髻', m.hair], ['芒神罨耳', m.hat], ['芒神忙闲', m.busy], ['芒神立牛左右', m.position],
  ];
  const kvHtml = `<div class="cn-kv">${kv.map(([k, v]) =>
    `<div class="cn-kv__cell"><span class="cn-kv__k">${esc(k)}</span><span class="cn-kv__v">${esc(v == null || v === '' ? '—' : v)}</span></div>`).join('')}</div>`;

  const summaryHtml = d.summary ? `<p class="cn-summary">${esc(d.summary)}</p>` : '';
  const noteHtml = d.note ? `<p class="cn-note"><strong>近似提示：</strong>${esc(d.note)}</p>` : '';
  const srcHtml = d.source ? `<p class="cn-source">出处：${esc(d.source)}</p>` : '';
  box.innerHTML =
    `<div class="cn-head"><strong>${esc(String(d.year || year))} 年 · ${esc(d.yearGanzhi || '')}</strong></div>` +
    `<div class="cn-section-title">春牛与芒神配色</div>` + colorsHtml +
    `<div class="cn-section-title">形制与尺寸</div>` + kvHtml +
    `<div class="cn-section-title">总述</div>` + summaryHtml + noteHtml + srcHtml +
    `<p class="cn-boundary">岁时民俗展示，与择日吉凶无关；传统仪式性展示，属文化层，不构成现实决策依据。</p>`;
}

/** 方位角（正北顺时针度数）→ 白话，如「东偏北」 */
function azimuthToWords(deg) {
  if (!Number.isFinite(deg)) return '';
  const d = ((deg % 360) + 360) % 360;
  // 八个基准方位，每 45° 一档；落在哪档就以该档为基准
  const dirs = [
    { a: 0, n: '北' }, { a: 45, n: '东北' }, { a: 90, n: '东' }, { a: 135, n: '东南' },
    { a: 180, n: '南' }, { a: 225, n: '西南' }, { a: 270, n: '西' }, { a: 315, n: '西北' }
  ];
  // 取离 d 最近的基准（环形）
  let best = dirs[0], bestGap = 1e9;
  dirs.forEach((dir) => {
    const gap = Math.abs(((d - dir.a + 540) % 360) - 180);
    if (gap < bestGap) { bestGap = gap; best = dir; }
  });
  if (bestGap < 8) return best.n;
  // 偏角方向：d 大于基准角度→朝顺时针下一方位偏
  const idx = dirs.indexOf(best);
  const next = dirs[(idx + 1) % dirs.length];
  const clockwise = ((d - best.a) + 360) % 360 <= 180;
  const toward = clockwise ? next.n : dirs[(idx + 7) % dirs.length].n;
  // 偏角不超过 45°（最近基准），将其表述为「基准偏下一方位 X°」
  return `${best.n}偏${toward} ${Math.round(bestGap)}°`;
}

/** 取档案经纬度，缺失时用默认北京（39.9 / 116.4），并返回是否用了默认值 */
function sunriseLocation() {
  const lat = Number(state.profile.latitude);
  const lon = Number(state.profile.longitude);
  const ok = Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lon) && Math.abs(lon) <= 180
    && String(state.profile.latitude || '').trim() !== '' && String(state.profile.longitude || '').trim() !== '';
  return ok
    ? { lat, lon, fallback: false }
    : { lat: 39.9, lon: 116.4, fallback: true };
}

/** 取当日节气名（兼容字符串与 {name} 对象），供 ancientCompare 使用 */
function dayTermName(info) {
  const jq = info && info.jieqi;
  if (!jq) return '';
  const name = typeof jq === 'string' ? jq : (jq.name || '');
  // ancientCompare 只认二十四节气全名；带前缀（如「节气 · 夏至」）时截取
  const terms = ['立春', '雨水', '惊蛰', '春分', '清明', '谷雨', '立夏', '小满', '芒种', '夏至',
    '小暑', '大暑', '立秋', '处暑', '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪', '冬至', '小寒', '大寒'];
  return terms.find((t) => String(name).includes(t)) || String(name).trim();
}

/** 渲染日详情「日出日落与方位」卡片：Sunrise.sunriseSunset + twilight + ancientCompare；可折叠、缺失优雅降级 */
function renderSunriseCard(dateStr, info) {
  const box = $('#sunriseContent'), badge = $('#sunriseBadge');
  if (!box) return;
  const S = getSunrise();
  if (!S) {
    if (badge) badge.textContent = '不可用';
    box.innerHTML = '<div class="empty-state">日出日落引擎未加载或缺失，方位与蒙影推算暂不可用；其余功能不受影响。</div>';
    return;
  }
  const d = parseDate(dateStr || state.selectedDate);
  const loc = sunriseLocation();
  const tz = 8;
  const fallbackNote = loc.fallback
    ? '<p class="sunrise-missing">档案未填经纬度，已按默认北京（北纬 39.9°、东经 116.4°）显示；到「我的 → 命主档案」填写经纬度可改为所在地。</p>'
    : '';

  let rise, twi, ancient = null;
  try {
    rise = S.sunriseSunset(d.getFullYear(), d.getMonth() + 1, d.getDate(), loc.lat, loc.lon, tz);
    twi = S.twilight(d.getFullYear(), d.getMonth() + 1, d.getDate(), loc.lat, loc.lon, tz);
  } catch (e) {
    console.warn('日出日落推算失败', e);
    if (badge) badge.textContent = '推算失败';
    box.innerHTML = '<div class="empty-state">日出日落推算失败：' + esc(e.message || String(e)) + '</div>';
    return;
  }

  const term = dayTermName(info);
  if (term && typeof S.ancientCompare === 'function') {
    try { ancient = S.ancientCompare(term); }
    catch (e) { console.warn('古籍方位对照失败（保留其余结果）', e); ancient = null; }
  }

  const cell = (k, v) => `<div class="sunrise-kv__cell"><span class="sunrise-kv__k">${esc(k)}</span><span class="sunrise-kv__v">${esc(v)}</span></div>`;
  const hasRise = rise && rise.sunrise && rise.sunset;
  const azRise = Number(rise && rise.sunriseAzimuth);
  const azSet = Number(rise && rise.sunsetAzimuth);
  const azText = (az) => Number.isFinite(az) ? `${az.toFixed(2)}°（${azimuthToWords(az)}）` : '—';
  const dayLen = Number(rise && rise.dayLength);
  const kv = [
    cell('日出', hasRise ? rise.sunrise : '—'),
    cell('日落', hasRise ? rise.sunset : '—'),
    cell('日出方位角', azText(azRise)),
    cell('日落方位角', azText(azSet)),
    cell('昼长', Number.isFinite(dayLen) ? `${dayLen.toFixed(2)} 小时` : '—'),
    cell('民用晨昏蒙影', twi && twi.dawn && twi.dusk ? `${twi.dawn} – ${twi.dusk}` : (twi && twi.civil === false ? '当地当日无民用蒙影（极昼/极夜）' : '—')),
  ].join('');

  const ancientHtml = ancient
    ? `<div class="sunrise-ancient"><p class="sunrise-ancient__title">古籍原文对照 · ${esc(ancient.term || term)}</p>` +
      `<p>${esc(ancient.ancientText || '（原文待考）')}</p>` +
      `<p>现代方位角 ${Number.isFinite(Number(ancient.modernAzimuth)) ? Number(ancient.modernAzimuth).toFixed(2) + '°' : '—'}：${esc(ancient.note || '')}</p></div>`
    : (term ? '' : '<p class="hint">当日未标注节气，跳过古籍原文对照。</p>');

  box.innerHTML = fallbackNote +
    `<div class="sunrise-flags">` +
      `<span class="tag">坐标：北纬 ${loc.lat.toFixed(1)}° · 东经 ${loc.lon.toFixed(1)}°</span>` +
      (term ? `<span class="tag">节气：${esc(term)}</span>` : '') +
    `</div>` +
    `<div class="sunrise-kv">${kv}</div>` +
    (rise && rise.note ? `<p class="sunrise-note">${esc(rise.note)}</p>` : '') +
    (twi && twi.note ? `<p class="sunrise-note">${esc(twi.note)}</p>` : '') +
    ancientHtml +
    `<p class="disclaimer">方位角一律自正北顺时针计（0°北 / 90°东 / 180°南 / 270°西）。现代算法为 Meeus 近似，未计地形与实时大气折射；古籍按京师纬度、十二地支方位表述，古今口径不同，仅作文化对照，不作权威历法或决策依据。</p>`;
  if (badge) badge.textContent = hasRise ? '已就绪' : (rise && rise.note ? '极昼/极夜' : '已就绪');
}

/* ------------------------------------------------------------------ 典籍立场（Canonical）安全封装 */

/** 取 Canonical 引擎：未加载/异常一律返回 null，由各渲染函数优雅降级 */
function getCanonical() {
  const C = ENGINE && ENGINE.Canonical;
  if (!C || typeof C !== 'object' || typeof C.stanceOf !== 'function') return null;
  if (!DATA.canonicalStance) return null;
  return C;
}
/** 典籍立场级别 → CSS 色标类名：典籍义例=绿 / 民俗通行=橙 / 典籍辨伪=红 / 未考=灰 */
function canonicalClass(level) {
  return ({ canonical: 'good', folk: 'warn', apocryphal: 'bad', unknown: 'muted' })[level] || 'muted';
}
/** 单条神煞的立场行（在「出处」下追加）：徽章 + 可折叠 note；引擎/数据缺失返回空串 */
function canonicalStanceRow(s) {
  const C = getCanonical();
  if (!C) return '';
  let st = s && s.stance;
  try {
    if (!st) st = C.stanceOf((s && (s.name || s.id)) || '');
  } catch (e) { console.warn('典籍立场标注失败', e); return ''; }
  if (!st || !st.label) return '';
  const note = String(st.note || '').trim();
  const noteHtml = note
    ? `<details class="canon-note"><summary>典籍要点</summary><p>${esc(note)}</p></details>`
    : '';
  return `<div class="canon-stance">` +
    `<span class="canon-badge canon-badge--${esc(canonicalClass(st.level))}">典籍立场 · ${esc(st.label)}</span>` +
    noteHtml +
    `</div>`;
}
/** 文本命中被辨伪/民俗项时的「典籍校订提示」小框；无命中或引擎缺失返回空串 */
function canonicalNoteBox(text) {
  const C = getCanonical();
  if (!C || typeof C.stanceNote !== 'function') return '';
  const t = String(text == null ? '' : text);
  if (!t.trim()) return '';
  let note;
  try { note = C.stanceNote(t); } catch (e) { console.warn('典籍校订提示生成失败', e); return ''; }
  if (!note || !Array.isArray(note.hits) || !note.hits.length) return '';
  const hitsHtml = note.hits.map((h) => `<li class="canon-note-box__hit"><strong>${esc(h.name)}</strong>：${esc(h.note || '')}</li>`).join('');
  let url = '';
  let source = '';
  try {
    const b = typeof C.bookInfo === 'function' ? C.bookInfo() : null;
    url = b && b.url ? String(b.url) : '';
    source = note.source || (b && b.source) || '';
  } catch (e) { /* 书目信息取不到不影响提示主体 */ }
  const linkHtml = url
    ? `<a class="canon-note-box__link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(source || '查阅典籍原文')} ↗</a>`
    : (source ? `<span class="canon-note-box__link">${esc(source)}</span>` : '');
  return `<div class="canon-note-box">` +
    `<p class="canon-note-box__title">典籍校订提示 <small>据《协纪辨方书》考据层，与民俗口径并列呈现</small></p>` +
    `<ul class="canon-note-box__hits">${hitsHtml}</ul>` +
    (linkHtml ? `<div class="canon-note-box__source">来源：${linkHtml}</div>` : '') +
    `</div>`;
}

/* ------------------------------------------------------------------ 引擎调用封装 */

function engineOptions() {
  return {
    trueSolarTime: Boolean(state.settings.trueSolarTime),
    ziShiMode: state.settings.ziShiMode,
    longitude: state.profile.longitude ? Number(state.profile.longitude) : undefined,
    latitude: state.profile.latitude ? Number(state.profile.latitude) : undefined,
    ming: state.profile.ming || undefined,
    zuoshan: state.profile.zuoshan || undefined,
    affair: state.affairId || undefined,
  };
}

function getDayInfo(dateStr) {
  if (!ENGINE.ready || !ENGINE.ZR || typeof ENGINE.ZR.fromSolar !== 'function') return null;
  // 缓存键含节气口径：避免定气/平气切换后串档
  const termMode = state.settings.termMode === 'pingqi' ? 'pingqi' : 'dingqi';
  const key = `day:${dateStr}:${termMode}`;
  if (Object.prototype.hasOwnProperty.call(state.cache, key)) return state.cache[key];
  try {
    const d = parseDate(dateStr);
    const info = ENGINE.ZR.fromSolar(d.getFullYear(), d.getMonth() + 1, d.getDate(), { termMode });
    state.cache[key] = info || null;
    return state.cache[key];
  } catch (e) {
    console.warn('fromSolar 调用失败', e);
    state.cache[key] = null;
    return null;
  }
}

/** 当前节气口径的中文显示（取自 dayInfo.meta.termMode，缺失时回落设置项） */
function termModeLabel(info) {
  const mode = (info && info.meta && info.meta.termMode) || state.settings.termMode || 'dingqi';
  return mode === 'pingqi' ? '平气' : '定气';
}

function getShensha(dayInfo) {
  if (!dayInfo) return [];
  const key = `ss:${dayInfo.solar ? fmtDate(new Date(dayInfo.solar.y, dayInfo.solar.m - 1, dayInfo.solar.d)) : ''}`;
  if (Object.prototype.hasOwnProperty.call(state.cache, key)) return state.cache[key] || [];
  let list = [];
  try {
    if (ENGINE.ZR && typeof ENGINE.ZR.shensha === 'function') {
      list = ENGINE.ZR.shensha(dayInfo);
    } else if (ENGINE.Shensha) {
      const fn = ENGINE.Shensha.ofDay || ENGINE.Shensha.list || ENGINE.Shensha.shensha || ENGINE.Shensha.forDay;
      if (typeof fn === 'function') list = fn.call(ENGINE.Shensha, dayInfo);
    }
  } catch (e) {
    console.warn('神煞计算失败', e);
  }
  if (!Array.isArray(list)) list = [];
  if (key !== 'ss:') state.cache[key] = list;
  return list;
}

function evaluatePack(pack, dayInfo, ss) {
  try {
    if (ENGINE.RuleEngine && typeof ENGINE.RuleEngine.evaluatePack === 'function') {
      const r = ENGINE.RuleEngine.evaluatePack(pack, dayInfo, ss, engineOptions());
      if (r && typeof r === 'object') {
        return {
          verdict: r.verdict || '中性',
          score: Number.isFinite(Number(r.score)) ? Number(r.score) : 0,
          evidence: Array.isArray(r.evidence) ? r.evidence : [],
        };
      }
    }
  } catch (e) {
    console.warn(`规则包 ${pack.id} 评估失败`, e);
  }
  return { verdict: '中性', score: 0, evidence: [], unavailable: true };
}

/* ------------------------------------------------------------------ 展示辅助 */

const GRADE_RANK = { '大吉': 0, '吉': 1, '可用': 2, '慎用': 3, '忌': 4 };

/** 将引擎 verdict 归一为徽章口径：good / bad / neutral */
function verdictKind(v) {
  const s = String(v || '');
  if (/大吉|^吉$|宜|吉神/.test(s)) return 'good';
  if (/忌|凶|恶/.test(s)) return 'bad';
  return 'neutral';
}

/** 三派等级徽章色：上等/吉 → 绿，下等/凶 → 朱，中等 → 青黛 */
function schoolGradeKind(grade) {
  const s = String(grade || '');
  if (/上等|大吉|^吉$/.test(s)) return 'good';
  if (/下等|凶|忌/.test(s)) return 'bad';
  return 'neutral';
}

function packBadge(pack, verdict) {
  const kind = verdictKind(verdict);
  const cls = kind === 'good' ? 'badge badge--good' : kind === 'bad' ? 'badge badge--bad' : 'badge';
  return `<span class="${cls}">${esc(pack.name)}：${esc(verdict || '中性')}</span>`;
}

/** 把引擎 verdict 归一为课式诊断色标口径：good / bad / warn / na（不适用） */
function kdVerdictKind(v) {
  const s = String(v || '');
  if (/不适用|无需|n\/a/i.test(s)) return 'na';
  if (/警告|慎用|注意|存疑|待考|条件/.test(s)) return 'warn';
  const k = verdictKind(s);
  return k === 'neutral' ? '' : k;
}

/** 风险自查 status → 色标类：veto（否决红）/ warn（警告橙）/ pass（通过绿）/ na（不适用灰） */
function raStatusKind(status) {
  const s = String(status || '');
  if (/否决|不通过|禁用|忌|凶|fail|reject|veto/i.test(s)) return 'veto';
  if (/警告|警示|慎用|注意|待考|warn/i.test(s)) return 'warn';
  if (/通过|宜|吉|pass|ok/i.test(s)) return 'pass';
  return 'na';
}

/** 综合等级：以各流派结论为主，score 仅作同向微调（0..100 时生效） */
function overallGrade(packResults) {
  if (!packResults.length) return { grade: '忌', score: 0 };
  let good = 0, bad = 0;
  let sum = 0, scored = 0;
  packResults.forEach((r) => {
    const k = verdictKind(r.verdict);
    if (k === 'good') good += 1;
    if (k === 'bad') bad += 1;
    if (Number.isFinite(Number(r.score)) && Number(r.score) > 0) { sum += Number(r.score); scored += 1; }
  });
  const n = packResults.length;
  const avg = scored ? sum / scored : 50;
  let grade;
  if (bad === 0 && good === n && avg >= 82) grade = '大吉';
  else if (good > bad && bad === 0) grade = '吉';
  else if (good >= bad && bad > 0) grade = '可用';
  else if (bad > good && good > 0) grade = '慎用';
  else grade = '忌';
  return { grade, score: Math.round(avg) };
}

function lunarText(info) {
  if (!info || !info.lunar) return '农历 —';
  const l = info.lunar;
  const m = l.monthCN || (l.month != null ? `${l.month}月` : '');
  const d = l.dayCN || (l.day != null ? String(l.day) : '');
  return `农历 ${l.isLeap ? '闰' : ''}${m}${d}`;
}

/** 干支柱可能是字符串，也可能是 {name,gi,zi,...} 对象；统一取可读名称 */
function pillarName(p) {
  if (p == null) return '';
  if (typeof p === 'string') return p;
  if (typeof p === 'object') return p.name || (p.gan != null && p.zhi != null ? String(p.gan) + String(p.zhi) : '');
  return String(p);
}

function ganzhiText(info) {
  if (!info || !info.ganzhi) return '干支 —';
  const g = info.ganzhi;
  return [pillarName(g.year), pillarName(g.month), pillarName(g.day)].filter(Boolean).join(' · ');
}

function shortGanzhi(info) {
  if (!info || !info.ganzhi) return '';
  return pillarName(info.ganzhi.day).slice(0, 2);
}

function shortDate(dateStr) {
  const d = parseDate(dateStr);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

function affairName(id) {
  const a = DATA.affairs.find((x) => x.id === id);
  return a ? a.name : id || '未指定事项';
}

function packName(id) {
  const p = DATA.packs.find((x) => x.id === id);
  return p ? p.name : id;
}

/* ------------------------------------------------------------------ 推荐权重 */

/** 维度默认值：优先取引擎 Recommend.DEFAULT_WEIGHTS，缺失时用内置参考表（优雅降级） */
const FALLBACK_WEIGHTS = {
  rulePack: 10, dialectical: 12, yiji: 10, bulong: 10,
  taiyang: 8, kege: 8, trinity: 10, zaoming: 10, qizhengYuejiang: 5,
  fangwei: 8, shichen: 6,
};
const WEIGHT_LABELS = {
  rulePack: '规则包（各流派并列）',
  dialectical: '辩证裁决（德神解凶）',
  yiji: '典籍宜忌（建除/宿曜）',
  bulong: '补龙扶山相主',
  taiyang: '太阳制煞',
  kege: '课格',
  trinity: '三位一体（造葬）',
  zaoming: '造命',
  qizhengYuejiang: '七曜月将（文化层）',
  fangwei: '方位煞',
  shichen: '十二时辰',
};

/**
 * 默认值来自引擎 Recommend.DEFAULT_WEIGHTS。
 * 引擎以 1.0 为基准（0–3 区间），界面用 0–20 刻度，按 ×10 等比映射后裁到 0–20；
 * 引擎缺失时回退到内置参考值，保证页面可用。
 */
function defaultWeights() {
  const R = ENGINE.Recommend;
  const src = (R && R.DEFAULT_WEIGHTS && typeof R.DEFAULT_WEIGHTS === 'object') ? R.DEFAULT_WEIGHTS : null;
  const base = { ...FALLBACK_WEIGHTS };
  if (src) {
    Object.keys(src).forEach((k) => {
      const normalized = normalizeWeightKey(k);
      const v = Number(src[k]);
      if (normalized && Number.isFinite(v)) base[normalized] = clampWeight(v * 10);
    });
  }
  return base;
}
function normalizeWeightKey(raw) {
  const s = String(raw || '').trim();
  if (Object.prototype.hasOwnProperty.call(WEIGHT_LABELS, s)) return s;
  // 引擎键名 / 中文别名 → 界面维度
  const alias = {
    'packs': 'rulePack', '规则包': 'rulePack', '流派包': 'rulePack',
    '辩证裁决': 'dialectical', '典籍宜忌': 'yiji',
    '补龙扶山相主': 'bulong', '补龙扶山': 'bulong', '太阳制煞': 'taiyang', '课格': 'kege',
    'zaozang': 'trinity', '三位一体': 'trinity', '造命': 'zaoming',
    'cultural': 'qizhengYuejiang', '七曜月将': 'qizhengYuejiang', '七政月将': 'qizhengYuejiang',
    '方位煞': 'fangwei', '时辰': 'shichen', '十二时辰': 'shichen',
  };
  return alias[s] || null;
}
function clampWeight(v) { return Math.max(0, Math.min(20, Math.round(Number(v) || 0))); }

/** 界面 0–20 权重 → 引擎 0–3 权重（键名映射回引擎口径），供 Recommend.compareDates 使用 */
function engineRecWeights() {
  ensureWeights();
  const uiToEngine = {
    rulePack: 'packs', dialectical: 'dialectical', yiji: 'yiji', bulong: 'bulong',
    taiyang: 'taiyang', kege: 'kege', trinity: 'zaozang', zaoming: 'zaoming',
    qizhengYuejiang: 'cultural', fangwei: 'fangwei', shichen: 'shichen',
  };
  const out = {};
  Object.keys(uiToEngine).forEach((uiKey) => {
    out[uiToEngine[uiKey]] = Math.round((Number(state.recWeights[uiKey]) || 0) / 10 * 10) / 10; // 20 → 2.0
  });
  return out;
}

/** 确保 state.recWeights 对每个维度都有合法值；引擎就绪后补齐缺失项 */
function ensureWeights() {
  const defs = defaultWeights();
  const out = {};
  Object.keys(WEIGHT_LABELS).forEach((k) => {
    const cur = state.recWeights[k];
    out[k] = Number.isFinite(Number(cur)) ? clampWeight(cur) : defs[k];
  });
  state.recWeights = out;
  return out;
}

/* ------------------------------------------------------------------ 导航 */

/** 主日期统一入口：可选开关 state.settings.cascadeDate 控制是否级联刷新已起盘模块 */
function setSelectedDate(day, opts = {}) {
  const s = String(day || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return;
  state.selectedDate = s;
  persist();
  if (!state.settings.cascadeDate && !opts.force) return;
  const sync = (sel, cacheKey, fn) => {
    const el = $(sel);
    if (el) el.value = s;
    if (state.ui[cacheKey] && typeof fn === 'function') { try { fn(); } catch (e) { console.warn('级联刷新失败', sel, e); } }
  };
  sync('#qimenDate', 'qimenStandaloneLast', runQimenStandalone);
  sync('#liurenDate', 'liurenStandaloneLast', runLiurenStandalone);
  sync('#taiyiDate', 'taiyiStandaloneLast', runTaiyiStandalone);
  sync('#baziDate', 'baziStandaloneLast', runBaziStandalone);
  sync('#jkjDate', 'jkjStandaloneLast', runJkjStandalone);
  try { renderDay(); } catch (e) { /* 日详情刷新失败不影响 */ }
  if (state.ui.overviewLast) { try { runOverview(); } catch (e) { /* 总览刷新失败不影响 */ } }
  if (state.ui.nianYunLast) { try { runNianYun(); } catch (e) { /* 运程刷新失败不影响 */ } }
  toast(`已按 ${s} 级联刷新已起盘模块`);
}

/** 时辰级联（复用 cascadeDate 开关）：核心五模块时辰同步并刷新已起盘模块 */
function cascadeShichen(srcId) {
  if (!state.settings.cascadeDate) return;
  const el = $(srcId); if (!el) return;
  const val = el.value;
  const ZHS = '子丑寅卯辰巳午未申酉戌亥';
  const isZhi = srcId === '#jkjHour';
  const evenHour = isZhi ? ZHS.indexOf(val) * 2 : Number(val);
  if (!Number.isFinite(evenHour) || evenHour < 0 || evenHour > 22) return;
  const zhi = isZhi ? val : ZHS[Math.floor(((evenHour + 1) % 24) / 2)];
  const targets = [['#liurenHour', String(evenHour)], ['#qimenHour', String(evenHour)], ['#taiyiHour', String(evenHour)], ['#baziHour', String(evenHour)], ['#jkjHour', zhi]];
  for (const [sel, v] of targets) { const t = $(sel); if (t && sel !== srcId) t.value = v; }
  if (state.ui.qimenStandaloneLast) runQimenStandalone();
  if (state.ui.liurenStandaloneLast) runLiurenStandalone();
  if (state.ui.taiyiStandaloneLast) runTaiyiStandalone();
  if (state.ui.baziStandaloneLast) runBaziStandalone();
  if (state.ui.jkjStandaloneLast) runJkjStandalone();
  if (state.ui.overviewLast) runOverview();
  toast(`已按 ${zhi} 时级联刷新已起盘模块`);
}

function navigate(view) {
  state.view = view;
  $$('.view').forEach((v) => v.classList.toggle('is-active', v.dataset.view === view));
  $$('.tab').forEach((t) => t.classList.toggle('is-active', t.dataset.go === view));
  $$('.nav-item').forEach((n) => n.classList.toggle('is-current', n.dataset.go === view));
  closeNavDrawer();
  const body = $(`#view-${view} .scroll-body`);
  if (body) body.scrollTop = 0;
  if (view === 'day') { renderDay(); applyA11y(); }
  if (view === 'calendar' || view === 'profile') renderAnnualCustoms(view === 'profile' ? 'profile' : 'calendar');
  if (view === 'calendar') renderChunniuCard();
  if (view === 'profile') renderSuishenCard();
  if (view === 'direction') { renderDirection(); renderHongfanCard(state.selectedDate); renderNajiaCard(); renderAnnualOverviewCard(); }
  else if (compassView.sensor && compassView.sensor.active) stopCompassSensor('已离开方位页，手机转向已关闭（省电）；可随时重新开启。');
  if (view === 'profile') renderMingguaCard();
  if (view === 'rules') renderRules();
  if (view === 'cases') renderCases();
  if (view === 'hunyin') { renderHunyinNotice(); renderHunyinHistory(); applyA11y(); }
  if (view === 'profile') { renderProfileLists(); renderWeightList(); renderPackManager(); renderPluginList(); renderA11yForm(); }
  if (view === 'wizard') { renderShichenAffairSelect(); }
  if (view === 'ziwei') renderZiweiNotice();
  if (view === 'liuyao') { initLiuyaoDate(); renderLiuyaoNotice(); }
  if (view === 'decision') { initDecisionDates(); renderDecisionNotice(); }
  if (view === 'naming') renderNamingNotice();
  if (view === 'dream') renderDreamNotice();
  if (view === 'meihua') { initMeihuaDates(); renderMeihuaNotice(); }
  if (view === 'huangli') renderHuangliStandalone();
  if (view === 'fengshui') renderFengshuiNotice();
  if (view === 'xiaoliuren') { /* 独立模块：数据由掐指按钮按需惰性注入，不污染其它模块 */ }
  if (view === 'liuren' || view === 'qimen' || view === 'taiyi' || view === 'bazi') {
    const inp = $(`#${view}Date`); if (inp && !inp.value) inp.value = fmtDate(new Date());
    const hEl = $(`#${view}Hour`);
    if (hEl && !hEl.dataset.userSet) hEl.value = String(currentShichenHour());
  }
  if (view === 'jinkoujue') {
    const inp = $('#jkjDate'); if (inp && !inp.value) inp.value = fmtDate(new Date());
    const hEl = $('#jkjHour');
    if (hEl && !hEl.dataset.userSet) hEl.value = currentShichenZhi();
    autoFillJkj();
  }
  if (view === 'shensha-lookup') {
    const inp = $('#slDate'); if (inp && !inp.value) inp.value = fmtDate(new Date());
    runSlLookup();
  }
  if (view === 'sources') runSources();
  if (view === 'archive') {
    const sel = $('#arFilter');
    if (sel && sel.options.length <= 1) {
      for (const [k,v] of Object.entries(MODULE_LABELS)) {
        const o = document.createElement('option'); o.value = k; o.textContent = v; sel.appendChild(o);
      }
    }
    renderArchive();
  }
}

/* ------------------------------------------------------------------ 日历页 */

function renderToday() {
  const dateStr = fmtDate(new Date());
  const info = getDayInfo(dateStr);
  const d = parseDate(dateStr);
  $('#todayHeaderDate').textContent = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 · 星期${'日一二三四五六'[d.getDay()]}`;

  if (!info) {
    const why = !ENGINE.ready
      ? '引擎未加载（请用本地服务器打开，勿双击 file://；并检查 src/index.js）'
      : (ENGINE.error ? '引擎报错：' + (ENGINE.error.message || ENGINE.error) : '干支待引擎');
    $('#todayGanzhi').textContent = why;
    $('#todayJieqi').textContent = '节气 —';
    $('#todayMeta').textContent = '农历 —';
    $('#todayTags').innerHTML = '';
    return;
  }
  $('#todayGanzhi').textContent = ganzhiText(info);
  $('#todayJieqi').textContent = info.jieqi ? `节气 · ${info.jieqi}` : '节气 —';
  $('#todayMeta').textContent = [
    lunarText(info),
    info.jianshu ? `建除 · ${info.jianshu}` : '',
    info.huangdao ? `黄黑道 · ${info.huangdao}` : '',
    info.zodiac ? `生肖 · ${info.zodiac}` : '',
  ].filter(Boolean).join('　');
  const tags = [];
  if (info.xiu) tags.push(`宿 · ${info.xiu}`);
  if (info.jieqi) tags.push(info.jieqi);
  $('#todayTags').innerHTML = tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('');
}

function marksFor(dateStr) {
  const info = getDayInfo(dateStr);
  if (!info) return '';
  const ss = getShensha(info);
  let good = 0, bad = 0;
  ss.forEach((s) => {
    const a = String(s.auspicious || s.auspice || '');
    if (/吉/.test(a)) good += 1;
    else if (/凶|忌/.test(a)) bad += 1;
  });
  if (!good && !bad) {
    const rs = state.packIds.map((id) => DATA.packs.find((p) => p.id === id)).filter(Boolean)
      .map((p) => evaluatePack(p, info, ss));
    rs.forEach((r) => { if (verdictKind(r.verdict) === 'good') good += 1; if (verdictKind(r.verdict) === 'bad') bad += 1; });
  }
  let out = '';
  if (good) out += `<i class="dot dot--auspicious" title="宜"></i>`;
  if (bad) out += `<i class="dot dot--inauspicious" title="忌"></i>`;
  return out;
}

function renderCalendar() {
  const y = state.ui.calYear;
  const m = state.ui.calMonth;
  $('#calendarTitle').textContent = `${y}年 ${m + 1}月`;
  const first = new Date(y, m, 1);
  const offset = (first.getDay() + 6) % 7; // 周一开头
  const days = new Date(y, m + 1, 0).getDate();
  const todayStr = fmtDate(new Date());
  const cells = [];

  for (let i = 0; i < offset; i += 1) cells.push('<div class="cal-cell cal-cell--empty"></div>');
  for (let day = 1; day <= days; day += 1) {
    const dateStr = `${y}-${pad2(m + 1)}-${pad2(day)}`;
    const info = getDayInfo(dateStr);
    const cls = ['cal-cell'];
    if (dateStr === todayStr) cls.push('cal-cell--today');
    if (dateStr === state.selectedDate) cls.push('cal-cell--selected');
    cells.push(
      `<button type="button" class="${cls.join(' ')}" data-date="${dateStr}" role="gridcell">` +
        `<span class="cal-cell__day">${day}</span>` +
        `<span class="cal-cell__lunar">${esc(info && info.lunar ? (info.lunar.dayCN || info.lunar.day || '') : '')}</span>` +
        `<span class="cal-cell__gz">${esc(shortGanzhi(info))}</span>` +
        `<span class="cal-cell__marks">${marksFor(dateStr)}</span>` +
      `</button>`
    );
  }
  $('#calendarGrid').innerHTML = cells.join('');
}

/* ------------------------------------------------------------------ 每日黄历 */

const WEEK_CN = '日一二三四五六';

/** 日历页顶部：月历 / 每日黄历 模式切换 */
function setCalendarMode(mode) {
  const month = $('#calendarNative');
  const hl = $('#calendarHuangli');
  if (!month || !hl) return;
  const isHl = mode === 'huangli';
  month.hidden = isHl;
  hl.hidden = !isHl;
  $$('#calendarModeTabs .seg__btn').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === mode));
  if (isHl) renderHuangli();
}

/** 取某日参与黄历宜忌汇总的规则结果（复用已评估的规则包） */
function huangliPackResults(info) {
  if (!info) return [];
  const ss = getShensha(info);
  return state.packIds.map((id) => DATA.packs.find((p) => p.id === id)).filter(Boolean)
    .map((p) => ({ packId: p.id, packName: p.name, ...evaluatePack(p, info, ss) }));
}

/** 渲染每日黄历页（引擎/数据缺失时优雅降级） */
function renderHuangli() {
  const box = $('#huangliContent');
  const notice = $('#hlNotice');
  if (!box) return;
  const dateStr = state.ui.hlDate;
  const d = parseDate(dateStr);
  const dateInput = $('#hlDate');
  if (dateInput && dateInput.value !== dateStr) dateInput.value = dateStr;

  const H = ENGINE.Huangli;
  const info = getDayInfo(dateStr);
  const canBuild = Boolean(H && typeof H.buildHuangli === 'function' && info && DATA.huangliTables);
  if (notice) notice.hidden = canBuild;
  if (!canBuild) {
    const why = !ENGINE.ready ? '历法引擎未加载'
      : (!H ? '黄历引擎尚未提供（Huangli.buildHuangli）'
        : (!DATA.huangliTables ? '黄历数据表 data/huangli-tables.json 未加载' : '当日历法数据暂不可用'));
    box.innerHTML =
      `<div class="card hl-head"><div class="hl-head__date">${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 · 星期${WEEK_CN[d.getDay()]}</div>` +
      `<div class="hl-head__gz">干支 / 农历 —</div></div>` +
      `<div class="hl-placeholder">${esc(why)}，以下为占位。请稍后重试或由维护者补齐引擎/数据；其余页面不受影响。</div>`;
    return;
  }

  let hl;
  try {
    hl = H.buildHuangli(info, { packResults: huangliPackResults(info), tables: DATA.huangliTables });
  } catch (e) {
    console.warn('黄历构建失败', e);
    box.innerHTML = '<div class="hl-placeholder">黄历构建失败：' + esc(e.message || String(e)) + '</div>';
    return;
  }

  const lunar = hl.lunar || info.lunar || {};
  const lunarStr = lunar.monthCN || lunar.dayCN
    ? `农历 ${lunar.isLeap ? '闰' : ''}${lunar.monthCN || ''}${lunar.dayCN || ''}`
    : lunarText(info);
  const g = hl.ganzhi || info.ganzhi || {};
  const ganzhiStr = [pillarName(g.year), pillarName(g.month), pillarName(g.day)].filter(Boolean).join(' · ');
  const jieqi = hl.jieqi || info.jieqi || '';
  const zodiac = hl.zodiac || info.zodiac || '';
  const tags = [];
  if (info.jianshu) tags.push(`建除 · ${typeof info.jianshu === 'object' ? info.jianshu.name : info.jianshu}`);
  if (info.huangdao) tags.push(`黄黑道 · ${info.huangdao}`);
  if (info.xiu) tags.push(`宿 · ${info.xiu}`);

  const yiji = hl.yiji || {};
  const good = Array.isArray(yiji['宜']) ? yiji['宜'] : [];
  const bad = Array.isArray(yiji['忌']) ? yiji['忌'] : [];
  const hou = hl.hou || {};
  const pengzu = hl.pengzu || {};
  const zhishen = hl.zhishen || {};
  const chongsha = hl.chongsha || {};
  const srcGrade = hl.sourceGrade || (DATA.huangliTables && DATA.huangliTables.yijiSource) || '';

  const listOr = (arr, fallback) => (arr && arr.length ? esc(arr.join('、')) : esc(fallback));

  box.innerHTML =
    `<div class="card hl-head">` +
      `<div class="hl-head__date">${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 · 星期${WEEK_CN[d.getDay()]}</div>` +
      `<div class="hl-head__gz">${esc(ganzhiStr || '干支 —')}</div>` +
      `<div class="hl-head__meta">${esc(lunarStr)}　${zodiac ? '生肖 · ' + esc(zodiac) : ''}<br>${jieqi ? '节气 · ' + esc(jieqi) : '节气 —'}　<span class="tag">节气口径 · ${esc(termModeLabel(info))}</span></div>` +
      (tags.length ? `<div class="hl-head__tags">${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : '') +
    `</div>` +

    `<div class="card">` +
      `<h2 class="card__title">今日宜忌</h2>` +
      `<div class="hl-yiji">` +
        `<div class="hl-yiji__col"><div class="hl-yiji__title">宜</div><div class="hl-yiji__list">${listOr(good, '暂无宜事项（规则未命中）')}</div></div>` +
        `<div class="hl-yiji__col hl-yiji__col--bad"><div class="hl-yiji__title">忌</div><div class="hl-yiji__list">${listOr(bad, '暂无忌事项（规则未命中）')}</div></div>` +
      `</div>` +
      (yiji.source ? `<p class="hl-note">宜忌来源：${esc(yiji.source)}</p>` : '') +
    `</div>` +

    `<div class="hl-grid">` +
      `<div class="hl-block">` +
        `<h3 class="hl-block__title">节气 · 物候</h3>` +
        `<div class="hl-row"><span>节气</span><b>${esc(jieqi || '—')}</b></div>` +
        `<div class="hl-row"><span>物候</span><b>${esc(hou.name || '—')}</b></div>` +
        (hou.note ? `<p class="hl-note">${esc(hou.note)}</p>` : '') +
      `</div>` +
      `<div class="hl-block">` +
        `<h3 class="hl-block__title">冲煞 · 值神</h3>` +
        `<div class="hl-row"><span>冲</span><b>${esc(chongsha['冲'] || '—')}</b></div>` +
        `<div class="hl-row"><span>煞</span><b>${esc(chongsha['煞'] || '见方位页')}</b></div>` +
        `<div class="hl-row"><span>值神</span><b>${esc(zhishen.name || '—')} ${zhishen['吉凶'] ? '（' + esc(zhishen['吉凶']) + '）' : ''}</b></div>` +
        (zhishen['宜忌摘要'] ? `<p class="hl-note">值神宜忌：${esc(zhishen['宜忌摘要'])}</p>` : '') +
        (chongsha.note ? `<p class="hl-note">${esc(chongsha.note)}</p>` : '') +
      `</div>` +
      `<div class="hl-block hl-block--full">` +
        `<h3 class="hl-block__title">彭祖百忌</h3>` +
        (pengzu.ganTaboo || pengzu.zhiTaboo
          ? `<div class="hl-pengzu"><span>${esc(pengzu.ganTaboo || '—')}</span>　<span>${esc(pengzu.zhiTaboo || '—')}</span></div>`
          : `<div class="hl-pengzu">当日干支无对应彭祖百忌条目。</div>`) +
        (pengzu.note ? `<p class="hl-note">${esc(pengzu.note)}</p>` : '') +
        (pengzu.source ? `<p class="hl-note">出处：${esc(pengzu.source)}</p>` : '') +
      `</div>` +
    `</div>` +

    (srcGrade || hl.note
      ? `<div class="hl-source"><b>宜忌来源等级说明</b><br>${esc(srcGrade || '')}` +
        `${srcGrade && hl.note && hl.note !== srcGrade ? '<br>' : ''}${esc(hl.note && hl.note !== srcGrade ? hl.note : '')}` +
        `</div>`
      : '');
}

/* ------------------------------------------------------------------ 择时向导（二级步骤） */

/** 复用事项列表填充择时向导事项下拉 */
function renderShichenAffairSelect() {
  const sel = $('#shichenAffair');
  if (!sel) return;
  const cur = sel.value;
  const cats = [];
  DATA.affairs.forEach((a) => { if (a.category && !cats.includes(a.category)) cats.push(a.category); });
  let html = '<option value="">（不指定事项，通用时辰吉凶）</option>';
  cats.forEach((cat) => {
    const items = DATA.affairs.filter((a) => a.category === cat);
    html += `<optgroup label="${esc(cat)}">` +
      items.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('') + `</optgroup>`;
  });
  // 无分类的事项
  const none = DATA.affairs.filter((a) => !a.category);
  if (none.length) html += `<optgroup label="其他">` + none.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('') + `</optgroup>`;
  sel.innerHTML = html;
  if (cur) sel.value = cur;
}

/* ------------------------------------------------------------------ 择日决策（三引擎联动） */

/** 决策模块事项下拉选项（optgroup 按分类，复用事项列表数据） */
function decisionAffairOptions(includeEmpty) {
  const cats = [];
  DATA.affairs.forEach((a) => { if (a.category && !cats.includes(a.category)) cats.push(a.category); });
  let html = includeEmpty ? '<option value="">（不指定事项）</option>' : '';
  cats.forEach((cat) => {
    const items = DATA.affairs.filter((a) => a.category === cat);
    html += `<optgroup label="${esc(cat)}">` +
      items.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('') + '</optgroup>';
  });
  const none = DATA.affairs.filter((a) => !a.category);
  if (none.length) html += '<optgroup label="其他">' + none.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('') + '</optgroup>';
  return html;
}

/** 决策模块：事项 id → 名称 */
function decisionAffairName(id) {
  const a = DATA.affairs.find((x) => x.id === id);
  return a ? a.name : (id || '未指定事项');
}

/** 三个引擎共用的依赖注入包（历法/神煞/宜忌/禁忌/硬凶表）；不 fetch，只取已加载数据与引擎 */
function decisionDeps() {
  return {
    fromSolar: (y, m, d) => getDayInfo(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`),
    dayInfoForDate: (y, m, d) => getDayInfo(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`),
    shensha: (info) => getShensha(info),
    calculateShensha: (info) => getShensha(info),
    zr: ENGINE.ZR,
    calendar: ENGINE.ZR,
    shenshaFn: ENGINE.Shensha,
    shenshaOf: (info) => getShensha(info),
    allEvidence: (tables, info, affair) => {
      if (ENGINE.Yiji && typeof ENGINE.Yiji.allEvidence === 'function') return ENGINE.Yiji.allEvidence(tables, info, affair);
      return [];
    },
    yiji: ENGINE.Yiji,
    dialecticalJudge: ENGINE.RuleEngine && typeof ENGINE.RuleEngine.dialecticalJudge === 'function'
      ? (ss, opts) => ENGINE.RuleEngine.dialecticalJudge(ss, opts) : null,
    generalTaboo: ENGINE.GeneralTaboo,
    tabooEvaluate: ENGINE.GeneralTaboo && typeof ENGINE.GeneralTaboo.evaluate === 'function'
      ? (y, m, d) => ENGINE.GeneralTaboo.evaluate(y, m, d) : null,
    taboo: ENGINE.GeneralTaboo,
    yanjian: ENGINE.Yanjian,
    dahui: ENGINE.Dahui,
    tianke: ENGINE.Tianke,
    affairs: DATA.affairs,
    yijiTables: DATA.yiji,
    tables: DATA.yiji,
    yijiData: DATA.yiji,
    yanjianTables: DATA.yanjianTables,
    dahuiTables: DATA.dahuiTables,
    tiankeTables: DATA.tiankeTables,
  };
}

/** 决策模块引擎缺失占位；每模块独立降级，不影响其他模块 */
function decisionUnavailable(box, engineName, what) {
  if (!box) return;
  box.innerHTML = `<div class="empty-state">${esc(what)}引擎（${esc(engineName)}）未加载或不可用，本模块暂不可用；其余功能不受影响。请确认 src/index.js 已加载并用本地服务器打开。</div>`;
}

/** 初始化决策模块事项下拉、默认输入与合择事项列表 */
function initDecision() {
  const hmA = $('#hmAffair'), dsA = $('#dsAffair');
  if (hmA) { hmA.innerHTML = decisionAffairOptions(true); hmA.value = state.ui.decision.hmAffairId || ''; }
  if (dsA) { dsA.innerHTML = decisionAffairOptions(true); }
  renderCoAffairList();
}

/** 渲染多事项合择的事项复选列表（至少 2 项） */
function renderCoAffairList() {
  const box = $('#coAffairs');
  if (!box) return;
  if (!DATA.affairs.length) { box.innerHTML = '<div class="empty-state">事项数据未加载，无法合择。</div>'; updateCoHint(); return; }
  const sel = new Set(state.ui.decision.coAffairIds || []);
  const cats = [];
  DATA.affairs.forEach((a) => { if (a.category && !cats.includes(a.category)) cats.push(a.category); });
  const groups = cats.map((cat) => ({ label: cat, items: DATA.affairs.filter((a) => a.category === cat) }));
  const none = DATA.affairs.filter((a) => !a.category);
  if (none.length) groups.push({ label: '其他', items: none });
  box.innerHTML = groups.map((g) =>
    `<div class="co-affair-group"><div class="co-affair-group__label">${esc(g.label)}</div>` +
    g.items.map((a) => `<label class="co-affair-row"><input type="checkbox" value="${esc(a.id)}"${sel.has(a.id) ? ' checked' : ''}><span>${esc(a.name)}</span><small>${esc(String(a.desc || '').slice(0, 18))}</small></label>`).join('') +
    '</div>').join('');
  updateCoHint();
}

/** 更新合择已选计数提示 */
function updateCoHint() {
  const hint = $('#coHint');
  if (!hint) return;
  const n = (state.ui.decision.coAffairIds || []).length;
  hint.textContent = `已选 ${n} 项，至少需 2 项。`;
  hint.style.color = n >= 2 ? '' : 'var(--inauspicious)';
}

/* ---------- 模块一：月历热力图 ---------- */

/** 渲染热力图整月网格（周一在首列）、图例、统计；点击某格展示 dayDetail 并联动日期输入 */
function renderHeatmap() {
  const grid = $('#hmGrid');
  if (!grid) return;
  const H = ENGINE.CalendarHeatmap;
  const ok = Boolean(H && typeof H.monthGrid === 'function' && typeof H.dayDetail === 'function');
  if (!ok) {
    grid.innerHTML = '';
    decisionUnavailable(grid, 'CalendarHeatmap', '月历热力图');
    const b = $('#hmBoundary'); if (b) b.textContent = '';
    return;
  }
  const y = state.ui.decision.hmYear, m = state.ui.decision.hmMonth;
  let res;
  try {
    res = H.monthGrid({ year: y, month: m, affairId: state.ui.decision.hmAffairId || '', affairName: decisionAffairName(state.ui.decision.hmAffairId), deps: decisionDeps() });
  } catch (e) { console.warn('monthGrid 调用失败', e); decisionUnavailable(grid, 'CalendarHeatmap', '月历热力图'); return; }
  const days = Array.isArray(res.days) ? res.days : [];
  if (!days.length) { grid.innerHTML = '<div class="empty-state">该月无可展示的日历数据。</div>'; return; }

  // 引擎 lead 占位从周日(0)对齐；本 UI 要求周一在首列，旋转 1 格
  const leadCnt = days.filter((d) => d.level === 'empty').length;
  const cells = days.slice(leadCnt).map((d) => d);
  const lead = leadCnt ? (leadCnt + 6) % 7 : 0;
  let html = '';
  for (let i = 0; i < lead; i++) html += '<div class="hm-cell hm-cell--empty" aria-hidden="true"></div>';
  const today = fmtDate(new Date());
  cells.forEach((d) => {
    const cls = ['hm-cell', 'hm-cell--' + (d.level || 'neutral')];
    if (d.date === state.ui.decision.hmSelectedDate) cls.push('hm-cell--selected');
    const title = d.date ? `${d.date} ${d.verdict || ''} ${d.ganzhi || ''} ${d.score != null ? d.score + '分' : ''}` : '';
    html += `<button type="button" class="${cls.join(' ')}" data-date="${esc(d.date || '')}"${d.date ? '' : ' disabled'} title="${esc(title)}" aria-label="${esc(title)}">${d.day != null ? esc(d.day) : ''}<span class="hm-cell__dot"></span></button>`;
  });
  grid.innerHTML = html;

  // 图例
  const legend = Array.isArray(res.legend) ? res.legend : [];
  const legendBox = $('#hmLegend');
  if (legendBox) legendBox.innerHTML = legend.map((l) =>
    `<span class="hm-legend__item"><i class="hm-legend__dot hm-legend__dot--${esc(l.level)}"></i>${esc(l.label)}</span>`).join('');
  // 统计
  const st = res.stats || {};
  const statBox = $('#hmStats');
  if (statBox) statBox.textContent = `吉 ${st.good || 0} 天 · 可用 ${st.ok || 0} 天 · 平 ${st.neutral || 0} 天 · 忌 ${st.bad || 0} 天`;
  // 边界全文
  const b = $('#hmBoundary'); if (b) b.textContent = res.boundary || '';
  // 若当前选中日期属于本月，重绘详情
  const sel = state.ui.decision.hmSelectedDate;
  if (sel) {
    const mm = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(sel);
    if (mm && +mm[1] === y && +mm[2] === m) renderHeatmapDayDetail(sel);
    else clearHeatmapDayDetail();
  }
}

/** 清空热力图详情区 */
function clearHeatmapDayDetail() {
  const box = $('#hmDayDetail');
  if (box) box.innerHTML = '<div class="empty-state">点按上方日期查看当天干支、建除、神煞、宜忌证据与评分。</div>';
}

/** 点某日 → dayDetail → 网格下方详情（干支/建除/神煞/宜忌证据/评分） */
function renderHeatmapDayDetail(dateStr) {
  const box = $('#hmDayDetail');
  if (!box) return;
  const H = ENGINE.CalendarHeatmap;
  if (!H || typeof H.dayDetail !== 'function') { decisionUnavailable(box, 'CalendarHeatmap', '当日详情'); return; }
  const mm = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(dateStr || '');
  if (!mm) { clearHeatmapDayDetail(); return; }
  let d;
  try {
    d = H.dayDetail({ year: +mm[1], month: +mm[2], day: +mm[3], affairId: state.ui.decision.hmAffairId || '', affairName: decisionAffairName(state.ui.decision.hmAffairId), deps: decisionDeps() });
  } catch (e) { console.warn('dayDetail 调用失败', e); box.innerHTML = '<div class="empty-state">当日详情读取失败，其余功能不受影响。</div>'; return; }
  const info = d.info || {};
  const meta = [
    info.ganzhi ? `干支 <b>${esc(info.ganzhi)}</b>` : '',
    info.jianshu ? `建除 <b>${esc(info.jianshu)}</b>` : '',
    info.huangdao ? `黄黑道 <b>${esc(info.huangdao)}</b>` : '',
    info.xiu ? `宿 <b>${esc(info.xiu)}</b>` : '',
    info.lunar ? `农历 <b>${esc(info.lunar)}</b>` : '',
    info.jieqi ? `节气 <b>${esc(info.jieqi)}</b>` : '',
  ].filter(Boolean).join('　');
  const ss = Array.isArray(d.shensha) ? d.shensha : [];
  const ssHtml = ss.length
    ? `<div class="hm-day-detail__meta">神煞：${ss.map((s) => `<span class="decision-tag ${s.verdict === '吉' ? 'decision-tag--good' : s.verdict === '凶' ? 'decision-tag--bad' : ''}">${esc(s.name)}${s.value ? ' ' + esc(s.value) : ''}</span>`).join(' ')}</div>`
    : '';
  const ev = Array.isArray(d.evidence) ? d.evidence : [];
  const evHtml = ev.length
    ? '<ul class="hm-evidence">' + ev.map((e) => `<li class="${e.verdict === '吉' ? 'hm-evidence__good' : e.verdict === '凶' ? 'hm-evidence__bad' : ''}">${esc(e.rule || '宜忌')}（${esc(e.verdict || '')}）${e.reason ? '：' + esc(e.reason) : ''}</li>`).join('') + '</ul>'
    : '';
  const hmAffairId = state.ui.decision.hmAffairId || '';
  const hmPick = decisionPickFromCandidate(
    { date: d.date || dateStr, verdict: d.verdict, score: d.score, ganzhi: info.ganzhi || '', note: d.note || '' },
    '热力图', hmAffairId, decisionAffairName(hmAffairId)
  );
  box.innerHTML =
    `<div class="hm-day-detail__head"><strong>${esc(d.date || dateStr)}</strong><span class="badge ${String(d.verdict).includes('吉') ? 'badge--good' : String(d.verdict).includes('凶') || d.verdict === '忌' ? 'badge--bad' : ''}">${esc(d.verdict || '')} · ${esc(d.score != null ? d.score : '—')}分</span></div>` +
    `<div class="hm-day-detail__meta">${meta || '历法信息暂不可用'}</div>` +
    ssHtml +
    (evHtml ? `<div class="hm-day-detail__meta" style="margin-bottom:2px">宜忌证据：</div>${evHtml}` : '') +
    (d.note ? `<p class="decision-item__note">${esc(d.note)}</p>` : '') +
    decisionLandingButtons(hmPick) +
    (d.boundary ? `<p class="decision-boundary">${esc(d.boundary)}</p>` : '');
  renderDecisionLandingBar();
}

/** 点热力图日期 → 填入筛选/合择起止，并展示详情 */
function onHeatmapDatePick(dateStr) {
  if (!dateStr) return;
  state.ui.decision.hmSelectedDate = dateStr;
  renderHeatmapDayDetail(dateStr);
  // 联动：填入筛选与合择起止（起止同为该日，便于单点筛选；用户可再改）
  ['#dsFrom', '#dsTo', '#coFrom', '#coTo'].forEach((sel) => { const el = $(sel); if (el) el.value = dateStr; });
  renderHeatmap();
}

/* ---------- 模块二：候选吉日筛选 ---------- */

/** 解析命主忌日干支输入（逗号/空格分隔，保留合法干支） */
function parseLifeTabooGanzhi(text) {
  const parts = String(text || '').split(/[,，\s、]+/).map((s) => s.trim()).filter(Boolean);
  const re = /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/;
  return parts.filter((s) => re.test(s));
}

/** 运行候选吉日筛选并渲染 TopN 列表 */
function runDecisionScreen() {
  const box = $('#dsResult');
  if (!box) return;
  const D = ENGINE.DateScreener;
  const ok = Boolean(D && typeof D.screenDays === 'function');
  if (!ok) { box.innerHTML = ''; decisionUnavailable(box, 'DateScreener', '候选吉日筛选'); return; }
  const from = $('#dsFrom') ? $('#dsFrom').value : '';
  const to = $('#dsTo') ? $('#dsTo').value : '';
  if (!from || !to) { box.innerHTML = '<div class="empty-state">请先填写开始与结束日期。</div>'; return; }
  if (to < from) { box.innerHTML = '<div class="empty-state">结束日期不能早于开始日期。</div>'; return; }
  const affairId = $('#dsAffair') ? $('#dsAffair').value : '';
  const minRaw = $('#dsMinScore') ? $('#dsMinScore').value : '';
  const constraints = {
    excludeWeekdays: $('#dsExcludeWeekend') && $('#dsExcludeWeekend').checked ? [0, 6] : [],
    excludeDates: [],
    lifeTabooGanzhi: parseLifeTabooGanzhi($('#dsLifeTaboo') ? $('#dsLifeTaboo').value : ''),
    minScore: minRaw === '' ? undefined : Number(minRaw),
  };
  let res;
  try {
    res = D.screenDays({ affairId, affairName: decisionAffairName(affairId), from, to, constraints, limit: 10, deps: decisionDeps(), affairs: DATA.affairs });
  } catch (e) { console.warn('screenDays 调用失败', e); box.innerHTML = '<div class="empty-state">筛选计算失败，其余功能不受影响。</div>'; return; }

  const sm = res.summary || {};
  const sumBox = $('#dsSummary');
  if (sumBox) sumBox.textContent = `已扫描 ${res.scanned || 0} 天 · 吉日 ${sm.bestCount || 0} 天 · 忌日 ${sm.avoidCount || 0} 天 · 均分 ${sm.avgScore || 0}`;
  const b = $('#dsBoundary'); if (b) b.textContent = res.boundary || '';

  const list = Array.isArray(res.candidates) ? res.candidates : [];
  if (!list.length) { box.innerHTML = '<div class="empty-state">该区间没有符合条件的候选日，可放宽最低分或调整约束。</div>'; return; }
  box.innerHTML = list.map((c) => {
    const gz = c.ganzhi && (c.ganzhi.name || (c.ganzhi.day && c.ganzhi.day.name)) || '';
    const hi = Array.isArray(c.highlights) ? c.highlights : [];
    const wa = Array.isArray(c.warnings) ? c.warnings : [];
    const affairId = $('#dsAffair') ? $('#dsAffair').value : '';
    const pick = decisionPickFromCandidate(c, '筛选', affairId, decisionAffairName(affairId));
    return `<div class="decision-item">` +
      `<div class="decision-item__head"><span class="decision-item__date">${esc(c.date)}</span>` +
      `<span class="badge ${c.verdict === '吉' ? 'badge--good' : c.verdict === '忌' ? 'badge--bad' : ''}">${esc(c.verdict || '')} · ${esc(c.score)}分</span></div>` +
      `<div class="decision-item__meta">干支 ${esc(gz || '—')}　建除 ${esc(c.jianshu || '—')}</div>` +
      (hi.length ? `<div class="decision-tags">${hi.map((h) => `<span class="decision-tag decision-tag--good" title="${esc(h.reason || '')}">${esc(h.name)}</span>`).join('')}</div>` : '') +
      (wa.length ? `<div class="decision-tags">${wa.map((w) => `<span class="decision-tag decision-tag--bad" title="${esc(w.reason || '')}">${esc(w.name)}</span>`).join('')}</div>` : '') +
      (c.note ? `<p class="decision-item__note">${esc(c.note)}</p>` : '') +
      `<div class="decision-item__action"><button type="button" class="btn btn--sm" data-view-day="${esc(c.date)}">查看该日 → 热力图详情</button></div>` +
      decisionLandingButtons(pick) +
      `</div>`;
  }).join('');
  renderDecisionLandingBar();
}

/* ---------- 模块三：多事项合择 ---------- */

/** 运行多事项合择并渲染候选列表（bestPick 高亮、perAffair 小分、conflicts 冲突白话） */
function runDecisionCo() {
  const box = $('#coResult');
  if (!box) return;
  const M = ENGINE.MultiAffair;
  const ok = Boolean(M && typeof M.coSelect === 'function');
  if (!ok) { box.innerHTML = ''; decisionUnavailable(box, 'MultiAffair', '多事项合择'); return; }
  const ids = (state.ui.decision.coAffairIds || []).slice();
  if (ids.length < 2) { box.innerHTML = '<div class="empty-state">请至少选择 2 个事项。</div>'; return; }
  const from = $('#coFrom') ? $('#coFrom').value : '';
  const to = $('#coTo') ? $('#coTo').value : '';
  if (!from || !to) { box.innerHTML = '<div class="empty-state">请先填写开始与结束日期。</div>'; return; }
  if (to < from) { box.innerHTML = '<div class="empty-state">结束日期不能早于开始日期。</div>'; return; }
  const affairs = ids.map((id) => ({ id, name: decisionAffairName(id) }));
  let res;
  try {
    res = M.coSelect({ affairs, from, to, limit: 10, minScore: 0, deps: decisionDeps() });
  } catch (e) { console.warn('coSelect 调用失败', e); box.innerHTML = '<div class="empty-state">合择计算失败，其余功能不受影响。</div>'; return; }

  const sm = res.summary || {};
  const sumBox = $('#coSummary');
  if (sumBox) sumBox.textContent = sm.note || `已扫描 ${sm.scanned || 0} 日`;
  const b = $('#coBoundary'); if (b) b.textContent = res.boundary || '';

  const list = Array.isArray(res.candidates) ? res.candidates : [];
  if (!list.length) { box.innerHTML = '<div class="empty-state">该区间没有可合择的候选日，可调整事项或区间。</div>'; return; }
  const best = res.bestPick;
  box.innerHTML = list.map((c) => {
    const isBest = c.date === best;
    const per = Array.isArray(c.perAffair) ? c.perAffair : [];
    const conflicts = Array.isArray(c.conflicts) ? c.conflicts : [];
    let conflictText = '';
    if (conflicts.length && typeof M.explainConflict === 'function') {
      try { conflictText = M.explainConflict(conflicts, per); } catch (e) { conflictText = conflicts.map((x) => x.reason || '').join('；'); }
    } else if (conflicts.length) {
      conflictText = conflicts.map((x) => x.reason || '').join('；');
    }
    const coNames = per.length ? per.map((p) => p.name).filter(Boolean).join('、') : (ids.map((id) => decisionAffairName(id)).join('、'));
    const pick = decisionPickFromCandidate(c, '合择', '', coNames);
    return `<div class="decision-item${isBest ? ' decision-item--best' : ''}">` +
      `<div class="decision-item__head"><span class="decision-item__date">${esc(c.date)}${isBest ? ' <span class="decision-tag decision-tag--best">最佳合择</span>' : ''}</span>` +
      `<span class="badge ${c.verdict === '吉' ? 'badge--good' : c.verdict === '忌' ? 'badge--bad' : ''}">${esc(c.verdict || '')} · 综合 ${esc(c.combinedScore)} / 最低 ${esc(c.minScore)}</span></div>` +
      `<div class="decision-per">${per.map((p) => `<span class="decision-per__item">${esc(p.name)} <b>${esc(p.score)}分 ${esc(p.verdict || '')}</b></span>`).join('')}</div>` +
      (conflictText ? `<div class="decision-conflict">冲突：${esc(conflictText)}</div>` : '') +
      (c.note ? `<p class="decision-item__note">${esc(c.note)}</p>` : '') +
      `<div class="decision-item__action"><button type="button" class="btn btn--sm" data-view-day="${esc(c.date)}">查看该日 → 热力图详情</button></div>` +
      decisionLandingButtons(pick) +
      `</div>`;
  }).join('');
  renderDecisionLandingBar();
}

/** 从筛选/合择结果点「查看该日」：切到热力图并展示该日详情（联动） */
function viewDecisionDateInHeatmap(dateStr) {
  const mm = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(dateStr || '');
  if (!mm) return;
  state.ui.decision.hmYear = +mm[1];
  state.ui.decision.hmMonth = +mm[2];
  state.ui.decision.hmSelectedDate = dateStr;
  const yEl = $('#hmYear'), mEl = $('#hmMonth');
  if (yEl) yEl.value = String(state.ui.decision.hmYear);
  if (mEl) mEl.value = String(state.ui.decision.hmMonth);
  const suite = $('#decisionSuite');
  if (suite) suite.open = true;
  renderHeatmap();
  renderHeatmapDayDetail(dateStr);
  const card = $('#decisionHeatmapCard');
  if (card && card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ------------------------------------------------------------------ 决策落地闭环（存档 / 加日历 / 对比） */

/** 决策候选的边界说明（所有导出/对比区统一标注文化层） */
function decisionLandingBoundary() {
  return '民俗文化层参考（详见「关于与免责声明」）。';
}

/**
 * 从三模块候选中提取统一的落地数据：
 * {date, affairId, affairName, ganzhi, verdict, score, duanyu, source}
 * source ∈ '筛选' | '合择' | '热力图'
 */
function decisionPickFromCandidate(c, source, affairId, affairName) {
  if (!c || !/^\d{4}-\d{2}-\d{2}$/.test(String(c.date || ''))) return null;
  const gz = c.ganzhi;
  let ganzhi = '';
  if (typeof gz === 'string') ganzhi = gz;
  else if (gz && typeof gz === 'object') ganzhi = pillarName(gz.name || gz.day) || '';
  const scoreRaw = c.score != null ? c.score : (c.combinedScore != null ? c.combinedScore : null);
  const score = scoreRaw == null || !Number.isFinite(Number(scoreRaw)) ? null : Number(scoreRaw);
  return {
    date: String(c.date),
    affairId: String(affairId || ''),
    affairName: String(affairName || '未指定事项'),
    ganzhi,
    verdict: String(c.verdict || ''),
    score,
    duanyu: String(c.note || ''),
    source: String(source || ''),
  };
}

/** 每条候选/详情下方的三个小按钮：全部用 data-land-json 传数据，事件在委托里统一处理 */
function decisionLandingButtons(pick) {
  if (!pick) return '';
  let payload = '';
  try { payload = JSON.stringify(pick); } catch (e) { return ''; }
  return '<div class="decision-landing__ops">' +
    '<button type="button" class="btn btn--sm decision-land-btn" data-land-act="archive" data-land-json="' + esc(payload) + '">存档</button>' +
    '<button type="button" class="btn btn--sm decision-land-btn" data-land-act="ics" data-land-json="' + esc(payload) + '">加日历</button>' +
    '<button type="button" class="btn btn--sm decision-land-btn" data-land-act="compare" data-land-json="' + esc(payload) + '">对比</button>' +
    '</div>';
}

/** 已存档判定：同日期 + 同事项（事项 id 空时按名称兜底） */
function decisionIsArchived(pick) {
  const id = String(pick.affairId || '');
  const name = String(pick.affairName || '');
  return Array.isArray(keArchives) && keArchives.some((e) => {
    if (!e || e.date !== pick.date) return false;
    const eId = String(e.affairId || '');
    if (id && eId) return eId === id;
    return (String(e.affairName || '') || eId) === (name || id);
  });
}

/** 存档：KeArchive.create + add → 复用现有档案镜像与持久化，重复则提示 */
function decisionArchivePick(pick) {
  const K = ENGINE && ENGINE.KeArchive;
  if (!K || typeof K.add !== 'function' || typeof K.create !== 'function') { toast('档案引擎未加载，暂不能存档'); return; }
  if (decisionIsArchived(pick)) { toast('这条日期与事项已存档，未重复写入'); return; }
  const entry = {
    id: `ka-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    title: `${pick.date} · ${pick.affairName || '未指定事项'}`,
    date: pick.date,
    affairId: pick.affairId || '',
    affairName: pick.affairName || '',
    ganzhi: pick.ganzhi || '',
    verdict: pick.verdict || '',
    score: pick.score,
    duanyu: pick.duanyu || '',
    note: `由「择日决策 · ${pick.source || '候选'}」存档（${decisionLandingBoundary()}）`,
    tags: [pick.affairName, pick.source].filter(Boolean),
  };
  let created, out;
  try {
    created = K.create(entry);
    if (typeof K.validate === 'function') {
      const v = K.validate(created);
      if (v && v.ok === false) { toast('档案校验失败：' + (v.errors || []).join('；')); return; }
    }
    out = K.add(keArchives, created);
  } catch (e) { console.warn('决策候选存档失败', e); toast('存档失败：' + (e.message || String(e))); return; }
  keArchives = Array.isArray(out.list) ? out.list.slice() : keArchives;
  try {
    persistKeArchives();
    renderKeArchive();
    toast(`已存档：${shortDate(pick.date)} · ${pick.affairName || '未指定事项'}`);
  } catch (e) {
    console.warn('决策候选存档持久化失败', e);
    toast('存档失败：本机存储不可用');
  }
}

/** 加日历：ICS.createEvent → 累积到 state.ui.pendingIcs（同日期+事项+来源去重） */
function decisionAddIcs(pick) {
  const ICS = ENGINE && ENGINE.ICS;
  if (!ICS || typeof ICS.createEvent !== 'function' || typeof ICS.buildICS !== 'function' || typeof ICS.downloadICS !== 'function') {
    toast('日历引擎未加载，暂无法加入日历（可改用系统日历手动添加）'); return;
  }
  if (!Array.isArray(state.ui.pendingIcs)) state.ui.pendingIcs = [];
  const key = [pick.date, pick.affairName, pick.source].join('|');
  if (state.ui.pendingIcs.some((x) => x && x.key === key)) { toast('该日期与事项已在待导出日历中'); return; }
  const title = `${pick.affairName || '择日'}${pick.date}`;
  const description = [
    `事项：${pick.affairName || '未指定事项'}`,
    pick.score != null ? `评分：${pick.score} 分` : '',
    pick.verdict ? `结论：${pick.verdict}` : '',
    pick.ganzhi ? `干支：${pick.ganzhi}` : '',
    pick.duanyu ? `要点：${pick.duanyu}` : '',
    `来源：择日决策 · ${pick.source || '候选'}`,
    decisionLandingBoundary(),
  ].filter(Boolean).join('\n');
  let event;
  try {
    event = ICS.createEvent({ date: pick.date, title, description, reminderDaysBefore: 1 });
    if (!Array.isArray(event) || !event.length) throw new Error('生成日历事件为空');
  } catch (e) { console.warn('生成日历事件失败', e); toast('加日历失败：' + (e.message || String(e))); return; }
  state.ui.pendingIcs.push({ key, date: pick.date, title, description, event });
  renderDecisionLandingBar();
  toast(`已加入待导出日历（共 ${state.ui.pendingIcs.length} 项）`);
}

/** 导出日历：buildICS(全部待导出事件) → downloadICS，一次导出 */
function decisionExportIcs() {
  const ICS = ENGINE && ENGINE.ICS;
  if (!ICS || typeof ICS.buildICS !== 'function' || typeof ICS.downloadICS !== 'function') { toast('日历引擎未加载，暂无法导出'); return; }
  const list = Array.isArray(state.ui.pendingIcs) ? state.ui.pendingIcs : [];
  if (!list.length) { toast('请先点候选下方的「加日历」选择日期'); return; }
  try {
    const events = list.map((x) => x.event).filter((e) => Array.isArray(e));
    const ics = ICS.buildICS(events, '择日决策候选');
    if (typeof ics !== 'string' || !ics) throw new Error('生成日历内容为空');
    const out = ICS.downloadICS(ics, `择日决策候选_${fmtDate(new Date())}.ics`);
    if (typeof out === 'string') {
      console.info('[择日决策 ICS]\n' + out);
      toast('日历内容已生成（见控制台）；浏览器环境可直接下载 .ics');
    } else {
      toast(`已导出 ${list.length} 项到日历（.ics）`);
    }
    state.ui.pendingIcs = [];
    renderDecisionLandingBar();
  } catch (e) { console.warn('导出日历失败', e); toast('导出日历失败：' + (e.message || String(e))); }
}

/** 对比：维护最多 5 项轻量列表，重复点按取消选择 */
function decisionToggleCompare(pick) {
  if (!Array.isArray(state.ui.decisionComparePick)) state.ui.decisionComparePick = [];
  const list = state.ui.decisionComparePick;
  const idx = list.findIndex((x) => x && x.date === pick.date && x.affairName === pick.affairName && x.source === pick.source);
  if (idx >= 0) {
    list.splice(idx, 1);
    toast('已从对比中移除');
  } else {
    if (list.length >= 5) { toast('最多对比 5 项，请先移除部分或清空对比'); return; }
    list.push({ date: pick.date, affairName: pick.affairName, score: pick.score, verdict: pick.verdict, source: pick.source });
    toast(`已加入对比（${list.length}/5）`);
  }
  renderDecisionLandingBar();
}

/** 对比结果：优先调 Recommend.compareDates 取维度数据；异常/格式不符时退化为简化对比表 */
function decisionRenderCompare() {
  const box = $('#decisionCompareResult');
  const wrap = $('#decisionCompareView');
  if (!box || !wrap) return;
  const list = (state.ui.decisionComparePick || []).slice();
  if (list.length < 2) { toast('请至少选择 2 项再加入对比'); return; }
  state.ui.decisionCompareOpen = true;
  wrap.hidden = false;
  wrap.open = true;

  // 综合最高：以界面已展示的评分比较（高亮），不替师承裁决
  const scored = list.filter((x) => x.score != null && Number.isFinite(Number(x.score)));
  let bestDate = '';
  if (scored.length) {
    const max = Math.max.apply(null, scored.map((x) => Number(x.score)));
    const top = scored.find((x) => Number(x.score) === max);
    bestDate = top ? top.date : '';
  }

  // 尝试引擎逐维对比；失败则简化表（不影响主流程）
  let engRows = [], engNote = '';
  const R = ENGINE && ENGINE.Recommend;
  if (R && typeof R.compareDates === 'function') {
    try {
      const deps = {
        zr: ENGINE.ZR, shensha: ENGINE.Shensha, ruleEngine: ENGINE.RuleEngine, shichen: ENGINE.Shichen,
        yiji: ENGINE.Yiji, fangwei: ENGINE.Fangwei, yuejiang: ENGINE.Yuejiang, qizheng: ENGINE.Qizheng,
        scoreEnhance: ENGINE.ScoreEnhance, fenjin: ENGINE.Fenjin, zaozang: ENGINE.Zaozang,
        bulong: ENGINE.Bulong, master: ENGINE.Master, taiyang: ENGINE.Taiyang, kege: ENGINE.Kege,
        zaoming: ENGINE.Zaoming, applicability: ENGINE.Applicability, duanyu: ENGINE.Duanyu,
      };
      const tables = {
        yiji: DATA.yiji, fangwei: DATA.fangweiTables, fenjin: DATA.fenjinTables,
        taiyang: DATA.taiyangTables, kege: DATA.kegeTables, qizheng: DATA.qizhengTables,
        yuejiang: DATA.yuejiangTables,
      };
      const dates = list.map((x) => x.date);
      const result = R.compareDates(deps, {
        dates, affairName: list[0].affairName || '', tables,
        options: { recWeights: engineRecWeights() },
      });
      if (result && Array.isArray(result.rows) && result.rows.length) {
        engRows = result.rows;
        engNote = String(result.note || '');
      }
    } catch (e) { console.warn('决策对比引擎调用失败，已退化为简化表', e); }
  }

  let html = '<div class="compare-view__head"><h3>决策候选对比</h3>' +
    '<button type="button" id="decisionCompareFold" class="link-btn">收起</button></div>';
  html += '<div class="compare-scroll"><table class="compare-table decision-compare-table"><thead><tr>' +
    '<th>日期</th><th>事项</th><th>评分</th><th>结论</th><th>来源</th>' +
    (engRows.length ? '<th>引擎逐维（节选）</th>' : '') +
    '</tr></thead><tbody>';
  list.forEach((x) => {
    const isBest = bestDate && x.date === bestDate;
    const row = engRows.find((r) => r.date === x.date);
    const dimText = row && Array.isArray(row.dimensions)
      ? row.dimensions.slice(0, 4).map((d) => `${d.label || d.key || ''} ${d.verdict || ''}${d.score != null ? ' ' + d.score : ''}`).join('；')
      : '';
    html += `<tr class="${isBest ? 'is-best' : ''}">` +
      `<td>${esc(shortDate(x.date))}${isBest ? ' ★' : ''}</td>` +
      `<td>${esc(x.affairName || '—')}</td>` +
      `<td>${esc(x.score == null ? '—' : x.score)}</td>` +
      `<td>${esc(x.verdict || '—')}</td>` +
      `<td>${esc(x.source || '—')}</td>` +
      (engRows.length ? `<td>${esc(dimText || '—')}</td>` : '') +
      '</tr>';
  });
  html += '</tbody></table></div>';
  if (bestDate) html += `<div class="compare-summary">综合最高：<strong>${esc(shortDate(bestDate))}</strong>（${esc(bestDate)}）。多维度加权辅助比较，不替师承裁决。</div>`;
  const note = engNote || '按日期列出已选候选的事项、评分、结论与来源；综合最高仅按界面评分高亮。';
  html += `<p class="compare-view__note">${esc(note)}</p>`;
  box.innerHTML = html;
  if (wrap.scrollIntoView) wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

/** 刷新决策落地工具条的计数与按钮状态 */
function renderDecisionLandingBar() {
  const icsCount = $('#decisionIcsCount');
  if (icsCount) icsCount.textContent = `已选 ${(state.ui.pendingIcs || []).length} 项`;
  const cmpCount = $('#decisionCompareCount');
  if (cmpCount) cmpCount.textContent = `对比已选 ${(state.ui.decisionComparePick || []).length} / 5`;
  const cmpBtn = $('#decisionCompareBtn');
  if (cmpBtn) cmpBtn.disabled = (state.ui.decisionComparePick || []).length < 2;
}

/** 渲染择时向导结果：Top3 推荐 + 12 时辰列表（按时辰评分/吉凶排序，每条可展开依据链） */
function runShichen() {
  const box = $('#shichenResult');
  const notice = $('#shichenNotice');
  if (!box) return;
  const dateStr = $('#shichenDate').value || fmtDate(new Date());
  const affairId = $('#shichenAffair').value;
  const S = ENGINE.Shichen;
  const info = getDayInfo(dateStr);
  const ok = Boolean(S && typeof S.dayShichen === 'function' && info);
  if (notice) notice.hidden = ok;
  if (!ok) {
    const why = !ENGINE.ready ? '历法引擎未加载'
      : (!S ? '时辰引擎尚未提供（Shichen.dayShichen）' : '当日历法数据暂不可用');
    box.innerHTML = `<div class="hl-placeholder">${esc(why)}，择时结果暂不可用。请稍后重试；其余页面不受影响。</div>`;
    return;
  }

  let table;
  try {
    table = S.dayShichen(info);
  } catch (e) {
    console.warn('十二时辰计算失败', e);
    box.innerHTML = '<div class="hl-placeholder">十二时辰计算失败：' + esc(e.message || String(e)) + '</div>';
    return;
  }
  if (!Array.isArray(table) || !table.length) {
    box.innerHTML = '<div class="hl-placeholder">引擎未返回时辰数据。</div>';
    return;
  }

  const rank = { '大吉': 0, '吉': 1, '平': 2, '慎用': 3, '凶': 4 };
  const sorted = table.slice().sort((a, b) =>
    (rank[a.verdict] ?? 9) - (rank[b.verdict] ?? 9) || Number(b.score || 0) - Number(a.score || 0));
  const top3 = sorted.filter((s) => /吉|平/.test(s.verdict || '')).slice(0, 3);
  const picks = top3.length ? top3 : sorted.slice(0, 3);
  const affairTxt = affairId ? affairName(affairId) : '通用时辰';

  const hitsOf = (s) => {
    const ev = Array.isArray(s.evidence) ? s.evidence : [];
    if (!ev.length) return '<div class="shichen-hit__empty">无显著吉凶神煞</div>';
    return ev.slice(0, 4).map((e) =>
      `<div class="shichen-hit"><span class="tag ${e.verdict === '吉' ? 'tag--good' : e.verdict === '凶' ? 'tag--bad' : ''}">${esc(e.verdict)}</span> ` +
      `${esc(e.rule || '')}<span class="shichen-hit__label">（${esc(e.source || '')}）</span></div>`).join('');
  };
  const kindOf = (v) => (/大吉|^吉$/.test(v || '') ? 'good' : /凶|慎用/.test(v || '') ? 'bad' : '');

  const top3Html = picks.map((s, i) =>
    `<div class="shichen-top3__item"><span class="shichen-top3__rank">${i + 1}</span>` +
      `<span class="shichen-top3__name">${esc(s.name)} <small class="shichen-cell__hours">${esc(s.hours)}</small></span>` +
      `<span class="shichen-top3__meta">${esc(s.ganzhi ? s.ganzhi.name : '')} · ${esc(s.verdict)} ${esc(s.score)}分</span></div>`).join('');

  const listHtml = sorted.map((s) => {
    const kind = kindOf(s.verdict);
    return `<details class="shichen-cell shichen-cell--${kind || 'flat'}">` +
      `<summary class="shichen-cell__head">` +
        `<span class="shichen-cell__name">${esc(s.name)}</span>` +
        `<span class="shichen-cell__hours">${esc(s.hours)}</span>` +
        `<span class="shichen-cell__gz">${esc(s.ganzhi ? s.ganzhi.name : '')}</span>` +
        `<span class="tag ${kind ? 'tag--' + kind : ''}">${esc(s.verdict)} ${esc(s.score)}</span>` +
      `</summary>` +
      `<div class="shichen-cell__body">${hitsOf(s)}` +
      `<div class="shichen-cell__sum">${esc(s.summary || '')}</div></div>` +
    `</details>`;
  }).join('');

  box.innerHTML =
    `<div class="card shichen-top3">` +
      `<h3 class="shichen-top3__title">推荐时辰 Top3 <small class="card__sub">${esc(affairTxt)} · ${esc(dateStr)}</small></h3>` +
      top3Html +
      `<p class="hl-note">「日为纲、时为目」：先定日之宜忌，时辰为辅助取舍。上表按时辰评分与吉凶排序，供参考；真太阳时与子初/子正换日会影响临界时辰归属。</p>` +
    `</div>` +
    `<div class="card">` +
      `<h2 class="card__title">全部十二时辰 <small class="card__sub">展开每条看依据链</small></h2>` +
      `<div class="shichen-list">${listHtml}</div>` +
    `</div>` +
    `<div id="hourTableWrap"></div>` +
    `<div id="jiuxingWrap"></div>`;
  renderHourTablePrecision($('#hourTableWrap'), info, affairId);
  // 协纪卷九：时神测算（贵登天门 / 四大吉时 / 五不遇 / 路空），文化层
  renderShichenJiuxing($('#jiuxingWrap'), info);
}

/**
 * 协纪第三轮：时辰宜忌精表（六十甲子×十二时辰文化层推演）。
 * 调 HourTable.bestHours(info, 事项, DATA.hourTable)：12 时辰 verdict/score + Top3 + 避忌3，
 * 每条 reasons 可展开（rule/verdict/note/source）。明确「文化层推演，非古籍逐时原文」。
 * 择时向导（step5）与日详情时辰区共用；任一引擎/数据/日期缺失均优雅降级。
 */
function renderHourTablePrecision(box, info, affairId) {
  if (!box) return;
  const H = ENGINE.HourTable;
  const degrade = (msg) => {
    box.innerHTML =
      `<details class="card ht-card">` +
        `<summary class="ht-card__head"><span class="ht-card__title">时辰宜忌精表 <small class="card__sub">文化层推演，非古籍逐时原文</small></span><span class="tag">不可用</span></summary>` +
        `<div class="ht-card__body"><div class="empty-state">${esc(msg)}</div></div>` +
      `</details>`;
    return;
  };
  const boundary = '文化层推演，非古籍逐时原文：《协纪辨方书》卷三十二「日表」原表更精细，各书有异、原文待考，仅供文化研究参考，不构成现实决策依据。';
  if (!H || typeof H.bestHours !== 'function') return degrade('时辰精表引擎未加载；其余功能不受影响。');
  if (!DATA.hourTable) return degrade('时辰精表数据 data/hour-table.json 未加载；其余功能不受影响。');
  if (!info) return degrade('缺少日课信息，暂无法推算时辰精表。');

  const affair = typeof affairId === 'string' && affairId ? affairName(affairId) : (affairId || '');
  let r;
  try {
    r = H.bestHours(info, affair, DATA.hourTable, DATA.riBiao);
    if (!r || !Array.isArray(r.all) || r.all.length !== 12) throw new Error('引擎未返回 12 时辰数据');
  } catch (e) {
    console.warn('时辰宜忌精表计算失败', e);
    return degrade('时辰精表计算失败：' + (e.message || String(e)));
  }

  const kindOf = (v) => /吉|宜/.test(String(v || '')) ? 'good' : /凶|忌|避/.test(String(v || '')) ? 'bad' : '';
  const reasonHtml = (item) => {
    const reasons = Array.isArray(item.reasons) ? item.reasons : [];
    if (!reasons.length) return '<div class="ht-reason__empty">无显著吉凶依据</div>';
    return reasons.map((rs) => {
      const k = kindOf(rs.verdict);
      return `<div class="ht-reason">` +
        `<span class="tag ${k ? 'tag--' + k : ''}">${esc(rs.verdict || '中性')}</span>` +
        `<strong>${esc(rs.rule || '规则')}</strong>` +
        (rs.note ? `<span class="ht-reason__note">：${esc(rs.note)}</span>` : '') +
        (rs.source ? `<span class="ht-reason__source">出处：${esc(rs.source)}</span>` : '') +
      `</div>`;
    }).join('');
  };
  const cellHtml = (item, i) => {
    const k = kindOf(item.verdict);
    return `<details class="ht-cell ht-cell--${k || 'flat'}">` +
      `<summary class="ht-cell__head">` +
        `<span class="ht-cell__zhi">${esc(item.zhi || '?')}时</span>` +
        `<span class="ht-cell__gz">${esc(item.ganZhi || '')}</span>` +
        `<span class="ht-cell__score">${esc(item.score ?? '—')} 分</span>` +
        `<span class="tag ${k ? 'tag--' + k : ''}">${esc(item.verdict || '中性')}</span>` +
      `</summary>` +
      `<div class="ht-cell__body">${reasonHtml(item)}` +
        `<p class="ht-cell__sum">${esc(item.summary || '')}</p>` +
      `</div>` +
    `</details>`;
  };
  const best = Array.isArray(r.best) ? r.best : [];
  const avoid = Array.isArray(r.avoid) ? r.avoid : [];
  const top3Html = best.length ? best.map((it, i) =>
    `<div class="ht-pick ht-pick--best"><span class="ht-pick__rank">${i + 1}</span>` +
      `<span class="ht-pick__name">${esc(it.zhi || '')}时 <small>${esc(it.ganZhi || '')}</small></span>` +
      `<span class="ht-pick__meta"><span class="tag ${kindOf(it.verdict) ? 'tag--' + kindOf(it.verdict) : ''}">${esc(it.verdict || '')}</span> ${esc(it.score ?? '—')} 分</span></div>`
  ).join('') : '<div class="empty-state">暂无。</div>';
  const avoid3Html = avoid.length ? avoid.map((it, i) =>
    `<div class="ht-pick ht-pick--avoid"><span class="ht-pick__rank">${i + 1}</span>` +
      `<span class="ht-pick__name">${esc(it.zhi || '')}时 <small>${esc(it.ganZhi || '')}</small></span>` +
      `<span class="ht-pick__meta"><span class="tag ${kindOf(it.verdict) ? 'tag--' + kindOf(it.verdict) : ''}">${esc(it.verdict || '')}</span> ${esc(it.score ?? '—')} 分</span></div>`
  ).join('') : '<div class="empty-state">暂无。</div>';

  // 一日吉凶时间轴：12 时辰按 verdict 着色、按 score 定高度，一眼看出哪个时段好
  const timelineHtml = r.all.map((it, i) => {
    const k = kindOf(it.verdict);
    const sc = Math.max(0, Math.min(100, Number(it.score) || 0));
    const cls = k === 'good' ? 'good' : k === 'bad' ? 'bad' : 'flat';
    return `<button type="button" class="ht-tl__cell ht-tl__cell--${cls}" data-tl="${i}" ` +
      `title="${esc(it.zhi || '')}时 ${esc(it.ganZhi || '')} · ${esc(it.verdict || '')} · ${sc}分">` +
      `<span class="ht-tl__bar" style="height:${Math.round(20 + sc * 0.8)}%"></span>` +
      `<span class="ht-tl__zhi">${esc((it.zhi || '').charAt(0))}</span></button>`;
  }).join('');

  box.innerHTML =
    `<details class="card ht-card">` +
      `<summary class="ht-card__head"><span class="ht-card__title">时辰宜忌精表 <small class="card__sub">十二时辰评分 · Top3 最佳 · 避忌3 · 依据链可展开</small></span><span class="tag">${esc(affair || '通用')}</span></summary>` +
      `<div class="ht-card__body">` +
        `<p class="ht-boundary">文化层推演，非古籍逐时原文。据日干支、时干支与神煞（贵人/禄/文昌/六合三合/冲害刑/旬空）关系推演，非古籍逐时原文照录。</p>` +
        (() => {
          // 命主流年/大运背景：有命盘与喜用时显示该日所在流年对命主的损益参考
          const c = (state.cache.birthCharts || [])[0] || state.cache.birthChart || null;
          if (!c || !ENGINE.Zaoming || typeof ENGINE.Zaoming.takeYongshen !== 'function') return '';
          try {
            const ys = ENGINE.Zaoming.takeYongshen(c);
            const y = info && info.solar && Number(info.solar.y);
            return renderLiunianHTML(c, ys, Number.isInteger(y) ? y : undefined);
          } catch (e) { return ''; }
        })() +
        `<div class="ht-tl"><div class="ht-tl__label">一日十二时辰吉凶（点柱看依据）</div><div class="ht-tl__row">${timelineHtml}</div>` +
          `<div class="ht-tl__legend"><span class="ht-tl__lg ht-tl__lg--good">吉</span><span class="ht-tl__lg ht-tl__lg--flat">平</span><span class="ht-tl__lg ht-tl__lg--bad">凶</span></div></div>` +
        `<div class="ht-picks-grid">` +
          `<div class="ht-picks-col"><h4 class="ht-picks-title ht-picks-title--best">Top3 最佳</h4>${top3Html}</div>` +
          `<div class="ht-picks-col"><h4 class="ht-picks-title ht-picks-title--avoid">避忌 3 个</h4>${avoid3Html}</div>` +
        `</div>` +
        `<h4 class="ht-all-title">全部十二时辰 <small>展开每条看依据（rule / 吉凶 / 说明 / 出处）</small></h4>` +
        `<div class="ht-grid">${r.all.map(cellHtml).join('')}</div>` +
        `<p class="ht-boundary ht-boundary--foot">${esc(boundary)}</p>` +
      `</div>` +
    `</details>`;

  // 时间轴 → 对应时辰详情：用委托，避免每次重建后重复绑定
  box.onclick = (e) => {
    const cell = e.target.closest && e.target.closest('[data-tl]');
    if (!cell) return;
    const idx = Number(cell.dataset.tl);
    const target = box.querySelectorAll('.ht-cell')[idx];
    if (target) {
      target.open = true;
      try { target.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (err) { /* 老浏览器忽略 */ }
    }
  };
}

/**
 * 协纪卷九·时神测算：贵登天门时 / 四大吉时 / 五不遇时 / 路空。
 * 调 ShichenJiuxing.tianguiDamen(日干, DATA.jiuxingTables) 显示当日「旦 X 时 / 夕 Y 时」白话时间，
 * 调 ShichenJiuxing.evaluateHours(info, DATA.jiuxingTables) 展开 12 时辰 verdict（吉/凶色标），
 * 每条 tags（name/verdict/note/source）可展开。择时向导 step5 与日详情时辰区共用；
 * 引擎/数据/日期缺失均优雅降级，并明确「文化层，各书起例有异，非唯一权威」。
 */
function renderShichenJiuxing(box, info) {
  if (!box) return;
  const J = ENGINE.ShichenJiuxing;
  const boundary = '文化层，各书起例有异，非唯一权威：时神测算据《协纪辨方书》卷九「立成」时神篇，贵登天门时、四大吉时口径尤其不一，本 APP 取一种通例并逐条标注出处与待考，原文待考，不构成现实决策依据。';
  const degrade = (msg) => {
    box.innerHTML =
      `<details class="card jx-card">` +
        `<summary class="jx-card__head"><span class="jx-card__title">卷九时神测算 <small class="card__sub">贵登天门 · 四大吉时 · 五不遇 · 路空 · 文化层</small></span><span class="tag">不可用</span></summary>` +
        `<div class="jx-card__body"><div class="empty-state">${esc(msg)}</div><p class="jx-boundary">${esc(boundary)}</p></div>` +
      `</details>`;
    return;
  };
  if (!J || typeof J.evaluateHours !== 'function' || typeof J.tianguiDamen !== 'function') {
    return degrade('时神测算引擎未加载；其余功能不受影响。');
  }
  if (!DATA.jiuxingTables) return degrade('时神测算数据 data/jiuxing-tables.json 未加载；其余功能不受影响。');
  if (!info) return degrade('缺少日课信息，暂无法推算时神。');

  const day = (info.ganzhi && info.ganzhi.day) || {};
  const ganChar = typeof day.gi === 'number'
    ? '甲乙丙丁戊己庚辛壬癸'.charAt(day.gi)
    : String(day.gan || '').charAt(0);
  const dayName = day.name || (ganChar + String(day.zhi || ''));

  let hours, damen;
  try {
    hours = J.evaluateHours(info, DATA.jiuxingTables);
    if (!Array.isArray(hours) || hours.length !== 12) throw new Error('引擎未返回 12 时辰数据');
    if (ganChar) damen = J.tianguiDamen(ganChar, DATA.jiuxingTables);
  } catch (e) {
    console.warn('卷九时神测算失败', e);
    return degrade('时神测算失败：' + (e.message || String(e)));
  }

  const kindOf = (v) => (/吉|宜/.test(String(v || '')) ? 'good' : /凶|忌|避/.test(String(v || '')) ? 'bad' : '');
  const tagHtml = (tags) => {
    const list = Array.isArray(tags) ? tags : [];
    if (!list.length) return '<div class="jx-tag__empty">无时神吉凶标注</div>';
    return list.map((t) => {
      const k = kindOf(t.verdict);
      return `<div class="jx-tag">` +
        `<span class="tag ${k ? 'tag--' + k : ''}">${esc(t.verdict || '中性')}</span>` +
        `<strong>${esc(t.name || '时神')}</strong>` +
        (t.note ? `<span class="jx-tag__note">：${esc(t.note)}</span>` : '') +
        (t.source ? `<span class="jx-tag__source">出处：${esc(t.source)}</span>` : '') +
      `</div>`;
    }).join('');
  };
  const cellHtml = (it) => {
    const k = kindOf(it.verdict);
    return `<details class="jx-cell jx-cell--${k || 'flat'}">` +
      `<summary class="jx-cell__head">` +
        `<span class="jx-cell__zhi">${esc(it.zhi || '?')}时</span>` +
        `<span class="jx-cell__gz">${esc(it.ganZhi || '')}</span>` +
        `<span class="jx-cell__plain">${esc(plainHour((it.zhi || '') + '时').modern)}</span>` +
        `<span class="tag ${k ? 'tag--' + k : ''}">${esc(it.verdict || '中性')}</span>` +
      `</summary>` +
      `<div class="jx-cell__body">` +
        tagHtml(it.tags) +
        (it.summary ? `<p class="jx-cell__sum">${esc(it.summary)}</p>` : '') +
      `</div>` +
    `</details>`;
  };

  const damenHtml = damen
    ? `<div class="jx-damen">` +
        `<div class="jx-damen__head"><strong>贵登天门时</strong><small>${esc(dayName)}日 · ${esc(damen.source || '')}</small></div>` +
        `<div class="jx-damen__row"><span class="jx-damen__label">旦贵</span>` +
          `<span class="jx-damen__zhi">${esc(damen.dan || '—')}时</span>` +
          `<span class="jx-damen__modern">${esc(damen.modernDan || '—')}</span></div>` +
        `<div class="jx-damen__row"><span class="jx-damen__label">夕贵</span>` +
          `<span class="jx-damen__zhi">${esc(damen.xi || '—')}时</span>` +
          `<span class="jx-damen__modern">${esc(damen.modernXi || '—')}</span></div>` +
        (damen.note ? `<p class="jx-damen__note">${esc(damen.note)}</p>` : '') +
      `</div>`
    : '';

  const goodCount = hours.filter((h) => kindOf(h.verdict) === 'good').length;
  const badCount = hours.filter((h) => kindOf(h.verdict) === 'bad').length;
  box.innerHTML =
    `<details class="card jx-card">` +
      `<summary class="jx-card__head"><span class="jx-card__title">卷九时神测算 <small class="card__sub">贵登天门 · 四大吉时 · 五不遇 · 路空 · 文化层，各书起例有异，非唯一权威</small></span>` +
        `<span class="tag">吉 ${goodCount} · 凶 ${badCount}</span></summary>` +
      `<div class="jx-card__body">` +
        `<p class="jx-boundary">文化层，各书起例有异，非唯一权威。时神测算取一种通例并逐条标注出处，各书起例不一、原文待考，不构成现实决策依据。</p>` +
        damenHtml +
        `<h4 class="jx-all-title">十二时辰时神吉凶 <small>展开每条看时神名 / 吉凶 / 说明 / 出处</small></h4>` +
        `<div class="jx-grid">${hours.map(cellHtml).join('')}</div>` +
        `<p class="jx-boundary jx-boundary--foot">${esc(boundary)}</p>` +
      `</div>` +
    `</details>`;
}

/* ------------------------------------------------------------------ 第七批：三式择时（六壬 / 太乙） */

/** 公共：三式评分要点的渲染（每条带 source），用于六壬与太乙 */
function sanshiPointsHtml(points) {
  const list = Array.isArray(points) ? points : [];
  if (!list.length) return '<p class="hint">引擎未返回评分要点。</p>';
  return `<ul class="sanshi-points">` + list.map((p) => {
    const kind = /大吉|吉|宜/.test(String(p.verdict || '')) ? 'good'
      : /凶|忌|慎用/.test(String(p.verdict || '')) ? 'bad' : '';
    return `<li>` +
      (p.verdict ? `<span class="tag ${kind ? 'tag--' + kind : ''}">${esc(p.verdict)}</span> ` : '') +
      `<strong>${esc(p.rule || p.name || '要点')}</strong>` +
      (p.note || p.detail ? `：${esc(p.note || p.detail)}` : '') +
      (p.source ? `<br><small class="sanshi-point__src">出处：${esc(p.source)}</small>` : '') +
    `</li>`;
  }).join('') + `</ul>`;
}

/** 公共：三式评估结果渲染（score/verdict/summary/points/boundary） */
function renderSanshiEval(box, result, panSummaryHtml) {
  const kind = /大吉|^吉$|偏吉/.test(String(result.verdict || '')) ? 'good'
    : /凶|忌/.test(String(result.verdict || '')) ? 'bad' : '';
  // 首行即明确判词：结论 + 吉凶 + 分数，再列盘面
  const verdictText = String(result.verdict || '中性');
  const verdictLine = `<div class="verdict-line">` +
    `<b class="verdict-line__word">断：${esc(verdictText)}</b>` +
    `<span class="verdict-line__score">${esc(result.score ?? '—')} 分</span>` +
    (result.summary ? `<span class="verdict-line__summary">${esc(result.summary)}</span>` : '') +
  `</div>`;
  box.innerHTML =
    verdictLine +
    (panSummaryHtml || '') +
    `<div class="sanshi-eval__head">` +
      `<span class="tag ${kind ? 'tag--' + kind : ''}">${esc(result.verdict || '中性')}</span>` +
      `<span class="sanshi-eval__score">${esc(result.score ?? '—')} 分</span>` +
    `</div>` +
    (result.summary ? `<p class="sanshi-eval__summary">${esc(result.summary)}</p>` : '') +
    sanshiPointsHtml(result.points) +
    (result.boundary ? `<div class="sanshi-boundary">${esc(result.boundary)}</div>` : '') +
    `<p class="hint">三式按各典籍起例推演，属术数文化层；流派有异，可对照「典籍溯源」核对出处，不作实战依据。</p>`;
}

/** 大六壬课式精断区：据《六壬大全》课经集，文化层展示，不作实战依据 */
const LJD_BOUNDARY = '据《六壬大全》课经集，各流派课式取用有异，原文待考，不作实战依据';

/** 取课式精断引擎：接口不全一律返回 null，由本区走优雅降级 */
function getLijingduan() {
  const J = ENGINE && ENGINE.LiurenJingduan;
  return (J && typeof J.mapKeShi === 'function' && typeof J.jingduan === 'function') ? J : null;
}

/** 惰性注入精断表（fetch 失败或引擎缺失时不阻断渲染，由渲染层显示占位） */
async function ensureLijingduanLoaded() {
  const J = getLijingduan();
  if (!J) return false;
  if (DATA.liurenJingduanTables) {
    try { if (typeof J.loadData === 'function') J.loadData(DATA.liurenJingduanTables); } catch (e) { /* 保留既有表继续用 */ }
    return true;
  }
  if (state.ui.ljdLoading) return false;
  state.ui.ljdLoading = true;
  try {
    const data = await fetchJson('data/liuren-jingduan-tables.json');
    DATA.liurenJingduanTables = data;
    if (typeof J.loadData === 'function') J.loadData(data);
    return true;
  } catch (e) {
    console.warn('课式精断表注入失败（本区显示占位）', e);
    return false;
  } finally {
    state.ui.ljdLoading = false;
  }
}

/** 课式速查：listCourses() 只读展示 30 课清单，便于了解覆盖范围 */
function renderLijingduanCourses() {
  const box = $('#liurenJingduanCourses');
  if (!box) return;
  const J = getLijingduan();
  let list = [];
  if (J && typeof J.listCourses === 'function') {
    try { list = J.listCourses(); } catch (e) { list = []; }
  }
  if (!Array.isArray(list) || !list.length) {
    box.innerHTML = '<p class="hint">精断表尚未加载，课式速查暂不可用；其余功能不受影响。</p>';
    return;
  }
  const cells = list.map((name, i) => `<span class="ljd-course"><b>${esc(i + 1)}</b> ${esc(name)}</span>`).join('');
  box.innerHTML =
    `<p class="hint">覆盖 ${esc(list.length)} 课：九宗课（元首 / 重审 / 知一 / 涉害 / 遥克 / 昴星 / 别责 / 八专 / 伏吟 / 返吟）及吉课、杂课节录。课名按原表顺序，仅供了解覆盖范围。</p>` +
    `<div class="ljd-course-grid">${cells}</div>` +
    `<p class="ljd-disclaimer">${esc(LJD_BOUNDARY)}</p>`;
}

/** 把单条精断字段渲染成「定义列表」片段，空值统一显示破折号 */
function ljdField(label, value, cls) {
  const text = (value == null || value === '') ? '—' : value;
  return `<div class="ljd-field${cls ? ' ' + cls : ''}"><dt>${esc(label)}</dt><dd>${esc(text)}</dd></div>`;
}

/** 渲染课式精断详情（course + confidence + 各字段），用 details 折叠避免过长 */
function renderLijingduanDetail(box, pan) {
  const J = getLijingduan();
  if (!J) {
    box.innerHTML = '<div class="hl-placeholder">大六壬课式精断引擎加载中或缺失，本区暂不可用；四课三传排盘与评分不受影响。</div>';
    return;
  }
  const mapped = J.mapKeShi(pan.keShi && pan.keShi.name, pan);
  const d = J.jingduan(pan);
  const alias = Array.isArray(d.alias) && d.alias.length ? `（别名：${d.alias.map(esc).join('、')}）` : '';
  const conf = mapped && mapped.confidence ? mapped.confidence : '低';
  // 仅按典籍断语字面取中性色提示（青黛=吉象 / 朱砂=凶象），不代表权威判定
  const kind = /吉|亨利|荣|遂|成|通|泰|昌/.test(String(d.verdict || '')) ? 'good'
    : /凶|艰难|稽迟|忧|阻|难|败|祸/.test(String(d.verdict || '')) ? 'bad' : '';
  const head =
    `<summary class="ljd-head">` +
      `<span class="ljd-head__course">标准课名：<strong>${esc(d.course || mapped.course || '未定')}</strong>${alias}</span>` +
      `<span class="tag tag--conf">映射置信：${esc(conf)}</span>` +
    `</summary>`;
  const body =
    `<div class="ljd-body">` +
      `<dl class="ljd-fields">` +
        ljdField('典籍断语（原文要点）', d.verdict, 'ljd-field--verdict' + (kind ? ' ljd-field--' + kind : '')) +
        ljdField('象曰（歌诀）', d.xiang) +
        ljdField('要诀', d.detail) +
        ljdField('应期', d.timing) +
        ljdField('流弊警示', d.caveat, 'ljd-field--caveat') +
        ljdField('出处', d.source) +
        ljdField('边界声明', d.boundary) +
      `</dl>` +
      (d.note ? `<details class="ljd-more"><summary>课式映射与盘面说明</summary><p>${esc(d.note)}</p></details>` : '') +
      (mapped && mapped.note ? `<details class="ljd-more"><summary>映射置信说明</summary><p>${esc(mapped.note)}</p></details>` : '') +
    `</div>`;
  box.innerHTML = `<details class="ljd-detail" open>${head}${body}</details>` +
    `<p class="ljd-disclaimer">${esc(LJD_BOUNDARY)}</p>`;
}

/** 六壬精断区总入口：渲染详情 + 初始化课式速查 */
async function renderLiurenJingduan(pan) {
  const box = $('#liurenJingduan');
  if (!box) return;
  if (!pan) {
    box.innerHTML = '<div class="hl-placeholder">尚未起课，精断暂不可用；请先点「起六壬课并评估」。</div>';
    renderLijingduanCourses();
    return;
  }
  const ok = await ensureLijingduanLoaded();
  if (!ok) {
    box.innerHTML = '<div class="hl-placeholder">精断表加载中或缺失，本区暂不可用；四课三传排盘与评分不受影响。</div>';
    renderLijingduanCourses();
    return;
  }
  try {
    renderLijingduanDetail(box, pan);
  } catch (e) {
    console.warn('课式精断渲染失败（保留排盘结果）', e);
    box.innerHTML = '<div class="hl-placeholder">课式精断生成失败：' + esc(e.message || String(e)) + '</div>';
  }
  renderLijingduanCourses();
}

/** 《毕法赋》一百法速查：纯典籍查阅工具，不参与评分/择日判断 */
const BIFA_BOUNDARY = '来源《毕法赋》。术数文化层，各流派注解有异，不作实战依据';

/** 取毕法赋引擎：接口不全一律返回 null，由本区走优雅降级 */
function getBifa() {
  const J = ENGINE && ENGINE.LiurenJingduan;
  return (J && typeof J.bifaOf === 'function' && typeof J.bifaCategories === 'function') ? J : null;
}

/** 统计条 + 类别下拉初始化（引擎/数据缺失时显示占位，不阻断其它功能） */
function initBifa() {
  const J = getBifa();
  const stats = $('#bifaStats');
  const sel = $('#bifaCategorySel');
  let total = 0;
  let cats = [];
  if (!J) {
    if (stats) stats.textContent = '毕法赋引擎尚未加载，速查暂不可用；其余功能不受影响。';
  } else {
    try {
      const all = J.bifaOf() || {};
      total = Number(all.total) || 0;
      cats = J.bifaCategories() || [];
    } catch (e) { console.warn('毕法赋数据读取失败', e); }
    if (stats) {
      stats.textContent = total
        ? `共${esc(total)}法，${esc(cats.length)}类 · 典籍断法速查，不参与评分与择日判断`
        : '《毕法赋》数据尚未加载，速查暂不可用；其余功能不受影响。';
    }
  }
  if (sel) {
    const opts = ['<option value="">— 全部类别 —</option>'];
    cats.forEach((c) => opts.push(`<option value="${esc(c.category)}">${esc(c.category)}（${esc(c.count)}）</option>`));
    sel.innerHTML = opts.join('');
  }
}

/** 把 bifaOf() 结果渲染成条目列表：第N法 / 歌诀原文 / 类别 / note 简述 */
function renderBifaResult(data) {
  const box = $('#bifaResult');
  if (!box) return;
  if (!data || !Array.isArray(data.laws) || !data.laws.length) {
    box.innerHTML = '<div class="empty-state">' + esc((data && data.note) || '未命中，试按条次（1-100）、关键词或类别查询。') + '</div>';
    return;
  }
  const cards = data.laws.map((l) =>
    `<div class="bifa-item">` +
      `<div class="bifa-item__head"><strong>第${esc(l.n)}法</strong><span class="bifa-cat">${esc(l.category)}</span></div>` +
      `<p class="bifa-item__text">${esc(l.text)}</p>` +
      `<p class="bifa-item__note">${esc(l.note || '—')}</p>` +
    `</div>`).join('');
  box.innerHTML =
    `<p class="hint">命中 ${esc(data.total)} 法 · 来源《毕法赋》</p>` +
    `<div class="bifa-list">${cards}</div>` +
    `<p class="ljd-disclaimer">${esc(BIFA_BOUNDARY)}</p>`;
}

/** 统一调用引擎并渲染：query 为 null 表示显式「显示全部」 */
function runBifaQuery(query) {
  const box = $('#bifaResult');
  if (!box) return;
  const J = getBifa();
  if (!J) {
    box.innerHTML = '<div class="empty-state">毕法赋引擎或数据未加载，速查暂不可用；其余功能不受影响。</div>';
    return;
  }
  let data = null;
  try { data = J.bifaOf(query); }
  catch (e) { console.warn('毕法赋检索失败', e); }
  renderBifaResult(data);
}

/** 查毕法：纯数字按条次查，其余按关键词/类别查；空输入等同列出全部 */
function runBifaSearch() {
  const raw = String(($('#bifaQuery') || {}).value || '').trim();
  runBifaQuery(/^\d+$/.test(raw) ? Number(raw) : raw);
}

function runBifaCategory() {
  const sel = $('#bifaCategorySel');
  runBifaQuery(String(sel && sel.value || ''));
}

function runBifaShowAll() {
  const q = $('#bifaQuery'); if (q) q.value = '';
  const sel = $('#bifaCategorySel'); if (sel) sel.value = '';
  runBifaQuery(null);
}

/** 起六壬课并评估：用择时向导选定日期与事项，调 Liuren.paipan + evaluateLiuren */
function runLiuren() {
  const box = $('#liurenResult');
  const badge = $('#liurenBadge');
  if (!box) return;
  const dateStr = $('#shichenDate') ? $('#shichenDate').value : '';
  const affairId = $('#shichenAffair') ? $('#shichenAffair').value : '';
  const affairTxt = affairId ? affairName(affairId) : '未指定事项';
  const L = ENGINE.Liuren;
  if (!L || typeof L.paipan !== 'function' || typeof L.evaluateLiuren !== 'function') {
    box.innerHTML = '<div class="hl-placeholder">六壬引擎加载中或缺失，排盘暂不可用；其余功能不受影响。</div>';
    if (badge) badge.textContent = '引擎缺失';
    return;
  }
  if (!dateStr) { toast('请先在择时向导选定日期'); return; }
  const d = parseDate(dateStr);
  const info = getDayInfo(dateStr);
  // 月将取当日节气；引擎 adapt() 兼容对象/字符串节气名
  let term = '冬至';
  if (info && info.jieqi) term = typeof info.jieqi === 'string' ? info.jieqi : (info.jieqi.name || '冬至');
  let pan, result;
  try {
    pan = L.paipan({ year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), hour: 12, termName: term });
    result = L.evaluateLiuren(pan, affairTxt);
  } catch (e) {
    console.warn('六壬排盘失败', e);
    box.innerHTML = '<div class="hl-placeholder">六壬排盘失败：' + esc(e.message || String(e)) + '</div>';
    if (badge) badge.textContent = '排盘失败';
    return;
  }
  const sc = pan.sanChuan || {};
  const yj = pan.yuejiang || {};
  const panSummary =
    `<div class="sanshi-pan">` +
      `<div class="sanshi-pan__line"><strong>日干支</strong>：${esc(pan.dayGanZhi || '—')}　<strong>时干支</strong>：${esc(pan.hourGanZhi || '—')}　<strong>月将</strong>：${esc(yj.jiang || '—')}（${esc(yj.zhi || '—')}）</div>` +
      `<div class="sanshi-pan__line"><strong>课式</strong>：${esc(pan.keShi && pan.keShi.name || '—')}　<strong>三传</strong>：初「${esc(sc['初'] || '—')}」(${esc(sc.qin && sc.qin['初'] || '—')})、中「${esc(sc['中'] || '—')}」(${esc(sc.qin && sc.qin['中'] || '—')})、末「${esc(sc['末'] || '—')}」(${esc(sc.qin && sc.qin['末'] || '—')})</div>` +
      (pan.keShi && pan.keShi.note ? `<div class="sanshi-pan__line sanshi-pan__note">取用：${esc(pan.keShi.basis || pan.keShi.note)}</div>` : '') +
    `</div>`;
  renderSanshiEval(box, result, panSummary);
  // 课式精断区：在四课三传下方展示《六壬大全》课经集精断（独立引擎，缺失时优雅降级）
  renderLiurenJingduan(pan);
  // 本课事态推演：大六壬课盘 + scenario-forecast 文化层结构化解读（引擎缺失时占位不崩）
  renderLiurenScenario(pan, result, info, affairTxt);
  if (badge) badge.textContent = `${result.verdict || '—'} ${result.score ?? '—'}分`;
}

/** 起太乙局并评估：用择时向导选定日期，调 Taiyi.paipan + evaluateTaiyi */
function runTaiyi() {
  const box = $('#taiyiResult');
  const badge = $('#taiyiBadge');
  if (!box) return;
  const dateStr = $('#shichenDate') ? $('#shichenDate').value : '';
  const affairId = $('#shichenAffair') ? $('#shichenAffair').value : '';
  const affairTxt = affairId ? affairName(affairId) : '所问之事';
  const T = ENGINE.Taiyi;
  if (!T || typeof T.paipan !== 'function' || typeof T.evaluateTaiyi !== 'function') {
    box.innerHTML = '<div class="hl-placeholder">太乙引擎加载中或缺失，排盘暂不可用；其余功能不受影响。</div>';
    if (badge) badge.textContent = '引擎缺失';
    return;
  }
  if (!dateStr) { toast('请先在择时向导选定日期'); return; }
  const d = parseDate(dateStr);
  let pan, result;
  try {
    pan = T.paipan({ year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), hour: 12 });
    result = T.evaluateTaiyi(pan, affairTxt);
  } catch (e) {
    console.warn('太乙排盘失败', e);
    box.innerHTML = '<div class="hl-placeholder">太乙排盘失败：' + esc(e.message || String(e)) + '</div>';
    if (badge) badge.textContent = '排盘失败';
    return;
  }
  let taiyiPlainHtml = '';
  try {
    const PR = ENGINE.PlainReading;
    if (PR && typeof PR.taiyiReading === 'function') {
      const rd = PR.taiyiReading(pan);
      if (rd && rd.known) {
        taiyiPlainHtml = `<div class="plain-reading">${verdictBadgeHtml(rd)}<div class="plain-reading__headline">${esc(rd.headline)}</div>` +
          `<p class="plain-reading__plain">${esc(rd.plain)}</p>` +
          (rd.actions && rd.actions.length ? `<ul class="plain-reading__actions">${rd.actions.map(a=>`<li>${esc(a)}</li>`).join('')}</ul>` : '') + `</div>`;
      }
    }
  } catch (e) { /* 白话解读失败不影响主盘 */ }
  const panSummary =
    taiyiPlainHtml +
    deepReadingHtml('taiyi', pan) +
    `<div class="sanshi-pan">` +
      `<div class="sanshi-pan__line"><strong>${esc(pan.yuan || '—')}</strong>第${esc(pan.ju ?? '—')}局　<strong>太乙临</strong>第${esc(pan.taiyiGong ?? '—')}宫　<strong>天目</strong>第${esc(pan.tianmuGong ?? '—')}宫　<strong>地目</strong>第${esc(pan.dimuGong ?? '—')}宫</div>` +
      `<div class="sanshi-pan__line"><strong>主算</strong>${esc((pan.zhuSuan && pan.zhuSuan.value) ?? '—')}(${esc((pan.zhuSuan && pan.zhuSuan.verdict) || '—')})　<strong>客算</strong>${esc((pan.keSuan && pan.keSuan.value) ?? '—')}(${esc((pan.keSuan && pan.keSuan.verdict) || '—')})</div>` +
      (pan.classic && pan.classic.row
        ? `<div class="sanshi-pan__line sanshi-pan__classic"><strong>典籍起局</strong>（金镜式经）${esc(pan.classic.dun)}${esc(pan.classic.ju)}局　太乙${esc(pan.classic.row.taibiGong)}宫　天目${esc(pan.classic.row.tianMu)}　主算${esc(pan.classic.row.zhuSuan)}　客算${esc(pan.classic.row.keSuan)}` +
          (pan.classic.he ? `　${esc(pan.classic.he.he === '和' ? '阴阳和' : '阴阳不和')}·利${esc(pan.classic.he.benefit === '未分' ? '未分' : pan.classic.he.benefit)}` : '') +
          (pan.classic.geju && pan.classic.geju.known && pan.classic.geju.patterns.length ? `　${esc(pan.classic.geju.patterns.map(p=>p.name).join('·'))}` : '') +
          (pan.classic.suan ? `　${esc(pan.classic.suan.duoShao.win)}·${esc(pan.classic.suan.changDuan.win === '未分' ? '长短相当' : pan.classic.suan.changDuan.win + '利')}` : '') + `</div>`
        : '') +
      (pan.note ? `<details class="sanshi-pan__more"><summary>积算与九宫说明</summary><p class="sanshi-pan__note">${esc(pan.note)}</p></details>` : '') +
    `</div>`;
  renderSanshiEval(box, result, panSummary);
  if (badge) badge.textContent = `${result.verdict || '—'} ${result.score ?? '—'}分`;
}

/* ------------------------------------------------------------------ 多方案对比 */

function setComparePick(dateStr, checked) {
  const arr = state.ui.comparePick.filter((d) => d !== dateStr);
  if (checked) {
    if (arr.length >= 3) { toast('最多对比 3 个日期'); renderResults(); return; }
    arr.push(dateStr);
  }
  state.ui.comparePick = arr;
  renderResults();
}

/** 调用 Recommend.compareDates 渲染对照表（行=维度，列=日期） */
function runCompare() {
  const view = $('#compareView');
  if (!view) return;
  const dates = state.ui.comparePick.slice();
  const R = ENGINE.Recommend;
  if (dates.length < 2) { toast('请至少勾选 2 个日期'); return; }
  if (!R || typeof R.compareDates !== 'function') {
    view.hidden = false;
    view.innerHTML = '<div class="hl-placeholder">智能推荐引擎尚未提供 compareDates 接口，对比暂不可用；其余功能不受影响。</div>';
    return;
  }
  const affairTxt = affairName(state.affairId);
  let result;
  try {
    const deps = {
      zr: ENGINE.ZR, shensha: ENGINE.Shensha, ruleEngine: ENGINE.RuleEngine, shichen: ENGINE.Shichen,
      yiji: ENGINE.Yiji, fangwei: ENGINE.Fangwei, yuejiang: ENGINE.Yuejiang, qizheng: ENGINE.Qizheng,
      scoreEnhance: ENGINE.ScoreEnhance, fenjin: ENGINE.Fenjin, zaozang: ENGINE.Zaozang,
      bulong: ENGINE.Bulong, master: ENGINE.Master, taiyang: ENGINE.Taiyang, kege: ENGINE.Kege,
      zaoming: ENGINE.Zaoming, applicability: ENGINE.Applicability, duanyu: ENGINE.Duanyu,
    };
    const tables = {
      yiji: DATA.yiji, fangwei: DATA.fangweiTables, fenjin: DATA.fenjinTables,
      taiyang: DATA.taiyangTables, kege: DATA.kegeTables, qizheng: DATA.qizhengTables,
      yuejiang: DATA.yuejiangTables,
    };
    result = R.compareDates(deps, {
      dates, affairName: affairTxt, tables,
      options: { recWeights: engineRecWeights() },
      // 结论一致性：day 级评分/等级/最优一律沿用候选卡片的 date-screener 结果，
      // 只把 Recommend 的维度分解当调权参考，避免同一天两处结论冲突。
      baseScores: Object.fromEntries((state.cache.results || []).map((x) => [x.date, { score: x.score, grade: x.grade, verdict: x.grade, veto: /忌|凶/.test(String(x.grade || '')) }]))
    });
  } catch (e) {
    console.warn('多方案对比失败', e);
    view.hidden = false;
    view.innerHTML = '<div class="hl-placeholder">对比计算失败：' + esc(e.message || String(e)) + '</div>';
    return;
  }
  const rows = Array.isArray(result && result.rows) ? result.rows : [];
  if (!rows.length) {
    view.hidden = false;
    view.innerHTML = '<div class="hl-placeholder">引擎未返回可对比的维度数据。</div>';
    return;
  }
  const bestRaw = result.best || null;
  // 引擎 best 可能是日期字符串，也可能是 {date,score,...} 行对象
  const best = bestRaw && typeof bestRaw === 'object' ? (bestRaw.date || '') : (bestRaw || '');
  const dims = Array.isArray(rows[0].dimensions) ? rows[0].dimensions : [];
  const verdictCls = (v) => (/大吉|吉|宜/.test(v || '') ? 'tag--good' : /凶|忌|慎用/.test(v || '') ? 'tag--bad' : '');

  // 表头：维度 | 各日期（日期带结论与总分；最优列高亮）
  let html = `<div class="compare-view__head"><h3>多方案对比</h3>` +
    `<button type="button" id="compareClose" class="link-btn">收起</button></div>`;
  html += `<div class="compare-scroll"><table class="compare-table"><thead><tr><th>维度</th>` +
    rows.map((r) => `<th class="${r.date === best ? 'is-best' : ''}">${esc(shortDate(r.date))}${r.date === best ? ' ★' : ''}` +
      `<span class="compare-cell__score">${esc(r.verdict || '')} ${esc(r.score ?? '')}分</span></th>`).join('') +
    `</tr></thead><tbody>`;
  dims.forEach((dim, i) => {
    html += `<tr><td class="dim-label">${esc(dim.label || dim.key || '')}</td>`;
    rows.forEach((r) => {
      const cell = (r.dimensions || []).find((x) => x.key === dim.key) || (r.dimensions || [])[i] || {};
      const isBest = r.date === best;
      html += `<td class="${isBest ? 'is-best' : ''}">` +
        `<span class="compare-cell__verdict tag ${verdictCls(cell.verdict)}">${esc(cell.verdict || '—')}</span>` +
        `<span class="compare-cell__score">${esc(cell.score ?? '')} 分` +
        (cell.weighted != null ? ` · 调权 ${esc(cell.weighted)}` : '') + `</span></td>`;
    });
    html += `</tr>`;
  });
  // 追加展示行：协纪月神日神（吉凶分层，只展示不计分）与候选卡白话断语
  const cmpInfoOf = (date) => (state.cache.results || []).find((x) => x.date === date) || null;
  html += `<tr><td class="dim-label">协纪月神日神<small>（官修义例，不计分）</small></td>`;
  rows.forEach((r) => {
    const info = cmpInfoOf(r.date);
    const mr = monthShaResult(info && info.info);
    const good = mr && mr.known ? mr.hits.filter(x=>x.auspicious==='吉').map(x=>x.name) : [];
    const bad = mr && mr.known ? mr.hits.filter(x=>x.auspicious==='凶').map(x=>x.name) : [];
    const bits = [];
    if (good.length) bits.push(`<span class="tag tag--good">吉</span> ${esc(good.slice(0,4).join('、'))}`);
    if (bad.length) bits.push(`<span class="tag tag--bad">凶</span> ${esc(bad.slice(0,4).join('、'))}`);
    html += `<td class="${r.date === best ? 'is-best' : ''}">${bits.join('<br>') || '—'}</td>`;
  });
  html += `</tr>`;
  html += `<tr><td class="dim-label">白话断语</td>`;
  rows.forEach((r) => {
    const item = cmpInfoOf(r.date);
    let line = '—';
    try { if (item && ENGINE.PlainReading && ENGINE.PlainReading.resultCardReading) line = ENGINE.PlainReading.resultCardReading(item).headline || '—'; } catch (e) { /* 保持占位 */ }
    html += `<td class="${r.date === best ? 'is-best' : ''}">${esc(line)}</td>`;
  });
  html += `</tr>`;
  html += `</tbody></table></div>`;
  if (result.note) html += `<p class="compare-view__note">${esc(result.note)}</p>`;
  html += `<p class="compare-view__note">口径已统一：表头的评分/等级/★最优与候选卡片一致（规则包综合分）；下方维度分解含您的权重，标为「调权分」，仅作微调参考，不改变结论。同一对象结论一致，流派/权重差异只体现为近似判词。</p>`;
  if (best) html += `<div class="compare-summary">综合最优：<strong>${esc(shortDate(best))}</strong>（${esc(best)}）。多维度加权辅助比较，不替师承裁决。</div>`;

  view.hidden = false;
  view.innerHTML = html;
  view.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

/* ------------------------------------------------------------------ 择日向导 */

function setStep(step) {
  const prev = state.ui.wizardStep;
  state.ui.wizardStep = step;
  $$('#wizardSteps .step').forEach((b) => {
    const n = Number(b.dataset.step);
    b.classList.toggle('is-active', n === step);
    b.classList.toggle('is-done', n < step);
  });
  $$('.wiz-panel').forEach((p) => p.classList.toggle('is-active', Number(p.dataset.panel) === step));
  // 从择时二级步骤返回常规步骤时，恢复已有候选结果区
  const results = $('#wizardResults');
  if (results && prev === 5 && step !== 5 && (state.cache.results || []).length) results.hidden = false;
}

function renderCategoryChips() {
  const cats = ['全部'];
  DATA.affairs.forEach((a) => { if (a.category && !cats.includes(a.category)) cats.push(a.category); });
  $('#affairCategoryChips').innerHTML = cats.map((c) =>
    `<button type="button" class="chip ${c === state.ui.affairCategory ? 'is-active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`
  ).join('');
}

function renderAffairList() {
  const kw = state.ui.affairKeyword.trim();
  const list = DATA.affairs.filter((a) => {
    const okCat = state.ui.affairCategory === '全部' || a.category === state.ui.affairCategory;
    const okKw = !kw || `${a.name}${a.id}${a.desc || ''}`.toLowerCase().includes(kw.toLowerCase());
    return okCat && okKw;
  });
  if (!list.length) {
    $('#affairList').innerHTML = `<div class="empty-state">${DATA.affairs.length ? '没有匹配的事项，换个关键词试试。' : '事项数据未加载，请检查 data/affairs.json。'}</div>`;
    return;
  }
  let html = '';
  let lastCat = '';
  list.forEach((a) => {
    if (a.category && a.category !== lastCat) {
      html += `<p class="group-label">${esc(a.category)}</p>`;
      lastCat = a.category;
    }
    const sel = a.id === state.affairId;
    html +=
      `<button type="button" class="select-item ${sel ? 'is-selected' : ''}" data-affair="${esc(a.id)}">` +
        `<span class="select-item__check">${sel ? '✓' : ''}</span>` +
        `<span class="select-item__body"><span class="select-item__name">${esc(a.name)}</span>` +
        `<span class="select-item__desc">${esc(a.desc || '')}</span></span>` +
      `</button>`;
  });
  $('#affairList').innerHTML = html;
  $('#affairHint').textContent = state.affairId
    ? `已选：${affairName(state.affairId)}，可继续下一步。` : '请先选择要择的事项。';
}

function renderPackList() {
  if (!DATA.packs.length) {
    $('#packList').innerHTML = '<div class="empty-state">流派数据未加载。</div>';
    return;
  }
  $('#packList').innerHTML = DATA.packs.map((p) => {
    const sel = state.packIds.includes(p.id);
    return `<button type="button" class="select-item ${sel ? 'is-selected' : ''}" data-pack="${esc(p.id)}">` +
      `<span class="select-item__check">${sel ? '✓' : ''}</span>` +
      `<span class="select-item__body"><span class="select-item__name">${esc(p.name)}</span>` +
      `<span class="select-item__desc">${esc(p.note || p.source || '')}</span></span>` +
      `<span class="select-item__meta">${p.rules.length} 条规则</span>` +
      `</button>`;
  }).join('');
}

function renderProfileSelects() {
  const mingOpts = ['甲子', '乙丑', '丙寅', '丁卯', '戊辰', '己巳', '庚午', '辛未', '壬申', '癸酉',
    '甲戌', '乙亥', '丙子', '丁丑', '戊寅', '己卯', '庚辰', '辛巳', '壬午', '癸未',
    '甲申', '乙酉', '丙戌', '丁亥', '戊子', '己丑', '庚寅', '辛卯', '壬辰', '癸巳',
    '甲午', '乙未', '丙申', '丁酉', '戊戌', '己亥', '庚子', '辛丑', '壬寅', '癸卯',
    '甲辰', '乙巳', '丙午', '丁未', '戊申', '己酉', '庚戌', '辛亥', '壬子', '癸丑',
    '甲寅', '乙卯', '丙辰', '丁巳', '戊午', '己未', '庚申', '辛酉', '壬戌', '癸亥'];
  const shanOpts = ['子山午向', '癸山丁向', '丑山未向', '艮山坤向', '寅山申向', '甲山庚向', '卯山酉向',
    '乙山辛向', '辰山戌向', '巽山乾向', '巳山亥向', '丙山壬向', '午山子向', '丁山癸向',
    '未山丑向', '坤山艮向', '申山寅向', '庚山甲向', '酉山卯向', '辛山乙向',
    '戌山辰向', '乾山巽向', '亥山巳向', '壬山丙向'];
  const curMing = $('#wizMing').value || state.profile.ming;
  const curShan = $('#wizZuoshan').value || state.profile.zuoshan;
  $('#wizMing').innerHTML = '<option value="">与主命档案一致 / 不指定</option>' +
    mingOpts.map((m) => `<option value="${m}" ${m === curMing ? 'selected' : ''}>${m}</option>`).join('');
  $('#wizZuoshan').innerHTML = '<option value="">不指定</option>' +
    shanOpts.map((s) => `<option value="${s}" ${s === curShan ? 'selected' : ''}>${s}</option>`).join('');
  if (!$('#wizLongitude').value) $('#wizLongitude').value = state.profile.longitude || '';
  if (!$('#wizLatitude').value) $('#wizLatitude').value = state.profile.latitude || '';
}

function updateWizSummary() {
  const packs = state.packIds.map(packName).join('、') || '未选流派';
  $('#wizSummary').textContent = `事项：${affairName(state.affairId)}　｜　流派：${packs}`;
}

/** 从向导步骤④读取命主出生信息，生成完整八字命盘（造命用）。prefix='wiz2' 读取第二命主字段 */
/** 命主大运流年参考（文化层）：复用 paipan 的大运 + zaoming 喜用，按当前年流年干支提示损益 */
function renderLiunianHTML(chart, ys, targetYearArg) {
  const E = ENGINE && ENGINE.DaYunLiunian;
  if (!E || typeof E.liunianOf !== 'function' || !chart) return '';
  try {
    const birthYear = (chart.lunar && Number(chart.lunar.year)) || (chart.ganzhi && chart.ganzhi.year && Number(chart.ganzhi.year.year)) || null;
    const targetYear = Number.isInteger(targetYearArg) ? targetYearArg : new Date().getFullYear();
    // 流年干支按立春换年：取该年3月1日交 ZR.ganzhiYearIndex
    const gzOf = (y) => {
      try {
        const idx = ENGINE.ZR && ENGINE.ZR.ganzhiYearIndex
          ? ENGINE.ZR.ganzhiYearIndex(y, 3, 1) : null;
        if (idx && Number.isInteger(idx.gi) && Number.isInteger(idx.zi)) {
          return '甲乙丙丁戊己庚辛壬癸'[idx.gi] + '子丑寅卯辰巳午未申酉戌亥'[idx.zi];
        }
        return idx && idx.name ? idx.name : null;
      } catch (e) { return null; }
    };
    const r = E.liunianOf({
      birthYear, targetYear, daYun: chart.daYun,
      yongshen: ys && ys.yongshen, jishen: ys && ys.jishen,
      ganzhiYear: gzOf || undefined
    });
    if (!r.known) return '';
    const tag = (v) => v === '有助' ? 'tag--good' : v === '耗损' ? 'tag--bad' : '';
    return `<div class="ly-liunian"><h4>${targetYear}年流年参考 · 命主背景 <small>民俗文化层</small></h4>` +
      `<p>${esc(r.ganzhi)}年：天干${esc(r.ganElement)}<span class="tag ${tag(r.ganVerdict)}">${esc(r.ganVerdict)}</span>` +
      `　地支${esc(r.zhiElement)}<span class="tag ${tag(r.zhiVerdict)}">${esc(r.zhiVerdict)}</span>` +
      (r.daYun ? `　当前大运${esc(r.daYun.ganzhi)}<span class="tag ${tag(r.daYun.verdict)}">${esc(r.daYun.verdict)}</span>` : '') +
      `</p><p class="ly-liunian__note">${esc(r.note)}</p>` +
      `<small class="ly-liunian__src">${esc(E.boundaryNote())}</small></div>`;
  } catch (e) { return ''; }
}

/** 从向导步骤④读取命主出生信息，生成完整八字命盘（造命用）。prefix='wiz2' 读取第二命主字段 */
function buildWizardBirthChart(prefix = 'wiz') {
  const id = (n) => $(`#${prefix}${n}`);
  const date = (id('BirthDate') && id('BirthDate').value || '').trim();
  if (!date || !ENGINE.Hunyin || typeof ENGINE.Hunyin.paipan !== 'function') return null;
  const hourSel = id('BirthHour') && id('BirthHour').value;
  const d = parseDate(date);
  const nameEl = id('BirthName'), genderEl = id('Gender'), lonEl = id('Longitude');
  const profile = {
    name: (nameEl && nameEl.value || (prefix === 'wiz2' ? '第二命主' : '命主')).trim(),
    gender: (genderEl && genderEl.value) || (prefix === 'wiz2' ? '女' : '男'),
    year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(),
    longitude: (lonEl && lonEl.value) || undefined,
    trueSolarTime: !!(state.settings.trueSolarTime),
    ziShiMode: state.settings.ziShiMode
  };
  if (hourSel !== '' && hourSel != null) {
    // 时辰序号 → 代表小时（子=0点、丑=2点…），供 paipan 五鼠遁定时干
    profile.hour = (Number(hourSel) * 2) % 24;
  }
  try { return ENGINE.Hunyin.paipan(profile); } catch (e) { console.warn('八字排盘失败', e); return null; }
}

/** 调候与通关（进阶）：把 Tiaohou.refineYongshen 的修正渲染成 HTML；引擎缺失优雅降级 */
function renderTiaohouHTML(chart, baseYongshen, compact = false) {
  const T = ENGINE.Tiaohou;
  if (!chart || !T || typeof T.refineYongshen !== 'function') return '';
  let r;
  try { r = T.refineYongshen(chart, baseYongshen); } catch (e) { console.warn('调候通关评估失败', e); return ''; }
  if (!r) return '';
  const base = Array.isArray(baseYongshen) ? baseYongshen : ((baseYongshen && baseYongshen.yongshen) || []);
  const yong = Array.isArray(r.yongshen) ? r.yongshen : [];
  const ji = Array.isArray(r.jishen) ? r.jishen : [];
  const adj = Array.isArray(r.adjustments) ? r.adjustments : [];
  const fmt = (v) => Array.isArray(v) ? v.join('、') : String(v || '');
  const changes = [];
  if (yong.length) changes.push(`修正喜用：${fmt(yong)}`);
  if (ji.length) changes.push(`修正忌神：${fmt(ji)}`);
  if (r.climate) changes.push(`调候：${fmt(r.climate)}`);
  if (r.tongguan) changes.push(`通关：${fmt(r.tongguan)}`);
  if (r.note) changes.push(String(r.note));
  const adjHTML = adj.length
    ? `<ul class="tiaohou__adjust">${adj.map((a) => {
        const obj = a && typeof a === 'object' ? a : { note: a };
        return `<li>${esc(obj.rule || obj.type || '')}${obj.rule || obj.type ? '：' : ''}${esc(obj.note || obj.detail || obj.reason || '')}` +
          (obj.source ? `<small>出处：${esc(obj.source)}</small>` : '') + `</li>`;
      }).join('')}</ul>` : '';
  return `<div class="tiaohou${compact ? ' tiaohou--compact' : ''}">` +
    `<div class="tiaohou__head">调候与通关（进阶）<small>流派有异，仅供参考</small></div>` +
    (base.length ? `<div class="tiaohou__base">基础喜用：${esc(fmt(base))}</div>` : '') +
    (changes.length ? `<div class="tiaohou__main">${changes.map((s) => `<div>${esc(s)}</div>`).join('')}</div>` : '') +
    adjHTML +
    `<p class="tiaohou__note">调候、通关各派取法互有出入，按子平通例与《穷通宝鉴》取用，不替代命理师判断。</p>` +
  `</div>`;
}

function runWizard() {
  const from = $('#dateFrom').value;
  const to = $('#dateTo').value;
  if (!state.affairId) { toast('请先在步骤①选择事项'); setStep(1); return; }
  if (!from || !to) { toast('请选择起止日期'); setStep(2); return; }
  const start = parseDate(from), end = parseDate(to);
  if (start > end) { toast('开始日期不能晚于结束日期'); setStep(2); return; }
  const span = Math.round((end - start) / 86400000) + 1;
  if (span > 120) { toast('一次最多计算 120 天，请缩小范围'); setStep(2); return; }
  if (!state.packIds.length) { toast('请至少选择一个流派包'); setStep(3); return; }
  if (!ENGINE.ready) {
    toast('引擎尚未就绪，暂无法推算候选吉日');
    $('#wizardResults').hidden = false;
    const rn = $('#resultsNote'); if (rn) rn.textContent = '历法引擎加载中或缺失。请稍后点「引擎缺失」横幅上的重试，或由维护者提供 src/index.js。';
    $('#resultList').innerHTML = '<div class="empty-state">引擎缺失，候选结果不可用。</div>';
    return;
  }

  // 向导内临时覆盖档案（不写回持久化）
  const prev = { ...state.profile };
  state.profile = {
    ...prev,
    ming: $('#wizMing').value || prev.ming,
    zuoshan: $('#wizZuoshan').value || prev.zuoshan,
    longitude: $('#wizLongitude').value || prev.longitude,
    latitude: $('#wizLatitude').value || prev.latitude,
  };

  const birthChart = buildWizardBirthChart();
  const birthChart2 = buildWizardBirthChart('wiz2');
  // 第十批：合择命盘数组（第一命主必有，第二命主选填）；无命主时为空数组
  const birthCharts = [birthChart, birthChart2].filter(Boolean);
  const packs = state.packIds.map((id) => DATA.packs.find((p) => p.id === id)).filter(Boolean);
  const results = [];
  for (let i = 0; i < span; i += 1) {
    const dateStr = fmtDate(addDays(start, i));
    const info = getDayInfo(dateStr);
    if (!info) continue;
    const ss = getShensha(info);
    const packResults = packs.map((p) => ({ packId: p.id, packName: p.name, ...evaluatePack(p, info, ss) }));
    let { grade, score } = overallGrade(packResults);
    const goodCount = packResults.filter((r) => verdictKind(r.verdict) === 'good').length;
    if (!goodCount) continue; // 只保留至少一流派判宜/吉的候选
    // 造命：有命主八字时，日课补益命局喜用则加分、助忌则扣分（择日即造命）
    let zaoming = null;
    if (birthChart && ENGINE.Zaoming && typeof ENGINE.Zaoming.evaluateZaoming === 'function') {
      try {
        zaoming = ENGINE.Zaoming.evaluateZaoming(birthChart, info.ganzhi, { trueSolarTime: state.settings.trueSolarTime });
        score = Math.max(0, Math.min(100, score + (zaoming.verdict === '吉' ? 8 : zaoming.verdict === '凶' ? -12 : 0)));
        if (zaoming.verdict === '凶' && GRADE_RANK[grade] < GRADE_RANK['慎用']) grade = '慎用';
      } catch (e) { /* 造命评估失败不影响候选 */ }
    }
    // 第十批：多命合择（两命兼顾、冲突降等）；单命主时引擎仍可返回合择结论
    let multi = null;
    const MC = ENGINE.MultiChart;
    if (birthCharts.length && MC && typeof MC.evaluateMulti === 'function') {
      try {
        multi = MC.evaluateMulti(birthCharts, info.ganzhi, engineOptions());
        if (multi) {
          const mScore = Number(multi.score);
          if (Number.isFinite(mScore)) score = Math.max(0, Math.min(100, Math.round((score + mScore) / 2)));
          const conflicts = Array.isArray(multi.conflicts) ? multi.conflicts : [];
          if (conflicts.length || verdictKind(multi.verdict) === 'bad') {
            if (GRADE_RANK[grade] < GRADE_RANK['慎用']) grade = '慎用';
            score = Math.max(0, score - conflicts.length * 4);
          } else if (verdictKind(multi.verdict) === 'good' && GRADE_RANK[grade] > GRADE_RANK['吉']) {
            grade = '吉';
          }
        }
      } catch (e) { console.warn('多命合择评估失败', e); }
    }
    const keyShensha = ss.filter((s) => /吉|凶/.test(String(s.auspicious || '')))
      .sort((a, b) => (Number(b.weight || 0) - Number(a.weight || 0)))
      .slice(0, 4).map((s) => s.name).filter(Boolean);
    results.push({ date: dateStr, info, ss, packResults, grade, score, keyShensha, zaoming, multi });
  }

  state.profile = prev; // 恢复
  state.cache.results = results;
  state.cache.birthChart = birthChart; // 兼容旧调用：第一命主
  state.cache.birthCharts = birthCharts; // 第十批：合择命盘数组（第一命主 + 选填第二命主）
  state.cache.birthProfile = birthChart ? { date, hour: $('#wizBirthHour') && $('#wizBirthHour').value, name: $('#wizBirthName') && $('#wizBirthName').value } : null;
  state.cache.lastQuery = { affairId: state.affairId, from, to, packIds: [...state.packIds], at: Date.now() };

  state.history.unshift({ affairId: state.affairId, from, to, packIds: [...state.packIds], at: Date.now() });
  state.history = state.history.slice(0, 20);
  persist();

  $('#wizardResults').hidden = false;
  const resultsNote = $('#resultsNote');
  if (resultsNote) resultsNote.textContent = `在 ${span} 天中筛出 ${results.length} 个候选（至少一个流派判宜/吉）。结论为规则推演，请结合实际情况判断。`;
  renderResults();
  $('#wizardResults').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** 从 dayInfo 统一构造协纪月神日神入参并计算（候选卡/日详情共用，只展示不计分） */
function monthShaResult(info) {
  const SM = ENGINE.ShenshaMonth;
  if (!SM || typeof SM.monthShenshaOf !== 'function' || !info || !info.ganzhi) return null;
  try {
    const g = info.ganzhi;
    const dayName = String((g.day && g.day.name) || '');
    const mz = String((g.month && g.month.name) || '')[1] || '';
    const zhiArr = '子丑寅卯辰巳午未申酉戌亥';
    const dayZ = dayName[1] || '';
    const ld = Number(info.lunar && info.lunar.day) || 0;
    const shuo = (dayZ && ld > 0) ? zhiArr[((zhiArr.indexOf(dayZ) - (ld - 1)) % 12 + 12) % 12] : '';
    return SM.monthShenshaOf(dayName, mz, {
      yearGan: String((g.year && g.year.name) || '')[0] || '', monthShuo:shuo, dayOfMonth:ld
    });
  } catch (e) { return null; }
}
/** 候选日卡片协纪月神日神简要提示（只展示，不参与评分） */
function monthShaBrief(info) {
  const mr = monthShaResult(info);
  if (!mr || !mr.known || !mr.hits.length) return '';
  const good = mr.hits.filter(x=>x.auspicious==='吉').map(x=>x.name);
  const bad = mr.hits.filter(x=>x.auspicious==='凶').map(x=>x.name);
  const bits = [];
  if (good.length) bits.push(`吉：${good.slice(0,4).join('、')}`);
  if (bad.length) bits.push(`凶：${bad.slice(0,4).join('、')}`);
  return `<div class="result-card__monthsha">协纪月神日神：${esc(bits.join('｜'))}</div>`;
}

function renderResults() {
  const list = (state.cache.results || []).slice();
  const sort = $('#sortBy').value;
  if (sort === 'date') list.sort((a, b) => a.date.localeCompare(b.date));
  else if (sort === 'score') list.sort((a, b) => b.score - a.score || a.date.localeCompare(b.date));
  else list.sort((a, b) => (GRADE_RANK[a.grade] ?? 9) - (GRADE_RANK[b.grade] ?? 9) || b.score - a.score || a.date.localeCompare(b.date));

  if (!list.length) {
    $('#resultList').innerHTML = '<div class="empty-state">没有符合条件的候选日。可放宽日期范围或减少筛选条件。</div>';
    return;
  }
  $('#resultList').innerHTML = list.map((r) => {
    const fav = state.favorites.some((f) => f.date === r.date && f.affairId === state.affairId);
    const d = parseDate(r.date);
    return `<div class="result-card">` +
      `<button type="button" class="result-card__body" data-open-day="${r.date}" style="border:0;background:none;padding:0;text-align:left;width:100%;color:inherit">` +
        `<div class="result-card__head"><div>` +
          `<div class="result-card__date">${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日</div>` +
          `<div class="result-card__sub">${esc(lunarText(r.info))}　${esc(ganzhiText(r.info))}</div>` +
        `</div><span class="result-card__grade grade--${esc(r.grade)}">${esc(r.grade)}</span></div>` +
        (ENGINE.PlainReading && typeof ENGINE.PlainReading.resultCardReading === 'function'
          ? (() => { try { const rd = ENGINE.PlainReading.resultCardReading(r); return `<div class="result-card__plain">${verdictBadgeHtml(rd)} ${esc(rd.headline)}</div>`; } catch (e) { return ''; } })()
          : '') +
        `<div class="badges">${r.packResults.map((p) => packBadge(p, p.verdict)).join('')}</div>` +
        `<div class="result-card__key">关键神煞：${esc(r.keyShensha.join('、') || '—')}</div>` +
        monthShaBrief(r.info) +
        (r.zaoming ? `<div class="result-card__zaoming">造命：${esc(r.zaoming.verdict)} · ${esc((r.zaoming.summary || '').slice(0, 40))}</div>` : '') +
        (r.multi && (state.cache.birthCharts || []).length > 1
          ? `<div class="result-card__multi">双命合择：<span class="tag ${verdictKind(r.multi.verdict) === 'good' ? 'tag--good' : verdictKind(r.multi.verdict) === 'bad' ? 'tag--bad' : ''}">${esc(r.multi.verdict || '中性')}</span>` +
            (Array.isArray(r.multi.conflicts) && r.multi.conflicts.length ? ` · ${esc(r.multi.conflicts.length)} 处冲突` : '') + `</div>`
          : '') +
      `</button>` +
      `<div class="result-card__foot"><span>规则包综合分 ${esc(r.score)} · 点击查看详情</span>` +
        `<button type="button" class="star-btn" data-fav-date="${r.date}" aria-label="收藏">${fav ? '★' : '☆'}</button></div>` +
      `<label class="compare-check"><input type="checkbox" data-compare-date="${esc(r.date)}" ${state.ui.comparePick.includes(r.date) ? 'checked' : ''}> 加入对比</label>` +
      (() => {
        const mr = monthShaResult(r.info);
        if (mr && mr.known && mr.hits.length) { r.monthSha = mr.hits; r.monthShaVerdict = mr.verdict; }
        return deepReadingHtml('day', r);
      })() +
    `</div>`;
  }).join('');
  const countEl = $('#compareCount');
  if (countEl) countEl.textContent = `已选 ${state.ui.comparePick.length} / 3`;
}

/* ------------------------------------------------------------------ 日详情 */

/** 取课中所选时辰的时柱（供课式诊断 / 风险自查共享）；未指定则 null */
function getShichenPillar(info) {
  const idx = state.ui.masterShiIndex;
  if (idx == null || idx === '') return null;
  const S = ENGINE.Shichen;
  if (!S || typeof S.dayShichen !== 'function' || !info) return null;
  try {
    const entry = S.dayShichen(info)[Number(idx)];
    if (!entry) return null;
    return entry.ganzhi || entry;
  } catch (e) {
    console.warn('取时柱失败', e);
    return null;
  }
}

/** 组装课式诊断 / 风险自查共用的日详情上下文 */
function diagnosisCtx(info, ss) {
  const opts = engineOptions();
  const affairObj = DATA.affairs.find((a) => a.id === state.affairId) || null;
  const packs = state.packIds.map((id) => DATA.packs.find((p) => p.id === id)).filter(Boolean);
  const packResults = packs.map((p) => ({ pack: p, ...evaluatePack(p, info, ss) }));
  const chart = (state.cache.birthCharts || [])[0] || state.cache.birthChart || null;
  return {
    dayInfo: info,
    info,
    shenshaList: ss,
    ganzhi: info.ganzhi,
    pillars: info.ganzhi,
    shichenPillar: getShichenPillar(info),
    options: { ...opts, category: affairObj ? affairObj.category : '', affairObj },
    affairId: state.affairId || '',
    affairName: affairObj ? affairObj.name : affairName(state.affairId),
    category: affairObj ? affairObj.category : '',
    zuoshan: opts.zuoshan || '',
    birthChart: chart,
    birthCharts: state.cache.birthCharts || [],
    packResults: packResults.map((p) => ({ name: p.pack ? p.pack.name : (p.packName || ''), verdict: p.verdict, score: p.score })),
    tables: { fangwei: DATA.fangweiTables, kege: DATA.kegeTables },
  };
}

/** 大师级：课式结构诊断卡片（引擎缺失/异常优雅降级） */
function renderKesiDiagnosis(info, ss) {
  const box = $('#kesiDiagnosisContent');
  const badge = $('#kesiDiagnosisBadge');
  if (!box) return;
  const K = ENGINE.KesiDiagnosis;
  if (!K || typeof K.analyze !== 'function') {
    box.innerHTML = '<div class="empty-state">课式诊断引擎未加载；其余功能不受影响。</div>';
    if (badge) { badge.textContent = '不可用'; badge.className = 'tag'; }
    return;
  }
  if (!info) {
    box.innerHTML = '<div class="empty-state">缺少日课信息，暂无法进行课式诊断。</div>';
    if (badge) { badge.textContent = '待日课'; badge.className = 'tag'; }
    return;
  }
  try {
    const ctx = diagnosisCtx(info, ss);
    // 课中时辰（真四柱）：若在「大师级定课」选定时辰，合入四柱一起诊断
    const pillars4 = { ...(info.ganzhi || {}) };
    if (ctx.shichenPillar && !pillars4.hour) pillars4.hour = ctx.shichenPillar;
    const r = K.analyze(info, {
      pillars: pillars4,
      birthChart: ctx.birthChart,
      shenshaList: ss,
      shichenPillar: ctx.shichenPillar,
      deps: { kege: ENGINE.Kege },
      tables: { kege: DATA.kegeTables },
    });
    if (!r || typeof r !== 'object') throw new Error('引擎返回空结果');
    const stems = r.stems || {};
    const branches = r.branches || {};
    const purity = r.purity || {};
    const pattern = r.pattern || {};
    const tenGods = r.tenGods || {};
    const overall = r.overall || {};
    const chain = Array.isArray(stems.chain) ? stems.chain : [];
    const rels = Array.isArray(branches.relations) ? branches.relations : [];
    const factors = Array.isArray(purity.factors) ? purity.factors : [];
    const gods = Array.isArray(tenGods.items) ? tenGods.items : [];
    const pillars = r.pillars || {};
    const tagCls = (v) => { const k = kdVerdictKind(v); return k ? 'tag--' + k : ''; };
    const four = [['年柱', pillars.year], ['月柱', pillars.month], ['日柱', pillars.day], ['时柱', pillars.hour || ctx.shichenPillar && pillarName(ctx.shichenPillar)]];

    box.innerHTML =
      `<div class="kd-pillars">` +
        four.map(([k, v]) => `<div class="kd-pillar"><div class="kd-pillar__k">${k}</div><div class="kd-pillar__v">${esc(pillarName(v) || '—')}</div></div>`).join('') +
      `</div>` +

      `<div class="kd-section"><h3 class="kd-section__title">天干生化链</h3>` +
        (chain.length ? `<div class="kd-chain">` + chain.map((c) => {
          const cls = tagCls(c.verdict);
          return `<div class="kd-chain__row"><span class="kd-chain__from">${esc(c.from || '')}</span>` +
            `<span class="kd-chain__arrow">→</span><span class="kd-chain__to">${esc(c.to || '')}</span>` +
            `<span class="kd-chain__type">${esc(c.type || '')}</span>` +
            `<span class="tag ${cls}">${esc(c.verdict || '')}</span></div>`;
        }).join('') + `</div>` : '<div class="hint" style="margin:0">天干间无直接生化链。</div>') +
        (stems.quality ? `<p class="kd-note">${esc(stems.quality)}</p>` : '') +
        (stems.note ? `<p class="kd-note">${esc(stems.note)}</p>` : '') +
      `</div>` +

      `<div class="kd-section"><h3 class="kd-section__title">地支关系网</h3>` +
        (rels.length ? `<div class="kd-rels">` + rels.map((b) => {
          const k = kdVerdictKind(b.verdict);
          const cls = k === 'good' ? 'kd-rel--good' : k === 'bad' ? 'kd-rel--bad' : '';
          return `<span class="kd-rel ${cls}">${esc(b.a || '')} ${esc(b.b || '')} ${esc(b.type || '')}` +
            `<span class="kd-rel__verdict">${esc(b.verdict || '')}</span></span>`;
        }).join('') + `</div>` : '<div class="hint" style="margin:0">地支间无显著合冲刑害。</div>') +
        (branches.network ? `<p class="kd-note">${esc(branches.network)}</p>` : '') +
        (branches.note ? `<p class="kd-note">${esc(branches.note)}</p>` : '') +
      `</div>` +

      `<div class="kd-section"><h3 class="kd-section__title">清浊纯杂</h3>` +
        `<div class="kd-purity">` +
          `<span class="kd-purity__badge ${purity.level === '浊' || purity.level === '杂' ? 'kd-purity__badge--bad' : 'kd-purity__badge--good'}">${esc(purity.level || '—')}</span>` +
          `<span class="kd-purity__score">结构分 ${esc(purity.score ?? '—')}</span>` +
        `</div>` +
        (factors.length ? `<ul class="kd-purity__factors">${factors.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : '') +
        (purity.note ? `<p class="kd-note">${esc(purity.note)}</p>` : '') +
      `</div>` +

      `<div class="kd-section"><h3 class="kd-section__title">格局成败</h3>` +
        `<div class="kd-pattern ${kdVerdictKind(pattern.verdict) === 'bad' ? 'kd-pattern--bad' : kdVerdictKind(pattern.verdict) === 'good' ? 'kd-pattern--good' : ''}">` +
          `<div class="kd-pattern__name">${esc(pattern.name || '未识别格局')} <span class="tag ${tagCls(pattern.verdict)}">${esc(pattern.verdict || '')}</span></div>` +
          `<div class="kd-pattern__meta"><span>${esc(pattern.success || '')}</span>` +
            (pattern.source ? `<span class="hint" style="margin:0">出处：${esc(pattern.source)}</span>` : '') + `</div>` +
          (pattern.note ? `<p class="kd-note" style="margin:6px 0 0">${esc(pattern.note)}</p>` : '') +
        `</div>` +
      `</div>` +

      `<div class="kd-section"><h3 class="kd-section__title">十神组合</h3>` +
        (gods.length ? `<div class="kd-gods">` + gods.map((it) =>
          `<div class="kd-god"><span class="kd-god__pos">${esc(it.position || '')}</span>` +
          `<span class="kd-god__name">${esc(it.name || '')}</span>` +
          `<span class="tag ${tagCls(it.verdict)}">${esc(it.verdict || '')}</span>` +
          (it.note ? `<span>${esc(it.note)}</span>` : '') + `</div>`
        ).join('') + `</div>` : '<div class="hint" style="margin:0">日柱不明，十神从略。</div>') +
        (tenGods.note ? `<p class="kd-note">${esc(tenGods.note)}</p>` : '') +
      `</div>` +

      `<div class="kd-section"><h3 class="kd-section__title">综合结论</h3>` +
        `<div class="kd-overall"><span class="kd-overall__label">综合参考</span>` +
          `<span class="kd-overall__verdict ${kdVerdictKind(overall.verdict) === 'bad' ? 'tag--bad' : ''}">${esc(overall.verdict || '—')}</span>` +
          `<span class="tag">${esc(overall.score ?? '—')} 分</span></div>` +
        (overall.summary ? `<p class="kd-overall__summary">${esc(overall.summary)}</p>` : '') +
      `</div>` +
      (r.boundary ? `<p class="kd-boundary">边界：${esc(r.boundary)}</p>` : '');

    if (badge) {
      badge.textContent = `${overall.verdict || '—'} · ${overall.score ?? '—'}分`;
      badge.className = 'tag ' + (kdVerdictKind(overall.verdict) === 'bad' ? 'tag--bad' : kdVerdictKind(overall.verdict) === 'good' ? 'tag--good' : '');
    }
  } catch (e) {
    console.warn('课式诊断渲染失败', e);
    box.innerHTML = '<div class="empty-state">课式诊断计算失败：' + esc(e.message || String(e)) + '</div>';
    if (badge) { badge.textContent = '异常'; badge.className = 'tag tag--bad'; }
  }
}

/** 大师级：定课风险自查卡片（7 维清单，不替师承裁决） */
function renderRiskAudit(info, ss) {
  const box = $('#riskAuditContent');
  const badge = $('#riskAuditBadge');
  if (!box) return;
  const R = ENGINE.RiskAudit;
  if (!R || typeof R.auditContext !== 'function') {
    box.innerHTML = '<div class="empty-state">定课风险自查引擎未加载；其余功能不受影响。</div>';
    if (badge) { badge.textContent = '不可用'; badge.className = 'tag'; }
    return;
  }
  if (!info) {
    box.innerHTML = '<div class="empty-state">缺少日课信息，暂无法进行风险自查。</div>';
    if (badge) { badge.textContent = '待日课'; badge.className = 'tag'; }
    return;
  }
  try {
    const ctx = diagnosisCtx(info, ss);
    const r = R.auditContext(ctx);
    if (!r || typeof r !== 'object') throw new Error('引擎返回空结果');
    const checks = Array.isArray(r.checks) ? r.checks : [];
    const conditions = Array.isArray(r.conditions) ? r.conditions : [];
    const checklist = Array.isArray(R.CHECKLIST) ? R.CHECKLIST : [];
    const total = checklist.length || checks.length || 7;

    box.innerHTML =
      `<div class="ra-top ${/否决|忌|凶|不通过/.test(String(r.verdict || '')) ? 'ra-top--bad' : ''}">` +
        `<span class="ra-top__verdict">${esc(r.verdict || '—')}</span>` +
        (r.score != null ? `<span class="ra-top__score">自查分 ${esc(r.score)}</span>` : '') +
        `<span class="tag">${checks.length} / ${total} 维</span>` +
      `</div>` +
      (checks.length ? `<div class="ra-checks">` + checks.map((c) => {
        const kind = raStatusKind(c.status);
        const cls = { veto: 'tag--bad', warn: 'tag--warn', pass: 'tag--good', na: 'tag--na' }[kind];
        return `<div class="ra-check ra-check--${kind}">` +
          `<div class="ra-check__head"><span class="ra-check__title">${esc(c.title || c.id || '未命名项')}</span>` +
          `<span class="tag ${cls}">${esc(c.status || '不适用')}</span></div>` +
          (c.detail ? `<p class="ra-check__detail">${esc(c.detail)}</p>` : '') +
          (c.source ? `<div class="ra-check__source">出处：${esc(c.source)}</div>` : '') +
        `</div>`;
      }).join('') + `</div>` : '<div class="empty-state">暂无可展示的自查项。</div>') +
      (conditions.length ? `<div class="kd-section" style="margin-top:12px"><h3 class="kd-section__title">条件性意见</h3>` +
        `<ul class="ra-conditions">${conditions.map((c) => `<li>${esc(c && typeof c === 'object' ? (c.text || c.note || c.title || '') : c)}</li>`).join('')}</ul></div>` : '') +
      (r.note ? `<p class="ra-note">${esc(r.note)}</p>` : '') +
      `<p class="ra-disclaimer">本自查仅列条件性意见供参考，<strong>不替师承裁决</strong>，不承诺任何现实结果；民俗文化层，流派有异，原文待考。</p>`;

    if (badge) {
      badge.textContent = r.verdict || `${checks.length}/${total}`;
      badge.className = 'tag ' + (/否决|忌|凶|不通过/.test(String(r.verdict || '')) ? 'tag--bad' : /警告|慎用|注意/.test(String(r.verdict || '')) ? 'tag--warn' : 'tag--good');
    }
  } catch (e) {
    console.warn('定课风险自查渲染失败', e);
    box.innerHTML = '<div class="empty-state">定课风险自查计算失败：' + esc(e.message || String(e)) + '</div>';
    if (badge) { badge.textContent = '异常'; badge.className = 'tag tag--bad'; }
  }
}

/**
 * 协纪卷九：日神干支精表（立成·六十甲子逐日精确分类）。
 * 调 RishenTable.evaluate(y,m,d) 显示当日干支、命中的日神分类
 * （天恩/鸣吠/宝日/八专/无禄…每条 verdict 色标 + governs + note + source）与 summary；
 * 另调 RishenTable.mingfeiSuitability(dayName, 当前事项) 给一句宜忌提示。
 * 引擎或数据缺失时优雅降级，不影响日详情其余部分。民俗文化层，各书有异、原文待考。
 */
function renderRishenCard(dateStr) {
  const box = $('#rishenContent');
  const badge = $('#rishenBadge');
  if (!box) return;
  const R = ENGINE.RishenTable;
  const boundary = '民俗文化层，各书有异，原文待考；卷九日神干支精表按六十甲子逐日分类，不作现实决策依据。';
  const setBadge = (text, cls) => {
    if (!badge) return;
    badge.textContent = text;
    badge.className = 'tag' + (cls ? ' ' + cls : '');
  };
  const degrade = (msg) => {
    box.innerHTML =
      `<div class="rs-head"><strong class="rs-dayname">卷九日神干支精表</strong></div>` +
      `<div class="empty-state">${esc(msg)}</div>` +
      `<p class="rs-boundary">${esc(boundary)}</p>`;
    setBadge('不可用');
  };

  if (!R || typeof R.evaluate !== 'function' || typeof R.mingfeiSuitability !== 'function') {
    return degrade('日神干支精表引擎未加载；其余功能不受影响。');
  }
  if (!DATA.rishenTables) {
    return degrade('日神干支精表数据 data/rishen-tables.json 未加载；其余功能不受影响。');
  }
  const d = parseDate(dateStr);
  const y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();

  let ev, suit;
  try {
    ev = R.evaluate(y, m, day, DATA.rishenTables);
    if (!ev || typeof ev !== 'object') throw new Error('引擎未返回日神评估结果');
    const affairLabel = affairName(state.affairId);
    suit = R.mingfeiSuitability(ev.dayName, affairLabel, DATA.rishenTables);
  } catch (e) {
    console.warn('卷九日神干支精表渲染失败', e);
    return degrade('日神干支精表计算失败：' + (e.message || String(e)));
  }

  const kindOf = (v) => (/吉|宜/.test(String(v || '')) ? 'good' : /凶|忌/.test(String(v || '')) ? 'bad' : '');
  const classes = Array.isArray(ev.classes) ? ev.classes : [];
  const classHtml = classes.map((c) => {
    const k = kindOf(c.verdict);
    return `<div class="rs-cell rs-cell--${k || 'flat'}">` +
      `<div class="rs-cell__head"><strong class="rs-cell__name">${esc(c.type || '日神')}</strong>` +
        `<span class="tag ${k ? 'tag--' + k : ''}">${esc(c.verdict || '中性')}</span></div>` +
      (c.governs ? `<p class="rs-cell__governs">主事：${esc(c.governs)}</p>` : '') +
      (c.note ? `<p class="rs-cell__note">${esc(c.note)}</p>` : '') +
      (c.source ? `<p class="rs-cell__source">出处：${esc(c.source)}</p>` : '') +
    `</div>`;
  }).join('');

  const verdictKind = kindOf(ev.verdict);
  const suitKind = suit && suit.suitable === false ? 'bad' : 'good';
  const suitLabel = suit && suit.suitable === false ? '不宜' : '宜 / 无此忌';
  const affairLabel = affairName(state.affairId);
  const suitNote = suit && suit.note ? esc(suit.note) : '未针对当前事项作专项宜忌判定。';
  const suitSource = suit && suit.source ? esc(suit.source) : '';

  box.innerHTML =
    `<div class="rs-head">` +
      `<strong class="rs-dayname">${esc(ev.dayName || '—')}日</strong>` +
      `<span class="tag ${verdictKind ? 'tag--' + verdictKind : ''}">${esc(ev.verdict || '中性')}</span>` +
      (ev.date ? `<small class="rs-date">${esc(ev.date)}</small>` : '') +
    `</div>` +
    (ev.summary ? `<p class="rs-summary">${esc(ev.summary)}</p>` : '') +
    `<h4 class="rs-title">命中日神分类 <small>共 ${classes.length} 条 · 每条含主事 / 说明 / 出处</small></h4>` +
    (classes.length
      ? `<div class="rs-grid">${classHtml}</div>`
      : '<div class="empty-state">当日未命中卷九所列日神分类。</div>') +
    `<div class="rs-suit rs-suit--${suitKind}">` +
      `<div class="rs-suit__head"><strong>事项宜忌提示</strong><span class="tag ${suitKind === 'bad' ? 'tag--bad' : 'tag--good'}">${suitLabel}</span></div>` +
      `<p class="rs-suit__note">针对「${esc(affairLabel)}」：${suitNote}</p>` +
      (suitSource ? `<p class="rs-suit__source">出处：${suitSource}</p>` : '') +
    `</div>` +
    (ev.note ? `<p class="rs-note">${esc(ev.note)}</p>` : '') +
    `<p class="rs-boundary">${esc(boundary)}</p>`;

  setBadge(classes.length ? `${classes.length} 类 · ${ev.verdict || '中性'}` : '无命中', verdictKind ? 'tag--' + verdictKind : '');
}

/**
 * 协纪第三轮：通用禁忌与刊误校订（四库提要刊误）。
 * 调 GeneralTaboo.evaluate(选中日期)，条目随引擎 items 自动展开（现为反支/上朔/气往亡/
 * 长星短星/九丑/人神所在六项，数量不写死），以及 corrections 刊误的 error/ourStance/source。
 * 引擎或日期缺失优雅降级。
 */
function renderGeneralTaboo(dateStr) {
  const box = $('#generalTabooContent');
  const badge = $('#generalTabooBadge');
  if (!box) return;
  const T = ENGINE.GeneralTaboo;
  const setBadge = (text, cls) => {
    if (!badge) return;
    badge.textContent = text;
    badge.className = 'tag' + (cls ? ' ' + cls : '');
  };
  if (!T || typeof T.evaluate !== 'function') {
    box.innerHTML = '<div class="empty-state">通用禁忌/刊误引擎未加载；其余功能不受影响。</div>';
    setBadge('不可用');
    return;
  }
  const d = parseDate(dateStr);
  let r;
  try {
    r = T.evaluate(d.getFullYear(), d.getMonth() + 1, d.getDate());
    if (!r || !Array.isArray(r.items)) throw new Error('引擎未返回禁忌条目');
  } catch (e) {
    console.warn('通用禁忌/刊误渲染失败', e);
    box.innerHTML = '<div class="empty-state">通用禁忌计算失败：' + esc(e.message || String(e)) + '</div>';
    setBadge('异常');
    return;
  }
  const hits = Array.isArray(r.hits) ? r.hits : [];
  // 条目名随引擎 items 自动展开，不写死数量（现为反支/上朔/气往亡/长星短星/九丑/人神所在六项）
  const itemNames = r.items.map((it) => String(it && it.name || '').trim()).filter(Boolean);
  // 上朔：引擎已按卷九立成精确表给出 target（如 癸亥）；补一行精确表说明，取代旧「阳年巳日/阴年亥日」泛说
  const SHANGSHUO_TABLE_NOTE = '据卷九立成精确表：甲年癸亥、乙年己巳、丙年乙亥、丁年辛巳、戊年丁亥、己年癸巳、庚年己亥、辛年乙巳、壬年辛亥、癸年丁巳（非旧说的「阳年巳日/阴年亥日」泛例）。';
  const itemHtml = (it) => {
    const hit = Boolean(it.isHit);
    const kind = /凶|忌/.test(String(it.verdict || '')) ? 'bad' : '';
    const isShangshuo = String(it.name || '') === '上朔';
    return `<div class="gt-item${hit ? ' gt-item--hit' : ''}">` +
      `<div class="gt-item__head"><strong>${esc(it.name || '未命名')}</strong>` +
        `<span class="tag ${kind ? 'tag--' + kind : ''}">${esc(it.verdict || '中性')}</span>` +
        (hit ? `<span class="gt-item__hit">值日 · 忌</span>` : '') +
      `</div>` +
      (it.target ? `<p class="gt-item__target">上朔精确日：${esc(it.target)}</p>` : '') +
      `<p class="gt-item__note">${esc(it.note || '')}</p>` +
      (isShangshuo ? `<p class="gt-item__note gt-item__note--prec">${esc(SHANGSHUO_TABLE_NOTE)}</p>` : '') +
      (it.position ? `<p class="gt-item__pos">人神在：${esc(it.position)}</p>` : '') +
      `<p class="gt-item__source">出处：${esc(it.source || '')}</p>` +
    `</div>`;
  };
  const corrections = Array.isArray(r.corrections) ? r.corrections : [];
  const corrHtml = corrections.length ? corrections.map((c) =>
    `<details class="gt-correction">` +
      `<summary class="gt-correction__head"><strong>${esc(c.item || '刊误')}</strong><span class="gt-correction__err">${esc(c.error || '')}</span></summary>` +
      `<div class="gt-correction__body">` +
        `<p class="gt-correction__stance"><strong>本 APP 立场：</strong>${esc(c.ourStance || '')}</p>` +
        `<p class="gt-correction__source">出处：${esc(c.source || '')}</p>` +
      `</div>` +
    `</details>`
  ).join('') : '<div class="empty-state">暂无刊误条目。</div>';

  box.innerHTML =
    (r.summary ? `<p class="gt-summary">${esc(r.summary)}</p>` : '') +
    `<h4 class="gt-title">通用禁忌 <small>${esc(itemNames.join(' · '))}（共 ${r.items.length} 项 · 命中高亮，随引擎条目自动展开）</small></h4>` +
    `<div class="gt-items">${r.items.map(itemHtml).join('')}</div>` +
    `<h4 class="gt-title gt-title--corr">四库提要刊误 <small>共 ${corrections.length} 条刊误：${esc(corrections.map((c) => c.item).filter(Boolean).join(' / '))}</small></h4>` +
    `<div class="gt-corrections">${corrHtml}</div>` +
    (r.note ? `<p class="gt-note">${esc(r.note)}</p>` : '') +
    `<p class="gt-boundary">民俗文化层，起例各书有异、原文待考，不构成现实决策依据。</p>`;
  setBadge(hits.length ? `${hits.length} 项值日` : '无值日', hits.length ? 'tag--bad' : '');
}

/**
 * 协纪卷四·厌建吉凶（juan4Card）。
 * 调 Dahui.evaluate(y,m,d) 显示当日干支、季节、是否大会/小会日本身（verdict 色标）、
 * 所领日区间（每条的月/角色）；note 中并列曹震圭吉说与淮南子凶说，不裁决。
 * 调 Yanjian.evaluate(y,m,d) 显示是否命中二十种硬凶日；若 veto，用醒目红色横幅
 * 「虽遇天德月德亦不可用·百事不宜」并列出命中的凶日名（每条 note/source 可展开）。
 * 引擎或数据缺失时优雅降级，不影响日详情其余部分。民俗文化层，各书有异、原文待考。
 */
function renderJuan4Card(dateStr) {
  const box = $('#juan4Content');
  const badge = $('#juan4Badge');
  if (!box) return;
  const boundary = '民俗文化层，各书有异，原文待考。';
  const setBadge = (text, cls) => {
    if (!badge) return;
    badge.textContent = text;
    badge.className = 'tag' + (cls ? ' ' + cls : '');
  };
  const degrade = (msg) => {
    box.innerHTML =
      `<div class="j4-head"><strong class="j4-dayname">厌建吉凶</strong></div>` +
      `<div class="empty-state">${esc(msg)}</div>` +
      `<p class="j4-boundary">${esc(boundary)}</p>`;
    setBadge('不可用');
  };
  const D = ENGINE.Dahui;
  const Y = ENGINE.Yanjian;
  if ((!D || typeof D.evaluate !== 'function') && (!Y || typeof Y.evaluate !== 'function')) {
    return degrade('厌建吉凶引擎未加载；其余功能不受影响。');
  }
  const d = parseDate(dateStr);
  const y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();

  let dhEv = null, yjEv = null;
  if (D && typeof D.evaluate === 'function') {
    try {
      dhEv = D.evaluate(y, m, day, DATA.dahuiTables || undefined);
    } catch (e) {
      console.warn('阴阳大小会评估失败', e);
      dhEv = null;
    }
  }
  if (Y && typeof Y.evaluate === 'function') {
    try {
      yjEv = Y.evaluate(y, m, day, DATA.yanjianTables || undefined);
    } catch (e) {
      console.warn('厌建硬凶日评估失败', e);
      yjEv = null;
    }
  }
  if (!dhEv && !yjEv) {
    return degrade('厌建吉凶数据未加载或计算失败；其余功能不受影响。');
  }

  const kindOf = (v) => (/吉|宜/.test(String(v || '')) ? 'good' : /凶|忌/.test(String(v || '')) ? 'bad' : '');

  // —— 阴阳大会/小会及所领日 ——
  let dahuiHtml = '';
  if (dhEv) {
    const verdictKind = kindOf(dhEv.verdict);
    const meetings = Array.isArray(dhEv.meetings) ? dhEv.meetings : [];
    const meetHtml = meetings.length
      ? meetings.map((x) =>
          `<div class="j4-meet j4-meet--good">` +
            `<div class="j4-meet__head"><strong>${esc(x.type || '会日')}</strong>` +
              `<span class="tag tag--good">${esc(x.type || '')}${x.month ? ' · ' + esc(x.month) + '月' : ''}</span></div>` +
            (x.seasonRole ? `<p class="j4-meet__role">季节角色：${esc(x.seasonRole)}</p>` : '') +
            (x.note ? `<p class="j4-meet__note">${esc(x.note)}</p>` : '') +
            (x.source ? `<p class="j4-meet__source j4-note">出处：${esc(x.source)}</p>` : '') +
          `</div>`).join('')
      : '<div class="j4-meet"><div class="j4-meet__head"><strong>非大会/小会日本身</strong></div></div>';
    const led = Array.isArray(dhEv.led) ? dhEv.led : [];
    const ledHtml = led.length
      ? `<div class="j4-list">` + led.map((x) =>
          `<div class="j4-led">` +
            `<div class="j4-led__head"><strong>${esc(x.type || '')}${x.month ? ' · ' + esc(x.month) + '月' : ''}</strong>` +
              `<span class="tag">所领日</span></div>` +
            `<p class="j4-led__role">角色：${esc(x.role || '—')}</p>` +
            (x.source ? `<p class="j4-led__source">出处：${esc(x.source)}</p>` : '') +
          `</div>`).join('') + `</div>`
      : '<div class="empty-state">未落入本季任何会日的所领日区间。</div>';
    dahuiHtml =
      `<div class="j4-head">` +
        `<strong class="j4-dayname">${esc(dhEv.ganzhi || '—')}日</strong>` +
        `<span class="tag ${verdictKind ? 'tag--' + verdictKind : ''}">${esc(dhEv.verdict || '中性')}</span>` +
        (dhEv.season ? `<span class="j4-meta">季节：${esc(dhEv.season)}（按公历月简化）</span>` : '') +
      `</div>` +
      (dhEv.summary ? `<p class="j4-summary">${esc(dhEv.summary)}</p>` : '') +
      `<div class="j4-section">` +
        `<h4 class="j4-title">大会 / 小会 <small>是否大会/小会日本身 · verdict 色标 · 季节角色</small></h4>` +
        meetHtml +
      `</div>` +
      `<div class="j4-section">` +
        `<h4 class="j4-title">所领日区间 <small>共 ${led.length} 条 · 每条列月份与角色（干支跨月可重叠，全部列出）</small></h4>` +
        ledHtml +
      `</div>` +
      (dhEv.note ? `<p class="j4-note">${esc(dhEv.note)}</p>` : '');
  }

  // —— 二十种厌建硬凶日 ——
  let yanjianHtml = '';
  if (yjEv) {
    const hits = Array.isArray(yjEv.hits) ? yjEv.hits : [];
    const names = hits.map((h) => h && h.name).filter(Boolean);
    const banner = yjEv.veto
      ? `<div class="j4-veto">虽遇天德月德亦不可用·百事不宜 —— 命中厌建硬凶日「${esc(names.join('、'))}」，一票否决。</div>`
      : `<p class="j4-none">${esc(yjEv.summary || ((yjEv.ganzhi || '') + '日未犯二十种厌建硬凶日，此层无 veto。'))}</p>`;
    const hitHtml = hits.length
      ? `<div class="j4-list">` + hits.map((h) =>
          `<details class="j4-hit">` +
            `<summary class="j4-hit__head"><strong>${esc(h.name || '未命名')}</strong><span class="tag tag--bad">硬凶日</span></summary>` +
            `<div class="j4-hit__body">` +
              `<p class="j4-hit__note">${esc(h.note || '')}</p>` +
              `<p class="j4-hit__source">出处：${esc(h.source || '未注明')}</p>` +
            `</div>` +
          `</details>`).join('') + `</div>`
      : '';
    yanjianHtml =
      `<div class="j4-section">` +
        `<h4 class="j4-title${yjEv.veto ? ' j4-title--bad' : ''}">二十种厌建硬凶日 <small>${esc(yjEv.ganzhi || '')}日 · ${hits.length} 条命中 · 每条 note/source 可展开</small></h4>` +
        banner +
        hitHtml +
        (yjEv.summary && yjEv.veto ? `<p class="j4-note">${esc(yjEv.summary)}</p>` : '') +
        (yjEv.note ? `<p class="j4-note">${esc(yjEv.note)}</p>` : '') +
      `</div>`;
  }

  // —— 厌建·阳错／阴错／阴阳俱错（《协纪辨方书》卷四逐月推演，按节气月） ——
  let yancuoHtml = '';
  const YC = ENGINE.Yancuo;
  if (YC && typeof YC.ofDate === 'function') {
    try {
      const oc = YC.ofDate(y, m, day);
      const months = typeof YC.allMonths === 'function' ? YC.allMonths() : [];
      if (oc && oc.known) {
        const list = months.map((r) =>
          `<li><b>${r.month}月</b>（阳建${esc(r.yangJian)}、阴建${esc(r.yinJian)}）：` +
          `${r.juCuo.length ? '阴阳俱错 ' + esc(r.juCuo.join('、')) : '阳错 ' + esc(r.yangCuo.join('、') || '无') + '；阴错 ' + esc(r.yinCuo.join('、') || '无')}</li>`).join('');
        yancuoHtml =
          `<div class="j4-section">` +
            `<h4 class="j4-title${oc.hit ? ' j4-title--bad' : ''}">阳错／阴错／阴阳俱错 <small>${esc(oc.monthNo)}月（阳建${esc(oc.monthZhi)}） · ${esc(oc.dayGanZhi)}日${oc.hit ? ' · 犯' + esc(oc.hit) : ' · 未犯'}</small></h4>` +
            `<p class="${oc.hit ? 'j4-veto' : 'j4-none'}">${esc(oc.note)}</p>` +
            `<p class="j4-note">据《协纪辨方书》卷四·义例二：阳建正月寅顺行、阴建（月厌）正月戌逆行，各配所近之干；五月十一月二建会于子午，无阳错阴错，另出阴阳俱错丙午／壬子。此层按节气月逐月判定，与上方不区分月份的二十种厌建硬凶日表口径不同，并列供考。</p>` +
            `<details class="j4-hit"><summary class="j4-hit__head"><strong>十二月阳错／阴错／阴阳俱错全表</strong></summary><div class="j4-hit__body"><ul>${list}</ul>` +
              `<p class="j4-hit__source">出处：《协纪辨方书》卷四·义例二；逐月结果与原文列表 12 月吻合</p></div></details>` +
            `<p class="j4-hit__source"><button type="button" class="tag sv-go" data-sv="阳错" title="在典籍溯源中检索出处">溯源</button> ${esc(YC.boundaryNote())}</p>` +
          `</div>`;
      }
    } catch (e) { console.warn('阳错阴错逐月推演失败', e); }
  }

  box.innerHTML = dahuiHtml + yanjianHtml + yancuoHtml + `<p class="j4-boundary">${esc(boundary)}</p>`;

  const veto = Boolean(yjEv && yjEv.veto);
  const parts = [];
  if (dhEv) parts.push(`${dhEv.ganzhi || ''} · ${dhEv.verdict || '中性'}`);
  if (veto) parts.push('厌建 veto');
  setBadge(parts.join(' · ') || '待评估', veto ? 'tag--bad' : (dhEv && kindOf(dhEv.verdict) === 'good' ? 'tag--good' : ''));
}

/* ------------------------------------------------------------------ 协纪卷七：贵人吉时（guirenCard） */

/** 渲染「贵人吉时（协纪卷七）」折叠卡：调 Guiren.evaluateDay(info 日期) 显示六项贵人吉时 */
function renderGuirenCard(dateStr) {
  const box = $('#guirenContent');
  const badge = $('#guirenBadge');
  if (!box) return;
  const setBadge = (text) => { if (badge) badge.textContent = text; };
  const G = ENGINE.Guiren;
  const degrade = (msg) => {
    box.innerHTML =
      `<p class="gr-lead">协纪卷七·义例五起例：按当日日干取天乙阳贵/阴贵、天官、福星、喜神方、截路空亡。</p>` +
      `<div class="empty-state">${esc(msg)}</div>` +
      `<details class="gr-version"><summary>边界说明（天乙贵人版本差异）</summary>` +
        `<p class="gr-version__text">天乙贵人有蠡海集顺取、曹震圭逆取、考原订正等多版本，本卡并列标注不裁决；各书起例有异，原文待考，民俗文化层，不构成现实决策依据。</p>` +
      `</details>`;
    setBadge('不可用');
  };
  if (!G || typeof G.evaluateDay !== 'function') {
    return degrade('贵人吉时引擎未加载；其余功能不受影响。');
  }
  const d = parseDate(dateStr);
  let ev;
  try {
    ev = G.evaluateDay(d.getFullYear(), d.getMonth() + 1, d.getDate(), DATA.guirenTables || undefined);
  } catch (e) {
    console.warn('贵人吉时评估失败', e);
    return degrade('贵人吉时数据未加载或计算失败；其余功能不受影响。');
  }
  if (!ev || !ev.guiren) return degrade('贵人吉时计算失败；其余功能不受影响。');

  const order = [
    ['tianyiYang', '阳贵（昼）'],
    ['tianyiYin', '阴贵（夜）'],
    ['tianguan', '天官'],
    ['fuxing', '福星'],
    ['xishen', '喜神方'],
    ['jielu', '截路空亡']
  ];
  const itemsHtml = order.map(([key, zh]) => {
    const cell = ev.guiren[key] || {};
    return `<details class="gr-item">` +
      `<summary class="gr-item__head"><span><span class="gr-item__name">${esc(cell.name || zh)}</span>` +
        `${cell.zhi ? `<span class="gr-item__zhi">${esc(cell.zhi)}</span>` : ''}</span></summary>` +
      `<div class="gr-item__body">` +
        `<span class="gr-item__modern">白话：${esc(cell.modern || '未指明')}</span>` +
        `<p class="gr-item__note">注：${esc(cell.note || '—')}</p>` +
        `<p class="gr-item__source">出处：${esc(cell.source || '未注明')}</p>` +
      `</div>` +
    `</details>`;
  }).join('');

  const versionText = (ev.guiren.tianyiYang && ev.guiren.tianyiYang.note) || (DATA.guirenTables && DATA.guirenTables.versionNote) || '';
  box.innerHTML =
    `<p class="gr-lead">当日干支 <strong>${esc(ev.ganzhi || '—')}</strong>（${esc(ev.date || dateStr)}）· 按日干起六项贵人吉时，白话时辰/方位取自引擎，点每项展开注与出处。</p>` +
    `<div class="gr-list">${itemsHtml}</div>` +
    `<details class="gr-version"><summary>版本差异与考据边界（天乙贵人等多版本并列，不裁决）</summary>` +
      `<p class="gr-version__text">${esc(versionText)}</p>` +
      `<p class="gr-version__text">天乙贵人有蠡海集顺取、曹震圭逆取、考原订正等多版本，本卡并列标注不裁决；天官/福星/喜神/截路空亡亦多异文，原文待考。民俗文化层，不构成现实决策依据。</p>` +
    `</details>` +
    (ev.note ? `<p class="gr-summary">${esc(ev.note)}</p>` : '') +
    (ev.summary ? `<p class="gr-summary">总述：${esc(ev.summary)}</p>` : '');
  setBadge('六项 · 民俗文化层');
}

/* ------------------------------------------------------------------ 协纪卷八：修造择方（xiuzaoCard） */

/** 二十四山列表（与 index.html #xiuzaoZuoshan 一致，用于档案坐山归一化） */
const XIUZAO_24 = ['壬','子','癸','丑','艮','寅','甲','卯','乙','辰','巽','巳','丙','午','丁','未','坤','申','庚','酉','辛','戌','乾','亥'];

/** 从档案坐山（如「子山午向」「壬山丙向」或单字）取首个合法二十四山字，取不到回退 '子' */
function xiuzaoZuoshanFromProfile(raw) {
  const s = String(raw || '').trim();
  if (!s) return '子';
  for (const ch of s) if (XIUZAO_24.includes(ch)) return ch;
  return '子';
}

/** 当前卡片采用的坐山：下拉选中优先，否则档案坐山，否则默认「子」 */
function xiuzaoTargetZuoshan() {
  const sel = $('#xiuzaoZuoshan');
  if (sel && XIUZAO_24.includes(sel.value)) return sel.value;
  return xiuzaoZuoshanFromProfile(state.profile.zuoshan);
}

/** 渲染「修造择方（协纪卷八）」折叠卡：调 Xiuzao.evaluateFang(y, m, 坐山) */
function renderXiuzaoCard(dateStr) {
  const box = $('#xiuzaoResult');
  if (!box) return;
  const badge = $('#xiuzaoBadge');
  const setBadge = (text) => { if (badge) badge.textContent = text; };
  const X = ENGINE.Xiuzao;
  const degrade = (msg) => {
    box.innerHTML = `<div class="empty-state">${esc(msg)}</div>`;
    setBadge('不可用');
  };
  if (!X || typeof X.evaluateFang !== 'function') {
    return degrade('修造择方引擎未加载；其余功能不受影响。');
  }
  const d = parseDate(dateStr);
  const y = d.getFullYear();
  const monthSel = $('#xiuzaoMonth');
  const m = Math.min(12, Math.max(1, parseInt((monthSel && monthSel.value) || '1', 10) || 1));
  const zuoshan = xiuzaoTargetZuoshan();
  let ev;
  try {
    ev = X.evaluateFang(y, m, zuoshan, DATA.xiuzaoTables || undefined);
  } catch (e) {
    console.warn('修造择方评估失败', e);
    return degrade('修造择方数据未加载或计算失败；其余功能不受影响。');
  }
  if (!ev) return degrade('修造择方计算失败；其余功能不受影响。');

  const stars = (ev.stars && ev.stars.year) ? ev.stars.year : null;
  const monthStar = (ev.stars && ev.stars.month) ? ev.stars.month : null;
  const starHtml =
    `<div class="xz-stars">` +
      `<div class="xz-star"><div class="xz-star__k">当年元 / 入中星</div><div class="xz-star__v">${esc((stars && stars.yuan) || '—')}元 ${esc((stars && stars.star) || '—')}白</div></div>` +
      `<div class="xz-star"><div class="xz-star__k">农历 ${m} 月入中星</div><div class="xz-star__v">${esc((monthStar && monthStar.star) || '—')}白</div></div>` +
    `</div>`;
  const monthNoteHtml = monthStar && monthStar.note
    ? `<p class="xz-month">逐月星说明：${esc(monthStar.note)}</p>`
    : '';

  const shaList = Array.isArray(ev.shaList) ? ev.shaList : [];
  const hitCount = shaList.filter((s) => s.hit).length;
  const shaHtml = shaList.length
    ? `<div class="xz-list">` + shaList.map((s) => {
        const fangText = Array.isArray(s.fang) ? s.fang.join('、') : (s.fang || '—');
        return `<details class="xz-sha${s.hit ? ' xz-sha--hit' : ''}">` +
          `<summary class="xz-sha__head"><span><span class="xz-sha__name">${esc(s.name || '未命名')}</span>` +
            `<span class="xz-sha__fang">${esc((s.modern || fangText))}</span>` +
            `${s.hit ? `<span class="tag tag--bad xz-sha__badge">犯坐山「${esc(zuoshan)}」</span>` : `<span class="tag xz-sha__badge">未犯</span>`}` +
          `</span></summary>` +
          `<div class="xz-sha__body">` +
            `<p class="xz-sha__note">${esc(s.note || '—')}</p>` +
            `<p class="xz-sha__source">出处：${esc(s.source || '未注明')}</p>` +
          `</div>` +
        `</details>`;
      }).join('') + `</div>`
    : '<div class="empty-state">本年本月未列出修方煞（数据缺失或无此项）。</div>';

  box.innerHTML =
    starHtml +
    monthNoteHtml +
    `<p class="xz-summary">${esc(ev.summary || '')}</p>` +
    `<div class="xz-title">八项修方煞 <small>坐山「${esc(zuoshan)}」· ${hitCount} 项命中（红色高亮）· 点每项展开注与出处</small></div>` +
    shaHtml +
    (ev.note ? `<p class="xz-note">${esc(ev.note)}</p>` : '');
  setBadge(`${hitCount} 项犯坐山 · 文化层`);
}

/**
 * 协纪第三轮：日游神/鹤神方位避忌（执行指南「宜向忌方」下方一行）。
 * 调 Youshen.dayGzIndex / riyouPosition / heshenPosition / avoidAdvice；引擎或日期缺失优雅降级。
 * 仅做文化层通例推演，明确「简化推演，古籍逐日表更细」。
 */
function renderYoushenRow(info) {
  const Y = ENGINE.Youshen;
  const fallback = () =>
    `<div class="eg-youshen"><h3 class="eg-section__title">游神方位避忌 <small>日游神 · 鹤神 · 文化层通例推演</small></h3>` +
    `<div class="empty-state">日游神/鹤神引擎未加载或缺少日期信息，相关避忌暂不可用（其余功能不受影响）。</div></div>`;
  if (!Y || typeof Y.dayGzIndex !== 'function' || typeof Y.riyouPosition !== 'function' ||
      typeof Y.heshenPosition !== 'function' || typeof Y.avoidAdvice !== 'function') return fallback();
  try {
    const d = parseDate(state.selectedDate);
    const idx = Y.dayGzIndex(d.getFullYear(), d.getMonth() + 1, d.getDate());
    const riyou = Y.riyouPosition(idx);
    const heshen = Y.heshenPosition(idx);
    const affairLabel = affairName(state.affairId);
    const riyouAdv = Y.avoidAdvice(riyou, affairLabel);
    const heshenAdv = Y.avoidAdvice(heshen, affairLabel);
    const badge = (loc) => {
      const cls = /出游/.test(String(loc || '')) ? 'eg-youshen__badge--out' : 'eg-youshen__badge--in';
      return `<span class="eg-youshen__badge ${cls}">${esc(loc || '—')}</span>`;
    };
    const adviceLine = (label, adv) => {
      const avoid = Array.isArray(adv && adv.avoid) ? adv.avoid : [];
      return `<div class="eg-youshen__advice"><strong>${esc(label)}：</strong>` +
        (avoid.length ? `<span class="eg-youshen__avoid">忌抵/犯 ${esc(avoid.join('、'))}</span> ` : '') +
        `<span class="eg-youshen__note">${esc((adv && adv.note) || '')}</span></div>`;
    };
    return `<div class="eg-youshen">` +
      `<h3 class="eg-section__title">游神方位避忌 <small>日游神 · 鹤神 · 文化层通例推演</small></h3>` +
      `<div class="eg-youshen__grid">` +
        `<div class="eg-youshen__cell">` +
          `<div class="eg-youshen__head"><span class="eg-youshen__name">日游神</span>${badge(riyou.location)}</div>` +
          `<div class="eg-youshen__fang">所在方位：<strong>${esc(riyou.modern || '—')}</strong>${riyou.fang && riyou.fang !== riyou.modern ? `（${esc(riyou.fang)}）` : ''}</div>` +
          adviceLine('安床忌抵日游神方', riyouAdv) +
          `<p class="eg-youshen__src">出处：${esc(riyou.source || '')}</p>` +
        `</div>` +
        `<div class="eg-youshen__cell">` +
          `<div class="eg-youshen__head"><span class="eg-youshen__name">鹤神</span>${badge(heshen.location)}</div>` +
          `<div class="eg-youshen__fang">所在方位：<strong>${esc(heshen.modern || '—')}</strong>${heshen.fang && heshen.fang !== heshen.modern ? `（${esc(heshen.fang)}）` : ''}</div>` +
          adviceLine('出行忌犯鹤神方', heshenAdv) +
          `<p class="eg-youshen__src">出处：${esc(heshen.source || '')}</p>` +
        `</div>` +
      `</div>` +
      `<p class="eg-youshen__boundary">按通例逐日推演，古籍逐日表更细；民俗文化层，不作现实决策依据。</p>` +
    `</div>`;
  } catch (e) {
    console.warn('日游神/鹤神方位渲染失败', e);
    return `<div class="eg-youshen"><h3 class="eg-section__title">游神方位避忌 <small>日游神 · 鹤神 · 文化层通例推演</small></h3>` +
      `<div class="empty-state">日游神/鹤神方位计算失败：${esc(e.message || String(e))}</div></div>`;
  }
}

/**
 * 日课执行指南：选好日后，何时做 / 朝哪做 / 注意什么 / 失误如何补救。
 * 引擎或数据缺失时优雅降级；兼容引擎既有嵌套结构（hours/directions/...）与扁平字段（bestHours/avoidHours）。
 */
function renderExecutionGuide(info, ss) {
  const box = $('#executionGuideContent');
  const badge = $('#executionGuideBadge');
  if (!box) return;
  const G = ENGINE.ExecutionGuide;
  // 一句话说明（固定文案，符合需求 1），引擎/数据缺失也展示
  const intro = '选好日后，何时做、朝哪做、注意什么、失误如何补救。';
  const lead = (summary) =>
    `<div class="eg-lead">` +
      `<p class="eg-lead__summary">${esc(summary || '日课执行指南暂不可用，请在引擎与数据就绪后重试。')}</p>` +
      `<p class="eg-lead__desc">${intro}</p>` +
    `</div>`;
  const degrade = (msg, tag) => {
    // 即便执行指南主引擎/历法引擎缺失，游神方位避忌仍可按日期独立渲染（只依赖日期，各自优雅降级）
    box.innerHTML = lead('') + `<div class="empty-state">${esc(msg)}</div>` + renderYoushenRow(info);
    if (badge) { badge.textContent = tag || '不可用'; badge.className = 'tag'; }
  };

  if (!G || typeof G.build !== 'function') {
    degrade('执行指南引擎未加载；其余功能不受影响。', '不可用');
    return;
  }
  if (!info) {
    degrade('缺少日课信息，暂无法生成执行指南。', '待日课');
    return;
  }

  // 组装 ctx：奇门盘按时支起局（文化层简化），供吉方参考；引擎缺失则返回 null 走降级
  let qimenPan = null;
  try {
    if (ENGINE.Qimen && typeof ENGINE.Qimen.paiPan === 'function' && DATA.qimenTables) {
      const d = parseDate(state.selectedDate);
      const term = info.jieqi ? (typeof info.jieqi === 'string' ? info.jieqi : info.jieqi.name) : '冬至';
      qimenPan = ENGINE.Qimen.paiPan({ termName: term, year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), hour: 2 });
    }
  } catch (e) { console.warn('执行指南取奇门盘失败（已跳过）', e); qimenPan = null; }

  const opts = {
    ...engineOptions(),
    shichenEngine: ENGINE.Shichen,
    qimenEngine: ENGINE.Qimen,
    qimenPan,
  };
  const ctx = {
    dayInfo: info,
    shenshaList: ss || [],
    affairName: affairName(state.affairId),
    category: currentAffairCategory(),
    tables: { qimen: DATA.qimenTables, fangwei: DATA.fangweiTables, executionGuide: DATA.executionGuide },
    qimenPan,
    options: opts,
  };

  let r;
  try {
    r = G.build(ctx);
    if (!r || typeof r !== 'object') throw new Error('引擎返回空结果');
  } catch (e) {
    console.warn('日课执行指南渲染失败', e);
    const em = /注入|loadGuide|尚未加载/.test(String(e.message || '')) ? '执行指南数据表未加载，相关建议暂不可用。' : '执行指南计算失败：' + esc(e.message || String(e));
    degrade(em, '异常');
    return;
  }

  // 归一化字段：优先需求给的扁平字段，兼容引擎已有的嵌套结构
  const hours = r.hours || {};
  const best = Array.isArray(r.bestHours) ? r.bestHours : (Array.isArray(hours.best) ? hours.best : []);
  const avoid = Array.isArray(r.avoidHours) ? r.avoidHours : (Array.isArray(hours.avoid) ? hours.avoid : []);
  const dirBest = Array.isArray(r.directions && r.directions.best) ? r.directions.best : [];
  const dirAvoid = Array.isArray(r.directions && r.directions.avoid) ? r.directions.avoid : [];
  const prec = r.precautions || {};
  const doList = Array.isArray(prec.do) ? prec.do : [];
  const dontList = Array.isArray(prec.dont) ? prec.dont : [];
  const remedies = r.remedies || {};
  const summary = r.summary || '';
  const boundary = r.boundary || (typeof G.boundaryNote === 'function' ? G.boundaryNote() : '');

  // 时辰小工具：评分徽章 + 是否吉
  const verdictKind = (v) => /凶|忌|避/.test(String(v || '')) ? 'bad' : /吉|宜/.test(String(v || '')) ? 'good' : '';

  // 从时辰名里取出地支（兼容「辰时」「辰时 07–09」「辰」等写法），取不到则不显示时间
  const hourTermOf = (name) => {
    const m = /([子丑寅卯辰巳午未申酉戌亥])/.exec(String(name || ''));
    return m ? m[1] + '时' : '';
  };

  const bestHtml = best.length ? best.slice(0, 3).map((h, i) => {
    const obj = h && typeof h === 'object' ? h : { name: String(h) };
    const name = obj.name || ((obj.zhi || '') + '时') || '时辰';
    const gz = obj.ganzhi ? `<span class="eg-hour__gz">${esc(obj.ganzhi)}</span>` : '';
    const score = obj.score != null ? `<span class="eg-hour__score">${esc(obj.score)} 分</span>` : '';
    const rank = `<span class="eg-hour__rank">Top ${i + 1}</span>`;
    // 每条最佳时辰旁显示几点几分（PlainTerms.hour → modern，如 07:00–09:00（辰时））
    const ht = hourTermOf(obj.zhi ? String(obj.zhi) : name);
    const hInfo = ht ? plainHour(ht) : null;
    const timeStr = hInfo && hInfo.modern && hInfo.modern !== ht ? hInfo.modern : '';
    return `<details class="eg-hour">` +
      `<summary class="eg-hour__head"><span><span class="eg-hour__name">${esc(plainText(name))}</span>${timeStr ? `<span class="eg-hour__time">${esc(timeStr)}</span>` : ''}${gz}</span>${score}</summary>` +
      `<div class="eg-hour__body">` +
        (obj.verdict ? `${rank}<span class="tag ${verdictKind(obj.verdict) === 'bad' ? 'tag--bad' : 'tag--good'}">${esc(obj.verdict)}</span>` : rank) +
        (timeStr && hInfo.detail ? `<p class="eg-hour__time-detail">${esc(hInfo.detail)}</p>` : '') +
        (obj.reason ? `<p class="eg-hour__reason">${esc(plainText(obj.reason))}</p>` : '') +
        (obj.source ? `<p class="eg-hour__source">出处：${esc(obj.source)}</p>` : '') +
      `</div></details>`;
  }).join('') : '<div class="empty-state">暂无显著最佳时辰。</div>';

  const avoidHtml = avoid.length
    ? avoid.map((h) => {
        const obj = h && typeof h === 'object' ? h : { name: String(h) };
        const nm = obj.name || ((obj.zhi || '') + '时') || '时辰';
        const ht = hourTermOf(obj.zhi ? String(obj.zhi) : nm);
        const hInfo = ht ? plainHour(ht) : null;
        const timeStr = hInfo && hInfo.modern && hInfo.modern !== ht ? hInfo.modern : '';
        return `<span class="eg-avoid__item">${esc(plainText(nm))}${timeStr ? ` <span class="eg-avoid__time">${esc(timeStr)}</span>` : ''}${obj.score != null ? ` <span class="eg-avoid__score">(${esc(obj.score)}分)</span>` : ''}</span>`;
      }).join('')
    : '暂无';

  const dirHtml = (list, kind) => list.length ? list.map((d) => {
    const obj = d && typeof d === 'object' ? d : { fang: String(d) };
    const fang = String(obj.fang || '未注明');
    const dInfo = plainDirection(fang);
    // 白话方位：现代方位 + 原术语（如「正北方（子山）」）；引擎缺失/无法识别时保留原文
    const modern = dInfo.modern && dInfo.modern !== fang ? dInfo.modern : '';
    return `<div class="eg-dir-item">` +
      `<div class="eg-dir-item__fang">${esc(fang)}</div>` +
      (modern ? `<div class="eg-dir-item__plain">白话方位：${esc(modern)}</div>` : '') +
      (obj.reason ? `<p class="eg-dir-item__reason">${esc(plainText(obj.reason))}</p>` : '') +
      (obj.source ? `<p class="eg-dir-item__source">出处：${esc(obj.source)}</p>` : '') +
    `</div>`;
  }).join('') : '<p class="hint" style="margin:0">暂无。</p>';
  const bestDirHtml = dirHtml(dirBest, 'best');
  const avoidDirHtml = dirHtml(dirAvoid, 'avoid');

  const precList = (list, cls) => list.length
    ? `<ul class="eg-prec-list eg-prec-list--${cls}">` + list.map((it) =>
        `<li>${esc(it && typeof it === 'object' ? (it.text || it.note || it.title || '') : it)}</li>`).join('') + `</ul>`
    : '<p class="hint" style="margin:0">暂无。</p>';

  // 补救小节：level 徽章 + steps 编号列表 + note
  const remedyItems = [
    ['missedHour', '错过吉时'],
    ['wrongDirection', '误犯凶方'],
    ['tabooDay', '误用凶日'],
  ];
  const levelClass = (lv) => /高|严重|强|bad/.test(String(lv || '')) ? 'high'
    : /中|warn|注意/.test(String(lv || '')) ? 'mid' : '';
  const remediesHtml = remedyItems.map(([key, title]) => {
    const item = remedies[key];
    if (!item) return '';
    const obj = item && typeof item === 'object' ? item : { note: String(item) };
    const level = obj.level || obj.severity || '';
    const steps = Array.isArray(obj.steps) ? obj.steps : [];
    return `<details class="eg-remedy">` +
      `<summary class="eg-remedy__head"><span class="eg-remedy__title">${esc(title)}` +
        (level ? `<span class="eg-remedy__level ${levelClass(level) ? 'eg-remedy__level--' + levelClass(level) : ''}">${esc(level)}</span>` : '') +
      `</span></summary>` +
      `<div class="eg-remedy__body">` +
        (steps.length ? `<ol class="eg-remedy__steps">` + steps.map((s) =>
          `<li>${esc(s && typeof s === 'object' ? (s.text || s.note || '') : s)}</li>`).join('') + `</ol>` : '') +
        (obj.note ? `<p class="eg-remedy__note">${esc(obj.note)}</p>` : '') +
      `</div></details>`;
  }).join('');

  box.innerHTML =
    lead(summary) +
    // 1. 最佳时辰（Top3 + 避忌时辰）
    `<section class="eg-section"><h3 class="eg-section__title">最佳时辰 <small>Top3 · 点击展开理由</small></h3>` +
      `<div class="eg-hours">${bestHtml}</div>` +
      `<div class="eg-avoid"><span class="eg-avoid__label">避忌时辰：</span>${avoidHtml}</div>` +
    `</section>` +
    // 2. 宜向忌方 两栏
    `<section class="eg-section"><h3 class="eg-section__title">宜向忌方 <small>方位 · 理由 · 出处</small></h3>` +
      `<div class="eg-dir-grid">` +
        `<div class="eg-dir-col eg-dir-col--best"><p class="eg-dir-col__title">宜向</p>${bestDirHtml}</div>` +
        `<div class="eg-dir-col eg-dir-col--avoid"><p class="eg-dir-col__title">忌方</p>${avoidDirHtml}</div>` +
      `</div></section>` +
    // 2b. 协纪第三轮：游神方位避忌（宜向忌方下方新增一行）
    renderYoushenRow(info) +
    // 3. 注意事项与禁忌（按事项分类）
    `<section class="eg-section"><h3 class="eg-section__title">注意事项与禁忌 <small>按事项分类</small></h3>` +
      `<div class="eg-prec-grid">` +
        `<div class="eg-prec-col eg-prec-col--do"><p class="eg-prec-col__title">宜</p>${precList(doList, 'do')}</div>` +
        `<div class="eg-prec-col eg-prec-col--dont"><p class="eg-prec-col__title">忌</p>${precList(dontList, 'dont')}</div>` +
      `</div>` +
      (prec.note ? `<p class="eg-prec-note">${esc(prec.note)}</p>` : '') +
    `</section>` +
    // 4. 失误补救（三个可折叠小节 + 醒目提示）
    `<section class="eg-section"><h3 class="eg-section__title">失误补救 <small>错过吉时 · 误犯凶方 · 误用凶日</small></h3>` +
      (remediesHtml ? `<div class="eg-remedies">${remediesHtml}</div>` : '<div class="empty-state">暂无补救条目。</div>') +
      `<p class="eg-remedy-alert"><strong>补救为民俗心理安抚层，重大损失请走现实途径</strong>补救仅为心理安抚与文化层建议，不承诺确定性效果；涉及法律、医疗、工程等重大损失，请通过现实途径处理。</p>` +
    `</section>` +
    (boundary ? `<p class="eg-boundary">边界：${esc(boundary)}</p>` : '');

  if (badge) {
    const n = best.length;
    badge.textContent = n ? `${n} 个吉时` : '已生成';
    badge.className = 'tag';
  }
}

/** 精准应期缺失时的固定口径声明（前端保底，与引擎 note 并列呈现） */
const YQ_PRECISION_CAVEAT = '时辰为民俗文化层推测，非确定性预测；节气为节时月将取相邻中气为简化口径。';

/**
 * 精准时辰窗口（YingqiPrecision）渲染：在原有粗应期下方追加「精准时辰窗口」区。
 * 调 preciseWindows({dayInfo, shenshaList, termName, affairName})，
 * 用 affairTiming 给最佳/避忌摘要，用 describe 把粗断语升级为精确描述。
 * 引擎缺失或调用失败一律优雅降级，不影响原有粗应期展示。
 */
function renderYingqiPrecision(info, ss, coarseItems) {
  const box = $('#yingqiContent');
  if (!box || !info) return '';
  const P = ENGINE.YingqiPrecision;
  if (!P || typeof P.preciseWindows !== 'function') {
    return '<div class="empty-state">精准应期引擎未加载；粗应期仍可参考。</div>';
  }
  const affair = affairName(state.affairId);
  const termName = (info.jieqi && info.jieqi.name) || '';
  try {
    const r = P.preciseWindows({ dayInfo: info, shenshaList: ss || [], termName, affairName: affair });
    const windows = Array.isArray(r && r.windows) ? r.windows : [];
    let best = null, avoid = null;
    if (typeof P.affairTiming === 'function') {
      try { best = P.affairTiming(affair, windows, null); } catch (e) { console.warn('事项应期摘要失败', e); }
    }
    // 首选窗口：摘要里点名的应事/高置信窗口；否则取第一个非避忌窗口
    const primary = windows.find((w) => w.type === '应事窗口' && w.confidence === '高')
      || windows.find((w) => w.type !== '避忌时辰') || null;
    const clsOf = (w) => w.type === '避忌时辰' ? 'avoid'
      : (w.type === '应事窗口' || w.type === '贵人时' || w.type === '吉时窗口') ? 'good' : '';
    const rows = windows.length ? windows.map((w) => {
      const isPrimary = primary && w === primary;
      return `<div class="yqp-win yqp-win--${esc(clsOf(w))}${isPrimary ? ' yqp-win--primary' : ''}">` +
        `<div class="yqp-win__head">` +
          `<span class="tag ${clsOf(w) === 'avoid' ? 'tag--bad' : 'good' === clsOf(w) ? 'tag--good' : ''}">${esc(w.type || '时辰窗口')}</span>` +
          `<strong class="yqp-win__time">${esc(w.from || '')}–${esc(w.to || '')}</strong>` +
          `<span class="yqp-win__zhi">${esc(w.zhi || '')}时</span>` +
          (isPrimary ? '<span class="tag yqp-win__first">首选</span>' : '') +
        `</div>` +
        `<div class="yqp-win__reason">${esc(w.reason || '')}</div>` +
        `<div class="yqp-win__meta"><span class="yqp-win__conf yqp-win__conf--${esc(w.confidence === '高' ? 'high' : w.confidence === '中' ? 'mid' : 'low')}">置信 ${esc(w.confidence || '—')}</span>` +
          `<span class="yqp-win__source">${esc(w.source || '')}</span></div>` +
        (w.crossDay ? `<div class="yqp-win__note">${esc(w.note || '子时跨日，请结合真太阳时。')}</div>` : '') +
      `</div>`;
    }).join('') : '<div class="empty-state">本日无可用时辰窗口。</div>';

    // 断语升级：把粗应期条目中的「三日内」等短语替换为精确时辰描述
    let upgraded = '';
    if (typeof P.describe === 'function' && Array.isArray(coarseItems) && coarseItems.length) {
      const texts = coarseItems.map((it) => {
        const o = it && typeof it === 'object' ? it : { note: it };
        return [o.when, o.note, o.trigger].filter(Boolean).join('：');
      }).filter(Boolean);
      if (texts.length) {
        try {
          const s = P.describe(texts.join('；'), r);
          if (s && s !== texts.join('；')) upgraded = String(s);
        } catch (e) { console.warn('断语升级失败，保留原文', e); }
      }
    }

    return `<section class="yqp-block">` +
      `<h3 class="yqp-title">精准时辰窗口 <small>时辰为民俗文化层推测，非确定性预测</small></h3>` +
      (r.date || r.dayGanzhi ? `<p class="yqp-head">${esc(r.date || '')}${r.dayGanzhi ? ' · ' + esc(r.dayGanzhi) + '日' : ''}${termName ? ' · ' + esc(termName) + '（月将取相邻中气）' : ''}</p>` : '') +
      (r.summary ? `<p class="yqp-summary">${esc(r.summary)}</p>` : '') +
      `<div class="yqp-list">${rows}</div>` +
      (best ? `<div class="yqp-affair"><strong>${esc(affair || '通用')}事项摘要：</strong>${esc(best.note || '')}</div>` : '') +
      (upgraded ? `<div class="yqp-upgrade"><span class="yqp-upgrade__label">断语精确化</span><div class="yqp-upgrade__text">${esc(upgraded)}</div></div>` : '') +
      `<p class="yingqi-boundary">边界：${esc(YQ_PRECISION_CAVEAT)}${r.note ? ' ' + esc(r.note) : ''}</p>` +
    `</section>`;
  } catch (e) {
    console.warn('精准应期计算失败', e);
    return '<div class="empty-state">精准时辰窗口计算失败：' + esc(e.message || String(e)) + '；粗应期仍可参考。</div>';
  }
}

/** 第十批：应期推断卡片（非确定性预测；引擎/命主/日课缺失时优雅降级） */
function renderYingqi(info) {
  const box = $('#yingqiContent');
  const badge = $('#yingqiBadge');
  if (!box) return;
  const Y = ENGINE.Yingqi;
  const chart = (state.cache.birthCharts || [])[0] || state.cache.birthChart || (state.cache.birthCharts || [])[1] || null;
  const ss = info ? getShensha(info) : [];
  if (!Y || typeof Y.inferYingqi !== 'function') {
    box.innerHTML = '<div class="empty-state">应期推断引擎未加载；其余功能不受影响。</div>' +
      (info ? renderYingqiPrecision(info, ss, []) : '');
    if (badge) badge.textContent = '不可用';
    return;
  }
  if (!info || !chart) {
    box.innerHTML = '<div class="empty-state">请在「择日」步骤④填写命主出生信息并重新择日，再查看应期推断。</div>' +
      (info ? renderYingqiPrecision(info, ss, []) : '');
    if (badge) badge.textContent = '待命主';
    return;
  }
  try {
    const r = Y.inferYingqi(info, chart, engineOptions());
    const items = Array.isArray(r && r.items) ? r.items : [];
    const kinds = { 近期: 'near', 中期: 'mid', 远期: 'far' };
    box.innerHTML =
      `<p class="yingqi-warn">非确定性预测：以下为民俗文化层的象征性推演，不承诺具体事件或发生时间，不构成现实决策依据。</p>` +
      (r && r.summary ? `<p class="yingqi-summary">${esc(r.summary)}</p>` : '') +
      (items.length ? items.map((it) => {
        const obj = it && typeof it === 'object' ? it : { note: it };
        const type = String(obj.type || '');
        const kind = Object.keys(kinds).find((k) => type.includes(k));
        return `<div class="yingqi-item${kind ? ' yingqi-item--' + kinds[kind] : ''}">` +
          `<div class="yingqi-item__head"><span class="tag">${esc(type || '应期')}</span>` +
          (obj.when ? `<strong>${esc(obj.when)}</strong>` : '') + `</div>` +
          (obj.trigger ? `<div class="yingqi-item__line"><span>触发：</span>${esc(obj.trigger)}</div>` : '') +
          (obj.note ? `<div class="yingqi-item__line"><span>说明：</span>${esc(obj.note)}</div>` : '') +
          (obj.source ? `<div class="yingqi-item__source">出处：${esc(obj.source)}</div>` : '') +
        `</div>`;
      }).join('') : '<div class="empty-state">暂无可展示的应期条目。</div>') +
      (r && r.boundary ? `<p class="yingqi-boundary">边界：${esc(r.boundary)}</p>` : '') +
      renderYingqiPrecision(info, ss, items);
    if (badge) badge.textContent = items.length ? `${items.length} 条` : '无条目';
  } catch (e) {
    console.warn('应期推断失败', e);
    box.innerHTML = '<div class="empty-state">应期推断失败：' + esc(e.message || String(e)) + '</div>' +
      renderYingqiPrecision(info, ss, []);
    if (badge) badge.textContent = '失败';
  }
}

/** 第十批：日详情造命相关处展示调候通关修正 */
function renderTiaohouForDay(info) {
  const chart = (state.cache.birthCharts || [])[0] || state.cache.birthChart || null;
  if (!chart) return '';
  const ys = ENGINE.Zaoming && ENGINE.Zaoming.takeYongshen ? ENGINE.Zaoming.takeYongshen(chart) : null;
  return renderTiaohouHTML(chart, ys, false);
}

function shenshaGroup(s) {
  const cat = String(s.category || '');
  const name = String(s.name || '');
  if (/方位|方$|三煞|五黄|太岁|岁破/.test(cat + name)) return 'direction';
  if (/吉|贵|德|合|生气|天喜|文昌/.test(String(s.auspicious || ''))) return 'auspicious';
  if (/凶|忌|煞|破|刃/.test(String(s.auspicious || ''))) return 'inauspicious';
  return 'all';
}

/* ------------------------------------------------------------------ 第十一批：神煞主事/强度/化解（引擎缺失时优雅降级） */

/** 当前事项分类：事项表里的 category 字段；无事项时为空串 */
function currentAffairCategory() {
  const a = DATA.affairs.find((x) => x.id === state.affairId);
  return a && a.category ? String(a.category) : '';
}

/** ShenshaDetail 是否可用（必须存在 annotate 方法） */
function hasShenshaDetail() {
  const D = ENGINE.ShenshaDetail;
  return Boolean(D && typeof D.annotate === 'function');
}

/** 取带主事领域/强度/化解标注的神煞列表；失败时原样返回 */
function annotatedShensha(ss, category) {
  if (!hasShenshaDetail()) return ss;
  try {
    const out = ENGINE.ShenshaDetail.annotate(ss, category);
    return Array.isArray(out) ? out : ss;
  } catch (e) { console.warn('神煞主事标注失败，维持原样', e); return ss; }
}

/** 强度 → 色标类名：大=朱砂红、中=橙、小=灰、吉神=绿 */
function intensityClass(s) {
  const raw = String((s && (s.intensity != null ? s.intensity : s.level)) || '').trim();
  let cls = 'ss-intensity--small'; // 小=灰（默认）
  if (/吉|大吉/.test(raw)) cls = 'ss-intensity--good'; // 吉神=绿
  else if (/大|强|重/.test(raw)) cls = 'ss-intensity--big'; // 大=朱砂红
  else if (/中/.test(raw)) cls = 'ss-intensity--mid'; // 中=橙
  return cls;
}

/** 渲染神煞卡片顶部摘要（大/中/小、相关条数、前两条 advice） */
function renderShenshaSummary(ss, category) {
  const box = $('#shenshaSummary');
  if (!box) return;
  if (!hasShenshaDetail() || typeof ENGINE.ShenshaDetail.summary !== 'function') {
    box.hidden = true; box.innerHTML = '';
    return;
  }
  try {
    const sum = ENGINE.ShenshaDetail.summary(ss, category);
    if (!sum || typeof sum !== 'object') { box.hidden = true; box.innerHTML = ''; return; }
    const n = (v) => Number.isFinite(Number(v)) ? Number(v) : 0;
    const advice = Array.isArray(sum.advice) ? sum.advice.slice(0, 2).filter(Boolean) : [];
    let html = `<div class="ss-summary__counts">大煞 ${n(sum.big)} / 中煞 ${n(sum.mid)} / 小煞 ${n(sum.small)}，与本事项相关 ${n(sum.relevantCount)} 条</div>`;
    if (advice.length) html += `<div class="ss-summary__advice">${advice.map((a) => `<div class="ss-summary__advice-item">${esc(a)}</div>`).join('')}</div>`;
    if (advice.length === 0 && n(sum.relevantCount) === 0 && n(sum.big) + n(sum.mid) + n(sum.small) === 0) {
      box.hidden = true; box.innerHTML = ''; return;
    }
    box.hidden = false; box.innerHTML = html;
  } catch (e) {
    console.warn('神煞摘要计算失败', e); box.hidden = true; box.innerHTML = '';
  }
}

/** 渲染单条神煞 details 内的主事领域/强度/化解三行 */
function shenshaDetailRows(s) {
  if (!hasShenshaDetail()) return '';
  const d = (v) => v == null || v === '' ? '—' : esc(v);
  const domains = Array.isArray(s.domains) ? s.domains.join('、') : s.domains;
  const governs = Array.isArray(s.governs) ? s.governs.join('、') : s.governs;
  const resolve = Array.isArray(s.resolve) ? s.resolve.join('、') : s.resolve;
  const cls = intensityClass(s);
  const rel = s.relevant === true ? '<span class="ss-detail__relevant">与本事项相关</span>' : '';
  return `<div class="ss-detail">` +
    `<div class="ss-detail__row"><span class="ss-detail__k">主事领域</span><span class="ss-detail__v">${d(domains)}${rel}</span></div>` +
    `<div class="ss-detail__row"><span class="ss-detail__k">影响强度</span><span class="ss-detail__v"><span class="ss-intensity ${cls}">${d(s.intensity)}</span>${s.governs ? `<span class="ss-detail__governs">（${d(governs)}）</span>` : ''}</span></div>` +
    `<div class="ss-detail__row"><span class="ss-detail__k">化解方式</span><span class="ss-detail__v">${d(resolve)}</span></div>` +
    (s.note ? `<div class="ss-detail__row ss-detail__note"><span class="ss-detail__k">备注</span><span class="ss-detail__v">${d(s.note)}</span></div>` : '') +
    `</div>`;
}

/** 建除民间歌诀 + 月将 + 七曜值日（文化层，附考据校订） */
function renderFolkWisdom(info) {
  const box = $('#folkWisdom');
  if (!box || !info) return;
  let html = '';
  // 1. 建除民间歌诀
  const jsName = info.jianshu && (info.jianshu.name || info.jianshu);
  const guju = (DATA.jianshuGujue || []).find((x) => x.name === jsName);
  if (guju) {
    html += `<div class="fw-item">` +
      `<div class="fw-item__head"><strong>${esc(guju.name)}日 · ${esc(guju.folkVerse)}</strong>` +
      (guju.extremeTaboo ? '<span class="tag tag--bad">民间极忌</span>' : '') + `</div>` +
      `<div class="fw-item__body">${esc(guju.folkMeaning)}</div>` +
      `<div class="fw-item__meta">宜：${esc((guju['宜'] || []).join('、'))}<br>忌：${esc((guju['忌'] || []).join('、'))}</div>` +
      `<details class="fw-note"><summary>考据校订</summary><p>${esc(guju.correctionNote)}</p><p class="fw-note__src">出处：${esc(guju.source)}</p></details>` +
      `</div>`;
  }
  // 2. 月将（按农历月）
  const YJ = ENGINE.Yuejiang;
  const lm = info.lunar || {};
  if (YJ && typeof YJ.yuejiangOfMonth === 'function' && lm.month) {
    try {
      const yj = YJ.yuejiangOfMonth(lm.month);
      if (yj && typeof yj === 'object') {
        html += `<div class="fw-item">` +
          `<div class="fw-item__head"><strong>${esc(yj.name)}（${esc(yj.alias || yj.zhi || '')}）· ${lm.monthCN || (lm.month + '月')}月将</strong></div>` +
          `<div class="fw-item__body">${esc(yj.nature || yj.note || '')}</div>` +
          `<div class="fw-item__meta">${esc(yj.source || '')}</div>` +
          (typeof YJ.evaluateWithJianshu === 'function'
            ? (() => { const ev = YJ.evaluateWithJianshu(lm.month, jsName, affairName(state.affairId)); return `<div class="fw-item__combo">与建除「${esc(jsName)}」配合：${esc(ev.verdict)}　${esc(ev.note || '')}</div>`; })()
            : '') +
          `</div>`;
      }
    } catch (e) { /* 月将渲染失败不影响其它 */ }
  }
  // 3. 七曜值日（按公历星期）
  const QZ = ENGINE.Qizheng;
  if (QZ && typeof QZ.yaoOfWeekday === 'function') {
    try {
      const dt = parseDate(info.solar.iso);
      const yao = QZ.yaoOfWeekday(dt.getDay());
      if (yao && typeof yao === 'object') {
        html += `<div class="fw-item">` +
          `<div class="fw-item__head"><strong>${esc(yao.name || yao.yao || '')}曜值日</strong>　<small>${esc(yao.weekday || '')}</small></div>` +
          `<div class="fw-item__body">${esc(yao.note || '')}</div>` +
          `<div class="fw-item__meta">${esc(yao.source || '')}</div>` +
          `</div>`;
      }
    } catch (e) { /* 七曜渲染失败不影响其它 */ }
  }
  if (QZ && typeof QZ.boundaryNote === 'function') {
    html += `<p class="fw-boundary">${esc(QZ.boundaryNote())}</p>`;
  }
  box.innerHTML = html || '<div class="empty-state">民间口诀与星象数据未加载。</div>';
}

/** 渲染当日十二时辰吉凶（调用 Shichen 引擎） */
function renderShichen(info) {
  const box = $('#shichenGrid');
  if (!box) return;
  const S = ENGINE.Shichen;
  if (!S || typeof S.dayShichen !== 'function') {
    box.innerHTML = '<div class="empty-state">时辰吉凶引擎未加载。</div>';
    return;
  }
  try {
    const table = S.dayShichen(info);
    const kindOf = (v) => /大吉|吉/.test(v) ? 'good' : /凶|慎用/.test(v) ? 'bad' : '';
    box.innerHTML = table.map((s) => {
      const ev = (s.evidence || []).slice(0, 3).map((e) =>
        `<div class="shichen-ev"><span class="tag ${e.verdict === '凶' ? 'tag--bad' : e.verdict === '吉' ? 'tag--good' : ''}">${esc(e.verdict)}</span> ${esc(e.rule)}</div>`).join('');
      return `<details class="shichen-cell shichen-cell--${kindOf(s.verdict) || 'flat'}">` +
        `<summary class="shichen-cell__head">` +
          `<span class="shichen-cell__name">${esc(s.name)}</span>` +
          `<span class="shichen-cell__hours">${esc(s.hours)}</span>` +
          `<span class="shichen-cell__gz">${esc(s.ganzhi ? s.ganzhi.name : '')}</span>` +
          `<span class="tag ${kindOf(s.verdict) ? 'tag--' + kindOf(s.verdict) : ''}">${esc(s.verdict)} ${esc(s.score)}</span>` +
        `</summary>` +
        `<div class="shichen-cell__body">${ev || '<div class="hint">无显著吉凶神煞</div>'}` +
        `<div class="shichen-cell__sum">${esc(s.summary || '')}</div></div>` +
      `</details>`;
    }).join('');
  } catch (e) {
    console.warn('时辰吉凶渲染失败', e);
    box.innerHTML = '<div class="empty-state">时辰吉凶计算失败：' + esc(e.message || String(e)) + '</div>';
  }
  // 协纪第三轮：时辰宜忌精表折叠区（文化层推演，非古籍逐时原文）
  renderHourTablePrecision($('#hourTableWrapDay'), info, state.affairId);
  // 协纪卷九：时神测算折叠区（文化层，各书起例有异，非唯一权威）
  renderShichenJiuxing($('#jiuxingWrapDay'), info);
}

/* ------------------------------------------------------------------ 日课体用与制煞（旺相休囚 · 制煞专家 · 天克地冲） */

/** 命主年柱干支：优先取 cache.birthCharts[0]，兼容 birthChart，字符串/对象均可 */
function lifeYearGanzhiOf(chart) {
  const g = chart && (chart.ganzhi || chart);
  if (!g) return '';
  const y = g.year != null ? g.year : (g.nian != null ? g.nian : null);
  if (y == null) return '';
  if (typeof y === 'string') { const m = /[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]/.exec(y); return m ? m[0] : ''; }
  if (typeof y === 'object') return pillarName(y).slice(0, 2);
  return '';
}

/** 当日凶煞名集合：auspicious 含凶，或 scope 含方（方位煞）；按神煞名去重 */
function inauspiciousShaNames(ss) {
  const out = [];
  const seen = new Set();
  (Array.isArray(ss) ? ss : []).forEach((s) => {
    const name = String((s && (s.name || s.id)) || '').trim();
    if (!name || seen.has(name)) return;
    const auspicious = String((s && s.auspicious) || '');
    const scope = String((s && s.scope) || '');
    if (/凶/.test(auspicious) || /方/.test(scope)) { seen.add(name); out.push(name); }
  });
  return out;
}

/** 旺相休囚块：调 Wangxiang.evaluate(日干, 月支)；引擎缺失优雅降级 */
function renderTiyongWangxiang(info) {
  const W = ENGINE.Wangxiang;
  const g = info && info.ganzhi || {};
  const dayGan = g.day && (g.day.gan != null ? g.day.gan : pillarName(g.day).slice(0, 1));
  const monthZhi = g.month && (g.month.zhi != null ? g.month.zhi : pillarName(g.month).slice(-1));
  if (!W || typeof W.evaluate !== 'function' || !dayGan || !monthZhi) {
    return '<div class="ty-na">旺相休囚：' + (!W || typeof W.evaluate !== 'function' ? '引擎未加载' : '日干/月支信息不全') + '，此项暂不可用。</div>';
  }
  let r;
  try { r = W.evaluate(dayGan, monthZhi); }
  catch (e) { console.warn('旺相休囚评估失败', e); return '<div class="ty-na">旺相休囚评估失败，此项暂不可用。</div>'; }
  if (!r || typeof r !== 'object') return '<div class="ty-na">旺相休囚引擎未返回结果，此项暂不可用。</div>';
  const kind = /吉/.test(String(r.verdict || '')) ? 'good' : /凶/.test(String(r.verdict || '')) ? 'bad' : '';
  const cls = kind === 'good' ? ' ty-wx--good' : kind === 'bad' ? ' ty-wx--bad' : '';
  return `<div class="ty-wx${cls}">` +
    `<div class="ty-wx__head"><strong>日干旺相：${esc(r.summary || `${dayGan}日于${monthZhi}月${r.state || ''}`)}</strong>` +
      (r.verdict ? `<span class="tag ${kind ? 'tag--' + kind : ''}">${esc(r.verdict)}</span>` : '') +
    `</div>` +
    `<p class="ty-wx__line">${esc(dayGan)}干于${esc(monthZhi)}月：<b>${esc(r.state || '—')}</b> · ${r.deLu ? '得禄' : '不得禄'} · ${esc(r.verdict || '中性')}（${esc(r.score != null ? r.score + '分' : '')}）</p>` +
    (r.note ? `<p class="ty-wx__meta">说明：${esc(r.note)}</p>` : '') +
    (r.source ? `<p class="ty-wx__meta">出处：${esc(r.source)}</p>` : '') +
  `</div>`;
}

/** 制煞三档块：调 Zhisha.strategy(凶煞名列表)，避红/制橙/不论灰，每条可展开制法 */
function renderTiyongZhisha(shaNames) {
  const Z = ENGINE.Zhisha;
  const ZONG = '总纲：大煞避之，中煞制之，小煞不必论。';
  if (!Z || typeof Z.strategy !== 'function' || !DATA.zhishaTables) {
    return `<p class="ty-zonggang"><strong>${ZONG}</strong></p>` +
      '<div class="ty-na">制煞专家引擎或数据未加载，制煞策略暂不可用；其余功能不受影响。</div>';
  }
  let st;
  try { st = Z.strategy(shaNames); }
  catch (e) { console.warn('制煞策略评估失败', e); return `<p class="ty-zonggang"><strong>${ZONG}</strong></p><div class="ty-na">制煞策略计算失败，此项暂不可用。</div>`; }
  if (!st || typeof st !== 'object') return `<p class="ty-zonggang"><strong>${ZONG}</strong></p><div class="ty-na">制煞引擎未返回结果，此项暂不可用。</div>`;
  const groups = [
    ['avoid', '宜避（大煞 / 不可制）', '避', 'bad'],
    ['control', '可制（中煞）', '制', 'warn'],
    ['ignore', '不论（小煞）', '略', '']
  ];
  const renderList = (key, label, tagText, tagCls) => {
    const items = Array.isArray(st[key]) ? st[key] : [];
    const cards = items.map((it) => {
      const methods = Array.isArray(it.methods) ? it.methods : [];
      const methodsHtml = methods.length
        ? `<ul class="ty-sha__methods">${methods.map((m) => `<li><strong>${esc(m.name || m.id || '制法')}</strong>${m.desc ? '：' + esc(m.desc) : ''}</li>`).join('')}</ul>`
        : '';
      const levelLabel = it.level === '不可制' ? '不可制' : (it.level ? it.level + '煞' : '');
      return `<details class="ty-sha ty-sha--${key}">` +
        `<summary class="ty-sha__head"><span class="ty-sha__name">${esc(it.name || '未命名')}</span>` +
          `<span class="ty-sha__head-right">${levelLabel ? `<span class="tag">${esc(levelLabel)}</span>` : ''}${tagText ? `<span class="tag ${tagCls === 'bad' ? 'tag--bad' : tagCls === 'warn' ? '' : ''}">${esc(tagText)}</span>` : ''}</span></summary>` +
        `<div class="ty-sha__body">` +
          (it.remedy ? `<p class="ty-sha__row"><b>制化：</b>${esc(it.remedy)}</p>` : '') +
          methodsHtml +
          (it.caution ? `<p class="ty-sha__row ty-sha__caution"><b>禁忌：</b>${esc(it.caution)}</p>` : '') +
          (it.source ? `<p class="ty-sha__source">出处：${esc(it.source)}</p>` : '') +
        `</div>` +
      `</details>`;
    }).join('');
    return `<div class="ty-group"><div class="ty-group__head">${esc(label)}<span class="ty-group__count">${items.length} 条</span></div>` +
      (cards ? `<div class="ty-group__list">${cards}</div>` : '<div class="ty-na">此项无。</div>') + `</div>`;
  };
  return `<p class="ty-zonggang"><strong>${ZONG}</strong></p>` +
    (st.summary ? `<p class="ty-wx__line">${esc(st.summary)}</p>` : '') +
    groups.map(([k, label, tag, cls]) => renderList(k, label, tag, cls)).join('') +
    (st.note ? `<p class="ty-wx__meta">策略要点：${esc(st.note)}</p>` : '');
}

/** 天克地冲块：取命主年柱干支，调 Tianke.check；无命主时明确不适用 */
function renderTiyongTianke(info) {
  const T = ENGINE.Tianke;
  const charts = (state.cache.birthCharts || []).slice();
  const single = state.cache.birthChart || null;
  if (!charts.length && single) charts.push(single);
  const lives = charts.map(lifeYearGanzhiOf).filter(Boolean);
  const dayGz = info && info.ganzhi && pillarName(info.ganzhi.day).slice(0, 2);
  const title = '<div class="ty-tk__head"><strong>天克地冲（命主 × 日课）</strong></div>';
  if (!lives.length) {
    return `<div class="ty-tk">${title}<p class="ty-tk__line">未指定命主，此项不适用。</p></div>`;
  }
  if (!T || typeof T.check !== 'function' || !DATA.tiankeTables || !dayGz) {
    return `<div class="ty-tk">${title}<p class="ty-tk__line">天克地冲引擎或数据未加载，此项暂不可用；其余功能不受影响。</p></div>`;
  }
  const rows = lives.map((life) => {
    try { return { life, r: T.check(life, dayGz) }; }
    catch (e) { console.warn('天克地冲判定失败', e); return { life, r: null }; }
  });
  const hit = rows.some((x) => x.r && x.r.isHit);
  const lines = rows.map(({ life, r }) => {
    if (!r) return `<p class="ty-tk__line">${esc(life)}命：判定失败。</p>`;
    return `<p class="ty-tk__line">${esc(life)}命：${r.isHit ? '命中忌日' : '未犯此忌'}（忌日 ${esc(r.tabooDay || '未收录')}，${esc(r.verdict || '平')}）。${esc(r.note || '')}</p>` +
      (r.source ? `<p class="ty-tk__meta">出处：${esc(r.source)}</p>` : '');
  }).join('');
  return `<div class="ty-tk${hit ? ' ty-tk--hit' : ''}">${title}` +
    (hit ? '<p class="ty-tk__line">命主犯天克地冲，宜避。</p>' : '') +
    lines + `</div>`;
}

/** 整卡渲染：任何一项异常都不影响其它项与页面其余部分 */
function renderTiyongCard(info, ss) {
  const box = $('#tiyongContent');
  const badge = $('#tiyongBadge');
  if (!box) return;
  const boundary = '民俗文化层，各书有异，原文待考，不构成现实决策依据。';
  const wxHtml = renderTiyongWangxiang(info);
  const zsHtml = renderTiyongZhisha(inauspiciousShaNames(ss));
  const tkHtml = renderTiyongTianke(info);
  box.innerHTML =
    `<div class="ty-title">一、日干旺相休囚 <small>协纪卷三十四 · 用日法</small></div>${wxHtml}` +
    `<div class="ty-title">二、制煞分级策略 <small>协纪卷三十四 · 利用二</small></div>${zsHtml}` +
    `<div class="ty-title">三、天克地冲 <small>协纪卷三十三 · 六十甲子忌日表</small></div>${tkHtml}` +
    `<p class="ty-boundary">${esc(boundary)}</p>`;
  if (badge) {
    const wx = ENGINE.Wangxiang;
    const T = ENGINE.Tianke;
    const hasWx = !!(wx && typeof wx.evaluate === 'function');
    const hasZs = !!(ENGINE.Zhisha && typeof ENGINE.Zhisha.strategy === 'function' && DATA.zhishaTables);
    const hasTk = !!(T && typeof T.check === 'function' && DATA.tiankeTables);
    const ready = [hasWx, hasZs, hasTk].filter(Boolean).length;
    badge.textContent = ready === 3 ? '3 项就绪' : ready ? `${ready}/3 项就绪` : '不可用';
    badge.className = 'tag' + (ready === 3 ? ' tag--good' : '');
  }
}

function renderDay() {
  const dateStr = state.selectedDate;
  const d = parseDate(dateStr);
  $('#dayHeaderDate').textContent = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  $('#dayHeaderSub').textContent = `日详情 · ${affairName(state.affairId)}`;
  const fav = state.favorites.some((f) => f.date === dateStr);
  $('#favoriteDayBtn').textContent = fav ? '★' : '☆';

  const info = getDayInfo(dateStr);
  // 日出日落方位：只依赖日期与档案经纬度，历法引擎缺失时仍能显示，故在 info 判空前调用
  renderSunriseCard(dateStr, info);
  if (!info) {
    $('#daySummary').innerHTML = '<div class="empty-state">引擎加载中或缺失，当日历法数据暂不可用。</div>';
    $('#shenshaList').innerHTML = '<div class="empty-state">神煞数据暂不可用。</div>';
    const sc0 = $('#shichenGrid'); if (sc0) sc0.innerHTML = '<div class="empty-state">时辰引擎未加载。</div>';
    renderHourTablePrecision($('#hourTableWrapDay'), null, state.affairId);
    renderShichenJiuxing($('#jiuxingWrapDay'), null);
    $('#dayEvidence').innerHTML = '<div class="empty-state">规则依据暂不可用。</div>';
    $('#whyPanel').innerHTML = '<p>引擎未就绪，无法生成证据链。</p>';
    const dashBox0 = $('#dashboardContent'), dashBadge0 = $('#dashboardBadge');
    if (dashBox0) dashBox0.innerHTML = '<div class="empty-state">决策仪表盘暂不可用：引擎未加载或缺少日课信息。</div>';
    if (dashBadge0) dashBadge0.textContent = '不可用';
    renderKesiDiagnosis(null, []);
    renderRiskAudit(null, []);
    renderExecutionGuide(null, []);
    renderRishenCard(dateStr);
    renderGeneralTaboo(dateStr);
    // 协纪卷四：厌建吉凶只依赖选中日期，历法引擎缺失时仍可评估
    renderJuan4Card(dateStr);
    // 协纪卷七/卷八：贵人吉时、修造择方只依赖日期（与历法引擎无关），照常渲染/降级
    renderGuirenCard(dateStr);
    renderXiuzaoCard(dateStr);
    renderYingqi(null);
    renderTiyongCard(null, []);
    renderExplanation();
    renderScenarioForecast(null, [], [], '', null);
    revokeDocPreviewUrl();
    const preview0 = $('#docPreview');
    if (preview0) preview0.innerHTML = '<div class="empty-state">日课信息暂不可用，无法出具文书。</div>';
    DOC_STATE.doc = null; DOC_STATE.text = '';
    return;
  }

  const g = info.ganzhi || {};
  $('#daySummary').innerHTML =
    `<div class="pillars">` +
      [['年柱', pillarName(g.year)], ['月柱', pillarName(g.month)], ['日柱', pillarName(g.day)], ['时柱', '未指定时辰']]
        .map(([k, v]) => `<div class="pillar"><div class="pillar__k">${k}</div><div class="pillar__v">${esc(v || '—')}</div></div>`).join('') +
    `</div>` +
    `<div class="kv-grid">` +
      [
        ['公历', `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`],
        ['农历', lunarText(info)],
        ['生肖', info.zodiac || '—'],
        ['节气', info.jieqi || '—'],
        ['建除', info.jianshu || '—'],
        ['黄黑道', info.huangdao || '—'],
        ['二十八宿', info.xiu || '—'],
        ['节气口径', termModeLabel(info)],
        ['所择事项', affairName(state.affairId)],
      ].map(([k, v]) => `<div class="kv"><div class="kv__k">${k}</div><div class="kv__v">${esc(v)}</div></div>`).join('') +
    `</div>`;

  const ss = (getShensha(info) || []).slice();
  // 协纪义例三/四月神日神（30组）并入日神煞列表，与候选卡共用 monthShaResult
  const dayMr = monthShaResult(info);
  if (dayMr && dayMr.known) for (const h of dayMr.hits) {
    ss.push({ name:h.name, auspicious:h.auspicious, category:'协纪月神日神', gloss:h.note, source:h.source });
  }
  const category = currentAffairCategory();
  // 典籍立场（协纪辨方书校订）：用 Canonical.annotate 给每条神煞附注立场，引擎/数据缺失时维持原样
  const canonOn = Boolean(getCanonical() && typeof ENGINE.Canonical.annotate === 'function');
  let annotated = ss;
  if (canonOn) {
    try {
      const canonList = ENGINE.Canonical.annotate(ss);
      if (Array.isArray(canonList)) annotated = canonList;
    } catch (e) { console.warn('典籍立场神煞标注失败', e); }
  }
  const detailOn = hasShenshaDetail();
  if (detailOn) annotated = annotatedShensha(annotated, category);
  renderShenshaSummary(ss, category);
  let filtered;
  if (state.ui.ssFilter === 'relevant') {
    // 「与本事项相关」：引擎缺失时退化为「全部」，不报错、不空列表
    if (detailOn && typeof ENGINE.ShenshaDetail.filterRelevant === 'function') {
      try {
        const rel = ENGINE.ShenshaDetail.filterRelevant(annotated, category);
        filtered = Array.isArray(rel) ? rel : annotated;
      } catch (e) { console.warn('神煞相关筛选失败', e); filtered = annotated; }
    } else {
      filtered = annotated;
    }
  } else {
    filtered = annotated.filter((s) => state.ui.ssFilter === 'all' || shenshaGroup(s) === state.ui.ssFilter);
  }
  $('#shenshaList').innerHTML = filtered.length ? filtered.map((s) => {
    const a = String(s.auspicious || '中性');
    const kind = /吉/.test(a) ? 'good' : /凶|忌/.test(a) ? 'bad' : '';
    return `<details class="ss-item">` +
      `<summary class="ss-item__head"><span class="ss-item__name">${esc(s.name || s.id || '未命名')}</span>` +
      `<span><span class="ss-item__cat">${esc(s.category || '')}</span> <span class="tag ${kind ? 'tag--' + kind : ''}">${esc(a)}</span></span></summary>` +
      `<p class="ss-item__gloss">${esc(s.gloss || '暂无释义')}</p>` +
      `<div class="ss-item__source">出处：${esc(s.source || '未注明')}${s.value ? '　值：' + esc(s.value) : ''}</div>` +
      canonicalStanceRow(s) +
      shenshaDetailRows(s) +
      `</details>`;
  }).join('') : '<div class="empty-state">该分类下暂无神煞数据。</div>';

  renderShichen(info);
  renderFolkWisdom(info);
  // 日课执行指南（选好日后，何时做 / 朝哪做 / 注意什么 / 补救；不强制依赖事项）
  renderExecutionGuide(info, ss);
  // 协纪卷九：日神干支精表（按选中日期；六十甲子逐日分类 + 当前事项宜忌提示）
  renderRishenCard(dateStr);
  // 协纪第三轮：通用禁忌与四库提要刊误（按选中日期）
  renderGeneralTaboo(dateStr);
  // 协纪卷四：厌建吉凶（阴阳大小会/所领日 + 二十种厌建硬凶日，按选中日期）
  renderJuan4Card(dateStr);
  // 协纪卷七·贵人吉时 / 卷八·修造择方（按选中日期）
  renderGuirenCard(dateStr);
  renderXiuzaoCard(dateStr);
  // 第十批：应期推断（不依赖事项，先刷新）
  renderYingqi(info);
  // 日课体用与制煞：旺相休囚 / 制煞分级 / 天克地冲（并列文化层，引擎缺失优雅降级）
  renderTiyongCard(info, ss);

  const packs = state.packIds.map((id) => DATA.packs.find((p) => p.id === id)).filter(Boolean);
  const packResults = packs.map((p) => ({ pack: p, ...evaluatePack(p, info, ss) }));
  // 第八批：决策仪表盘（顶层卡片）。未选事项时也能渲染规则/时辰等层，明确并列不裁决。
  const dashAffairObj = DATA.affairs.find((a) => a.id === state.affairId) || null;
  renderDashboardForDay(info, ss, packResults, dashAffairObj);
  // 大师级：课式诊断 / 定课风险自查（并列呈现，不替师承裁决）
  renderKesiDiagnosis(info, ss);
  renderRiskAudit(info, ss);

  if (!state.affairId) {
    $('#dayEvidence').innerHTML = '<div class="empty-state">尚未选择事项。请到「择日」步骤①选择后，再查看各流派依据。</div>';
    $('#whyPanel').innerHTML = '<p>未选择事项，无证据链。</p>' +
      '<div class="tiaohou-wrap">' + renderTiaohouForDay(info) + '</div>';
    renderExplanation();
    renderScenarioForecast(info, ss, packResults, grade, null);
    return;
  }

  // 典籍逐项宜忌（建除/宿曜/黄黑道）——带歌诀出处的义例层
  let yijiBlock = '';
  const YJ = ENGINE.Yiji;
  const affairObj = DATA.affairs.find((a) => a.id === state.affairId);
  if (YJ && affairObj && (DATA.yiji.jianshu.length || DATA.yiji.xiu.length || DATA.yiji.huangdao.length)) {
    try {
      const yev = YJ.allEvidence(DATA.yiji, info, affairObj);
      if (yev.length) {
        yijiBlock = `<div class="ev-item"><div class="ev-item__head"><span class="ev-item__pack">典籍义例 · 逐项宜忌</span>` +
          `<span class="hint">${yev.length} 条</span></div>` +
          yev.map((e) => `<div class="ev-item">` +
            `<div class="ev-item__head"><span>${esc(e.rule)}</span><span class="tag ${e.verdict === '忌' ? 'tag--bad' : 'tag--good'}">${esc(e.verdict)} · ${esc(e.weight ?? '')}分</span></div>` +
            `<div class="ev-item__reason">${esc(e.reason || '')}</div>` +
            `<div class="ev-item__quote">原文：${esc(e.sourceText || '（原文待考）')}<br>出处：${esc(e.source || '未注明')}</div>` +
          `</div>`).join('') + `</div>`;
      }
    } catch (e) { console.warn('典籍宜忌证据渲染失败', e); }
  }

  // 文化层证据（七曜值日 + 月将配建除）——真正参与日课评分展示
  let culturalBlock = '';
  const SE = ENGINE.ScoreEnhance;
  if (SE && affairObj) {
    try {
      const dt = parseDate(info.solar.iso);
      const ev7 = SE.qizhengEvidence(ENGINE.Qizheng, dt.getDay(), affairObj.name, DATA.qizhengTables);
      const evYj = SE.yuejiangEvidence(ENGINE.Yuejiang, info.lunar && info.lunar.month, jsNameOf(info), affairObj.name, DATA.yuejiangTables);
      const cultural = [...ev7.filter((e) => e.verdict !== '中性'), ...evYj.filter((e) => e.verdict !== '中性')];
      if (cultural.length) {
        culturalBlock = `<div class="ev-item"><div class="ev-item__head"><span class="ev-item__pack">文化层 · 七曜/月将</span>` +
          `<span class="hint">${cultural.length} 条（民俗参考）</span></div>` +
          cultural.map((e) => `<div class="ev-item">` +
            `<div class="ev-item__head"><span>${esc(e.rule)}</span><span class="tag ${e.verdict === '凶' ? 'tag--bad' : e.verdict === '吉' ? 'tag--good' : ''}">${esc(e.verdict)} · ${esc(e.weight ?? '')}分</span></div>` +
            `<div class="ev-item__reason">${esc(e.reason || '')}</div>` +
            `<div class="ev-item__quote">出处：${esc(e.source || '未注明')}</div>` +
          `</div>`).join('') + `</div>`;
      }
    } catch (e) { console.warn('文化层证据渲染失败', e); }
  }

  $('#dayEvidence').innerHTML = yijiBlock + culturalBlock + packResults.map((r) => {
    const ev = r.evidence.filter((e) => !e.ruleId || !state.affairId ||
      String(e.affair || '').includes(state.affairId) || true);
    const list = ev.length ? ev.slice(0, 8).map((e) =>
      `<div class="ev-item">` +
        `<div class="ev-item__head"><span>${esc(e.ruleId || '规则')}</span><span class="tag ${verdictKind(e.verdict) === 'good' ? 'tag--good' : verdictKind(e.verdict) === 'bad' ? 'tag--bad' : ''}">${esc(e.verdict || '中性')} · ${esc(e.weight ?? 0)}分</span></div>` +
        `<div class="ev-item__reason">${esc(e.reason || '')}</div>` +
        `<div class="ev-item__quote">原文：${esc(e.sourceText || '（原文待考）')}<br>出处：${esc(e.source || '未注明')}</div>` +
      `</div>`).join('') : '<div class="hint">该流派未命中针对此事项的规则。</div>';
    return `<div class="ev-item"><div class="ev-item__head"><span class="ev-item__pack">${esc(r.pack.name)}</span>` +
      `<span class="tag ${verdictKind(r.verdict) === 'good' ? 'tag--good' : verdictKind(r.verdict) === 'bad' ? 'tag--bad' : ''}">${esc(r.verdict)} · ${esc(r.score)}分</span></div></div>` + list;
  }).join('');

  const { grade } = overallGrade(packResults.map((r) => ({ verdict: r.verdict, score: r.score })));
  $('#whyPanel').innerHTML =
    `<p>以「${esc(affairName(state.affairId))}」为事项，综合所选 ${packResults.length} 个流派，本日总体判定为「<strong>${esc(grade)}</strong>」。</p>` +
    `<ol>${packResults.map((r) =>
      `<li><strong>${esc(r.pack.name)}</strong>：判「${esc(r.verdict)}」，评分 ${esc(r.score)}。` +
      `依据 ${r.evidence.length} 条规则${r.evidence.length ? '，首条：' + esc(r.evidence[0].reason || r.evidence[0].sourceText || '') : ''}。</li>`
    ).join('')}</ol>` +
    renderDialecticalBlock(ss, affairObj, info) +
    `<p>各流派独立推演，结论并列呈现；「宜/忌」取自规则原文口径，综合等级仅为便于比较的展示口径。</p>` +
    `<div class="tiaohou-wrap">${renderTiaohouForDay(info)}</div>`;

  renderMasterPanel(info, ss, affairObj, packResults);

  // 暂存报告上下文，供「导出报告」按钮使用
  // 报告扩展维度：把页面已算出的新维度结果一并收集，供导出报告成章
  const extraDims = collectExtraReportDims(info, ss, affairObj);
  state.cache.lastReportCtx = {
    date: dateStr, affairName: affairName(state.affairId),
    category: affairObj ? affairObj.category : '',
    info, shensha: ss, packs: packResults.map((r) => ({ name: r.pack.name, verdict: r.verdict, score: r.score, evidence: r.evidence })),
    dialectical: ENGINE.RuleEngine && typeof ENGINE.RuleEngine.dialecticalJudge === 'function'
      ? ENGINE.RuleEngine.dialecticalJudge(ss, { affairName: affairName(state.affairId), folkGujue: (DATA.jianshuGujue || []).find((x) => x.name === jsNameOf(info)) })
      : null,
    profile: { name: state.profile.name, zuoshan: state.profile.zuoshan, ming: state.profile.ming },
    ...extraDims
  };

  // 第十批：白话详解随日详情刷新；文书需要用户点格式按钮生成，先重置旧文书避免串档
  renderExplanation();
  // 事态推演：用本日既有 ctx 调 forecast（引擎缺失时卡内显示占位）
  renderScenarioForecast(info, ss, packResults, grade, affairObj);
  revokeDocPreviewUrl();
  DOC_STATE.doc = null; DOC_STATE.text = '';
  const preview = $('#docPreview');
  if (preview) preview.innerHTML = '<div class="empty-state">日课已更新，请点「生成文书」重新出具。</div>';
}

/** 导出专业报告（Markdown / JSON） */
function exportReport(format) {
  const R = ENGINE.Report;
  const ctx = state.cache.lastReportCtx;
  if (!R || typeof R.buildReport !== 'function') { toast('报告引擎未加载'); return; }
  if (!ctx) { toast('请先进入某日详情，生成评估后再导出'); return; }
  try {
    // 补充时辰/方位/大师级等多层结果
    const rich = { ...ctx };
    if (ENGINE.Shichen && ctx.info) rich.shichen = ENGINE.Shichen.dayShichen(ctx.info);
    if (ENGINE.Master && ctx.info) {
      try {
        rich.master = ENGINE.Master.masterEvaluate(
          { ruleEngine: ENGINE.RuleEngine, fangwei: ENGINE.Fangwei, fenjin: ENGINE.Fenjin, zaozang: ENGINE.Zaozang, bulong: ENGINE.Bulong, taiyang: ENGINE.Taiyang, kege: ENGINE.Kege, zaoming: ENGINE.Zaoming, hunyin: ENGINE.Hunyin, shichen: ENGINE.Shichen, applicability: ENGINE.Applicability, duanyu: ENGINE.Duanyu },
          { tables: { fangwei: DATA.fangweiTables, fenjin: DATA.fenjinTables, taiyang: DATA.taiyangTables, kege: DATA.kegeTables }, dayInfo: ctx.info, shenshaList: ctx.shensha, zuoshan: state.profile.zuoshan || '', affairName: ctx.affairName, packResults: (ctx.packs || []).map((p) => ({ verdict: p.verdict, score: p.score })), options: { category: ctx.category || '', affairId: state.affairId || '', mingZhi: (state.profile.ming || '').slice(-1), birthChart: state.cache.birthChart || null, birthCharts: state.cache.birthCharts || [], yun: 9, shiIndex: state.ui.masterShiIndex != null ? state.ui.masterShiIndex : null, folkGujue: (DATA.jianshuGujue || []).find((x) => x.name === jsNameOf(ctx.info)) } }
        );
      } catch (e) { console.warn('报告中的大师级评估失败', e); }
    }
    // 大师级链路内的「维度适用性」与「判词断语」单列成章
    if (rich.master && rich.master.applicability) rich.applicability = rich.master.applicability;
    if (rich.master && rich.master.duanyu) rich.duanyu = rich.master.duanyu;
    const report = R.buildReport(rich);
    const out = R.download(report, format);
    if (typeof out === 'string') {
      // Node/降级路径：显示在控制台，同时给提示
      console.info('[择日报告 ' + format + ']\n' + out);
      toast('报告已生成（见控制台），浏览器环境可直接下载');
    } else {
      toast(format === 'md' ? 'Markdown 报告已下载' : 'JSON 数据已下载');
    }
  } catch (e) {
    console.warn('报告导出失败', e);
    toast('报告导出失败：' + (e.message || String(e)));
  }
}

/** 大师级定课九步链路摘要 */
function renderMasterPanel(info, ss, affairObj, packResults = []) {
  const box = $('#masterPanel');
  if (!box) return;
  const M = ENGINE.Master;
  if (!M || typeof M.masterEvaluate !== 'function') {
    box.innerHTML = '<div class="empty-state">大师级定课引擎未加载。</div>';
    return;
  }
  try {
    const zuoshan = (state.profile.zuoshan || '').trim();
    const mingZhi = (state.profile.ming || '').trim().slice(-1);
    const tables = {
      fangwei: DATA.fangweiTables, fenjin: DATA.fenjinTables,
      taiyang: DATA.taiyangTables, kege: DATA.kegeTables
    };
    const r = M.masterEvaluate(
      {
        ruleEngine: ENGINE.RuleEngine, fangwei: ENGINE.Fangwei, fenjin: ENGINE.Fenjin,
        zaozang: ENGINE.Zaozang, bulong: ENGINE.Bulong, taiyang: ENGINE.Taiyang, kege: ENGINE.Kege, hunyin: ENGINE.Hunyin, shichen: ENGINE.Shichen, applicability: ENGINE.Applicability, duanyu: ENGINE.Duanyu, zaoming: ENGINE.Zaoming
      },
      {
        tables, dayInfo: info, shenshaList: ss, zuoshan,
        affairName: affairObj ? affairObj.name : affairName(state.affairId),
        packResults: packResults.map((p) => ({ verdict: p.verdict, score: p.score })),
        options: {
          category: affairObj ? affairObj.category : '',
          affairId: state.affairId || '',
          mingZhi: /[子丑寅卯辰巳午未申酉戌亥]/.test(mingZhi) ? mingZhi : null,
          birthChart: state.cache.birthChart || null,
          birthCharts: state.cache.birthCharts || [],
          yun: 9,
          shiIndex: state.ui.masterShiIndex != null ? state.ui.masterShiIndex : null,
          folkGujue: (DATA.jianshuGujue || []).find((x) => x.name === jsNameOf(info))
        }
      }
    );
    const kind = /凶|忌/.test(r.verdict) ? 'bad' : /吉/.test(r.verdict) ? 'good' : '';
    box.innerHTML =
      `<div class="master-verdict">九步定课裁决「<strong class="tag ${kind ? 'tag--' + kind : ''}">${esc(r.verdict)}</strong>」 · ${esc(r.score)} 分</div>` +
      `<p class="master-summary">${esc(r.summary)}</p>` +
      (r.duanyu && r.duanyu.text
        ? `<div class="duanyu-box"><span class="duanyu-label">判词断语 · ${esc(affairName(state.affairId))}</span>` +
          `<p>${esc(plainText(r.duanyu.text))}</p></div>` +
          canonicalNoteBox(r.duanyu.text)
        : '') +
      `<ol class="master-steps">` + r.steps.map((s) =>
        `<li><span class="tag ${/凶|忌/.test(s.verdict) ? 'tag--bad' : /吉/.test(s.verdict) ? 'tag--good' : ''}">${esc(s.verdict)}</span> ` +
        `<strong>${esc(s.title)}</strong>：${esc(s.detail || '')}${s.source ? `<br><small>出处：${esc(s.source)}</small>` : ''}</li>`
      ).join('') + `</ol>` +
      (Array.isArray(r.applicability) && r.applicability.length
        ? `<details class="applicability-box"><summary>本事项维度适用性说明（为什么有些维度不参与裁决）</summary>` +
          `<ul>` + r.applicability.map((a) =>
            `<li><span class="tag ${a.applicable ? 'tag--good' : ''}">${a.applicable ? '适用' : '不适用'}</span> ` +
            `<strong>${esc(a.name)}</strong>：${esc(a.reason)}<br><small>依据：${esc(a.source || '')}</small></li>`
          ).join('') + `</ul></details>`
        : '') +
      `<p class="hint">${esc(r.note)}</p>`;
  } catch (e) {
    console.warn('大师级定课渲染失败', e);
    box.innerHTML = '<div class="empty-state">定课链路计算失败：' + esc(e.message || String(e)) + '</div>';
  }
}

/** 收集报告所需的新维度结果（课式诊断/风险自查/执行指南/应期/合择/白话/神煞四维/权重） */
function computeExtraReportDims(info, ss, affairObj) {
  const out = {};
  const cat = affairObj ? affairObj.category : '';
  const chart = (state.cache.birthCharts || [])[0] || state.cache.birthChart || null;
  const charts = state.cache.birthCharts || (chart ? [chart] : []);
  // 课式诊断
  if (ENGINE.KesiDiagnosis && typeof ENGINE.KesiDiagnosis.analyze === 'function') {
    try { out.kesiDiagnosis = ENGINE.KesiDiagnosis.analyze(info, { birthChart: chart, shenshaList: ss, deps: { kege: ENGINE.Kege }, tables: { kege: DATA.kegeTables } }); } catch (e) { /* ignore */ }
  }
  // 风险自查
  if (ENGINE.RiskAudit && typeof ENGINE.RiskAudit.auditContext === 'function') {
    try {
      const dj = state.cache.lastReportCtx && state.cache.lastReportCtx.dialectical;
      const big = dj && dj.descriptor && dj.descriptor.bigSha || [];
      const de = dj && dj.descriptor && dj.descriptor.deFound || [];
      out.riskAudit = ENGINE.RiskAudit.auditContext({
        dayInfo: info, shenshaList: ss, affairName: affairName(state.affairId), category: cat,
        zuoshan: state.profile.zuoshan, bigSha: big, bigShaUnresolved: big.length > 0,
        deShen: de, jianshu: info.jianshu && (info.jianshu.name || info.jianshu),
        hasBirthChart: !!chart, categoryIsZaozang: ['营造', '丧葬'].includes(cat)
      });
    } catch (e) { /* ignore */ }
  }
  // 执行指南
  if (ENGINE.ExecutionGuide && typeof ENGINE.ExecutionGuide.build === 'function' && DATA.executionGuide) {
    try { out.executionGuide = ENGINE.ExecutionGuide.build({ dayInfo: info, shenshaList: ss, affairName: affairName(state.affairId), category: cat, tables: { executionGuide: DATA.executionGuide, qimen: DATA.qimenTables, fangwei: DATA.fangweiTables } }); } catch (e) { /* ignore */ }
  }
  // 应期
  if (ENGINE.Yingqi && typeof ENGINE.Yingqi.inferYingqi === 'function' && chart) {
    try { out.yingqi = ENGINE.Yingqi.inferYingqi(info, chart, { category: cat }); } catch (e) { /* ignore */ }
  }
  // 多命合择
  if (ENGINE.MultiChart && typeof ENGINE.MultiChart.evaluateMulti === 'function' && charts.length > 1) {
    try { out.multiChart = ENGINE.MultiChart.evaluateMulti(charts, info.ganzhi, { zaoming: ENGINE.Zaoming }); } catch (e) { /* ignore */ }
  }
  // 白话详解
  if (ENGINE.Explanation && typeof ENGINE.Explanation.explain === 'function') {
    try { out.explanation = ENGINE.Explanation.explain({ dayInfo: info, shenshaList: ss, affairName: affairName(state.affairId), category: cat, verdict: '', tables: {} }); } catch (e) { /* ignore */ }
  }
  // 神煞四维
  if (ENGINE.ShenshaDetail && typeof ENGINE.ShenshaDetail.annotate === 'function') {
    try { out.shenshaDetail = ENGINE.ShenshaDetail.annotate(ss, cat); } catch (e) { /* ignore */ }
  }
  // 推荐权重
  if (state.recWeights && Object.keys(state.recWeights).length) out.recWeights = { ...state.recWeights };
  // 协纪第三轮：游神方位/时辰精表/通用禁忌
  try {
    const idx = ENGINE.Youshen && ENGINE.Youshen.dayGzIndex ? ENGINE.Youshen.dayGzIndex(info.solar.y, info.solar.m, info.solar.d) : null;
    if (idx != null) {
      const ry = ENGINE.Youshen.riyouPosition(idx), hs = ENGINE.Youshen.heshenPosition(idx);
      out.youshen = { riyou: ry, heshen: hs, advice: ENGINE.Youshen.avoidAdvice(ry, affairName(state.affairId)) };
    }
  } catch (e) { /* ignore */ }
  if (ENGINE.HourTable && typeof ENGINE.HourTable.bestHours === 'function' && DATA.hourTable) {
    try { const h = ENGINE.HourTable.bestHours(info, affairName(state.affairId), DATA.hourTable, DATA.riBiao); out.hourTable = { best: h.best, avoid: h.avoid, summary: `最佳${h.best.map((x) => x.ganZhi).join('、')}，避${h.avoid.map((x) => x.ganZhi).join('、')}` }; } catch (e) { /* ignore */ }
  }
  if (ENGINE.GeneralTaboo && typeof ENGINE.GeneralTaboo.evaluate === 'function') {
    try { out.generalTaboo = ENGINE.GeneralTaboo.evaluate(info.solar.y, info.solar.m, info.solar.d); } catch (e) { /* ignore */ }
  }
  // 协纪卷三十三~三十四：体用制煞
  try {
    const t = {};
    const dayGan = info.ganzhi && info.ganzhi.day && info.ganzhi.day.gan;
    const monthZhi = info.ganzhi && info.ganzhi.month && (info.ganzhi.month.zhi != null ? ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'][info.ganzhi.month.zi] : info.ganzhi.month.zhi);
    if (ENGINE.Wangxiang && dayGan && monthZhi) t.wangxiang = ENGINE.Wangxiang.evaluate(dayGan, monthZhi);
    const birth = (state.cache.birthCharts || [])[0] || state.cache.birthChart || null;
    const lifeGZ = birth && birth.ganzhi && birth.ganzhi.year && (birth.ganzhi.year.name || ((birth.ganzhi.year.gan || '') + (birth.ganzhi.year.zhi || '')));
    if (ENGINE.Tianke && lifeGZ) t.tianke = ENGINE.Tianke.evaluate([lifeGZ], info.solar.iso ? info.ganzhi.day.name : '');
    if (ENGINE.Zhisha && typeof ENGINE.Zhisha.strategy === 'function') {
      const bad = getShensha(info).filter((s) => /凶|忌/.test(String(s.auspicious || ''))).map((s) => s.name);
      if (bad.length) t.zhisha = ENGINE.Zhisha.strategy(bad);
    }
    if (t.wangxiang || t.tianke || t.zhisha) out.tiyong = t;
  } catch (e) { /* ignore */ }
  // 协纪卷四厌建体系
  try {
    const y = info.solar.y, m = info.solar.m, dd = info.solar.d;
    const j4 = {};
    if (ENGINE.Dahui && typeof ENGINE.Dahui.evaluate === 'function') j4.dahui = ENGINE.Dahui.evaluate(y, m, dd);
    if (ENGINE.Yanjian && typeof ENGINE.Yanjian.evaluate === 'function') j4.yanjian = ENGINE.Yanjian.evaluate(y, m, dd);
    if (j4.dahui || j4.yanjian) out.juan4 = j4;
  } catch (e) { /* ignore */ }
  // 典籍立场（协纪辨方书校订）
  if (ENGINE.Canonical && typeof ENGINE.Canonical.bookInfo === 'function') {
    try {
      const book = ENGINE.Canonical.bookInfo();
      const stanceTexts = [affairName(state.affairId), (state.cache.lastReportCtx && state.cache.lastReportCtx.duanyu && state.cache.lastReportCtx.duanyu.text) || ''].filter(Boolean).join(' ');
      out.canonical = { ...book, hits: (ENGINE.Canonical.stanceNote && ENGINE.Canonical.stanceNote(stanceTexts) || {}).hits || [], stance: ENGINE.Canonical.stanceNote && ENGINE.Canonical.stanceNote(stanceTexts) };
    } catch (e) { /* ignore */ }
  }
  return out;
}

/**
 * 报告扩展维度缓存：同一日课（日期+事项+命主+权重）只算一次。
 * renderDay 每次进入都会收集报告维度，但用户未必导出；缓存避免十余个引擎被重复计算。
 */
let _extraDimsCache = { key: null, value: null };
function collectExtraReportDims(info, ss, affairObj) {
  const iso = info && info.solar && info.solar.iso || '';
  const chart = (state.cache.birthCharts || [])[0] || state.cache.birthChart || null;
  const chartKey = chart && chart.ganzhi && chart.ganzhi.day ? chart.ganzhi.day.name : '';
  const key = [iso, state.affairId || '', chartKey, JSON.stringify(state.recWeights || {})].join('|');
  if (_extraDimsCache.key === key) return _extraDimsCache.value;
  const value = computeExtraReportDims(info, ss, affairObj);
  _extraDimsCache = { key, value };
  return value;
}
function invalidateExtraDimsCache() { _extraDimsCache = { key: null, value: null }; }

/** 取建除名（兼容字符串与对象） */
function jsNameOf(info) {
  const j = info && info.jianshu;
  return j && (typeof j === 'string' ? j : j.name) || '';
}

/** 辩证裁决推理链：德神解凶 · 凶煞分级 · 大煞否决 */
function renderDialecticalBlock(shenshaList, affairObj, info) {
  const RE = ENGINE.RuleEngine;
  if (!RE || typeof RE.dialecticalJudge !== 'function') return '';
  try {
    const jsName = info ? jsNameOf(info) : '';
    const folkGujue = (DATA.jianshuGujue || []).find((x) => x.name === jsName) || null;
    const dj = RE.dialecticalJudge(shenshaList, {
      affairName: affairObj ? affairObj.name : '',
      folkGujue
    });
    const stepTag = (v) => v === '凶' ? 'tag--bad' : v === '吉' ? 'tag--good' : '';
    return `<div class="dialectical-block">` +
      `<h3 class="dialectical-title">辩证裁决 · 德神解凶与大煞否决 <small>民俗义例，非权威裁决</small></h3>` +
      `<p class="dialectical-summary">${esc(dj.summary)}</p>` +
      `<div class="dialectical-score">辩证评分 <strong>${esc(dj.score)}</strong> · 结论「<strong>${esc(dj.verdict)}</strong>」</div>` +
      `<ol class="dialectical-steps">` + dj.reasoning.map((r) =>
        `<li><span class="tag ${stepTag(r.verdict)}">${esc(r.step)}</span> ` +
        `<strong>${esc(r.rule)}</strong>：${esc(r.detail)}<br><small>出处：${esc(r.source || '未注明')}</small></li>`
      ).join('') + `</ol>` +
      `<p class="dialectical-note">说明：${esc(dj.method)}。大煞（月破、四离四绝、十恶大败、杨公忌、重丧等）即使逢德神亦不可解，一票否决；小煞可为天德、月德、天赦等德神化解。各书口径有异，供文化研究参考。</p>` +
      `</div>`;
  } catch (e) {
    console.warn('辩证裁决渲染失败', e);
    return '';
  }
}

/* ------------------------------------------------------------------ 方位煞 */

function renderDirection() {
  const mode = state.ui.dirMode;
  const label = { year: '流年', month: '月建', day: '日辰' }[mode];
  $('#directionBasis').textContent = `按${label}推算 · 基准日 ${state.selectedDate}。数据取自引擎或内置方位表，取不到显示占位。`;
  const info = getDayInfo(state.selectedDate);
  const ss = info ? getShensha(info) : [];
  const entries = [
    { name: '太岁方', keys: ['太岁'] },
    { name: '岁破方', keys: ['岁破'] },
    { name: '三煞方', keys: ['三煞', '劫煞', '灾煞', '岁煞'] },
    { name: '五黄方', keys: ['五黄', '廉贞'] },
  ];
  let engineDir = null;
  try {
    if (ENGINE.ZR && typeof ENGINE.ZR.fangwei === 'function') engineDir = ENGINE.ZR.fangwei(info, mode);
    else if (ENGINE.ZR && typeof ENGINE.ZR.direction === 'function') engineDir = ENGINE.ZR.direction(info, mode);
  } catch (e) { engineDir = null; }

  $('#directionList').innerHTML = entries.map((e) => {
    let value = '';
    if (engineDir && typeof engineDir === 'object') {
      value = engineDir[e.name] || engineDir[e.keys[0]] || '';
    } else if (engineDir && typeof engineDir === 'string' && engineDir.includes(e.name)) {
      value = engineDir.split(e.name)[1]?.trim().slice(0, 8) || '';
    }
    if (!value) {
      const hit = ss.find((s) => e.keys.some((k) => String(s.name || '').includes(k)));
      if (hit) value = hit.value || String(hit.name || '').replace(/方$/, '');
    }
    // 旁注白话方位：把值的方位术语译成白话（午方→正南方、亥子丑方→北方），并附术语含义
    const nameInfo = plainDirection(e.name);
    const valInfo = plainDirection(value);
    const bits = [];
    if (valInfo.modern && valInfo.modern !== value) bits.push('白话方位：' + valInfo.modern);
    if (nameInfo.modern && nameInfo.modern !== e.name) bits.push(nameInfo.modern);
    const plain = bits.length
      ? `<span class="dir-item__plain">${esc(bits.join(' · '))}</span>`
      : '';
    return `<div class="dir-item">` +
      `<div class="dir-item__row">` +
        `<span class="dir-item__name">${e.name}</span>` +
        `<span class="dir-item__value">${esc(value || '—')}</span>` +
      `</div>${plain}</div>`;
  }).join('') +
  (() => {
    if (!ENGINE.ShenshaXiong || !info || !info.ganzhi || !info.ganzhi.year) return '';
    try {
      const yName = String(info.ganzhi.year.name || '');
      const yz = yName[1] || '', yg = yName[0] || '';
      const xs = ENGINE.ShenshaXiong.xiongShaOfYear(yz, yg);
      if (!xs.known) return '';
      const list = xs.list.map(x => `<li><b>${esc(x.name)}</b>：${esc(x.fang)}</li>`).join('');
      const jin = xs.jinShen && xs.jinShen.known
        ? `<li><b>金神</b>：${esc(xs.jinShen.fangs.join('、'))}</li>` : '';
      return `<details class="card"><summary class="card__title">${esc(yName)}年凶神方 <small>协纪义例一 · ${xs.list.length + (jin?1:0)} 组</small></summary>` +
        `<div class="tool-card__body"><ul>${list}${jin}</ul>` +
        `<p class="hint">${esc(xs.summary)}</p><p class="zw-source">${esc(xs.boundary)}</p></div></details>`;
    } catch (e) { return ''; }
  })() +
  (ENGINE.ready ? '' : '<div class="empty-state">引擎未就绪，方位数据暂不可用。</div>');
}

/* ------------------------------------------------------------------ 年度方位总览（协纪年表） */

/** 年度方位总览：八卦宫分组顺序（每宫统三山），与引擎 SHAN_GONG 同口径 */
const ANNUAL_GONG_ORDER = ['乾', '坎', '艮', '震', '巽', '离', '坤', '兑'];
/** sanity → 中文 / 色标 class（吉绿 / 凶红 / 平灰） */
const ANNUAL_SANITY_META = {
  '吉': { cls: 'ao-good', label: '吉' },
  '凶': { cls: 'ao-bad', label: '凶' },
  '平': { cls: 'ao-neutral', label: '平' }
};

/**
 * 渲染「年度方位总览（协纪年表）」折叠卡：
 * 调 ENGINE.AnnualOverview.overview(year) → 年份干支 / 吉凶平清单 / 24 山八卦宫网格（每山可展开年神）
 * / keyNotes 典籍提示 / 边界声明。年份取 #view-direction 下的 annualYear（与岁时纪事的同名 id 隔离）。
 * 引擎缺失或年份无效均优雅降级，不影响其余功能。
 */
function renderAnnualOverviewCard() {
  const box = $('#annualOverviewResult');
  if (!box) return;
  const yearInput = $('#view-direction #annualYear');
  const badge = $('#annualOverviewCard .tool-card__caret');
  const AO = ENGINE.AnnualOverview;
  const degrade = (msg) => {
    box.innerHTML = `<div class="empty-state">${esc(msg)}</div>`;
    if (badge) badge.textContent = '不可用';
  };

  if (!AO || typeof AO.overview !== 'function') {
    return degrade('年度方位总览引擎未加载；其余功能不受影响。');
  }
  const raw = yearInput ? String(yearInput.value || '').trim() : '';
  const year = Number(raw);
  if (!raw || !Number.isInteger(year) || year < 1900 || year > 2100) {
    return degrade('请输入 1900–2100 之间的年份后重新推算。');
  }

  let data;
  try { data = AO.overview(year); }
  catch (e) {
    console.warn('年度方位总览计算失败', e);
    return degrade('年度方位总览计算失败或数据未加载；其余功能不受影响。');
  }
  if (!data || !Array.isArray(data.mountains) || !data.mountains.length) {
    return degrade('该年方位数据不可用，请换一个年份重试。');
  }

  // 顶部：年份 + 干支 + 吉 / 凶 / 平三组清单
  const s = data.summary || {};
  const listOf = (key) => (Array.isArray(s[key]) ? s[key] : []).join('、') || '—';
  const headHtml =
    `<div class="ao-head">` +
      `<div class="ao-head__year"><strong>${esc(data.year)}</strong> 年 <span class="ao-head__gz">${esc(data.ganzhi || '—')}</span></div>` +
      `<div class="ao-head__counts">` +
        `<div class="ao-head__group ao-head__group--good"><span class="ao-head__label">吉方（${(s.auspicious || []).length}）</span><span class="ao-head__names">${esc(listOf('auspicious'))}</span></div>` +
        `<div class="ao-head__group ao-head__group--bad"><span class="ao-head__label">凶方（${(s.inauspicious || []).length}）</span><span class="ao-head__names">${esc(listOf('inauspicious'))}</span></div>` +
        `<div class="ao-head__group ao-head__group--neutral"><span class="ao-head__label">平方（${(s.neutral || []).length}）</span><span class="ao-head__names">${esc(listOf('neutral'))}</span></div>` +
      `</div>` +
    `</div>`;

  // 24 山方位图：按八卦宫分组，每宫三山；手机端整张表可横向滚动
  const byGong = {};
  for (const m of data.mountains) (byGong[m.gong] || (byGong[m.gong] = [])).push(m);
  const gongOrder = ANNUAL_GONG_ORDER.filter((g) => byGong[g]);
  for (const g of Object.keys(byGong)) if (!gongOrder.includes(g)) gongOrder.push(g);

  const godHtml = (g) =>
    `<div class="ao-god">` +
      `<div class="ao-god__head"><span class="ao-god__name">${esc(g.name)}</span>` +
        `<span class="ao-god__verdict ao-god__verdict--${esc(g.verdict === '吉' ? 'good' : g.verdict === '凶' ? 'bad' : 'neutral')}">${esc(g.verdict || '中性')}</span></div>` +
      (g.note ? `<p class="ao-god__note">${esc(g.note)}</p>` : '') +
      (g.source ? `<p class="ao-god__source">出处：${esc(g.source)}</p>` : '') +
    `</div>`;

  const gongHtml = gongOrder.map((gong) => {
    const shans = (byGong[gong] || []).map((m) => {
      const meta = ANNUAL_SANITY_META[m.sanity] || { cls: 'ao-neutral', label: esc(m.sanity || '平') };
      const details = (m.gods && m.gods.length)
        ? `<details class="ao-shan__gods"><summary>年神 ${m.gods.length} 位 · 展开明细</summary>` +
            `<div class="ao-gods">${m.gods.map(godHtml).join('')}</div></details>` +
            `<p class="ao-shan__summary">${esc(m.summary || '')}</p>`
        : `<p class="ao-shan__summary">${esc(m.summary || '本年无上述年神降临。')}</p>` +
          `<details class="ao-shan__gods"><summary>年神明细</summary><div class="ao-gods"><p class="ao-god__note">本年无上述年神降临。</p></div></details>`;
      return `<div class="ao-shan ${meta.cls}">` +
        `<div class="ao-shan__top"><span class="ao-shan__name">${esc(m.shan)}</span>` +
          `<span class="ao-shan__dot" title="综合判：${esc(m.sanity)}"></span>` +
          `<span class="ao-shan__sanity">${esc(meta.label)}</span></div>` +
        `<div class="ao-shan__dir">${esc(m.direction || '')}</div>` +
        details +
      `</div>`;
    }).join('');
    return `<div class="ao-gong"><div class="ao-gong__head">${esc(gong)}宫 <span class="ao-gong__sub">所统三山</span></div>` +
      `<div class="ao-gong__shans">${shans}</div></div>`;
  }).join('');

  const mapHtml =
    `<h3 class="ao-section">24 山方位图 <small>按八卦宫分组，每宫三山；色标为综合吉凶（吉绿 / 凶红 / 平灰）</small></h3>` +
    `<div class="ao-map-scroll"><div class="ao-map">${gongHtml}</div></div>`;

  // keyNotes 典籍提示
  const notes = Array.isArray(data.keyNotes) ? data.keyNotes : [];
  const notesHtml = notes.length
    ? `<h3 class="ao-section">典籍提示 <small>旧说与边界，各书有异</small></h3>` +
      `<ul class="ao-notes">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`
    : '';

  // 边界说明（引擎 boundary / note / source）
  const boundary = data.boundary || data.note || '';
  const boundaryHtml = `<details class="ao-boundary"><summary>边界说明（算法口径与免责）</summary>` +
    `<p class="ao-boundary__text">${esc(boundary)}</p>` +
    (data.source ? `<p class="ao-boundary__source">依据：${esc(data.source)}</p>` : '') +
    `</details>`;

  box.innerHTML = headHtml + mapHtml + notesHtml + boundaryHtml;
  // 同一年度口径下联动渲染「修造吉神方」区（引擎/数据缺失时该区自行降级）
  renderZaofuGods(year);
  if (badge) badge.textContent = '已推算';
}

/**
 * 渲染「修造吉神方（协纪年表）」区：
 * 在年度方位总览卡内、24 山吉凶图下方，调 ENGINE.ZaofuGods.godsOf(year) 列四组吉神
 * （盖山黄道/通天窍/走马六壬/四利三元，每组可折叠，标注原文/推算），
 * 再调 auspiciousFangs(year) 列汇总吉方清单。年份复用上方 #annualYear，不另设入口。
 * 引擎/数据缺失或年份无效均优雅降级。
 */
function renderZaofuGods(year) {
  const box = $('#zaofuGodsResult');
  if (!box) return;
  const ZG = ENGINE.ZaofuGods;
  const degrade = (msg) => { box.innerHTML = `<div class="empty-state">${esc(msg)}</div>`; };

  if (!ZG || typeof ZG.godsOf !== 'function' || typeof ZG.auspiciousFangs !== 'function') {
    return degrade('修造吉神引擎未加载；其余功能不受影响。');
  }
  let y = year;
  if (y == null) {
    const raw = ($('#view-direction #annualYear') || {}).value;
    y = Number(String(raw || '').trim());
  }
  if (!Number.isInteger(y) || y < 1900 || y > 2100) {
    return degrade('请输入 1900–2100 之间的年份后重新推算。');
  }

  let gods, fangs;
  try {
    gods = ZG.godsOf(y);
    fangs = ZG.auspiciousFangs(y);
  } catch (e) {
    console.warn('修造吉神计算失败', e);
    return degrade('修造吉神数据未加载或计算失败；其余功能不受影响。');
  }
  if (!gods || !Array.isArray(gods.groups) || !gods.groups.length) {
    return degrade('该年修造吉神数据不可用，请换一个年份重试。');
  }

  // 原文 / 推算来源徽标（fromBiao=true 点校本原文；false 推算·待核）
  const srcBadge = (fromBiao) => fromBiao
    ? '<span class="zg-badge zg-badge--biao">点校本原文</span>'
    : '<span class="zg-badge zg-badge--rule">推算·待核</span>';

  const groupHtml = gods.groups.map((g, gi) => {
    const items = Array.isArray(g.items) ? g.items : [];
    const rows = items.map((it) =>
      `<li class="zg-item">` +
        `<span class="zg-item__god">${esc(it.god)}</span>` +
        `<span class="zg-item__fang">${esc(it.fang)}</span>` +
        `<span class="zg-item__modern">${esc(it.modern || '未指明')}</span>` +
      `</li>`
    ).join('');
    return `<details class="zg-group"${gi === 0 ? ' open' : ''}>` +
      `<summary class="zg-group__head">` +
        `<span class="zg-group__name">${esc(g.name)}</span>` +
        `<span class="zg-group__count">${items.length} 位吉神</span>` +
        srcBadge(g.fromBiao) +
      `</summary>` +
      `<div class="zg-group__body">` +
        `<ul class="zg-items">${rows || '<li class="zg-item">本年该组无吉神条目。</li>'}</ul>` +
        (g.source ? `<p class="zg-group__source">出处：${esc(g.source)}</p>` : '') +
      `</div>` +
    `</details>`;
  }).join('');

  // 汇总吉方清单：按方去重，列临方诸神与吉方来源
  const fangList = Array.isArray(fangs) ? fangs : [];
  const fangRows = fangList.map((f) =>
    `<li class="zg-fang">` +
      `<span class="zg-fang__name">${esc(f.fang)}</span>` +
      `<span class="zg-fang__modern">${esc(f.modern || '')}</span>` +
      `<span class="zg-fang__gods">${esc((f.gods && f.gods.length ? f.gods : [f.god]).join('、'))}</span>` +
      srcBadge(typeof f.fromBiao === 'boolean' ? f.fromBiao : !/推算/.test(f.source || '')) +
    `</li>`
  ).join('');

  box.innerHTML =
    `<div class="zg-head"><strong>${esc(gods.year)}</strong> 年 <span class="zg-head__gz">${esc(gods.ganzhi || '—')}</span> · 四组修造吉神方</div>` +
    `<div class="zg-groups">${groupHtml}</div>` +
    `<h4 class="zg-subtitle">汇总吉方清单 <small>按方去重，列临方诸神</small></h4>` +
    (fangRows
      ? `<ul class="zg-fangs">${fangRows}</ul>`
      : '<div class="empty-state">该年无汇总吉方。</div>') +
    (gods.note ? `<details class="zg-note"><summary>口径与边界说明</summary><p>${esc(gods.note)}</p></details>` : '');
}

/** 评估坐山与日课配合（调用 Fangwei 引擎） */
function runZuoshanEval() {
  const box = $('#zuoshanResult');
  if (!box) return;
  const input = $('#fangweiZuoshan');
  const zuoshan = (input && input.value || '').trim();
  if (!zuoshan) { toast('请先输入坐山，如「子山午向」'); return; }
  const F = ENGINE.Fangwei;
  const info = getDayInfo(state.selectedDate);
  if (!F || typeof F.evaluateZuoshan !== 'function' || !info) {
    box.innerHTML = '<div class="empty-state">方位引擎未加载或日期数据不可用。</div>';
    return;
  }
  try {
    const tables = DATA.fangweiTables;
    if (!tables) { box.innerHTML = '<div class="empty-state">方位数据表未加载。</div>'; return; }
    const ss = getShensha(info);
    const r = F.evaluateZuoshan(tables, zuoshan, info, ss);
    const kind = /大凶|凶/.test(r.verdict) ? 'bad' : /吉/.test(r.verdict) ? 'good' : '';
    box.innerHTML =
      `<div class="zuoshan-head"><strong>${esc(zuoshan)}</strong> · <span class="tag ${kind ? 'tag--' + kind : ''}">${esc(r.verdict)}</span> <span class="zuoshan-score">${esc(r.score)} 分</span></div>` +
      `<p class="zuoshan-summary">${esc(r.summary)}</p>` +
      `<ul class="zuoshan-points">` + r.points.map((p) =>
        `<li><span class="tag ${p.verdict === '凶' || p.verdict === '大凶' ? 'tag--bad' : p.verdict === '吉' ? 'tag--good' : ''}">${esc(p.verdict)}</span> ` +
        `<strong>${esc(p.rule)}</strong>：${esc(p.note)}<br><small>出处：${esc(p.source || '未注明')}</small></li>`
      ).join('') + `</ul>`;

    // 三位一体（造葬专用）：坐山 × 分金 × 日课
    if (ENGINE.Zaozang && ENGINE.Fenjin && DATA.fenjinTables) {
      try {
        const zz = ENGINE.Zaozang.evaluateZaozang(
          { fangwei: F, fenjin: ENGINE.Fenjin, ruleEngine: ENGINE.RuleEngine },
          {
            tables: { fangwei: tables, fenjin: DATA.fenjinTables },
            zuoshan, dayInfo: info, shenshaList: ss,
            options: { affairName: affairName(state.affairId), yun: 9, folkGujue: (DATA.jianshuGujue || []).find((x) => x.name === jsNameOf(info)) }
          }
        );
        const zkind = /凶|忌/.test(zz.verdict) ? 'bad' : /吉/.test(zz.verdict) ? 'good' : '';
        box.innerHTML += `<div class="zaozang-block">` +
          `<h3 class="zaozang-title">三位一体 · 造葬日课 <small>坐山 × 分金 × 日课，日课为主</small></h3>` +
          `<div class="zuoshan-head"><strong>${esc(zuoshan)}</strong> · <span class="tag ${zkind ? 'tag--' + zkind : ''}">${esc(zz.verdict)}</span> <span class="zuoshan-score">${esc(zz.score)} 分</span></div>` +
          `<p class="zuoshan-summary">${esc(zz.summary)}</p>` +
          `<ul class="zuoshan-points">` + zz.layers.map((l) =>
            `<li><strong>【${esc(l.layer)} ${esc(l.verdict)} ${esc(l.score)}分】</strong> ${esc(l.summary || '')}` +
            `<ul>` + l.points.slice(0, 5).map((p) => `<li><span class="tag ${/凶|大凶|忌/.test(p.verdict) ? 'tag--bad' : /吉|宜/.test(p.verdict) ? 'tag--good' : ''}">${esc(p.verdict)}</span> ${esc(p.rule)}：${esc(p.note)}<br><small>出处：${esc(p.source || '未注明')}</small></li>`).join('') + `</ul></li>`
          ).join('') + `</ul>` +
          `<p class="hint">${esc(zz.note)}</p></div>`;
      } catch (e) { console.warn('三位一体评估失败', e); }
    }
  } catch (e) {
    console.warn('坐山评估失败', e);
    box.innerHTML = '<div class="empty-state">坐山评估失败：' + esc(e.message || String(e)) + '</div>';
  }
}

/** 第七批：来龙水法理气推演（调 Longshui.evaluateLongshui） */
function runLongshui() {
  const box = $('#longshuiResult');
  if (!box) return;
  const longShan = ($('#longshuiLongShan') || {}).value || '';
  const shuikou = ($('#longshuiShuikou') || {}).value || '';
  let zuoshan = ($('#longshuiZuoshan') || {}).value || '';
  // 坐山未单独选时，复用上方「坐山与日课配合」所填坐山
  if (!zuoshan) {
    const reuse = ($('#fangweiZuoshan') || {}).value || '';
    const m = /^(.+?)山/.exec(reuse.trim());
    if (m) zuoshan = m[1];
    else if (/^[子丑寅卯辰巳午未申酉戌亥壬癸甲乙丙丁庚辛乾坤巽艮]$/.test(reuse.trim())) zuoshan = reuse.trim();
  }
  if (!longShan || !shuikou || !zuoshan) {
    toast('请选择来龙方位、水口方位与坐山');
    return;
  }
  const L = ENGINE.Longshui;
  if (!L || typeof L.evaluateLongshui !== 'function') {
    box.innerHTML = '<div class="hl-placeholder">来龙水法引擎加载中或缺失，理气推演暂不可用；其余功能不受影响。</div>';
    return;
  }
  if (!DATA.longshuiTables) {
    box.innerHTML = '<div class="hl-placeholder">来龙水法数据表未加载，暂无法推演。</div>';
    return;
  }
  let result;
  try {
    result = L.evaluateLongshui(longShan, shuikou, zuoshan);
  } catch (e) {
    console.warn('来龙水法推演失败', e);
    box.innerHTML = '<div class="hl-placeholder">来龙水法推演失败：' + esc(e.message || String(e)) + '</div>';
    return;
  }
  const kind = /大吉|^吉$|偏吉/.test(String(result.verdict || '')) ? 'good'
    : /凶|忌/.test(String(result.verdict || '')) ? 'bad' : '';
  box.innerHTML =
    `<div class="longshui-eval__head">` +
      `<strong>坐山 ${esc(zuoshan)}　来龙 ${esc(longShan)}　水口 ${esc(shuikou)}</strong>` +
      `<span class="tag ${kind ? 'tag--' + kind : ''}">${esc(result.verdict || '中性')}</span>` +
      `<span class="zuoshan-score">${esc(result.score ?? '—')} 分</span>` +
    `</div>` +
    (result.summary ? `<p class="zuoshan-summary">${esc(result.summary)}</p>` : '') +
    `<ul class="zuoshan-points">` + (Array.isArray(result.points) ? result.points.map((p) =>
      `<li><span class="tag ${/凶|大凶|忌/.test(String(p.verdict || '')) ? 'tag--bad' : /吉|宜/.test(String(p.verdict || '')) ? 'tag--good' : ''}">${esc(p.verdict || '')}</span> ` +
      `<strong>${esc(p.rule || '要点')}</strong>：${esc(p.note || '')}<br><small>出处：${esc(p.source || '未注明')}</small></li>`
    ).join('') : '') + `</ul>` +
    (result.boundary ? `<div class="longshui-boundary">${esc(result.boundary)}</div>` : '') +
    `<p class="hint">来龙须峦头实测、水口须现场测定，本模块仅理气文化层推演，不作施工依据；流派有异、原文待考。</p>`;
}

/** 填充来龙水法 / 案例库的二十四山与事项下拉 */
function renderBatch7Selects() {
  const shanList = ['壬', '子', '癸', '丑', '艮', '寅', '甲', '卯', '乙', '辰', '巽', '巳',
    '丙', '午', '丁', '未', '坤', '申', '庚', '酉', '辛', '戌', '乾', '亥'];
  const fillShan = (sel) => {
    if (!sel || sel.options.length > 1) return; // 已填充则跳过
    sel.innerHTML = '<option value="">请选择</option>' +
      shanList.map((s) => `<option value="${s}">${s}山</option>`).join('');
  };
  fillShan($('#longshuiLongShan'));
  fillShan($('#longshuiShuikou'));
  fillShan($('#longshuiZuoshan'));

  // 案例推荐事项下拉（复用事项表）
  const affSel = $('#caseRecommendAffair');
  if (affSel && affSel.options.length <= 1) {
    const cats = [];
    DATA.affairs.forEach((a) => { if (a.category && !cats.includes(a.category)) cats.push(a.category); });
    let html = '<option value="">按当前事项</option>';
    cats.forEach((cat) => {
      html += `<optgroup label="${esc(cat)}">` +
        DATA.affairs.filter((a) => a.category === cat)
          .map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('') + `</optgroup>`;
    });
    affSel.innerHTML = html;
  }
}

/** 起奇门局，展示吉方吉时（文化层） */
function showQimenPan() {
  const box = $('#advancedPanels');
  if (!box) return;
  const Q = ENGINE.Qimen;
  if (!Q || typeof Q.paiPan !== 'function' || !DATA.qimenTables) { box.innerHTML = '<div class="empty-state">奇门引擎或数据表未加载。</div>'; return; }
  try {
    const info = getDayInfo(state.selectedDate);
    const d = parseDate(state.selectedDate);
    // 引擎 adapt() 把 jieqi 归一为字符串；兼容早期对象形态
    const term = info && info.jieqi ? (typeof info.jieqi === 'string' ? info.jieqi : info.jieqi.name) : '冬至';
    const pan = Q.paiPan({ termName: term, year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), hour: 2 });
    const dirs = Q.auspiciousDirections(pan);
    const good = dirs.filter((x) => /吉/.test(x.verdict || ''));

    // 格局精断：新引擎 recognizePatterns(pan, tables) 缺失/报错时优雅降级，不影响吉方展示
    let patternHtml = '';
    try {
      if (typeof Q.recognizePatterns === 'function') {
        const patterns = Q.recognizePatterns(pan, DATA.qimenTables);
        if (Array.isArray(patterns) && patterns.length) {
          patternHtml =
            `<div class="qimen-patterns">` +
              `<h3 class="qimen-patterns__title">格局精断 <small>依八门/九星/八神与三奇六仪组合识别（文化层）</small></h3>` +
              patterns.map((pt) => {
                const type = String(pt.type || '平格');
                const kind = /吉格/.test(type) ? 'good' : /凶格/.test(type) ? 'bad' : 'flat';
                const evidence = Array.isArray(pt.evidence) ? pt.evidence : (pt.evidence ? [pt.evidence] : []);
                const evHtml = evidence.length
                  ? `<ul class="qimen-pattern__evidence">${evidence.map((v) =>
                      `<li>${esc(typeof v === 'object' ? (v.text || v.note || v.rule || JSON.stringify(v)) : v)}</li>`).join('')}</ul>`
                  : '<p class="hint">暂无可展开的依据原文。</p>';
                return `<details class="qimen-pattern qimen-pattern--${kind}">` +
                  `<summary class="qimen-pattern__head"><span class="qimen-pattern__name">${esc(pt.name || pt.id || '未命名格局')}</span>` +
                    `<span class="tag tag--${kind}">${esc(type)}</span></summary>` +
                  `<div class="qimen-pattern__body">` +
                    `<p class="qimen-pattern__judge">${esc(pt.judge || '—')}</p>` +
                    `<p class="qimen-pattern__ying">应象：${esc(pt.ying || '—')}</p>` +
                    `<details class="qimen-pattern__more"><summary>依据与出处</summary>${evHtml}` +
                      `<p class="qimen-pattern__source">出处：${esc(pt.source || '未注明')}</p></details>` +
                  `</div></details>`;
              }).join('') +
            `</div>`;
        }
      }
    } catch (e) {
      console.warn('奇门格局识别失败（已跳过）', e);
    }

    // 白话解读：普通人直接看结论与做法，不用懂术语
    let plainHtml = '';
    try {
      const PR = ENGINE.PlainReading;
      if (PR && typeof PR.qimenReading === 'function') {
        const rd = PR.qimenReading(pan);
        if (rd && rd.known) {
          plainHtml = `<div class="plain-reading">${verdictBadgeHtml(rd)}<div class="plain-reading__headline">${esc(rd.headline)}</div>` +
            `<p class="plain-reading__plain">${esc(rd.plain)}</p>` +
            (rd.actions && rd.actions.length ? `<ul class="plain-reading__actions">${rd.actions.map(a=>`<li>${esc(a)}</li>`).join('')}</ul>` : '') + `</div>`;
        }
      }
    } catch (e) { /* 白话解读失败不影响主盘 */ }

    box.innerHTML =
      plainHtml +
      deepReadingHtml('qimen', pan) +
      `<div class="advanced-head"><strong>${esc(pan.dun || '')} ${esc(pan.ju || '')}局</strong> · 节气「${esc(term)}」（拆补法符头起局）</div>` +
      `<p class="zuoshan-summary">吉方（文化层）：</p>` +
      `<ul class="zuoshan-points">` + (good.length ? good.slice(0, 5).map((x) =>
        `<li><span class="tag tag--good">${esc(x.verdict)}</span> ${esc(x.gong || x.name || '')}　${esc(x.note || '')}<br><small>出处：${esc(x.source || '')}</small></li>`).join('') : '<li>本局未见显著吉方</li>') + `</ul>` +
      patternHtml +
      `<p class="hint">${esc(Q.boundaryNote ? Q.boundaryNote() : '')}</p>`;
    // 追加三法起局对照（独立区块，失败不影响上方拆补法盘）
    renderQimenMethods({ year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), hour: 2, termName: term });
  } catch (e) { box.innerHTML = '<div class="empty-state">奇门排盘失败：' + esc(e.message || String(e)) + '</div>'; }
}

/**
 * 奇门三法起局对照（拆补法 / 置闰法 / 茅山法）。
 * 由 showQimenPan 在起局后调用，结果渲染到独立区块 #qimenMethodsResult。
 * 展示各法 method/dun/ju/yuan 与 agreements（局数/阴阳遁是否一致），并附 boundaryNote。
 */
function qimenMethodsHtml(ctx) {
  const QM = ENGINE.QimenMethods;
  if (!QM || typeof QM.compareMethods !== 'function' || !DATA.qimenTables) {
    return '<div class="empty-state">三法起局引擎或奇门数据表未加载，对照暂不可用。</div>';
  }
  let r;
  try {
    r = QM.compareMethods(ctx, DATA.qimenTables);
  } catch (e) {
    console.warn('三法起局对照失败（已跳过）', e);
    return '<div class="empty-state">三法起局对照失败：' + esc(e.message || String(e)) + '</div>';
  }
  const methods = Array.isArray(r && r.methods) ? r.methods : [];
  if (!methods.length) return '<div class="empty-state">引擎未返回三法起局结果。</div>';
  const ag = r.agreements || {};
  const rows = methods.map((m) =>
    `<div class="qm-method">` +
      `<div class="qm-method__head"><strong>${esc(m.method || '未提供')}</strong>` +
        `<span><span class="tag">${esc(m.dun || '—')}</span> <span class="tag">${esc(m.ju ?? '—')} 局</span> <span class="tag">${esc(m.yuan || '—')}元</span></span></div>` +
      (m.futou && m.futou.ganzhi ? `<div class="qm-method__futou">符头：${esc(m.futou.ganzhi)}${m.futou.note ? '　' + esc(m.futou.note) : ''}</div>` : '') +
      (m.zhirun && m.zhirun.known ? `<div class="qm-method__futou">典籍超接（奇门统宗）：${esc(m.zhirun.state)}·符头超${esc(m.zhirun.superDays)}日${m.jieQi ? '　节交接' + esc(m.jieQi.localDate) : ''}${m.zhirun.juGeNote ? '<br><small>' + esc(m.zhirun.juGeNote) + '</small>' : ''}</div>` : '') +
      (m.jieQi && m.jieQi.known && m.method !== '置闰法' ? `<div class="qm-method__futou">精确节气：${esc(m.jieQi.term)}交接${esc(m.jieQi.localDate)}，距节${esc(Number(m.jieQi.daysSince).toFixed(1))}日</div>` : '') +
      `<details class="qm-method__more"><summary>起局依据与盘面</summary>` +
        `<p class="qm-method__note">${esc(m.note || '')}</p>` +
        (m.pan && Array.isArray(m.pan.地盘) ? `<div class="qm-method__pan">地盘：${esc(m.pan.地盘.map((x) => (x && x.name) || '—').join(' '))}</div>` : '') +
        `<p class="qm-method__source">出处：${esc(m.source || '原文待考，流派有异')}</p>` +
      `</details>` +
    `</div>`).join('');

  return `<div class="qm-block">` +
      `<h3 class="qm-title">三法起局对照 <small>拆补法 / 置闰法 / 茅山法 · 置闰/茅山据天文精确节气与典籍规则</small></h3>` +
      `<div class="qm-agreements">` +
        `<span class="tag ${ag.sameJu ? 'tag--good' : ''}">局数${ag.sameJu ? '一致' : '不一致'}</span>` +
        `<span class="tag ${ag.sameDun ? 'tag--good' : ''}">阴阳遁${ag.sameDun ? '一致' : '不一致'}</span>` +
      `</div>` +
      rows +
      `<p class="qm-note">${esc(r.note || '')}</p>` +
      (typeof QM.boundaryNote === 'function' ? `<div class="qm-boundary">${esc(QM.boundaryNote())}</div>` : '') +
    `</div>`;
}
function renderQimenMethods(ctx) {
  const box = $('#qimenMethodsResult');
  if (box) box.innerHTML = qimenMethodsHtml(ctx).replaceAll('<p class="qm-method__source">', '<p class="qm-method__source"><button type="button" class="tag sv-go" data-sv="奇门遁甲" title="在典籍溯源中检索出处">溯源</button> ');
}

/** 排玄空盘，展示旺山旺向（文化层） */
function showXuankongPan() {
  const box = $('#advancedPanels');
  if (!box) return;
  const X = ENGINE.Xuankong;
  if (!X || typeof X.paiPan !== 'function' || !DATA.xuankongTables) { box.innerHTML = '<div class="empty-state">玄空引擎或数据表未加载。</div>'; return; }
  try {
    const zuoshan = ($('#fangweiZuoshan') && $('#fangweiZuoshan').value || state.profile.zuoshan || '').trim();
    if (!zuoshan) { toast('请先输入坐山，如「子山午向」'); return; }
    const parse = /(.+?)山(.+?)向/.exec(zuoshan);
    const zuo = parse ? parse[1] + '山' : zuoshan.slice(0, 2);
    const xiang = parse ? parse[2] + '山' : '';
    if (!xiang) { toast('坐山请填完整，如「子山午向」'); return; }
    const yun = X.yunOfYear(parseDate(state.selectedDate).getFullYear(), DATA.xuankongTables) || 9;
    const pan = X.paiPan({ yun, zuoshan: zuo, xiangshan: xiang, tables: DATA.xuankongTables });
    const jz = pan.格局 || {};
    box.innerHTML =
      `<div class="advanced-head"><strong>${esc(yun)}运 ${esc(zuoshan)}</strong> · 格局「${esc(jz.name || '—')}」</div>` +
      `<div class="xk-pans">` +
        `<div><b>运盘</b><div class="xk-grid">${(pan.运盘 || []).map((n) => `<span>${esc(n)}</span>`).join('')}</div></div>` +
        `<div><b>山盘</b><div class="xk-grid">${(pan.山盘 || []).map((n) => `<span>${esc(n)}</span>`).join('')}</div></div>` +
        `<div><b>向盘</b><div class="xk-grid">${(pan.向盘 || []).map((n) => `<span>${esc(n)}</span>`).join('')}</div></div>` +
      `</div>` +
      `<p class="zuoshan-summary">${esc(pan.note || '')}</p>` +
      `<p class="hint">${esc(X.boundaryNote ? X.boundaryNote() : '')}</p>`;
  } catch (e) { box.innerHTML = '<div class="empty-state">玄空排盘失败：' + esc(e.message || String(e)) + '</div>'; }
}

/* ============================ 可视化仿真罗盘盘面 ============================
 * 纯 SVG 动态生成（无图片依赖），分三层：外圈二十四山刻度环、中圈八卦宫位、
 * 内圈天池/朱砂指针。子山在正上方（0°），度数顺时针增大（与传统罗盘一致）。
 * 采用「盘面随度数旋转、指针固定指向正上方」的表现：指针所指即当前坐山，
 * 度数越大盘面逆时针转得越多，指针始终指北——与方位角读数一一对应。
 * 交互：数字/滑块实时联动、拖动盘面旋转、点击山名定位、正北归零。
 * 结果区仍由 runCompass() 渲染；任何度数变化都会重新计算并刷新结果。
 * 引擎/数据缺失时盘面仍可绘制（数据来自内置二十四山顺序），结果区优雅降级。
 * ========================================================================== */

/** 二十四山顺时针次序（与 src/compass.js SHAN_ORDER 一致：子 0°，每山 15°） */
const COMPASS_SHAN = [
  '子', '癸', '丑', '艮', '寅', '甲', '卯', '乙', '辰', '巽', '巳', '丙',
  '午', '丁', '未', '坤', '申', '庚', '酉', '辛', '戌', '乾', '亥', '壬'
];
/** 每卦辖三山：卦名 → 起始山索引（按 SHAN_ORDER 顺时针每 3 山一组，子起坎） */
// center = 该卦「正中山」的索引，卦名标注在 center*15°（山中心），与山名/指针口径一致。
const COMPASS_GUA = [
  { name: '坎', start: 0,  center: 0  },  // 壬(23)子(0)癸(1)，正中山=子 0°
  { name: '艮', start: 2,  center: 3  },  // 丑艮寅，正中山=艮 45°
  { name: '震', start: 5,  center: 6  },  // 甲卯乙，正中山=卯 90°
  { name: '巽', start: 8,  center: 9  },  // 辰巽巳，正中山=巽 135°
  { name: '离', start: 11, center: 12 },  // 丙午丁，正中山=午 180°
  { name: '坤', start: 14, center: 15 },  // 未坤申，正中山=坤 225°
  { name: '兑', start: 17, center: 18 },  // 庚酉辛，正中山=酉 270°
  { name: '乾', start: 20, center: 21 }   // 戌乾亥，正中山=乾 315°
];

const COMPASS_SVG_NS = 'http://www.w3.org/2000/svg';
/** 罗盘盘面状态（全局单例，DOM 元素引用在 init 时缓存） */
const compassView = {
  ready: false,
  stage: null,
  disc: null,     // 旋转的盘面 <g>
  needle: null,   // 固定指针 <g>
  read: null,
  degree: 0,
  drag: null,     // 拖动状态：{pointerId, startAngle, startDegree}
  sensor: null    // 手机方向传感器：{active, handler, mode:'magnetic'|'relative', raf, lastAt, history, smoothed, event}
};

/** 将度数归一到 [0,360)，非法值回落 0 */
function compassNormDegree(d) {
  const n = Number(d);
  return Number.isFinite(n) ? ((n % 360) + 360) % 360 : 0;
}

/** 创建 SVG 元素（设属性与文本；使用带命名空间的标签名） */
function compassSvgEl(name, attrs, text) {
  const el = document.createElementNS(COMPASS_SVG_NS, name);
  if (attrs) Object.keys(attrs).forEach((k) => el.setAttribute(k, String(attrs[k])));
  if (text != null) el.textContent = String(text);
  return el;
}

/** 生成罗盘盘面 SVG，返回 root 元素；仅构建一次，之后只改 transform 与读数 */
function buildCompassSvg() {
  const svg = compassSvgEl('svg', {
    viewBox: '0 0 300 300', role: 'img',
    'aria-label': '方位罗盘：外圈二十四山、中圈八卦、内圈朱砂指针'
  });
  // 宣纸底与外框
  svg.appendChild(compassPlates());
  // 盘面随度数旋转的分组
  const disc = document.createElementNS(COMPASS_SVG_NS, 'g');
  disc.setAttribute('class', 'compass-plate__disc');
  disc.setAttribute('id', 'compassPlateDisc');
  svg.appendChild(disc);

  // —— 最外圈：24 山刻度环（半径 120-146） ——
  const rOuter = 146, rInner = 118;
  for (let i = 0; i < 24; i++) {
    // 刻度线画在山与山的分界（i*15+7.5°）；山名画在山中心（i*15°），与引擎
    // shanOfDegree「子山中心 0°、范围 352.5–7.5°」口径一致，指针指 0° 正对子字。
    const boundary = i * 15 + 7.5;
    const isCardinal = i % 6 === 0; // 子/卯/午/酉 四正
    const radialStart = isCardinal ? 130 : 136;
    const [x1, y1] = pointOn(150, 150, radialStart, boundary);
    const [x2, y2] = pointOn(150, 150, rInner, boundary);
    disc.appendChild(line(x1, y1, x2, y2, isJiazi(i) ? 'var(--cinnabar)' : 'var(--accent)', isCardinal ? 1.6 : 1));
    // 山名点击热区：每山一个 15° 环形扇区（互不重叠），透明可点，便于点击定位到山中心度数
    // 热区在 DOM 中置于山名之前，便于 CSS 用兄弟选择器做 hover 高亮
    const hit = compassSvgEl('path', {
      d: compassSectorPath(150, 150, 114, 148, i * 15 - 7.5, i * 15 + 7.5),
      class: 'compass-plate__shan-hit',
      'data-shan-index': String(i),
      role: 'button', tabindex: '0'
    });
    disc.appendChild(hit);
    // 山名标注在各山中心（i*15°），使指针（0°）正对子字
    const mid = i * 15;
    const [lx, ly] = pointOn(150, 150, 127, mid);
    const label = compassSvgEl('text', {
      x: lx.toFixed(2), y: (ly + 4).toFixed(2),
      'text-anchor': 'middle', class: 'compass-plate__shan-label'
    }, COMPASS_SHAN[i]);
    disc.appendChild(label);
  }
  // 外圈两条同心圆
  disc.appendChild(circle(150, 150, rOuter, 'none', 'var(--ink-2)', 1.2));
  disc.appendChild(circle(150, 150, rInner, 'none', 'var(--line)', 1));

  // —— 中圈：八卦宫位（半径 92-114）——
  COMPASS_GUA.forEach((g) => {
    // 卦名标注在该卦「正中山」的中心（center*15°），与山名、指针口径完全一致。
    const mid = g.center * 15;
    const [gx, gy] = pointOn(150, 150, 103, mid);
    disc.appendChild(compassSvgEl('text', {
      x: gx.toFixed(2), y: (gy + 5).toFixed(2),
      'text-anchor': 'middle', class: 'compass-plate__gong-label'
    }, g.name));
  });
  disc.appendChild(circle(150, 150, 114, 'none', 'var(--line)', 1));
  disc.appendChild(circle(150, 150, 90, 'none', 'var(--line)', 1));

  // —— 内圈：天池（半径 44）与刻度 ——
  svg.appendChild(circle(150, 150, 62, 'var(--card-2)', 'var(--accent)', 1.4));
  svg.appendChild(circle(150, 150, 44, 'var(--card)', 'var(--line)', 1));
  for (let i = 0; i < 12; i++) {
    const a = i * 30;
    const [x1, y1] = pointOn(150, 150, 62, a);
    const [x2, y2] = pointOn(150, 150, i % 3 === 0 ? 53 : 57, a);
    svg.appendChild(line(x1, y1, x2, y2, 'var(--ink-3)', 1));
  }
  svg.appendChild(compassSvgEl('text', {
    x: 150, y: 143, 'text-anchor': 'middle', class: 'compass-plate__center-label'
  }, '天池'));
  // 度数读数（天池内下方，随更新）
  const read = compassSvgEl('text', {
    x: 150, y: 168, 'text-anchor': 'middle', id: 'compassPlateSvgRead',
    style: 'font-family:var(--font-sans);font-size:14px;font-weight:700;fill:var(--cinnabar)'
  }, '0°');
  svg.appendChild(read);
  compassView.read = read;

  // —— 固定朱砂指针（指向正上方/正北），始终不动 ——
  const needle = document.createElementNS(COMPASS_SVG_NS, 'g');
  needle.setAttribute('class', 'compass-plate__needle');
  needle.setAttribute('id', 'compassPlateNeedle');
  needle.appendChild(compassSvgEl('path', {
    d: 'M150 97 L145 150 L150 143 L155 150 Z', style: 'fill:var(--cinnabar)'
  }));
  needle.appendChild(compassSvgEl('path', {
    d: 'M150 203 L145 150 L150 157 L155 150 Z', style: 'fill:var(--ink-3)'
  }));
  needle.appendChild(circle(150, 150, 5, 'var(--cinnabar)', 'var(--card)', 1));
  svg.appendChild(needle);
  compassView.needle = needle;
  compassView.disc = disc;
  return svg;
}

/** 宣纸底纹（细网格 + 双线边框），作为盘面最底层 */
function compassPlates() {
  const g = document.createElementNS(COMPASS_SVG_NS, 'g');
  g.appendChild(circle(150, 150, 148, 'var(--card)', 'var(--ink-2)', 1.6));
  g.appendChild(circle(150, 150, 151, 'none', 'var(--line)', 0.8));
  // 宣纸细纹：细十字线，极淡
  for (let a = 0; a < 360; a += 15) {
    const [x1, y1] = pointOn(150, 150, 62, a);
    const [x2, y2] = pointOn(150, 150, 146, a);
    g.appendChild(line(x1, y1, x2, y2, 'var(--line)', 0.35));
  }
  return g;
}

/** 判断某山是否为天元（子午卯酉，索引 %6==0）——用于刻度线强调 */
function isJiazi(i) { return i % 6 === 0; }

/** 极坐标点（角度以正上方为 0°，顺时针为正） */
function pointOn(cx, cy, r, angleDeg) {
  const rad = (angleDeg - 90) * Math.PI / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

/** 环形扇区路径：角度范围 [startAngle, endAngle]（以正上方为 0°，顺时针为正） */
function compassSectorPath(cx, cy, rIn, rOut, startAngle, endAngle) {
  const [x1, y1] = pointOn(cx, cy, rOut, startAngle);
  const [x2, y2] = pointOn(cx, cy, rOut, endAngle);
  const [x3, y3] = pointOn(cx, cy, rIn, endAngle);
  const [x4, y4] = pointOn(cx, cy, rIn, startAngle);
  const large = (endAngle - startAngle) > 180 ? 1 : 0;
  const f = (n) => n.toFixed(2);
  return `M${f(x1)} ${f(y1)} A${rOut} ${rOut} 0 ${large} 1 ${f(x2)} ${f(y2)} ` +
         `L${f(x3)} ${f(y3)} A${rIn} ${rIn} 0 ${large} 0 ${f(x4)} ${f(y4)} Z`;
}

/** SVG 线段（颜色走 style，确保 var() 主题变量在 SVG 中可靠生效） */
function line(x1, y1, x2, y2, stroke, width) {
  return compassSvgEl('line', {
    x1: x1.toFixed(2), y1: y1.toFixed(2),
    x2: x2.toFixed(2), y2: y2.toFixed(2),
    style: `fill:none;stroke:${stroke};stroke-width:${width}`
  });
}
/** SVG 圆（颜色走 style，确保 var() 主题变量在 SVG 中可靠生效） */
function circle(cx, cy, r, fill, stroke, width) {
  return compassSvgEl('circle', { cx, cy, r, style: `fill:${fill};stroke:${stroke};stroke-width:${width}` });
}

/** 初始化罗盘可视化：构建 SVG、绑定交互，失败时静默降级（不影响文字模拟器） */
function initCompassPlate() {
  try {
    const stage = $('#compassPlateStage');
    if (!stage) return;
    stage.innerHTML = '';
    const svg = buildCompassSvg();
    stage.appendChild(svg);
    compassView.stage = stage;
    compassView.ready = true;

    // 点击山名热区：定位到该山中点度数（24 山由各自透明圆热区覆盖外圈）
    stage.addEventListener('click', (e) => {
      if (compassView.suppressClick) { compassView.suppressClick = false; return; }
      const hit = e.target.closest && e.target.closest('[data-shan-index]');
      if (!hit) return;
      const i = Number(hit.getAttribute('data-shan-index'));
      if (!Number.isInteger(i) || i < 0 || i > 23) return;
      setCompassDegree(i * 15, 'plate'); // 定位到该山中心，使指针正对山名
    });

    // 拖动盘面旋转：按指针相对圆心的角度差增量改变 degree
    stage.addEventListener('pointerdown', onCompassPointerDown);
    stage.addEventListener('pointermove', onCompassPointerMove);
    stage.addEventListener('pointerup', onCompassPointerUp);
    stage.addEventListener('pointercancel', onCompassPointerUp);
    stage.addEventListener('lostpointercapture', onCompassPointerUp);

    const zero = $('#compassNorthZero');
    if (zero) zero.addEventListener('click', () => setCompassDegree(0, 'plate'));

    // 初始盘面 = 当前输入框度数
    const num = $('#compassDegreeNum'), range = $('#compassDegreeRange');
    const d = num && num.value !== '' ? num.value : (range ? range.value : 0);
    setCompassDegree(compassNormDegree(d), 'init', true);
  } catch (e) {
    console.warn('可视化罗盘盘面初始化失败（文字模拟器不受影响）', e);
  }
}

/** 由事件坐标算出指针相对盘心的角度（以正上方为 0°，顺时针为正，0-360） */
function compassPointerAngle(e) {
  const rect = compassView.stage.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let a = Math.atan2(e.clientX - cx, cy - e.clientY) * 180 / Math.PI;
  if (a < 0) a += 360;
  return a;
}

function onCompassPointerDown(e) {
  if (!compassView.ready) return;
  // 点击山名热区交给 click 处理，不启动拖动（避免点击后角度漂移）
  if (e.target.closest && e.target.closest('[data-shan-index]')) return;
  try { compassView.stage.setPointerCapture(e.pointerId); } catch (_) { /* 某些环境不支持 */ }
  compassView.drag = { id: e.pointerId, angle: compassPointerAngle(e), degree: compassView.degree };
  e.preventDefault();
}
function onCompassPointerMove(e) {
  const d = compassView.drag;
  if (!d || e.pointerId !== d.id) return;
  const a = compassPointerAngle(e);
  let delta = a - d.angle;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  if (Math.abs(delta) < 1) return; // 抖动阈值：小于 1° 不视为拖动
  d.moved = true;
  // 盘面随度数逆时针旋转：指针顺时针转 delta → 度数减小 delta
  setCompassDegree(compassNormDegree(d.degree - delta), 'plate');
  e.preventDefault();
}
function onCompassPointerUp(e) {
  const d = compassView.drag;
  if (!d || e.pointerId !== d.id) return;
  compassView.drag = null;
  if (d.moved) compassView.suppressClick = true; // 拖动后抑制一次 click，避免误定位
  try { compassView.stage.releasePointerCapture(e.pointerId); } catch (_) { /* 已释放 */ }
}

/** 统一的度数入口：更新 SVG 盘面/读数/输入框 → 刷新结果区 */
function setCompassDegree(degree, source, skipResult) {
  const deg = compassNormDegree(degree);
  compassView.degree = deg;

  // 盘面旋转：子山（0°）在正上方，度数增大 → 盘面逆时针转 deg
  if (compassView.disc) compassView.disc.setAttribute('transform', `rotate(${(-deg).toFixed(2)} 150 150)`);
  // 天池读数：按山区间 [中心-7.5°, 中心+7.5°) 判定，边界 7.5° 归本山，与引擎口径一致
  const shanIdx = (Math.floor((deg + 7.5) / 15) % 24 + 24) % 24;
  const shan = COMPASS_SHAN[shanIdx];
  if (compassView.read) compassView.read.textContent = `${deg.toFixed(1)}° ${shan}山`;
  const readChip = $('#compassPlateRead');
  if (readChip) readChip.textContent = `${shan}山 · ${deg.toFixed(1)}°`;

  // 同步数字/滑块（避免与输入事件互相递归触发）
  const num = $('#compassDegreeNum'), range = $('#compassDegreeRange');
  const v = String(Math.round(deg * 10) / 10);
  if (source !== 'num' && num && num.value !== v) num.value = v;
  if (source !== 'range' && range && range.value !== v) range.value = v;

  // 三针信息层/对照表随度数同步（切针不改 degree，故这里只由度数变化驱动）
  refreshCompassNeedles();

  // 结果联动（debounce 由 refreshCompassResult 内部处理）
  if (!skipResult) refreshCompassResult();
}

/* ------------------------------------------------------------------ 随手机转动（设备方向传感器） */

/** 更新「随手机转动」状态提示与按钮开关态 */
function setCompassSensorStatus(text, state) {
  const box = $('#compassSensorStatus');
  if (box) {
    box.textContent = text;
    box.classList.toggle('is-active', state === 'active');
    box.classList.toggle('is-degraded', state === 'degraded');
  }
  const btn = $('#compassSensorBtn');
  if (btn) {
    // 按钮开关态跟随传感器真实状态（暂停时仍视为开启，避免隐藏/恢复时闪烁）
    const on = Boolean(compassView.sensor && compassView.sensor.active);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.textContent = on ? '关闭随手机转动' : '随手机转动';
  }
}

/** 停止监听设备方向传感器，复位按钮状态（不改动当前度数） */
function stopCompassSensor(note) {
  const s = compassView.sensor;
  if (s && s.handler) {
    try { window.removeEventListener(s.eventType || 'deviceorientation', s.handler, true); }
    catch (e) { console.warn('移除设备方向监听失败（忽略）', e); }
  }
  if (s && s.raf) {
    try { cancelAnimationFrame(s.raf); } catch (e) { /* 忽略 */ }
  }
  compassView.sensor = null;
  setCompassSensorStatus(note || '手机转向已关闭，可继续手动输入、拖动或点山名定位。', 'idle');
}

/**
 * 传感器事件 → { degree, mode }。诚实口径：webkitCompassHeading 与 absolute+alpha
 * 给出的都是「磁北」参考而非地理真北；仅无绝对参考的 alpha 才是「相对」方向。
 * 真北换算（磁偏角补偿）在下游 raf 回调里做，这里只报告原始磁北/相对值。
 */
function compassHeadingFromEvent(e) {
  const webkit = Number(e && e.webkitCompassHeading);
  if (Number.isFinite(webkit)) return { degree: compassNormDegree(webkit), mode: 'magnetic' };
  const alpha = Number(e && e.alpha);
  // W3C alpha：0°=设备顶部指北、逆时针增加（90°=西、270°=东）；
  // 罗盘方位角顺时针，故绝对方向须取 360-alpha（相对模式原样返回，见下）。
  if (e && e.absolute === true) {
    const M = ENGINE && ENGINE.CompassSensorMath;
    const bearing = (M && typeof M.alphaToBearing === 'function')
      ? M.alphaToBearing(alpha) : ((360 - compassNormDegree(alpha)) % 360 + 360) % 360;
    return { degree: compassNormDegree(bearing), mode: 'magnetic' };
  }
  const deg = compassNormDegree(alpha);
  return { degree: deg, mode: 'relative' };
}

/** 读取磁偏角补偿输入（东偏正、西偏负），非法值按 0 */
function compassDeclination() {
  const el = $('#compassDeclination');
  const n = Number(el && el.value);
  return Number.isFinite(n) ? Math.max(-30, Math.min(30, n)) : 0;
}

/** 统一的传感器状态文案（术语统一，消除英文残留与各处漂移） */
function compassSensorMessage(mode, declination) {
  const M = ENGINE && ENGINE.CompassSensorMath;
  if (M && typeof M.modeLabel === 'function') return M.modeLabel(mode, declination);
  if (mode === 'relative') return '相对方向（非真北）：盘面仅相对设备初始朝向，请以手动方式校准。';
  return '方向已连接：读数为磁北近似，未做磁偏角校正，不是地理真北。';
}

/** 打开设备方向监听（requestPermission 必须在用户手势内 await，见 toggleCompassSensor） */
function startCompassSensor(mode) {
  const s = compassView.sensor;
  if (!s) return;
  // 先清理可能存在的旧监听（防御性，正常路径由 stop 负责）
  if (s.handler) {
    try { window.removeEventListener(s.eventType || 'deviceorientation', s.handler, true); } catch (e) { /* 忽略 */ }
  }
  s.mode = mode === 'relative' ? 'relative' : 'magnetic';
  s.active = true;
  // 高频事件节流：requestAnimationFrame 合并 + 至少 50ms 间隔，避免每帧重排三针/结果
  s.raf = null;
  s.lastAt = 0;
  s.history = [];       // 圆周平滑窗口（circular mean，不能用线性平均）
  s.smoothed = null;    // 当前平滑值
  s.latestEv = null;    // 最新事件快照（raf 排队期间用最新值，避免滞后一帧）
  const M = ENGINE && ENGINE.CompassSensorMath;
  s.handler = (ev) => {
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    if (now - s.lastAt < 50) return;
    s.lastAt = now;
    // 无论是否已有 raf 排队，都先更新快照：raf 执行时读最新读数而非排队瞬间的旧事件
    s.latestEv = (M && typeof M.snapshotEvent === 'function')
      ? M.snapshotEvent(s.latestEv, ev) : ev;
    if (s.raf) return;
    s.raf = requestAnimationFrame(() => {
      s.raf = null;
      if (!s.active) return;
      const useEv = s.latestEv || ev;
      const { degree, mode: m } = compassHeadingFromEvent(useEv);
      const decl = compassDeclination();
      // 磁北 + 磁偏角 = 真北近似；relative 无绝对参考，不做补偿
      let value = (m === 'magnetic' && M && typeof M.magneticToTrue === 'function')
        ? M.magneticToTrue(degree, decl) : degree;
      // 圆周平滑：5 样本 circular mean + 0.6° 死区，抑制静止抖动与 359°/1° 跳变
      if (M && typeof M.circularMean === 'function') {
        s.history.push(value);
        if (s.history.length > 5) s.history.shift();
        const avg = M.circularMean(s.history);
        if (avg != null) value = avg;
        if (s.smoothed != null && typeof M.deadzone === 'function') value = M.deadzone(s.smoothed, value, 0.6);
        s.smoothed = value;
      }
      // setCompassDegree 内部已 refreshCompassNeedles()（三针信息/对照表），skipResult=true 只跳过
      // 耗时的文字结果重算，避免高频传感器事件卡顿；用户停手后点「模拟」可取回文字结果。
      setCompassDegree(value, 'sensor', true);
      if (m !== s.mode) {
        s.mode = m;
        setCompassSensorStatus(compassSensorMessage(m, decl), m === 'magnetic' ? 'active' : 'degraded');
      }
    });
  };
  // 降级链：优先 deviceorientationabsolute（Chrome/Android 绝对方向），回退 deviceorientation
  s.eventType = 'deviceorientation';
  try {
    if ('ondeviceorientationabsolute' in window) {
      window.addEventListener('deviceorientationabsolute', s.handler, true);
      s.eventType = 'deviceorientationabsolute';
    } else {
      window.addEventListener('deviceorientation', s.handler, true);
    }
  } catch (e) {
    if (s.eventType === 'deviceorientationabsolute') {
      try {
        window.addEventListener('deviceorientation', s.handler, true);
        s.eventType = 'deviceorientation';
      } catch (e2) {
        compassView.sensor = null;
        setCompassSensorStatus('无法开启方向传感器：' + (e2 && e2.message ? e2.message : String(e2)) + '；请继续手动操作。', 'degraded');
        return;
      }
    } else {
      compassView.sensor = null;
      setCompassSensorStatus('无法开启方向传感器：' + (e && e.message ? e.message : String(e)) + '；请继续手动操作。', 'degraded');
      return;
    }
  }
  setCompassSensorStatus(compassSensorMessage(s.mode, compassDeclination()), s.mode === 'magnetic' ? 'active' : 'degraded');
}

/** 按钮入口：切换传感器；iOS 权限请求在用户手势内 await，绝不延后到异步回调 */
async function toggleCompassSensor() {
  if (compassView.sensor && compassView.sensor.active) {
    stopCompassSensor();
    return;
  }
  // 安全上下文检测：局域网 http 下浏览器不提供方向传感器，明确降级说明而非静默失败
  if (typeof window.isSecureContext !== 'undefined' && !window.isSecureContext) {
    setCompassSensorStatus(
      '手机转向需 HTTPS 或 localhost；当前为局域网 http，浏览器不提供方向传感器，可继续用手动方式。',
      'degraded'
    );
    return;
  }
  if (typeof DeviceOrientationEvent === 'undefined') {
    setCompassSensorStatus('当前浏览器不支持设备方向传感器，可继续手动输入、拖动或点山名定位。', 'degraded');
    return;
  }
  // iOS 13+：必须在此处（用户手势同步调用栈内）请求权限
  try {
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      let permission;
      try { permission = await DeviceOrientationEvent.requestPermission(); }
      catch (e) {
        setCompassSensorStatus('方向传感器权限请求失败：' + (e && e.message ? e.message : String(e)) + '；可继续手动操作。', 'degraded');
        return;
      }
      if (permission !== 'granted') {
        setCompassSensorStatus('未授权方向传感器（' + String(permission) + '）；可继续手动输入、拖动或点山名定位。', 'degraded');
        return;
      }
    }
  } catch (e) {
    setCompassSensorStatus('方向传感器不可用：' + (e && e.message ? e.message : String(e)) + '；可继续手动操作。', 'degraded');
    return;
  }
  // 先占一个未激活的占位对象，startCompassSensor 会填充 handler/mode
  compassView.sensor = { active: false, handler: null, mode: 'magnetic', raf: null, lastAt: 0, history: [], smoothed: null, eventType: 'deviceorientation' };
  startCompassSensor('magnetic');
}

/** 绑定按钮与页面生命周期：离页/隐藏时暂停监听省电，回来恢复 */
function initCompassSensor() {
  const btn = $('#compassSensorBtn');
  if (btn) btn.addEventListener('click', () => { toggleCompassSensor(); });
  document.addEventListener('visibilitychange', () => {
    const s = compassView.sensor;
    if (!s || !s.active) return;
    if (document.hidden) {
      if (s.handler) window.removeEventListener(s.eventType || 'deviceorientation', s.handler, true);
      s.paused = true;
      setCompassSensorStatus('页面隐藏，手机转向已暂停以省电；回到页面后自动恢复。', 'idle');
    } else if (s.paused) {
      s.paused = false;
      if (s.handler) window.addEventListener(s.eventType || 'deviceorientation', s.handler, true);
      setCompassSensorStatus(compassSensorMessage(s.mode, compassDeclination()), s.mode === 'magnetic' ? 'active' : 'degraded');
    }
  });
}

/** 结果区防抖刷新：任何度数变化都重新模拟，保持文字结果与盘面一致 */
let compassResultTimer = null;
function refreshCompassResult() {
  if (compassResultTimer) clearTimeout(compassResultTimer);
  compassResultTimer = setTimeout(() => {
    compassResultTimer = null;
    try { runCompass(); } catch (e) { console.warn('罗盘结果刷新失败', e); }
  }, 90);
}

/** 罗盘模拟器：0-360° 方位角 → Compass.simulate，展示坐山/卦宫/方位/分金/正位或兼向/出卦 */
function runCompass() {
  const box = $('#compassResult');
  if (!box) return;
  const num = $('#compassDegreeNum');
  const range = $('#compassDegreeRange');
  let raw = num && num.value !== '' ? num.value : (range ? range.value : '');
  const degree = Number(raw);
  if (!Number.isFinite(degree)) { toast('请输入有效的方位角（0-360）'); return; }
  const C = ENGINE.Compass;
  if (!C || typeof C.simulate !== 'function' || !DATA.fangweiTables || !DATA.fenjinTables) {
    box.innerHTML = '<div class="empty-state">罗盘引擎或方位/分金数据表未加载，模拟器暂不可用；其余功能不受影响。</div>';
    return;
  }
  let r;
  try {
    r = C.simulate(degree, { fangwei: DATA.fangweiTables, fenjin: DATA.fenjinTables });
  } catch (e) {
    console.warn('罗盘模拟失败', e);
    box.innerHTML = '<div class="empty-state">罗盘模拟失败：' + esc(e.message || String(e)) + '</div>';
    return;
  }
  if (!r || typeof r !== 'object') { box.innerHTML = '<div class="empty-state">引擎未返回罗盘模拟结果。</div>'; return; }

  const jx = r.jianxiang || {};
  const jxText = jx.isJian ? `兼${jx.jianShan || '—'}山` : '下卦正位';
  const jxKind = jx.isJian ? (r.chuGua && r.chuGua.chuGua ? 'bad' : '') : 'good';
  const fj = r.fenjin && r.fenjin.fenjin;
  const fjText = fj ? `${fj.name || '—'}${fj.ganzhi ? '（' + fj.ganzhi + '）' : ''}` : '未查到分金';
  const chuGua = Boolean(r.chuGua && r.chuGua.chuGua);
  box.innerHTML =
    `<div class="compass-result__head"><strong>${esc(r.degree ?? degree)}°</strong>` +
      `<span class="tag ${jxKind ? 'tag--' + jxKind : ''}">${esc(jxText)}</span>` +
      (chuGua ? '<span class="tag tag--bad">出卦 / 骑缝</span>' : '<span class="tag tag--good">未出卦</span>') +
    `</div>` +
    `<div class="compass-grid">` +
      [
        ['坐山', r.shan ? r.shan + '山' : '—'],
        ['卦宫', r.gong ? r.gong + '宫' : '—'],
        ['方位', r.direction || '—'],
        ['分金', fjText],
        ['正位 / 兼向', jxText],
        ['是否出卦', chuGua ? '出卦（跨宫）' : '未出卦'],
      ].map(([k, v]) => `<div class="compass-kv"><span class="compass-kv__k">${esc(k)}</span><b class="compass-kv__v">${esc(v)}</b></div>`).join('') +
    `</div>` +
    (r.summary ? `<p class="compass-summary">${esc(r.summary)}</p>` : '') +
    (jx.note ? `<p class="hl-note">兼向判定：${esc(jx.note)}</p>` : '') +
    (r.chuGua && r.chuGua.note ? `<p class="hl-note">出卦判定：${esc(r.chuGua.note)}</p>` : '') +
    (r.boundary ? `<div class="qizheng-boundary">${esc(r.boundary)}</div>` : '');
  // 正针信息层引用原坐山/分金摘要，结果刷新后同步一次
  renderCompassNeedleInfo(threeNeedlesData());
}

/* ============================ 罗盘三针（正针／中针／缝针） ============================
 * 据《协纪辨方书》卷二·本原二：正针定向、中针格龙（双山五行）、缝针消砂纳水（三合五行），
 * 中缝差一位。切换针只改变"读哪一层"，不改当前 degree（盘面朝向不变）。
 * 引擎缺失时：信息层/对照表显示占位，不影响一针模拟的原有交互。
 * ==================================================================================== */

/** 三针 UI 状态：当前选中针（zheng/zhong/feng），默认正针 */
const compassNeedleView = { selected: 'zheng' };
const COMPASS_NEEDLE_LABELS = { zheng: '正针', zhong: '中针', feng: '缝针' };
const COMPASS_NEEDLE_SYSTEMS = { zheng: '正五行', zhong: '双山五行', feng: '三合五行' };

/** 由当前度数取三针数据；引擎未就绪返回 null（UI 走占位） */
function threeNeedlesData() {
  const T = ENGINE && ENGINE.ThreeNeedles;
  if (!T || typeof T.needlesOf !== 'function') return null;
  try { return T.needlesOf(compassView.degree); }
  catch (e) { console.warn('罗盘三针换算失败', e); return null; }
}

/** 渲染盘面下方"当前针信息层"：山 / 用途 / 双山三合五行局；正针显示原坐山/分金结果摘要 */
function renderCompassNeedleInfo(data) {
  const box = $('#compassNeedleInfo');
  if (!box) return;
  if (!data) {
    box.textContent = '罗盘三针引擎未加载或数据表缺失，三针信息暂不可用；一针模拟不受影响。';
    return;
  }
  const sel = compassNeedleView.selected;
  const needle = data[sel] || data.zheng;
  const name = COMPASS_NEEDLE_LABELS[sel] || '正针';
  const system = COMPASS_NEEDLE_SYSTEMS[sel] || '正五行';
  const parts = [];
  parts.push(`${name}（${system}）· ${needle.shan}山 · ${needle.use || '—'}`);
  if (sel === 'zhong' && needle.shuangshan) {
    parts.push(`双山：${needle.shuangshan.pair.join('')}（${needle.shuangshan.ju}）`);
  } else if (sel === 'feng' && needle.sanhe) {
    parts.push(`三合：${needle.sanhe.pair.join('')}（${needle.sanhe.ju}）`);
  } else if (sel === 'zheng') {
    // 正针沿用原坐山/分金结果：从结果区取一句话摘要，不重复整表
    const fj = ($('#compassResult') || {}).textContent || '';
    const shanMatch = fj.match(/坐山\s*([子癸丑艮寅甲卯乙辰巽巳丙午丁未坤申庚酉辛戌乾亥壬]山)/);
    parts.push(shanMatch ? `原坐山：${shanMatch[1]}` : '原坐山／分金见下方模拟结果');
  }
  parts.push(`中缝差一位`);
  box.textContent = parts.join('；') + '。';
}

/** 渲染三针对照表三行（正针X山(定向)/中针X山(格龙·水局)/缝针X山(消砂纳水·金局)），当前针高亮 */
function renderCompassThreeTable(data) {
  const table = $('#compassThreeTable');
  const boundary = $('#compassThreeBoundary');
  if (!table) return;
  const T = ENGINE && ENGINE.ThreeNeedles;
  if (!data || !T || typeof T.boundaryNote !== 'function') {
    table.innerHTML = '<div class="empty-state">罗盘三针引擎未加载，三针对照暂不可用。</div>';
    if (boundary) boundary.textContent = '';
    return;
  }
  const rows = [
    { id: 'zheng', needle: data.zheng, detail: '定向' },
    { id: 'zhong', needle: data.zhong, detail: data.zhong && data.zhong.shuangshan ? `格龙·${data.zhong.shuangshan.ju}` : '格龙' },
    { id: 'feng', needle: data.feng, detail: data.feng && data.feng.sanhe ? `消砂纳水·${data.feng.sanhe.ju}` : '消砂纳水' },
  ];
  table.innerHTML = rows.map((row) => {
    const n = row.needle || {};
    const active = row.id === compassNeedleView.selected;
    return `<div class="compass-three-row${active ? ' is-active' : ''}" data-needle="${row.id}"` +
           `${active ? ' aria-current="true"' : ''}>` +
           `<span class="compass-three-row__name">${COMPASS_NEEDLE_LABELS[row.id] || row.id}</span>` +
           `<span class="compass-three-row__shan">${esc(n.shan || '—')}山</span>` +
           `<span class="compass-three-row__detail">${esc(row.detail)}</span>` +
           `<span class="compass-three-row__system">${COMPASS_NEEDLE_SYSTEMS[row.id] || ''}</span>` +
           `</div>`;
  }).join('');
  if (boundary) boundary.textContent = T.boundaryNote();
}

/** 三针整体刷新（信息层 + 对照表）；由度数变化与针切换共同调用 */
function refreshCompassNeedles() {
  const data = threeNeedlesData();
  renderCompassNeedleInfo(data);
  renderCompassThreeTable(data);
}

/** 切换选中针：只改 selected 并刷新三针 UI，绝不改当前 degree（盘面朝向不变） */
function setCompassNeedle(id) {
  if (!Object.prototype.hasOwnProperty.call(COMPASS_NEEDLE_LABELS, id)) return;
  compassNeedleView.selected = id;
  $$('#compassNeedleSwitch [data-needle]').forEach((btn) => {
    const active = btn.getAttribute('data-needle') === id;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  refreshCompassNeedles();
}

/** 绑定三针切换：chip 点击与对照表行点击均可切针 */
function initCompassNeedles() {
  const sw = $('#compassNeedleSwitch');
  if (sw) sw.addEventListener('click', (e) => {
    const btn = e.target.closest && e.target.closest('[data-needle]');
    if (btn) setCompassNeedle(btn.getAttribute('data-needle'));
  });
  const table = $('#compassThreeTable');
  if (table) table.addEventListener('click', (e) => {
    const row = e.target.closest && e.target.closest('[data-needle]');
    if (row) setCompassNeedle(row.getAttribute('data-needle'));
  });
  setCompassNeedle('zheng'); // 默认正针，渲染首屏信息
}

/**
 * 七政到山：positionsAt(选定日期) → QizhengApp.evaluateQizhengApp(positions, zuoshan)
 * 新引擎缺失时优雅降级；longitudeToShan 可用则在有经度时附一行到山提示。
 */
function runQizhengShan() {
  const box = $('#qizhengShanResult');
  if (!box) return;
  const zuoshan = (($('#fangweiZuoshan') && $('#fangweiZuoshan').value) || state.profile.zuoshan || '').trim();
  if (!zuoshan) { toast('请先在上方输入坐山，如「子山午向」'); return; }
  const QA = ENGINE.QizhengApp;
  const E = ENGINE.Ephemeris;
  if (!QA || typeof QA.evaluateQizhengApp !== 'function' || !E || typeof E.positionsAt !== 'function') {
    box.innerHTML = '<div class="empty-state">七政到山应用引擎或星历推步模块尚未加载，功能暂不可用；其余功能不受影响。</div>';
    return;
  }
  try {
    const d = parseDate(state.selectedDate);
    const positions = E.positionsAt(d.getFullYear(), d.getMonth() + 1, d.getDate(), 12);
    const r = QA.evaluateQizhengApp(positions, zuoshan);
    if (!r || typeof r !== 'object') { box.innerHTML = '<div class="empty-state">引擎未返回七政到山结果。</div>'; return; }
    const score = Number.isFinite(Number(r.score)) ? Number(r.score) : '—';
    const verdict = String(r.verdict || '中性');
    const kind = /吉|宜/.test(verdict) ? 'good' : /凶|忌/.test(verdict) ? 'bad' : '';
    const points = Array.isArray(r.points) ? r.points : [];

    // 经度 → 坐山提示（可选，引擎提供 longitudeToShan 且档案填了经度时才附）
    let shanHint = '';
    const lon = Number(state.profile.longitude);
    if (typeof QA.longitudeToShan === 'function' && Number.isFinite(lon)) {
      try {
        const shan = QA.longitudeToShan(lon);
        shanHint = `<p class="hint">经度 ${esc(state.profile.longitude)} 对应地利坐山：${esc(typeof shan === 'object' ? (shan.name || JSON.stringify(shan)) : shan)}（仅供参照，不改变上方所填坐山）。</p>`;
      } catch (e) { console.warn('经度换算坐山失败（忽略）', e); }
    }

    box.innerHTML =
      `<div class="qizheng-head"><strong>${esc(zuoshan)}</strong> · <span class="tag ${kind ? 'tag--' + kind : ''}">${esc(verdict)}</span>` +
        `<span class="zuoshan-score">${esc(score)} 分</span></div>` +
      (r.summary ? `<p class="zuoshan-summary">${esc(r.summary)}</p>` : '') +
      (points.length ? `<ul class="zuoshan-points">${points.map((p) => {
        const vk = /凶|忌/.test(String(p.verdict || '')) ? 'bad' : /吉|宜/.test(String(p.verdict || '')) ? 'good' : '';
        return `<li>${p.verdict ? `<span class="tag ${vk ? 'tag--' + vk : ''}">${esc(p.verdict)}</span> ` : ''}` +
          `<strong>${esc(p.rule || p.name || '要点')}</strong>${p.note || p.detail ? '：' + esc(p.note || p.detail) : ''}</li>`;
      }).join('')}</ul>` : '') +
      shanHint +
      (r.boundary ? `<div class="qizheng-boundary">${esc(r.boundary)}</div>` : '') +
      (positions && positions.note ? `<p class="hint">星历口径：${esc(positions.note)}</p>` : '');
  } catch (e) {
    console.warn('七政到山评估失败', e);
    box.innerHTML = '<div class="empty-state">七政到山评估失败：' + esc(e.message || String(e)) + '</div>';
  }
}

/* ------------------------------------------------------------------ 规则浏览器 */

function selectRulePack(id) {
  state.ui.rulePackId = id;
  state.ui.ruleAffairId = '';
  state.ui.ruleId = '';
  renderRules();
}

function renderRules() {
  const kw = state.ui.ruleKeyword.trim().toLowerCase();
  if (!state.ui.rulePackId || !DATA.packs.some((p) => p.id === state.ui.rulePackId)) {
    state.ui.rulePackId = DATA.packs[0] ? DATA.packs[0].id : '';
  }
  $('#rulePackList').innerHTML = DATA.packs.length ? DATA.packs.map((p) =>
    `<button type="button" class="side-item ${p.id === state.ui.rulePackId ? 'is-active' : ''}" data-rule-pack="${esc(p.id)}">${esc(p.name)}</button>`
  ).join('') : '<div class="empty-state">无流派数据</div>';

  const pack = DATA.packs.find((p) => p.id === state.ui.rulePackId);
  const rules = pack ? pack.rules : [];
  const affairIds = [];
  rules.forEach((r) => { if (r.affair && !affairIds.includes(r.affair)) affairIds.push(r.affair); });
  $('#ruleAffairList').innerHTML = affairIds.length ? affairIds.map((id) =>
    `<button type="button" class="side-item ${id === state.ui.ruleAffairId ? 'is-active' : ''}" data-rule-affair="${esc(id)}">${esc(affairName(id))}</button>`
  ).join('') : '<div class="empty-state">该流派暂无规则</div>';

  const matched = rules.filter((r) => {
    if (state.ui.ruleAffairId && r.affair !== state.ui.ruleAffairId) return false;
    if (!kw) return true;
    return `${r.id}${r.reason}${r.sourceText}${r.source}${r.verdict}${affairName(r.affair)}`.toLowerCase().includes(kw);
  });

  if (!matched.length) {
    $('#ruleDetail').innerHTML = `<h2 class="card__title">规则原文</h2><div class="empty-state">没有匹配的规则。试试清空搜索词或切换事项。</div>`;
    return;
  }
  if (!matched.some((r) => r.id === state.ui.ruleId)) state.ui.ruleId = matched[0].id;
  const rule = matched.find((r) => r.id === state.ui.ruleId) || matched[0];
  $('#ruleDetail').innerHTML =
    `<div class="rule-detail__head"><h2 class="card__title">${esc(affairName(rule.affair))} · ${esc(rule.id)}</h2>` +
      `<span class="tag ${verdictKind(rule.verdict) === 'good' ? 'tag--good' : verdictKind(rule.verdict) === 'bad' ? 'tag--bad' : ''}">${esc(rule.verdict)} · ${esc(rule.weight ?? 0)}分</span></div>` +
    `<div class="rule-detail__cond">条件：${esc(JSON.stringify(rule.when || {}))}</div>` +
    `<div class="rule-detail__quote">${esc(rule.sourceText || '（原文待考）')}</div>` +
    `<p>${esc(rule.reason || '')}</p>` +
    `<p class="rule-detail__meta">出处：${esc(rule.source || '未注明')}　｜　流派：${esc(pack ? pack.name : '')}</p>` +
    `<div class="quick-dates" style="margin-top:10px">${matched.slice(0, 12).map((r) =>
      `<button type="button" class="chip ${r.id === rule.id ? 'is-active' : ''}" data-rule-id="${esc(r.id)}">${esc(r.id)}</button>`
    ).join('')}</div>` +
    (matched.length > 12 ? `<p class="hint">共 ${matched.length} 条规则，显示前 12 条快捷入口。</p>` : '');
}

/* ------------------------------------------------------------------ 第七批：案例库（文化层对照） */

/** 案例库是否可用：Cases 引擎已加载且数据已注入 */
function casesReady() {
  const C = ENGINE.Cases;
  return Boolean(C && typeof C.searchCases === 'function' && DATA.casesData);
}

/** 取案例库 facets（分类/标签），引擎缺失时从数据本地降级提取 */
function caseFacets() {
  const C = ENGINE.Cases;
  if (C && typeof C.facets === 'function') {
    try { return C.facets(); } catch (e) { /* 回落本地 */ }
  }
  const cases = (DATA.casesData && Array.isArray(DATA.casesData.cases)) ? DATA.casesData.cases : [];
  return {
    categories: [...new Set(cases.map((c) => c.category))].filter(Boolean),
    tags: [...new Set(cases.flatMap((c) => c.tags || []))].filter(Boolean).sort(),
    total: cases.length,
  };
}

/** 检索案例：优先引擎 searchCases，缺失时本地降级 */
function caseSearch(query) {
  const C = ENGINE.Cases;
  if (C && typeof C.searchCases === 'function') {
    try { return C.searchCases(query); } catch (e) { console.warn('案例检索失败', e); }
  }
  const cases = (DATA.casesData && Array.isArray(DATA.casesData.cases)) ? DATA.casesData.cases : [];
  const kw = String(query.keyword || '').trim().toLowerCase();
  return cases.filter((c) => {
    if (query.category && c.category !== query.category) return false;
    if (query.tag && !(c.tags || []).includes(query.tag)) return false;
    if (query.affair && c.affair !== query.affair && c.affair !== '通用') return false;
    if (!kw) return true;
    return [c.title, c.description, c.lesson, (c.keyPoints || []).join(' '), (c.tags || []).join(' ')]
      .join(' ').toLowerCase().includes(kw);
  });
}

/** 渲染案例库页面（筛选下拉 / 列表 / 详情 / 推荐 / 对照） */
function renderCases() {
  const kw = state.ui.caseKeyword.trim().toLowerCase();
  const listBox = $('#caseList');
  if (!listBox) return;

  if (!casesReady()) {
    $('#caseCategory').innerHTML = '<option value="">全部分类</option>';
    $('#caseTag').innerHTML = '<option value="">全部标签</option>';
    listBox.innerHTML = '<div class="hl-placeholder">案例库引擎或数据加载中或缺失，检索暂不可用；其余功能不受影响。</div>';
    const rec = $('#caseRecommendList');
    if (rec) rec.innerHTML = '<div class="empty-state">案例库未就绪。</div>';
    return;
  }

  const f = caseFacets();
  const fillSelect = (sel, items, cur, allLabel) => {
    if (!sel) return;
    sel.innerHTML = `<option value="">${allLabel}</option>` +
      items.map((x) => `<option value="${esc(x)}" ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('');
  };
  fillSelect($('#caseCategory'), f.categories, state.ui.caseCategory, '全部分类');
  fillSelect($('#caseTag'), f.tags, state.ui.caseTag, '全部标签');

  const result = caseSearch({ keyword: kw, category: state.ui.caseCategory, tag: state.ui.caseTag });
  const label = $('#caseListLabel');
  if (label) label.textContent = `案例列表（${result.length} / ${f.total || result.length}）`;
  if (!result.length) {
    listBox.innerHTML = '<div class="empty-state">没有匹配的案例。试试清空搜索词或筛选条件。</div>';
  } else {
    listBox.innerHTML = result.map((c) => {
      const sel = state.ui.caseComparePick.includes(c.id);
      const lesson = String(c.lesson || '');
      return `<div class="case-item ${state.ui.caseId === c.id ? 'is-open' : ''}" data-case="${esc(c.id)}">` +
        `<div class="case-item__head">` +
          `<button type="button" class="case-item__open" data-case-open="${esc(c.id)}">` +
            `<strong>${esc(c.title || c.id)}</strong>` +
            `<span class="case-item__meta">${esc(c.category || '未分类')} · ${esc(c.period || '时段待考')}</span>` +
          `</button>` +
          `<label class="case-item__pick" title="对照选中"><input type="checkbox" data-case-pick="${esc(c.id)}" ${sel ? 'checked' : ''}>选</label>` +
        `</div>` +
        `<p class="case-item__lesson">启示：${esc(lesson.slice(0, 60))}${lesson.length > 60 ? '…' : ''}</p>` +
        `<div class="case-item__tags">${(c.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` +
      `</div>`;
    }).join('');
  }
  renderCaseDetail();
  renderCaseRecommend();
  renderCaseCompareCount();
}

/** 渲染当前选中案例详情（description/keyPoints/lesson/sources/tags） */
function renderCaseDetail() {
  const box = $('#caseDetail');
  if (!box) return;
  if (!state.ui.caseId) { box.hidden = true; box.innerHTML = ''; return; }
  let c = null;
  const C = ENGINE.Cases;
  if (C && typeof C.getCase === 'function') {
    try { c = C.getCase(state.ui.caseId); } catch (e) { /* 回落 */ }
  }
  if (!c && DATA.casesData && Array.isArray(DATA.casesData.cases)) {
    c = DATA.casesData.cases.find((x) => x.id === state.ui.caseId) || null;
  }
  if (!c) { box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false;
  box.innerHTML =
    `<div class="case-detail__head"><h2 class="card__title" style="margin:0">${esc(c.title || c.id)}</h2>` +
      `<button type="button" id="caseDetailClose" class="link-btn">收起</button></div>` +
    `<p class="case-detail__meta">分类：${esc(c.category || '未分类')}　｜　时段：${esc(c.period || '待考')}　｜　事项：${esc(affairName(c.affair || ''))}</p>` +
    `<p class="case-detail__desc">${esc(c.description || '—')}</p>` +
    (Array.isArray(c.keyPoints) && c.keyPoints.length
      ? `<div class="case-detail__block"><h3>关键要点</h3><ul>${c.keyPoints.map((k) => `<li>${esc(k)}</li>`).join('')}</ul></div>` : '') +
    (c.lesson ? `<div class="case-detail__block"><h3>启示</h3><p>${esc(c.lesson)}</p></div>` : '') +
    `<div class="case-detail__block"><h3>出处</h3><p class="case-detail__src">${esc(c.sources || '原文待考')}</p></div>` +
    `<div class="case-detail__tags">${(c.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` +
    `<p class="disclaimer">案例为民俗文化层演绎，具体史实与典籍原文待考，仅供文化研究。</p>`;
}

/** 渲染某事项的推荐案例（recommendCases） */
function renderCaseRecommend() {
  const box = $('#caseRecommendList');
  if (!box) return;
  let affair = state.ui.caseRecommendAffair || state.affairId;
  const C = ENGINE.Cases;
  if (!C || typeof C.recommendCases !== 'function' || !DATA.casesData) {
    box.innerHTML = '<div class="empty-state">推荐引擎未加载。</div>';
    return;
  }
  let rec = [];
  try {
    // category 传空，按事项推荐（含「通用」案例）
    rec = C.recommendCases(affair, '', DATA.casesData, 5) || [];
  } catch (e) { console.warn('案例推荐失败', e); }
  if (!rec.length) {
    box.innerHTML = `<div class="empty-state">${affair ? '事项「' + esc(affairName(affair)) + '」暂无推荐案例。' : '选择事项后显示推荐案例。'}</div>`;
    return;
  }
  box.innerHTML = rec.map((c) =>
    `<button type="button" class="case-mini-item" data-case-open="${esc(c.id)}">` +
      `<strong>${esc(c.title || c.id)}</strong><small>${esc(c.category || '')} · ${esc(c.lesson || '').slice(0, 30)}</small>` +
    `</button>`).join('');
}

function renderCaseCompareCount() {
  const el = $('#caseCompareCount');
  if (el) el.textContent = `已选 ${state.ui.caseComparePick.length} / 3`;
}

/** 案例对照（compareCases）：并列展示选中案例的 keyPoints / lesson 与共同标签 */
function runCaseCompare() {
  const view = $('#caseCompareView');
  if (!view) return;
  const ids = state.ui.caseComparePick.slice();
  if (ids.length < 2) { toast('请至少勾选 2 个案例'); return; }
  const C = ENGINE.Cases;
  if (!C || typeof C.compareCases !== 'function') {
    view.hidden = false;
    view.innerHTML = '<div class="hl-placeholder">案例对照引擎未加载，暂不可用。</div>';
    return;
  }
  let r;
  try { r = C.compareCases(ids, DATA.casesData); } catch (e) {
    view.hidden = false;
    view.innerHTML = '<div class="hl-placeholder">案例对照失败：' + esc(e.message || String(e)) + '</div>';
    return;
  }
  const cases = Array.isArray(r && r.cases) ? r.cases : [];
  const shared = Array.isArray(r && r.sharedTags) ? r.sharedTags : [];
  view.hidden = false;
  view.innerHTML =
    `<div class="case-compare__head"><h3>案例对照</h3><button type="button" id="caseCompareClose" class="link-btn">收起</button></div>` +
    (shared.length ? `<p class="case-compare__shared">共同标签：<span class="tag tag--good">${shared.map(esc).join('</span> <span class="tag tag--good">')}</span></p>` : '') +
    `<div class="case-compare__grid">` + cases.map((c) =>
      `<div class="case-compare__col">` +
        `<h4>${esc(c.title || c.id)}</h4>` +
        `<p class="case-compare__cat">${esc(c.category || '')}</p>` +
        `<ul>${(c.keyPoints || []).map((k) => `<li>${esc(k)}</li>`).join('')}</ul>` +
        `<p class="case-compare__lesson"><strong>启示</strong>：${esc(c.lesson || '—')}</p>` +
      `</div>`).join('') + `</div>` +
    `<p class="hint">${esc(r.note || '')}</p>`;
  view.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

/* ------------------------------------------------------------------ 八字合婚 */

const HY_GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const HY_ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const HY_HOUR_ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const HY_WUXING = { 甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土', 己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水' };
const HY_ZHI_WUXING = { 子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火', 午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水' };
const HY_SHENGKE = {
  木: { 木: 0, 火: 1, 土: -1, 金: -1, 水: 1 },
  火: { 木: 1, 火: 0, 土: 1, 金: -1, 水: -1 },
  土: { 木: -1, 火: 1, 土: 0, 金: 1, 水: -1 },
  金: { 木: -1, 火: -1, 土: 1, 金: 0, 水: 1 },
  水: { 木: 1, 火: -1, 土: -1, 金: 1, 水: 0 },
};

/** 合婚引擎是否可用：有 paipan 即可排盘；match 缺失时 hyMatch 会降级 */
function hunyinReady() {
  const H = ENGINE.Hunyin;
  return Boolean(H && typeof H.paipan === 'function');
}

function renderHunyinNotice() {
  const n = $('#hunyinEngineNotice');
  if (!n) return;
  n.hidden = hunyinReady();
}

/** 把("年-月-日" + 时辰序号)解析成 paipan 参数；时序号对应地支中点小时 */
function hyPersonInput(prefix) {
  const d = parseDate($(`#${prefix}Date`).value);
  const hourSel = $(`#${prefix}Hour`).value;
  const hasHour = hourSel !== '';
  const zi = hasHour ? Number(hourSel) : 0;
  return {
    name: $(`#${prefix}Name`).value.trim() || (prefix === 'hyMale' ? '男方' : '女方'),
    gender: $(`#${prefix}Gender`).value,
    year: d.getFullYear(),
    month: d.getMonth() + 1,
    day: d.getDate(),
    hour: hasHour ? (zi === 0 ? 23 : (zi * 2 + 1) % 24) : 12,
    minute: 0,
    longitude: Number($(`#${prefix}Longitude`).value) || undefined,
    trueSolarTime: Boolean(state.settings.trueSolarTime),
    ziShiMode: state.settings.ziShiMode,
    hourUnknown: !hasHour, // 引擎据此留空时柱，并在合婚中跳过涉时柱维度
    hasHour,
  };
}

/** 引擎失败则返回 null；时辰未知由引擎以 hourUnknown 自行留空时柱并加注 */
function hyPaipan(input) {
  try {
    const chart = ENGINE.Hunyin.paipan(input);
    if (!chart || typeof chart !== 'object') return null;
    return chart;
  } catch (e) {
    console.warn('八字排盘失败', e);
    return null;
  }
}

/** 八字/五行互补降级评分（引擎 match 缺失时兜底，不声称权威） */
function hyFallbackMatch(maleChart, femaleChart) {
  const items = [];
  const m = maleChart.ganzhi || {}, f = femaleChart.ganzhi || {};
  const mYear = m.year || {}, fYear = f.year || {};
  const mDay = m.day || {}, fDay = f.day || {};

  // 生肖（年支）六合 / 三合 / 相冲 / 相害 / 相刑
  const mZi = mYear.zi, fZi = fYear.zi;
  const liuhe = [[0, 11], [1, 10], [2, 9], [3, 8], [4, 7], [5, 6]];
  const sanhe = [[2, 6, 10], [5, 9, 1], [8, 0, 4], [11, 3, 7]];
  const chong = [[0, 6], [1, 7], [2, 8], [3, 9], [4, 10], [5, 11]];
  const hai = [[0, 3], [1, 2], [4, 7], [5, 8], [6, 9], [10, 11]];
  const xing = [[2, 5], [5, 2], [0, 4], [4, 0], [4, 12], [12, 4], [6, 6], [9, 9], [10, 10], [11, 11]];
  const pairIn = (pairs, a, b) => pairs.some((p) => p.length === 2 && ((p[0] === a && p[1] === b) || (p[0] === b && p[1] === a)));
  const sameGroup = (groups, a, b) => groups.some((g) => g.includes(a) && g.includes(b) && a !== b);
  let zodScore = 50, zodVerdict = '中性', zodDetail = '生肖无明显冲合。';
  if (Number.isInteger(mZi) && Number.isInteger(fZi)) {
    const mName = HY_ZHI[mZi], fName = HY_ZHI[fZi];
    if (pairIn(liuhe, mZi, fZi)) { zodScore = 90; zodVerdict = '吉'; zodDetail = `${mName}与${fName}六合，民俗视为和合之象。`; }
    else if (sameGroup(sanhe, mZi, fZi)) { zodScore = 82; zodVerdict = '吉'; zodDetail = `${mName}与${fName}三合，民俗视为相扶之象。`; }
    else if (pairIn(chong, mZi, fZi)) { zodScore = 25; zodVerdict = '凶'; zodDetail = `${mName}与${fName}相冲，民俗提示性格或相处易有分歧。`; }
    else if (pairIn(hai, mZi, fZi)) { zodScore = 38; zodVerdict = '凶'; zodDetail = `${mName}与${fName}相害，民俗视为妨碍之象。`; }
    else if (pairIn(xing, mZi, fZi)) { zodScore = 40; zodVerdict = '凶'; zodDetail = `${mName}与${fName}相刑，民俗视为纠葛之象。`; }
  }
  items.push({
    key: 'zodiac', title: '生肖（年支）', score: zodScore, maxScore: 100,
    verdict: zodVerdict, detail: zodDetail,
    evidence: [{ rule: '生肖合冲', source: '民俗生肖合冲', text: '六合、三合为吉；相冲、相害、相刑为凶。' }],
  });

  // 日干：五行生克
  const mg = HY_WUXING[String(mDay.gi != null ? HY_GAN[Number(mDay.gi)] : (mDay.name || '').charAt(0))];
  const fg = HY_WUXING[String(fDay.gi != null ? HY_GAN[Number(fDay.gi)] : (fDay.name || '').charAt(0))];
  let ganScore = 50, ganVerdict = '中性', ganDetail = '日干五行未取得，无法判断生克。';
  if (mg && fg) {
    const rel = HY_SHENGKE[mg][fg];
    if (rel === 1) { ganScore = 85; ganVerdict = '吉'; ganDetail = `${mg}生${fg}，一方生扶另一方。`; }
    else if (rel === -1) { ganScore = 45; ganVerdict = '凶'; ganDetail = `${mg}克${fg}，五行相制。`; }
    else { ganScore = 70; ganVerdict = '中性'; ganDetail = `双方日干同为${mg}，比和同心。`; }
  }
  items.push({
    key: 'dayGan', title: '日干（日元）', score: ganScore, maxScore: 100,
    verdict: ganVerdict, detail: ganDetail,
    evidence: [{ rule: '日干生克', source: '五行生克', text: '相生为吉，比和中平，相克为凶。' }],
  });

  // 日支：配偶宫
  const mz = HY_ZHI[mDay.zi != null ? Number(mDay.zi) : HY_ZHI.indexOf(String(mDay.name || '').charAt(1))];
  const fz = HY_ZHI[fDay.zi != null ? Number(fDay.zi) : HY_ZHI.indexOf(String(fDay.name || '').charAt(1))];
  let zhiScore = 50, zhiVerdict = '中性', zhiDetail = '日支未取得，无法判断。';
  if (mz && fz) {
    if (pairIn(liuhe, HY_ZHI.indexOf(mz), HY_ZHI.indexOf(fz))) { zhiScore = 90; zhiVerdict = '吉'; zhiDetail = `日支${mz}与${fz}六合，配偶宫和合。`; }
    else if (pairIn(chong, HY_ZHI.indexOf(mz), HY_ZHI.indexOf(fz))) { zhiScore = 25; zhiVerdict = '凶'; zhiDetail = `日支${mz}与${fz}相冲，配偶宫相冲。`; }
    else { zhiScore = 60; zhiVerdict = '中性'; zhiDetail = `日支${mz}与${fz}无明显冲合。`; }
  }
  items.push({
    key: 'dayZhi', title: '日支（配偶宫）', score: zhiScore, maxScore: 100,
    verdict: zhiVerdict, detail: zhiDetail,
    evidence: [{ rule: '日支合冲', source: '配偶宫合冲', text: '日支相合为吉，相冲为凶。' }],
  });

  // 五行互补（日主五行）
  let wuScore = 50, wuVerdict = '中性', wuDetail = '日主五行未取得，无法判断互补。';
  if (mg && fg) {
    if (mg === fg) { wuScore = 55; wuVerdict = '中性'; wuDetail = `双方日主皆属${mg}，五行同类。`; }
    else {
      const a = HY_SHENGKE[mg][fg], b = HY_SHENGKE[fg][mg];
      if (a === 1 || b === 1) { wuScore = 80; wuVerdict = '吉'; wuDetail = `${mg}与${fg}相生，五行互补。`; }
      else { wuScore = 58; wuVerdict = '中性'; wuDetail = `${mg}与${fg}相克，需彼此调和。`; }
    }
  }
  items.push({
    key: 'wuxing', title: '五行互补', score: wuScore, maxScore: 100,
    verdict: wuVerdict, detail: wuDetail,
    evidence: [{ rule: '五行互补', source: '五行生克', text: '日主五行相生互补为佳，比和次之，相克需调和。' }],
  });

  const total = Math.round(items.reduce((s, it) => s + it.score, 0) / items.length);
  const grade = total >= 80 ? '上等' : total >= 68 ? '中上' : total >= 55 ? '中等' : total >= 42 ? '中下' : '下等';
  return {
    totalScore: total,
    grade,
    items,
    summary: `按民俗口径综合评判为「${grade}」，得分 ${total} 分。合参结果仅供文化娱乐参考。`,
    caveats: ['本结果按民俗五行合冲与子平通例逐维推演，属文化层参考，非专业命理结论。', '时辰未知或数据不全时，相关分项可能降权或省略。'],
    fallback: true,
  };
}

/** 调用引擎合婚：优先 matchWithDetails，其次 match，再降级到内置简化评分 */
function hyMatch(maleChart, femaleChart) {
  const H = ENGINE.Hunyin;
  if (H) {
    try {
      if (typeof H.matchWithDetails === 'function') {
        const r = H.matchWithDetails(maleChart, femaleChart);
        if (r && typeof r === 'object' && Array.isArray(r.items)) return r;
      }
      if (typeof H.match === 'function') {
        const r = H.match(maleChart, femaleChart);
        if (r && typeof r === 'object' && Array.isArray(r.items)) return r;
      }
    } catch (e) {
      console.warn('合婚引擎调用失败，使用内置简化评分', e);
    }
  }
  return hyFallbackMatch(maleChart, femaleChart);
}

/** 把引擎结果调整为界面可稳定渲染的形状 */
function hyNormalizeResult(r) {
  const out = r && typeof r === 'object' ? r : {};
  const items = Array.isArray(out.items) ? out.items : [];
  return {
    totalScore: Number.isFinite(Number(out.totalScore)) ? Math.max(0, Math.min(100, Number(out.totalScore))) : 0,
    grade: out.grade || '—',
    items: items.map((it) => ({
      key: it.key || '',
      title: it.title || '未命名分项',
      score: Number.isFinite(Number(it.score)) ? Number(it.score) : 0,
      maxScore: Number.isFinite(Number(it.maxScore)) ? Number(it.maxScore) : 100,
      verdict: it.verdict || '中性',
      detail: it.detail || '',
      evidence: Array.isArray(it.evidence) ? it.evidence : [],
    })),
    summary: out.summary || '（引擎未给出总评）',
    caveats: Array.isArray(out.caveats) ? out.caveats : [],
    fallback: Boolean(out.fallback),
  };
}

function hyVerdictKind(v) {
  const s = String(v || '');
  if (/吉|宜|上等|中上/.test(s)) return 'good';
  if (/凶|忌|下等|中下/.test(s)) return 'bad';
  return 'neutral';
}

/** 四柱干支：兼容 {gi,zi,name} 对象与字符串 */
function hyPillar(p) {
  if (!p) return '—';
  if (typeof p === 'string') return p;
  if (p.name) return String(p.name);
  const g = p.gi != null ? HY_GAN[Number(p.gi)] : '';
  const z = p.zi != null ? HY_ZHI[Number(p.zi)] : '';
  return (g + z) || '—';
}

function hyNaYin(p) {
  return p && typeof p === 'object' ? (p.naYin || '') : '';
}

function hyChartCard(chart, key) {
  if (!chart) {
    return `<details class="card chart-card" open><summary><span class="chart-card__head">` +
      `<span class="chart-card__name">${key === 'male' ? '男方' : '女方'}命盘</span></span></summary>` +
      `<div class="chart-card__body"><div class="empty-state">该方排盘失败，暂无命盘数据。</div></div></details>`;
  }
  const g = chart.ganzhi || {};
  const l = chart.lunar || {};
  const lunarTextValue = l.monthCN || l.dayCN
    ? `农历 ${l.isLeap ? '闰' : ''}${l.monthCN || ''}${l.dayCN || ''}`
    : (l.yearGZ || l.year || l.animal ? `${l.yearGZ || l.year || ''} ${l.animal ? '生肖' + l.animal : ''}`.trim() : '—');
  const meta = [
    ['姓名', chart.name || '—'],
    ['日主', chart.dayMaster ? `${chart.dayMaster}${chart.dayMasterElement ? '（' + chart.dayMasterElement + '）' : ''}` : '—'],
    ['生肖', chart.zodiac || l.animal || '—'],
    ['农历', lunarTextValue],
    ['空亡', chart.emptyWang || chart.kongWang || '—'],
  ];
  const notes = Array.isArray(chart.notes) ? chart.notes : [];
  const open = state.ui.hyChartOpen[key] ? ' open' : '';
  return `<details class="card chart-card" data-hy-chart="${key}"${open}>` +
    `<summary><span class="chart-card__head">` +
      `<span class="chart-card__name">${esc(chart.name || (key === 'male' ? '男方' : '女方'))}</span>` +
      `<span class="chart-card__tag ${key === 'female' ? 'chart-card__tag--女' : ''}">${esc(chart.gender || (key === 'male' ? '男' : '女'))}</span>` +
    `</span><span class="chart-card__caret">›</span></summary>` +
    `<div class="chart-card__body">` +
      `<div class="pillars">` +
        [['年柱', g.year], ['月柱', g.month], ['日柱', g.day], ['时柱', g.hour]]
          .map(([k, v]) => `<div class="pillar"><div class="pillar__k">${k}</div><div class="pillar__v">${esc(hyPillar(v))}</div>` +
            `${hyNaYin(v) ? `<div class="pillar__k">${esc(hyNaYin(v))}</div>` : ''}</div>`).join('') +
      `</div>` +
      `<div class="chart-card__meta">` +
        meta.map(([k, v]) => `<span>${k} <b>${esc(v)}</b></span>`).join('') +
      `</div>` +
      (notes.length ? `<div class="chart-card__notes">${notes.map((n) => `<div>· ${esc(n)}</div>`).join('')}</div>` : '') +
    `</div>` +
  `</details>`;
}

/**
 * 佳偶应期建议（折叠区 id=hunyinTimingCard，民俗文化层）。
 * 不再以 isExcellent().excellent 为唯一门槛：先调 buildAdvice 得到 r.level/r.progressive，
 * 按三级渲染——上等=完整建议链（原展示保持）、中等=渐进建议（三阶段带【中等口径】、
 * summary 含「循序渐进」）、待磨合=从简民俗参考；三级都显示 boundary 全文。
 * 所有文案均为文化层参考，中性表述，不出现恐吓性措辞、不承诺改变现实结果。
 */
function renderHunyinTiming(rawResult, maleChart, femaleChart) {
  const box = $('#hunyinTimingCard');
  if (!box) return;
  const T = ENGINE.HunyinTiming;
  const schools = state.cache.lastCharts && state.cache.lastCharts.schools
    ? state.cache.lastCharts.schools
    : (function () {
      // 优先用本次三派并列结果；缺失时现算一次（引擎可用性愉快降级）
      const HS = ENGINE.HunyinSchools;
      if (HS && typeof HS.matchSchools === 'function' && maleChart && femaleChart) {
        try { return HS.matchSchools(maleChart, femaleChart); } catch (e) { console.warn('应期建议三派复算失败', e); }
      }
      return null;
    })();
  if (!T || typeof T.isExcellent !== 'function' || typeof T.buildAdvice !== 'function') {
    box.hidden = false;
    box.innerHTML = '<div class="card hy-timing-card"><div class="hy-timing-card__head">佳偶应期建议 <small class="card__sub">合婚应期链</small></div>' +
      '<div class="empty-state">应期建议引擎未加载；合婚结果仍可参考，其余功能不受影响。</div></div>';
    return;
  }
  let ex;
  try { ex = T.isExcellent(rawResult || {}, schools || {}); }
  catch (e) { console.warn('合婚应期分级判定失败（按待磨合从简展示）', e); ex = { excellent: false, grade: '—', reason: '' }; }
  let a;
  try {
    const year = new Date().getFullYear() + 1;
    a = T.buildAdvice(maleChart, femaleChart, year, rawResult || {}, schools || {});
  } catch (e) {
    console.warn('佳偶应期建议生成失败', e);
    box.hidden = false;
    box.innerHTML = '<div class="card hy-timing-card"><div class="hy-timing-card__head">佳偶应期建议 <small class="card__sub">合婚应期链</small></div>' +
      '<div class="empty-state">应期建议生成失败：' + esc(e.message || String(e)) + '</div></div>';
    return;
  }
  // 三级口径：优先用 buildAdvice 返回的 level/progressive（新引擎），
  // 旧引擎无该字段时按 excellent 回落到上等/待磨合，保证优雅降级。
  const level = (a && (a.level === '上等' || a.level === '中等' || a.level === '待磨合'))
    ? a.level
    : (ex && ex.excellent ? '上等' : '待磨合');
  const progressive = !!(a && (a.progressive === true || (a.progressive === undefined && level === '中等')));
  const levelTitle = level === '中等'
    ? (progressive ? '中等·渐进建议' : '中等·民俗参考')
    : level === '待磨合' ? '待磨合·民俗参考从略' : '上等判定';
  // 分级说明：新引擎的 adviceLevel().basis 更贴合中等/待磨合口径，缺失时回落 isExcellent().reason。
  let basis = (ex && ex.reason) || a.grade || '';
  if (typeof T.adviceLevel === 'function') {
    try {
      const lv = T.adviceLevel(rawResult || {}, schools || {});
      if (lv && lv.basis) basis = lv.basis;
    } catch (e) { /* 分级说明失败时保留 isExcellent 的理由 */ }
  }
  const list = (arr, cls) => (Array.isArray(arr) && arr.length)
    ? '<ul class="hy-timing-list">' + arr.map((x) => `<li><strong>${esc(x.month || '')}</strong><span>${esc(x.reason || '')}</span></li>`).join('') + '</ul>'
    : `<p class="hint">${cls === 'avoid' ? '暂无明显避月' : '暂无可选月份'}</p>`;
  const dir = a.directions || {};
  const dirLine = (label, val) => val ? `<div class="hy-timing-dir__row"><span>${esc(label)}</span><strong>${esc(Array.isArray(val) ? val.join('、') : val)}</strong></div>` : '';
  const stagesHtml = (Array.isArray(a.timeline) ? a.timeline : []).map((t, i) =>
    `<li class="hy-timing-stage"><span class="hy-timing-stage__no">${i + 1}</span>` +
      `<div class="hy-timing-stage__body"><strong>${esc(t.stage || '阶段')}</strong>` +
      (t.when ? `<div class="hy-timing-stage__when">${esc(t.when)}</div>` : '') +
      (t.note ? `<div class="hy-timing-stage__note">${esc(t.note)}</div>` : '') +
    `</div></li>`).join('');
  box.hidden = false;
  box.innerHTML =
    `<details class="card hy-timing-card" id="hunyinTimingBody">` +
      `<summary class="hy-timing-card__head"><span class="hy-timing-card__title">佳偶应期建议 <small class="card__sub">定亲 → 嫁娶 → 安床 · 民俗参考</small></span>` +
        `<span class="tag ${level === '待磨合' ? 'tag--conf' : 'tag--good'}">${esc(levelTitle)}</span></summary>` +
      `<div class="hy-timing-card__body">` +
        `<div class="hy-timing-verdict"><strong>${esc(levelTitle)}：</strong><span>${esc(basis)}</span>` +
          (ex.source ? `<div class="hy-timing-src">依据：${esc(ex.source)}</div>` : '') + `</div>` +
        (a.summary ? `<p class="hy-timing-summary">${esc(a.summary)}</p>` : '') +
        `<section class="hy-timing-sec"><h4>利月 / 忌月</h4>` +
          `<p class="hy-timing-sec__sub">利月</p>${list(a.seasons && a.seasons.favorableMonths, 'good')}` +
          `<p class="hy-timing-sec__sub">忌月</p>${list(a.seasons && a.seasons.avoidMonths, 'avoid')}` +
          `<p class="hy-timing-note">${esc((a.seasons && a.seasons.note) || '')}</p>` +
        `</section>` +
        `<section class="hy-timing-sec"><h4>天克地冲忌日（双方年命）</h4>` +
          `<div class="hy-timing-taboo"><span>${esc((a.taboos && a.taboos.maleTabooDay) || '男命忌日未定')}</span>` +
            `<span>${esc((a.taboos && a.taboos.femaleTabooDay) || '女命忌日未定')}</span></div>` +
          `<p class="hy-timing-note">${esc((a.taboos && a.taboos.note) || '')}</p>` +
        `</section>` +
        `<section class="hy-timing-sec"><h4>八宅吉方</h4>` +
          `<div class="hy-timing-dir">` +
            dirLine('男方命卦', dir.maleGua) + dirLine('女方命卦', dir.femaleGua) +
            dirLine('男方吉方', dir.maleGood) + dirLine('女方吉方', dir.femaleGood) +
            dirLine('共同吉方', dir.sharedGood) +
          `</div>` +
          `<p class="hy-timing-note">${esc(dir.note || '')}（以女命为重的民俗口径）</p>` +
        `</section>` +
        `<section class="hy-timing-sec"><h4>三阶段应期</h4><ol class="hy-timing-stages">${stagesHtml || '<li class="hint">暂无阶段建议。</li>'}</ol></section>` +
        `<p class="yingqi-boundary">边界：${esc(a.boundary || '')}</p>` +
      `</div>` +
    `</details>`;
}

/* ------------------------------- 已成之事·化解补救（合婚结果区·民俗文化层） ------------------------------- */

/**
 * 已成之事化解补救卡（折叠区 id=doneRemedyBody，容器 #doneRemedyCard）。
 * 场景下拉（已结婚/已动工/已签约）+「看建议」按钮 → DoneRemedy.remedy() 渲染：
 * stance 基调、symbolic（注明象征性非因果）、practical（按 priority 排序带徽标）、
 * cautions、verify 理性提醒、boundary 全文。全部中性配色，不出现恐吓性表述、
 * 不承诺改变现实结果；引擎缺失或调用失败优雅降级。
 */
function drEngineOk() {
  const R = ENGINE.DoneRemedy;
  return !!(R && typeof R.remedy === 'function');
}

/** 务实建议优先级徽标：优先/次选/备选都用中性色，不用红黄等警示色。 */
function drPriorityTag(priority) {
  const p = priority === '优先' ? '优先' : priority === '次选' ? '次选' : '备选';
  return `<span class="dr-pri dr-pri--${p === '优先' ? 'first' : p === '次选' ? 'next' : 'later'}">${p}</span>`;
}

/** 渲染 remedy() 的结果（每次点击「看建议」重算并覆盖结果区）。 */
function drRenderResult(r) {
  const slot = $('#drResult');
  if (!slot) return;
  slot.hidden = false;
  const symbolic = (Array.isArray(r.symbolic) ? r.symbolic : []).map((s) =>
    `<li class="dr-sym"><strong>${esc(s.name || '')}</strong>` +
      (s.action ? `<div class="dr-sym__action">${esc(s.action)}</div>` : '') +
      (s.meaning ? `<div class="dr-sym__meaning">${esc(s.meaning)}</div>` : '') +
      (s.source ? `<div class="dr-src">来源：${esc(s.source)}</div>` : '') +
    `</li>`).join('');
  const PRI_ORDER = { '优先': 0, '次选': 1, '备选': 2 };
  const practical = (Array.isArray(r.practical) ? r.practical : [])
    .slice()
    .sort((a, b) => (PRI_ORDER[a.priority] ?? 9) - (PRI_ORDER[b.priority] ?? 9))
    .map((p) =>
      `<li class="dr-prac">${drPriorityTag(p.priority)}` +
        `<div class="dr-prac__body"><div class="dr-prac__action">${esc(p.action || '')}</div>` +
        (p.why ? `<div class="dr-prac__why">${esc(p.why)}</div>` : '') + `</div></li>`).join('');
  const cautions = (Array.isArray(r.cautions) ? r.cautions : []).map((c) =>
    `<li class="dr-caution"><span>${esc(c.text || '')}</span>` +
      (c.source ? `<div class="dr-src">来源：${esc(c.source)}</div>` : '') + `</li>`).join('');
  const verify = r.verify || {};
  slot.innerHTML =
    `<div class="dr-result__hd"><span class="tag tag--conf">${esc(r.scenario || '其他已成事')}</span>` +
      `<span class="dr-stance">${esc(r.stance || '')}</span></div>` +
    `<section class="dr-sec"><h4>象征性建议 <small>（象征性、非因果，不承诺改变已发生之事）</small></h4>` +
      `<ul class="dr-list">${symbolic || '<li class="hint">暂无象征性建议。</li>'}</ul></section>` +
    `<section class="dr-sec"><h4>务实建议</h4><ul class="dr-list">${practical || '<li class="hint">暂无务实建议。</li>'}</ul></section>` +
    (cautions ? `<section class="dr-sec"><h4>注意点</h4><ul class="dr-list">${cautions}</ul></section>` : '') +
    (verify.question ? `<div class="dr-verify"><strong>${esc(verify.question)}</strong>` +
      (verify.answer ? `<div>${esc(verify.answer)}</div>` : '') + `</div>` : '') +
    `<p class="dr-boundary">边界：${esc(r.boundary || (ENGINE.DoneRemedy && ENGINE.DoneRemedy.BOUNDARY) || '')}</p>`;
}

/** 点「看建议」：取场景，组装 detail/deps（煞名从本次合婚结果或缓存症状中提取），调 remedy()。 */
function runDoneRemedy() {
  const sel = $('#drScenario');
  const slot = $('#drResult');
  if (!sel || !slot) return;
  if (!drEngineOk()) {
    slot.hidden = false;
    slot.innerHTML = '<div class="empty-state">化解补救引擎未加载；其余合婚功能不受影响。请确认 src/index.js 已挂载 DoneRemedy。</div>';
    return;
  }
  const scenario = sel.value;
  const p = mdGetProfiles();
  const maleName = (p.male && p.male.name) || '男方';
  const femaleName = (p.female && p.female.name) || '女方';
  const match = state.cache.lastHunyinResult || {};
  // 煞名仅作象征性参考背景：取合婚分项里可识别的凶煞名称（去重、限量），缺失则为空。
  const shaList = [];
  const items = Array.isArray(match.items) ? match.items : [];
  for (const it of items) {
    const v = it && it.verdict;
    if (v && /凶|煞|冲|克/.test(String(v)) && it.title && !shaList.includes(String(it.title))) {
      shaList.push(String(it.title));
    }
    if (shaList.length >= 3) break;
  }
  const ctx = {
    scenario,
    detail: {
      personA: maleName,
      personB: femaleName,
      affairName: scenario === '已结婚' ? '嫁娶' : scenario === '已动工' ? '营造' : '签约',
      shaList,
    },
    deps: decisionDeps(),
  };
  let r;
  try { r = ENGINE.DoneRemedy.remedy(ctx); }
  catch (e) {
    console.warn('已成之事化解建议生成失败', e);
    slot.hidden = false;
    slot.innerHTML = '<div class="empty-state">化解建议生成失败：' + esc(e.message || String(e)) + '</div>';
    return;
  }
  drRenderResult(r);
}

/**
 * 整卡渲染。首次调用铺表单，后续（重做合婚）只更新顶部引导与结果区。
 * 若合婚结果显示「已结婚」场景，给一句简单引导（不强制、不恐吓）。
 */
function renderDoneRemedyCard(opts) {
  const box = $('#doneRemedyCard');
  if (!box) return;
  box.hidden = false;
  const first = !box.querySelector('#drScenario');
  const marriedHint = (opts && opts.marriedHint)
    ? '<p class="dr-hint">若已成婚，可看下方「已成之事·化解补救」卡，了解象征性缓解与务实建议。</p>'
    : '';
  if (first) {
    box.innerHTML =
      `<details class="card dr-card" id="doneRemedyBody">` +
        `<summary class="dr-card__head"><span class="dr-card__title">已成之事·化解补救 <small class="card__sub">已结婚 / 已动工 / 已签约 · 象征性参考+务实建议 · 民俗文化层</small></span></summary>` +
        `<div class="dr-card__body">` +
          `<p class="dr-intro">事已办了，重在接纳与调适，不在追悔。下列象征性建议为文化层参考（非因果、不承诺改变现实结果）；现实问题请通过沟通与专业途径解决。</p>` +
          `<div class="dr-hint-slot">${marriedHint}</div>` +
          `<div class="dr-form">` +
            `<label class="field">场景<select id="drScenario">` +
              `<option value="已结婚">已结婚</option>` +
              `<option value="已动工">已动工</option>` +
              `<option value="已签约">已签约</option>` +
            `</select></label>` +
            `<div class="dr-form__actions"><button type="button" class="btn btn--primary" id="drRun">看建议</button></div>` +
          `</div>` +
          `<div id="drResult" class="dr-result" hidden></div>` +
        `</div>` +
      `</details>`;
  } else {
    const hintSlot = box.querySelector('.dr-hint-slot');
    if (hintSlot) hintSlot.innerHTML = marriedHint;
    const slot = box.querySelector('#drResult');
    if (slot) slot.hidden = true;
  }
}

/* ------------------------------- 婚嫁择日匹配（合婚结果区·民俗文化层） ------------------------------- */

/**
 * 婚嫁择日匹配卡（与「佳偶应期建议」并列、互补）：
 * - 应期卡讲「何时适合」，本卡讲「具体哪一天」，不做重复结论。
 * - 默认带入 state.cache.lastCharts 的男女命盘（含喜用五行），缺失时引导先做八字合婚。
 * - 全链路只调 ENGINE.MarryDateMatch.matchRange / matchDay；引擎或数据缺失均优雅降级。
 */

/** 从合婚缓存或档案取双方命主资料（chart 优先，档案 birth 兜底）。档案仅一人，故需双方都在表中才算齐。 */
function mdGetProfiles() {
  const charts = state.cache.lastCharts;
  const maleChart = charts && charts.male;
  const femaleChart = charts && charts.female;
  return {
    male: maleChart || null,
    female: femaleChart || null,
    schools: charts && charts.schools ? charts.schools : null,
    matchResult: state.cache.lastHunyinResult || null,
    hasPair: Boolean(maleChart && femaleChart),
  };
}

/** 事项名归一化（引擎接受 嫁娶/纳采/安床），未知时回落嫁娶。 */
function mdAffairName(v) {
  const s = String(v || '').trim();
  return ['嫁娶', '纳采', '安床'].includes(s) ? s : '嫁娶';
}

/** verdict → 徽标色（大吉/吉=绿、可用=青、平=灰、忌=朱）。 */
function mdVerdictKind(v) {
  const s = String(v || '');
  if (/大吉|^吉$|吉/.test(s) && !/不吉/.test(s)) return 'good';
  if (/忌|凶/.test(s)) return 'bad';
  if (/可用|平|中性/.test(s)) return 'neutral';
  return '';
}

/** 逐条检查项的 verdict 徽标。 */
function mdCheckBadge(v) {
  const s = String(v || '');
  const kind = /吉/.test(s) && !/不吉/.test(s) ? 'good' : (/凶|忌/.test(s) ? 'bad' : '');
  return `<span class="tag${kind ? ' tag--' + kind : ''}">${esc(s || '中性')}</span>`;
}

/** 渲染单日详情：9 项 checks + 建议链 + 边界全文。 */
function mdRenderDayDetail(r) {
  const checks = Array.isArray(r && r.checks) ? r.checks : [];
  const advice = Array.isArray(r && r.advice) ? r.advice : [];
  const checksHtml = checks.length
    ? checks.map((c) =>
      `<li class="md-check">` +
        `<span class="md-check__name">${esc(c.name || '检查项')}</span>${mdCheckBadge(c.verdict)}` +
        `<span class="md-check__reason">${esc(c.reason || '')}</span>` +
        (c.source ? `<span class="md-check__src">依据：${esc(c.source)}</span>` : '') +
      `</li>`).join('')
    : '<li class="md-check"><span class="md-check__reason">引擎未提供逐项检查。</span></li>';
  const adviceHtml = advice.length
    ? advice.map((a) => `<li>${esc(a.text || '')}${a.note ? `<small>${esc(a.note)}</small>` : ''}</li>`).join('')
    : '<li>暂无建议。</li>';
  const boundary = String(r && r.boundary || '');
  return `<div class="md-detail">` +
    `<div class="md-detail__hd"><strong>${esc(r && r.date || '')} ${esc(r && r.dayGanzhi || '')}</strong>` +
      `<span>评分 ${esc((r && r.score) ?? '—')}</span>` +
      `<span class="tag${mdVerdictKind(r && r.verdict) ? ' tag--' + mdVerdictKind(r && r.verdict) : ''}">${esc(r && r.verdict || '—')}</span>` +
      (r && r.marriageGrade ? `<span>合婚等级：${esc(r.marriageGrade)}</span>` : '') +
    `</div>` +
    `<ul class="md-checks">${checksHtml}</ul>` +
    `<ul class="md-advice">${adviceHtml}</ul>` +
    (boundary ? `<p class="md-boundary">边界：${esc(boundary)}</p>` : '') +
  `</div>`;
}

/** 渲染候选日列表。bestPick（文化层综合最佳）高亮并默认展开详情。 */
function mdRenderCandidates(result) {
  const list = Array.isArray(result && result.candidates) ? result.candidates : [];
  if (!list.length) {
    return `<div class="empty-state">本区间内没有保留候选日（硬否决日已剔除，或命主资料不足）。可调整起止日期后再试。</div>` +
      (result && result.note ? `<p class="md-note">${esc(result.note)}</p>` : '');
  }
  const best = result && result.bestPick ? result.bestPick.date : '';
  const items = list.map((c) => {
    const isBest = c.date === best;
    const kind = mdVerdictKind(c.verdict);
    const highlights = Array.isArray(c.highlights) ? c.highlights : [];
    const warnings = Array.isArray(c.warnings) ? c.warnings : [];
    const taboos = Array.isArray(c.taboos) ? c.taboos : [];
    const signals = highlights.slice(0, 3).map((h) =>
      `<span class="md-signal md-signal--good">✓ ${esc(h.name || '')}${h.reason ? '：' + esc(h.reason) : ''}</span>`).join('') +
      warnings.slice(0, 3).map((w) =>
        `<span class="md-signal md-signal--bad">! ${esc(w.name || '')}${w.reason ? '：' + esc(w.reason) : ''}</span>`).join('');
    const tabooHtml = taboos.length
      ? `<div class="md-item__taboo"><strong>⚠ 命中忌日（民俗硬否决，勿作决策依据）</strong>` +
        taboos.map((t) => esc(`${t.for || ''} ${t.day || ''}：${t.reason || ''}`)).join('<br>') + `</div>`
      : '';
    return `<div class="md-item${isBest ? ' md-item--best' : ''}" data-md-day="${esc(c.date)}">` +
      `<div class="md-item__head">` +
        `<span class="md-item__date">${esc(c.date)}</span>` +
        (c.dayGanzhi ? `<span class="md-item__gz">${esc(c.dayGanzhi)}</span>` : '') +
        `<span class="tag${kind ? ' tag--' + kind : ''}">${esc(c.verdict || '—')}</span>` +
        (isBest ? `<span class="tag md-item__best-tag">综合最佳（文化层）</span>` : '') +
        `<span class="md-item__score">${esc(c.score ?? '—')} 分</span>` +
      `</div>` +
      (signals ? `<div class="md-item__signals">${signals}</div>` : '') +
      tabooHtml +
      `<button type="button" class="btn md-detail-btn" data-md-detail="${esc(c.date)}">查看该日详情</button>` +
      `<div class="md-detail-slot" data-md-slot="${esc(c.date)}" hidden></div>` +
    `</div>`;
  }).join('');
  return `<ul class="md-list">${items}</ul>`;
}

/** 整卡渲染。首次调用铺表单（带入画像/默认未来60天），后续只更新结果区。 */
function renderMarryDateCard(opts) {
  const box = $('#marryDateCard');
  if (!box) return;
  box.hidden = false;
  const p = mdGetProfiles();
  const first = !$('#mdFrom');
  if (first) {
    const today = new Date();
    const from = fmtDate(today);
    const to = fmtDate(addDays(today, 60));
    const pairLine = p.hasPair
      ? `<p class="md-pair">已带入本次合婚命主：<strong>${esc(p.male.name || '男方')}（${esc((p.male.ganzhi && p.male.ganzhi.year && p.male.ganzhi.year.name) || '')}）</strong> × ` +
        `<strong>${esc(p.female.name || '女方')}（${esc((p.female.ganzhi && p.female.ganzhi.year && p.female.ganzhi.year.name) || '')}）</strong>` +
        `　<span class="tag tag--good">双方八字已带入</span></p>`
      : `<p class="md-pair"><span class="tag tag--bad">尚未合婚</span> 请先做八字合婚，带入双方命主后再匹配具体吉日。</p>`;
    box.innerHTML =
      `<details class="card md-card" id="marryDateBody">` +
        `<summary class="md-card__head"><span class="md-card__title">婚嫁择日匹配 <small class="card__sub">双方命主 · 喜用 · 忌日 → 具体候选日 · 民俗文化层参考</small></span></summary>` +
        `<div class="md-card__body">` +
          `<p class="md-intro">与上方「佳偶应期建议」互补：应期看「何时适合」，本卡看「哪一天更宜」。逐日检查天克地冲忌日、喜用补益、年支合冲、嫁娶宜忌与月令旺相。</p>` +
          pairLine +
          (p.hasPair ? '' : `<div class="md-no-pair"><button type="button" class="btn" id="mdGoHunyin">先做八字合婚 →</button></div>`) +
          `<div class="md-form">` +
            `<label class="field">起始日期<input type="date" id="mdFrom" value="${from}"></label>` +
            `<label class="field">结束日期<input type="date" id="mdTo" value="${to}"></label>` +
            `<label class="field">事项<select id="mdAffair"><option value="嫁娶" selected>嫁娶</option><option value="纳采">纳采</option><option value="安床">安床</option></select></label>` +
            `<div class="md-form__actions"><button type="button" class="btn btn--primary" id="mdRun"${p.hasPair ? '' : ' disabled'}>匹配吉日</button></div>` +
          `</div>` +
          `<div id="mdResult" class="md-result"${p.hasPair ? '' : ' hidden'}></div>` +
          `<div id="mdBoundarySlot"></div>` +
        `</div>` +
      `</details>`;
  }
  // 结果重算时同步带入状态（例如用户重做合婚后）
  const go = $('#mdGoHunyin');
  if (go) go.hidden = p.hasPair;
  const runBtn = $('#mdRun');
  if (runBtn) runBtn.disabled = !p.hasPair;
  if (opts && p.hasPair) {
    const pair = box.querySelector('.md-pair');
    if (pair) {
      pair.innerHTML = `已带入本次合婚命主：<strong>${esc(p.male.name || '男方')}（${esc((p.male.ganzhi && p.male.ganzhi.year && p.male.ganzhi.year.name) || '')}）</strong> × ` +
        `<strong>${esc(p.female.name || '女方')}（${esc((p.female.ganzhi && p.female.ganzhi.year && p.female.ganzhi.year.name) || '')}）</strong>` +
        `　<span class="tag tag--good">双方八字已带入</span>`;
    }
    const hint = box.querySelector('.md-no-pair');
    if (hint) hint.hidden = true;
  }
}

/** 引擎可用性检查（缺失/接口不全时整卡显示占位，不影响其余功能）。 */
function mdEngineOk() {
  const M = ENGINE.MarryDateMatch;
  return !!(M && typeof M.matchRange === 'function' && typeof M.matchDay === 'function');
}

/** 点「匹配吉日」：调 matchRange，渲染候选列表与 bestPick。 */
function runMarryDateMatch() {
  const resultBox = $('#mdResult');
  if (!resultBox) return;
  const p = mdGetProfiles();
  if (!p.hasPair) {
    resultBox.hidden = false;
    resultBox.innerHTML = '<div class="empty-state">请先做八字合婚，带入双方命主后再匹配。</div>';
    return;
  }
  if (!mdEngineOk()) {
    resultBox.hidden = false;
    resultBox.innerHTML = '<div class="empty-state">婚嫁择日匹配引擎未加载；合婚结果仍可参考，其余功能不受影响。</div>' +
      '<p class="md-note">请用本地服务器打开页面，并检查 src/index.js 是否已挂载 MarryDateMatch。</p>';
    return;
  }
  const from = $('#mdFrom').value, to = $('#mdTo').value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    toast('请选择有效的起止日期'); return;
  }
  if (from > to) { toast('起始日期不能晚于结束日期'); return; }
  const affairName = mdAffairName($('#mdAffair').value);
  const ctx = {
    male: p.male, female: p.female,
    from, to, affairName,
    matchResult: p.matchResult || {},
    schoolsResult: p.schools || {},
    limit: 12,
  };
  let r;
  try { r = ENGINE.MarryDateMatch.matchRange(ctx); }
  catch (e) {
    console.warn('婚嫁择日区间匹配失败', e);
    resultBox.hidden = false;
    resultBox.innerHTML = '<div class="empty-state">匹配失败：' + esc(e.message || String(e)) + '</div>';
    return;
  }
  state.cache.lastMarryDateRange = r;
  state.cache.lastMarryDateCtx = ctx;
  resultBox.hidden = false;
  const boundary = String(r && r.boundary || '');
  const bSlot = $('#mdBoundarySlot');
  if (bSlot) bSlot.innerHTML = boundary ? `<p class="md-boundary">边界：${esc(boundary)}</p>` : '';
  const scanNote = r && r.note ? `<p class="md-note">${esc(r.note)}</p>` : '';
  resultBox.innerHTML =
    `<div class="md-result__hd"><strong>${esc(from)} 至 ${esc(to)} · ${esc(affairName)}</strong>` +
      `<span>扫描 ${esc((r && r.scanned) ?? '—')} 日</span>` +
      `<span>保留候选 ${esc((r && r.candidates && r.candidates.length) || 0)} 日</span></div>` +
    scanNote +
    mdRenderCandidates(r);
}

/** 点「查看该日详情」/bestPick：调 matchDay 展开 9 项 checks + advice。 */
function runMarryDateDay(date) {
  const slots = document.querySelectorAll('[data-md-slot]');
  let slot = null;
  for (const s of slots) { if (s.dataset.mdSlot === date) { slot = s; break; } }
  if (!slot) return;
  if (!slot.hidden) { slot.hidden = true; return; }
  const p = mdGetProfiles();
  const ctx = state.cache.lastMarryDateCtx || {};
  const dayCtx = {
    male: p.male, female: p.female,
    date, affairName: mdAffairName($('#mdAffair') ? $('#mdAffair').value : '嫁娶'),
    matchResult: p.matchResult || {},
    schoolsResult: p.schools || {},
    deps: ctx.deps,
  };
  let r;
  try { r = ENGINE.MarryDateMatch.matchDay(dayCtx); }
  catch (e) {
    console.warn('单日匹配详情失败', e);
    slot.hidden = false;
    slot.innerHTML = '<div class="md-detail"><p class="md-note">该日详情生成失败：' + esc(e.message || String(e)) + '</p></div>';
    return;
  }
  slot.hidden = false;
  slot.innerHTML = mdRenderDayDetail(r);
}

/* ------------------------------- 婚嫁日程（合婚结果区·定亲→嫁娶→安床·民俗文化层） ------------------------------- */

/**
 * 婚嫁日程卡（与「佳偶应期建议」「婚嫁择日匹配」互补）：
 * - 应期讲「何时适合」、择日匹配讲「哪一天更宜」，本卡讲「三阶段完整日期建议」——
 *   定亲 → 嫁娶 → 安床的窗口、主推日、候选、间隔与冲突，一处看全。
 * - 默认窗口：当年 1 月 1 日至次年 12 月 31 日（当前年 + 次年，给足应期窗口）；
 *   ctx.year 用当前年（buildAdvice 仅用于时窗文案），扫描区间覆盖到次年年底。
 * - 全链路只调 ENGINE.WeddingSchedule.schedule；引擎缺失/调用失败优雅降级，不抛错。
 * - 所有文案中性、不承诺结果；日期可点「看详情」跳到婚嫁择日匹配卡对应事项。
 */

/** 日程卡：单日条目（主推日高亮 / 其余候选折叠）。 */
function wsDayItem(c, primary, stage) {
  const date = String(c && c.date || '').trim();
  const gz = String(c && c.ganzhi || '').trim();
  const score = c && c.score != null ? esc(c.score) : '—';
  const verdict = String(c && c.verdict || '').trim();
  const vKind = mdVerdictKind(verdict);
  const reason = String(c && c.reason || '').trim();
  const detailBtn = date
    ? `<button type="button" class="btn ws-day__detail" data-ws-detail="${esc(date)}" data-ws-affair="${esc(stage)}">看详情</button>`
    : '';
  return `<div class="ws-day${primary ? ' ws-day--primary' : ''}">` +
    `<div class="ws-day__head">` +
      `<span class="ws-day__date">${esc(date || '待定')}</span>` +
      (gz ? `<span class="ws-day__gz">${esc(gz)}</span>` : '') +
      (primary ? `<span class="tag ws-day__primary-tag">主推日</span>` : '') +
      (verdict ? `<span class="tag${vKind ? ' tag--' + vKind : ''}">${esc(verdict)}</span>` : '') +
      `<span class="ws-day__score">${score} 分</span>` +
    `</div>` +
    (reason ? `<div class="ws-day__reason">${esc(reason)}</div>` : '') +
    (detailBtn ? `<div class="ws-day__action">${detailBtn}</div>` : '') +
  `</div>`;
}

/** 日程卡：单阶段（阶段名/窗口/主推日/候选折叠/note）。 */
function wsStageBlock(s) {
  const stage = String(s && s.stage || '阶段').trim();
  const window = String(s && s.window || '').trim();
  const note = String(s && s.note || '').trim();
  const primary = s && s.primary && s.primary.date ? s.primary : null;
  const all = Array.isArray(s && s.candidates) ? s.candidates.filter((c) => c && c.date) : [];
  const others = primary ? all.filter((c) => c.date !== primary.date) : all;
  const othersHtml = others.length
    ? `<details class="ws-cands"><summary>其余候选（${others.length} 日）</summary>` +
        `<div class="ws-cands__list">${others.map((c) => wsDayItem(c, false, stage)).join('')}</div></details>`
    : '';
  return `<li class="ws-stage">` +
    `<div class="ws-stage__hd"><strong>${esc(stage)}</strong>` +
      (window ? `<span class="ws-stage__window">${esc(window)}</span>` : '') + `</div>` +
    (primary ? `<div class="ws-primary">${wsDayItem(primary, true, stage)}</div>`
      : `<div class="ws-empty">该阶段暂无理想候选日。</div>`) +
    othersHtml +
    (note ? `<div class="ws-stage__note">${esc(note)}</div>` : '') +
  `</li>`;
}

/**
 * 整卡渲染入口（由 hyRenderResult 调用）：组装 ctx 调 schedule 并渲染。
 * 缺命主/引擎/异常都显示占位或提示，不影响合婚其余功能。
 */
function renderWeddingSchedule(rawResult, maleChart, femaleChart) {
  const box = $('#weddingScheduleCard');
  if (!box) return;
  box.hidden = false;
  const S = ENGINE.WeddingSchedule;
  if (!S || typeof S.schedule !== 'function') {
    box.innerHTML = '<details class="card ws-card" id="weddingScheduleBody">' +
      '<summary class="ws-card__head"><span class="ws-card__title">婚嫁日程（定亲 → 嫁娶 → 安床）</span></summary>' +
      '<div class="ws-card__body"><div class="empty-state">婚嫁日程引擎未加载；合婚结果仍可参考，其余功能不受影响。请确认 src/index.js 已挂载 WeddingSchedule。</div></div></details>';
    return;
  }
  if (!maleChart || !femaleChart) {
    box.innerHTML = '<details class="card ws-card" id="weddingScheduleBody">' +
      '<summary class="ws-card__head"><span class="ws-card__title">婚嫁日程（定亲 → 嫁娶 → 安床）</span></summary>' +
      '<div class="ws-card__body"><div class="empty-state">请先做八字合婚，带入双方命主后再生成日程。</div></div></details>';
    return;
  }
  const charts = state.cache.lastCharts || {};
  const schools = charts.schools || null;
  const matchResult = state.cache.lastHunyinResult || rawResult || {};
  const now = new Date();
  const year = now.getFullYear();
  const ctx = {
    male: maleChart, female: femaleChart,
    year,
    from: `${year}-01-01`,
    to: `${year + 1}-12-31`,
    matchResult,
    schoolsResult: schools || {},
    deps: decisionDeps(),
  };
  let r;
  try { r = S.schedule(ctx); }
  catch (e) {
    console.warn('婚嫁日程生成失败', e);
    box.innerHTML = '<details class="card ws-card" id="weddingScheduleBody">' +
      '<summary class="ws-card__head"><span class="ws-card__title">婚嫁日程（定亲 → 嫁娶 → 安床）</span></summary>' +
      '<div class="ws-card__body"><div class="empty-state">日程生成失败：' + esc(e.message || String(e)) + '</div></div></details>';
    return;
  }
  state.cache.lastWeddingSchedule = r;
  box.innerHTML = wsRenderResult(r, year);
}

/** 把 schedule() 结果渲染为完整卡片 HTML。 */
function wsRenderResult(r, year) {
  const level = (r && r.adviceLevel) || '待磨合';
  const summary = String(r && r.summary || '').trim();
  const boundary = String(r && r.boundary || '').trim();
  const stages = Array.isArray(r && r.stages) ? r.stages : [];
  const gaps = (r && r.integrated && Array.isArray(r.integrated.gaps)) ? r.integrated.gaps : [];
  const conflicts = Array.isArray(r && r.conflicts) ? r.conflicts : [];
  const stageHtml = stages.length
    ? stages.map(wsStageBlock).join('')
    : '<li class="hint">暂无阶段建议，可调整合婚信息后再试。</li>';
  const gapHtml = gaps.length
    ? gaps.map((g) => {
        const days = g && g.days != null ? esc(g.days) : '待定';
        const note = String(g && g.note || '').trim();
        return `<li class="ws-gap"><strong>${days} 天</strong>` +
          (note ? `<span>${esc(note)}</span>` : '') + `</li>`;
      }).join('')
    : '';
  const conflictHtml = conflicts.length
    ? conflicts.map((c) => `<li class="ws-conflict"><strong>${esc((c && c.stage) || '部分阶段')}：</strong>${esc((c && c.reason) || '该阶段无理想日，建议放宽月份或以现实安排为先')}</li>`).join('')
    : '';
  return `<details class="card ws-card" id="weddingScheduleBody">` +
    `<summary class="ws-card__head">` +
      `<span class="ws-card__title">婚嫁日程（定亲 → 嫁娶 → 安床）` +
        `<small class="card__sub">三阶段完整日期建议 · 民俗文化层参考</small></span>` +
      wsAdviceBadge(level) +
    `</summary>` +
    `<div class="ws-card__body">` +
      (summary ? `<p class="ws-summary">${esc(summary)}</p>` : '') +
      (boundary ? `<p class="ws-boundary-short">边界提示：${esc(boundary.length > 90 ? boundary.slice(0, 90) + '…（全文见下）' : boundary)}</p>` : '') +
      `<section class="ws-sec"><h4>三阶段时间线</h4><ol class="ws-stages">${stageHtml}</ol></section>` +
      (gapHtml ? `<section class="ws-sec"><h4>阶段间隔</h4><ul class="ws-gaps">${gapHtml}</ul></section>` : '') +
      (conflictHtml ? `<section class="ws-sec"><h4>提示</h4><ul class="ws-conflicts">${conflictHtml}</ul></section>` : '') +
      (boundary ? `<p class="ws-boundary">边界：${esc(boundary)}</p>` : '') +
    `</div>` +
  `</details>`;
}

/** adviceLevel 徽标（复用 dr 系列中性 tag 样式）。 */
function wsAdviceBadge(level) {
  const s = String(level || '').trim();
  const kind = s === '上等' ? 'good' : s === '中等' ? 'neutral' : 'conf';
  return `<span class="tag tag--${kind}">${esc(s || '待磨合')}</span>`;
}

/**
 * 「看详情」：跳到婚嫁择日匹配卡，按该阶段对应事项切换下拉、围绕该日设区间，
 * 自动跑一次候选匹配，并把该日详情展开（若出现在候选中）。两者互补不重复。
 */
function wsGotoDetail(date, stage) {
  const card = $('#marryDateCard');
  if (!card) return;
  // 日程阶段 → 择日卡事项：定亲≈纳采，嫁娶/安床同名；择日卡仅支持这三档。
  const affair = mdAffairName(stage === '定亲' ? '纳采' : stage);
  const sel = $('#mdAffair'), from = $('#mdFrom'), to = $('#mdTo');
  if (sel) sel.value = affair;
  if (from && to && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    from.value = fmtDate(addDays(parseDate(date), -15));
    to.value = fmtDate(addDays(parseDate(date), 15));
  }
  // 展开择日卡 → 跑匹配 → 若该日正好在候选中则展开详情
  const body = $('#marryDateBody');
  if (body && !body.open) body.open = true;
  if (typeof runMarryDateMatch === 'function') {
    runMarryDateMatch();
    const detail = card.querySelector(`[data-md-detail="${date}"]`);
    if (detail && typeof runMarryDateDay === 'function') runMarryDateDay(date);
  }
  card.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function hyRenderResult(result, maleChart, femaleChart) {
  const r = hyNormalizeResult(result);
  $('#hunyinCharts').innerHTML = hyChartCard(maleChart, 'male') + hyChartCard(femaleChart, 'female');

  const caveats = r.caveats.length
    ? `<div class="hy-score-card__caveats">${r.caveats.map((c) => `<div>· ${esc(c)}</div>`).join('')}</div>` : '';
  let hyPlainHtml = '';
  try {
    const PR = ENGINE.PlainReading;
    if (PR && typeof PR.hunyinReading === 'function') {
      const rd = PR.hunyinReading(r);
      if (rd && rd.known) {
        hyPlainHtml = `<div class="plain-reading">${verdictBadgeHtml(rd)}<div class="plain-reading__headline">${esc(rd.headline)}</div>` +
          `<p class="plain-reading__plain">${esc(rd.plain)}</p>` +
          (rd.actions && rd.actions.length ? `<ul class="plain-reading__actions">${rd.actions.map(a=>`<li>${esc(a)}</li>`).join('')}</ul>` : '') + `</div>`;
      }
    }
  } catch (e) { /* 白话解读失败不影响合婚结果 */ }
  $('#hunyinSummaryCard').innerHTML =
    `<div class="verdict-line verdict-line--${/吉/.test(r.grade||'')?'good':/凶|忌/.test(r.grade||'')?'bad':'neutral'}">` +
      `<b class="verdict-line__word">断：${esc(r.grade || '—')}</b>` +
      `<span class="verdict-line__score">${esc(r.totalScore)} 分</span>` +
      `<span class="verdict-line__summary">${esc(r.summary || '')}</span>` +
    `</div>` +
    `<div class="card hy-score-card">` +
      `<div class="hy-score-card__score">${esc(r.totalScore)}<small> / 100</small></div>` +
      `<div class="hy-score-card__grade">${esc(r.grade)}</div>` +
      `<p class="hy-score-card__summary">${esc(r.summary)}</p>` +
      caveats +
    `</div>` +
    hyPlainHtml +
    deepReadingHtml('hunyin', r) +
    (r.fallback ? '<p class="hint">当前为内置简化评分（合婚引擎未提供匹配接口或排盘失败），仅供粗略参考。</p>' : '');

  $('#hunyinItems').innerHTML =
    `<h2 class="hy-items-title">分项评分</h2>` +
    (r.items.length ? r.items.map((it) => {
      const kind = hyVerdictKind(it.verdict);
      const pct = it.maxScore > 0 ? Math.max(0, Math.min(100, Math.round(it.score / it.maxScore * 100))) : 0;
      const ev = it.evidence.map((e) =>
        `<div class="hy-evidence__row">` +
          `<span class="hy-evidence__rule">${esc(e.rule || '规则')}</span>` +
          `<span class="hy-evidence__src">${esc(e.source || '')}</span>` +
          `<span class="hy-evidence__text">${esc(e.text || '')}</span>` +
        `</div>`).join('');
      return `<div class="card hy-item">` +
        `<div class="hy-item__head"><span class="hy-item__title">${esc(it.title)}</span>` +
          `<span><span class="hy-item__score">${esc(it.score)} / ${esc(it.maxScore)}</span> ` +
          `<span class="hy-verdict hy-verdict--${kind}">${esc(it.verdict)}</span></span></div>` +
        `<div class="hy-bar"><span class="hy-bar__fill ${kind === 'bad' ? 'hy-bar__fill--bad' : ''}" style="width:${pct}%"></span></div>` +
        `<div class="hy-item__detail">${esc(it.detail)}</div>` +
        (ev ? `<details class="hy-evidence"><summary>展开依据链（${it.evidence.length} 条）</summary>` +
          `<div class="hy-evidence__list">${ev}</div></details>` : '') +
      `</div>`;
    }).join('') : '<div class="empty-state">引擎未给出分项评分。</div>');

  // 暂存归一化结果，供合婚报告导出使用
  state.cache.lastHunyinResult = r;
  $('#hunyinResult').hidden = false;
  applyA11y(); // 无障碍语音开启时显示「朗读合婚结论」按钮
  renderHunyinSchools();
  renderHunyinTiming(result, maleChart, femaleChart);
  renderWeddingSchedule(result, maleChart, femaleChart); // 婚嫁日程：定亲→嫁娶→安床三阶段完整日期建议
  renderMarryDateCard({ refreshed: true }); // 婚嫁择日匹配：带入本次合婚命盘
  // 已成之事化解补救：合婚结果含「已结婚/成婚/嫁娶」语境时给一句简单引导（不强制）。
  const marriedHint = /已结(婚|成)|成婚|嫁娶|已婚/.test(String(r.summary || '') + String(result && result.affairName || '') + String(r.grade || ''));
  renderDoneRemedyCard({ refreshed: true, marriedHint });
}

/**
 * 三派合婚并列（生肖派 / 八字派 / 纳音派）。
 * 用 state.cache.lastCharts 中本次合婚的命盘调用 HunyinSchools.matchSchools；
 * 各派 grade/score/summary 以不同颜色徽章呈现，items 可展开；明确「并列不裁决」。
 * 引擎/数据缺失或调用失败时整块隐藏，不影响基础合婚结果。
 */
function renderHunyinSchools() {
  const box = $('#hunyinSchools');
  if (!box) return;
  const HS = ENGINE.HunyinSchools;
  const charts = state.cache.lastCharts;
  if (!HS || typeof HS.matchSchools !== 'function' || !charts || !charts.male || !charts.female) {
    box.innerHTML = '';
    return;
  }
  let r;
  try {
    r = HS.matchSchools(charts.male, charts.female);
    // 缓存本次三派结果，供「佳偶应期建议」复用（无需二次计算）
    charts.schools = r;
  } catch (e) {
    console.warn('三派合婚并列计算失败（已跳过）', e);
    box.innerHTML = '';
    return;
  }
  const schools = Array.isArray(r && r.schools) ? r.schools : [];
  if (!schools.length) { box.innerHTML = ''; return; }
  const consensus = r.consensus || {};
  const overall = r.overall || {};
  const agreeCls = consensus.agreement === '一致' ? 'good' : '';

  const cards = schools.map((s) => {
    const kind = schoolGradeKind(s.grade);
    const gradeTag = `<span class="hy-school__grade tag ${kind ? 'tag--' + kind : ''}">${esc(s.grade || '—')}</span>`;
    const scoreTag = `<span class="hy-school__score">${esc(s.score ?? '—')} 分</span>`;
    const verdictTag = s.verdict ? ` <span class="tag">${esc(s.verdict)}</span>` : '';
    const items = Array.isArray(s.items) ? s.items : [];
    const itemsHtml = items.length ? `<details class="hy-school__items"><summary>展开本派依据（${items.length} 条）</summary>` +
      `<div class="hy-school__item-list">` + items.map((it) => {
        const ik = hyVerdictKind(it.verdict);
        return `<div class="hy-school__item">` +
          `<div class="hy-school__item-head"><strong>${esc(it.rule || '依据')}</strong>` +
          `<span class="tag ${ik ? 'tag--' + ik : ''}">${esc(it.verdict || '中性')}</span></div>` +
          `<div class="hy-school__item-note">${esc(it.note || '')}</div>` +
          `<div class="hy-school__item-src">出处：${esc(it.source || '原文待考，流派有异')}${it.score != null ? '　' + esc(it.score) + '/' + esc(it.maxScore ?? 100) + ' 分' : ''}</div>` +
          `</div>`;
      }).join('') + `</div></details>` : '';
    return `<div class="card hy-school hy-school--${kind || 'neutral'}">` +
      `<div class="hy-school__head"><span class="hy-school__name">${esc(s.school || '未提供派别')}</span>` +
      `<span>${gradeTag} ${scoreTag}${verdictTag}</span></div>` +
      `<p class="hy-school__summary">${esc(s.summary || '')}</p>` +
      itemsHtml +
      (s.note ? `<p class="hy-school__note">${esc(s.note)}</p>` : '') +
      `</div>`;
  }).join('');

  box.innerHTML =
    `<div class="hy-schools-block">` +
      `<h2 class="hy-schools-title">三派合婚并列 <small class="card__sub">生肖派 · 八字派 · 纳音派 · 各派独立评分，并列不裁决</small></h2>` +
      `<div class="hy-schools-consensus"><span class="tag ${agreeCls ? 'tag--' + agreeCls : ''}">一致性：${esc(consensus.agreement || '—')}</span>` +
        `<p>${esc(consensus.note || '')}</p></div>` +
      cards +
      `<div class="hy-schools-overall"><strong>${esc(overall.grade || '并列展示')}</strong>` +
        `<p>${esc(overall.note || '')}</p></div>` +
      (r.note ? `<p class="hy-schools-boundary">${esc(r.note)}</p>` : '') +
      `<p class="hint">并列展示仅便于对照各派口径，不合成总分、不替您裁决；婚恋决策请以现实情况为准。</p>` +
    `</div>`;
}

/* ---------------------------------------------- 合婚出生输入：公历 / 农历切换 */
/** 解析某侧当前历法：'lunar' 仅当农历引擎可用且用户已选农历，否则回落 'solar'。
 *  降级时把对应 radio 复位到公历，保证后续读取路径与 UI 一致。 */
function hyCalendarOf(prefix) {
  const input = $(`#${prefix}CalLunar`);
  if (!input || !input.checked) return 'solar';
  if (!hyLunarEngineReady()) {
    const solar = $(`#${prefix}CalSolar`);
    if (solar) solar.checked = true;
    hyApplyCalendar(prefix);
    toast('农历换算引擎未加载，已回退公历输入');
    return 'solar';
  }
  return 'lunar';
}

function hyLunarEngineReady() {
  const L = ENGINE.LunarConvert;
  return Boolean(L && typeof L.lunarToSolar === 'function' &&
    typeof L.lunarMonthOptions === 'function' && typeof L.lunarDayOptions === 'function');
}

/** 把某侧农历下拉渲染到 DOM：年 1900–当前年、月按引擎动态生成、日初一…三十。
 *  缺引擎时清空并在 hint 提示，由 hyCalendarOf 负责回退公历。 */
function hyBuildLunarSelects(prefix) {
  const ySel = $(`#${prefix}LYear`), mSel = $(`#${prefix}LMonth`), dSel = $(`#${prefix}LDay`);
  if (!ySel || !mSel || !dSel) return;
  if (!hyLunarEngineReady()) {
    ySel.innerHTML = ''; mSel.innerHTML = ''; dSel.innerHTML = '';
    return;
  }
  const L = ENGINE.LunarConvert;
  const thisYear = new Date().getFullYear();
  const prevYear = ySel.value;

  const years = [];
  for (let y = 1900; y <= thisYear; y++) years.push(y);
  ySel.innerHTML = years.map((y) => `<option value="${y}">${y} 年</option>`).join('');
  ySel.value = prevYear && Number(prevYear) >= 1900 && Number(prevYear) <= thisYear ? prevYear : String(thisYear);

  const prevMonth = mSel.value;
  const months = L.lunarMonthOptions(Number(ySel.value));
  mSel.innerHTML = months
    .map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('');
  mSel.value = months.some((o) => o.value === prevMonth) ? prevMonth : (months[0] ? months[0].value : '');
  // 引擎缺月份表时提示，避免空下拉静默
  const mHint = $(`#${prefix}LunarHint`);
  if (mHint) { mHint.textContent = months.length ? '' : '农历月份数据暂不可用，请切回公历'; mHint.hidden = months.length > 0; }

  const prevDay = dSel.value;
  const days = L.lunarDayOptions();
  dSel.innerHTML = (days.length ? days : Array.from({ length: 30 }, (_, i) => ({ value: i + 1, label: `第${i + 1}日` })))
    .map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('');
  dSel.value = days.some((o) => String(o.value) === prevDay) ? prevDay : '15';
}

/** 读取某侧农历下拉 → 调引擎换算成公历 ISO；失败返回 null 并 toast 明确提示。 */
function hyLunarToIso(prefix) {
  const L = ENGINE.LunarConvert;
  const mSel = $(`#${prefix}LMonth`);
  if (!mSel.value) { toast('农历月份暂不可用，请切回公历'); return null; }
  const rawMonth = mSel.value; // '5' 或 '5-1'（闰）
  const parts = String(rawMonth).split('-');
  const month = Number(parts[0]);
  const isLeap = parts[1] === '1';
  const year = Number($(`#${prefix}LYear`).value);
  const day = Number($(`#${prefix}LDay`).value);
  let conv;
  try {
    conv = L.lunarToSolar(year, month, day, isLeap);
  } catch (e) {
    console.warn('农历换算异常', e);
  }
  if (!conv || !conv.found || !/^\d{4}-\d{2}-\d{2}$/.test(conv.iso || '')) {
    toast('该农历日期不存在，请重选');
    return null;
  }
  return conv.iso;
}

/** 切历法时同步显示/隐藏两组输入，并把公历 ISO 回填到 #hyXxxDate（兼容原读取路径）。 */
function hyApplyCalendar(prefix) {
  const lunar = $(`#${prefix}CalLunar`).checked;
  const solarWrap = $(`#${prefix}SolarWrap`), lunarWrap = $(`#${prefix}LunarWrap`);
  if (solarWrap) solarWrap.hidden = lunar;
  if (lunarWrap) lunarWrap.hidden = !lunar;
  if (!lunar) return;
  hyBuildLunarSelects(prefix);
  const iso = hyLunarToIso(prefix);
  if (iso) $(`#${prefix}Date`).value = iso;
}

/** 初始化合婚历法切换：绑定 radio change、年/月 select change，渲染边界声明。 */
function initHunyinCalendar() {
  ['hyMale', 'hyFemale'].forEach((prefix) => {
    const lunarRadio = $(`#${prefix}CalLunar`), solarRadio = $(`#${prefix}CalSolar`);
    if (!lunarRadio || !solarRadio) return;
    [solarRadio, lunarRadio].forEach((r) => r.addEventListener('change', () => {
      if (!r.checked) return;
      if (r === lunarRadio && !hyLunarEngineReady()) {
        lunarRadio.checked = false;
        solarRadio.checked = true;
        toast('农历换算引擎未加载，暂不可用，已保持公历输入');
      }
      hyApplyCalendar(prefix);
    }));
    const ySel = $(`#${prefix}LYear`), mSel = $(`#${prefix}LMonth`), dSel = $(`#${prefix}LDay`);
    if (ySel) ySel.addEventListener('change', () => { hyBuildLunarSelects(prefix); hyApplyCalendar(prefix); });
    if (mSel) mSel.addEventListener('change', () => hyApplyCalendar(prefix));
    if (dSel) dSel.addEventListener('change', () => hyApplyCalendar(prefix));
  });
  const note = $('#hyBoundaryNote');
  if (note) {
    if (hyLunarEngineReady()) {
      note.textContent = '※ ' + ENGINE.LunarConvert.boundaryNote();
      note.hidden = false;
    } else {
      note.hidden = true;
    }
  }
}

function runHunyin() {
  // 农历输入已由 hyApplyCalendar 换算并回填 #hyXxxDate；此处再按当前历法解析一次，
  // 防止用户直接改 DOM 或异步时序导致读到过期值。
  const maleCal = hyCalendarOf('hyMale');
  const femaleCal = hyCalendarOf('hyFemale');
  if (maleCal === 'lunar') { const iso = hyLunarToIso('hyMale'); if (!iso) return; $('#hyMaleDate').value = iso; }
  if (femaleCal === 'lunar') { const iso = hyLunarToIso('hyFemale'); if (!iso) return; $('#hyFemaleDate').value = iso; }

  const male = hyPersonInput('hyMale');
  const female = hyPersonInput('hyFemale');
  if (!/^\d{4}-\d{2}-\d{2}$/.test($('#hyMaleDate').value)) { toast('请选择男方出生公历'); return; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test($('#hyFemaleDate').value)) { toast('请选择女方出生公历'); return; }

  if (!hunyinReady()) {
    renderHunyinNotice();
    refreshBanner();
    toast('合婚引擎加载中或缺失，暂无法计算');
    return;
  }

  const maleChart = hyPaipan(male);
  const femaleChart = hyPaipan(female);
  if (!maleChart || !femaleChart) { toast('排盘失败，请检查出生信息'); return; }

  // 缓存本次命盘，供三派合婚并列使用（与合婚记录一并持久化）
  state.cache.lastCharts = { male: maleChart, female: femaleChart };

  const raw = hyMatch(maleChart, femaleChart);
  const result = hyNormalizeResult(raw);
  hyRenderResult(result, maleChart, femaleChart);

  // 写入历史
  state.hunyinHistory.unshift({
    at: Date.now(),
    male: { name: male.name, gender: male.gender, date: $('#hyMaleDate').value, hour: $('#hyMaleHour').value },
    female: { name: female.name, gender: female.gender, date: $('#hyFemaleDate').value, hour: $('#hyFemaleHour').value },
    maleChart,
    femaleChart,
    result,
  });
  state.hunyinHistory = state.hunyinHistory.slice(0, 30);
  persist();
  renderHunyinHistory();
  $('#hunyinResult').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderHunyinHistory() {
  const box = $('#hunyinHistoryList');
  if (!box) return;
  if (!state.hunyinHistory.length) {
    box.innerHTML = '<div class="empty-state">还没有合婚记录</div>';
    return;
  }
  box.innerHTML = state.hunyinHistory.slice(0, 12).map((h, i) => {
    const d = new Date(h.at || Date.now());
    const m = h.male || {}, f = h.female || {};
    const r = h.result || {};
    return `<div class="hy-history-item">` +
      `<button type="button" class="hy-history-item__body" data-hy-load="${i}" style="border:0;background:none;text-align:left;padding:0;color:inherit">` +
        `<span>${esc(m.name || '男方')} × ${esc(f.name || '女方')}</span>` +
        `<small>${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())} · ${esc(m.date || '')} / ${esc(f.date || '')}</small>` +
      `</button>` +
      `<span class="hy-history-item__score">${esc(r.totalScore ?? '—')} · ${esc(r.grade || '—')}</span>` +
      `<button type="button" class="hy-history-item__del" data-hy-del="${i}" aria-label="删除该记录">删除</button>` +
    `</div>`;
  }).join('');
}

function loadHunyinHistory(i) {
  const h = state.hunyinHistory[i];
  if (!h) return;
  const m = h.male || {}, f = h.female || {};
  $('#hyMaleName').value = m.name || '';
  if (m.gender) $('#hyMaleGender').value = m.gender;
  $('#hyMaleDate').value = m.date || '';
  $('#hyMaleHour').value = m.hour || '';
  $('#hyFemaleName').value = f.name || '';
  if (f.gender) $('#hyFemaleGender').value = f.gender;
  $('#hyFemaleDate').value = f.date || '';
  $('#hyFemaleHour').value = f.hour || '';
  state.cache.lastCharts = { male: h.maleChart, female: h.femaleChart };
  hyRenderResult(h.result || {}, h.maleChart, h.femaleChart);
  toast('已载入该次合婚结果');
  $('#hunyinResult').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** 从「我的 → 命主档案」快速带入；档案未填全时给出提示 */
function fillHunyinFromProfile(side) {
  const p = state.profile;
  if (!p.birthDate) {
    toast('请先在「我的 → 命主档案」填写出生公历');
    navigate('profile');
    return;
  }
  const prefix = side === 'male' ? 'hyMale' : 'hyFemale';
  $(`#${prefix}Name`).value = p.name || '';
  $(`#${prefix}Date`).value = p.birthDate;
  $(`#${prefix}Hour`).value = p.birthHour || '';
  $(`#${prefix}Longitude`).value = p.longitude || '';
  $(`#${prefix}Gender`).value = side === 'male' ? '男' : '女';
  toast(`已带入${side === 'male' ? '男方' : '女方'}档案`);
}

/* ------------------------------------------------------------------ 我的 / 设置 */

/** 渲染推荐权重滑杆（引擎默认值缺失时优雅降级到内置参考值） */
function renderWeightList() {
  const box = $('#recWeightList');
  if (!box) return;
  const weights = ensureWeights();
  const notice = $('#weightNotice');
  if (notice) notice.hidden = Boolean(ENGINE.Recommend && ENGINE.Recommend.DEFAULT_WEIGHTS && typeof ENGINE.Recommend.DEFAULT_WEIGHTS === 'object');
  box.innerHTML = Object.keys(WEIGHT_LABELS).map((k) =>
    `<div class="weight-row">` +
      `<div class="weight-row__head"><span class="weight-row__name">${esc(WEIGHT_LABELS[k])}</span>` +
      `<span class="weight-row__val" data-weight-val="${k}">${weights[k]}</span></div>` +
      `<div class="weight-row__ctrl">` +
        `<input type="range" min="0" max="20" step="1" value="${weights[k]}" data-weight-range="${k}" aria-label="${esc(WEIGHT_LABELS[k])}权重">` +
        `<input type="number" min="0" max="20" step="1" value="${weights[k]}" data-weight-num="${k}" aria-label="${esc(WEIGHT_LABELS[k])}权重数值">` +
      `</div>` +
    `</div>`).join('');
}

/** 保存权重到 state.settings.recWeights（实际存 state.recWeights）并 persist */
function saveWeights() {
  ensureWeights();
  Object.keys(WEIGHT_LABELS).forEach((k) => {
    const num = $(`[data-weight-num="${k}"]`);
    if (!num) return;
    state.recWeights[k] = clampWeight(num.value);
  });
  ensureWeights();
  persist();
  renderWeightList();
  toast('推荐权重已保存，将影响后续智能推荐排序');
}

function resetWeights() {
  const defs = defaultWeights();
  state.recWeights = { ...defs };
  persist();
  renderWeightList();
  toast('已恢复默认权重');
}

function renderProfileForm() {
  $('#profName').value = state.profile.name || '';
  $('#profBirthDate').value = state.profile.birthDate || '';
  $('#profBirthHour').value = state.profile.birthHour || '';
  $('#profMing').value = state.profile.ming || '';
  $('#profZuoshan').value = state.profile.zuoshan || '';
  $('#profLongitude').value = state.profile.longitude || '';
  $('#profLatitude').value = state.profile.latitude || '';
  $('#setTrueSolarTime').checked = Boolean(state.settings.trueSolarTime);
  $('#setZiShiMode').value = state.settings.ziShiMode;
  const termSel = $('#setTermMode');
  if (termSel) termSel.value = state.settings.termMode === 'pingqi' ? 'pingqi' : 'dingqi';
  const tn = $('#termModeNotice');
  if (tn) tn.textContent = `当前口径：${termModeLabel()}。定气按太阳视黄经等分节气（今法）；平气按回归年等分（古法）。保存后清缓存并重算，黄历页与日详情显示当前口径。`;
  $('#setDarkTheme').checked = state.settings.theme === 'dark';
  const cas = $('#setCascadeDate'); if (cas) cas.checked = Boolean(state.settings.cascadeDate);
}

function renderProfileLists() {
  $('#profilePackToggles').innerHTML = DATA.packs.map((p) => {
    const on = state.packIds.includes(p.id);
    return `<label class="toggle-row"><span>${esc(p.name)}<small>${esc(p.source || '')}</small></span>` +
      `<input type="checkbox" role="switch" data-pack-toggle="${esc(p.id)}" ${on ? 'checked' : ''}></label>`;
  }).join('') || '<div class="empty-state">无流派数据</div>';

  $('#favoriteList').innerHTML = state.favorites.length ? state.favorites.map((f) =>
    `<div class="mini-item"><button type="button" data-open-fav="${esc(f.date)}">${esc(shortDate(f.date))} · ${esc(affairName(f.affairId))}</button>` +
    `<button type="button" class="mini-item__del" data-del-fav="${esc(f.date)}" data-del-affair="${esc(f.affairId || '')}">删除</button></div>`
  ).join('') : '<div class="empty-state">还没有收藏的日期</div>';

  $('#historyList').innerHTML = state.history.length ? state.history.slice(0, 12).map((h) => {
    const d = new Date(h.at || Date.now());
    return `<button type="button" class="mini-item" data-history="${esc(h.from)}|${esc(h.to)}">` +
      `<span>${esc(affairName(h.affairId))}<small>${esc(h.from)} 至 ${esc(h.to)}</small></span>` +
      `<small>${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}</small></button>`;
  }).join('') : '<div class="empty-state">还没有查询记录</div>';
}

/* ------------------------------------------------------------------ 规则包管理（我的页） */

/** 刷新规则包管理区块：启用包清单 + 规则数 + 导出下拉 */
function renderPackManager() {
  const summary = $('#packManagerSummary');
  const sel = $('#packExportSelect');
  if (!summary || !sel) return;

  const enabled = DATA.packs.filter((p) => state.packIds.includes(p.id));
  summary.innerHTML = enabled.length
    ? `<div class="pack-manager-summary__title">当前启用 ${enabled.length} 个规则包</div>` +
      `<ul class="pack-manager-summary__list">` + enabled.map((p) =>
        `<li><span class="tag">${esc(p.name)}</span> <small>${p.rules.length} 条规则${p.note ? ' · ' + esc(p.note) : ''}</small></li>`
      ).join('') + `</ul>`
    : `<div class="empty-state">当前未启用任何规则包，请到「流派包启用」勾选。</div>`;

  const cur = sel.value;
  sel.innerHTML = DATA.packs.map((p) =>
    `<option value="${esc(p.id)}">${esc(p.name)}（${p.rules.length} 条规则）</option>`
  ).join('') || '<option value="">暂无可导出的规则包</option>';
  if (cur && DATA.packs.some((p) => p.id === cur)) sel.value = cur;
}

/** 导出选中规则包为 JSON 文件（纯前端 Blob 下载，不依赖引擎） */
function exportSelectedPack() {
  const sel = $('#packExportSelect');
  const id = sel && sel.value;
  const pack = DATA.packs.find((p) => p.id === id);
  if (!pack) { toast('请先选择一个要导出的规则包'); return; }
  try {
    // 用 PackIO.exportPack 生成干净 JSON（去导入元数据），缺引擎时回落 normalizePack
    const PIO = ENGINE && ENGINE.PackIO;
    const text = PIO && typeof PIO.exportPack === 'function'
      ? PIO.exportPack(pack)
      : JSON.stringify(normalizePack(pack), null, 2);
    const payload = normalizePack(pack);
    const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    a.download = `规则包_${payload.name}_${stamp}.json`;
    if (document.body) document.body.appendChild(a);
    a.click();
    if (a.remove) a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 1000);
    toast(`已导出「${payload.name}」`);
  } catch (e) {
    console.warn('规则包导出失败', e);
    toast('导出失败：' + (e.message || String(e)));
  }
}

/** 导入规则包：读取 .json → 基本校验 → 加入 DATA.packs → localStorage → 刷新启用列表 */
async function importPackFile() {
  const input = $('#packImportFile');
  const file = input && input.files && input.files[0];
  if (!file) { toast('请先选择一个 .json 规则包文件'); return; }
  let obj;
  try {
    obj = JSON.parse(await file.text());
  } catch (e) {
    toast('导入失败：文件不是合法 JSON');
    return;
  }
  // 基本校验：支持单包对象或包裹数组/多包对象
  let candidates = [];
  if (Array.isArray(obj)) candidates = obj;
  else if (obj && typeof obj === 'object' && Array.isArray(obj.packs)) candidates = obj.packs;
  else if (obj && typeof obj === 'object') candidates = [obj];
  let valid = candidates.filter((p) => p && typeof p.id === 'string' && p.id.trim()
    && typeof p.name === 'string' && p.name.trim() && Array.isArray(p.rules));
  if (!valid.length) { toast('导入失败：规则包须含 id、name 与 rules 数组'); return; }
  // 细校验（PackIO）：结构/条件语法/verdict/weight 逐项核，失败包跳过并提示，
  // 避免不合法规则包进入评估链（主流软件导入时均做完整性校验）。
  const PIO = ENGINE && ENGINE.PackIO;
  const packErrors = [];
  if (PIO && typeof PIO.validatePack === 'function') {
    const checked = [];
    for (const raw of valid) {
      const res = PIO.validatePack(raw);
      if (res.ok) checked.push(res.pack);
      else packErrors.push(`${raw.id || '未命名'}：${res.errors.slice(0, 3).join('；')}`);
    }
    valid = checked;
    if (packErrors.length) console.warn('规则包细校验未通过（已跳过）：', packErrors);
  }
  if (!valid.length) {
    toast('导入失败：规则包未通过校验' + (packErrors.length ? '（' + packErrors[0].slice(0, 60) + '…）' : ''));
    return;
  }

  const custom = loadCustomPacks();
  let added = 0, updated = 0, skipped = 0;
  valid.forEach((raw) => {
    const pack = normalizePack(raw);
    if (BUILTIN_PACK_IDS.includes(pack.id)) { skipped += 1; return; } // 内置四包不可覆盖
    const existing = custom.findIndex((p) => p.id === pack.id);
    if (existing >= 0) { custom[existing] = pack; updated += 1; }
    else { custom.push(pack); added += 1; }
    // 同步进 DATA.packs（本次会话立即生效）
    const idx = DATA.packs.findIndex((p) => p.id === pack.id);
    if (idx >= 0) DATA.packs[idx] = pack;
    else DATA.packs.push(pack);
  });

  if (!added && !updated) {
    toast(skipped ? '导入失败：内置规则包不可覆盖' : '导入失败：无有效规则包');
    return;
  }
  if (!saveCustomPacks(custom)) return; // 存储失败：回滚界面提示
  // 新增包默认启用
  valid.forEach((raw) => {
    const id = String(raw.id);
    if (!BUILTIN_PACK_IDS.includes(id) && !state.packIds.includes(id)) state.packIds.push(id);
  });
  DATA.packs.sort((a, b) => {
    const ia = BUILTIN_PACK_IDS.indexOf(a.id), ib = BUILTIN_PACK_IDS.indexOf(b.id);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return 0;
  });
  persist();
  if (input) input.value = '';
  renderPackManager();
  renderProfileLists();
  renderPackList();
  updateWizSummary();
  toast(`导入成功：新增 ${added} 个、更新 ${updated} 个规则包${skipped ? `，跳过内置包 ${skipped} 个` : ''}`);
}

/* =============================================================================
 * 第八批：专业校验 / 插件管理 / 开放 API / 决策仪表盘
 * 全程优雅降级：引擎缺失时只显示提示，不影响页面其余部分。
 * ============================================================================= */

/* ---------------------------------------------------------------- 专业校验 */

/** 运行体检：调 Auditor.auditAll(DATA.packs, DATA.affairs) 并渲染报告 */
function runAudit() {
  const box = $('#auditResult');
  const notice = $('#auditNotice');
  if (!box) return;
  const A = ENGINE.Auditor;
  if (!A || typeof A.auditAll !== 'function') {
    if (notice) notice.hidden = false;
    box.innerHTML = '<div class="hl-placeholder">专业校验引擎未加载或缺失，体检暂不可用；其余功能不受影响。</div>';
    return;
  }
  if (notice) notice.hidden = true;
  let rep;
  try {
    rep = A.auditAll(DATA.packs || [], DATA.affairs || []);
  } catch (e) {
    console.warn('专业校验运行失败', e);
    box.innerHTML = '<div class="hl-placeholder">体检运行失败：' + esc(e.message || String(e)) + '</div>';
    return;
  }
  const score = Number(rep.score);
  const scoreNum = Number.isFinite(score) ? score : 0;
  const ok = rep.ok === true;
  const coverage = rep.coverage || {};
  const uncovered = Array.isArray(coverage.uncovered) ? coverage.uncovered : [];
  const issues = Array.isArray(rep.issues) ? rep.issues : [];
  const warns = Array.isArray(rep.warn) ? rep.warn : [];
  const packs = Array.isArray(rep.packs) ? rep.packs : [];

  const issueList = (arr, cls) => arr.length
    ? `<ul class="audit-list">${arr.map((x) => `<li class="${cls}">${esc(x)}</li>`).join('')}</ul>`
    : '<p class="hint" style="margin:6px 0 0">无。</p>';

  box.innerHTML =
    `<div class="audit-score-row">` +
      `<span class="audit-score ${ok ? '' : 'audit-score--bad'}">${scoreNum}</span>` +
      `<span class="tag ${ok ? 'tag--good' : 'tag--bad'}">${ok ? '结构通过' : '待修订'}</span>` +
      `<span class="hint">健康度 / 100</span>` +
    `</div>` +
    (rep.summary ? `<p class="audit-summary">${esc(rep.summary)}</p>` : '') +
    (coverage.affairs != null
      ? `<p class="audit-coverage">事项覆盖：${esc(coverage.covered ?? 0)} / ${esc(coverage.affairs ?? 0)}` +
        `${uncovered.length ? '（未覆盖：' + esc(uncovered.join('、')) + '）' : '（全部覆盖）'}</p>`
      : '') +
    `<details class="audit-section" ${issues.length ? '' : ''}>` +
      `<summary>错误 ${issues.length} 项</summary>${issueList(issues, 'audit-issue')}</details>` +
    `<details class="audit-section">` +
      `<summary>提醒 ${warns.length} 项</summary>${issueList(warns, 'audit-warn')}</details>` +
    `<details class="audit-section" open>` +
      `<summary>各规则包统计（${packs.length}）</summary>` +
      (packs.length ? packs.map((p) => {
        const st = p.stats || {};
        return `<div class="audit-pack">` +
          `<div class="audit-pack__head"><strong>${esc(p.name || p.id || '未命名包')}</strong>` +
          `<span>${(p.issues || []).length} 错 · ${(p.warn || []).length} 提醒</span></div>` +
          `<div class="audit-pack__stats">规则数：${esc(st.rules ?? 0)}　｜　` +
          `吉 ${esc(st.good ?? 0)} / 凶 ${esc(st.bad ?? 0)} / 中性 ${esc(st.neutral ?? 0)}　｜　` +
          `平均权重：${esc(st.avgWeight ?? 0)}　｜　覆盖事项：${esc(st.affairs ?? 0)}</div>` +
        `</div>`;
      }).join('') : '<p class="hint" style="margin:6px 0 0">无规则包数据。</p>') +
    `</details>` +
    (rep.note || (typeof A.boundaryNote === 'function' ? A.boundaryNote() : '')
      ? `<p class="audit-boundary">${esc(rep.note || A.boundaryNote())}</p>` : '');
}

/* ---------------------------------------------------------------- 插件管理 */

/** 启动时恢复插件注册表（坏 JSON / 引擎缺失均降级为空表） */
function initPluginsRegistry() {
  if (state.pluginsRegistry) return state.pluginsRegistry;
  const P = ENGINE.Plugins;
  if (!P || typeof P.createRegistry !== 'function') return null;
  let raw = null;
  try { raw = localStorage.getItem(PLUGINS_STORAGE_KEY); } catch (e) { raw = null; }
  if (typeof P.loadFromStorage === 'function') {
    state.pluginsRegistry = P.loadFromStorage(raw, { localStorage, storageKey: PLUGINS_STORAGE_KEY });
  } else {
    const reg = P.createRegistry();
    if (raw && typeof reg.fromJSON === 'function') reg.fromJSON(raw);
    state.pluginsRegistry = reg;
  }
  return state.pluginsRegistry;
}

/** 保存插件注册表到 localStorage（容错） */
function persistPlugins() {
  const reg = state.pluginsRegistry;
  if (!reg || typeof reg.toJSON !== 'function') return true;
  try {
    localStorage.setItem(PLUGINS_STORAGE_KEY, reg.toJSON());
    return true;
  } catch (e) {
    console.warn('保存插件注册表失败', e);
    toast('保存插件失败：本机存储空间不足或被禁用');
    return false;
  }
}

/** 渲染已注册插件清单（含启用/禁用/卸载） */
function renderPluginList() {
  const box = $('#pluginList');
  if (!box) return;
  const P = ENGINE.Plugins;
  const reg = initPluginsRegistry();
  if (!P || !reg || typeof reg.list !== 'function') {
    box.innerHTML = '<div class="empty-state">插件引擎未加载或缺失，插件管理暂不可用；其余功能不受影响。</div>';
    return;
  }
  const list = reg.list() || [];
  if (!list.length) {
    box.innerHTML = '<div class="empty-state">暂无插件，可在下方注册。</div>';
    return;
  }
  box.innerHTML = list.map((entry) => {
    const m = entry.manifest || {};
    const id = String(m.id || '');
    const on = m.enabled === true;
    const packRules = entry.pack && Array.isArray(entry.pack.rules) ? entry.pack.rules.length : 0;
    const meta = [
      `版本 ${esc(m.version || '—')}`,
      `种类 ${esc(m.kind || '—')}`,
      `入口 ${esc(m.entry || '—')}`,
      m.author ? `作者 ${esc(m.author)}` : '',
      packRules ? `规则 ${packRules} 条` : (m.kind === 'module' ? '模块插件' : '无规则'),
    ].filter(Boolean).join('　｜　');
    return `<div class="plugin-item ${on ? '' : 'is-disabled'}">` +
      `<div class="plugin-item__head"><strong>${esc(m.name || id)}</strong>` +
        `<span class="tag ${on ? 'tag--good' : ''}">${on ? '已启用' : '已禁用'}</span>` +
        `<span class="hint" style="margin:0">${esc(id)}</span></div>` +
      `<div class="plugin-item__meta">${meta}` +
        (m.description ? `<br>${esc(m.description)}` : '') +
        (Array.isArray(m.affairs) && m.affairs.length ? `<br>适用事项：${esc(m.affairs.map((a) => affairName(a)).join('、'))}` : '') +
      `</div>` +
      `<div class="plugin-item__acts">` +
        `<button type="button" class="chip" data-plugin-toggle="${esc(id)}">${on ? '禁用' : '启用'}</button>` +
        `<button type="button" class="chip danger" data-plugin-remove="${esc(id)}">卸载</button>` +
      `</div>` +
    `</div>`;
  }).join('');
}

/** 冲突检测：只列事实，不裁决 */
function runPluginConflicts() {
  const box = $('#pluginConflicts');
  if (!box) return;
  const P = ENGINE.Plugins;
  const reg = initPluginsRegistry();
  if (!P || !reg || typeof P.detectConflicts !== 'function') {
    box.hidden = false;
    box.innerHTML = '<p class="hint">冲突检测暂不可用：插件引擎未加载。</p>';
    return;
  }
  let list = [];
  try { list = P.detectConflicts(reg) || []; } catch (e) { console.warn('冲突检测失败', e); }
  box.hidden = false;
  const typeName = { id: 'id 冲突', 'affair-overlap': '事项重叠', version: '版本过低' };
  box.innerHTML =
    `<div class="plugin-conflicts__head">冲突检测 · ${list.length} 项事实（只列事实，不裁决）</div>` +
    (list.length ? list.map((c) =>
      `<div class="plugin-conflict-item"><b>${esc(typeName[c.type] || c.type || '提示')}</b>：${esc(c.detail || '')}</div>`
    ).join('') : '<p class="hint" style="margin:0">未发现冲突。</p>');
}

/** 注册插件：表单 → validateManifest + register → 刷新列表 */
function registerPluginFromForm() {
  const P = ENGINE.Plugins;
  const notice = $('#pluginFormNotice');
  const setNotice = (msg) => { if (notice) { notice.hidden = !msg; notice.textContent = msg || ''; } };
  setNotice('');
  if (!P || typeof P.validateManifest !== 'function' || typeof P.createRegistry !== 'function') {
    setNotice('插件引擎未加载或缺失，注册暂不可用。');
    return;
  }
  const m = {
    id: ($('#pluginId') || {}).value || '',
    name: ($('#pluginName') || {}).value || '',
    version: ($('#pluginVersion') || {}).value || '',
    kind: ($('#pluginKind') || {}).value || 'rule-pack',
    entry: ($('#pluginEntry') || {}).value || '',
  };
  const json = ($('#pluginPackJson') || {}).value || '';
  let pack = null;
  if (json.trim()) {
    try { pack = JSON.parse(json); }
    catch (e) { setNotice('规则包 JSON 解析失败：' + (e.message || String(e))); return; }
  }
  const vr = P.validateManifest(m);
  if (!vr.ok) { setNotice('manifest 校验失败：' + (vr.errors || []).join('；')); return; }
  const reg = initPluginsRegistry();
  if (!reg || typeof reg.register !== 'function') { setNotice('插件注册表不可用。'); return; }
  const rr = reg.register(vr.manifest, pack);
  if (!rr.ok) { setNotice('注册失败：' + (rr.errors || []).join('；')); return; }
  if (!persistPlugins()) return;
  ['#pluginId', '#pluginName', '#pluginVersion', '#pluginEntry', '#pluginPackJson'].forEach((s) => { const el = $(s); if (el) el.value = ''; });
  setNotice('');
  renderPluginList();
  toast(`插件「${m.name}」已注册并持久化`);
}

/** 渲染 boundaryNote（插件边界说明） */
function renderPluginBoundary() {
  const el = $('#pluginBoundary');
  if (!el) return;
  const P = ENGINE.Plugins;
  el.textContent = (P && typeof P.boundaryNote === 'function')
    ? P.boundaryNote()
    : '插件化为文化规则扩展机制，第三方规则包需自行甄别，不宣称权威。';
}

/* ---------------------------------------------------------------- 开放 API */

/** 动态 import('./src/api.js') 取 API_INFO，仅作说明卡片，不调用方法 */
async function loadApiInfo() {
  const box = $('#apiInfoBox');
  if (!box) return;
  let info = null;
  try {
    const mod = await import(/* @vite-ignore */ './src/api.js');
    info = (mod && (mod.API_INFO || (mod.default && mod.default.API_INFO))) || null;
  } catch (e) {
    console.warn('开放 API 信息加载失败（优雅降级）', e);
  }
  if (!info) {
    box.innerHTML = '<div class="hl-placeholder">开放 API 信息暂不可用（模块未加载或缺失）；不影响其余功能。</div>';
    return;
  }
  const caps = Array.isArray(info.capabilities) ? info.capabilities : [];
  box.innerHTML =
    `<div class="api-info__head">` +
      `<span class="api-info__version">v${esc(info.version || '—')}</span>` +
      `<span class="hint" style="margin:0">${esc(info.name || '开放 API')}</span>` +
    `</div>` +
    (info.note ? `<p class="api-info__note">${esc(info.note)}</p>` : '') +
    `<details class="api-caps"><summary>能力清单（${caps.length} 项，展开查看）</summary>` +
      `<div class="api-caps__list">${caps.map((c) => `<span class="api-cap">${esc(c)}</span>`).join('')}</div>` +
    `</details>`;
}

/* ---------------------------------------------------------------- 决策仪表盘 */

/** 组装 Dashboard.buildDashboard 所需 deps（与主程序/报告同款引擎集合） */
function dashboardDeps() {
  return {
    ruleEngine: ENGINE.RuleEngine, yiji: ENGINE.Yiji, shichen: ENGINE.Shichen,
    fangwei: ENGINE.Fangwei, longshui: ENGINE.Longshui, zaoming: ENGINE.Zaoming,
    applicability: ENGINE.Applicability, duanyu: ENGINE.Duanyu,
  };
}

/** 从当前页面状态组装 Dashboard.buildDashboard 所需 ctx */
function dashboardCtx(info, ss, packResults, affairObj) {
  const opts = engineOptions();
  const longShan = ($('#longshuiLongShan') || {}).value || '';
  const shuiKou = ($('#longshuiShuikou') || {}).value || '';
  const reuse = ($('#fangweiZuoshan') || {}).value || '';
  let zuoshan = opts.zuoshan || '';
  if (!zuoshan) {
    const m = /^(.+?)山/.exec(reuse.trim());
    if (m) zuoshan = m[1];
    else if (/^[子丑寅卯辰巳午未申酉戌亥壬癸甲乙丙丁庚辛乾坤巽艮]$/.test(reuse.trim())) zuoshan = reuse.trim();
  }
  return {
    dayInfo: info,
    shenshaList: ss,
    affairName: affairObj ? affairObj.name : affairName(state.affairId),
    affairId: state.affairId || '',
    zuoshan,
    tables: {
      yiji: DATA.yiji, fangwei: DATA.fangweiTables,
      longshui: DATA.longshuiTables ? { ershisiShan: DATA.longshuiTables.ershisiShan } : null,
    },
    options: {
      category: affairObj ? affairObj.category : '',
      affairId: state.affairId || '',
      affairObj: affairObj || null,
      folkGujue: (DATA.jianshuGujue || []).find((x) => x.name === jsNameOf(info)) || null,
      longShan, shuiKou,
      birthChart: null,
      birthCharts: state.cache.birthCharts || [],
    },
    packResults: (packResults || []).map((p) => ({
      name: p.pack ? p.pack.name : (p.packName || ''),
      verdict: p.verdict, score: p.score, source: p.pack ? (p.pack.source || '') : (p.source || ''),
    })),
  };
}

/** 渲染决策仪表盘（result 为 Dashboard.buildDashboard 的返回） */
function renderDashboard(result) {
  const box = $('#dashboardContent');
  const badge = $('#dashboardBadge');
  if (!box) return;
  if (!result) {
    box.innerHTML = '<div class="empty-state">决策仪表盘暂不可用（引擎未加载或缺少日课信息）。</div>';
    if (badge) badge.textContent = '不可用';
    return;
  }
  const overall = String(result.overall || '中性');
  if (badge) badge.textContent = overall;
  const risks = Array.isArray(result.risks) ? result.risks : [];
  const opportunities = Array.isArray(result.opportunities) ? result.opportunities : [];
  const panels = Array.isArray(result.panels) ? result.panels : [];

  box.innerHTML =
    `<p class="dash-meta">${esc(result.date || '')}　｜　${esc(result.affairName || '未指定事项')}` +
      `${result.zuoshan ? '　｜　坐山 ' + esc(result.zuoshan) : ''}` +
      `${result.ganzhi ? '　｜　' + esc(result.ganzhi) : ''}</p>` +
    `<div class="dash-overall"><span class="dash-overall__label">综合参考</span>` +
      `<span class="dash-overall__verdict ${verdictKind(overall) === 'bad' ? 'tag--bad' : ''}">${esc(overall)}</span>` +
      `<span class="tag ${verdictKind(overall) === 'bad' ? 'tag--bad' : 'tag--good'}">并列呈现 · 不裁决</span></div>` +
    (result.summary ? `<p class="dash-summary">${esc(result.summary)}</p>` : '') +
    `<div class="dash-signals">` +
      (risks.length ? risks.map((r) => `<span class="tag tag--bad">风险 · ${esc(r)}</span>`).join('') : '<span class="hint" style="margin:0">无风险信号</span>') +
      (opportunities.length ? opportunities.map((o) => `<span class="tag tag--good">机会 · ${esc(o)}</span>`).join('') : '<span class="hint" style="margin:0">无机会信号</span>') +
    `</div>` +
    (result.duanyu ? `<div class="dash-duanyu"><span class="dash-duanyu__label">断语 · ${esc(result.affairName || '')}</span>${esc(result.duanyu)}</div>` : '') +
    canonicalNoteBox(result.duanyu) +
    (panels.length ? panels.map((p) => {
      const vk = verdictKind(p.verdict);
      const cls = vk === 'bad' ? 'dash-panel--bad' : vk === 'good' ? 'dash-panel--good' : 'dash-panel--neutral';
      const items = Array.isArray(p.items) ? p.items : [];
      return `<details class="dash-panel ${cls}">` +
        `<summary class="dash-panel__head"><strong>${esc(p.title || '未命名层')}</strong>` +
          `<span class="tag ${vk === 'bad' ? 'tag--bad' : vk === 'good' ? 'tag--good' : ''}">${esc(p.verdict || '中性')}</span>` +
          (p.score != null ? `<span class="dash-panel__score">${esc(p.score)} 分</span>` : '') +
        `</summary>` +
        (p.summary ? `<p class="dash-panel__summary">${esc(p.summary)}</p>` : '') +
        (items.length
          ? `<details class="dash-panel__items"><summary>${items.length} 条依据（展开查看）</summary>` +
            items.map((it) => `<div class="dash-item">` +
              `<span class="tag ${verdictKind(it.verdict) === 'bad' ? 'tag--bad' : verdictKind(it.verdict) === 'good' ? 'tag--good' : ''}">${esc(it.verdict || '')}</span> ` +
              `<strong>${esc(it.rule || '要点')}</strong>` +
              (it.note ? `：${esc(it.note)}` : '') +
              (it.source ? `<span class="dash-item__src">出处：${esc(it.source)}</span>` : '') +
            `</div>`).join('') + `</details>`
          : '') +
        (p.source ? `<span class="dash-item__src">层依据：${esc(p.source)}</span>` : '') +
      `</details>`;
    }).join('') : '<div class="empty-state">当前日期/事项未生成可展示的分层结论。</div>') +
    (result.note ? `<p class="dash-note">${esc(result.note)}</p>` : '');
}

/** 在日详情渲染仪表盘：依赖与 ctx 同主程序；失败优雅降级 */
function renderDashboardForDay(info, ss, packResults, affairObj) {
  const badge = $('#dashboardBadge');
  const box = $('#dashboardContent');
  if (!box) return;
  const D = ENGINE.Dashboard;
  if (!D || typeof D.buildDashboard !== 'function' || !info) {
    box.innerHTML = '<div class="empty-state">决策仪表盘引擎未加载或缺少日课信息，暂不可用；其余功能不受影响。</div>';
    if (badge) badge.textContent = '不可用';
    return;
  }
  try {
    const result = D.buildDashboard(dashboardDeps(), dashboardCtx(info, ss, packResults, affairObj));
    renderDashboard(result);
  } catch (e) {
    console.warn('决策仪表盘渲染失败', e);
    box.innerHTML = '<div class="hl-placeholder">决策仪表盘计算失败：' + esc(e.message || String(e)) + '</div>';
    if (badge) badge.textContent = '异常';
  }
}

/* =============================================================================
 * 第十批：日课白话详解 / 出具择日文书
 * 引擎缺失或异常一律降级占位，不影响其余功能。
 * ========================================================================== */

/** 组装白话详解 / 文书共用的 ctx（取自日详情已有计算结果） */
function buildDayNarrativeCtx() {
  const rep = state.cache.lastReportCtx;
  if (!rep || !rep.info) return null;
  const info = rep.info;
  const ss = Array.isArray(rep.shensha) ? rep.shensha : [];
  const packs = Array.isArray(rep.packs) ? rep.packs : [];
  const { grade, score } = overallGrade(packs.map((p) => ({ verdict: p.verdict, score: p.score })));
  let shichen = null;
  if (ENGINE.Shichen && typeof ENGINE.Shichen.dayShichen === 'function') {
    try { shichen = ENGINE.Shichen.dayShichen(info); } catch (e) { console.warn('白话/文书取时辰失败', e); }
  }
  return {
    // 通用身份
    date: rep.date || state.selectedDate,
    dayInfo: info,
    shenshaList: ss,
    affairName: rep.affairName || affairName(state.affairId),
    category: rep.category || '',
    verdict: grade,
    grade,
    score,
    // 规则包逐项（Explanation / Document 通用形状）
    packResults: packs.map((p) => ({
      packId: p.packId || '',
      packName: p.packName || p.name || '',
      name: p.packName || p.name || '',
      verdict: p.verdict || '中性',
      score: p.score,
      source: p.source || '',
      evidence: Array.isArray(p.evidence) ? p.evidence : [],
    })),
    // 各数据表（Document 会递归找 document-templates；Explanation 从 shichen 取时辰）
    tables: {
      document: DATA.documentTables || null,
      yiji: DATA.yiji,
      shenshaDefs: DATA.shenshaDefs,
      jianshuGujue: DATA.jianshuGujue,
      fangwei: DATA.fangweiTables,
      yuejiang: DATA.yuejiangTables,
      qizheng: DATA.qizhengTables,
      fenjin: DATA.fenjinTables,
      taiyang: DATA.taiyangTables,
      kege: DATA.kegeTables,
      qimen: DATA.qimenTables,
      xuankong: DATA.xuankongTables,
      duanyu: DATA.duanyuTables,
      huangli: DATA.huangliTables,
      longshui: DATA.longshuiTables,
      liuren: DATA.liurenTables,
      taiyi: DATA.taiyiTables,
      affairs: DATA.affairs,
      packs: DATA.packs,
      shichen: Array.isArray(shichen) ? shichen : [],
    },
    // 典籍依据链：从报告上下文现取，供文书「典籍依据」节逐条带出处
    evidenceChain: (() => {
      try {
        const R = ENGINE.Report;
        if (!R || typeof R.buildReport !== 'function') return [];
        const report = R.buildReport(rep);
        return Array.isArray(report.evidenceChain) ? report.evidenceChain : [];
      } catch (e) { return []; }
    })(),
    options: {
      ...engineOptions(),
      shichen: shichen && shichen.length
        ? shichen.filter((s) => /吉|宜/.test(String(s.verdict || ''))).slice(0, 3).map((s) => s.name).join('、')
        : '',
    },
    affairId: state.affairId || '',
    zuoshan: state.profile.zuoshan || '',
    // Document 用：显式四柱 / 农历 / 节气 / 用法建议（归一化优先取这些）
    ganzhi: {
      year: pillarName(info.ganzhi && info.ganzhi.year),
      month: pillarName(info.ganzhi && info.ganzhi.month),
      day: pillarName(info.ganzhi && info.ganzhi.day),
      hour: (info.ganzhi && pillarName(info.ganzhi.hour)) || '未指定时辰',
    },
    lunar: lunarText(info),
    jieqi: info.jieqi || '',
    advice: {
      timing: shichen && shichen.length
        ? `时辰以日为纲、时为目：${shichen.filter((s) => /吉|宜/.test(String(s.verdict || ''))).slice(0, 3).map((s) => s.name).join('、') || '本日无特别突出的吉时'}，可取吉时辅助。`
        : '时辰数据未加载，用时依法审慎。',
      direction: state.profile.zuoshan ? `坐山：${state.profile.zuoshan}；方位煞以本日通书口径为准。` : '未指定坐山，方位取本日通书口径。',
      caution: '本文书为民俗文化层格式化呈现，原文待考，不构成现实决策依据。',
    },
    dialectical: rep.dialectical || null,
    profile: { name: state.profile.name, zuoshan: state.profile.zuoshan, ming: state.profile.ming },
  };
}

/** 跨术数术语一键解释：按门类折叠的术语表（奇门/六壬/太乙/八字/紫微/六爻/梅花/起名） */
function buildCrossSchoolGlossary() {
  const X = ENGINE.TermExplainer;
  if (!X || typeof X.listBySchool !== 'function') return '';
  try {
    const list = X.listBySchool();
    const schools = Object.keys(list);
    if (!schools.length) return '';
    const body = schools.map((s) =>
      `<div class="term-school"><h4>${esc(s)}</h4><ul>` +
      list[s].map((v) =>
        `<li class="term-item" data-term="${esc(v.name)}"><strong>${esc(v.name)}</strong><span class="term-plain">${esc(v.plain)}</span>` +
        `<span class="term-effect">${esc(v.effect)}</span><small class="term-source">出处：${esc(v.source)}</small></li>`).join('') +
      `</ul></div>`).join('');
    return `<details class="explain-glossary cross-term-glossary"><summary>跨术数术语一键解释（${schools.length} 门类 · ${schools.reduce((n,s)=>n+list[s].length,0)} 条）</summary>` +
      `<div class="cross-term-body">${body}</div></details>`;
  } catch (e) { return ''; }
}

/** 单个术语的解释 HTML（供任意页面点术语时复用） */
function explainTermHtml(name) {
  const X = ENGINE.TermExplainer;
  if (!X || typeof X.explainTerm !== 'function') return '';
  try {
    const r = X.explainTerm(name);
    return r.known
      ? `<span class="term-inline"><b>${esc(r.name)}</b>：${esc(r.plain)}（${esc(r.effect)}）<small>${esc(r.source)}</small></span>`
      : `<span class="term-inline term-inline--miss">${esc(r.note)}</span>`;
  } catch (e) { return ''; }
}

/**
 * 术语小词典补充：方位白话对照表 / 时辰时间表（可折叠）。
 * 由 PlainTerms.directionTable()/hourTable() 提供；引擎缺失时整节隐藏，不影响基础词典。
 */
function buildPlainTermsGlossary() {
  const tables = plainTables();
  if (!tables) return '';
  const rows = (list, cls) => (Array.isArray(list) ? list : []).map((r) =>
    `<tr class="pt-table__row"><td class="pt-table__term">${esc(r.term)}</td>` +
    `<td class="pt-table__modern">${esc(r.modern)}</td>` +
    `<td class="pt-table__detail">${esc(r.detail || '')}</td></tr>`).join('');
  const table = (list, extraClass) =>
    `<table class="pt-table ${extraClass || ''}"><thead>` +
    `<tr><th>术语</th><th>白话</th><th>说明</th></tr></thead>` +
    `<tbody>${rows(list)}</tbody></table>`;
  const group = (caption, list, extraClass) =>
    `<p class="pt-table__caption">${esc(caption)}</p>${table(list, extraClass)}`;
  const bagua = group('八卦方位', tables.dir.bagua, 'pt-table--direction');
  const shan = group('二十四山', tables.dir.shan, 'pt-table--direction');
  const shasan = group('三煞 / 三合方', tables.dir.shasan, 'pt-table--direction');
  const hour = group('十二时辰', tables.hour, 'pt-table--hour');
  return `<details class="explain-glossary pt-glossary"><summary>方位白话对照表 · 时辰时间表</summary>` +
    `<div class="pt-glossary__body">` +
      `<details class="pt-sub"><summary>方位白话对照表</summary><div class="pt-sub__body">${bagua}${shan}${shasan}</div></details>` +
      `<details class="pt-sub"><summary>时辰时间表</summary><div class="pt-sub__body">${hour}</div></details>` +
      `<p class="pt-glossary__note">方位按罗盘二十四山，时辰按北京时间，实际方向请结合现场。</p>` +
    `</div></details>`;
}

/** Explanation.explain → 渲染白话详解卡片；引擎缺失降级 */
function renderExplanation() {
  const badge = $('#explainBadge');
  const box = $('#explainContent');
  if (!box) return;
  const E = ENGINE.Explanation;
  const ctx = buildDayNarrativeCtx();
  if (!E || typeof E.explain !== 'function' || !ctx) {
    box.innerHTML = '<div class="empty-state">白话详解引擎未加载或当日日课信息暂不可用；其余功能不受影响。</div>';
    if (badge) badge.textContent = '不可用';
    return;
  }
  try {
    const result = E.explain(ctx);
    if (!result || !Array.isArray(result.sections)) throw new Error('引擎返回内容为空');
    const overall = result.overall || {};
    const overallKind = verdictKind(overall.verdict);
    const sectionsHtml = result.sections.map((s) => {
      const kind = verdictKind(s.verdict);
      const items = Array.isArray(s.items) ? s.items : [];
      const itemsHtml = items.map((it) => {
        const ik = verdictKind(it.verdict);
        const badgeHtml = it.verdict
          ? `<span class="tag ${ik === 'good' ? 'tag--good' : ik === 'bad' ? 'tag--bad' : ''}">${esc(it.verdict)}</span>`
          : '';
        return `<div class="explain-item">` +
          `<div class="explain-item__head"><span class="explain-item__term">${esc(it.term || '要点')}</span>${badgeHtml}</div>` +
          (it.plain ? `<p class="explain-item__plain">白话：${esc(plainText(it.plain))}</p>` : '') +
          (it.why ? `<p class="explain-item__why"><strong>为什么这样判断：</strong>${esc(plainText(it.why))}</p>` : '') +
          (it.source ? `<div class="explain-item__source">出处：${esc(it.source)}</div>` : '') +
          `</div>`;
      }).join('');
      return `<section class="explain-section ${kind === 'good' ? 'explain-section--good' : kind === 'bad' ? 'explain-section--bad' : ''}">` +
        `<div class="explain-section__head"><span class="explain-section__title"><span class="explain-section__icon">${esc(s.icon || '·')}</span>${esc(s.title || '未命名节')}</span>` +
        (s.verdict ? `<span class="tag ${kind === 'good' ? 'tag--good' : kind === 'bad' ? 'tag--bad' : ''}">${esc(s.verdict)}</span>` : '') +
        `</div>` +
        (s.summary ? `<p class="explain-section__summary">${esc(s.summary)}</p>` : '') +
        (itemsHtml ? `<div class="explain-items">${itemsHtml}</div>` : '') +
        `</section>`;
    }).join('');
    const glossary = Array.isArray(result.glossary) ? result.glossary : [];
    const baseGlossaryHtml = glossary.length
      ? `<details class="explain-glossary"><summary>术语小词典（${glossary.length} 条）</summary>` +
        `<ul class="explain-glossary__list">${glossary.map((g) =>
          `<li><strong>${esc(plainText(g.term))}</strong>：${esc(plainText(g.meaning))}</li>`).join('')}</ul></details>`
      : '';
    const glossaryHtml = baseGlossaryHtml + buildCrossSchoolGlossary() + buildPlainTermsGlossary();
    // 典籍校订：白话详解全文扫描被辨伪/民俗项，命中则在下方显示醒目提示小框
    const explainText = [
      result.overall && result.overall.text,
      result.note,
      ...result.sections.map((s) => [s.summary, ...(Array.isArray(s.items) ? s.items.map((it) => [it.plain, it.why, it.term]) : [])]),
    ].flat(Infinity).filter(Boolean).join(' ');
    box.innerHTML =
      (result.note ? `<p class="explain-intro">${esc(result.note)}</p>` : '') +
      (sectionsHtml || '<div class="empty-state">当前日课未生成可解读的分节内容。</div>') +
      canonicalNoteBox(explainText) +
      `<div class="explain-overall ${overallKind === 'bad' ? 'explain-overall--bad' : overallKind === 'good' ? 'explain-overall--good' : ''}">` +
        `<p class="explain-overall__title">整体白话结论${overall.verdict ? ` · ${esc(overall.verdict)}` : ''}</p>` +
        `<p class="explain-overall__text">${esc(overall.text || '暂无整体结论。')}</p></div>` +
      glossaryHtml +
      (result.note ? `<p class="explain-note">${esc(result.note)}</p>` : '');
    if (badge) badge.textContent = overall.verdict ? String(overall.verdict) : '已生成';
  } catch (e) {
    console.warn('白话详解生成失败', e);
    box.innerHTML = '<div class="hl-placeholder">白话详解生成失败：' + esc(e.message || String(e)) + '</div>';
    if (badge) badge.textContent = '异常';
  }
}

/* ------------------------------------------------------------------ 事态推演（白话·应期·走向；民俗文化层，非确定性预测） */

/** 定性 → 中性色标类名：吉/凶仅作倾向标记，不承诺结果 */
function sfKind(v) {
  const s = String(v || '');
  if (s === '吉' || /大吉|^吉$/.test(s)) return 'good';
  if (s === '凶' || /凶|忌/.test(s)) return 'bad';
  return 'neutral';
}

/** 新字段 watch/actions 容错收敛：仅取前 3 条、去空去重；缺字段不崩 */
function sfList(v) {
  const out = [];
  if (!Array.isArray(v)) return out;
  for (const x of v) {
    const s = String(x == null ? '' : x).trim();
    if (s && out.indexOf(s) === -1) out.push(s);
    if (out.length >= 3) break;
  }
  return out;
}

/** 置信描述「高：理由」→ {level, reason, text}；旧结构只有等级或缺失也能兜住 */
function sfParseConf(v) {
  const text = String(v == null ? '' : v).trim();
  const m = text.match(/^(高|中|低)\s*[：:]\s*([\s\S]+)$/);
  if (m) return { level: m[1], reason: m[2].trim(), text };
  if (text === '高' || text === '中' || text === '低') return { level: text, reason: '', text };
  return { level: '', reason: text, text };
}

/** 起/承/转/合/总 → ASCII 类名徽标（缺字段或未知值返回空串） */
const SF_LAYER_CLASS = { 起: 'qi', 承: 'cheng', 转: 'zhuan', 合: 'he', 总: 'zong' };
function sfLayerBadge(v) {
  const s = String(v == null ? '' : v).trim();
  const cls = SF_LAYER_CLASS[s];
  return cls ? `<span class="sf-layer sf-layer--${cls}">${esc(s)}</span>` : '';
}

/** 建议优先级：排序权重 + 徽标类名（旧结构无 priority 时排末尾、不显示徽标） */
const SF_PRI_ORDER = { 优先: 0, 次选: 1, 备选: 2 };
const SF_PRI_CLASS = { 优先: 'p1', 次选: 'p2', 备选: 'p3' };

/** 风险审计结果（供事态推演作证据，失败返回 null） */
function sfRiskAudit(info, ss, affairObj) {
  const R = ENGINE.RiskAudit;
  if (!R || typeof R.auditContext !== 'function') return null;
  try {
    const dj = state.cache.lastReportCtx && state.cache.lastReportCtx.dialectical;
    const big = dj && dj.descriptor && dj.descriptor.bigSha || [];
    const de = dj && dj.descriptor && dj.descriptor.deFound || [];
    return R.auditContext({
      dayInfo: info, shenshaList: ss, affairName: affairObj ? affairObj.name : affairName(state.affairId),
      category: affairObj ? affairObj.category : '',
      zuoshan: state.profile.zuoshan, bigSha: big, bigShaUnresolved: big.length > 0,
      deShen: de, jianshu: info.jianshu && (info.jianshu.name || info.jianshu),
      hasBirthChart: !!(state.cache.birthChart || (state.cache.birthCharts || []).length),
      categoryIsZaozang: ['营造', '丧葬'].includes(affairObj ? affairObj.category : '')
    });
  } catch (e) { console.warn('事态推演取风险审计失败', e); return null; }
}

/** 大师定课结论（供事态推演作证据，失败返回 null） */
function sfMasterResult(info, ss, affairObj, packResults) {
  const M = ENGINE.Master;
  if (!M || typeof M.masterEvaluate !== 'function') return null;
  try {
    const zuoshan = (state.profile.zuoshan || '').trim();
    const mingZhi = (state.profile.ming || '').trim().slice(-1);
    return M.masterEvaluate(
      {
        ruleEngine: ENGINE.RuleEngine, fangwei: ENGINE.Fangwei, fenjin: ENGINE.Fenjin,
        zaozang: ENGINE.Zaozang, bulong: ENGINE.Bulong, taiyang: ENGINE.Taiyang, kege: ENGINE.Kege, hunyin: ENGINE.Hunyin, shichen: ENGINE.Shichen, applicability: ENGINE.Applicability, duanyu: ENGINE.Duanyu, zaoming: ENGINE.Zaoming
      },
      {
        tables: { fangwei: DATA.fangweiTables, fenjin: DATA.fenjinTables, taiyang: DATA.taiyangTables, kege: DATA.kegeTables },
        dayInfo: info, shenshaList: ss, zuoshan,
        affairName: affairObj ? affairObj.name : affairName(state.affairId),
        packResults: packResults.map((p) => ({ verdict: p.verdict, score: p.score })),
        options: {
          category: affairObj ? affairObj.category : '', affairId: state.affairId || '',
          mingZhi: /[子丑寅卯辰巳午未申酉戌亥]/.test(mingZhi) ? mingZhi : null,
          birthChart: state.cache.birthChart || null, birthCharts: state.cache.birthCharts || [], yun: 9,
          shiIndex: state.ui.masterShiIndex != null ? state.ui.masterShiIndex : null,
          folkGujue: (DATA.jianshuGujue || []).find((x) => x.name === jsNameOf(info))
        }
      }
    );
  } catch (e) { console.warn('事态推演取大师定课失败', e); return null; }
}

/**
 * 事态推演卡：用 renderDay 现有变量构造 ctx 调 forecast，按五区渲染。
 * 引擎缺失 / 未选事项 / 计算异常均降级为占位，不影响日详情其余部分。
 */
function renderScenarioForecast(info, ss, packResults, grade, affairObj) {
  const box = $('#scenarioForecastContent');
  const badge = $('#sfBadge');
  if (!box) return;
  const F = ENGINE.ScenarioForecast;
  const fallback = (msg) => {
    box.innerHTML = `<div class="empty-state">${esc(msg)}</div>`;
    if (badge) badge.textContent = '不可用';
  };
  if (!F || typeof F.forecast !== 'function') return fallback('事态推演引擎未加载；其余功能不受影响。');
  if (!info || !state.affairId) return fallback('请先进入某日详情并选择事项，再生成事态推演。');

  const ctx = {
    dayInfo: info,
    shenshaList: ss,
    affairName: affairObj ? affairObj.name : affairName(state.affairId),
    affairId: state.affairId,
    category: affairObj ? affairObj.category : '',
    grade,
    packResults: packResults.map((p) => ({ verdict: p.verdict, score: p.score, packName: p.pack.name })),
    masterResult: sfMasterResult(info, ss, affairObj, packResults),
    auditResult: sfRiskAudit(info, ss, affairObj),
    yingqiWindows: null,
    deps: {
      duanyuTables: DATA.duanyuTables || null,
      explanation: ENGINE.Explanation, yingqi: ENGINE.Yingqi,
      yingqiPrecision: ENGINE.YingqiPrecision, riskAudit: ENGINE.RiskAudit,
      duanyu: ENGINE.Duanyu, master: ENGINE.Master
    }
  };
  const chart = (state.cache.birthCharts || [])[0] || state.cache.birthChart || null;
  if (chart) ctx.birthChart = chart;

  let r;
  try { r = F.forecast(ctx); } catch (e) { console.warn('事态推演生成失败', e); return fallback('事态推演生成失败：' + (e.message || String(e))); }
  if (!r || typeof r !== 'object') return fallback('事态推演引擎未返回有效内容。');

  const plain = r.plain && typeof r.plain === 'object' ? r.plain : {};
  const vKind = sfKind(r.verdict);
  const badgeKind = vKind === 'good' ? 'tag--good' : vKind === 'bad' ? 'tag--bad' : '';
  const confKind = r.confidence === '高' ? 'sf-conf--high' : r.confidence === '低' ? 'sf-conf--low' : '';

  // ① 白话详解：term → plain → why；新增 layer 徽标（起/承/转/合/总）与 depth 分层说明
  const details = Array.isArray(plain.details) ? plain.details : [];
  const detailsHtml = details.length
    ? details.map((d) => {
        const o = d && typeof d === 'object' ? d : {};
        return `<details class="sf-detail">` +
          `<summary class="sf-detail__head">` +
          `<span class="sf-detail__term">${sfLayerBadge(o.layer)}<span>${esc(o.term || '要点')}</span></span>` +
          `<span class="sf-detail__arrow" aria-hidden="true">▾</span></summary>` +
          (o.depth ? `<p class="sf-detail__depth"><strong>分层说明：</strong>${esc(plainText(o.depth))}</p>` : '') +
          `<p class="sf-detail__plain">白话：${esc(plainText(o.plain || ''))}</p>` +
          (o.why ? `<p class="sf-detail__why">为什么这样判：${esc(plainText(o.why))}</p>` : '') +
          `</details>`;
      }).join('')
    : '<div class="empty-state">本日暂无可展开的白话条目。</div>';

  // ② 分阶段应期：优先用 timing.phases 结构化表（stage/window/trigger/evidence/watch）；
  //    旧结构的 immediate~far 字符串放末尾「简版」折叠，向后兼容。
  const timing = r.timing && typeof r.timing === 'object' ? r.timing : {};
  const phaseRows = Array.isArray(timing.phases) ? timing.phases : [];
  let phasesHtml;
  if (phaseRows.length) {
    phasesHtml = phaseRows.map((p) => {
      const o = p && typeof p === 'object' ? p : {};
      const watch = sfList(o.watch);
      return `<article class="sf-phase-row">` +
        `<header class="sf-phase-row__head">` +
          `<strong class="sf-phase-row__stage">${esc(o.stage || '阶段')}</strong>` +
          (o.window ? `<span class="sf-phase-row__window">${esc(o.window)}</span>` : '') +
        `</header>` +
        (o.trigger ? `<p class="sf-phase-row__field"><span class="sf-phase-row__k">何时验证什么</span><span class="sf-phase-row__v">${esc(o.trigger)}</span></p>` : '') +
        (o.evidence ? `<p class="sf-phase-row__field"><span class="sf-phase-row__k">依据</span><span class="sf-phase-row__v">${esc(o.evidence)}</span></p>` : '') +
        (watch.length ? `<div class="sf-phase-row__field"><span class="sf-phase-row__k">留意点</span><ul class="sf-list sf-list--watch">${watch.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : '') +
        (o.note ? `<p class="sf-phase-row__note">注：${esc(o.note)}</p>` : '') +
      `</article>`;
    }).join('');
  } else {
    const phases = [['immediate', '近期'], ['near', '数日内'], ['mid', '月内'], ['far', '季内']];
    phasesHtml = phases.map(([key, label]) =>
      `<div class="sf-phase"><span class="sf-phase__label">${label}</span><span class="sf-phase__text">${esc(timing[key] || '暂无提示')}</span></div>`
    ).join('');
  }
  const legacyPhases = [['immediate', '即时'], ['near', '数日内'], ['mid', '月内'], ['far', '季内']]
    .filter(([key]) => timing[key])
    .map(([key, label]) =>
      `<div class="sf-phase"><span class="sf-phase__label">${label}</span><span class="sf-phase__text">${esc(timing[key])}</span></div>`
    ).join('');
  const legacyHtml = legacyPhases
    ? `<details class="sf-legacy"><summary>四阶段应期（起承转合 · 传统分阶段表述）</summary><div class="sf-phases sf-phases--legacy">${legacyPhases}</div></details>`
    : '';
  const windows = Array.isArray(timing.windows) ? timing.windows : [];
  const windowsHtml = windows.length
    ? windows.map((w) => {
        const o = w && typeof w === 'object' ? w : {};
        const kind = /避/.test(String(o.type || '')) ? 'sf-win--avoid' : 'sf-win--good';
        return `<div class="sf-win ${kind}">` +
          `<div class="sf-win__head"><span class="tag">${esc(o.type || '时辰窗口')}</span>` +
          `<strong class="sf-win__time">${esc(o.from || '')}${o.from && o.to ? '–' : ''}${esc(o.to || '')}</strong>` +
          (o.zhi ? `<span class="sf-win__zhi">${esc(o.zhi)}时</span>` : '') +
          (o.confidence ? `<span class="tag tag--conf">${esc(o.confidence)}</span>` : '') + `</div>` +
          (o.reason ? `<div class="sf-win__reason">${esc(o.reason)}</div>` : '') +
          `</div>`;
      }).join('')
    : '<div class="empty-state">本日未列出时辰级窗口。</div>';

  // ③ 事态走向·起承转合：时间线样式
  const traj = r.trajectory && typeof r.trajectory === 'object' ? r.trajectory : {};
  const steps = [['start', '起'], ['develop', '承'], ['turn', '转'], ['result', '合']];
  const trajHtml = steps.map(([key, label]) => {
    const st = traj[key] && typeof traj[key] === 'object' ? traj[key] : {};
    const signal = String(st.signal || '').trim();
    const basis = String(st.basis || '').trim();
    const watch = sfList(st.watch);
    const actions = sfList(st.actions);
    const conf = sfParseConf(st.confidence);
    const detail = [
      basis ? `<p class="sf-step__field"><span class="sf-step__k">具体依据</span><span>${esc(basis)}</span></p>` : '',
      watch.length ? `<div class="sf-step__field"><span class="sf-step__k">关注点</span><ul class="sf-list sf-list--watch">${watch.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : '',
      actions.length ? `<div class="sf-step__field"><span class="sf-step__k">可参行动</span><ul class="sf-list sf-list--actions">${actions.map((a) => `<li>${esc(a)}</li>`).join('')}</ul></div>` : ''
    ].filter(Boolean).join('');
    const supplement = [
      st.text ? `<p class="sf-step__text">${esc(st.text)}</p>` : '',
      st.note ? `<p class="sf-step__note">${esc(st.note)}</p>` : ''
    ].filter(Boolean).join('');
    return `<li class="sf-step sf-step--${key}">` +
      `<span class="sf-step__dot" aria-hidden="true">${label}</span>` +
      `<div class="sf-step__body">` +
        (signal || conf.text
          ? `<div class="sf-step__topline">` +
            (signal ? `<strong class="sf-step__signal">${esc(signal)}</strong>` : '') +
            (conf.text ? `<span class="sf-step__conf sf-step__conf--${conf.level || 'na'}" title="${esc(conf.reason || '')}">置信：${esc(conf.level || '参考')}</span>` : '') +
          `</div>`
          : '') +
        (conf.reason ? `<p class="sf-step__confwhy">置信说明：${esc(conf.reason)}</p>` : '') +
        (detail || supplement
          ? `<details class="sf-step__more"><summary>依据 · 关注 · 行动 · 原文</summary>` +
            (detail ? `<div class="sf-step__detail">${detail}</div>` : '') +
            (supplement ? `<div class="sf-step__supplement">${supplement}</div>` : '') +
            `</details>`
          : (!signal && !conf.text ? `<p class="sf-step__text">暂无提示</p>` : '')) +
      `</div>` +
      `</li>`;
  }).join('');

  // ④ 可参建议：按 priority（优先 → 次选 → 备选）排序，打优先级与阶段徽标
  const advice = (Array.isArray(r.advice) ? r.advice : [])
    .map((a, i) => ({ o: a && typeof a === 'object' ? a : { text: a }, i }))
    .sort((x, y) => {
      const px = SF_PRI_ORDER[x.o.priority];
      const py = SF_PRI_ORDER[y.o.priority];
      return (px == null ? 99 : px) - (py == null ? 99 : py) || x.i - y.i;
    })
    .map((x) => x.o);
  const adviceHtml = advice.length
    ? `<ol class="sf-advice">` + advice.map((a) => {
        const o = a && typeof a === 'object' ? a : { text: a };
        const pri = String(o.priority || '');
        const priCls = SF_PRI_CLASS[pri];
        return `<li>` +
          `<div class="sf-advice__head">` +
            (priCls ? `<span class="sf-pri sf-pri--${priCls}">${esc(pri)}</span>` : '') +
            sfLayerBadge(o.stage) +
            `<span class="sf-advice__text">${esc(o.text || '')}</span>` +
          `</div>` +
          (o.note ? `<span class="sf-advice__note">${esc(o.note)}</span>` : '') + `</li>`;
      }).join('') + `</ol>`
    : '<div class="empty-state">本日暂无可参建议。</div>';

  // ⑤ 一句话总结：explainVerdict 的 7 段白话按段落分行，小标题保留，边界段醒目
  let summary = '';
  try { if (typeof F.explainVerdict === 'function') summary = F.explainVerdict(r) || ''; } catch (e) { console.warn('事态推演白话总结失败', e); }
  const boundary = String(r.boundary || (typeof F.boundaryNote === 'function' ? F.boundaryNote() : '') || '');
  const summaryText = String(summary || plain.summary || '');
  const summaryHtml = summaryText.split('\n').map((line) => {
    const t = line.trim();
    if (!t) return '';
    const m = t.match(/^【([^】]+)】([\s\S]*)$/);
    if (m) {
      const isBoundary = m[1] === '边界';
      return `<p class="sf-verdict${isBoundary ? ' sf-verdict--boundary' : ''}">` +
        `<span class="sf-verdict__tag${isBoundary ? ' sf-verdict__tag--boundary' : ''}">【${esc(m[1])}】</span>` +
        `<span>${esc(m[2].trim())}</span></p>`;
    }
    return `<p class="sf-verdict">${esc(t)}</p>`;
  }).filter(Boolean).join('');

  box.innerHTML =
    `<div class="sf-overview">` +
      `<div class="sf-overview__head">` +
        `<strong class="tag ${badgeKind}">综合定性 · ${esc(r.verdict || '中性')}</strong>` +
        `<span class="sf-conf ${confKind}">置信度：${esc(r.confidence || '低')}</span>` +
      `</div>` +
      (plain.summary ? `<p class="sf-overview__summary">${esc(plainText(plain.summary))}</p>` : '') +
    `</div>` +
    `<section class="sf-section"><h3 class="sf-section__title">白话详解 <small>按起承转合分层 · 术语 → 白话 → 判断理由（点击展开）</small></h3>${detailsHtml}</section>` +
    `<section class="sf-section"><h3 class="sf-section__title">分阶段应期 <small>何时验证什么 · 民俗文化层分阶段口径，非确定性</small></h3>` +
      `<div class="sf-phase-list">${phasesHtml}</div>` +
      legacyHtml +
      `<h4 class="sf-section__subtitle">时辰级窗口</h4><div class="sf-wins">${windowsHtml}</div></section>` +
    `<section class="sf-section"><h3 class="sf-section__title">事态走向 · 起承转合 <small>示象 · 依据 · 关注 · 行动依次展开，文化层通说非定论</small></h3>` +
      `<ol class="sf-timeline">${trajHtml}</ol></section>` +
    `<section class="sf-section"><h3 class="sf-section__title">可参建议 <small>按优先级排序 · 优先 / 次选 / 备选</small></h3>${adviceHtml}</section>` +
    (summaryHtml
      ? `<section class="sf-section"><h3 class="sf-section__title">白话总评 <small>按段落读，边界段请特别留意</small></h3>` +
        `<div class="sf-verdicts"><h4 class="sf-oneline__title">一句话总结</h4>${summaryHtml}</div></section>`
      : '') +
    (boundary ? `<p class="sf-boundary"><strong>边界声明：</strong>${esc(boundary)}。非确定性预测，不构成现实决策依据。</p>` : '');
  if (badge) badge.textContent = r.verdict ? String(r.verdict) : '已生成';
}

/* ------------------------------------------------------------------ 大六壬 · 本课事态推演 */

/**
 * 大六壬专属事态推演：本课三传六亲 + 课式名 → scenario-forecast 文化层取象。
 * 与日详情事态推演共用 sfKind / sfList / sfParseConf / sfLayerBadge 与 .sf-* 样式；
 * 引擎缺失 / 构造失败一律走占位，不影响四课三传与精断结果。
 */

/** 六亲文化层吉凶取象：父母/兄弟/子孙/妻财偏吉、官鬼偏凶——仅作取象，非定论 */
function liurenShenVerdict(name) {
  const s = String(name || '');
  if (/官鬼|鬼|官/.test(s)) return '凶';
  if (/父母|兄弟|子孙|妻财|财/.test(s)) return '吉';
  if (/吉|合|贵|德|喜/.test(s)) return '吉';
  if (/凶|煞|刑|冲|害|墓|破/.test(s)) return '凶';
  return '中性';
}

/** 从 pan 三传六亲 + 课式名构造 shenshaList（元素带 name/verdict，兼容 shenName/shenVerdict） */
function liurenShenshaList(pan, verdict) {
  const out = [];
  const push = (name, note) => {
    const n = String(name || '').trim();
    if (!n) return;
    out.push({
      name: n,
      verdict: liurenShenVerdict(n),
      gloss: `大六壬${note}取象：${n}，属文化层六亲/课式类比，非独立神煞推算。`,
      desc: `${note}「${n}」按六亲吉凶倾向取象（父母/兄弟/子孙/妻财偏吉、官鬼偏凶），课式综合定性为「${verdict || '—'}」；仅为文化层参考，不作实战依据。`
    });
  };
  try {
    const qin = (pan && pan.sanChuan && pan.sanChuan.qin) || {};
    ['初', '中', '末'].forEach((key) => push(qin[key], `三传${key}传`));
    const ke = pan && pan.keShi && pan.keShi.name;
    if (ke) push(ke, '本课课式');
  } catch (e) { console.warn('大六壬事态推演六亲取象失败', e); }
  return out;
}

/**
 * 与 renderScenarioForecast 同口径渲染 forecast 结果（完整展示：
 * 定性徽标 / 起承转合 signal·basis·watch·actions / phases 应期 / plain.details 按 layer /
 * advice 按 priority / 7 段白话 / boundary 全文醒目）。
 */
function renderLiurenScenarioCard(container, r) {
  const box = container;
  if (!box) return;
  const F = ENGINE.ScenarioForecast;
  const plain = r.plain && typeof r.plain === 'object' ? r.plain : {};
  const vKind = sfKind(r.verdict);
  const badgeKind = vKind === 'good' ? 'tag--good' : vKind === 'bad' ? 'tag--bad' : '';
  const confKind = r.confidence === '高' ? 'sf-conf--high' : r.confidence === '低' ? 'sf-conf--low' : '';

  // ① 白话详解：term → plain → why，layer 徽标 + depth 分层说明
  const details = Array.isArray(plain.details) ? plain.details : [];
  const detailsHtml = details.length
    ? details.map((d) => {
        const o = d && typeof d === 'object' ? d : {};
        return `<details class="sf-detail">` +
          `<summary class="sf-detail__head">` +
          `<span class="sf-detail__term">${sfLayerBadge(o.layer)}<span>${esc(o.term || '要点')}</span></span>` +
          `<span class="sf-detail__arrow" aria-hidden="true">▾</span></summary>` +
          (o.depth ? `<p class="sf-detail__depth"><strong>分层说明：</strong>${esc(plainText(o.depth))}</p>` : '') +
          `<p class="sf-detail__plain">白话：${esc(plainText(o.plain || ''))}</p>` +
          (o.why ? `<p class="sf-detail__why">为什么这样判：${esc(plainText(o.why))}</p>` : '') +
          `</details>`;
      }).join('')
    : '<div class="empty-state">本课暂无可展开的白话条目。</div>';

  // ② 分阶段应期：phases 结构化表优先；旧结构 immediate~far 折叠兼容
  const timing = r.timing && typeof r.timing === 'object' ? r.timing : {};
  const phaseRows = Array.isArray(timing.phases) ? timing.phases : [];
  let phasesHtml;
  if (phaseRows.length) {
    phasesHtml = phaseRows.map((p) => {
      const o = p && typeof p === 'object' ? p : {};
      const watch = sfList(o.watch);
      return `<article class="sf-phase-row">` +
        `<header class="sf-phase-row__head">` +
          `<strong class="sf-phase-row__stage">${esc(o.stage || '阶段')}</strong>` +
          (o.window ? `<span class="sf-phase-row__window">${esc(o.window)}</span>` : '') +
        `</header>` +
        (o.trigger ? `<p class="sf-phase-row__field"><span class="sf-phase-row__k">何时验证什么</span><span class="sf-phase-row__v">${esc(o.trigger)}</span></p>` : '') +
        (o.evidence ? `<p class="sf-phase-row__field"><span class="sf-phase-row__k">依据</span><span class="sf-phase-row__v">${esc(o.evidence)}</span></p>` : '') +
        (watch.length ? `<div class="sf-phase-row__field"><span class="sf-phase-row__k">留意点</span><ul class="sf-list sf-list--watch">${watch.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : '') +
        (o.note ? `<p class="sf-phase-row__note">注：${esc(o.note)}</p>` : '') +
      `</article>`;
    }).join('');
  } else {
    const phases = [['immediate', '近期'], ['near', '数日内'], ['mid', '月内'], ['far', '季内']];
    phasesHtml = phases.map(([key, label]) =>
      `<div class="sf-phase"><span class="sf-phase__label">${label}</span><span class="sf-phase__text">${esc(timing[key] || '暂无提示')}</span></div>`
    ).join('');
  }
  const legacyPhases = [['immediate', '即时'], ['near', '数日内'], ['mid', '月内'], ['far', '季内']]
    .filter(([key]) => timing[key])
    .map(([key, label]) =>
      `<div class="sf-phase"><span class="sf-phase__label">${label}</span><span class="sf-phase__text">${esc(timing[key])}</span></div>`
    ).join('');
  const legacyHtml = legacyPhases
    ? `<details class="sf-legacy"><summary>四阶段应期（起承转合 · 传统分阶段表述）</summary><div class="sf-phases sf-phases--legacy">${legacyPhases}</div></details>`
    : '';
  const windows = Array.isArray(timing.windows) ? timing.windows : [];
  const windowsHtml = windows.length
    ? windows.map((w) => {
        const o = w && typeof w === 'object' ? w : {};
        const kind = /避/.test(String(o.type || '')) ? 'sf-win--avoid' : 'sf-win--good';
        return `<div class="sf-win ${kind}">` +
          `<div class="sf-win__head"><span class="tag">${esc(o.type || '时辰窗口')}</span>` +
          `<strong class="sf-win__time">${esc(o.from || '')}${o.from && o.to ? '–' : ''}${esc(o.to || '')}</strong>` +
          (o.zhi ? `<span class="sf-win__zhi">${esc(o.zhi)}时</span>` : '') +
          (o.confidence ? `<span class="tag tag--conf">${esc(o.confidence)}</span>` : '') + `</div>` +
          (o.reason ? `<div class="sf-win__reason">${esc(o.reason)}</div>` : '') +
          `</div>`;
      }).join('')
    : '<div class="empty-state">本课未列出时辰级窗口（大六壬不取专用时辰窗口，走内置兜底）。</div>';

  // ③ 事态走向·起承转合：signal / basis / watch / actions 完整展示
  const traj = r.trajectory && typeof r.trajectory === 'object' ? r.trajectory : {};
  const steps = [['start', '起'], ['develop', '承'], ['turn', '转'], ['result', '合']];
  const trajHtml = steps.map(([key, label]) => {
    const st = traj[key] && typeof traj[key] === 'object' ? traj[key] : {};
    const signal = String(st.signal || '').trim();
    const basis = String(st.basis || '').trim();
    const watch = sfList(st.watch);
    const actions = sfList(st.actions);
    const conf = sfParseConf(st.confidence);
    const detail = [
      basis ? `<p class="sf-step__field"><span class="sf-step__k">具体依据</span><span>${esc(basis)}</span></p>` : '',
      watch.length ? `<div class="sf-step__field"><span class="sf-step__k">关注点</span><ul class="sf-list sf-list--watch">${watch.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : '',
      actions.length ? `<div class="sf-step__field"><span class="sf-step__k">可参行动</span><ul class="sf-list sf-list--actions">${actions.map((a) => `<li>${esc(a)}</li>`).join('')}</ul></div>` : ''
    ].filter(Boolean).join('');
    const supplement = [
      st.text ? `<p class="sf-step__text">${esc(st.text)}</p>` : '',
      st.note ? `<p class="sf-step__note">${esc(st.note)}</p>` : ''
    ].filter(Boolean).join('');
    return `<li class="sf-step sf-step--${key}">` +
      `<span class="sf-step__dot" aria-hidden="true">${label}</span>` +
      `<div class="sf-step__body">` +
        (signal || conf.text
          ? `<div class="sf-step__topline">` +
            (signal ? `<strong class="sf-step__signal">${esc(signal)}</strong>` : '') +
            (conf.text ? `<span class="sf-step__conf sf-step__conf--${conf.level || 'na'}" title="${esc(conf.reason || '')}">置信：${esc(conf.level || '参考')}</span>` : '') +
          `</div>`
          : '') +
        (conf.reason ? `<p class="sf-step__confwhy">置信说明：${esc(conf.reason)}</p>` : '') +
        (detail || supplement
          ? `<details class="sf-step__more"><summary>依据 · 关注 · 行动 · 原文</summary>` +
            (detail ? `<div class="sf-step__detail">${detail}</div>` : '') +
            (supplement ? `<div class="sf-step__supplement">${supplement}</div>` : '') +
            `</details>`
          : (!signal && !conf.text ? `<p class="sf-step__text">暂无提示</p>` : '')) +
      `</div>` +
      `</li>`;
  }).join('');

  // ④ 可参建议：按 priority 排序
  const advice = (Array.isArray(r.advice) ? r.advice : [])
    .map((a, i) => ({ o: a && typeof a === 'object' ? a : { text: a }, i }))
    .sort((x, y) => {
      const px = SF_PRI_ORDER[x.o.priority];
      const py = SF_PRI_ORDER[y.o.priority];
      return (px == null ? 99 : px) - (py == null ? 99 : py) || x.i - y.i;
    })
    .map((x) => x.o);
  const adviceHtml = advice.length
    ? `<ol class="sf-advice">` + advice.map((a) => {
        const o = a && typeof a === 'object' ? a : { text: a };
        const pri = String(o.priority || '');
        const priCls = SF_PRI_CLASS[pri];
        return `<li>` +
          `<div class="sf-advice__head">` +
            (priCls ? `<span class="sf-pri sf-pri--${priCls}">${esc(pri)}</span>` : '') +
            sfLayerBadge(o.stage) +
            `<span class="sf-advice__text">${esc(o.text || '')}</span>` +
          `</div>` +
          (o.note ? `<span class="sf-advice__note">${esc(o.note)}</span>` : '') + `</li>`;
      }).join('') + `</ol>`
    : '<div class="empty-state">本课暂无可参建议。</div>';

  // ⑤ 7 段白话（explainVerdict）+ boundary 段醒目
  let summary = '';
  try { if (F && typeof F.explainVerdict === 'function') summary = F.explainVerdict(r) || ''; } catch (e) { console.warn('大六壬事态推演白话总结失败', e); }
  const boundary = String(r.boundary || (F && typeof F.boundaryNote === 'function' ? F.boundaryNote() : '') || '');
  const summaryText = String(summary || plain.summary || '');
  const summaryHtml = summaryText.split('\n').map((line) => {
    const t = line.trim();
    if (!t) return '';
    const m = t.match(/^【([^】]+)】([\s\S]*)$/);
    if (m) {
      const isBoundary = m[1] === '边界';
      return `<p class="sf-verdict${isBoundary ? ' sf-verdict--boundary' : ''}">` +
        `<span class="sf-verdict__tag${isBoundary ? ' sf-verdict__tag--boundary' : ''}">【${esc(m[1])}】</span>` +
        `<span>${esc(m[2].trim())}</span></p>`;
    }
    return `<p class="sf-verdict">${esc(t)}</p>`;
  }).filter(Boolean).join('');

  box.innerHTML =
    `<div class="sf-overview">` +
      `<div class="sf-overview__head">` +
        `<strong class="tag ${badgeKind}">综合定性 · ${esc(r.verdict || '中性')}</strong>` +
        `<span class="sf-conf ${confKind}">置信度：${esc(r.confidence || '低')}</span>` +
      `</div>` +
      (plain.summary ? `<p class="sf-overview__summary">${esc(plainText(plain.summary))}</p>` : '') +
    `</div>` +
    `<p class="liuren-sf-source">来源：大六壬课盘（四课三传·六亲取象）+ scenario-forecast 文化层结构化解读，非确定性预测；三传六亲仅作文化层取象，不作实战依据。</p>` +
    `<section class="sf-section"><h3 class="sf-section__title">白话详解 <small>按起承转合分层 · 术语 → 白话 → 判断理由（点击展开）</small></h3>${detailsHtml}</section>` +
    `<section class="sf-section"><h3 class="sf-section__title">分阶段应期 <small>何时验证什么 · 民俗文化层分阶段口径，非确定性</small></h3>` +
      `<div class="sf-phase-list">${phasesHtml}</div>` +
      legacyHtml +
      `<h4 class="sf-section__subtitle">时辰级窗口</h4><div class="sf-wins">${windowsHtml}</div></section>` +
    `<section class="sf-section"><h3 class="sf-section__title">事态走向 · 起承转合 <small>示象 · 依据 · 关注 · 行动依次展开，文化层通说非定论</small></h3>` +
      `<ol class="sf-timeline">${trajHtml}</ol></section>` +
    `<section class="sf-section"><h3 class="sf-section__title">可参建议 <small>按优先级排序 · 优先 / 次选 / 备选</small></h3>${adviceHtml}</section>` +
    (summaryHtml
      ? `<section class="sf-section"><h3 class="sf-section__title">白话总评 <small>按段落读，边界段请特别留意</small></h3>` +
        `<div class="sf-verdicts"><h4 class="sf-oneline__title">一句话总结</h4>${summaryHtml}</div></section>`
      : '') +
    (boundary ? `<p class="sf-boundary"><strong>边界声明：</strong>${esc(boundary)}。非确定性预测，不构成现实决策依据。</p>` : '');
}

/** 大六壬事态推演总入口：构造 ctx → forecast → 共用渲染；失败显示占位 */
function renderLiurenScenario(pan, result, info, affairTxt) {
  const box = $('#liurenScenarioResult');
  if (!box) return;
  const F = ENGINE.ScenarioForecast;
  const fallback = (msg) => { box.innerHTML = `<div class="hl-placeholder">${esc(msg)}</div>`; };
  if (!F || typeof F.forecast !== 'function') return fallback('事态推演引擎未加载；四课三传与精断不受影响。');
  if (!pan || !result) return fallback('尚未起课；请先点「起六壬课并评估」生成事态推演。');
  try {
    const verdict = String(result.verdict || '');
    const ctx = {
      affairName: String(affairTxt || '未指定事项'),
      grade: verdict,
      dayInfo: info || null,
      shenshaList: liurenShenshaList(pan, verdict),
      masterResult: { verdict, score: result.score },
      // 大六壬不取专用时辰窗口：空数组走引擎内置兜底（含边界声明与简化提醒）
      yingqiWindows: []
    };
    const r = F.forecast(ctx);
    if (!r || typeof r !== 'object') return fallback('事态推演引擎未返回有效内容。');
    renderLiurenScenarioCard(box, r);
  } catch (e) {
    console.warn('大六壬事态推演生成失败', e);
    fallback('大六壬事态推演生成失败：' + (e.message || String(e)));
  }
}

/** 出具择日文书卡片状态：当前格式与已生成文书 */
const DOC_STATE = { format: 'formal', lastClassicFormat: 'formal', doc: null, text: '' };
const DOC_FORMAT_NAMES = { formal: '正式择日书', brief: '简明课单', memorial: '告白文书', plain: '白话择日单' };
/** 完整解读卡：断语 + 前因(为什么) + 后果(意味着什么) + 建设性建议(怎么做) */
/* ==========================================================================
 * 我的测算归档：本地自动存档，串起全部测算模块
 * ========================================================================== */
const ARCHIVE_KEY = 'zerri.archive.v1';
const MODULE_LABELS = {
  qimen:'奇门遁甲', liuren:'大六壬', taiyi:'太乙', liuyao:'六爻', meihua:'梅花易数',
  bazi:'八字命盘', naming:'起名', hunyin:'八字合婚', xiaoliuren:'诸葛亮行军课',
  jinkoujue:'金口诀', ziwei:'紫微斗数', dream:'梦境解读', day:'择日候选日', nianYun:'全年运程'
};
/** 各模块在「典籍溯源」中的检索关键词（供结果页一键溯源） */
const SV_KEYWORDS = {
  qimen:'奇门遁甲', liuren:'大六壬', taiyi:'太乙金镜式经', liuyao:'六爻', meihua:'梅花易数',
  bazi:'子平', naming:'起名', hunyin:'合婚', xiaoliuren:'诸葛亮行军课',
  jinkoujue:'金口诀', ziwei:'紫微斗数', dream:'梦境', day:'协纪辨方书', nianYun:'子平十神'
};
function loadArchive() {
  try { const a = JSON.parse(localStorage.getItem(ARCHIVE_KEY) || '[]'); return Array.isArray(a) ? a : []; }
  catch (e) { return []; }
}
function saveArchive(list) {
  try { localStorage.setItem(ARCHIVE_KEY, JSON.stringify(list.slice(0, 100))); } catch (e) { /* 存储满时静默降级 */ }
}
/** 深度解读渲染时自动归档一条（去重、只存摘要不存完整盘面，零评分影响） */
function archiveFromReading(module, input) {
  try {
    const PR = ENGINE.PlainReading;
    if (!PR || typeof PR.deepReading !== 'function' || !input || typeof input !== 'object') return;
    const rd = PR.deepReading(module, input);
    if (!rd || !rd.known) return;
    const label = MODULE_LABELS[module] || module;
    const date = String(input.date || (input.solar && input.solar.iso) || state.selectedDate || fmtDate(new Date()));
    const key = module + '|' + date + '|' + String(rd.statement || rd.verdict);
    const list = loadArchive();
    if (list.some(x => x.key === key)) return;
    const brief = typeof overviewBrief === 'function' ? (() => { try { return overviewBrief(label, input); } catch (e) { return ''; } })() : '';
    list.unshift({ id: Date.now() + '-' + Math.random().toString(36).slice(2,6), key, module, label, date,
      verdict:rd.verdict, statement:rd.statement, why:rd.why||[], how:rd.how||'', advice:rd.advice||[],
      brief, at:new Date().toISOString() });
    saveArchive(list);
  } catch (e) { /* 归档失败不影响测算 */ }
}
function renderArchive() {
  const box = $('#arResult'); if (!box) return;
  const filter = $('#arFilter') ? $('#arFilter').value : 'all';
  const list = loadArchive().filter(x => filter === 'all' || x.module === filter);
  if (!list.length) { box.innerHTML = '<div class="empty-state">还没有归档记录，起一盘即自动存入。</div>'; return; }
  box.innerHTML = `<div class="hint">共 ${list.length} 条${filter==='all'?'':'（已按模块筛选）'}</div>` +
    list.map(x => `<details class="card"><summary class="card__title">${esc(x.label)} <span class="nm-tag">${esc(x.verdict)}</span> <small>${esc(x.date)}</small></summary>` +
      `<div class="tool-card__body">` +
      (x.brief ? `<div class="overview-brief">${esc(x.brief)}</div>` : '') +
      `<div class="deep-reading__block"><h5>判词</h5><p>${esc(x.statement)}</p></div>` +
      (x.why && x.why.length ? `<div class="deep-reading__block"><h5>为什么</h5><ul>${x.why.map(w=>`<li>${esc(w)}</li>`).join('')}</ul></div>` : '') +
      (x.how ? `<div class="deep-reading__block"><h5>意味着</h5><p>${esc(x.how)}</p></div>` : '') +
      (x.advice && x.advice.length ? `<div class="deep-reading__block"><h5>建议</h5><ul>${x.advice.map(a=>`<li>${esc(a)}</li>`).join('')}</ul></div>` : '') +
      `<button type="button" class="link-btn ar-del" data-ar-del="${esc(x.id)}">删除此条</button>` +
      `</div></details>`).join('');
}
function exportArchive() {
  const list = loadArchive();
  if (!list.length) { toast('暂无归档可导出'); return; }
  const lines = ['择日APP · 我的测算归档', ''];
  for (const x of list) {
    lines.push(`【${x.label}】${x.date}　判词：${x.verdict}`);
    if (x.brief) lines.push('盘面：' + x.brief);
    lines.push(x.statement);
    if (x.advice && x.advice.length) x.advice.forEach(a => lines.push('  · ' + a));
    lines.push('');
  }
  downloadTextFile(lines.join('\n'), `测算归档_${fmtDate(new Date())}.txt`, 'text/plain;charset=utf-8');
  toast('归档已导出');
}

function deepReadingHtml(module, input, showStatement = true) {
  const PR = ENGINE.PlainReading;
  if (!PR || typeof PR.deepReading !== 'function') return '';
  try {
    const r = PR.deepReading(module, input);
    if (!r.known) return '';
    archiveFromReading(module, input);
    return `<details class="deep-reading" open><summary class="deep-reading__head">完整解读 <small>详细判词 · 前因 · 后果 · 建议</small></summary>` +
      `<div class="deep-reading__body">` +
        (showStatement ? `<div class="deep-reading__verdict"><span class="nm-tag">${esc(r.verdict)}</span> ${esc(r.statement || ('判词：' + r.verdict))}</div>` : '') +
        (r.why.length ? `<div class="deep-reading__block"><h5>为什么这么判（前因）</h5><ul>${r.why.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>` : '') +
        (r.how ? `<div class="deep-reading__block"><h5>意味着什么（后果）</h5><p>${esc(r.how)}</p></div>` : '') +
        (r.advice.length ? `<div class="deep-reading__block"><h5>建议你怎么做</h5><ul>${r.advice.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>` : '') +
        (r.note ? `<p class="deep-reading__note">${esc(r.note)}</p>` : '') +
        `<p class="zw-source"><button type="button" class="tag sv-go" data-sv="${esc(SV_KEYWORDS[module] || '典籍')}" title="在典籍溯源中检索出处">溯源</button> ${esc(SV_KEYWORDS[module] || '相关典籍')}原文与校核记录，可在「典籍溯源」逐条核对</p>` +
      `</div></details>`;
  } catch (e) { return ''; }
}

/** 取某模块的详细白话判词（判词+前因+后果），供首行展示 */
function statementOf(module, input) {
  try {
    const PR = ENGINE.PlainReading;
    if (PR && typeof PR.deepReading === 'function') return PR.deepReading(module, input).statement || '';
  } catch (e) { /* 不影响结果渲染 */ }
  return '';
}
/** 测算结果首行详细白话判词：判词 + 前因 + 后果，插到结果容器最前 */
function prependVerdictLine(box, verdict, score, summary, statement) {
  if (!box || !verdict) return;
  const s = String(verdict);
  const kind = /大吉|^吉$|小吉|偏吉/.test(s) ? 'good' : /凶|忌|不宜/.test(s) ? 'bad' : 'neutral';
  const detail = statement ? String(statement).replace(/^判词：[^。]*。?/, '').replace(/undefined/g, '—') : '';
  const html = `<div class="verdict-line verdict-line--${kind}">` +
    `<b class="verdict-line__word">断：${esc(s)}</b>` +
    (score != null ? `<span class="verdict-line__score">${esc(score)} 分</span>` : '') +
    (detail ? `<span class="verdict-line__statement">${esc(detail)}</span>` : (summary ? `<span class="verdict-line__summary">${esc(String(summary).slice(0,80))}</span>` : '')) +
  `</div>`;
  box.insertAdjacentHTML('afterbegin', html);
}

/** 判词徽章：统一在各结果页白话卡片顶部显示明确结论 */
function verdictBadgeHtml(rd) {
  const PR = ENGINE.PlainReading;
  if (!PR || typeof PR.verdictBadge !== 'function' || !rd || !rd.known) return '';
  try { return PR.verdictBadge(rd); } catch (e) { return ''; }
}

/** 同步文体切换按钮高亮：plain 为白话，其余为仿古 */
function syncDocStyleToggle() {
  const want = DOC_STATE.format === 'plain' ? 'plain' : 'classic';
  $$('#docStyleToggle .seg__btn').forEach((x) => x.classList.toggle('is-active', x.dataset.style === want));
}

/** Document.buildDocument → 预览（iframe 打印 HTML / toText 文本回退） */
function buildDocumentPreview() {
  const preview = $('#docPreview');
  const D = ENGINE.Document;
  const ctx = buildDayNarrativeCtx();
  if (!preview) return;
  if (!D || typeof D.buildDocument !== 'function' || !ctx) {
    preview.innerHTML = '<div class="empty-state">文书引擎未加载或当日日课信息暂不可用；其余功能不受影响。</div>';
    toast('文书引擎未加载，暂无法出具文书');
    return;
  }
  revokeDocPreviewUrl();
  try {
    const doc = D.buildDocument(ctx, DOC_STATE.format, ctx.tables);
    if (!doc || typeof doc !== 'object') throw new Error('生成内容为空');
    const text = typeof D.toText === 'function' ? D.toText(doc) : '';
    const html = typeof D.toPrintHtml === 'function' ? D.toPrintHtml(doc) : '';
    DOC_STATE.doc = doc;
    DOC_STATE.text = typeof text === 'string' ? text : '';
    if (html) {
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      preview.innerHTML = `<iframe class="doc-preview__frame" title="${esc(DOC_FORMAT_NAMES[DOC_STATE.format] || '择日文书')}预览"></iframe>`;
      // blob URL 同源，打印与另存 PDF 更稳
      const frame = preview.querySelector('iframe');
      if (frame) { frame.src = url; frame.dataset.docUrl = url; }
    } else if (DOC_STATE.text) {
      preview.innerHTML = `<pre class="doc-preview__text">${esc(DOC_STATE.text)}</pre>`;
    } else {
      preview.innerHTML = '<div class="empty-state">文书已生成但无可预览内容。</div>';
    }
    toast(`${DOC_FORMAT_NAMES[DOC_STATE.format] || '文书'}已生成`);
  } catch (e) {
    console.warn('文书生成失败', e);
    preview.innerHTML = '<div class="hl-placeholder">文书生成失败：' + esc(e.message || String(e)) + '</div>';
    toast('文书生成失败：' + (e.message || String(e)));
  }
}

/** 复制文书：优先 navigator.clipboard，失败回退隐藏 textarea + execCommand */
async function copyDocumentText() {
  if (!DOC_STATE.text) { toast('请先生成文书'); return; }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(DOC_STATE.text);
      toast('文书已复制到剪贴板');
      return;
    }
  } catch (e) { console.warn('clipboard 复制失败，回退 execCommand', e); }
  try {
    const ta = document.createElement('textarea');
    ta.value = DOC_STATE.text;
    ta.style.cssText = 'position:fixed;left:-99999px;top:0;';
    if (document.body) document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand && document.execCommand('copy');
    ta.remove();
    toast(ok ? '文书已复制到剪贴板' : '复制失败，请在预览中手动选择文本');
  } catch (e) {
    console.warn('execCommand 复制失败', e);
    toast('复制失败，请在预览中手动选择文本');
  }
}

/** 打印文书：隐藏 iframe + contentWindow.print，失败回退主窗口 */
function printDocument() {
  const D = ENGINE.Document;
  if (!DOC_STATE.doc || !D || typeof D.toPrintHtml !== 'function') { toast('请先生成文书'); return; }
  try {
    const html = D.toPrintHtml(DOC_STATE.doc);
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.cssText = 'position:fixed;left:-99999px;top:0;width:1px;height:1px;border:0;';
    iframe.onload = () => {
      try { iframe.contentWindow.focus(); iframe.contentWindow.print(); }
      catch (e) { console.warn('文书 iframe 打印失败，回退主窗口', e); window.print(); }
      setTimeout(() => { iframe.remove(); try { URL.revokeObjectURL(url); } catch (_) {} }, 60000);
    };
    iframe.src = url;
    if (document.body) document.body.appendChild(iframe);
    toast('已打开打印对话框，可另存为 PDF');
  } catch (e) {
    console.warn('打印文书失败', e);
    toast('打印失败：' + (e.message || String(e)));
  }
}

/** 下载文书：Blob 生成 .html（含打印样式）或 .txt */
function downloadDocument() {
  const D = ENGINE.Document;
  if (!DOC_STATE.doc) { toast('请先生成文书'); return; }
  const date = (buildDayNarrativeCtx() || {}).date || state.selectedDate;
  const name = DOC_FORMAT_NAMES[DOC_STATE.format] || '择日文书';
  try {
    if (D && typeof D.toPrintHtml === 'function') {
      const html = D.toPrintHtml(DOC_STATE.doc);
      downloadTextFile(html, `择日文书_${name}_${date}.html`, 'text/html;charset=utf-8');
      toast('文书已下载（.html，可直接打印/另存 PDF）');
      return;
    }
    if (DOC_STATE.text) {
      downloadTextFile(DOC_STATE.text, `择日文书_${name}_${date}.txt`, 'text/plain;charset=utf-8');
      toast('文书已下载（.txt）');
      return;
    }
    toast('暂无可下载内容');
  } catch (e) {
    console.warn('下载文书失败', e);
    toast('下载失败：' + (e.message || String(e)));
  }
}

/** 清理上一次预览的 blob URL，避免重复生成泄漏 */
function revokeDocPreviewUrl() {
  const frame = $('#docPreview iframe[data-doc-url]');
  if (frame && frame.dataset.docUrl) {
    try { URL.revokeObjectURL(frame.dataset.docUrl); } catch (_) {}
  }
}

/** 导出当前合婚结果为专业报告（Markdown / JSON），复用 Report 引擎 */
function exportHunyinReport(format) {
  const R = ENGINE.Report;
  if (!R || typeof R.buildReport !== 'function' || typeof R.download !== 'function') {
    toast('报告引擎未加载，暂无法导出合婚报告'); return;
  }
  const r = state.cache.lastHunyinResult;
  if (!r) { toast('请先完成一次合婚计算，再导出报告'); return; }
  const d = new Date();
  try {
    const sections = (r.items || []).map((it) => ({
      name: it.title || it.key || '分项',
      verdict: it.verdict || '中性',
      score: it.score,
      maxScore: it.maxScore,
      detail: it.detail || '',
      evidence: it.evidence || [],
    }));
    const ctx = {
      date: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
      affairName: '合婚',
      packs: [],
      master: { verdict: r.grade || '—', score: r.totalScore, summary: r.summary || '' },
      sections,
    };
    const report = R.buildReport(ctx);
    const out = R.download(report, format);
    if (typeof out === 'string') {
      console.info('[合婚报告 ' + format + ']\n' + out);
      toast('报告已生成（见控制台），浏览器环境可直接下载');
    } else {
      toast(format === 'md' ? '合婚报告（Markdown）已下载' : '合婚报告（JSON）已下载');
    }
  } catch (e) {
    console.warn('合婚报告导出失败', e);
    toast('合婚报告导出失败：' + (e.message || String(e)));
  }
}

/* =============================================================================
 * 第九批：体验功能（报告多格式导出 / 吉日提醒 / 无障碍 / 数据备份恢复）
 * 引擎缺失一律 toast 降级，不影响其余功能。
 * ========================================================================== */

/** 由报告结果提取中文等级/断语，供提醒标题与语音使用 */
function reportGradeText(report) {
  if (!report) return '';
  const s = report.summary || {};
  return String(s.grade || s.verdict || '');
}

/** 通用：文本 Blob 下载（无外部依赖） */
function downloadTextFile(text, filename, mime) {
  try {
    const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    if (document.body) document.body.appendChild(a);
    a.click();
    if (a.remove) a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 1500);
    return true;
  } catch (e) {
    console.warn('文件下载失败', e);
    return false;
  }
}

/**
 * 构建与 exportReport 相同的报告对象，供打印/Word 复用。
 * 复用主报告逻辑中的多层补充，避免两套口径。
 */
function buildCurrentReport() {
  const R = ENGINE.Report;
  const ctx = state.cache.lastReportCtx;
  if (!R || typeof R.buildReport !== 'function') { toast('报告引擎未加载'); return null; }
  if (!ctx) { toast('请先进入某日详情，生成评估后再导出'); return null; }
  const rich = { ...ctx };
  if (ENGINE.Shichen && ctx.info) {
    try { rich.shichen = ENGINE.Shichen.dayShichen(ctx.info); } catch (e) { console.warn('报告补充时辰失败', e); }
  }
  if (ENGINE.Master && ctx.info) {
    try {
      rich.master = ENGINE.Master.masterEvaluate(
        { ruleEngine: ENGINE.RuleEngine, fangwei: ENGINE.Fangwei, fenjin: ENGINE.Fenjin, zaozang: ENGINE.Zaozang, bulong: ENGINE.Bulong, taiyang: ENGINE.Taiyang, kege: ENGINE.Kege, zaoming: ENGINE.Zaoming, hunyin: ENGINE.Hunyin, shichen: ENGINE.Shichen, applicability: ENGINE.Applicability, duanyu: ENGINE.Duanyu },
        { tables: { fangwei: DATA.fangweiTables, fenjin: DATA.fenjinTables, taiyang: DATA.taiyangTables, kege: DATA.kegeTables }, dayInfo: ctx.info, shenshaList: ctx.shensha, zuoshan: state.profile.zuoshan || '', affairName: ctx.affairName, packResults: (ctx.packs || []).map((p) => ({ verdict: p.verdict, score: p.score })), options: { category: ctx.category || '', affairId: state.affairId || '', mingZhi: (state.profile.ming || '').slice(-1), birthChart: state.cache.birthChart || null, birthCharts: state.cache.birthCharts || [], yun: 9, shiIndex: state.ui.masterShiIndex != null ? state.ui.masterShiIndex : null, folkGujue: (DATA.jianshuGujue || []).find((x) => x.name === jsNameOf(ctx.info)) } }
      );
    } catch (e) { console.warn('报告中的大师级评估失败', e); }
  }
  if (rich.master && rich.master.applicability) rich.applicability = rich.master.applicability;
  if (rich.master && rich.master.duanyu) rich.duanyu = rich.master.duanyu;
  try { return R.buildReport(rich); }
  catch (e) { toast('报告生成失败：' + (e.message || String(e))); return null; }
}

/** 打印 / PDF：Exporter.toPrintHtml → 隐藏 iframe → window.print() */
function exportReportPrint() {
  const X = ENGINE.Exporter;
  const report = buildCurrentReport();
  if (!report) return;
  if (!X || typeof X.toPrintHtml !== 'function') { toast('打印导出引擎未加载，暂不可用（可改用 Markdown 导出）'); return; }
  try {
    const html = X.toPrintHtml(report);
    if (typeof html !== 'string' || !html) throw new Error('生成打印内容为空');
    // Blob URL 同源 iframe，避免 about:blank 在部分浏览器下的 document.write 兼容问题
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.cssText = 'position:fixed;left:-99999px;top:0;width:1px;height:1px;border:0;';
    iframe.onload = () => {
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch (e) {
        console.warn('iframe 打印失败，回退主窗口', e);
        window.print();
      }
      setTimeout(() => { iframe.remove(); try { URL.revokeObjectURL(url); } catch (_) {} }, 60000);
    };
    iframe.src = url;
    if (document.body) document.body.appendChild(iframe);
    toast('已打开打印对话框，选择「另存为 PDF」即可保存 PDF');
  } catch (e) {
    console.warn('打印导出失败', e);
    toast('打印导出失败：' + (e.message || String(e)));
  }
}

/** Word(.doc)：Exporter.toDocHtml → Blob(application/msword) 下载 */
function exportReportWord() {
  const X = ENGINE.Exporter;
  const report = buildCurrentReport();
  if (!report) return;
  if (!X || typeof X.toDocHtml !== 'function') { toast('Word 导出引擎未加载，暂不可用（可改用 Markdown 导出）'); return; }
  try {
    const html = X.toDocHtml(report);
    if (typeof html !== 'string' || !html) throw new Error('生成 Word 内容为空');
    const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `择日报告_${(state.cache.lastReportCtx && state.cache.lastReportCtx.date) || state.selectedDate}.doc`;
    if (document.body) document.body.appendChild(a);
    a.click();
    if (a.remove) a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (_) {} }, 1000);
    toast('Word(.doc) 报告已下载');
  } catch (e) {
    console.warn('Word 导出失败', e);
    toast('Word 导出失败：' + (e.message || String(e)));
  }
}

/** 吉日提醒：ICS.createEvent → buildICS → downloadICS；引擎缺失降级 */
function addReminderForSelectedDay() {
  const ICS = ENGINE.ICS;
  if (!ICS || typeof ICS.createEvent !== 'function' || typeof ICS.buildICS !== 'function' || typeof ICS.downloadICS !== 'function') {
    toast('日历提醒引擎未加载，暂无法生成 .ics（可改用系统日历手动添加）'); return;
  }
  const dateStr = state.selectedDate;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) { toast('当前日期无效，无法生成提醒'); return; }
  const daysEl = $('#remindDaysBefore');
  const days = Math.max(0, Math.min(30, Number(daysEl && daysEl.value) || 0));
  const affair = affairName(state.affairId);
  const ctx = state.cache.lastReportCtx;
  // 等级与断语：优先取日详情已算出的结论，缺失时给中性描述
  const report = buildCurrentReport();
  const grade = reportGradeText(report);
  const duanyuText = ctx && ctx.dialectical && ctx.dialectical.summary ? ctx.dialectical.summary : '';
  const packs = ctx && Array.isArray(ctx.packs) ? ctx.packs.map((p) => `${p.name}：${p.verdict}`).join('；') : '';
  const description = [
    `事项：${affair}`,
    grade ? `等级：${grade}` : '',
    packs ? `流派结论：${packs}` : '',
    duanyuText ? `断语：${duanyuText}` : '',
    '本提醒由择日 APP 生成，结果为民俗文化层推演，仅供文化研究参考，不构成现实决策依据。'
  ].filter(Boolean).join('\n');
  try {
    const event = ICS.createEvent({
      date: dateStr,
      title: `${affair}择日`,
      description,
      reminderDaysBefore: days,
    });
    const ics = ICS.buildICS([event]);
    if (typeof ics !== 'string' || !ics) throw new Error('生成日历内容为空');
    const out = ICS.downloadICS(ics, `${affair}_择日提醒.ics`);
    if (typeof out === 'string') {
      console.info('[择日提醒 ICS]\n' + out);
      toast('日历事件已生成（见控制台）；浏览器环境可直接下载 .ics');
    } else {
      toast(days > 0 ? `已下载 .ics（提前 ${days} 天提醒）` : '已下载 .ics（当天提醒）');
    }
  } catch (e) {
    console.warn('生成提醒失败', e);
    toast('生成提醒失败：' + (e.message || String(e)));
  }
}

/** 开启通知：requestNotificationPermission → 授权后 notify 测试；引擎/浏览器不支持时降级 */
async function enableNotifications() {
  const ICS = ENGINE.ICS;
  if (!ICS || typeof ICS.requestNotificationPermission !== 'function' || typeof ICS.notify !== 'function') {
    toast('通知引擎未加载，暂无法开启通知（.ics 日历提醒不受影响）'); return;
  }
  if (typeof Notification === 'undefined') { toast('当前浏览器不支持通知功能'); return; }
  try {
    const granted = await ICS.requestNotificationPermission();
    if (granted) {
      ICS.notify('择日提醒已开启', '这是一条测试通知；实际吉日提醒请通过下载的 .ics 在日历中设置。');
      toast('通知已开启，已发送测试通知');
    } else {
      toast('未获得通知权限，可继续使用 .ics 日历提醒');
    }
  } catch (e) {
    console.warn('开启通知失败', e);
    toast('开启通知失败：' + (e.message || String(e)));
  }
}

/* ------------------------------ 无障碍模式 ------------------------------ */

/** 应用无障碍 class 与朗读按钮显隐（不 persist，由调用方决定） */
function applyA11y() {
  const a = state.settings.a11y || (state.settings.a11y = { large: false, contrast: false, speak: false });
  const root = document.documentElement;
  root.classList.toggle('a11y-large', !!a.large);
  root.classList.toggle('a11y-contrast', !!a.contrast);
  const speakDay = $('#speakDayBtn');
  if (speakDay) speakDay.hidden = !a.speak;
  const speakHy = $('#speakHunyinBtn');
  if (speakHy) speakHy.hidden = !a.speak || !$('#hunyinResult') || $('#hunyinResult').hidden;
}

/** 同步无障碍开关表单值（进入设置页或启动后调用） */
function renderA11yForm() {
  const a = state.settings.a11y || {};
  const lg = $('#a11yLargeToggle'), ct = $('#a11yContrastToggle'), sp = $('#a11ySpeakToggle');
  if (lg) lg.checked = !!a.large;
  if (ct) ct.checked = !!a.contrast;
  if (sp) sp.checked = !!a.speak;
  applyA11y();
}

/** 从开关读取并保存无障碍设置 */
function saveA11yFromForm() {
  const a = state.settings.a11y || (state.settings.a11y = { large: false, contrast: false, speak: false });
  const lg = $('#a11yLargeToggle'), ct = $('#a11yContrastToggle'), sp = $('#a11ySpeakToggle');
  a.large = !!(lg && lg.checked);
  a.contrast = !!(ct && ct.checked);
  const wasSpeak = !!a.speak;
  a.speak = !!(sp && sp.checked);
  applyA11y();
  persist();
  if (a.speak && !wasSpeak) {
    toast('语音播报已开启：日详情与合婚结果会出现「朗读」按钮');
    speakText('语音播报已开启，可在日详情和合婚结果中点击朗读按钮。');
  } else if (!a.speak && wasSpeak) {
    try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (_) {}
    toast('语音播报已关闭');
  } else {
    toast('无障碍设置已保存');
  }
}

/** 浏览器语音朗读：无 speechSynthesis 时降级 */
function speakText(text) {
  if (!('speechSynthesis' in window)) { toast('当前浏览器不支持语音朗读'); return; }
  try {
    window.speechSynthesis.cancel();
    const msg = new SpeechSynthesisUtterance(String(text || '').slice(0, 1200));
    msg.lang = 'zh-CN';
    msg.rate = 0.95;
    window.speechSynthesis.speak(msg);
  } catch (e) {
    console.warn('语音朗读失败', e);
    toast('语音朗读失败：' + (e.message || String(e)));
  }
}

/** 朗读当前日详情的断语与结论 */
function speakCurrentDay() {
  const ctx = state.cache.lastReportCtx;
  if (!ctx || ctx.date !== state.selectedDate) { toast('请先在当前日生成评估，再朗读'); return; }
  const d = parseDate(state.selectedDate);
  const report = buildCurrentReport();
  const gradeText = reportGradeText(report);
  const grade = gradeText ? `总体判定为${gradeText}。` : '';
  const packs = Array.isArray(ctx.packs) ? ctx.packs.map((p) => `${p.name}判为${p.verdict}`).join('；') : '';
  const duanyu = ctx.dialectical && ctx.dialectical.summary ? ctx.dialectical.summary : '';
  speakText(`${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日，${affairName(state.affairId)}。${grade}${packs ? '各流派结论：' + packs + '。' : ''}${duanyu ? '断语：' + duanyu : ''}以上为民俗文化层推演，仅供文化研究参考，不构成现实决策依据。`);
}

/** 朗读当前合婚结果的结论 */
function speakCurrentHunyin() {
  const r = state.cache.lastHunyinResult;
  if (!r) { toast('请先完成一次合婚计算，再朗读'); return; }
  const parts = Array.isArray(r.items) ? r.items.map((it) => `${it.title}：${it.verdict}`).join('；') : '';
  speakText(`八字合婚结果：总分${r.totalScore}分，等级${r.grade}。${r.summary || ''}${parts ? '分项情况：' + parts + '。' : ''}合婚源于传统民俗文化，仅供文化研究与娱乐参考，不构成婚恋或人生决策依据。`);
}

/* ------------------------------ 数据备份恢复 ------------------------------ */

/** 导出备份：Backup.exportAll(state) → Blob JSON 下载；无引擎时用内置序列化降级 */
function exportBackup() {
  const B = ENGINE.Backup;
  let text;
  try {
    if (B && typeof B.exportAll === 'function') text = B.exportAll(state);
    else text = JSON.stringify(buildBackupFallback(), null, 2);
    if (typeof text !== 'string' || !text) throw new Error('备份内容为空');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    if (!downloadTextFile(text, `择日备份_${stamp}.json`, 'application/json;charset=utf-8')) throw new Error('下载失败');
    toast(B ? '备份已导出（含档案、设置、收藏、历史与规则包）' : '备份已导出（内置降级模式）');
  } catch (e) {
    console.warn('导出备份失败', e);
    toast('导出备份失败：' + (e.message || String(e)));
  }
}

/** 备份校验错误文案：兼容 errors 数组与 error 字符串 */
function formatBackupErrors(v) {
  if (!v || typeof v !== 'object') return '';
  if (Array.isArray(v.errors) && v.errors.length) return v.errors.join('；');
  return String(v.error || v.message || '');
}

/** 引擎缺失时的内置备份载荷（与约定字段一致） */
function buildBackupFallback() {
  return {
    version: 1,
    profile: state.profile,
    settings: state.settings,
    favorites: state.favorites,
    history: state.history,
    hunyinHistory: state.hunyinHistory,
    recWeights: state.recWeights,
    customPacks: loadCustomPacks(),
    selectedDate: state.selectedDate,
    plugins: state.pluginsRegistry,
  };
}

/** 导入备份：validate → importAll → 应用到 state + persist + 刷新 */
async function importBackup(file) {
  if (!file) return;
  const B = ENGINE.Backup;
  let raw;
  try {
    raw = await file.text();
  } catch (e) {
    toast('读取备份文件失败：' + (e.message || String(e))); return;
  }
  let json;
  try { json = JSON.parse(raw); }
  catch (e) { toast('备份文件格式错误：不是合法 JSON'); return; }
  try {
    if (B && typeof B.validate === 'function') {
      const v = B.validate(json);
      if (v && v.ok === false) { toast('备份校验失败：' + formatBackupErrors(v)); return; }
      if (v === false) { toast('备份校验失败：格式不符合要求'); return; }
    }
    if (B && typeof B.importAll === 'function') {
      const out = B.importAll(json);
      if (!out || out.ok === false) { toast(formatBackupErrors(out) || '导入失败：数据格式不正确'); return; }
      applyImportedData(out.data || json);
    } else {
      // 引擎缺失：用内置规范化应用，仅接受已知字段
      applyImportedData(json);
    }
    persist();
    toast('导入成功，正在刷新页面…');
    setTimeout(() => window.location.reload(), 500);
  } catch (e) {
    console.warn('导入备份失败', e);
    toast('导入备份失败：' + (e.message || String(e)));
  }
}

/** 把（已校验/规范化的）备份数据应用到内存 state 与各存储 */
function applyImportedData(data) {
  if (!data || typeof data !== 'object') throw new Error('导入数据为空');
  if (data.profile && typeof data.profile === 'object') Object.assign(state.profile, data.profile);
  if (data.settings && typeof data.settings === 'object') {
    Object.assign(state.settings, data.settings);
    const a = data.settings.a11y || {};
    state.settings.a11y = { large: Boolean(a.large), contrast: Boolean(a.contrast), speak: Boolean(a.speak) };
  }
  if (Array.isArray(data.favorites)) state.favorites = data.favorites;
  if (Array.isArray(data.history)) state.history = data.history;
  if (Array.isArray(data.hunyinHistory)) state.hunyinHistory = data.hunyinHistory;
  if (Array.isArray(data.plugins) && typeof window !== 'undefined') {
    try { localStorage.setItem(PLUGINS_STORAGE_KEY, JSON.stringify(data.plugins)); } catch (_) {}
  }
  if (data.recWeights && typeof data.recWeights === 'object') state.recWeights = { ...data.recWeights };
  if (Array.isArray(data.packIds) && data.packIds.length) state.packIds = data.packIds;
  if (typeof data.selectedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.selectedDate)) state.selectedDate = data.selectedDate;
  if (Array.isArray(data.customPacks)) saveCustomPacks(data.customPacks);
  applyTheme(state.settings.theme);
  applyA11y();
}

function applyTheme(theme) {
  state.settings.theme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = state.settings.theme;
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', state.settings.theme === 'dark' ? '#141b1d' : '#1d3a3a');
  $('#themeToggle').textContent = state.settings.theme === 'dark' ? '☀' : '◐';
  $('#setDarkTheme').checked = state.settings.theme === 'dark';
  persist();
}

/* ========================================================================== 
 * 日课档案 + 知识中心（「我的」页折叠卡）
 * 引擎/数据缺失一律降级为空态提示，不影响其余功能。
 * ========================================================================== */

/** 档案列表的内存镜像（持久化由引擎 add/search 产出，经 localStorage 落盘） */
let keArchives = [];

/** 取 KeArchive：未加载或方法缺失一律返回 null，由渲染层优雅降级 */
function getKeArchive() {
  const K = ENGINE && ENGINE.KeArchive;
  if (!K || typeof K !== 'object' || typeof K.add !== 'function' || typeof K.stats !== 'function') return null;
  return K;
}

/** 读取本机档案（容错：非数组或解析失败一律空数组），引擎在场时经 create 归一化 */
function loadKeArchives() {
  const K = ENGINE && ENGINE.KeArchive;
  let raw = [];
  try {
    const s = localStorage.getItem(KE_ARCHIVE_KEY);
    if (s) {
      const v = JSON.parse(s);
      raw = Array.isArray(v) ? v : (v && Array.isArray(v.list) ? v.list : []);
    }
  } catch (e) { console.warn('读取日课档案失败，已忽略', e); raw = []; }
  raw = raw.filter((e) => e && typeof e === 'object');
  if (K && typeof K.create === 'function') {
    raw = raw.map((e) => { try { return K.create(e); } catch (err) { return e; } });
  }
  keArchives = raw;
}

/** 时辰摘要：优先引擎 Shichen，取 3 个吉/宜时辰名 */
function shichenText(ctx) {
  const info = ctx && ctx.info;
  if (!info) return '';
  if (ENGINE.Shichen && typeof ENGINE.Shichen.dayShichen === 'function') {
    try {
      const list = ENGINE.Shichen.dayShichen(info);
      if (Array.isArray(list) && list.length) {
        const good = list.filter((s) => /吉|宜/.test(String(s.verdict || ''))).slice(0, 3).map((s) => s.name);
        if (good.length) return good.join('、');
      }
    } catch (e) { console.warn('档案取时辰失败', e); }
  }
  return '';
}
/** 各维评分：汇总报告上下文里的维度结果（课式诊断/风险/执行/神煞四维/多命等） */
function keDimensions(ctx) {
  const dims = [];
  const push = (id, title, obj) => {
    if (!obj || typeof obj !== 'object') return;
    const verdict = String(obj.verdict || obj.grade || obj.level || '').trim();
    const score = obj.score == null ? null : Number(obj.score);
    const note = String(obj.summary || obj.note || obj.detail || '').slice(0, 300);
    const source = String(obj.source || '').slice(0, 200);
    dims.push({ id, title, verdict, score: Number.isFinite(score) ? score : null, note, source });
  };
  const src = ctx || {};
  const overall = (Array.isArray(src.packs) && src.packs.length)
    ? overallGrade(src.packs.map((p) => ({ verdict: p.verdict, score: p.score })))
    : { grade: '', score: null };
  push('overall', '综合裁决', { verdict: src.grade || src.verdict || overall.grade, score: src.score != null ? src.score : overall.score });
  if (src.master && typeof src.master === 'object') {
    push('master', '九步定课', { verdict: src.master.verdict, score: src.master.score, summary: src.master.summary });
  }
  ['kesiDiagnosis', 'riskAudit', 'executionGuide', 'yingqi', 'multiChart', 'shenshaDetail', 'youshen', 'hourTable', 'generalTaboo', 'canonical'].forEach((k) => {
    if (src[k] != null) push(k, k, src[k]);
  });
  return dims;
}
/** 从 state.cache.lastReportCtx + 日详情上下文组装 KeArchive.create 需要的 entry */
function buildKeArchiveEntry() {
  const ctx = state.cache && state.cache.lastReportCtx;
  if (!ctx || !ctx.info) return null;
  const date = ctx.date || state.selectedDate;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) return null;
  const info = ctx.info;
  const gz = info.ganzhi || {};
  const ganzhi = {
    year: pillarName(gz.year), month: pillarName(gz.month),
    day: pillarName(gz.day), hour: pillarName(gz.hour) || '未指定时辰',
  };
  const packs = Array.isArray(ctx.packs) ? ctx.packs : [];
  const { grade, score } = overallGrade(packs.map((p) => ({ verdict: p.verdict, score: p.score })));
  const master = ctx.master && typeof ctx.master === 'object' ? ctx.master : null;
  const duanyuRaw = ctx.duanyu || (master && master.duanyu) || null;
  const duanyu = duanyuRaw && typeof duanyuRaw === 'object' ? duanyuRaw.text : duanyuRaw;
  const verdict = (master && String(master.verdict || '').trim()) ||
    packs.filter((p) => /凶|忌/.test(String(p.verdict || ''))).map((p) => p.verdict)[0] ||
    (packs[0] && packs[0].verdict) || grade || '';
  const evidence = [];
  packs.forEach((p) => {
    (Array.isArray(p.evidence) ? p.evidence.slice(0, 3) : []).forEach((e) => {
      evidence.push({ rule: e.ruleId || e.rule || '', reason: e.reason || '', source: e.source || e.sourceText || '' });
    });
  });
  return {
    // 稳定哈希已改为 date|affairId，同一天同事项多份会撞 id；这里显式给唯一 id
    id: `ka-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    title: `${date} · ${ctx.affairName || affairName(state.affairId) || '未命名日课'}`,
    date,
    affairId: state.affairId || '',
    affairName: ctx.affairName || affairName(state.affairId) || '',
    ganzhi,
    lunar: lunarText(info),
    verdict: String(verdict),
    score: Number.isFinite(Number(score)) ? Number(score) : null,
    grade: String(ctx.grade || (master && master.grade) || grade || ''),
    duanyu: String(duanyu || ''),
    dimensions: keDimensions(ctx),
    shichen: shichenText(ctx),
    zuoshan: String(state.profile.zuoshan || (ctx.profile && ctx.profile.zuoshan) || ''),
    birthCharts: state.cache.birthCharts || (state.cache.birthChart ? [state.cache.birthChart] : []),
    document: String(DOC_STATE && DOC_STATE.text ? DOC_STATE.text : ''),
    evidence: evidence.slice(0, 12),
    tags: [ctx.affairName || affairName(state.affairId)].filter(Boolean),
    note: '由「我的 → 日课档案 → 保存当前日课」留档',
  };
}

/** 档案卡片统计 */
function renderKeArchiveStats() {
  const box = $('#keArchiveStats');
  if (!box) return;
  const K = getKeArchive();
  if (!K) { box.innerHTML = '<div class="empty-state">档案引擎未加载，留档暂不可用；其余功能不受影响。</div>'; return; }
  let st;
  try { st = K.stats(keArchives); } catch (e) { console.warn('档案统计失败', e); box.innerHTML = '<div class="empty-state">档案统计暂不可用。</div>'; return; }
  const latest = st && st.latest && typeof st.latest === 'object' ? st.latest : null;
  const latestText = latest ? (latest.date || '') + (latest.title ? ' · ' + latest.title : '') : '—';
  box.innerHTML =
    `<div class="ka-stat"><span class="ka-stat__k">档案总数</span><span class="ka-stat__v">${esc(st && st.total != null ? st.total : 0)}</span></div>` +
    `<div class="ka-stat"><span class="ka-stat__k">最近留档</span><span class="ka-stat__v">${esc(latestText)}</span></div>`;
}
/** 事项筛选下拉（从档案实际事项汇总） */
function renderKeArchiveFilter() {
  const sel = $('#keArchiveAffairFilter');
  if (!sel) return;
  const affairs = [];
  keArchives.forEach((e) => {
    const a = String((e && e.affairName) || (e && e.affairId) || '').trim();
    if (a && !affairs.includes(a)) affairs.push(a);
  });
  const keep = sel.value;
  sel.innerHTML = '<option value="">全部事项</option>' + affairs.map((a) => `<option value="${esc(a)}">${esc(a)}</option>`).join('');
  sel.value = affairs.includes(keep) ? keep : '';
}
/** 档案列表（搜索 + 事项筛选；每条可展开看 Markdown、重命名、删除） */
function renderKeArchiveList() {
  const box = $('#keArchiveList');
  if (!box) return;
  const K = getKeArchive();
  if (!K || typeof K.search !== 'function') { box.innerHTML = '<div class="empty-state">档案引擎未加载，留档暂不可用。</div>'; return; }
  const kw = (($('#keArchiveSearchInput') || {}).value || '').trim();
  const affair = (($('#keArchiveAffairFilter') || {}).value || '').trim();
  let list;
  try {
    const r = K.search(keArchives, { keyword: kw });
    list = Array.isArray(r) ? r : (r && Array.isArray(r.list) ? r.list : []);
  } catch (e) { console.warn('档案搜索失败', e); list = keArchives.slice(); }
  // 事项筛选按显示名（affairName / affairId）匹配
  if (affair) list = list.filter((e) => String((e && e.affairName) || (e && e.affairId) || '') === affair);
  // 新档在前（稳定排序）
  list = list.slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  if (!list.length) {
    box.innerHTML = `<div class="empty-state">${keArchives.length ? '没有符合搜索/筛选条件的档案。' : '暂无档案。先在日详情查看一日，再点「保存当前日课」。'}</div>`;
    return;
  }
  box.innerHTML = list.map((e) => {
    const id = String(e.id || '');
    const expanded = state.ui.keArchiveOpenId === id;
    const grade = String(e.grade || e.verdict || '');
    const bad = /凶|忌|慎用/.test(grade);
    const meta = [e.date || '', e.affairName || e.affairId || '', e.ganzhi || ''].filter(Boolean).join(' · ');
    let body = '';
    if (expanded) {
      let md = '';
      try { md = typeof K.toMarkdown === 'function' ? K.toMarkdown(e) : ''; }
      catch (err) { console.warn('档案详情渲染失败', err); md = '详情渲染失败，请稍后重试。'; }
      body = '<div class="ka-item__body">' +
        `<pre class="ka-md">${esc(md)}</pre>` +
        '<div class="ka-item__ops">' +
          `<input type="text" value="${esc(e.title || '')}" data-ka-rename-input="${esc(id)}" placeholder="档案标题" aria-label="档案标题">` +
          `<button type="button" class="link-btn" data-ka-rename="${esc(id)}">重命名</button>` +
          `<button type="button" class="link-btn danger" data-ka-delete="${esc(id)}">删除</button>` +
        '</div></div>';
    }
    return `<div class="ka-item" data-ka-id="${esc(id)}">` +
      `<button type="button" class="ka-item__head" data-ka-toggle="${esc(id)}" aria-expanded="${expanded}">` +
        `<span class="ka-item__main"><span class="ka-item__title">${esc(e.title || e.date || '未命名日课')}</span>` +
        `<span class="ka-item__meta">${esc(meta)}</span></span>` +
        `<span class="ka-item__right">${grade ? `<span class="ka-grade ${bad ? 'ka-grade--bad' : ''}">${esc(grade)}</span>` : ''}` +
        `<span class="ka-item__caret">${expanded ? '▴' : '▾'}</span></span>` +
      `</button>${body}</div>`;
  }).join('');
}
function renderKeArchive() {
  renderKeArchiveStats();
  renderKeArchiveFilter();
  renderKeArchiveList();
  const notice = $('#keArchiveNotice');
  if (!notice) return;
  if (!getKeArchive()) {
    notice.textContent = '档案引擎未加载：留档、检索与导出暂不可用；已存档案不会被清除。';
    notice.hidden = false;
  } else {
    notice.hidden = true;
  }
}

/** 保存当前日课：从 lastReportCtx 组装 entry → KeArchive.add → localStorage */
function saveCurrentKeArchive() {
  const K = ENGINE.KeArchive;
  if (!K || typeof K.add !== 'function') { toast('档案引擎未加载，暂不能留档'); return; }
  const ctx = state.cache && state.cache.lastReportCtx;
  if (!ctx || !ctx.info) { toast('请先进入某日详情生成评估，再保存日课'); return; }
  const entry = buildKeArchiveEntry();
  if (!entry) { toast('日课上下文不完整，暂不能留档'); return; }
  if (typeof K.validate === 'function') {
    const v = K.validate(entry);
    if (v && v.ok === false) { toast('档案校验失败：' + (v.errors || []).join('；')); return; }
  }
  let out;
  try { out = K.add(keArchives, entry); }
  catch (e) { console.warn('保存日课档案失败', e); toast('保存失败：' + (e.message || String(e))); return; }
  keArchives = Array.isArray(out.list) ? out.list : keArchives;
  try {
    localStorage.setItem(KE_ARCHIVE_KEY, JSON.stringify(keArchives));
    persistKeArchives();
    renderKeArchive();
    toast('日课已留档（文化层留档）');
  } catch (e) {
    console.warn('日课档案写入 localStorage 失败', e);
    toast('保存失败：本机存储空间不足或被禁用');
  }
}
function persistKeArchives() {
  try { localStorage.setItem(KE_ARCHIVE_KEY, JSON.stringify(keArchives)); }
  catch (e) { console.warn('保存日课档案失败', e); }
}
/** 导出全部档案（KeArchive.exportJSON → Blob 下载） */
function exportKeArchives() {
  const K = ENGINE.KeArchive;
  if (!K || typeof K.exportJSON !== 'function') { toast('档案引擎未加载，暂不能导出'); return; }
  if (!keArchives.length) { toast('暂无档案可导出'); return; }
  try {
    const json = K.exportJSON(keArchives);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `日课档案_${fmtDate(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('档案已导出');
  } catch (e) { console.warn('导出档案失败', e); toast('导出失败：' + (e.message || String(e))); }
}

/** 取 Knowledge：未加载或索引未注入（stats 异常）时返回 null，由渲染层优雅降级 */
function getKnowledge() {
  const K = ENGINE && ENGINE.Knowledge;
  if (!K || typeof K !== 'object' || typeof K.stats !== 'function') return null;
  return K;
}
function renderKnowledgeStats() {
  const box = $('#knowledgeStats');
  if (!box) return;
  const K = getKnowledge();
  if (!K || typeof K.stats !== 'function') { box.innerHTML = '<div class="empty-state">知识引擎或索引未加载，知识中心暂不可用；其余功能不受影响。</div>'; return; }
  let st;
  try { st = K.stats(); } catch (e) { console.warn('知识统计失败', e); box.innerHTML = '<div class="empty-state">索引统计暂不可用。</div>'; return; }
  box.innerHTML =
    `<div class="kc-stat"><span class="kc-stat__k">文档条目</span><span class="kc-stat__v">${esc(st && st.total != null ? st.total : 0)}</span></div>` +
    `<div class="kc-stat"><span class="kc-stat__k">主题数</span><span class="kc-stat__v">${esc(st && st.topics != null ? st.topics : 0)}</span></div>`;
}
/** 主题 tab（全部 + 各主题，含条目数） */
function renderKnowledgeTopics() {
  const box = $('#knowledgeTopics');
  if (!box) return;
  const K = getKnowledge();
  if (!K || typeof K.topics !== 'function') { box.hidden = true; return; }
  let topics;
  try { topics = K.topics(); } catch (e) { console.warn('主题读取失败', e); box.hidden = true; return; }
  if (!Array.isArray(topics) || !topics.length) { box.hidden = true; return; }
  const cur = state.ui.knowledgeTopic || '';
  const html = [{ topic: '', count: (K.stats && typeof K.stats === 'function' ? (() => { try { return K.stats().total; } catch (_) { return ''; } })() : '') }]
    .concat(topics)
    .map((t) => {
      const key = String(t.topic || '');
      const active = cur === key;
      return `<button type="button" class="kc-topic ${active ? 'is-active' : ''}" data-kc-topic="${esc(key)}" role="tab" aria-selected="${active}">${esc(key || '全部')}<span class="kc-topic__count">${esc(t.count != null ? t.count : '')}</span></button>`;
    }).join('');
  box.innerHTML = html;
  box.hidden = false;
}
/** 渲染命中文档列表（标题 / 主题 / 摘要 / 文件路径；点击展开摘要与路径） */
function renderKnowledgeHits(list, heading) {
  const box = $('#knowledgeResult');
  if (!box) return;
  if (!Array.isArray(list) || !list.length) {
    box.innerHTML = '<div class="empty-state">' + esc(heading || '没有匹配的文档。') + '</div>';
    return;
  }
  box.innerHTML = (heading ? `<p class="hint" style="margin:0 0 6px">${esc(heading)}</p>` : '') + list.map((it) => {
    const id = String(it.id || '');
    const expanded = state.ui.knowledgeOpenId === id;
    const topic = String(it.topic || '');
    const body = expanded
      ? '<div class="kc-hit__body">' +
          `<p class="kc-hit__summary">${esc(it.summary || '（无摘要）')}</p>` +
          `<span class="kc-hit__path">文件路径：${esc(it.file || '—')}</span>` +
          '<p class="kc-hit__note">APP 内仅展示索引与摘要，不读取 md 原文；完整文档见项目 docs/ 目录。</p>' +
        '</div>'
      : '';
    return `<div class="kc-hit" data-kc-id="${esc(id)}">` +
      `<button type="button" class="kc-hit__head" data-kc-toggle="${esc(id)}" aria-expanded="${expanded}">` +
        `<span class="kc-hit__main"><span class="kc-hit__title">${esc(it.title || id)}</span>` +
        (topic ? `<span class="kc-hit__topic">${esc(topic)}</span>` : '') +
        `<span class="kc-hit__path">${esc(it.file || '')}</span></span>` +
        `<span class="kc-hit__caret">${expanded ? '▴' : '▾'}</span>` +
      `</button>${body}</div>`;
  }).join('');
}
/** 搜索框有关键词时走 Knowledge.search，否则按当前主题 tab 浏览 */
function renderKnowledgeResult() {
  const K = getKnowledge();
  const box = $('#knowledgeResult');
  const input = $('#knowledgeSearchInput');
  if (!box) return;
  if (!K) { box.innerHTML = '<div class="empty-state">知识引擎或索引未加载，知识中心暂不可用。</div>'; return; }
  const q = String((input && input.value) || '').trim();
  if (q) {
    try {
      const r = K.search(q);
      const list = r && Array.isArray(r.results) ? r.results : [];
      renderKnowledgeHits(list, `搜索「${q}」：${r && r.total != null ? r.total : list.length} 条命中`);
    } catch (e) {
      console.warn('知识搜索失败', e);
      box.innerHTML = '<div class="empty-state">检索失败，请稍后重试。</div>';
    }
    return;
  }
  const topic = state.ui.knowledgeTopic || '';
  try {
    const list = typeof K.byTopic === 'function' ? K.byTopic(topic) : [];
    renderKnowledgeHits(list, topic ? `主题「${topic}」` : '');
  } catch (e) {
    console.warn('主题浏览失败', e);
    box.innerHTML = '<div class="empty-state">主题浏览失败，请稍后重试。</div>';
  }
}
function renderKnowledge() {
  renderKnowledgeStats();
  renderKnowledgeTopics();
  renderKnowledgeResult();
}

/* ------------------------------------------------------------------ 事件绑定（集中） */

/* ------------------------------------------------------------------ 小六壬（民间占法·非择日）· 独立隔离卡
 * 严格隔离：本节所有函数只读写 #xlrsCard 内的 DOM 与 ENGINE.Xiaoliuren，
 * 结果只写入 #xlrsResult / state.ui.xlrsLast（纯界面态），绝不进入
 * state.cache / packResults / 评分 / 大师定课 / 仪表盘 / 报告 / 文书 / 断语 / 推荐 / 应期。 */
const XLRS_DISCLAIMER = '民间占法，《协纪辩方书》不载，与大六壬（三式之一）无关，不属于本 APP 择日体系，仅供民俗文化了解，不构成现实决策依据';

/** 取小六壬引擎：接口不全一律返回 null，由本卡走优雅降级，绝不影响其余模块 */
function getXiaoliuren() {
  const X = ENGINE && ENGINE.Xiaoliuren;
  if (!X || typeof X !== 'object') return null;
  if (typeof X.paiPan !== 'function' || typeof X.interpret !== 'function') return null;
  return X;
}

/** 边界说明：优先引擎 boundaryNote()，异常或缺失回落固定声明 */
function xlrsBoundary(X, specific) {
  const parts = [];
  if (specific) parts.push(String(specific));
  if (X && typeof X.boundaryNote === 'function') {
    try {
      const b = X.boundaryNote();
      if (b && String(b).trim()) parts.push(String(b).trim());
    } catch (e) { console.warn('小六壬边界说明读取失败（用固定声明）', e); }
  }
  if (!parts.length) parts.push(XLRS_DISCLAIMER);
  return parts.filter((v, i, a) => a.indexOf(v) === i).join('　');
}

/** 惰性注入数据：fetch data/xiaoliuren-tables.json → ENGINE.Xiaoliuren.loadData(data) */
async function ensureXiaoliurenLoaded() {
  if (state.ui.xlrsLoaded) return true;
  const X = getXiaoliuren();
  if (!X) return false;
  if (state.ui.xlrsLoading) return false;
  state.ui.xlrsLoading = true;
  try {
    const data = await fetchJson('data/xiaoliuren-tables.json');
    if (typeof X.loadData === 'function') X.loadData(data);
    state.ui.xlrsLoaded = true;
    return true;
  } catch (e) {
    console.warn('小六壬数据注入失败（本卡显示占位）', e);
    return false;
  } finally {
    state.ui.xlrsLoading = false;
  }
}

/** 单个六神（日宫/时宫）：名称 + 五行 + 吉凶 + 释义 + boundary */
function xlrsGodHtml(god, X) {
  if (!god || typeof god !== 'object') return '';
  const name = esc(god.name || '—');
  const element = esc(god.element || '');
  const verdict = esc(god.verdict || '');
  const meaning = esc(god.meaning || '');
  const shen = esc(god.shen || '');
  const verse = esc(god.verse || '');
  const nums = Array.isArray(god.numbers) && god.numbers.length ? esc(god.numbers.join('、')) : '';
  const boundary = esc(xlrsBoundary(X, god.boundary || god.note));
  return '<div class="xlrs-god">' +
    '<div class="xlrs-god__head">' +
      '<span class="xlrs-god__name">' + name + '</span>' +
      (element ? '<span class="xlrs-god__element">五行：' + element + '</span>' : '') +
      (shen ? '<span class="xlrs-god__element">六神：' + shen + '</span>' : '') +
      (verdict ? '<span class="xlrs-god__verdict">' + verdict + '</span>' : '') +
    '</div>' +
    (meaning ? '<p class="xlrs-god__meaning">' + meaning + '</p>' : '') +
    (verse ? '<p class="xlrs-god__verse">断辞：' + verse + '</p>' : '') +
    (nums ? '<p class="xlrs-god__nums">应期数理：' + nums + '</p>' : '') +
    '<span class="xlrs-boundary">边界：' + boundary + '</span>' +
  '</div>';
}

/** chain 渲染：兼容字符串、字符串数组、节点数组 */
function xlrsChainHtml(chain) {
  if (chain == null) return '';
  const nodes = Array.isArray(chain)
    ? chain.map((x) => (x && typeof x === 'object' ? (x.name || x.label || x.text || x.god || '') : x))
    : [chain];
  const list = nodes.filter((x) => x !== '' && x != null).map((x) => String(x));
  if (!list.length) return '';
  return '<div class="xlrs-chain">' + list.map((n, i) =>
    (i ? '<span class="xlrs-chain__arrow" aria-hidden="true">→</span>' : '') +
    '<span class="xlrs-chain__node">' + esc(n) + '</span>'
  ).join('') + '</div>';
}

/** 结果写入本卡唯一容器；不入任何择日模块 */
function xlrsShow(html) {
  const box = $('#xlrsResult');
  if (!box) return;
  box.innerHTML = html;
  state.ui.xlrsLast = html;
}

/** 诸葛亮行军课：采用当前时辰并自动带入当前农历月、日 */
function fillXlrsNow() {
  const now = new Date();
  const zhi = currentShichenZhi(now);
  const hourEl = $('#xlrsHour'); if (hourEl) hourEl.value = zhi;
  try {
    const info = getDayInfo(fmtDate(now));
    const lm = info && info.lunar && Math.abs(Number(info.lunar.month) || 0);
    const ld = info && info.lunar && Number(info.lunar.day) || 0;
    if (lm >= 1 && lm <= 12) { const el = $('#xlrsMonth'); if (el) el.value = lm; }
    if (ld >= 1 && ld <= 30) { const el = $('#xlrsDay'); if (el) el.value = ld; }
  } catch (e) { /* 历法不可用时至少填时辰 */ }
  const hint = $('#xlrsAutoNote');
  if (hint) hint.textContent = `已带入当前时辰「${zhi}」及农历 ${$('#xlrsMonth') ? $('#xlrsMonth').value : '—'}月${$('#xlrsDay') ? $('#xlrsDay').value : '—'}日，可直接点「掐指一算」。`;
}

/** 掐指一算：读输入 → paiPan → interpret → 仅本卡展示；引擎/数据缺失优雅降级 */
async function runXiaoliuren() {
  const X = getXiaoliuren();
  if (!X) {
    xlrsShow('<div class="empty-state">小六壬引擎尚未加载或缺失（将由独立引擎提供），本占法暂不可用；其余功能不受影响。</div>');
    return;
  }
  const ok = await ensureXiaoliurenLoaded();
  if (!ok) {
    xlrsShow('<div class="empty-state">小六壬数据表（data/xiaoliuren-tables.json）缺失或引擎未就绪，本占法暂不可用；其余功能不受影响。</div>');
    return;
  }

  const monthRaw = $('#xlrsMonth') ? $('#xlrsMonth').value : '';
  const dayRaw = $('#xlrsDay') ? $('#xlrsDay').value : '';
  const hourZhi = $('#xlrsHour') ? $('#xlrsHour').value : '';
  const question = $('#xlrsQuestion') ? String($('#xlrsQuestion').value || '').trim() : '';
  const lunarMonth = Number(monthRaw), lunarDay = Number(dayRaw);
  if (!Number.isInteger(lunarMonth) || lunarMonth < 1 || lunarMonth > 12 ||
      !Number.isInteger(lunarDay) || lunarDay < 1 || lunarDay > 30 || !hourZhi) {
    xlrsShow('<div class="empty-state">请填写农历月（1-12）、农历日（1-30）并选择时辰后再掐指。</div>');
    return;
  }

  let result, interp;
  try { result = X.paiPan({ lunarMonth, lunarDay, hourZhi }); state.ui.xlrsResultLast = result; }
  catch (e) { console.warn('小六壬排盘失败', e); xlrsShow('<div class="empty-state">排盘失败，可能输入超出引擎支持范围；请核对后重试。</div>'); return; }
  if (!result || typeof result !== 'object') {
    xlrsShow('<div class="empty-state">排盘未返回结果，请核对输入后重试。</div>');
    return;
  }
  try { interp = X.interpret(result, question); }
  catch (e) { console.warn('小六壬断语生成失败（保留排盘结果）', e); interp = null; }

  const dayGodHtml = xlrsGodHtml(result.dayGod, X);
  const hourGodHtml = xlrsGodHtml(result.hourGod, X);
  const chainHtml = xlrsChainHtml(result.chain);
  const summary = esc(result.summary || '');
  const text = esc(interp && interp.text ? interp.text : '');
  const resultBoundary = esc(xlrsBoundary(X, result.boundary || result.note));
  const interpBoundary = esc(xlrsBoundary(X, interp && (interp.boundary || interp.note)));
  const parts = [];

  if (dayGodHtml || hourGodHtml) {
    parts.push('<section class="xlrs-section"><h4 class="xlrs-section__title">日宫 / 时宫六神</h4><div class="xlrs-gods">' + dayGodHtml + hourGodHtml + '</div></section>');
  }
  if (chainHtml) {
    parts.push('<section class="xlrs-section"><h4 class="xlrs-section__title">六神链（落宫顺序）</h4>' + chainHtml +
      '<span class="xlrs-boundary">边界：' + resultBoundary + '</span></section>');
  }
  if (summary) {
    parts.push('<section class="xlrs-section"><h4 class="xlrs-section__title">小结</h4><p class="xlrs-summary">' + summary + '</p>' +
      '<span class="xlrs-boundary">边界：' + resultBoundary + '</span></section>');
  }
  // 源流与别名：六壬时课/马前课/诸葛，并如实说明李淳风署名无据
  if (result && (Array.isArray(result.aliases) && result.aliases.length || result.origin)) {
    const aliasTxt = Array.isArray(result.aliases) && result.aliases.length ? esc(result.aliases.join('、')) : '';
    const o = result.origin || {};
    parts.push('<section class="xlrs-section"><h4 class="xlrs-section__title">源流与别名</h4>' +
      (o.primaryName ? '<p class="xlrs-god__nums">' + esc(o.primaryName) + '</p>' : '') +
      (aliasTxt ? '<p class="xlrs-god__meaning">别名：' + aliasTxt + '</p>' : '') +
      (o.attribution ? '<p class="xlrs-god__meaning">' + esc(o.attribution) + '</p>' : '') +
      (o.liChunfengCheck ? '<p class="xlrs-god__verse">' + esc(o.liChunfengCheck) + '</p>' : '') +
      (o.classicStatus ? '<p class="xlrs-god__meaning">' + esc(o.classicStatus) + '</p>' : '') +
      '</section>');
  }
  if (text) {
    parts.push('<section class="xlrs-section"><h4 class="xlrs-section__title">断语' + (question ? '（所问：' + esc(question) + '）' : '') + '</h4>' +
      '<p class="xlrs-interpret">' + text + '</p>' +
      '<span class="xlrs-boundary">边界：' + interpBoundary + '</span></section>');
  }
  if (!parts.length) {
    parts.push('<div class="empty-state">引擎返回结果为空，无内容可展示。</div>');
  }
  // 免责声明已在卡片顶部静态展示一条（#xlrsCard .xlrs-disclaimer），此处不再重复追加，
  // 结果各条目自身也带「边界：…」，避免算完后出现两/三条相同声明。
  xlrsShow(parts.join(''));
  // 首行判词 + 完整解读：小六壬三宫落定后的民俗结论
  try {
    const box = $('#xlrsResult');
    if (box) box.insertAdjacentHTML('afterbegin', deepReadingHtml('xiaoliuren', result, false));
    prependVerdictLine($('#xlrsResult'), result && result.verdict, null, result && result.combo, statementOf('xiaoliuren', result));
  } catch (e) { /* 不影响结果 */ }
}

/** 数字起卦：取三数从大安顺数，末宫为判断宫（与月日时法并列、不混用） */
async function runXiaoliurenNumbers() {
  const X = getXiaoliuren();
  if (!X || typeof X.paiPanByNumbers !== 'function') {
    xlrsShow('<div class="empty-state">数字起卦引擎未就绪（当前引擎版本不含此法），请稍后重试。</div>');
    return;
  }
  if (!(await ensureXiaoliurenLoaded())) {
    xlrsShow('<div class="empty-state">小六壬数据表缺失或引擎未就绪，本占法暂不可用。</div>');
    return;
  }
  const ns = ['xlrsN1', 'xlrsN2', 'xlrsN3'].map((id) => Number((document.getElementById(id) || {}).value));
  if (ns.some((n) => !Number.isInteger(n) || n < 1)) {
    xlrsShow('<div class="empty-state">请填写三个正整数（如 5、6、7）后再起卦。</div>');
    return;
  }
  try {
    const r = X.paiPanByNumbers(ns);
    const g = r.finalGod;
    const parts = [
      '<section class="xlrs-section"><h4 class="xlrs-section__title">数字起卦·三宫</h4>' + xlrsChainHtml(r.chain) +
      '<p class="xlrs-summary">' + esc(r.summary) + '</p><span class="xlrs-boundary">边界：' + esc(xlrsBoundary(X, r.boundary)) + '</span></section>',
      '<section class="xlrs-section"><h4 class="xlrs-section__title">判断宫</h4>' + xlrsGodHtml(g, X) + '</section>',
    ];
    if (r.shenDetail) {
      parts.push('<section class="xlrs-section"><h4 class="xlrs-section__title">六神取象</h4><p class="xlrs-god__meaning">' +
        esc(r.shenDetail.name) + '（' + esc(r.shenDetail.element) + '）：' + esc(r.shenDetail.meaning) + '</p></section>');
    }
    parts.push('<section class="xlrs-section"><h4 class="xlrs-section__title">起法说明</h4><p class="xlrs-god__meaning">' + esc(r.note) + '</p></section>');
    xlrsShow(parts.join(''));
    try { prependVerdictLine($('#xlrsResult'), r.verdict, null, g.shen ? '六神：' + g.shen : '', statementOf('xiaoliuren', r)); } catch (e) { /* 不影响 */ }
  } catch (e) {
    console.warn('数字起卦失败', e);
    xlrsShow('<div class="empty-state">起卦失败：' + esc(e && e.message ? e.message : String(e)) + '</div>');
  }
}

/* ---------- 三式独立模块：自带日期/时辰输入，引擎直算，不依赖择日向导 ---------- */
function sanshiDateOf(prefix) {
  const el = $(`#${prefix}Date`);
  return (el && el.value) || fmtDate(new Date());
}
function sanshiTermOf(dateStr) {
  const info = getDayInfo(dateStr);
  const jq = info && info.jieqi;
  return jq ? (typeof jq === 'string' ? jq : (jq.name || '冬至')) : '冬至';
}
function renderSanshiStandalone(box, module, pan, extraHtml) {
  const PR = ENGINE.PlainReading;
  let deep = '';
  try { if (PR && typeof PR.deepReading === 'function') deep = deepReadingHtml(module, pan); } catch (e) { /* 不影响 */ }
  let directionHtml = '';
  if (module === 'qimen' && ENGINE.QimenDirection && DATA.qimenShigan) {
    try {
      const dr = ENGINE.QimenDirection.judgeDirections(pan, DATA.qimenShigan);
      if (dr.known) {
        directionHtml = `<details class="card" open><summary class="card__title">方位吉凶综合研判 <small>最佳：${esc(dr.best ? dr.best.fang : '—')} · 最忌：${esc(dr.worst ? dr.worst.fang : '—')}</small></summary>` +
          `<div class="tool-card__body"><p class="hint">${esc(dr.summary)}</p>` +
          `<ul>${dr.list.map(x=>`<li><b>${esc(x.fang)}</b> <span class="tag ${x.usable?'tag--good':'tag--bad'}">${esc(x.grade)}</span>：${esc(x.reason)}。${esc(x.advice)}</li>`).join('')}</ul>` +
          `<p class="zw-source">${esc(dr.boundary)}</p></div></details>`;
        try { pan.directionSummary = dr.summary; } catch (e) { /* 只读盘跳过 */ }
      }
    } catch (e) { /* 不影响主结果 */ }
  }
  let shiganHtml = '';
  if (module === 'qimen' && ENGINE.QimenShigan && DATA.qimenShigan) {
    try {
      const sg = ENGINE.QimenShigan.shiGanKeYing(pan, DATA.qimenShigan);
      if (sg.known) {
        try { pan.shiganSummary = sg.summary; } catch (e) { /* 只读盘则跳过 */ }
        shiganHtml = `<details class="card"><summary class="card__title">十干克应·九宫格局 <small>吉象${sg.good.length}宫 · 凶象${sg.bad.length}宫</small></summary>` +
        `<div class="tool-card__body"><ul>${sg.list.map(x=>`<li><b>第${x.gong}宫 ${esc(x.name)}</b>（天${x.tianGan}/地${x.diGan}）：${esc(x.text)}</li>`).join('')}</ul>` +
        `<p class="hint">${esc(sg.summary)}</p><p class="zw-source">${esc(sg.source)}</p></div></details>`;
      }
    } catch (e) { /* 不影响主结果 */ }
  }
  let bifaHtml = '';
  if (module === 'liuren' && ENGINE.BifaMatch && DATA.bifaData && Array.isArray(DATA.bifaData.laws)) {
    try {
      const bm = ENGINE.BifaMatch.matchBifa(pan, DATA.bifaData.laws);
      if (bm.known) bifaHtml = `<details class="card"><summary class="card__title">毕法赋命中 <small>可严格判定 ${bm.hits.length} 法 · 其余 ${bm.undecided} 法待考</small></summary>` +
        `<div class="tool-card__body">${bm.hits.length ? '<ul>' + bm.hits.map(h=>`<li><b>${h.n}. ${esc(h.text)}</b> — ${esc(h.why)}</li>`).join('') + '</ul>' : '<p class="hint">本次课盘未命中可严格判定的条目。</p>'}` +
        `<p class="hint">${esc(bm.note)}</p><p class="zw-source">${esc(bm.source)}</p></div></details>`;
    } catch (e) { /* 不影响主结果 */ }
  }
  box.innerHTML = deep + (extraHtml || '') + directionHtml + shiganHtml + bifaHtml +
    `<div class="sanshi-pan"><pre class="sanshi-pan__raw">${esc(pan.summary || JSON.stringify(pan, null, 1).slice(0, 1200))}</pre></div>` +
    (pan.boundary ? `<p class="zw-source">${esc(pan.boundary)}</p>` : '');
}
function runLiurenStandalone() {
  const box = $('#liurenStandaloneResult'); if (!box) return;
  const L = ENGINE.Liuren;
  if (!L || typeof L.paipan !== 'function') { box.innerHTML = '<div class="empty-state">六壬引擎未就绪。</div>'; return; }
  const dateStr = sanshiDateOf('liuren');
  const hour = Number(($('#liurenHour') || {}).value || 12);
  const d = parseDate(dateStr), term = sanshiTermOf(dateStr);
  try {
    const pan = L.paipan({ year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), hour, termName: term });
    state.ui.liurenStandaloneLast = pan;
    const res = (typeof L.evaluateLiuren === 'function') ? L.evaluateLiuren(pan, '独立起课') : null;
    renderSanshiStandalone(box, 'liuren', pan, res ? `<p class="sanshi-eval__summary">${esc(res.summary || '')}（${esc(res.verdict || '')}）</p>` : '');
  } catch (e) { box.innerHTML = '<div class="empty-state">起课失败：' + esc(e.message || String(e)) + '</div>'; }
}
function runQimenStandalone() {
  const box = $('#qimenStandaloneResult'); if (!box) return;
  const X = ENGINE.Qimen;
  if (!X || typeof X.paiPan !== 'function') { box.innerHTML = '<div class="empty-state">奇门引擎未就绪。</div>'; return; }
  const dateStr = sanshiDateOf('qimen');
  const hour = Number(($('#qimenHour') || {}).value || 2);
  const d = parseDate(dateStr), term = sanshiTermOf(dateStr);
  try {
    const pan = X.paiPan({ termName: term, year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), hour });
    state.ui.qimenStandaloneLast = pan;
    let wubuyuHtml = '';
    try {
      const QW = ENGINE.QimenWubuyu;
      if (pan.wuBuYu || pan.sanQiRuMu) {
        const w = pan.wuBuYu || {}, s = pan.sanQiRuMu || {};
        wubuyuHtml = `<details class="card"><summary class="card__title">格局忌讳 <small>五不遇时${w.hit ? '· 命中' : '· 不犯'} / 三奇入墓${s.hit ? '· 命中' : '· 不犯'}</small></summary>` +
          `<div class="tool-card__body"><ul>` +
          `<li><b>五不遇时</b>：${esc(w.note || '')}${w.hit ? '（忌举事）' : ''}</li>` +
          `<li><b>三奇入墓</b>：${esc(s.note || '')}${s.hit ? '（忌谋为）' : ''}</li>` +
          `</ul>${QW && typeof QW.boundaryNote === 'function' ? `<p class="zw-source">${esc(QW.boundaryNote())}</p>` : ''}</div></details>`;
      }
    } catch (e) { /* 不影响主盘 */ }
    let methodsHtml = '';
    try { methodsHtml = qimenMethodsHtml({ year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), hour, termName: term }); } catch (e) { /* 不影响主盘 */ }
    renderSanshiStandalone(box, 'qimen', pan, wubuyuHtml + methodsHtml);
  } catch (e) { box.innerHTML = '<div class="empty-state">起局失败：' + esc(e.message || String(e)) + '</div>'; }
}
function runTaiyiStandalone() {
  const box = $('#taiyiStandaloneResult'); if (!box) return;
  const T = ENGINE.Taiyi;
  if (!T || typeof T.paipan !== 'function') { box.innerHTML = '<div class="empty-state">太乙引擎未就绪。</div>'; return; }
  const dateStr = sanshiDateOf('taiyi');
  const d = parseDate(dateStr);
  const hourSel = $('#taiyiHour');
  const hourVal = hourSel ? Number(hourSel.value) || 8 : 8;
  try {
    const pan = T.paipan({ year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), hour: hourVal });
    state.ui.taiyiStandaloneLast = pan;
    const res = (typeof T.evaluateTaiyi === 'function') ? T.evaluateTaiyi(pan, '独立起局') : null;
    let classicHtml = '';
    try {
      const C = ENGINE.TaiyiClassic;
      if (C && typeof C.juOfYear === 'function') {
        const yang = C.juOfYear(d.getFullYear(), '阳'), yin = C.juOfYear(d.getFullYear(), '阴');
        const rowHtml = (o) => {
          if (!o || !o.row) return '';
          const ZS = ENGINE.TaiyiZhuShi || {};
          const g = o.row.taibiGong;
          const gzs = (ZS.JIU_GONG_ZHU && ZS.JIU_GONG_ZHU[g]) || null;
          const tmZs = ZS.SHEN16_ZHU && ZS.SHEN16_ZHU[o.row.tianMu] ? `｜天目${o.row.tianMu}：${esc(ZS.SHEN16_ZHU[o.row.tianMu])}` : '';
          const keZs = ZS.SHEN16_ZHU && ZS.SHEN16_ZHU[o.row.keMu] ? `｜始击${o.row.keMu}：${esc(ZS.SHEN16_ZHU[o.row.keMu])}` : '';
          const gongZs = gzs ? `｜${g}宫（${esc(gzs.gua)}）主${esc(gzs.zhou)}：${esc(gzs.zhan)}${gzs.te ? '｜' + esc(gzs.te) : ''}` : '';
          return `<li><b>${o.dun}遁</b>：积${o.jinian}筭，周余${o.zhouYu}，第${o.ju}局，太乙${o.row.taibiGong}宫｜天目${o.row.tianMu}｜主算${o.row.zhuSuan}｜客目${o.row.keMu}｜客算${o.row.keSuan}｜计神${o.row.jiShen}${gongZs}${tmZs}${keZs}</li>`;
        };
        classicHtml = `<details class="card"><summary class="card__title">金镜式经·四库本立成起局 <small>阳/阴遁并列 · 原文可严格计算</small></summary>` +
          `<div class="tool-card__body"><ul>${rowHtml(yang)}${rowHtml(yin)}</ul>` +
          `<p class="hint">${esc(yang && yang.note || '')}</p>` +
          ((ENGINE.TaiyiZhuShi && ENGINE.TaiyiZhuShi.JIU_GONG_CHAYI) ? `<p class="hint">${esc(ENGINE.TaiyiZhuShi.JIU_GONG_CHAYI)}</p>` : '') +
          `<p class="zw-source">${esc(yang && yang.source || '')}｜${esc(C.boundaryNote())}</p></div></details>`;
        // 太乙典籍细断（阴阳和/主客算/主客相关/四势书/秘书格局，均来自 pan.classic）
        const cl = pan.classic || {};
        const su = cl.suan || {}, he = cl.he || {}, zk = cl.zhuke || {}, mj = cl.mishuGeju || {};
        const suanItems = ['guDan','duoShao','changDuan','sanCai','eHui','neiGong','suoZhu','wuYin']
          .filter(k => su[k] && su[k].note).map(k => `<li><b>${esc(k)}</b>：${esc(su[k].note)}${su[k].win ? '（' + esc(su[k].win) + '）' : ''}</li>`).join('');
        // 五将发不发（卷四·推五将发不发）：始击无掩击、文昌无囚迫、主客大小将无相关
        let jfHtml = '';
        if (mj.patterns) {
          const bad = mj.patterns.filter(p => /掩|击|迫|囚|關|关/.test(p.name || ''));
          jfHtml = bad.length
            ? `<li><b>五将发不发</b>：不发（${esc(bad.map(p => p.name).join('、'))}）——三门不具不可出兵，五将不发不可临战（卷四）</li>`
            : `<li><b>五将发不发</b>：发（始击无掩击、文昌无囚迫、主客大小将无相关）</li>`;
        }
        const detailBits = [
          he.known ? `<li><b>阴阳和</b>：${esc(he.verdict || he.relation || '')} ${esc(he.note || '')}</li>` : '',
          zk && zk.neiWai && zk.neiWai.known ? `<li><b>主客相关·内外宫</b>：${esc(zk.neiWai.note)}</li>` : '',
          mj.patterns && mj.patterns.length ? `<li><b>《太乙秘书》格局</b>：${esc(mj.patterns.map(p=>p.name).join('、'))}——${esc(mj.note || '')}</li>` : '',
          cl.geju && cl.geju.known ? `<li><b>四势书格局</b>：${esc(cl.geju.note || cl.geju.name || '')}</li>` : '',
          jfHtml
        ].filter(Boolean).join('');
        if (suanItems || detailBits) {
          classicHtml += `<details class="card"><summary class="card__title">太乙典籍细断 <small>阴阳和 / 主客算 / 五将发不发 / 秘书格局</small></summary>` +
            `<div class="tool-card__body"><ul>${detailBits}${suanItems}</ul>` +
            `<p class="zw-source">${esc(cl.boundary || '')}</p></div></details>`;
        }
      }
      // 卷一积算口径（开元十二年1937281基准，逐级约360/72/24/3 + 卷二宫序），与卷三31001异说并列
      const TS = ENGINE.TaiyiSuiji;
      if (TS && typeof TS.suijiOf === 'function') {
        const sj = TS.suijiOf(d.getFullYear());
        if (sj.known) classicHtml += `<details class="card"><summary class="card__title">太乙岁计·卷一积算 <small>${esc(sj.gua + sj.gong + '宫')} · 与卷三31001异说并列</small></summary>` +
          `<div class="tool-card__body"><p>${esc(sj.summary)}</p>` +
          `<ul>${sj.steps.map(x=>`<li><b>${esc(x.label)}</b>（${esc(x.expr)}）：${esc(x.value)}</li>`).join('')}</ul>` +
          `<p class="hint">卷二宫序：一乾、二离、三艮、四震、六兑、七坤、八坎、九巽（与洛书后天方位数不同，一宫在乾）。</p>` +
          (TS.SCALES_NOTE ? `<p class="hint"><b>四计口径</b>：${TS.SCALES_NOTE.scales.map(x=>x.name+'（'+x.status+'）').join('、')}。${esc(TS.SCALES_NOTE.note)}</p>` : '') +
          `<p class="zw-source">${esc(sj.source)}｜${esc(TS.SCALES_NOTE && TS.SCALES_NOTE.source || '')}｜${esc(sj.boundary)}</p></div></details>`;
      }
      // 时计（冬夏二至后）：卷一「推冬夏二至以後太乙所在法」，二至用现代天文定气
      if (TS && typeof TS.shiJiOf === 'function') {
        const sjt = TS.shiJiOf(d.getFullYear(), d.getMonth() + 1, d.getDate(), hourVal);
        if (sjt.known) classicHtml += `<details class="card"><summary class="card__title">太乙时计·冬夏二至后 <small>${esc(sjt.dun)} · ${esc(sjt.gua + sjt.gong + '宫')} · 计神${esc(sjt.jiShen)} · 三时一移</small></summary>` +
          `<div class="tool-card__body"><p>${esc(sjt.summary)}</p>` +
          `<ul>${sjt.steps.map(x=>`<li><b>${esc(x.label)}</b>（${esc(x.expr)}）：${esc(x.value)}</li>`).join('')}</ul>` +
          `<p class="hint">卷一另载月计（积月=积年×章月8726÷章岁657）与日计（积日=积月×月法2447÷日法49）条文，但其常数与原书天监三年自举例不合，疑传抄之误，按「不臆造」暂不落数值。</p>` +
          `<p class="zw-source">${esc(sjt.source)}</p><p class="hint">${esc(sjt.boundary)}</p></div></details>`;
      }
      // 诸基太乙（卷五）：君臣民基/五福/大游/小游/四神/天乙/直符
      const TJ = ENGINE.TaiyiJi;
      if (TJ && typeof TJ.allOf === 'function') {
        const ja = TJ.allOf(d.getFullYear());
        if (ja.known) {
          const jiRows = ja.items.map((x) => `<li><b>${esc(x.name)}</b>：${esc(x.summary)}</li>`).join('');
          classicHtml += `<details class="card"><summary class="card__title">诸基太乙·卷五 <small>君臣民基 / 五福 / 大游 / 小游 / 四神 / 天乙 / 直符</small></summary>` +
            `<div class="tool-card__body"><ul>${jiRows}</ul>` +
            `<p class="hint">君臣民基用甲寅上元积285,011（近元611，去360同余）；五福/大游用甲寅积13,331；小游/四神/天乙/直符用演纪甲子积3,361——三套积年体系并列。五福开元十二年自例「辽东十一年」已复核吻合。</p>` +
            `<p class="zw-source">${esc(ja.source)}｜${esc(ja.boundary)}</p></div></details>`;
        }
      }
      // 八门直使（卷一/卷十）：岁计直门（自例724开门/754休门）+ 时计直门（二至起门30时一移）
      const TM = ENGINE.TaiyiMen;
      if (TM && typeof TM.suiMenOf === 'function') {
        const sm = TM.suiMenOf(d.getFullYear());
        const bits = [];
        if (sm.known) bits.push(`<li><b>岁计八门直使</b>：${esc(sm.summary)}</li>`);
        if (typeof TM.youMenOf === 'function') {
          const ym = TM.youMenOf(d.getFullYear());
          if (ym.known) bits.push(`<li><b>小游系直门（卷四三门具用）</b>：${esc(ym.summary)}</li>`);
        }
        if (typeof TM.shiMenOf === 'function') {
          const shm = TM.shiMenOf(d.getFullYear(), d.getMonth() + 1, d.getDate(), hourVal);
          if (shm.known) bits.push(`<li><b>时计所直门</b>：${esc(shm.summary)}</li>`);
          if (typeof TM.zhangLiangMen === 'function') {
            const zl = TM.zhangLiangMen(d.getFullYear(), d.getMonth() + 1, d.getDate(), hourVal);
            if (zl.known) bits.push(`<li><b>张良旧法对照</b>：${esc(zl.summary)}</li>`);
          }
        }
        if (bits.length) {
          const zn = TM.ZE_SHI_NOTE || {};
          const ZS = ENGINE.TaiyiZhuShi || {};
          const menShi = (ZS.BA_MEN_ZHU && ZS.BA_MEN_ZHU[sm.men])
            ? `<li><b>直使门释义（卷二推八门所主法）</b>：${esc(sm.men)}门${esc(ZS.BA_MEN_ZHU[sm.men].wei)}，${esc(ZS.BA_MEN_ZHU[sm.men].zhu)}——${esc(ZS.BA_MEN_ZHU[sm.men].ji)}</li>` : '';
          const wzShi = (ZS.WU_JIANG_ZHU)
            ? `<li><b>五将所主（卷二）</b>：${esc(Object.entries(ZS.WU_JIANG_ZHU).map(([k,v])=>k+'（'+v.split('，')[0]+'）').join('；'))}</li>` +
              `<li><b>乘气战法</b>：${esc(ZS.SHENG_SI_QI || '')}</li>` : '';
          classicHtml += `<details class="card"><summary class="card__title">太乙八门直使与择日择时 <small>岁计直门 · 时计直门 · 卷十择法</small></summary>` +
            `<div class="tool-card__body"><ul>${bits.join('')}${menShi}${wzShi}</ul>` +
            (zn.rule ? `<p class="hint"><b>择时判据（卷十）</b>：${esc(zn.rule)}</p>` : '') +
            (zn.zeRiNote ? `<p class="hint"><b>择日判据（卷十）</b>：${esc(zn.zeRiNote)}</p>` : '') +
            (zn.note ? `<p class="hint">${esc(zn.note)}</p>` : '') +
            `<p class="zw-source">${esc(sm.source || '')}${zn.source ? '｜' + esc(zn.source) : ''}</p></div></details>`;
        }
      }
      // 阳九百六（卷七）：太岁阳九之灾/太乙百六之厄，五处阳九锚点+四处百六锚点复核吻合
      const TYJ = ENGINE.TaiyiYangjiu;
      if (TYJ && typeof TYJ.allOf === 'function') {
        const ya = TYJ.allOf(d.getFullYear());
        if (ya.known) {
          classicHtml += `<details class="card"><summary class="card__title">阳九百六·卷七 <small>太岁阳九之灾 · 太乙百六之厄</small></summary>` +
            `<div class="tool-card__body"><ul>` +
            `<li><b>阳九</b>：${esc(ya.yangJiu.summary)}</li>` +
            `<li><b>百六</b>：${esc(ya.baiLiu.summary)}</li>` +
            `</ul><p class="hint">阳九：四千五百六十为一元、四百五十六岁为一阳九；百六：二百八十八年一周、十五周为一元、二十四年移一邦。原书历元锚点（隋义宁二年入第十阳九、东晋永和十年入第二元一百六、唐贞观十六年入第二元二百六等）已逐处复核吻合。</p>` +
            `<p class="zw-source">${esc(ya.source)}｜${esc(ya.boundary)}</p></div></details>`;
        }
      }
      // 月计·统宗宝鉴系（《统宗宝鉴》卷一 +《集成》688卷实算例：天皇上元甲子，实积月→360→元72→局）
      const TYJ2 = ENGINE.TaiyiYueji;
      if (TYJ2 && typeof TYJ2.tongZongOf === 'function') {
        const sz = TYJ2.tongZongOf(d.getFullYear());
        if (sz.known) {
          const monthRows = [];
          for (let m = 1; m <= 12; m++) {
            const r = TYJ2.tongZongOf(d.getFullYear(), m);
            if (r.known) monthRows.push(`<tr><td>${m}月</td><td>${esc(r.yuanName)}元</td><td>${r.ju}局</td><td>${esc(r.gua + r.gong)}宫</td></tr>`);
          }
          classicHtml += `<details class="card"><summary class="card__title">月计·统宗宝鉴系 <small>${esc(sz.yuanName)}元 · 天皇上元甲子系 · 与金镜式经并列</small></summary>` +
            `<div class="tool-card__body"><p>${esc(sz.summary)}</p>` +
            `<ul>${sz.steps.map(x=>`<li><b>${esc(x.label)}</b>（${esc(x.expr)}）：${esc(x.value)}</li>`).join('')}</ul>` +
            `<table class="sv-table"><thead><tr><th>农历月</th><th>元</th><th>局</th><th>太乙宫</th></tr></thead><tbody>${monthRows.join('')}</tbody></table>` +
            `<p class="hint">月计体系据《太乙统宗宝鉴》卷一「求月计入太乙纪元局法」（实积月→周纪360→元法72→命起一局）与《古今图书集成·艺术典》第688卷天启四年实算例（岁计第五壬子元十三局兑宫、正月丙寅第一甲子元三局乾一宫），两例逐字复现。与《太乙金镜式经》三约体系并列不裁决。</p>` +
            `<p class="zw-source">${esc(sz.source)}｜${esc(sz.boundary)}</p></div></details>`;
        }
      }
      // 日计·统宗宝鉴系（《集成》688卷日计实算例：天启三年十一月初八甲子日锚）
      if (TYJ2 && typeof TYJ2.riJiOf === 'function') {
        const rj = TYJ2.riJiOf(d.getFullYear(), d.getMonth() + 1, d.getDate());
        if (rj.known) {
          classicHtml += `<details class="card"><summary class="card__title">日计·统宗宝鉴系 <small>${esc(rj.yuanName)}元 · 截法历元 · 集成688实算例锚定</small></summary>` +
            `<div class="tool-card__body"><p>${esc(rj.summary)}</p>` +
            `<ul>${rj.steps.map(x=>`<li><b>${esc(x.label)}</b>（${esc(x.expr)}）：${esc(x.value)}</li>`).join('')}</ul>` +
            `<p class="hint">日计体系据《太乙统宗宝鉴》卷一「求日计入太乙纪元局法」（置气朔积日加所求日为实，所求同月计）与《集成》688卷日计实算例（天启三年十一月初八甲子日：余181、第三戊子元三十七局、宫法剩十三兑六宫），逐字复现。</p>` +
            `<p class="zw-source">${esc(rj.source)}｜${esc(rj.boundary)}</p></div></details>`;
        }
      }
      // 时计阴阳遁七十二局立成（《古今图书集成》689-696卷）
      const TSJ = ENGINE.TaiyiShiji;
      if (TSJ && typeof TSJ.shijiJuOf === 'function' && DATA.taiyiShiji72) {
        const activeDun = (state.ui.taiyiStandaloneLast && state.ui.taiyiStandaloneLast.dun === '阴') ? '阴' : '阳';
        const TTB = ENGINE.TaiyiTuiBu;
      const dunCards = ['阳', '阴'].map((dun) => {
        const list = [];
          for (let ju = 1; ju <= 72; ju++) {
            const r = TSJ.shijiJuOf(ju, dun);
            let extra = '';
            if (r.known && TTB && typeof TTB.suanOf === 'function') {
              const CNn = {'一':1,'二':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9};
              const cn2n = (str) => { const s = String(str || '').replace('单','').replace('重','');
                return s==='十'?10:s.startsWith('十')?10+(CNn[s[1]]||0):s.includes('十')?(CNn[s.split('十')[0]]||1)*10+(CNn[s.split('十')[1]]||0):(CNn[s]||null); };
              const bits = [];
              const wshen = TTB.shenFromText(r.wenchang || '');
              const zsN = cn2n(r.zhuSuan);
              if (wshen && zsN) {
                const m = TTB.suanOf(wshen, Number(r.taibiGong));
                if (m.known) bits.push(`主算推步${m.suan}${m.suan===zsN?'＝原文'+zsN+' ✓':'≠原文'+zsN+' 待考'}`);
              }
              const sshen = TTB.shenFromText(r.shiJi || '');
              const ksN = cn2n(r.keSuan);
              if (sshen && ksN) {
                const m2 = TTB.suanOf(sshen, Number(r.taibiGong));
                if (m2.known) bits.push(`客算推步${m2.suan}${m2.suan===ksN?'＝原文'+ksN+' ✓':'≠原文'+ksN+' 待考'}`);
              }
              extra = bits.length ? `〔${bits.join('；')}〕` : '';
            }
            list.push(r.known
              ? `<li><b>${dun}遁第${ju}局</b>：${esc(r.summary.replace(new RegExp('^' + dun + '遁第\\\\d+局：'), ''))} ${extra}${r.yuan && r.yuan.length ? ' <small>（五子元：' + esc(r.yuan.map(y => y.ganzhi + '〈' + y.total + '局〉').join('、')) + '）</small>' : ''}</li>`
              : `<li><b>${dun}遁第${ju}局</b>：${esc(r.note)}</li>`);
          }
          return `<details class="card"${dun === activeDun ? ' open' : ''}><summary class="card__title">时计${dun}遁·集成72局立成 <small>${dun === '阳' ? '693-696卷' : '689-692卷'} · 五子元干支 → 局 · 原文占辞${dun === activeDun ? ' · 当前所得' : ''}</small></summary><div class="tool-card__body"><ul>${list.join('')}</ul></div></details>`;
        }).join('');
        classicHtml += `<details class="card"><summary class="card__title">时计阴阳遁·集成144局立成 <small>689-696卷 · 阳遁72局＋阴遁72局 · 查表绕开公式歧异</small></summary>` +
          `<div class="tool-card__body"><p class="hint">时计立成直接按《古今图书集成·艺术典》689-696卷逐局查表，绕开统宗系「六甲日夜半第一局」与 mod72 局法的公式歧异；冬至后阳遁、夏至后阴遁，当前所得为「${esc(activeDun)}遁」。占辞属古代军国语境原文，文化层参考。</p>` +
          dunCards +
          `<p class="zw-source"><button type="button" class="tag sv-go" data-sv="太乙局" title="在典籍溯源中检索出处">溯源</button> 《钦定古今图书集成·博物汇编·艺术典》第689-692卷（阴遁）、第693-696卷（阳遁）《太乙局》时计成局（维基文库四库本）。</p></div></details>`;
      }
      // 天目文昌·十八周法（《淘金歌》＋144局立成反证）
      const TTM = ENGINE.TaiyiTianmu;
      if (TTM && typeof TTM.tianMuOf === 'function') {
        const dunTables = ['阳', '阴'].map((dun) => {
          const rows = TTM.tianMuTable(dun).map((t, i) =>
            `<li><b>第${i + 1}算</b>：${esc(t.name)}${t.gong ? '（' + esc(t.gong) + '宫）' : '（' + esc(t.zhi) + '间神）'}${t.isDouble ? '〔重留一算〕' : ''}</li>`).join('');
          return `<details class="card"${dun === '阳' ? ' open' : ''}><summary class="card__title">${dun}遁十八算 <small>${dun === '阳' ? '起武德 · 乾坤（阴德/大武）重留' : '起吕申 · 艮巽（和德/太炅）重留'}</small></summary><div class="tool-card__body"><ul>${rows}</ul></div></details>`;
        }).join('');
        const curJu = 1;
        const cur = TTM.tianMuOf(curJu, '阳');
        classicHtml += `<details class="card"><summary class="card__title">天目文昌·十八周法 <small>《淘金歌》 · 144局立成反证 · 入局数 mod 18</small></summary>` +
          `<div class="tool-card__body"><p class="hint">《淘金歌》：「天目文昌，自上元甲子岁起武德，顺行十六神，阳遁至乾坤重留一算，阴局至艮巽重留一算，俱十八年一周天。以太乙入局之数，用十八累除之。」此表即十六神顺行＋阴阳重留的完整展开；已用《集成》144局立成文昌逐局反证吻合。查某局天目：以该局号取 (局−1) mod 18 查下表。</p>` +
          dunTables +
          `<p class="zw-source"><button type="button" class="tag sv-go" data-sv="太乙淘金歌" title="在典籍溯源中检索出处">溯源</button> 《太乙淘金歌》（《古今图书集成》艺术典第687卷）；《太乙统宗宝鉴》卷一「阴局天目命起吕申，遇艮巽重留一算」。</p></div></details>`;
      }
      // 卷二·推阴阳和不和（原典数值表 + 当前所得）
      const THE = ENGINE.TaiyiHe;
      if (THE && typeof THE.yinYangHe === 'function') {
        let curHe = null;
        const heDun = (state.ui.taiyiStandaloneLast && state.ui.taiyiStandaloneLast.dun === '阴') ? '阴' : '阳';
        try {
          const cd = (C && typeof C.juOfYear === 'function') ? C.juOfYear(d.getFullYear(), heDun) : null;
          if (cd && cd.row) curHe = THE.yinYangHe({ taiyiGong: cd.row.taibiGong, tianMu: cd.row.tianMu,
            xiaMu: cd.row.tianMu, zhuSuan: cd.row.zhuSuan, keSuan: cd.row.keSuan });
        } catch (e) { curHe = null; }
        const th = THE;
        const curHtml = curHe && curHe.known
          ? `<p><b>当前所得（${esc(heDun)}遁岁计）</b>：${esc(curHe.note)}</p>`
          : `<p class="hint">当前局主客算不全，和否从略；下表为卷二原典完整判据。</p>`;
        classicHtml += `<details class="card"><summary class="card__title">卷二·阴阳和否 <small>《太乙金镜式经》 · 张良经／王希明表 · 正宫间神＋奇偶</small></summary>` +
          `<div class="tool-card__body">${curHtml}` +
          `<ul>` +
          `<li><b>太乙宫阴阳</b>：阳宫八、三、四、九；阴宫二、七、六、一（阳宫算奇为重阳、阴宫算偶为重阴，皆不和）</li>` +
          `<li><b>下目阴阳</b>：正宫为阳、间神为阴（立阳算奇为重阳、立阴算偶为重阴，则不和）。正宫神：太蔟(6)、阴德(1)、地主(8)、和德(3)、高丛(4)、太炅(9)、大威(2)、大武(7)；间神：武德、阴主、大义、阳德、吕申、太阳、太神、天道（卷二算例「后大义一算，地主八算，和德三，高丛四，计得十六」自证）</li>` +
          `<li><b>阳数（重阳之数）</b>：${th.YANG_NUMS.join('、')}；<b>阴数</b>：${th.YIN_NUMS.join('、')}</li>` +
          `<li><b>和之等级</b>：上和 ${th.SHANG_HE.join('、')}；次和 ${th.CI_HE.join('、')}；下和 ${th.XIA_HE.join('、')}</li>` +
          `<li><b>主客倾向</b>：「太乙天目立阴阳位而算阳多者利为客，阴多者利为主，更须考其深浅以明胜负」</li>` +
          `<li><b>两源异文（如实并存）</b>：${esc(th.HETERODOXY_12)}</li>` +
          `</ul>` +
          `<p class="hint">${esc(th.boundaryNote())}</p>` +
          `<p class="zw-source"><button type="button" class="tag sv-go" data-sv="推阴阳和不和" title="在典籍溯源中检索出处">溯源</button> 《太乙金镜式经》卷二·推阴阳和不和（维基文库四库本）；《古今图书集成》艺术典第689–696卷时计立成互校。</p></div></details>`;
      }
    } catch (e) { /* 不影响主排盘 */ }
    renderSanshiStandalone(box, 'taiyi', pan, classicHtml.replaceAll('<p class="zw-source">', '<p class="zw-source"><button type="button" class="tag sv-go" data-sv="太乙金镜式经" title="在典籍溯源中检索出处">溯源</button> ') + (res ? `<p class="sanshi-eval__summary">${esc(res.verdict || '')} ${res.score != null ? esc(res.score) + '分' : ''}</p>` : ''));
  } catch (e) { box.innerHTML = '<div class="empty-state">起局失败：' + esc(e.message || String(e)) + '</div>'; }
}

/** 引擎未就绪时自动重试一次并给出可见反馈（网络慢/离线时避免「打不开」无提示） */
async function ensureEngine(names, box) {
  if (names.every((n) => ENGINE[n])) return true;
  if (box) box.innerHTML = '<div class="empty-state">引擎加载中，正在重试…</div>';
  try { await loadEngine(); } catch (e) { /* 重试失败由下方提示 */ }
  if (names.every((n) => ENGINE[n])) return true;
  if (box) box.innerHTML = `<div class="empty-state">${esc(names.join('、'))}引擎未就绪（网络较慢或离线）。<button type="button" class="chip" data-retry-engine="1">重试加载引擎</button></div>`;
  return false;
}

/** 全年运程：八字独立页排盘结果 + 流年年份 → 流年总论 + 十二节气月逐月判词 */
async function runNianYun() {
  const box = $('#nianYunResult'); if (!box) return;
  if (!(await ensureEngine(['NianYun'], box))) return;
  const NY = ENGINE.NianYun;
  if (!NY || typeof NY.nianYunOf !== 'function') { box.innerHTML = '<div class="empty-state">全年运程引擎未就绪。</div>'; return; }
  const chart = state.ui.baziStandaloneLast;
  if (!chart || !chart.ganzhi) { box.innerHTML = '<div class="empty-state">请先点「排盘并解读」取得命盘，再查全年运程。</div>'; return; }
  const yearInput = Number(($('#nianYunYear') || {}).value);
  const year = Number.isFinite(yearInput) && yearInput >= 1900 ? yearInput : new Date().getFullYear();
  try {
    const r = NY.nianYunOf(chart, year);
    if (!r.known) { box.innerHTML = '<div class="empty-state">' + esc(r.note || '排盘数据不足。') + '</div>'; return; }
    state.ui.nianYunLast = r;
    try { archiveFromReading('nianYun', r); } catch (e) { /* 归档失败不影响测算 */ }
    const monthCards = r.months.map((m) => {
      const domRows = (m.domains || []).map((d) =>
        `<tr><td>${esc(d.name)}</td><td><span class="tag ${d.state === '顺' ? 'tag--good' : d.state === '平' ? '' : 'tag--bad'}">${esc(d.state)}</span></td><td>${esc(d.note)}</td><td>${esc(d.advice)}</td></tr>`).join('');
      return `<details class="card"${m.score >= 5 ? ' open' : ''}><summary class="card__title">${esc(m.gz)}月 <span class="tag ${m.verdict === '吉' ? 'tag--good' : m.verdict === '凶' || m.verdict === '慎' ? 'tag--bad' : ''}">${esc(m.verdict)}</span> <small>${esc(m.localDate || '')}起 · ${esc(m.shiShen)}（${esc(m.tag)}）· 月令${esc(m.state)} · 喜用「${esc(m.yongHit)}」</small></summary>` +
      `<div class="tool-card__body"><pre class="sanshi-pan__raw" style="white-space:pre-wrap">${esc(m.statement)}</pre>` +
      ((m.shenSha || m.dayHints) ? `<p class="hint"><b>本月神煞与择日提示</b>：${esc([
        m.shenSha && m.shenSha.suiPo ? '岁破月（月支冲太岁）' : '',
        m.shenSha && m.shenSha.sanSha ? `月支逢三煞（${(m.shenSha.sanShaZhis || []).join('、')}）` : '',
        m.shenSha && m.shenSha.yima ? '驿马月' : '',
        m.dayHints && m.dayHints.goodDays && m.dayHints.goodDays.length ? '可用日：' + m.dayHints.goodDays.map(d => `${d.date} ${d.gz}（${d.reason}）`).join('、') : '本月无六合/三合可用日，宜以稳为主（具体宜忌参见黄历与择日页）',
        m.dayHints && m.dayHints.avoidDays && m.dayHints.avoidDays.length ? '避开日：' + m.dayHints.avoidDays.map(d => `${d.date} ${d.gz}（${d.reason}）`).join('、') : ''
      ].filter(Boolean).join('；'))}（通行合冲/破日口径，具体宜忌以黄历与择日页为准）</p>` : '') +
      `<table class="sv-table"><thead><tr><th>涉及面</th><th>状态</th><th>注意事项</th><th>解决办法</th></tr></thead><tbody>${domRows}</tbody></table></div></details>`;
    }).join('');
    const hlItems = (r.highlights || []).map((h) => `<li>${esc(h)}</li>`).join('');
    const ln = r.liuNian;
    box.innerHTML =
      `<div class="verdict-line"><span class="verdict-line__word">${esc(String(year))} 年全年运程 · ${esc(ln.gz)}年（纳音${esc(ln.nayin)}）</span>` +
      `<span class="tag ${ln.verdict === '吉' ? 'tag--good' : ln.verdict === '慎' ? 'tag--bad' : ''}">${esc(ln.verdict)}</span></div>` +
      `<p class="sanshi-eval__summary">${esc(r.summary)}</p>` +
      ((r.highlights && r.highlights.length) ? `<details class="card" open><summary class="card__title">全年涉及面重点提示 <small>八大领域 · 注意事项汇总</small></summary><div class="tool-card__body"><ul>${hlItems}</ul>` +
      `<p class="hint">涉及面判定为传统取象提示（十神配事业财运健康等），非医疗/法律/投资建议；解决办法属民俗文化层应对思路。</p></div></details>` : '') +
      `<div class="sanshi-boundary">${esc(r.boundary)}</div>` +
      `<details class="card" open><summary class="card__title">逐月运程 <small>十二节气月 · 立春起正月 · 点开逐月判词与涉及面</small></summary><div class="tool-card__body">${monthCards}</div></details>` +
      `<p class="zw-source"><button type="button" class="tag sv-go" data-sv="子平十神" title="在典籍溯源中检索出处">溯源</button> ${esc(r.source)}</p>`;
  } catch (e) { box.innerHTML = '<div class="empty-state">全年运程推算失败：' + esc(e.message || String(e)) + '</div>'; }
}

async function runBaziStandalone() {
  const box = $('#baziStandaloneResult'); if (!box) return;
  if (!(await ensureEngine(['Hunyin'], box))) return;
  const H = ENGINE.Hunyin;
  if (!H || typeof H.paipan !== 'function') { box.innerHTML = '<div class="empty-state">八字引擎未就绪。</div>'; return; }
  const dateStr = $('#baziDate').value || fmtDate(new Date());
  const hour = Number(($('#baziHour') || {}).value || 12);
  const gender = ($('#baziGender') || {}).value || '男';
  try {
    const chart = H.paipan({ year: parseDate(dateStr).getFullYear(), month: parseDate(dateStr).getMonth() + 1, day: parseDate(dateStr).getDate(), hour, gender });
    state.ui.baziStandaloneLast = chart;
    const g = chart.ganzhi || {};
    const pillars = [g.year, g.month, g.day, g.hour].filter(Boolean).map(x => x.name).join(' · ');
    const yong = Array.isArray(chart.yongshen) ? chart.yongshen.join('、') : '—';
    let tiaohouHtml = '';
    try {
      const TC = ENGINE.TiaohouClassic;
      const dg = String(chart.dayMaster || '')[0], mz = String((g.month && g.month.name) || '')[1];
      if (TC && typeof TC.tiaohouOf === 'function' && dg && mz) {
        const th = TC.tiaohouOf(dg, mz);
        if (th && th.known) {
          try { chart.tiaohou = th; } catch (e) { /* 只读跳过 */ }
          tiaohouHtml = `<div class="sanshi-pan__line"><strong>调候要用</strong>：${esc((th.yongshen || []).join('、'))}（${esc(th.note)}）</div>`;
        }
      }
    } catch (e) { /* 不影响主结果 */ }
    let deep = '';
    try { const PR = ENGINE.PlainReading; if (PR && typeof PR.deepReading === 'function') deep = deepReadingHtml('bazi', chart); } catch (e) { /* 不影响 */ }
    box.innerHTML = deep +
      `<div class="sanshi-pan"><div class="sanshi-pan__line"><strong>四柱</strong>：${esc(pillars)}　<strong>日主</strong>：${esc(chart.dayMaster || '—')}</div>` +
      `<div class="sanshi-pan__line"><strong>喜用</strong>：${esc(yong)}　<strong>生肖</strong>：${esc(chart.zodiac || '—')}</div>` +
      `<div class="sanshi-pan__line"><strong>十神</strong>：${esc(JSON.stringify(chart.tenGods || {}).slice(0,120))}</div>` +
      `<div class="sanshi-pan__line"><strong>大运</strong>：${esc(Array.isArray(chart.daYun) ? chart.daYun.length + ' 步' : '—')}</div>` +
      tiaohouHtml + `</div>` +
      (chart.boundary ? `<p class="zw-source">${esc(chart.boundary)}</p>` : '');
  } catch (e) { box.innerHTML = '<div class="empty-state">排盘失败：' + esc(e.message || String(e)) + '</div>'; }
}

/** 当前时辰：地支与偶数小时值（0/2/.../22），供各起局模块共用 */
function currentShichenZhi(d = new Date()) {
  return '子丑寅卯辰巳午未申酉戌亥'[Math.floor(((d.getHours() + 1) % 24) / 2)];
}
function currentShichenHour(d = new Date()) {
  return Math.floor(((d.getHours() + 1) % 24) / 2) * 2;
}
/** 一键把某模块的时辰设为当前时辰；hourMode='zhi' 填地支字，否则填偶数小时 */
function applyCurrentShichen(selectId, hourMode) {
  const el = $(selectId); if (!el) return;
  el.value = hourMode === 'zhi' ? currentShichenZhi() : String(currentShichenHour());
}

/** 金口诀：按公历日期自动带入日干支/日干/月支/月将，减少手填专业字段 */
const JKJ_YUEJIANG = { '寅':'亥','卯':'戌','辰':'酉','巳':'申','午':'未','未':'午','申':'巳','酉':'辰','戌':'卯','亥':'寅','子':'丑','丑':'子' };
function autoFillJkj() {
  const dateEl = $('#jkjDate'); if (!dateEl || !dateEl.value) return;
  try {
    const info = getDayInfo(dateEl.value);
    if (!info || !info.ganzhi) return;
    const dayName = String((info.ganzhi.day && info.ganzhi.day.name) || '');
    const monthZhi = String((info.ganzhi.month && info.ganzhi.month.name) || '')[1] || '';
    const setVal = (id, v) => { const el = $(id); if (el && v) el.value = v; };
    if (dayName) { setVal('#jkjDayGanZhi', dayName); setVal('#jkjDayGan', dayName[0]); }
    if (monthZhi) { setVal('#jkjMonthZhi', monthZhi); setVal('#jkjYueJiang', JKJ_YUEJIANG[monthZhi] || ''); }
    const note = $('#jkjAutoNote');
    if (note) note.textContent = `已按 ${dateEl.value} 带入：${dayName}日、${monthZhi}月、月将${JKJ_YUEJIANG[monthZhi] || '—'}；可手动改。`;
  } catch (e) { /* 不影响手动填写 */ }
}
function runJkjStandalone() {
  const box = $('#jkjStandaloneResult'); if (!box) return;
  const J = ENGINE.Jinkoujue;
  if (!J || typeof J.paiShi !== 'function') { box.innerHTML = '<div class="empty-state">金口诀引擎未就绪。</div>'; return; }
  const val = id => ($(id) || {}).value || '';
  try {
    const shi = J.paiShi({ dayGan:val('#jkjDayGan'), yueJiangZhi:val('#jkjYueJiang'), hourZhi:val('#jkjHour'), diFen:val('#jkjDiFen'), isNight:!!($('#jkjNight') && $('#jkjNight').checked) });
    const wd = J.wuDong(shi);
    const category = val('#jkjCategory');
    const ctx = { dayGanZhi:val('#jkjDayGanZhi'), monthZhi:val('#jkjMonthZhi') };
    const cat = category && typeof J.categorize === 'function' ? J.categorize(shi, category, ctx) : null;
    let wxHtml = '';
    try {
      if (J.wangShuai && J.xunKong && shi.yongYao) {
        const ws = ctx.monthZhi ? J.wangShuai(shi.yongYao.element, ctx.monthZhi) : null;
        const xk = ctx.dayGanZhi ? J.xunKong(ctx.dayGanZhi, shi.yongYao.value) : null;
        const bits = [];
        if (ws && ws.known) bits.push(`用爻旺衰：${ws.state}（${ws.note}）`);
        if (xk && xk.known) bits.push(`旬空：${xk.isKong ? '落空' : '不空'}（本旬空${xk.kongs.join('、')}）`);
        if (shi.starGan && shi.jiangGan) bits.push(`星干${shi.starGan}、将干${shi.jiangGan}（配天干精断）`);
        if (shi.heSummary) bits.push(`合局：${shi.heSummary}`);
        if (bits.length) wxHtml = `<div class="sanshi-pan"><div class="sanshi-pan__line">${esc(bits.join('；'))}</div></div>`;
      }
    } catch (e) { /* 不影响 */ }
    const merged = Object.assign({}, shi, wd, cat && cat.known ? { verdict:cat.verdict, dongs:(cat.points||[]).map(p=>({name:p, rule:'分类断', text:p})) } : {});
    state.ui.jkjStandaloneLast = merged;
    let deep = '';
    try { const PR = ENGINE.PlainReading; if (PR && typeof PR.deepReading === 'function') deep = deepReadingHtml('jinkoujue', merged); } catch (e) { /* 不影响 */ }
    let suoHtml = '';
    try { const s = J.suoOf(shi); if (s.known) {
      suoHtml = '<div class="sanshi-pan"><div class="sanshi-pan__line"><strong>星座所主</strong>：' + esc(s.shen ? s.shen.name + '·' + s.shen.main : '—') + '</div>' +
        '<div class="sanshi-pan__line"><strong>月将所主</strong>：' + esc(s.jiang ? s.jiang.name + '·' + s.jiang.main : '—') + '</div></div>';
    } } catch (e) { /* 不影响 */ }
    let catHtml = '';
    if (cat && cat.known) catHtml = `<div class="sanshi-pan"><div class="sanshi-pan__line"><strong>${esc(category)}断</strong>：${esc(cat.summary)}</div>` +
      (cat.advice && cat.advice.length ? `<div class="sanshi-pan__line"><strong>建议</strong>：${esc(cat.advice.join('；'))}</div>` : '') + `</div>`;
    box.innerHTML = deep +
      `<div class="sanshi-pan"><div class="sanshi-pan__line"><strong>四位</strong>：${shi.four.map(x=>x.name+x.value).join(' · ')}</div>` +
      `<div class="sanshi-pan__line"><strong>用爻</strong>：${esc(shi.yongYao.name)}「${esc(shi.yongYao.value)}」（${esc(shi.yongRule)}）</div>` +
      `<div class="sanshi-pan__line"><strong>五动</strong>：${esc(wd.summary)}</div></div>` +
      suoHtml + wxHtml + catHtml +
      `<p class="zw-source">${esc(shi.boundary)}</p>`;
  } catch (e) { box.innerHTML = '<div class="empty-state">起式失败：' + esc(e.message || String(e)) + '</div>'; }
}

/** 总览模块显示名 → inputs 键名 */
function briefKeyOf(name) {
  return ({ '奇门':'qimen','大六壬':'liuren','太乙':'taiyi','六爻':'liuyao','梅花':'meihua',
    '八字命盘':'bazi','起名':'naming','合婚':'hunyin','小六壬':'xiaoliuren','金口诀':'jinkoujue',
    '紫微':'ziwei','梦境':'dream','全年运程':'nianYun' })[name] || '';
}
/** 为总览每个模块提取一行关键盘面数据（纯展示，不参与任何计算） */
function overviewBrief(name, d) {
  if (!d) return '';
  try {
    switch (name) {
      case '奇门': return [d.dun, d.ju != null ? d.ju + '局' : '', d.termName || ''].filter(Boolean).join(' · ');
      case '大六壬': return [d.keShi && d.keShi.name, d.sanChuan && `三传 ${d.sanChuan['初']||'—'}/${d.sanChuan['中']||'—'}/${d.sanChuan['末']||'—'}`].filter(Boolean).join(' · ');
      case '太乙': return d.classic && d.classic.row ? `积${d.classic.jinian}筭 · 第${d.classic.ju}局 · 太乙${d.classic.row.taibiGong}宫` : '';
      case '六爻': return [d.gu && d.gu.name, d.bianGua && d.bianGua.name ? '变 ' + d.bianGua.name : '', d.yongShen && '用神 ' + d.yongShen.name].filter(Boolean).join(' · ');
      case '梅花': return [d.tiYong && `体${d.tiYong.ti}/用${d.tiYong.yong}`, d.changingYao ? '动第' + d.changingYao + '爻' : ''].filter(Boolean).join(' · ');
      case '八字命盘': return d.ganzhi ? [d.dayMaster && '日主 ' + d.dayMaster, [d.ganzhi.year,d.ganzhi.month,d.ganzhi.day,d.ganzhi.hour].filter(Boolean).map(x=>x.name).join(' ')].filter(Boolean).join(' · ') : '';
      case '起名': return d.name ? `${d.name} · 综合${d.scores && d.scores.total != null ? d.scores.total + '分' : '—'}` : '';
      case '合婚': return d.totalScore != null ? `综合 ${d.totalScore} 分 · ${d.grade || ''}` : '';
      case '小六壬': return Array.isArray(d.chain) ? '三宫 ' + d.chain.join('→') : '';
      case '金口诀': return Array.isArray(d.four) ? '四位 ' + d.four.map(x=>x.value).join('·') + (d.yongYao ? ' · 用 ' + d.yongYao.value : '') : '';
      case '紫微': return d.mingGong ? `命宫${d.mingGong.zhi || ''} · ${(d.mingGong.stars||[]).map(s=>s.name||s).join('、') || '—'}` : '';
      case '梦境': return Array.isArray(d.symbols) ? '意象 ' + d.symbols.map(s=>s.image).join('、') : '';
      case '全年运程': return d.liuNian ? `${d.year}年${d.liuNian.gz}（${d.liuNian.nayin}）· ${d.liuNian.verdict} · 最旺${(d.months||[]).slice().sort((a,b)=>b.score-a.score)[0]?.gz || '—'}月` : '';
      default: return '';
    }
  } catch (e) { return ''; }
}

/** 典籍溯源：检索35篇已落地典籍原文与校核记录 */
function runSources() {
  const box = $('#srcResult'); if (!box) return;
  const data = DATA.classicsSources;
  if (!data || !Array.isArray(data.docs)) { box.innerHTML = '<div class="empty-state">典籍原文索引未加载。</div>'; return; }
  const kw = String(($('#srcKeyword') || {}).value || '').trim();
  const hits = kw ? data.docs.filter(d => (d.keywords + d.text).includes(kw)) : data.docs;
  if (!hits.length) { box.innerHTML = '<div class="empty-state">未找到匹配典籍，换个关键词试试。</div>'; return; }
  box.innerHTML = `<div class="verdict-line__word">共 ${data.docs.length} 篇 · 命中 ${hits.length} 篇</div>` +
    hits.map(d => `<details class="card"><summary class="card__title">${esc(d.title)} <small>${esc(d.file)}</small></summary>` +
      `<div class="tool-card__body">${d.source ? `<p class="zw-source">${esc(d.source)}</p>` : ''}` +
      `<pre class="sanshi-pan__raw" style="white-space:pre-wrap;max-height:420px;overflow:auto">${esc(d.text)}</pre></div></details>`).join('');
}

/** 神煞速查：汇总全APP四层神煞并按名称/吉凶筛选 */
function runSlLookup() {
  const box = $('#slResult'); if (!box) return;
  const SL = ENGINE.ShenshaLookup;
  if (!SL || typeof SL.lookupShensha !== 'function') { box.innerHTML = '<div class="empty-state">速查引擎未就绪。</div>'; return; }
  const dateStr = $('#slDate') ? $('#slDate').value : '';
  if (!dateStr) { box.innerHTML = '<div class="empty-state">请先选日期。</div>'; return; }
  try {
    const info = getDayInfo(dateStr);
    if (!info) { box.innerHTML = '<div class="empty-state">历法引擎未就绪，无法查询。</div>'; return; }
    const r = SL.lookupShensha(info, {
      keyword:($('#slKeyword')||{}).value || '',
      auspicious:($('#slFilter')||{}).value || 'all'
    });
    if (!r.known || !r.matched) { box.innerHTML = '<div class="empty-state">当天无符合条件神煞，可放宽筛选。</div>'; return; }
    const kind = a => /吉/.test(a) ? 'tag--good' : /凶/.test(a) ? 'tag--bad' : '';
    box.innerHTML = `<div class="verdict-line__word">${esc(r.day)}日 · 命中 ${r.matched} / ${r.total} 条（吉 ${r.good} · 凶 ${r.bad}）</div>` +
      r.list.map(x => `<details class="card"><summary class="card__title">${esc(x.name)} <span class="tag ${kind(x.auspicious)}">${esc(x.auspicious)}</span> <small>${esc(x.layer)}</small></summary>` +
        `<div class="tool-card__body"><p>${esc(x.desc || x.gloss || '')}</p>` +
        (x.value ? `<p class="hint">值：${esc(x.value)}</p>` : '') +
        `<p class="zw-source">出处：${esc(x.source || '未注明')}</p></div></details>`).join('') +
      `<p class="zw-source">${esc(r.boundary)}</p>`;
  } catch (e) { box.innerHTML = '<div class="empty-state">查询失败：' + esc(e.message || String(e)) + '</div>'; }
}

function runOverview() {
  const box = $('#overviewResult'); if (!box) return;
  const PR = ENGINE.PlainReading;
  if (!PR || typeof PR.overview !== 'function') { box.innerHTML = '<div class="empty-state">白话总览引擎未就绪。</div>'; return; }
  const ui = state.ui || {}, cache = state.cache || {};
  const inputs = {};
  if (ui.qimenStandaloneLast) inputs.qimen = ui.qimenStandaloneLast;
  if (ui.liurenStandaloneLast) inputs.liuren = ui.liurenStandaloneLast;
  if (ui.taiyiStandaloneLast) inputs.taiyi = ui.taiyiStandaloneLast;
  if (ui.liuyaoLast) inputs.liuyao = ui.liuyaoLast;
  if (ui.mhLast) inputs.meihua = ui.mhLast;
  if (ui.baziStandaloneLast) inputs.bazi = ui.baziStandaloneLast;
  if (ui.nmLast) inputs.naming = ui.nmLast;
  if (cache.lastHunyinResult) inputs.hunyin = cache.lastHunyinResult;
  if (ui.xlrsResultLast || ui.xlrsLast) inputs.xiaoliuren = ui.xlrsResultLast || ui.xlrsLast;
  if (ui.jkjStandaloneLast) inputs.jinkoujue = ui.jkjStandaloneLast;
  if (ui.ziweiLast) inputs.ziwei = ui.ziweiLast;
  if (ui.drLast) inputs.dream = ui.drLast;
  if (ui.nianYunLast) inputs.nianYun = ui.nianYunLast;
  try {
    const r = PR.overview(inputs);
    if (!r.known) { box.innerHTML = '<div class="empty-state">还没有起出任何盘。先到各测算模块起盘，再回来生成总览。</div>'; return; }
    state.ui.overviewLast = r;
    state.ui.overviewBriefs = Object.fromEntries(r.readings.map(rd=>[rd.name, overviewBrief(rd.name, inputs[briefKeyOf(rd.name)])]));
    const html = `<div class="verdict-line__word">已汇总 ${r.readings.length} 个测算模块</div>` +
      r.readings.map(rd =>
        `<details class="card" open><summary class="card__title">${esc(rd.name)} <span class="nm-tag">断：${esc(rd.verdict)}</span></summary>` +
        `<div class="tool-card__body">` +
        (state.ui.overviewBriefs[rd.name] ? `<div class="overview-brief">${esc(state.ui.overviewBriefs[rd.name])}</div>` : '') +
        `<div class="deep-reading__block"><h5>为什么</h5><ul>${rd.why.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>` +
        `<div class="deep-reading__block"><h5>意味着</h5><p>${esc(rd.how)}</p></div>` +
        `<div class="deep-reading__block"><h5>建议</h5><ul>${rd.advice.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div></div></details>`).join('');
    box.innerHTML = html;
  } catch (e) { box.innerHTML = '<div class="empty-state">总览生成失败：' + esc(e.message || String(e)) + '</div>'; }
}

/** 总览导出为纯文本（四段式全量） */
function overviewText() {
  const r = state.ui && state.ui.overviewLast;
  if (!r || !r.known) return '';
  const lines = [`择日APP · 测算总览（${fmtDate(new Date())}）`, `已汇总 ${r.readings.length} 个模块`, ''];
  const briefs = (state.ui && state.ui.overviewBriefs) || {};
  for (const rd of r.readings) {
    lines.push(`【${rd.name}】断：${rd.verdict}`);
    if (briefs[rd.name]) lines.push('盘面：' + briefs[rd.name]);
    lines.push('为什么：');
    for (const w of (rd.why || [])) lines.push('  · ' + w);
    lines.push('意味着：' + (rd.how || '—'));
    lines.push('建议：');
    for (const a of (rd.advice || [])) lines.push('  · ' + a);
    lines.push('');
  }
  lines.push('以上为术数文化层参考，不构成现实决策依据。');
  return lines.join('\n');
}
function exportOverview() {
  const t = overviewText();
  if (!t) { toast('请先生成总览'); return; }
  downloadTextFile(t, `测算总览_${fmtDate(new Date())}.txt`, 'text/plain;charset=utf-8');
  toast('总览已导出为 .txt');
}
function printOverview() {
  const r = state.ui && state.ui.overviewLast;
  if (!r || !r.known) { toast('请先生成总览'); return; }
  const t = overviewText();
  const html = '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>测算总览</title>' +
    '<style>body{font-family:system-ui,sans-serif;max-width:760px;margin:24px auto;line-height:1.8;color:#222}' +
    'h1{font-size:20px}h2{font-size:16px;border-bottom:1px solid #ddd;padding-bottom:4px;margin-top:20px}' +
    'ul{margin:6px 0;padding-left:20px}li{margin:3px 0}.note{color:#666;font-size:12px;margin-top:24px}</style></head><body>' +
    '<h1>择日APP · 测算总览</h1>' +
    r.readings.map(rd =>
      `<h2>【${esc(rd.name)}】断：${esc(rd.verdict)}</h2>` +
      ((state.ui && state.ui.overviewBriefs && state.ui.overviewBriefs[rd.name]) ? `<p><b>盘面</b>：${esc(state.ui.overviewBriefs[rd.name])}</p>` : '') +
      `<p><b>为什么</b></p><ul>${(rd.why||[]).map(x=>`<li>${esc(x)}</li>`).join('')}</ul>` +
      `<p><b>意味着</b>：${esc(rd.how)}</p>` +
      `<p><b>建议</b></p><ul>${(rd.advice||[]).map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`
    ).join('') +
    '<p class="note">以上为术数文化层参考，不构成现实决策依据。</p></body></html>';
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText = 'position:fixed;left:-99999px;top:0;width:1px;height:1px;border:0;';
  iframe.onload = () => {
    try { iframe.contentWindow.focus(); iframe.contentWindow.print(); }
    catch (e) { console.warn('总览打印失败，回退主窗口', e); window.print(); }
    setTimeout(() => { iframe.remove(); try { URL.revokeObjectURL(url); } catch (_) {} }, 60000);
  };
  iframe.src = url;
  if (document.body) document.body.appendChild(iframe);
}

/* ==========================================================================
 * 分组抽屉式导航
 * ========================================================================== */

function openNavDrawer() {
  state.ui.navOpen = true;
  const d = $('#navDrawer'), s = $('#navScrim');
  if (d) d.hidden = false;
  if (s) s.hidden = false;
  $$('.nav-item').forEach((n) => n.classList.toggle('is-current', n.dataset.go === state.view));
}

function closeNavDrawer() {
  state.ui.navOpen = false;
  const d = $('#navDrawer'), s = $('#navScrim');
  if (d) d.hidden = true;
  if (s) s.hidden = true;
}

function toggleNavGroup(group) {
  const el = $(`.nav-group[data-group="${group}"]`);
  if (!el) return;
  const open = !el.classList.contains('is-open');
  el.classList.toggle('is-open', open);
  const head = $('.nav-group__head', el);
  if (head) head.setAttribute('aria-expanded', String(open));
  state.ui.navGroups[group] = open;
}

/* ==========================================================================
 * 紫微斗数 UI
 * ========================================================================== */

function renderZiweiNotice() {
  const el = $('#ziweiNotice');
  if (!el) return;
  const miss = !ENGINE.Ziwei || typeof ENGINE.Ziwei.paipan !== 'function';
  el.hidden = !miss;
  if (miss) el.textContent = '紫微引擎加载中或缺失，排盘暂不可用；其余功能不受影响。';
}

async function runZiwei() {
  const box = $('#ziweiResult');
  if (!box) return;
  const notice = $('#ziweiNotice');
  if (!ENGINE.Ziwei || typeof ENGINE.Ziwei.paipan !== 'function') {
    renderZiweiNotice();
    box.innerHTML = '<div class="empty-state">紫微引擎未就绪，请重试或检查 src/index.js；其余功能不受影响。</div>';
    return;
  }
  const year = Number($('#ziweiYear')?.value);
  const month = Number($('#ziweiMonth')?.value);
  const day = Number($('#ziweiDay')?.value);
  const hour = Number($('#ziweiHour')?.value ?? 6);
  if (![year, month, day].every((n) => Number.isFinite(n) && n > 0)) {
    box.innerHTML = '<div class="empty-state">请填写有效的年、月、日。</div>';
    return;
  }
  const isSolar = $('#ziweiCalendar')?.value === 'solar';
  box.innerHTML = '<div class="empty-state">排盘中…</div>';
  try {
    const pan = await ENGINE.Ziwei.paipan({ year, month, day, hour, [isSolar ? 'solar' : 'lunar']: true });
    state.ui.ziweiLast = pan;
    state.ui.ziweiPalace = '命宫';
    renderZiweiResult();
  } catch (e) {
    console.warn('紫微排盘失败', e);
    box.innerHTML = '<div class="empty-state">排盘失败：' + esc(e && e.message ? e.message : String(e)) + '</div>';
  }
}

function renderZiweiResult() {
  const box = $('#ziweiResult');
  const pan = state.ui.ziweiLast;
  if (!box || !pan) return;
  const $b = $('#ziweiBoundary');
  if ($b) $b.textContent = pan.boundary || '';
  const palaces = Array.isArray(pan.palaces) ? pan.palaces : [];
  const mingName = pan.mingGong && pan.mingGong.name ? pan.mingGong.name : '命宫';
  const brightMap = {};
  for (const s of (pan.stars || [])) if (s.name && s.brightness) brightMap[s.name + '@' + s.zhi] = s.brightness;
  const grid = palaces.map((p) => {
    const isMing = p.name === mingName;
    const sel = state.ui.ziweiPalace === p.name ? ' is-current' : '';
    const starTxt = (p.mainStars && p.mainStars.length)
      ? p.mainStars.map(n => n + (brightMap[n + '@' + p.zhi] ? '(' + brightMap[n + '@' + p.zhi] + ')' : '')).join('、')
      : '无主星';
    return `<button type="button" class="zw-palace${isMing ? ' is-ming' : ''}${sel}" data-palace="${esc(p.name)}">` +
      (isMing ? '<span class="zw-palace__seal">命</span>' : '') +
      `<span class="zw-palace__name">${esc(p.name)}</span>` +
      `<span class="zw-palace__zhi">${esc(p.zhi)}${p.verdict ? ' · ' + esc(p.verdict) : ''}</span>` +
      `<span class="zw-palace__stars">${esc(starTxt)}</span>` +
    `</button>`;
  }).join('');
  const lunar = pan.lunar || {};
  const meta = [
    `农历 ${lunar.year || ''}年${lunar.month || ''}月${lunar.day || ''}日`,
    `命宫 ${pan.mingGong ? esc(pan.mingGong.zhi) : '—'}`,
    pan.wuxingJu ? `${esc(pan.wuxingJu.name)}（${esc(pan.wuxingJu.number)}局）` : ''
  ].filter(Boolean).map((t) => `<span class="tag">${t}</span>`).join('');
  let readingHtml = '';
  if (state.ui.ziweiPalace && ENGINE.Ziwei && typeof ENGINE.Ziwei.palaceReading === 'function') {
    try {
      const rd = ENGINE.Ziwei.palaceReading(pan, state.ui.ziweiPalace);
      readingHtml = `<div class="zw-reading"><h4>${esc(rd.palace)} · ${esc(rd.verdict)}</h4><p>${esc(rd.detail)}</p>` +
        `<small class="zw-source">来源：${esc(rd.source || '')}</small></div>`;
  } catch (e) { readingHtml = ''; }
  }
  // 主星格局（斗数骨髓赋原文）：主流软件常展示，本 APP 只判十四主星可定者
  let patternHtml = '';
  if (ENGINE.ZiweiPatterns && typeof ENGINE.ZiweiPatterns.patternsOf === 'function') {
    try {
      const ps = ENGINE.ZiweiPatterns.patternsOf(pan) || [];
      if (ps.length) {
        patternHtml = '<div class="zw-patterns"><h4>主星格局（据《斗数骨髓赋》）</h4>' + ps.map((x) =>
          `<details class="zw-pattern"><summary><b>${esc(x.name)}</b> <span class="tag">${esc(x.verdict)}</span></summary>` +
          `<p>${esc(x.quote)}</p><small class="zw-source">出处：${esc(x.source)}</small></details>`
        ).join('') + '</div>';
      }
    } catch (e) { /* 格局判定失败不影响排盘展示 */ }
  }
  let auxHtml = '';
  if (pan.auxStars && typeof pan.auxStars === 'object' && Object.keys(pan.auxStars).length) {
    const items = Object.entries(pan.auxStars).map(([k, v]) =>
      `<li><b>${esc(v.name || k)}</b>：${esc((v.zhi || '—') + '宫')}${v.brightness ? '〔' + esc(v.brightness) + '〕' : ''}${v.basis ? ' <small>（' + esc(v.basis) + '）</small>' : ''}</li>`).join('');
    auxHtml = `<details class="card"><summary class="card__title">辅佐煞化星 <small>《紫微斗数全书》卷二安星诀 · ${Object.keys(pan.auxStars).length} 颗</small></summary>` +
      `<div class="tool-card__body"><p class="hint">亮度口径：十四正曜用令东来整理本七档；辅星按《全书》卷三成表（禄存/擎羊/陀罗/火星/铃星/文昌/文曲），禄存十二宫皆入庙；左辅、右弼、天魁、天钺、天马及杂曜无庙陷之分，不臆造档位。</p><ul>${items}</ul>` +
      (pan.astrologySource || pan.note ? `<p class="zw-source">${esc(pan.astrologySource || pan.note)}</p>` : '') +
      `</div></details>`;
  }
  box.innerHTML =
    deepReadingHtml('ziwei', pan, false) +
    `<div class="zw-meta">${meta}</div>` +
    (pan.summary ? `<p class="zw-summary">${esc(pan.summary)}</p>` : '') +
    auxHtml + patternHtml +
    `<div class="zw-grid">${grid}</div>` +
    readingHtml +
    (pan.source ? `<p class="zw-source">来源：${esc(pan.source)}</p>` : '');
  // 首行判词：命宫主星格局的结论（若可判），否则以总结为断
  const zwVerdict = (Array.isArray(pan.patterns) && pan.patterns[0] && pan.patterns[0].verdict)
    ? pan.patterns[0].name + '·' + pan.patterns[0].verdict
    : (pan.summary ? '见命宫详解' : '');
  prependVerdictLine(box, zwVerdict, null, pan.summary, statementOf('ziwei', pan));
}

/* ==========================================================================
 * 六爻纳甲 UI
 * ========================================================================== */

function initLiuyaoDate() {
  const el = $('#liuyaoDate');
  if (el && !el.value) el.value = fmtDate(new Date());
}

function renderLiuyaoNotice() {
  const el = $('#liuyaoNotice');
  if (!el) return;
  const miss = !ENGINE.Liuyao || typeof ENGINE.Liuyao.cast !== 'function';
  el.hidden = !miss;
  if (miss) el.textContent = '六爻引擎加载中或缺失，排盘暂不可用；其余功能不受影响。';
}

function runLiuyao() {
  const box = $('#liuyaoResult');
  if (!box) return;
  if (!ENGINE.Liuyao || typeof ENGINE.Liuyao.cast !== 'function') {
    renderLiuyaoNotice();
    box.innerHTML = '<div class="empty-state">六爻引擎未就绪，请重试或检查 src/index.js。</div>';
    return;
  }
  const question = ($('#liuyaoQuestion')?.value || '').trim();
  const date = $('#liuyaoDate')?.value || fmtDate(new Date());
  const selected = $$('.ly-yao').map((s) => s.value);
  const lines = selected.every((v) => !v) ? undefined : selected;
  let pan;
  try {
    pan = ENGINE.Liuyao.cast({ question, date, ...(lines ? { lines } : {}), ...(DATA.guaShenTable ? { guaShenTable: DATA.guaShenTable } : {}) });
  } catch (e) {
    console.warn('六爻排盘失败', e);
    box.innerHTML = '<div class="empty-state">排盘失败：' + esc(e && e.message ? e.message : String(e)) + '</div>';
    return;
  }
  state.ui.liuyaoLast = pan;
  try { renderLiuyaoResult(); }
  catch (e) {
    console.warn('六爻结果渲染失败', e);
    box.innerHTML = '<div class="empty-state">结果渲染失败：' + esc(e && e.message ? e.message : String(e)) + '</div>';
  }
}

function renderLiuyaoResult() {
  const box = $('#liuyaoResult');
  const p = state.ui.liuyaoLast;
  if (!box || !p) return;
  const $b = $('#liuyaoBoundary');
  if ($b) $b.textContent = p.boundary || '';
  const gu = p.gu || {}, bian = p.bianGua || {}, sy = p.shiYing || {};
  // 爻级状态标签：旬空/月破/暗动（enhance）+ 进退神 + 卦身 + 伏神，主流六爻软件标配
  const jinMap = new Map((p.jinTui || []).map((x) => [Number(x.yao), x]));
  const gsEntries = (p.guaShen && p.guaShen.entries) || [];
  const fu = p.yongShen && p.yongShen.fushen;
  const stateTags = (n) => {
    // 装饰性状态标签：任何异常都不应毁掉整个六爻结果渲染
    try {
      const tags = [];
      if (n.kong) tags.push('旬空');
      if (n.po) tags.push('月破');
      if (n.anDong) tags.push('暗动');
      const jt = jinMap.get(Number(n.yao));
      if (jt) tags.push(jt.type);
      const gsHit = gsEntries.find((g) => Number(g.yao) === Number(n.yao));
      if (gsHit) tags.push(gsHit.fu ? '伏卦身' : '卦身');
      if (fu && Number(fu.fuYao) === Number(n.yao)) tags.push('伏神');
      return tags.length ? tags.map((t) => `<span class="ly-ystat">${esc(t)}</span>`).join('') : '<span class="ly-ystat--none">—</span>';
    } catch (e) { return '<span class="ly-ystat--none">—</span>'; }
  };
  const rows = (p.naJia || []).map((n) => {
    const dong = n.dong ? '1' : '0';
    const shi = Number(sy.shi) === Number(n.yao) ? '1' : '0';
    const ying = Number(sy.ying) === Number(n.yao) ? '1' : '0';
    return `<tr data-dong="${dong}" data-shi="${shi}">` +
      `<td>${n.yao}${shi === '1' ? ' 世' : (ying === '1' ? ' 应' : '')}</td>` +
      `<td>${esc(n.liuQin || '')}</td><td>${esc(n.zhi || '')}</td>` +
      `<td>${esc(n.liuShen || '')}</td><td>${dong === '1' ? '动' : '静'}</td>` +
      `<td>${(() => { const b = (p.bianGua && p.bianGua.naJia || [])[Number(n.yao) - 1]; return b ? esc((b.liuQin || '') + '·' + (b.zhi || '')) : '—'; })()}</td>` +
      `<td>${stateTags(n)}</td></tr>`;
  }).join('');
  const timeline = p.timeline || {};
  const tl = ['start', 'develop', 'turn', 'result'].map((k) => {
    const labels = { start: '起卦', develop: '推进', turn: '转折', result: '结果倾向' };
    return timeline[k] ? `<li><b>${labels[k]}：</b>${esc(timeline[k])}</li>` : '';
  }).filter(Boolean).join('');
  const reason = p.detail && p.detail.reason ? String(p.detail.reason).split('\n').filter(Boolean) : [];
  // 应期推断先算并挂到 p，供 deepReading 白话层一同解释
  // 主事爻依次取：用神所在爻 → 世爻 → 第一个动爻（用神不上卦时也能给应期）
  let yqBasis = '';
  try {
    const LY = ENGINE.LiuyaoYingqi;
    const ys = p.yongShen || {}, rows = p.naJia || [];
    const yRow = rows.find(x => Number(x.yao) === Number(ys.yao) && ys.yao > 0);
    const shiNo = p.shiYing && Number(p.shiYing.shi);
    const shiRow = rows.find(x => Number(x.yao) === shiNo);
    const dongRow = rows.find(x => x.dong);
    const main = yRow || shiRow || dongRow;
    yqBasis = yRow ? `以用神「${ys.name||'—'}」所在第${yRow.yao}爻为主事爻` : shiRow ? `用神不上卦，以世爻（第${shiRow.yao}爻）为主事爻` : '以动爻为主事爻';
    if (LY && typeof LY.yingqiOf === 'function' && main && main.zhi) {
      const strong = /旺|得力|偏旺/.test(String(ys.verdict || '')) ? '旺' : /衰|弱|休囚/.test(String(ys.verdict || '')) ? '衰' : '平';
      const yq = LY.yingqiOf({ yaoZhi:main.zhi, dong:!!main.dong, kong:!!main.kong, po:!!main.po, strong, scope:'近' });
      if (yq && yq.known) { try { p.yingqi = yq; } catch (e) { /* 只读跳过 */ } }
    }
  } catch (e) { /* 不影响主结果 */ }
  const yq = p.yingqi;
  const yingqiHtml = (yq && yq.known && yq.rules && yq.rules.length)
    ? `<div class="ly-section"><h4>应期推断 <small>《增删卜易》应期总注章 · ${esc(yqBasis)}</small></h4>` +
      `<ul>${yq.rules.map(r=>`<li><b>${esc(r.name)}</b>：${esc(r.note)}（应期地支 ${esc((r.zhi||[]).join('、'))}）</li>`).join('')}</ul>` +
      (yq.summary ? `<p>${esc(yq.summary)}</p>` : '') +
      (ENGINE.LiuyaoYingqi && typeof ENGINE.LiuyaoYingqi.boundaryNote === 'function' ? `<small class="zw-source">${esc(ENGINE.LiuyaoYingqi.boundaryNote())}</small>` : '') + `</div>`
    : '';
  // 可执行建议单独醒目呈现（非折叠），取自四段式解读，避免与排盘详解重复
  let adviceHtml = '';
  try {
    const PR = ENGINE.PlainReading;
    if (PR && typeof PR.deepReading === 'function') {
      const rd = PR.deepReading('liuyao', p);
      if (rd.known && rd.advice.length) {
        adviceHtml = `<div class="ly-advice"><h4>建议你怎么做</h4><ul>${rd.advice.map(a=>`<li>${esc(a)}</li>`).join('')}</ul></div>`;
      }
    }
  } catch (e) { /* 不影响主结果 */ }
  box.innerHTML =
    deepReadingHtml('liuyao', p, false) +
    `<div class="ly-gu"><h3>${esc(gu.name || '本卦')}</h3>` +
      `<small>变卦：${esc(bian.name || '—')}</small>` +
      `<span class="ly-tag">世 ${esc(sy.shi || '—')} · 应 ${esc(sy.ying || '—')}</span>` +
      `<span class="ly-tag">${esc(p.verdict || '')}</span></div>` +
    (p.gu && p.gu.changing && p.gu.changing.length ? `<p class="hint" style="margin-top:0">动爻：第 ${esc(p.gu.changing.join('、'))} 爻</p>` : '') +
    adviceHtml +
    `<div class="ly-section"><h4>用神</h4><p>${esc(p.yongShen ? p.yongShen.name + '（' + p.yongShen.verdict + '）' : '—')}</p></div>` +
    `<div class="ly-section"><h4>六亲表 <small>变卦并列 · 含旬空/月破/暗动/进退/卦身/伏神</small></h4><table class="ly-table"><thead><tr><th>爻</th><th>六亲</th><th>地支</th><th>六神</th><th>动静</th><th>变卦</th><th>状态</th></tr></thead><tbody>${rows}</tbody></table></div>` +
    (p.detail && p.detail.text ? `<div class="ly-section"><h4>排盘详解</h4><p>${esc(p.detail.text)}</p></div>` : '') +
    (reason.length ? `<div class="ly-section"><h4>判断依据</h4><ul>${reason.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div>` : '') +
    (tl ? `<div class="ly-section"><h4>事态时间线</h4><ol>${tl}</ol></div>` : '') +
    yingqiHtml +
    (p.note ? `<p class="hint">${esc(p.note)}</p>` : '') +
    (p.source ? `<p class="zw-source">来源：${esc(p.source)}</p>` : '');
  prependVerdictLine(box, p.verdict, null, null, statementOf('liuyao', p));
}

/* ==========================================================================
 * 决策测算 UI
 * ========================================================================== */

function initDecisionDates() {
  const today = fmtDate(new Date());
  const end = fmtDate(addDays(new Date(), 30));
  const pairs = [['#dmTimingFrom', today], ['#dmTimingTo', end], ['#dmProjectDate', today], ['#dmOutlookDate', today]];
  pairs.forEach(([sel, v]) => { const el = $(sel); if (el && !el.value) el.value = v; });
}

function renderDecisionNotice() {
  const miss = !ENGINE.DecisionAdvisor;
  ['#dmTimingNotice'].forEach((sel) => {
    const el = $(sel);
    if (!el) return;
    el.hidden = !miss;
    if (miss) el.textContent = '决策引擎加载中或缺失，测算暂不可用；其余功能不受影响。';
  });
  const b = $('#dmBoundary');
  if (b) b.textContent = ENGINE.DecisionAdvisor && ENGINE.DecisionAdvisor.BOUNDARY
    ? ENGINE.DecisionAdvisor.BOUNDARY
    : '以上测算为非确定性民俗文化层参考，不承诺现实结果，不构成任何现实决策依据；医疗、投资、法律、工程安全等请以专业意见与现实条件为准。';
}

function setDecisionTab(tab) {
  state.ui.decisionTab = tab;
  $$('#decisionTabs .seg__btn').forEach((b) => b.classList.toggle('is-active', b.dataset.tab === tab));
  $$('.dm-panel').forEach((p) => p.classList.toggle('is-active', p.dataset.panel === tab));
}

function runDecisionTiming() {
  const box = $('#dmTimingResult');
  if (!box) return;
  if (!ENGINE.DecisionAdvisor || typeof ENGINE.DecisionAdvisor.timingAdvice !== 'function') {
    renderDecisionNotice();
    box.innerHTML = '<div class="empty-state">决策引擎未就绪，请重试或检查 src/index.js。</div>';
    return;
  }
  const affair = ($('#dmTimingAffair')?.value || '投资').trim() || '投资';
  const from = $('#dmTimingFrom')?.value || '';
  const to = $('#dmTimingTo')?.value || '';
  try {
    const r = ENGINE.DecisionAdvisor.timingAdvice({ affairName: affair, from, to });
    const s = r.summary || {};
    const best = s.bestWindow || {}, avoid = s.avoidWindow || {};
    const cands = (r.candidates || []).map((c) =>
      `<li><b>${esc(c.date)}</b> · ${esc(c.score)} 分 · ${esc(c.verdict)} — ${esc(c.reason)}</li>`).join('');
    box.innerHTML =
      `<p class="dm-section-title">候选时段</p>` +
      `<div class="dm-window dm-window--best"><b>相对相宜：</b>${esc(best.from || '—')} 至 ${esc(best.to || '—')}<br>${esc(best.note || '')}</div>` +
      `<div class="dm-window dm-window--avoid"><b>宜留意：</b>${esc(avoid.from || '—')} 至 ${esc(avoid.to || '—')}<br>${esc(avoid.note || '')}</div>` +
      (cands ? `<p class="dm-section-title">候选日（${(r.candidates || []).length}）</p><ol class="dm-list">${cands}</ol>` : '<div class="empty-state">本区间未返回候选日。</div>') +
      ''; // 边界由页尾 #dmBoundary 统一展示，避免同一句重复
  } catch (e) {
    console.warn('投资时机测算失败', e);
    box.innerHTML = '<div class="empty-state">测算失败：' + esc(e && e.message ? e.message : String(e)) + '</div>';
  }
}

function runDecisionProject() {
  const box = $('#dmProjectResult');
  if (!box) return;
  if (!ENGINE.DecisionAdvisor || typeof ENGINE.DecisionAdvisor.projectAssessment !== 'function') {
    renderDecisionNotice();
    box.innerHTML = '<div class="empty-state">决策引擎未就绪，请重试或检查 src/index.js。</div>';
    return;
  }
  const name = ($('#dmProjectName')?.value || '').trim() || '某项目';
  const domain = $('#dmProjectDomain')?.value || '其他';
  const startDate = $('#dmProjectDate')?.value || fmtDate(new Date());
  try {
    const r = ENGINE.DecisionAdvisor.projectAssessment({ project: { name, domain }, startDate });
    const dims = (r.dimensions || []).map((d) =>
      `<tr><td>${esc(d.name || d.key || '')}</td><td>${esc(d.score)}</td><td>${esc(d.verdict || '')}</td><td>${esc(d.note || d.reason || '')}</td></tr>`).join('');
    const tl = ['start', 'develop', 'turn', 'result'].map((k) => {
      const labels = { start: '开局', develop: '推进', turn: '转折', result: '归结' };
      return r.timeline && r.timeline[k] ? `<li><b>${labels[k]}：</b>${esc(r.timeline[k])}</li>` : '';
    }).filter(Boolean).join('');
    box.innerHTML =
      `<div class="dm-score"><strong>${esc(r.verdict || '')}</strong><span>综合评分 ${esc(r.score)}（民俗文化层，非确定性）</span></div>` +
      `<p class="dm-section-title">五维评估</p><table class="dm-table"><thead><tr><th>维度</th><th>分</th><th>判</th><th>说明</th></tr></thead><tbody>${dims}</tbody></table>` +
      `<p class="dm-section-title">风险</p><ul class="dm-list">${(r.risks || []).map((x) => `<li>${esc(x && typeof x === 'object' ? (x.name ? x.name + '：' : '') + (x.reason || x.text || '') : x)}</li>`).join('')}</ul>` +
      `<p class="dm-section-title">机会</p><ul class="dm-list">${(r.opportunities || []).map((x) => `<li>${esc(x && typeof x === 'object' ? (x.name ? x.name + '：' : '') + (x.reason || x.text || '') : x)}</li>`).join('')}</ul>` +
      (tl ? `<p class="dm-section-title">时间线</p><ol class="dm-list">${tl}</ol>` : '') +
      `<p class="dm-section-title">务实建议</p><ul class="dm-list">${(r.advice || []).map((a) => `<li>${esc(a && typeof a === 'object' ? a.text || '' : a)}</li>`).join('')}</ul>` +
      ''; // 边界由页尾 #dmBoundary 统一展示
  } catch (e) {
    console.warn('项目评估失败', e);
    box.innerHTML = '<div class="empty-state">评估失败：' + esc(e && e.message ? e.message : String(e)) + '</div>';
  }
}

function runDecisionOutlook() {
  const box = $('#dmOutlookResult');
  if (!box) return;
  if (!ENGINE.DecisionAdvisor || typeof ENGINE.DecisionAdvisor.eventOutlook !== 'function') {
    renderDecisionNotice();
    box.innerHTML = '<div class="empty-state">决策引擎未就绪，请重试或检查 src/index.js。</div>';
    return;
  }
  const event = ($('#dmOutlookEvent')?.value || '').trim() || '已发生之事';
  const startDate = $('#dmOutlookDate')?.value || fmtDate(new Date());
  try {
    const r = ENGINE.DecisionAdvisor.eventOutlook({ event: { name: event }, startDate });
    const traj = ['start', 'develop', 'turn', 'result'].map((k) => {
      const labels = { start: '起', develop: '承', turn: '转', result: '合' };
      return r.trajectory && r.trajectory[k] ? `<li><b>${labels[k]}：</b>${esc(r.trajectory[k])}</li>` : '';
    }).filter(Boolean).join('');
    const hz = r.horizon && typeof r.horizon === 'object'
      ? ['near', 'mid', 'far'].map((k) => {
        const labels = { near: '近期', mid: '中期', far: '远期' };
        return r.horizon[k] ? `<li><b>${labels[k]}：</b>${esc(r.horizon[k])}</li>` : '';
      }).filter(Boolean).join('')
      : (r.horizon ? `<li>${esc(r.horizon)}</li>` : '');
    box.innerHTML =
      `<p class="dm-section-title">事态走向 · ${esc(r.developTo || '')}</p>` +
      (traj ? `<ol class="dm-list">${traj}</ol>` : '') +
      (hz ? `<p class="dm-section-title">应期参照</p><ul class="dm-list">${hz}</ul>` : '') +
      `<p class="dm-section-title">趋吉避凶（务实为主）</p><ul class="dm-list">${(r.remedies || []).map((x) => `<li>${esc(x && typeof x === 'object' ? (x.text || '') : x)}${x && x.type ? '（' + esc(x.type) + '）' : ''}</li>`).join('')}</ul>` +
      ''; // 边界由页尾 #dmBoundary 统一展示
  } catch (e) {
    console.warn('事态展望失败', e);
    box.innerHTML = '<div class="empty-state">展望失败：' + esc(e && e.message ? e.message : String(e)) + '</div>';
  }
}

/* ==========================================================================
 * 阶段二：起名 / 梦境 / 梅花 UI
 * ========================================================================== */

function renderNamingNotice() {
  const el = $('#nmNotice');
  if (!el) return;
  const miss = !ENGINE.Naming || typeof ENGINE.Naming.analyzeName !== 'function' || !DATA.namingTables;
  el.hidden = !miss;
  if (miss) el.textContent = '起名引擎或数据表加载中或缺失，分析暂不可用；其余功能不受影响。';
}

/** 取起名出生信息 ctx：出生日期按公历/农历切换换算，时辰未知则省略 */
function namingBirthCtx() {
  const y = Number($('#nmYear')?.value);
  const m = Number($('#nmMonth')?.value);
  const d = Number($('#nmDay')?.value);
  if (![y, m, d].every((n) => Number.isInteger(n) && n > 0)) return null;
  let sy = y, sm = m, sd = d;
  if ($('#nmCalendar')?.value === 'lunar') {
    if (!ENGINE.LunarConvert || typeof ENGINE.LunarConvert.lunarToSolar !== 'function') return null;
    try {
      const r = ENGINE.LunarConvert.lunarToSolar(y, m, d);
      if (!r.found || !r.iso) return null;
      [sy, sm, sd] = r.iso.split('-').map(Number);
    } catch (e) { return null; }
  }
  const hourSel = $('#nmHour')?.value;
  const birth = { year: sy, month: sm, day: sd };
  if (hourSel !== '' && hourSel != null) birth.hour = Number(hourSel);
  return birth;
}

function runNamingAnalyze() {
  const box = $('#view-naming #nmResult');
  if (!box) return;
  const name = ($('#nmName')?.value || '').trim();
  const surname = ($('#nmSurname')?.value || '').trim();
  const givenName = ($('#nmGiven')?.value || '').trim();
  if (!name && !(surname && givenName)) {
    box.innerHTML = '<div class="empty-state">请填写姓名，或分别填写姓与名。</div>';
    return;
  }
  if (!ENGINE.Naming || typeof ENGINE.Naming.analyzeName !== 'function' || !DATA.namingTables) {
    renderNamingNotice();
    box.innerHTML = '<div class="empty-state">起名引擎或数据表未就绪，请重试或检查 data/naming-tables.json。</div>';
    return;
  }
  const birth = namingBirthCtx();
  const ctx = { gender: $('#nmGender')?.value || '男', deps: {} };
  if (name) ctx.name = name;
  if (surname) ctx.surname = surname;
  if (givenName) ctx.givenName = givenName;
  if (birth) ctx.birth = birth;
  if (ENGINE.Zaoming && typeof ENGINE.Zaoming.takeYongshen === 'function') ctx.deps.zaoming = ENGINE.Zaoming;
  if (ENGINE.Hunyin && typeof ENGINE.Hunyin.paipan === 'function') ctx.deps.hunyin = ENGINE.Hunyin;
  try {
    state.ui.nmLast = ENGINE.Naming.analyzeName(ctx);
    state.ui.nmSuggestions = null;
    renderNamingResult();
  } catch (e) {
    console.warn('姓名分析失败', e);
    box.innerHTML = '<div class="empty-state">分析失败：' + esc(e && e.message ? e.message : String(e)) + '</div>';
  }
}

function runNamingSuggest() {
  const box = $('#view-naming #nmResult');
  if (!box) return;
  if (!ENGINE.Naming || typeof ENGINE.Naming.suggestNames !== 'function' || !DATA.namingTables) {
    renderNamingNotice();
    box.innerHTML = '<div class="empty-state">起名引擎或数据表未就绪，请重试或检查 data/naming-tables.json。</div>';
    return;
  }
  const name = ($('#nmName')?.value || '').trim();
  const surname = ($('#nmSurname')?.value || '').trim();
  if (!surname && name) surname = Array.from(name)[0] || '';
  if (!surname) {
    box.innerHTML = '<div class="empty-state">请先填写姓名或姓氏，再生成候选名。</div>';
    return;
  }
  const birth = namingBirthCtx();
  const ctx = { surname, gender: $('#nmGender')?.value || '男', deps: {} };
  if (birth) ctx.birth = birth;
  if (ENGINE.Zaoming && typeof ENGINE.Zaoming.takeYongshen === 'function') ctx.deps.zaoming = ENGINE.Zaoming;
  if (ENGINE.Hunyin && typeof ENGINE.Hunyin.paipan === 'function') ctx.deps.hunyin = ENGINE.Hunyin;
  try {
    state.ui.nmSuggestions = ENGINE.Naming.suggestNames(ctx);
    renderNamingResult();
  } catch (e) {
    console.warn('候选名生成失败', e);
    box.innerHTML = '<div class="empty-state">候选名生成失败：' + esc(e && e.message ? e.message : String(e)) + '</div>';
  }
}

function renderNamingResult() {
  const box = $('#view-naming #nmResult');
  const r = state.ui.nmLast;
  const sug = state.ui.nmSuggestions;
  if (!box || (!r && !sug)) return;
  const $b = $('#nmBoundary');
  if ($b) $b.textContent = (r && r.boundary) || (sug && sug.boundary) || '';
  let html = '';
  if (r) {
    const detail = r._wugeDetail || {};
    const geKeys = ['tian', 'ren', 'di', 'wai', 'zong'];
    const geLabels = { tian: '天格', ren: '人格', di: '地格', wai: '外格', zong: '总格' };
    const wuge = geKeys.map((k) => {
      const g = (r.wuge && r.wuge[k] && r.wuge[k][0]) || detail[k] || {};
      return `<div class="nm-ge" data-verdict="${esc(g.verdict || '平')}">` +
        `<span class="nm-ge__label">${geLabels[k]}</span>` +
        `<span class="nm-ge__num">${esc(g.number != null ? g.number : (g.value != null ? g.value : '—'))}</span>` +
        `<span class="nm-ge__verdict">${esc(g.verdict || '平')}${g.element ? ' · ' + esc(g.element) : ''}</span>` +
        (g.note ? `<span class="nm-ge__note">${esc(g.note)}</span>` : '') +
      `</div>`;
    }).join('');
    const sc = r.scores || {};
    html +=
      `<div class="nm-head"><h3>${esc(r.name || '—')}</h3><span class="nm-seal">名</span><span class="nm-tag">${esc(r.verdict || '')}</span></div>` +
      (ENGINE.PlainReading && typeof ENGINE.PlainReading.namingReading === 'function'
        ? (() => { try { const rd = ENGINE.PlainReading.namingReading(r); return rd.known ? `<div class="plain-reading">${verdictBadgeHtml(rd)}<div class="plain-reading__headline">${esc(rd.headline)}</div><p class="plain-reading__plain">${esc(rd.plain)}</p>${rd.actions && rd.actions.length ? `<ul class="plain-reading__actions">${rd.actions.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}</div>` : ''; } catch (e) { return ''; } })()
        : '') +
      `<div class="nm-score"><strong>${esc(sc.total != null ? sc.total : '—')}</strong><span>综合评分（文化层加权，非确定性） · 五格 ${esc(sc.wuge)} / 三才 ${esc(sc.sanHe)} / 五行 ${esc(sc.wuxing)} / 音义 ${esc(sc.yinyi)}</span></div>` +
      `<div class="nm-wuge">${wuge}</div>` +
      `<div class="nm-section"><h4>三才配置</h4><p><b>${esc(r.sane && r.sane.verdict)}</b> ${esc(r.sane && r.sane.config || '')}${r.sane && r.sane.note ? ' — ' + esc(r.sane.note) : ''}</p></div>` +
      `<div class="nm-section"><h4>五行补益</h4><p><b>${esc(r.wuxing && r.wuxing.match)}</b> ${esc(r.wuxing && r.wuxing.note || '')}</p></div>` +
      `<div class="nm-section"><h4>音义</h4><p>${esc(r.yinyi && r.yinyi.note || '')}</p>` +
        (r.yinyi && r.yinyi.meaning && Array.isArray(r.yinyi.meaning.chars)
          ? `<ul>${r.yinyi.meaning.chars.map((c) => `<li>${esc(c.char)}：${esc(c.meaning)}（声调 ${c.tone || '未收'}）</li>`).join('')}</ul>` : '') +
      `</div>` +
      `<div class="nm-section"><h4>建议</h4><ul>${(r.advice || []).map((a) => `<li>${esc(a.text || a)}</li>`).join('')}</ul></div>` +
      (r.notes ? `<div class="nm-section"><h4>备注</h4><ul>${(Array.isArray(r.notes) ? r.notes : [r.notes]).map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>` : '') +
      (r.source ? `<p class="zw-source">来源：${esc(r.source)}</p>` : '');
  }
  if (sug) {
    const list = (sug.suggestions || []).map((s) =>
      `<div class="nm-list__item"><b>${esc(s.name)}</b> <span class="nm-tag">五格 ${esc(s.wugeScore)} · 五行${esc(s.wuxingMatch)}</span>` +
      `<p>${esc(s.note)}</p></div>`).join('');
    html += `<div class="nm-section"><h4>候选名（${(sug.suggestions || []).length} 个 · 仅供参考）</h4>` +
      `<div class="nm-list">${list || '<div class="empty-state">未生成候选名，请检查姓氏用字。</div>'}</div>` +
      (sug.note ? `<p class="zw-source">${esc(sug.note)}</p>` : '') + `</div>`;
  }
  box.innerHTML = html;
  if (r) {
    try { box.insertAdjacentHTML('afterbegin', deepReadingHtml('naming', r, false)); } catch (e) { /* 不影响结果 */ }
    prependVerdictLine(box, r.verdict, r.scores && r.scores.total, r.summary, statementOf('naming', r));
  }
}

function renderDreamNotice() {
  const el = $('#drNotice');
  if (!el) return;
  const miss = !ENGINE.Dream || typeof ENGINE.Dream.interpret !== 'function' || !DATA.dreamTables;
  el.hidden = !miss;
  if (miss) el.textContent = '梦境引擎或数据表加载中或缺失，解读暂不可用；其余功能不受影响。';
}

function runDreamInterpret() {
  const box = $('#view-dream #drResult');
  if (!box) return;
  const text = ($('#drText')?.value || '').trim();
  if (!text) {
    box.innerHTML = '<div class="empty-state">请先写下梦境文本。</div>';
    return;
  }
  if (!ENGINE.Dream || typeof ENGINE.Dream.interpret !== 'function' || !DATA.dreamTables) {
    renderDreamNotice();
    box.innerHTML = '<div class="empty-state">梦境引擎或数据表未就绪，请重试或检查 data/dream-tables.json。</div>';
    return;
  }
  const ctx = { text, date: $('#drDate')?.value || fmtDate(new Date()), emotion: $('#drEmotion')?.value || '' };
  try {
    state.ui.drLast = ENGINE.Dream.interpret(ctx);
    renderDreamResult();
  } catch (e) {
    console.warn('梦境解读失败', e);
    box.innerHTML = '<div class="empty-state">解读失败：' + esc(e && e.message ? e.message : String(e)) + '</div>';
  }
}

function renderDreamResult() {
  const box = $('#view-dream #drResult');
  const r = state.ui.drLast;
  if (!box || !r) return;
  const $b = $('#drBoundary');
  if ($b) $b.textContent = r.boundary || '';
  const symbols = (r.symbols || []).map((s) =>
    `<div class="dr-symbol"><div class="dr-symbol__head"><b>${esc(s.image)}</b>` +
      `<span class="nm-tag">${esc(s.category)}</span><span class="nm-tag">${esc(s.traditional && s.traditional.emotion)}</span></div>` +
      `<div class="dr-symbol__layer"><b>传统民俗层：</b>${esc(s.traditional && s.traditional.meaning || '')}</div>` +
      `<div class="dr-symbol__layer"><b>心理象征层：</b>${esc(s.psychological && s.psychological.meaning || '')}</div>` +
      (s.traditional && s.traditional.source ? `<div class="dr-symbol__src">来源：${esc(s.traditional.source)}</div>` : '') +
    `</div>`).join('');
  const images = (r.dream && r.dream.images || []).map((i) => i.word);
  box.innerHTML =
    deepReadingHtml('dream', r) +
    `<div class="dr-head"><h3>${r.dream && r.dream.date ? esc(r.dream.date) + ' 的梦境' : '梦境解读'}</h3><span class="nm-seal">梦</span></div>` +
    (images.length ? `<p class="hint" style="margin-top:0">提取意象：${esc(images.join('、'))}</p>` : '') +
    `<div class="dr-overall"><b>${esc(r.overall && r.overall.verdict)}</b> ${esc(r.overall && r.overall.text || '')}</div>` +
    (r.themes && r.themes.length ? `<div class="nm-section"><h4>主题</h4><div class="dr-themes">${r.themes.map((t) => `<span class="dr-theme">${esc(t.name)}（${esc(t.text)}）</span>`).join('')}</div></div>` : '') +
    `<div class="nm-section"><h4>意象双层解读</h4>${symbols || '<div class="empty-state">本次未匹配到表中意象，可写下梦境原文与感受自行回味。</div>'}</div>` +
    `<div class="nm-section"><h4>建议</h4><ul>${(r.advice || []).map((a) => `<li>${esc(a.text || a)}</li>`).join('')}</ul></div>` +
    (r.source ? `<p class="zw-source">来源：${esc(r.source)}</p>` : '');
}

function setMeihuaMethod(method) {
  state.ui.mhMethod = method;
  $$('#mhMethods .seg__btn').forEach((b) => b.classList.toggle('is-active', b.dataset.method === method));
  $$('.mh-panel').forEach((p) => p.classList.toggle('is-active', p.dataset.panel === method));
}

function initMeihuaDates() {
  const el = $('#mhDate');
  if (el && !el.value) el.value = fmtDate(new Date());
  renderMeihuaNotice();
}

function renderMeihuaNotice() {
  const el = $('#mhNotice');
  if (!el) return;
  const miss = !ENGINE.Meihua || typeof ENGINE.Meihua.cast !== 'function';
  el.hidden = !miss;
  if (miss) el.textContent = '梅花引擎加载中或缺失，起卦暂不可用；其余功能不受影响。';
}

function runMeihuaCast() {
  const box = $('#mhResult');
  if (!box) return;
  if (!ENGINE.Meihua || typeof ENGINE.Meihua.cast !== 'function') {
    renderMeihuaNotice();
    box.innerHTML = '<div class="empty-state">梅花引擎未就绪，请重试或检查 src/index.js。</div>';
    return;
  }
  const method = state.ui.mhMethod || 'number';
  const ctx = { method, question: ($('#mhQuestion')?.value || '').trim() };
  if (method === 'number') {
    const a = $('#mhA')?.value, b = $('#mhB')?.value;
    if (a !== '' && a != null) ctx.a = Number(a);
    if (b !== '' && b != null) ctx.b = Number(b);
  } else if (method === 'time') {
    ctx.date = $('#mhDate')?.value || fmtDate(new Date());
    const h = $('#mhHour')?.value;
    if (h !== '' && h != null) ctx.time = Number(h);
  } else if (method === 'text') {
    ctx.text = ($('#mhText')?.value || '').trim();
  }
  try {
    state.ui.mhLast = ENGINE.Meihua.cast(ctx);
    renderMeihuaResult();
  } catch (e) {
    console.warn('梅花起卦失败', e);
    box.innerHTML = '<div class="empty-state">起卦失败：' + esc(e && e.message ? e.message : String(e)) + '</div>';
  }
}

function renderMeihuaResult() {
  const box = $('#mhResult');
  const r = state.ui.mhLast;
  if (!box || !r) return;
  const $b = $('#mhBoundary');
  if ($b) $b.textContent = r.boundary || '';
  const gu = r.gu || {}, ti = r.tiYong || {};
  const tl = r.timeline || {};
  const methodName = { number: '报数', time: '时间', text: '文字', random: '随机' }[r.method] || r.method;
  const cells = [
    ['本卦', gu.name || '—', `${gu.upper || '—'}上${gu.lower || '—'}`],
    ['动爻', `第 ${r.changingYao} 爻`, `上${r.numbers && r.numbers.upper || '—'} 下${r.numbers && r.numbers.lower || '—'}`],
    ['互卦', r.hu && r.hu.name || '—', '中间阶段取象'],
    ['变卦', r.bian && r.bian.name || '—', '结尾阶段取象'],
  ].map(([label, val, note]) => `<div class="mh-gu__cell"><span>${esc(label)}</span><b>${esc(val)}</b><span>${esc(note)}</span></div>`).join('');
  const timeline = ['start', 'develop', 'turn', 'result'].map((k) => {
    const labels = { start: '起', develop: '承', turn: '转', result: '合' };
    return tl[k] ? `<li><b>${labels[k]}：</b>${esc(tl[k])}</li>` : '';
  }).filter(Boolean).join('');
  // 六爻逐爻动变取象（梅花卷二否卦例归纳，异说并列）
  let yaoHtml = '';
  if (ENGINE.MeihuaYao && typeof ENGINE.MeihuaYao.yaoImages === 'function' && gu.upper && gu.lower) {
    try {
      const tiSide = ti.ti === gu.upper ? '上' : '下';
      const rows = ENGINE.MeihuaYao.yaoImages(gu.upper, gu.lower, tiSide);
      const tagOf = (rel) => rel === '生体' ? 'tag--good' : rel === '克体' ? 'tag--bad' : '';
      yaoHtml = rows.length ? `<div class="mh-section"><h4>六爻逐爻动变取象 <small>卷二否卦例归纳</small></h4>` +
        `<div class="mh-yao-grid">${rows.map((y) =>
          `<div class="mh-yao${y.yao === r.changingYao ? ' is-moving' : ''}">` +
          `<span class="mh-yao__name">${esc(y.yaoName)}</span><b>${esc(y.changedTrigram)}</b>` +
          `<span class="tag ${tagOf(y.relation)}">${esc(y.relation)}</span></div>`
        ).join('')}</div><small class="mh-yao__note">原文仅否卦逐爻示例，余卦按体用生克通例仿此；各派取象有异，只作取象参考、不替完整断卦。</small></div>` : '';
    } catch (e) { /* 逐爻取象失败不影响主结果 */ }
  }
  let qiYqHtml = '';
  try {
    const MY = ENGINE.MeihuaYingqi;
    const ti = r.tiYong || {};
    if (MY && typeof MY.qiYingqi === 'function' && ti.tiElement) {
      const q = MY.qiYingqi(ti.tiElement, {
        yong: ti.yong, hu: r.hu && r.hu.name, bian: r.bian && r.bian.name
      });
      if (q && q.known) { try { r.qiYingqi = q; } catch (e) { /* 只读跳过 */ } }
      if (q && q.known && q.items && q.items.length) {
        qiYqHtml = `<div class="mh-section"><h4>卦气应期 <small>《梅花易数》生体卦气迟速</small></h4>` +
          `<ul>${q.items.map(x=>`<li><b>${esc(x.layer)}「${esc(x.gu)}」${esc(x.relation)}</b>：${esc(x.speed)}（卦气 ${esc((x.zhi||[]).join('、'))}）</li>`).join('')}</ul>` +
          (q.summary ? `<p>${esc(q.summary)}</p>` : '') +
          (typeof MY.boundaryNote === 'function' ? `<small class="zw-source">${esc(MY.boundaryNote())}</small>` : '') + `</div>`;
      }
    }
  } catch (e) { /* 不影响主结果 */ }
  let yaoCiHtml = '';
  try {
    const Z = ENGINE.ZhouyiYaoci;
    if (Z && DATA.zhouyiYaoci && r.gu && r.changingYao) {
      const yc = Z.yaoCiOf(r.gu, r.changingYao, DATA.zhouyiYaoci);
      if (yc.known) {
        try { r.yaoCi = yc; } catch (e) { /* 只读跳过 */ }
        yaoCiHtml = `<div class="mh-section"><h4>动爻爻辞（第${r.changingYao}爻）</h4>` +
        `<p class="mh-yaoci"><b>${esc(yc.yaoName)}：${esc(yc.yaoText)}</b></p>` +
        `<p class="zw-source">卦辞：${esc(yc.ci)}｜${esc(yc.source)}</p></div>`;
      }
    }
  } catch (e) { /* 爻辞缺失不影响主结果 */ }
  box.innerHTML =
    deepReadingHtml('meihua', r, false) +
    `<div class="mh-head"><h3>梅花易数 · ${esc(methodName)}起卦</h3><span class="nm-seal">易</span><span class="nm-tag">${esc(r.verdict || '')}</span></div>` +
    `<div class="mh-score"><strong>${esc(r.verdict || '')}</strong><span>体用：${esc(ti.ti || '—')}（${esc(ti.tiElement || '—')}）· ${esc(ti.yong || '—')}（${esc(ti.yongElement || '—')}） — ${esc(ti.verdict || '')}（${esc(ti.relation || '')}）｜应期参考：${esc(r.yingqi || '')}</span></div>` +
    `<div class="mh-gu">${cells}</div>` +
    yaoHtml +
    yaoCiHtml +
    qiYqHtml +
    `<div class="mh-section"><h4>白话解读</h4><p>${esc(r.text || '')}</p></div>` +
    (timeline ? `<div class="mh-section"><h4>起承转合</h4><ol class="mh-timeline">${timeline}</ol></div>` : '') +
    (r.note ? `<div class="mh-section"><h4>口径说明</h4><p>${esc(r.note)}</p></div>` : '') +
    (r.source ? `<p class="zw-source">来源：${esc(r.source)}</p>` : '');
  prependVerdictLine(box, r.verdict, null, r.text, statementOf('meihua', r));
}

/* ==========================================================================
 * 阶段二：黄历每日宜忌独立视图 / 风水居家方位 UI
 * ========================================================================== */

/** 黄历独立视图：复用日历页 buildHuangli 与相同渲染结构，但使用独立日期与容器 */
function renderHuangliStandalone() {
  const box = $('#hl2Content');
  const notice = $('#hl2Notice');
  const b = $('#hl2Boundary');
  if (!box) return;
  const dateStr = state.ui.hl2Date;
  const d = parseDate(dateStr);
  const dateInput = $('#hl2Date');
  if (dateInput && dateInput.value !== dateStr) dateInput.value = dateStr;
  const H = ENGINE.Huangli;
  const info = getDayInfo(dateStr);
  const canBuild = Boolean(H && typeof H.buildHuangli === 'function' && info && DATA.huangliTables);
  if (notice) notice.hidden = canBuild;
  if (H && typeof H.boundaryNote === 'function') {
    if (b) b.textContent = H.boundaryNote();
  } else if (b) {
    b.textContent = '黄历条目为民俗文化层，各版本宜忌有异，不构成现实决策依据。';
  }
  if (!canBuild) {
    const why = !ENGINE.ready ? '历法引擎未加载'
      : (!H ? '黄历引擎尚未提供（Huangli.buildHuangli）'
        : (!DATA.huangliTables ? '黄历数据表 data/huangli-tables.json 未加载' : '当日历法数据暂不可用'));
    box.innerHTML =
      `<div class="card hl-head"><div class="hl-head__date">${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 · 星期${WEEK_CN[d.getDay()]}</div>` +
      `<div class="hl-head__gz">干支 / 农历 —</div></div>` +
      `<div class="hl-placeholder">${esc(why)}，以下为占位。请稍后重试或由维护者补齐引擎/数据；其余页面不受影响。</div>`;
    return;
  }
  let hl;
  try {
    hl = H.buildHuangli(info, { packResults: huangliPackResults(info), tables: DATA.huangliTables });
  } catch (e) {
    console.warn('黄历独立视图构建失败', e);
    box.innerHTML = '<div class="hl-placeholder">黄历构建失败：' + esc(e.message || String(e)) + '</div>';
    return;
  }
  const lunar = hl.lunar || info.lunar || {};
  const lunarStr = lunar.monthCN || lunar.dayCN
    ? `农历 ${lunar.isLeap ? '闰' : ''}${lunar.monthCN || ''}${lunar.dayCN || ''}`
    : lunarText(info);
  const g = hl.ganzhi || info.ganzhi || {};
  const ganzhiStr = [pillarName(g.year), pillarName(g.month), pillarName(g.day)].filter(Boolean).join(' · ');
  const jieqi = hl.jieqi || info.jieqi || '';
  const zhishen = hl.zhishen || {}, chongsha = hl.chongsha || {}, pengzu = hl.pengzu || {}, hou = hl.hou || {};
  const yiji = hl.yiji || {};
  const good = Array.isArray(yiji['宜']) ? yiji['宜'] : [];
  const bad = Array.isArray(yiji['忌']) ? yiji['忌'] : [];
  const tags = [];
  if (info.jianshu) tags.push(`建除 · ${typeof info.jianshu === 'object' ? info.jianshu.name : info.jianshu}`);
  if (info.huangdao) tags.push(`黄黑道 · ${info.huangdao}`);
  if (info.xiu) tags.push(`宿 · ${info.xiu}`);
  const listOr = (arr, fallback) => (arr && arr.length ? esc(arr.join('、')) : esc(fallback));
  const srcGrade = hl.sourceGrade || (DATA.huangliTables && DATA.huangliTables.yijiSource) || '';
  box.innerHTML =
    `<div class="card hl-head">` +
      `<div class="hl-head__date">${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 · 星期${WEEK_CN[d.getDay()]}</div>` +
      `<div class="hl-head__gz">${esc(ganzhiStr || '干支 —')}</div>` +
      `<div class="hl-head__meta">${esc(lunarStr)}　${hl.zodiac || info.zodiac ? '生肖 · ' + esc(hl.zodiac || info.zodiac) : ''}<br>节气 · ${esc(jieqi || '—')}</div>` +
      (tags.length ? `<div class="hl-head__tags">${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : '') +
    `</div>` +
    `<div class="card"><h2 class="card__title">本日宜忌</h2><div class="hl-yiji">` +
      `<div class="hl-yiji__col"><div class="hl-yiji__title">宜</div><div class="hl-yiji__list">${listOr(good, '暂无宜事项（规则未命中）')}</div></div>` +
      `<div class="hl-yiji__col hl-yiji__col--bad"><div class="hl-yiji__title">忌</div><div class="hl-yiji__list">${listOr(bad, '暂无忌事项（规则未命中）')}</div></div>` +
    `</div>${yiji.source ? `<p class="hl-note">宜忌来源：${esc(yiji.source)}</p>` : ''}</div>` +
    `<div class="hl-grid">` +
      `<div class="hl-block"><h3 class="hl-block__title">节气 · 物候</h3>` +
        `<div class="hl-row"><span>节气</span><b>${esc(jieqi || '—')}</b></div><div class="hl-row"><span>物候</span><b>${esc(hou.name || '—')}</b></div>` +
        (hou.note ? `<p class="hl-note">${esc(hou.note)}</p>` : '') + `</div>` +
      `<div class="hl-block"><h3 class="hl-block__title">冲煞 · 值神</h3>` +
        `<div class="hl-row"><span>冲</span><b>${esc(chongsha['冲'] || '—')}</b></div>` +
        `<div class="hl-row"><span>煞</span><b>${esc(chongsha['煞'] || '见方位页')}</b></div>` +
        `<div class="hl-row"><span>值神</span><b>${esc(zhishen.name || '—')}${zhishen['吉凶'] ? '（' + esc(zhishen['吉凶']) + '）' : ''}</b></div>` +
        (zhishen['宜忌摘要'] ? `<p class="hl-note">值神宜忌：${esc(zhishen['宜忌摘要'])}</p>` : '') +
        (chongsha.note ? `<p class="hl-note">${esc(chongsha.note)}</p>` : '') + `</div>` +
      `<div class="hl-block hl-block--full"><h3 class="hl-block__title">彭祖百忌</h3>` +
        (pengzu.ganTaboo || pengzu.zhiTaboo
          ? `<div class="hl-pengzu"><span>${esc(pengzu.ganTaboo || '—')}</span>　<span>${esc(pengzu.zhiTaboo || '—')}</span></div>`
          : `<div class="hl-pengzu">当日干支无对应彭祖百忌条目。</div>`) +
        (pengzu.note ? `<p class="hl-note">${esc(pengzu.note)}</p>` : '') +
        (pengzu.source ? `<p class="hl-note">出处：${esc(pengzu.source)}</p>` : '') + `</div>` +
    `</div>` +
    (srcGrade || hl.note ? `<div class="hl-source"><b>宜忌来源等级说明</b><br>${esc(srcGrade || '')}${srcGrade && hl.note && hl.note !== srcGrade ? '<br>' + esc(hl.note) : ''}</div>` : '');
}

function renderFengshuiNotice() {
  const el = $('#fsNotice');
  if (!el) return;
  const any = ENGINE.Fangwei || ENGINE.Compass || ENGINE.Xuankong || ENGINE.Minggua || ENGINE.AnnualOverview || ENGINE.ZaofuGods;
  el.hidden = Boolean(any);
  if (!any) el.textContent = '方位引擎加载中或缺失，相关板块显示占位；其余功能不受影响。';
}

/** 解析「子山午向」→ { shan, xiang }：优先用引擎 parseZuoshan，否则本地兜底 */
function fsParseZuoshan(text) {
  const raw = String(text || '').trim();
  if (ENGINE.Fangwei && typeof ENGINE.Fangwei.parseZuoshan === 'function') {
    try {
      const r = ENGINE.Fangwei.parseZuoshan(raw);
      if (r && r.shan) return r;
    } catch (e) { /* 回落本地解析 */ }
  }
  const m = raw.match(/^(子|丑|寅|卯|辰|巳|午|未|申|酉|戌|亥|壬|癸|甲|乙|丙|丁|庚|辛|乾|坤|艮|巽)\s*山?\s*(?:(子|丑|寅|卯|辰|巳|午|未|申|酉|戌|亥|壬|癸|甲|乙|丙|丁|庚|辛|乾|坤|艮|巽)\s*向?)?/);
  return m ? { shan: m[1], xiang: m[2] || null } : { shan: null, xiang: null };
}

function runFengshui() {
  const box = $('#fsResult');
  if (!box) return;
  const year = Number($('#fsYear')?.value) || new Date().getFullYear();
  const zuoshanText = ($('#fsZuoshan')?.value || '').trim();
  const parsed = fsParseZuoshan(zuoshanText);
  const birthYear = Number($('#fsBirthYear')?.value);
  const gender = $('#fsGender')?.value || '男';
  const degreeVal = $('#fsDegree')?.value;
  const degree = degreeVal === '' || degreeVal == null ? null : Number(degreeVal);
  const r = { year, zuoshanText, parsed, sections: [], boundary: '' };
  const push = (title, html, source, boundary) => r.sections.push({ title, html, source, boundary });
  const collectBoundary = (text) => {
    if (text && !r.boundary) r.boundary = text;
  };

  // 1) 年度方位吉凶 24 山图
  if (ENGINE.AnnualOverview && typeof ENGINE.AnnualOverview.overview === 'function') {
    try {
      const ov = ENGINE.AnnualOverview.overview(year);
      const grid = (ov.mountains || []).map((m) =>
        `<div class="fs-shan" data-sanity="${esc(m.sanity)}" title="${esc(m.gods && m.gods.map((x) => x.name).join('、') || '')}"><b>${esc(m.shan)}</b><small>${esc(m.sanity)} · ${esc(m.direction || '')}</small></div>`).join('');
      const sm = ov.summary || {};
      push('年度方位吉凶（24山图）',
        `<p class="fs-star-line">${esc(year)}年（${esc(ov.ganzhi || '—')}）：吉 ${(sm.auspicious || []).length} · 凶 ${(sm.inauspicious || []).length} · 平 ${(sm.neutral || []).length}</p>` +
        `<div class="fs-grid">${grid}</div>` +
        (ov.keyNotes && ov.keyNotes.length ? `<ul>${ov.keyNotes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''),
        ov.source, ov.boundary);
      collectBoundary(ov.boundary);
    } catch (e) { console.warn('年度方位总览失败', e); }
  }

  // 2) 玄空飞星盘
  if (ENGINE.Xuankong && parsed.shan && parsed.xiang) {
    try {
      const yun = ENGINE.Xuankong.yunOfYear ? ENGINE.Xuankong.yunOfYear(year) : null;
      if (yun) {
        const pan = ENGINE.Xuankong.paiPan({ yun, zuoshan: parsed.shan, xiangshan: parsed.xiang });
        // 九宫按洛书排列（行列从上到下、左到右）：巽4 离9 坤2 / 震3 中5 兑7 / 艮8 坎1 乾6
        const order = [4, 9, 2, 3, 5, 7, 8, 1, 6];
        const cell = (i) => `<div class="fs-jiu__cell${i === 4 ? ' is-center' : ''}">山${esc(pan['山盘'] && pan['山盘'][i - 1])}<b>向${esc(pan['向盘'] && pan['向盘'][i - 1])}</b><span>运${esc(pan['运盘'] && pan['运盘'][i - 1])}</span></div>`;
        push('玄空飞星盘（九宫）',
          `<p class="fs-star-line">${esc(yun)}运 · ${esc(pan.zuoshan)}山${esc(pan.xiangshan)}向 · ${esc(pan.isJian ? '兼向' : '下卦')}｜格局：<b>${esc(pan['格局'] && pan['格局'].name)}</b>（${esc(pan['格局'] && pan['格局'].verdict)}）</p>` +
          `<div class="fs-jiu">${order.map(cell).join('')}</div>` +
          (pan['格局'] && pan['格局'].note ? `<p class="fs-star-line">${esc(pan['格局'].note)}</p>` : ''),
          '玄空飞星派·三元九运（文化层，原文待考）', ENGINE.Xuankong.boundaryNote ? ENGINE.Xuankong.boundaryNote() : '');
        collectBoundary(ENGINE.Xuankong.boundaryNote ? ENGINE.Xuankong.boundaryNote() : '');
      }
    } catch (e) { console.warn('玄空排盘失败', e); }
  }

  // 3) 命卦八宅（出生年+性别）
  if (ENGINE.Minggua && Number.isInteger(birthYear)) {
    try {
      const mg = ENGINE.Minggua.mingGuaOf(birthYear, gender);
      const stars = ENGINE.Minggua.fangWeiStars(mg.gua);
      const line = (arr) => (arr || []).map((s) => `<li>${esc(s.star)}（${esc(s.verdict)}）：${esc(s.modern || s.fang)}</li>`).join('');
      const dw = parsed.shan ? ENGINE.Minggua.evaluateDwelling(mg.gua, zuoshanText) : null;
      push('命卦八宅',
        `<p class="fs-star-line">${esc(birthYear)}年${esc(gender)}命：<b>${esc(mg.name)}</b>（${esc(mg.gua)} · ${esc(mg.eastOrWest)}）· ${esc(mg.note)}</p>` +
        `<div class="fs-star-line"><b>四吉方：</b><ul>${line(stars.good)}</ul><b>四凶方：</b><ul>${line(stars.bad)}</ul></div>` +
        (dw ? `<p class="fs-star-line">坐向判定：${esc(dw.verdict)} · ${esc(dw.star || '')} — ${esc(dw.note)}</p>` : ''),
        mg.source, ENGINE.Minggua.boundaryNote ? ENGINE.Minggua.boundaryNote() : '');
      collectBoundary(ENGINE.Minggua.boundaryNote ? ENGINE.Minggua.boundaryNote() : '');
    } catch (e) { console.warn('命卦八宅失败', e); }
  }

  // 4) 修造吉神方
  if (ENGINE.ZaofuGods) {
    try {
      const zg = ENGINE.ZaofuGods.godsOf(year);
      const groups = (zg.groups || []).map((g) =>
        `<div class="fs-section"><h4>${esc(g.name)}</h4><ul>${(g.items || []).map((it) => `<li>${esc(it.god)}：${esc(it.fang)}（${esc(it.modern || '')}）</li>`).join('')}</ul></div>`).join('');
      push('修造吉神方', `<p class="fs-star-line">${esc(zg.ganzhi || '')}年四组吉神方：</p>${groups}`, zg.groups && zg.groups[0] && zg.groups[0].source || '', ENGINE.ZaofuGods.boundaryNote ? ENGINE.ZaofuGods.boundaryNote() : '');
      collectBoundary(ENGINE.ZaofuGods.boundaryNote ? ENGINE.ZaofuGods.boundaryNote() : '');
    } catch (e) { console.warn('修造吉神方失败', e); }
  }

  // 5.5) 年凶神方（协纪义例一：丧门/吊客/官符/白虎/死符/小耗/大耗/飞廉）
  const yearGZ = (ENGINE.ZR && typeof ENGINE.ZR.ganzhiYearIndex === 'function') ? ENGINE.ZR.ganzhiYearIndex(year) : null;
  const fengshuiYearZhi = yearGZ ? HY_ZHI[((yearGZ.zi % 12) + 12) % 12] : '';
  const fengshuiYearGan = yearGZ ? '甲乙丙丁戊己庚辛壬癸'[((yearGZ.gi % 10) + 10) % 10] : '';
  if (ENGINE.ShenshaXiong && fengshuiYearZhi) {
    try {
      const xs = ENGINE.ShenshaXiong.xiongShaOfYear(fengshuiYearZhi, fengshuiYearGan);
      if (xs.known) push('年凶神方（协纪义例一）',
        `<p class="fs-star-line">${esc(xs.yearZhi)}年凶神方位：</p>` +
        `<ul>${xs.list.map(x=>`<li><b>${esc(x.name)}</b>：${esc(x.fang)}（${esc(x.note)}）</li>`).join('')}` +
        (xs.jinShen && xs.jinShen.known ? `<li><b>金神</b>：${esc(xs.jinShen.fangs.join('、'))}（${esc(xs.jinShen.note)}）</li>` : '') + `</ul>`,
        xs.list[0] && xs.list[0].source || '', xs.boundary);
      collectBoundary(xs.boundary);
    } catch (e) { console.warn('年凶神方失败', e); }
  }

  // 5) 罗盘方位图
  if (ENGINE.Compass && Number.isFinite(degree)) {
    try {
      const sim = ENGINE.Compass.simulate(degree);
      let gxHtml = '';
      try {
        const FG = ENGINE.FenjinGuxu;
        const gz = sim.fenjin && sim.fenjin.fenjin && sim.fenjin.fenjin.ganzhi;
        if (FG && gz) {
          const j = FG.fenjinGuxuOf(gz);
          if (j.known) gxHtml = `<p class="fs-star-line"><b>孤虚旺相（《罗经顶门针》）</b>：${esc(j.kind)}${j.usable ? '（可用）' : '（忌用）'}——${esc(j.note)}</p>`;
        }
      } catch (e) { /* 不影响罗盘 */ }
      push('罗盘方位图',
        `<div class="fs-compass"><b>${esc(sim.shan)}山</b></div>` +
        `<p class="fs-star-line">${esc(sim.summary || '')}</p>` +
        `<p class="fs-star-line">分金：${esc(sim.fenjin && sim.fenjin.fenjin ? sim.fenjin.fenjin.name || '—' : '—')}｜${esc(sim.jianxiang && sim.jianxiang.isJian ? '兼' + sim.jianxiang.jianShan + '山' : '下卦正位')}</p>` +
        gxHtml,
        '', ENGINE.Compass.boundaryNote ? ENGINE.Compass.boundaryNote() : '');
      collectBoundary(ENGINE.Compass.boundaryNote ? ENGINE.Compass.boundaryNote() : '');
    } catch (e) { console.warn('罗盘模拟失败', e); }
  } else if (ENGINE.Fangwei && parsed.shan) {
    // 无罗盘角时，至少显示 Fangwei 坐山粗判（太岁/岁破/三煞/五黄）
    try {
      const dayInfo = getDayInfo(fmtDate(new Date()));
      const ev = ENGINE.Fangwei.evaluateZuoshan(DATA.fangweiTables || undefined, zuoshanText, dayInfo || {}, []);
      push('坐山方位粗判（通书）',
        `<p class="fs-star-line"><b>${esc(ev.verdict)}（${esc(ev.score)}分）</b> ${esc(ev.summary || '')}</p>` +
        `<ul>${(ev.points || []).map((p) => `<li>${esc(p.rule)}（${esc(p.verdict)}）：${esc(p.note)}</li>`).join('')}</ul>`,
        ev.source, '坐山分金涉及师承口传，此为通书层面的粗判，不作施工依据。');
      collectBoundary('坐山分金涉及师承口传，此为通书层面的粗判，不作施工依据。');
    } catch (e) { console.warn('坐山粗判失败', e); }
  }

  if (!r.boundary) r.boundary = '方位吉凶、玄空飞星、八宅命卦、修造吉神方与罗盘均为民俗文化层参考，各派口诀有异、原文待考，不作施工或现实决策依据。';

  state.ui.fsLast = r;
  renderFengshuiResult();
}

function renderFengshuiResult() {
  const box = $('#fsResult');
  const r = state.ui.fsLast;
  if (!box || !r) return;
  const $b = $('#fsBoundary');
  if ($b) $b.textContent = r.boundary || '方位民俗文化层参考，各派口诀有异，不构成现实决策依据。';
  const sections = (r.sections || []).map((s) =>
    `<div class="card fs-section"><h3 class="card__title" style="margin:0 0 8px">${esc(s.title)}</h3>${s.html}` +
    (s.source ? `<p class="zw-source">来源：${esc(s.source)}</p>` : '') +
    (s.boundary ? `<p class="fs-boundary" style="margin:8px 0 0">${esc(s.boundary)}</p>` : '') + `</div>`).join('');
  const classicsNote = `<details class="card fs-classics"><summary class="card__title">典籍源流：形势派与理气派 <small>为什么本页不做"山环水抱"判断</small></summary>` +
    `<div class="tool-card__body"><p>风水分两派：<b>形势派</b>（峦头）宗《葬经》郭璞「葬者乘生气也」「气乘风则散，界水则止」「风水之法，得水为上，藏风次之」「千尺为势，百尺为形，势来形止，是谓全气」——须实地勘验山川形势，没有可严格计算的起例，故本页不做此类判断。</p>` +
    `<p><b>理气派</b>以方位、飞星、命卦、分金起例推算——本页的方位吉凶、玄空飞星、八宅命卦、修造吉神方、罗盘分金均属此派，是可计算的文化层展示。</p>` +
    `<p class="hint">二派关系：形势为体、理气为用。本页只做理气层，形势层请实地勘验或咨询专业人士。</p>` +
    `<p class="zw-source">形势派依据：《葬经》（郭璞）气感篇/因势篇，见 docs/协纪原文/葬经-郭璞-气感因势篇.md</p></div></details>`;
  let guxuHtml = '';
  try {
    const FG = ENGINE.FenjinGuxu;
    if (FG && DATA.fenjinTables && Array.isArray(DATA.fenjinTables.fenjin120)) {
      const a = FG.annotateFenjin120(DATA.fenjinTables.fenjin120);
      if (a.known) {
        const byKind = k => a.rows.filter(x=>x.kind===k).map(x=>x.shan.replace('山','')+x.ganzhi).join('、');
        guxuHtml = `<details class="card"><summary class="card__title">分金孤虚·龟甲空亡速查 <small>《罗经顶门针》· 旺相${a.good}位 / 忌用${a.bad}位</small></summary>` +
          `<div class="tool-card__body"><p>每山五位分金，按天干判：<b>丙丁庚辛为旺相可用</b>；<b>甲乙壬癸为孤虚</b>；<b>戊己为龟甲空亡</b>。</p>` +
          `<p class="hint">旺相（${a.good}位）：${esc(byKind('旺相'))}</p>` +
          `<p class="hint">孤虚（${a.rows.filter(x=>x.kind==='孤虚').length}位）：${esc(byKind('孤虚'))}</p>` +
          `<p class="hint">龟甲空亡（${a.rows.filter(x=>x.kind==='龟甲空亡').length}位）：${esc(byKind('龟甲空亡'))}</p>` +
          `<p class="zw-source">${esc(a.source)}｜${esc(a.boundary)}</p></div></details>`;
      }
    }
  } catch (e) { /* 不影响主结果 */ }
  box.innerHTML = classicsNote + guxuHtml + (sections || '<div class="empty-state">相关方位引擎或数据未就绪；请检查引擎/数据后重试，其余功能不受影响。</div>');
}

/**
 * 首页常用功能快捷区：芯片点击复用 navigate；最近使用的 3 个模块记住并排最前（localStorage）。
 * 存储失败时静默降级：芯片仍可点，只是不记忆顺序。
 */
const QUICK_FREQUENT_KEY = 'zr_quick_frequent';
function initQuickEntry() {
  const wrap = $('#quickEntryChips');
  if (!wrap) return;
  const chips = $$('.quick-chip', wrap);
  if (!chips.length) return;
  let recent = [];
  try { recent = JSON.parse(localStorage.getItem(QUICK_FREQUENT_KEY) || '[]'); } catch (e) { recent = []; }
  if (!Array.isArray(recent)) recent = [];
  recent = recent.filter((k) => chips.some((c) => c.dataset.key === k)).slice(0, 3);
  // 常用芯片置顶并高亮
  for (const k of recent.slice().reverse()) {
    const c = chips.find((x) => x.dataset.key === k && x.parentNode === wrap);
    if (c) { c.classList.add('is-frequent'); wrap.insertBefore(c, wrap.firstChild); }
  }
  wrap.addEventListener('click', (e) => {
    const chip = e.target.closest && e.target.closest('.quick-chip');
    if (!chip || !chip.dataset.go) return;
    // 记住使用：去重后置顶，保留最近 3 个
    const key = chip.dataset.key || chip.dataset.go;
    let r = [];
    try { r = JSON.parse(localStorage.getItem(QUICK_FREQUENT_KEY) || '[]'); } catch (err) { r = []; }
    if (!Array.isArray(r)) r = [];
    r = [key].concat(r.filter((x) => x !== key)).slice(0, 3);
    try { localStorage.setItem(QUICK_FREQUENT_KEY, JSON.stringify(r)); } catch (err) { /* 存储不可用，忽略 */ }
    navigate(chip.dataset.go);
    // 小六壬等在折叠卡内的模块：跳转后自动展开对应卡片并滚动到它
    if (chip.dataset.focus === 'xiaoliuren') {
      // navigate() 会把 .scroll-body 复位到顶部，故用 rAF 延后一帧再滚，
      // 且直接滚真正的滚动容器（不是 window），否则点击后仍停在页面顶部要手动下滑。
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const card = $('#xlrsCard');
        const body = $('#view-profile .scroll-body');
        if (!card || !body) return;
        card.open = true;
        const top = card.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop - 8;
        body.scrollTo ? body.scrollTo({ top, behavior: 'smooth' }) : (body.scrollTop = top);
      }));
    }
  });
}

function bindEvents() {
  // 导航
  $$('.tab').forEach((t) => t.addEventListener('click', () => navigate(t.dataset.go)));
  initQuickEntry();
  // 分组抽屉：每个视图 topbar 注入「目录」按钮，点击展开
  $$('.view .topbar').forEach((bar) => {
    if (bar.querySelector('.nav-trigger')) return;
    // 非首页视图：在目录按钮前注入「返回主页面」（⌂），一键回日历首页
    const view = bar.closest('.view');
    if (view && view.dataset.view !== 'calendar') {
      const home = document.createElement('button');
      home.type = 'button';
      home.className = 'icon-btn home-trigger';
      home.setAttribute('aria-label', '返回主页面');
      home.title = '返回主页面';
      home.textContent = '⌂';
      home.addEventListener('click', () => navigate('calendar'));
      const first0 = bar.firstElementChild;
      if (first0) bar.insertBefore(home, first0); else bar.appendChild(home);
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'icon-btn nav-trigger';
    btn.setAttribute('aria-label', '打开目录导航');
    btn.title = '目录导航';
    btn.textContent = '☰';
    const first = bar.firstElementChild;
    if (first) bar.insertBefore(btn, first); else bar.appendChild(btn);
    btn.addEventListener('click', openNavDrawer);
  });
  const tabMore = $('#tabMore');
  if (tabMore) tabMore.addEventListener('click', openNavDrawer);
  const navClose = $('#navClose');
  if (navClose) navClose.addEventListener('click', closeNavDrawer);
  const navScrim = $('#navScrim');
  if (navScrim) navScrim.addEventListener('click', closeNavDrawer);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.ui.navOpen) closeNavDrawer();
  });
  $$('[data-group-toggle]').forEach((b) => b.addEventListener('click', () => toggleNavGroup(b.dataset.groupToggle)));
  $$('.nav-item').forEach((n) => n.addEventListener('click', () => {
    const view = n.dataset.go;
    navigate(view);
    if (n.dataset.focus === 'knowledge') {
      const k = $('#knowledgeCard');
      if (k) k.open = true;
    }
  }));
  $('#engineBannerRetry').addEventListener('click', async () => {
    showBanner('正在重新加载引擎与数据…');
    await boot();
  });

  // 日历
  $('#prevMonth').addEventListener('click', () => {
    state.ui.calMonth -= 1;
    if (state.ui.calMonth < 0) { state.ui.calMonth = 11; state.ui.calYear -= 1; }
    renderCalendar();
  });
  $('#nextMonth').addEventListener('click', () => {
    state.ui.calMonth += 1;
    if (state.ui.calMonth > 11) { state.ui.calMonth = 0; state.ui.calYear += 1; }
    renderCalendar();
  });
  $('#backToday').addEventListener('click', () => {
    const now = new Date();
    state.ui.calYear = now.getFullYear(); state.ui.calMonth = now.getMonth();
    setSelectedDate(fmtDate(now));
    renderCalendar();
  });
  $('#calendarGrid').addEventListener('click', (e) => {
    const cell = e.target.closest('[data-date]');
    if (!cell) return;
    setSelectedDate(cell.dataset.date);
    renderCalendar();
    navigate('day');
  });
  $('#themeToggle').addEventListener('click', () => applyTheme(state.settings.theme === 'dark' ? 'light' : 'dark'));

  // 协纪新增：岁时纪事（两个入口）+ 日出日落卡片折叠时补渲染
  const annualBind = (which) => {
    const isProfile = which === 'profile';
    const yearSel = isProfile ? '#annualYearProfile' : '#annualYear';
    const refreshSel = isProfile ? '#annualRefreshProfile' : '#annualRefresh';
    const yearEl = $(yearSel), refreshEl = $(refreshSel);
    if (!yearEl || !refreshEl) return;
    if (!yearEl.value) yearEl.value = String(new Date().getFullYear());
    yearEl.addEventListener('change', () => renderAnnualCustoms(which));
    yearEl.addEventListener('input', () => renderAnnualCustoms(which));
    refreshEl.addEventListener('click', () => renderAnnualCustoms(which));
  };
  annualBind('calendar');
  annualBind('profile');

  // 命卦与八宅方位（我的页折叠卡）：年份/性别变更即重算，展开时补渲染
  const mgCard = $('#mingguaCard'), mgYear = $('#mingguaYear'), mgGender = $('#mingguaGender');
  if (mgYear) mgYear.addEventListener('change', renderMingguaCard);
  if (mgYear) mgYear.addEventListener('input', renderMingguaCard);
  if (mgGender) mgGender.addEventListener('change', renderMingguaCard);
  if (mgCard) mgCard.addEventListener('toggle', () => { if (mgCard.open) renderMingguaCard(); });

  // 山家洪范五行（方位页小卡）：坐山变更即重算，进入方位页时按选中日期刷新
  const hfSel = $('#hongfanShan');
  if (hfSel) hfSel.addEventListener('change', () => renderHongfanCard(state.selectedDate));

  // 岁神与干支雅称 / 春牛经：年份变更即重算，按钮强制刷新
  if ($('#suishenYear')) {
    $('#suishenYear').addEventListener('change', renderSuishenCard);
    $('#suishenYear').addEventListener('input', renderSuishenCard);
  }
  if ($('#suishenRefresh')) $('#suishenRefresh').addEventListener('click', renderSuishenCard);
  if ($('#chunniuYear')) {
    $('#chunniuYear').addEventListener('change', renderChunniuCard);
    $('#chunniuYear').addEventListener('input', renderChunniuCard);
  }
  const sunCard = $('#sunriseCard');
  if (sunCard) sunCard.addEventListener('toggle', () => {
    if (sunCard.open && state.view === 'day') renderSunriseCard(state.selectedDate, getDayInfo(state.selectedDate));
  });
  const juan4Card = $('#juan4Card');
  if (juan4Card) juan4Card.addEventListener('toggle', () => {
    if (juan4Card.open && state.view === 'day') renderJuan4Card(state.selectedDate);
  });

  // 神煞起例图谱：分组 tab 切换 + 折叠展开时补渲染
  const atlasTabs = $('#qiliAtlasTabs');
  if (atlasTabs) atlasTabs.addEventListener('click', (e) => {
    const b = e.target.closest('[data-group]');
    if (!b || b.hidden) return;
    qiliAtlasGroup = b.dataset.group;
    renderQiliAtlas();
  });
  const atlasCard = $('#qiliAtlasCard');
  if (atlasCard) atlasCard.addEventListener('toggle', () => { if (atlasCard.open) renderQiliAtlas(); });

  // 典籍原文检索：搜索框回车/输入 + 卷次下拉切换 + 折叠展开时补渲染
  const classicsSearch = $('#classicsSearchInput');
  if (classicsSearch) {
    classicsSearch.addEventListener('search', runClassicsSearch);
    classicsSearch.addEventListener('keydown', (e) => { if (e.key === 'Enter') runClassicsSearch(); });
  }
  const classicsSel = $('#classicsVolumeSelect');
  if (classicsSel) classicsSel.addEventListener('change', () => {
    if (classicsSel.value) runClassicsVolume();
    else renderClassicsResult([]);
  });
  const classicsCard = $('#classicsCard');
  if (classicsCard) classicsCard.addEventListener('toggle', () => {
    if (classicsCard.open) {
      if (classicsMode === 'full') renderClassicsFullMeta();
      else renderClassicsMeta();
    }
  });
  // 典籍模式切换（摘录 / 点校本全文）
  const classicsModeTabs = $('#classicsModeTabs');
  if (classicsModeTabs) classicsModeTabs.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]');
    if (b) setClassicsMode(b.dataset.mode);
  });
  // 点校本全文：搜索框回车/搜索 + 卷次下拉切换
  const classicsFullSearch = $('#classicsFullSearchInput');
  if (classicsFullSearch) {
    classicsFullSearch.addEventListener('search', runClassicsFullSearch);
    classicsFullSearch.addEventListener('keydown', (e) => { if (e.key === 'Enter') runClassicsFullSearch(); });
  }
  const classicsFullSel = $('#classicsFullVolumeSelect');
  if (classicsFullSel) classicsFullSel.addEventListener('change', () => {
    if (classicsFullSel.value) runClassicsFullVolume();
    else { const b = $('#classicsFullResult'); if (b) b.innerHTML = '<div class="empty-state">选择卷次浏览全文，或输入关键词检索定位。</div>'; }
  });

  // 日课档案：保存/导出/搜索/筛选 + 列表展开/重命名/删除
  const keCard = $('#keArchiveCard');
  if (keCard) keCard.addEventListener('toggle', () => { if (keCard.open) renderKeArchive(); });
  const keSave = $('#keArchiveSaveBtn');
  if (keSave) keSave.addEventListener('click', saveCurrentKeArchive);
  const keExport = $('#keArchiveExportBtn');
  if (keExport) keExport.addEventListener('click', exportKeArchives);
  const keSearch = $('#keArchiveSearchInput');
  if (keSearch) keSearch.addEventListener('input', renderKeArchiveList);
  const keAffair = $('#keArchiveAffairFilter');
  if (keAffair) keAffair.addEventListener('change', renderKeArchiveList);
  const keList = $('#keArchiveList');
  if (keList) keList.addEventListener('click', (e) => {
    const toggle = e.target.closest('[data-ka-toggle]');
    if (toggle) {
      const id = toggle.dataset.kaToggle;
      state.ui.keArchiveOpenId = state.ui.keArchiveOpenId === id ? '' : id;
      renderKeArchiveList();
      return;
    }
    const rename = e.target.closest('[data-ka-rename]');
    if (rename) {
      const id = rename.dataset.kaRename;
      const input = $(`[data-ka-rename-input="${id}"]`, $('#keArchiveList') || document);
      const title = input ? input.value.trim() : '';
      if (!title) { toast('标题不能为空'); return; }
      const K = ENGINE.KeArchive;
      if (!K || typeof K.update !== 'function') { toast('档案引擎未加载'); return; }
      try {
        keArchives = K.update(keArchives, id, { title }).slice();
        persistKeArchives();
        renderKeArchive();
        toast('档案标题已更新');
      } catch (err) { console.warn('重命名失败', err); toast('重命名失败'); }
      return;
    }
    const del = e.target.closest('[data-ka-delete]');
    if (del) {
      const id = del.dataset.kaDelete;
      const K = ENGINE.KeArchive;
      if (!K || typeof K.remove !== 'function') { toast('档案引擎未加载'); return; }
      if (!window.confirm('确认删除这条日课档案？删除后不可恢复。')) return;
      try {
        keArchives = K.remove(keArchives, id).slice();
        if (state.ui.keArchiveOpenId === id) state.ui.keArchiveOpenId = '';
        persistKeArchives();
        renderKeArchive();
        toast('档案已删除');
      } catch (err) { console.warn('删除档案失败', err); toast('删除失败'); }
    }
  });
  // 知识中心：搜索 / 主题 tab / 条目展开 / 折叠展开时补渲染
  const knowledgeCard = $('#knowledgeCard');
  if (knowledgeCard) knowledgeCard.addEventListener('toggle', () => { if (knowledgeCard.open) renderKnowledge(); });
  const knowledgeSearchInput = $('#knowledgeSearchInput');
  if (knowledgeSearchInput) {
    knowledgeSearchInput.addEventListener('input', () => { state.ui.knowledgeOpenId = ''; renderKnowledgeResult(); });
    knowledgeSearchInput.addEventListener('search', () => renderKnowledgeResult());
    knowledgeSearchInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderKnowledgeResult(); } });
  }
  const knowledgeTopics = $('#knowledgeTopics');
  if (knowledgeTopics) knowledgeTopics.addEventListener('click', (e) => {
    const b = e.target.closest('[data-kc-topic]');
    if (!b) return;
    state.ui.knowledgeTopic = b.dataset.kcTopic;
    state.ui.knowledgeOpenId = '';
    renderKnowledgeTopics();
    renderKnowledgeResult();
  });
  const knowledgeResult = $('#knowledgeResult');
  if (knowledgeResult) knowledgeResult.addEventListener('click', (e) => {
    const b = e.target.closest('[data-kc-toggle]');
    if (!b) return;
    const id = b.dataset.kcToggle;
    state.ui.knowledgeOpenId = state.ui.knowledgeOpenId === id ? '' : id;
    renderKnowledgeResult();
  });

  // ===== 择日决策（三模块联动） =====
  const hmYear = $('#hmYear'), hmMonth = $('#hmMonth'), hmAf = $('#hmAffair'), hmRefresh = $('#hmRefresh');
  if (hmYear) hmYear.addEventListener('change', () => {
    const v = Math.max(1900, Math.min(2100, Number(hmYear.value) || new Date().getFullYear()));
    state.ui.decision.hmYear = v; hmYear.value = String(v);
    state.ui.decision.hmSelectedDate = ''; clearHeatmapDayDetail(); renderHeatmap();
  });
  if (hmMonth) hmMonth.addEventListener('change', () => {
    state.ui.decision.hmMonth = Number(hmMonth.value) || 1;
    state.ui.decision.hmSelectedDate = ''; clearHeatmapDayDetail(); renderHeatmap();
  });
  if (hmAf) hmAf.addEventListener('change', () => {
    state.ui.decision.hmAffairId = hmAf.value;
    renderHeatmap();
    if (state.ui.decision.hmSelectedDate) renderHeatmapDayDetail(state.ui.decision.hmSelectedDate);
  });
  if (hmRefresh) hmRefresh.addEventListener('click', () => renderHeatmap());
  const hmGrid = $('#hmGrid');
  if (hmGrid) hmGrid.addEventListener('click', (e) => {
    const cell = e.target.closest('.hm-cell[data-date]');
    if (cell && cell.dataset.date) onHeatmapDatePick(cell.dataset.date);
  });
  const dsRun = $('#dsRun');
  if (dsRun) dsRun.addEventListener('click', runDecisionScreen);
  const coAffairs = $('#coAffairs');
  if (coAffairs) coAffairs.addEventListener('change', (e) => {
    const cb = e.target.closest('input[type="checkbox"][value]');
    if (!cb) return;
    const set = new Set(state.ui.decision.coAffairIds || []);
    if (cb.checked) set.add(cb.value); else set.delete(cb.value);
    state.ui.decision.coAffairIds = Array.from(set);
    updateCoHint();
  });
  const coAll = $('#coSelectAll'), coNone = $('#coSelectNone');
  if (coAll) coAll.addEventListener('click', () => {
    state.ui.decision.coAffairIds = DATA.affairs.map((a) => a.id);
    renderCoAffairList();
  });
  if (coNone) coNone.addEventListener('click', () => {
    state.ui.decision.coAffairIds = [];
    renderCoAffairList();
  });
  const coRun = $('#coRun');
  if (coRun) coRun.addEventListener('click', runDecisionCo);
  // 结果条目「查看该日」：切到热力图并展示该日详情
  [$('#dsResult'), $('#coResult')].forEach((box) => {
    if (!box) return;
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-view-day]');
      if (b && b.dataset.viewDay) viewDecisionDateInHeatmap(b.dataset.viewDay);
    });
  });
  // 决策落地闭环：三个小按钮（存档 / 加日历 / 对比）——三处结果区统一事件委托
  [$('#dsResult'), $('#coResult'), $('#hmDayDetail')].forEach((box) => {
    if (!box) return;
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-land-act]');
      if (!b) return;
      let pick = null;
      try { pick = JSON.parse(b.dataset.landJson || 'null'); } catch (err) { console.warn('落地数据解析失败', err); }
      if (!pick || !pick.date) { toast('候选数据不完整，暂无法操作'); return; }
      const act = b.dataset.landAct;
      if (act === 'archive') decisionArchivePick(pick);
      else if (act === 'ics') decisionAddIcs(pick);
      else if (act === 'compare') decisionToggleCompare(pick);
    });
  });
  const decisionBar = $('#decisionLandingBar');
  if (decisionBar) decisionBar.addEventListener('click', (e) => {
    if (e.target.closest('#decisionExportIcsBtn')) decisionExportIcs();
    else if (e.target.closest('#decisionClearIcsBtn')) {
      state.ui.pendingIcs = [];
      renderDecisionLandingBar();
      toast('已清空待导出日历');
    } else if (e.target.closest('#decisionCompareBtn')) decisionRenderCompare();
    else if (e.target.closest('#decisionClearCompareBtn')) {
      state.ui.decisionComparePick = [];
      state.ui.decisionCompareOpen = false;
      const wrap = $('#decisionCompareView');
      if (wrap) { wrap.hidden = true; wrap.open = false; }
      const cb = $('#decisionCompareResult');
      if (cb) cb.innerHTML = '';
      renderDecisionLandingBar();
      toast('对比已清空');
    }
  });
  const decisionCompareView = $('#decisionCompareView');
  if (decisionCompareView) decisionCompareView.addEventListener('click', (e) => {
    if (e.target.closest('#decisionCompareFold')) {
      state.ui.decisionCompareOpen = false;
      decisionCompareView.hidden = true;
      decisionCompareView.open = false;
    }
  });
  renderDecisionLandingBar();
  // 决策折叠卡展开时补渲染（默认收起，避免首屏空）
  const decisionSuite = $('#decisionSuite');
  if (decisionSuite) decisionSuite.addEventListener('toggle', () => {
    if (decisionSuite.open) renderHeatmap();
  });

  // 日历页：月历 / 每日黄历 切换
  $('#calendarModeTabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]');
    if (b) setCalendarMode(b.dataset.mode);
  });
  $('#hlDate').addEventListener('change', (e) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) { state.ui.hlDate = e.target.value; renderHuangli(); }
  });
  const hlPrev = $('#hlPrevDay'), hlNext = $('#hlNextDay');
  if (hlPrev) hlPrev.addEventListener('click', () => { state.ui.hlDate = fmtDate(addDays(parseDate(state.ui.hlDate), -1)); renderHuangli(); });
  if (hlNext) hlNext.addEventListener('click', () => { state.ui.hlDate = fmtDate(addDays(parseDate(state.ui.hlDate), 1)); renderHuangli(); });

  // 向导步骤
  $$('#wizardSteps .step').forEach((b) => b.addEventListener('click', () => setStep(Number(b.dataset.step))));
  $('#affairSearch').addEventListener('input', (e) => { state.ui.affairKeyword = e.target.value; renderAffairList(); });
  $('#affairCategoryChips').addEventListener('click', (e) => {
    const c = e.target.closest('[data-cat]');
    if (!c) return;
    state.ui.affairCategory = c.dataset.cat;
    renderCategoryChips(); renderAffairList();
  });
  $('#affairList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-affair]');
    if (!b) return;
    state.affairId = b.dataset.affair;
    renderAffairList();
    renderProfileSelects();
    updateWizSummary();
    setStep(2);
  });
  $$('.quick-dates [data-quick]').forEach((b) => b.addEventListener('click', () => {
    const n = Number(b.dataset.quick);
    $('#dateFrom').value = fmtDate(new Date());
    $('#dateTo').value = fmtDate(addDays(new Date(), n));
  }));
  $('#packList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pack]');
    if (!b) return;
    const id = b.dataset.pack;
    if (state.packIds.includes(id)) state.packIds = state.packIds.filter((x) => x !== id);
    else state.packIds.push(id);
    renderPackList(); updateWizSummary(); persist();
  });
  $('#packSelectAll').addEventListener('click', () => {
    state.packIds = DATA.packs.map((p) => p.id); renderPackList(); updateWizSummary(); persist();
  });
  $('#packSelectNone').addEventListener('click', () => {
    state.packIds = []; renderPackList(); updateWizSummary(); persist();
  });
  ['#wizMing', '#wizZuoshan', '#wizLongitude', '#wizLatitude'].forEach((s) => {
    $(s).addEventListener('change', updateWizSummary);
  });
  $('#runWizard').addEventListener('click', runWizard);
  $('#rerunWizard').addEventListener('click', runWizard);
  const useProf = $('#wizUseProfile');
  if (useProf) useProf.addEventListener('click', () => {
    const p = state.profile;
    if (p.birthDate) $('#wizBirthDate').value = p.birthDate;
    if (p.birthHour !== '' && p.birthHour != null) $('#wizBirthHour').value = p.birthHour;
    if (p.longitude) $('#wizLongitude').value = p.longitude;
    if (p.name) $('#wizBirthName').value = p.name;
    toast('已从档案带入出生信息');
  });
  const prevChart = $('#wizPreviewChart');
  if (prevChart) prevChart.addEventListener('click', () => {
    const box = $('#wizChartPreview');
    if (!box) return;
    const chart = buildWizardBirthChart();
    if (!chart) { box.hidden = false; box.innerHTML = '<div class="empty-state">请先填写出生日期与引擎就绪后再排八字。</div>'; return; }
    const g = chart.ganzhi;
    const ys = ENGINE.Zaoming && ENGINE.Zaoming.takeYongshen ? ENGINE.Zaoming.takeYongshen(chart) : null;
    box.hidden = false;
    box.innerHTML = `<strong>命盘：</strong>${g.year.name} 年　${g.month.name} 月　${g.day.name} 日　${g.hour ? g.hour.name + ' 时' : '时辰未定'}` +
      `<br><strong>日主：</strong>${chart.dayMaster || (g.day.gan || '')}　<strong>生肖：</strong>${chart.zodiac || ''}` +
      (ys ? `<br><strong>喜用五行：</strong>${ys.yongshen.join('、')}　<strong>忌：</strong>${ys.jishen.join('、') || '无'}` : '') +
      (ys && ENGINE.PlainReading && typeof ENGINE.PlainReading.yongshenReading === 'function'
        ? (() => { try { const rd = ENGINE.PlainReading.yongshenReading(ys); return rd.known ? `<div class="plain-reading"><p class="plain-reading__plain">${esc(rd.plain)}</p><ul class="plain-reading__actions">${(rd.actions || []).map(a => `<li>${esc(a)}</li>`).join('')}</ul></div>` : ''; } catch (e) { return ''; } })()
        : '') +
      `<br><small>此命盘用于「造命以命择日」：日课补益喜用则加分。未填时辰者时柱留空。神煞主事领域与化解方式均属民俗文化层，各书有异。</small>` +
      renderLiunianHTML(chart, ys) +
      renderTiaohouHTML(chart, ys, true);
  });
  // 第十批：第二命主「从档案带入 / 排八字预览」（无档案时提示手填）
  const useProf2 = $('#wiz2UseProfile');
  if (useProf2) useProf2.addEventListener('click', () => {
    const p = state.profile;
    if (p.birthDate) $('#wiz2BirthDate').value = p.birthDate;
    if (p.birthHour !== '' && p.birthHour != null) $('#wiz2BirthHour').value = p.birthHour;
    if (p.longitude) $('#wiz2Longitude').value = p.longitude;
    if (p.latitude) $('#wiz2Latitude').value = p.latitude;
    if (p.gender) $('#wiz2Gender').value = p.gender;
    if (p.name) $('#wiz2BirthName').value = p.name;
    toast(p.birthDate ? '已从档案带入第二命主出生信息（请核对性别/姓名）' : '档案暂无出生信息，请手动填写第二命主字段');
  });
  const prevChart2 = $('#wiz2PreviewChart');
  if (prevChart2) prevChart2.addEventListener('click', () => {
    const box = $('#wiz2ChartPreview');
    if (!box) return;
    const chart = buildWizardBirthChart('wiz2');
    if (!chart) { box.hidden = false; box.innerHTML = '<div class="empty-state">请先填写第二命主出生日期与引擎就绪后再排八字。</div>'; return; }
    const g = chart.ganzhi;
    const ys = ENGINE.Zaoming && ENGINE.Zaoming.takeYongshen ? ENGINE.Zaoming.takeYongshen(chart) : null;
    box.hidden = false;
    box.innerHTML = `<strong>第二命主命盘：</strong>${g.year.name} 年　${g.month.name} 月　${g.day.name} 日　${g.hour ? g.hour.name + ' 时' : '时辰未定'}` +
      `<br><strong>日主：</strong>${chart.dayMaster || (g.day.gan || '')}　<strong>生肖：</strong>${chart.zodiac || ''}` +
      (ys ? `<br><strong>喜用五行：</strong>${ys.yongshen.join('、')}　<strong>忌：</strong>${ys.jishen.join('、') || '无'}` : '') +
      `<br><small>神煞主事领域与化解方式均属民俗文化层，各书有异。</small>` +
      renderTiaohouHTML(chart, ys, true);
  });
  $('#sortBy').addEventListener('change', renderResults);
  $('#resultList').addEventListener('click', (e) => {
    const star = e.target.closest('[data-fav-date]');
    if (star) {
      e.stopPropagation();
      toggleFavorite(star.dataset.favDate, state.affairId);
      renderResults();
      return;
    }
    const open = e.target.closest('[data-open-day]');
    if (open) { setSelectedDate(open.dataset.openDay); navigate('day'); }
  });

  // 择时向导（二级步骤）
  const openSc = $('#openShichenWizard');
  if (openSc) openSc.addEventListener('click', () => {
    renderShichenAffairSelect(); setStep(5);
    const results = $('#wizardResults'); if (results) results.hidden = true;
  });
  const scBack = $('#shichenBack');
  if (scBack) scBack.addEventListener('click', () => {
    setStep(4);
    const results = $('#wizardResults'); if (results && (state.cache.results || []).length) results.hidden = false;
  });
  const runSc = $('#runShichen');
  if (runSc) runSc.addEventListener('click', runShichen);
  // 三式择时
  const runLr = $('#runLiuren');
  if (runLr) runLr.addEventListener('click', runLiuren);
  // 《毕法赋》一百法速查（纯查阅，不参与任何评分/择日判断）
  if ($('#bifaSearchBtn')) $('#bifaSearchBtn').addEventListener('click', runBifaSearch);
  if ($('#bifaShowAllBtn')) $('#bifaShowAllBtn').addEventListener('click', runBifaShowAll);
  if ($('#bifaCategorySel')) $('#bifaCategorySel').addEventListener('change', runBifaCategory);
  if ($('#bifaQuery')) $('#bifaQuery').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); runBifaSearch(); }
  });
  if ($('#bifaQuick')) $('#bifaQuick').addEventListener('toggle', () => { if ($('#bifaQuick').open) initBifa(); });
  const runTy = $('#runTaiyi');
  if (runTy) runTy.addEventListener('click', runTaiyi);

  // 小六壬（民间占法·非择日）：仅本卡按钮与折叠展开触发，结果只写本卡
  const xlrsBtn = $('#xlrsCalcBtn');
  if (xlrsBtn) xlrsBtn.addEventListener('click', runXiaoliuren);
  const xlrsNowBtn = $('#xlrsNowBtn');
  if (xlrsNowBtn) xlrsNowBtn.addEventListener('click', fillXlrsNow);

  // 各起局模块：记录用户手动改过时辰，并在点「当前时辰」时一键带入
  for (const id of ['liurenHour','qimenHour','taiyiHour','baziHour','jkjHour']) {
    const el = $('#' + id);
    if (el) el.addEventListener('change', () => { el.dataset.userSet = '1'; });
  }
  const nowHourBtns = [
    ['#liurenNowHour','#liurenHour','hour'], ['#qimenNowHour','#qimenHour','hour'],
    ['#taiyiNowHour','#taiyiHour','hour'], ['#baziNowHour','#baziHour','hour'],
    ['#jkjNowHour','#jkjHour','zhi']
  ];
  for (const [btnId, selId, mode] of nowHourBtns) {
    const b = $(btnId);
    if (b) b.addEventListener('click', () => {
      applyCurrentShichen(selId, mode);
      const el = $(selId); if (el) delete el.dataset.userSet;
    });
  }
  const xlrsNumBtn = $('#xlrsNumBtn');
  if (xlrsNumBtn) xlrsNumBtn.addEventListener('click', runXiaoliurenNumbers);
  const bind = (id, fn) => { const b = $(id); if (b) b.addEventListener('click', fn); };
  bind('#runLiurenStandalone', runLiurenStandalone);
  bind('#runQimenStandalone', runQimenStandalone);
  bind('#runTaiyiStandalone', runTaiyiStandalone);
  // 引擎重试按钮
  document.addEventListener('click', async (e) => {
    const b = e.target && e.target.closest && e.target.closest('[data-retry-engine]');
    if (!b) return;
    await loadEngine();
    if (ENGINE.Hunyin) runBaziStandalone();
    if (ENGINE.NianYun) runNianYun();
  });
  // 典籍溯源直达：结果页典籍卡「溯源」按钮 → sources 视图预填关键词（事件委托）
  document.addEventListener('click', (e) => {
    const b = e.target && e.target.closest && e.target.closest('.sv-go');
    if (!b) return;
    const kw = b.dataset.sv || '';
    const view = $('#view-sources');
    if (!view) return;
    navigate('sources');
    const kwInput = $('#srcKeyword');
    if (kwInput) { kwInput.value = kw; }
    if (typeof runSources === 'function') runSources();
    view.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  bind('#runBaziStandalone', runBaziStandalone);
  bind('#runNianYun', runNianYun);
  ['#liurenHour', '#qimenHour', '#taiyiHour', '#baziHour', '#jkjHour'].forEach((sel) => {
    const el = $(sel); if (el) el.addEventListener('change', () => cascadeShichen(sel));
  });
  bind('#runJkjStandalone', runJkjStandalone);
  const jkjDateEl = $('#jkjDate');
  if (jkjDateEl) jkjDateEl.addEventListener('change', autoFillJkj);
  bind('#runOverview', runOverview);
  bind('#runSlLookup', runSlLookup);
  const srcKw = $('#srcKeyword'); if (srcKw) srcKw.addEventListener('input', runSources);
  bind('#arExport', exportArchive);
  const slDate = $('#slDate'); if (slDate) slDate.addEventListener('change', runSlLookup);
  const slKw = $('#slKeyword'); if (slKw) slKw.addEventListener('input', runSlLookup);
  const slFl = $('#slFilter'); if (slFl) slFl.addEventListener('change', runSlLookup);
  const arFl = $('#arFilter'); if (arFl) arFl.addEventListener('change', renderArchive);
  const arClear = $('#arClear');
  if (arClear) arClear.addEventListener('click', () => {
    if (confirm('确定清空全部本地测算归档？此操作不可撤销。')) { saveArchive([]); renderArchive(); toast('归档已清空'); }
  });
  const arResult = $('#arResult');
  if (arResult) arResult.addEventListener('click', (e) => {
    const del = e.target.closest('[data-ar-del]');
    if (del) { const id = del.dataset.arDel; saveArchive(loadArchive().filter(x=>x.id!==id)); renderArchive(); }
  });
  bind('#exportOverview', exportOverview);
  bind('#printOverview', printOverview);
  const xlrsCard = $('#xlrsCard');
  if (xlrsCard) xlrsCard.addEventListener('toggle', () => {
    if (xlrsCard.open && state.ui.xlrsLast) {
      const box = $('#xlrsResult');
      if (box) box.innerHTML = state.ui.xlrsLast;
    }
  });

  // 多方案对比
  $('#resultList').addEventListener('change', (e) => {
    const cb = e.target.closest('[data-compare-date]');
    if (cb) setComparePick(cb.dataset.compareDate, cb.checked);
  });
  $('#compareClear').addEventListener('click', () => {
    state.ui.comparePick = []; renderResults(); toast('已清空对比选择');
  });
  $('#compareRun').addEventListener('click', runCompare);
  $('#compareView').addEventListener('click', (e) => {
    if (e.target.closest('#compareClose')) { $('#compareView').hidden = true; }
  });

  // 日详情
  $('#shenshaTabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ss]');
    if (!b) return;
    state.ui.ssFilter = b.dataset.ss;
    $$('#shenshaTabs .seg__btn').forEach((x) => x.classList.toggle('is-active', x === b));
    renderDay();
  });
  $('#favoriteDayBtn').addEventListener('click', () => {
    toggleFavorite(state.selectedDate, state.affairId);
    renderDay();
  });
  const expMd = $('#exportReportMd'), expJson = $('#exportReportJson');
  if (expMd) expMd.addEventListener('click', () => exportReport('md'));
  if (expJson) expJson.addEventListener('click', () => exportReport('json'));
  const expPrint = $('#exportReportPrint'), expWord = $('#exportReportWord');
  if (expPrint) expPrint.addEventListener('click', exportReportPrint);
  if (expWord) expWord.addEventListener('click', exportReportWord);

  // 第十批：日课白话详解（引擎缺失时卡片内显示占位）
  renderExplanation();

  // 第十批：出具择日文书（格式选择 / 生成 / 复制 / 打印 / 下载）
  const docFormats = $('#docFormats');
  if (docFormats) docFormats.addEventListener('click', (e) => {
    const b = e.target.closest('[data-format]');
    if (!b) return;
    DOC_STATE.format = b.dataset.format;
    if (b.dataset.format !== 'plain') DOC_STATE.lastClassicFormat = b.dataset.format; // 记住仿古格式
    $$('#docFormats .seg__btn').forEach((x) => x.classList.toggle('is-active', x === b));
    syncDocStyleToggle();
    // 换格式后不自动覆盖预览，提示用户重新生成
    revokeDocPreviewUrl();
    DOC_STATE.doc = null; DOC_STATE.text = '';
    const preview = $('#docPreview');
    if (preview) preview.innerHTML = `<div class="empty-state">已选「${esc(DOC_FORMAT_NAMES[DOC_STATE.format] || DOC_STATE.format)}」，点「生成文书」预览。</div>`;
  });
  // 仿古/白话一键切换：即时重生成预览
  const styleToggle = $('#docStyleToggle');
  if (styleToggle) styleToggle.addEventListener('click', (e) => {
    const b = e.target.closest('[data-style]');
    if (!b) return;
    const wantPlain = b.dataset.style === 'plain';
    DOC_STATE.format = wantPlain ? 'plain' : DOC_STATE.lastClassicFormat;
    $$('#docStyleToggle .seg__btn').forEach((x) => x.classList.toggle('is-active', x === b));
    $$('#docFormats .seg__btn').forEach((x) => x.classList.toggle('is-active', x.dataset.format === DOC_STATE.format));
    buildDocumentPreview(); // 即时切换，无需再点生成
  });
  const docBuild = $('#docBuildBtn');
  if (docBuild) docBuild.addEventListener('click', buildDocumentPreview);
  const docCopy = $('#docCopyBtn');
  if (docCopy) docCopy.addEventListener('click', copyDocumentText);
  const docPrint = $('#docPrintBtn');
  if (docPrint) docPrint.addEventListener('click', printDocument);
  const docDownload = $('#docDownloadBtn');
  if (docDownload) docDownload.addEventListener('click', downloadDocument);

  // 第九批：吉日提醒 + 语音朗读
  const addRemindBtn = $('#addReminderBtn');
  if (addRemindBtn) addRemindBtn.addEventListener('click', addReminderForSelectedDay);
  const notifyBtn = $('#notifyEnableBtn');
  if (notifyBtn) notifyBtn.addEventListener('click', enableNotifications);
  const speakDayBtn = $('#speakDayBtn');
  if (speakDayBtn) speakDayBtn.addEventListener('click', speakCurrentDay);
  const speakHyBtn = $('#speakHunyinBtn');
  if (speakHyBtn) speakHyBtn.addEventListener('click', speakCurrentHunyin);

  // 第九批：无障碍设置开关即时预览（保存按钮统一持久化）
  ['#a11yLargeToggle', '#a11yContrastToggle', '#a11ySpeakToggle'].forEach((sel) => {
    const el = $(sel);
    if (!el) return;
    el.addEventListener('change', () => {
      const a = state.settings.a11y || (state.settings.a11y = { large: false, contrast: false, speak: false });
      a.large = !!($('#a11yLargeToggle') && $('#a11yLargeToggle').checked);
      a.contrast = !!($('#a11yContrastToggle') && $('#a11yContrastToggle').checked);
      a.speak = !!($('#a11ySpeakToggle') && $('#a11ySpeakToggle').checked);
      applyA11y();
    });
  });

  // 第九批：数据备份恢复
  const backupExpBtn = $('#backupExportBtn'), backupImpBtn = $('#backupImportBtn'), backupFile = $('#backupImportFile');
  if (backupExpBtn) backupExpBtn.addEventListener('click', exportBackup);
  if (backupImpBtn) backupImpBtn.addEventListener('click', () => { if (backupFile) backupFile.click(); });
  if (backupFile) backupFile.addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) importBackup(f);
    e.target.value = ''; // 允许同名文件再次导入
  });

  // 方位
  $('#directionTabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-d]');
    if (!b) return;
    state.ui.dirMode = b.dataset.d;
    $$('#directionTabs .seg__btn').forEach((x) => x.classList.toggle('is-active', x === b));
    renderDirection();
  });
  const evalZbtn = $('#evalZuoshan');
  if (evalZbtn) evalZbtn.addEventListener('click', runZuoshanEval);
  // 年度方位总览：展开补渲染 + 年份输入/刷新重算（年份 input 与岁时纪事同名，按 view 限定）
  const aoCard = $('#annualOverviewCard');
  if (aoCard) aoCard.addEventListener('toggle', () => { if (aoCard.open) renderAnnualOverviewCard(); });
  const aoYear = $('#view-direction #annualYear');
  if (aoYear) {
    aoYear.addEventListener('change', renderAnnualOverviewCard);
    aoYear.addEventListener('input', renderAnnualOverviewCard);
  }
  const aoRefresh = $('#annualOverviewRefresh');
  if (aoRefresh) aoRefresh.addEventListener('click', renderAnnualOverviewCard);
  // 方位页入口：前往日详情查看修造择方卡片
  const openXzBtn = $('#openXiuzaoFromDirection');
  if (openXzBtn) openXzBtn.addEventListener('click', () => {
    navigate('day');
    const card = $('#xiuzaoCard');
    if (card) {
      card.open = true;
      card.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
  });
  const qbtn = $('#showQimen'), xbtn = $('#showXuankong');
  if (qbtn) qbtn.addEventListener('click', showQimenPan);
  if (xbtn) xbtn.addEventListener('click', showXuankongPan);
  const qzBtn = $('#runQizhengShan');
  if (qzBtn) qzBtn.addEventListener('click', runQizhengShan);
  // 来龙水法
  const lsBtn = $('#runLongshui');
  if (lsBtn) lsBtn.addEventListener('click', runLongshui);
  // 罗盘模拟器：可视化盘面 + 数值/滑块双向同步（实时联动盘面与结果），点「模拟」再算一次
  const cNum = $('#compassDegreeNum'), cRange = $('#compassDegreeRange');
  if (cNum) cNum.addEventListener('input', () => {
    const v = Number(cNum.value);
    if (Number.isFinite(v)) setCompassDegree(compassNormDegree(v), 'num');
  });
  if (cRange) cRange.addEventListener('input', () => setCompassDegree(compassNormDegree(cRange.value), 'range'));
  const cRun = $('#runCompass');
  if (cRun) cRun.addEventListener('click', runCompass);
  // 构建 SVG 盘面并绑定拖动/点击/归零交互（失败静默降级，不影响文字模拟器）
  initCompassPlate();
  // 三针切换（正针定向/中针格龙/缝针消砂纳水）：只切读取层，不改盘面朝向
  initCompassNeedles();
  // 随手机转动（设备方向传感器）：iOS 手势内请求权限、安卓直接监听、 unsafe http 明确降级
  initCompassSensor();
  const mShi = $('#masterShiIndex');
  if (mShi) {
    const preset = state.ui.masterShiIndex;
    if (preset != null) mShi.value = String(preset);
    mShi.addEventListener('change', () => {
      state.ui.masterShiIndex = mShi.value === '' ? null : Number(mShi.value);
      renderDay();
    });
  }

  // 规则浏览器
  $('#ruleSearch').addEventListener('input', (e) => { state.ui.ruleKeyword = e.target.value; renderRules(); });
  $('#rulePackList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rule-pack]'); if (b) selectRulePack(b.dataset.rulePack);
  });
  $('#ruleAffairList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rule-affair]');
    if (b) { state.ui.ruleAffairId = b.dataset.ruleAffair; state.ui.ruleId = ''; renderRules(); }
  });
  $('#ruleDetail').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rule-id]');
    if (b) { state.ui.ruleId = b.dataset.ruleId; renderRules(); }
  });

  // 案例库
  $('#caseSearch').addEventListener('input', (e) => { state.ui.caseKeyword = e.target.value; renderCases(); });
  $('#caseCategory').addEventListener('change', (e) => { state.ui.caseCategory = e.target.value; renderCases(); });
  $('#caseTag').addEventListener('change', (e) => { state.ui.caseTag = e.target.value; renderCases(); });
  const caseAffSel = $('#caseRecommendAffair');
  if (caseAffSel) caseAffSel.addEventListener('change', (e) => { state.ui.caseRecommendAffair = e.target.value; renderCaseRecommend(); });
  $('#caseList').addEventListener('click', (e) => {
    const pick = e.target.closest('[data-case-pick]');
    if (pick) {
      e.stopPropagation();
      const id = pick.dataset.casePick;
      const arr = state.ui.caseComparePick.filter((x) => x !== id);
      if (pick.checked) {
        if (arr.length >= 3) { toast('最多对照 3 个案例'); pick.checked = false; }
        else arr.push(id);
      }
      state.ui.caseComparePick = arr;
      renderCaseCompareCount();
      return;
    }
    const open = e.target.closest('[data-case-open]');
    if (open) { state.ui.caseId = open.dataset.caseOpen; renderCaseDetail(); }
  });
  $('#caseRecommendList').addEventListener('click', (e) => {
    const open = e.target.closest('[data-case-open]');
    if (open) { state.ui.caseId = open.dataset.caseOpen; renderCaseDetail(); }
  });
  $('#caseDetail').addEventListener('click', (e) => {
    if (e.target.closest('#caseDetailClose')) { state.ui.caseId = ''; renderCaseDetail(); }
  });
  $('#caseCompareClear').addEventListener('click', () => {
    state.ui.caseComparePick = []; renderCases(); toast('已清空案例对照选择');
  });
  $('#caseCompareRun').addEventListener('click', runCaseCompare);
  $('#caseCompareView').addEventListener('click', (e) => {
    if (e.target.closest('#caseCompareClose')) { $('#caseCompareView').hidden = true; }
  });

  // 八字合婚
  $('#runHunyin').addEventListener('click', runHunyin);
  // 婚嫁择日匹配（合婚结果区）：事件委托，卡片为动态渲染
  const mdCard = $('#marryDateCard');
  if (mdCard) {
    mdCard.addEventListener('click', (e) => {
      if (e.target.closest('#mdGoHunyin')) { navigate('hunyin'); toast('请填写双方出生信息并点击「开始合婚」'); return; }
      if (e.target.closest('#mdRun')) { runMarryDateMatch(); return; }
      const detail = e.target.closest('[data-md-detail]');
      if (detail) { runMarryDateDay(detail.dataset.mdDetail); return; }
    });
  }
  // 婚嫁日程（合婚结果区）：事件委托，「看详情」跳到择日匹配卡对应事项
  const wsCard = $('#weddingScheduleCard');
  if (wsCard) {
    wsCard.addEventListener('click', (e) => {
      const d = e.target.closest('[data-ws-detail]');
      if (d) { wsGotoDetail(d.dataset.wsDetail, d.dataset.wsAffair); return; }
    });
  }
  // 已成之事化解补救（合婚结果区）：事件委托，卡片为动态渲染
  const drCard = $('#doneRemedyCard');
  if (drCard) {
    drCard.addEventListener('click', (e) => {
      if (e.target.closest('#drRun')) { runDoneRemedy(); return; }
    });
  }
  const hyExpMd = $('#exportHunyinMd'), hyExpJson = $('#exportHunyinJson');
  if (hyExpMd) hyExpMd.addEventListener('click', () => exportHunyinReport('md'));
  if (hyExpJson) hyExpJson.addEventListener('click', () => exportHunyinReport('json'));
  $('#profileHunyinEntry').addEventListener('click', () => navigate('hunyin'));
  $$('[data-hy-fill]').forEach((b) => b.addEventListener('click', () => fillHunyinFromProfile(b.dataset.hyFill)));
  $('#hunyinCharts').addEventListener('toggle', (e) => {
    const d = e.target.closest('[data-hy-chart]');
    if (d && d.tagName === 'DETAILS') state.ui.hyChartOpen[d.dataset.hyChart] = d.open;
  }, true);
  $('#hunyinHistoryList').addEventListener('click', (e) => {
    const del = e.target.closest('[data-hy-del]');
    if (del) {
      state.hunyinHistory.splice(Number(del.dataset.hyDel), 1);
      persist(); renderHunyinHistory(); toast('记录已删除'); return;
    }
    const load = e.target.closest('[data-hy-load]');
    if (load) loadHunyinHistory(Number(load.dataset.hyLoad));
  });
  $('#clearHunyinHistory').addEventListener('click', () => {
    if (!state.hunyinHistory.length) { toast('暂无合婚记录'); return; }
    state.hunyinHistory = []; persist(); renderHunyinHistory(); toast('合婚记录已清空');
  });

  // GPS 定位 → 自动填经度（真太阳时免手填）
  const geoBtn = $('#geoLocate');
  if (geoBtn) geoBtn.addEventListener('click', () => {
    if (!navigator.geolocation) { toast('当前浏览器不支持定位'); return; }
    toast('正在获取位置…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lon = pos.coords.longitude, lat = pos.coords.latitude;
        $('#profLongitude').value = lon.toFixed(4);
        $('#profLatitude').value = lat.toFixed(4);
        state.profile.longitude = lon.toFixed(4);
        state.profile.latitude = lat.toFixed(4);
        persist();
        toast(`已定位：经度 ${lon.toFixed(4)}，纬度 ${lat.toFixed(4)}（记得保存档案）`);
      },
      () => toast('定位失败或权限被拒，请手动填写经度'),
      { timeout: 10000, maximumAge: 300000 }
    );
  });

  // 设置
  $('#saveProfile').addEventListener('click', () => {
    state.profile.name = $('#profName').value.trim();
    state.profile.birthDate = $('#profBirthDate').value;
    state.profile.birthHour = $('#profBirthHour').value;
    state.profile.ming = $('#profMing').value.trim();
    state.profile.zuoshan = $('#profZuoshan').value.trim();
    state.profile.longitude = $('#profLongitude').value.trim();
    state.profile.latitude = $('#profLatitude').value.trim();
    persist(); renderProfileSelects();
    // 经纬度变化后立即刷新日详情的日出日落方位（当前视图未必是日详情，但 DOM 已存在）
    renderSunriseCard(state.selectedDate, getDayInfo(state.selectedDate));
    toast('档案已保存');
  });
  $('#saveSettings').addEventListener('click', () => {
    state.settings.trueSolarTime = $('#setTrueSolarTime').checked;
    state.settings.ziShiMode = $('#setZiShiMode').value;
    const termSel = $('#setTermMode');
    state.settings.termMode = termSel && termSel.value === 'pingqi' ? 'pingqi' : 'dingqi';
    const cas = $('#setCascadeDate'); if (cas) state.settings.cascadeDate = cas.checked;
    applyTheme($('#setDarkTheme').checked ? 'dark' : 'light');
    saveA11yFromForm();
    state.cache = {}; // 设置变化（含节气口径）会影响推算，清缓存避免串档
    renderToday(); renderCalendar(); renderProfileForm();
    toast('设置已保存：节气口径为' + termModeLabel());
  });
  $('#profilePackToggles').addEventListener('change', (e) => {
    const t = e.target.closest('[data-pack-toggle]');
    if (!t) return;
    const id = t.dataset.packToggle;
    if (t.checked) { if (!state.packIds.includes(id)) state.packIds.push(id); }
    else state.packIds = state.packIds.filter((x) => x !== id);
    renderPackList(); updateWizSummary(); persist();
  });
  $('#favoriteList').addEventListener('click', (e) => {
    const del = e.target.closest('[data-del-fav]');
    if (del) {
      state.favorites = state.favorites.filter((f) => !(f.date === del.dataset.delFav && (f.affairId || '') === del.dataset.delAffair));
      persist(); renderProfileLists(); renderResults(); return;
    }
    const open = e.target.closest('[data-open-fav]');
    if (open) {
      const fav = state.favorites.find((f) => f.date === open.dataset.openFav);
      if (fav) { state.affairId = fav.affairId || state.affairId; setSelectedDate(fav.date); navigate('day'); }
    }
  });
  $('#historyList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-history]');
    if (!b) return;
    const [from, to] = b.dataset.history.split('|');
    $('#dateFrom').value = from; $('#dateTo').value = to;
    setStep(2); navigate('wizard'); toast('已载入该次查询的日期范围');
  });
  $('#clearHistory').addEventListener('click', () => {
    state.history = []; persist(); renderProfileLists(); toast('历史已清空');
  });

  // 规则包管理
  const expPackBtn = $('#exportPackBtn'), impPackBtn = $('#importPackBtn');
  if (expPackBtn) expPackBtn.addEventListener('click', exportSelectedPack);
  if (impPackBtn) impPackBtn.addEventListener('click', importPackFile);

  // 第八批 · 专业校验
  const auditBtn = $('#runAuditBtn');
  if (auditBtn) auditBtn.addEventListener('click', runAudit);

  // 第八批 · 插件管理
  const conflictBtn = $('#pluginConflictBtn');
  if (conflictBtn) conflictBtn.addEventListener('click', runPluginConflicts);
  const regBtn = $('#registerPluginBtn');
  if (regBtn) regBtn.addEventListener('click', registerPluginFromForm);
  const pluginListEl = $('#pluginList');
  if (pluginListEl) pluginListEl.addEventListener('click', (e) => {
    const reg = state.pluginsRegistry;
    if (!reg) { toast('插件注册表未就绪'); return; }
    const toggle = e.target.closest('[data-plugin-toggle]');
    if (toggle) {
      const id = toggle.dataset.pluginToggle;
      const on = toggle.textContent.trim() === '启用';
      const fn = on ? reg.enable : reg.disable;
      if (typeof fn === 'function' && fn.call(reg, id)) {
        if (persistPlugins()) { renderPluginList(); toast(on ? `插件「${id}」已启用` : `插件「${id}」已禁用`); }
      }
      return;
    }
    const del = e.target.closest('[data-plugin-remove]');
    if (del) {
      const id = del.dataset.pluginRemove;
      if (typeof reg.unregister === 'function' && reg.unregister(id)) {
        if (persistPlugins()) { renderPluginList(); toast(`插件「${id}」已卸载`); }
      }
    }
  });

  // 第八批 · 决策仪表盘：展开时若尚未渲染则补一次（首次进入日详情已算过）
  const dashCard = $('#dashboardCard');
  if (dashCard) dashCard.addEventListener('toggle', () => {
    if (!dashCard.open) return;
    const box = $('#dashboardContent');
    if (!box || !box.textContent.includes('展开卡片') || box.querySelector('.dash-overall')) return;
    const info = getDayInfo(state.selectedDate);
    if (info) renderDashboardForDay(info, getShensha(info), [], DATA.affairs.find((a) => a.id === state.affairId) || null);
  });

  // 大师级卡片：展开时若尚未渲染则补一次（首次进入日详情已算过）
  ['kesiDiagnosisCard', 'riskAuditCard', 'executionGuideCard', 'generalTabooCard'].forEach((id) => {
    const card = $('#' + id);
    if (!card) return;
    card.addEventListener('toggle', () => {
      if (!card.open) return;
      if (id === 'generalTabooCard') { renderGeneralTaboo(state.selectedDate); return; }
      const info = getDayInfo(state.selectedDate);
      if (!info) return;
      const ss = getShensha(info);
      if (id === 'kesiDiagnosisCard') renderKesiDiagnosis(info, ss);
      else if (id === 'riskAuditCard') renderRiskAudit(info, ss);
      else if (id === 'executionGuideCard') renderExecutionGuide(info, ss);
    });
  });

  // 协纪卷七：贵人吉时卡片展开时补渲染（只依赖日期）
  const grCard = $('#guirenCard');
  if (grCard) grCard.addEventListener('toggle', () => {
    if (grCard.open) renderGuirenCard(state.selectedDate);
  });
  // 协纪卷八：修造择方卡片展开时补渲染 + 控件交互
  const xzCard = $('#xiuzaoCard');
  if (xzCard) xzCard.addEventListener('toggle', () => {
    if (xzCard.open) renderXiuzaoCard(state.selectedDate);
  });
  const xzZuoshan = $('#xiuzaoZuoshan'), xzMonth = $('#xiuzaoMonth');
  if (xzZuoshan) xzZuoshan.addEventListener('change', () => renderXiuzaoCard(state.selectedDate));
  if (xzMonth) xzMonth.addEventListener('change', () => renderXiuzaoCard(state.selectedDate));
  const xzRefresh = $('#xiuzaoRefresh');
  if (xzRefresh) xzRefresh.addEventListener('click', () => renderXiuzaoCard(state.selectedDate));
  const xzUseProfile = $('#xiuzaoUseProfile');
  if (xzUseProfile) xzUseProfile.addEventListener('click', () => {
    const z = xiuzaoZuoshanFromProfile(state.profile.zuoshan);
    if (xzZuoshan) xzZuoshan.value = z;
    renderXiuzaoCard(state.selectedDate);
    toast(state.profile.zuoshan ? `已采用档案坐山「${z}」` : '档案未填坐山，已回退默认「子」');
  });

  // 推荐权重
  const saveW = $('#saveWeights'), resetW = $('#resetWeights');
  if (saveW) saveW.addEventListener('click', saveWeights);
  if (resetW) resetW.addEventListener('click', resetWeights);
  $('#recWeightList').addEventListener('input', (e) => {
    const k = e.target.dataset.weightRange || e.target.dataset.weightNum;
    if (!k) return;
    const v = clampWeight(e.target.value);
    const range = $(`[data-weight-range="${k}"]`), num = $(`[data-weight-num="${k}"]`), val = $(`[data-weight-val="${k}"]`);
    if (range && range !== e.target) range.value = v;
    if (num && num !== e.target) num.value = v;
    if (val) val.textContent = v;
    state.recWeights[k] = v;
  });
}

function toggleFavorite(date, affairId) {
  const idx = state.favorites.findIndex((f) => f.date === date && (f.affairId || '') === (affairId || ''));
  if (idx >= 0) { state.favorites.splice(idx, 1); toast('已取消收藏'); }
  else { state.favorites.unshift({ date, affairId: affairId || '', at: Date.now() }); toast('已收藏'); }
  persist();
}

/* ------------------------------------------------------------------ PWA 注册 */

/**
 * 「添加到主屏幕」智能提示。
 * 显示条件：非 standalone/dismissed；安卓/Chrome 收到 beforeinstallprompt 才显示；
 * iOS Safari 无该事件，走引导浮层；其他浏览器/桌面不显示。延迟 3.5 秒再出，不打断首次使用。
 */
const PWA_DISMISS_KEY = 'zr_pwa_install_dismissed';
const pwaInstall = { deferred: null, timer: null, ios: false, shown: false };

function pwaIsStandalone() {
  try {
    if (navigator.standalone === true) return true;
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
  } catch (e) {}
  return false;
}

function pwaIsDismissed() {
  try { return localStorage.getItem(PWA_DISMISS_KEY) === '1'; } catch (e) { return false; }
}

function pwaDismiss() {
  try { localStorage.setItem(PWA_DISMISS_KEY, '1'); } catch (e) {}
  pwaHideBar();
  pwaHideGuide();
}

function pwaHideBar() {
  const bar = $('#pwaInstallBar');
  if (bar) bar.hidden = true;
}

function pwaHideGuide() {
  const guide = $('#pwaIosGuide');
  if (guide) guide.hidden = true;
}

function pwaShowBar() {
  const bar = $('#pwaInstallBar');
  if (!bar || pwaIsStandalone() || pwaIsDismissed() || pwaInstall.shown) return;
  pwaInstall.shown = true;
  bar.hidden = false;
}

function pwaScheduleShow() {
  if (pwaInstall.timer) return;
  pwaInstall.timer = setTimeout(pwaShowBar, 3500);
}

function pwaDetectIos() {
  // iPadOS 13+ 桌面模式会伪装成 Mac，需靠触摸点判定；排除微信/QQ 等内置浏览器
  const ua = navigator.userAgent || '';
  const ios = /iPad|iPhone|iPod/.test(ua)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const inApp = /MicroMessenger|QQ\//i.test(ua);
  return !!(ios && !inApp);
}

function initPwaInstallPrompt() {
  const bar = $('#pwaInstallBar');
  const addBtn = $('#pwaInstallAdd');
  const laterBtn = $('#pwaInstallLater');
  const guide = $('#pwaIosGuide');
  const guideClose = $('#pwaIosGuideClose');
  if (!bar || !addBtn || !laterBtn) return;

  // 已安装 / 已关闭过：不挂事件、不显示
  if (pwaIsStandalone() || pwaIsDismissed()) return;

  pwaInstall.ios = pwaDetectIos();

  // 安卓/Chrome：捕获 beforeinstallprompt（首屏初始化早期即挂上，避免漏事件）
  window.addEventListener('beforeinstallprompt', (e) => {
    if (pwaInstall.ios) return;
    e.preventDefault();
    pwaInstall.deferred = e;
    pwaScheduleShow();
  });
  // 已安装事件：立即收起；用户自定义安装成功也记 dismissed
  window.addEventListener('appinstalled', () => pwaDismiss());

  // iOS Safari：无 beforeinstallprompt，延迟显示提示条，点「添加」出引导浮层
  if (pwaInstall.ios) pwaScheduleShow();

  // 「添加」
  addBtn.addEventListener('click', async () => {
    if (pwaInstall.ios) {
      if (guide) guide.hidden = false;
      return;
    }
    const ev = pwaInstall.deferred;
    if (!ev || typeof ev.prompt !== 'function') { pwaHideBar(); return; }
    try {
      await ev.prompt();
      let choice = 'dismissed';
      if (ev.userChoice && typeof ev.userChoice.then === 'function') {
        choice = await ev.userChoice;
      }
      pwaInstall.deferred = null;
      if (choice && choice.outcome === 'accepted') pwaDismiss();
      else pwaHideBar(); // dismissed：本次隐藏，不写 localStorage，下次仍可提示
    } catch (e) {
      pwaHideBar();
    }
  });

  // 「稍后」：写 dismissed，不再打扰
  laterBtn.addEventListener('click', () => pwaDismiss());
  // iOS 引导「知道了」：仅关浮层，可再次提示
  if (guideClose) guideClose.addEventListener('click', pwaHideGuide);
  if (guide) guide.addEventListener('click', (e) => { if (e.target === guide) pwaHideGuide(); });
}

/**
 * 停用 Service Worker 并清理历史缓存。
 * 原因：旧版 SW 的「缓存优先」策略会持续返回旧 app.js / 旧页面，导致
 * 文件更新后页面仍停在「加载中…」。择日工具以「永远拿最新版」优先，
 * 故主动注销 SW 并清空本站缓存；数据文件本身很小，不走离线缓存也无妨。
 */
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', async () => {
    let cleaned = false;
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const reg of regs) { await reg.unregister().catch(() => {}); cleaned = true; }
      if (window.caches) {
        const keys = await caches.keys();
        const mine = keys.filter((k) => String(k).indexOf('zerri') === 0);
        await Promise.all(mine.map((k) => caches.delete(k).catch(() => {})));
        if (mine.length) cleaned = true;
      }
      console.info('[择日APP] 已注销 Service Worker 并清理缓存');
    } catch (e) {
      console.warn('[择日APP] 清理 SW/缓存时出错（可忽略）', e);
    }
    // 若本次确实清掉了旧 SW/缓存，自动刷新一次以用干净状态重新加载（仅一次，防循环）
    let reloaded = false;
    try { reloaded = sessionStorage.getItem('zr-sw-clean-reload') === '1'; } catch (_) {}
    if (cleaned && !reloaded) {
      try { sessionStorage.setItem('zr-sw-clean-reload', '1'); } catch (_) {}
      // 给清理一点时间生效后再刷新
      setTimeout(() => window.location.reload(), 300);
    }
  });

  // 平台三模块：紫微斗数
  if ($('#ziweiCalc')) $('#ziweiCalc').addEventListener('click', runZiwei);
  const zwResult = $('#ziweiResult');
  if (zwResult) zwResult.addEventListener('click', (e) => {
    const b = e.target.closest('[data-palace]');
    if (!b) return;
    state.ui.ziweiPalace = b.dataset.palace;
    renderZiweiResult();
  });

  // 平台三模块：六爻纳甲
  if ($('#liuyaoCast')) $('#liuyaoCast').addEventListener('click', runLiuyao);
  const lyResult = $('#liuyaoResult');
  if (lyResult) lyResult.addEventListener('click', (e) => {

  });

  // 平台三模块：决策测算
  const dmTabs = $('#decisionTabs');
  if (dmTabs) dmTabs.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) setDecisionTab(b.dataset.tab);
  });
  if ($('#dmTimingRun')) $('#dmTimingRun').addEventListener('click', runDecisionTiming);
  if ($('#dmProjectRun')) $('#dmProjectRun').addEventListener('click', runDecisionProject);
  if ($('#dmOutlookRun')) $('#dmOutlookRun').addEventListener('click', runDecisionOutlook);

  // 阶段二：起名/改名
  if ($('#nmAnalyze')) $('#nmAnalyze').addEventListener('click', runNamingAnalyze);
  if ($('#nmSuggest')) $('#nmSuggest').addEventListener('click', runNamingSuggest);
  // 阶段二：梦境解读
  if ($('#drInterpret')) $('#drInterpret').addEventListener('click', runDreamInterpret);
  // 阶段二：梅花易数
  const mhMethods = $('#mhMethods');
  if (mhMethods) mhMethods.addEventListener('click', (e) => {
    const b = e.target.closest('[data-method]');
    if (b) setMeihuaMethod(b.dataset.method);
  });
  if ($('#mhCast')) $('#mhCast').addEventListener('click', runMeihuaCast);
  // 阶段二：黄历每日宜忌独立视图
  const hl2Date = $('#hl2Date');
  if (hl2Date) hl2Date.addEventListener('change', () => { state.ui.hl2Date = hl2Date.value || fmtDate(new Date()); renderHuangliStandalone(); });
  if ($('#hl2PrevDay')) $('#hl2PrevDay').addEventListener('click', () => {
    state.ui.hl2Date = fmtDate(addDays(parseDate(state.ui.hl2Date), -1)); renderHuangliStandalone();
  });
  if ($('#hl2NextDay')) $('#hl2NextDay').addEventListener('click', () => {
    state.ui.hl2Date = fmtDate(addDays(parseDate(state.ui.hl2Date), 1)); renderHuangliStandalone();
  });
  // 阶段二：风水居家方位
  if ($('#fsRun')) $('#fsRun').addEventListener('click', runFengshui);
}

/* ------------------------------------------------------------------ 启动 */

async function boot() {
  try {
    document.body.dataset.bootStage = 'starting';
    await bootInner();
    document.body.dataset.bootStage = 'ready';
  } catch (e) {
    console.error('[启动失败]', e);
    document.body.dataset.bootStage = 'error:' + (e && e.message ? e.message : String(e)).slice(0, 80);
    // 启动时任何未捕获异常都直接显示出来，避免页面永远停在「加载中…」
    const gz = $('#todayGanzhi');
    if (gz) gz.textContent = '初始化失败：' + (e && e.message ? e.message : String(e));
    showBanner('启动失败：' + (e && e.message ? e.message : String(e)) + '（可点重试刷新）');
  }
}

async function bootInner() {
  loadPersisted();
  applyTheme(state.settings.theme);
  renderA11yForm();
  document.body.dataset.bootStage = 'engine';
  await loadEngine();
  document.body.dataset.bootStage = 'engine-done:' + (ENGINE.ready ? 'ok' : 'fail');
  // 首页干支只依赖历法引擎，先渲染：即使后续 2.5MB 数据加载慢/失败，首页也不停在「加载中」
  try { renderToday(); } catch (e) { console.warn('首页干支提前渲染失败', e); }
  // 表单初值不依赖数据，提到 loadData 之前，避免慢网络时 #dateFrom 空值被误判为「未启动」
  const today = new Date();
  const d0 = $('#dateFrom'); if (d0 && !d0.value) d0.value = fmtDate(today);
  const d1 = $('#dateTo'); if (d1 && !d1.value) d1.value = fmtDate(addDays(today, 30));
  document.body.dataset.bootStage = 'data';
  await loadData();
  document.body.dataset.bootStage = 'data-done';
  refreshBanner();

  // 表单初值
  // 择日决策：热力图默认当前月，筛选/合择起止默认当月
  const monthFirst = new Date(today.getFullYear(), today.getMonth(), 1);
  const monthLast = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  const dsF = $('#dsFrom'), dsT = $('#dsTo'), coF = $('#coFrom'), coT = $('#coTo');
  if (dsF && !dsF.value) dsF.value = fmtDate(monthFirst);
  if (dsT && !dsT.value) dsT.value = fmtDate(monthLast);
  if (coF && !coF.value) coF.value = fmtDate(monthFirst);
  if (coT && !coT.value) coT.value = fmtDate(monthLast);
  const hmY = $('#hmYear'), hmM = $('#hmMonth');
  if (hmY && !hmY.value) hmY.value = String(today.getFullYear());
  if (hmM && !hmM.value) hmM.value = String(today.getMonth() + 1);
  state.ui.decision.hmYear = today.getFullYear();
  state.ui.decision.hmMonth = today.getMonth() + 1;
  initDecision();
  // 平台三模块：初值 / 引擎就绪提示
  const zwY = $('#ziweiYear'), zwM = $('#ziweiMonth'), zwD = $('#ziweiDay');
  if (zwY && !zwY.value) zwY.value = String(today.getFullYear());
  if (zwM && !zwM.value) zwM.value = '1';
  if (zwD && !zwD.value) zwD.value = '1';
  renderZiweiNotice();
  initLiuyaoDate();
  renderLiuyaoNotice();
  initDecisionDates();
  renderDecisionNotice();
  ensureWeights();
  renderWeightList();
  renderProfileForm();
  renderProfileSelects();
  // 命卦折叠卡默认年份：档案生日年或当前年（引擎/数据缺失时卡片显示占位）
  const mgYearInit = $('#mingguaYear');
  if (mgYearInit && !mgYearInit.value) mgYearInit.value = String(mingguaDefaultYear());
  renderMingguaCard();
  renderCanonicalBookCard();
  renderQiliAtlas();
  setClassicsMode(classicsMode); // 初始化典籍检索模式（默认摘录），含点校本统计/卷次预渲染
  renderShichenAffairSelect();
  renderBatch7Selects();
  renderLijingduanCourses(); // 六壬课式精断：课式速查清单（引擎/数据缺失时占位）
  initBifa(); // 《毕法赋》一百法速查：统计与类别下拉（引擎/数据缺失时占位）
  // 择时向导默认今天、黄历默认今天
  const shDate = $('#shichenDate'); if (shDate && !shDate.value) shDate.value = fmtDate(today);
  const hlDate = $('#hlDate'); if (hlDate && !hlDate.value) hlDate.value = fmtDate(today);
  // 阶段二：梦境/梅花/黄历独立视图/风水 初值
  const drDate = $('#drDate'); if (drDate && !drDate.value) drDate.value = fmtDate(today);
  const mhDate = $('#mhDate'); if (mhDate && !mhDate.value) mhDate.value = fmtDate(today);
  const hl2Date = $('#hl2Date'); if (hl2Date && !hl2Date.value) hl2Date.value = state.ui.hl2Date;
  const fsYear = $('#fsYear'); if (fsYear && !fsYear.value) fsYear.value = String(today.getFullYear());
  const fsBirth = $('#fsBirthYear');
  if (fsBirth && !fsBirth.value && state.profile.birthDate) fsBirth.value = String(parseDate(state.profile.birthDate).getFullYear());
  renderNamingNotice();
  renderDreamNotice();
  initMeihuaDates();
  renderFengshuiNotice();
  // 协纪卷八：修造择方坐山下拉初值——优先档案坐山，否则默认「子」
  const xzSel = $('#xiuzaoZuoshan');
  if (xzSel) xzSel.value = xiuzaoZuoshanFromProfile(state.profile.zuoshan);
  renderCategoryChips();
  renderAffairList();
  renderPackList();
  updateWizSummary();
  renderCalendar();
  renderResults();
  renderProfileLists();
  renderPackManager();
  // 协纪新增：岁时纪事默认当前年，两处入口同步渲染
  const ay1 = $('#annualYear'), ay2 = $('#annualYearProfile');
  if (ay1 && !ay1.value) ay1.value = String(today.getFullYear());
  if (ay2 && !ay2.value) ay2.value = String(today.getFullYear());
  // 方位页年度方位总览年份（与岁时纪事 #annualYear 同名，按 view 限定）默认当前年
  const aoYear = $('#view-direction #annualYear');
  if (aoYear && !aoYear.value) aoYear.value = String(today.getFullYear());
  renderAnnualCustoms('calendar');
  renderAnnualCustoms('profile');
  // 岁神与干支雅称（我的）/ 春牛经·芒神（日历）：默认当前年
  const sy = $('#suishenYear'), cy = $('#chunniuYear');
  if (sy && !sy.value) sy.value = String(today.getFullYear());
  if (cy && !cy.value) cy.value = String(today.getFullYear());
  renderSuishenCard();
  renderChunniuCard();
  // 第八批：插件注册表恢复 + 列表/边界说明 + 开放 API 信息
  initPluginsRegistry();
  renderPluginList();
  renderPluginBoundary();
  loadApiInfo();
  renderHunyinNotice();
  initHunyinCalendar();
  renderHunyinHistory();
  renderCases();
  // 日课档案 + 知识中心：读取本机档案 / 渲染两张折叠卡
  loadKeArchives();
  renderKeArchive();
  renderKnowledge();
  navigate(state.view === 'day' ? 'calendar' : state.view);
}

bindEvents();
initPwaInstallPrompt(); // 尽早挂载，避免漏掉 beforeinstallprompt
registerSW();
boot();
