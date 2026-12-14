/**
 * multi-affair.js — 多事项同日合择引擎（文化层）
 *
 * 一件事常连办几场（如嫁娶 + 安床 + 纳采）。本模块在一段日期内逐日对每个事项
 * 独立评分（宜忌 + 神煞 + 建除 + 通用禁忌 + 硬凶日），取「交集」口径合择：
 *   - 偏向最低分的加权平均，保证每件事「都还行」，而不是被某一项高分拉高；
 *   - 标出「同一天有事项宜、有事项忌」的冲突点（依据各事项证据的宜忌交集）；
 *   - 硬凶日（月破 / 厌建 / 四离四绝 / 十恶大败 / 杨公忌 / 重丧）全事项一票否决。
 *
 * 设计边界：
 *   1. 只新增本文件，不改任何现有文件；只读引用 calendar/yiji/shensha/general-taboo。
 *   2. 不依赖同期新建的 date-screener.js，自带单事项单日评分（try/catch + ctx.deps + 兜底）。
 *   3. 数据表由调用方注入（ctx.deps.tables / ctx.tables，形状同 tests/recommend-test.mjs）；
 *      未注入时用内置精简表兜底，保证纯 ESM 环境（node --check / import）即可运行。
 *   4. 民俗文化层，起例各书有异，不构成现实决策依据。
 */

import { dayInfo as calDayInfo, iso as toISO } from './calendar.js';
import { allEvidence as yijiAllEvidence } from './yiji.js';
import { calculateShensha as calcShensha } from './shensha.js';
import * as generalTaboo from './general-taboo.js';

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';

/** 硬凶（大煞）名称：命中即全事项否决，德神不可解 */
const HARD_SHA = ['月破', '日破', '四离', '四绝', '十恶大败', '杨公忌', '重丧', '厌建'];
/** 吉神（德神）：可解一般小煞 */
const DE_SHEN = ['天德', '月德', '天德合', '月德合', '岁德', '岁德合', '天赦'];
/** 轻凶：有德神时可化解，无德神时减分但不否决 */
const SOFT_SHA = ['受死', '红沙', '阴阳错', '血刃', '小耗', '大耗', '土府', '土符', '地囊', '月煞', '岁煞', '劫煞', '灾煞', '死气', '复日', '元辰'];

/** 建除吉凶底色（据《协纪》卷四点校本：除危定执成开为吉，建破平收满闭为凶） */
const JIANSHU_BASE = {
  建: 43, 除: 52, 满: 52, 平: 50, 定: 56, 执: 46,
  破: 20, 危: 44, 成: 60, 收: 44, 开: 60, 闭: 32
};

/**
 * 内置兜底宜忌表（精简版，仅覆盖 common 事项的通行口径；正式评估请注入 data/*.json）。
 * 内置表按「宜/忌事项名」匹配，与 yiji.allEvidence 的证据形状一致。
 */
const FALLBACK_YIJI = {
  jianshu: Object.keys(JIANSHU_BASE).map((name) => ({
    name,
    general: {
      宜: ['祭祀', '祈福', '求嗣', '入学', '赴任', '见贵'],
      忌: ['嫁娶', '纳采', '安葬', '动土', '修造', '开市', '出行', '移徙', '入宅']
    }
  })),
  xiu: ['角', '亢', '氐', '房', '心', '尾', '箕', '斗', '牛', '女', '虚', '危', '室', '壁',
    '奎', '娄', '胃', '昴', '毕', '觜', '参', '井', '鬼', '柳', '星', '张', '翼', '轸'].map((name) => ({
      name,
      general: { 宜: ['祭祀', '祈福'], 忌: ['安葬', '动土', '嫁娶'] }
    })),
  huangdao: ['青龙', '明堂', '天刑', '朱雀', '金匮', '天德', '白虎', '玉堂', '天牢', '玄武', '司命', '勾陈'].map((name, i) => ({
    name,
    type: i % 2 === 0 ? '黄道' : '黑道',
    general: i % 2 === 0
      ? { 宜: ['嫁娶', '纳采', '祭祀', '祈福', '求嗣', '开市', '安床', '出行', '入宅'], 忌: ['词讼'] }
      : { 宜: ['祭祀', '祈福'], 忌: ['嫁娶', '纳采', '开市', '安床', '动土', '安葬', '出行'] }
  }))
};

/** 二十种厌建硬凶日干支（与 data/yanjian-tables.json 同口径，内置兜底以免除文件依赖） */
const YANJIAN_GANZHI = new Set([
  '甲申', '乙未', '庚寅', '辛丑', '丙申', '丁未', '壬寅', '癸丑',
  '戊申', '庚申', '壬申', '己未', '辛未', '癸未', '甲寅', '丙寅', '戊寅', '乙丑', '丁丑', '己丑',
  '戊辰', '己亥', '戊戌', '己巳', '丙午', '戊午', '壬子', '戊子',
  '癸亥', '丁巳', '己卯', '己酉', '庚辰', '甲戌', '辛酉', '乙卯',
  '甲辰', '乙巳', '辛亥', '壬寅', '癸卯', '庚戌',
  '甲子', '乙丑', '丙寅', '丁卯', '壬辰', '癸巳', '甲午', '乙未', '丙申', '丁酉'
]);

const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));
const verdictOf = (score, hard = false) => hard ? '忌' : score >= 82 ? '吉' : score >= 70 ? '吉' : score >= 55 ? '可用' : score >= 42 ? '平' : '忌';

function normAffair(a, i) {
  const o = a && typeof a === 'object' ? a : { name: String(a || '') };
  const name = String(o.name || o.id || `事项${i + 1}`).trim();
  return { id: String(o.id || name), name };
}

function parseDay(s) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s || '').trim());
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return { y, m: mo, d };
}

/** 由公历日期生成日期序列（含首尾，上限 defensive 800 天） */
function dateRange(from, to) {
  const a = parseDay(from), b = parseDay(to);
  if (!a || !b) return [];
  const start = Date.UTC(a.y, a.m - 1, a.d), end = Date.UTC(b.y, b.m - 1, b.d);
  if (end < start) return [];
  const out = [];
  for (let t = start, n = 0; t <= end && n < 800; t += 86400000, n++) {
    const dt = new Date(t);
    out.push(toISO(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate()));
  }
  return out;
}

/** 从 deps 中解析引擎函数，逐层兜底 */
function resolveDeps(ctx) {
  const d = (ctx && ctx.deps) || {};
  const zr = d.zr || d.calendar || null;
  const fromSolar = (y, m, day) => {
    try {
      if (zr && typeof zr.fromSolar === 'function') return zr.fromSolar(y, m, day);
    } catch (e) { /* fall through */ }
    // calendar.dayInfo 返回结构化结果（ganzhi/jianshu/...），yiji/shensha 均可直接消费
    return calDayInfo(y, m, day);
  };
  const shenshaOf = (info) => {
    try {
      if (zr && typeof zr.shensha === 'function') return zr.shensha(info);
    } catch (e) { /* fall through */ }
    try { return calcShensha(info); } catch (e) { return []; }
  };
  const yiji = d.yiji || null;
  const taboo = d.generalTaboo || generalTaboo;
  const tables = (d.tables && Object.keys(d.tables).length ? d.tables : null)
    || (ctx && ctx.tables) || d.yijiTables || null;
  return { fromSolar, shenshaOf, yiji, taboo, tables, ruleEngine: d.ruleEngine || null, packs: d.packs || [] };
}

/** 取宜忌证据（优先注入的 yiji.allEvidence，失败回落内置精简表） */
function evidenceFor(deps, info, affair) {
  let ev = [];
  try {
    if (deps.yiji && typeof deps.yiji.allEvidence === 'function' && deps.tables && deps.tables.jianshu) {
      ev = deps.yiji.allEvidence(deps.tables, info, affair);
    }
  } catch (e) { ev = []; }
  if (!ev || !ev.length) {
    try { ev = yijiAllEvidence(FALLBACK_YIJI, info, affair); } catch (e) { ev = []; }
  }
  return Array.isArray(ev) ? ev : [];
}

/** 硬凶日检查：月破/厌建/日破 + 大煞类神煞 */
function hardCheck(info, ss, deps) {
  const names = new Set(ss.map((s) => String(s.name || '')));
  const hits = [];
  for (const n of HARD_SHA) if (names.has(n)) hits.push(n);
  // 厌建：独立引擎（若注入）优先，否则用内置干支表兜底
  const gz = info && info.ganzhi && info.ganzhi.day && info.ganzhi.day.name;
  if (deps.yanjian && typeof deps.yanjian.isVeto === 'function' && deps.yanjianData) {
    try { if (deps.yanjian.isVeto(gz, deps.yanjianData)) hits.push('厌建'); } catch (e) { /* ignore */ }
  } else if (gz && YANJIAN_GANZHI.has(gz)) {
    hits.push('厌建');
  }
  // 月破兜底：日支冲月建（注入的神煞表若已判则跳过）
  if (!hits.includes('月破') && info && info.ganzhi && info.ganzhi.day && info.ganzhi.month) {
    const dz = info.ganzhi.day.zi, mz = info.ganzhi.month.zi;
    if (Number.isInteger(dz) && Number.isInteger(mz) && dz === (mz + 6) % 12) hits.push('月破');
  }
  return [...new Set(hits)];
}

/**
 * 单事项单日评分（本模块自实现，不依赖 date-screener.js）。
 * 返回 {score, verdict, positives, negatives, evidence, hardHits}
 */
function scoreAffairDay(deps, info, ss, affair, hardHits) {
  const positives = [], negatives = [];
  const ev = evidenceFor(deps, info, affair);
  let good = 0, bad = 0;
  for (const e of ev) {
    const v = String(e.verdict || '');
    const weight = Number(e.weight) || 1;
    const label = String(e.rule || '宜忌');
    const note = String(e.reason || e.gloss || '');
    if (/宜|吉/.test(v)) { good += weight; positives.push(`${label}${note ? '：' + note : ''}`); }
    else if (/忌|凶/.test(v)) { bad += weight * 1.2; negatives.push(`${label}${note ? '：' + note : ''}`); }
  }

  // 建除底色：即使无典籍表也能分出吉凶
  const jsName = info && info.jianshu && (info.jianshu.name || info.jianshu);
  const jsScore = JIANSHU_BASE[jsName] != null ? JIANSHU_BASE[jsName] : 50;
  let score = 58 + (jsScore - 50) * 0.6 + good * 3.2 - bad * 3.6;

  // 神煞：德神加分、轻凶减分（有德神化解则轻凶不扣）、硬凶由 hardHits 统一处理
  const names = ss.map((s) => String(s.name || ''));
  const deFound = DE_SHEN.filter((n) => names.includes(n));
  const softFound = SOFT_SHA.filter((n) => names.includes(n));
  score += deFound.length * 6;
  score -= softFound.filter((n) => !deFound.length).length * 7;

  // 神煞吉类（非德神）按吉神加 2 分；凶类（非硬/非轻凶）按 -2 分
  for (const s of ss) {
    if (s.scope === '方') continue; // 方位煞仅作提示，不直接影响日吉凶
    const n = String(s.name || '');
    if (s.auspicious === '吉' && !DE_SHEN.includes(n)) { score += 2; positives.push(`${n}临日（${s.desc || '吉神'}）`); }
    else if (s.auspicious === '凶' && !hardHits.includes(n) && !SOFT_SHA.includes(n)) {
      score -= 2; negatives.push(`${n}临日（${s.desc || '凶煞'}）`);
    }
  }
  for (const n of deFound) positives.push(`${n}临日，吉神可解诸凶`);
  for (const n of softFound) negatives.push(deFound.length ? `${n}临日，得德神化解` : `${n}临日，无德神化解`);

  // 通用禁忌（反支/上朔/长短星/九丑/气往亡等）：命中即减分，属民俗参考层
  try {
    const t = deps.taboo.evaluate(info.solar.y, info.solar.m, info.solar.d);
    for (const h of (t.hits || [])) { score -= 4; negatives.push(`通用禁忌·${h}`); }
  } catch (e) { /* 无通用禁忌数据时跳过 */ }

  // 大煞否决信号（即便神煞表未给 name，也把原词记入 negatives，供冲突说明引用）
  for (const h of hardHits) negatives.push(`硬凶·${h}（一票否决，德神不解）`);

  score = clamp(score);
  // 硬凶日作一票否决：单事项得分也须封顶，避免显示「大吉」误导（仍保留 positives/negatives 供溯源）。
  if (hardHits.length) score = Math.min(score, 39);
  return {
    score,
    verdict: verdictOf(score, hardHits.length > 0),
    positives: [...new Set(positives)],
    negatives: [...new Set(negatives)],
    evidence: ev,
    hardHits: [...hardHits]
  };
}

/**
 * 冲突推断：
 *   1. 某事项忌、另一事项宜（同一条宜忌或同一硬凶词出现在两方的证据中）→ 真冲突；
 *   2. 某事项硬凶否决、另一事项未否决 → 强冲突（该日无法同办）；
 *   3. 分差过大（≥25 分）→ 轻微不合（并列呈现，供参考）。
 */
function detectConflicts(affairs, perAffair) {
  const out = [];
  // 全事项同逢硬凶：属共同否决，不是「彼此宜忌冲突」，不在此处误报。
  const allHard = affairs.length > 0 && perAffair.every((p) => (p.hardHits || []).length > 0);
  if (allHard) return [];
  for (let i = 0; i < affairs.length; i++) {
    for (let j = i + 1; j < affairs.length; j++) {
      const A = perAffair[i], B = perAffair[j];
      const na = A.negatives || [], nb = B.negatives || [], pa = A.positives || [], pb = B.positives || [];

      // A 忌而 B 宜（含同一硬凶/凶煞词在 B 的宜侧），反向同理
      for (const neg of na) {
        const head = neg.split('：')[0];
        if (pb.some((p) => p === neg || p.includes(head) || head.includes(p.split('：')[0]))) {
          out.push({ affairs: [affairs[i].name, affairs[j].name], reason: `${affairs[i].name}忌「${neg}」而${affairs[j].name}宜之` });
          break;
        }
      }
      for (const neg of nb) {
        const head = neg.split('：')[0];
        if (pa.some((p) => p === neg || p.includes(head) || head.includes(p.split('：')[0]))) {
          out.push({ affairs: [affairs[i].name, affairs[j].name], reason: `${affairs[j].name}忌「${neg}」而${affairs[i].name}宜之` });
          break;
        }
      }

      const ha = Array.isArray(A.hardHits) ? A.hardHits : [];
      const hb = Array.isArray(B.hardHits) ? B.hardHits : [];
      if (ha.length || hb.length) {
        const shared = ha.filter((h) => hb.includes(h));
        if (shared.length) out.push({ affairs: [affairs[i].name, affairs[j].name], reason: `两事同逢硬凶「${shared.join('、')}」，全事项否决（共同忌日）` });
        else if (ha.length) out.push({ affairs: [affairs[i].name, affairs[j].name], reason: `${affairs[i].name}逢硬凶「${ha.join('、')}」被否决，${affairs[j].name}未逢此煞` });
        else out.push({ affairs: [affairs[i].name, affairs[j].name], reason: `${affairs[j].name}逢硬凶「${hb.join('、')}」被否决，${affairs[i].name}未逢此煞` });
      }

      const diff = Math.abs(A.score - B.score);
      if (diff >= 25) out.push({ affairs: [affairs[i].name, affairs[j].name], reason: `两事得分相差 ${diff} 分（${affairs[i].name} ${A.score} / ${affairs[j].name} ${B.score}），吉凶不齐，宜斟酌` });
    }
  }
  // 去重（affairs 顺序无关 + reason 文本）
  const seen = new Set(), uniq = [];
  for (const c of out) {
    const key = [...c.affairs].sort().join('|') + '::' + c.reason;
    if (!seen.has(key)) { seen.add(key); uniq.push(c); }
  }
  return uniq;
}

/** 白话说明冲突成因（文化层） */
export function explainConflict(conflicts = [], perAffair = []) {
  const list = Array.isArray(conflicts) ? conflicts : [];
  if (!list.length) {
    return '本日各事项宜忌方向一致，未见明显冲突。仍须结合师承与当事人命理斟酌；民俗文化层，不构成现实决策依据。' + boundaryNote();
  }
  const lines = list.map((c, i) => {
    const who = (c.affairs || []).join(' 与 ') || '所列事项';
    let cause = String(c.reason || '');
    if (c.affairs && c.affairs.length === 2 && perAffair.length === 2) {
      const idx = perAffair.findIndex((p) => p.name === c.affairs[0]);
      const other = idx >= 0 ? perAffair[idx] : null;
      if (other) {
        const hit = (other.negatives || []).find((n) => cause.includes(n)) || (other.positives || []).find((p) => cause.includes(p));
        if (hit && !cause.includes('：')) cause += `（依据：${hit}）`;
      }
    }
    return `${i + 1}. ${who}：${cause}。`;
  });
  return `冲突白话解读：\n${lines.join('\n')}\n传统以「吉足胜凶则从事、凶叠大凶虽德亦忌」权衡（参《协纪辨方书》卷十宜忌六等法）；本模块只并列呈现冲突，不替师承裁决。` + boundaryNote();
}

/** 流派与口径边界声明 */
export function boundaryNote() {
  return '多事项同日合择为民俗文化层算法辅助：宜忌取《协纪辨方书》建除/宿曜/黄黑道逐项表与各通书通行口径，硬凶日（月破、厌建、四离四绝等）按「虽遇天德月德亦不可用」作一票否决；各书记载与流派起例互有出入，原文待考。合择打分非确定性预测，不替师承裁决，不构成现实决策依据。';
}

/**
 * 多事项同日合择主入口。
 * @param ctx {affairs:[{id,name}], from, to, deps, limit, minScore}
 */
export function coSelect(ctx = {}) {
  const rawAffairs = Array.isArray(ctx.affairs) ? ctx.affairs : [];
  const affairs = rawAffairs.map(normAffair);
  const deps = resolveDeps(ctx);
  const limit = Math.max(1, Number(ctx.limit) || 10);
  const minScore = Number(ctx.minScore) || 55;
  const dates = dateRange(ctx.from, ctx.to);
  const candidates = [];
  let scanned = 0, allGoodCount = 0, conflictCount = 0;

  for (const ds of dates) {
    const p = parseDay(ds);
    if (!p) continue;
    scanned++;
    let info, ss;
    try { info = deps.fromSolar(p.y, p.m, p.d); } catch (e) { continue; }
    if (!info || !info.ganzhi || !info.ganzhi.day) continue;
    try { ss = deps.shenshaOf(info); } catch (e) { ss = []; }
    ss = Array.isArray(ss) ? ss : [];

    const hardHits = hardCheck(info, ss, deps);
    const perAffair = affairs.map((af) => scoreAffairDay(deps, info, ss, af, hardHits));
    const scores = perAffair.map((r) => r.score);
    const min = scores.length ? Math.min(...scores) : 0;
    const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
    // 偏向最低分：最低分权重 0.65，均分权重 0.35；硬凶直接 0
    const combinedScore = hardHits.length ? 0 : clamp(min * 0.65 + avg * 0.35);
    const conflicts = detectConflicts(affairs, perAffair);
    const clean = !conflicts.length && combinedScore >= minScore;
    if (!hardHits.length && clean) allGoodCount++;
    if (conflicts.length) conflictCount++;

    candidates.push({
      date: ds,
      combinedScore,
      minScore: min,
      verdict: verdictOf(combinedScore, hardHits.length > 0),
      perAffair: affairs.map((af, i) => ({
        name: af.name,
        score: perAffair[i].score,
        verdict: perAffair[i].verdict,
        positives: perAffair[i].positives,
        negatives: perAffair[i].negatives
      })),
      conflicts,
      note: hardHits.length
        ? `硬凶日（${hardHits.join('、')}），全事项否决，虽遇吉神亦不可用。`
        : conflicts.length
          ? `有 ${conflicts.length} 处宜忌冲突，须逐件斟酌；${min < minScore ? '且最低分未达所选阈值。' : '最低分已达阈值。'}`
          : min < minScore
            ? `各事项无冲突，但最低分 ${min} 未达阈值 ${minScore}。`
            : `各事项宜忌方向一致且最低分 ${min} 达阈值 ${minScore}，可作为同日合择候选。`,
      _hard: hardHits.length > 0
    });
  }

  // 候选排序：无冲突且分数高者优先；硬凶日沉底
  candidates.sort((a, b) => {
    const ha = a._hard ? 1 : 0, hb = b._hard ? 1 : 0;
    if (ha !== hb) return ha - hb;
    const ca = a.conflicts.length ? 1 : 0, cb = b.conflicts.length ? 1 : 0;
    if (ca !== cb) return ca - cb;
    return b.combinedScore - a.combinedScore || b.minScore - a.minScore || a.date.localeCompare(b.date);
  });
  const cleaned = candidates.map(({ _hard, ...c }) => c);
  const eligible = cleaned.filter((c) => c.minScore >= minScore && !c.conflicts.length && c.combinedScore >= minScore);
  const bestPick = eligible.length ? eligible[0].date : null;

  return {
    affairs,
    range: { from: ctx.from || null, to: ctx.to || null },
    candidates: cleaned.slice(0, limit),
    bestPick,
    summary: {
      scanned,
      allGoodCount,
      conflictCount,
      note: `共扫描 ${scanned} 日；${allGoodCount} 日各事项无冲突且达阈值；${conflictCount} 日存在宜忌冲突。合择为文化层算法辅助，不替师承裁决。`
    },
    boundary: boundaryNote()
  };
}

export const MultiAffair = { coSelect, explainConflict, boundaryNote };
export default MultiAffair;
