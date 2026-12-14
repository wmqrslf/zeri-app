/**
 * taiyang.js — 太阳到山到向天文制煞模块（纯函数 ESM）
 *
 * 数据由 data/taiyang-tables.json 提供，前端 fetch 后通过 loadTables(tables) 注入。
 *
 * 【精确化】太阳到山到向以真实太阳黄经（ephemeris.sunLongitude）配二十四山：
 * 冬至黄经270°对应子山，每15°进一山（子癸丑艮寅甲卯乙辰巽巳丙午丁未坤申庚酉辛戌乾亥壬）。
 * 日课当天正午的真实太阳黄经由 ephemeris 推算，不再仅按节气名近似。
 * 节气配宫表保留作对照/无日期时的回退。制煞 efficacy 属民俗层面，流派有异。
 *
 * 【「太阳过宫」与「到山到向」之别·2026-12 校核】二者不可混为一谈：
 *   - 「太阳过宫（中气换宫）」是以十二中气为界、约每月换一宫的粗略框架（见
 *     docs/太阳到山到向与制煞.md 第 2.2 节），是民俗通书的近似说法；
 *   - 「太阳到山到向」在本模块按真实太阳视黄经连续配二十四山（冬至270°起子山、
 *     每15°顺行一山），是连续量，不限于中气节点——一年内太阳逐山行过，每日
 *     到山、其对宫为到向，故「到山/到向」天天有别，并非「某中气月固定到某山」。
 *   sunJingduByTerm 保留的是节气瞬时配宫的近似对照/回退，各书起宫节点（节气
 *   还是中气、是否用恒显恒隐换算）与双山配法差异极大，原文待考，本模块不据此裁决。
 */

import { sunLongitude as trueSunLongitude } from './ephemeris.js';

/** 模块默认持有的数据表（由 loadTables 注入） */
let DEFAULT_TABLES = null;

/** 二十四山顺序（用于坐山/向首对宫换算与解析「子山午向」写法） */
const ERSHI_SI_SHAN = ['子', '癸', '丑', '艮', '寅', '甲', '卯', '乙', '辰', '巽', '巳', '丙', '午', '丁', '未', '坤', '申', '庚', '酉', '辛', '戌', '乾', '亥', '壬'];

/** 二十四节气顺序（calendar.js TERM_NAMES 口径） */
const JIEQI_NAMES = ['立春', '雨水', '惊蛰', '春分', '清明', '谷雨', '立夏', '小满', '芒种', '夏至', '小暑', '大暑', '立秋', '处暑', '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪', '冬至', '小寒', '大寒'];

/** 注入/替换数据表（返回所注入的表，便于链式调用） */
export function loadTables(tables) {
  if (!tables || typeof tables !== 'object' || Array.isArray(tables)) {
    throw new TypeError('loadTables: 需传入太阳到山到向数据表对象');
  }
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

/** 数据缺项时的兜底说明（不编造权威出处） */
function fallbackSource(tables) {
  return (tables && typeof tables._source === 'string' && tables._source)
    ? tables._source
    : '传统择日通书·太阳到山到向说（流派有异，原文待考）';
}

/** 从「子山」「子山午向」等写法取地支/山名主干 */
function shanKey(input) {
  if (typeof input !== 'string') return '';
  const s = input.trim();
  if (!s) return '';
  // 直接是二十四山名（子、癸、丑…）或「子山」
  const hit = ERSHI_SI_SHAN.find((x) => s === x || s === x + '山');
  if (hit) return hit;
  // 「子山午向」：取前半的山
  const m = s.match(/^([\u4e00-\u9fa5])山/);
  if (m && ERSHI_SI_SHAN.includes(m[1])) return m[1];
  // 输入含「向」而前半能匹配山名
  for (const x of ERSHI_SI_SHAN) {
    if (s.includes(x + '山') || s.startsWith(x)) return x;
  }
  return '';
}

/** 从 dayInfo 取节气名（兼容字符串与 {name} 对象） */
function termNameOf(dayInfo) {
  if (!dayInfo || typeof dayInfo !== 'object') return '';
  const j = dayInfo.jieqi;
  if (typeof j === 'string') return j.trim();
  if (j && typeof j === 'object' && typeof j.name === 'string') return j.name.trim();
  return '';
}

/** 节气名归一：去「节/中气」等后缀，容错「冬至（中气）」写法 */
function normalizeTerm(name) {
  const s = String(name || '').trim();
  if (JIEQI_NAMES.includes(s)) return s;
  const hit = JIEQI_NAMES.find((x) => s.indexOf(x) === 0);
  return hit || '';
}

/**
 * 某节气太阳到山方位。
 * @param {string} termName 节气名（如 冬至）
 * @param {object} tables 可选，显式数据表
 * @returns {{term:string, degrees:number|null, gong:string, shan:string, note:string, source:string, ok:boolean}}
 */
export function sunShanAtTerm(termName, tables) {
  const t = useTables(tables);
  const raw = typeof termName === 'string' ? termName.trim() : '';
  const term = normalizeTerm(raw);
  const table = (t.sunJingduByTerm && typeof t.sunJingduByTerm === 'object') ? t.sunJingduByTerm : {};
  const row = term ? table[term] : null;
  if (!row) {
    return {
      term: term || raw, degrees: null, gong: '', shan: '', ok: false,
      note: `节气「${raw || '（空）'}」在本近似表中无对应太阳躔度条目；太阳到山到向以真太阳躔度为准，须另查星历。${boundaryNote(t)}`,
      source: fallbackSource(t)
    };
  }
  return {
    term,
    degrees: Number.isFinite(row.degrees) ? row.degrees : null,
    gong: row.gong || '',
    shan: row.shan || '',
    note: row.note || '',
    source: fallbackSource(t),
    ok: true
  };
}

/**
 * 太阳到某山的吉应说明。
 * @param {string} shan 山名（子山 / 子 / 子山午向）
 * @param {object} tables 可选，显式数据表
 * @returns {{shan:string, 吉:string, 宜:string, note:string, source:string, ok:boolean}}
 */
export function taiyangDaoshan(shan, tables) {
  const t = useTables(tables);
  const key = shanKey(shan);
  const table = (t.taiyangDaoshan && typeof t.taiyangDaoshan === 'object') ? t.taiyangDaoshan : {};
  const row = key ? (table[key + '山'] || table[key]) : null;
  if (!row) {
    return {
      shan: key || String(shan || ''), 吉: '', 宜: '', ok: false,
      note: `山名「${String(shan || '（空）')}」未在本表登记；二十四山名请写「子山…亥山」。${boundaryNote(t)}`,
      source: fallbackSource(t)
    };
  }
  return {
    shan: key,
    吉: row['吉'] || '',
    宜: row['宜'] || '',
    note: row.note || '',
    source: fallbackSource(t),
    ok: true
  };
}

/**
 * 某煞是否可被太阳制。
 * @param {string} shaName 煞名（三煞、岁破、真太岁…）
 * @param {object} tables 可选，显式数据表
 * @returns {{can:boolean|null, note:string, source:string, name:string}}
 */
export function canZhiSha(shaName, tables) {
  const t = useTables(tables);
  const name = typeof shaName === 'string' ? shaName.trim() : '';
  const list = Array.isArray(t.zhishaList) ? t.zhishaList : [];
  const hit = name ? list.find((r) => r && r.name === name) : null;
  if (!hit) {
    return {
      name, can: null,
      note: `煞名「${name || '（空）'}」未在本表登记，无法判定太阳能否制；各书对可制之煞有异，原文待考。`,
      source: fallbackSource(t)
    };
  }
  return {
    name: hit.name,
    can: hit.canZhi === true,
    note: hit.note || '',
    source: hit.source || fallbackSource(t)
  };
}

/**
 * 由真实太阳黄经精确配二十四山。
 * 口径：冬至（黄经270°）太阳在子山，此后每15°顺行一山（子→癸→丑→艮…）。
 * @param {number} longitude 太阳视黄经（度，0-360）
 * @returns {{shan:string, index:number, from:number, to:number, note:string}}
 */
export function sunShanByLongitude(longitude) {
  const lam = ((Number(longitude) % 360) + 360) % 360;
  const idx = Math.floor((((lam - 270) % 360) + 360) % 360 / 15); // 270°→0(子), 每15°一山
  const start = (270 + idx * 15) % 360;
  const end = (start + 15) % 360;
  return {
    shan: ERSHI_SI_SHAN[idx],
    index: idx,
    from: start,
    to: end,
    note: `太阳真实黄经 ${lam.toFixed(3)}° 落在 [${start}°,${end}°) 区间，按「冬至270°起子山、每15°顺行一山」精确配${ERSHI_SI_SHAN[idx]}山。`
  };
}

/** 由日课日期推算当天正午真实太阳黄经（UT≈北京时-8h，正午12:00 北京时=04:00UT） */
export function sunLongitudeOfDay(dayInfo) {
  const s = dayInfo && dayInfo.solar;
  if (!s || !Number.isInteger(s.y) || !Number.isInteger(s.m) || !Number.isInteger(s.d)) return null;
  // 用儒略日正午 UT（12:00 UT 近似当天太阳黄经，日变约1°/天，正午取值足够定山）
  const a = Math.floor((14 - s.m) / 12);
  const y = s.y + 4800 - a;
  const m = s.m + 12 * a - 3;
  const jdn = s.d + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
  const jd12UT = jdn; // 民用日 JDN 即当日 12:00 UT
  return trueSunLongitude(jd12UT);
}

/** 按坐山取对宫山名（二十四山逐位对冲：子↔午、癸↔丁…） */
function duiGongShan(shan) {
  const i = ERSHI_SI_SHAN.indexOf(shan);
  if (i < 0) return '';
  return ERSHI_SI_SHAN[(i + 12) % 24];
}

/**
 * 综合评估：按 dayInfo.jieqi 取太阳到山/向，判断与坐山的关系（到山/到向为吉，可制煞）。
 * @param {object} tables 数据表（必填）
 * @param {object} dayInfo 日课信息（需含 jieqi，兼容字符串或 {name}）
 * @param {string} zuoshan 坐山，如「子山午向」或「子山」
 * @param {object} options 可选 {shas?:string[], checkTaiyin?:boolean}
 * @returns {{score:number, points:Array<{rule,verdict,note,source}>, summary:string, verdict:string}}
 */
export function evaluateTaiyang(tables, dayInfo, zuoshan, options = {}) {
  const t = useTables(tables);
  const opts = options && typeof options === 'object' ? options : {};
  const points = [];
  const tNote = boundaryNote(t);
  const tSource = fallbackSource(t);

  const term = termNameOf(dayInfo);
  const shan = shanKey(zuoshan);
  if (!term) {
    points.push({
      rule: '节气（太阳躔度近似基准）',
      verdict: '中性',
      note: `日课未提供节气，无法取太阳到山/向。${tNote}`,
      source: tSource
    });
  }
  if (!shan) {
    points.push({
      rule: '坐山解析',
      verdict: '中性',
      note: `坐山「${String(zuoshan || '（空）')}」无法解析为二十四山，无法判断太阳到山到向。${tNote}`,
      source: tSource
    });
  }

  // 【精确化】优先用真实太阳黄经配山；节气表仅作对照/回退
  const trueLon = opts.sunLongitude != null ? Number(opts.sunLongitude) : sunLongitudeOfDay(dayInfo);
  const precise = Number.isFinite(trueLon) ? sunShanByLongitude(trueLon) : null;
  const sun = term ? sunShanAtTerm(term, t) : null;
  const activeShan = precise ? precise.shan : (sun && sun.ok ? sun.shan : null);
  if (precise) {
    points.push({
      rule: '太阳躔度·真实黄经精算',
      verdict: '中性',
      note: `${precise.note}按真实太阳黄经配宫二十四山（非节气近似）。${tNote}`,
      source: '真实太阳黄经推步（Meeus ch.25，配二十四山口径：冬至270°起子山）'
    });
  } else if (sun && sun.ok) {
    points.push({
      rule: `太阳躔度·${sun.term}（节气回退）`,
      verdict: '中性',
      note: `无日期可算真实黄经，按节气近似：黄经约${sun.degrees === null ? '？' : sun.degrees}°，配${sun.gong || '？'}宫（${sun.shan || '？'}）。${sun.note} ${tNote}`,
      source: sun.source || tSource
    });
  } else if (term) {
    points.push({ rule: '太阳躔度', verdict: '中性', note: (sun && sun.note) || tNote, source: tSource });
  }

  const guishan = taiyangDaoshan(shan, t);
  const duiShan = duiGongShan(shan);
  const guixiangTable = (t.taiyangDaoxiang && typeof t.taiyangDaoxiang === 'object') ? t.taiyangDaoxiang : {};
  const xiangRow = shan ? (guixiangTable[shan + '山'] || guixiangTable[shan]) : null;

  // 太阳到山：真实黄经配宫山（或节气回退）== 坐山
  const sunDesc = precise ? '按真实太阳黄经精算' : '按节气近似';
  if (shan && activeShan && shanKey(activeShan) === shan && guishan.ok) {
    points.push({
      rule: '太阳到山（坐山）',
      verdict: '吉',
      note: `${sunDesc}，太阳到${shan}山，即坐山得太阳照临；传统谓「太阳到山，诸煞皆避」。${guishan['吉']} ${guishan.note} ${tNote}`,
      source: guishan.source || tSource
    });
  } else if (shan && activeShan) {
    points.push({
      rule: '太阳到山（坐山）',
      verdict: '中性',
      note: `${sunDesc}，太阳到${activeShan}，未到坐山${shan}山，不构成「太阳到山」吉应。${tNote}`,
      source: tSource
    });
  }

  // 太阳到向：配宫山 == 向首（坐山对宫）
  if (shan && activeShan && duiShan && shanKey(activeShan) === duiShan && xiangRow) {
    points.push({
      rule: '太阳到向（向首）',
      verdict: '吉',
      note: `${sunDesc}，太阳到${duiShan}山，正当坐山${shan}山之向首；传统谓「太阳到向」亦吉。${xiangRow['吉应'] || ''} ${xiangRow.note || ''} ${tNote}`,
      source: tSource
    });
  } else if (shan && activeShan && xiangRow) {
    points.push({
      rule: '太阳到向（向首）',
      verdict: '中性',
      note: `坐山${shan}山之向首为${xiangRow['方位'] || (duiShan + '向')}；按节气近似太阳未到向首，不构成「太阳到向」吉应。${xiangRow.note || ''} ${tNote}`,
      source: tSource
    });
  }

  // 制煞：仅当太阳到山或到向，且所问之煞在本表列为可制
  const shas = Array.isArray(opts.shas) ? opts.shas : [];
  const hasSun = points.some((p) => (p.rule.indexOf('太阳到山') === 0 || p.rule.indexOf('太阳到向') === 0) && p.verdict === '吉');
  if (shas.length === 0) {
    points.push({
      rule: '制煞（三煞/阴府/太岁等）',
      verdict: '中性',
      note: `未提供待制之煞名（可传 options.shas），仅给到山到向吉应，不预判制煞结果。${tNote}`,
      source: tSource
    });
  } else {
    for (const s of shas) {
      const c = canZhiSha(s, t);
      if (c.can === null) {
        points.push({ rule: `制煞·${c.name}`, verdict: '中性', note: c.note, source: c.source });
      } else if (!c.can) {
        points.push({ rule: `制煞·${c.name}`, verdict: '凶', note: `本表列「${c.name}」不可制，太阳照临亦宜避，不得据此判吉。${c.note} ${tNote}`, source: c.source });
      } else if (hasSun) {
        points.push({ rule: `制煞·${c.name}`, verdict: '吉', note: `太阳到山/到向且「${c.name}」在本表列为可制，民俗说法谓可制化。${c.note} ${tNote}`, source: c.source });
      } else {
        points.push({ rule: `制煞·${c.name}`, verdict: '中性', note: `「${c.name}」本表列为可制，但此日太阳未到山/到向，不产生制煞之应。${tNote}`, source: c.source });
      }
    }
  }

  // 太阴到山到向（可选，力量次于太阳）
  if (opts.checkTaiyin === true) {
    const tyTable = (t.taiyinDaoshan && typeof t.taiyinDaoshan === 'object') ? t.taiyinDaoshan : {};
    const tyRow = shan ? (tyTable[shan + '山'] || tyTable[shan]) : null;
    points.push({
      rule: '太阴到山（参考）',
      verdict: '中性',
      note: tyRow
        ? `太阴（月亮）到${shan}山简述：${tyRow['吉'] || ''} 力量次于太阳，各书有异；月亮躔度逐日不同，本表不作精确推步。${tyRow.note || ''}`
        : `太阴到山到向力量次于太阳，各书有异；本表无${shan || '该山'}条目，原文待考。`,
      source: tSource
    });
  }

  // 评分：到山/到向各计正分，可制煞且太阳照临加分，不可制之煞减分；均标注民俗参考
  let score = 50;
  const daoShan = points.some((p) => p.rule === '太阳到山（坐山）' && p.verdict === '吉');
  const daoXiang = points.some((p) => p.rule === '太阳到向（向首）' && p.verdict === '吉');
  if (daoShan) score += 20;
  if (daoXiang) score += 15;
  for (const p of points) {
    if (p.rule.indexOf('制煞·') === 0) {
      if (p.verdict === '吉') score += 10;
      else if (p.verdict === '凶') score -= 15;
    }
  }
  score = Math.max(0, Math.min(100, score));
  const hasUnzhi = points.some((p) => p.rule.indexOf('制煞·') === 0 && p.verdict === '凶');
  const verdict = hasUnzhi ? '凶' : score >= 80 ? '大吉' : score >= 66 ? '吉' : score >= 50 ? '可用' : '慎用';

  const zhong = points.filter((p) => p.rule === '太阳到山（坐山）' || p.rule === '太阳到向（向首）');
  const basis = precise ? `真实太阳黄经${trueLon.toFixed(2)}°配${precise.shan}山` : (term ? `节气「${term}」回退配宫` : '无基准');
  const summary = `日课太阳躔度按${basis}，坐山${shan || '（未识别）'}：${zhong.length ? zhong.map((p) => `${p.rule.replace(/（.*?）/, '')}${p.verdict === '吉' ? '得太阳照临' : '未得太阳照临'}`).join('；') : '无法判断太阳到山到向'}。综合民俗口径「${verdict}」（${score}分），各书有异，不作权威依据。`;

  return { score, points, summary, verdict, note: tNote, sunLongitude: Number.isFinite(trueLon) ? trueLon : null, sunShan: activeShan || null, method: '真实太阳黄经精确配二十四山（冬至270°起子山，每15°一山）：太阳到山/到向为吉，可制三煞、岁破、月破、阴府、太岁等（各书有异）' };
}

/** 边界说明字符串（明确非真太阳躔度推步、民俗层面、流派有异） */
export function boundaryNote(tables) {
  const t = tables || DEFAULT_TABLES;
  return (t && typeof t._note === 'string' && t._note)
    ? t._note
    : '太阳到山到向以真实太阳黄经（Meeus ch.25 推步）精确配二十四山（冬至270°起子山、每15°一山）；无日期时回退节气配宫表。制煞 efficacy 属民俗信仰层面，各书流派有异，不作权威依据，不作实际动土下葬施工依据。';
}

export const Taiyang = {
  loadTables,
  sunShanAtTerm,
  sunShanByLongitude,
  sunLongitudeOfDay,
  taiyangDaoshan,
  canZhiSha,
  evaluateTaiyang,
  boundaryNote
};
export default Taiyang;
