/**
 * qizheng-app.js — 七政四余「到山到向」择日应用模块（纯函数 ESM，零 DOM）
 *
 * 【范围】把 ephemeris.positionsAt() 给出的七政四余真实推步黄经，按
 * 「冬至270°起子山、每15°顺行一山」的同一口径配到二十四山/方位，
 * 给出「到山 / 到向 / 三合 / 六合」关系与择日吉凶参考。
 *
 * 【只读依赖】仅 import ephemeris.js；不改 qizheng.js / taiyang.js / ephemeris.js。
 *
 * 【诚实边界】天体位置来自低精度推步；吉凶论断属择日文化层，流派有异、
 * 原文待考，不作权威依据。每条判断均带 source 标注。
 */

import { positionsAt } from './ephemeris.js';

/** 二十四山顺序（与 taiyang.js 同口径：冬至270°子山起，每15°顺行一山） */
const ERSHI_SI_SHAN = [
  '子', '癸', '丑', '艮', '寅', '甲', '卯', '乙', '辰', '巽', '巳', '丙',
  '午', '丁', '未', '坤', '申', '庚', '酉', '辛', '戌', '乾', '亥', '壬'
];

/** 二十四山对应方位（与 data/fangwei-tables.json direction 字段同口径） */
const FANG = [
  '正北', '北', '东北偏北', '东北', '东北偏东', '东', '正东', '东', '东南偏东', '东南', '东南偏南', '南',
  '正南', '南', '西南偏南', '西南', '西南偏西', '西', '正西', '西', '西北偏西', '西北', '西北偏北', '北'
];

/** 罗盘九宫数：正北坎一、西南坤二、正东震三、东南巽四、中五、西北乾六、正西兑七、东北艮八、正南离九 */
const GONG_BY_FANG = {
  '正北': 1, '北': 1,
  '西南': 2, '西南偏南': 2, '西南偏西': 2,
  '正东': 3, '东': 3, '东北偏东': 3,
  '东南': 4, '东南偏东': 4, '东南偏南': 4,
  '西北': 6, '西北偏北': 6, '西北偏西': 6,
  '正西': 7, '西': 7,
  '东北': 8, '东北偏北': 8,
  '正南': 9, '南': 9
};

/** 十二地支三合局（局名、成员、五行） */
const SANHE_GROUPS = [
  { name: '申子辰', members: ['申', '子', '辰'], element: '水' },
  { name: '寅午戌', members: ['寅', '午', '戌'], element: '火' },
  { name: '巳酉丑', members: ['巳', '酉', '丑'], element: '金' },
  { name: '亥卯未', members: ['亥', '卯', '未'], element: '木' }
];

/** 十二地支六合（相合支对，合化五行） */
const LIUHE_PAIRS = [
  { a: '子', b: '丑', element: '土' },
  { a: '寅', b: '亥', element: '木' },
  { a: '卯', b: '戌', element: '火' },
  { a: '辰', b: '酉', element: '金' },
  { a: '巳', b: '申', element: '水' },
  { a: '午', b: '未', element: '土' }
];

/** 各天体中文名、性情（吉凶为民俗文化层口径，非科学实证） */
const BODY_INFO = {
  sun:     { name: '太阳', nature: '吉神之首（众阳之宗）', kind: 'auspicious' },
  moon:    { name: '太阴（月亮）', nature: '吉神（力量次于太阳）', kind: 'auspicious' },
  mercury: { name: '水星（辰星）', nature: '中性（流动、智慧）', kind: 'neutral' },
  venus:   { name: '金星（太白）', nature: '吉神（收敛、财帛）', kind: 'auspicious' },
  mars:    { name: '火星（荧惑）', nature: '凶星（刚烈、争斗）', kind: 'inauspicious' },
  jupiter: { name: '木星（岁星）', nature: '吉神（生发、长养）', kind: 'auspicious' },
  saturn:  { name: '土星（镇星）', nature: '凶星（厚重、沉滞）', kind: 'inauspicious' },
  rahu:    { name: '罗睺', nature: '凶煞（黄白升交点，主凶厄）', kind: 'inauspicious' },
  ketu:    { name: '计都', nature: '凶煞（黄白降交点，主孤寡）', kind: 'inauspicious' },
  apogee:  { name: '月孛', nature: '凶煞（月亮远地点，主暗昧损耗）', kind: 'inauspicious' },
  ziqi:    { name: '紫气', nature: '虚构点，传统视为祥瑞，中性偏吉', kind: 'fictional' }
};

/** 内置默认说明（无表注入时兜底；不编造权威出处） */
const BUILTIN_NOTES = {
  sun:     '太阳为众阳之宗，到山到向传统视为吉神照临，诸煞皆避（原文待考，流派有异）。',
  moon:    '太阴（月亮）到山到向为次级吉应，力量次于太阳（原文待考，流派有异）。',
  mercury: '水星主流动智慧，到山到向吉凶不显，按中性处理（原文待考，流派有异）。',
  venus:   '金星（太白）主收敛财帛，到山到向传统视为吉神照临（原文待考，流派有异）。',
  mars:    '火星（荧惑）性刚烈，临山传统视为凶星照临，宜谨慎（原文待考，流派有异）。',
  jupiter: '木星（岁星）主生发长养，到山到向传统视为吉神照临（原文待考，流派有异）。',
  saturn:  '土星（镇星）性沉滞，临山传统视为凶星照临，宜谨慎（原文待考，流派有异）。',
  rahu:    '罗睺为黄白升交点、四余凶煞，临山传统视为凶（原文待考，流派有异）。',
  ketu:    '计都为黄白降交点、四余凶煞，临山传统视为凶（原文待考，流派有异）。',
  apogee:  '月孛为月亮远地点、四余凶煞，临山传统视为凶（原文待考，流派有异）。',
  ziqi:    '紫气为虚构点（非现代天文学实体），传统视为祥瑞之气，按中性偏吉处理；各书起点与周期互异，原文待考。'
};

const SOURCE_CULTURE = '七政四余择日文化层（民俗参考，流派有异）';
const SOURCE_EPHEMERIS = '七政四余推步·ephemeris（低精度近似，非权威星历）';
const SOURCE_SHAN = '太阳到山到向同口径配二十四山（冬至270°起子山、每15°一山）';

/** 由 loadTables 注入的说明表（可为 qizheng-siyu.json 或自定义 {notes:{...}}） */
let INJECTED_TABLES = null;

/** 注入/替换吉凶说明表；无表时用内置默认说明。返回注入的表，便于链式调用。 */
export function loadTables(tables) {
  if (tables == null) {
    INJECTED_TABLES = null;
    return null;
  }
  if (typeof tables !== 'object' || Array.isArray(tables)) {
    throw new TypeError('loadTables: 需传入对象（qizheng-siyu.json 或 {notes:{...}}）');
  }
  INJECTED_TABLES = tables;
  return tables;
}

/** 归一黄经到 [0,360)；非有限数返回 null */
function normalizeLongitude(longitude) {
  const lam = Number(longitude);
  if (!Number.isFinite(lam)) return null;
  return ((lam % 360) + 360) % 360;
}

/** 由说明表取某天体注明（兼容 {notes:{body:...}}、{qizheng:[],siyu:[]} 与直接 {body:...}） */
function noteOf(body, tables) {
  const t = tables || INJECTED_TABLES;
  if (!t || typeof t !== 'object') return BUILTIN_NOTES[body] || '';
  const notes = (t.notes && typeof t.notes === 'object') ? t.notes : t;
  let note = typeof notes[body] === 'string' ? notes[body] : '';
  if (!note) {
    const name = BODY_INFO[body] && BODY_INFO[body].name;
    const all = [].concat(
      Array.isArray(t.qizheng) ? t.qizheng : [],
      Array.isArray(t.siyu) ? t.siyu : []
    );
    const row = all.find((r) => r && (r.name === name || (name && name.indexOf(r.name) === 0)));
    if (row) note = row.note || row.nature || row.meaning || '';
  }
  return note || BUILTIN_NOTES[body] || '';
}

/** 取说明来源：注入表条目带 source 时用之，否则统一文化层来源 */
function sourceOf(body, tables) {
  const t = tables || INJECTED_TABLES;
  if (!t || typeof t !== 'object') return SOURCE_CULTURE;
  const name = BODY_INFO[body] && BODY_INFO[body].name;
  const all = [].concat(
    Array.isArray(t.qizheng) ? t.qizheng : [],
    Array.isArray(t.siyu) ? t.siyu : []
  );
  const row = all.find((r) => r && (r.name === name || (name && name.indexOf(r.name) === 0)));
  return (row && typeof row.source === 'string' && row.source) ? row.source : SOURCE_CULTURE;
}

/**
 * 由黄经配二十四山（与太阳同口径：冬至270°起子山，每15°顺行一山）。
 * @param {number} longitude 黄经（度，0-360）
 * @returns {{shan:string, gong:number, fang:string, degree:number}}
 */
export function longitudeToShan(longitude) {
  const lam = normalizeLongitude(longitude);
  if (lam === null) throw new TypeError('longitudeToShan: longitude 须为有限数（度）');
  const idx = Math.floor((((lam - 270) % 360) + 360) % 360 / 15);
  return {
    shan: ERSHI_SI_SHAN[idx],
    gong: GONG_BY_FANG[FANG[idx]],
    fang: FANG[idx],
    degree: lam
  };
}

/**
 * 单个天体配山（含中文名、性情、民俗说明）。
 * @param {string} body 天体键（sun/moon/mercury/venus/mars/jupiter/saturn/rahu/ketu/apogee/ziqi）
 * @param {number} longitude 该天体黄经
 * @returns {{body:string, name:string, shan:string, gong:number, fang:string, nature:string, note:string}}
 */
export function celestialToShan(body, longitude) {
  const info = BODY_INFO[body] || { name: String(body), nature: '未登记天体，按中性处理', kind: 'neutral' };
  const pos = longitudeToShan(longitude);
  return {
    body,
    name: info.name,
    shan: pos.shan,
    gong: pos.gong,
    fang: pos.fang,
    nature: info.nature,
    note: noteOf(body)
  };
}

/** 解析坐山为山名主干：「子山午向」→ 子，「子」→ 子；识别二十四山全名 */
function shanKey(input) {
  if (typeof input !== 'string') return '';
  const s = input.trim();
  if (!s) return '';
  const hit = ERSHI_SI_SHAN.find((x) => s === x || s === x + '山');
  if (hit) return hit;
  const m = s.match(/^([\u4e00-\u9fa5])山/);
  if (m && ERSHI_SI_SHAN.includes(m[1])) return m[1];
  return '';
}

/** 山名主干 → 地支（取该山所属地支；天元山即本身，人元/地元山取同宫地支） */
function shanToZhi(shan) {
  const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  if (ZHI.includes(shan)) return shan;
  if (shan === '癸' || shan === '壬') return '子';
  if (shan === '艮') return '丑';
  if (shan === '甲' || shan === '乙') return '卯';
  if (shan === '巽') return '辰';
  if (shan === '丙' || shan === '丁') return '午';
  if (shan === '坤') return '未';
  if (shan === '庚' || shan === '辛') return '酉';
  if (shan === '乾') return '戌';
  return '';
}

/** 判断某天体与坐山的关系：到山 / 到向 / 三合 / 六合（取最强一档） */
function relationOf(bodyShan, targetShan) {
  if (!bodyShan || !targetShan) return null;
  if (bodyShan === targetShan) return { relation: '到山', note: `临坐山${targetShan}山，为「到山」。` };
  const i = ERSHI_SI_SHAN.indexOf(bodyShan);
  const dui = i >= 0 ? ERSHI_SI_SHAN[(i + 12) % 24] : '';
  if (dui === targetShan) return { relation: '到向', note: `临坐山${targetShan}山之向首（${bodyShan}山），为「到向」。` };
  const bz = shanToZhi(bodyShan);
  const tz = shanToZhi(targetShan);
  if (bz && tz && bz !== tz) {
    const sanhe = SANHE_GROUPS.find((g) => g.members.includes(bz) && g.members.includes(tz));
    if (sanhe) return { relation: '三合', note: `${bz}与${tz}同属${sanhe.name}${sanhe.element}局，为三合关系（吉神三合助力、凶星三合增凶，流派有异）。` };
    const liuhe = LIUHE_PAIRS.find((p) => (p.a === bz && p.b === tz) || (p.b === bz && p.a === tz));
    if (liuhe) return { relation: '六合', note: `${bz}与${tz}相合（${liuhe.element}局），为六合关系（合化为吉或助凶，流派有异）。` };
  }
  return null;
}

/**
 * 哪些天体到/临某山。
 * @param {object} positions positionsAt() 的返回值（键→黄经）
 * @param {string} targetShan 坐山（如「子山午向」「子」）
 * @returns {Array<{body,name,relation,note}>}
 */
export function daoshanBodies(positions, targetShan) {
  const shan = shanKey(targetShan);
  const out = [];
  if (!positions || typeof positions !== 'object') return out;
  for (const body of Object.keys(BODY_INFO)) {
    const lam = positions[body];
    if (lam == null) continue;
    let lon;
    try { lon = normalizeLongitude(lam); } catch (_) { continue; }
    if (lon === null) continue;
    const mapped = longitudeToShan(lon);
    const rel = relationOf(mapped.shan, shan);
    if (!rel) continue;
    out.push({
      body,
      name: BODY_INFO[body].name,
      shan: mapped.shan,
      gong: mapped.gong,
      fang: mapped.fang,
      longitude: lon,
      relation: rel.relation,
      note: rel.note + noteOf(body),
      source: sourceOf(body)
    });
  }
  return out;
}

/** 边界说明（明确文化层、流派有异、低精度推步、不作权威依据） */
export function boundaryNote() {
  return '七政四余到山到向为择日文化层应用，吉凶论断流派有异、原文待考，天体位置来自低精度推步，不作权威依据。';
}

/**
 * 综合评估七政四余到山到向。
 * @param {object} positions positionsAt() 返回值（键→黄经）
 * @param {string} zuoshan 坐山（如「子山午向」）
 * @param {object} options 可选 {tables?:object}（显式说明表）
 * @returns {{score:number, verdict:string, points:Array, summary:string, boundary:string}}
 */
export function evaluateQizhengApp(positions, zuoshan, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const t = opts.tables || INJECTED_TABLES;
  const boundary = boundaryNote();
  const points = [];
  const shan = shanKey(zuoshan);
  const push = (body, rule, verdict, note, source) => {
    points.push({ body, rule, verdict, note, source: source || SOURCE_CULTURE });
  };

  if (!shan) {
    push('parse', '坐山解析', '中性', `坐山「${String(zuoshan || '（空）')}」无法解析为二十四山，无法判断到山到向。${boundary}`, SOURCE_SHAN);
  }
  if (!positions || typeof positions !== 'object') {
    push('positions', '天体位置', '中性', `未提供七政四余黄经（可用 ephemeris.positionsAt 取得）。${boundary}`, SOURCE_EPHEMERIS);
    return finalize(points, boundary, shan, 50);
  }

  let score = 50; // 基准（中性）
  for (const body of Object.keys(BODY_INFO)) {
    const lam = positions[body];
    if (lam == null) continue;
    let lon;
    try { lon = normalizeLongitude(lam); } catch (_) { continue; }
    if (lon === null) continue;
    const mapped = longitudeToShan(lon);
    const info = BODY_INFO[body];
    const rel = relationOf(mapped.shan, shan);
    const dv = rel ? rel.relation : '未到山向';
    const relText = rel ? rel.note : `黄经${lon.toFixed(2)}°配${mapped.shan}山（${mapped.fang}），与坐山${shan || '（未识别）'}无到山/到向/三合/六合关系。`;
    let verdict = '中性';
    let delta = 0;

    if (info.kind === 'auspicious') {
      if (rel && (rel.relation === '到山' || rel.relation === '到向')) {
        verdict = '吉'; delta = body === 'sun' ? 12 : 8;
      } else if (rel && (rel.relation === '三合' || rel.relation === '六合')) {
        verdict = '吉'; delta = 3;
      }
    } else if (info.kind === 'inauspicious') {
      if (rel && rel.relation === '到山') {
        verdict = '凶'; delta = -8;
      } else if (rel && rel.relation === '到向') {
        verdict = '凶'; delta = -4;
      } else if (rel && (rel.relation === '三合' || rel.relation === '六合')) {
        verdict = '凶'; delta = -2;
      }
    } else if (info.kind === 'fictional') {
      verdict = rel && (rel.relation === '到山' || rel.relation === '到向') ? '中性偏吉' : '中性';
      delta = verdict === '中性偏吉' ? 2 : 0;
    }

    score += delta;
    push(body, `${info.name}·${dv}`, verdict,
      `${mapped.shan}山（${mapped.fang}、${mapped.gong}宫）黄经${lon.toFixed(2)}°。${relText}${noteOf(body, t)} ${SOURCE_EPHEMERIS} ${boundary}`,
      sourceOf(body, t));
  }

  return finalize(points, boundary, shan, score);
}

/** 汇总得分与结论 */
function finalize(points, boundary, shan, score = 50) {
  const s = Math.max(0, Math.min(100, Math.round(Number.isFinite(score) ? score : 50)));
  const verdict = s >= 78 ? '大吉' : s >= 66 ? '吉' : s >= 45 ? '中性' : s >= 32 ? '慎用' : '凶';
  const hits = points.filter((p) => p.body !== 'parse' && p.body !== 'positions' && !/未到山向/.test(p.rule || ''));
  const summary = `${shan || '未指定坐山'}：七政到山到向综合「${verdict}」（${s}分），${hits.length ? '命中' + hits.map((p) => p.rule).slice(0, 3).join('、') : '未见显著到山到向'}。${boundary}`;
  return { score: s, verdict, points, summary, boundary, hits };
}

export const QizhengApp = {
  loadTables,
  longitudeToShan,
  celestialToShan,
  daoshanBodies,
  evaluateQizhengApp,
  boundaryNote
};

export default QizhengApp;
