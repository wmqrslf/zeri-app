/**
 * date-screener.js — 候选吉日区间筛选引擎
 *
 * 与既有的「给一个日期→评估」流程相反：本模块反过来回答
 * 「未来一段时间里，哪几天适合做某事」。逻辑全部复用已校订引擎
 * （calendar / shensha / yiji / engine / general-taboo / yanjian /
 *  dahui / tianke），不引入新的考据结论。
 *
 * 设计约定：
 * - 纯函数式、无 DOM、无 fetch；所有数据由调用方经 ctx.deps 注入。
 * - 依赖缺失、注入数据未加载、任一模块抛错时，一律 try/catch 兜底，
 *   只用「内置简化评分」给出可解释的候选，绝不向外抛错。
 * - 硬否决项（厌建硬凶日、命主天克地冲、月破/四离/四绝等大煞）
 *   直接排除出候选，判为「忌」并附否决理由。
 * - 民俗文化层：算法辅助比较，不替师承裁决，不构成现实决策依据。
 */

import { dayInfo as coreDayInfo, lunarFromDate } from './calendar.js';
import { calculateShensha as coreCalcShensha } from './shensha.js';
import { allEvidence as coreAllEvidence } from './yiji.js';
import { dialecticalJudge as coreDialecticalJudge } from './engine.js';
import * as GeneralTabooModule from './general-taboo.js';
import * as YanjianModule from './yanjian.js';
import * as DahuiModule from './dahui.js';
import * as TiankeModule from './tianke.js';

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const JIANGSHU = ['建', '除', '满', '平', '定', '执', '破', '危', '成', '收', '开', '闭'];

/**
 * 本地历法/神煞兜底：直接读 calendar.dayInfo + shensha.calculateShensha，
 * 不从 index.js import（避免 index.js ↔ date-screener.js 循环依赖）。
 */
function localAdapt(d) {
  if (!d) return d;
  return {
    ...d,
    jieqi: d.jieqi ? (typeof d.jieqi === 'string' ? d.jieqi : (d.jieqi.name || '')) : '',
    jianshu: d.jianshu && d.jianshu.name ? d.jianshu.name : (d.jianshu || ''),
    huangdao: d.huangdao && d.huangdao.name ? d.huangdao.name : '',
    xiu: d.xiu && d.xiu.name ? String(d.xiu.name).replace('宿', '') : (d.xiu || ''),
    shen: d.huangdao && d.huangdao.shen ? d.huangdao.shen : '',
    huangdaoShen: d.huangdao && d.huangdao.shen ? d.huangdao.shen : ''
  };
}
function coreFromSolar(y, m, d, options) {
  try { return localAdapt(coreDayInfo(y, m, d, options)); } catch (e) { return null; }
}
function coreShensha(day, options) {
  try {
    const d = day && day.ganzhi ? day : coreFromSolar(
      day && day.solar ? day.solar.y : day?.y,
      day && day.solar ? day.solar.m : day?.m,
      day && day.solar ? day.solar.d : day?.d, options
    );
    return d ? coreCalcShensha(d, options) : [];
  } catch (e) { return []; }
}

/** 内置天克地冲表（照录《协纪辨方书》卷三十三原文，与 data/tianke-tables.json 一致），
 *  供未注入数据表时仍能硬排除命主忌日；不引入新考据。 */
const BUILTIN_TIANKE = {
  '甲子': '戊午', '乙丑': '己未', '丙寅': '甲申', '丁卯': '乙酉',
  '戊辰': '庚戌', '己巳': '辛亥', '庚午': '壬子', '辛未': '癸丑',
  '壬申': '丙寅', '癸酉': '丁卯', '甲戌': '壬辰', '乙亥': '癸巳',
  '丙子': '庚午', '丁丑': '辛未', '戊寅': '庚申', '己卯': '辛酉',
  '庚辰': '甲戌', '辛巳': '乙亥', '壬午': '甲子', '癸未': '乙丑',
  '甲申': '戊寅', '乙酉': '己卯', '丙戌': '戊辰', '丁亥': '己巳',
  '戊子': '丙午', '己丑': '丁未', '庚寅': '壬申', '辛卯': '癸酉',
  '壬辰': '丙戌', '癸巳': '丁亥', '甲午': '戊子', '乙未': '己丑',
  '丙申': '甲寅', '丁酉': '乙卯', '戊戌': '庚辰', '己亥': '辛巳',
  '庚子': '壬午', '辛丑': '癸未', '壬寅': '丙申', '癸卯': '丁酉',
  '甲辰': '壬戌', '乙巳': '癸亥', '丙午': '庚子', '丁未': '辛丑',
  '戊申': '庚寅', '己酉': '辛卯', '庚戌': '甲辰', '辛亥': '乙巳',
  '壬子': '甲午', '癸丑': '乙未', '甲寅': '戊申', '乙卯': '己酉',
  '丙辰': '戊戌', '丁巳': '己亥', '戊午': '丙子', '己未': '丁丑',
  '庚申': '壬寅', '辛酉': '癸卯', '壬戌': '丙辰', '癸亥': '丁巳'
};

/** 候选吉日筛选的边界声明 */
export function boundaryNote() {
  return '候选吉日夜区间筛选为民俗文化层辅助比较，依据链可追溯，各书起例有异、原文待考；算法不替师承裁决，结果为非确定性参考，不构成现实决策依据。';
}

/** 常用事项 id → 名称的最小兜底表；完整表请由可选参数 affairs 传入（勿用 fetch） */
const FALLBACK_AFFAIRS = {
  jiaqu: '嫁娶', dongtu: '动土', anzang: '安葬', jisi: '祭祀', qifu: '祈福',
  chuxing: '出行', ruzhai: '入宅', yixi: '移徙', kaishi: '开市', jiaoyi: '交易',
  liquan: '立券', furen: '赴任', ruxue: '入学', qianhetong: '签合同',
  qianlaodong: '签劳动合同', litigation: '打官司', shoushu: '手术', yiliao: '医疗'
};

/**
 * 事项 id → 名称。
 * @param {string} id 事项 id
 * @param {Array<{id:string,name:string}>} [affairs] 可选：调用方注入的 affairs.json 解析结果
 */
export function affairIdToName(id, affairs) {
  if (id == null) return '';
  const s = String(id).trim();
  const list = Array.isArray(affairs) ? affairs : [];
  const hit = list.find((a) => a && (a.id === s || a.name === s));
  if (hit) return hit.name || s;
  return FALLBACK_AFFAIRS[s] || s;
}

/* ------------------------------------------------------------------ */
/* 内部工具                                                             */
/* ------------------------------------------------------------------ */

function parseISO(s) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s || '').trim());
  return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
}
function iso(y, m, d) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function mod(n, base) { return ((n % base) + base) % base; }

/** 内置独立 JDN，与主引擎同口径（2000-01-07 甲子锚点），用于兜底与交叉核对 */
function jdn(y, m, d) {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}
function dayGanzhiName(y, m, d) {
  const delta = jdn(y, m, d) - jdn(2000, 1, 7);
  return GAN[mod(delta, 10)] + ZHI[mod(delta, 12)];
}
/** 当历法引擎不可用时的最小 dayInfo，仅用内置干支/建除，配合内置简化评分 */
function builtinDayInfo(y, m, d) {
  const name = dayGanzhiName(y, m, d);
  const gi = GAN.indexOf(name[0]), zi = ZHI.indexOf(name[1]);
  // 建除月：以节气月近似（公历月 2→寅月…）；仅为兜底参考
  const monthZhi = mod(m + 1, 12);
  const ji = mod(zi - monthZhi, 12);
  const hdi = mod(zi - ({ 2: 0, 8: 0, 3: 2, 9: 2, 4: 4, 10: 4, 5: 6, 11: 6, 0: 8, 6: 8, 1: 10, 7: 10 }[monthZhi] ?? monthZhi), 12);
  return {
    solar: { y, m, d, iso: iso(y, m, d) },
    ganzhi: { day: { gi, zi, name }, year: { gi: 0, zi: 0, name: '甲子' }, month: { gi: 0, zi: monthZhi, name: '' } },
    jianshu: JIANGSHU[ji],
    huangdao: hdi % 2 === 0 ? '黄道' : '黑道',
    shen: ['青龙', '明堂', '天刑', '朱雀', '金匮', '天德', '白虎', '玉堂', '天牢', '玄武', '司命', '勾陈'][hdi],
    huangdaoShen: ['青龙', '明堂', '天刑', '朱雀', '金匮', '天德', '白虎', '玉堂', '天牢', '玄武', '司命', '勾陈'][hdi],
    xiu: { name: ['角', '亢', '氐', '房', '心', '尾', '箕', '斗', '牛', '女', '虚', '危', '室', '壁', '奎', '娄', '胃', '昴', '毕', '觜', '参', '井', '鬼', '柳', '星', '张', '翼', '轸'][mod(jdn(y, m, d) - jdn(2000, 1, 7) + 11, 28)] },
    jieqi: null, lunar: null
  };
}
function safe(fn, fallback) {
  try { const v = fn(); return v == null ? fallback : v; } catch (e) { return fallback; }
}

/* ------------------------------------------------------------------ */
/* 依赖解析                                                             */
/* ------------------------------------------------------------------ */

function resolveDeps(ctx) {
  const d = (ctx && ctx.deps && typeof ctx.deps === 'object') ? ctx.deps : {};
  return {
    fromSolar: typeof d.fromSolar === 'function' ? d.fromSolar : coreFromSolar,
    shensha: typeof d.shensha === 'function' ? d.shensha : coreShensha,
    allEvidence: typeof d.allEvidence === 'function' ? d.allEvidence : coreAllEvidence,
    dialecticalJudge: typeof d.dialecticalJudge === 'function' ? d.dialecticalJudge : coreDialecticalJudge,
    generalTaboo: d.generalTaboo || d.GeneralTaboo || GeneralTabooModule,
    yanjian: d.yanjian || d.Yanjian || YanjianModule,
    dahui: d.dahui || d.Dahui || DahuiModule,
    tianke: d.tianke || d.Tianke || TiankeModule,
    tables: d.tables || {},
    yijiData: d.yijiData || d.tables?.yiji || d.data?.yiji || null,
    yanjianTables: d.yanjianTables || d.tables?.yanjian || d.data?.yanjianTables || null,
    dahuiTables: d.dahuiTables || d.tables?.dahui || d.data?.dahuiTables || null,
    tiankeTables: d.tiankeTables || d.tables?.tianke || d.data?.tiankeTables || null,
    affairs: d.affairs || ctx?.affairs || null
  };
}

/* ------------------------------------------------------------------ */
/* 逐日评分与证据                                                       */
/* ------------------------------------------------------------------ */

const BIG_SHA = ['月破', '四离', '四绝', '十恶大败', '杨公忌', '重丧', '日破（冲日）'];
const DE_SHEN = ['天德', '月德', '天德合', '月德合', '岁德', '岁德合', '天赦'];

/** 内置简化评分：当某引擎不可用时的兜底，只用历法本身的吉凶分类 */
function builtinScore(info, ss) {
  let score = 62;
  const name = info.jianshu;
  if (['成', '开', '定', '危', '除', '执'].includes(name)) score += 10;
  else if (['破', '闭', '收', '建', '满', '平'].includes(name)) score -= 8;
  const hd = info.huangdao;
  if (hd === '黄道') score += 6; else score -= 6;
  for (const s of Array.isArray(ss) ? ss : []) {
    if (DE_SHEN.includes(s.name)) score += 8;
    if (BIG_SHA.includes(s.name)) score -= 30;
  }
  return Math.max(0, Math.min(100, Math.round(score)));
}

/** 对某日做综合评估。返回 null 表示该日无法计算。 */
function evaluateOne(date, info, ctx, dep, affair) {
  const { y, m, d } = parseISO(date);
  if (!info || !info.ganzhi || !info.ganzhi.day) return null;

  const ganzhi = info.ganzhi.day.name || dayGanzhiName(y, m, d);
  const jianshu = info.jianshu || JIANGSHU[mod(ZHI.indexOf(ganzhi[1]) - mod(m + 1, 12), 12)];
  const ss = safe(() => dep.shensha(info), []);
  const highlights = [];
  const warnings = [];
  const vetoReasons = [];
  let score = 62;

  /* 1. 神煞辩证裁决（德神解凶 / 大煞否决）—— 已校订引擎 */
  const dj = safe(() => dep.dialecticalJudge(ss, { affairName: affair.name }), null);
  if (dj) {
    score += (dj.score - 62);
    for (const r of Array.isArray(dj.reasoning) ? dj.reasoning : []) {
      const item = { name: r.rule || r.step || '辩证裁决', reason: r.detail || r.step || '', verdict: r.verdict };
      if (r.verdict === '吉' || r.verdict === '宜' || r.verdict === '化解') highlights.push(item);
      else warnings.push(item);
    }
  } else {
    score = builtinScore(info, ss);
  }

  // 大煞一票否决（月破/四离/四绝/十恶大败/杨公忌/重丧/日破）
  if (dj && Array.isArray(dj.descriptor?.bigSha)) {
    for (const s of dj.descriptor.bigSha) vetoReasons.push(`大煞「${s}」德神不可解`);
  } else {
    for (const s of ss) if (BIG_SHA.includes(s.name)) vetoReasons.push(`大煞「${s.name}」德神不可解`);
  }

  /* 1b. 日神煞层面的吉凶高亮（去重后补入 highlights/warnings） */
  const seen = new Set([...highlights, ...warnings].map((x) => x.name));
  for (const s of Array.isArray(ss) ? ss : []) {
    if (s.scope === '方' || seen.has(s.name)) continue;
    seen.add(s.name);
    if (s.auspicious === '吉') highlights.push({ name: s.name, reason: s.desc || s.gloss || '', verdict: '吉' });
    else if (s.auspicious === '凶') warnings.push({ name: s.name, reason: s.desc || s.gloss || '', verdict: '凶' });
  }

  /* 2. 建除 / 宿曜 / 黄黑道 逐事项宜忌证据（已校订典籍表） */
  if (dep.yijiData) {
    const ev = safe(() => dep.allEvidence(dep.yijiData, info, affair), []);
    let good = 0, bad = 0;
    for (const e of Array.isArray(ev) ? ev : []) {
      if (e.verdict === '宜') {
        good++;
        score += 4;
        highlights.push({ name: e.rule, reason: e.reason || e.sourceText || '', verdict: '宜' });
      } else if (e.verdict === '忌') {
        bad++;
        score -= 6;
        warnings.push({ name: e.rule, reason: e.reason || e.sourceText || '', verdict: '忌' });
      }
    }
  }

  /* 3. 建除黄黑道本身的基础倾向（对齐校订口径） */
  const goodJ = ['除', '危', '定', '执', '成', '开'];
  const badJ = ['建', '破', '平', '收', '满', '闭'];
  if (goodJ.includes(jianshu) && !highlights.some((h) => h.name.startsWith('建除'))) {
    score += 4;
    highlights.push({ name: `建除·${jianshu}日`, reason: `《协纪》义例：${jianshu}日为吉建除。`, verdict: '吉' });
  } else if (badJ.includes(jianshu) && !warnings.some((w) => w.name.startsWith('建除'))) {
    score -= 4;
    warnings.push({ name: `建除·${jianshu}日`, reason: `《协纪》义例：${jianshu}日为凶建除（具体宜忌仍看逐事项表）。`, verdict: '凶' });
  }
  if (info.huangdao === '黄道' && !highlights.some((h) => h.name.startsWith('黄黑道'))) {
    score += 3;
    highlights.push({ name: `黄黑道·${info.huangdaoShen || info.shen || ''}`, reason: '黄道吉神值日，诸事多宜。', verdict: '吉' });
  } else if (info.huangdao === '黑道' && !warnings.some((w) => w.name.startsWith('黄黑道'))) {
    score -= 3;
    warnings.push({ name: `黄黑道·${info.huangdaoShen || info.shen || ''}`, reason: '黑道凶神值日，诸事多忌。', verdict: '凶' });
  }

  /* 4. 一般禁忌（反支/上朔/人神/气往亡/长短星/九丑）—— 命中扣分、不硬否决 */
  const gt = safe(() => dep.generalTaboo.evaluate(y, m, d), null);
  if (gt && Array.isArray(gt.items)) {
    for (const item of gt.items) {
      if (item.isHit) {
        score -= 5;
        warnings.push({ name: item.name, reason: item.note || '', verdict: '凶' });
      }
    }
  }

  /* 5. 厌建硬凶日（二十种，原文：虽遇天德月德亦不可用）—— 硬否决 */
  const yj = safe(() => dep.yanjian.evaluate(y, m, d, dep.yanjianTables || undefined), null);
  if (yj && yj.veto) {
    for (const h of Array.isArray(yj.hits) ? yj.hits : []) {
      vetoReasons.push(`厌建硬凶日「${h.name}」`);
      warnings.push({ name: `厌建·${h.name}`, reason: h.note || '虽遇天德月德玉堂生气黄道吉星值日亦不可用，百事不宜。', verdict: '凶' });
    }
  }

  /* 6. 大会/小会（吉，文化层加分） */
  const dh = safe(() => dep.dahui.evaluate(y, m, d, dep.dahuiTables || undefined), null);
  if (dh && dh.verdict === '吉') {
    score += 5;
    highlights.push({ name: `阴阳${dh.meetings?.[0]?.type || '大小'}会日`, reason: dh.summary || '', verdict: '吉' });
  }

  /* 7. 命主天克地冲 —— 硬排除 */
  const lifeTaboo = Array.isArray(ctx.constraints?.lifeTabooGanzhi)
    ? ctx.constraints.lifeTabooGanzhi.filter((x) => typeof x === 'string' && x.trim())
    : [];
  for (const life of lifeTaboo) {
    const hit = safe(() => {
      const t = dep.tianke;
      const table = dep.tiankeTables || { tiankeDiChong: BUILTIN_TIANKE };
      if (typeof t.loadData === 'function') {
        try { t.loadData(table); } catch (e) { /* 已注入或格式不符，忽略 */ }
      }
      if (typeof t.check === 'function') return t.check(life.trim(), ganzhi, dep.tiankeTables || undefined);
      if (typeof t.tabooDayOf === 'function') {
        const taboo = t.tabooDayOf(life.trim(), table);
        return { isHit: taboo != null && taboo === ganzhi, tabooDay: taboo, note: `${life}命忌${taboo || '（原表未收录）'}日` };
      }
      const taboo = table.tiankeDiChong[life.trim()];
      return { isHit: taboo === ganzhi, tabooDay: taboo, note: `${life}命忌${taboo || '（原表未收录）'}日` };
    }, null);
    if (hit && hit.isHit) {
      vetoReasons.push(`命主${life}天克地冲（忌${hit.tabooDay || ganzhi}日）`);
      warnings.push({ name: `天克地冲·${life}`, reason: hit.note || `${life}命忌${hit.tabooDay}日，日课${ganzhi}正犯天克地冲，传统忌用。`, verdict: '凶' });
    }
  }

  /* 8. 用户约束：指定忌日干支（与命主忌日同口径，硬排除） */
  for (const gz of lifeTaboo) {
    const s = String(gz).trim();
    if (/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/.test(s) && s === ganzhi) {
      vetoReasons.push(`用户指定命主忌日干支「${s}」与日课相同`);
    }
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const minScore = Number.isFinite(Number(ctx.constraints?.minScore)) ? Number(ctx.constraints.minScore) : -Infinity;
  let verdict;
  if (vetoReasons.length || score < minScore) verdict = '忌';
  else if (score >= 82) verdict = '吉';
  else if (score >= 70) verdict = '吉';
  else if (score >= 58) verdict = '可用';
  else verdict = '平';

  const note = vetoReasons.length
    ? `硬否决：${vetoReasons.join('；')}。民俗文化层，不构成现实决策依据。`
    : (dj?.summary ? `${dj.summary} 候选筛选为民俗文化层辅助，非确定性。` : '内置简化评分（引擎依赖未注入时的兜底），民俗文化层，非确定性。');

  return {
    date,
    score: vetoReasons.length ? 0 : score,
    verdict,
    highlights,
    warnings,
    ganzhi: { day: ganzhi, name: ganzhi },
    jianshu: typeof jianshu === 'object' ? jianshu.name : jianshu,
    note,
    _veto: vetoReasons,
    _dj: dj
  };
}

/* ------------------------------------------------------------------ */
/* 主导出                                                              */
/* ------------------------------------------------------------------ */

/**
 * 扫描未来一段时间，返回按评分排序的候选吉日。
 * @param {object} ctx {affairId,affairName,from,to,constraints,deps,limit}
 */
export function screenDays(ctx) {
  if (!ctx || typeof ctx !== 'object') ctx = {};
  const dep = resolveDeps(ctx);
  const from = parseISO(ctx.from);
  const to = parseISO(ctx.to);
  const result = {
    affairName: ctx.affairName || affairIdToName(ctx.affairId, dep.affairs) || '未指定事项',
    range: { from: ctx.from || '', to: ctx.to || '' },
    scanned: 0,
    candidates: [],
    summary: { bestCount: 0, avoidCount: 0, avgScore: 0 },
    boundary: boundaryNote()
  };

  if (!from || !to) return result;

  // 用 UTC 日期算术逐日推进（本地时区无关的纯公历日期）
  const start = Date.UTC(from.y, from.m - 1, from.d);
  const end = Date.UTC(to.y, to.m - 1, to.d);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return result;

  // 防滥用：最长 366 天
  const total = Math.min(Math.round((end - start) / 86400000) + 1, 366);
  const excludeWeekdays = Array.isArray(ctx.constraints?.excludeWeekdays)
    ? ctx.constraints.excludeWeekdays.map(Number) : [];
  const excludeDates = Array.isArray(ctx.constraints?.excludeDates)
    ? new Set(ctx.constraints.excludeDates.map(String)) : new Set();
  const affair = { id: ctx.affairId || '', name: result.affairName };

  const evaluated = [];
  let scoreSum = 0;

  for (let i = 0; i < total; i++) {
    const cur = new Date(start + i * 86400000);
    const y = cur.getUTCFullYear(), m = cur.getUTCMonth() + 1, d = cur.getUTCDate();
    const date = iso(y, m, d);
    result.scanned++;

    // 用户约束：星期与指定日期排除
    if (excludeWeekdays.includes(cur.getUTCDay()) || excludeDates.has(date)) continue;

    const info = safe(() => dep.fromSolar(y, m, d), null) || builtinDayInfo(y, m, d);
    const r = evaluateOne(date, info, ctx, dep, affair);
    if (!r) continue;

    scoreSum += r.score;
    evaluated.push(r);
  }

  // 排序：硬否决/低分在后，高分在前；再按日期先后稳定排序
  evaluated.sort((a, b) => {
    if ((a.verdict === '忌') !== (b.verdict === '忌')) return a.verdict === '忌' ? 1 : -1;
    if (b.score !== a.score) return b.score - a.score;
    return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
  });

  const limit = Math.max(1, Math.min(366, Number(ctx.limit) || 10));
  result.candidates = evaluated.slice(0, limit).map((r) => ({
    date: r.date,
    score: r.score,
    verdict: r.verdict,
    highlights: r.highlights,
    warnings: r.warnings,
    ganzhi: r.ganzhi,
    jianshu: r.jianshu,
    note: r.note
  }));
  result.summary = {
    bestCount: evaluated.filter((r) => r.verdict === '吉').length,
    avoidCount: evaluated.filter((r) => r.verdict === '忌').length + (result.scanned - evaluated.length),
    avgScore: evaluated.length ? Math.round(scoreSum / evaluated.length) : 0
  };
  return result;
}

export const DateScreener = { screenDays, affairIdToName, boundaryNote };
export default DateScreener;
