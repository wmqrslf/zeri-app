/**
 * dahui.js — 阴阳大会/小会/所领日引擎（纯函数 ESM，无 DOM / 无副作用）
 *
 * 数据由 data/dahui-tables.json 提供，前端 fetch 后通过 loadData(data) 注入。
 * 依据《协纪辨方书》卷四·义例二·阴阳大小会立成：
 *   阳建正月建寅顺行十二辰，阴建（月厌）正月在戌逆行十二辰；
 *   二者大会于子午、分于卯酉。大会望后用之，小会望前用之。
 *   所领日从本会日起逆数至上会止，按干支循环跨月可重叠，故一个干支
 *   可能同时落在多个会日的所领区间——ledBy 全部列出，不做取舍。
 *
 * 【边界】按语并存曹震圭「以为吉」与《淮南子》「会於岁前则死亡、
 * 会於岁後则无殃」两说，本模块不替使用者裁决；季节按公历月简化；
 * 原文（docs/协纪原文）尚未存档校对，流派有异，属民俗文化层参考。
 */

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const SEASONS = ['春', '夏', '秋', '冬'];
const SOURCE = '《协纪辨方书》卷四·义例二·阴阳大小会立成';
const JUDGEMENT_NOTE = '按语两说并存：曹震圭以为大小会皆吉；《淮南子》则曰「会於岁前则死亡、会於岁後则无殃」。本模块并列两说，不替使用者裁决吉凶。';

/** 模块默认持有的数据（由 loadData 注入） */
let DEFAULT_DATA = null;

/** 注入/替换数据表；返回所注入的数据，便于链式调用 */
export function loadData(data) {
  if (!data || typeof data !== 'object') throw new TypeError('loadData: 需传入 dahui-tables.json 解析后的对象');
  if (!Array.isArray(data.dahui) || !Array.isArray(data.xiaohui)) {
    throw new TypeError('loadData: 数据需含 dahui 与 xiaohui 两个数组');
  }
  DEFAULT_DATA = data;
  return DEFAULT_DATA;
}

function useData(data) {
  const d = data || DEFAULT_DATA;
  if (!d || !Array.isArray(d.dahui) || !Array.isArray(d.xiaohui)) {
    throw new Error('尚未加载阴阳大小会数据，请先调用 loadData(data) 或显式传入 data');
  }
  return d;
}

/** 儒略日数（民用日），与 calendar.js/astro.js 同一算法，此处自带以免耦合 */
function jdn(y, m, d) {
  y = Number(y); m = Number(m); d = Number(d);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d) || m < 1 || m > 12 || d < 1 || d > 31) {
    throw new TypeError('jdn: 无效公历日期 ' + [y, m, d].join('-'));
  }
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}

const mod = (n, base) => ((n % base) + base) % base;
const ANCHOR = jdn(2000, 1, 7); // 2000-01-07 甲子日（学界常用校验锚点）

/**
 * 公历日 → 日干支字符串（JDN 锚点 2000-01-07 甲子，干/支分别按 10/12 循环）
 */
export function dayGanZhi(y, m, d) {
  const delta = jdn(y, m, d) - ANCHOR;
  return GAN[mod(delta, 10)] + ZHI[mod(delta, 12)];
}

/** 节气月序 1-12（正月/寅月…十二月/丑月）→ 季节 */
function seasonOfMonthNum(month) {
  const n = Number(month);
  if (n >= 1 && n <= 3) return '春';
  if (n >= 4 && n <= 6) return '夏';
  if (n >= 7 && n <= 9) return '秋';
  if (n >= 10 && n <= 12) return '冬';
  return null;
}

/**
 * 季节简化口径：按公历月 2-4 春 / 5-7 夏 / 8-10 秋 / 11-1 冬。
 * 非精确节气月（严格应以「节」交接为界），此处仅作标注与粗判。
 */
export function seasonOf(y, m, d) {
  const mm = Number(m);
  if (!Number.isInteger(mm) || mm < 1 || mm > 12) throw new TypeError('seasonOf: 无效月份 ' + m);
  if (mm >= 2 && mm <= 4) return '春';
  if (mm >= 5 && mm <= 7) return '夏';
  if (mm >= 8 && mm <= 10) return '秋';
  return '冬';
}

function normalizeGanzhi(s) {
  if (typeof s !== 'string') return null;
  const v = s.trim();
  return v.length === 2 && GAN.includes(v[0]) && ZHI.includes(v[1]) ? v : null;
}

function findMeeting(data, ganzhi) {
  for (const type of ['大会', '小会']) {
    const list = type === '大会' ? data.dahui : data.xiaohui;
    const hit = list.find((e) => e && e.ganzhi === ganzhi);
    if (hit) return { type, entry: hit };
  }
  return null;
}

/**
 * 该干支是否大会/小会日本身。
 * 返回 {type:'大会'|'小会'|null, month, seasonRole, note, source}。
 * seasonRole 按会日本月所属季节取其立成表中的对应角色。
 */
export function meetingOf(ganzhiStr, data) {
  const d = useData(data);
  const gz = normalizeGanzhi(ganzhiStr);
  if (!gz) throw new TypeError('meetingOf: 干支格式应为如「甲戌」的两字串');
  const hit = findMeeting(d, gz);
  if (!hit) {
    return { type: null, month: null, seasonRole: null, note: '非大会/小会日本身（仍可能落在某会的所领日区间，可用 ledBy 查）。' + JUDGEMENT_NOTE, source: d._source || SOURCE };
  }
  const { type, entry } = hit;
  const season = seasonOfMonthNum(entry.month);
  return {
    type,
    month: entry.month,
    seasonRole: (entry.seasons && season && entry.seasons[season]) || null,
    note: (type === '大会' ? '大会望后用之' : '小会望前用之') + '；所领日从本会日起逆数至上会止。' + JUDGEMENT_NOTE,
    source: d._source || SOURCE
  };
}

/**
 * 该干支落在哪些会日的所领日区间，并按给定季节给出角色。
 * 注意所领日按干支循环、跨月可重叠，故全部列出（顺序：大会在前、小会在后，各按月升序）。
 * 返回 [{type,month,role,source}]，无命中返回 []。
 */
export function ledBy(ganzhiStr, season, data) {
  const d = useData(data);
  const gz = normalizeGanzhi(ganzhiStr);
  if (!gz) throw new TypeError('ledBy: 干支格式应为如「甲子」的两字串');
  const s = SEASONS.includes(season) ? season : seasonOfMonthNum(season);
  if (!s) throw new TypeError('ledBy: season 应为 春|夏|秋|冬（或节气月序 1-12）');
  const out = [];
  for (const [type, list] of [['大会', d.dahui], ['小会', d.xiaohui]]) {
    for (const entry of list) {
      if (!entry || !Array.isArray(entry.ledDays) || !entry.ledDays.includes(gz)) continue;
      const role = entry.seasons && entry.seasons[s];
      if (!role) continue;
      out.push({ type, month: entry.month, role, source: d._source || SOURCE });
    }
  }
  return out;
}

/**
 * 某日综合判定。
 * 大会日本身 → 吉（原文「上吉之日比和之辰」，望后用之）；
 * 小会日本身 → 吉（望前用之）；
 * 仅落在所领日区间 → 中性（吉凶并存两说，不裁决）；
 * 其余 → 中性。
 * 返回 {date,ganzhi,season,verdict,meetings,led,summary,note}。
 */
export function evaluate(y, m, d, data) {
  const ganzhi = dayGanZhi(y, m, d);
  const season = seasonOf(y, m, d);
  const date = `${Number(y)}-${String(Number(m)).padStart(2, '0')}-${String(Number(d)).padStart(2, '0')}`;
  const meeting = meetingOf(ganzhi, data);
  const meetings = meeting.type ? [meeting] : [];
  const led = ledBy(ganzhi, season, data);
  let verdict = '中性';
  let summary = '';
  if (meeting.type === '大会') {
    verdict = '吉';
    summary = `${date}（${ganzhi}）为${meeting.month}月阴阳大会日，望后用之；原文以为上吉之日比和之辰。`;
  } else if (meeting.type === '小会') {
    verdict = '吉';
    summary = `${date}（${ganzhi}）为${meeting.month}月阴阳小会日，望前用之。`;
  } else if (led.length) {
    summary = `${date}（${ganzhi}）落在此季${led.map((x) => `${x.month}月${x.type}「${x.role}」`).join('、')}的所领日区间；吉凶按两说并列，不替使用者裁决。`;
  } else {
    summary = `${date}（${ganzhi}）非大会/小会日本身，亦未落入所领日区间（按简化季节口径）。`;
  }
  const note = JUDGEMENT_NOTE + ' 季节按公历月简化（2-4 春／5-7 夏／8-10 秋／11-1 冬），非精确节气月；' + boundaryNote();
  return { date, ganzhi, season, verdict, meetings, led, summary, note };
}

/** 边界说明：流派有异、原文待考、民俗文化层 */
export function boundaryNote() {
  return '流派有异，所领日断法各家取舍不同；原文（docs/协纪原文）尚未存档校对，不编造页码；此为民俗文化层参考，仅供文化研究与娱乐，不构成现实决策依据。';
}

export const Dahui = {
  loadData, dayGanZhi, meetingOf, ledBy, seasonOf, evaluate, boundaryNote
};
export default Dahui;
