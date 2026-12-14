/**
 * liuren-jingduan.js — 大六壬课式精断引擎（ESM，纯函数）
 *
 * 依据《六壬大全》卷七·课经集一、卷八·课经集二（标点本，中华典藏网，2026-12-13 抓取）
 * 的课式定义、象曰、断语与应期，把 liuren.js 的简化课式名映射为标准课名，
 * 由 data/liuren-jingduan-tables.json 查表给出有典籍出处的精断。
 *
 * 【边界】本模块不修改 liuren.js 的任何排盘口径；课式取用流派极多，映射仅以
 * liuren 的 keShi.name 为索引，并结合 pan._keRelations / 四课上下五行作有限细分。
 * 所有断语为术数文化层展示，不作实战依据；原文待考，不编页码（仅标卷次）。
 */

/** 模块默认持有的精断表（由 loadData 注入） */
let DEFAULT_DATA = null;

/** 固定边界说明 */
const BOUNDARY = '据《六壬大全》课经集，术数文化层，各流派课式取用有异，原文待考，不作实战依据';

/** keShi.name → 标准课名映射（以 liuren 课式名为索引） */
const KE_MAP = {
  贼克: '元首',
  比用: '知一',
  涉害: '涉害',
  遥克: '遥克',
  昴星: '昴星',
  伏吟: '伏吟',
  反吟: '返吟',
  返吟: '返吟',
  别责: '别责',
  八专: '八专',
};

/** 取数据表（显式 tables > 注入表 > 抛错） */
function useData(tables) {
  const data = tables || DEFAULT_DATA;
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('尚未注入精断表，请先调用 loadData(data) 或向 jingduan 显式传入 tables');
  }
  const courses = data.courses || data;
  if (!courses || typeof courses !== 'object' || Array.isArray(courses)) {
    throw new TypeError('精断表格式不符：需含 courses 对象');
  }
  return courses;
}

/**
 * 注入/替换精断表（前端 fetch 后传入；返回所注入的数据，便于链式调用）
 */
export function loadData(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new TypeError('loadData: 需传入精断表数据对象');
  }
  DEFAULT_DATA = data;
  return DEFAULT_DATA;
}

/** 名称归一：去空格、去「课」后缀，便于别名查找 */
function normalizeName(name) {
  return String(name == null ? '' : name).trim().replace(/课$/, '');
}

/** 从表内按标准课名或别名找到条目，返回 {course, row}；未找到返回 null */
function findCourse(courses, courseName) {
  const name = normalizeName(courseName);
  if (!name) return null;
  if (Object.prototype.hasOwnProperty.call(courses, name)) {
    return { course: name, row: courses[name] };
  }
  const keys = Object.keys(courses);
  for (const key of keys) {
    const row = courses[key];
    const aliases = Array.isArray(row && row.alias) ? row.alias.map(normalizeName) : [];
    if (normalizeName(key) === name || aliases.includes(name)) return { course: key, row };
  }
  return null;
}

/** 判断上下神的相克关系：上克下为「克」，下克上为「贼」 */
function keOf(up, down, tables) {
  const wx = tables && Array.isArray(tables.dizhi) ? tables.dizhi : null;
  const el = (z) => {
    const row = wx && wx.find((r) => r && r.zhi === z);
    if (row && row.wuxing) return row.wuxing;
    return ({ 子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火', 午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水' })[z] || '';
  };
  const u = el(up), d = el(down);
  const KE = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
  if (!u || !d) return null;
  if (KE[u] === d) return '克';
  if (KE[d] === u) return '贼';
  return null;
}

/** 取四课数组：兼容 {一课:[上,下],...} 或数组形态 */
function siKeArray(pan) {
  const sk = pan && pan.siKe;
  if (!sk) return [];
  const keys = ['一课', '二课', '三课', '四课'];
  if (Array.isArray(sk)) return sk.filter((ke) => Array.isArray(ke) && ke.length >= 2);
  return keys.map((k) => sk[k]).filter((ke) => Array.isArray(ke) && ke.length >= 2);
}

/**
 * 把 liuren 的 keShi.name 映射为标准课名。
 * @param {string} liurenKeShiName paipan 返回的 keShi.name
 * @param {object} pan paipan 返回的盘（可选，用于有限细分）
 * @returns {{course:string, confidence:'高'|'中'|'低', note:string}}
 */
export function mapKeShi(liurenKeShiName, pan) {
  const name = normalizeName(liurenKeShiName);
  const mapped = KE_MAP[name] || null;
  const basePan = pan || {};
  if (mapped) {
    if (name === '贼克') {
      // liuren.js 对「贼」（下克上）与「克」（上克下）未显式区分课式名，
      // 仅在 pan._keRelations 中留有线索；能读到时才细分，否则以元首为索引并声明。
      const rels = Array.isArray(basePan._keRelations) ? basePan._keRelations : [];
      const zei = rels.find((r) => r && r.关系 === '贼');
      const ke = rels.find((r) => r && r.关系 === '克');
      const onlyZe = zei && !ke;
      const onlyKe = ke && !zei;
      let course = '元首';
      let confidence = '中';
      let note = '元首/重审细分须看四课上下关系，本模块以 liuren 课式名为索引（贼克→元首），精确细分待考。';
      if (onlyZe) {
        course = '重审';
        confidence = '低';
        note = 'pan._keRelations 仅见「下贼上」，据《六壬大全》「一下贼上为重审」暂判重审；但 liuren 课式名为「贼克」未细分，元首/重审精确细分须看四课上下关系，本模块以 liuren 课式名为索引，精确细分待考。';
      } else if (onlyKe) {
        course = '元首';
        confidence = '低';
        note = 'pan._keRelations 仅见「上克下」，据《六壬大全》「一上克下为元首」暂判元首；但 liuren 课式名为「贼克」未细分，元首/重审精确细分须看四课上下关系，本模块以 liuren 课式名为索引，精确细分待考。';
      }
      return { course, confidence, note };
    }
    if (mapped === '返吟') {
      return {
        course: '返吟',
        confidence: '高',
        note: 'liuren 课式名「反吟」即《六壬大全》返吟课（十二神各居冲位），用字归一为返吟。',
      };
    }
    return {
      course: mapped,
      confidence: '高',
      note: `由 liuren 课式名「${name}」映射为《六壬大全》标准课名「${mapped}」；九宗课取用各派有异，仅以课式名为索引。`,
    };
  }

  // liuren 未识别别责/八专：尝试从盘面迹象低置信推断，否则返回「未定」
  const day = basePan._dayGan || (basePan.dayGanZhi || '').charAt(0);
  const zhi = basePan._dayZhi || (basePan.dayGanZhi || '').charAt(1);
  const baZhuanDays = ['甲寅', '庚申', '己未', '丁未', '癸丑'];
  const isBaZhuan = day && zhi && baZhuanDays.includes(`${day}${zhi}`);
  const kes = siKeArray(basePan);
  const sk = basePan.siKe || {};
  const ke1 = Array.isArray(sk['一课']) ? sk['一课'] : null;
  const ke2 = Array.isArray(sk['二课']) ? sk['二课'] : null;
  const ke3 = Array.isArray(sk['三课']) ? sk['三课'] : null;
  const ke4 = Array.isArray(sk['四课']) ? sk['四课'] : null;
  const hasDup = !!ke1 && !!ke2 && !!ke3 && !!ke4
    && ke1[1] === ke3[1]
    && ke2[1] === ke4[1]
    && ke1[0] === ke3[0]
    && ke2[0] === ke4[0];
  const noKe = kes.length >= 3 && kes.every((ke) => !keOf(ke[0], ke[1], basePan.tables));

  if (isBaZhuan && noKe) {
    return {
      course: '八专',
      confidence: '低',
      note: `liuren 课式名「${name || '未定'}」未识别八专；但日柱${day}${zhi}为八专日且四课无克，据《六壬大全》八专定义低置信推断。liuren 排盘未显式识别八专，须核对原文与各派取用。`,
    };
  }
  if (noKe && !isBaZhuan) {
    return {
      course: '别责',
      confidence: '低',
      note: `liuren 课式名「${name || '未定'}」未识别别责；但四课无克，据《六壬大全》「三课无克，别取一神为用」低置信推断。须核对四课是否不备与各派取用。`,
    };
  }
  return {
    course: '未定',
    confidence: '低',
    note: `liuren 课式名「${name || '未定'}」不在九宗课映射表内，且盘面无明确别责/八专迹象（别责须四课不备无克、八专须干支同位无克），无法定课；原文待考，各流派有异。`,
  };
}

/**
 * 给定 liuren paipan 结果，查表给出精断。
 * @param {object} pan paipan 返回的盘
 * @param {object} tables 可选，显式精断表
 * @returns {{course,alias,verdict,xiang,detail,timing,caveat,source,boundary,note}}
 */
export function jingduan(pan, tables) {
  if (!pan || typeof pan !== 'object') throw new TypeError('jingduan: 需传入 paipan 返回的盘');
  const courses = useData(tables);
  const mapped = mapKeShi(pan.keShi && pan.keShi.name, pan);
  const hit = findCourse(courses, mapped.course);
  if (!hit) {
    return {
      course: mapped.course,
      alias: [],
      verdict: '未定',
      xiang: '—',
      detail: '精断表中未收录该课名，无法给出典籍断语。',
      timing: '—',
      caveat: '课名不在表内，须核对原文。',
      source: '—',
      boundary: BOUNDARY,
      note: mapped.note,
    };
  }
  const row = hit.row || {};
  const note = [
    `课式映射：liuren「${(pan.keShi && pan.keShi.name) || '未定'}」→《六壬大全》「${hit.course}」（置信${mapped.confidence}）。${mapped.note}`,
    `盘面：日干支 ${pan.dayGanZhi || '—'}，时干支 ${pan.hourGanZhi || '—'}；三传 初「${(pan.sanChuan && pan.sanChuan['初']) || '—'}」中「${(pan.sanChuan && pan.sanChuan['中']) || '—'}」末「${(pan.sanChuan && pan.sanChuan['末']) || '—'}」。`,
    '以上断语、应期据《六壬大全》课经集摘录要点并压缩，非逐字全文；术数文化层参考，不作实战依据。',
  ].join('');
  return {
    course: hit.course,
    alias: Array.isArray(row.alias) ? [...row.alias] : [],
    verdict: row.verdict || '—',
    xiang: row.xiang || '—',
    detail: row.detail || '—',
    timing: row.timing || '—',
    caveat: row.caveat || '—',
    source: row.source || '《六壬大全》课经集（卷次待考）',
    boundary: BOUNDARY,
    note,
  };
}

/** 全部课名清单（按表内顺序） */
export function listCourses() {
  return Object.keys(useData());
}

/** 固定边界说明 */
export function boundaryNote() {
  return BOUNDARY;
}

/* ---------- 《毕法赋》一百法（事类断法索引） ---------- */
let BIFA = null;
/** 注入《毕法赋》数据（data/bifa-100.json） */
export function loadBifa(data) { BIFA = data || null; return BIFA; }
/** 按条次或关键词查毕法 */
export function bifaOf(query) {
  if (!BIFA) return { total: 0, laws: [], note: '《毕法赋》数据未加载' };
  const list = BIFA.laws || [];
  let found;
  if (typeof query === 'number') found = list.filter((x) => x.n === query);
  else if (query == null || query === '') found = list;
  else {
    const q = String(query);
    found = list.filter((x) => x.text.includes(q) || (x.note || '').includes(q) || x.category === q);
  }
  return { total: found.length, laws: found, source: BIFA._source, note: found.length ? '' : '未命中，试按条次（1-100）、关键词或类别（官禄/财帛/婚姻/疾病/词讼等）查询' };
}
/** 按类别列出毕法 */
export function bifaCategories() {
  if (!BIFA) return [];
  const m = {};
  for (const l of BIFA.laws || []) (m[l.category] ||= []).push({ n: l.n, text: l.text });
  return Object.entries(m).map(([category, laws]) => ({ category, count: laws.length, laws }));
}

export const LiurenJingduan = {
  loadData,
  mapKeShi,
  jingduan,
  listCourses,
  boundaryNote,
  loadBifa,
  bifaOf,
  bifaCategories,
};

export default LiurenJingduan;
