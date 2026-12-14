/**
 * qili-atlas.js — 「神煞起例图谱」纯函数模块
 *
 * 据《协纪辨方书》卷九「立成」的 38 类起例（年神 10 / 月神 18 / 日神 5 / 时神 5），
 * 把工程内 data/shensha-dimensions.json 的 99 个神煞 id 映射到相近的起例类型。
 * 数据由 data/qili-atlas.json 提供，前端 fetch 后通过 loadData(data) 注入；
 * 所有函数均可显式传入 data/dims（便于测试与替换）。
 *
 * 【边界】起例图谱为文献梳理与文化展示，归类为便于理解的近似，各书起例有异，
 * 原文待考，不构成现实决策依据。名称默认取 shensha-dimensions.json 的 item.name，
 * 亦可显式传入 shensha-defs.json 数组以取展示用汉字名称（其 id 体系与 dimensions 不同）。
 */

const GROUP_ORDER = ['年神', '月神', '日神', '时神'];

/** 模块默认持有的数据（由 loadData 注入） */
let DEFAULT_DATA = null;

/** 注入/替换图谱数据（前端 fetch qili-atlas.json 后调用；返回所注入对象） */
export function loadData(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.categories) || !data.mapping || typeof data.mapping !== 'object') {
    throw new TypeError('loadData: 需传入 qili-atlas.json 解析后的对象（含 categories 数组与 mapping 对象）');
  }
  DEFAULT_DATA = data;
  return DEFAULT_DATA;
}

/** 取得本次调用使用的数据：显式 data > 已注入 > 抛错提示 */
function useData(data) {
  const d = data || DEFAULT_DATA;
  if (!d || typeof d !== 'object' || !Array.isArray(d.categories)) {
    throw new Error('尚未加载起例图谱数据，请先调用 loadData(data) 或显式传入 data');
  }
  return d;
}

/** 收集神煞名称：dims 可为 dimensions.json 对象或 defs.json 数组 */
function collectNames(dims) {
  const names = {};
  if (!dims) return names;
  if (Array.isArray(dims)) {
    for (const item of dims) {
      if (!item || typeof item !== 'object') continue;
      if (typeof item.id === 'string' && typeof item.name === 'string') names[item.id] = item.name;
    }
  } else if (typeof dims === 'object') {
    const items = (dims.items && typeof dims.items === 'object') ? dims.items : dims;
    for (const key of Object.keys(items)) {
      const v = items[key];
      // shensha-dimensions.json 的 item.name 是「主事领域」描述，不是神煞名称；
      // 其 keys 即为神煞 id，故按 id 原样返回，避免把说明文字误当作名称。
      names[key] = key;
    }
  }
  return names;
}

/** 全部类目（可显式传 data） */
export function allCategories(data) {
  return useData(data).categories.slice();
}

/**
 * 取某类的神煞 id 列表与名称。
 * @param {string} catId 类目 id（如 N01、Y18）
 * @param {object} [dims] 可选：shensha-dimensions.json 对象 / shensha-defs.json 数组（用于取名称）
 * @param {object} [data] 可选：显式图谱数据
 * @returns {{category:object|null, ids:string[], items:Array<{id:string,name:string,note:string}>}}
 */
export function byCategory(catId, dims, data) {
  const d = useData(data);
  const id = String(catId || '');
  const category = d.categories.find((c) => c.id === id || c.name === id) || null;
  if (!category) return { category: null, ids: [], items: [] };
  const names = collectNames(dims);
  const ids = Object.keys(d.mapping).filter((k) => {
    const m = d.mapping[k];
    return m && (m.category === id || m.category === category.id);
  });
  const items = ids.map((key) => ({
    id: key,
    name: names[key] || key,
    note: (d.mapping[key] && d.mapping[key].note) || ''
  }));
  return { category, ids, items };
}

/**
 * 查某神煞 id 所属起例类目。
 * @param {string} shenshaId data/shensha-dimensions.json 的 key
 * @returns {{category:object|null, group:string, note:string, source:string}}
 */
export function categoryOf(shenshaId, data) {
  const d = useData(data);
  const key = String(shenshaId || '');
  const m = d.mapping[key];
  if (!m) {
    return {
      category: null,
      group: '',
      note: '该神煞 id 未列入起例图谱映射；归类为便于展示的近似，起例细节以原文为准。',
      source: d._source || '《协纪辨方书》卷九·立成'
    };
  }
  const category = d.categories.find((c) => c.id === m.category) || null;
  return {
    category,
    group: category ? category.group : '',
    note: m.note || '',
    source: (category && category.source) || d._source || '《协纪辨方书》卷九·立成'
  };
}

/** 分组视图：{年神:[...],月神:[...],日神:[...],时神:[...]}，值为类目对象数组 */
export function groups(data) {
  const d = useData(data);
  const out = { 年神: [], 月神: [], 日神: [], 时神: [] };
  for (const c of d.categories) {
    if (Object.prototype.hasOwnProperty.call(out, c.group)) out[c.group].push(c);
  }
  return out;
}

/** 统计：总类目数、分组计数、已映射/未映射神煞数 */
export function stats(data, dims) {
  const d = useData(data);
  const byGroup = { 年神: 0, 月神: 0, 日神: 0, 时神: 0 };
  for (const c of d.categories) {
    if (Object.prototype.hasOwnProperty.call(byGroup, c.group)) byGroup[c.group]++;
  }
  const mapped = Object.keys(d.mapping).length;
  let unmapped = 0;
  const dimIds = dims ? Object.keys(collectNames(dims)) : null;
  if (dimIds) unmapped = dimIds.filter((k) => !d.mapping[k]).length;
  return {
    total: d.categories.length,
    byGroup,
    mapped,
    unmapped
  };
}

/** 边界声明（诚实标注：图谱为文献梳理与文化展示，归类为近似） */
export function boundaryNote(data) {
  const d = DEFAULT_DATA && !data ? DEFAULT_DATA : data;
  return (d && d._note) ||
    '起例图谱为文献梳理与文化展示，归类为便于理解的近似，各书起例有异，原文待考，不构成现实决策依据。';
}

export const QiliAtlas = {
  GROUP_ORDER,
  loadData,
  allCategories,
  byCategory,
  categoryOf,
  groups,
  stats,
  boundaryNote
};

export default QiliAtlas;
