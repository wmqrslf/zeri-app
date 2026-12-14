/**
 * fenjin.js — 二十四山分金坐度文化模块（纯函数，无 DOM / 无副作用）
 *
 * 数据由 data/fenjin-tables.json 提供，前端 fetch 后通过 loadTables(tables) 注入；
 * 所有函数均可显式传入 tables（便于测试与多表替换）。
 *
 * 【边界·务必遵守】分金、兼向、玄空旺山旺向与零神正神均涉及师承口传与
 * 三元九运精确飞星排盘。本模块只做通书层面的文化粗判，绝不作精确玄空/
 * 分金施工依据。每条结论都带 source 标注，不编页码、不宣称权威。
 * 【算法核对·2026-12】分金以六十甲子纳音配二十四山，每山 5 分金，共 120 分金，
 * 数据见 data/fenjin-tables.json 的 fenjin120（24×5=120，已由 zaozang-test 校验）。
 * 「孤虚龟甲空亡」精确取法各派（罗盘分金/玄空/造葬）口诀互异，本模块未实现
 * 逐分金空亡断验，只做阴阳驳杂与生克粗判；精确分金坐度与孤虚空亡须师承罗盘实测，
 * 原文待考，不编页码，不作施工依据。
 */

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';

// 天干五行
const GAN_WUXING = {
  甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土',
  己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水'
};
// 地支五行（玄空通表里山五行用天元支的常规归属：辰戌丑未属土）
const ZHI_WUXING = {
  子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火',
  午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水'
};
// 五行相生：我生者 / 生我者
const SHENG = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
const BEI_SHENG = { 木: '水', 火: '木', 土: '火', 金: '土', 水: '金' };
// 五行相克：我克者 / 克我者
const KE = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
const BEI_KE = { 木: '金', 金: '火', 火: '水', 水: '土', 土: '木' };

// 八天位（二十四山按卦分组，用于兼向「同卦」粗判）
const GUA_BY_SHAN = {
  壬: '坎', 子: '坎', 癸: '坎',
  丑: '艮', 艮: '艮', 寅: '艮',
  甲: '震', 卯: '震', 乙: '震',
  辰: '巽', 巽: '巽', 巳: '巽',
  丙: '离', 午: '离', 丁: '离',
  未: '坤', 坤: '坤', 申: '坤',
  庚: '兑', 酉: '兑', 辛: '兑',
  戌: '乾', 乾: '乾', 亥: '乾'
};
// 每卦三个山（按地元 / 天元 / 人元顺序，取相邻作兼向候选）
const GUA_SHANS = {
  坎: ['壬', '子', '癸'], 艮: ['丑', '艮', '寅'], 震: ['甲', '卯', '乙'], 巽: ['辰', '巽', '巳'],
  离: ['丙', '午', '丁'], 坤: ['未', '坤', '申'], 兑: ['庚', '酉', '辛'], 乾: ['戌', '乾', '亥']
};

const BOUNDARY = '分金坐度涉及师承口传，此为通书文化层粗判，不作施工依据';
const SRC = {
  boundary: BOUNDARY,
  fenjin: '传统罗盘二十四山·六十甲子纳音分金通表（师承口传，流派有异；原文待考，此为文化简化表）',
  jianxiang: '传统罗盘兼向通表（师承口传，流派有异；原文待考，此为文化简化表）',
  wangwang: '玄空三元九运旺山旺向文化简表（精确排盘另计，流派有异）',
  zero: '玄空零神正神文化简表（当运方位为正神、对宫为零神；流派有异，原文待考）'
};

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

/** 去除山名后缀的「山」，接受「子山」「子」 */
function normalizeShan(x) {
  if (typeof x !== 'string') return null;
  const s = x.trim().replace(/山$/, '');
  return s || null;
}

function entryOf(t, table, key) {
  if (!t[table]) return null;
  const v = t[table][key != null ? String(key) : key];
  return v && typeof v === 'object' ? v : null;
}

/** 取条目的 source，缺省回退到该表级 _source 或模块常量 */
function sourceOf(entry, tableCell, fallback) {
  return (entry && (entry.source || entry._source))
    || (tableCell && tableCell._source)
    || fallback;
}

/**
 * 取某山下辖的 5 个分金列表。shan 可为「子山」/「子」。
 * 兼容显式 tables 与已注入表；找不到返回空数组。
 */
export function fenjinOfShan(shan, tables) {
  const t = useTables(tables);
  const key = normalizeShan(shan);
  if (!key || !Array.isArray(t.fenjin120)) return [];
  const row = t.fenjin120.find((s) => normalizeShan(s && s.shan) === key);
  return row && Array.isArray(row.fenjin) ? row.fenjin : [];
}

/** 取某山的元信息行（含山五行、yinYang、group 等） */
function shanRow(t, shan) {
  const key = normalizeShan(shan);
  if (!key || !Array.isArray(t.fenjin120)) return null;
  return t.fenjin120.find((s) => normalizeShan(s && s.shan) === key) || null;
}

/** 解析「子山午向」→ {shan:'子', xiang:'午'}；兼容「子山」「坐子向午」 */
export function parseZuoshan(text) {
  if (typeof text !== 'string') return { shan: null, xiang: null };
  let m = text.match(new RegExp('^\\s*坐?\\s*([' + ZHI + '])\\s*山\\s*([' + ZHI + '])\\s*向\\s*$'));
  if (m) return { shan: m[1], xiang: m[2] };
  m = text.match(new RegExp('^\\s*坐?\\s*([' + ZHI + '])\\s*向\\s*([' + ZHI + '])\\s*$'));
  if (m) return { shan: m[1], xiang: m[2] };
  m = text.match(new RegExp('^\\s*([' + ZHI + '])\\s*山\\s*$'));
  return { shan: m ? m[1] : null, xiang: null };
}

/** 允许「子山午向 / 子午 / 子山」等多种写法定位兼向键 */
function jianxiangKeyOf(t, zuoshan, shan, xiang) {
  const candidates = [];
  if (typeof zuoshan === 'string') {
    candidates.push(zuoshan.trim());
    candidates.push(zuoshan.trim().replace(/\s/g, ''));
  }
  if (shan && xiang) {
    candidates.push(shan + '山' + xiang + '向');
    candidates.push(shan + xiang);
  }
  if (shan) candidates.push(shan + '山');
  const table = t.jianxiang || {};
  for (const c of candidates) if (Object.prototype.hasOwnProperty.call(table, c)) return c;
  return null;
}

/**
 * jianxiangOf(zuoshan, tables) → 某坐向的兼向规则（原条目，不修改）。
 * 找不到返回 null。
 */
export function jianxiangOf(zuoshan, tables) {
  const t = useTables(tables);
  const { shan, xiang } = parseZuoshan(zuoshan);
  const key = jianxiangKeyOf(t, zuoshan, shan, xiang);
  return key ? t.jianxiang[key] : null;
}

/** 取某运旺山旺向条目（tables 可省略，支持 1-9 数字或字符串） */
export function wangwangOf(yun, tables) {
  const t = useTables(tables);
  if (yun == null || yun === '') return null;
  const key = String(yun).trim();
  const table = t.wangshanWangxiang || {};
  if (Object.prototype.hasOwnProperty.call(table, key)) return table[key];
  const numeric = Number(key);
  if (Number.isInteger(numeric) && Object.prototype.hasOwnProperty.call(table, numeric)) return table[numeric];
  return null;
}

/** 取某运零神正神条目 */
function zeroOf(t, yun) {
  if (yun == null || yun === '') return null;
  const key = String(yun).trim();
  const table = t.lingshenZhengling || {};
  if (Object.prototype.hasOwnProperty.call(table, key)) return table[key];
  const numeric = Number(key);
  if (Number.isInteger(numeric) && Object.prototype.hasOwnProperty.call(table, numeric)) return table[numeric];
  return null;
}

/** 山（地支）所落的方位名：优先用山名，回退到地支所在卦方位 */
const ZHI_FANGWEI = {
  子: '正北', 丑: '东北', 寅: '东北', 卯: '正东', 辰: '东南', 巳: '东南',
  午: '正南', 未: '西南', 申: '西南', 酉: '正西', 戌: '西北', 亥: '西北'
};
function fangweiOfShan(shan) {
  if (!shan) return null;
  // 天元支直接给主方位；兼向地元/人元返回该支所属卦方位（粗判）
  return ZHI_FANGWEI[shan] || null;
}

/** 判断甲的方位是否落在表述乙的方位串内（正神/零神条目用） */
function fangweiMatch(target, text) {
  if (!target || !text) return false;
  const s = String(text);
  return s.includes(target);
}

/** 判日课是否带凶煞标记（dayInfo 直接字段或 ganzhi 内字段） */
function dayIsInauspicious(dayInfo) {
  if (!dayInfo || typeof dayInfo !== 'object') return false;
  const fields = ['凶', '大凶', '凶日', 'yiji', 'ji'];
  const sources = [dayInfo, dayInfo.ganzhi].filter(Boolean);
  for (const src of sources) {
    for (const f of fields) {
      const v = src[f];
      if (v === '凶' || v === '大凶' || v === true || (typeof v === 'string' && /忌|凶/.test(v))) return true;
    }
    if (Array.isArray(src.shensha)) {
      const bad = ['月破', '日破', '受死', '十恶大败', '杨公忌'];
      if (src.shensha.some((n) => typeof n === 'string' && bad.includes(n))) return true;
    }
  }
  return false;
}

/**
 * 天干与山五行是否「阴阳驳杂」（通书粗判）:
 * 同为木/火/土/金/水且阴阳同类 → 比和（吉）；
 * 天干生山 / 山生天干 → 相生（吉）；
 * 天干克山（克出）→ 凶；山克天干 → 中性偏凶；其余中性。
 * 所有判断都标注流派有异。
 */
function ganShanRelation(gan, shanElement) {
  if (!GAN_WUXING[gan] || !shanElement) return '中性';
  const g = GAN_WUXING[gan];
  const s = shanElement;
  if (g === s) return '吉'; // 比和
  if (BEI_SHENG[s] === g || SHENG[s] === g) return '吉'; // 生山或山生干
  if (KE[g] === s) return '凶'; // 干克山
  if (KE[s] === g) return '中性'; // 山克干
  return '中性';
}

/**
 * evaluateFenjin(tables, zuoshan, dayInfo, options={fenjinName, yun})
 * → {verdict, score, points:[{rule,verdict,note,source}], summary}
 *
 * 检查四项：
 *  1) 所选分金是否犯「阴阳驳杂」（分金天干与山五行生克）；
 *  2) 坐山是否在该运旺山旺向（文化简表）；
 *  3) 是否犯零神正神（坐山宜正神、朝向宜零神）；
 *  4) 兼向是否在兼向表允许范围内。
 * dayInfo 用于标记日课凶煞，仅作提示，不参与玄空排盘。
 */
export function evaluateFenjin(tables, zuoshan, dayInfo, options = {}) {
  const t = useTables(tables);
  const opts = options && typeof options === 'object' ? options : {};
  const { shan, xiang } = parseZuoshan(zuoshan);
  if (!shan) throw new TypeError('evaluateFenjin: 无法解析坐山 ' + zuoshan);

  const yun = opts.yun != null && opts.yun !== '' ? opts.yun : 9; // 默认九运
  const row = shanRow(t, shan);
  const shanElement = row && row.element ? row.element : ZHI_WUXING[shan];
  const shanYang = !row || row.yinYang !== '阴';

  const points = [];
  const push = (rule, verdict, note, source) => points.push({ rule, verdict, note, source });
  let score = 60; // 中性基准

  // 1) 阴阳驳杂：分金天干与山五行生克
  const fenjinList = row && Array.isArray(row.fenjin) ? row.fenjin : [];
  let chosen = null;
  if (opts.fenjinName) {
    chosen = fenjinList.find((f) => f && (f.name === opts.fenjinName || f.ganzhi === opts.fenjinName));
  }
  if (!chosen && fenjinList.length) chosen = fenjinList[0]; // 未指定则取该山第一分金作示例

  if (!chosen) {
    push('分金阴阳驳杂', '中性', '未找到该山的分金数据，无法粗判分金生克。', SRC.fenjin);
  } else {
    const ganzhi = chosen.ganzhi || String(chosen.name || '').replace(/分金$/, '');
    const gan = ganzhi[0];
    const zhi = ganzhi[1];
    const ganElem = GAN_WUXING[gan];
    const fenjinYang = !(ganElem === '木' && ['乙', '丁', '己', '辛', '癸'].includes(gan))
      && !['乙', '丁', '己', '辛', '癸'].includes(gan); // 阴干为阴
    const relation = ganShanRelation(gan, shanElement);
    if (relation === '凶') {
      score -= 15;
      push('分金阴阳驳杂', '凶',
        `所选${chosen.name}（${ganzhi}，${ganElem || '?'}）克${shan}山（${shanElement || '?'}），通书视为阴阳驳杂，粗判为凶。` + (chosen.note || ''),
        sourceOf(chosen, null, SRC.fenjin));
    } else if (relation === '吉') {
      score += 8;
      push('分金阴阳驳杂', '吉',
        `所选${chosen.name}（${ganzhi}，${ganElem || '?'}）与${shan}山（${shanElement || '?'}）比和或相生，通书粗判为吉。` + (chosen.note || ''),
        sourceOf(chosen, null, SRC.fenjin));
    } else {
      push('分金阴阳驳杂', '中性',
        `所选${chosen.name}（${ganzhi}）与${shan}山五行生克非明显吉凶（${relation}），流派有异，仅作文化提示。` + (chosen.note || ''),
        sourceOf(chosen, null, SRC.fenjin));
    }
    if (zhi && shan && zhi !== shan) {
      push('分金坐度配属', '中性',
        `分金地支「${zhi}」与坐山「${shan}」不同支；分金配属流派有异，此为通表所列。` + (chosen.note || ''),
        sourceOf(chosen, null, SRC.fenjin));
    }
    if (fenjinYang !== shanYang) {
      push('分金坐度阴阳', '中性',
        `分金天干${gan}与${shan}山阴阳属性不同类，通书有「阴阳驳杂」之忌；具体以本派盘法为准，流派有异。`,
        sourceOf(chosen, null, SRC.fenjin));
    }
  }

  // 2) 旺山旺向：坐山是否在该运旺山旺向简表内
  const ww = wangwangOf(yun, t);
  const wwList = ww && Array.isArray(ww.旺山旺向) ? ww.旺山旺向 : [];
  const fullPair = shan && xiang ? shan + '山' + xiang + '向' : null;
  const hitWW = wwList.some((p) => p === fullPair || (typeof p === 'string' && p.startsWith(shan + '山')));
  if (!ww) {
    push('旺山旺向', '中性', `未查到${yun}运旺山旺向简表，无法粗判。`, sourceOf(ww, t.wangshanWangxiang, SRC.wangwang));
  } else if (hitWW) {
    score += 12;
    push('旺山旺向', '吉',
      `坐${shan}山${xiang ? '向' + xiang : ''}列于${yun}运旺山旺向文化简表（${wwList.join('、')}）；但玄空须按元运飞星盘核定，此为简化表。`,
      sourceOf(ww, t.wangshanWangxiang, SRC.wangwang));
  } else {
    score -= 6;
    push('旺山旺向', '中性',
      `坐${shan}山未在${yun}运旺山旺向文化简表（${wwList.join('、')}）之内；简表非完整清单，精确排盘另计，流派有异。`,
      sourceOf(ww, t.wangshanWangxiang, SRC.wangwang));
  }

  // 3) 零神正神：坐山宜正神、朝向宜零神
  const zl = zeroOf(t, yun);
  const shanFang = fangweiOfShan(shan);
  const xiangFang = fangweiOfShan(xiang);
  const zheng = zl && zl.正神;
  const ling = zl && zl.零神;
  if (!zl) {
    push('零神正神', '中性', `未查到${yun}运零神正神简表，无法粗判。`, sourceOf(zl, t.lingshenZhengling, SRC.zero));
  } else {
    const shanOnZheng = fangweiMatch(shanFang, zheng);
    const xiangOnLing = fangweiMatch(xiangFang, ling);
    if (shanOnZheng && xiangOnLing) {
      score += 10;
      push('零神正神', '吉',
        `坐山${shanFang || shan}当${yun}运正神、朝向${xiangFang || xiang}当零神，合「正神宜坐、零神宜向」通书口诀（文化简表）。`,
        sourceOf(zl, t.lingshenZhengling, SRC.zero));
    } else if (shanOnZheng || xiangOnLing) {
      push('零神正神', '中性',
        `坐山${shanFang || shan}、朝向${xiangFang || xiang}与${yun}运正神（${zheng}）/零神（${ling}）仅一项相合；零正随飞星与山水形势而变，流派有异。`,
        sourceOf(zl, t.lingshenZhengling, SRC.zero));
    } else {
      score -= 8;
      push('零神正神', '凶',
        `坐山${shanFang || shan}、朝向${xiangFang || xiang}未落在${yun}运正神（${zheng}）/零神（${ling}）通例，通书视为零神正神失位；此为文化粗判。`,
        sourceOf(zl, t.lingshenZhengling, SRC.zero));
    }
  }

  // 4) 兼向是否允许
  const jx = jianxiangOf(zuoshan, t);
  const allow = jx && Array.isArray(jx.allow) ? jx.allow : [];
  const forbid = jx && Array.isArray(jx.forbid) ? jx.forbid : [];
  if (!jx) {
    push('兼向', '中性', `兼向表未收录「${zuoshan}」，未作兼向判断；兼向涉及师承口传，流派有异。`, sourceOf(jx, t.jianxiang, SRC.jianxiang));
  } else if (opts.jianXiang && forbid.includes(normalizeShan(opts.jianXiang))) {
    score -= 10;
    push('兼向', '凶',
      `所拟兼向「${opts.jianXiang}」在兼向表中列为忌兼；${jx.note || ''}`,
      sourceOf(jx, t.jianxiang, SRC.jianxiang));
  } else if (opts.jianXiang && allow.includes(normalizeShan(opts.jianXiang))) {
    score += 4;
    push('兼向', '吉',
      `所拟兼向「${opts.jianXiang}」在兼向表允许之列；${jx.note || ''}`,
      sourceOf(jx, t.jianxiang, SRC.jianxiang));
  } else {
    const jxText = allow.length ? allow.join('、') : '无明确允许项';
    const fbText = forbid.length ? forbid.join('、') : '无';
    push('兼向', '中性',
      `${zuoshan}通例兼向：允许[${jxText}]、忌[${fbText}]。${jx.note || ''}兼向具体度数与吉凶各派不同，不作施工依据。`,
      sourceOf(jx, t.jianxiang, SRC.jianxiang));
  }

  // 日课凶煞仅作提示
  if (dayIsInauspicious(dayInfo)) {
    score -= 5;
    push('日课提示', '凶', '日课标记为凶日或带月破/日破等凶煞，方位分金之吉亦减；此为通书提示，不参与玄空排盘。', SRC.boundary);
  }

  score = Math.max(0, Math.min(100, score));
  const verdict = score >= 75 ? '吉' : score < 50 ? '凶' : '中性';
  const bad = points.filter((p) => p.verdict === '凶').map((p) => p.rule);
  const summary =
    `坐${shan}山${xiang ? '向' + xiang : ''}：${verdict}（${score}分，` +
    `${yun}运）。` +
    (bad.length ? '犯忌：' + bad.join('、') + '。' : '未见明显犯忌（通书粗判）。') +
    BOUNDARY + '。';

  return { verdict, score, points, summary, zuoshan: { shan, xiang }, yun, source: BOUNDARY };
}

export const Fenjin = {
  loadTables,
  fenjinOfShan,
  jianxiangOf,
  evaluateFenjin,
  wangwangOf,
  parseZuoshan
};

export default Fenjin;
