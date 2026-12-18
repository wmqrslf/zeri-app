/**
 * document.js — 专业择日文书生成（纯函数 ESM，无 DOM / 无副作用）
 *
 * 与 report.js（结构化报告）、exporter.js（打印 HTML）不同，本模块出具的是
 * 「正式择日书 / 简明课单 / 告白文书」：竖排与传统文书感的仿古文体，
 * 含日课四柱、事项、断语、依据、用法建议与落款。
 *
 * 数据由 data/document-templates.json 提供，前端 fetch 后通过 loadTables(tables) 注入，
 * 亦可在 buildDocument(ctx, format, tables) 显式传入。
 * 第四种格式 plain：白话择日单，复用 plain-reading.js 的人话输出（通俗版）。
 *
 * 【边界】文书为传统择日文化层的格式化呈现，仿古文体不宣称权威；
 * 白话版同样只翻译已算出的结论，不新增测算。不构成现实决策依据。
 */

import { qimenReading, taiyiReading, namingReading, hunyinReading, yongshenReading } from './plain-reading.js';

/** 引擎版本标识（与 report.js 保持一致的文化层版本口径） */
export const ENGINE_VERSION = '1.0.0';

/** 内置兜底文书模板：仅当调用方未提供 document-templates.json 时使用，保证文书仍可出具 */
const FALLBACK_TEMPLATES = {
  formats: {
    formal: {
      title: '正式择日书', subtitle: '谨择日课·恭陈策文',
      sections: [
        { id: 'petition', label: '策文' }, { id: 'pillars', label: '日课四柱' },
        { id: 'affair', label: '所择事项' }, { id: 'verdict', label: '断语' },
        { id: 'duanyu', label: '判词' }, { id: 'evidence', label: '依据' },
        { id: 'advice', label: '用法建议' }, { id: 'master', label: '定课总评' }, { id: 'closing', label: '落款' }
      ],
      closing: '谨具此书，以备考览；伏惟裁鉴，慎择而行。'
    },
    brief: {
      title: '简明课单', subtitle: '日课要略·一目了然',
      sections: [
        { id: 'petition', label: '课由' }, { id: 'pillars', label: '四柱' },
        { id: 'affair', label: '事项' }, { id: 'verdict', label: '断要' },
        { id: 'evidence', label: '依据略' }, { id: 'advice', label: '用法' }, { id: 'closing', label: '落款' }
      ],
      closing: '略具课单，用备查考；取舍之间，尚祈明鉴。'
    },
    memorial: {
      title: '告白文书', subtitle: '告白于神明·恭陈日课',
      sections: [
        { id: 'petition', label: '告白' }, { id: 'pillars', label: '课柱' },
        { id: 'affair', label: '所告之事' }, { id: 'verdict', label: '断辞' },
        { id: 'duanyu', label: '判词' }, { id: 'evidence', label: '依据' },
        { id: 'advice', label: '用法' }, { id: 'master', label: '总评' }, { id: 'closing', label: '落款' }
      ],
      closing: '谨具文以告，惟神明鉴之；诚敬而行，福泽绵长。'
    }
  },
  phrases: {
    auspicious: '详察日课，干支相协，神煞不忤，各层多吉，宜依时而行，慎终如始，则庶几顺遂。',
    inauspicious: '细核日课，干支有碍，神煞相冲，各层多忌，未可遽行；宜再择吉日，以避其亢。',
    neutral: '衡诸日课，吉凶相参，得失互见；宜斟酌时宜，参以人事，从容而定，未可偏执一端。',
    advice: {
      timing: '用时宜取本日吉时，避其冲忌之时；辰光交节之际，尤须留意。',
      direction: '方位宜忌开列于依据，行事宜避所忌之方，取所宜之向。',
      caution: '凡重大事项，宜参以专业意见与现实条件，勿以文书取代师承口传与现场实测。',
      default: '宜慎守正道，量力而行，吉者勉之，凶者避之，疑者缓之。'
    },
    disclaimer: '此文书为传统择日文化层之格式化呈现，措辞仿古，不宣称权威；所引典籍原文与卷次待考，流派互有异同，并列呈现而不裁决。不构成医疗、投资、婚姻、工程安全等现实决策依据，不替代师承口传、罗盘实测与专业意见。请使用者理性判断，自行承担决策后果。'
  }
};

/** 模块默认持有的数据表（由 loadTables 注入） */
let DEFAULT_TABLES = null;

/** 注入数据表 */
export function loadTables(tables) {
  if (!tables || typeof tables !== 'object' || Array.isArray(tables)) {
    throw new TypeError('loadTables: 需传入数据表对象');
  }
  DEFAULT_TABLES = tables;
  return DEFAULT_TABLES;
}

function useTables(tables) {
  const t = tables || DEFAULT_TABLES;
  if (!t || typeof t !== 'object' || Array.isArray(t)) {
    throw new Error('尚未注入数据表，请先调用 loadTables(tables) 或向函数显式传入 tables');
  }
  return t;
}

/* ======================== 通用小工具 ======================== */

function asObject(v) {
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
}

function asArray(v) {
  return Array.isArray(v) ? v : [];
}

function finite(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function pick(o, keys) {
  const obj = asObject(o);
  for (const k of keys) {
    const v = obj[k];
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return '';
}

/** 任意值安全转中文可读文本 */
function text(v, depth = 0) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (v instanceof Date) return v.toISOString();
  if (depth > 2) return '';
  if (Array.isArray(v)) return v.map((x) => text(x, depth + 1)).filter(Boolean).join('、');
  const direct = pick(v, ['text', 'name', 'label', 'title', '干支', '全称', 'value', 'summary', 'detail', 'note', 'reason']);
  if (direct !== '') return text(direct, depth + 1);
  try { return JSON.stringify(v); } catch (e) { return String(v); }
}

/** 归一到粗略吉凶：bad / good / neutral */
function coarse(v) {
  const s = text(v);
  if (/凶|忌|恶|败|勿用|不宜|大凶|慎用/.test(s)) return 'bad';
  if (/吉|宜|化吉|可用|顺遂/.test(s)) return 'good';
  return 'neutral';
}

/** 日期标准化：Date / {y,m,d} / 字符串 → 中文可读日期 */
function dateText(v) {
  if (v === undefined || v === null || v === '') return '日期未详';
  if (v instanceof Date) {
    const y = v.getFullYear(), m = v.getMonth() + 1, d = v.getDate();
    return `公元${y}年${m}月${d}日`;
  }
  if (typeof v === 'object') {
    const y = pick(v, ['y', 'year', '公历年', '公元']);
    const m = pick(v, ['m', 'month', '公历月']);
    const d = pick(v, ['d', 'day', '公历日']);
    if (y !== '' && m !== '' && d !== '') return `公元${y}年${m}月${d}日`;
    return text(pick(v, ['text', 'solar', 'iso', 'date', 'lunar', '农历'])) || '日期未详';
  }
  const s = text(v);
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `公元${m[1]}年${Number(m[2])}月${Number(m[3])}日`;
  return s || '日期未详';
}

/** 干支单元：可为字符串或 {name} 对象 */
function gz(v) {
  return text(v) || '未详';
}

/** 在 DATA 表集合里递归找出文书模板（模板可能被嵌在某个子表里）；找不到则用内置兜底 */
function findTemplateTables(t, depth = 0) {
  if (!t || typeof t !== 'object' || depth > 3) return null;
  if (t.formats || t.phrases) return t;
  for (const v of Object.values(t)) {
    const found = findTemplateTables(v, depth + 1);
    if (found) return found;
  }
  return FALLBACK_TEMPLATES;
}

/** 取格式配置，非法格式回落 formal，再回落内置最小配置 */
function formatConfig(t, format) {
  const tt = findTemplateTables(t) || t;
  const formats = asObject(tt.formats);
  const key = Object.prototype.hasOwnProperty.call(formats, format) ? format : 'formal';
  const cfg = asObject(formats[key]);
  if (Object.keys(cfg).length) return { key, cfg };
  return {
    key: 'formal',
    cfg: {
      title: '正式择日书',
      subtitle: '谨择日课·恭陈策文',
      sections: [{ id: 'petition', label: '策文' }, { id: 'pillars', label: '日课四柱' }, { id: 'affair', label: '所择事项' }, { id: 'verdict', label: '断语' }, { id: 'evidence', label: '依据' }, { id: 'advice', label: '用法建议' }, { id: 'closing', label: '落款' }],
      closing: '谨具此书，以备考览；伏惟裁鉴，慎择而行。',
      note: '文化层格式化呈现，非权威典籍原文。'
    }
  };
}

/* ======================== 章节行构造 ======================== */

function buildLines(id, c, cfg, phrases, disclaimer, generatedAt, engineVersion) {
  const L = [];
  const affair = c.affairName ? text(c.affairName) : '未命名事项';
  const date = dateText(c.date);

  switch (id) {
    case 'petition': {
      if (cfg.subtitle) L.push(String(cfg.subtitle));
      L.push(`维${date}，谨择是日，敬行「${affair}」之事。`);
      // 三文体措辞差异：告白体陈于神明、简明体直陈要略、正式体恭陈策文
      if (String(cfg.title || '').includes('告白')) L.push('敢告于神明之前，恭陈日课如左：');
      else if (String(cfg.title || '').includes('简明')) L.push('课要略陈如左：');
      else L.push('恭陈策文如左，以备考览：');
      break;
    }
    case 'pillars': {
      const g = asObject(c.ganzhi);
      const four = [
        `年柱 ${gz(pick(g, ['year', '年柱', '岁']))}`,
        `月柱 ${gz(pick(g, ['month', '月柱']))}`,
        `日柱 ${gz(pick(g, ['day', '日柱']))}`,
        `时柱 ${gz(pick(g, ['hour', '时柱', '时']))}`
      ];
      L.push(`四柱：${four.join('、')}。`);
      const lunar = text(c.lunar);
      if (lunar) L.push(`农历：${lunar}。`);
      const jieqi = text(c.jieqi);
      if (jieqi) L.push(`节气：${jieqi}。`);
      const shichen = text(c.shichen);
      if (shichen) L.push(`时辰：${shichen}。`);
      break;
    }
    case 'affair': {
      L.push(`所择事项：${affair}。`);
      L.push(`谨以是日课式，用济厥事；吉凶之断，具列于后。`);
      break;
    }
    case 'verdict': {
      const phrase = coarse(c.verdict) === 'bad' ? phrases.inauspicious
        : coarse(c.verdict) === 'good' ? phrases.auspicious : phrases.neutral;
      L.push(`断曰：${text(phrase)}`);
      L.push(`本断：${text(c.verdict) || '中性'}；等级：${text(c.grade) || '未定'}${finite(c.score) !== null ? `；综合评分：${c.score} 分` : ''}。`);
      break;
    }
    case 'duanyu': {
      const d = c.duanyu;
      const dt = text(d);
      if (dt) {
        L.push(`判词：${dt}${text(pick(d, ['source'])) ? `（出处：${text(pick(d, ['source']))}）` : ''}`);
      } else {
        L.push('判词：本次未载，宁缺毋编。');
      }
      break;
    }
    case 'evidence': {
      const ev = asArray(c.evidence);
      if (!ev.length) {
        L.push('依据：本次未载可核依据，宁缺毋编。');
      } else {
        ev.forEach((raw, i) => {
          const e = asObject(raw);
          const layer = text(pick(e, ['layer', '层次', '维度']));
          const rule = text(pick(e, ['rule', '规则', 'name', 'label'])) || `规则${i + 1}`;
          const reason = text(pick(e, ['reason', '理由', 'detail', 'note', 'verdict'])) || '（理由未详）';
          const source = text(pick(e, ['source', '出处', '_source'])) || '出处待考';
          L.push(`${layer ? `【${layer}】` : ''}${rule}：${reason}（出处：${source}）`);
        });
      }
      break;
    }
    case 'advice': {
      const a = c.advice;
      const adv = asObject(phrases.advice);
      const labelMap = { timing: '用时', direction: '方位', caution: '审慎', default: '要旨' };
      if (typeof a === 'string' && a.trim()) {
        L.push(`用法：${a.trim()}`);
      } else if (Array.isArray(a) && a.length) {
        a.forEach((x) => { const s = text(x); if (s) L.push(`用法：${s}`); });
      } else if (a && typeof a === 'object' && Object.keys(a).length) {
        Object.keys(a).forEach((k) => {
          const s = text(a[k]);
          if (s) L.push(`${labelMap[k] || k}：${s}`);
        });
      } else {
        L.push(`用法：${text(adv.default) || '宜量力而行，疑者缓之。'}`);
      }
      const timing = text(adv.timing);
      if (timing && !(typeof a === 'string' && a.includes(timing))) L.push(`用时之戒：${timing}`);
      const caution = text(adv.caution);
      if (caution && !(typeof a === 'string' && a.includes(caution))) L.push(`审慎：${caution}`);
      break;
    }
    case 'master': {
      const m = asObject(c.master);
      const v = text(pick(m, ['verdict', '裁决']));
      const s = text(pick(m, ['summary', '总述', 'note']));
      if (!v && !s) {
        L.push('定课总评：本次未载，宁缺毋编。');
      } else {
        if (s) L.push(`总评：${s}`);
        if (v) L.push(`裁决：${v}。`);
      }
      break;
    }
    case 'closing': {
      L.push(text(cfg.closing) || '谨具此文，以备考览。');
      L.push(`成文时间：${generatedAt}`);
      L.push(`引擎版本：${engineVersion}`);
      L.push(`免责：${disclaimer}`);
      break;
    }
    default:
      break;
  }
  return L;
}

/* ======================== 主构建函数 ======================== */

/** 从 UI 侧 ctx（dayInfo / packResults / shenshaList 等）补出文书所需字段 */
function normalizeCtx(c) {
  const out = { ...c };
  const day = asObject(c.dayInfo);
  const solar = asObject(day.solar);
  if (!out.date) out.date = solar.iso || solar.text || day.date || c.date || '';
  if (!out.ganzhi) {
    const dgz = asObject(day.ganzhi);
    out.ganzhi = {
      year: pick(dgz, ['year', '年柱']) || text(day.yearGanzhi) || '',
      month: pick(dgz, ['month', '月柱']) || text(day.monthGanzhi) || '',
      day: pick(dgz, ['day', '日柱', 'name']) || text(day.dayGanzhi) || '',
      hour: pick(dgz, ['hour', '时柱']) || text(day.hourGanzhi) || ''
    };
  }
  if (!out.lunar) out.lunar = solar.lunar || day.lunar || '';
  if (!out.jieqi) out.jieqi = solar.jieqi || day.jieqi || '';

  // 依据：优先显式 evidence；否则从 packResults 的 evidence 与 shenshaList 汇总
  if (!out.evidence || !asArray(out.evidence).length) {
    const ev = [];
    const packs = asArray(c.packResults);
    for (const raw of packs) {
      const p = asObject(raw);
      const pname = text(pick(p, ['packName', 'name', 'packId'])) || '规则包';
      const psrc = text(pick(p, ['source'])) || '各流派规则包';
      const pverdict = text(pick(p, ['verdict']));
      ev.push({ layer: '规则包', rule: pname, verdict: pverdict, reason: pverdict ? `结论「${pverdict}」${p.score != null ? `，得分 ${p.score}` : ''}` : '（结论未详）', source: psrc });
      for (const e of asArray(p.evidence)) {
        const ee = asObject(e);
        ev.push({
          layer: pname,
          rule: text(pick(ee, ['rule', 'ruleId', 'name', 'label'])) || '规则',
          verdict: text(ee.verdict),
          reason: text(pick(ee, ['reason', 'detail', 'note'])) || text(ee.verdict),
          source: text(pick(ee, ['source'])) || psrc
        });
      }
    }
    for (const raw of asArray(c.shenshaList)) {
      const s = asObject(raw);
      ev.push({
        layer: '神煞',
        rule: text(pick(s, ['name', 'rule', 'label'])) || '神煞',
        verdict: text(s.verdict) || text(s['宜忌']),
        reason: text(pick(s, ['reason', 'note', 'detail'])) || '神煞逐项宜忌',
        source: text(pick(s, ['source'])) || '神煞表（原文待考）'
      });
    }
    if (ev.length) out.evidence = ev;
  }

  // 用法建议：优先显式 advice；否则从 options 提取
  if (!out.advice && c.options) {
    const o = asObject(c.options);
    const a = {};
    if (o.shichen) a.timing = `时辰：${text(o.shichen)}`;
    if (o.zuoshan || c.zuoshan) a.direction = `坐山：${text(c.zuoshan || o.zuoshan)}`;
    if (Object.keys(a).length) out.advice = a;
  }

  // 判词断语：ctx 直给字符串 / {text}，或从 duanyu 库按事项目录取
  if (!text(out.duanyu) && c.duanyuText) out.duanyu = c.duanyuText;

  // 综合等级 / 评分 / 大师结论：从常见字段补出
  if (!out.grade) out.grade = c.grade || c.verdict || '';
  if (finite(out.score) === null) {
    const ms = finite(pick(c, ['score', 'totalScore']));
    if (ms !== null) out.score = ms;
  }
  if (!out.master && c.dialectical) {
    const dj = asObject(c.dialectical);
    if (dj.summary || dj.verdict) out.master = { verdict: text(dj.verdict), summary: text(dj.summary) };
  }
  return out;
}

/**
 * 构建正式择日文书。
 * @param {object} ctx {date, affairName, ganzhi:{year,month,day,hour}, lunar, jieqi,
 *   shichen, verdict, score, grade, duanyu, evidence:[{layer,rule,verdict,reason,source}],
 *   advice, master:{verdict,summary}}
 * @param {string} format 'formal' | 'brief' | 'memorial'
 * @param {object} tables 可选；不传则使用 loadTables 注入的数据
 * @returns {{format:string,title:string,sections:Array,closing:string,disclaimer:string,meta:object}}
 */
/** 白话择日单：把已算出的各引擎结论翻成人话，不使用仿古模板 */
function buildPlainDocument(c, rawCtx) {
  const sections = [];
  const push = (label, rd) => {
    if (!rd || !rd.known) return;
    const lines = [rd.headline];
    if (rd.plain) lines.push(rd.plain);
    for (const a of (rd.actions || [])) lines.push('· ' + a);
    sections.push({ label, lines });
  };
  // 各术数结果：调用方传入哪个就写哪个
  if (rawCtx.qimen) push('奇门', qimenReading(rawCtx.qimen));
  if (rawCtx.taiyi) push('太乙', taiyiReading(rawCtx.taiyi));
  if (rawCtx.naming) push('起名', namingReading(rawCtx.naming));
  if (rawCtx.hunyin) push('合婚', hunyinReading(rawCtx.hunyin));
  if (rawCtx.bazi) push('命局喜用', yongshenReading(rawCtx.bazi));
  // 日课本身：若传了 graded 候选，写一句结论
  if (rawCtx.result) {
    const r = rawCtx.result;
    const g = text(r.grade);
    const sc = Number(r.score);
    sections.push({ label:'本日结论', lines:[
      `${g ? '等级「' + g + '」' : ''}${Number.isFinite(sc) ? '，综合 ' + sc + ' 分' : ''}。`,
      '分数只用于同一批候选之间比较，不承诺应验。'
    ].filter(Boolean) });
  }
  if (!sections.length) sections.push({ label:'提示', lines:['尚未传入任何已算出的结论，白话文书从略。请先起盘或择日。'] });
  return {
    format:'plain',
    title:`白话择日单 · ${c.affairName ? text(c.affairName) : '未命名事项'}${c.date && c.date !== '未提供日期' ? ' · ' + text(c.date) : ''}`,
    sections,
    closing:'以上皆为文化层参考，请结合现实条件自行判断。',
    disclaimer:boundaryNote(),
    meta:{ generatedAt:new Date().toISOString(), engineVersion:ENGINE_VERSION }
  };
}

export function buildDocument(ctx = {}, format = 'formal', tables) {
  const t = useTables(tables);
  const c = normalizeCtx(asObject(ctx));
  // 白话文书：不套仿古模板，直接用 PlainReading 的人话输出成节
  if (format === 'plain') return buildPlainDocument(c, asObject(ctx));
  const tt = findTemplateTables(t) || t;
  const { key, cfg } = formatConfig(t, format);
  const phrases = asObject(tt.phrases);
  const disclaimer = text(phrases.disclaimer) || boundaryNote();
  const generatedAt = new Date().toISOString();
  const engineVersion = ENGINE_VERSION;
  const affair = c.affairName ? text(c.affairName) : '未命名事项';

  const sections = asArray(cfg.sections).map((raw) => {
    const s = asObject(raw);
    const id = text(s.id);
    const lines = buildLines(id, c, cfg, phrases, disclaimer, generatedAt, engineVersion);
    return { label: text(s.label) || id || '未命名节', lines };
  }).filter((s) => s.lines.length > 0);

  // 典籍依据链：把报告 evidenceChain 的逐条 source 写进文书，使判词可追到篇章。
  // formal 全列（含 reason），brief 只列 rule+source 短出处，memorial 不加（保持告白体）。
  const chain = asArray(c.evidenceChain).filter((e) => {
    const x = asObject(e);
    return text(x.source) && text(x.source) !== 'report.js';
  });
  if (chain.length && (key === 'formal' || key === 'brief')) {
    const lines = chain.map((raw) => {
      const e = asObject(raw);
      const rule = text(pick(e, ['rule', 'label'])) || '判据';
      const source = text(e.source);
      const reason = text(pick(e, ['reason', 'note']));
      const verdict = text(pick(e, ['verdict']));
      if (key === 'brief') return `${rule}（${source}）`;
      return `${rule}${verdict ? ' · ' + verdict : ''}：${reason || '—'}【出处：${source}】`;
    });
    sections.push({ label: '典籍依据', lines });
  }

  // 原文引文块：仅当调用方传入已核对的原文（verifiedQuotes）才列；无原文不臆造。
  // 每条以「原文（照录）+ 按语（白话）+ 出处」呈现，formal/memorial 适用，brief 从简跳过。
  const quotes = asArray(c.verifiedQuotes).filter((q) => {
    const x = asObject(q);
    return text(pick(x, ['text', '原文'])) && text(pick(x, ['source', '出处']));
  });
  if (quotes.length && key !== 'brief') {
    const lines = quotes.map((raw) => {
      const q = asObject(raw);
      const orig = text(pick(q, ['text', '原文']));
      const note = text(pick(q, ['note', '按语', '白话']));
      const src = text(pick(q, ['source', '出处']));
      return `原文：${orig}【${src}】${note ? '\n　按语：' + note : ''}`;
    });
    sections.push({ label: '典籍原文', lines });
  }

  return {
    format: key,
    title: `${text(cfg.title) || '择日文书'} · ${affair}`,
    sections,
    closing: text(cfg.closing) || '谨具此文，以备考览。',
    disclaimer,
    meta: { generatedAt, engineVersion }
  };
}

/* ======================== 导出 / 展示 ======================== */

/** 文书 → 纯文本（适合复制 / 存档） */
export function toText(doc) {
  const d = asObject(doc);
  const L = [];
  L.push(d.title || '择日文书');
  L.push(`文体：${text(d.format) || 'formal'} ｜ 生成时间：${text(asObject(d.meta).generatedAt) || '—'} ｜ 引擎版本：${text(asObject(d.meta).engineVersion) || '—'}`);
  L.push('');
  asArray(d.sections).forEach((raw) => {
    const s = asObject(raw);
    L.push(`【${s.label || '节'}】`);
    asArray(s.lines).forEach((line) => L.push(`　${text(line)}`));
    L.push('');
  });
  L.push(text(d.closing));
  L.push('');
  L.push(`免责：${text(d.disclaimer) || boundaryNote()}`);
  return L.join('\n');
}

/** HTML 转义 */
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** 文书 → 仿古文书排版 HTML（白底黑字、传统边框、竖排标题、适合打印） */
export function toPrintHtml(doc) {
  const d = asObject(doc);
  const meta = asObject(d.meta);
  // 依据/原文节渲染为附录（小字、分隔线、不缩进），与正文区分，适合打印存档
  const sectionsHtml = asArray(d.sections).map((raw) => {
    const s = asObject(raw);
    const label = text(s.label || '节');
    const isAppendix = label === '典籍依据' || label === '典籍原文';
    const lines = asArray(s.lines).map((line) => isAppendix
      ? `<p class="appendix-line">${esc(line).replace(/\n/g, '<br>')}</p>`
      : `<p class="line">${esc(line)}</p>`).join('');
    return isAppendix
      ? `<section class="appendix"><h2>附：${esc(label)}</h2>${lines}</section>`
      : `<section class="sec"><h2>【${esc(label)}】</h2>${lines}</section>`;
  }).join('\n');

  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(d.title || '择日文书')}</title>
<style>
@page{size:A4;margin:16mm}
*{box-sizing:border-box}
body{margin:0;color:#111;background:#fff;font-family:"Songti SC","STSong","SimSun",serif;font-size:12pt;line-height:1.9}
.frame{border:2px double #222;padding:14mm 12mm;max-width:190mm;margin:0 auto}
.head{display:flex;justify-content:center;align-items:flex-start;gap:26px;margin-bottom:10mm;padding-bottom:6mm;border-bottom:1px solid #999}
.vtitle{writing-mode:vertical-rl;text-orientation:upright;letter-spacing:.35em;font-size:22pt;font-weight:700;max-height:120mm}
.vmeta{writing-mode:vertical-rl;text-orientation:upright;letter-spacing:.18em;font-size:9pt;color:#333;max-height:120mm}
.rule{border-top:1px solid #444;margin:6mm 0}
.sec{margin:0 0 5mm;page-break-inside:avoid}
.sec h2{font-size:12pt;margin:0 0 2mm;font-weight:700;letter-spacing:.12em}
.line{margin:0 0 1mm;text-indent:2em;word-break:break-word}
.appendix{border-top:1px dashed #888;margin-top:8mm;padding-top:4mm;page-break-inside:avoid}
.appendix h2{font-size:10pt;margin:0 0 2mm;color:#444;font-weight:700}
.appendix-line{margin:0 0 1mm;font-size:9pt;color:#333;line-height:1.6;word-break:break-word}
.closing{margin-top:8mm;padding-top:5mm;border-top:1px solid #999;text-align:center;font-size:13pt;letter-spacing:.12em}
.disclaimer{margin-top:6mm;padding:4mm 5mm;border:1px solid #888;background:#fff;color:#222;font-size:9pt;line-height:1.7;text-align:justify}
.foot{margin-top:5mm;text-align:center;font-size:9pt;color:#444;letter-spacing:.1em}
@media print{.frame{border-width:2px}.disclaimer{border-color:#555}}
</style></head><body>
<div class="frame">
<header class="head">
<div class="vtitle">${esc(d.title || '择日文书')}</div>
<div class="vmeta">文体 ${esc(d.format || 'formal')}　成文 ${esc(meta.generatedAt || '')}　版本 ${esc(meta.engineVersion || '')}</div>
</header>
<div class="rule"></div>
${sectionsHtml}
<div class="closing">${esc(d.closing || '')}</div>
<div class="disclaimer">免责：${esc(d.disclaimer || boundaryNote())}</div>
<div class="foot">谨具文以备考　福泽绵长</div>
</div>
</body></html>`;
}

/** 诚实边界说明：不宣称权威 */
export function boundaryNote() {
  return '本文书为传统择日文化层的格式化呈现，措辞仿古，不宣称权威；所引典籍原文与卷次待考，传统流派口径互有异同，本文并列呈现而不裁决。不构成医疗、投资、婚姻、工程安全等现实决策依据，不替代师承口传、罗盘实测与专业意见；请使用者理性判断并自行承担决策后果。';
}

/** Document 聚合对象 */
export const Document = { loadTables, buildDocument, toText, toPrintHtml, boundaryNote, ENGINE_VERSION };
export default Document;
