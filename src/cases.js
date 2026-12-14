/**
 * cases.js — 择日案例库（结构化案例检索与对照，纯函数 ESM）
 * 案例多为民俗演绎/文化案例，仅供文化研究与对照学习，不构成现实决策依据。
 */

let DEFAULT_DATA = null;
export function loadData(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.cases)) throw new TypeError('loadData: 需含 cases 数组');
  DEFAULT_DATA = data;
  return DEFAULT_DATA;
}
function useData(data) {
  const d = data || DEFAULT_DATA;
  if (!d || !Array.isArray(d.cases)) throw new Error('尚未加载案例库，请先调用 loadData');
  return d;
}

/** 按标签/分类/关键词检索案例 */
export function searchCases(query = {}, data) {
  const d = useData(data);
  const q = query || {};
  const kw = String(q.keyword || '').trim().toLowerCase();
  const cat = q.category || '';
  const affair = q.affair || '';
  const tag = q.tag || '';
  return d.cases.filter((c) => {
    if (cat && c.category !== cat) return false;
    if (affair && c.affair !== affair && c.affair !== '通用') return false;
    if (tag && !(c.tags || []).includes(tag)) return false;
    if (kw) {
      const hay = [c.title, c.description, c.lesson, c.period, (c.keyPoints || []).join(' '), (c.tags || []).join(' ')].join(' ').toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });
}

/** 取单个案例 */
export function getCase(id, data) {
  return useData(data).cases.find((c) => c.id === id) || null;
}

/** 取所有分类/标签（供筛选 UI） */
export function facets(data) {
  const d = useData(data);
  const categories = [...new Set(d.cases.map((c) => c.category))].filter(Boolean);
  const tags = [...new Set(d.cases.flatMap((c) => c.tags || []))].filter(Boolean).sort();
  return { categories, tags, total: d.cases.length };
}

/** 案例对照：把若干案例的 keyPoints/lesson 并列，供用户比较 */
export function compareCases(ids = [], data) {
  const d = useData(data);
  const list = ids.map((id) => d.cases.find((c) => c.id === id)).filter(Boolean);
  return {
    cases: list,
    sharedTags: list.length >= 2
      ? [...new Set(list[0].tags || [])].filter((t) => list.every((c) => (c.tags || []).includes(t)))
      : [],
    note: '案例为民俗文化层演绎，对照仅供理解不同择日思路，不构成现实决策依据。'
  };
}

/** 给某事项推荐相关案例 */
export function recommendCases(affair, category, data, limit = 5) {
  const d = useData(data);
  return d.cases
    .map((c) => ({
      c,
      score: (c.affair === affair ? 3 : 0) + (c.affair === '通用' ? 1 : 0) + (c.category === category ? 2 : 0)
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.c);
}

export function boundaryNote() {
  return '案例库为民俗文化层演绎与文化案例，具体史实与典籍原文待考，仅供文化研究与对照学习，不构成现实决策依据。';
}

export const Cases = { loadData, searchCases, getCase, facets, compareCases, recommendCases, boundaryNote };
export default Cases;
