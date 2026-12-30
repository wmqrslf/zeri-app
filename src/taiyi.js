/**
 * taiyi.js — 太乙择时择方（文化层纯函数模块，ESM）
 *
 * 数据由 data/taiyi-tables.json 提供，前端 fetch 后通过 loadTables(tables) 注入；
 * 所有函数均可显式传入 tables（便于测试与多表替换）。
 *
 * 【所用口径】（太乙积算流派极多，本模块并列通例排盘与四库本典籍起局 pan.classic）
 * 1) 积算元/局：以公历 1984（甲子）为积算基年。令 n = (year - 1984) mod 60（负年份归正）。
 *    五元：元序 = floor(n / 12)（0-4 → 上元/中元/下元/四元/五元，每段 12 年）。
 *    九局：局 = (n mod 9) + 1（1-9）。传统太乙积算起点、元/会/纪划分各家有异，
 *    此处仅为轮转演示标签，原文待考，不编页码。
 * 2) 太乙/天目/地目行宫：太乙随年顺行九宫，gong = ((year-1984) mod 9) + 1；
    天目 = 太乙顺三宫（+3，取模九宫），地目 = 太乙顺六宫（+6）。
 *    九宫均按洛书序 1→2→…→9→1 顺行；中五亦参与轮转，仅作占位。
 * 3) 干支数：本模块不依赖 calendar.js，按 (year-4) 与 (year-4)/12 取年干支序、
 *    按真实历法（calendar.js JDN 锚点）取日干支，
    时干由五鼠遁简化推得。日/时干支仅用于主客算取数。
  * 4) 主算/客算：主算 = (年干序+1)+(月)+(日干序+1)+(时支序+1)；
  *    客算 = (年支序+1)+(日)+(日支序+1)+(时干序+1)。以算数 mod 3 归
  *    天元(余0,吉)/人元(余1,平)/地元(余2,凶)，仅作文化层吉凶演示。
  * 5) 九宫状态：逐一标出太乙/天目/地目/计神所在宫（可多标），供择时择方参考。
  *
  * 【边界】术数文化层，流派有异，不宣称权威、不作实战依据；可对照「典籍溯源」核对出处。
 */

const GONG_ORDER = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const GAN_INDEX = { 甲: 0, 乙: 1, 丙: 2, 丁: 3, 戊: 4, 己: 5, 庚: 6, 辛: 7, 壬: 8, 癸: 9 };
const ZHI_INDEX = { 子: 0, 丑: 1, 寅: 2, 卯: 3, 辰: 4, 巳: 5, 午: 6, 未: 7, 申: 8, 酉: 9, 戌: 10, 亥: 11 };
const BASE_YEAR = 1984; // 甲子年，积算基年（简化）
import { dayGanzhiIndex as realDayGanzhi } from './calendar.js';
import { juOfYear as taijiJuOfYear, gongYinYang as taijiGongYY, boundaryNote as taijiBoundary } from './taiyi-classic.js';
import { yinYangHe as taijiHeOf } from './taiyi-he.js';
import { panOf as taijiGejuOf } from './taiyi-geju.js';
import { guDan as taijiGuDanOf, duoShao as taijiDuoShaoOf, changDuan as taijiChangDuanOf, sanCai as taijiSanCaiOf, eHui as taijiEHuiOf, neiGong as taijiNeiGongOf, suoZhu as taijiSuoZhuOf, wuYin as taijiWuYinOf } from './taiyi-suan.js';
import { neiWaiGong as taijiNeiWaiOf, xiangGuan as taijiXiangGuanOf } from './taiyi-zhuke.js';
import { juOf as mishuJuOf, gejuOf as mishuGejuOf } from './taiyi-mishu.js';

let DEFAULT_TABLES = null;

/** 注入/替换数据表（前端 fetch 后传入；返回所注入的表，便于链式调用） */
export function loadTables(tables) {
  if (!tables || typeof tables !== 'object' || Array.isArray(tables)) {
    throw new TypeError('loadTables: 需传入太乙数据表对象');
  }
  DEFAULT_TABLES = tables;
  return DEFAULT_TABLES;
}

function useTables(tables) {
  const t = tables || DEFAULT_TABLES;
  if (!t || typeof t !== 'object') {
    throw new Error('尚未注入数据表，请先调用 loadTables(tables) 或向函数显式传入 tables');
  }
  return t;
}

/** 九宫顺行：gong + n（1-9 循环） */
function shiftGong(gong, n) {
  return (((gong - 1 + n) % 9) + 9) % 9 + 1;
}

/** 公历年干支索引（简化：1984 甲子起，60 年循环） */
function yearGanzhi(year) {
  const gi = (((year - BASE_YEAR) % 10) + 10) % 10;
  const zi = (((year - BASE_YEAR) % 12) + 12) % 12;
  return { gi, zi };
}

/** 时支按小时定（23-1 子…），时干按真实日干五鼠遁推 */
function hourZhiIndex(hour) {
  const h = ((Number(hour) % 24) + 24) % 24;
  return Math.floor(((h + 1) % 24) / 2); // 23→0 子, 0→0 子, 2→1 丑…
}
function hourGanIndex(dayGanIdx, hourZhi) {
  const ziShiGan = (dayGanIdx % 5) * 2; // 甲己甲子、乙庚丙子、丙辛戊子、丁壬庚子、戊癸壬子
  return (ziShiGan + hourZhi) % 10;
}

/** 算数 → 吉凶（mod 3 归三元，简化）：0 天元吉 / 1 人元平 / 2 地元凶 */
function suanVerdict(n) {
  const m = ((n % 3) + 3) % 3;
  return m === 0 ? '吉' : m === 1 ? '平' : '凶';
}

/**
 * 核心排盘（简化口径，文化层展示）。
 * @param {{year:number,month:number,day:number,hour:number}} opts 公历 datetime
 * @param {object} tables 可选，显式数据表
 */
export function paipan(opts, tables) {
  const t = useTables(tables);
  if (!opts || typeof opts !== 'object') throw new TypeError('paipan: 需传入 {year,month,day,hour}');
  const { year, month, day, hour } = opts;
  if (![year, month, day, hour].every((v) => Number.isFinite(Number(v)))) {
    throw new TypeError('paipan: year/month/day/hour 须为数值');
  }
  const y = Number(year), mo = Number(month), d = Number(day), h = Number(hour);

  // 五元积算：以 1984 甲子为基，(year-1984) 取 60 年周期均分五元（每元 12 年）
  const yuanList = Array.isArray(t.wuyuan) ? t.wuyuan : [];
  const yuanIdx = Math.floor(((((y - BASE_YEAR) % 60) + 60) % 60) / 12); // 0..4（整 12 年段，60 年均分五元）
  const yuanFallback = ['第1元', '第2元', '第3元', '四元', '五元'][yuanIdx] || `第${yuanIdx + 1}元`;
  const yuanEntry = yuanList[yuanIdx] || { name: yuanFallback, note: '无对应表项', source: '简化口径' };
  const yuan = yuanEntry.name || yuanFallback;

  // 局数：9 年一局，(year-1984) mod 9 + 1
  const ju = ((((y - BASE_YEAR) % 9) + 9) % 9) + 1;

  // 太乙逐年顺行九宫：以基年宫一为起点，年差顺行
  const taiyiGong = shiftGong(1, ((y - BASE_YEAR) % 9 + 9) % 9);
  // 天目：太乙顺行三宫；地目：太乙顺行六宫（均简化口径）
  const tianmuGong = shiftGong(taiyiGong, 3);
  const dimuGong = shiftGong(taiyiGong, 6);

  // 计神：随时支顺行（子起一宫，简化）
  const zhiIdx = hourZhiIndex(h);
  const jiShenGong = shiftGong(1, zhiIdx);
  const jiEntry = (Array.isArray(t.zhuyi) ? t.zhuyi : []).find((e) => e && e.type === '计神') || {};
  const jiGongVerdict = [1, 3, 6, 9].includes(jiShenGong) ? '吉' : jiShenGong === 5 ? '平' : '凶';

  // 干支数：年干支与日干支均取真实历法（JDN 锚点），时干按真实日干五鼠遁
  const yg = yearGanzhi(y);
  const dg = realDayGanzhi(y, mo, d);
  const dayGanNum = dg.gi + 1;                 // 甲=1…癸=10（真实日干）
  const dayZhiNum = dg.zi + 1;                 // 子=1…亥=12（真实日支）
  const shiZhiNum = zhiIdx + 1;                // 子=1…亥=12
  const shiGanNum = hourGanIndex(dg.gi, zhiIdx) + 1; // 真实时干

  // 主算 / 客算：干支数求和（取数口径各家有异，典籍附加盘另见 pan.classic）
  const zhuSuan = (yg.gi + 1) + mo + dayGanNum + shiZhiNum;
  const keSuan = (yg.zi + 1) + d + dayZhiNum + shiGanNum;
  const zhuVerdict = suanVerdict(zhuSuan);
  const keVerdict = suanVerdict(keSuan);

  // 九宫状态：标出太乙/天目/地目/计神所在宫
  const jiugong = GONG_ORDER.map((g) => {
    const meta = (Array.isArray(t.jiugong) ? t.jiugong : []).find((e) => e && e.gong === g) || {};
    const roles = [];
    if (g === taiyiGong) roles.push('太乙');
    if (g === tianmuGong) roles.push('天目');
    if (g === dimuGong) roles.push('地目');
    if (g === jiShenGong) roles.push('计神');
    return {
      gong: g,
      name: meta.name || `宫${g}`,
      fang: meta.fang || '—',
      roles,
      hasTaiyi: g === taiyiGong,
      hasTianmu: g === tianmuGong,
      hasDimu: g === dimuGong,
      hasJiShen: g === jiShenGong,
      note: meta.note || '',
    };
  });

  const zhuyiList = Array.isArray(t.zhuyi) ? t.zhuyi : [];
  const findZhu = (type) => zhuyiList.find((e) => e && e.type === type) || {};
  const zhuEntry = findZhu('主算');
  const keEntry = findZhu('客算');
  const zhuSuanInfo = {
    type: '主算', value: zhuSuan, verdict: zhuVerdict,
    note: `${zhuEntry.note || ''}（本盘主算=${zhuSuan}）`,
    source: zhuEntry.source || '太乙通说·主算（文化层简化）',
  };
  const keSuanInfo = {
    type: '客算', value: keSuan, verdict: keVerdict,
    note: `${keEntry.note || ''}（本盘客算=${keSuan}）`,
    source: keEntry.source || '太乙通说·客算（文化层简化）',
  };
  const dingSuanInfo = {
    type: '定算',
    verdict: zhuSuan > keSuan ? '主胜' : zhuSuan < keSuan ? '客胜' : '主客均',
    note: `${findZhu('定算').note || ''}（本盘主算${zhuSuan} vs 客算${keSuan}）`,
    source: findZhu('定算').source || '太乙通说·定算（文化层简化）',
  };
  const jiShenInfo = {
    type: '计神', gong: jiShenGong, verdict: jiGongVerdict,
    note: `${jiEntry.note || ''}（本盘计神临第${jiShenGong}宫）`,
    source: jiEntry.source || '太乙通说·计神（文化层简化）',
  };
  const tianmuInfo = {
    type: '天目', gong: tianmuGong,
    verdict: tianmuGong === (((zhuSuan - 1) % 9 + 9) % 9 + 1) ? '吉（与主算相应）' : '平（未应主算）',
    note: `${findZhu('天目').note || ''}（本盘天目宫${tianmuGong}）`,
    source: findZhu('天目').source || '太乙通说·天目（文化层简化）',
  };
  const dimuInfo = {
    type: '地目', gong: dimuGong,
    verdict: dimuGong === (((keSuan - 1) % 9 + 9) % 9 + 1) ? '吉（与客算相应）' : '平（未应客算）',
    note: `${findZhu('地目').note || ''}（本盘地目宫${dimuGong}）`,
    source: findZhu('地目').source || '太乙通说·地目（文化层简化）',
  };

  // 时神：以 (时支序 + 时干序) 取十六神（简化为 8-10 神）
  const shenList = Array.isArray(t.shiShen) ? t.shiShen : [];
  const shen = shenList.length ? shenList[(zhiIdx + hourGanIndex(y, h)) % shenList.length] : {};

  const note = [
    `积算基年 ${BASE_YEAR}（甲子）；年差 ${y - BASE_YEAR} 年，${y} 年属「${yuan}」第 ${ju} 局。`,
    `太乙临第${taiyiGong}宫（${GONG_ORDER.includes(taiyiGong) ? '顺行' : '—'}），天目第${tianmuGong}宫，地目第${dimuGong}宫，计神第${jiShenGong}宫。`,
    `主算${zhuSuan}(${zhuVerdict})、客算${keSuan}(${keVerdict})；年/日干支与五鼠遁取数均为简化映射，非真实历法。`,
    `时神取「${shen.name || '—'}」（${shen.verdict || '平'}）。`,
    t._note || '',
  ].join('');

  return {
    yuan,
    yuanIndex: yuanIdx,
    yuanEntry,
    ju,
    taiyiGong,
    tianmuGong,
    dimuGong,
    jiShenGong,
    jiugong,
    zhuSuan: zhuSuanInfo,
    keSuan: keSuanInfo,
    dingSuan: dingSuanInfo,
    jiShen: jiShenInfo,
    tianmu: tianmuInfo,
    dimu: dimuInfo,
    shiShen: shen,
    ganzhi: { yearGan: GAN[yg.gi], yearZhi: ZHI[yg.zi], dayGan: GAN[dg.gi], dayZhi: ZHI[dg.zi], hourZhi: ZHI[zhiIdx], hourGan: GAN[hourGanIndex(dg.gi, zhiIdx)] },
    // 典籍起局（《太乙金镜式经》卷二/三）：积年上元+72局立成；阳遁/阴遁按月份粗判（冬至后阳、夏至后阴，节气精确交接待考）
    classic: (() => {
      try {
        const dun = (mo >= 11 || mo <= 4) ? '阳' : '阴';
        const r = taijiJuOfYear(y, dun);
        if (!r || !r.row) return null;
        // 阴阳和否：卷二推阴遁和不和（下目以天目近似，主客算取立成表）
        let he = null;
        try { he = taijiHeOf({ taiyiGong: r.row.taibiGong, tianMu: r.row.tianMu, xiaMu: r.row.tianMu, zhuSuan: r.row.zhuSuan, keSuan: r.row.keSuan }); } catch (e) { /* 待考 */ }
        // 格局：掩（始击将=天目临太乙宫），据卷三推掩法
        let geju = null;
        try { geju = taijiGejuOf({ taiyiGong: r.row.taibiGong, tianMu: r.row.tianMu }); } catch (e) { /* 待考 */ }
        // 算数判定（卷六）：只依赖主客算数，可严格计算
        let suan = null;
        try {
          const zhu = r.row.zhuSuan, ke = r.row.keSuan;
          suan = {
            guDan: taijiGuDanOf(zhu, ke), duoShao: taijiDuoShaoOf(zhu, ke),
            changDuan: taijiChangDuanOf(zhu, ke), sanCai: taijiSanCaiOf(zhu, ke),
            eHui: taijiEHuiOf({ taiyiGong: r.row.taibiGong, zhuSuan: zhu, keSuan: ke }),
            neiGong: taijiNeiGongOf({ tianMu: r.row.tianMu }),
            suoZhu: taijiSuoZhuOf(zhu, ke),
            wuYin: taijiWuYinOf(zhu)
          };
        } catch (e) { /* 不影响主盘 */ }
        // 主客相关（卷四）：内外宫助主客 + 天目/地目五行相克
        let zhuke = null;
        try {
          zhuke = {
            neiWai: taijiNeiWaiOf(r.row.taibiGong),
            xiangGuan: taijiXiangGuanOf({ tianMu: r.row.tianMu }) // 地目无逐局数据，从略
          };
        } catch (e) { /* 不影响主盘 */ }
        return {
          ...r, gongYinYang: taijiGongYY(r.row.taibiGong), he, geju, suan, zhuke,
          // 《太乙秘书》逐局完整将宫：局序与金镜经一致（实测阳62/72、阴41/72 五字段全同）。
          // 仅在太乙宫+天目双字段都匹配时才采用其将宫判格局，异文局不混用。
          mishuGeju: (() => {
            try {
              const mj = mishuJuOf(dun, r.ju);
              if (!mj || !mj.known) return null;
              if (mj.taiyiGong !== r.row.taibiGong || mj.tianMu !== r.row.tianMu) return null;
              const g = mishuGejuOf(dun, r.ju);
              return g && g.known ? { patterns: g.patterns, note: g.note, source: g.source } : null;
            } catch (e) { return null; }
          })(),
          boundary: taijiBoundary()
        };
      } catch (e) { return null; }
    })(),
    note,
  };
}

/**
 * 综合评估太乙盘（文化层打分）。
 * @param {object} pan paipan 返回的盘
 * @param {string} affairName 事项名（仅作说明，不改变打分逻辑）
 * @param {object} tables 可选，显式数据表
 */
export function evaluateTaiyi(pan, affairName, tables) {
  const t = useTables(tables);
  if (!pan || !Array.isArray(pan.jiugong)) throw new TypeError('evaluateTaiyi: 需传入 paipan 返回的盘');
  const affair = typeof affairName === 'string' && affairName.trim() ? affairName.trim() : '所问之事';
  const points = [];
  let score = 50; // 中性起分

  const add = (rule, verdict, note, source, delta) => {
    points.push({ rule, verdict, note, source });
    score += delta;
  };

  // 规则 1：太乙临宫吉凶（中五平，余按宫位权）
  const taiyiGong = pan.taiyiGong;
  const taiyiVerdict = taiyiGong === 5 ? '平' : [1, 3, 6, 9].includes(taiyiGong) ? '吉' : '凶';
  add('太乙临宫', taiyiVerdict,
    `太乙临第${taiyiGong}宫，按简化宫位权判为「${taiyiVerdict}」。`,
    '太乙通说·太乙临宫（文化层简化，流派有异）',
    taiyiVerdict === '吉' ? 10 : taiyiVerdict === '凶' ? -8 : 0);

  // 规则 2：主算吉凶（权重较高）
  const zhu = pan.zhuSuan || {};
  add('主算', zhu.verdict || '平',
    `主算${zhu.value != null ? zhu.value : '—'}，判为「${zhu.verdict || '平'}」（${zhu.note || ''}）。`,
    zhu.source || '太乙通说·主算（文化层简化）',
    zhu.verdict === '吉' ? 12 : zhu.verdict === '凶' ? -10 : 0);

  // 规则 3：客算吉凶
  const ke = pan.keSuan || {};
  add('客算', ke.verdict || '平',
    `客算${ke.value != null ? ke.value : '—'}，判为「${ke.verdict || '平'}」。`,
    ke.source || '太乙通说·客算（文化层简化）',
    ke.verdict === '吉' ? 8 : ke.verdict === '凶' ? -6 : 0);

  // 规则 4：定算主客强弱（主胜略吉，客胜略抑）
  const ding = pan.dingSuan || {};
  add('定算', ding.verdict || '平',
    `定算结论「${ding.verdict || '平'}」（主算${pan.zhuSuan && pan.zhuSuan.value} vs 客算${pan.keSuan && pan.keSuan.value}）。`,
    ding.source || '太乙通说·定算（文化层简化）',
    (ding.verdict || '').includes('主胜') ? 6 : (ding.verdict || '').includes('客胜') ? -4 : 0);

  // 规则 5：天目/地目与主客算相应
  const tm = pan.tianmu || {};
  const dm = pan.dimu || {};
  add('天目应主算', (tm.verdict || '平').includes('吉') ? '吉' : '平',
    `天目临第${tm.gong != null ? tm.gong : '—'}宫，${tm.verdict || '未应主算'}。`,
    tm.source || '太乙通说·天目（文化层简化）',
    (tm.verdict || '').includes('吉') ? 5 : 0);
  add('地目应客算', (dm.verdict || '平').includes('吉') ? '吉' : '平',
    `地目临第${dm.gong != null ? dm.gong : '—'}宫，${dm.verdict || '未应客算'}。`,
    dm.source || '太乙通说·地目（文化层简化）',
    (dm.verdict || '').includes('吉') ? 5 : 0);

  // 规则 6：计神临宫
  const js = pan.jiShen || {};
  add('计神', js.verdict || '平',
    `计神临第${js.gong != null ? js.gong : '—'}宫，判为「${js.verdict || '平'}」。`,
    js.source || '太乙通说·计神（文化层简化）',
    js.verdict === '吉' ? 6 : js.verdict === '凶' ? -5 : 0);

  // 规则 7：时神吉凶
  const ss = pan.shiShen || {};
  const ssDelta = ss.verdict === '吉' ? 6 : ss.verdict === '凶' ? -6 : 0;
  add('时神', ss.verdict || '平',
    `时神取「${ss.name || '—'}」，判为「${ss.verdict || '平'}」。`,
    ss.source || '太乙通说·诸神（文化层简化）', ssDelta);

  // 夹逼到 0-100
  score = Math.max(0, Math.min(100, Math.round(score)));
  const verdict = score >= 75 ? '大吉' : score >= 60 ? '吉' : score >= 45 ? '平' : score >= 30 ? '凶' : '大凶';

  const summary = `太乙择时「${affairName}」：${pan.yuan || '—'}第${pan.ju != null ? pan.ju : '—'}局，太乙临${pan.taiyiGong || '—'}宫；综合判为「${verdict}」（${score}分）。主算${zhu.value != null ? zhu.value : '—'}(${zhu.verdict || '平'})、客算${ke.value != null ? ke.value : '—'}(${ke.verdict || '平'})。此结论为文化层简化演示，不作实战依据。`;

  return {
    score,
    verdict,
    points,
    summary,
    boundary: boundaryNote(),
  };
}

/** 边界说明字符串：诚实标注简化口径与不作权威依据 */
export function boundaryNote() {
  return [
    '【边界说明】太乙积算与九宫排布流派极多（积算起点、元/会/纪划分、太乙行宫、天目地目取法、主客算起例、十六神次序等各家有异）。',
    '本模块以 1984（甲子）为积算基年，按 60 年五元、9 年一局、太乙逐年顺行九宫、天目顺三宫、地目顺六宫的简化口径做文化层展示；干支与五鼠遁取数为简化映射，非真实历法，与权威历法无关。',
    '主客算、时神吉凶皆为文化层通说的简化归纳，仅作择时择方思路演示，不宣称权威，不作实战依据。',
    '原文待考，不编页码。',
  ].join('');
}

/** Taiyi 对象（便于整体引用） */
export const Taiyi = {
  loadTables,
  paipan,
  evaluateTaiyi,
  boundaryNote,
};

export default Taiyi;
