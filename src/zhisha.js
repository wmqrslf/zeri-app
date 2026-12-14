/**
 * zhisha.js — 制煞方法专家系统（纯函数 ESM，无 DOM / 无副作用）
 *
 * 《协纪辨方书》卷三十四·利用二给出系统的制煞方法论：
 * 「大煞避之，中煞制之，小煞不必论」；太岁宜合不宜冲；
 * 岁破最凶例无制法，三煞亦大凶不可轻犯，其余凶煞俟其休囚之月以四柱制化之。
 * 本模块把「遇到煞怎么处理」从一票否决升级为可解释的分级策略：
 *   levelOf(煞)  → 分级（大 / 中 / 小 / 不可制）
 *   remedyOf(煞) → 制化方法与禁忌
 *   strategy(煞列表) → 避 / 制 / 不论 的落地策略
 *
 * 数据由 data/zhisha-tables.json 提供，前端 fetch 后通过 loadData(data) 注入。
 * 【边界】民俗文化层，各书有异、原文待考，不构成现实决策依据。
 */

let DEFAULT_DATA = null;

/** 注入制煞数据表 */
export function loadData(data) {
  if (!data || typeof data !== 'object') throw new TypeError('loadData: 需传入制煞数据表对象');
  DEFAULT_DATA = data;
  return DEFAULT_DATA;
}

function useData(data) {
  const d = data || DEFAULT_DATA;
  if (!d || typeof d !== 'object') {
    throw new Error('尚未注入制煞数据，请先调用 loadData(data) 或向函数显式传入 data');
  }
  return d;
}

/** 数据里登记的煞名（含别名去重） */
export function listSha(data) {
  const d = useData(data);
  return Object.keys(d.shaRemedies || {});
}

function findSha(d, name) {
  if (!name || typeof name !== 'string') return null;
  const key = name.trim();
  const box = d.shaRemedies || {};
  if (Object.prototype.hasOwnProperty.call(box, key)) return box[key];
  // 大小写/全半角不敏感的简单回退，兼容「阴府太岁」等叫法含关键子串
  for (const k of Object.keys(box)) {
    if (k.includes(key) || key.includes(k)) return box[k];
  }
  return null;
}

const LEVEL_NOTES = {
  '大': '大煞避之：力最巨，宜避不可犯。',
  '中': '中煞制之：可用四柱克化、德神照临等方法制之。',
  '小': '小煞不必论：力轻，常例可不拘。',
  '不可制': '例无制法：古法明言不可制，宜避勿解。'
};

/**
 * 煞的分级：大煞避之、中煞制之、小煞不必论、不可制
 * @returns {{level:string, note:string, source:string}}
 */
export function levelOf(shaName, data) {
  const d = useData(data);
  const meta = findSha(d, shaName);
  if (!meta) {
    return {
      level: '中',
      note: `未登记之煞「${String(shaName == null ? '' : shaName)}」，姑以中煞制之视之；各书有异、原文待考。`,
      source: (d._note) || '制煞方法专家系统（民俗文化层）'
    };
  }
  const level = meta.level || '中';
  return {
    level,
    note: (LEVEL_NOTES[level] || LEVEL_NOTES['中']) + (meta.caution ? ` ${meta.caution}` : ''),
    source: meta.source || (d._source) || '《协纪辨方书》卷三十四·利用二（原文待考）'
  };
}

/**
 * 某煞的制化方案：等级 + 方法链表 + 化解文字 + 禁忌 + 出处
 * @returns {{level:string, methods:Array<{id:string,name:string,desc:string}>, remedy:string, caution:string, source:string}}
 */
export function remedyOf(shaName, data) {
  const d = useData(data);
  const meta = findSha(d, shaName);
  const lv = meta ? (meta.level || '中') : '中';
  if (!meta) {
    return {
      level: lv,
      methods: [],
      remedy: `未登记之煞「${String(shaName == null ? '' : shaName)}」，无成品制法；一般先令其休囚无气，再以四柱制化，或参本派通书。`,
      caution: '各书有异、原文待考，民俗文化层，不构成现实决策依据。',
      source: (d._note) || '制煞方法专家系统（民俗文化层）'
    };
  }
  const methodBox = {};
  for (const m of (d.methods || [])) methodBox[m.id] = m;
  const methods = (Array.isArray(meta.method) ? meta.method : [])
    .map((id) => methodBox[id])
    .filter(Boolean)
    .map((m) => ({ id: m.id, name: m.name, desc: m.desc }));
  return {
    level: lv,
    methods,
    remedy: meta.remedy || '',
    caution: meta.caution || '',
    source: meta.source || (d._source) || '《协纪辨方书》卷三十四·利用二（原文待考）'
  };
}

/** 给一组煞分级，单项的落地策略 */
function classifyOne(name, d) {
  const r = remedyOf(name, d);
  return {
    name,
    level: r.level,
    methods: r.methods.map((m) => ({ id: m.id, name: m.name })),
    remedy: r.remedy,
    caution: r.caution,
    source: r.source
  };
}

/**
 * 一组煞的分级处理策略：大煞宜避、中煞可制、小煞不论。
 * @param {string[]} shaList 煞名数组（可含重名，自动去重保留首次）
 * @returns {{avoid:Array, control:Array, ignore:Array, summary:string, note:string}}
 */
export function strategy(shaList, data) {
  const d = useData(data);
  const list = Array.isArray(shaList) ? shaList : [];
  const avoid = [], control = [], ignore = [], unknown = [];
  const seen = new Set();
  for (const raw of list) {
    if (!raw || typeof raw !== 'string') continue;
    const name = raw.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const meta = findSha(d, name);
    if (!meta) unknown.push(name);
    const item = classifyOne(name, d);
    // 大煞与不可制同入避：大煞宜避，例无制法者更不可言制
    if (item.level === '大' || item.level === '不可制') avoid.push(item);
    else if (item.level === '中') control.push(item);
    else ignore.push(item);
  }
  const parts = [];
  if (avoid.length) {
    const names = avoid.map((x) => x.name).join('、');
    const unzhi = avoid.filter((x) => x.level === '不可制').map((x) => x.name);
    parts.push(`大煞/不可制[${names}]宜避，勿犯${unzhi.length ? `；其中[${unzhi.join('、')}]例无制法，勿伪言可解` : ''}`);
  }
  if (control.length) {
    const brief = control.slice(0, 4).map((x) => `${x.name}（${x.methods.map((m) => m.name).join('、') || '吉星照临/失时休囚'})`).join('、');
    parts.push(`中煞可制：${brief}`);
  }
  if (ignore.length) parts.push(`小煞不论：${ignore.map((x) => x.name).join('、')}`);
  if (!parts.length) parts.push('未检出需处理之煞，按常例择日即可。');
  const summary = parts.join('；') + '。';
  const note = '遵循「大煞宜避、中煞可制、小煞不论」；制煞宜用四柱克之而不宜冲克，克则伏、冲则起而反为祸，先令煞失时无气，得禄马贵人当旺则化煞为权较克制尤稳。'
    + (unknown.length ? ` 未登记之煞[${unknown.join('、')}]按中煞权宜处理。` : '');
  return {
    avoid,
    control,
    ignore,
    summary,
    note: note + ' ' + boundaryNote()
  };
}

/** 边界声明：诚实标注各书有异、原文待考、民俗文化层 */
export function boundaryNote() {
  return '制煞方法出自《协纪辨方书》卷三十四·利用二等古籍民俗文化层，各书有异、原文待考；分级与化解仅为传统文化研究整理，不构成现实决策依据，重大事项请咨询专业人士并循法律、工程、医疗等现实途径。';
}

export const Zhisha = { loadData, listSha, levelOf, remedyOf, strategy, boundaryNote };
export default Zhisha;
