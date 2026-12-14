/**
 * yingqi.js — 应期推断（民俗文化层，纯函数 ESM，无 DOM / 无副作用）
 *
 * 依据日课干支与命主（八字排盘）年支、日干的六合/三合/相冲/天干五合关系，
 * 作「何时见应」的简化推断。所有条目均标注来源级别，属文化层话术，
 * 非确定性预测，不构成现实决策依据。
 *
 * 边界：本模块不读取原典逐字原文，仅用通行口诀的符号化关系表；
 *       合/冲取象有流派差异，同一日在不同师承下结论可能不同。
 */

/** 十二地支（与 calendar.js 顺序一致） */
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI_SET = new Set(ZHI);
const GAN_SET = new Set(GAN);

/** 地支六合：子丑合土、寅亥合木、卯戌合火、辰酉合金、巳申合水、午未合日月（流派有异） */
export const LIUHE = [
  ['子', '丑'], ['寅', '亥'], ['卯', '戌'], ['辰', '酉'], ['巳', '申'], ['午', '未']
];

/** 地支三合局：申子辰水、亥卯未木、寅午戌火、巳酉丑金 */
export const SANHE = [
  ['申', '子', '辰'], ['亥', '卯', '未'], ['寅', '午', '戌'], ['巳', '酉', '丑']
];

/** 地支六冲 */
export const CHONG = [
  ['子', '午'], ['丑', '未'], ['寅', '申'], ['卯', '酉'], ['辰', '戌'], ['巳', '亥']
];

/** 地支六害（相害） */
export const HAI = [
  ['子', '未'], ['丑', '午'], ['寅', '巳'], ['卯', '辰'], ['申', '亥'], ['酉', '戌']
];

/** 地支相刑：子卯无礼之刑、寅巳申无恩之刑、丑未戌恃势之刑、辰午酉亥自刑 */
export const XING = [
  ['子', '卯'], ['寅', '巳', '申'], ['丑', '未', '戌'], ['辰', '午', '酉', '亥']
];
const SELF_XING = new Set(['辰', '午', '酉', '亥']);

/** 天干五合：甲己合土、乙庚合金、丙辛合水、丁壬合木、戊癸合火 */
export const WUHE = [
  ['甲', '己'], ['乙', '庚'], ['丙', '辛'], ['丁', '壬'], ['戊', '癸']
];

/** 每条应期条目的统一来源标注 */
export const SOURCE = '应期推断为民俗文化层（原文待考，流派有异）';

/** 取地支字：兼容单字、干支串（取末字）、{zhi}/{name} 对象 */
function branchChar(x) {
  if (x == null) return '';
  if (typeof x === 'object') {
    if (typeof x.zhi === 'string') return branchChar(x.zhi);
    if (typeof x.name === 'string') return branchChar(x.name);
    return '';
  }
  const s = String(x).trim();
  if (!s) return '';
  const ch = s.slice(-1);
  return ZHI_SET.has(ch) ? ch : '';
}

/** 取天干字：兼容单字、干支串（取首字）、{gan}/{name} 对象 */
function ganChar(x) {
  if (x == null) return '';
  if (typeof x === 'object') {
    if (typeof x.gan === 'string') return ganChar(x.gan);
    if (typeof x.name === 'string') return ganChar(x.name);
    return '';
  }
  const s = String(x).trim();
  if (!s) return '';
  const ch = s[0];
  return GAN_SET.has(ch) ? ch : '';
}

function inPairs(a, b, pairs) {
  return pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

/**
 * 判断两大地支的关系。
 * 优先级：六合 > 三合 > 冲 > 害 > 刑（如巳申既是六合又涉无恩之刑，取「合中带刑」的合）。
 * @returns {'六合'|'三合'|'冲'|'害'|'刑'|null}
 */
export function relationOfBranch(a, b) {
  const x = branchChar(a), y = branchChar(b);
  if (!x || !y) return null;
  if (inPairs(x, y, LIUHE)) return '六合';
  if (x !== y && SANHE.some((g) => g.includes(x) && g.includes(y))) return '三合';
  if (inPairs(x, y, CHONG)) return '冲';
  if (inPairs(x, y, HAI)) return '害';
  if (x === y ? SELF_XING.has(x) : XING.some((g) => g.includes(x) && g.includes(y))) return '刑';
  return null;
}

/** 天干是否成五合 */
export function isWuHe(a, b) {
  const x = ganChar(a), y = ganChar(b);
  if (!x || !y) return false;
  return WUHE.some(([p, q]) => (p === x && q === y) || (p === y && q === x));
}

/** 事项通用应期文化说法：按事项类别/事项名匹配（支持包含匹配与别名） */
const CATEGORY_HINTS = [
  {
    keys: ['签约', '签合同', '合同', '商贸财务', '财务投资', '职场事业', '学业仕途'],
    type: '近期', when: '三日内',
    note: '民俗说法：签约、合同、求职类事项三日内多有回复或条款敲定；只作文化参考，实际以合同与法律为准。'
  },
  {
    keys: ['嫁娶', '婚嫁', '婚恋生育', '纳采', '问名', '纳吉', '纳征', '请期', '亲迎', '订盟'],
    type: '中期', when: '一月',
    note: '民俗说法：嫁娶应期多在一月内见分晓，如媒约回话、婚期敲定；婚姻大事不可据此作现实决策。'
  },
  {
    keys: ['营造', '动土', '破土', '起基', '上梁', '安门', '丧葬', '安葬', '修造'],
    type: '远期', when: '一季',
    note: '民俗说法：营造、丧葬类事项应期较缓，多在一季内看工程或仪式推进；安全与合规须以专业意见为准。'
  },
  {
    keys: ['祭祀祈福', '出行迁移', '交通出行', '居住生活', '医疗', '健康科技法律', '其他'],
    type: '中期', when: '一月',
    note: '民俗说法：祭祀、出行、居住等事项常以一月内看平稳与否；此为文化层说法，不作确定性预测。'
  }
];

/** 从 dayInfo（ZR.fromSolar 的结果，或干支串/简化对象）取日干支 */
function extractDay(dayInfo) {
  if (!dayInfo) return null;
  if (typeof dayInfo === 'string') {
    const s = dayInfo.trim();
    return GAN_SET.has(s[0]) && ZHI_SET.has(s[1]) ? { gan: s[0], zhi: s[1] } : null;
  }
  if (typeof dayInfo !== 'object') return null;
  const pillar = (dayInfo.ganzhi && dayInfo.ganzhi.day) || dayInfo.dayPillar || dayInfo.dayGanzhi || null;
  if (pillar && typeof pillar === 'object') {
    const gan = ganChar(pillar.gan || pillar.name);
    const zhi = branchChar(pillar.zhi || pillar.name);
    return gan && zhi ? { gan, zhi } : null;
  }
  if (typeof pillar === 'string') return extractDay(pillar);
  return null;
}

/** 从 chart（Hunyin.paipan 的结果，或简化对象）取命主年支、日干 */
function extractChart(chart) {
  if (!chart || typeof chart !== 'object') return null;
  const pillars = chart.ganzhi || chart.pillars || chart;
  const year = pillars && pillars.year;
  const day = pillars && pillars.day;
  const yearZhi = branchChar(year && (year.zhi || year.name));
  const dayGan = ganChar(day && (day.gan || day.name));
  const masterRaw = chart.dayMaster || chart.dayGan || '';
  const masterGan = ganChar(masterRaw) || dayGan;
  return { yearZhi, dayGan, masterGan };
}

/** 边界说明（可单独引用） */
export function boundaryNote() {
  return '应期为民俗文化层推测，非确定性预测，不构成现实决策依据。';
}

/**
 * 应期推断主入口。
 * @param {object} dayInfo  择日日课（ZR.fromSolar 结果，或含 ganzhi.day 的对象/干支串）
 * @param {object} chart    命主八字盘（Hunyin.paipan 结果，或含 ganzhi.year/day 的对象）
 * @param {object} options  {category, affair, affairName}
 * @returns {{items:Array<{type:string,when:string,trigger:string,note:string,source:string}>,summary:string,boundary:string}}
 */
export function inferYingqi(dayInfo, chart, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const day = extractDay(dayInfo);
  const info = extractChart(chart);
  const items = [];
  const matched = [];

  const push = (type, when, trigger, note) => {
    // 同一触发不重复输出
    if (items.some((it) => it.trigger === trigger)) return;
    items.push({ type, when, trigger, note, source: SOURCE });
  };

  if (day && info) {
    if (info.yearZhi) {
      const rel = relationOfBranch(day.zhi, info.yearZhi);
      if (rel === '六合') {
        matched.push('日支与命主年支六合');
        push('近期', '三日内',
          `日支${day.zhi}与命主年支${info.yearZhi}六合值日`,
          `民俗说法：合主和合、事有呼应，${day.zhi}${info.yearZhi}相合之日应在三日内（约1–3日）见回音或进展；合化取象流派有异。`);
      } else if (rel === '三合') {
        matched.push('日支与命主年支三合');
        push('中期', '七日',
          `日支${day.zhi}与命主年支${info.yearZhi}成三合局`,
          '民俗说法：三合主众人合力、事须酝酿，七日内多见端倪、牵线或有人引荐；不保证结果。');
      } else if (rel === '冲') {
        matched.push('日支与命主年支相冲');
        push('近期', '当日或七日内',
          `日支${day.zhi}与命主年支${info.yearZhi}相冲`,
          '民俗说法：冲主动荡变数，当日或七日内宜防变动、反复；宜预留缓冲，勿据此作现实决策。');
      }
    }
    const masterGan = info.masterGan || info.dayGan;
    if (masterGan && isWuHe(day.gan, masterGan)) {
      matched.push('日干与命主日干五合');
      push('近期', '三日内',
        `日干${day.gan}与命主日干${masterGan}天干五合`,
        '民俗说法：天干五合主情谊相投、事易成，三日内多有定论或口头应承；合化与否另有流派口径。');
    }
  }

  // 事项通用应期（文化层说法）
  const category = String(opts.category || opts.affair || opts.affairName || '').trim();
  if (category) {
    const hint = CATEGORY_HINTS.find((h) => h.keys.some((k) => category === k || category.includes(k) || k.includes(category)));
    if (hint) {
      push(hint.type, hint.when, `事项「${category}」通用应期`, hint.note);
    } else {
      push('中期', '一月', `事项「${category}」通用应期`,
        '民俗说法：此类事项可先以三日内看动静、七日看进展、一月看结果；无定法，仅作文化参考。');
    }
  }

  // 汇总：无论如何都给非空摘要，并纳入边界声明
  const parts = [];
  if (!day) parts.push('日课干支信息不足');
  if (!info) parts.push('命主信息不足');
  if (matched.length) parts.push(`日课与命主见${matched.join('、')}`);
  else if (day && info) parts.push('日课与命主未见六合/三合/冲/五合的明确关系');
  if (items.length) {
    const types = [...new Set(items.map((it) => it.type))].join('、');
    parts.push(`给出${items.length}条应期提示（${types}）`);
  } else {
    parts.push('未生成具体应期条目');
  }
  parts.push(boundaryNote());

  return { items, summary: parts.join('；') + '。', boundary: boundaryNote() };
}

/** 对象式导出（与项目其它模块风格一致） */
export const Yingqi = {
  LIUHE, SANHE, CHONG, HAI, XING, WUHE, SOURCE,
  relationOfBranch, isWuHe, inferYingqi, boundaryNote
};

export default Yingqi;
