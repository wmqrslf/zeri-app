/**
 * plain-terms.js — 方位/时辰白话转译
 * 把判词中的「乾方、德神方、巳午未方、辰时」等术语，译成
 * 「西北方、正北方、南方（巳午未三方位）、上午7–9点」等现代白话。
 * 纯函数，无 DOM。
 */

/** 八卦/八方 → 现代方位 */
const BAGUA = {
  '乾': { modern: '西北方', detail: '西北（乾卦，约292.5°–337.5°）' },
  '坎': { modern: '正北方', detail: '正北（坎卦，约337.5°–22.5°）' },
  '艮': { modern: '东北方', detail: '东北（艮卦，约22.5°–67.5°）' },
  '震': { modern: '正东方', detail: '正东（震卦，约67.5°–112.5°）' },
  '巽': { modern: '东南方', detail: '东南（巽卦，约112.5°–157.5°）' },
  '离': { modern: '正南方', detail: '正南（离卦，约157.5°–202.5°）' },
  '坤': { modern: '西南方', detail: '西南（坤卦，约202.5°–247.5°）' },
  '兑': { modern: '正西方', detail: '正西（兑卦，约247.5°–292.5°）' }
};

/** 二十四山 → 现代方位（每山15°） */
const ERSHISI = {
  '子': '正北', '癸': '北偏东北', '丑': '东北偏北', '艮': '东北', '寅': '东北偏东', '甲': '东偏东北',
  '卯': '正东', '乙': '东偏东南', '辰': '东南偏东', '巽': '东南', '巳': '东南偏南', '丙': '南偏东南',
  '午': '正南', '丁': '南偏西南', '未': '西南偏南', '坤': '西南', '申': '西南偏西', '庚': '西偏西南',
  '酉': '正西', '辛': '西偏西北', '戌': '西北偏西', '乾': '西北', '亥': '西北偏北', '壬': '北偏西北'
};

/** 十二地支 → 现代时间（时辰，北京时间） */
const SHICHEN_TIME = {
  '子': { range: '23:00–01:00', detail: '晚上11点到凌晨1点', crossDay: true },
  '丑': { range: '01:00–03:00', detail: '凌晨1点到3点' },
  '寅': { range: '03:00–05:00', detail: '凌晨3点到5点' },
  '卯': { range: '05:00–07:00', detail: '早上5点到7点' },
  '辰': { range: '07:00–09:00', detail: '上午7点到9点' },
  '巳': { range: '09:00–11:00', detail: '上午9点到11点' },
  '午': { range: '11:00–13:00', detail: '中午11点到下午1点' },
  '未': { range: '13:00–15:00', detail: '下午1点到3点' },
  '申': { range: '15:00–17:00', detail: '下午3点到5点' },
  '酉': { range: '17:00–19:00', detail: '下午5点到7点' },
  '戌': { range: '19:00–21:00', detail: '晚上7点到9点' },
  '亥': { range: '21:00–23:00', detail: '晚上9点到11点' }
};

/** 三合局 → 三煞方（现代方位短语） */
const SHASAN = {
  '申子辰': '南方（巳、午、未三个方位）', '寅午戌': '北方（亥、子、丑三个方位）',
  '巳酉丑': '东方（寅、卯、辰三个方位）', '亥卯未': '西方（申、酉、戌三个方位）'
};
/** 三支方位组 → 现代方位（反查：巳午未→南、亥子丑→北、寅卯辰→东、申酉戌→西） */
const GROUP_FANG = {
  '巳午未': '南方', '亥子丑': '北方', '寅卯辰': '东方', '申酉戌': '西方',
  '巳午未方': '南方', '亥子丑方': '北方', '寅卯辰方': '东方', '申酉戌方': '西方'
};

/** 方位术语 → 白话 */
export function direction(term) {
  const t = String(term || '').trim();
  // 三支方位组（巳午未→南、亥子丑→北…）优先
  if (GROUP_FANG[t]) return { modern: GROUP_FANG[t], detail: `${t}为${GROUP_FANG[t]}（三个连续地支方位）`, note: '三煞/方位组，按地支三合定。' };
  // 三合局（申子辰→三煞在南…）
  const groupMatch = t.match(/([寅申巳亥子午卯酉辰戌丑未]{3})方?/);
  if (groupMatch && SHASAN[groupMatch[1]]) {
    return { modern: SHASAN[groupMatch[1]].split('（')[0], detail: SHASAN[groupMatch[1]], note: '三煞/三合局方位，按地支三合定。' };
  }
  // 太岁/岁破/五黄/德神等"某某方" → 保留来源 + 说明需按当日/流年定
  const named = t.match(/^(太岁|岁破|三煞|五黄|月破|德神|天德|月德|贵人|喜神|财神|生门|休门|开门)方?$/);
  if (named) {
    const map = {
      '太岁': '当年太岁所在的方位', '岁破': '与太岁相对的方位', '三煞': '当年的三煞方（三个连续方位）',
      '五黄': '流年五黄飞临的方位', '月破': '与月建相冲的方位', '德神': '当日德神（天德/月德）所在的方位',
      '天德': '当日天德所在的方位', '月德': '当月月德所在的方位', '贵人': '当日贵人所在的方位',
      '喜神': '当日喜神所在的方位', '财神': '当日财神所在的方位', '生门': '奇门盘中生门所在的方位',
      '休门': '奇门盘中休门所在的方位', '开门': '奇门盘中开门所在的方位'
    };
    return { modern: map[named[1]] || `${named[1]}所在方位`, detail: `${named[1]}方：${map[named[1]] || '按当日/流年推算'}`, note: '此为择日术语，具体方位请查当日盘或流年表。' };
  }
  // 八卦
  if (BAGUA[t]) return { modern: BAGUA[t].modern, detail: BAGUA[t].detail, note: '八卦方位（约度数范围）。' };
  // 二十四山（单字）
  const shan = t.replace(/山$/, '').replace(/方$/, '');
  if (ERSHISI[shan]) return { modern: ERSHISI[shan] + '方', detail: `${shan}山：${ERSHISI[shan]}（约${(Object.keys(ERSHISI).indexOf(shan) * 15 - 7.5 + 360) % 360}°附近）`, note: '二十四山方位，每山约15°。' };
  // 已经是现代方位
  if (/^(正北|正南|正东|正西|东北|东南|西南|西北|北|南|东|西)/.test(t)) return { modern: t, detail: t, note: '' };
  return { modern: t || '未指明', detail: t || '', note: '未识别的方位术语，保留原文。' };
}

/** 时辰术语 → 白话 */
export function hour(term) {
  const t = String(term || '').trim();
  let zhi = t.replace(/时$/, '');
  // "子时（23-01）"取首字
  if (zhi.length > 1) zhi = zhi.charAt(0);
  if (SHICHEN_TIME[zhi]) {
    const info = SHICHEN_TIME[zhi];
    return {
      modern: `${info.range}（${zhi}时）`,
      detail: info.detail + (info.crossDay ? '，跨午夜换日' : ''),
      note: info.crossDay ? '子时跨两日：23:00前属当日、后属次日（子初换日口径）。' : '按北京时间（东八区）。'
    };
  }
  return { modern: t || '未指明', detail: t || '', note: '未识别的时辰术语，保留原文。' };
}

/** 把一段文本中的方位/时辰术语替换为白话（保留原文括注） */
export function translateText(text) {
  let out = String(text == null ? '' : text);
  // 时辰：子时/丑时…（含"子时 23-01"形式）→ 上午/下午时间 + 原时辰括注
  out = out.replace(/(子|丑|寅|卯|辰|巳|午|未|申|酉|戌|亥)时/g, (m, z) => {
    const info = SHICHEN_TIME[z];
    return info ? `${info.detail.replace(/点到/g, '点到').replace(/到/g, '–')}（${z}时）` : m;
  });
  // 三煞/三合方：巳午未方等
  out = out.replace(/([寅申巳亥子午卯酉辰戌丑未]{3})方/g, (m, g) => {
    if (GROUP_FANG[g]) return `${GROUP_FANG[g]}（${g}方）`;
    if (SHASAN[g]) return `${SHASAN[g].split('（')[0]}（${g}方）`;
    return m;
  });
  // 八卦方：乾方、坤方等
  out = out.replace(/([乾坤艮震巽离坎兑])方/g, (m, g) => BAGUA[g] ? `${BAGUA[g].modern}（${g}方）` : m);
  // 常对方位术语：太岁方/德神方等 → 白话 + 原词
  out = out.replace(/(太岁|岁破|三煞|五黄|月破|德神|天德|月德|贵人)方/g, (m, g) => {
    const d = direction(g + '方');
    return `${d.modern}（${g}方）`;
  });
  return out;
}

/** 全量对照表（供术语词典） */
export function directionTable() {
  const bagua = Object.entries(BAGUA).map(([k, v]) => ({ term: k + '方', modern: v.modern, detail: v.detail }));
  const shan = Object.entries(ERSHISI).map(([k, v]) => ({ term: k + '山', modern: v + '方', detail: `约${((Object.keys(ERSHISI).indexOf(k) * 15 - 7.5 + 360) % 360).toFixed(1)}°` }));
  return { bagua, shan, shasan: Object.entries(SHASAN).map(([k, v]) => ({ term: k, modern: v })) };
}
export function hourTable() {
  return Object.entries(SHICHEN_TIME).map(([k, v]) => ({ term: k + '时', modern: v.range, detail: v.detail, crossDay: !!v.crossDay }));
}

export function boundaryNote() {
  return '方位按罗盘二十四山（每山约15°）、时辰按北京时间；转译为现代白话便于理解，实际朝向与时间请结合现场与真太阳时校正。';
}

export const PlainTerms = { BAGUA, ERSHISI, SHICHEN_TIME, direction, hour, translateText, directionTable, hourTable, boundaryNote };
export default PlainTerms;
