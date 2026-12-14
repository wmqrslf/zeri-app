/**
 * chunniu.js — 春牛经·芒神民俗展示（纯趣味 cultural 展示）
 * 依据：《协纪辨方书》卷十二·公规一「春牛经」（见 docs/协纪原文/卷十二-公规岁时摘录.md）。
 * 按年干支、纳音与立春干支定春牛与芒神的颜色、形制。
 * 属文化层展示，与择日吉凶裁决无关，不构成现实依据。
 */

/** 五行色（春牛经通用配色）：金白、木青、水黑、火红、土黄 */
export const WUXING_COLOR = Object.freeze({ '金': '白', '木': '青', '水': '黑', '火': '红', '土': '黄' });

/** 天干 → 牛头色：甲乙青、丙丁红、戊己黄、庚辛白、壬癸黑 */
const GAN_COLOR = Object.freeze({
  '甲': '青', '乙': '青', '丙': '红', '丁': '红', '戊': '黄',
  '己': '黄', '庚': '白', '辛': '白', '壬': '黑', '癸': '黑'
});

/** 地支 → 牛身色：亥子黑、寅卯青、巳午红、申酉白、辰戌丑未黄 */
const ZHI_COLOR = Object.freeze({
  '亥': '黑', '子': '黑', '寅': '青', '卯': '青', '巳': '红', '午': '红',
  '申': '白', '酉': '白', '辰': '黄', '戌': '黄', '丑': '黄', '未': '黄'
});

/** 年纳音的五行属性（六十甲子纳音；同 naYin 通例） */
const NAYIN_ELEMENT = Object.freeze({
  '海中金': '金', '炉中火': '火', '大林木': '木', '路旁土': '土', '剑锋金': '金', '山头火': '火',
  '涧下水': '水', '城头土': '土', '白蜡金': '金', '杨柳木': '木', '泉中水': '水', '屋上土': '土',
  '霹雳火': '火', '松柏木': '木', '长流水': '水', '沙中金': '金', '山下火': '火', '平地木': '木',
  '壁上土': '土', '金箔金': '金', '覆灯火': '火', '天河水': '水', '大驿土': '土', '钗钏金': '金',
  '桑柘木': '木', '大溪水': '水', '沙中土': '土', '天上火': '火', '石榴木': '木', '大海水': '水'
});

/** 立春地支 → 芒神衣带色：[衣色, 腰带色]（克支者为衣色、支生者为带色） */
const CLOTHES_BELT = Object.freeze({
  '亥': ['黄', '青'], '子': ['黄', '青'],
  '寅': ['白', '红'], '卯': ['白', '红'],
  '巳': ['黑', '黄'], '午': ['黑', '黄'],
  '申': ['红', '黑'], '酉': ['红', '黑'],
  '辰': ['青', '白'], '戌': ['青', '白'], '丑': ['青', '白'], '未': ['青', '白']
});

/** 立春纳音五行 → 芒神发髻色（同上配色） */
const HAIR_BY_NAYIN_ELEMENT = WUXING_COLOR;

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const NAYIN_GROUPS = Object.keys(NAYIN_ELEMENT);

/** 阳干：甲丙戊庚壬；阴干：乙丁己辛癸 */
const YANG_GAN = new Set(['甲', '丙', '戊', '庚', '壬']);

// 六十甲子纳音：索引 = 干支序号（甲子=0，每两项共一纳音）
const NAYIN_SEQUENCE = [
  '海中金', '海中金', '炉中火', '炉中火', '大林木', '大林木', '路旁土', '路旁土', '剑锋金', '剑锋金',
  '山头火', '山头火', '涧下水', '涧下水', '城头土', '城头土', '白蜡金', '白蜡金', '杨柳木', '杨柳木',
  '泉中水', '泉中水', '屋上土', '屋上土', '霹雳火', '霹雳火', '松柏木', '松柏木', '长流水', '长流水',
  '沙中金', '沙中金', '山下火', '山下火', '平地木', '平地木', '壁上土', '壁上土', '金箔金', '金箔金',
  '覆灯火', '覆灯火', '天河水', '天河水', '大驿土', '大驿土', '钗钏金', '钗钏金', '桑柘木', '桑柘木',
  '大溪水', '大溪水', '沙中土', '沙中土', '天上火', '天上火', '石榴木', '石榴木', '大海水', '大海水'
];

/** 干支名 → 纳音名 */
function nayinOfName(name) {
  const gi = GAN.indexOf(name.charAt(0));
  const zi = ZHI.indexOf(name.charAt(1));
  if (gi < 0 || zi < 0) return null;
  for (let i = 0; i < 60; i++) {
    if (i % 10 === gi && i % 12 === zi) return NAYIN_SEQUENCE[i];
  }
  return null;
}

/** 年序号（公历年 → 年干支序号，甲子=0；以年干近似） */
function yearGanzhiOfYear(year) {
  const y = Number(year);
  if (!Number.isFinite(y)) return null;
  const idx = (((y - 4) % 60) + 60) % 60;
  const gi = idx % 10;
  const zi = idx % 12;
  return { gi, zi, gan: GAN[gi], zhi: ZHI[zi], name: GAN[gi] + ZHI[zi], nayin: NAYIN_SEQUENCE[idx] };
}

/** 解析干支/纳音入参：接受 '甲辰'、{gan,zhi}、{name} 等 */
function resolveGanzhi(input, fallback) {
  if (!input) return fallback;
  let gan = null, zhi = null, name = null;
  if (typeof input === 'string') {
    name = input.trim();
    gan = name.charAt(0);
    zhi = name.charAt(1);
  } else if (typeof input === 'object') {
    name = input.name || input.ganzhi || null;
    gan = input.gan || (name && name.charAt(0)) || null;
    zhi = input.zhi || (name && name.charAt(1)) || null;
  }
  if (!GAN.includes(gan) || !ZHI.includes(zhi)) return fallback;
  return { gan, zhi, name: name || gan + zhi };
}

/** 解析纳音入参：可为五行字（金木水火土）或六十甲子纳音名 */
function resolveNayinElement(input) {
  if (!input) return null;
  if (Object.prototype.hasOwnProperty.call(WUXING_COLOR, input)) return input; // 直接给五行
  if (Object.prototype.hasOwnProperty.call(NAYIN_ELEMENT, input)) return NAYIN_ELEMENT[input]; // 纳音名
  return null;
}

/** 立春时辰 → 芒神罨耳（帽）描述 */
function hatOfHour(hour) {
  if (hour == null || hour === '') return '未指定立春时辰，罨耳从略';
  let zhi = null;
  if (typeof hour === 'number') {
    zhi = ZHI[(((hour % 12) + 12) % 12)]; // 0=子时
  } else {
    const s = String(hour).trim();
    const idx = ZHI.indexOf(s.charAt(0)); // 兼容「辰时」
    zhi = idx >= 0 ? ZHI[idx] : null;
  }
  if (!zhi) return `立春时辰「${hour}」未能对应十二时辰，罨耳从略`;
  // 罨耳：传统按立春时辰分「戴/提/卷/不罨」等，此处按时辰阴阳与四季作趣味展示
  const yangHours = new Set(['子', '寅', '辰', '午', '申', '戌']);
  if (zhi === '子' || zhi === '午') return `立春${zhi}时，罨耳提（阴阳交替之时）`;
  if (yangHours.has(zhi)) return `立春${zhi}时，罨耳戴（阳时）`;
  return `立春${zhi}时，罨耳卷（阴时）`;
}

/** 芒神忙闲：按立春距正旦（正月初一）远近 */
function busyOf(distanceDays, date) {
  if (distanceDays == null || !Number.isFinite(distanceDays)) {
    return { busy: '未指定立春距正旦天数，忙闲从略', rule: '五日内并立；前五日外立牛前；后五日外立牛后' };
  }
  const d = Number(distanceDays);
  if (Math.abs(d) <= 5) {
    return { busy: '并立（立春在正旦前后五日内）', rule: '五日内并立' };
  }
  if (d < -5) {
    return { busy: '立牛前（立春在正旦前五日以外）', rule: '前五日外立牛前' };
  }
  return { busy: '立牛后（立春在正旦后五日以外）', rule: '后五日外立牛后' };
}

/** 芒神老少：按年支 */
function ageOfZhi(zhi) {
  if ('寅申巳亥'.includes(zhi)) return '老人';
  if ('子午卯酉'.includes(zhi)) return '少壮';
  if ('辰戌丑未'.includes(zhi)) return '童子';
  return '未定';
}

/**
 * 天干 → 牛头色
 * @param {string} gan 天干（甲…癸）
 */
export function gainColor(gan) {
  return GAN_COLOR[gan] || null;
}

/**
 * 地支 → 牛身色
 * @param {string} zhi 地支（子…亥）
 */
export function zhiColor(zhi) {
  return ZHI_COLOR[zhi] || null;
}

/**
 * 纳音五行 → 色（金白、木青、水黑、火红、土黄）
 * @param {string} nayinElement 五行字或六十甲子纳音名
 */
export function nayinColor(nayinElement) {
  const el = resolveNayinElement(nayinElement);
  return el ? WUXING_COLOR[el] : null;
}

/**
 * 构建某年春牛与芒神形制展示数据。
 * @param {number|string} year 公历年
 * @param {object} lichun 立春日信息 {date, gan, zhi, nayin, hour, distanceDays?}
 *        缺省时用 year 干支近似（并 note 提示）
 * @param {object} options {yinyang: '阳'/'阴'} 可由年干算，缺省自动推断
 */
export function buildChunniu(year, lichun = {}, options = {}) {
  if (lichun == null || typeof lichun !== 'object') lichun = {};
  if (options == null || typeof options !== 'object') options = {};

  const yearGz = yearGanzhiOfYear(year);
  if (!yearGz) throw new TypeError('buildChunniu: year 需为有效公历年');

  const approximate = !lichun.gan || !lichun.zhi;
  // 立春日干支缺省用年干支近似
  const lcGz = resolveGanzhi(
    { gan: lichun.gan, zhi: lichun.zhi, name: lichun.name || lichun.ganzhi },
    { gan: yearGz.gan, zhi: yearGz.zhi, name: yearGz.name }
  );

  // 立春日纳音：可由日干支推算，否则用年纳音近似
  let lcNayin = resolveNayinElement(lichun.nayin);
  let lcNayinElement = lcNayin ? (Object.prototype.hasOwnProperty.call(NAYIN_ELEMENT, lichun.nayin) ? NAYIN_ELEMENT[lichun.nayin] : lichun.nayin) : null;
  if (!lcNayinElement) {
    const inferred = nayinOfName(lcGz.name);
    lcNayinElement = inferred ? NAYIN_ELEMENT[inferred] : NAYIN_ELEMENT[yearGz.nayin];
  }
  const yearNayinElement = NAYIN_ELEMENT[yearGz.nayin] || '金';

  // 阴阳年（缺省由年干推）
  const yinyang = options.yinyang === '阳' || options.yinyang === '阴'
    ? options.yinyang
    : (YANG_GAN.has(yearGz.gan) ? '阳' : '阴');

  const head = gainColor(yearGz.gan);       // 牛头色视年干
  const body = zhiColor(yearGz.zhi);        // 牛身色视年支
  const belly = WUXING_COLOR[yearNayinElement]; // 牛腹色视年纳音
  const hornEarTail = gainColor(lcGz.gan);  // 牛角耳尾色视立春日干
  const shin = zhiColor(lcGz.zhi);          // 牛胫色视立春日支
  const hoof = WUXING_COLOR[lcNayinElement]; // 牛蹄色视立春日纳音
  const jiao = yinyang === '阳' ? '左' : '右'; // 阳年左缴、阴年右缴
  const kou = yinyang === '阳' ? '开' : '合';  // 阳年口开、阴年口合

  // 芒神衣带色：按立春日支
  const clothesPair = CLOTHES_BELT[lcGz.zhi] || ['未定', '未定'];
  const mang = {
    height: '三尺六寸五分（象三百六十五日）',
    age: ageOfZhi(yearGz.zhi),
    clothes: clothesPair[0],
    belt: clothesPair[1],
    hair: HAIR_BY_NAYIN_ELEMENT[lcNayinElement] || '未定', // 发髻视立春日纳音
    hat: hatOfHour(lichun.hour),                            // 罨耳视立春时
    busy: busyOf(lichun.distanceDays != null ? lichun.distanceDays : lichun.daysFromZhengdan, lichun.date).busy,
    position: yinyang === '阳' ? '立牛左' : '立牛右'
  };

  const notes = [];
  if (approximate) notes.push('立春日干支未指定，以年干支近似');
  const source = '《协纪辨方书》卷十二·公规一「春牛经」（民俗文化层）';

  const summary = `岁在${yearGz.name}，春牛身高四尺象四时、头至尾桩长八尺象八节：牛头${head}、牛身${body}、牛腹${belly}，角耳尾${hornEarTail}、胫${shin}、蹄${hoof}；尾长一尺二寸象十二月，${jiao}缴、口${kou}。芒神高三尺六寸五分象三百六十五日，为${mang.age}、衣${mang.clothes}带${mang.belt}、发髻${mang.hair}、${mang.hat}、${mang.busy}、${mang.position}。造牛用冬至后辰日，于岁德方取水土，桑柘木为胎骨。此为传统岁时民俗的仪式性展示，属文化层，与择日吉凶裁决无关。`;

  return {
    year: Number(year),
    yearGanzhi: yearGz.name,
    head,
    body,
    belly,
    hornEarTail,
    shin,
    hoof,
    tailLength: '一尺二寸',
    jiao,
    kou,
    mang,
    summary,
    note: notes.length ? notes.join('；') : '',
    source,
    material: '冬至后辰日，于岁德方取水土，桑柘木为胎骨'
  };
}

/** 文化边界声明 */
export function boundaryNote() {
  return '春牛经为传统岁时民俗的仪式性展示，属文化层，与择日吉凶裁决无关，不构成现实依据';
}

export const Chunniu = { WUXING_COLOR, gainColor, zhiColor, nayinColor, buildChunniu, boundaryNote };
export default Chunniu;
