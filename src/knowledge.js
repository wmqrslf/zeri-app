/**
 * knowledge.js — APP 内知识中心（文档索引、按主题浏览、搜索）
 * 索引来自 data/kb-index.json（自动从 docs/ 抽取）。文献资料层，民俗文化层。
 */

let KB = null;
export function loadData(data) { KB = data || null; return KB; }
function useData() { if (!KB) throw new Error('尚未加载知识索引，请先 loadData'); return KB; }

/** 全部主题（含每主题条目数） */
export function topics() {
  const d = useData();
  return (d.topics || []).map((t) => ({ topic: t, count: (d.items || []).filter((i) => i.topic === t).length }));
}

/** 按主题列出条目 */
export function byTopic(topic) {
  const d = useData();
  return (d.items || []).filter((i) => !topic || i.topic === topic).map((i) => ({ ...i }));
}

/** 关键词检索（标题/摘要/主题） */
export function search(query = '') {
  const d = useData();
  const q = String(query || '').trim();
  if (!q) return { query: q, total: 0, results: [] };
  const terms = q.split(/\s+/).filter(Boolean);
  const results = (d.items || []).filter((i) => {
    const hay = `${i.title}${i.summary}${i.topic}${i.id}`;
    return terms.every((t) => hay.includes(t));
  }).map((i) => ({ ...i }));
  return { query: q, total: results.length, results };
}

/** 按 id 取条目 */
export function get(id) {
  const d = useData();
  return (d.items || []).find((i) => i.id === id) || null;
}

/** 统计 */
export function stats() {
  const d = useData();
  return { total: (d.items || []).length, topics: (d.topics || []).length };
}

export function boundaryNote() {
  return '知识中心为项目文档索引与考据背景说明，内容属文献资料与民俗文化层，不构成现实决策依据。';
}

export const Knowledge = { loadData, topics, byTopic, search, get, stats, boundaryNote };
export default Knowledge;
