/**
 * ke-archive.js — 日课档案引擎（纯函数 ESM，无 DOM / 无副作用）
 *
 * 既有收藏仅存 {date, affairId}、历史仅存查询条件，本模块补上「完整日课留档」：
 * 一次择日的日期、事项、四柱、农历、结论、评分、各维明细、断语、文书与依据，
 * 统一规范化为档案条目，支持增改删、检索、统计、Markdown 展示与 JSON 往返。
 *
 * 【约定】archive 容器为 { list: [...] }，但所有读函数也接受直接传数组；
 * update/remove/search 返回新的数组（并附非枚举的 .list 别名，兼容 {list} 风格调用）。
 * 【边界】档案为文化层择日结果的留档，仅供回溯复盘，不构成现实决策依据。
 * 仅新建本文件，不修改工程内任何现有文件。
 */

/** 档案导出格式版本 */
export const VERSION = '1.0';
const EXPORT_MARK = '__keArchive';

/* ======================== 通用小工具（内部） ======================== */

function asObject(v) {
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
}

function asArray(v) {
  return Array.isArray(v) ? v : [];
}

/** 取第一个非空值；对象/数组原样返回，不做字符串化 */
function pick(o, keys) {
  const obj = asObject(o);
  for (const k of keys) {
    const v = obj[k];
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return '';
}

/** 任意值安全转可读文本（对象按常见展示键取值，再退回 JSON） */
function text(v, depth = 0) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (v instanceof Date) return v.toISOString();
  if (depth > 2) return '';
  if (Array.isArray(v)) return v.map((x) => text(x, depth + 1)).filter(Boolean).join('、');
  const direct = pick(v, ['text', 'name', 'label', 'title', 'value', 'summary', 'detail', 'note', 'reason']);
  if (direct !== '' && typeof direct !== 'object') return text(direct, depth + 1);
  try { return JSON.stringify(v); } catch (e) { return String(v); }
}

/** 数值归一：有限数字或数字字符串 → number，其余 → null */
function num(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return null;
}

function nowISO() {
  try { return new Date().toISOString(); } catch (e) { return ''; }
}

/** 时间字段归一：合法 ISO 保留，可解析日期转 ISO，否则取当前时间 */
function iso(v, fallback) {
  if (typeof v === 'string' && v.trim()) {
    const s = v.trim();
    if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return s;
    const t = Date.parse(s);
    if (!Number.isNaN(t)) {
      try { return new Date(t).toISOString(); } catch (e) { /* fall through */ }
    }
  }
  if (v instanceof Date) {
    try { return v.toISOString(); } catch (e) { /* fall through */ }
  }
  return fallback || nowISO();
}

/** 日期归一为 YYYY-MM-DD；无法识别时返回去空白字符串（不抛错） */
function dateKey(v) {
  if (v === undefined || v === null) return '';
  if (v instanceof Date) {
    const y = v.getFullYear(), m = v.getMonth() + 1, d = v.getDate();
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  if (typeof v === 'object') {
    const y = pick(v, ['y', 'year', '公历年', '公元']);
    const m = pick(v, ['m', 'month', '公历月']);
    const d = pick(v, ['d', 'day', '公历日']);
    if (y !== '' && m !== '' && d !== '') {
      return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    return '';
  }
  const s = String(v).trim();
  if (!s) return '';
  const m = s.match(/^(\d{4})[-/年.](\d{1,2})[-/月.](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  return s.split('T')[0];
}

/** 简单稳定哈希（djb2 变体），用于生成档案 id */
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = (h * 16777619) >>> 0;
  }
  return h.toString(36).padStart(7, '0');
}

/**
 * id = 日期 + 事项 的稳定摘要。
 * 不带 createdAt，确保同一条原始档案被 create 多次仍得到同一 id
 * （本模块增改删均不可变，不会因同 id 静默覆盖）；需要区分同日同事项的多份档案时，
 * 调用方可显式传 id/title 或通过 add 返回的 entry.id 自行区分。
 */
function makeId(date, affairId) {
  return `ka-${hash([date, affairId].join('|'))}`;
}

/** 读函数统一取列表：接受数组或 {list:[]} */
function listOf(archive) {
  if (Array.isArray(archive)) return archive;
  if (archive && Array.isArray(archive.list)) return archive.list;
  return [];
}

/** 返回数组本身，附非枚举 .list 别名，兼容 {list} 风格调用方 */
function listResult(list) {
  try {
    Object.defineProperty(list, 'list', { value: list, enumerable: false, configurable: true });
  } catch (e) { /* 忽略：数组仍可正常返回 */ }
  return list;
}

/** 命主/八字摘要 */
function birthChartSummary(v) {
  if (v === undefined || v === null || v === '') return '';
  if (typeof v === 'string') return v.trim();
  const one = (x) => {
    if (x === undefined || x === null) return '';
    if (typeof x !== 'object') return text(x);
    const who = text(pick(x, ['name', '姓名', '命主', 'nickname']));
    const bz = text(pick(x, ['ganzhi', 'bazi', '八字', '四柱', 'pillars', 'siZhu']));
    if (who && bz) return `${who}：${bz}`;
    return who || bz || text(x);
  };
  if (Array.isArray(v)) return v.map(one).filter(Boolean).join('；');
  return one(v);
}

/** 维度归一：接受数组或对象映射，并兼容 key/label 写法 */
function normalizeDimensions(v) {
  const arr = Array.isArray(v)
    ? v
    : (v && typeof v === 'object')
      ? Object.keys(v).map((k) => (v[k] && typeof v[k] === 'object' && !Array.isArray(v[k]))
        ? { id: k, ...v[k] }
        : { id: k, title: v[k] })
      : [];
  return arr.map((d, i) => {
    if (d && typeof d === 'object' && !Array.isArray(d)) {
      return {
        id: text(pick(d, ['id', 'key'])),
        title: text(pick(d, ['title', 'label', 'name'])),
        verdict: text(pick(d, ['verdict', 'judgement', '结论'])),
        score: num(pick(d, ['score', '评分'])),
        note: text(pick(d, ['note', 'reason', 'detail', '说明'])),
        source: text(pick(d, ['source', '依据']))
      };
    }
    return { id: `dim-${i + 1}`, title: text(d), verdict: '', score: null, note: '', source: '' };
  });
}

function normalizeTags(v) {
  const raw = Array.isArray(v) ? v : (typeof v === 'string' ? v.split(/[,，、\s]+/) : []);
  const out = [];
  for (const t of raw) {
    const s = text(t);
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

function normalizeEvidence(v) {
  if (v === undefined || v === null || v === '') return [];
  const raw = Array.isArray(v) ? v : [v];
  return raw.map((x) => {
    if (x && typeof x === 'object') {
      const rule = text(pick(x, ['rule', 'name', 'title', '条目']));
      const reason = text(pick(x, ['reason', 'note', 'detail', '说明']));
      const source = text(pick(x, ['source', '出处']));
      return [rule, reason, source].filter(Boolean).join(' · ');
    }
    return text(x);
  }).filter(Boolean);
}

/* ======================== 公开 API ======================== */

/**
 * 规范化一条档案。所有缺字段填空，绝不抛错。
 * @param {object} entry 原始档案/日课结果
 * @returns {object} 档案条目
 */
export function create(entry) {
  const src = asObject(entry);
  const now = nowISO();
  const createdAt = iso(pick(src, ['createdAt', '建档时间']), now);
  const updatedAt = iso(pick(src, ['updatedAt', '更新时间']), createdAt);

  const date = dateKey(pick(src, ['date', '日期', 'solarDate', 'solar']));
  const affairId = text(pick(src, ['affairId', 'affair', '事项ID']));
  const id = text(pick(src, ['id', '档案编号'])) || makeId(date, affairId);

  // 四柱：兼容字符串与 {year,month,day,hour} 结构（含 report/recommend 的 key/label 维度写法）
  const gzRaw = pick(src, ['ganzhi', '干支', '四柱', 'pillars', 'siZhu', 'fourPillars']);
  let ganzhi = '';
  const pillars = { year: '', month: '', day: '', hour: '' };
  if (gzRaw && typeof gzRaw === 'object' && !Array.isArray(gzRaw)) {
    pillars.year = text(pick(gzRaw, ['year', 'y', '年柱']));
    pillars.month = text(pick(gzRaw, ['month', 'm', '月柱']));
    pillars.day = text(pick(gzRaw, ['day', 'd', '日柱']));
    pillars.hour = text(pick(gzRaw, ['hour', 'h', 'time', '时柱']));
    ganzhi = [pillars.year, pillars.month, pillars.day, pillars.hour].filter(Boolean).join(' ');
  } else {
    ganzhi = text(gzRaw);
  }

  return {
    id,
    title: text(pick(src, ['title', '标题', 'name'])) || [text(pick(src, ['affairName', '事项名称'])), date].filter(Boolean).join(' · ') || '未命名日课',
    date,
    affairId,
    affairName: text(pick(src, ['affairName', '事项名称', 'affairLabel'])),
    ganzhi,
    pillars,
    lunar: text(pick(src, ['lunar', '农历', 'lunarDate'])),
    verdict: text(pick(src, ['verdict', '结论', 'judgement'])),
    score: num(pick(src, ['score', '评分', '总分'])),
    grade: text(pick(src, ['grade', '等级', '级别'])),
    duanyu: text(pick(src, ['duanyu', '断语', '判词'])),
    dimensions: normalizeDimensions(pick(src, ['dimensions', '各维评分', 'parts'])),
    shichen: text(pick(src, ['shichen', '时辰', 'bestShichen'])),
    zuoshan: text(pick(src, ['zuoshan', '坐山'])),
    birthCharts: birthChartSummary(pick(src, ['birthCharts', '命主', 'birthChart', '命盘'])),
    document: text(pick(src, ['document', '文书', 'documentText'])),
    evidence: normalizeEvidence(pick(src, ['evidence', '依据', 'basis', 'sources'])),
    tags: normalizeTags(pick(src, ['tags', '标签'])),
    note: text(pick(src, ['note', '备注', '说明'])),
    createdAt,
    updatedAt
  };
}

/**
 * 校验档案（宽松：只报明确问题，不抛错）
 * @returns {{ok:boolean, errors:string[]}}
 */
export function validate(entry) {
  const errors = [];
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    return { ok: false, errors: ['档案须为对象'] };
  }
  const src = entry;
  const date = dateKey(pick(src, ['date', '日期', 'solarDate', 'solar']));
  if (!date) errors.push('date: 不能为空');
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.push('date: 不能识别为公历日期（建议 YYYY-MM-DD）');

  for (const k of ['id', 'title', 'affairId', 'affairName', 'verdict', 'grade', 'duanyu', 'shichen', 'zuoshan', 'note']) {
    const v = src[k];
    if (v !== undefined && v !== null && typeof v === 'object') errors.push(`${k}: 须为字符串`);
  }
  const dims = pick(src, ['dimensions', '各维评分', 'parts']);
  if (dims !== '' && !Array.isArray(dims) && !(dims && typeof dims === 'object')) errors.push('dimensions: 须为数组或对象');
  const tags = pick(src, ['tags', '标签']);
  if (tags !== '' && !Array.isArray(tags) && typeof tags !== 'string') errors.push('tags: 须为数组');
  const score = pick(src, ['score', '评分', '总分']);
  if (score !== '' && num(score) === null) errors.push('score: 须为数字');
  return { ok: errors.length === 0, errors };
}

/**
 * 新增档案（不可变）
 * @returns {{list:object[], entry:object}}
 */
export function add(archive, entry) {
  const item = create(entry);
  const list = [...listOf(archive), item];
  return { list, entry: item };
}

/**
 * 更新档案（不可变），返回新列表；id 与 createdAt 保持不变，updatedAt 刷新
 */
export function update(archive, id, patch) {
  const p = asObject(patch);
  const now = iso(p.updatedAt, nowISO());
  const list = listOf(archive).map((e) => {
    if (!e || e.id !== id) return e;
    const merged = { ...e, ...p, id: e.id, createdAt: iso(p.createdAt, e.createdAt), updatedAt: now };
    return create(merged);
  });
  return listResult(list);
}

/** 删除档案（不可变），返回新列表 */
export function remove(archive, id) {
  return listResult(listOf(archive).filter((e) => !e || e.id !== id));
}

/** 检索范围边界：补齐短日期 */
function bound(v, upper) {
  const s = String(v || '').trim();
  if (/^\d{4}$/.test(s)) return upper ? `${s}-12-31` : `${s}-01-01`;
  if (/^\d{4}-\d{2}$/.test(s)) return upper ? `${s}-31` : `${s}-01`;
  return s;
}

/**
 * 按 {keyword, affairId, fromDate, toDate, grade, tag} 过滤；tag 可为字符串或数组（任一命中）
 */
export function search(archive, query = {}) {
  const q = asObject(query);
  const kw = text(pick(q, ['keyword', '关键词'])).toLowerCase();
  const affairId = text(pick(q, ['affairId', '事项ID']));
  const grade = text(pick(q, ['grade', '等级']));
  const tags = normalizeTags(pick(q, ['tag', 'tags', '标签']));
  const from = bound(pick(q, ['fromDate', '起始日期']), false);
  const to = bound(pick(q, ['toDate', '结束日期']), true);

  const list = listOf(archive).filter((e) => {
    if (!e || typeof e !== 'object') return false;
    if (affairId && e.affairId !== affairId) return false;
    if (grade && e.grade !== grade) return false;
    if (from && (!e.date || e.date < from)) return false;
    if (to && (!e.date || e.date > to)) return false;
    if (tags.length && !tags.some((t) => (e.tags || []).includes(t))) return false;
    if (kw) {
      const dims = (e.dimensions || []).map((d) => [d.id, d.title, d.verdict, d.note, d.source].join(' ')).join(' ');
      const hay = [e.id, e.title, e.date, e.affairId, e.affairName, e.ganzhi, e.lunar,
        e.verdict, e.grade, e.score, e.duanyu, e.shichen, e.zuoshan, e.birthCharts,
        e.document, (e.tags || []).join(' '), (e.evidence || []).join(' '), e.note, dims]
        .join(' ').toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });
  return listResult(list);
}

/** 比较两条档案的新旧：先 createdAt，后 date */
function newer(a, b) {
  const ca = String(a.createdAt || ''), cb = String(b.createdAt || '');
  if (ca !== cb) return ca > cb ? 1 : -1;
  const da = String(a.date || ''), db = String(b.date || '');
  if (da !== db) return da > db ? 1 : -1;
  return 0;
}

/** 统计：总数、按事项、按等级、最新一份 */
export function stats(archive) {
  const list = listOf(archive);
  const byAffair = {}, byGrade = {};
  let latest = null;
  for (const e of list) {
    if (!e || typeof e !== 'object') continue;
    const a = e.affairName || e.affairId || '未分类';
    const g = e.grade || '未评级';
    byAffair[a] = (byAffair[a] || 0) + 1;
    byGrade[g] = (byGrade[g] || 0) + 1;
    if (!latest || newer(e, latest) > 0) latest = e;
  }
  return { total: list.length, byAffair, byGrade, latest };
}

function cell(v) {
  const s = text(v);
  return s ? s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ') : '—';
}

/** 可读的档案详情 Markdown（含四柱/结论/各维评分/断语/文书/依据摘要） */
export function toMarkdown(entry) {
  const e = create(entry);
  const L = [];
  L.push(`# 日课档案 · ${e.title || '未命名日课'}`);
  L.push('');
  L.push('## 基本信息');
  L.push('');
  L.push(`- 档案编号：\`${e.id}\``);
  L.push(`- 公历日期：${cell(e.date)}`);
  L.push(`- 事项：${cell(e.affairName)}${e.affairId ? `（${cell(e.affairId)}）` : ''}`);
  L.push(`- 农历：${cell(e.lunar)}`);
  L.push(`- 时辰：${cell(e.shichen)}`);
  L.push(`- 坐山：${cell(e.zuoshan)}`);
  L.push(`- 标签：${e.tags.length ? e.tags.join('、') : '—'}`);
  L.push(`- 建档时间：${cell(e.createdAt)}　更新时间：${cell(e.updatedAt)}`);
  if (e.note) L.push(`- 备注：${e.note}`);
  L.push('');

  L.push('## 四柱（干支）');
  L.push('');
  if (e.ganzhi) {
    L.push(`\`${e.ganzhi}\``);
  }
  L.push('');
  L.push('| 年柱 | 月柱 | 日柱 | 时柱 |');
  L.push('| --- | --- | --- | --- |');
  L.push(`| ${cell(e.pillars.year)} | ${cell(e.pillars.month)} | ${cell(e.pillars.day)} | ${cell(e.pillars.hour)} |`);
  L.push('');

  L.push('## 综合结论');
  L.push('');
  L.push(`- 结论：${cell(e.verdict)}`);
  L.push(`- 评分：${e.score === null ? '—' : e.score}`);
  L.push(`- 等级：${cell(e.grade)}`);
  if (e.birthCharts) L.push(`- 命主摘要：${e.birthCharts}`);
  L.push('');

  L.push('## 各维评分');
  L.push('');
  if (e.dimensions.length) {
    L.push('| 编号 | 维度 | 结论 | 评分 |');
    L.push('| --- | --- | --- | --- |');
    for (const d of e.dimensions) {
      L.push(`| ${cell(d.id)} | ${cell(d.title)} | ${cell(d.verdict)} | ${d.score === null ? '—' : d.score} |`);
    }
  } else {
    L.push('（未留档各维评分）');
  }
  L.push('');

  L.push('## 断语');
  L.push('');
  L.push(e.duanyu || '（未留档断语）');
  L.push('');

  L.push('## 择日文书');
  L.push('');
  L.push(e.document ? `> ${e.document.replace(/\r?\n/g, '\n> ')}` : '（未留档文书）');
  L.push('');

  L.push('## 依据摘要');
  L.push('');
  const basis = [...e.evidence];
  for (const d of e.dimensions) {
    const s = [d.title, d.note, d.source].filter(Boolean).join('：');
    if (s) basis.push(s);
  }
  if (basis.length) basis.forEach((b) => L.push(`- ${b}`));
  else L.push('（未留档具体依据；请回溯当时规则包与数据表）');
  L.push('');
  L.push('---');
  L.push('');
  L.push(`> ${boundaryNote()}`);
  L.push('');
  return L.join('\n');
}

/** 导出为版本化 JSON 字符串 */
export function exportJSON(archive) {
  const list = listOf(archive).map((e) => create(e));
  const payload = {
    [EXPORT_MARK]: true,
    version: VERSION,
    exportedAt: nowISO(),
    count: list.length,
    list
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * 导入版本化 JSON（字符串或已解析对象），容错：坏项跳过并记错误，好项尽量保留
 * @returns {{ok:boolean, list:object[], errors:string[]}}
 */
export function importJSON(json) {
  let payload = json;
  if (typeof json === 'string') {
    try { payload = JSON.parse(json); }
    catch (e) { return { ok: false, list: [], errors: ['JSON 解析失败'] }; }
  }
  const errors = [];
  let obj = asObject(payload);
  if (Array.isArray(payload)) obj = { list: payload };
  if (!obj[EXPORT_MARK]) errors.push('非日课档案格式（缺 __keArchive 标记）');
  const ver = obj.version === undefined || obj.version === null ? '' : String(obj.version);
  if (!ver) errors.push('缺版本标识');
  else if (ver !== VERSION && !ver.startsWith(`${VERSION.split('.')[0]}.`)) {
    errors.push(`版本不兼容：${ver}（当前 ${VERSION}）`);
  }

  let rawList = obj.list;
  if (!Array.isArray(rawList)) {
    const data = asObject(obj.data);
    rawList = Array.isArray(data.list) ? data.list : undefined;
  }
  if (!Array.isArray(rawList)) {
    errors.push('list: 须为数组');
    return { ok: false, list: [], errors };
  }

  const list = [];
  const seen = new Set();
  rawList.forEach((item, i) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push(`list[${i}]: 须为对象，已跳过`);
      return;
    }
    const e = create(item);
    if (seen.has(e.id)) errors.push(`list[${i}]: id 重复（${e.id}），仍保留该项`);
    seen.add(e.id);
    list.push(e);
  });
  return { ok: errors.length === 0, list, errors };
}

/** 边界声明 */
export function boundaryNote() {
  return '日课档案为文化层择日结果的留档，仅供回溯、复盘与文化研究，不构成现实决策依据；不替代师承口传、现场实测与专业意见。';
}

export const KeArchive = {
  VERSION,
  create,
  validate,
  add,
  update,
  remove,
  search,
  stats,
  toMarkdown,
  exportJSON,
  importJSON,
  boundaryNote
};

export default KeArchive;
