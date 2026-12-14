/**
 * longshui.js — 来龙水法理气（纯函数 ESM，无 DOM / 无副作用）
 *
 * 文化层模块：把「补龙」从只看坐山，扩展到「来龙方位 + 水口 + 坐山」的理气配合。
 * 形家来龙须峦头实测、水口须现场测定；本模块只按用户输入的方位做理气层的
 * 文化推演，按五行生克、玄空零正与三合水法十二长生给出损益提示，
 * 不作施工依据，流派有异，原文待考，不编页码。
 * 【起例依据·诚实标注】本模块三合水法长生十二宫（申子辰水局长生申、亥卯未
 * 木局长生亥、寅午戌火局长生寅、巳酉丑金局长生巳）与玄空零正、补龙五行生克
 * 均为通书文化层口诀，并非《协纪辨方书》等官修典籍所载起例；《协纪》卷二
 * 本原二为「大/小游年变卦」，与三合水法无涉。此不冒充权威、不编页码，各派
 * （三合/玄空/形势）取法互异，详见 data/longshui-tables.json 逐条 _source。
 *
 * 数据由 data/longshui-tables.json 提供，前端 fetch 后通过 loadTables(tables)
 * 注入；所有函数均可显式传入 tables（便于测试与多表替换）。
 */

// 五行生克（我生 / 我克），与 hunyin.js 口径一致，内联以免产生跨模块耦合。
const SHENG = { '木': '火', '火': '土', '土': '金', '金': '水', '水': '木' }; // 我生
const KE = { '木': '土', '土': '水', '水': '火', '火': '金', '金': '木' };     // 我克
const KE_BY = { '土': '木', '水': '土', '火': '水', '金': '火', '木': '金' };  // 克我者

/** 洛书九宫飞星轨迹（宫数）：中5→乾6→兑7→艮8→离9→坎1→坤2→震3→巽4→中5 */
const FEI_XING_PATH = [5, 6, 7, 8, 9, 1, 2, 3, 4];
/** 对宫（零神/正神互为对宫） */
const DUI_GONG = { 1: 9, 9: 1, 2: 8, 8: 2, 3: 7, 7: 3, 4: 6, 6: 4, 5: 5 };

/** 模块默认持有的数据表（由 loadTables 注入） */
let DEFAULT_TABLES = null;

/** 注入/替换数据表（前端 fetch 后传入；返回所注入的表，便于链式调用） */
export function loadTables(tables) {
  if (!tables || typeof tables !== 'object') throw new TypeError('loadTables: 需传入数据表对象');
  DEFAULT_TABLES = tables;
  return DEFAULT_TABLES;
}

/** 取得本次调用使用的数据表：显式 tables > 已注入表 > 抛错提示 */
function useTables(tables) {
  const t = tables || DEFAULT_TABLES;
  if (!t || typeof t !== 'object') {
    throw new Error('尚未注入数据表，请先调用 loadTables(tables) 或向函数显式传入 tables');
  }
  return t;
}

/** 去除山名后缀的「山」；支持「X山Y向」复合串（取坐山，如「子山午向」→「子」） */
function normalizeShan(x) {
  if (typeof x !== 'string') return null;
  let s = x.trim().replace(/^坐/, '');
  const m = s.match(/^(.+?)山(.+?)向$/);
  if (m) return m[1] || null; // 复合坐向串取坐山
  s = s.replace(/山$/, '');
  return s || null;
}

/** 从二十四山简化表中取行：全名（如「子山」）优先，其次单字山 */
function shanRow(t, shan) {
  const key = normalizeShan(shan);
  if (!key) return null;
  const list = Array.isArray(t.ershisiShan) ? t.ershisiShan : [];
  let row = list.find((s) => s && s.shan === key);
  if (!row && key.length === 1) row = list.find((s) => s && s.zhi === key && s.shan === key);
  if (!row && key.length === 1) row = list.find((s) => s && s.zhi === key);
  return row || null;
}

/** 由传入的山名取该山五行，取不到返回 null */
function elementOf(t, shan) {
  const row = shanRow(t, shan);
  return row && row.wuxing ? row.wuxing : null;
}

/**
 * shanElement(shan, tables) → 某山五行（如「子」→「水」）
 * 无法识别返回 null。
 */
export function shanElement(shan, tables) {
  const t = useTables(tables);
  return elementOf(t, shan);
}

/** 按关系名从 longLegal 表取出一条 {relation, verdict, note, source} */
function longRule(t, relation) {
  const list = Array.isArray(t.longLegal) ? t.longLegal : [];
  return list.find((r) => r && r.relation === relation) || null;
}

/** 按关系名从 shuiKouLegal 表取出一条 */
function shuiRule(t, relation) {
  const list = Array.isArray(t.shuiKouLegal) ? t.shuiKouLegal : [];
  return list.find((r) => r && r.relation === relation) || null;
}

/** 关系名 → verdict（吉/凶/中性），查不到按中性 */
function verdictOfRule(rule) {
  return rule && ['吉', '凶', '中性'].includes(rule.verdict) ? rule.verdict : '中性';
}

/**
 * longRelation(longShan, zuoshan, tables) →
 * {relation, verdict:'吉/凶/中性', note, source} 来龙生/克/比和坐山。
 *
 * 判法（以坐山为「我」，按五行生克）：
 *  - 来龙五行 生 坐山五行（我生者为印，生我）→ 生龙（吉）
 *  - 来龙五行 == 坐山五行 → 比和（吉，含比和/同气旺龙）
 *  - 坐山五行 生 来龙五行（我生者，泄我）→ 泄龙（凶）
 *  - 来龙五行 克 坐山五行（克我者）→ 克龙（凶）
 *  - 坐山五行 克 来龙五行（我克者，耗我）→ 泄龙/耗龙（凶，归入泄龙表项）
 * 无法识别来龙或坐山返回中性并注明。
 */
export function longRelation(longShan, zuoshan, tables) {
  const t = useTables(tables);
  const le = elementOf(t, longShan);
  const ze = elementOf(t, zuoshan);
  if (!le || !ze) {
    return {
      relation: '未判', verdict: '中性',
      note: `来龙「${normalizeShan(longShan) || longShan || '?'}」或坐山「${normalizeShan(zuoshan) || zuoshan || '?'}」未识别，五行生克从略；来龙须峦头实测。`,
      source: (t._source || '传统补龙五行生克通例（文化层，流派有异，原文待考，不编页码）')
    };
  }
  let relation;
  let detail;
  if (SHENG[le] === ze) {
    relation = '生龙';
    detail = `来龙${le}生坐山${ze}`;
  } else if (le === ze) {
    relation = '比和';
    detail = `来龙${le}与坐山${ze}同气比和（同气得令者亦称旺龙）`;
  } else if (KE[le] === ze) {
    relation = '克龙';
    detail = `来龙${le}克坐山${ze}`;
  } else if (SHENG[ze] === le) {
    relation = '泄龙';
    detail = `坐山${ze}生来龙${le}（泄坐山之气）`;
  } else if (KE[ze] === le) {
    relation = '泄龙';
    detail = `坐山${ze}克来龙${le}（克来龙而耗坐山之力）`;
  } else {
    relation = '比和'; // 五行仅此五种，理论上不会到此分支
    detail = `来龙${le}与坐山${ze}比和`;
  }
  const rule = longRule(t, relation) || { verdict: '中性', note: '', source: (t._source || '') };
  const extra = `${detail}：${rule.note || ''}`;
  return {
    relation,
    verdict: verdictOfRule(rule),
    note: extra.trim() + ' 来龙须峦头实测，本模块仅作理气文化层推演。',
    source: rule.source || t._source || '传统补龙五行生克通例（文化层，流派有异，原文待考，不编页码）'
  };
}

/** 由山行取宫数：优先表内 gong；地支山按本卦宫回退 */
function gongOfRow(row) {
  if (!row) return null;
  if (Number.isInteger(row.gong) && row.gong >= 1 && row.gong <= 9) return row.gong;
  const ZHI_GONG = { 子: 1, 丑: 8, 寅: 8, 卯: 3, 辰: 4, 巳: 4, 午: 9, 未: 2, 申: 2, 酉: 7, 戌: 6, 亥: 6 };
  if (row.zhi && ZHI_GONG[row.zhi]) return ZHI_GONG[row.zhi];
  return null;
}

/**
 * shuikouRelation(shuikou, zuoshan, xiang, tables) →
 * {verdict, note, source} 水口与向首/零正关系。
 *
 * 简化口径（流派有异）：以坐山宫为正神方、向首宫为零神方；
 * 水口落向首（零神）宫 → 零神方（吉，零神宜水）；
 * 水口落坐山（正神）宫 → 正神方（凶，正神宜静忌水）；
 * 其余按「同元阴阳」中性处理；元运缺失或向首无法归宫 → 未判中性。
 * 零正实际随元运飞星而变，水口须现场测定，本函数只按输入方位做文化层提示。
 */
export function shuikouRelation(shuikou, zuoshan, xiang, tables) {
  const t = useTables(tables);
  const skRow = shanRow(t, shuikou);
  const zuoRow = shanRow(t, zuoshan);
  const xiangRow = shanRow(t, xiang);
  const skGong = gongOfRow(skRow);
  const zuoGong = gongOfRow(zuoRow);
  const xiangGong = gongOfRow(xiangRow);
  const xiangZhi = xiangRow && xiangRow.zhi;
  const zuoZhi = zuoRow && zuoRow.zhi;
  const skZhi = skRow && skRow.zhi;
  // 零正需元运；本表为简化通例，以坐山/向首宫代替正神/零神宫。
  if (!skGong || !zuoGong || !xiangGong) {
    const rule = shuiRule(t, '未判') || { verdict: '中性', note: '', source: (t._source || '') };
    return {
      verdict: verdictOfRule(rule),
      note: `${rule.note || ''} 请提供可识别的水口、坐山与向首方位（水口须现场测定）。`.trim(),
      source: rule.source || t._source || '玄空零正通例（文化层，流派有异，原文待考，不编页码）'
    };
  }
  let relation;
  if (skGong === xiangGong || skZhi === xiangZhi) relation = '零神方';
  else if (skGong === zuoGong || skZhi === zuoZhi) relation = '正神方';
  else relation = '同元阴阳';
  const rule = shuiRule(t, relation) || { verdict: '中性', note: '', source: (t._source || '') };
  const skName = normalizeShan(shuikou) || (skRow && skRow.shan) || '水口';
  const xiangName = normalizeShan(xiang) || (xiangRow && xiangRow.shan) || '向首';
  return {
    verdict: verdictOfRule(rule),
    note: `水口「${skName}」${relation === '零神方' ? `落${xiangName}（向首/零神）之宫` : relation === '正神方' ? `落坐山（正神）之宫` : '未落坐山/向首之宫'}：${rule.note || ''} 水口须现场测定，零正随元运而变，本模块仅作理气文化层推演。`,
    source: rule.source || t._source || '玄空零正通例（文化层，流派有异，原文待考，不编页码）'
  };
}

/** 地支 → 所属三合局索引（申子辰0 / 亥卯未1 / 寅午戌2 / 巳酉丑3） */
function juIndexOfZhi(zhi) {
  const tables = [
    ['申', '子', '辰'],
    ['亥', '卯', '未'],
    ['寅', '午', '戌'],
    ['巳', '酉', '丑']
  ];
  return tables.findIndex((g) => g.includes(zhi));
}

/**
 * sanheJuOf(shan, tables) → {ju, 生方, 旺方, 墓方, note} 某山属哪三合局。
 * 按山行的地支归入四局之一；无法识别返回 null。
 */
export function sanheJuOf(shan, tables) {
  const t = useTables(tables);
  const row = shanRow(t, shan);
  const zhi = row && row.zhi;
  if (!zhi) return null;
  const idx = juIndexOfZhi(zhi);
  if (idx < 0) return null;
  const list = Array.isArray(t.sanheShui) ? t.sanheShui : [];
  const found = list.find((j) => j && Array.isArray(j.ju) && j.ju.includes(zhi));
  if (!found) return null;
  return {
    ju: found.ju,
    生方: found.生方,
    旺方: found.旺方,
    墓方: found.墓方,
    note: found.note || '三合水法流派有异，原文待考。'
  };
}

/** 水口是否落在某局生/旺/墓方（地支口径） */
function sanheRoleOf(shuiZhi, juInfo) {
  if (!shuiZhi || !juInfo) return null;
  if (shuiZhi === juInfo.生方) return '生方';
  if (shuiZhi === juInfo.旺方) return '旺方';
  if (shuiZhi === juInfo.墓方) return '墓方';
  return null;
}

/** 把原始分映射为 0-100 分（以 50 为中性基准，每分按 5 分计，夹在 0-100） */
function toScore(raw) {
  return Math.max(0, Math.min(100, Math.round(50 + raw * 5)));
}

/** verdict 汇总：任一凶项拉低，多项吉且无凶为吉，否则中性 */
function overallVerdict(points) {
  if (points.some((p) => p.verdict === '凶')) return '凶';
  const good = points.filter((p) => p.verdict === '吉').length;
  return good >= 2 ? '吉' : '中性';
}

/** 边界声明（诚实标注） */
export function boundaryNote() {
  return '来龙须峦头实测、水口须现场测定，本模块只按用户输入的方位做理气文化层推演，不作施工依据，流派有异，原文待考，不编页码。';
}

/**
 * evaluateLongshui(longShan, shuikou, zuoshan, options = {}) →
 * {score:0-100, verdict, points:[{rule,verdict,note,source}], summary, boundary}
 *
 * 综合坐山 + 来龙五行生克 + 水口宜忌 + 三合局，给文化层损益评估。
 * 每条 points 带 source；summary 含「来龙须峦头实测、水口须现场测定，仅理气文化层推演」。
 * options.tables 可显式传入数据表（否则用 loadTables 注入的表）。
 */
export function evaluateLongshui(longShan, shuikou, zuoshan, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const t = useTables(opts.tables);
  const points = [];
  let raw = 0;

  // 1) 来龙与坐山五行生克
  const lr = longRelation(longShan, zuoshan, t);
  raw += lr.verdict === '吉' ? 2 : lr.verdict === '凶' ? -2 : 0;
  points.push({
    rule: `来龙与坐山关系·${lr.relation}`,
    verdict: lr.verdict,
    note: lr.note,
    source: lr.source
  });

  // 2) 水口零正宜忌
  // 若 options.xiang 给出向首则用之；否则从 zuoshan「子山午向」式字符串中取「向」后的字。
  let xiang = opts.xiang || opts.xiangshan || null;
  if (!xiang && typeof zuoshan === 'string') {
    const m = zuoshan.match(/向\s*([子丑寅卯辰巳午未申酉戌亥壬癸甲乙丙丁庚辛乾坤巽艮])$/);
    if (m) xiang = m[1];
  }
  const sr = shuikouRelation(shuikou, zuoshan, xiang, t);
  raw += sr.verdict === '吉' ? 1 : sr.verdict === '凶' ? -1 : 0;
  points.push({
    rule: `水口零正宜忌·${sr.verdict}`,
    verdict: sr.verdict,
    note: sr.note,
    source: sr.source
  });

  // 3) 三合局水法：坐山所属局，水口落生/旺方为吉、墓方为中性偏忌
  const juInfo = sanheJuOf(zuoshan, t);
  const shuiZhi = (shanRow(t, shuikou) && shanRow(t, shuikou).zhi) || null;
  const role = sanheRoleOf(shuiZhi, juInfo);
  if (juInfo) {
    let verdict = '中性';
    let note;
    if (role === '生方' || role === '旺方') {
      verdict = '吉';
      raw += 1;
      note = `坐山属${juInfo.ju.join('')}局，水口落${role}（${shuiZhi}）：${role === '生方' ? '生方来水' : '旺方来水'}为三合水法所喜。${juInfo.note}`;
    } else if (role === '墓方') {
      verdict = '凶';
      raw -= 1;
      note = `坐山属${juInfo.ju.join('')}局，水口落墓方（${shuiZhi}）：墓库方宜去水不宜来水，来水为忌。${juInfo.note}`;
    } else {
      note = `坐山属${juInfo.ju.join('')}局（长生${juInfo.生方}、帝旺${juInfo.旺方}、墓库${juInfo.墓方}），水口未落生旺墓三方可判之处，从略。${juInfo.note}`;
    }
    points.push({
      rule: `三合水法·${juInfo.ju.join('')}局${role ? '·' + role : ''}`,
      verdict,
      note,
      source: '三合水法十二长生通例（文化层，流派有异，原文待考，不编页码）'
    });
  }

  const score = toScore(raw);
  const verdict = overallVerdict(points);
  const summary = `坐山${normalizeShan(zuoshan) || zuoshan || '?'}、来龙${normalizeShan(longShan) || longShan || '?'}、水口${normalizeShan(shuikou) || shuikou || '?'}：来龙${lr.verdict}、水口${sr.verdict}、三合局${juInfo ? juInfo.ju.join('') : '未判'}。综合文化层损益「${verdict}」（${score}/100）。来龙须峦头实测、水口须现场测定，本模块仅理气文化层推演，不作施工依据，流派有异，原文待考。`;

  return { score, verdict, points, summary, boundary: boundaryNote() };
}

export const Longshui = {
  loadTables,
  shanElement,
  longRelation,
  shuikouRelation,
  sanheJuOf,
  evaluateLongshui,
  boundaryNote
};

export default Longshui;
