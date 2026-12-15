/**
 * xiuzao.js — 协纪卷八·修造择方体系（年方飞宫煞，民俗文化层）
 *
 * 【典籍依据】《协纪辨方书》卷八·义例六（修造择方）：
 *   三元九星年入中、三元月九星入中、巡山罗睺、阴府太岁（正阴府）、
 *   天官符/地官符、大月建/小月建、独火/月游火。
 *
 * 【口径声明】
 *   - 修造择方各书起例有异，卷八对通书多处订正（阴府太岁丁壬/戊癸、大月建等），
 *     本模块一律采用卷八订正口径，并在每条 note/source 中标注。
 *   - 独火起例原文待考，仅列明确可推部分（数据表 partial:true），不臆造。
 *   - 月游火 2026-12 按卷八原文落实：「太岁前一辰所属卦起、逐月顺飞九宫」
 *     （子丑年正月艮八、二月离九、三月坎一；寅年正月震三……）；旧「地支顺行」
 *     通俗简化作为异说并列保留（methods.yueyouSimple），不抹杀师承旧说（见 huoOf）。
 *   - 三元以康熙二十三年甲子（1684）为上元甲子，180 年一周；逐年逆行。
 *   - 全部为民俗文化层，不构成施工依据；详见 boundaryNote()。
 *
 * 纯函数、无 DOM。数据由 data/xiuzao-tables.json 经 loadData() 注入；
 * 所有函数亦可显式传入 data（便于测试与换表）。方位白话借 plain-terms.js 的 direction()。
 */

import { direction } from './plain-terms.js';

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';

/** 卦位 ↔ 四正地支的粗略等价（仅用于「坐山是否犯方」的宽口径比对，非精确分金） */
const GUA_TO_ZHI = { '坎': ['子'], '离': ['午'], '震': ['卯'], '兑': ['酉'] };

let DATA = null;

/** 注入数据表（data/xiuzao-tables.json 的解析结果） */
export function loadData(data) {
  if (!data || typeof data !== 'object') throw new TypeError('loadData: 需传入 xiuzao-tables.json 解析后的对象');
  DATA = data;
  return DATA;
}

function useData(data) {
  const t = data || DATA;
  if (!t || typeof t !== 'object') throw new Error('尚未加载修造择方数据表，请先调用 loadData(data)');
  return t;
}

/** 年干支序号：与 calendar.js / suishen.js 同口径（公历年，(year-4) 取模，1984=甲子） */
export function yearGanZhiIndex(y) {
  const n = Math.floor(Number(y));
  if (!Number.isInteger(n)) return null;
  const gi = ((n - 4) % 10 + 10) % 10;
  const zi = ((n - 4) % 12 + 12) % 12;
  return { gi, zi, gan: GAN[gi], zhi: ZHI[zi], ganzhi: GAN[gi] + ZHI[zi] };
}

/** 年支（汉字） */
export function zhiOfYear(y) {
  const idx = yearGanZhiIndex(y);
  return idx ? idx.zhi : null;
}

/** 白话方位：借 plain-terms.js 的 direction() */
function modernOf(fang) {
  const d = direction(fang);
  return d && d.modern ? d.modern : String(fang || '未指明');
}

/** 归一化为数组（fang/modern 可能是单值或数组） */
function arr(v) {
  if (v == null) return [];
  return Array.isArray(v) ? v : [v];
}

/** 在「子午卯酉 / 辰戌丑未 / 寅申巳亥」三组中定位年支所属组 */
function groupOfZhi(zhi, zhiGroup) {
  if (!zhi || !zhiGroup) return null;
  for (const key of Object.keys(zhiGroup)) {
    if (key.includes(zhi)) return key;
  }
  return null;
}

/** 九星逆行：正月/甲子定数 base，第 steps 步逆减（steps=0 即 base） */
function descend(base, steps) {
  return (((Number(base) - steps - 1) % 9 + 9) % 9) + 1;
}

/** 九星顺行：正月定数 base，第 steps 步顺加（steps=0 即 base） */
function ascend(base, steps) {
  return (((Number(base) + steps - 1) % 9 + 9) % 9) + 1;
}

/** 洛书九宫数 → 卦名（月游火顺飞九宫用） */
const PALACE_GUA = { 1: '坎', 2: '坤', 3: '震', 4: '巽', 5: '中', 6: '乾', 7: '兑', 8: '艮', 9: '离' };

/**
 * 太岁前一辰（即来年太岁地支）→ 所属卦宫数（卷八：丑寅属艮八、卯属震三……）。
 * 归卦按二十四山通例：子坎、丑寅艮、卯震、辰巳巽、午离、未申坤、酉兑、戌亥乾。
 * 原文验证：子年前一辰丑→艮八、丑年前一辰寅→艮八、寅年前一辰卯→震三。
 */
const PREV_ZHI_PALACE = {
  子: 8, 丑: 8, 寅: 3, 卯: 4, 辰: 4, 巳: 9,
  午: 2, 未: 2, 申: 7, 酉: 6, 戌: 6, 亥: 1
};

/** 卷八原文：太岁前一辰所属卦起、逐月顺飞九宫（九宫数 + 卦名） */
export function yueyouPalace(zhiOfYear, month) {
  const zi = typeof zhiOfYear === 'string' ? ZHI.indexOf(zhiOfYear) : Number(zhiOfYear);
  const m = Number(month);
  if (zi < 0 || zi > 11 || !Number.isInteger(m) || m < 1 || m > 12) return null;
  const base = PREV_ZHI_PALACE[ZHI[zi]];
  const palace = ascend(base, m - 1);
  return { palace, gua: PALACE_GUA[palace], zhi: ZHI[zi], month: m, base };
}

/* ------------------------------------------------------------------ *
 * 三元九星
 * ------------------------------------------------------------------ */

/**
 * 年入中星（三元九星年入中）：
 * 以 1684 上元甲子一白为锚，180 年一周（上/中/下元各 60 年），逐年逆行。
 * @returns {{yuan:'上'|'中'|'下', star:number, note:string, source:string}}
 */
export function yearStar(y, data) {
  const t = useData(data);
  const cfg = t.sanyuan || {};
  const n = Math.floor(Number(y));
  if (!Number.isInteger(n)) {
    return { yuan: null, star: null, note: '年份无效，无法推算三元九星年入中。', source: cfg.source || '' };
  }
  const anchor = Number(cfg.anchorYear) || 1684;
  const cycle = Number(cfg.cycle) || 180;
  const period = (((n - anchor) % cycle) + cycle) % cycle;
  const yuanIndex = Math.floor(period / 60); // 0上 1中 2下
  const yuan = ['上', '中', '下'][yuanIndex] || '上';
  const base = [cfg.shang, cfg.zhong, cfg.xia][yuanIndex] || 1;
  const yearInYuan = period % 60; // 甲子=0，乙丑=1……
  const star = descend(base, yearInYuan);
  const idx = yearGanZhiIndex(n);
  return {
    yuan,
    star,
    note: `${n} 年${idx ? '（' + idx.ganzhi + '）' : ''}属${yuan}元，${yuan}元甲子${base}白入中，逐年逆行第 ${yearInYuan} 年，${yuan}元甲子起算入中星为${star}白。三元${cycle}年一周（康熙二十三年甲子 ${anchor} 为上元起例）；属民俗文化层，各派换年与起例有异。`,
    source: cfg.source || '《协纪辨方书》卷八·义例六：三元九星年入中'
  };
}

/**
 * 月入中星（三元月九星，简化三年一周口径）：
 * 子午卯酉年正月8白、辰戌丑未年正月5黄、寅申巳亥年正月2黑，逐月逆行。
 * month 为农历月序 1–12。
 */
export function monthStar(y, m, data) {
  const t = useData(data);
  const cfg = t.monthStars || {};
  const month = Number(m);
  const idx = yearGanZhiIndex(y);
  if (!idx || !Number.isInteger(month) || month < 1 || month > 12) {
    return { star: null, note: '年份或农历月份无效（月须为 1–12），无法推算月九星入中。', source: cfg.source || '' };
  }
  const group = groupOfZhi(idx.zhi, cfg.zhiGroup);
  const base = group ? cfg.zhiGroup[group] : null;
  if (base == null) {
    return { star: null, note: '年支未能归入子午卯酉/辰戌丑未/寅申巳亥三组，无法定月星起例。', source: cfg.source || '' };
  }
  const star = descend(base, month - 1);
  return {
    star,
    note: `${idx.ganzhi}年（${group}组）正月${base}白入中，逐月逆行，农历${month}月入中星为${star}白。此为卷八简化三年一周口径，各书有异。`,
    source: cfg.source || '《协纪辨方书》卷八·义例六：三元月九星入中'
  };
}

/* ------------------------------------------------------------------ *
 * 各年方煞
 * ------------------------------------------------------------------ */

/** 巡山罗睺：太岁前一位（按年支查表） */
export function xunshanOf(y, data) {
  const t = useData(data);
  const zhi = zhiOfYear(y);
  const row = Array.isArray(t.xunshan) ? t.xunshan.find((r) => r && r.zhi === zhi) : null;
  if (!row) {
    return { fang: null, modern: '未指明', note: '年份无效或巡山罗睺表缺此项，无法推算。', source: (t._meta && t._meta.sources && t._meta.sources.xunshan) || '' };
  }
  return {
    fang: row.fang,
    modern: modernOf(row.fang),
    note: row.note || '',
    source: row.source || (t._meta && t._meta.sources && t._meta.sources.xunshan) || ''
  };
}

/** 阴府太岁（正阴府，卦位）：按年干取两卦，卷八订正丁壬乾离、戊癸坤震 */
export function yinfuOf(y, data) {
  const t = useData(data);
  const cfg = t.yinfu || {};
  const idx = yearGanZhiIndex(y);
  const byGan = cfg.byGan || {};
  const key = idx ? Object.keys(byGan).find((k) => k.includes(idx.gan)) : null;
  if (!key) {
    return { fang: null, modern: '未指明', note: '年份无效或阴府表缺此项，无法推算正阴府。', source: cfg.source || '' };
  }
  const fangs = arr(byGan[key]);
  return {
    fang: fangs,
    modern: fangs.map(modernOf),
    note: `${idx.ganzhi}年（${key}）正阴府在${fangs.join('、')}方：${cfg.note || ''}`,
    source: cfg.source || '《协纪辨方书》卷八·义例六：阴府太岁（正阴府）'
  };
}

/** 天官符（三合临官方）与地官符（太岁前五位，年支+4） */
export function guanfuOf(y, data) {
  const t = useData(data);
  const cfg = t.guanfu || {};
  const idx = yearGanZhiIndex(y);
  if (!idx) {
    return { tian: null, di: null, note: '年份无效，无法推算官符方。', source: cfg.source || '' };
  }
  const tianMap = cfg.tian || {};
  const group = groupOfZhi(idx.zhi, tianMap);
  const tianFang = group ? tianMap[group] : null;
  const offset = Number(cfg.di && cfg.di.offset) || 4;
  const diFang = ZHI[((idx.zi + offset) % 12 + 12) % 12];
  const srcT = '《协纪辨方书》卷八·义例六：天官符（三合临官方）';
  const srcD = '《协纪辨方书》卷八·义例六：地官符（太岁前五位）';
  const tian = {
    fang: tianFang,
    modern: tianFang ? modernOf(tianFang) : '未指明',
    note: `${idx.ganzhi}年（${group || '年支未归三合组'}）天官符临${tianFang || '未定'}方：三合临官方。`,
    source: srcT
  };
  const di = {
    fang: diFang,
    modern: modernOf(diFang),
    note: `${idx.ganzhi}年地官符在${diFang}方（太岁前五位，年支+${offset}）。`,
    source: srcD
  };
  return {
    tian,
    di,
    fang: [tianFang, diFang].filter(Boolean),
    modern: [tian, di].map((x) => x.modern),
    note: cfg.note || '',
    source: cfg.source || srcT
  };
}

/**
 * 大小月建：
 * 大月建（土煞，卷八订正）子午卯酉年正月艮8、辰戌丑未年正月中5、寅申巳亥年正月坤2，逐月逆行；
 * 小月建阳年正月中5、阴年正月离9，顺行。
 */
export function yuejianOf(y, m, data) {
  const t = useData(data);
  const cfg = t.yuejian || {};
  const idx = yearGanZhiIndex(y);
  const month = Number(m);
  if (!idx || !Number.isInteger(month) || month < 1 || month > 12) {
    return { da: null, xiao: null, note: '年份或农历月份无效，无法推算大小月建。', source: cfg.source || '' };
  }
  const daCfg = cfg.da || {};
  const group = groupOfZhi(idx.zhi, daCfg.zhiGroup);
  const daBase = group ? daCfg.zhiGroup[group] : null;
  let da = null;
  if (daBase) {
    const star = descend(daBase.star, month - 1);
    da = {
      fang: daBase.fang,
      star,
      modern: modernOf(daBase.fang === '中' ? '中宫' : daBase.fang),
      note: `${idx.ganzhi}年（${group}组）大月建正月起${daBase.fang}${daBase.star}白，逐月逆行，农历${month}月${daBase.fang}方星${star}。卷八订正口径：${daCfg.note || ''}`,
      source: daCfg.source || '《协纪辨方书》卷八·义例六：大月建（卷八订正）'
    };
  }
  const xiaoCfg = cfg.xiao || {};
  const isYang = idx.zi % 2 === 0; // 子寅辰午申戌为阳
  const xiaoBase = isYang ? xiaoCfg.yang : xiaoCfg.yin;
  const xiaoStar = xiaoBase ? ascend(xiaoBase.star, month - 1) : null;
  const xiao = xiaoBase ? {
    fang: xiaoBase.fang,
    star: xiaoStar,
    modern: modernOf(xiaoBase.fang === '中' ? '中宫' : xiaoBase.fang),
    note: `${idx.ganzhi}年为${isYang ? '阳' : '阴'}年，小月建正月起${xiaoBase.fang}${xiaoBase.star}白，逐月顺行，农历${month}月星${xiaoStar}。${xiaoCfg.note || ''}`,
    source: xiaoCfg.source || '《协纪辨方书》卷八·义例六：小月建'
  } : null;
  return {
    da,
    xiao,
    fang: [da && da.fang, xiao && xiao.fang].filter(Boolean),
    modern: [da, xiao].filter(Boolean).map((x) => x.modern),
    note: cfg.note || '',
    source: cfg.source || '《协纪辨方书》卷八·义例六：大小月建'
  };
}

/**
 * 独火与月游火。
 * 独火按年支查表（起例待考，仅列明确部分）；月游火太岁前一辰逐月顺飞。
 * month 可省略（默认正月），此时月游火取太岁前一辰。
 *
 * 【2026-12 校核·月游火口径】卷八原文月游火是「太岁前一辰所在之卦」起、
 *   逐月顺飞九宫（子年正月艮八、二月离九、三月坎一；寅年正月震三、二月巽四、
 *   三月中五）。2026-12 起改按原文口径（yueyouPalace），旧「地支顺行」通俗简化
 *   作为异说并列于 yueyouSimple，两说并列不裁决；须并打头火/年独火、得丙丁同到
 *   方方为忌，本模块只推月游火方位，不判「为忌」。
 */
export function huoOf(y, m, data) {
  const t = useData(data);
  const cfg = t.huo || {};
  const idx = yearGanZhiIndex(y);
  const month = m == null ? 1 : Number(m);
  if (!idx || !Number.isInteger(month) || month < 1 || month > 12) {
    return { du: null, yueyou: null, note: '年份或农历月份无效，无法推算独火/月游火。', source: cfg.source || '' };
  }
  const duCfg = cfg.du || {};
  const duFang = duCfg.byZhi ? duCfg.byZhi[idx.zhi] : null;
  const du = duFang ? {
    fang: duFang,
    modern: modernOf(duFang),
    note: `${idx.ganzhi}年独火在${duFang}方。${duCfg.note || ''}${duCfg.partial ? '（独火起例原文待考，仅列明确部分，不作施工依据。）' : ''}`,
    source: duCfg.source || '《协纪辨方书》卷八·义例六：独火（起例待考）'
  } : null;
  const yueyouCfg = cfg.yueyou || {};
  // 原文口径：太岁前一辰所属卦起、逐月顺飞九宫（默认）
  const py = yueyouPalace(idx.zhi, month);
  const yueyouFang = py ? py.gua : null;
  // 旧通俗简化（异说并列）：太岁前一辰起、逐月顺行十二地支
  const simpleFang = ZHI[((idx.zi + month) % 12 + 12) % 12];
  const yueyou = {
    fang: yueyouFang,
    palace: py ? py.palace : null,
    modern: modernOf(yueyouFang),
    note: `${idx.ganzhi}年农历${month}月月游火在${py ? PALACE_GUA[py.palace] + py.palace : '—'}宫（${py ? py.gua : '—'}方）：据《协纪》卷八「太岁前一辰所属卦起、逐月顺飞九宫」，本年太岁前一辰属${py ? PALACE_GUA[py.base] + py.base : '—'}，正月起此宫顺飞至${month}月。须并打头火/年独火、得丙丁同到方方为忌，此处只推方位、不判为忌。另有旧通俗简化口径作${simpleFang}方（太岁前一辰逐月顺行地支，与原文二月起分歧），两说并列供师承核对。${yueyouCfg.note || ''}`,
    source: yueyouCfg.source || '《协纪辨方书》卷八·义例六：月游火（太岁前一辰所属卦起、逐月顺飞九宫，原文例证：子丑年正月艮八、寅年正月震三）',
    yueyouSimple: { fang: simpleFang, modern: modernOf(simpleFang), source: '月游火·旧通俗简化口径（太岁前一辰逐月顺行地支，与卷八原文二月起分歧，异说并列）' }
  };
  return {
    du,
    yueyou,
    fang: [du && du.fang, yueyouFang].filter(Boolean),
    modern: [du, yueyou].filter(Boolean).map((x) => x.modern),
    note: cfg.note || '',
    source: cfg.source || '《协纪辨方书》卷八·义例六：独火、月游火'
  };
}

/* ------------------------------------------------------------------ *
 * 坐山/方位是否犯煞
 * ------------------------------------------------------------------ */

/** 方位归一化：去「山/方」后缀、去空白 */
function normFang(v) {
  return String(v == null ? '' : v).trim().replace(/[山方]$/, '');
}

/** 宽口径比对：直接同字，或以卦位↔四正地支等价（非精确分金，仅供文化层参考） */
function fangHits(zuoshan, fang) {
  const z = normFang(zuoshan);
  const f = normFang(fang);
  if (!z || !f) return false;
  if (z === f) return true;
  const viaGua = arr(GUA_TO_ZHI[f]).some((x) => x === z);
  const viaGuaRev = arr(GUA_TO_ZHI[z]).some((x) => x === f);
  return viaGua || viaGuaRev;
}

function hitsAny(zuoshan, fangs) {
  return arr(fangs).some((f) => fangHits(zuoshan, f));
}

/**
 * 汇总该年月的修方煞，并判断给定坐山/方位是否犯煞。
 * @param y 公历年
 * @param m 农历月 1–12
 * @param zuoshanFang 坐山或方位（如「子」「子山」「坤方」）
 * @returns {{year,month,stars,shaList,summary,note}}
 */
export function evaluateFang(y, m, zuoshanFang, data) {
  const t = useData(data);
  const idx = yearGanZhiIndex(y);
  const month = Number(m);
  if (!idx || !Number.isInteger(month) || month < 1 || month > 12) {
    return {
      year: y, month: m, stars: null, shaList: [],
      summary: '年份或农历月份无效，无法评估修造择方。',
      note: boundaryNote()
    };
  }

  const ys = yearStar(y, t);
  const ms = monthStar(y, m, t);
  const xs = xunshanOf(y, t);
  const yf = yinfuOf(y, t);
  const gf = guanfuOf(y, t);
  const yj = yuejianOf(y, m, t);
  const ho = huoOf(y, m, t);

  const raw = [
    { name: '巡山罗睺', fang: xs.fang, modern: xs.modern, note: xs.note, source: xs.source },
    { name: '阴府太岁', fang: yf.fang, modern: yf.modern, note: yf.note, source: yf.source },
    { name: '天官符', fang: gf.tian && gf.tian.fang, modern: gf.tian && gf.tian.modern, note: gf.tian && gf.tian.note, source: gf.tian && gf.tian.source },
    { name: '地官符', fang: gf.di && gf.di.fang, modern: gf.di && gf.di.modern, note: gf.di && gf.di.note, source: gf.di && gf.di.source },
    { name: '大月建', fang: yj.da && yj.da.fang, modern: yj.da && yj.da.modern, note: yj.da && yj.da.note, source: yj.da && yj.da.source },
    { name: '小月建', fang: yj.xiao && yj.xiao.fang, modern: yj.xiao && yj.xiao.modern, note: yj.xiao && yj.xiao.note, source: yj.xiao && yj.xiao.source },
    { name: '独火', fang: ho.du && ho.du.fang, modern: ho.du && ho.du.modern, note: ho.du && ho.du.note, source: ho.du && ho.du.source },
    { name: '月游火', fang: ho.yueyou && ho.yueyou.fang, modern: ho.yueyou && ho.yueyou.modern, note: ho.yueyou && ho.yueyou.note, source: ho.yueyou && ho.yueyou.source }
  ];

  const target = zuoshanFang ? String(zuoshanFang).trim() : '';
  const shaList = raw
    .filter((r) => r.fang != null)
    .map((r) => ({
      name: r.name,
      fang: r.fang,
      modern: arr(r.modern).join('、'),
      verdict: '忌',
      hit: target ? hitsAny(target, r.fang) : false,
      note: r.note || '',
      source: r.source || ''
    }));

  const hits = shaList.filter((s) => s.hit);
  const targetText = target ? `坐山/方位「${target}」` : '未指定坐山/方位';
  const summary = target
    ? `${y}年（${idx.ganzhi}）农历${month}月，${targetText}：${hits.length ? '命中 ' + hits.length + ' 项修方煞——' + hits.map((h) => h.name + '（' + arr(h.fang).join('、') + '）').join('、') : '未命中上述修方煞'}；同年共列 ${shaList.length} 项煞方（${ys.yuan}元${ys.star}白入中，月${ms.star}白入中）。`
    : `${y}年（${idx.ganzhi}）农历${month}月共列 ${shaList.length} 项修方煞（${ys.yuan}元${ys.star}白入中，月${ms.star}白入中）；未提供坐山/方位，仅列煞方不作犯煞判断。`;

  return {
    year: y,
    month,
    stars: { year: ys, month: ms },
    shaList,
    summary,
    note: boundaryNote()
  };
}

/** 边界声明：民俗文化层、各书有异、卷八订正、原文待考、不作施工依据 */
export function boundaryNote() {
  const t = DATA;
  const text = t && t._note ? t._note : '';
  return (text ? text + ' ' : '') +
    '修造择方为《协纪辨方书》卷八义例六所载民俗文化层体系，各书起例有异，卷八对通书多处订正（阴府太岁丁壬/戊癸、大月建等），本模块据订正口径；独火起例原文待考，仅列明确部分。月游火按卷八原文「太岁前一辰所属卦起、逐月顺飞九宫」实现（子丑年正月艮八、寅年正月震三），旧「地支顺行」通俗简化作为异说并列保留，两说二月起分歧、不裁决；须并打头火/年独火、得丙丁同到方方为忌，本模块只推方位不判为忌。三元以康熙二十三年甲子（1684）为上元、180年一周，各派换年有别。坐山「犯煞」比对为宽口径（含卦位↔四正地支等价），不等于分金/兼向的精确判断。以上不构成施工依据，实际营建请咨询专业人士。';
}

/** 具名导出对象 */
export const Xiuzao = {
  loadData,
  yearGanZhiIndex,
  zhiOfYear,
  yearStar,
  monthStar,
  xunshanOf,
  yinfuOf,
  guanfuOf,
  yuejianOf,
  huoOf,
  yueyouPalace,
  evaluateFang,
  boundaryNote
};

export default Xiuzao;
