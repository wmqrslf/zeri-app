/**
 * engine.js — 事项规则引擎
 * 解释结构化 when 条件，汇总命中规则，按权重评分，输出可溯源的依据链。
 * 不替用户做唯一裁决：多流派包各自评分、并列呈现（由 UI 层并列展示）。
 */

/**
 * when 条件语法（仅支持以下键）：
 *   {all:[...]}, {any:[...]}, {not:{...}}
 *   {shensha:"天德"}   —— 命中某吉神（按 name）
 *   {sha:"月破"}       —— 命中某凶煞/任意神煞（按 name）
 *   {jianshu:"危"}     —— 建除神
 *   {huangdao:"黄道"}  —— 黄道/黑道
 *   {xiu:"房"}         —— 二十八宿
 *   {direction:"三煞方"} —— 方位煞（占位扩展）
 *   {lunarDay: 1}      —— 农历日（扩展）
 *   {trueSolarTime:true} —— 设置开关（扩展）
 */

const SS_NAME = (h) => h.name;

export function matchCondition(cond, ctx) {
  if (!cond || typeof cond !== 'object') return false;
  if ('all' in cond) return Array.isArray(cond.all) && cond.all.every((c) => matchCondition(c, ctx));
  if ('any' in cond) return Array.isArray(cond.any) && cond.any.some((c) => matchCondition(c, ctx));
  if ('not' in cond) return !matchCondition(cond.not, ctx);

  const { hitNames, info, options } = ctx;
  if ('shensha' in cond || 'sha' in cond) {
    const name = cond.shensha ?? cond.sha;
    return hitNames.has(name) || hitNames.has(String(name).replace(/煞?日?$/, ''));
  }
  if ('jianshu' in cond) return info.jianshu.name === cond.jianshu || info.jianshu === cond.jianshu;
  if ('huangdao' in cond) {
    const hd = typeof info.huangdao === 'string' ? info.huangdao : info.huangdao.name;
    return hd === cond.huangdao || (cond.huangdao === '黄道' && info.huangdao.index % 2 === 0) || (cond.huangdao === '黑道' && info.huangdao.index % 2 === 1);
  }
  if ('xiu' in cond) {
    const x = typeof info.xiu === 'string' ? info.xiu : info.xiu.name;
    return x.replace('宿', '') === String(cond.xiu).replace('宿', '');
  }
  if ('direction' in cond) {
    return ctx.directionNames.has(cond.direction) || hitNames.has(cond.direction);
  }
  if ('lunarDay' in cond) return info.lunar.day === cond.lunarDay;
  if ('trueSolarTime' in cond) return !!options.trueSolarTime === !!cond.trueSolarTime;
  return false;
}

/** 归一化结论文字 */
function classify(verdict) {
  const v = String(verdict || '');
  if (/吉|宜/.test(v)) return 'good';
  if (/忌|凶|恶|败/.test(v)) return 'bad';
  return 'neutral';
}

/**
 * 对单个流派包、单个事项、单日做评估
 * @param pack 规则包对象（含 rules[]）
 * @param dayInfo 结构化日信息
 * @param shenshaList 神煞命中数组
 * @param options {affair, trueSolarTime, ziShiMode, longitude, latitude, ming, zuoshan}
 */
export function evaluatePack(pack, dayInfo, shenshaList = [], options = {}) {
  const hitNames = new Set(shenshaList.map(SS_NAME));
  const directionNames = new Set();
  for (const s of shenshaList.filter((x) => x.scope === '方')) {
    directionNames.add(s.value);                 // 如「辰方」「巳午未方」
    directionNames.add(s.name);                  // 如「太岁」「三煞」
    directionNames.add(s.name + '方');           // 如「太岁方」「三煞方」
  }
  const ctx = { hitNames, directionNames, info: dayInfo, options };

  // 主命/坐山适配（个人化层）：仅做提示，不改变典籍规则本身
  const personalNotes = [];
  if (options.ming) {
    const mingZhi = options.ming.slice(-1);
    const dayZhi = dayInfo.ganzhi.day.zi != null ? ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'][dayInfo.ganzhi.day.zi] : dayInfo.ganzhi.day.name.slice(-1);
    const zhiOrder = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
    const mi = zhiOrder.indexOf(mingZhi), di = zhiOrder.indexOf(dayZhi);
    if (mi >= 0 && di >= 0 && (mi - di + 12) % 12 === 6) {
      personalNotes.push({ ruleId: 'personal-ming', verdict: '凶', weight: 3, reason: `日支冲主命（${options.ming}），所作事宜避。`, sourceText: '（主命冲日，通书通例）', source: '个人化适配' });
    }
  }
  if (options.zuoshan) {
    personalNotes.push({ ruleId: 'personal-zuoshan', verdict: '中性', weight: 1, reason: `坐山「${options.zuoshan}」已记录；坐山分金涉及师承口传，本 APP 仅提示不裁决。`, sourceText: '（坐山宜忌流派有异）', source: '个人化适配' });
  }

  let rules = (pack.rules || []);
  if (options.affair) rules = rules.filter((r) => r.affair === options.affair || r.affair === '通用' || !r.affair);

  const evidence = [];
  let good = 0, bad = 0, neutral = 0;
  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    let hit = false;
    try { hit = matchCondition(r.when, ctx); } catch (e) { hit = false; }
    if (!hit) continue;
    const kind = classify(r.verdict);
    if (kind === 'good') good += (r.weight || 5);
    else if (kind === 'bad') bad += (r.weight || 5) * 1.3; // 凶煞权重略高：宁可慎选
    else neutral += (r.weight || 5);
    evidence.push({
      ruleId: r.id || `R${i + 1}`,
      verdict: r.verdict,
      weight: r.weight || 5,
      reason: r.reason || '',
      sourceText: r.sourceText || '',
      source: r.source || pack.source || pack.name || ''
    });
  }
  evidence.push(...personalNotes);
  // 重排：凶在前，吉次之，中性最后——用户先看风险
  const order = { bad: 0, good: 1, neutral: 2 };
  evidence.sort((a, b) => (order[classify(a.verdict)] - order[classify(b.verdict)]) || (b.weight - a.weight));

  let score = 50;
  score += good - bad * 1.1 + neutral * 0.15;
  score = Math.max(0, Math.min(100, Math.round(score)));

  let verdict;
  if (bad >= 10 || evidence.some((e) => classify(e.verdict) === 'bad' && (e.weight || 5) >= 8)) verdict = '忌';
  else if (score >= 78 && good > 0) verdict = '大吉';
  else if (score >= 62 && good > 0) verdict = '吉';
  else if (score >= 45) verdict = '可用';
  else verdict = '慎用';

  return { verdict, score, evidence, packId: pack.id, packName: pack.name, stats: { good: Math.round(good), bad: Math.round(bad), neutral: Math.round(neutral) } };
}

/** 多流派并列评估（不做合并裁决，保留各自结论） */
export function evaluateAllPacks(packs, dayInfo, shenshaList, options = {}) {
  return packs.map((p) => evaluatePack(p, dayInfo, shenshaList, options));
}

/* ============================================================================
 * 辩证裁决层（《协纪辩方书》义例的现代化实现）
 * 核心：不是「见吉即宜、见凶即忌」，而是分辨德神解凶、凶煞分级、大煞否决。
 * 本层不推翻规则包的机械汇总，而是在其之上给出「推理链」与「辩证结论」。
 * ==========================================================================*/

/** 德神：能解诸凶（天德/月德/天德合/月德合/岁德/岁德合/天赦） */
export const DE_SHEN = ['天德', '月德', '天德合', '月德合', '岁德', '岁德合', '天赦'];
/** 大煞：德神亦不可解，一票否决（月破/四离/四绝/十恶大败/杨公忌/重丧） */
export const DA_SHA = ['月破', '四离', '四绝', '十恶大败', '杨公忌', '重丧', '日破（冲日）'];
/** 小煞：可为德神所解 */
const XIAO_SHA = ['受死', '红沙', '阴阳错', '血刃', '小耗', '大耗', '土府', '土符', '地囊', '月煞', '岁煞', '劫煞', '灾煞', '死气', '复日', '月破'];

/**
 * 辩证裁决：德神解凶 + 凶煞分级 + 大煞否决
 * @param shenshaList 当日命中神煞
 * @param options {affairName, packResult} 可选，关联规则包机械结论
 * @returns {verdict, score, reasoning:[{step,rule,detail,verdict,source}], summary, descriptor}
 */
export function dialecticalJudge(shenshaList = [], options = {}) {
  const hit = new Map();
  for (const s of shenshaList) hit.set(s.name, s);
  const deFound = DE_SHEN.filter((n) => hit.has(n));
  const bigSha = DA_SHA.filter((n) => hit.has(n));
  const smallSha = XIAO_SHA.filter((n) => hit.has(n) && !DA_SHA.includes(n));

  // 建除民间歌诀层（可选注入）：民间极忌（满日葬/破日动土/危日登高）视为大煞级否决信号；
  // 口诀「宜」类事项为加分；考据已标注典籍口径较缓和，故置于德神解凶之后作为民俗参考层。
  const folkGujue = options.folkGujue || null;   // 当日建除对应的歌诀条目
  const folkAffair = options.affairName || '';   // 所择事项中文名
  const folkPoints = [];
  if (folkGujue && folkAffair) {
    const yis = Array.isArray(folkGujue['宜']) ? folkGujue['宜'] : [];
    const jis = Array.isArray(folkGujue['忌']) ? folkGujue['忌'] : [];
    const hitYi = yis.some((x) => String(x).includes(folkAffair) || folkAffair.includes(String(x)));
    const hitJi = jis.some((x) => String(x).includes(folkAffair) || folkAffair.includes(String(x)));
    if (folkGujue.extremeTaboo && hitJi) {
      folkPoints.push({ type: 'big', verdict: '凶', label: `${folkGujue.name}日·民间极忌`, detail: `口诀「${folkGujue.folkVerse}」以${folkAffair}为大忌（典籍口径较缓和，流派有异）。` });
    } else if (hitJi) {
      folkPoints.push({ type: 'small', verdict: '凶', label: `${folkGujue.name}日忌${folkAffair}`, detail: `建除歌诀「${folkGujue.folkVerse}」忌${folkAffair}。` });
    } else if (hitYi) {
      folkPoints.push({ type: 'good', verdict: '宜', label: `${folkGujue.name}日宜${folkAffair}`, detail: `建除歌诀「${folkGujue.folkVerse}」宜${folkAffair}。` });
    }
  }
  // 并入大煞/小煞判定
  for (const f of folkPoints) {
    if (f.type === 'big') bigSha.push(f.label);
    else if (f.type === 'small') smallSha.push(f.label);
  }

  const reasoning = [];
  let score = 62; // 基准：无大煞无小煞的和平日
  const source = '《协纪辩方书》义例（德神解凶·凶煞分级，流派有异，原文待考）';

  // 一、大煞：一票否决，德神不可解
  for (const sha of bigSha) {
    const s = hit.get(sha);
    const fp = folkPoints.find((f) => f.label === sha && f.type === 'big');
    score -= 30;
    reasoning.push({
      step: fp ? '民间极忌' : '大煞否决', rule: sha, verdict: '凶',
      detail: fp ? fp.detail : `${sha}为大煞，${deFound.length ? `虽命中德神[${deFound.join('、')}]，但此煞不可解` : '德神亦不可解'}，大事忌。`,
      source: fp ? '民间建除歌诀（原文待考，典籍口径较缓和，流派有异）' : (s && s.source ? s.source : source)
    });
  }
  // 二、德神解小煞
  let resolved = 0;
  for (const sha of smallSha) {
    const s = hit.get(sha);
    const fp = folkPoints.find((f) => f.label === sha && f.type === 'small');
    if (deFound.length) {
      resolved++;
      reasoning.push({
        step: '德神解凶', rule: sha, verdict: '化解',
        detail: fp ? `${fp.detail} 得[${deFound[0]}]临日化解。` : `${sha}本为凶煞，得[${deFound[0]}]临日化解，凶性大减。`,
        source: fp ? '民间建除歌诀（原文待考，流派有异）' : source
      });
    } else {
      score -= 10;
      reasoning.push({
        step: '小煞未解', rule: sha, verdict: '凶',
        detail: fp ? fp.detail : `${sha}为小煞，无德神化解，宜慎。`,
        source: fp ? '民间建除歌诀（原文待考，流派有异）' : (s && s.source ? s.source : source)
      });
    }
  }
  // 三、德神本身加分
  for (const de of deFound) {
    const s = hit.get(de);
    score += 8;
    reasoning.push({
      step: '德神临日', rule: de, verdict: '吉',
      detail: `${de}为吉德，${resolved ? `已化解 ${resolved} 条小煞，` : ''}百事从宜。`,
      source: s && s.source ? s.source : source
    });
  }
  // 四、建除歌诀「宜」类加分（民俗参考层）
  for (const fp of folkPoints.filter((f) => f.type === 'good')) {
    score += 5;
    reasoning.push({
      step: '建除歌诀', rule: fp.label, verdict: '宜',
      detail: fp.detail,
      source: '民间建除歌诀（原文待考，典籍口径较缓和，流派有异）'
    });
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  let verdict;
  if (bigSha.length) verdict = '忌';
  else if (score >= 82) verdict = '大吉';
  else if (score >= 68) verdict = '吉';
  else if (score >= 50) verdict = '可用';
  else verdict = '慎用';

  // 典籍六等法（《协纪辩方书》卷十·宜忌）：
  // 上：吉足胜凶从宜不从忌｜上次：吉足抵凶遇德从宜｜中：吉不抵凶遇德从宜｜
  // 中次：凶胜于吉遇德相抵｜下：凶又逢凶遇德从忌｜最下：凶叠大凶遇德仍忌
  const canonicalGrade = bigSha.length
    ? { level: '最下', label: '凶叠大凶，遇德仍诸事皆忌', source: '《协纪辩方书》卷十·宜忌六等法' }
    : score >= 82
      ? { level: '上', label: '吉足胜凶，从宜不从忌', source: '《协纪辩方书》卷十·宜忌六等法' }
      : deFound.length && smallSha.length
        ? { level: '中', label: '吉不抵凶，遇德则吉胜，从宜不从忌', source: '《协纪辩方书》卷十·宜忌六等法' }
        : score >= 50
          ? { level: '上次', label: '吉足抵凶，从宜不从忌', source: '《协纪辩方书》卷十·宜忌六等法' }
          : { level: '中次', label: '凶胜于吉，宜审慎斟酌', source: '《协纪辩方书》卷十·宜忌六等法' };

  const summary = bigSha.length
    ? `命中大煞[${bigSha.join('、')}]，德神不能解，传统义例判为「忌」。`
    : deFound.length && smallSha.length
      ? `命中${smallSha.length}条小煞，得德神[${deFound.join('、')}]化解，辩证结论为「${verdict}」。`
      : deFound.length
        ? `德神[${deFound.join('、')}]临日，无大煞，结论「${verdict}」。`
        : smallSha.length
          ? `有${smallSha.length}条小煞且无德神化解，结论「${verdict}」。`
          : `无显著德神与凶煞，结论「${verdict}」。`;

  return {
    verdict, score, reasoning, summary, canonicalGrade,
    descriptor: { deFound, bigSha, smallSha, resolved },
    method: '德神解凶·凶煞分级·大煞否决（参照《协纪辩方书》卷十宜忌六等法，民俗义例，非权威裁决）'
  };
}

/** 在规则包评估中启用辩证裁决：合并机械结论与辩证结论 */
export function evaluatePackDialectical(pack, dayInfo, shenshaList = [], options = {}) {
  const base = evaluatePack(pack, dayInfo, shenshaList, options);
  const dj = dialecticalJudge(shenshaList, {
    packResult: base,
    affairName: options.affairName || options.affair || '',
    folkGujue: options.folkGujue || null
  });
  // 大煞否决时覆盖机械结论；否则辩证分数作为参考并列呈现
  const verdict = dj.descriptor.bigSha.length ? '忌' : base.verdict;
  return {
    ...base,
    verdict,
    dialectical: dj,
    combinedNote: dj.descriptor.bigSha.length
      ? `辩证裁决覆盖机械结论：${dj.summary}`
      : `机械结论「${base.verdict}」与辩证结论「${dj.verdict}」并列，供参考。`
  };
}
