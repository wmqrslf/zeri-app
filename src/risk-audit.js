/**
 * risk-audit.js — 专业风险审计：专业择师定课前的七维自查清单
 *
 * 把工程中已有的择日维度（大煞否决 / 德神解凶 / 建除宜忌 / 造葬坐山分金 /
 * 神煞冲克 / 造命喜用 / 时辰辅助）组织成一份「定课前必须自查」的清单。
 * 本模块只给出条件性意见（可否用此课、若要使用需满足什么条件），
 * 不替用户裁决，不替师承定课，不构成现实决策依据。
 *
 * 只新建本文件，不改动工程内任何现有文件。所有判断均为民俗文化层，
 * 关键词近似匹配，流派有异，原文多待考；不宣称权威。
 */

/** 七维自查清单定义（顺序即 auditContext().checks 的顺序） */
export const CHECKLIST = [
  {
    id: 'daSha',
    title: '大煞否决',
    desc: '先查月破、四离、四绝、十恶大败、杨公忌、重丧等大煞；传统义例认为大煞德神不可解，一票否决。',
    source: '《协纪辩方书》义例（凶煞分级·大煞否决，流派有异，原文待考）'
  },
  {
    id: 'deShen',
    title: '德神解凶',
    desc: '查天德、月德、天德合、月德合、岁德、岁德合、天赦是否临日，能否化解小煞；大煞不在可解之列。',
    source: '《协纪辩方书》义例（德神解凶，流派有异，原文待考）'
  },
  {
    id: 'jianshu',
    title: '建除宜忌',
    desc: '按当日建除（建除满平定执破危成收开闭）核对本事项宜忌；忌条只作警告提示，不直接裁决。',
    source: '建除宜忌表（整理本，各通书条目有异；本模块为关键词近似匹配）'
  },
  {
    id: 'chuanshan',
    title: '川山分金（造葬）',
    desc: '营造/丧葬须先定坐山，再看分金、兼向与日课三位一体；无坐山则本维度不适用并给出警告。',
    source: '传统造葬心法（分金度数涉及师承口传，原文待考，不作施工依据）'
  },
  {
    id: 'shenshaChong',
    title: '神煞冲克',
    desc: '复核神煞之间及与坐山、主命的冲刑害克；只列风险与规避方向，不替用户取舍。',
    source: '神煞冲刑害克通例（民俗文化层，流派有异）'
  },
  {
    id: 'zaoming',
    title: '命主喜用（造命）',
    desc: '有命主八字时，按日课是否补益喜用、助忌为祸作自查；无八字则不适用。',
    source: '传统造命心法（民俗参考，流派有异，原文待考）'
  },
  {
    id: 'shichen',
    title: '时辰辅助',
    desc: '日为纲、时为目；检查是否有吉时可选，仅作定课辅助，不单凭时辰定吉凶。',
    source: '时辰吉凶通例（五鼠遁·时辰神煞，原文待考）'
  }
];

/* ======================== 通用小工具（自包含，不依赖现有文件） ======================== */

const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

function asObject(v) {
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
}

function asArray(v) {
  return Array.isArray(v) ? v : [];
}

/** 安全转中文可读文本 */
function toText(v, depth = 0) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return v.map((x) => toText(x, depth + 1)).filter(Boolean).join('、');
  if (depth > 2) return '';
  for (const k of ['name', 'label', 'title', 'verdict', 'summary', 'detail', 'text', 'value', 'rule', 'note']) {
    if (v[k] !== undefined && v[k] !== null && v[k] !== '') return toText(v[k], depth + 1);
  }
  try { return JSON.stringify(v); } catch (e) { return String(v); }
}

/** 取名字（神煞名 / 规则包名 / 建除名） */
function toName(v) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return v.map(toName).filter(Boolean).join('、');
  const o = asObject(v);
  for (const k of ['name', 'label', 'title', 'rule', '名称', '神煞', '方']) {
    if (o[k] !== undefined && o[k] !== null && o[k] !== '') return toText(o[k]).trim();
  }
  return '';
}

/** 取结论文本（对象取 verdict/result，其余直接转文本） */
function verdictText(v) {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const o = asObject(v);
    if (o.verdict !== undefined && o.verdict !== null && o.verdict !== '') return toText(o.verdict).trim();
    if (o.result !== undefined && o.result !== null && o.result !== '') return toText(o.result).trim();
  }
  return toText(v).trim();
}

function scoreOf(v) {
  if (v && typeof v === 'object' && !Array.isArray(v) && typeof v.score === 'number' && Number.isFinite(v.score)) return v.score;
  return null;
}

/** 归一化：去空白、去括号注释、去「日」尾，便于关键词比对 */
function normalize(v) {
  return toText(v)
    .replace(/\s+/g, '')
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/日$/, '')
    .trim();
}

/** 大煞 / 德神 / 小煞词表：与 engine.js 的通行口径一致，此处内联以免耦合 */
const DA_SHA = ['月破', '四离', '四绝', '十恶大败', '杨公忌', '重丧', '日破（冲日）', '日破', '岁破'];
const DE_SHEN = ['天德', '月德', '天德合', '月德合', '岁德', '岁德合', '天赦'];
const XIAO_SHA = ['受死', '红沙', '阴阳错', '血刃', '小耗', '大耗', '土府', '土符', '地囊', '月煞', '岁煞', '劫煞', '灾煞', '死气', '复日'];

const hitsAny = (name, words) => {
  const n = normalize(name);
  if (!n) return false;
  return words.some((w) => { const x = normalize(w); return x && (n === x || n.includes(x) || x.includes(n)); });
};

/** 十二建除通行忌条（整理本，关键词级；与 data/jianshu-yiji.json 口径相近，流派有异） */
const JIANSHU_TABOO = {
  建: ['动土', '修造', '安床', '安葬', '开市', '纳财', '移徙', '入宅'],
  除: ['嫁娶', '安葬', '开市', '入宅', '移徙', '栽种', '求财'],
  满: ['安葬', '动土', '修造', '服药', '医疗', '诉讼'],
  平: ['动土', '开市', '安葬', '出行'],
  定: ['出行', '移徙', '入宅', '动土', '诉讼'],
  执: ['嫁娶', '出行', '移徙', '入宅', '开市', '交易', '动土', '修造', '安葬', '安床'],
  破: ['嫁娶', '开市', '交易', '出行', '移徙', '入宅', '动土', '修造', '安葬', '上任', '入学', '词讼'],
  危: ['嫁娶', '出行', '移徙', '入宅', '开市', '交易', '乘船', '登高'],
  成: ['诉讼', '词讼', '拆卸', '医疗'],
  收: ['嫁娶', '出行', '移徙', '入宅', '开市', '交易', '安葬', '动土', '修造', '掘井', '诉讼'],
  开: ['安葬', '伐木', '诉讼'],
  闭: ['嫁娶', '开市', '交易', '出行', '移徙', '入宅', '安床', '动土', '上任', '入学', '医疗']
};

/** 事项别名：现代叫法与传统宜忌条目的粗略对应（仅用于关键词提示） */
const AFFAIR_SYNONYMS = {
  嫁娶: ['结婚', '婚嫁', '娶妻', '嫁女', '婚姻'],
  安葬: ['下葬', '丧葬', '迁坟', '启攒', '入殓', '葬'],
  动土: ['开工', '起基', '破土'],
  修造: ['装修', '修缮', '建造', '营造'],
  开市: ['开业', '开张', '开店'],
  签约: ['签合同', '立券', '订盟', '契约'],
  出行: ['出差', '旅行', '远行'],
  移徙: ['搬家', '搬迁'],
  入宅: ['搬入', '乔迁', '新居', '搬家'],
  医疗: ['求医', '治病', '看病', '手术', '针灸'],
  祭祀: ['祭祖', '拜神'],
  入学: ['上学', '读书', '考试'],
  上任: ['赴任', '就职'],
  纳财: ['求财', '进财', '收款']
};

function aliasSet(v) {
  const s = normalize(v);
  const set = new Set(s ? [s] : []);
  for (const [canon, list] of Object.entries(AFFAIR_SYNONYMS)) {
    if (s === canon || list.includes(s)) { set.add(canon); list.forEach((x) => set.add(normalize(x))); }
  }
  return set;
}

/** 事项是否命中一组宜/忌条目；命中返回原条目，否则返回空串 */
function affairHits(items, affair) {
  const a = aliasSet(affair);
  if (!a.size) return '';
  for (const item of asArray(items)) {
    const raw = toText(item);
    const i = aliasSet(raw);
    if (!i.size) continue;
    const hit = [...a].some((x) => [...i].some((y) => x === y || (x.length >= 2 && y.includes(x)) || (y.length >= 2 && x.includes(y))));
    if (hit) return raw;
  }
  return '';
}

/** 从 shenshaList 提取大煞 / 德神 / 小煞名（只在调用方未显式给大煞或德神时使用） */
function deriveByWords(list, words) {
  return asArray(list).map(toName).filter((n) => n && hitsAny(n, words));
}

function deriveSmallSha(list) {
  return asArray(list).map(toName).filter((n) => n && hitsAny(n, XIAO_SHA) && !hitsAny(n, DA_SHA));
}

/** 判定未解大煞：未提供 bigShaUnresolved 时，按「大煞德神不可解」默认全部未解 */
function unresolvedBigSha(ctx, all) {
  const flag = ctx.bigShaUnresolved;
  if (flag === false) return [];
  if (flag === true) return all.slice();
  if (typeof flag === 'string') return all.filter((n) => normalize(n) === normalize(flag));
  if (Array.isArray(flag)) {
    const set = new Set(flag.map(normalize).filter(Boolean));
    return set.size ? all.filter((n) => set.has(normalize(n))) : [];
  }
  if (flag && typeof flag === 'object') {
    const o = asObject(flag);
    const unresolved = asArray(o.unresolved !== undefined ? o.unresolved : o.names).map(normalize).filter(Boolean);
    const resolved = asArray(o.resolved).map(normalize).filter(Boolean);
    if (unresolved.length) return all.filter((n) => unresolved.includes(normalize(n)));
    return all.filter((n) => !resolved.includes(normalize(n)));
  }
  return all.slice();
}

/** 判断事项是否造葬类 */
function isZaozang(ctx, affair) {
  if (ctx.categoryIsZaozang === true) return true;
  if (ctx.categoryIsZaozang === false && !hasOwn(ctx, 'category')) return false;
  const cat = normalize(ctx.category);
  if (['营造', '丧葬', '造葬', '安葬', '修造', '建筑'].some((x) => cat && (cat === x || cat.includes(x) || x.includes(cat)))) return true;
  return /安葬|下葬|丧葬|迁坟|启攒|修造|营造|起基|动土/.test(affair);
}

/**
 * 对给定 ctx 逐维自查。
 * @param {object} ctx 可含 {dayInfo, shenshaList, affairName, category, zuoshan,
 *   bigSha:[名], deShen:[名], jianshu, zaomingVerdict, shichenBest,
 *   packVerdicts, categoryIsZaozang, hasBirthChart, bigShaUnresolved}
 * 缺字段一律按「不适用」处理，不抛错。
 * @returns {{checks:Array, verdict:string, conditions:string[], score:number, note:string}}
 */
export function auditContext(ctx = {}) {
  const c = asObject(ctx);
  const meta = {};
  for (const item of CHECKLIST) meta[item.id] = item;

  const checks = [];
  const conditions = [];
  const add = (id, status, detail) => checks.push({ id, title: meta[id].title, status, detail, source: meta[id].source });
  const cond = (text) => { if (text && !conditions.includes(text)) conditions.push(text); };

  const affair = normalize(c.affairName);
  const shenshaProvided = hasOwn(c, 'shenshaList');
  const ss = asArray(c.shenshaList);

  /* ① 大煞否决 */
  const allBigSha = hasOwn(c, 'bigSha')
    ? asArray(c.bigSha).map(toName).filter(Boolean)
    : (shenshaProvided ? deriveByWords(ss, DA_SHA) : []);
  const unresolved = unresolvedBigSha(c, allBigSha);
  const bigInfoProvided = hasOwn(c, 'bigSha') || hasOwn(c, 'bigShaUnresolved') || shenshaProvided;
  if (unresolved.length) {
    add('daSha', '否决', `命中未解大煞[${unresolved.join('、')}]；传统义例认为大煞德神不可解，定课前须一票否决（民俗层提示）。`);
    cond(`大煞[${unresolved.join('、')}]未解：若要使用，须另择无此大煞之日，并由师承复核化解依据（本模块不认定大煞可解）。`);
  } else if (!bigInfoProvided) {
    add('daSha', '不适用', '未提供大煞或神煞信息，本维度未参与判断。');
  } else if (allBigSha.length) {
    add('daSha', '通过', `已记录大煞[${allBigSha.join('、')}]，但按传入口径标记为已解；仍须师承复核化解依据。`);
    cond(`大煞[${allBigSha.join('、')}]已按传入口径标记化解：若要使用，须核实化解依据并由师承复核，本模块不独立认定。`);
  } else {
    add('daSha', '通过', '未见大煞命中；此为民俗义例关键词筛查，非权威结论。');
  }

  /* ② 德神解凶 */
  const deShen = hasOwn(c, 'deShen') ? asArray(c.deShen).map(toName).filter(Boolean) : (shenshaProvided ? deriveByWords(ss, DE_SHEN) : []);
  const smallSha = shenshaProvided ? deriveSmallSha(ss) : [];
  const deInfoProvided = hasOwn(c, 'deShen') || shenshaProvided;
  if (!deInfoProvided) {
    add('deShen', '不适用', '未提供德神或神煞信息，本维度未参与判断。');
  } else if (deShen.length && smallSha.length) {
    add('deShen', '通过', `德神[${deShen.join('、')}]临日，已化解小煞[${smallSha.join('、')}]（德神解凶义例）；大煞不在可解之列。`);
  } else if (deShen.length) {
    add('deShen', '通过', `德神[${deShen.join('、')}]临日，未见需化解的小煞；不据此单独判定吉凶。`);
  } else if (smallSha.length) {
    add('deShen', '警告', `命中[${smallSha.join('、')}]等小煞，但未得德神化解，宜慎。`);
    cond(`小煞[${smallSha.join('、')}]未得德神化解：若要使用，须由师承复核是否可制化，必要时另择日课。`);
  } else {
    add('deShen', '通过', '未命中德神，亦未见需化解的小煞；本维度中性通过。');
  }

  /* ③ 建除宜忌 */
  const jsRaw = hasOwn(c, 'jianshu') ? c.jianshu : (c.dayInfo && c.dayInfo.jianshu);
  const jsObj = asObject(jsRaw);
  const jsName = normalize(jsObj.name || (typeof jsRaw === 'string' ? jsRaw : ''));
  if (!jsName || !affair) {
    add('jianshu', '不适用', '缺少建除或事项名称，本维度未参与判断。');
  } else {
    const jiList = Array.isArray(jsObj['忌']) ? jsObj['忌'] : (JIANSHU_TABOO[jsName] || []);
    const yiList = Array.isArray(jsObj['宜']) ? jsObj['宜'] : [];
    const hitJi = affairHits(jiList, affair);
    const hitYi = affairHits(yiList, affair);
    if (hitJi) {
      add('jianshu', '警告', `建除[${jsName}]忌[${hitJi}]，与事项[${affair}]关键词匹配；各通书条目有异，仅作警告。`);
      cond(`建除[${jsName}]忌[${hitJi}]：若要使用，须另择建除相宜之日，或由师承核对流派差异。`);
    } else {
      add('jianshu', '通过', hitYi
        ? `建除[${jsName}]宜[${hitYi}]，未匹配到本事项的忌条（关键词近似，不保证可用）。`
        : `建除[${jsName}]未匹配到事项[${affair}]的忌条（关键词近似，不保证可用）。`);
    }
  }

  /* ④ 川山分金（造葬） */
  const zuoshan = normalize(c.zuoshan);
  if (!isZaozang(c, affair)) {
    add('chuanshan', '不适用', '非造葬类事项，坐山/穿山分金维度不适用。');
  } else if (!zuoshan) {
    add('chuanshan', '警告', '造葬类事项未提供坐山：穿山分金与日课三位一体无法成立，本维度不适用，并作为风险提示。');
    cond('造葬类未提供坐山：若要使用，须先定坐山并复核分金、兼向（师承口传，勿自裁），本维度此时不适用。');
  } else {
    const badPack = asArray(c.packVerdicts).map(asObject).find((p) =>
      /分金|坐山|兼向|穿山/.test(toText(p.name || p.packName || p.rule)) && /凶|忌|大凶|不可用/.test(verdictText(p))
    );
    if (badPack) {
      add('chuanshan', '警告', `坐山[${zuoshan}]已记录，但分金/坐山相关规则包结论为[${verdictText(badPack)}]；须师承复核，不作施工依据。`);
      cond(`分金/坐山相关结论为[${verdictText(badPack)}]：若要使用，须由师承复核分金度数、兼向与日课配合。`);
    } else {
      add('chuanshan', '通过', `坐山[${zuoshan}]已记录，未见分金/坐山层面的否决信号；度数与兼向仍须师承复核。`);
    }
    cond(`坐山[${zuoshan}]已记录：若要使用，分金度数与兼向须由师承复核，本清单不作施工依据。`);
  }

  /* ⑤ 神煞冲克 */
  const CHONG_PATTERN = /冲|刑|害|克|破|岁煞|月煞|劫煞|灾煞|血刃|三煞|五黄|太岁|伏吟|反吟/;
  if (!shenshaProvided) {
    add('shenshaChong', '不适用', '未提供神煞列表，本维度未参与判断。');
  } else {
    const chongHits = ss.map(asObject).filter((s) => {
      const name = toName(s);
      const extra = [s.rule, s.detail, s.note, s.reason].map(toText).join(' ');
      return CHONG_PATTERN.test(`${name} ${extra}`);
    }).map(toName).filter(Boolean);
    if (chongHits.length) {
      add('shenshaChong', '警告', `神煞中筛出冲克信号[${chongHits.join('、')}]；仅提示复核方向，不替用户取舍。`);
      cond(`神煞冲克[${chongHits.join('、')}]：若要使用，须核对与坐山、主命的冲克，必要时避某方或另择日，并由师承复核。`);
    } else {
      add('shenshaChong', '通过', '神煞列表未见明显冲刑害克信号（关键词筛查）；不据此保证无风险。');
    }
  }

  /* ⑥ 命主喜用（造命） */
  const hasChart = c.hasBirthChart === true || !!c.birthChart;
  if (!hasChart) {
    add('zaoming', '不适用', '未提供命主八字，造命（喜用）维度不适用。');
  } else if (c.zaomingVerdict === undefined || c.zaomingVerdict === null || c.zaomingVerdict === '') {
    add('zaoming', '不适用', '已标记有命主八字，但未提供造命评估，本维度暂不适用。');
  } else {
    const zm = c.zaomingVerdict;
    const zv = verdictText(zm);
    const zs = scoreOf(zm);
    if (/大凶|极凶|至凶/.test(zv) || (typeof zs === 'number' && zs <= 30 && /凶|忌/.test(zv))) {
      add('zaoming', '否决', `造命结论[${zv}]（${zs != null ? zs + '分' : '分数未提供'}），按大凶口径，定课前须否决并由师承复核。`);
      cond(`造命结论[${zv}]：若要使用，须以命主八字重新复核喜用、另择日课，并经师承明确认可；本模块不替裁决。`);
    } else if (/凶|忌|助忌/.test(zv)) {
      add('zaoming', '警告', `造命结论[${zv}]，提示日课可能助忌或未补喜用，宜慎。`);
      cond(`造命结论[${zv}]：若要使用，须以命主八字复核喜用，必要时另择日课或由师承复核。`);
    } else if (/吉|宜|补喜用/.test(zv)) {
      add('zaoming', '通过', `造命结论[${zv}]，日课补益喜用的信号存在；仍须以原命局复核。`);
    } else {
      add('zaoming', '警告', `造命结论[${zv || '中性'}]，未得明确补益信号，宜复核后定课。`);
      cond(`造命结论为[${zv || '中性'}]：若要使用，须由师承结合命主八字复核喜用取舍。`);
    }
  }

  /* ⑦ 时辰辅助 */
  if (c.shichenBest === undefined || c.shichenBest === null || c.shichenBest === '') {
    add('shichen', '不适用', '未提供时辰评估，本维度未参与判断。');
  } else {
    const sb = c.shichenBest;
    const isList = Array.isArray(sb);
    const sv = isList ? asArray(sb).map(toName).filter(Boolean).join('、') : verdictText(sb);
    const ssScore = isList ? null : scoreOf(sb);
    const good = isList ? asArray(sb).length > 0 : (/大吉|吉|宜/.test(sv) || (typeof ssScore === 'number' && ssScore >= 60));
    if (good) {
      const bestName = !isList && sb && typeof sb === 'object' ? (toName(sb.name) || toName(sb.best) || '') : '';
      add('shichen', '通过', `时辰${bestName ? '[' + bestName + ']' : ''}有吉可选（${sv || '列表非空'}${ssScore != null ? '，' + ssScore + '分' : ''}）；仅作辅助。`);
    } else {
      add('shichen', '警告', `时辰结论[${sv || '无吉时'}]，未见明确吉时可选；日为纲、时为目，宜另择时辰。`);
      cond(`时辰结论[${sv || '无吉时'}]：若要使用，须另择吉时或由师承确认时辰取舍，不单凭时辰定吉凶。`);
    }
  }

  /* 汇总：不替用户裁决，只给条件性意见 */
  const count = { '通过': 0, '警告': 0, '否决': 0, '不适用': 0 };
  for (const ck of checks) count[ck.status] = (count[ck.status] || 0) + 1;

  let verdict;
  if (count['否决'] > 0) verdict = '不可用';
  else if (count['警告'] > 0) verdict = '有条件可用';
  else if (count['通过'] === 0) verdict = '有条件可用'; // 全不适用：证据不足，不轻言可用
  else verdict = '可用';

  let score = 50;
  for (const ck of checks) {
    if (ck.status === '通过') score += 7;
    else if (ck.status === '警告') score -= 10;
    else if (ck.status === '否决') score -= 35;
  }
  score = Math.max(0, Math.min(100, Math.round(score)));
  if (verdict === '不可用') score = Math.min(score, 39);
  if (verdict === '有条件可用' && count['通过'] === 0) score = Math.min(score, 55);

  cond('以上条件均为民俗文化层的自查提示：若要定课，最终取舍须由师承结合现实情况复核，本清单不替裁决。');
  if (verdict === '有条件可用' && count['通过'] === 0) {
    cond('七维信息不足：若要判断，须先补齐大煞、德神、建除、坐山/命主/时辰等维度资料。');
  }

  const note = `七维自查：通过 ${count['通过']}、警告 ${count['警告']}、否决 ${count['否决']}、不适用 ${count['不适用']}；结论「${verdict}」（${score}分）。${boundaryNote()}`;

  return { checks, verdict, conditions: conditions.slice(), score, note };
}

/** 边界声明：诚实标注，不宣称权威 */
export function boundaryNote() {
  return '七维自查为民俗文化层的决策辅助清单，条件性意见不替师承裁决，不构成现实决策依据；各维度关键词匹配、流派有异、原文多待考，不宣称权威。';
}

export const RiskAudit = { CHECKLIST, auditContext, boundaryNote };
export default RiskAudit;
