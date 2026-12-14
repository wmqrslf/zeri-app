/**
 * kege.js — 课格识别（干支课式格局分析，纯函数 ESM）
 *
 * 数据由 data/kege-tables.json 提供，前端 fetch 后通过 loadTables(tables) 注入；
 * 所有函数均可显式传入 tables（便于测试与多表替换）。
 *
 * 【边界】课格识别为民俗文化层，格局论断各书有异，不作权威依据。
 * 匹配逻辑：按 tables.patterns 的「匹配条件」对四柱天干/地支/五行做可解释的
 * 字符串与集合判断，命中时给出 evidence（证据），识别不出给「无特定格局」。
 */

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';

/** 天干五行 */
const GAN_WUXING = { 甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土', 己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水' };
/** 地支五行（本气） */
const ZHI_WUXING = { 子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火', 午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水' };
/** 地支阴阳（子寅辰午申戌为阳，丑卯巳未酉亥为阴） */
const ZHI_YINYANG = { 子: '阳', 丑: '阴', 寅: '阳', 卯: '阴', 辰: '阳', 巳: '阴', 午: '阳', 未: '阴', 申: '阳', 酉: '阴', 戌: '阳', 亥: '阴' };
/** 天干阴阳（甲丙戊庚壬为阳，乙丁己辛癸为阴） */
const GAN_YINYANG = { 甲: '阳', 乙: '阴', 丙: '阳', 丁: '阴', 戊: '阳', 己: '阴', 庚: '阳', 辛: '阴', 壬: '阳', 癸: '阴' };

/** 四正支 */
const SIZHENG = ['子', '午', '卯', '酉'];
/** 三合局 */
const SANHE = [
  { zhi: ['申', '子', '辰'], wuxing: '水', name: '申子辰水局' },
  { zhi: ['亥', '卯', '未'], wuxing: '木', name: '亥卯未木局' },
  { zhi: ['寅', '午', '戌'], wuxing: '火', name: '寅午戌火局' },
  { zhi: ['巳', '酉', '丑'], wuxing: '金', name: '巳酉丑金局' }
];
/** 地支六冲 */
const LIUCHONG = [['子', '午'], ['卯', '酉'], ['辰', '戌'], ['丑', '未'], ['寅', '申'], ['巳', '亥']];
/** 日干起天乙贵人：甲戊庚牛羊(丑未)、乙己鼠猴(子申)、丙丁猪鸡(亥酉)、壬癸蛇兔(巳卯)、六辛逢马虎(午寅) */
const TIANYI_BY_GAN = {
  甲: ['丑', '未'], 戊: ['丑', '未'], 庚: ['丑', '未'],
  乙: ['子', '申'], 己: ['子', '申'],
  丙: ['亥', '酉'], 丁: ['亥', '酉'],
  壬: ['巳', '卯'], 癸: ['巳', '卯'],
  辛: ['午', '寅']
};
/** 日干禄神 */
const LU_BY_GAN = { 甲: '寅', 乙: '卯', 丙: '巳', 戊: '巳', 丁: '午', 己: '午', 庚: '申', 辛: '酉', 壬: '亥', 癸: '子' };
/** 驿马：申子辰马在寅、寅午戌马在申、巳酉丑马在亥、亥卯未马在巳 */
const YIMA_BY_GROUP = { '申子辰': '寅', '寅午戌': '申', '巳酉丑': '亥', '亥卯未': '巳' };
/** 财官印食通例序列（以日干基准取干的一种常见近似序列，仅作民俗层近似） */
const CAIGUAN_YINSHI = ['财', '官', '印', '食'];

/** 模块默认持有的数据表（由 loadTables 注入） */
let DEFAULT_TABLES = null;

/** 注入/替换数据表（前端 fetch 后传入；返回所注入的表，便于链式调用） */
export function loadTables(tables) {
  if (!tables || typeof tables !== 'object') throw new TypeError('loadTables: 需传入数据表对象');
  if (!Array.isArray(tables.patterns)) throw new TypeError('loadTables: 数据表需含 patterns 数组');
  DEFAULT_TABLES = tables;
  return DEFAULT_TABLES;
}

/** 取得本次调用使用的数据表：显式 tables > 已注入表 > 抛错提示 */
function useTables(tables) {
  const t = tables || DEFAULT_TABLES;
  if (!t || typeof t !== 'object' || !Array.isArray(t.patterns)) {
    throw new Error('尚未注入数据表，请先调用 loadTables(tables) 或向函数显式传入 tables');
  }
  return t;
}

/** 列出全部格局（简表） */
export function listPatterns(tables) {
  const t = useTables(tables);
  return t.patterns.map((p) => ({
    id: p.id, name: p.name, verdict: p.verdict, score: p.score,
    source: p.source, note: p.note
  }));
}

/** 边界声明 */
export function boundaryNote() {
  return '课格识别为民俗文化层，格局论断各书有异，不作权威依据';
}

/* ===================== 辅助：从四柱取集合 ===================== */

/** 从 pillar 取天干字：优先 gan，否则从 name/ganzhi 解析 */
function ganOf(p) {
  if (!p) return null;
  if (typeof p === 'string') return GAN.includes(p[0]) ? p[0] : null;
  if (GAN.includes(p.gan)) return p.gan;
  if (typeof p.name === 'string' && GAN.includes(p.name[0])) return p.name[0];
  return null;
}
/** 从 pillar 取地支字：优先 zhi，否则从 name/ganzhi 解析，否则用 zi 序号 */
function zhiOf(p) {
  if (!p) return null;
  if (typeof p === 'string') return ZHI.includes(p[1]) ? p[1] : null;
  if (ZHI.includes(p.zhi)) return p.zhi;
  if (typeof p.name === 'string' && p.name.length >= 2 && ZHI.includes(p.name[1])) return p.name[1];
  if (Number.isInteger(p.zi)) return ZHI[p.zi];
  return null;
}

/** 按年、月、日、时顺序规范化四柱，返回 [{gan,zhi}]，缺项以 null 占位 */
function normalizePillars(pillars) {
  const src = pillars || {};
  const order = ['year', 'month', 'day', 'hour'];
  const out = [];
  for (const k of order) {
    const p = src[k] || src[{ year: '年', month: '月', day: '日', hour: '时' }[k]] || null;
    out.push({ gan: ganOf(p), zhi: zhiOf(p) });
  }
  return out;
}

/** 辅助：四柱天干集合（有前提：全部非空） */
export function getGanSet(list) {
  return list.map((p) => p.gan);
}
/** 辅助：四柱地支集合 */
export function getZhiSet(list) {
  return list.map((p) => p.zhi);
}
/** 辅助：四柱五行集合（天干五行 + 地支五行） */
export function getWuXingSet(list) {
  const g = list.map((p) => (p.gan ? GAN_WUXING[p.gan] : null)).filter(Boolean);
  const z = list.map((p) => (p.zhi ? ZHI_WUXING[p.zhi] : null)).filter(Boolean);
  return { gan: g, zhi: z, all: [...g, ...z] };
}

/** 数据齐全性：四柱天干地支均应可解析 */
function complete(list) {
  return list.length === 4 && list.every((p) => p.gan && p.zhi);
}

/** 地支是否归属于某一三合局（返回局名或 null） */
function sanheGroupOfZhi(z) {
  for (const g of SANHE) if (g.zhi.includes(z)) return g.name;
  return null;
}
/** 地支五行组（四支是否全同五行） */
function zhiSameWuxing(zhiList) {
  const w = zhiList.map((z) => ZHI_WUXING[z]);
  return w.length === 4 && w.every((x) => x === w[0]) ? w[0] : null;
}

/* ===================== 各格局匹配器 ===================== */
/** 每个匹配器：(ctx) => evidence[] | null；ctx={list,gan,zhi,wx,has(patternId)} */

const MATCHERS = {
  /** 天元一气：四柱天干全部相同 */
  'tianyuan-yiqi': (c) => {
    const g = c.gan[0];
    if (g && c.gan.every((x) => x === g)) {
      const zheng = c.zhi.filter((z) => SIZHENG.includes(z));
      return ['四柱天干同为「' + g + '」，天元一气', zheng.length ? '地支见四正：' + zheng.join('、') : '地支：' + c.zhi.join('、')];
    }
    return null;
  },

  /** 地元一气：地支五行全同，或同归一三合局 */
  'diyuan-yiqi': (c) => {
    const w = zhiSameWuxing(c.zhi);
    if (w) return ['四柱地支五行同归「' + w + '」（' + c.zhi.join('、') + '）'];
    const groups = c.zhi.map(sanheGroupOfZhi).filter(Boolean);
    const uniq = [...new Set(groups)];
    if (uniq.length === 1 && groups.length === 4) return ['四柱地支同属' + uniq[0] + '（' + c.zhi.join('、') + '）'];
    return null;
  },

  /** 天元一气格：天干全同 + 地支全落四正 */
  'tianyuan-yiqi-ge': (c) => {
    const g = c.gan[0];
    if (g && c.gan.every((x) => x === g) && c.zhi.every((z) => SIZHENG.includes(z))) {
      return ['四柱天干同为「' + g + '」', '四柱地支皆四正（' + c.zhi.join('、') + '）'];
    }
    return null;
  },

  /** 三合全：完整包含某一局三支 */
  'sanhe-quan': (c) => {
    const set = new Set(c.zhi);
    for (const g of SANHE) {
      if (g.zhi.every((z) => set.has(z))) {
        const have = g.zhi.filter((z) => set.has(z));
        return [g.name + '齐备（' + have.join('、') + '）'];
      }
    }
    return null;
  },

  /** 三奇贵人：天干见乙、丙、丁 */
  'sanqi-guiren': (c) => {
    const need = ['乙', '丙', '丁'];
    const hit = need.filter((g) => c.gan.includes(g));
    if (hit.length === 3) return ['四柱天干见三奇乙、丙、丁（' + c.gan.join('、') + '）'];
    return null;
  },

  /** 财官印食格：天干四字恰为 财、官、印、食 四序列（通例近似） */
  'caiguan-yinshi': (c) => {
    // 以日干为基准，财=我克者、官=克我者、印=生我者、食=我生者（取天干五行关系）
    const dayGan = c.gan[2];
    if (!dayGan) return null;
    const dw = GAN_WUXING[dayGan];
    const sheng = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
    const ke = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
    const shengWo = Object.keys(sheng).find((k) => sheng[k] === dw); // 生我者=印
    const keWo = Object.keys(ke).find((k) => ke[k] === dw);         // 克我者=官
    const woKe = ke[dw];                                            // 我克者=财
    const woSheng = sheng[dw];                                      // 我生者=食
    const roleOf = (g) => {
      const w = GAN_WUXING[g];
      if (w === woKe) return '财';
      if (w === keWo) return '官';
      if (w === shengWo) return '印';
      if (w === woSheng) return '食';
      return null;
    };
    const roles = c.gan.map(roleOf);
    // 恰好是财官印食四字（顺序不限，按年月日时呈现）
    const sorted = [...roles].sort().join('');
    if (sorted === [...CAIGUAN_YINSHI].sort().join('') && roles.every(Boolean)) {
      return ['四柱天干「' + c.gan.join('、') + '」构成财官印食序列', '财→官→印→食（以日干' + dayGan + '为基准定十干）'];
    }
    return null;
  },

  /** 贵人登天门：日干贵人见亥（乾天门） */
  'guiren-dengtianmen': (c) => {
    const dayGan = c.gan[2];
    const guiren = TIANYI_BY_GAN[dayGan] || [];
    const zimen = c.zhi.includes('亥');
    if (guiren.includes('亥') && zimen) {
      return ['日干' + dayGan + '天乙贵人在亥（丑未/子申/亥酉/巳卯/午寅之例）', '四柱地支见亥，乾为天门，贵人登天门'];
    }
    return null;
  },

  /** 禄马同乡：日干禄支与驿马支同现（或同柱） */
  'luma-tongxiang': (c) => {
    const dayGan = c.gan[2];
    const lu = LU_BY_GAN[dayGan];
    if (!lu) return null;
    // 驿马以日支三合局定
    const dayZhi = c.zhi[2];
    let ma = null;
    for (const g of SANHE) {
      if (g.zhi.includes(dayZhi)) { ma = YIMA_BY_GROUP[g.name]; break; }
    }
    if (!ma) return null;
    if (c.zhi.includes(lu) && c.zhi.includes(ma)) {
      const sameCol = c.list.findIndex((p) => p.zhi === lu);
      const same = sameCol >= 0 && c.list[sameCol].zhi === ma;
      return ['日干' + dayGan + '禄在「' + lu + '」，四柱见禄', '日支' + dayZhi + '驿马在「' + ma + '」，四柱见马', same ? '禄马同柱，同乡尤显' : '禄马同现于课'];
    }
    return null;
  },

  /** 干支二气：天干全同 + 地支五行全同（或地支亦全同） */
  'ganzhi-erqi': (c) => {
    const g = c.gan[0];
    const ganSame = g && c.gan.every((x) => x === g);
    const wx = zhiSameWuxing(c.zhi);
    const zhiSame = c.zhi.every((z) => z === c.zhi[0]);
    if (ganSame && (wx || zhiSame)) {
      return ['四柱天干同为「' + g + '」（天干一气）', wx ? '四柱地支五行同为「' + wx + '」（地支一气）' : '四柱地支同为「' + c.zhi[0] + '」'];
    }
    return null;
  },

  /** 阴阳驳杂：干支阴阳相异柱数达多数，且天干/地支五行不全同 */
  'yinyang-baza': (c) => {
    let mismatch = 0;
    for (const p of c.list) {
      if (GAN_YINYANG[p.gan] && ZHI_YINYANG[p.zhi] && GAN_YINYANG[p.gan] !== ZHI_YINYANG[p.zhi]) mismatch++;
    }
    const ganAllSame = c.gan.every((x) => x === c.gan[0]);
    const zhiWxAllSame = !!zhiSameWuxing(c.zhi);
    if (mismatch >= 2 && !ganAllSame && !zhiWxAllSame) {
      return ['四柱干支阴阳错配 ' + mismatch + ' 柱（' + c.list.map((p) => p.gan + GAN_YINYANG[p.gan] + '/' + p.zhi + ZHI_YINYANG[p.zhi]).join('，') + '）', '天干与地支五行均非清一色，气机驳杂'];
    }
    return null;
  },

  /** 关煞格：地支六冲两组及以上 */
  'guansha-ge': (c) => {
    const pairs = [];
    for (const [a, b] of LIUCHONG) {
      if (c.zhi.includes(a) && c.zhi.includes(b)) pairs.push(a + '冲' + b);
    }
    if (pairs.length >= 2) return ['四柱地支见 ' + pairs.length + ' 组六冲：' + pairs.join('、'), '冲克交战，关煞重重'];
    return null;
  }
};

/* ===================== 主分析函数 ===================== */

/**
 * analyzeKege(pillars, tables)
 * pillars: { year:{gi,zi,gan,zhi,name}, month:{...}, day:{...}, hour:{...} }
 * 返回 {patterns, topPattern, summary, totalScore}
 */
export function analyzeKege(pillars, tables) {
  const t = useTables(tables);
  const list = normalizePillars(pillars);
  const ctx = {
    list,
    gan: getGanSet(list),
    zhi: getZhiSet(list),
    wx: getWuXingSet(list),
    has: (id) => MATCHERS[id] ? true : false
  };

  const patterns = [];
  if (!complete(list)) {
    return {
      patterns: [], topPattern: null,
      summary: '四柱信息不完整，无法识别课格。' + boundaryNote(),
      totalScore: 0
    };
  }

  for (const p of t.patterns) {
    const matcher = MATCHERS[p.id];
    const evidence = matcher ? matcher(ctx) : null;
    if (evidence && evidence.length) {
      patterns.push({
        id: p.id,
        name: p.name,
        verdict: p.verdict || '中性',
        score: Number.isFinite(p.score) ? p.score : 0,
        note: p.note || '',
        evidence,
        source: p.source || '传统选择课格通例（流派有异）'
      });
    }
  }

  // 按分数降序，取最高者为 topPattern
  const sorted = [...patterns].sort((a, b) => b.score - a.score);
  const topPattern = sorted.length ? {
    id: sorted[0].id, name: sorted[0].name, verdict: sorted[0].verdict,
    score: sorted[0].score, evidence: sorted[0].evidence, source: sorted[0].source
  } : null;

  // 识别不出：给「无特定格局」中性结论（显式条目 + 中性 topPattern）
  if (!patterns.length) {
    const neutral = {
      id: 'no-pattern', name: '无特定格局', verdict: '中性', score: 0,
      note: '四柱未命中常见课格，作中性论。',
      evidence: ['四柱（' + ctx.gan.map((g, i) => g + ctx.zhi[i]).join('、') + '）未命中常见课格'],
      source: '传统选择课格通例（流派有异）'
    };
    const summary = '无特定格局：四柱（' + ctx.gan.map((g, i) => g + ctx.zhi[i]).join('、') + '）未命中常见课格，作中性论。' + boundaryNote() + '。';
    return {
      patterns: [neutral],
      topPattern: { id: neutral.id, name: neutral.name, verdict: neutral.verdict, score: 0, evidence: neutral.evidence, source: neutral.source },
      summary, totalScore: 0
    };
  }

  const totalScore = patterns.reduce((sum, p) => sum + p.score, 0);
  const 吉 = patterns.filter((p) => p.verdict === '吉');
  const 凶 = patterns.filter((p) => p.verdict === '凶');
  const summary = '共识别 ' + patterns.length + ' 个课格（吉 ' + 吉.length + '、凶 ' + 凶.length + '）；' +
    '以「' + (topPattern ? topPattern.name : '—') + '」（' + (topPattern ? topPattern.verdict : '—') + '，' + (topPattern ? topPattern.score : 0) + '分）为主格。' +
    (topPattern && topPattern.evidence.length ? '依据：' + topPattern.evidence.join('；') + '。' : '') +
    boundaryNote() + '。';

  return { patterns, topPattern, summary, totalScore };
}

/** Kege 对象（具名导出集合） */
export const Kege = {
  loadTables, analyzeKege, listPatterns, boundaryNote,
  getGanSet, getZhiSet, getWuXingSet
};

export default Kege;
