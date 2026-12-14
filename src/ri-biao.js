/**
 * ri-biao.js — 协纪卷三十二·时辰定局精表引擎（纯函数 ESM）
 *
 * 据《钦定协纪辨方书》卷三十二「日表」录入三套权威定局：
 *   1) 贵登天门时定局（12月将 × 日干 × 旦夕）
 *   2) 四大吉时定局（12月将 × 日干 × 四时天神）
 *   3) 六十日时辰定局（择结构清晰之日逐时录入，作校验基准）
 * 数据由 data/ri-biao.json 提供，前端 fetch 后通过 loadData(data) 注入；
 * 所有查询函数均可显式传入 data（便于测试与多表替换）。
 *
 * 【边界】网页原文部分日期（如丁卯日）OCR错位仅取清晰者，各书有异，原文待考，
 * 民俗文化层，不构成现实决策依据。所有返回均带 source 标注。
 * 本模块只新增，不改动任何现有文件。
 */

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';

let DEFAULT_DATA = null;

/** 注入/替换数据表（前端 fetch 后传入 ri-biao.json 解析后的对象；返回所注入对象） */
export function loadData(data) {
  if (!data || typeof data !== 'object') throw new TypeError('loadData: 需传入 ri-biao.json 解析后的对象');
  DEFAULT_DATA = data;
  return DEFAULT_DATA;
}

function useData(data) {
  const d = data || DEFAULT_DATA;
  if (!d || typeof d !== 'object') throw new Error('尚未加载日表数据，请先调用 loadData(data) 或显式传入 data');
  return d;
}

/**
 * 节气名 → 月将。原文月将按「中气」定：雨水亥、春分戌、谷雨酉、小满申、
 * 夏至未、大暑午、处暑巳、秋分辰、霜降卯、小雪寅、冬至丑、大寒子。
 * 【简化标注】本映射仅按节气名静态对应中气月将，不做真实太阳定气/过宫推步；
 * 精确月将应由 astro/liuren 的真实太阳黄经定气后取用，此处仅作名义映射。
 */
const TERM_TO_JIANG = {
  雨水: '亥', 春分: '戌', 谷雨: '酉', 小满: '申',
  夏至: '未', 大暑: '午', 处暑: '巳', 秋分: '辰',
  霜降: '卯', 小雪: '寅', 冬至: '丑', 大寒: '子'
};

export function monthJiangOf(termName) {
  const s = String(termName || '').trim();
  // 容错「雨水（中气）」「雨水後」等写法：取出现的中气名
  for (const term of Object.keys(TERM_TO_JIANG)) {
    if (s.includes(term)) return TERM_TO_JIANG[term];
  }
  return null;
}

/** 统一日干字：接受 '甲'…'癸' 或 0-9 序号 */
function ganChar(gan) {
  if (typeof gan === 'number') return GAN[((gan % 10) + 10) % 10];
  const s = String(gan || '').trim();
  const i = GAN.indexOf(s.charAt(0));
  if (i >= 0) return GAN[i];
  throw new TypeError(`无法解析日干：${gan}`);
}

/**
 * 该月将该日干的贵登天门时。
 * @returns {Array<{zhi,type,guizhi,note,source}>}；无明确条目返回空数组
 */
export function guiDengAt(monthJiang, dayGan, data) {
  const d = useData(data);
  const jiang = String(monthJiang || '').trim();
  const gan = ganChar(dayGan);
  const cell = (d.guiDengTianMen || {})[jiang];
  const times = cell && cell[gan] && Array.isArray(cell[gan].times) ? cell[gan].times : [];
  const source = d._source || '《钦定协纪辨方书》卷三十二·日表·贵登天门时定局（民俗文化层，原文待考）';
  return times.map((t) => ({
    zhi: t.zhi || '',
    type: t.type || '',
    guizhi: t.guizhi || '',
    note: t.note || d._note || '',
    source
  }));
}

/**
 * 该月将该日干的四大吉时定局。
 * 【戊庚同局】原文作「【戊庚】日」，查询时戊、庚均回落到该合并条目。
 * @returns {{usedZhi:string[], gods:object, note:string, source:string}}
 *          无明确条目返回 usedZhi=[]、gods={} 并注明未录
 */
export function sidaAt(monthJiang, dayGan, data) {
  const d = useData(data);
  const jiang = String(monthJiang || '').trim();
  const gan = ganChar(dayGan);
  const cell = (d.sidaJishi || {})[jiang] || {};
  const byDay = cell.byDay || {};
  const gods = byDay[gan] || byDay['戊庚'] || {};
  const source = d._source || '《钦定协纪辨方书》卷三十二·日表·四大吉时定局（民俗文化层，原文待考）';
  const note = Object.keys(gods).length
    ? `${cell._term || jiang}宫用${(cell.usedZhi || []).join('')}时；${gan === '戊' || gan === '庚' ? '原文「戊庚」同局，戊/庚共用此局；' : ''}神名分六吉将（六合/青龙/太常/太阴/天后/天乙）与六凶将（螣蛇/朱雀/勾陈/天空/白虎/玄武）。`
    : `月将${jiang || '?'}、日干${gan}：原文未录该日四大吉时定局，不作补造。`;
  return {
    usedZhi: Array.isArray(cell.usedZhi) ? cell.usedZhi.slice() : [],
    gods: { ...gods },
    note,
    source
  };
}

/**
 * 从日表基准查某干支日某时辰的神煞组合。
 * @returns {{gods:string[], note:string, source:string}}
 *          未录之日/时返回 gods=[] 并注明未录
 */
export function hourGods(dayGanzhi, hourZhi, data) {
  const d = useData(data);
  const day = String(dayGanzhi || '').trim();
  const zhi = String(hourZhi || '').trim().charAt(0);
  const cell = (d.dayHourSample || {})[day];
  const gods = cell && Array.isArray(cell[zhi]) ? cell[zhi].slice() : [];
  const source = d._source || '《钦定协纪辨方书》卷三十二·日表·六十日时辰定局（民俗文化层，原文待考）';
  const note = gods.length
    ? `${day}日${zhi}时，据卷三十二日表照录；原文OCR错位之日期未录。`
    : `${day || '?'}日${zhi || '?'}时：日表未录该日/时（原文OCR错位者仅取清晰者，不补造）。`;
  return { gods, note, source };
}

/**
 * 质量校验：把日表基准与传入的 computedTags（来自 HourTable/Guiren 等）比对。
 * @param dayInfo 干支串（"甲子"）、或 {ganzhi:{day:{gan,zhi}}} / {day:{gan,zhi}} 等
 * @param hourZhi 时支（'子'…'亥'）
 * @param computedTags 字符串数组（可含对象 {name|rule|tag} 或 reasons 条目）
 * @returns {fromBiao, computed, overlap, missing, extra, note}
 */
export function verifyHour(dayInfo, hourZhi, computedTags, data) {
  const d = useData(data);

  // 解析日干支
  let day = '';
  if (typeof dayInfo === 'string') {
    day = dayInfo.trim().slice(0, 2);
  } else if (dayInfo && typeof dayInfo === 'object') {
    const dd = (dayInfo.ganzhi && dayInfo.ganzhi.day) || dayInfo.day || {};
    const g = dd.gan != null ? String(dd.gan).charAt(0) : (GAN[dd.gi] || '');
    const z = dd.zhi != null ? String(dd.zhi).charAt(0) : (ZHI[dd.zi] || '');
    day = (g + z).slice(0, 2);
  }
  const zhi = String(hourZhi || '').trim().charAt(0);

  const fromBiao = hourGods(day, zhi, d).gods;

  // 归一化 computedTags：字符串 / {name} / {rule} / {tag} / reasons 条目
  const computed = [];
  const list = Array.isArray(computedTags) ? computedTags : [];
  const push = (v) => {
    let s = '';
    if (typeof v === 'string') s = v;
    else if (v && typeof v === 'object') s = v.name || v.rule || v.tag || v.god || '';
    if (!s) return;
    s = String(s)
      .replace(/时$/, '')
      .replace(/（[^）]*）/g, '')
      .replace(/\([^)]*\)/g, '')
      .trim();
    if (s && !computed.includes(s)) computed.push(s);
  };
  for (const item of list) {
    if (item && typeof item === 'object' && !item.name && !item.rule && !item.tag && !item.god && Array.isArray(item.reasons)) {
      item.reasons.forEach(push);
    } else {
      push(item);
    }
  }

  const overlap = fromBiao.filter((x) => computed.includes(x));
  const missing = fromBiao.filter((x) => !computed.includes(x));
  const extra = computed.filter((x) => !fromBiao.includes(x));

  const note = `日表基准 ${fromBiao.length} 项、传入 computed ${computed.length} 项：交集 ${overlap.length}、日表有而传入缺 ${missing.length}、传入有而日表无 ${extra.length}。日表仅录原文结构清晰者（网页OCR错位日期未录），缺项未必为引擎错误，需结合原文逐条复核；各书有异，原文待考，民俗文化层。`;

  return { fromBiao, computed, overlap, missing, extra, note };
}

/** 边界说明（诚实标注来源与口径限制） */
export function boundaryNote(data) {
  const d = data || DEFAULT_DATA || {};
  return d._boundary || d._note || '据卷三十二日表，网页原文部分日期OCR错位仅取清晰者，各书有异，原文待考，民俗文化层；不构成现实决策依据。';
}

export const RiBiao = {
  loadData,
  monthJiangOf,
  guiDengAt,
  sidaAt,
  hourGods,
  verifyHour,
  boundaryNote
};

export default RiBiao;
