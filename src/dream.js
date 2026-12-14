/**
 * dream.js — 梦境解读引擎（民俗象征解读版）
 *
 * 数据由 data/dream-tables.json 提供：前端 fetch 后通过 loadData(tables) 注入，
 * Node 端可直接 import JSON 注入后再调用 interpret / symbolOf。
 *
 * 【边界（严格）】梦境解读是民俗文化／心理象征层参考，非预言、非确定性，
 * 不构成现实决策或心理／医疗依据。不输出「梦到 X 必有灾／必发财」等
 * 确定性或恐吓措辞；所有返回均带 source 与 boundary。
 */

/** 模块默认持有的数据表（由 loadData 注入） */
let TABLES = null;

/** 全部返回共用的边界说明 */
const BOUNDARY = '梦境解读为民俗文化／心理象征层参考，非预言、非确定性判断，不构成现实决策或心理／医疗依据；梦境感受因人而异，心理层说明为现代心理学通俗说法，非专业心理咨询。';

/** 统一来源说明 */
const SOURCE = '传统层部分意象据维基文库公版《周公解夢》在线原文（节录见 docs/协纪原文/梦境-典籍摘录.md）；其余为民俗象征通说，非典籍原文，原文待考，各解梦流派有异；心理层为现代心理学通俗说法。';

export function loadData(tables) {
  if (!tables || typeof tables !== 'object') throw new TypeError('loadData: 需传入数据表对象');
  TABLES = tables;
  return TABLES;
}

function useTables(tables) {
  const t = tables || TABLES;
  if (!t || typeof t !== 'object' || !t.symbols || typeof t.symbols !== 'object') {
    throw new Error('尚未注入梦境数据表，请先调用 loadData(tables) 或向函数显式传入 tables');
  }
  return t;
}

export function boundaryNote() {
  return BOUNDARY;
}

/** 意象匹配：从 symbols 的键与 aliases 构造词条，长词优先。 */
function buildMatcher(t) {
  const entries = [];
  for (const [word, def] of Object.entries(t.symbols || {})) {
    if (!def || typeof def !== 'object') continue;
    const seen = new Set();
    for (const w of [word, ...(Array.isArray(def.aliases) ? def.aliases : [])]) {
      if (typeof w !== 'string') continue;
      const s = w.trim();
      if (s && !seen.has(s)) { seen.add(s); entries.push({ word, alias: s }); }
    }
  }
  entries.sort((a, b) => b.alias.length - a.alias.length);
  return entries;
}

/**
 * 从梦文本中提取意象词。
 * @returns {Array<{word:string, category:string}>} 数据表标准意象名与分类
 */
export function extractImages(text, tables) {
  const t = useTables(tables);
  const s = String(text == null ? '' : text);
  const matcher = buildMatcher(t);
  const found = [];
  const taken = []; // 已匹配的原文区间，避免「飞翔」与「飞」重复计数
  for (const { word, alias } of matcher) {
    let from = 0;
    while (from <= s.length - alias.length) {
      const idx = s.indexOf(alias, from);
      if (idx < 0) break;
      const end = idx + alias.length;
      const overlap = taken.some(([a, b]) => idx < b && end > a);
      if (!overlap && t.symbols[word] && !found.some((f) => f.word === word)) {
        found.push({ word, category: t.symbols[word].category || '其他' });
        taken.push([idx, end]);
        break;
      }
      from = idx + 1;
    }
  }
  found.sort((a, b) => {
    const ia = s.indexOf(a.word);
    const ib = s.indexOf(b.word);
    return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib);
  });
  return found;
}

/** verdict 仅作象征倾向标注；对外统一转成非确定性话术。 */
function emotionLabel(verdict) {
  switch (verdict) {
    case '吉': return '顺遂';
    case '凶': return '警示';
    case '象征提醒': return '提醒';
    case '平':
    default: return '平和';
  }
}

/**
 * 单意象查询。未收录的意象返回 null（不抛错）。
 */
export function symbolOf(word, tables) {
  const t = useTables(tables);
  const s = String(word == null ? '' : word).trim();
  let entry = t.symbols[s];
  let key = s;
  if (!entry) {
    // 支持别名查询，如「飞翔」→「飞」、「大水」→「水」
    for (const [k, def] of Object.entries(t.symbols || {})) {
      if (def && Array.isArray(def.aliases) && def.aliases.includes(s)) {
        entry = def;
        key = k;
        break;
      }
    }
  }
  if (!entry) return null;
  const tr = entry.traditional || {};
  const ps = entry.psychological || {};
  return {
    image: key,
    category: entry.category || '其他',
    traditional: {
      meaning: tr.meaning || '',
      emotion: emotionLabel(tr.verdict),
      source: tr.source || (t._source || SOURCE)
    },
    psychological: {
      meaning: ps.meaning || '',
      note: ps.note || '现代心理学通俗说法，非专业心理咨询。'
    },
    source: tr.source || (t._source || SOURCE),
    boundary: BOUNDARY
  };
}

/** 意象 → 主题归类（未列出者归入「情绪」）。 */
const IMAGE_THEMES = {
  '水': '情绪', '火': '情绪', '雷': '情绪', '雪': '情绪', '月亮': '情绪',
  '哭': '情绪', '笑': '情绪', '血': '情绪', '追赶': '情绪', '坠落': '情绪',
  '考试': '情绪', '死人': '情绪',
  '山': '自我', '树': '自我', '飞': '自我', '牙齿': '自我', '头发': '自我',
  '马': '自我', '指甲': '自我',
  '蛇': '变化', '桥': '变化', '路': '变化', '门': '变化', '鸟': '变化', '蝴蝶': '变化',
  '婴儿': '人际', '结婚': '人际', '朋友': '人际', '母亲': '人际',
  '房子': '处境', '车': '处境', '猫': '处境', '狗': '处境', '吃': '处境',
  '鱼': '财物', '钱': '财物'
};

function buildThemes(images, t) {
  const counts = new Map();
  for (const img of images) {
    const name = IMAGE_THEMES[img.word] || '情绪';
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  const themes = [];
  for (const [name, count] of counts) {
    themes.push({
      name,
      text: (t.themes && t.themes[name]) || `${name}相关的象征线索。`,
      count
    });
  }
  if (!themes.length) themes.push({ name: '情绪', text: (t.themes && t.themes['情绪']) || '', count: 0 });
  return themes.slice(0, 4);
}

/**
 * 主入口：interpret({ text, date, emotion? })
 * @returns {{dream:{text,images}, symbols, overall:{verdict,text}, themes, advice, source, boundary}}
 */
export function interpret(ctx, tables) {
  const t = useTables(tables);
  const input = ctx && typeof ctx === 'object' ? ctx : {};
  const text = String(input.text == null ? '' : input.text);
  const date = input.date ? String(input.date) : '';
  const emotion = input.emotion ? String(input.emotion) : '';

  const images = extractImages(text, t);
  const symbols = images.map((img) => symbolOf(img.word, t));

  // 象征倾向统计（仅决定温和的 overall 话术，不预测具体事件）
  const tally = { '顺遂': 0, '警示': 0, '平和': 0, '提醒': 0 };
  for (const s of symbols) {
    if (Object.prototype.hasOwnProperty.call(tally, s.traditional.emotion)) tally[s.traditional.emotion] += 1;
  }
  let verdict = '平';
  if (tally['警示'] > 0 || tally['提醒'] > 0) verdict = '象征提醒';
  else if (tally['顺遂'] > tally['平和'] && tally['顺遂'] > 0) verdict = '吉';

  const verdictText = {
    '吉': '意象在传统民俗中多偏顺遂的象征，可作为留意当下、顺势而为的参考。',
    '凶': '部分意象传统上带有警示色彩，宜当作提醒而非定论，从容看待即可。',
    '平': '意象象征倾向平和，可按需记录与回味，不必过度解读。',
    '象征提醒': '意象整体更像一种象征提醒：可借此关注近期情绪、节奏或人际状态，而非预断吉凶。'
  }[verdict];
  const emotionNote = emotion ? `你标注的情绪是「${emotion}」，这份主观感受比任何象征词都更值得留意。` : '';
  const dateNote = date ? `记录于 ${date}。` : '';
  const overallText = `${dateNote}${emotionNote}${verdictText}${symbols.length ? `本次提取到 ${symbols.length} 个意象，可结合下方两层解读参看。` : '本次未匹配到表中意象，可写下梦境原文与感受自行回味。'}以上均为象征层参考，非预言或确定性判断。`;

  const themes = buildThemes(images, t);

  const advice = [
    { text: '可先把梦境与醒来时的感受如实记下来，过几天回看，常比即时解读更有意思。', type: '民俗' },
    { text: '留意近期情绪与压力变化；梦境中的感受往往是了解自己的温和入口。', type: '心理' }
  ];
  if (symbols.some((s) => s.traditional.emotion === '提醒') || emotion) {
    advice.push({ text: '若梦带来的情绪持续困扰你、影响睡眠或日常生活，可考虑寻求专业心理咨询或医疗帮助。', type: '心理' });
  }

  return {
    dream: { text, images },
    symbols,
    overall: { verdict, text: overallText },
    themes: themes.map(({ name, text }) => ({ name, text })),
    advice,
    source: (t._source || SOURCE),
    boundary: BOUNDARY
  };
}

export const Dream = {
  loadData, interpret, extractImages, symbolOf, boundaryNote
};
export default Dream;
