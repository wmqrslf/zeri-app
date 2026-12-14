/**
 * zaofu-gods.js — 年度修造吉神方引擎（《协纪辨方书》卷十四~十九「年表」，民俗文化层）
 *
 * 【典籍依据】《协纪辨方书》卷十四~十九「年表」每年列四组修造吉神方：
 *   盖山黄道（贪狼/巨门/武曲/文曲）、通天窍（三合前方/三合后方）、
 *   走马六壬（神后/功曹/天罡/胜光/传送/河魁）、四利三元（太阳/太阴/龙德/福德）。
 *   与现有 xiuzao.js 的凶煞体系（巡山/阴府/官符/月建/独火）互补：本模块只列吉神方。
 *
 * 【数据口径】
 *   - 原文由 data/zaofu-gods-raw.json 提供（53 个干支年，流芳阁点校本年表原文字符串）。
 *     loadData(data) 可注入；各函数亦可显式传 data（便于测试与换表）。
 *   - 异体字归一：夘=卯、干=乾、徳/德=德、隂=阴；OCR 噪声（如「胜光干【亥】」）尽力复原。
 *   - 53 年之外（60 甲子中缺 7 年）按规律推算，并在每条 note 明确标注
 *     「按规律推算，原文未录，待点校本核对」；推算口径为简化取三合局，非精确古籍还原。
 *   - 白话方位借 plain-terms.js 的 direction()（支持单字地支/卦名），多字组拆开逐字转译。
 *   - 全部为民俗文化层，不作施工依据；详见 boundaryNote()。
 *
 * 纯函数、无 DOM。本模块只新增，不改动任何现有文件。
 */

import { direction } from './plain-terms.js';

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';

const GROUP_NAMES = ['盖山黄道', '通天窍', '走马六壬', '四利三元'];
const GROUP_KEYS = ['gaiShanHuangdao', 'tongTianQiao', 'zouMaLiuRen', 'siLiSanyuan'];

const SOURCE_BIAO = '《协纪辨方书》卷十四~十九·年表（流芳阁点校本原文，53年）';
const SOURCE_RULE = '《协纪辨方书》卷十四~十九·年表（按规律推算，原文未录，待点校本核对）';
const RULE_NOTE = '按规律推算，原文未录，待点校本核对';

let DATA = null;

/** 注入原始数据（data/zaofu-gods-raw.json 解析后的对象） */
export function loadData(data) {
  if (!data || typeof data !== 'object') throw new TypeError('loadData: 需传入 zaofu-gods-raw.json 解析后的对象');
  DATA = data;
  return DATA;
}

function useData(data) {
  const t = data || DATA;
  if (!t || typeof t !== 'object') throw new Error('尚未加载修造吉神数据，请先调用 loadData(data) 或显式传入 data');
  return t;
}

/** 年干支：与现有引擎同口径（公历年，(year-4)%10/%12，1984=甲子，含壬癸） */
export function yearGanZhi(year) {
  const n = Math.floor(Number(year));
  if (!Number.isInteger(n)) return null;
  const gi = ((n - 4) % 10 + 10) % 10;
  const zi = ((n - 4) % 12 + 12) % 12;
  return GAN[gi] + ZHI[zi];
}

/* ------------------------------------------------------------------ *
 * 文本归一与解析
 * ------------------------------------------------------------------ */

/** 异体字归一（夘=卯、干=乾、德/徳、隂/大隂=阴） */
function normalizeText(s) {
  return String(s == null ? '' : s)
    .replace(/夘/g, '卯')
    .replace(/干/g, '乾')
    .replace(/[徳德]/g, '德')
    .replace(/隂/g, '阴')
    .replace(/大阴/g, '太阴');
}

/** 神名归一：去尾部误入的天干/方位杂字、修正常见 OCR 错字 */
function normalizedGodName(raw) {
  let g = normalizeText(raw).replace(/\s/g, '');
  // OCR 噪声：「胜光乾【亥】」「胜光癸【丑】」等，末尾方位字被并进神名 → 去掉
  g = g.replace(/(胜光|神后|功曹|天罡|传送|河魁)[乾癸甲乙丙丁戊己庚辛壬子丑寅卯辰巳午未申酉戌亥]+$/, '$1');
  if (g === '贪狠') g = '贪狼';
  if (g === '大阴') g = '太阴';
  return g;
}

/** 方位词归一：OCR 错字「癸坎申辰」→「坎癸申辰」，去空白 */
function normalizeFangToken(raw) {
  let s = normalizeText(raw).replace(/\s/g, '');
  if (s === '癸坎申辰') s = '坎癸申辰';
  return s;
}

/** 从原文串用 /名【方位】/g 提取 {god, fang} 列表 */
function parseItems(rawText) {
  const text = normalizeText(rawText);
  const items = [];
  const re = /([\u4e00-\u9fff]{2,4})【([^】]*)】/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const god = normalizedGodName(m[1]);
    const fang = normalizeFangToken(m[2]);
    if (!god || !fang) continue;
    items.push({ god, fang });
  }
  return items;
}

/** 白话方位：单字直接借 direction()；多字组（如「震庚亥未」）逐字转译去重 */
function modernOf(fang) {
  const f = normalizeFangToken(fang);
  if (!f) return '未指明';
  const parts = Array.from(new Set(Array.from(f)));
  if (parts.length === 1) {
    const d = direction(parts[0]);
    return d && d.modern ? d.modern : f;
  }
  const moderns = parts.map((p) => {
    const d = direction(p);
    return d && d.modern && d.modern !== p ? d.modern : p;
  });
  return Array.from(new Set(moderns)).join('、');
}

/** 把「艮寅 甲卯 乙辰」这类三合组拆为单个二字山，供 evaluateFang 命中比对 */
function fangTokens(fang) {
  const f = normalizeFangToken(fang);
  if (!f) return [];
  // 已按空格分好（原文如「艮寅 甲卯 乙辰」）
  if (/\s/.test(fang)) {
    return String(fang).trim().split(/\s+/).map(normalizeFangToken).filter(Boolean);
  }
  // 连续 6 字「坤申庚酉辛戌」按二字山切分
  if (f.length === 6) return [f.slice(0, 2), f.slice(2, 4), f.slice(4, 6)];
  // 连续 4 字「震庚亥未」单字山，逐字返回
  if (f.length === 4 && !ZHI.includes(f)) return Array.from(f);
  return [f];
}

/* ------------------------------------------------------------------ *
 * 规律推算（53 年之外）
 * ------------------------------------------------------------------ */

/** 年支序数（0=子） */
function ziIndex(ganzhi) {
  return ZHI.indexOf(String(ganzhi || '').charAt(1));
}

/** 四利三元：甲子年太阳丑、太阴卯、龙德未、福德酉；每年各 +1 支顺行 */
function ruleSiLi(ganzhi) {
  const base = ziIndex('甲子'); // 0
  const zi = ziIndex(ganzhi);
  const step = ((zi - base) % 12 + 12) % 12;
  const at = (offset) => ZHI[(offset + step) % 12];
  return [
    { god: '太阳', fang: at(1) },   // 丑 = 子+1
    { god: '太阴', fang: at(3) },   // 卯 = 子+3
    { god: '龙德', fang: at(7) },   // 未 = 子+7
    { god: '福德', fang: at(9) }    // 酉 = 子+9
  ];
}

/** 走马六壬 12 山位（子起）：壬子/癸丑/艮寅/甲卯/乙辰/巽巳/丙午/丁未/坤申/庚酉/辛戌/乾亥 */
const ZOUMA_FANG = ['壬子', '癸丑', '艮寅', '甲卯', '乙辰', '巽巳', '丙午', '丁未', '坤申', '庚酉', '辛戌', '乾亥'];

/** 走马六壬：甲子年神后壬子、功曹艮寅、天罡乙辰、胜光丙午、传送坤申、河魁辛戌；六神每隔一位（+2）占一山，年支每进一支全组逆退一山 */
function ruleZouMa(ganzhi) {
  const zi = ziIndex(ganzhi);
  const gods = ['神后', '功曹', '天罡', '胜光', '传送', '河魁'];
  return gods.map((god, k) => ({
    god,
    fang: ZOUMA_FANG[((2 * k - zi) % 12 + 12) % 12]
  }));
}

/** 盖山黄道按年支取贪狼/巨门/武曲/文曲（据年表原文归纳：同支各年一致，简化推算） */
const GAISHAN_BY_ZHI = {
  '子': ['震庚亥未', '兑丁巳丑', '巽辛', '坤乙'],
  '丑': ['艮丙', '巽辛', '兑丁巳丑', '离壬寅戌'],
  '寅': ['艮丙', '巽辛', '兑丁巳丑', '离壬寅戌'],
  '卯': ['乾甲', '离壬寅戌', '坤乙', '巽辛'],
  '辰': ['兑丁巳丑', '震庚亥未', '艮丙', '坎癸申辰'],
  '巳': ['兑丁巳丑', '震庚亥未', '艮丙', '坎癸申辰'],
  '午': ['巽辛', '艮丙', '震庚亥未', '乾甲'],
  '未': ['坤乙', '坎癸申辰', '乾甲', '震庚亥未'],
  '申': ['坤乙', '坎癸申辰', '乾甲', '震庚亥未'],
  '酉': ['离壬寅戌', '乾甲', '坎癸申辰', '艮丙'],
  '戌': ['坎癸申辰', '坤乙', '离壬寅戌', '兑丁巳丑'],
  '亥': ['坎癸申辰', '坤乙', '离壬寅戌', '兑丁巳丑']
};

/** 盖山黄道：按年支取四吉神山（简化推算，待点校本核对） */
function ruleGaiShan(ganzhi) {
  const z = ziIndex(ganzhi);
  const zhi = ZHI[z] || '子';
  const fangs = GAISHAN_BY_ZHI[zhi] || GAISHAN_BY_ZHI['子'];
  return ['贪狼', '巨门', '武曲', '文曲'].map((god, i) => ({ god, fang: fangs[i] }));
}

/** 通天窍：三合前方/后方，按年支三合局取（据年表原文归纳，简化推算） */
const TONGTIAN_BY_ZHI = {
  '申': ['艮寅甲卯乙辰', '坤申庚酉辛戌'], '子': ['艮寅甲卯乙辰', '坤申庚酉辛戌'], '辰': ['艮寅甲卯乙辰', '坤申庚酉辛戌'],
  '寅': ['坤申庚酉辛戌', '艮寅甲卯乙辰'], '午': ['坤申庚酉辛戌', '艮寅甲卯乙辰'], '戌': ['坤申庚酉辛戌', '艮寅甲卯乙辰'],
  '巳': ['乾亥壬子癸丑', '巽巳丙午丁未'], '酉': ['乾亥壬子癸丑', '巽巳丙午丁未'], '丑': ['乾亥壬子癸丑', '巽巳丙午丁未'],
  '亥': ['巽巳丙午丁未', '乾亥壬子癸丑'], '卯': ['巽巳丙午丁未', '乾亥壬子癸丑'], '未': ['巽巳丙午丁未', '乾亥壬子癸丑']
};

/** 通天窍：按年支取三合前/后方（简化推算，待点校本核对） */
function ruleTongTian(ganzhi) {
  const zhi = ZHI[ziIndex(ganzhi)] || '子';
  const pair = TONGTIAN_BY_ZHI[zhi] || TONGTIAN_BY_ZHI['子'];
  return [
    { god: '三合前方', fang: pair[0] },
    { god: '三合后方', fang: pair[1] }
  ];
}

/* ------------------------------------------------------------------ *
 * 主查询：godsOf
 * ------------------------------------------------------------------ */

/**
 * 某年四组修造吉神方。
 * @returns {{year,ganzhi,groups:[{name,items:[{god,fang,modern,note}],source,fromBiao}],note}}
 */
export function godsOf(year, data) {
  const t = useData(data);
  const gz = yearGanZhi(year);
  if (!gz) {
    return { year, ganzhi: null, groups: [], note: '年份无效，无法推算年度修造吉神方。' + boundaryNote() };
  }
  const row = t[gz];
  const fromBiao = !!(row && typeof row === 'object');
  const ruleFns = [ruleGaiShan, ruleTongTian, ruleZouMa, ruleSiLi];

  const groups = GROUP_NAMES.map((name, i) => {
    let items;
    if (fromBiao) {
      items = parseItems(row[GROUP_KEYS[i]]);
      // 原文解析失败时，该组回退到规律推算并标注
      if (!items.length) items = ruleFns[i](gz).map((it) => ({ ...it, computed: true }));
    } else {
      items = ruleFns[i](gz).map((it) => ({ ...it, computed: true }));
    }
    return {
      name,
      items: items.map((it) => ({
        god: it.god,
        fang: it.fang,
        modern: modernOf(it.fang),
        note: it.computed ? RULE_NOTE : '据点校本年表原文。'
      })),
      source: fromBiao && !items.some((it) => it.computed) ? SOURCE_BIAO : SOURCE_RULE,
      fromBiao: fromBiao && !items.some((it) => it.computed)
    };
  });

  return {
    year,
    ganzhi: gz,
    groups,
    note: (fromBiao
      ? `${gz}年据流芳阁点校本《协纪辨方书》年表原文录入，异体字已归一（夘=卯、干=乾、徳=德、隂=阴）。`
      : `${gz}年不在 53 年原文表内，四组吉神方均` + RULE_NOTE + '。') + ' ' + boundaryNote()
  };
}

/* ------------------------------------------------------------------ *
 * 汇总与判定
 * ------------------------------------------------------------------ */

/** 该年所有吉神方（按 fang 去重，记录临方诸神） */
export function auspiciousFangs(year, data) {
  const g = godsOf(year, data);
  const map = new Map();
  for (const group of g.groups) {
    for (const it of group.items) {
      for (const f of fangTokens(it.fang)) {
        const key = f;
        if (!map.has(key)) {
          map.set(key, {
            fang: key,
            modern: modernOf(key),
            god: it.god,
            gods: [it.god],
            group: group.name,
            verdict: '吉',
            source: group.source
          });
        }
        const entry = map.get(key);
        if (!entry.gods.includes(it.god)) entry.gods.push(it.god);
      }
    }
  }
  return Array.from(map.values());
}

/** 判定某山/方是否得该年修造吉神 */
export function evaluateFang(year, shanFang, data) {
  const g = godsOf(year, data);
  const list = auspiciousFangs(year, data);
  const target = normalizeFangToken(shanFang || '');
  const direct = target ? list.find((x) => x.fang === target) : null;
  // 卦位↔四正地支宽口径（与 xiuzao.js 一致，仅文化层参考）
  const GUA_TO_ZHI = { '坎': ['子'], '离': ['午'], '震': ['卯'], '兑': ['酉'] };
  const loose = target && !direct ? list.find((x) => {
    const a = GUA_TO_ZHI[target] || [];
    const b = GUA_TO_ZHI[x.fang] || [];
    return a.includes(x.fang) || b.includes(target) ||
      fangTokens(x.fang).some((tok) => a.includes(tok) || (GUA_TO_ZHI[tok] || []).includes(target));
  }) : null;
  const hit = direct || loose;
  const gods = hit ? hit.gods.map((god) => `${god}临此方`) : [];
  return {
    verdict: hit ? '吉' : '平',
    gods,
    note: hit
      ? `${g.ganzhi}年「${target}」方得${hit.gods.join('、')}临方，列为修造吉神方（${hit.group}）。民俗文化层，不作施工依据。`
      : `${g.ganzhi}年「${target || '未指明'}」方未列四组修造吉神方，判为「平」（吉神不临，非凶煞断语）。`,
    source: hit ? hit.source : SOURCE_BIAO
  };
}

/** 边界声明：53年据原文、7年按规律推算、民俗文化层、不作施工依据 */
export function boundaryNote() {
  return '《协纪辨方书》卷十四~十九「年表」四组修造吉神方（盖山黄道/通天窍/走马六壬/四利三元）为民俗文化层体系：53年据流芳阁点校本原文录入，60甲子中其余7年按规律推算（各书起例有异、简化取三合局，均逐条标注待点校本核对）。本模块与 xiuzao.js 凶煞体系互补，仅作方位文化参考，不作施工依据，实际营建请咨询专业人士。';
}

/** 具名导出对象 */
export const ZaofuGods = {
  loadData,
  yearGanZhi,
  godsOf,
  auspiciousFangs,
  evaluateFang,
  boundaryNote
};

export default ZaofuGods;
