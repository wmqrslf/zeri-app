/**
 * annual-overview.js — 年度方位总览引擎（24 山逐年吉凶，民俗文化层）
 *
 * 【定位】专业择师开课第一件事：看当年 24 山各方吉凶。
 *   《协纪辨方书》卷十四~十九「年表」逐年列出 24 山吉凶神。本模块不机械抄表，
 *   而是汇总现有年神算法（suishen / xiuzao / guiren / wuhuang / 三煞）生成年度方位
 *   总览，用算法保证覆盖任意年份（含 60 甲子之外与未来年份）。
 *
 * 【典籍依据】《钦定协纪辨方书》卷三·义例一（岁神）、卷七·义例五（贵人）、
 *   卷八·义例六（修造择方）、卷十四~十九·年表（24 山逐岁吉凶神，本模块仅作对照，不抄表）。
 *
 * 【口径声明】
 *   - 年干支以立春换年、公历整年近似：(year-4) 取模，与 calendar.js / suishen.js /
 *     xiuzao.js 的 ganzhiYearIndex 同口径（1984=甲子）。
 *   - 年神起例各书有异（大将军/奏书/博士/力士等），一律沿用源模块的「通例/订正」口径。
 *   - 数据来自算法汇总，与《协纪》年表原文可能有异，各书有异，原文待考。
 *   - 全部民俗文化层，不作施工依据；详见 boundaryNote()。
 *
 * 只新增本文件，不改动任何现有文件。纯函数、无 DOM；方位白话借 plain-terms.direction()。
 */

import { suiShen, yearGanzhiIndex } from './suishen.js';
import { direction } from './plain-terms.js';
import { tianyiOf } from './guiren.js';
import {
  xunshanOf, yinfuOf, guanfuOf, huoOf, yearStar
} from './xiuzao.js';
import { wuhuangGong } from './wuhuang.js';

/** 十干 / 十二支（与日历同口径，含壬癸） */
const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';

/** 24 山顺序（从正北子起顺时针，每山 15°）：子癸丑艮寅甲卯乙辰巽巳丙午丁未坤申庚酉辛戌乾亥壬 */
export const ERSHI_SI_SHAN = Object.freeze(
  ('子癸丑艮寅甲卯乙辰巽巳丙午丁未坤申庚酉辛戌乾亥壬').split('')
);

/** 每山所属八卦（天元卦位）：戌乾亥=乾、壬子癸=坎、丑艮寅=艮、甲卯乙=震、
 *  辰巽巳=巽、丙午丁=离、未坤申=坤、庚酉辛=兑。 */
export const SHAN_GONG = Object.freeze({
  '戌': '乾', '乾': '乾', '亥': '乾',
  '壬': '坎', '子': '坎', '癸': '坎',
  '丑': '艮', '艮': '艮', '寅': '艮',
  '甲': '震', '卯': '震', '乙': '震',
  '辰': '巽', '巽': '巽', '巳': '巽',
  '丙': '离', '午': '离', '丁': '离',
  '未': '坤', '坤': '坤', '申': '坤',
  '庚': '兑', '酉': '兑', '辛': '兑'
});

/** 24 山 → 白话方位（借 plain-terms.js 的 ERSHISI 表，逐字对应） */
const SHAN_DIRECTION = Object.freeze({
  '子': '正北', '癸': '北偏东北', '丑': '东北偏北', '艮': '东北', '寅': '东北偏东', '甲': '东偏东北',
  '卯': '正东', '乙': '东偏东南', '辰': '东南偏东', '巽': '东南', '巳': '东南偏南', '丙': '南偏东南',
  '午': '正南', '丁': '南偏西南', '未': '西南偏南', '坤': '西南', '申': '西南偏西', '庚': '西偏西南',
  '酉': '正西', '辛': '西偏西北', '戌': '西北偏西', '乾': '西北', '亥': '西北偏北', '壬': '北偏西北'
});

/** 年支三合局 → 三煞方（申子辰→巳午未、寅午戌→亥子丑、巳酉丑→寅卯辰、亥卯未→申酉戌） */
const SANHE_SHA = Object.freeze({
  '申子辰': '巳午未', '寅午戌': '亥子丑', '巳酉丑': '寅卯辰', '亥卯未': '申酉戌'
});
const SANHE_SOURCE = '《协纪辨方书》卷十四~十九·年表：三煞（年支三合，申子辰煞南、寅午戌煞北、巳酉丑煞东、亥卯未煞西；各书有异）';

/** 卦位 → 该卦所统三山（用于阴府太岁等以卦位表述之神落山） */
const GONG_SHANS = (() => {
  const out = {};
  for (const [shan, gong] of Object.entries(SHAN_GONG)) {
    (out[gong] || (out[gong] = [])).push(shan);
  }
  return out;
})();

/** 五黄落宫（1-9）→ 该宫三山（飞星以宫/八卦表述，宽口径落山，非分金精度） */
const GONG_NUM_SHANS = Object.freeze({
  1: GONG_SHANS['坎'], 2: GONG_SHANS['坤'], 3: GONG_SHANS['震'], 4: GONG_SHANS['巽'],
  6: GONG_SHANS['乾'], 7: GONG_SHANS['兑'], 8: GONG_SHANS['艮'], 9: GONG_SHANS['离']
});

/** 来源常量 */
const SRC = {
  YEAR_BIAO: '《协纪辨方书》卷十四~十九·年表（24 山逐岁吉凶神；本模块不抄表，据算法汇总，与原文可能有异）',
  SUISHEN: '《协纪辨方书》卷三·义例一：岁神（suishen.js 通例，各书有异）',
  GUIREN: '《协纪辨方书》卷七·义例五·考原：天乙贵人（guiren.js 考原订正，昼夜互易各书有异）',
  XIUZAO: '《协纪辨方书》卷八·义例六：修造择方（xiuzao.js 卷八订正口径，各书有异）',
  WUHUANG: '三元九运年紫白·五黄顺飞（wuhuang.js 精确盘，立春换年，各派有异）',
  ALGO: '本模块算法汇总（非《协纪》年表原文逐字转录）'
};

/** 模块持有的注入表（由 loadTables 注入）；显式 tables 参数优先 */
let DEFAULT_TABLES = null;

/** 注入/替换数据表（前端 fetch 后传入；返回所注入表，便于链式调用） */
export function loadTables(tables) {
  if (!tables || typeof tables !== 'object' || Array.isArray(tables)) {
    throw new TypeError('loadTables: 需传入数据表对象（如 {xiuzao,guiren,fangwei} 或单份表）');
  }
  DEFAULT_TABLES = tables;
  return DEFAULT_TABLES;
}

/** 取本次调用所用数据表：显式 > 注入 > null（各源函数缺表时能回退则回退，不能则给出缺表提示） */
function useTables(tables) {
  return tables || DEFAULT_TABLES || null;
}

/** 从聚合表按 key 取子表（兼容 {xiuzao:{...}} / {xiuzaoTables:{...}} / 直接表对象） */
function pick(t, names) {
  if (!t) return null;
  for (const n of names) {
    if (t[n] && typeof t[n] === 'object') return t[n];
  }
  return t;
}

/** 年干支：「与现有引擎口径一致」——(year-4)%10/%12（立春换年、公历整年近似，1984=甲子） */
export function yearGanZhi(year) {
  const n = Math.floor(Number(year));
  if (!Number.isInteger(n)) return null;
  const idx = yearGanzhiIndex(n); // 与 calendar.js/suishen.js 同口径，含壬癸
  if (!idx) return null;
  return { gan: GAN[idx.gi], zhi: ZHI[idx.zi], ganzhi: GAN[idx.gi] + ZHI[idx.zi], gi: idx.gi, zi: idx.zi };
}

/** 白话方位：先按 24 山精确表，再借 plain-terms.direction() 回退 */
function modernOfShan(shan) {
  if (SHAN_DIRECTION[shan]) return SHAN_DIRECTION[shan] + '方';
  const d = direction(shan);
  return d && d.modern ? d.modern : String(shan || '未指明');
}

/** 归一化为数组（fang 可能是单值或数组） */
function arr(v) {
  if (v == null) return [];
  return Array.isArray(v) ? v : [v];
}

/** 去「山/方」后缀、去空白，便于方位比对 */
function normFang(v) {
  return String(v == null ? '' : v).trim().replace(/[山方]$/, '');
}

/** 判断某神所临方位是否落到本山：
 *  - 地支方（子方/午方…）：该支山直接命中；
 *  - 24 山干支（甲方/癸方…）：同山命中；
 *  - 卦位方（乾方/坎方…）：该卦统三山命中；
 *  - 三支组（巳午未方）：逐字命中对应支山；
 *  - 复合（艮巽/坤震/兑乾…）：逐项拆开命中（含卦位点）。 */
function shanHit(shan, fang) {
  const s = normFang(shan);
  const f = normFang(fang);
  if (!s || !f) return false;
  if (f === s) return true;                       // 直接同山（含干山、支山）
  if (ZHI.includes(f) && f === s) return true;    // 地支方
  if (SHAN_GONG[s] && SHAN_GONG[s] === f) return true; // 卦位方 → 统三山
  // 卦位/干支/地支的复合串：如「艮巽」「兑乾」「坤震」「巳午未」
  for (const ch of String(f)) {
    if (ch === s) return true;
    if (SHAN_GONG[s] === ch) return true;
  }
  return false;
}

/** 汇总一条可落到多山的神煞条目 */
function pushGod(buckets, name, verdict, note, source, fangs) {
  for (const f of arr(fangs)) {
    const ff = normFang(f);
    if (!ff) continue;
    for (const shan of ERSHI_SI_SHAN) {
      if (shanHit(shan, ff)) {
        buckets[shan].push({ name, verdict, note, source, fang: ff });
      }
    }
  }
}

/** 调用源模块时统一传表；缺表时捕获并返回 null（不抛给调用方，保证 overview 总能出 24 山） */
function safeCall(fn, ...args) {
  try {
    return fn(...args) || null;
  } catch (e) {
    return null;
  }
}

/** 由 verdict 判定单山综合吉凶：凶神（含太岁/岁破/三煞/阴府/官符/五黄/独火/月游火/罗睺）压制吉神；
 *  无凶而有吉则吉；全为中性/存目则平。太岁「可坐不可向」在 keyNotes/详情中另注，不改本山判词。 */
function composeVerdict(gods) {
  if (gods.some((g) => g.verdict === '凶')) return '凶';
  if (gods.some((g) => g.verdict === '吉')) return '吉';
  return '平';
}

/** 单山判词（供 mountains[].summary 与 mountainDetail 共用） */
function detailSummary(year, gz, shan, gods, verdict) {
  const gong = SHAN_GONG[shan];
  const modern = modernOfShan(shan);
  const bad = gods.filter((g) => g.verdict === '凶').map((g) => g.name);
  const good = gods.filter((g) => g.verdict === '吉').map((g) => g.name);
  const neutral = gods.filter((g) => g.verdict === '中性').map((g) => g.name);
  const bits = [];
  bits.push(`${gz.ganzhi}年${shan}山（${gong}宫·${modern}）：本山共临 ${gods.length} 位年神`);
  if (bad.length) bits.push('凶神——' + bad.join('、') + '（宜避坐向动土）');
  if (good.length) bits.push('吉神——' + good.join('、') + '（德神/贵人到山为吉）');
  if (neutral.length) bits.push('中性/存目——' + neutral.join('、') + '（仅供文化参考）');
  if (!gods.length) bits.push('本年无上述年神降临（仍须结合日课与现场，民俗文化层）');
  bits.push(`综合判「${verdict}」`);
  return bits.join('；') + '。' + SRC.ALGO + '；' + boundaryNote();
}

/**
 * 年度要点：典籍提示（太岁可坐不可向、三煞可向不可坐、岁破宜避、五黄/阴府忌坐向等）。
 * 固定文案 + 当年具体方位。
 */
function keyNotesOf(year, gz, ctx) {
  const notes = [
    `太岁在${ctx.taisui}方：旧说「太岁可坐不可向」——坐太岁方尚可用，向太岁方宜避；岁神为主，吉神可解，凶年尤须慎（${SRC.SUISHEN}，各书有异，民俗文化层）。`,
    `三煞在${ctx.sansha.join('、')}方（${gz.zhi}年三合）：旧说「三煞可向不可坐」——坐三煞方忌动土安葬，向其方相对较缓；太阳到山到向可制（${SANHE_SOURCE}，各书有异）。`,
    `岁破在${ctx.suipo}方（太岁对冲）：旧历以岁破方为忌，坐向动土皆宜避（${SRC.SUISHEN}，民俗文化层）。`,
    `五黄廉贞飞临${ctx.wuhuang.fang || '中宫'}（${ctx.wuhuang.method || '年紫白顺飞'}）：五黄所到之方忌坐向动土；各派换年与起例有异（${SRC.WUHUANG}）。`,
    `阴府太岁在${ctx.yinfu.join('、') || '未指明'}方、天官符在${ctx.guanfu.tian || '未指明'}方、地官符在${ctx.guanfu.di || '未指明'}方、巡山罗睺在${ctx.xunshan || '未指明'}方：修造动土忌犯（${SRC.XIUZAO}，卷八订正口径，各书有异）。`,
    `阳贵（昼贵）在${ctx.yanggui}方、阴贵（夜贵）在${ctx.yingu}方：贵神到山为吉；晨昼用阳贵、夜晚用阴贵，方位以年干起（${SRC.GUIREN}，昼夜互易各书有异）。`,
    '本总览为岁神/贵人/修造煞/年紫白等算法的民俗文化层汇总，与《协纪辨方书》卷十四~十九「年表」原文可能有异，各书有异，原文待考；24 山分金、兼向与立向须由专业人士现场核定，不作施工依据。'
  ];
  return notes;
}

/** 汇总本年所有年神 → 每山的 gods 桶与基础上下文 */
function collect(year, tables) {
  const t = useTables(tables);
  const gz = yearGanZhi(year);
  if (!gz) return null;
  const buckets = {};
  for (const s of ERSHI_SI_SHAN) buckets[s] = [];

  // 0) 年干支上下文（无论是否注入表都可算）
  const zhiIdx = gz.zi;
  const taiSui = gz.zhi;                                   // 太岁 = 年支方
  const suiPo = ZHI[(zhiIdx + 6) % 12];                    // 岁破 = 年支冲方
  const sanshaKey = Object.keys(SANHE_SHA).find((k) => k.includes(gz.zhi));
  const sansha = sanshaKey ? SANHE_SHA[sanshaKey].split('') : []; // 三煞三山

  // 1) 岁神（suishen.js：岁德、岁德合、岁干合(存目)、岁枝德(存目)、大将军、奏书、博士、力士、太岁、岁破）
  const sui = safeCall(suiShen, year);
  for (const it of (sui && sui.items) || []) {
    pushGod(buckets, it.name, it.verdict === '凶' ? '凶' : it.verdict === '吉' ? '吉' : '中性',
      it.note || '', it.source || SRC.SUISHEN, [it.fang]);
  }

  // 2) 三煞（年支三合，算法起例，不依赖表）
  for (const s of sansha) {
    pushGod(buckets, '三煞', '凶',
      `${gz.ganzhi}年三煞在${sansha.join('')}方（${sanshaKey || '年支未归三合'}局），忌坐忌动土、忌安葬；可向不可坐。${SANHE_SOURCE}`,
      SANHE_SOURCE, [s]);
  }

  // 3) 天乙贵人（guiren.js：以年干起贵人，阳贵昼用/阴贵夜用；卷七考原订正）
  const guirenT = pick(t, ['guiren', 'guirenTables']);
  const yang = safeCall(tianyiOf, gz.gan, true, guirenT || undefined);
  const yin = safeCall(tianyiOf, gz.gan, false, guirenT || undefined);
  const yanggui = yang && yang.zhi ? ZHI.split('').find((z) => z === yang.zhi) || yang.zhi : '';
  const yingu = yin && yin.zhi ? ZHI.split('').find((z) => z === yin.zhi) || yin.zhi : '';
  if (yanggui) pushGod(buckets, '阳贵人', '吉',
    `${gz.ganzhi}年干${gz.gan}，阳贵（昼贵）在${yanggui}方：${yang.note || ''} ${SRC.GUIREN}`, SRC.GUIREN, [yanggui]);
  if (yingu) pushGod(buckets, '阴贵人', '吉',
    `${gz.ganzhi}年干${gz.gan}，阴贵（夜贵）在${yingu}方：${yin.note || ''} ${SRC.GUIREN}`, SRC.GUIREN, [yingu]);

  // 4) 修造择方（xiuzao.js：巡山罗睺、阴府太岁、天官符、地官符、独火；卷八订正口径）
  const xz = pick(t, ['xiuzao', 'xiuzaoTables']);
  const xs = safeCall(xunshanOf, year, xz || undefined);
  const yf = safeCall(yinfuOf, year, xz || undefined);
  const gf = safeCall(guanfuOf, year, xz || undefined);
  const ho = safeCall(huoOf, year, undefined, xz || undefined); // 独火（月游火取正月，仅供参照）
  if (xs && xs.fang) pushGod(buckets, '巡山罗睺', '凶', xs.note || '', xs.source || SRC.XIUZAO, [xs.fang]);
  if (yf) pushGod(buckets, '阴府太岁', '凶', yf.note || '', yf.source || SRC.XIUZAO, arr(yf.fang));
  if (gf) {
    if (gf.tian && gf.tian.fang) pushGod(buckets, '天官符', '凶', gf.tian.note || '', gf.tian.source || SRC.XIUZAO, [gf.tian.fang]);
    if (gf.di && gf.di.fang) pushGod(buckets, '地官符', '凶', gf.di.note || '', gf.di.source || SRC.XIUZAO, [gf.di.fang]);
  }
  if (ho && ho.du && ho.du.fang) pushGod(buckets, '独火', '凶', ho.du.note || '', ho.du.source || SRC.XIUZAO, [ho.du.fang]);
  if (ho && ho.yueyou && ho.yueyou.fang) pushGod(buckets, '月游火', '凶', ho.yueyou.note || '', ho.yueyou.source || SRC.XIUZAO, [ho.yueyou.fang]);

  // 5) 五黄年飞星（wuhuang.js：三元九运年紫白·五黄顺飞，落宫→统三山，宽口径）
  const wh = safeCall(wuhuangGong, year);
  const whShans = wh && GONG_NUM_SHANS[wh.gong] ? GONG_NUM_SHANS[wh.gong] : [];
  if (whShans.length) {
    for (const shan of whShans) {
      buckets[shan].push({
        name: '五黄', verdict: '凶', fang: wh.fang,
        note: `${gz.ganzhi}年五黄廉贞飞临${wh.fang}（${wh.gong}宫），${wh.method}；五黄所到之方忌坐向动土，各派有异。`,
        source: SRC.WUHUANG
      });
    }
  }

  // 6) 三元九星年入中（xiuzao.js：文化层参考，作为年度背景写入 note，不单独落山判吉凶）
  const star = safeCall(yearStar, year, xz || undefined);

  const ctx = {
    taisui: taiSui, suipo: suiPo, sansha, sanshaKey, yanggui, yingu,
    xunshan: xs && xs.fang ? normFang(xs.fang) : '',
    yinfu: yf ? arr(yf.fang).map(normFang) : [],
    guanfu: { tian: gf && gf.tian ? normFang(gf.tian.fang) : '', di: gf && gf.di ? normFang(gf.di.fang) : '' },
    duhuo: ho && ho.du ? normFang(ho.du.fang) : '',
    wuhuang: { fang: wh ? wh.fang : '', gong: wh ? wh.gong : '', method: wh ? wh.method : '' },
    yearStar: star ? { yuan: star.yuan, star: star.star } : null,
    sui, xs, yf, gf, ho
  };
  return { gz, buckets, ctx };
}

/**
 * overview(year, tables) → 年度 24 山方位总览。
 * @param {number} year 公历年
 * @param {object} tables 可选，注入表（{xiuzao,guiren} 或单份）；缺省用 loadTables 注入的表
 * @returns {{year,ganzhi,mountains,summary,keyNotes,note,source,boundary}}
 */
export function overview(year, tables) {
  const y = Math.floor(Number(year));
  const agg = collect(y, tables);
  if (!agg) {
    return {
      year, ganzhi: null, mountains: [],
      summary: { auspicious: [], inauspicious: [], neutral: [] },
      keyNotes: ['年份无效，无法推算年度方位总览。'],
      note: '年份无效。', source: SRC.YEAR_BIAO, boundary: boundaryNote()
    };
  }
  const { gz, buckets, ctx } = agg;

  const mountains = ERSHI_SI_SHAN.map((shan) => {
    const gods = buckets[shan].map((g) => ({
      name: g.name, verdict: g.verdict, note: g.note, source: g.source
    }));
    const sanity = composeVerdict(gods);
    return {
      shan,
      gong: SHAN_GONG[shan],
      direction: modernOfShan(shan),
      sanity,
      gods,
      summary: detailSummary(y, gz, shan, gods, sanity)
    };
  });

  const summary = {
    auspicious: mountains.filter((m) => m.sanity === '吉').map((m) => m.shan),
    inauspicious: mountains.filter((m) => m.sanity === '凶').map((m) => m.shan),
    neutral: mountains.filter((m) => m.sanity === '平').map((m) => m.shan)
  };

  const keyNotes = keyNotesOf(y, gz, ctx);
  const note = `${y}年（${gz.ganzhi}）年度方位总览：24 山中吉方 ${summary.auspicious.length} 个、凶方 ${summary.inauspicious.length} 个、平 ${summary.neutral.length} 个。` +
    '数据由岁神（卷三）、贵人（卷七）、修造择方（卷八）、三煞（年支三合）、五黄年紫白等算法汇总而成，' +
    '非《协纪辨方书》卷十四~十九「年表」原文逐字转录，与原文可能有异，各书有异，原文待考。' +
    '民俗文化层，不作施工依据。';

  return {
    year: y,
    ganzhi: gz.ganzhi,
    mountains,
    summary,
    keyNotes,
    note,
    source: SRC.YEAR_BIAO,
    boundary: boundaryNote()
  };
}

/**
 * mountainDetail(year, shan, tables) → 单山详情（取 overview 的同口径结果，便于按山查询）。
 * shan 接受「子/子山/甲方」等写法，取首字归一为 24 山名。
 */
export function mountainDetail(year, shan, tables) {
  const raw = String(shan == null ? '' : shan).trim().replace(/[山方]$/, '');
  const key = ERSHI_SI_SHAN.find((s) => s === raw.charAt(0)) || raw;
  if (!ERSHI_SI_SHAN.includes(key)) {
    return { year, shan: raw, gong: null, direction: '未指明', sanity: '未知', gods: [], summary: '山名无效，无法给出单山详情。', source: SRC.ALGO, boundary: boundaryNote() };
  }
  const ov = overview(year, tables);
  const m = ov.mountains.find((x) => x.shan === key);
  return m ? { ...m, year: ov.year, ganzhi: ov.ganzhi, source: ov.source, boundary: ov.boundary } : {
    year, shan: key, gong: SHAN_GONG[key], direction: modernOfShan(key), sanity: '未知', gods: [],
    summary: '年份或山名无效。', source: SRC.ALGO, boundary: boundaryNote()
  };
}

/** 年表基准项字段 → 本模块算法口径名（比较时的中文标签） */
const BIAO_FIELD_NAMES = Object.freeze({
  suide: '岁德', yanggui: '阳贵', yingu: '阴贵', sansha: '三煞',
  xunshan: '巡山罗睺', yinfu: '阴府太岁', guanfu: '天官符', duhuo: '独火', ganzhi: '干支'
});

/** 待比较字段的算法求值（返回字符串或数组，与年表值同形态） */
function oursOfField(field, year, tables) {
  const gz = yearGanZhi(year);
  if (!gz) return null;
  const t = useTables(tables);
  const xz = pick(t, ['xiuzao', 'xiuzaoTables']);
  const gr = pick(t, ['guiren', 'guirenTables']);
  switch (field) {
    case 'ganzhi': return gz.ganzhi;
    case 'suide': {
      const sui = safeCall(suiShen, year);
      const it = sui && sui.items && sui.items.find((x) => x.name === '岁德');
      return it ? normFang(it.fang) : null;
    }
    case 'yanggui': case 'yingu': {
      const r = safeCall(tianyiOf, gz.gan, field === 'yanggui', gr || undefined);
      return r && r.zhi ? normFang(r.zhi) : null;
    }
    case 'sansha': {
      const key = Object.keys(SANHE_SHA).find((k) => k.includes(gz.zhi));
      return key ? SANHE_SHA[key] : null;
    }
    case 'xunshan': {
      const r = safeCall(xunshanOf, year, xz || undefined);
      return r && r.fang ? normFang(r.fang) : null;
    }
    case 'yinfu': {
      const r = safeCall(yinfuOf, year, xz || undefined);
      return r ? arr(r.fang).map(normFang) : null;
    }
    case 'guanfu': {
      const r = safeCall(guanfuOf, year, xz || undefined);
      return r && r.tian && r.tian.fang ? normFang(r.tian.fang) : null;
    }
    case 'duhuo': {
      const r = safeCall(huoOf, year, undefined, xz || undefined);
      return r && r.du && r.du.fang ? normFang(r.du.fang) : null;
    }
    default: return null;
  }
}

/** 一致判定：数组按「任一项包含/被包含」，字符串按双向包含（与 tests/year-table-verify.mjs 同口径） */
function agrees(ours, biao) {
  if (ours == null || biao == null) return false;
  const want = String(biao);
  if (Array.isArray(ours)) {
    return ours.some((x) => want.includes(String(x)) || String(x).includes(want));
  }
  return want.includes(String(ours)) || String(ours).includes(want);
}

/**
 * compareWithBiao(year, biaoItem) → 算法结果 vs 卷十四~十五年表基准项逐项对比。
 * @param {number} year 公历年
 * @param {object} biaoItem 年表项（如 tests/year-table-checks.json 的甲子项：
 *   {year:1984, ganzhi:'甲子', suide:'甲', yanggui:'未', yingu:'丑', sansha:'巳午未',
 *    xunshan:'癸', yinfu:'艮巽', guanfu:'亥', duhuo:'艮'}）
 * @returns {{matches:[{name,ours,biao,agree}], note}}
 */
export function compareWithBiao(year, biaoItem, tables) {
  const y = Math.floor(Number(year));
  const biao = biaoItem && typeof biaoItem === 'object' ? biaoItem : {};
  const fields = ['ganzhi', 'suide', 'yanggui', 'yingu', 'sansha', 'xunshan', 'yinfu', 'guanfu', 'duhuo']
    .filter((k) => biao[k] != null && String(biao[k]).trim() !== '');

  const matches = fields.map((field) => {
    const ours = oursOfField(field, y, tables);
    return {
      name: BIAO_FIELD_NAMES[field] || field,
      ours,
      biao: biao[field],
      agree: agrees(ours, biao[field])
    };
  });

  const ok = matches.filter((m) => m.agree).length;
  const bad = matches.filter((m) => !m.agree);
  const note = [
    `${y}年（${biao.ganzhi || (yearGanZhi(y) || {}).ganzhi || '?'}）对照《协纪辨方书》卷十四~十五年表：共比 ${matches.length} 项，一致 ${ok} 项，不一致 ${bad.length} 项。`,
    bad.length ? '不一致项：' + bad.map((m) => `${m.name}(本算法=${JSON.stringify(m.ours)}/年表=${m.biao})`).join('、') : '各项均一致（本次抽检）。',
    '本比较仅作算法与典籍原文的校核线索：数据来自算法汇总，与原文可能有异，各书有异，原文待考；民俗文化层，不作施工依据。'
  ].join('');

  return { matches, note };
}

/** 边界声明：诚实标注——算法汇总非年表原文、各书有异、原文待考、民俗文化层、不作施工依据 */
export function boundaryNote() {
  return [
    '【年度方位总览·边界声明】本引擎数据来自岁神（卷三）、贵人（卷七）、修造择方（卷八）、年支三合三煞、五黄年紫白等现有算法的汇总，',
    '并非《协纪辨方书》卷十四~十九「年表」24 山逐岁吉凶神的原文逐字转录，与年表原文可能有异；',
    '各书起例有异（岁神大将军/奏书/博士/力士排布、天乙贵人昼夜互易、阴府太岁卷八订正、五黄换年与起例等），原文待考。',
    '五黄、阴府等以卦宫/卦位表述者按卦统三山宽口径落山，非分金精度；太岁「可坐不可向」、三煞「可向不可坐」等为典籍提示，具体立向须结合日课与现场。',
    '以上均为民俗文化层，仅供文化研究与择日教学参考，不作施工依据，不构成现实决策依据；坐向与动土请另咨询专业人士。'
  ].join('');
}

/** 具名对象汇总 */
export const AnnualOverview = {
  ERSHI_SI_SHAN, SHAN_GONG,
  loadTables,
  yearGanZhi,
  overview,
  mountainDetail,
  compareWithBiao,
  boundaryNote
};

export default AnnualOverview;
