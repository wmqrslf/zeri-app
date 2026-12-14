/**
 * minggua.js — 男女九宫命卦与八宅游年（纯函数，无 DOM / 无副作用）
 *
  * 民俗文化层：命卦起例据《钦定协纪辨方书》卷三十五「男女九宫」引《三元经》：
  * 「男命上元甲子起坎一、中元起巽四、下元起兑七，逆行九宫；女命上元甲子
  * 起中五、中元起坤二、下元起艮八，顺行九宫。」中五男寄坤、女寄艮。
  * 八宅四吉四凶（生气/天医/延年/伏位、绝命/五鬼/六煞/祸害）据卷二本原二
  * 「大游年变卦」相宅法及通行《八宅明镜》体系（游年星名与《协纪》贪狼/
  * 廉贞/武曲等九星名互为对应，详下注）。
  *
  * 数据由 data/minggua-tables.json 提供，前端 fetch 后通过 loadData(data) 注入；
  * 所有函数均可显式传入 data（便于测试与多表替换）。
  *
  * 【起例核对·2026-12】本项目 docs/典籍点校本/钦定协纪辨方书-流芳阁点校本.txt
  * 卷三十五载《三元经》男女九宫原文，并录康熙五十六年奉敕改正之男女人元生命
  * 表；其「上元甲子男坎一、女中五；中元甲子男巽四、女坤二；下元甲子男兑七、
  * 女艮八」与本项目 sanyuan/maleStart/femaleStart 一致。通行简式男
  * C=(100-年份)%9、女 C=(年份-4)%9 与本三元起例并非各年数值完全相同：异说
  * 并列，本模块以《协纪》所引《三元经》三元起例为准。
  * 【边界】八宅游年表各书略有出入（尤其坤命五鬼：通行作巽，亦有作乾者），
  * 一律标注「通行八宅表，各书有异」；中五男寄坤、女寄艮为常见处理。
  * 所有结论仅供文化研究与娱乐参考，不作现实决策依据。
  */

import { direction } from './plain-terms.js';

const GAN = '甲乙丙丁戊己庚辛壬癸'; // 十干含壬癸
const ZHI = '子丑寅卯辰巳午未申酉戌亥';

/** 八卦数字 → 卦名（兜底，data.guaNames 优先） */
const GUA_NAME_FALLBACK = { 1: '坎', 2: '坤', 3: '震', 4: '巽', 5: '中', 6: '乾', 7: '兑', 8: '艮', 9: '离' };
/** 卦名 → 数字（用于解析坐山方位） */
const NAME_GUA = { 坎: 1, 坤: 2, 震: 3, 巽: 4, 中: 5, 乾: 6, 兑: 7, 艮: 8, 离: 9 };
/** 坐山地支 → 方位卦（地元/天元/人元同支归一方） */
const ZHI_GUA = {
  子: 1, 癸: 1, 壬: 1,
  丑: 8, 艮: 8, 寅: 8,
  甲: 3, 卯: 3, 乙: 3,
  辰: 4, 巽: 4, 巳: 4,
  丙: 9, 午: 9, 丁: 9,
  未: 2, 坤: 2, 申: 2,
  庚: 7, 酉: 7, 辛: 7,
  戌: 6, 乾: 6, 亥: 6
};
/** 现代方位词 → 方位卦（evaluateDwelling 兼容入参） */
const MODERN_GUA = {
  北: 1, 正北: 1, 东北: 8, 东: 3, 正东: 3, 东南: 4,
  南: 9, 正南: 9, 西南: 2, 西: 7, 正西: 7, 西北: 6
};
/** 游年星 → 现代白话吉凶（兜底，data.starMeta 优先） */
const STAR_VERDICT_FALLBACK = {
  生气: '大吉', 天医: '吉', 延年: '吉', 伏位: '平',
  五鬼: '凶', 六煞: '凶', 祸害: '凶', 绝命: '最凶'
};
const GOOD_STARS = ['生气', '天医', '延年', '伏位'];
const BAD_STARS = ['绝命', '五鬼', '六煞', '祸害'];

/** 模块默认持有的数据表（由 loadData 注入） */
let DEFAULT_DATA = null;

/** 注入/替换数据表（前端 fetch 后传入；返回所注入的表，便于链式调用） */
export function loadData(data) {
  if (!data || typeof data !== 'object') throw new TypeError('loadData: 需传入数据表对象');
  DEFAULT_DATA = data;
  return DEFAULT_DATA;
}

/** 取得本次调用使用的数据表：显式 data > 已注入表 > 抛错提示 */
function useData(data) {
  const t = data || DEFAULT_DATA;
  if (!t || typeof t !== 'object') {
    throw new Error('尚未注入数据表，请先调用 loadData(data) 或向函数显式传入 data');
  }
  return t;
}

/**
 * 年干支序号（十干含壬癸）。
 * 用 JDN 锚点：2000-01-07 为甲子日（学界常用校验点），甲子年干支纪年以立春为界，
 * 此处按「年」粒度（公历整年近似，命卦起例以年为单位，不细分立春前后）。
 * 返回 {gi: 0-9（甲=0…癸=9）, zi: 0-11（子=0…亥=11）, gan, zhi, name}。
 */
export function yearGanZhiIndex(y) {
  const year = Number(y);
  if (!Number.isInteger(year)) throw new TypeError('yearGanZhiIndex: 年份须为整数');
  // 年干支以「年」为单位（命卦起例不细分立春前后）。
  // JDN 锚点：公元 4 年（甲子年）的 JDN；由 JDN 反算锚年，避免写死年份外力。
  // 干支序号 = (公历年 - 甲子锚年) mod 10/12，甲=0 … 癸=9（含壬癸）。
  const anchorJdn = jdnOf(4, 1, 1);          // 甲子年锚点（JDN）
  const anchorYear = yearFromJdn(anchorJdn); // = 4
  const yearDelta = year - anchorYear;
  const gi = (((yearDelta % 10) + 10) % 10); // 甲=0 … 癸=9（含壬癸）
  const zi = (((yearDelta % 12) + 12) % 12); // 子=0 … 亥=11
  return { gi, zi, gan: GAN[gi], zhi: ZHI[zi], name: GAN[gi] + ZHI[zi] };
}

/** 公历日 → 儒略日数（本模块内实现，避免与 astro.js 产生加载耦合） */
function jdnOf(y, m, d) {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}

/** 儒略日数 → 公历年（jdnOf 的逆，仅取年份） */
function yearFromJdn(j) {
  const a = j + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const mm = Math.floor((5 * e + 2) / 153);
  return 100 * b + d - 4800 + Math.floor(mm / 10);
}

/**
 * 三元归属：以甲子年分组，180 年一周。
 * 康熙二十三年甲子（1684）为上元起始；上元 180 年、中元 180 年、下元 180 年，周而复始。
 * 返回 '上' | '中' | '下'。
 */
export function yuanOf(year, data) {
  const t = useData(data);
  const anchor = Number(t.sanyuan && t.sanyuan.anchorYear) || 1684;
  const cycle = Number(t.sanyuan && t.sanyuan.cycle) || 180;
  const y = Number(year);
  if (!Number.isInteger(y)) throw new TypeError('yuanOf: 年份须为整数');
  const offset = ((y - anchor) % (cycle * 3) + (cycle * 3)) % (cycle * 3);
  return offset < cycle ? '上' : offset < 2 * cycle ? '中' : '下';
}

/**
 * 起宫：男上元起坎一/中元起巽四/下元起兑七，女上元起中五/中元起坤二/下元起艮八。
 * 注意：data/minggua-tables.json 的 maleStart/femaleStart 键为拼音 shang/zhong/xia，
 * 而 yuanOf() 返回汉字「上/中/下」；此处必须映射，不能直接用 table['上'] 取值
 * （否则一律回落到兜底起宫，造成每个甲子年命卦错误）。2026-12 审计修复。
 */
const YUAN_KEY = { 上: 'shang', 中: 'zhong', 下: 'xia', shang: 'shang', zhong: 'zhong', xia: 'xia' };
function startGua(gender, yuan, t) {
  const key = YUAN_KEY[yuan] || yuan;
  const table = gender === '女'
    ? (t.femaleStart || { shang: 5, zhong: 2, xia: 8 })
    : (t.maleStart || { shang: 1, zhong: 4, xia: 7 });
  const v = Number(table[key]);
  return Number.isInteger(v) && v >= 1 && v <= 9 ? v : (gender === '女' ? 5 : 1);
}

/** 九宫游走：从 start 出发走 steps 步，男逆行（-1）女顺行（+1），跳过中五 */
function walkGua(start, steps, gender) {
  const delta = gender === '女' ? 1 : -1;
  let g = start;
  for (let i = 0; i < steps; i++) {
    let next = g + delta;
    if (next > 9) next = 1;
    if (next < 1) next = 9;
    if (next === 5) next = g + 2 * delta; // 跳过中五
    if (next > 9) next -= 9;
    if (next < 1) next += 9;
    if (next === 5) next = g; // 极端兜底
    g = next;
  }
  return g;
}

/**
 * 男女九宫命卦。
 * 男：上元甲子起坎一、中元起巽四、下元起兑七，逆行九宫；
 * 女：上元甲子起中五、中元起坤二、下元起艮八，顺行九宫。
 * 中五男寄坤（2，西四命）、女寄艮（8，西四命）。
 * 返回 {gua, name, eastOrWest, note, source}。
 */
export function mingGuaOf(year, gender, data) {
  const t = useData(data);
  const y = Number(year);
  if (!Number.isInteger(y)) throw new TypeError('mingGuaOf: 年份须为整数');
  if (gender !== '男' && gender !== '女') throw new TypeError("mingGuaOf: 性别须为 '男' 或 '女'");
  const yuan = yuanOf(y, t);
  const cycle = Number(t.sanyuan && t.sanyuan.cycle) || 180;
  const anchor = Number(t.sanyuan && t.sanyuan.anchorYear) || 1684;
  let step = ((y - anchor) % cycle + cycle) % cycle; // 距本元甲子的年数（0..179）
  const start = startGua(gender, yuan, t);
  let gua = walkGua(start, step, gender);

  let note = `三元九宫命卦（《协纪辨方书》卷三十五引《三元经》）：${yuan}元甲子起${start }宫，${gender}命${gender === '男' ? '逆' : '顺'}行九宫${step}年（以年为单位，不细分立春前后）。`;
  if (gua === 5) {
    gua = gender === '男' ? 2 : 8;
    note += ` 中五无独立命卦，${gender}寄${gender === '男' ? '坤' : '艮'}（${gua}宫，西四命）。`;
  }
  const east = Array.isArray(t.eastFour) && t.eastFour.map(Number).includes(gua);
  const names = t.guaNames || GUA_NAME_FALLBACK;
  const name = names[String(gua)] || names[gua] || GUA_NAME_FALLBACK[gua] || '';
  const src = t._source || '《钦定协纪辨方书》卷三十五「男女九宫」引《三元经》（本项目点校本可核）';
  return {
    gua,
    name,
    eastOrWest: east ? '东四命' : '西四命',
    note: note + ' 通行八宅表，各书有异。仅供文化研究，不作现实决策依据。',
    source: src
  };
}

/** 取卦名（data.guaNames 优先） */
function guaName(gua, t) {
  const names = t.guaNames || GUA_NAME_FALLBACK;
  return names[String(gua)] || names[gua] || GUA_NAME_FALLBACK[gua] || String(gua);
}

/** 由游年星名与落方，生成一条 {star, fang, modern, verdict, note, source} */
function starEntry(star, fangChar, t) {
  const meta = (t.starMeta && t.starMeta[star]) || {};
  const verdict = meta.verdict || STAR_VERDICT_FALLBACK[star] || '平';
  // direction() 对「乾/坎/…」八卦单字返回白话（西北方/正北方…）；带「方」会被当未识别词，故传裸卦名。
  const dir = direction(fangChar);
  const modern = (dir.modern && dir.modern !== fangChar) ? dir.modern : fangChar + '方';
  const src = t._source || '《钦定协纪辨方书》卷二本原二「大游年变卦」相宅法 /《八宅明镜》通行八宅游年表';
  return {
    star,
    fang: fangChar + '方',
    modern,
    verdict,
    note: `${star}（${meta.fullName || star}）：${meta.yao || '游年变爻'}，${verdict}。${dir.note ? dir.note + ' ' : ''}通行八宅表，各书有异。`,
    source: src
  };
}

/**
 * 八命卦各自的八方游年星（四吉四凶）。
 * gua 可为 1-9 数字，或卦名（坎/坤/…）；中五按男寄坤/女寄艮口径回落到坤命表（并注明）。
 * 返回 {good:[...], bad:[...], note, source}。
 */
export function fangWeiStars(gua, data) {
  const t = useData(data);
  let g = gua;
  if (typeof g === 'string') {
    const nameToNum = NAME_GUA[g] || NAME_GUA[g.replace(/命|宫|方/g, '')];
    g = nameToNum != null ? nameToNum : Number(g);
  }
  g = Number(g);
  if (!Number.isInteger(g) || g < 1 || g > 9) throw new TypeError('fangWeiStars: 命卦须为 1-9 或卦名');

  let tableGua = g;
  let extraNote = '';
  if (g === 5) {
    tableGua = 2; // 中五无名，落表按坤命（男寄坤/女寄艮另见命卦说明）
    extraNote = ' 中五无独立八宅表，此处按男寄坤（2）取坤命表；女命请用艮（8）命表。';
  }
  const cell = (t.baZhai && t.baZhai[String(tableGua)]) || (t.baZhai && t.baZhai[tableGua]);
  if (!cell) throw new Error(`fangWeiStars: 数据表缺少命卦 ${g} 的八宅游年表`);

  const good = GOOD_STARS.map((s) => {
    const f = cell.good && cell.good[s];
    return starEntry(s, f || '—', t);
  });
  const bad = BAD_STARS.map((s) => {
    const f = cell.bad && cell.bad[s];
    return starEntry(s, f || '—', t);
  });
  const src = t._source || '《钦定协纪辨方书》卷二本原二「大游年变卦」相宅法 /《八宅明镜》通行八宅游年表';
  return {
    good,
    bad,
    note: `${guaName(g, t)}命八方游年：四吉（生气/天医/延年/伏位）与四凶（绝命/五鬼/六煞/祸害）。${cell._note ? cell._note + ' ' : ''}${extraNote}通行八宅表，各书有异。仅供文化研究，不作现实决策依据。`,
    source: src
  };
}

/**
 * 坐山方位落在某命卦的哪颗游年星。
 * zuoshanFang 可为卦名（乾/坤/…）、地支（子/丑/…）、现代方位（正北/西南/…）
 * 或「子山午向 / 坐子向午 / 子山」形式。
 * 返回 {verdict, star, note, source}。
 */
export function evaluateDwelling(gua, zuoshanFang, data) {
  const t = useData(data);
  const stars = fangWeiStars(gua, t);
  const g = typeof gua === 'string' ? (NAME_GUA[gua] || NAME_GUA[gua.replace(/命|宫|方/g, '')] || Number(gua)) : Number(gua);
  const all = [...stars.good, ...stars.bad];

  // 解析坐山方位 → 方位卦
  let raw = String(zuoshanFang == null ? '' : zuoshanFang).trim();
  let fangGua = null;
  // 「子山午向」「坐子向午」「子山」：取山/坐支（首字）
  let m = raw.match(/^坐?\s*([乾坤艮震巽离坎兑子癸丑艮寅甲卯乙辰巽巳丙午丁未坤申庚酉辛戌乾亥])/);
  if (m) {
    fangGua = NAME_GUA[m[1]] || ZHI_GUA[m[1]] || null;
    if (fangGua === 5) fangGua = m[1] === '艮' ? 8 : 2; // 中五方位不独立
  }
  if (fangGua == null && MODERN_GUA[raw]) fangGua = MODERN_GUA[raw];
  if (fangGua == null && NAME_GUA[raw]) fangGua = NAME_GUA[raw];
  if (fangGua == null) {
    // 逐个地支/卦名尝试包含匹配
    for (const k of Object.keys(ZHI_GUA)) {
      if (raw.includes(k)) { fangGua = ZHI_GUA[k]; break; }
    }
  }
  if (fangGua == null) fangGua = NAME_GUA[raw.replace(/方$/, '')] || null;

  const fangName = guaName(fangGua || 5, t);
  const hit = fangGua ? all.find((e) => e.fang === fangName + '方') : null;
  const src = t._source || '《钦定协纪辨方书》卷二本原二「大游年变卦」相宅法 /《八宅明镜》通行八宅游年表';
  if (!hit) {
    return {
      verdict: '未知',
      star: null,
      note: `未能将坐山方位「${raw}」对应到八方（坎/坤/震/巽/乾/兑/艮/离），无法落游年星。${stars.note}`,
      source: src
    };
  }
  return {
    verdict: hit.verdict,
    star: hit.star,
    note: `${guaName(g, t)}命坐${raw}（${fangName}方）落「${hit.star}」星：${hit.verdict}。${stars.note}`,
    source: src
  };
}

/** 边界说明（民俗文化层免责） */
export function boundaryNote() {
  return '男女九宫命卦以年为单位（不细分立春前后），男逆行女顺行、中五男寄坤女寄艮；八宅游年用通行《八宅明镜》表，各书有异（尤其坤命五鬼）。本引擎属民俗文化层，仅供文化研究与娱乐参考，不构成现实决策依据，坐向调整请另咨询专业人士。';
}

/** 统一导出对象 */
export const Minggua = {
  loadData, yearGanZhiIndex, yuanOf, mingGuaOf, fangWeiStars, evaluateDwelling, boundaryNote
};
export default Minggua;
