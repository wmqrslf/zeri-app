/**
 * zaoming.js — 造命择日（以命择日）
 * 「择日即造命」：以主命八字喜用为核心，日课四柱补益命局、忌神受制为吉。
 * 与造葬（以坐山为主）不同，造命以主命为本；二者可并用（造葬兼相主）。
 * 本模块为民俗文化层：喜用推断已纳入通根/透干/合化简化模型，但流派有异、
 * 原文待考，不作权威依据，不替代命理师判断。
 */

import { GAN, ZHI } from './calendar.js';
import { WUXING, ZHI_WUXING, SHENG, KE, BEISHENG, BEIKE, GAN_YINYANG } from './hunyin.js';
import { tiaohouOf as tiaohouOfEngine } from './tiaohou-classic.js';

const WUXING_LIST = ['木', '火', '土', '金', '水'];
const SEASON_OF_ZHI = { '寅': '春', '卯': '春', '辰': '春', '巳': '夏', '午': '夏', '未': '夏', '申': '秋', '酉': '秋', '戌': '秋', '亥': '冬', '子': '冬', '丑': '冬' };
const SEASON_WANG = { '春': '木', '夏': '火', '秋': '金', '冬': '水' };
// 调候简表：冬生喜火、夏生喜水、春生喜金水（木旺）、秋生喜火（金旺）——简化
const TIAOHOU = { '春': ['金', '水'], '夏': ['水', '金'], '秋': ['火', '木'], '冬': ['火', '土'] };

// 地支藏干（通行子平表：本气/中气/余气；流派有异，民俗参考）
const CANG_GAN = {
  '子': ['癸'], '丑': ['己', '癸', '辛'], '寅': ['甲', '丙', '戊'], '卯': ['乙'],
  '辰': ['戊', '乙', '癸'], '巳': ['丙', '戊', '庚'], '午': ['丁', '己'], '未': ['己', '丁', '乙'],
  '申': ['庚', '壬', '戊'], '酉': ['辛'], '戌': ['戊', '辛', '丁'], '亥': ['壬', '甲']
};

// 天干五合及合化之五行（甲己化土等；是否成化另看条件，原文待考）
const GAN_HE = [
  { gan: ['甲', '己'], hua: '土' },
  { gan: ['乙', '庚'], hua: '金' },
  { gan: ['丙', '辛'], hua: '水' },
  { gan: ['丁', '壬'], hua: '木' },
  { gan: ['戊', '癸'], hua: '火' }
];
// 地支六合及合化之五行（子丑化土等；简化口径）
const ZHI_LIUHE = [
  { zhi: ['子', '丑'], hua: '土' }, { zhi: ['寅', '亥'], hua: '木' },
  { zhi: ['卯', '戌'], hua: '火' }, { zhi: ['辰', '酉'], hua: '金' },
  { zhi: ['巳', '申'], hua: '水' }, { zhi: ['午', '未'], hua: '土' }
];
// 地支三合局（局气五行）
const ZHI_SANHE = [
  { zhi: ['申', '子', '辰'], hua: '水' }, { zhi: ['亥', '卯', '未'], hua: '木' },
  { zhi: ['寅', '午', '戌'], hua: '火' }, { zhi: ['巳', '酉', '丑'], hua: '金' }
];

function pillarsOf(chart) {
  const g = (chart && chart.ganzhi) || chart || {};
  return ['year', 'month', 'day', 'hour'].map((k) => {
    const p = g[k];
    if (!p) return null;
    const gan = p.gan || (p.gi != null ? GAN[p.gi] : null);
    const zhi = p.zhi || (p.zi != null ? ZHI[p.zi] : null);
    return { key: k, gan, zhi, ganEl: gan ? WUXING[gan] : null, zhiEl: zhi ? ZHI_WUXING[zhi] : null, name: p.name || (gan && zhi ? gan + zhi : '') };
  }).filter(Boolean);
}

/** 命局五行分布（含藏干简化：主气） */
export function wuxingDistribution(chart) {
  const count = { '木': 0, '火': 0, '土': 0, '金': 0, '水': 0 };
  for (const p of pillarsOf(chart)) {
    if (p.ganEl) count[p.ganEl] += 1;
    if (p.zhiEl) count[p.zhiEl] += 1;
  }
  return count;
}

/** 五行是否得生扶（用于合化条件判定：化神当令或得生扶） */
function isNourished(el, seasonEl, ps) {
  if (el === seasonEl || BEISHENG[el] === seasonEl) return true; // 当令或令生之
  return ps.some((p) => p.ganEl === el || p.zhiEl === el || (p.zhi && (CANG_GAN[p.zhi] || []).some((g) => WUXING[g] === el)));
}

/** 通根：日主五行在四柱地支藏干中的根，按本气/中气/余气分强/次/微 */
function countRoots(dmEl, ps) {
  const roots = { strong: 0, secondary: 0, weak: 0 };
  const positions = [];
  for (const p of ps) {
    if (!p.zhi) continue;
    (CANG_GAN[p.zhi] || []).forEach((g, i) => {
      if (WUXING[g] !== dmEl) return;
      if (i === 0) roots.strong++;
      else if (i === 1) roots.secondary++;
      else roots.weak++;
      positions.push({ zhi: p.zhi, pillar: p.key, gan: g, type: i === 0 ? 'strong' : i === 1 ? 'secondary' : 'weak' });
    });
  }
  return { roots, positions };
}

/** 透干：其余天干所透五行（含十神标记；日主本身不计） */
function touGanOf(ps, dmEl) {
  return ps.filter((p) => p.gan && p.ganEl && p.gan !== ps.find((x) => x.key === 'day')?.gan).map((p) => {
    let shen = '其他';
    if (p.ganEl === dmEl) shen = '比劫';
    else if (BEISHENG[dmEl] === p.ganEl) shen = '印';
    else if (SHENG[dmEl] === p.ganEl) shen = '食伤';
    else if (KE[dmEl] === p.ganEl) shen = '财';
    else if (BEIKE[dmEl] === p.ganEl) shen = '官杀';
    return { gan: p.gan, el: p.ganEl, shen, pillar: p.key };
  });
}

/** 合化：天干五合/地支六合/三合局；合化条件 = 化神当令或得生扶（简化） */
function heHuaOf(ps, dmEl, seasonEl) {
  const found = [];
  const gans = ps.filter((p) => p.gan).map((p) => ({ gan: p.gan, pillar: p.key }));
  const zhis = ps.filter((p) => p.zhi).map((p) => ({ zhi: p.zhi, pillar: p.key }));
  for (const rule of GAN_HE) {
    const [a, b] = rule.gan;
    const pa = gans.find((x) => x.gan === a), pb = gans.find((x) => x.gan === b);
    if (!pa || !pb) continue;
    const cheng = isNourished(rule.hua, seasonEl, ps);
    found.push({
      type: '天干五合', parties: [a, b], hua: rule.hua, cheng,
      isDay: pa.gan === a ? pa.pillar === 'day' : pb.pillar === 'day',
      note: `天干${a}${b}合${rule.hua}${cheng ? '，化神得令/得生扶，论化' : '，化神不旺，合而不化'}`
    });
  }
  for (const rule of ZHI_LIUHE) {
    const [a, b] = rule.zhi;
    const pa = zhis.find((x) => x.zhi === a), pb = zhis.find((x) => x.zhi === b);
    if (!pa || !pb) continue;
    const cheng = isNourished(rule.hua, seasonEl, ps);
    found.push({ type: '地支六合', parties: [a, b], hua: rule.hua, cheng, isDay: false,
      note: `地支${a}${b}六合化${rule.hua}${cheng ? '（成化）' : '（合而不化）'}` });
  }
  for (const rule of ZHI_SANHE) {
    if (!rule.zhi.every((z) => zhis.some((x) => x.zhi === z))) continue;
    const cheng = isNourished(rule.hua, seasonEl, ps);
    found.push({ type: '地支三合', parties: rule.zhi.slice(), hua: rule.hua, cheng, isDay: false,
      note: `地支${rule.zhi.join('')}三合${rule.hua}局${cheng ? '（成化）' : '（局不成化）'}` });
  }
  return found;
}

/**
 * 日主旺衰（综合：得令 + 得势 + 通根 + 透干扶抑 + 合化；简化模型，民俗参考）
 * 返回 roots / touGan / heHua 供喜用推断与说明引用。
 */
export function dayMasterStrength(chart) {
  const ps = pillarsOf(chart);
  const day = ps.find((p) => p.key === 'day');
  if (!day || !day.ganEl) return { strong: null, wang: '平', roots: { strong: 0, secondary: 0, weak: 0 }, touGan: [], heHua: [], detail: '日主不明' };
  const month = ps.find((p) => p.key === 'month');
  const season = month && SEASON_OF_ZHI[month.zhi] || '春';
  const seasonEl = SEASON_WANG[season];
  const dm = day.ganEl;
  let wang;
  if (dm === seasonEl) wang = '旺';
  else if (SHENG[seasonEl] === dm) wang = '相';
  else if (SHENG[dm] === seasonEl) wang = '休';
  else if (KE[seasonEl] === dm) wang = '囚';
  else if (KE[dm] === seasonEl) wang = '死';
  else wang = '平';
  // 得势：同党（比劫+印）数量
  const same = { '木': ['木', '水'], '火': ['火', '木'], '土': ['土', '火'], '金': ['金', '土'], '水': ['水', '金'] }[dm] || [dm];
  const allies = ps.reduce((s, p) => s + (p.ganEl && same.includes(p.ganEl) ? 1 : 0) + (p.zhiEl && same.includes(p.zhiEl) ? 0.5 : 0), 0);
  const { roots, positions: rootPositions } = countRoots(dm, ps);
  const touGan = touGanOf(ps, dm);
  const heHua = heHuaOf(ps, dm, seasonEl);

  // 透干扶抑：印比透出帮身，财官食伤透出耗身
  let touScore = 0;
  for (const t of touGan) {
    if (['印', '比劫'].includes(t.shen)) touScore += 1;
    else if (['财', '官杀', '食伤'].includes(t.shen)) touScore -= 1;
  }
  // 合化：日主被合且成化，按化气论，原日主五行强弱不再直接按原身判定
  const dmHua = heHua.find((h) => h.isDay && h.cheng);
  // 身强判定（综合）：
  //  - 得令（旺/相）或同党≥2.5 为身旺倾向；
  //  - 有本气通根则身不弱（强根是扶身硬条件）；
  //  - 透干、通根、合化共同修正。
  const deLing = ['旺', '相'].includes(wang);
  const score = (deLing ? 2 : 0) + (allies >= 2.5 ? 1 : 0) + roots.strong + roots.secondary * 0.5 + roots.weak * 0.25 + touScore * 0.5 - (dmHua ? 2 : 0);
  // 日主被合成化气时，以化气之「得令/得根/得势」重新定强弱；否则按原五行综合判定。
  const strong = dmHua ? isNourished(dmHua.hua, seasonEl, ps) && (deLing || roots.strong > 0 || allies >= 2.5) : (deLing && roots.strong > 0) || roots.strong >= 2 || score >= 2.5;
  const rootStr = `强根${roots.strong}/次根${roots.secondary}/微根${roots.weak}`;
  const touStr = touGan.length ? touGan.map((t) => `${t.gan}(${t.shen})`).join('、') : '无';
  const heStr = heHua.length ? heHua.map((h) => h.note).join('；') : '无';
  const detail = `日主${dm}生于${season}（令${seasonEl}）为「${wang}」，同党约${allies}；通根[${rootStr}]，透干[${touStr}]，合化[${heStr}]；${dmHua ? `日主合化，按${dmHua.hua}气论，` : ''}${strong ? '偏身旺' : '偏身弱'}（综合简化判断，民俗参考、流派有异、原文待考）`;
  return {
    strong, wang, allies: Math.round(allies * 10) / 10, season, seasonEl,
    roots, rootPositions, touGan, heHua, dmHua: dmHua ? { hua: dmHua.hua, parties: dmHua.parties, type: dmHua.type } : null,
    detail
  };
}

/** 取喜用忌：身旺喜克泄耗、身弱喜生扶；参通根/透干/合化/调候（简化模型，民俗参考） */
export function takeYongshen(chart) {
  const st = dayMasterStrength(chart);
  const dmEl = (() => { const d = pillarsOf(chart).find((p) => p.key === 'day'); return d && d.ganEl; })();
  if (!dmEl || st.strong == null) return { yongshen: [], jishen: [], strong: null, note: '命局不足，喜用从略' };
  let yong = [], ji = [];
  if (st.strong) {
    // 身旺喜克泄耗：财(我克)、食伤(我生)、官杀(克我)
    yong = [KE[dmEl], SHENG[dmEl], BEIKE[dmEl]].filter(Boolean);
    // 忌比劫(同我)、印(生我)
    ji = [dmEl, BEISHENG[dmEl]].filter(Boolean);
  } else {
    // 身弱喜生扶：印(生我)、比劫(同我)
    yong = [BEISHENG[dmEl], dmEl].filter(Boolean);
    // 忌财(我克)、食伤(我生)、官杀(克我)
    ji = [KE[dmEl], SHENG[dmEl], BEIKE[dmEl]].filter(Boolean);
  }
  const reasons = [];
  // 调候：优先《穷通宝鉴》十干逐月调候（日干×节气月），不可用则回落简化季节表；
  // 若日主合化则调候从略（化气从化，不再按原身调候）
  let th = [];
  if (!st.dmHua) {
    const dayGan = (pillarsOf(chart).find((p) => p.key === 'day') || {}).gan;
    const monthZhi = (pillarsOf(chart).find((p) => p.key === 'month') || {}).zhi;
    let classic = null;
    try { classic = tiaohouOfEngine(dayGan, monthZhi); } catch (e) { /* 回落简化表 */ }
    th = classic && classic.known ? classic.yongshen : (TIAOHOU[st.season] || []);
  }
  yong = [...new Set([...yong, ...th])];
  ji = [...new Set(ji.filter((x) => !yong.includes(x)))];

  // 透干微调：身弱印透干为佳，印列第一喜用；身旺财官透干为佳，列第一喜用
  const touEl = st.touGan.map((t) => t.el);
  if (!st.dmHua) {
    if (!st.strong) {
      const yin = BEISHENG[dmEl];
      if (touEl.includes(yin) && yong.includes(yin)) {
        yong = [yin, ...yong.filter((x) => x !== yin)];
        reasons.push(`印(${yin})透干且身弱，印为第一喜用`);
      }
    } else {
      const cai = KE[dmEl], guan = BEIKE[dmEl];
      const first = touEl.find((el) => el === cai || el === guan);
      if (first && yong.includes(first)) {
        yong = [first, ...yong.filter((x) => x !== first)];
        reasons.push(`${first === cai ? '财' : '官杀'}(${first})透干且身旺，列第一喜用`);
      }
    }
  }

  // 合化微调：日主有合化倾向者，喜用按化气调整；调候按原日主，不参与化气喜用
  if (st.dmHua) {
    const hua = st.dmHua.hua;
    yong = [hua, SHENG[hua]].filter(Boolean); // 化气及其所生
    ji = [...new Set([BEISHENG[hua], BEIKE[hua], ...th])]; // 生化气者、克化气者，兼收失令之调候
    reasons.push(`日主有合化倾向，喜用按化气调整：${st.dmHua.parties.join('')}合化${hua}，喜[${yong.join('、')}]`);
    if (th.length) reasons.push(`原局${st.season}生调候[${th.join('、')}]按化气作忌参考`);
  } else {
    if (th.length) reasons.push(`${st.season}生参调候[${th.join('、')}]`);
    if (st.heHua.length) reasons.push(`余合${st.heHua.map((h) => h.note).join('；')}，仅作参考（流派有异）`);
  }

  // 通根说明（身不弱之依据）：强根使身不弱，微根扶身力薄；化气日主通根为原身之根
  if (st.roots.strong > 0) reasons.push(st.dmHua ? `原身有本气通根${st.roots.strong}处（化气从化，仅供参考）` : `日主有本气通根${st.roots.strong}处，身不弱`);
  else if (st.roots.secondary > 0 || st.roots.weak > 0) reasons.push(`仅中气${st.roots.secondary}/余气${st.roots.weak}微根，扶身力薄`);
  else reasons.push('四柱无根，身弱无依');

  const note = `日主${dmEl}${st.dmHua ? `有合化倾向（化${st.dmHua.hua}）` : st.strong ? '身旺' : '身弱'}，喜[${yong.join('、')}]，忌[${ji.join('、')}]；${reasons.join('；')}。通根/透干/合化为简化推断，民俗参考、流派有异、原文待考，不替代命理师判断。`;
  return { yongshen: yong, jishen: ji, strong: st.strong, season: st.season, dmEl, note, strength: st };
}

/**
 * 日课补命评分：日课四柱干支五行对命局喜用的补益与忌神受制
 * @param chart 命盘（Hunyin.paipan 结果）
 * @param dayPillars 日课四柱 {year,month,day,hour}（干支对象或 dayInfo.ganzhi）
 */
export function evaluateZaoming(chart, dayPillars, options = {}) {
  const ys = takeYongshen(chart);
  if (!ys.yongshen.length) return { verdict: '中性', score: 50, points: [], summary: ys.note, note: '喜用未定，造命从略。' };
  const dp = pillarsOf({ ganzhi: dayPillars || {} });
  const hitYong = [], hitJi = [];
  for (const p of dp) {
    for (const el of [p.ganEl, p.zhiEl].filter(Boolean)) {
      if (ys.yongshen.includes(el)) hitYong.push({ pillar: p.key, el, name: p.name });
      if (ys.jishen.includes(el)) hitJi.push({ pillar: p.key, el, name: p.name });
    }
  }
  const points = [];
  let score = 50;
  if (hitYong.length) {
    const add = Math.min(30, hitYong.length * 5);
    score += add;
    points.push({ rule: '日课补喜用', verdict: '吉', note: `日课中 ${hitYong.length} 个字为命局喜用[${[...new Set(hitYong.map((x) => x.el))].join('、')}]，补益命局。`, source: '传统造命通例（民俗参考，流派有异）' });
  }
  if (hitJi.length) {
    const cut = Math.min(30, hitJi.length * 5);
    score -= cut;
    points.push({ rule: '日课助忌神', verdict: '凶', note: `日课中 ${hitJi.length} 个字为命局忌神[${[...new Set(hitJi.map((x) => x.el))].join('、')}]，助忌为凶。`, source: '传统造命通例（民俗参考，流派有异）' });
  }
  // 日干与主命天干十神关系
  const dmGan = (() => { const d = pillarsOf(chart).find((p) => p.key === 'day'); return d && d.gan; })();
  const dayGan = dp.find((p) => p.key === 'day') && dp.find((p) => p.key === 'day').gan;
  if (dmGan && dayGan) {
    const yongshenGans = ys.yongshen.map((el) => WUXING_LIST.find((w) => w === el));
    const dayEl = WUXING[dayGan];
    if (yongshenGans.includes(dayEl)) {
      score += 10;
      points.push({ rule: '日干补命局喜用', verdict: '吉', note: `日课天干${dayGan}(${dayEl})为命局喜用，日干有力。`, source: '传统造命通例（民俗参考）' });
    }
  }
  score = Math.max(0, Math.min(100, Math.round(score)));
  const verdict = hitJi.length > hitYong.length ? '凶' : score >= 72 ? '吉' : score >= 50 ? '中性' : '凶';
  const summary = `以命择日：命局喜[${ys.yongshen.join('、')}]忌[${ys.jishen.join('、')}]；日课补喜用${hitYong.length}处、助忌${hitJi.length}处，综合「${verdict}」。`;
  return {
    verdict, score, points, summary,
    yongshen: ys.yongshen, jishen: ys.jishen,
    counts: { hitYong: hitYong.length, hitJi: hitJi.length },
    note: '造命择日为民俗文化层；喜用按《子平真诠》扶抑、调候按《穷通宝鉴》逐月取用、强弱参《滴天髓》「衰旺」「中和」之理作结构化简化，各派权重有异，不替代命理师判断，不构成现实决策依据。'
  };
}

/** 模块考据边界：喜用/调候/强弱的典籍依据与異说 */
export function boundaryNote() {
  return '喜用扶抑之理据《子平真诠》·论用神/论用神配气候得失；调候取用据《穷通宝鉴》十干逐月取用表；' +
    '日主强弱参《滴天髓》·衰旺/中和「扶之抑之得其宜、损之益之得其中」之原则作结构化简化。' +
    '各书权重与格局取用有异，本模块为文化层参考，非确定性预测，不构成现实决策依据。';
}

export const Zaoming = { wuxingDistribution, dayMasterStrength, takeYongshen, evaluateZaoming, boundaryNote };
export default Zaoming;
