/**
 * hunyin-schools.js — 合婚「多派并列」（生肖派 / 八字派 / 纳音派）
 *
 * 设计原则：
 *   1. 三派各自独立评分、独立定级，仅并列呈现，不替用户裁决、不强行合成一个总分。
 *   2. 每派只取该派传统口径所用的字段（生肖派取年支、八字派取日干/日支/十神/旺衰、
 *      纳音派取年柱与日柱纳音五行），互不混用权重。
 *   3. 每条依据都带 source 标注「原文待考，流派有异」；边界声明见 boundaryNote()。
 *
 * 依赖：只读取 hunyin.js 导出的纯函数与常量，不改动任何现有文件。
 */

import {
  WUXING, ZHI_SEASON_EL,
  SHENG, KE, BEISHENG, BEIKE,
  shiShen, wangShuai, isDeLing, inferYongshen
} from './hunyin.js';

/*
 * 说明：hunyin.js 并未导出 GANHE / HE6 / CHONG6 等映射，故本文件按传统通例自行定义
 * 所需的天干五合、合冲刑害与五行关系表（与 hunyin.js 内部同口径），不依赖其内部私有变量。
 * 纳音直接从命盘 ganzhi.*.naYin / chart.naYin 字段读取，无需另算。
 */

// 天干五合（通行表，流派有异）
const GANHE = { '甲': '己', '己': '甲', '乙': '庚', '庚': '乙', '丙': '辛', '辛': '丙', '丁': '壬', '壬': '丁', '戊': '癸', '癸': '戊' };

// 地支六合 / 六冲 / 相害 / 相刑（通行表，流派有异）
const HE6 = { '子': '丑', '丑': '子', '寅': '亥', '亥': '寅', '卯': '戌', '戌': '卯', '辰': '酉', '酉': '辰', '巳': '申', '申': '巳', '午': '未', '未': '午' };
const CHONG6 = { '子': '午', '午': '子', '丑': '未', '未': '丑', '寅': '申', '申': '寅', '卯': '酉', '酉': '卯', '辰': '戌', '戌': '辰', '巳': '亥', '亥': '巳' };
const HAI = { '子': '未', '未': '子', '丑': '午', '午': '丑', '寅': '巳', '巳': '寅', '卯': '辰', '辰': '卯', '申': '亥', '亥': '申', '酉': '戌', '戌': '酉' }; // 六害据《协纪辨方书》月害条
const XING = [['子', '卯'], ['卯', '子'], ['寅', '巳'], ['巳', '申'], ['申', '寅'], ['丑', '戌'], ['戌', '未'], ['未', '丑'], ['午', '午'], ['酉', '酉'], ['亥', '亥'], ['辰', '辰']];
const isXing = (a, b) => XING.some(([x, y]) => x === a && y === b);
const SANHE = [
  ['申', '子', '辰'], ['亥', '卯', '未'], ['寅', '午', '戌'], ['巳', '酉', '丑']
];
const isSanhe = (a, b) => SANHE.some((g) => g.includes(a) && g.includes(b) && a !== b);

// 五行生克关系（我方视角）
const wuxingRel = (a, b) => {
  if (SHENG[a] === b) return '相生';
  if (KE[a] === b) return '相克';
  if (BEISHENG[a] === b) return '被生';
  if (BEIKE[a] === b) return '被克';
  if (a === b) return '比和';
  return '无直接作用';
};

// 纳音字符串 → 五行（取通名首字，如「海中金」→ 金；「大林木」→ 木）
const NAYIN_EL = ['金', '木', '水', '火', '土'];
const naYinElement = (s) => {
  if (!s) return '';
  const hit = NAYIN_EL.find((e) => s.includes(e));
  return hit || '';
};

// 各派依据来源标注（统一口径：原文待考，流派有异）
const SRC = {
  shengxiao: '传统合婚·生肖派（原文待考，流派有异）',
  bazi: '传统合婚·八字派（原文待考，流派有异）',
  nayin: '传统合婚·纳音派（原文待考，流派有异）'
};

// 上等/中等/下等 三档：按百分比映射（>=75 上等，>=50 中等，其余下等）
const gradeOf = (score) => (score >= 75 ? '上等' : score >= 50 ? '中等' : '下等');
const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));

// 组装一派结果：按各 rule 的 score/maxScore 汇总为 0-100
function assemble(school, items, summaryPrefix, note, extra = {}) {
  const maxTotal = items.reduce((s, i) => s + i.maxScore, 0) || 1;
  const raw = items.reduce((s, i) => s + i.score, 0);
  const score = clamp(raw / maxTotal * 100);
  const grade = gradeOf(score);
  const summary = `${summaryPrefix}本派得分 ${score}（${grade}）。${extra.summaryExtra || ''}仅代表「${school}」单一传统口径，不替用户裁决。`;
  // 顶层 verdict 概括本派条目吉凶倾向；条目各自 verdict 仍逐条保留。
  const good = items.filter((i) => i.verdict === '吉').length;
  const bad = items.filter((i) => i.verdict === '凶').length;
  const verdict = bad > 0 && bad >= good ? '凶中带参考'
    : good > 0 && good > bad ? '吉中带参考'
      : '中性参考';
  return { school, score, grade, verdict, items, summary, note, ...extra.returnExtra };
}

function checkCharts(male, female) {
  if (!male || !female) throw new Error('请提供双方命盘（Hunyin.paipan 的输出）');
  if (!male.ganzhi || !female.ganzhi) throw new Error('命盘缺少 ganzhi 字段，请确认传入的是 paipan() 的结果');
}

/* ==================== 生肖派 ==================== */

/**
 * 生肖派：只按双方生肖（年支）的六合/三合/六冲/相害/相刑独立评分。
 * 参考传统合婚歌（如「白马怕青牛、羊鼠一旦休」等口诀），各路口诀差异极大。
 */
export function shengxiaoSchool(male, female) {
  checkCharts(male, female);
  const a = male.ganzhi.year.zhi;
  const b = female.ganzhi.year.zhi;
  const items = [];
  const add = (rule, score, maxScore, verdict, note) =>
    items.push({ rule, verdict, note, source: SRC.shengxiao, score, maxScore });

  let rule = '生肖关系';
  let score, verdict, note;
  if (HE6[a] === b) {
    rule = '生肖六合'; score = 100; verdict = '吉';
    note = `双方生肖 ${a}${b} 六合，传统合婚歌视为上等婚配、和顺有情。`;
  } else if (isSanhe(a, b)) {
    rule = '生肖三合'; score = 85; verdict = '吉';
    note = `双方生肖 ${a}${b} 三合同局，传统视为有缘、家运相扶。`;
  } else if (CHONG6[a] === b) {
    rule = '生肖六冲'; score = 10; verdict = '凶';
    note = `双方生肖 ${a}${b} 六冲，传统合婚歌视为相冲不利（如「羊鼠一旦休」类口诀），民俗参考。`;
  } else if (HAI[a] === b) {
    rule = '生肖相害'; score = 25; verdict = '凶';
    note = `双方生肖 ${a}${b} 相害，传统视为暗中相损、口舌易生。`;
  } else if (isXing(a, b)) {
    rule = '生肖相刑'; score = 20; verdict = '凶';
    note = `双方生肖 ${a}${b} 相刑，传统视为易生刑伤争执。`;
  } else {
    score = 60; verdict = '平';
    note = `双方生肖 ${a}/${b} 无明显合冲刑害，传统视为中性。`;
  }
  add(rule, score, 100, verdict, note);

  return assemble('生肖派', items,
    `生肖（男属${a}、女属${b}）单派结论：`,
    '生肖派仅以年支合冲刑害论婚，口诀多为口头传承、原文待考，各流派所列吉凶组合并不一致。');
}

/* ==================== 八字派 ==================== */

/**
 * 八字派：按日干五合、日支夫妻宫六合/冲、十神互补、日主旺衰互补独立评分。
 * 取 hunyin.paipan() 的 dayMaster / ganzhi.day / wangsui / yongshen 等字段。
 */
export function baziSchool(male, female) {
  checkCharts(male, female);
  const ma = male.ganzhi.day, fa = female.ganzhi.day;
  const items = [];
  const add = (rule, score, maxScore, verdict, note) =>
    items.push({ rule, verdict, note, source: SRC.bazi, score, maxScore });

  // 1. 日干五合（max 25）
  {
    let score = 12, verdict = '平', note;
    if (GANHE[ma.gan] === fa.gan) {
      score = 25; verdict = '吉';
      note = `双方日干 ${ma.gan}${fa.gan} 五合，子平合婚视为夫妻情意相投、和合有情。`;
    } else {
      const rel = wuxingRel(WUXING[ma.gan], WUXING[fa.gan]);
      if (rel === '相生' || rel === '被生') { score = 18; verdict = '吉'; note = `日干五行${rel}（${ma.gan}/${fa.gan}），视为可互补。`; }
      else if (rel === '相克' || rel === '被克') { score = 8; verdict = '凶'; note = `日干五行${rel}（${ma.gan}/${fa.gan}），视为需调和。`; }
      else { note = `日干五行比和或无直接作用（${ma.gan}/${fa.gan}），中性。`; }
    }
    add('日干五合', score, 25, verdict, note);
  }

  // 2. 日支夫妻宫六合/冲（max 25）
  {
    const a = ma.zhi, b = fa.zhi;
    let score = 12, verdict = '平', note, rule = '夫妻宫关系';
    if (HE6[a] === b) { rule = '夫妻宫六合'; score = 25; verdict = '吉'; note = `日支（夫妻宫）${a}${b} 六合，视为婚姻根基稳固。`; }
    else if (isSanhe(a, b)) { rule = '夫妻宫三合'; score = 20; verdict = '吉'; note = `夫妻宫 ${a}${b} 三合同局，气场相契。`; }
    else if (CHONG6[a] === b) { rule = '夫妻宫六冲'; score = 3; verdict = '凶'; note = `夫妻宫 ${a}${b} 六冲，传统认为婚变风险偏高。`; }
    else if (HAI[a] === b || isXing(a, b)) { rule = '夫妻宫刑害'; score = 7; verdict = '凶'; note = `夫妻宫 ${a}${b} 相害/相刑，视为易生龃龉。`; }
    else { note = `夫妻宫 ${a}/${b} 无明显合冲刑害，中性。`; }
    add(rule, score, 25, verdict, note);
  }

  // 3. 十神互补（max 25）
  {
    const shenA = shiShen(ma.gan, fa.gan); // 男看女
    const shenB = shiShen(fa.gan, ma.gan); // 女看男
    const good = ['正官', '正财', '正印', '食神'];
    let score = 13, verdict = '平', note;
    if (good.includes(shenA) && good.includes(shenB)) {
      score = 25; verdict = '吉';
      note = `男方视女方为「${shenA}」、女方视男方为「${shenB}」，皆属传统和顺之象。`;
    } else if (['七杀', '伤官'].includes(shenA) || ['七杀', '伤官'].includes(shenB)) {
      score = 8; verdict = '凶';
      note = `男方视女方为「${shenA}」、女方视男方为「${shenB}」，传统认为偏激之象需调和。`;
    } else {
      note = `男方视女方为「${shenA}」、女方视男方为「${shenB}」，中性。`;
    }
    add('十神互补', score, 25, verdict, note);
  }

  // 4. 日主旺衰互补（max 25）：一强一弱为互补；两强/两弱各有所忌
  {
    const mEl = male.dayMasterElement || WUXING[male.dayMaster];
    const fEl = female.dayMasterElement || WUXING[female.dayMaster];
    const mMonthEl = male.monthEl || ZHI_SEASON_EL[male.ganzhi.month.zhi] || WUXING[male.ganzhi.month.gan];
    const fMonthEl = female.monthEl || ZHI_SEASON_EL[female.ganzhi.month.zhi] || WUXING[female.ganzhi.month.gan];
    // 一方日主在「对方月令」的旺衰，判断强弱互补
    const mA = wangShuai(mEl, fMonthEl);
    const fA = wangShuai(fEl, mMonthEl);
    const mDe = isDeLing(mA), fDe = isDeLing(fA);
    let score = 13, verdict = '平', note;
    if (mDe !== fDe) {
      score = 25; verdict = '吉';
      note = `男日主在女月令${mA}（${mDe ? '得令' : '失令'}）、女日主在男月令${fA}（${fDe ? '得令' : '失令'}），一强一弱，传统认为可互补。`;
    } else {
      score = 9; verdict = '平';
      note = `双方日主在对方月令皆${mDe ? '得令' : '失令'}（${mA}/${fA}），传统认为${mDe ? '两强相持' : '均偏弱'}，宜他项调和。`;
    }
    // 喜用互补作补充叙述（不额外计分，避免同一维度双重计权）
    const mYong = male.yongshen || inferYongshen(mEl, isDeLing(wangShuai(mEl, mMonthEl)));
    const fYong = female.yongshen || inferYongshen(fEl, isDeLing(wangShuai(fEl, fMonthEl)));
    note += ` 粗推喜用：男[${(mYong || []).join('、') || '未定'}]、女[${(fYong || []).join('、') || '未定'}]（未计通根透干合化，须命理师定型）。`;
    add('日主旺衰互补', score, 25, verdict, note);
  }

  return assemble('八字派', items,
    `八字（男日主${male.dayMaster}/女日主${female.dayMaster}）单派结论：`,
    '八字派取日干五合、夫妻宫、十神与旺衰四项，均为子平民俗简化推演，原文待考、流派有异；时辰未知或月令字段缺失时相关判断以近似口径处理。');
}

/* ==================== 纳音派 ==================== */

/**
 * 纳音派：按年柱纳音（生肖宫）与日柱纳音五行的相生相合/相克独立评分。
 * 纳音合婚流派差异极大：有以年柱纳音为主、有以日柱纳音为主，此处按通行口径
 * 两项并列呈现（年柱、日柱各计一 rule），并标注差异。
 */
export function nayinSchool(male, female) {
  checkCharts(male, female);
  const items = [];
  const add = (rule, score, maxScore, verdict, note) =>
    items.push({ rule, verdict, note, source: SRC.nayin, score, maxScore });

  const judge = (label, aNa, bNa) => {
    const ea = naYinElement(aNa), eb = naYinElement(bNa);
    const rel = wuxingRel(ea, eb);
    let score, verdict, note;
    if (rel === '相生' || rel === '被生') {
      score = 100; verdict = '吉';
      note = `${label}纳音 ${aNa}(${ea}) 与 ${bNa}(${eb})${rel}，传统纳音合婚视为家运相生、和顺。`;
    } else if (rel === '比和') {
      score = 75; verdict = '平';
      note = `${label}纳音 ${aNa} 与 ${bNa} 同为${ea}，比和，视为气场相近、中性偏好。`;
    } else if (rel === '相克' || rel === '被克') {
      score = 25; verdict = '凶';
      note = `${label}纳音 ${aNa}(${ea}) 与 ${bNa}(${eb})${rel}，传统视为需化解。`;
    } else {
      score = 55; verdict = '平';
      note = `${label}纳音 ${aNa}(${ea}) 与 ${bNa}(${eb}) 无直接生克（${rel}），中性。`;
    }
    add(label, score, 100, verdict, note);
  };

  judge('年柱纳音（生肖宫）', male.naYin?.year || male.ganzhi.year.naYin, female.naYin?.year || female.ganzhi.year.naYin);
  judge('日柱纳音', male.naYin?.day || male.ganzhi.day.naYin, female.naYin?.day || female.ganzhi.day.naYin);

  return assemble('纳音派', items,
    '纳音（年柱/日柱）单派结论：',
    '纳音合婚流派差异极大：或以年柱纳音（生肖宫）为主、或以日柱纳音为主，口诀多口头传承、原文待考；本派将两者并列展示，不合并裁决。');
}

/* ==================== 多派并列 ==================== */

/** 边界声明：明确民俗文化层、并列不裁决、不构成现实决策依据。 */
export function boundaryNote() {
  return '三派合婚为民俗文化层，各派口径差异极大，并列呈现不替用户裁决，不构成现实决策依据。';
}

/**
 * 三派并列：各自独立结论与等级 + 一致性判断 + 并列展示说明（不强行合成总分）。
 */
export function matchSchools(male, female) {
  const schools = [
    shengxiaoSchool(male, female),
    baziSchool(male, female),
    nayinSchool(male, female)
  ];
  const grades = schools.map((s) => s.grade);
  const same = grades.every((g) => g === grades[0]);
  const consensus = {
    agreement: same ? '一致' : '分歧',
    note: same
      ? `三派等级同为「${grades[0]}」，民俗口径方向一致；但各派依据不同，仍仅为文化参考。`
      : `三派等级分别为 ${schools.map((s) => `${s.school}「${s.grade}」`).join('、')}，口径出现分歧；并列呈现，不替用户裁决。`
  };
  const overall = {
    grade: '并列展示',
    note: '本模块不强行合成一个总分或等级：生肖派、八字派、纳音派各自独立评分与定级，并列呈现供用户自行参照。' + boundaryNote()
  };
  return { schools, consensus, overall, note: boundaryNote() };
}

export const HunyinSchools = {
  shengxiaoSchool, baziSchool, nayinSchool, matchSchools, boundaryNote
};
export default HunyinSchools;
