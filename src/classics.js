/**
 * classics.js — 典籍原文检索（据已存档的协纪原文语料）
 * 支持关键词检索、按卷浏览、引文出处。文献资料层，术数结论属民俗文化层。
 */

let CORPUS = null;
let FULL = null;
export function loadData(data) { CORPUS = data || null; return CORPUS; }
/** 加载点校本全文语料（36卷完整原文） */
export function loadFull(data) { FULL = data || null; return FULL; }
function useData() { if (!CORPUS && !FULL) throw new Error('尚未加载典籍语料，请先 loadData'); return CORPUS || FULL; }

/** 全部卷次 */
export function volumes() {
  const d = useData();
  return (d.volumes || []).map((v) => ({ ...v }));
}

/** 按卷浏览 */
export function byVolume(vol) {
  const d = useData();
  const v = (d.volumes || []).find((x) => x.vol === vol);
  if (!v) return { vol, title: '', text: '', source: '', note: '未找到该卷' };
  const passages = (d.passages || []).filter((p) => p.vol === vol).map((p) => p.text);
  return { vol, title: v.title, text: passages.join('\n'), passages, source: `《协纪辨方书》${vol}`, url: v.url, note: d._note };
}

/** 关键词检索（标题与原文） */
export function search(query = '') {
  const d = useData();
  const q = String(query || '').trim();
  if (!q) return { query: q, total: 0, results: [], note: '请输入关键词。' };
  const terms = q.split(/\s+/).filter(Boolean);
  const results = (d.passages || []).filter((p) => {
    const hay = `${p.title}${p.text}`;
    return terms.every((t) => hay.includes(t));
  }).map((p) => {
    // 截取命中词附近上下文
    let text = p.text;
    const idx = text.indexOf(terms[0]);
    if (idx > 30) text = '…' + text.slice(idx - 25, idx + 110);
    else if (text.length > 150) text = text.slice(0, 150) + '…';
    return { vol: p.vol, title: p.title, text, source: p.source };
  });
  return { query: q, total: results.length, results, note: results.length ? '' : '未命中，试试更短关键词。' };
}

/** 随机一条原文（供"每日典籍"展示） */
export function daily(seed) {
  const d = useData();
  const list = d.passages || [];
  if (!list.length) return null;
  const n = seed != null ? Number(seed) : new Date().getDate();
  const p = list[Math.abs(n) % list.length];
  return { vol: p.vol, title: p.title, text: p.text, source: p.source };
}

export function boundaryNote() {
  return '典籍原文为文献资料，供考据学习；文字按在线本存档摘录，异体字保留。术数结论属民俗文化层，不构成现实决策依据。';
}

/* ---------- 点校本全文检索（36卷完整原文） ---------- */
/** 点校本卷次清单 */
export function fullVolumes() {
  if (!FULL) return [];
  return (FULL.volumes || []).map((v) => ({ vol: v.vol, volNum: v.volNum, title: v.title, length: v.length }));
}
/** 按卷取点校本全文 */
export function byVolumeFull(vol) {
  if (!FULL) return { vol, title: '', text: '', note: '点校本未加载' };
  const v = (FULL.volumes || []).find((x) => x.vol === vol || x.volNum === Number(vol));
  if (!v) return { vol, title: '', text: '', note: '未找到该卷' };
  return { vol: v.vol, title: v.title, text: v.text, source: FULL._source, note: FULL._note };
}
/** 点校本全文关键词检索（返回卷次+命中上下文，支持多词AND） */
export function searchFull(query = '', options = {}) {
  if (!FULL) return { query, total: 0, results: [], note: '点校本未加载' };
  const q = String(query || '').trim();
  if (!q) return { query: q, total: 0, results: [], note: '请输入关键词。' };
  const terms = q.split(/\s+/).filter(Boolean);
  const limit = options.limit || 60;
  const results = [];
  for (const v of FULL.volumes || []) {
    const text = v.text || '';
    // 找所有含首个词的段落/位置
    let from = 0;
    while (from < text.length && results.length < limit) {
      const idx = text.indexOf(terms[0], from);
      if (idx < 0) break;
      const start = Math.max(0, idx - 60);
      const end = Math.min(text.length, idx + 180);
      const ctx = text.slice(start, end).replace(/\s+/g, ' ').trim();
      if (terms.every((t) => ctx.includes(t))) {
        results.push({ vol: v.vol, volNum: v.volNum, title: v.title, text: (start > 0 ? '…' : '') + ctx + (end < text.length ? '…' : ''), source: FULL._source });
      }
      from = idx + terms[0].length;
    }
    if (results.length >= limit) break;
  }
  return { query: q, total: results.length, results, note: results.length ? '' : '未命中，试试更短关键词或异体字（嵗=岁、隂=阴、寳=宝、夘=卯）。' };
}
/** 点校本统计 */
export function fullStats() {
  if (!FULL) return { volumes: 0, chars: 0 };
  return { volumes: (FULL.volumes || []).length, chars: (FULL.volumes || []).reduce((a, v) => a + (v.length || 0), 0) };
}

export const Classics = { loadData, loadFull, volumes, byVolume, search, daily, fullVolumes, byVolumeFull, searchFull, fullStats, boundaryNote };
export default Classics;
