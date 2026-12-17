/**
 * naming.js — 起名/改名引擎（纯函数，无 DOM 依赖）
 *
 * 依据与边界：五格剖象为近代日本传入的民俗方法，非中国古代典籍，各流派有异、原文待考；
 * 五行补益复用子平喜用（zaoming.takeYongshen）。姓名对人生的影响无科学实证，
 * 本引擎只提供民俗文化层参考，不替用户裁决、不作确定性预测。
 * 详细依据链见 docs/协纪原文/起名-依据说明.md。
 *
 * 复用约定（只读）：
 *   - src/hunyin.js 的 WUXING / SHENG / KE / BEISHENG / BEIKE（五行与生克）
 *   - src/zaoming.js 的 takeYongshen（喜用神），通过 ctx.deps.zaoming 注入；
 *     不注入时退到 ctx.chart.yongshen / ctx.birth 下 paipan 的 yongshen 粗推（若 deps.hunyin 提供）。
 *   - data/naming-tables.json 由调用方 fetch 后经 loadTables 注入，或逐函数显式 tables 传入。
 */

import { WUXING, SHENG, KE, BEISHENG, BEIKE } from './hunyin.js';

const BOUNDARY = '起名/五格剖象为民俗文化层参考，各流派有异、非确定性，不构成现实决策依据；姓名对人生的影响无科学实证';
const SRC_WUGE = '五格剖象·通说（近代日本传入的民俗方法，非中国古代典籍，原文待考，流派有异）';
const SRC_SANCAI = '三才配置·五格剖象通说简化（民俗参考，原文待考）';
const SRC_WUXING = '五行补益·子平喜用（zaoming.takeYongshen）+ 字五行字义/偏旁简化推断（民俗参考，流派有异）';
const SRC_YINYI = '音义·普通话声调搭配与常用吉祥字义（文化层审美简化，非确定性规则）';

/** 模块默认持有的数据表（由 loadTables 注入） */
let DEFAULT_TABLES = null;

/** 注入/替换数据表；返回所注入的表 */
export function loadTables(tables) {
  if (!tables || typeof tables !== 'object') throw new TypeError('loadTables: 需传入数据表对象');
  DEFAULT_TABLES = tables;
  return DEFAULT_TABLES;
}

/**
 * 合并康熙字典笔画表（《康熙字典》，汉语国学取名专用站点校）进笔画表。
 * 康熙笔画优先于原简化表；五行/吉凶另存 kangxiInfo 供取名参考。
 * @param kx { table:{ 字:{strokes,element,jixiong} } }
 */
export function mergeKangxiStrokes(kx) {
  if (!kx || typeof kx !== 'object' || !kx.table) return { merged: 0 };
  const t = DEFAULT_TABLES;
  if (!t) throw new Error('尚未注入起名数据表，请先调用 loadTables');
  if (!t.strokeTable) t.strokeTable = {};
  if (!t.kangxiInfo) t.kangxiInfo = {};
  let merged = 0;
  for (const [ch, info] of Object.entries(kx.table)) {
    if (!info || !Number.isInteger(info.strokes) || info.strokes <= 0) continue;
    t.strokeTable[ch] = info.strokes; // 康熙笔画优先
    t.kangxiInfo[ch] = { element: info.element || null, jixiong: info.jixiong || null };
    merged++;
  }
  return { merged, source: kx._meta && kx._meta.source };
}

/** 取得本次调用使用的数据表：显式 tables > 已注入表 > 抛错提示 */
function useTables(tables) {
  const t = tables || DEFAULT_TABLES;
  if (!t || typeof t !== 'object') {
    throw new Error('尚未注入数据表，请先调用 loadTables(tables) 或向函数显式传入 tables');
  }
  return t;
}

const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));
const tailDigit = (n) => ((n % 10) + 10) % 10;
/** 数尾配五行：1/2木 3/4火 5/6土 7/8金 9/0水（五格剖象通说） */
const NUM_ELEMENT = { 1: '木', 2: '木', 3: '火', 4: '火', 5: '土', 6: '土', 7: '金', 8: '金', 9: '水', 0: '水' };

/** 统一边界语（导出） */
export function boundaryNote() {
  return BOUNDARY;
}

/** 取笔画：表内直取；未收字返回 null（不臆造数字，由调用方标记五格无法精确计算） */
function strokesOf(char, table, notes) {
  const s = table && table[char];
  if (Number.isInteger(s) && s > 0) return s;
  notes.push(`「${char}」未收于笔画表，笔画未知，五格无法精确计算（不按估算数字充数）`);
  return null;
}

/**
 * 五格计算（单/双姓、单/双名通式）
 * 天格 = 姓氏笔画和 + 1（单姓；复姓直接取姓氏笔画和）
 * 人格 = 姓末字 + 名首字；地格 = 名字笔画和；
 * 外格 = 总格 − 人格 + 1；总格 = 全部笔画和。
 */
function computeWuge(surname, givenName, strokeTable, fullTable, notes) {
  const sChars = Array.from(surname || '');
  const gChars = Array.from(givenName || '');
  if (!sChars.length || !gChars.length) return null;

  const sStrokes = sChars.map((c) => strokesOf(c, strokeTable, notes));
  const gStrokes = gChars.map((c) => strokesOf(c, strokeTable, notes));
  // 精度原则：任一字笔画未知则五格不成立，返回 null（调用方按"五格从略"处理），不用估算数字凑数
  if ([...sStrokes, ...gStrokes].some((x) => x == null)) {
    notes.push('姓或名含未收录笔画的字，五格剖象从略；综合分中五格按中性参考，不作为精确结论');
    return null;
  }
  const surnameSum = sStrokes.reduce((a, b) => a + b, 0);
  const givenSum = gStrokes.reduce((a, b) => a + b, 0);
  const total = surnameSum + givenSum;
  const tian = sChars.length === 1 ? surnameSum + 1 : surnameSum;
  const ren = sStrokes[sStrokes.length - 1] + gStrokes[0];
  const di = givenSum;
  const wai = total - ren + 1;
  const zong = total;
  const clamp81 = (n) => ((n - 1) % 81) + 1; // 超过 81 按通说回环（流派有异）

  const build = (label, n) => {
    const num = clamp81(n);
    const entry = (fullTable.wugeNumerology && fullTable.wugeNumerology[String(num)]) || {
      verdict: '平', note: '该数理未收录于简化表，按平论（原文待考）'
    };
    return {
      label,
      number: n,
      value: num,
      verdict: entry.verdict,
      note: entry.note,
      element: NUM_ELEMENT[tailDigit(num)],
      source: SRC_WUGE
    };
  };

  return {
    tian: build('天格', tian),
    ren: build('人格', ren),
    di: build('地格', di),
    wai: build('外格', wai),
    zong: build('总格', zong),
    strokes: {
      surnameChars: sChars.map((c, i) => ({ char: c, strokes: sStrokes[i] })),
      givenChars: gChars.map((c, i) => ({ char: c, strokes: gStrokes[i] })),
      note: '笔画取简化表（表内字为准确值）；未收字不估算，五格从略。繁体/简体笔画流派有异'
    }
  };
}

/** 五行生克关系（我方视角）：a→b */
function relation(a, b) {
  if (!a || !b) return '未定';
  if (a === b) return '比和';
  if (SHENG[a] === b) return '相生';
  if (BEISHENG[a] === b) return '逆生'; // 生我者（b 生 a）→ 对被生方而言逆生
  if (KE[a] === b) return '相克';
  if (BEIKE[a] === b) return '被克';
  return '无直接作用';
}

/** 三才配置简化判断 */
function judgeSancai(wuge, table) {
  const t = wuge.tian.element, r = wuge.ren.element, d = wuge.di.element;
  const rel1 = relation(t, r);
  const rel2 = relation(r, d);
  const good = ['相生', '比和'].includes(rel1) && ['相生', '比和'].includes(rel2);
  const bad = ['相克', '被克'].includes(rel1) || ['相克', '被克'].includes(rel2);
  const config = `天格(${t})／人格(${r})／地格(${d})：${rel1}、${rel2}`;
  const verdict = good ? '吉' : bad ? '需调和' : '平';
  const note = good
    ? '天人地三格五行顺生或比和，传统视为三才顺遂（五格剖象通说，民俗参考）'
    : bad
      ? '天人地三格间有相克，传统视为三才欠和、需调和（五格剖象通说，民俗参考）'
      : '三才关系半生半克或逆生，传统视为平稳中带波折（民俗参考）';
  return { config, verdict, note, relations: { tianToRen: rel1, renToDi: rel2 }, source: SRC_SANCAI };
}

/** 字五行：优先康熙字典五行（有据），再查 elementChars 表，最后按偏旁简化推断 */
function inferElement(char, table) {
  const kx = table.kangxiInfo && table.kangxiInfo[char];
  if (kx && kx.element && ['金','木','水','火','土'].includes(kx.element)) return kx.element;
  const groups = table.elementChars || {};
  for (const [el, list] of Object.entries(groups)) {
    if (Array.isArray(list) && list.some((x) => (typeof x === 'string' ? x : x.char) === char)) return el;
  }
  const radicals = (table.elementInference && table.elementInference.radicals) || {};
  for (const [el, rs] of Object.entries(radicals)) {
    if (Array.isArray(rs) && rs.some((r) => char.includes(r))) return el;
  }
  return ''; // 未知，留空
}

/** 取字调（1-4）：优先字表；未知按常见吉祥字声调查，再退回 0 */
function toneOf(char, table) {
  const groups = table.elementChars || {};
  for (const list of Object.values(groups)) {
    if (Array.isArray(list)) {
      const hit = list.find((x) => (typeof x === 'string' ? x : x.char) === char);
      if (hit && typeof hit !== 'string' && Number.isInteger(hit.tone)) return hit.tone;
    }
  }
  return 0;
}

/** 取字义：优先字表；未知给中性说明 */
function meaningOf(char, table) {
  const groups = table.elementChars || {};
  for (const list of Object.values(groups)) {
    if (Array.isArray(list)) {
      const hit = list.find((x) => (typeof x === 'string' ? x : x.char) === char);
      if (hit && typeof hit !== 'string' && hit.meaning) return hit.meaning;
    }
  }
  return '常用字，寓意由使用者自定';
}

/** 音韵简化判断：取全名各字调，看相邻搭配 */
function judgeYinyi(name, table) {
  const chars = Array.from(name || '');
  const tones = chars.map((c) => toneOf(c, table));
  const known = tones.filter((t) => t > 0);
  let toneVerdict = '平';
  let toneNote = '声调未全收录，音韵从略（普通话四声简化审美，非确定性规则）';
  if (known.length === tones.length && tones.length >= 2) {
    const allSame = tones.every((t) => t === tones[0]);
    const pattern = tones.join('-');
    const rules = table.toneRules || {};
    if (allSame || (rules.badPatterns || []).includes(pattern)) {
      toneVerdict = '需调和';
      toneNote = `全名声调 ${pattern}，三字同调或连续同调欠流畅（文化层审美简化，非确定性）`;
    } else if ((rules.goodPatterns || []).includes(pattern)) {
      toneVerdict = '吉';
      toneNote = `全名声调 ${pattern}，平仄相间，读来较顺口（文化层审美简化，非确定性）`;
    } else {
      toneVerdict = '平';
      toneNote = `全名声调 ${pattern}，搭配尚属平稳（文化层审美简化，非确定性）`;
    }
  } else if (known.length > 0) {
    toneVerdict = '平';
    toneNote = `部分字声调未收录（${tones.join('-')}，0 表示未知），音韵只作粗略参考`;
  }

  const charsInfo = chars.map((c) => ({ char: c, tone: toneOf(c, table) || null, meaning: meaningOf(c, table) }));
  return {
    tone: { pattern: tones.map((t) => t || null), verdict: toneVerdict, note: toneNote },
    meaning: { chars: charsInfo, note: '字义取常用吉祥字的普通汉语词义，不托名古籍训诂（文化层参考）' },
    note: `${toneNote}；字义供参考，不含确定性判断。`,
    source: SRC_YINYI
  };
}

/** 喜用提取：deps.zaoming.takeYongshen(chart) 优先 → ctx.chart.yongshen → paipan 粗推 → 空 */
function yongshenOf(ctx) {
  const deps = ctx.deps || {};
  const chart = ctx.chart || null;
  if (chart && deps.zaoming && typeof deps.zaoming.takeYongshen === 'function') {
    try {
      const ys = deps.zaoming.takeYongshen(chart);
      if (ys && Array.isArray(ys.yongshen) && ys.yongshen.length) {
        return { yongshen: ys.yongshen.slice(), note: ys.note || '取自 zaoming.takeYongshen' };
      }
    } catch (e) { /* 命局不足时退回 */ }
  }
  if (chart && Array.isArray(chart.yongshen) && chart.yongshen.length) {
    return { yongshen: chart.yongshen.slice(), note: '取自 ctx.chart.yongshen（已排盘）' };
  }
  const b = ctx.birth;
  if (b && Number.isInteger(b.year) && Number.isInteger(b.month) && Number.isInteger(b.day)
      && deps.hunyin && typeof deps.hunyin.paipan === 'function') {
    try {
      const p = deps.hunyin.paipan({
        year: b.year, month: b.month, day: b.day, hour: b.hour == null ? 12 : b.hour,
        gender: ctx.gender, name: ctx.name
      });
      if (p && Array.isArray(p.yongshen) && p.yongshen.length) {
        return { yongshen: p.yongshen.slice(), chart: p, note: '由出生信息经 hunyin.paipan 月令旺衰粗推喜用（未计通根透干合化，民俗参考）' };
      }
    } catch (e) { /* 排盘失败时留空 */ }
  }
  return { yongshen: [], note: '未提供出生信息或命盘，喜用从略；名字五行补益只作弱参考' };
}

/** 名字用字五行 → 与喜用匹配度（传入的应是名字部分，不含姓氏） */
function judgeWuxing(givenName, yongshen, table) {
  const chars = Array.from(givenName || '');
  const elements = [];
  for (const c of chars) {
    const el = inferElement(c, table);
    if (el) {
      const kx = table.kangxiInfo && table.kangxiInfo[c];
      elements.push({ char: c, element: el, source: kx && kx.element ? '康熙字典' : '偏旁简化' });
    }
  }
  const uniq = [...new Set(elements.map((x) => x.element))];
  const hits = uniq.filter((e) => yongshen.includes(e));
  const misses = uniq.filter((e) => !yongshen.includes(e));
  const verdict = !yongshen.length ? '平'
    : hits.length && !misses.length ? '吉'
      : hits.length && misses.length ? '需调和'
        : '平';
  const note = !yongshen.length
    ? '喜用未定，五行补益从略（民俗参考）'
    : `名字用字五行 [${uniq.join('、') || '未定'}]；喜用 [${yongshen.join('、')}]，补益命中 [${hits.join('、') || '无'}]${misses.length ? `，偏离 [${misses.join('、')}]` : ''}。${elements.every(e=>e.source==='康熙字典') ? '字五行取自《康熙字典》（取名专用站点校）' : '部分字五行按偏旁简化推断'}，民俗参考、流派有异。`;
  return {
    yongshen: yongshen.slice(),
    nameElements: elements,
    match: verdict,
    note,
    source: SRC_WUXING
  };
}

/**
 * 分析姓名
 * ctx = { name, surname, givenName, birth:{year,month,day,hour}, gender, chart?, deps }
 */
export function analyzeName(ctx = {}, tables) {
  const t = useTables(tables);
  if (!ctx || typeof ctx !== 'object') throw new TypeError('analyzeName: ctx 需为对象');

  let surname = typeof ctx.surname === 'string' ? ctx.surname.trim() : '';
  let givenName = typeof ctx.givenName === 'string' ? ctx.givenName.trim() : '';
  const full = typeof ctx.name === 'string' ? ctx.name.trim() : '';
  if (!surname && !givenName && full) {
    const chars = Array.from(full);
    // 复姓优先：两字且第二字在常见复姓中则视为复姓
    const FU = ['欧阳', '上官', '司马', '诸葛', '东方', '独孤', '南宫', '万俟', '闻人', '夏侯', '慕容', '司徒'];
    if (chars.length >= 3 && FU.includes(chars.slice(0, 2).join(''))) {
      surname = chars.slice(0, 2).join('');
      givenName = chars.slice(2).join('');
    } else {
      surname = chars[0] || '';
      givenName = chars.slice(1).join('');
    }
  }
  if (!surname || !givenName) {
    throw new Error('请提供姓名（name）或分别提供 surname 与 givenName');
  }
  const name = full || surname + givenName;
  const notes = [];
  const wuge = computeWuge(surname, givenName, t.strokeTable || {}, t, notes);

  const ys = yongshenOf(ctx);
  const wuxing = judgeWuxing(givenName, ys.yongshen, t);
  wuxing.note += ys.note ? `（${ys.note}）` : '';

  const sane = wuge ? judgeSancai(wuge, t) : { config: '三才配置从略', verdict: '平', note: '姓名不足，三才从略', source: SRC_SANCAI };
  const yinyi = judgeYinyi(name, t);

  // 评分（文化层加权，非确定性）
  const scoreWuge = wuge ? (() => {
    const map = { 吉: 100, 平: 65, 凶: 30 };
    const arr = [wuge.tian, wuge.ren, wuge.di, wuge.wai, wuge.zong].map((x) => map[x.verdict] ?? 65);
    return clamp(arr.reduce((a, b) => a + b, 0) / arr.length);
  })() : 50;
  const scoreSanHe = { 吉: 100, 平: 70, 需调和: 45 }[sane.verdict] ?? 60;
  const scoreWuxing = { 吉: 100, 需调和: 70, 平: 60 }[wuxing.match] ?? 60;
  const scoreYinyi = { 吉: 100, 平: 70, 需调和: 50 }[yinyi.tone.verdict] ?? 70;
  const total = clamp(scoreWuge * 0.35 + scoreSanHe * 0.25 + scoreWuxing * 0.25 + scoreYinyi * 0.15);

  const verdict = total >= 78 ? '吉' : total <= 48 ? '凶' : (sane.verdict === '需调和' || wuxing.match === '需调和') ? '需调和' : '平';

  // 建议（优先级：高→低，均为文化层提示）
  const advice = [];
  if (wuge) {
    const badGe = [wuge.ren, wuge.zong, wuge.di, wuge.tian, wuge.wai].filter((g) => g.verdict === '凶');
    if (badGe.length) {
      advice.push({
        text: `${badGe.map((g) => g.label).join('、')}数理偏凶（五格剖象通说），可考虑调整名字用字以改换笔画组合；此为民俗参考，不必据此强改。`,
        priority: '高'
      });
    }
  }
  if (sane.verdict === '需调和') {
    advice.push({ text: `三才配置${sane.config}偏克，传统视为需调和；可换字使天人地五行顺生或比和（民俗参考）。`, priority: '中' });
  }
  if (wuxing.match === '需调和' || wuxing.match === '平') {
    advice.push({ text: ys.yongshen.length
      ? `名字用字五行与喜用[${ys.yongshen.join('、')}]未完全相合，可在寓意通顺前提下考虑补益用字；喜用为简化推断，仅供参考。`
      : '未提供出生信息，五行补益从略；若需参考可提供公历出生年月日时。', priority: '中' });
  }
  if (yinyi.tone.verdict === '需调和') {
    advice.push({ text: `${yinyi.tone.note}可在不改变字义的前提下调整字序或用字（文化层审美，非确定性）。`, priority: '低' });
  }
  if (!advice.length) {
    advice.push({ text: '五格、三才、五行、音义在本简化模型下均未见明显偏颇；仍请结合家人意愿、读音与书写等现实因素决定。', priority: '低' });
  }
  advice.push({ text: BOUNDARY, priority: '提示' });

  return {
    name,
    surname,
    givenName,
    wuge: wuge ? {
      tian: [wuge.tian], ren: [wuge.ren], di: [wuge.di], wai: [wuge.wai], zong: [wuge.zong]
    } : { tian: [], ren: [], di: [], wai: [], zong: [] },
    _wugeDetail: wuge, // 便于 UI 取 strokes / element；不参与边界判定
    sane,
    wuxing,
    yinyi,
    verdict,
    scores: { wuge: scoreWuge, sanHe: scoreSanHe, wuxing: scoreWuxing, yinyi: scoreYinyi, total },
    advice,
    source: SRC_WUGE,
    boundary: BOUNDARY,
    notes: notes.length ? notes : undefined
  };
}

/**
 * 候选名生成（按喜用五行 + 吉数，用字表组合，最多 10 个）
 * ctx 同上；返回 { suggestions:[{name,wugeScore,wuxingMatch,note}], boundary }
 */
export function suggestNames(ctx = {}, tables, options = {}) {
  const t = useTables(tables);
  if (!ctx || typeof ctx !== 'object') throw new TypeError('suggestNames: ctx 需为对象');

  let surname = typeof ctx.surname === 'string' ? ctx.surname.trim() : '';
  const full = typeof ctx.name === 'string' ? ctx.name.trim() : '';
  if (!surname && full) surname = Array.from(full)[0] || '';
  if (!surname) throw new Error('请提供姓氏（surname 或 name）');
  if (ctx.givenName) surname = ctx.surname ? ctx.surname.trim() : surname; // 改名场景保留姓

  const ys = yongshenOf(ctx).yongshen;
  const gender = ctx.gender === '男' || ctx.gender === '女' ? ctx.gender : '通用';
  const pool = (t.auspiciousChars && (t.auspiciousChars[gender] || t.auspiciousChars['通用'])) || [];
  const fallback = Object.values(t.elementChars || {}).flat().map((x) => (typeof x === 'string' ? x : x.char));
  const chars = [...new Set([...pool, ...fallback])].filter((c) => typeof c === 'string' && c.length === 1);

  // 按喜用优先、康熙吉凶标记、其次笔画可算排序（仅给候选，非确定性）
  const scored = chars.map((c) => {
    const el = inferElement(c, t);
    const bonus = ys.includes(el) ? 2 : 0;
    const st = t.strokeTable && t.strokeTable[c];
    const kx = t.kangxiInfo && t.kangxiInfo[c];
    const jiXiong = kx && kx.jixiong === '吉' ? 1 : 0; // 康熙字典标"吉"的字优先
    return { c, el, score: bonus + jiXiong + (st ? 1 : 0) };
  }).sort((a, b) => b.score - a.score);

  const notes = [];
  const sStroke = strokesOf(Array.from(surname)[0] || '', t.strokeTable || {}, notes);
  if (sStroke == null) {
    return { surname, suggestions: [], note: `姓氏「${surname}」笔画未收录，无法精确推荐五格吉数（不臆造）`, source: SRC_WUGE };
  }
  const candidates = [];
  for (let i = 0; i < scored.length && candidates.length < 60; i += 1) {
    for (let j = i + 1; j < scored.length && candidates.length < 60; j += 1) {
      const a = scored[i], b = scored[j];
      if (a.c === b.c) continue;
      const g1 = strokesOf(a.c, t.strokeTable || {}, notes);
      const g2 = strokesOf(b.c, t.strokeTable || {}, notes);
      if (g1 == null || g2 == null) continue; // 笔画未知的字不参与五格推荐
      const ren = sStroke + g1;
      const di = g1 + g2;
      const zong = sStroke + g1 + g2;
      const geOk = (n) => {
        const num = ((n - 1) % 81) + 1;
        const v = t.wugeNumerology && t.wugeNumerology[String(num)];
        return v && v.verdict === '吉';
      };
      const hitA = ys.includes(a.el), hitB = ys.includes(b.el);
      const goodCount = [geOk(ren), geOk(di), geOk(zong)].filter(Boolean).length;
      candidates.push({
        name: surname + a.c + b.c,
        score: goodCount * 3 + (hitA ? 1 : 0) + (hitB ? 1 : 0),
        elements: [a.el, b.el].filter(Boolean),
        hitA, hitB, goodCount,
        ren, di, zong
      });
    }
  }
  candidates.sort((x, y) => y.score - x.score);
  const top = candidates.slice(0, Math.max(1, Math.min(10, options.limit || 10)));

  const suggestions = top.map((c) => {
    const res = analyzeName({ name: c.name, surname, givenName: c.name.slice(Array.from(surname).length), birth: ctx.birth, chart: ctx.chart, deps: ctx.deps }, t);
    const elStr = c.elements.join('、') || '未定';
    return {
      name: c.name,
      wugeScore: res.scores.wuge,
      wuxingMatch: res.wuxing.match,
      note: `候选仅供参考：五格人格${c.ren}/地格${c.di}/总格${c.zong}中 ${c.goodCount} 格取通行吉数；用字五行[${elStr}]${ys.length ? `，喜用[${ys.join('、')}]${c.hitA || c.hitB ? '有所补益' : '未直接补益'}` : ''}；字义/音韵详见 analyzeName。${BOUNDARY}`
    };
  });

  return { suggestions, boundary: BOUNDARY, note: '候选仅供参考，按喜用五行与通行吉数组合生成，非确定性推荐' };
}

export const Naming = { analyzeName, suggestNames, boundaryNote, loadTables, mergeKangxiStrokes };
export default Naming;
