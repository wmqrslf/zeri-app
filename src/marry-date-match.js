/**
 * marry-date-match.js — 合婚择日匹配引擎（民俗文化层）
 *
 * 把「合婚结果（hunyin / hunyin-schools）+ 双方命主（含喜用五行）
 * + 嫁娶事项宜忌（yiji / 内置通书口径）+ 候选日评分（date-screener）」
 * 串成一条链：matchDay 评单日，matchRange 在 date~to 区间内扫候选并取最佳。
 *
 * 设计约定（与本项目其他引擎一致）：
 * - 纯函数式、无 DOM、无 fetch；外部能力一律从 ctx.deps 注入，
 *   注入缺失/失败时用内置同口径表兜底，任何单项失败都不向外抛错。
 * - 评分逻辑取「文化层通说」：喜用补益、年支六合三合、嫁娶宜日、
 *   月令旺相、合婚等级加分；日冲年支、忌神临日、不宜嫁娶扣分；
 *   双方年命天克地冲忌日命中为硬否决。每一项都在 checks 中给出来源，
 *   不编造考据结论，不作确定性预测。
 * - 分值 0-100，阈值：>=82 大吉 / >=70 吉 / >=58 可用 / >=45 平 / <45 忌。
 * - 措辞只用「倾向 / 民俗认为 / 可参 / 仅供参考」等或然表达，
 *   不使用「必然 / 一定 / 保证 / 注定」等确定性措辞。
 */

import { paipan } from './hunyin.js';
import * as ZaomingModule from './zaoming.js';
import * as TiankeModule from './tianke.js';
import * as HunyinTimingModule from './hunyin-timing.js';
import { dayInfo as coreDayInfo } from './calendar.js';
import * as YijiModule from './yiji.js';
import * as WangxiangModule from './wangxiang.js';
import { screenDays as coreScreenDays } from './date-screener.js';

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const JIANGSHU_FALLBACK = ['建', '除', '满', '平', '定', '执', '破', '危', '成', '收', '开', '闭'];
const WUXING = { 甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土', 己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水' };
const ZHI_WUXING = { 子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火', 午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水' };
const SHENG = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };   // 我生
const KE = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };       // 我克
const BEISHENG = Object.fromEntries(Object.entries(SHENG).map(([a, b]) => [b, a]));
const BEIKE = Object.fromEntries(Object.entries(KE).map(([a, b]) => [b, a]));
const HE6 = { 子: '丑', 丑: '子', 寅: '亥', 亥: '寅', 卯: '戌', 戌: '卯', 辰: '酉', 酉: '辰', 巳: '申', 申: '巳', 午: '未', 未: '午' };
const CHONG6 = { 子: '午', 午: '子', 丑: '未', 未: '丑', 寅: '申', 申: '寅', 卯: '酉', 酉: '卯', 辰: '戌', 戌: '辰', 巳: '亥', 亥: '巳' };
const SANHE = [['申', '子', '辰'], ['亥', '卯', '未'], ['寅', '午', '戌'], ['巳', '酉', '丑']];
const isSanhe = (a, b) => SANHE.some((g) => g.includes(a) && g.includes(b) && a !== b);

/** 内置天克地冲表（照录《协纪辨方书》卷三十三原文，与 data/tianke-tables.json 同口径），
 *  供未注入数据表时兜底；不引入新的考据结论。 */
const BUILTIN_TIANKE = {
  甲子: '戊午', 乙丑: '己未', 丙寅: '甲申', 丁卯: '乙酉',
  戊辰: '庚戌', 己巳: '辛亥', 庚午: '壬子', 辛未: '癸丑',
  壬申: '丙寅', 癸酉: '丁卯', 甲戌: '壬辰', 乙亥: '癸巳',
  丙子: '庚午', 丁丑: '辛未', 戊寅: '庚申', 己卯: '辛酉',
  庚辰: '甲戌', 辛巳: '乙亥', 壬午: '甲子', 癸未: '乙丑',
  甲申: '戊寅', 乙酉: '己卯', 丙戌: '戊辰', 丁亥: '己巳',
  戊子: '丙午', 己丑: '丁未', 庚寅: '壬申', 辛卯: '癸酉',
  壬辰: '丙戌', 癸巳: '丁亥', 甲午: '戊子', 乙未: '己丑',
  丙申: '甲寅', 丁酉: '乙卯', 戊戌: '庚辰', 己亥: '辛巳',
  庚子: '壬午', 辛丑: '癸未', 壬寅: '丙申', 癸卯: '丁酉',
  甲辰: '壬戌', 乙巳: '癸亥', 丙午: '庚子', 丁未: '辛丑',
  戊申: '庚寅', 己酉: '辛卯', 庚戌: '甲辰', 辛亥: '乙巳',
  壬子: '甲午', 癸丑: '乙未', 甲寅: '戊申', 乙卯: '己酉',
  丙辰: '戊戌', 丁巳: '己亥', 戊午: '丙子', 己未: '丁丑',
  庚申: '壬寅', 辛酉: '癸卯', 壬戌: '丙辰', 癸亥: '丁巳'
};

/** 内置嫁娶宜忌兜底表：建除/黄黑道/宿曜三层的通行口径（与 data/*.json 同口径，原文待考）。 */
const BUILTIN_YIJI = {
  jianshu: [
    { name: '建', 宜: [], 忌: ['嫁娶', '纳采', '安床'], note: '建日为月建之首，气过旺，通书多忌嫁娶（原文待考）' },
    { name: '除', 宜: [], 忌: ['嫁娶', '纳采', '安床'], note: '除日主除旧，喜事忌之（原文待考）' },
    { name: '满', 宜: ['嫁娶', '纳采'], 忌: [], note: '满日嫁娶部分通书列宜（取圆满），流派有异' },
    { name: '平', 宜: ['嫁娶'], 忌: [], note: '平日嫁娶部分通书列宜（平稳），流派有异' },
    { name: '定', 宜: ['嫁娶', '纳采', '安床'], 忌: [], note: '定日嫁娶通书多列宜，取安定成婚之意（原文待考）' },
    { name: '执', 宜: [], 忌: ['嫁娶'], note: '执日嫁娶各书有异，多从忌（原文待考）' },
    { name: '破', 宜: [], 忌: ['嫁娶', '纳采', '安床'], note: '破日诸事多忌（原文待考）' },
    { name: '危', 宜: [], 忌: ['嫁娶', '纳采'], note: '危日主高危，嫁娶多忌（原文待考）' },
    { name: '成', 宜: ['嫁娶', '纳采', '安床'], 忌: [], note: '成日嫁娶通书列为上吉，取婚姻成就（原文待考）' },
    { name: '收', 宜: [], 忌: ['嫁娶'], note: '收日忌嫁娶（原文待考）' },
    { name: '开', 宜: ['嫁娶', '纳采', '安床'], 忌: [], note: '开日嫁娶通书多列宜，取开创新局（原文待考）' },
    { name: '闭', 宜: [], 忌: ['嫁娶', '纳采', '安床'], note: '闭日诸事多忌（原文待考）' }
  ],
  huangdao: {
    青龙: { 宜: ['嫁娶', '纳采', '安床'], 忌: [] }, 明堂: { 宜: ['嫁娶', '纳采', '安床'], 忌: [] },
    天刑: { 宜: [], 忌: ['嫁娶', '纳采', '安床'] }, 朱雀: { 宜: [], 忌: ['嫁娶', '纳采', '安床'] },
    金匮: { 宜: ['嫁娶', '纳采', '安床'], 忌: [] }, 天德: { 宜: ['嫁娶', '纳采', '安床'], 忌: [] },
    白虎: { 宜: [], 忌: ['嫁娶', '纳采', '安床'] }, 玉堂: { 宜: ['嫁娶', '纳采', '安床'], 忌: [] },
    天牢: { 宜: [], 忌: ['嫁娶', '纳采', '安床'] }, 玄武: { 宜: [], 忌: ['嫁娶', '纳采', '安床'] },
    司命: { 宜: ['嫁娶', '纳采', '安床'], 忌: [] }, 勾陈: { 宜: [], 忌: ['嫁娶', '纳采', '安床'] }
  },
  // 二十八宿：仅列与嫁娶相关的通行口径，其余宿不做宜忌判断（原文待考、流派有异）
  xiu: {
    角: { 宜: ['嫁娶', '纳采'], 忌: [] }, 房: { 宜: ['嫁娶', '纳采', '安床'], 忌: [] },
    尾: { 宜: ['嫁娶', '纳采', '安床'], 忌: [] }, 室: { 宜: ['嫁娶', '纳采', '安床'], 忌: [] },
    胃: { 宜: ['嫁娶', '纳采', '安床'], 忌: [] }, 娄: { 宜: ['嫁娶', '纳采'], 忌: [] },
    毕: { 宜: ['嫁娶', '纳采', '安床'], 忌: [] }, 张: { 宜: ['嫁娶', '纳采'], 忌: [] },
    亢: { 宜: [], 忌: ['嫁娶', '纳采'] }, 氐: { 宜: [], 忌: ['嫁娶', '纳采'] },
    心: { 宜: [], 忌: ['嫁娶', '纳采'] }, 箕: { 宜: [], 忌: ['嫁娶', '纳采'] },
    斗: { 宜: [], 忌: ['嫁娶', '纳采'] }, 牛: { 宜: [], 忌: ['嫁娶', '纳采'] },
    女: { 宜: [], 忌: ['嫁娶', '纳采'] }, 虚: { 宜: [], 忌: ['嫁娶', '纳采'] },
    危: { 宜: [], 忌: ['嫁娶', '纳采'] }, 昴: { 宜: [], 忌: ['嫁娶', '纳采'] },
    轸: { 宜: [], 忌: ['嫁娶', '纳采'] }
  }
};

const SRC = {
  tianke: '《协纪辨方书》卷三十三·利用一·天克地冲表（via Tianke.check / 内置同口径表）',
  yongshen: '文化层通说：日课干支五行补益双方喜用（喜用取 zaoming.takeYongshen，缺失时按年干粗略推定）',
  he: '文化层通说：日支与年支六合/三合、日冲年支（民俗口诀，原文待考、流派有异）',
  yiji: '文化层通说：嫁娶/纳采/安床当日宜忌（via yiji.allEvidence 或内置建除/黄黑道/宿曜通书口径）',
  month: '《协纪辨方书》卷三十四·用日法·旺相休囚（via Wangxiang.evaluate）',
  marriage: '合婚等级（via hunyin.match / hunyin-schools.matchSchools / hunyin-timing.isExcellent）',
  screener: '候选日筛选（via date-screener.screenDays，民俗文化层辅助比较）'
};

const safe = (fn, fallback) => { try { const v = fn(); return v == null ? fallback : v; } catch (e) { return fallback; } };
const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));
const mod = (n, base) => ((n % base) + base) % base;
function parseISO(s) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s || '').trim());
  return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
}
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
function jdn(y, m, d) {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a, mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}
/** 内置日干支（JDN 锚点 2000-01-07 甲子），与 tianke.dayGanZhi 同口径 */
function builtinDayGanzhi(y, m, d) {
  const delta = jdn(y, m, d) - jdn(2000, 1, 7);
  return GAN[mod(delta, 10)] + ZHI[mod(delta, 12)];
}
const validGanzhi = (s) => typeof s === 'string' && /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/.test(s.trim());

/**
 * 本地 fromSolar 兜底：直接读 calendar.dayInfo，做最小适配（只取本模块所需字段）。
 * 不从 index.js 导入，避免 index.js ↔ marry-date-match.js 的循环依赖。
 */
function coreFromSolar(y, m, d) {
  try {
    const r = coreDayInfo(y, m, d);
    if (!r || !r.ganzhi) return null;
    return {
      ...r,
      jieqi: r.jieqi ? (typeof r.jieqi === 'string' ? r.jieqi : (r.jieqi.name || '')) : '',
      jianshu: r.jianshu && r.jianshu.name ? r.jianshu.name : (r.jianshu || ''),
      huangdao: r.huangdao && r.huangdao.name ? r.huangdao.name : '',
      huangdaoShen: r.huangdao && r.huangdao.shen ? r.huangdao.shen : '',
      xiu: r.xiu && r.xiu.name ? String(r.xiu.name).replace('宿', '') : (r.xiu || '')
    };
  } catch (e) { return null; }
}

/* ------------------------------------------------------------------ */
/* 依赖解析（全部可注入，缺失时用内置兜底）                             */
/* ------------------------------------------------------------------ */

function resolveDeps(ctx) {
  const d = (ctx && ctx.deps && typeof ctx.deps === 'object') ? ctx.deps : {};
  return {
    paipan: typeof d.paipan === 'function' ? d.paipan : paipan,
    takeYongshen: typeof d.takeYongshen === 'function' ? d.takeYongshen : ZaomingModule.takeYongshen,
    tianke: d.tianke || d.Tianke || TiankeModule,
    tiankeTables: d.tiankeTables || d.tables?.tianke || d.data?.tiankeTables || null,
    timing: d.hunyinTiming || d.HunyinTiming || HunyinTimingModule,
    fromSolar: typeof d.fromSolar === 'function' ? d.fromSolar : coreFromSolar,
    allEvidence: typeof d.allEvidence === 'function' ? d.allEvidence : YijiModule.allEvidence,
    yijiData: d.yijiData || d.tables?.yiji || d.data?.yiji || null,
    wangxiang: d.wangxiang || d.Wangxiang || WangxiangModule,
    screenDays: typeof d.screenDays === 'function' ? d.screenDays : coreScreenDays
  };
}

/* ------------------------------------------------------------------ */
/* 命主兼容解析：chart / 原始 profile（yearGanZhi 或 birth 信息）        */
/* ------------------------------------------------------------------ */

function yearGanZhiOf(raw, dep) {
  if (!raw || typeof raw !== 'object') return null;
  const gz = raw.ganzhi && raw.ganzhi.year && raw.ganzhi.year.name;
  if (validGanzhi(gz)) return gz.trim();
  const direct = raw.yearGanZhi || raw.yearGanzhi || raw.yearGz || raw.nianGanZhi;
  if (validGanzhi(direct)) return String(direct).trim();
  // birth: '1990-05-15' / {year:1990,...} / {date:'1990-05-15'} → 交给历法引擎取年干支
  const birth = raw.birth || raw.birthDate || raw.born;
  let y = raw.year, m = raw.month, day = raw.day;
  if (typeof birth === 'string') {
    const p = parseISO(birth);
    if (p) { y = p.y; m = p.m; day = p.d; }
  } else if (birth && typeof birth === 'object') {
    y = y ?? birth.year; m = m ?? birth.month; day = day ?? birth.day;
    if (!y && birth.date) { const p = parseISO(birth.date); if (p) { y = p.y; m = p.m; day = p.d; } }
  }
  if (y != null && m != null && day != null && Number.isFinite(Number(y)) && Number.isFinite(Number(m)) && Number.isFinite(Number(day))) {
    return safe(() => {
      const info = dep.fromSolar(Number(y), Number(m), Number(day));
      return info && info.ganzhi && info.ganzhi.year && info.ganzhi.year.name;
    }, null) || null;
  }
  return null;
}

function normalizeProfile(raw, dep) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const isChart = !!(source.ganzhi && source.ganzhi.year && source.ganzhi.day);
  const name = source.name || '';
  let chart = isChart ? source : null;
  if (!chart) {
    const birth = source.birth || source.birthDate || source.born;
    let y = source.year, m = source.month, d = source.day, hour = source.hour;
    if (typeof birth === 'string') {
      const p = parseISO(birth);
      if (p) { y = p.y; m = p.m; d = p.d; }
    } else if (birth && typeof birth === 'object') {
      y = y ?? birth.year; m = m ?? birth.month; d = d ?? birth.day; hour = hour ?? birth.hour;
      if (y == null && birth.date) { const p = parseISO(birth.date); if (p) { y = p.y; m = p.m; d = p.d; } }
    }
    if (y != null && m != null && d != null && Number.isFinite(Number(y)) && Number.isFinite(Number(m)) && Number.isFinite(Number(d))) {
      chart = safe(() => dep.paipan({
        ...source,
        year: Number(y), month: Number(m), day: Number(d),
        ...(hour == null ? {} : { hour: Number(hour) }),
        ...(source.minute == null ? {} : { minute: Number(source.minute) })
      }), null);
    }
  }
  const yearGanzhi = yearGanZhiOf(source, dep) || (chart && chart.ganzhi && chart.ganzhi.year && chart.ganzhi.year.name) || '';
  const yearZhi = yearGanzhi ? yearGanzhi[1] : '';
  const dayMaster = (chart && chart.dayMaster) || (chart && chart.ganzhi && chart.ganzhi.day && chart.ganzhi.day.gan) || (yearGanzhi ? yearGanzhi[0] : '');

  // 喜用：优先 zaoming.takeYongshen(chart)；缺失时退回 chart.yongshen；
  // 再缺失时按年干五行作粗推（身旺喜克泄耗，民俗通说），并明确标注为粗推。
  let yongshen = [];
  let jishen = [];
  let sourceTag = '未定';
  const zy = chart ? safe(() => dep.takeYongshen(chart), null) : null;
  if (zy && Array.isArray(zy.yongshen) && zy.yongshen.length) {
    yongshen = zy.yongshen.slice(); jishen = Array.isArray(zy.jishen) ? zy.jishen.slice() : []; sourceTag = '造命精推';
  } else if (chart && Array.isArray(chart.yongshen) && chart.yongshen.length) {
    yongshen = chart.yongshen.slice(); sourceTag = '排盘粗推';
  } else if (Array.isArray(source.yongshen) && source.yongshen.length) {
    yongshen = source.yongshen.slice(); sourceTag = '调用方指定';
  } else if (yearGanzhi) {
    const el = WUXING[yearGanzhi[0]];
    if (el) {
      yongshen = [...new Set([KE[el], SHENG[el], BEIKE[el]].filter(Boolean))];
      jishen = [...new Set([el, BEISHENG[el]].filter(Boolean))];
      sourceTag = '年干粗推（未精排，仅供参考）';
    }
  }
  return {
    name, chart, yearGanzhi, yearZhi, dayMaster,
    yongshen, jishen, yongshenSource: sourceTag,
    dayunQuality: (chart && chart.dayunQuality) || ''
  };
}

/* ------------------------------------------------------------------ */
/* 单项判定                                                            */
/* ------------------------------------------------------------------ */

/** 天克地冲硬否决：任一方年命忌日与候选日干支相同即命中。 */
function checkTianke(person, label, dayGanzhi, dep) {
  const life = person.yearGanzhi;
  const out = { name: `双方天克地冲·${label}`, verdict: '平', reason: '', source: SRC.tianke, hit: false };
  if (!validGanzhi(life) || !validGanzhi(dayGanzhi)) {
    out.reason = `${label}年命干支或日课干支信息不足，天克地冲从略（民俗文化层参考）。`;
    return out;
  }
  let taboo = null, hit = false, note = '';
  const t = dep.tianke;
  if (t && typeof t.check === 'function') {
    const r = safe(() => {
      const table = dep.tiankeTables || { tiankeDiChong: BUILTIN_TIANKE };
      if (typeof t.loadData === 'function') { try { t.loadData(table); } catch (e) { /* 已注入或格式不符 */ } }
      return t.check(life, dayGanzhi, dep.tiankeTables || undefined);
    }, null);
    if (r) { taboo = r.tabooDay || null; hit = !!r.isHit; note = r.note || ''; }
  }
  if (taboo == null && !note) {
    const table = (dep.tiankeTables && dep.tiankeTables.tiankeDiChong) || BUILTIN_TIANKE;
    taboo = table[life] || null;
    hit = !!taboo && taboo === dayGanzhi;
    note = taboo ? `${life}命忌${taboo}日；日课${dayGanzhi}${hit ? '正犯此忌' : '未犯此忌'}（民俗文化层参考）。` : `原表未收录${life}命忌日，无法判定。`;
  }
  out.hit = hit;
  out.verdict = hit ? '凶' : '平';
  out.reason = note || `${life}命天克地冲未命中，可继续参看他项。`;
  if (taboo) out.tabooDay = taboo;
  return out;
}

/** 喜用五行：分别看日干、日支五行能否补益双方喜用。 */
function checkYongshen(person, label, dayGanzhi) {
  const out = { name: `喜用五行·${label}`, verdict: '平', reason: '', source: SRC.yongshen, bonus: 0 };
  const elGan = WUXING[dayGanzhi[0]], elZhi = ZHI_WUXING[dayGanzhi[1]];
  const dayEls = [...new Set([elGan, elZhi].filter(Boolean))];
  if (!person.yongshen.length) {
    out.reason = `${label}喜用未定，此项不加分亦不扣分（民俗文化层参考）。`;
    return out;
  }
  const hitEls = dayEls.filter((el) => person.yongshen.includes(el));
  if (hitEls.length) {
    // 日干 +12、日支 +10（各 +10~15 的通说区间）
    let bonus = 0;
    if (elGan && person.yongshen.includes(elGan)) bonus += 12;
    if (elZhi && person.yongshen.includes(elZhi)) bonus += 10;
    out.bonus = bonus;
    out.verdict = '吉';
    out.reason = `日课${dayGanzhi}五行[${hitEls.join('、')}]补益${label}喜用[${person.yongshen.join('、')}]（${person.yongshenSource}），民俗文化层视为加分项，仅供参考。`;
  } else if (person.jishen.length && dayEls.some((el) => person.jishen.includes(el))) {
    const badEls = dayEls.filter((el) => person.jishen.includes(el));
    out.bonus = -8;
    out.verdict = '凶';
    out.reason = `日课${dayGanzhi}五行[${badEls.join('、')}]临${label}忌神[${person.jishen.join('、')}]（${person.yongshenSource}），民俗文化层视为扣分，仅供参考。`;
  } else {
    out.reason = `日课${dayGanzhi}五行与${label}喜用[${person.yongshen.join('、')}]无明显补益或冲犯，此项平平。`;
  }
  return out;
}

/** 日支与双方年支六合/三合 +8；日冲任一方年支 -10。 */
function checkBranchRelation(person, label, dayGanzhi) {
  const out = { name: `日支年支关系·${label}`, verdict: '平', reason: '', source: SRC.he, bonus: 0 };
  const z = person.yearZhi, dz = dayGanzhi[1];
  if (!z || !dz) {
    out.reason = `${label}年支或日支信息不足，合冲从略。`;
    return out;
  }
  if (CHONG6[z] === dz) {
    out.bonus = -10; out.verdict = '凶';
    out.reason = `日支${dz}冲${label}年支${z}（六冲），民俗文化层视为扣分，仅供参考。`;
  } else if (HE6[z] === dz) {
    out.bonus = 8; out.verdict = '吉';
    out.reason = `日支${dz}与${label}年支${z}六合，民俗文化层视为加分，仅供参考。`;
  } else if (isSanhe(z, dz)) {
    out.bonus = 8; out.verdict = '吉';
    out.reason = `日支${dz}与${label}年支${z}三合同局，民俗文化层视为加分，仅供参考。`;
  } else {
    out.reason = `日支${dz}与${label}年支${z}无明显合冲，此项平平。`;
  }
  return out;
}

/** 当日嫁娶宜忌：优先典籍证据（allEvidence），缺表时用内置通书口径兜底。 */
function checkAffair(dayInfo, dayGanzhi, affairName, dep) {
  const out = { name: `嫁娶宜忌·${affairName}`, verdict: '平', reason: '', source: SRC.yiji, bonus: 0 };
  const isWed = /嫁娶|纳采|安床|订婚|领证|婚/.test(affairName || '');
  if (!isWed) {
    out.reason = `事项「${affairName}」非嫁娶类，本项只作中性记录。`;
    return out;
  }
  let good = [], bad = [];
  if (dep.yijiData) {
    const ev = safe(() => dep.allEvidence(dep.yijiData, dayInfo, { id: 'jiaqu', name: affairName }), []);
    for (const e of Array.isArray(ev) ? ev : []) {
      if (e.verdict === '宜') good.push(e.reason || e.rule);
      else if (e.verdict === '忌') bad.push(e.reason || e.rule);
    }
  }
  if (!good.length && !bad.length) {
    // 内置兜底：建除 + 黄黑道 + 宿曜（与 data/*.json 同口径，原文待考）
    const jianshu = dayInfo && dayInfo.jianshu && (dayInfo.jianshu.name || dayInfo.jianshu);
    const jRow = BUILTIN_YIJI.jianshu.find((r) => r.name === jianshu);
    if (jRow) {
      if (jRow.宜.some((x) => /嫁娶|纳采|安床/.test(x))) good.push(`建除·${jRow.name}宜嫁娶：${jRow.note}`);
      if (jRow.忌.some((x) => /嫁娶|纳采|安床/.test(x))) bad.push(`建除·${jRow.name}忌嫁娶：${jRow.note}`);
    }
    const hdShen = (dayInfo && dayInfo.huangdaoShen) || (dayInfo && dayInfo.huangdao && dayInfo.huangdao.shen) || '';
    const hdRow = BUILTIN_YIJI.huangdao[hdShen];
    if (hdRow) {
      if (hdRow.宜.includes('嫁娶')) good.push(`${hdShen}黄道宜嫁娶`);
      if (hdRow.忌.includes('嫁娶')) bad.push(`${hdShen}黑道忌嫁娶`);
    }
    const xiuName = (dayInfo && typeof dayInfo.xiu === 'string') ? dayInfo.xiu.replace('宿', '') : (dayInfo && dayInfo.xiu && dayInfo.xiu.name) || '';
    const xRow = BUILTIN_YIJI.xiu[xiuName];
    if (xRow) {
      if (xRow.宜.includes('嫁娶')) good.push(`${xiuName}宿宜嫁娶`);
      if (xRow.忌.includes('嫁娶')) bad.push(`${xiuName}宿忌嫁娶`);
    }
    if (!good.length && !bad.length) out.reason = `日课${dayGanzhi}未见嫁娶类宜忌的明确通说条目，此项平平（内置简化口径）。`;
  }
  if (good.length && !bad.length) {
    out.verdict = '吉'; out.bonus = 12;
    out.reason = `当日宜${affairName}：${good.slice(0, 3).join('；')}（民俗文化层通说，原文待考，仅供参考）。`;
  } else if (bad.length && !good.length) {
    out.verdict = '凶'; out.bonus = -12;
    out.reason = `当日不宜嫁娶/纳采/安床：${bad.slice(0, 3).join('；')}（民俗文化层通说，原文待考，仅供参考）。`;
  } else if (good.length && bad.length) {
    out.reason = `当日嫁娶宜忌各书有异（宜：${good.slice(0, 2).join('、')}；忌：${bad.slice(0, 2).join('、')}），此项不额外加减分。`;
  }
  return out;
}

/** 月令旺相：日干在候选日所在节气月的旺相休囚（+5），囚死不做硬否决。 */
function checkMonth(dayInfo, dep) {
  const out = { name: '月令旺相', verdict: '平', reason: '', source: SRC.month, bonus: 0 };
  const dayGan = (dayInfo && dayInfo.ganzhi && dayInfo.ganzhi.day && dayInfo.ganzhi.day.name && dayInfo.ganzhi.day.name[0])
    || (dayInfo && dayInfo.ganzhi && dayInfo.ganzhi.day && dayInfo.ganzhi.day.gan) || '';
  const monthZhi = (dayInfo && dayInfo.ganzhi && dayInfo.ganzhi.month && dayInfo.ganzhi.month.zi != null)
    ? ZHI[dayInfo.ganzhi.month.zi]
    : ((dayInfo && dayInfo.ganzhi && dayInfo.ganzhi.month && typeof dayInfo.ganzhi.month.name === 'string') ? dayInfo.ganzhi.month.name[1] : '');
  if (!dayGan || !monthZhi || !dep.wangxiang || typeof dep.wangxiang.evaluate !== 'function') {
    out.reason = '日干或月支信息不足，旺相从略。';
    return out;
  }
  const wx = safe(() => dep.wangxiang.evaluate(dayGan, monthZhi), null);
  if (!wx) { out.reason = '旺相引擎不可用，此项从略。'; return out; }
  if (wx.verdict === '吉') {
    out.bonus = 5; out.verdict = '吉';
    out.reason = `${wx.summary || `${dayGan}日于${monthZhi}月${wx.state}`}，民俗文化层视为加分，仅供参考。`;
  } else if (wx.verdict === '凶') {
    out.verdict = '凶';
    out.reason = `${wx.summary || `${dayGan}日于${monthZhi}月${wx.state}`}，月令不助，仅供参考（不硬否决）。`;
  } else {
    out.reason = `${wx.summary || `${dayGan}日于${monthZhi}月${wx.state}`}，此项平平。`;
  }
  return out;
}

/** 合婚等级：上等 +5、中等 +2、下等不扣但提示；仅用调用方结果，不自行重算。 */
function checkMarriage(ctx, dep, male, female) {
  const out = { name: '合婚等级', verdict: '平', reason: '', source: SRC.marriage, bonus: 0 };
  const mr = ctx.matchResult && typeof ctx.matchResult === 'object' ? ctx.matchResult : null;
  const sr = ctx.schoolsResult && typeof ctx.schoolsResult === 'object' ? ctx.schoolsResult : null;
  let grade = mr && (mr.grade || (Number.isFinite(Number(mr.totalScore))
    ? (Number(mr.totalScore) >= 80 ? '上等' : Number(mr.totalScore) >= 52 ? '中等' : '下等') : null));
  if (!grade && sr) {
    const top = (Array.isArray(sr.schools) ? sr.schools : []).filter((s) => s && s.grade === '上等').length;
    grade = top >= 2 ? '上等' : top >= 1 ? '中等' : '下等';
  }
  if (grade && (grade.includes('上等') || /上/.test(grade))) {
    out.bonus = 5; out.verdict = '吉';
    out.reason = `合婚等级「${grade}」，民俗文化层视为加分，仅供参考。`;
  } else if (grade && grade.includes('中')) {
    out.bonus = 2; out.verdict = '平';
    out.reason = `合婚等级「${grade}」，民俗文化层视为小加分，仅供参考。`;
  } else if (grade) {
    out.reason = `合婚等级「${grade}」，本项不扣分；请结合双方意愿与现实条件斟酌。`;
  } else {
    out.reason = '未提供合婚结果，等级项不加减分；可在 ctx.matchResult / ctx.schoolsResult 注入。';
  }
  const ex = safe(() => dep.timing && typeof dep.timing.isExcellent === 'function'
    ? dep.timing.isExcellent(mr || {}, sr || {}) : null, null);
  if (ex && ex.excellent) out.reason += ` 合婚口径判为「非常好」（${ex.grade}），仅供文化层参照。`;
  return out;
}

function verdictOfScore(score) {
  if (score >= 82) return '大吉';
  if (score >= 70) return '吉';
  if (score >= 58) return '可用';
  if (score >= 45) return '平';
  return '忌';
}

/* ------------------------------------------------------------------ */
/* 单日匹配                                                            */
/* ------------------------------------------------------------------ */

/**
 * 评单个候选日。ctx={male,female,date,affairName,matchResult,schoolsResult,deps}
 * 返回结构见文件头；任何单项失败均兜底，不向外抛错。
 */
export function matchDay(ctx = {}) {
  const dep = resolveDeps(ctx);
  const date = String(ctx.date || ctx.from || '').trim();
  const p = parseISO(date);
  const affairName = ctx.affairName || ctx.affair || '嫁娶';

  const male = normalizeProfile(ctx.male, dep);
  const female = normalizeProfile(ctx.female, dep);
  const couple = {
    male: { name: male.name, yearGanzhi: male.yearGanzhi, yongshen: male.yongshen },
    female: { name: female.name, yearGanzhi: female.yearGanzhi, yongshen: female.yongshen }
  };

  const base = {
    couple, marriageGrade: '', excellent: false,
    date, dayGanzhi: '', verdict: '平', score: 0,
    checks: [], taboos: [], highlights: [], warnings: [], advice: [],
    boundary: boundaryNote()
  };
  if (!p) {
    base.verdict = '忌';
    base.reason = '日期格式无效，需 YYYY-MM-DD。';
    base.advice.push({ text: '请提供有效的公历日期（YYYY-MM-DD）。', note: '民俗文化层参考，不构成现实决策依据。' });
    return base;
  }

  // 日课信息：优先注入的 fromSolar，失败时内置干支 + 简化建除/黄黑道
  const info = safe(() => dep.fromSolar(p.y, p.m, p.d), null);
  const dayGanzhi = (info && info.ganzhi && info.ganzhi.day && info.ganzhi.day.name)
    || (safe(() => dep.tianke && typeof dep.tianke.dayGanZhi === 'function' ? dep.tianke.dayGanZhi(p.y, p.m, p.d) : null, null))
    || builtinDayGanzhi(p.y, p.m, p.d);
  base.dayGanzhi = dayGanzhi;

  const dayInfo = info && info.ganzhi ? info : {
    ganzhi: { day: { name: dayGanzhi }, month: { zi: mod(p.m + 1, 12) } },
    jianshu: JIANGSHU_FALLBACK[mod(ZHI.indexOf(dayGanzhi[1]) - mod(p.m + 1, 12), 12)],
    huangdaoShen: '', xiu: ''
  };

  // 逐项检查
  const tM = checkTianke(male, '男方', dayGanzhi, dep);
  const tF = checkTianke(female, '女方', dayGanzhi, dep);
  const yM = checkYongshen(male, '男方', dayGanzhi);
  const yF = checkYongshen(female, '女方', dayGanzhi);
  const hM = checkBranchRelation(male, '男方', dayGanzhi);
  const hF = checkBranchRelation(female, '女方', dayGanzhi);
  const affair = checkAffair(dayInfo, dayGanzhi, affairName, dep);
  const month = checkMonth(dayInfo, dep);
  const marriage = checkMarriage(ctx, dep, male, female);

  base.checks = [tM, tF, yM, yF, hM, hF, affair, month, marriage].map((c) => ({
    name: c.name, verdict: c.verdict, reason: c.reason, source: c.source
  }));

  // 硬否决：任一方天克地冲忌日命中
  const taboos = [];
  if (tM.hit) taboos.push({ for: '男方', day: dayGanzhi, reason: tM.reason });
  if (tF.hit) taboos.push({ for: '女方', day: dayGanzhi, reason: tF.reason });
  base.taboos = taboos;

  // 高亮 / 警示（逐项汇总，不重复堆砌）
  for (const c of [yM, yF, hM, hF, affair, month, marriage]) {
    if (c.verdict === '吉') base.highlights.push({ name: c.name, reason: c.reason });
    else if (c.verdict === '凶') base.warnings.push({ name: c.name, reason: c.reason });
  }
  for (const t of taboos) base.warnings.push({ name: `天克地冲·${t.for}`, reason: t.reason });

  // 评分：文化层通说，基准 50，逐项加减，0-100
  let score = 50;
  if (!taboos.length) {
    for (const c of [yM, yF, hM, hF, affair, month, marriage]) score += (c.bonus || 0);
    score = clamp(score);
  } else {
    score = 0;
  }
  base.score = score;
  base.verdict = taboos.length ? '忌' : verdictOfScore(score);

  const mr = ctx.matchResult && typeof ctx.matchResult === 'object' ? ctx.matchResult : {};
  const sr = ctx.schoolsResult && typeof ctx.schoolsResult === 'object' ? ctx.schoolsResult : {};
  const ex = safe(() => dep.timing && typeof dep.timing.isExcellent === 'function'
    ? dep.timing.isExcellent(mr, sr) : null, null);
  const m = marriage.reason.match(/「([^」]+)」/);
  base.marriageGrade = (mr.grade || (m && m[1]) || (ex && ex.grade) || '未提供');
  base.excellent = !!(ex && ex.excellent);

  // 建议链：合婚 → 喜用/合冲 → 宜忌 → 月令 → 硬否决
  const advice = [];
  const exLine = base.excellent ? `合婚口径判为「非常好」（${base.marriageGrade}），民俗文化层可优先参照；` : `合婚等级「${base.marriageGrade}」，请结合双方意愿斟酌；`;
  advice.push({ text: exLine, note: '合婚结果为民俗文化参考，流派有异、原文待考，不替现实决策。' });
  const yongText = [yM, yF].filter((c) => c.verdict === '吉').map((c) => c.name).join('、');
  advice.push({
    text: taboos.length
      ? `日课${dayGanzhi}犯双方年命天克地冲忌日，民俗文化层视为硬否决，建议另择他日。`
      : (yongText ? `日课${dayGanzhi}五行补益${yongText}，可作为文化层加分项参看。` : `日课${dayGanzhi}对双方喜用无明显补益，可参看其他候选日。`),
    note: '喜用取造命/排盘，未精排时按年干粗推，仅供参考。'
  });
  advice.push({
    text: affair.verdict === '吉' ? `当日民俗口径宜${affairName}，可参。` : affair.verdict === '凶' ? '当日民俗口径不宜嫁娶/纳采/安床，建议另择。' : '当日嫁娶宜忌各书有异，宜并列参看。',
    note: '宜忌表原文待考、流派有异，不主婚期。'
  });
  advice.push({
    text: month.verdict === '吉' ? month.reason : `月令旺相项：${month.reason}`,
    note: '旺相休囚据《协纪》卷三十四，民俗文化层参考。'
  });
  if (sr && Array.isArray(sr.schools) && sr.schools.length) {
    advice.push({
      text: `合婚三派并列：${sr.schools.map((s) => `${s.school}「${s.grade}」`).join('、')}，不强行合成裁决。`,
      note: '《协纪》辨讹对大利月等有驳正；并列呈现、不替用户裁决。'
    });
  }
  base.advice = advice;
  base.reason = `${date} 日课评分 ${score}（${base.verdict}）。${taboos.length ? '硬否决：天克地冲忌日命中。' : ''}民俗文化层参考，非确定性预测，不构成现实决策依据。`;
  return base;
}

/* ------------------------------------------------------------------ */
/* 区间扫描                                                            */
/* ------------------------------------------------------------------ */

function datesBetween(from, to) {
  const a = parseISO(from), b = parseISO(to);
  if (!a || !b) return [];
  const start = Date.UTC(a.y, a.m - 1, a.d), end = Date.UTC(b.y, b.m - 1, b.d);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return [];
  const total = Math.min(Math.round((end - start) / 86400000) + 1, 366);
  const out = [];
  for (let i = 0; i < total; i++) {
    const d = new Date(start + i * 86400000);
    out.push(iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()));
  }
  return out;
}

/** 区间扫描：date(from)~to，复用 date-screener.screenDays 获取候选，再逐日经 matchDay 过滤/加分。
 *  若 screenDays 不可用，则用纯 JS 逐日扫描兜底（不依赖网络/数据注入）。
 *  ctx={male,female,from,to,limit,affairName,matchResult,schoolsResult,deps,constraints}
 */
export function matchRange(ctx = {}) {
  const dep = resolveDeps(ctx);
  const from = String(ctx.from || ctx.date || '').trim();
  const to = String(ctx.to || ctx.date || '').trim();
  const limit = Math.max(1, Math.min(366, Number(ctx.limit) || 10));
  const affairName = ctx.affairName || ctx.affair || '嫁娶';
  const result = {
    affairs: { id: ctx.affairId || '', name: affairName },
    range: { from, to },
    candidates: [], bestPick: null,
    boundary: boundaryNote(),
    scanned: 0, screener: '内置逐日扫描（screenDays 未返回候选）'
  };

  // 1) 先取 date-screener 的候选日（只读复用；失败时回退到逐日全扫）
  let screenerDates = datesBetween(from, to);
  let screenerUsed = false;
  if (typeof dep.screenDays === 'function' && screenerDates.length) {
    const screened = safe(() => dep.screenDays({
      affairId: ctx.affairId || 'jiaqu',
      affairName, from, to, limit: screenerDates.length,
      constraints: ctx.constraints || {}, deps: ctx.deps || {}, affairs: ctx.affairs || null
    }), null);
    if (screened && Array.isArray(screened.candidates) && screened.candidates.length) {
      const ds = screened.candidates.map((c) => c.date).filter((d) => parseISO(d));
      if (ds.length) { screenerDates = ds; screenerUsed = true; }
    }
  }
  if (screenerUsed) result.screener = 'date-screener.screenDays';

  // 2) 逐日 matchDay，硬否决剔除，按分数排序
  const evaluated = [];
  for (const date of screenerDates) {
    result.scanned++;
    const r = safe(() => matchDay({ ...ctx, date, affairName }), null);
    if (!r || r.verdict === '忌') continue;
    evaluated.push({
      date: r.date,
      score: r.score,
      verdict: r.verdict,
      dayGanzhi: r.dayGanzhi,
      taboos: r.taboos,
      highlights: r.highlights,
      warnings: r.warnings
    });
  }
  evaluated.sort((a, b) => (b.score - a.score) || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  result.candidates = evaluated.slice(0, limit);
  result.bestPick = result.candidates.length ? { ...result.candidates[0] } : null;
  result.note = `区间扫描为民俗文化层辅助比较：候选日经合婚匹配链逐日过滤，硬否决日已剔除；非确定性参考，不构成现实决策依据。共扫描 ${result.scanned} 日，保留 ${evaluated.length} 日。`;
  return result;
}

/* ------------------------------------------------------------------ */
/* 边界声明                                                            */
/* ------------------------------------------------------------------ */

/** 必须包含《协纪》辨讹与「非确定性预测、不构成现实决策依据」口径。 */
export function boundaryNote() {
  return '合婚与择日为民俗文化层，《协纪》辨讹对大利月等有驳正（传统「合婚大利月」之说属伪托，本引擎仅作民俗参考、不主婚期）；各书起例有异、原文待考，结果为非确定性预测，不构成现实决策依据。';
}

export const MarryDateMatch = { matchDay, matchRange, boundaryNote };
export default MarryDateMatch;
