/**
 * yingqi-precision.js — 精准应期引擎（升级 yingqi.js 的「三日内/七日内」粗应期）
 *
 * 民俗文化层，非确定性预测。以《协纪辨方书》卷三十二「贵登天门时／四大吉时定局」、
 * 卷七「贵人吉时」、日课干支与命主年支的六合/三合关系，把粗应期落到「本日内的时辰窗口」。
 *
 * 【只新增、不改动任何现有文件】本模块通过 import 复用现有模块接口：
 *   - RiBiao.guiDengAt(月将, 日干, data?) / RiBiao.sidaAt(月将, 日干, data?) / RiBiao.monthJiangOf(节气名)
 *   - Guiren.tianguiOf(dayGan, true/false, data?)
 *   - Yingqi.relationOfBranch / liuhe / sanhe / chong（干支合冲取象）
 *   - calendar.js 的 GAN/ZHI（地支顺序与全工程一致）
 *
 * 【数据注入】ri-biao.json / guiren-tables.json 由前端 fetch 后调用
 *   RiBiao.loadData / Guiren.loadData 注入；本模块仅显式传入数据或依赖其默认数据，
 *   故本模块自身无需额外 loadData。所有查询均带 source 标注，错误/缺数据优雅降级。
 *
 * 【边界】月将按节气名静态对应中气（非真实太阳定气过宫），贵登/四大吉时原文各书有异、
 *   部分OCR错位仅取清晰者；五不遇/路空/旬空为通例简化。时辰窗口按北京时间（东八区），
 *   子时 23:00–01:00 跨日特殊标注。应期为文化层推测，不构成现实决策依据。
 */

import { RiBiao } from './ri-biao.js';
import { Guiren } from './guiren.js';
import { Yingqi as YingqiBase } from './yingqi.js';
import { GAN, ZHI } from './calendar.js';

const GAN_SET = new Set(GAN);
const ZHI_SET = new Set(ZHI);
const ZHI_IDX = Object.fromEntries([...ZHI].map((z, i) => [z, i]));

/** 十二时辰 → 现代时间（北京时间，东八区）；子时跨日特殊 */
const SHICHEN_RANGE = {
  子: { from: '23:00', to: '01:00', crossDay: true },
  丑: { from: '01:00', to: '03:00' }, 寅: { from: '03:00', to: '05:00' },
  卯: { from: '05:00', to: '07:00' }, 辰: { from: '07:00', to: '09:00' },
  巳: { from: '09:00', to: '11:00' }, 午: { from: '11:00', to: '13:00' },
  未: { from: '13:00', to: '15:00' }, 申: { from: '15:00', to: '17:00' },
  酉: { from: '17:00', to: '19:00' }, 戌: { from: '19:00', to: '21:00' },
  亥: { from: '21:00', to: '23:00' }
};

/** 二十四节气（顺序同 calendar.js，i%2===0 为「节」、奇数索引为「中气」） */
const TERMS = ['立春', '雨水', '惊蛰', '春分', '清明', '谷雨', '立夏', '小满', '芒种', '夏至',
  '小暑', '大暑', '立秋', '处暑', '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪', '冬至', '小寒', '大寒'];
/** 节气名 → 月将：严格按中气定（雨水亥、春分戌、谷雨酉……大寒子），
 *  遇「节」（如立夏）则取对应中气（小满→申）作为该节所在月的名义月将，并标注简化口径。 */
const TERM_TO_JIANG = {
  雨水: '亥', 春分: '戌', 谷雨: '酉', 小满: '申', 夏至: '未', 大暑: '午',
  处暑: '巳', 秋分: '辰', 霜降: '卯', 小雪: '寅', 冬至: '丑', 大寒: '子'
};

/** 地支六冲（避忌时辰用） */
const CHONG_MAP = Object.fromEntries(YingqiBase.CHONG.flatMap(([a, b]) => [[a, b], [b, a]]));
/** 六合（合神所临之时用）：合神 = 与命主年支六合之地支 */
const LIUHE_MAP = Object.fromEntries(YingqiBase.LIUHE.flatMap(([a, b]) => [[a, b], [b, a]]));

const defaultBoundary = '应期为民俗文化层推测，时辰窗口供参考，非确定性预测，不构成现实决策依据。';

/* ------------------------------------------------------------------ */
/* 取值小工具（兼容 dayInfo 各种形状，不抛异常）                       */
/* ------------------------------------------------------------------ */

function ganChar(x) {
  if (x == null) return '';
  if (typeof x === 'number') return GAN[((x % 10) + 10) % 10] || '';
  if (typeof x === 'object') {
    if (x.gan != null) return ganChar(x.gan);
    if (typeof x.name === 'string') return ganChar(x.name);
    return '';
  }
  const s = String(x).trim();
  const ch = s.charAt(0);
  return GAN_SET.has(ch) ? ch : '';
}

function zhiChar(x) {
  if (x == null) return '';
  if (typeof x === 'number') return ZHI[((x % 12) + 12) % 12] || '';
  if (typeof x === 'object') {
    if (x.zhi != null) return zhiChar(x.zhi);
    if (typeof x.name === 'string') return zhiChar(x.name);
    return '';
  }
  const s = String(x).trim();
  const ch = s.slice(-1);
  return ZHI_SET.has(ch) ? ch : '';
}

function extractDay(dayInfo) {
  if (!dayInfo) return { gan: '', zhi: '' };
  if (typeof dayInfo === 'string') {
    const s = dayInfo.trim();
    return { gan: ganChar(s.charAt(0)), zhi: zhiChar(s.slice(-1)) };
  }
  if (typeof dayInfo !== 'object') return { gan: '', zhi: '' };
  const p = (dayInfo.ganzhi && dayInfo.ganzhi.day) || dayInfo.dayPillar || dayInfo.dayGanzhi || dayInfo;
  if (typeof p === 'string') return extractDay(p);
  if (!p || typeof p !== 'object') return { gan: '', zhi: '' };
  const gan = ganChar(p.gan != null ? p.gan : p.gi);
  const zhi = zhiChar(p.zhi != null ? p.zhi : p.zi);
  // 兜底：若没拿到 gan/zhi，试从 name（如「庚午」）取
  return { gan: gan || ganChar(p.name), zhi: zhi || zhiChar(p.name) };
}

/** 命主年支：ctx.chart（Hunyin.paipan 结果）或 opts.yearZhi 或 shenshaList 中的年支线索 */
function extractYearZhi(ctx) {
  const direct = ctx.yearZhi || ctx.masterYearZhi || (ctx.options && ctx.options.yearZhi);
  if (direct) return zhiChar(direct);
  const chart = ctx.chart || ctx.birthChart || (ctx.options && ctx.options.birthChart);
  if (!chart || typeof chart !== 'object') return '';
  const pillars = chart.ganzhi || chart.pillars || chart;
  const year = pillars && pillars.year;
  return zhiChar(year && (year.zhi != null ? year.zhi : year.name));
}

/** 节气名 → 月将（优先 RiBiao.monthJiangOf，缺省本模块中气表兜底） */
function resolveJiang(termName, dayInfo) {
  let jiang = '';
  try { jiang = RiBiao.monthJiangOf(termName) || ''; } catch (_) { /* 数据未加载不影响静态映射 */ }
  if (jiang && ZHI_SET.has(jiang)) return { jiang, simplified: false };
  // 从 termName 文本中找节气名
  const name = String(termName || '');
  let term = TERMS.find((t) => name.includes(t)) || '';
  // 未给节气名：从 dayInfo.jieqi 文本/索引推
  if (!term && dayInfo && typeof dayInfo === 'object') {
    const jq = dayInfo.jieqi;
    if (typeof jq === 'string') term = TERMS.find((t) => jq.includes(t)) || '';
    else if (jq && typeof jq === 'object' && Number.isInteger(jq.index)) term = TERMS[jq.index] || '';
  }
  if (!term) return { jiang: '', simplified: false };
  if (TERM_TO_JIANG[term]) return { jiang: TERM_TO_JIANG[term], simplified: true }; // 节→相邻中气兜底
  const idx = TERMS.indexOf(term);
  if (idx >= 0) {
    // 奇数索引为中气直接有映射；偶数索引（节）取后一中气所在月
    const mid = TERMS[idx % 2 === 0 ? idx + 1 : idx];
    if (TERM_TO_JIANG[mid]) return { jiang: TERM_TO_JIANG[mid], simplified: true };
  }
  return { jiang: '', simplified: false };
}

/** 时辰字（兼容 '卯' / '卯时' / 对象）→ 规范地支 */
function hourZhi(x) {
  if (x == null) return '';
  if (typeof x === 'object') return zhiChar(x.zhi || x.name);
  const s = String(x).trim().replace(/时$/, '');
  const ch = s.charAt(0);
  return ZHI_SET.has(ch) ? ch : '';
}

/** 四大吉时定局的 usedZhi（天干/艮巽坤乾）→ 可用时辰地支；无法对应则跳过而非臆造 */
const GUA_TO_ZHI = { 艮: '丑', 巽: '辰', 坤: '未', 乾: '戌' };
function sidaZhiList(usedZhi) {
  const out = [];
  for (const raw of Array.isArray(usedZhi) ? usedZhi : []) {
    const ch = String(raw).trim().charAt(0);
    if (ZHI_SET.has(ch)) out.push(ch);
    else if (GUA_TO_ZHI[ch]) out.push(GUA_TO_ZHI[ch]); // 四维卦按方位支近似，标注在 reason
  }
  return [...new Set(out)];
}

/** 五不遇时：时干克日干（阳克阳／阴克阴同性相克），按五鼠遁起时干 */
const SHIGAN_START = { 甲: 0, 己: 0, 乙: 2, 庚: 2, 丙: 4, 辛: 4, 丁: 6, 壬: 6, 戊: 8, 癸: 8 };
const KE = { 甲: '戊', 戊: '己', 己: '乙', 乙: '庚', 庚: '丙', 丙: '辛', 辛: '丁', 丁: '壬', 壬: '癸', 癸: '甲' };
const YANG_GAN = new Set(['甲', '丙', '戊', '庚', '壬']);
function wubuyuZhi(dayGan) {
  const out = [];
  if (!GAN_SET.has(dayGan)) return out;
  const kegan = KE[dayGan];
  if (!kegan || YANG_GAN.has(dayGan) !== YANG_GAN.has(kegan)) return out; // 同性相克才成五不遇
  const hz = ZHI_IDX['子']; // 子时起点；遍历十二时辰
  for (let i = 0; i < 12; i++) {
    const hg = (SHIGAN_START[dayGan] + ((hz + i) % 12)) % 10;
    if (GAN[hg] === kegan) out.push(ZHI[(hz + i) % 12]);
  }
  return out;
}

/** 旬空：按日干支所在甲子旬，空亡二支 */
function xunkongZhi(gan, zhi) {
  if (!GAN_SET.has(gan) || !ZHI_SET.has(zhi)) return [];
  const gi = GAN.indexOf(gan), zi = ZHI.indexOf(zhi);
  const xun = ((zi - gi) % 12 + 12) % 12; // 该旬首支序号
  return [ZHI[(xun + 10) % 12], ZHI[(xun + 11) % 12]];
}

/** 路空（截路空亡）：日干查 Guiren.jieluKongOf（卷七），失败回落到壬癸逢子时的通例 */
function lukongZhi(dayGan) {
  try {
    const v = Guiren.jieluKongOf(dayGan);
    const zs = String((v && v.zhi) || '').split('').filter((c) => ZHI_SET.has(c));
    if (zs.length) return zs;
  } catch (_) { /* 数据未加载时回落 */ }
  return dayGan === '壬' || dayGan === '癸' ? ['子'] : [];
}

/* ------------------------------------------------------------------ */
/* 窗口构造                                                            */
/* ------------------------------------------------------------------ */

function makeWindow(type, zhi, reason, source, confidence, dayInfo) {
  const z = hourZhi(zhi);
  if (!z || !SHICHEN_RANGE[z]) return null;
  const range = SHICHEN_RANGE[z];
  return {
    type,
    from: range.from,
    to: range.to,
    zhi: z,
    reason,
    source,
    confidence,
    crossDay: !!range.crossDay,
    note: range.crossDay ? '子时跨日：23:00 起属次日日柱（子初换日口径），请结合真太阳时。' : '按北京时间（东八区）。'
  };
}

function firstOf(list, fallback = '') {
  return Array.isArray(list) && list.length ? list[0] : fallback;
}

/**
 * 精准应期窗口。
 * @param {object} ctx {dayInfo, shenshaList, affairName, termName, chart?, options?}
 * @returns {object} {date, dayGanzhi, windows:[...], summary, note}
 */
export function preciseWindows(ctx = {}) {
  const c = ctx && typeof ctx === 'object' ? ctx : {};
  const dayInfo = c.dayInfo || null;
  const { gan, zhi } = extractDay(dayInfo);
  const dayGanzhi = (gan + zhi) || '';
  const shensha = Array.isArray(c.shenshaList) ? c.shenshaList : [];

  // 日期：优先 dayInfo.solar.iso / date，否则从 dayInfo 顶层取
  let date = '';
  if (dayInfo && typeof dayInfo === 'object') {
    const s = dayInfo.solar || {};
    date = s.iso || dayInfo.date || dayInfo.day || (s.y ? `${s.y}-${String(s.m).padStart(2, '0')}-${String(s.d).padStart(2, '0')}` : '');
  }
  date = String(date || '');

  const windows = [];
  const seen = new Set();
  const add = (w) => {
    // 同类型-同地支只保留一条（避忌时辰按地支去重）
    if (!w) return;
    const key = w.type + '|' + w.zhi;
    if (seen.has(key)) return;
    seen.add(key);
    windows.push(w);
  };

  const { jiang, simplified } = resolveJiang(c.termName, dayInfo);
  const jiangNote = simplified ? `（节气名义月将取相邻中气，简化口径）` : '';

  // 1) 贵登天门时（择时第一吉时，高置信）
  if (jiang && gan) {
    let gui = [];
    try { gui = RiBiao.guiDengAt(jiang, gan, c.data) || []; } catch (_) { gui = []; }
    for (const g of gui) {
      add(makeWindow('应事窗口', g.zhi,
        `${jiang}将${gan}日贵登天门：${g.type || '贵人'}临门${g.guizhi ? `（${g.guizhi}加${jiang}）` : ''}${g.note ? '；' + g.note : ''}。${jiangNote}《协纪》择时第一吉时，主贵人助力、事有呼应。`,
        g.source || '《钦定协纪辨方书》卷三十二·贵登天门时定局', '高', dayInfo));
    }
  }

  // 2) 四大吉时（中置信）
  if (jiang && gan) {
    let sida = null;
    try { sida = RiBiao.sidaAt(jiang, gan, c.data); } catch (_) { sida = null; }
    if (sida && Array.isArray(sida.usedZhi) && sida.usedZhi.length) {
      const zs = sidaZhiList(sida.usedZhi);
      const godValues = Object.values(sida.gods || {});
      for (const z of zs) {
        const god = sida.gods[z] || godValues[zs.indexOf(z)] || '';
        add(makeWindow('吉时窗口', z,
          `${jiang}将${gan}日四大吉时之一：${sida.note || ''}${god ? `（${z}位神：${god}）` : ''}${jiangNote}。四吉时主行事顺遂，但力逊贵登。`,
          sida.source || '《钦定协纪辨方书》卷三十二·四大吉时定局', '中', dayInfo));
      }
    }
  }

  // 3) 贵人时（卷七贵人临门，中置信）
  if (gan) {
    for (const useYang of [true, false]) {
      let t = null;
      try { t = Guiren.tianyiOf(gan, useYang, c.guirenData); } catch (_) { t = null; }
      if (!t) continue;
      const zs = String(t.zhi || '').split('').filter((x) => ZHI_SET.has(x));
      for (const z of zs) {
        add(makeWindow('贵人时', z,
          `${t.name}在${z}时（${t.modern || ''}）：${t.note || ''}贵人临门，主遇贵人扶助、事易成。`,
          t.source || '《协纪辨方书》卷七·义例五·天乙贵人', '中', dayInfo));
      }
    }
  }

  // 4) 日支与命主年支六合/三合 → 本日内合神所临之时（近期应事日→时辰窗口）
  const yearZhi = extractYearZhi(c);
  if (zhi && yearZhi) {
    const rel = YingqiBase.relationOfBranch(zhi, yearZhi);
    if (rel === '六合') {
      const heShen = LIUHE_MAP[zhi]; // 合神：与日支六合之地支（即命主年支）
      if (heShen) add(makeWindow('应事窗口', heShen,
        `日支${zhi}与命主年支${yearZhi}六合，合神${heShen}临${heShen}时；民俗「合主和合、事有呼应」，三日内的呼应多落在合神所临之时（本日${heShen}时）。合化取象流派有异。`,
        YingqiBase.SOURCE, '中', dayInfo));
    } else if (rel === '三合') {
      // 三合局取「将神」（局中旺支）作为近期引荐之时：以日支所属三合局的另两支为候选
      const group = YingqiBase.SANHE.find((g) => g.includes(zhi) && g.includes(yearZhi));
      if (group) {
        const trigger = group.find((x) => x !== zhi && x !== yearZhi) || group.find((x) => x !== zhi);
        if (trigger) add(makeWindow('应事窗口', trigger,
          `日支${zhi}与命主年支${yearZhi}成${group.join('')}三合局，三合主众人合力、事须酝酿；七日内端倪多落在局中${trigger}时（牵引之时）。`,
          YingqiBase.SOURCE, '中', dayInfo));
      }
    }
  }

  // 5) 凶时避忌：五不遇 / 路空 / 旬空（时支逢空），并以神煞表中的凶时补充
  if (gan) {
    for (const z of wubuyuZhi(gan)) {
      add(makeWindow('避忌时辰', z,
        `五不遇时：时干克日干（${KE[gan]}克${gan}，同克无制），此时做事易受阻，宜避开。`,
        '五不遇时起例（时干克日干，民俗通例，原文待考）', '高', dayInfo));
    }
    for (const z of lukongZhi(gan)) {
      add(makeWindow('避忌时辰', z,
        `截路空亡（路空）：${gan}日${z}时逢之，主途中阻滞、事半途而废，出行签约宜避。`,
        '《协纪辨方书》卷七·义例五·截路空亡', '中', dayInfo));
    }
  }
  if (gan && zhi) {
    for (const z of xunkongZhi(gan, zhi)) {
      add(makeWindow('避忌时辰', z,
        `旬空：${dayGanzhi}日旬中空${z}，${z}时落空，主有事无实、落空之象，宜避。`,
        '旬空起例（甲子旬空戌亥等，通例，各书有异）', '低', dayInfo));
    }
  }
  // 神煞列表中标注为「时辰凶」的条目（若调用方传入）
  for (const s of shensha) {
    const bad = s && typeof s === 'object' && (s.scope === '时' || s.type === '时') && (s.verdict === '凶' || s.level === '凶');
    if (!bad) continue;
    const z = hourZhi(s.zhi || s.value || s.name);
    if (z) add(makeWindow('避忌时辰', z,
      `神煞「${s.name || s.id || '凶时'}」临时：${s.note || '时辰逢凶，宜避'}。`,
      (s.source || '神煞时辰通例（原文待考）'), '中', dayInfo));
  }

  // 排序：先吉后凶，同类按 confidence 高→中→低，再按时辰先后
  const rank = { 应事窗口: 0, 贵人时: 1, 吉时窗口: 2, 避忌时辰: 3 };
  const conf = { 高: 0, 中: 1, 低: 2 };
  windows.sort((a, b) => (rank[a.type] - rank[b.type]) || (conf[a.confidence] - conf[b.confidence]) || ((ZHI_IDX[a.zhi] - ZHI_IDX[b.zhi] + 12) % 12));

  // 汇总（必非空，并纳入边界声明）
  const good = windows.filter((w) => w.type !== '避忌时辰');
  const bad = windows.filter((w) => w.type === '避忌时辰');
  const parts = [];
  if (dayGanzhi) parts.push(`${date || '当日'}${dayGanzhi}日`);
  if (jiang) parts.push(`${jiang}将${simplified ? '（节气名义）' : ''}`);
  parts.push(`共${windows.length}个时辰窗口（应事/贵人/吉时${good.length}、避忌${bad.length}）`);
  if (good.length) {
    const best = good.find((w) => w.type === '应事窗口' && w.confidence === '高') || good[0];
    parts.push(`首选${best.type}${best.zhi}时（${best.from}–${best.to}）`);
  }
  parts.push('时辰为民俗文化层推测，非确定性预测');
  const summary = parts.join('；') + '。';

  return {
    date,
    dayGanzhi,
    windows,
    summary,
    note: `${defaultBoundary}${jiang ? ` 月将${jiang}按节气名静态对应中气，非真实太阳定气过宫。` : ''}`
  };
}

/* ------------------------------------------------------------------ */
/* 事项取舍                                                            */
/* ------------------------------------------------------------------ */

const AFFAIR_GOOD = {
  嫁娶: ['应事窗口', '贵人时', '吉时窗口'], 婚嫁: ['应事窗口', '贵人时', '吉时窗口'],
  签约: ['应事窗口', '贵人时', '吉时窗口'], 合同: ['应事窗口', '贵人时', '吉时窗口'],
  出行: ['贵人时', '吉时窗口'], 迁移: ['贵人时', '吉时窗口'],
  祭祀: ['应事窗口', '吉时窗口'], 祈福: ['应事窗口', '吉时窗口'],
  营造: ['吉时窗口', '贵人时'], 动土: ['吉时窗口', '贵人时'], 安葬: ['吉时窗口', '贵人时']
};
const AFFAIR_AVOID = {
  出行: ['路空', '旬空', '五不遇'], 迁移: ['路空', '旬空'],
  签约: ['旬空', '五不遇'], 嫁娶: ['五不遇', '旬空']
};

/** 按事项挑窗口 */
export function affairTiming(affairName, windows, data) {
  const list = Array.isArray(windows) ? windows : [];
  const name = String(affairName || '').trim();
  const matchKey = (table) => Object.keys(table).find((k) => name === k || name.includes(k) || k.includes(name));
  const goodKey = AFFAIR_GOOD[name] ? name : matchKey(AFFAIR_GOOD);
  const goodSet = goodKey ? AFFAIR_GOOD[goodKey] : ['应事窗口', '贵人时', '吉时窗口'];
  const avoidKey = AFFAIR_AVOID[name] ? name : matchKey(AFFAIR_AVOID);

  const best = list.filter((w) => w.type !== '避忌时辰' && goodSet.includes(w.type));
  const bad = list.filter((w) => w.type === '避忌时辰');
  // 避忌按时辰被事项忌由排序：含忌由关键词的排前
  const hintList = avoidKey ? AFFAIR_AVOID[avoidKey] : [];
  const avoid = bad.slice().sort((a, b) => {
    const pa = hintList.some((h) => a.reason.includes(h)) ? 0 : 1;
    const pb = hintList.some((h) => b.reason.includes(h)) ? 0 : 1;
    return pa - pb;
  });

  const bestDesc = best.length
    ? best.slice(0, 3).map((w) => `${w.zhi}时（${w.from}–${w.to}·${w.type}）`).join('、')
    : '本日无明确首选吉时，宜另择日课';
  const avoidDesc = avoid.length
    ? avoid.slice(0, 3).map((w) => `${w.zhi}时（${w.from}–${w.to}·${w.reason.slice(0, 6)}）`).join('、')
    : '本日无显著避忌时辰';
  const note = name
    ? `${name}：宜取${bestDesc}；避${avoidDesc}。（data 为预留扩展位：可传入事项规则覆盖默认口径）`
    : `通用：宜取${bestDesc}；避${avoidDesc}。`;

  return { best, avoid, note };
}

/* ------------------------------------------------------------------ */
/* 白话判词升级                                                        */
/* ------------------------------------------------------------------ */

/** 把粗应期短语升级为精确时辰描述 */
function upgradePhrase(phrase, windows) {
  const good = windows.filter((w) => w.type !== '避忌时辰');
  const first = good.find((w) => w.type === '应事窗口' && w.confidence === '高') || good[0];
  const bad = windows.find((w) => w.type === '避忌时辰');
  const day = (windows[0] && windows[0].date) || '';
  const when = phrase === '三日内' ? '三天内' : phrase === '七日内' ? '七天内' : phrase;
  const core = first
    ? `${when}（${day ? day + '的' : '本日'}${first.zhi}时${first.from}–${first.to}，${first.type === '应事窗口' ? '贵人临门' : first.type === '贵人时' ? '贵人得力' : '吉时'}）`
    : `${when}（本日未见明确吉时窗口，宜另择）`;
  return bad ? `${core}，并避${bad.zhi}时（${bad.from}–${bad.to}）` : core;
}

/** 把一段白话判词中的粗应期升级为精确描述 */
export function describe(text, precision) {
  const s = String(text == null ? '' : text);
  const p = precision && typeof precision === 'object' ? precision : {};
  const windows = Array.isArray(p.windows) ? p.windows : [];
  const coarse = ['三日内', '七日内', '一月内', '一季内', '当日或七日内'];
  let hits = coarse.filter((x) => s.includes(x));
  if (!hits.length && windows.length) hits = ['三日内']; // 无粗应期词但给了窗口：追加一句
  let out = s;
  for (const phrase of hits) out = out.split(phrase).join(upgradePhrase(phrase, windows));
  if (!s.includes(hits[0] || '') && hits.length) out = `${out}；${upgradePhrase(hits[0], windows)}`;
  return out;
}

/* ------------------------------------------------------------------ */
/* 边界声明与导出                                                      */
/* ------------------------------------------------------------------ */

export function boundaryNote() {
  return defaultBoundary;
}

export const YingqiPrecision = {
  preciseWindows,
  affairTiming,
  describe,
  boundaryNote,
  SHICHEN_RANGE,
  TERM_TO_JIANG
};

export default YingqiPrecision;
