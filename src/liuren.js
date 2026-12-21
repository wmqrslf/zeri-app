/**
 * liuren.js — 六壬择时（四课三传）文化层纯函数模块，ESM
 *
 * 数据由 data/liuren-tables.json 提供，前端 fetch 后通过 loadTables(tables) 注入；
 * 所有函数均可显式传入 tables（judgeChuan/paipan 支持），便于测试与多表替换。
 *
 * 【所用口径 / 简化说明】（流派极多，以下只取一种简化口径做文化层展示）
 * 1) 真实干支：日柱取 calendar.js 的 dayGanzhiIndex；时柱以日干五鼠遁 + 真实小时定支，
 *    不用虚构干支。月柱用 ganzhiMonthIndex 作为月将的回退口径（见第 2 条）。
 * 2) 月将：太阳过宫以「中气」为界。传入 termName 时，中气直接取对应月将；
 *    若给的是「节」，回退到前一个中气定月将（如立春→大寒→子将神后）。
 *    termName 缺失/无法识别时，才用 ganzhiMonthIndex 的月建（以节为界）近似取月将，
 *    并在 note 中明确标注该近似口径——两者在节与中气之间并不重合，流派亦有异。
 * 3) 天盘：月将加时，地支顺行。天盘[地盘支 z] = 月将 + (z - 时支)（模 12）。
 *    伏吟即月将=时支（天盘地盘同位），反吟即月将与时支相冲（天盘地盘皆对冲）。
 * 4) 四课（按通行「月将加时起四课」骨架，省略昼夜贵人、空亡、寄宫细节异说）：
 *    一课 [干上神, 日干寄宫]，二课 [一课上神的上神, 一课上神]，
 *    三课 [支上神, 日支]，四课 [三课上神的上神, 三课上神]。
 *    日干寄宫用通说：甲寅、乙辰、丙戊巳、丁己未、庚申、辛戌、壬亥、癸丑。
 *    此为一种简化取象，非各流派定课的全部细节。
 * 5) 三传：按四课五行生克取用——下克上为「贼」、上克下为「克」，先贼后克；
 *    多处可克时取与日干阴阳比和者（比用），仍不决按涉害深浅（孟深仲浅季休，复等柔辰刚日宜）取。
 *    无克时：伏吟/反吟取干上神为初传；其余按遥克/昴星简化亦取干上神。
 *    中传 = 初传的天盘上神，末传 = 中传的天盘上神（顺推）。
 * 6) 六亲：以日干为「我」，按三传地支五行与日干五行比较（同我兄弟、生我父母、
 *    我生子孙、我克妻财、克我官鬼），吉凶取 data 表 chuanshen 的简化标注。
 *
 * 【边界】六壬排盘流派极多（贼克/比用/涉害/遥克/昴星/别责/八专/伏吟/反吟诸课式
 * 取用口诀互有出入，起传、贵人顺逆、昼夜、空亡各家不一）。本模块只做文化层排盘
 * 演示与参考，不作实战依据；原文待考，不编页码，不宣称权威。
 */

import { dayGanzhiIndex, ganzhiMonthIndex, GAN, ZHI } from './calendar.js';
import { quYong as quYongEngine } from './liuren-quyong.js';

/** 模块默认持有的数据表（由 loadTables 注入） */
let DEFAULT_TABLES = null;

/** 注入/替换数据表（前端 fetch 后传入；返回所注入的表，便于链式调用） */
export function loadTables(tables) {
  if (!tables || typeof tables !== 'object' || Array.isArray(tables)) {
    throw new TypeError('loadTables: 需传入六壬数据表对象');
  }
  DEFAULT_TABLES = tables;
  return DEFAULT_TABLES;
}

/** 取得本次调用使用的数据表：显式 tables > 已注入表 > 抛错提示 */
function useTables(tables) {
  const t = tables || DEFAULT_TABLES;
  if (!t || typeof t !== 'object' || Array.isArray(t)) {
    throw new Error('尚未注入数据表，请先调用 loadTables(tables) 或向函数显式传入 tables');
  }
  return t;
}

/** 五行生克（文化层通行口径） */
const KE = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };          // 克者 → 被克者
const SHENG = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };      // 生者 → 被生者

/** 日干寄宫（通说）：甲寅 乙辰 丙戊巳 丁己未 庚申 辛戌 壬亥 癸丑 */
const JIGONG = { 甲: '寅', 乙: '辰', 丙: '巳', 丁: '未', 戊: '巳', 己: '未', 庚: '申', 辛: '戌', 壬: '亥', 癸: '丑' };

/** 二十四节气顺序（偶数索引为「节」，奇数索引为「中气」） */
const TERMS = ['立春', '雨水', '惊蛰', '春分', '清明', '谷雨', '立夏', '小满', '芒种', '夏至',
  '小暑', '大暑', '立秋', '处暑', '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪', '冬至', '小寒', '大寒'];
/** 中气 → 月将月份：冬至后太阳过丑宫为大吉(11)，大寒后过子宫为神后(12)，雨水后过亥宫为登明(1) …… */
const ZHONGQI_MONTH = {
  雨水: 1, 春分: 2, 谷雨: 3, 小满: 4, 夏至: 5, 大暑: 6,
  处暑: 7, 秋分: 8, 霜降: 9, 小雪: 10, 冬至: 11, 大寒: 12,
};

const SRC_PAN = '六壬通说·月将加时起四课三传（文化层简化，流派有异，原文待考）';
const SRC_DEFAULT = '六壬文化层通说（流派有异，原文待考，不编页码）';

/** 地支 → 五行（从注入表查，缺失回退到固定通说表） */
const ZHI_WX_FALLBACK = { 子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火', 午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水' };
function wuxingOfZhi(zhi, t) {
  const row = t && Array.isArray(t.dizhi) && t.dizhi.find((x) => x && x.zhi === zhi);
  return (row && row.wuxing) || ZHI_WX_FALLBACK[zhi] || '';
}
function wuxingOfGan(gan, t) {
  const row = t && Array.isArray(t.tiangan) && t.tiangan.find((x) => x && x.gan === gan);
  return (row && row.wuxing) || '';
}
function yinyangOfGan(gan, t) {
  const row = t && Array.isArray(t.tiangan) && t.tiangan.find((x) => x && x.gan === gan);
  return (row && row.yinyang) || '';
}
/** 地支阴阳：《协纪》点校本「子寅辰午申戌六阳辰」，余为阴；用于比用（上神阴阳与日干比和） */
function yinyangOfZhi(zhi) {
  return ['子','寅','辰','午','申','戌'].includes(String(zhi || '').charAt(0)) ? '阳' : '阴';
}
/** 地支上下神关系：上克下为「克」，下克上为「贼」，无克返回 null */
function keRelation(up, down, t) {
  const u = wuxingOfZhi(up, t);
  const d = wuxingOfZhi(down, t);
  if (!u || !d) return null;
  if (KE[u] === d) return '克';
  if (KE[d] === u) return '贼';
  return null;
}
/** 六亲：以日干为「我」，比较三传地支五行与日干五行 */
function liuqinOf(gan, zhi, t) {
  const g = wuxingOfGan(gan, t);
  const z = wuxingOfZhi(zhi, t);
  if (!g || !z) return '';
  if (g === z) return '兄弟';
  if (SHENG[z] === g) return '父母';  // 生我者父母
  if (SHENG[g] === z) return '子孙';  // 我生者子孙
  if (KE[g] === z) return '妻财';     // 我克者妻财
  if (KE[z] === g) return '官鬼';     // 克我者官鬼
  return '';
}

/** 五鼠遁：日干序号 → 子时天干序号（甲己甲子、乙庚丙子、丙辛戊子、丁壬庚子、戊癸壬子） */
function hourGanStart(dayGanIndex) {
  const map = { 0: 0, 5: 0, 1: 2, 6: 2, 2: 4, 7: 4, 3: 6, 8: 6, 4: 8, 9: 8 };
  return map[dayGanIndex] == null ? 0 : map[dayGanIndex];
}
/** 由真实日柱 + 五鼠遁取时干支；时支按真实小时（23-1 子、1-3 丑……） */
function hourGanzhi(y, m, d, hour) {
  const dg = dayGanzhiIndex(y, m, d);
  const h = Number(hour);
  if (!Number.isInteger(h) || h < 0 || h > 23) throw new TypeError('hourGanzhi: hour 须为 0-23 整数');
  const zhiIdx = Math.floor(((h + 1) % 24) / 2); // 23→0(子), 0→0(子), 2→1(丑)…
  const ganIdx = (hourGanStart(dg.gi) + zhiIdx) % 10;
  return { gan: GAN[ganIdx], zhi: ZHI[zhiIdx], ganIdx, zhiIdx };
}
/** 有效公历年月日校验 */
function validDate(y, m, d) {
  const yy = Number(y), mm = Number(m), dd = Number(d);
  return Number.isInteger(yy) && Number.isInteger(mm) && Number.isInteger(dd) && mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31;
}

/**
 * 由节气名（太阳过宫口径）取月将；节用前一中气，中气用自身。
 * termName 无法识别时回退到 ganzhiMonthIndex 的月建（以节为界）近似。
 */
export function yuejiangOfTerm(termName, y, m, d, tables) {
  const t = useTables(tables);
  const name = typeof termName === 'string' ? termName.trim() : '';
  let month = null;
  let basis = '';
  let qiName = '';
  const idx = TERMS.indexOf(name);
  if (idx >= 0) {
    // 偶数索引为节 → 取前一个中气；奇数索引为中气 → 直接对应月将
    const qiIdx = idx % 2 === 1 ? idx : (idx - 1 + 24) % 24;
    qiName = TERMS[qiIdx];
    month = ZHONGQI_MONTH[qiName] || null;
    basis = `节气「${name}」${idx % 2 === 1 ? '即中气' : '为节，回退前一中气'}「${qiName}」，太阳过宫定月将`;
  }
  if (month == null && validDate(y, m, d)) {
    // 回退口径：月建（以节为界）≈ 农历月，非严格太阳过宫，仅在 termName 缺失/不识别时使用
    const mg = ganzhiMonthIndex(Number(y), Number(m), Number(d));
    month = ((mg.zi - 2 + 12) % 12) + 1; // 寅→1、卯→2 …… 丑→12
    basis = `未提供可识别节气，回退用月建「${GAN[mg.gi]}${ZHI[mg.zi]}」（以节为界）近似定月将；与太阳过宫口径在节/中气之间不完全重合`;
  }
  if (month == null) month = 1;
  const row = (Array.isArray(t.yuejiang) && t.yuejiang.find((r) => r && r.month === month)) || null;
  return {
    month,
    jiang: row ? row.jiang : '',
    zhi: row ? row.zhi : ZHI[0],
    name: row ? row.jiang : '', // 别名，便于按 name 取用
    source: row && row.source ? row.source : SRC_PAN,
    note: `${basis}：月将「${row ? row.jiang : '—'}」（${row ? row.zhi : '—'}将）。${row && row.note ? row.note : ''}`,
  };
}

/**
 * 核心排盘（文化层简化）。
 * @param {{year:number,month:number,day:number,hour:number,termName:string}} opts
 * @param {object} tables 可选，显式数据表
 * @returns {{dayGanZhi:string,hourGanZhi:string,yuejiang:object,siKe:object,sanChuan:object,keShi:object,note:string}}
 */
export function paipan(opts, tables) {
  const t = useTables(tables);
  if (!opts || typeof opts !== 'object') throw new TypeError('paipan: 需传入排盘参数对象');
  if (!validDate(opts.year, opts.month, opts.day)) throw new TypeError('paipan: year/month/day 须为合法公历年月日');

  const y = Number(opts.year), mo = Number(opts.month), d = Number(opts.day);
  const dg = dayGanzhiIndex(y, mo, d);
  const dayGan = GAN[dg.gi];
  const dayZhi = ZHI[dg.zi];
  const hg = hourGanzhi(y, mo, d, opts.hour);
  const yj = yuejiangOfTerm(opts.termName, y, mo, d, t);

  // 天盘：月将加时，顺行十二支
  const jIdx = ZHI.indexOf(yj.zhi);
  const sIdx = ZHI.indexOf(hg.zhi);
  const tianPan = {};
  for (let i = 0; i < 12; i += 1) {
    tianPan[ZHI[i]] = ZHI[((jIdx + ((i - sIdx + 12) % 12)) % 12 + 12) % 12];
  }

  // 四课：干支寄宫与上神（口径见文件头第 4 条）
  const gong = JIGONG[dayGan] || dayZhi;
  const ke1 = [tianPan[gong], gong];
  const ke2 = [tianPan[ke1[0]], ke1[0]];
  const ke3 = [tianPan[dayZhi], dayZhi];
  const ke4 = [tianPan[ke3[0]], ke3[0]];
  const siKe = { 一课: ke1, 二课: ke2, 三课: ke3, 四课: ke4 };

  // 伏吟（月将=时支）/ 反吟（月将冲时支）：天盘地盘同位 / 皆居对冲
  const offset = ((jIdx - sIdx) % 12 + 12) % 12;
  const isFuYin = offset === 0;
  const isFanYin = offset === 6;

  // 取用：先贼（下克上）后克（上克下）；多处取与日干阴阳比和者，不决取第一处（涉害简化）
  const keList = [ke1, ke2, ke3, ke4].map((ke, i) => ({ ke, i: i + 1, rel: keRelation(ke[0], ke[1], t) }));
  const zei = keList.filter((x) => x.rel === '贼');
  const ke = keList.filter((x) => x.rel === '克');
  const dayYY = yinyangOfGan(dayGan, t);
  // 涉害深浅（据《六壬大全》卷一·渉害法「孟深仲浅季当休，复等柔辰刚日宜」）：
  // 以克神地支的孟(寅申巳亥)>仲(子午卯酉)>季(辰戌丑未)定深浅，取最深者；
  // 深浅相同则「复等柔辰刚日宜」——柔日取阴辰、刚日取阳辰。
  const MENG = ['寅','申','巳','亥'], ZHONG = ['子','午','卯','酉'], JI = ['辰','戌','丑','未'];
  const shendu = zhi => MENG.includes(zhi) ? 3 : ZHONG.includes(zhi) ? 2 : JI.includes(zhi) ? 1 : 0;
  const isGang = ['甲','丙','戊','庚','壬'].includes(dayGan);
  const pick = (arr) => {
    if (!arr.length) return null;
    if (arr.length === 1) return arr[0];
    const bi = arr.find((x) => yinyangOfZhi(x.ke[0]) === dayYY && dayYY);
    if (bi) return bi; // 比用（阳日用阳阴用阴，取与日干比和者）
    // 涉害：按孟仲季深浅排序，取最深；同深浅按刚日取阳辰、柔日取阴辰
    const sorted = arr.slice().sort((a, b) => {
      const d = shendu(b.ke[0]) - shendu(a.ke[0]);
      if (d) return d;
      const ay = ['子','寅','辰','午','申','戌'].includes(a.ke[0]);
      const by = ['子','寅','辰','午','申','戌'].includes(b.ke[0]);
      if (isGang && ay !== by) return ay ? -1 : 1; // 刚日取阳辰
      if (!isGang && ay !== by) return ay ? 1 : -1; // 柔日取阴辰
      return a.i - b.i;
    });
    return sorted[0];
  };
  const chosen = pick(zei) || pick(ke);
  let chu1;
  let keShiName;
  let quYongBasis;
  if (isFuYin) {
    chu1 = ke1[0]; keShiName = '伏吟';
    quYongBasis = '天盘地盘同位（伏吟），取干上神为初传（静守之象，流派有异）';
  } else if (isFanYin) {
    chu1 = ke1[0]; keShiName = '反吟';
    quYongBasis = '天盘地盘对冲（反吟），取干上神为初传（动荡之象，流派有异）';
  } else if (chosen) {
    chu1 = chosen.ke[0];
    if (chosen.rel === '贼') {
      keShiName = zei.length > 1 ? (zei.some((x) => yinyangOfZhi(x.ke[0]) === dayYY && dayYY) ? '比用' : '涉害') : '贼克';
    } else {
      keShiName = ke.length > 1 ? (ke.some((x) => yinyangOfZhi(x.ke[0]) === dayYY && dayYY) ? '比用' : '涉害') : '贼克';
    }
    const how = chosen.rel === '贼' ? '下克上为贼，先贼后克' : '上克下为克';
    const deeper = keShiName === '涉害' ? '（涉害取孟深仲浅季休，同深浅刚日取阳辰、柔日取阴辰）' : '';
    quYongBasis = `取第${chosen.i}课${how}上神「${chu1}」为初传${deeper}`;
  } else {
    // 无克：日干与课之上神遥相克则归遥克，否则归昴星；二者均简化取干上神
    const yao = siKe && [ke1, ke2, ke3, ke4].some((kk) => {
      const rel = keRelation(dayGan, kk[0], t); // 日干（按五行）遥克上神 // 上神遥克日干亦计入
      const rel2 = keRelation(kk[0], dayGan, t);
      return rel === '克' || rel2 === '克' || rel === '贼' || rel2 === '贼';
    });
    chu1 = ke1[0];
    keShiName = yao ? '遥克' : '昴星';
    quYongBasis = `四课无克，按${yao ? '遥克' : '昴星'}简化取干上神「${chu1}」为初传（各派取法有异）`;
  }

  // 中末传顺推：初传上神为中传，中传上神为末传
  const chu2 = tianPan[chu1] || chu1;
  const chu3 = tianPan[chu2] || chu2;
  const qin = { 初: liuqinOf(dayGan, chu1, t), 中: liuqinOf(dayGan, chu2, t), 末: liuqinOf(dayGan, chu3, t) };
  // riGan/qin 为附加元数据：初/中/末 仍为纯地支字符串，便于展示与测试
  const sanChuan = { 初: chu1, 中: chu2, 末: chu3, riGan: dayGan, qin };

  const ksRow = (Array.isArray(t.keshen) && t.keshen.find((r) => r && r.name === keShiName)) || null;
  const keShi = {
    name: keShiName,
    type: ksRow ? ksRow.type : keShiName,
    note: ksRow ? ksRow.note : '课式判断流派有异，原文待考。',
    source: ksRow ? ksRow.source : SRC_PAN,
    basis: quYongBasis,
  };

  const note = [
    `日干支 ${dayGan}${dayZhi}（calendar.js 真实历法）；时干支 ${hg.gan}${hg.zhi}（五鼠遁 + 真实小时）。`,
    yj.note,
    `月将加时布天盘：${quYongBasis}；中传=初传上神、末传=中传上神（顺推）。`,
    `四课（上神/下神）：一课[${ke1.join('/')}] 二课[${ke2.join('/')}] 三课[${ke3.join('/')}] 四课[${ke4.join('/')}]。`,
    `三传：初「${chu1}」(${qin.初 || '—'})、中「${chu2}」(${qin.中 || '—'})、末「${chu3}」(${qin.末 || '—'})；六亲以日干为「我」按五行生克取。`,
    `课式：${keShiName}。六壬排盘流派极多，本排盘仅做文化层简化展示，不作实战依据；原文待考，不编页码。`,
  ].join('');

  return {
    dayGanZhi: `${dayGan}${dayZhi}`,
    hourGanZhi: `${hg.gan}${hg.zhi}`,
    yuejiang: yj,
    siKe,
    sanChuan,
    keShi,
    note,
    tables: t,
    // 附加明细（不影响上述对外契约）
    _dayGan: dayGan,
    _dayZhi: dayZhi,
    _tianPan: tianPan,
    _keRelations: keList.map((x) => ({ 课: x.i, 关系: x.rel })),
    _quYongRef: (() => {
      try {
        return quYongEngine({ siKe, dayGan, dayZhi, tianPan, isFuYin, isFanYin });
      } catch (e) { return null; }
    })(),
  };
}

/** 从 chuanshen 表按六亲名取条目 */
function findChuanshen(t, name) {
  return (Array.isArray(t.chuanshen) && t.chuanshen.find((x) => x && x.name === name)) || null;
}
/** 吉凶 → 权重（用于聚合） */
function verdictWeight(v) {
  if (v === '大吉' || v === '吉') return 1;
  if (v === '大凶' || v === '凶') return -1;
  return 0;
}

/**
 * 三传六亲吉凶判断。
 * @param {object} sanChuan paipan 返回的 sanChuan（初/中/末 为地支字符串，可带 riGan/qin 元数据）
 * @param {object} tables 可选，显式数据表
 * @returns {{verdict:string,note:string,source:string,detail:Array}}
 */
export function judgeChuan(sanChuan, tables) {
  const t = useTables(tables);
  if (!sanChuan || typeof sanChuan !== 'object') throw new TypeError('judgeChuan: 需传入三传对象');
  const riGan = sanChuan.riGan || sanChuan.dayGan || '';
  const keys = ['初', '中', '末'];
  const detail = keys.map((k) => {
    const raw = sanChuan[k];
    const zhi = raw && typeof raw === 'object' ? (raw.zhi || raw.name || '') : (raw || '');
    let qin = raw && typeof raw === 'object' ? (raw.qin || '') : '';
    if (!qin && sanChuan.qin && sanChuan.qin[k]) qin = sanChuan.qin[k];
    if (!qin && riGan && zhi) qin = liuqinOf(riGan, zhi, t);
    const entry = findChuanshen(t, qin);
    return {
      name: k,
      zhi,
      qin: qin || '未定',
      verdict: entry ? entry.verdict : '平',
      note: entry ? entry.note : '六亲未识别，按中性处理（文化层简化）。',
      source: entry ? entry.source : SRC_DEFAULT,
    };
  });
  const score = verdictWeight(detail[0].verdict) * 2 + verdictWeight(detail[1].verdict) + verdictWeight(detail[2].verdict);
  const verdict = score >= 2 ? '吉' : score <= -2 ? '凶' : score > 0 ? '偏吉' : score < 0 ? '偏凶' : '平';
  const sources = [...new Set(detail.map((x) => x.source))];
  const note = [
    `三传 ${detail.map((x) => `${x.name}「${x.zhi}」${x.qin}(${x.verdict})`).join('、')}。`,
    '初传权重加倍，中末传各一份；按六亲吉凶简表聚合，吉凶随所问之事而移，流派有异。',
    riGan ? `以日干「${riGan}」为「我」定六亲。` : '未提供日干，六亲取传入元数据或按中性处理。',
  ].join('');
  return { verdict, note, source: sources.join('；') || SRC_DEFAULT, detail };
}

/** 边界说明：诚实标注简化口径，不宣称权威 */
export function boundaryNote() {
  return [
    '【边界说明】六壬排盘流派极多：贼克、比用、涉害、遥克、昴星、别责、八专、伏吟、反吟诸课式取用口诀互有出入；贵人顺逆、昼夜、空亡等细节各家不一。',
    '本模块按简化口径：真实日干支 + 五鼠遁时干支，月将加时起四课，四课五行生克取初传、上神顺推中末传，以日干定六亲作文化层展示。',
    '月将优先按节气（太阳过宫，节用前一中气）取；节气缺失时回退月建近似，已在排盘 note 中声明，与严格太阳过宫口径在节/中气之间不完全重合。',
    '所有吉凶、评分与事项喜忌均为民俗文化层参考，不作实战依据；原文待考，不编页码，不宣称权威。',
  ].join('');
}

/** 事项 → 六亲喜忌（文化层粗略取象，流派有异） */
const AFFAIR_QIN = [
  { keys: ['求财', '纳财', '开市', '交易', '买卖', '经商', '生意'], 喜: ['妻财'], 忌: ['兄弟'] },
  { keys: ['求职', '赴任', '考试', '求官', '升职', '面试', '官职'], 喜: ['官鬼'], 忌: ['子孙'] },
  { keys: ['诉讼', '官司', '疾病', '求医', '吃药', '解除'], 喜: ['子孙'], 忌: ['官鬼'] },
  { keys: ['出行', '旅游', '出门', '迁移'], 喜: ['子孙'], 忌: ['官鬼'] },
  { keys: ['嫁娶', '婚姻', '求婚', '订婚'], 喜: ['妻财'], 忌: ['兄弟'] },
  { keys: ['祈福', '祭祀', '消灾'], 喜: ['父母', '子孙'], 忌: ['官鬼'] },
  { keys: ['入学', '读书', '文书', '求学'], 喜: ['父母'], 忌: [] },
];
function affairPreference(affairName) {
  const name = typeof affairName === 'string' ? affairName.trim()
    : (affairName && typeof affairName === 'object' ? String(affairName.name || affairName.id || '') : '');
  if (!name) return null;
  return AFFAIR_QIN.find((r) => r.keys.some((k) => name.includes(k) || k.includes(name))) || null;
}

/** 吉凶 → 分值（用于 0-100 汇总） */
function scoreWeight(v) {
  if (v === '大吉') return 16;
  if (v === '吉') return 12;
  if (v === '偏吉') return 6;
  if (v === '偏凶') return -6;
  if (v === '凶') return -12;
  if (v === '大凶') return -16;
  return 0;
}

/**
 * 综合评估（文化层）：课式 + 三传六亲 + 月将生克日干 + 事项喜忌。
 * @param {object} pan paipan 返回的盘
 * @param {string|object} affairName 事项名
 * @returns {{score:number,verdict:string,points:Array,summary:string,boundary:string}}
 */
export function evaluateLiuren(pan, affairName) {
  if (!pan || typeof pan !== 'object' || !pan.sanChuan) throw new TypeError('evaluateLiuren: 需传入 paipan 返回的盘');
  const t = pan.tables && typeof pan.tables === 'object' && !Array.isArray(pan.tables) ? pan.tables : useTables();
  const points = [];

  // 1) 课式：伏吟主静守、反吟主动荡，传统多视为不宁；余课按平论
  const ks = pan.keShi || {};
  const ksVerdict = ks.name === '伏吟' || ks.name === '反吟' ? '凶' : '平';
  points.push({
    rule: `课式·${ks.name || '未定'}`,
    verdict: ksVerdict,
    note: `${ks.basis || ''} ${ks.note || ''} 伏吟/反吟主静守或动荡，传统多视为不宁；课式判断流派有异。`,
    source: ks.source || SRC_PAN,
    weight: scoreWeight(ksVerdict),
  });

  // 2) 三传六亲吉凶（初传加倍权重）
  const jc = judgeChuan(pan.sanChuan, t);
  points.push({
    rule: '三传·六亲吉凶',
    verdict: jc.verdict,
    note: jc.note,
    source: jc.source,
    weight: scoreWeight(jc.verdict),
  });

  // 3) 月将支五行与日干五行的生克：生我吉、克我凶，余平
  const dayGan = pan.sanChuan.riGan || pan._dayGan || '';
  const yjZhi = pan.yuejiang && pan.yuejiang.zhi;
  const yjWx = wuxingOfZhi(yjZhi, t);
  const dgWx = wuxingOfGan(dayGan, t);
  let yjVerdict = '平';
  let yjNote = '';
  if (yjWx && dgWx) {
    if (SHENG[yjWx] === dgWx) { yjVerdict = '吉'; yjNote = `月将「${yjZhi}」(${yjWx})生日干「${dayGan}」(${dgWx})，为生我，传统视为吉。`; }
    else if (KE[yjWx] === dgWx) { yjVerdict = '凶'; yjNote = `月将「${yjZhi}」(${yjWx})克日干「${dayGan}」(${dgWx})，为克我，传统视为凶。`; }
    else yjNote = `月将「${yjZhi}」(${yjWx})与日干「${dayGan}」(${dgWx})无生克关系，作平论。`;
  } else {
    yjNote = '月将或日干五行未识别，作平论。';
  }
  points.push({
    rule: `月将·${pan.yuejiang && pan.yuejiang.jiang || '—'}与日干`,
    verdict: yjVerdict,
    note: yjNote + (pan.yuejiang && pan.yuejiang.note ? `（${pan.yuejiang.note}）` : ''),
    source: (pan.yuejiang && pan.yuejiang.source) || SRC_PAN,
    weight: scoreWeight(yjVerdict),
  });

  // 4) 事项喜忌：按事项映射六亲，初传命中加权，末/中传从轻
  const pref = affairPreference(affairName);
  const affName = typeof affairName === 'string' ? affairName.trim()
    : (affairName && typeof affairName === 'object' ? String(affairName.name || affairName.id || '') : '');
  const qinMap = pan.sanChuan.qin || {};
  let affVerdict = '平';
  let affNote = affName ? `事项「${affName}」未预设六亲喜忌，作平论。` : '未提供事项，仅按课传本体评估。';
  if (pref && affName) {
    const hitGood = ['初', '中', '末'].filter((k) => pref.喜.includes(qinMap[k]));
    const hitBad = ['初', '中', '末'].filter((k) => pref.忌.includes(qinMap[k]));
    if (hitBad.includes('初')) { affVerdict = '凶'; affNote = `事项「${affName}」忌${pref.忌.join('、')}，初传逢${qinMap.初}，为忌，作凶论。`; }
    else if (hitGood.includes('初')) { affVerdict = '吉'; affNote = `事项「${affName}」喜${pref.喜.join('、')}，初传逢${qinMap.初}，为喜，作吉论。`; }
    else if (hitBad.length) { affVerdict = '偏凶'; affNote = `事项「${affName}」忌${pref.忌.join('、')}，见${hitBad.map((k) => qinMap[k]).join('、')}（非初传），从轻作偏凶。`; }
    else if (hitGood.length) { affVerdict = '偏吉'; affNote = `事项「${affName}」喜${pref.喜.join('、')}，见${hitGood.map((k) => qinMap[k]).join('、')}（非初传），从轻作偏吉。`; }
    else affNote = `事项「${affName}」喜${pref.喜.join('、')}、忌${pref.忌.join('、')}，三传未逢，作平论。`;
  }
  points.push({
    rule: `事项·${affName || '未指定'}六亲喜忌`,
    verdict: affVerdict,
    note: affNote + ' 六亲喜忌随事而移，为文化层粗略取象，流派有异。',
    source: '六壬通说·六亲类象（文化层简化，原文待考，流派有异）',
    weight: scoreWeight(affVerdict),
  });

  // 汇总：中性基准 50 分，叠加各条权重，限幅 0-100
  const raw = 50 + points.reduce((s, p) => s + (p.weight || 0), 0);
  const score = Math.max(0, Math.min(100, Math.round(raw)));
  const verdict = score >= 85 ? '大吉' : score >= 70 ? '吉' : score >= 55 ? '偏吉'
    : score >= 45 ? '平' : score >= 30 ? '偏凶' : '凶';
  const summary = [
    `六壬简化排盘：日干支 ${pan.dayGanZhi || '—'}，时干支 ${pan.hourGanZhi || '—'}，月将 ${(pan.yuejiang && pan.yuejiang.jiang) || '—'}(${(pan.yuejiang && pan.yuejiang.zhi) || '—'})。`,
    `课式「${ks.name || '未定'}」，三传 ${['初', '中', '末'].map((k) => `${k}「${pan.sanChuan[k]}」${qinMap[k] || '—'}`).join('、')}。`,
    `三传总体${jc.verdict}；事项「${affName || '未指定'}」${affVerdict}。综合评分 ${score}/100，判为「${verdict}」。`,
    '以上为文化层参考，不作实战依据。',
  ].join('');
  return { score, verdict, points, summary, boundary: boundaryNote() };
}

/** Liuren 对象（便于整体引用） */
export const Liuren = {
  loadTables,
  yuejiangOfTerm,
  paipan,
  judgeChuan,
  evaluateLiuren,
  boundaryNote,
};

export default Liuren;
