/**
 * compass.js — 罗盘模拟器（纯函数，无 DOM / 无副作用）
 *
 * 输入 0-360° 方位角，输出所属二十四山、分金、兼向、出卦等文化层判断。
 * 数据由 data/fangwei-tables.json（ershisiShan）与 data/fenjin-tables.json
 * （fenjin120 / jianxiang）提供，前端 fetch 后通过 loadTables({fangwei, fenjin})
 * 注入；所有函数均可显式传入 tables（便于测试与多表替换）。
 *
 * 【诚实边界】罗盘度数与兼向出卦涉及师承口传与罗盘实测精度，本模拟器仅作
 * 文化层演示，不作施工依据。每条结论都带 note / source 标注，不编页码、
 * 不宣称权威。
 *
 * 【三盘口径·据《协纪辨方书》卷二·本原二校核】罗盘有三针（三盘）：
 *   - 正针：二十四山之正位，本模块 SHAN_ORDER 与 fenjin120 用的是正针口径（定向用之）；
 *   - 中针：子位在正针壬子之间、比正针先半位，配双山五行，地理家格龙用之；
 *   - 缝针：子位在正针子癸之间、比正针后半位，配三合五行，消砂纳水用之。
 *   中针/缝针与正针各差半位，不可混用。本模块只模拟「正针」一层，
 *   不作中针/缝针格龙消砂，亦不作分金吉凶裁决（分金配属流派有异）。
 */

const BOUNDARY = '罗盘度数与兼向出卦涉及师承口传与罗盘实测精度，本模拟器为文化层演示，不作施工依据';

/** 二十四山顺时针次序（子山中心 0°，此后每 15° 一山） */
const SHAN_ORDER = [
  '子', '癸', '丑', '艮', '寅', '甲', '卯', '乙', '辰', '巽', '巳', '丙',
  '午', '丁', '未', '坤', '申', '庚', '酉', '辛', '戌', '乾', '亥', '壬'
];

/** 八卦宫归属：每卦辖地元/天元/人元三山 */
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

/** 模块默认持有的数据表（由 loadTables 注入） */
let DEFAULT_TABLES = null;

/**
 * 注入数据表。接受 {fangwei, fenjin}，亦可接受单份合并表；返回规范化后的表。
 * 规范化后同时提供 ershisiShan / fenjin120 / jianxiang 三种取数口径。
 */
export function loadTables(tables) {
  if (!tables || typeof tables !== 'object') throw new TypeError('loadTables: 需传入数据表对象');
  const fangwei = tables.fangwei || tables;
  const fenjin = tables.fenjin || tables;
  DEFAULT_TABLES = {
    ...tables,
    fangwei,
    fenjin,
    ershisiShan: Array.isArray(fangwei.ershisiShan) ? fangwei.ershisiShan : tables.ershisiShan,
    fenjin120: Array.isArray(fenjin.fenjin120) ? fenjin.fenjin120 : tables.fenjin120,
    jianxiang: (fenjin.jianxiang && typeof fenjin.jianxiang === 'object')
      ? fenjin.jianxiang : tables.jianxiang
  };
  return DEFAULT_TABLES;
}

/** 取得本次调用使用的数据表：显式 tables > 已注入表 > 抛错提示 */
function useTables(tables) {
  if (tables && typeof tables === 'object' && (tables.fangwei || tables.fenjin || tables.ershisiShan || tables.fenjin120)) {
    return loadTables(tables); // 显式传入时按同一口径规范化，不污染默认表
  }
  const t = tables || DEFAULT_TABLES;
  if (!t || typeof t !== 'object') {
    throw new Error('尚未注入数据表，请先调用 loadTables({fangwei, fenjin}) 或向函数显式传入 tables');
  }
  return t;
}

/** 规范化山名：接受「子山」「子」，返回单字「子」 */
function normalizeShan(x) {
  if (typeof x !== 'string') return null;
  const s = x.trim().replace(/山$/, '');
  return s || null;
}

/** 取某山下辖的 5 个分金列表（原条目） */
function fenjinListOf(t, shan) {
  const key = normalizeShan(shan);
  if (!key || !Array.isArray(t.fenjin120)) return [];
  const row = t.fenjin120.find((s) => normalizeShan(s && s.shan) === key);
  return row && Array.isArray(row.fenjin) ? row.fenjin : [];
}

/** 取某山在 ershisiShan 表中的条目（含 direction / degrees / group） */
function shanRowOf(t, shan) {
  const key = normalizeShan(shan);
  if (!key || !Array.isArray(t.ershisiShan)) return null;
  return t.ershisiShan.find((s) => s && (normalizeShan(s.name) === key || s.zhi === key && !s.tianGan)) || null;
}

/** 由山名查八卦宫名（坎/艮/震/巽/离/坤/兑/乾），用于出卦/同宫判断 */
function gongOfShan(t, shan) {
  const key = normalizeShan(shan);
  if (!key) return null;
  return GUA_BY_SHAN[key] || null;
}

/** 将方位角归一到 [0, 360) */
function normalizeDegree(degree) {
  const n = Number(degree);
  if (!Number.isFinite(n)) throw new TypeError('degree 必须为有限数值');
  return ((n % 360) + 360) % 360;
}

/** 山中心角：子 0°，顺时针每 15° */
function centerOfShan(shan) {
  const i = SHAN_ORDER.indexOf(normalizeShan(shan));
  return i < 0 ? null : i * 15;
}

/** 山「前」一格：方位角更小的一侧（逆时针相邻山） */
function prevShan(shan) {
  const i = SHAN_ORDER.indexOf(normalizeShan(shan));
  return i < 0 ? null : SHAN_ORDER[(i + 23) % 24];
}

/** 山「后」一格：方位角更大的一侧（顺时针相邻山） */
function nextShan(shan) {
  const i = SHAN_ORDER.indexOf(normalizeShan(shan));
  return i < 0 ? null : SHAN_ORDER[(i + 1) % 24];
}

/**
 * shanOfDegree(degree, tables)
 * 由 0-360° 方位角判断所属二十四山。
 * 子山中心 0°，范围 352.5-7.5；顺时针每 15° 一山。
 * 返回 {shan, gong, direction, degrees, range, note}。
 */
export function shanOfDegree(degree, tables) {
  const t = useTables(tables);
  const deg = normalizeDegree(degree);
  const index = Math.round(deg / 15) % 24; // 最近的山中心
  const shan = SHAN_ORDER[index];
  const row = shanRowOf(t, shan);
  const degrees = row && row.degrees ? row.degrees : (() => {
    const c = index * 15;
    const lo = ((c - 7.5) + 360) % 360;
    const hi = (c + 7.5) % 360;
    return `${lo}-${hi}`;
  })();
  return {
    shan,
    gong: gongOfShan(t, shan),
    direction: (row && row.direction) || null,
    degrees,
    range: degrees,
    note: `方位角 ${deg}° 落在${shan}山（${degrees}°）；${BOUNDARY}`
  };
}

/**
 * fenjinOfDegree(degree, shan, tables)
 * 由度数在山内的位置定分金：每山 15° 分 5 格、每格 3°。
 * 兼容子山「358.5-1.5」跨 0° 的表示。
 * 返回 {fenjin:{name,ganzhi,degrees}, index, note}。
 */
export function fenjinOfDegree(degree, shan, tables) {
  const t = useTables(tables);
  const deg = normalizeDegree(degree);
  const key = normalizeShan(shan);
  if (!key) throw new TypeError('fenjinOfDegree: shan 不能为空');
  const center = centerOfShan(key);
  if (center == null) throw new TypeError('fenjinOfDegree: 未知山名 ' + shan);

  // 度数相对山中心的偏移，折算到 [-7.5, 7.5)
  let offset = deg - center;
  if (offset >= 180) offset -= 360;
  if (offset < -180) offset += 360;
  if (offset < -7.5 || offset >= 7.5) {
    return { fenjin: null, index: -1, note: `方位角 ${deg}° 不在${key}山范围内；${BOUNDARY}` };
  }
  const index = Math.min(4, Math.floor((offset + 7.5) / 3)); // 0-4
  const list = fenjinListOf(t, key);
  const raw = list[index] || null;
  const fenjin = raw
    ? { name: raw.name || null, ganzhi: raw.ganzhi || null, degrees: raw.degrees || null }
    : null;
  const note = fenjin
    ? `度数 ${deg}° 位于${key}山第 ${index + 1} 格分金「${fenjin.name}」（${fenjin.degrees}°）；分金配属流派有异，${BOUNDARY}`
    : `未在数据表找到${key}山第 ${index + 1} 格分金；${BOUNDARY}`;
  return { fenjin, index, note };
}

/**
 * jianxiangOfDegree(degree, shan, tables)
 * 兼向判断：度数在该山前/后 3° 内为兼向（兼前一山或后一山），中间 9° 为下卦正位。
 * 「前」= 方位角更小一侧（兼 prevShan），「后」= 方位角更大一侧（兼 nextShan）。
 * 返回 {isJian, jianShan, note}。
 */
export function jianxiangOfDegree(degree, shan, tables) {
  const t = useTables(tables); // 保留 tables 参数以兼容显式注入
  const deg = normalizeDegree(degree);
  const key = normalizeShan(shan);
  if (!key) throw new TypeError('jianxiangOfDegree: shan 不能为空');
  const center = centerOfShan(key);
  if (center == null) throw new TypeError('jianxiangOfDegree: 未知山名 ' + shan);

  let offset = deg - center;
  if (offset >= 180) offset -= 360;
  if (offset < -180) offset += 360;
  if (offset < -7.5 || offset >= 7.5) {
    return { isJian: false, jianShan: null, note: `方位角 ${deg}° 不在${key}山范围内；${BOUNDARY}` };
  }

  if (offset < -4.5) {
    const jianShan = prevShan(key); // 前段 3°（-7.5 ~ -4.5）兼前一山
    return {
      isJian: true,
      jianShan,
      note: `${key}山前段（${((center - 7.5) + 360) % 360}°-${((center - 4.5) + 360) % 360}°）兼${jianShan}山；${BOUNDARY}`
    };
  }
  if (offset >= 4.5) {
    const jianShan = nextShan(key); // 后段 3°（4.5 ~ 7.5）兼后一山
    return {
      isJian: true,
      jianShan,
      note: `${key}山后段（${(center + 4.5) % 360}°-${(center + 7.5) % 360}°）兼${jianShan}山；${BOUNDARY}`
    };
  }
  return {
    isJian: false,
    jianShan: null,
    note: `${key}山中段 9°（${((center - 4.5) + 360) % 360}°-${(center + 4.5) % 360}°）为下卦正位；${BOUNDARY}`
  };
}

/**
 * chuGuaCheck(degree, shan, jianShan, tables)
 * 出卦/骑缝判断：兼向是否跨八卦宫界（子癸同坎宫、丑艮跨艮宫等）。
 * 返回 {chuGua:bool, note, source}。
 */
export function chuGuaCheck(degree, shan, jianShan, tables) {
  const t = useTables(tables);
  const key = normalizeShan(shan);
  const jian = normalizeShan(jianShan);
  if (!key || !jian) {
    return {
      chuGua: false,
      note: `未构成兼向（本山 ${key || '—'}、兼山 ${jian || '—'}），无出卦可言；${BOUNDARY}`,
      source: BOUNDARY
    };
  }
  const guaA = gongOfShan(t, key) || GUA_BY_SHAN[key];
  const guaB = gongOfShan(t, jian) || GUA_BY_SHAN[jian];
  // 用卦名粗判：两地不同卦即视为跨宫（出卦）；同卦为同元兼向，不出卦
  const chuGua = Boolean(guaA && guaB && guaA !== guaB);
  const note = chuGua
    ? `${key}（${guaA}宫）兼${jian}（${guaB}宫）跨八卦宫界，通书视为出卦/骑缝；各派取舍不同，${BOUNDARY}`
    : `${key}与${jian}同属${guaA || '同一'}宫，属同卦兼向，未出卦；${BOUNDARY}`;
  // source 优先取兼向表中该山坐向条目的 source
  let source = BOUNDARY;
  if (t.jianxiang && typeof t.jianxiang === 'object') {
    const xiang = nextShan(key) || jian; // 兼山一方作朝向近似查表
    const cell = t.jianxiang[`${key}山${xiang}向`] || t.jianxiang[`${key}山`];
    if (cell && typeof cell === 'object' && (cell.source || cell._source)) {
      source = cell.source || cell._source;
    }
  }
  return { chuGua, note, source };
}

/**
 * simulate(degree, tables)
 * 整合山/分金/兼向/出卦，给出中文摘要。
 * 返回 {degree, shan, gong, direction, fenjin, jianxiang, chuGua, summary, boundary}。
 */
export function simulate(degree, tables) {
  const t = useTables(tables);
  const deg = normalizeDegree(degree);
  const s = shanOfDegree(deg, t);
  const fenjin = fenjinOfDegree(deg, s.shan, t);
  const jianxiang = jianxiangOfDegree(deg, s.shan, t);
  const chuGua = chuGuaCheck(deg, s.shan, jianxiang.jianShan, t);

  const jxText = jianxiang.isJian
    ? `兼${jianxiang.jianShan}山（${chuGua.chuGua ? '出卦' : '同卦'}）`
    : '下卦正位';
  const fenjinText = fenjin.fenjin ? `${fenjin.fenjin.name}（${fenjin.fenjin.ganzhi || '—'}）` : '未查到分金';
  const summary =
    `方位角 ${deg}°：坐${s.shan}山（${s.gong || '—'}宫，${s.direction || '—'}），` +
    `分金${fenjinText}，${jxText}。` +
    `${chuGua.chuGua ? '此兼向跨八卦宫界，通书视为出卦/骑缝；' : ''}${BOUNDARY}。`;

  return {
    degree: deg,
    shan: s.shan,
    gong: s.gong,
    direction: s.direction,
    fenjin,
    jianxiang,
    chuGua,
    summary,
    boundary: BOUNDARY
  };
}

/** 明确边界声明（供前端展示）；据《协纪》卷二本原二：本模拟器仅为正针一层，中针/缝针另论 */
export function boundaryNote() {
  return BOUNDARY + '；本模拟器用正针二十四山口径，中针（格龙/双山）与缝针（消砂纳水/三合）各差半位、另属一层，不作混用';
}

export const Compass = {
  loadTables,
  shanOfDegree,
  fenjinOfDegree,
  jianxiangOfDegree,
  chuGuaCheck,
  simulate,
  boundaryNote
};

export default Compass;
