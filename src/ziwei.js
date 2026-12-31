import { patternsOf as ziweiPatternsOf } from './ziwei-patterns.js';
import { anXing as ziweiAnXing, mergeStars as ziweiMergeStars } from './ziwei-astrology.js';

/**
 * ziwei.js — 紫微斗数核心排盘引擎（务实简化版，十四主星 + 十二宫，纯函数无 DOM 依赖）
 *
 * 【典籍依据】luckclub.cn 紫微斗数古籍：
 *   /ziwei/001/《斗数发微论》：白玉蟾「观天斗数与五星不同…吉星入垣则为吉，凶星失地则为凶。
 *     命逢紫微非特寿而且荣…官禄遇紫府，富而且贵。田宅遇破军，先破后成。福德遇空劫，奔走无力。」
 *   /ziwei/002/《斗数骨髓赋》：「太极星曜，乃群宿众星之主…定看五行之宫位…立命可知贵贱，
 *     安身便晓根基…七杀朝斗，爵禄荣昌。紫府同宫，终身福厚…府相朝垣，食禄万钟…
 *     机、月、同、梁作吏人。辰戌应嫌陷巨门。」「巨、破、擎羊性必刚；府、相、同、梁性必好；
 *     火、劫、空、贪性不常；昌曲禄机清秀巧，阴阳左右最慈祥；武、破、贪、贞冲合，局全固贵。」
 *   /ziwei/006/《玄微论》（陈希夷）：「要看得垣失垣，专论入庙失庙…命身遇紫府，叠积金银；
 *     二主逢劫空，衣食不足…科权禄拱，定为擎柱之高人…同梁守命，男得纯阳中正之心。」
 *   /ziwei/007/《增补太微赋》：「凶不皆凶，吉无纯吉。主强宾弱可保无虞，主弱宾强凶危立见…
 *     身命最嫌羊陀七杀…运限逢吉曜平生动用和谐，命坐凶乡一世求谋龃龉。」
 *   原文摘录存档：docs/协纪原文/紫微斗数-典籍摘录.md
 *
 * 【排盘算法（通行简化口径，流派有异）】
 *   1) 命宫：寅宫起正月，顺数至生月，再从该宫子时起逆数至生时。
 *   2) 五行局：由命宫干支纳音定（水二、木三、金四、土五、火六）。
 *   3) 紫微星：按《紫微斗数全书》卷二安紫微星诀通用算法精确定宫（除尽顺数商格；除不尽添补数、
 *      补数偶顺奇逆），水二/木三/火六局三十日全表复核吻合；十四主星按安南北斗诸星诀安放
 *      （紫微系隔一/又隔二偏移、天府寅申轴对称、破军空三=府+10）。
 *   4) 十四主星：紫微星系与天府星系各按固定相对次序顺逆安放。
 *
 * 【边界】术数文化层，非确定性预测，不构成现实决策依据。
 */

// 内嵌数据表与 data/ziwei-tables.json 同源；无 DOM 环境下可直接运行，避免 fetch 依赖。
const TABLES = {
  mainStars: {
    '紫微': { system: '紫微系', element: '土', nature: '帝星，尊贵、领导、统御；得地则吉，遇煞则劳', verdict: '吉', keywords: ['尊贵', '领导', '统御', '格局'] },
    '天机': { system: '紫微系', element: '木', nature: '智慧、谋略、变动、机敏；善筹划而多思虑', verdict: '平', keywords: ['智慧', '谋略', '变动', '机敏'] },
    '太阳': { system: '紫微系', element: '火', nature: '光明、博爱、名望、奉献；庙旺则贵，陷地则劳', verdict: '吉', keywords: ['光明', '名望', '博爱', '贵显'] },
    '武曲': { system: '紫微系', element: '金', nature: '财星，刚毅、决断、行动；主财禄亦主刚克', verdict: '吉', keywords: ['财禄', '刚毅', '决断', '行动'] },
    '天同': { system: '紫微系', element: '水', nature: '福星，温和、仁善、享受；性柔喜安逸', verdict: '吉', keywords: ['福气', '温和', '仁善', '安逸'] },
    '廉贞': { system: '紫微系', element: '火', nature: '囚星，才艺、交际、感情浓烈；得地积富，陷地孤寒', verdict: '平', keywords: ['才艺', '交际', '感情', '囚'] },
    '天府': { system: '天府系', element: '土', nature: '库星，稳健、包容、富贵；为衣禄之神，入仕亨通', verdict: '吉', keywords: ['富足', '稳重', '包容', '库藏'] },
    '太阴': { system: '天府系', element: '水', nature: '月星，内敛、细腻、财富；庙旺快乐，陷地飘荡', verdict: '吉', keywords: ['内敛', '细腻', '财富', '阴柔'] },
    '贪狼': { system: '天府系', element: '木', nature: '正桃花，欲望、才艺、交际；加煞陷地则浮荡', verdict: '平', keywords: ['欲望', '才艺', '交际', '桃花'] },
    '巨门': { system: '天府系', element: '水', nature: '暗星，口舌、疑滞、辨析；陷地主是非唇舌', verdict: '凶', keywords: ['口舌', '疑滞', '辨析', '是非'] },
    '天相': { system: '天府系', element: '水', nature: '印星，辅佐、忠厚、衣禄；入仕亨通', verdict: '吉', keywords: ['辅佐', '忠厚', '衣禄', '亨通'] },
    '天梁': { system: '天府系', element: '土', nature: '荫星，清高、庇护、公正；陷地飘荡孤独', verdict: '吉', keywords: ['清高', '庇护', '公正', '荫佑'] },
    '七杀': { system: '天府系', element: '金', nature: '将星，刚烈、独立、权威；旺宫富贵，遇煞刑伤', verdict: '凶', keywords: ['刚烈', '独立', '权威', '刑伤'] },
    '破军': { system: '天府系', element: '水', nature: '破耗星，开创、破旧立新、变动；先破后成', verdict: '凶', keywords: ['开创', '破耗', '变动', '先破后成'] }
  },
  palaces: {
    '命宫': { meaning: '先天禀赋与一生格局的核心起点，立命可知贵贱', verdictBase: '平' },
    '兄弟': { meaning: '兄弟姐妹及同辈人际缘分（巨门到此，古诀主兄弟无义）', verdictBase: '平' },
    '夫妻': { meaning: '婚姻配偶与亲密关系（杀星临之，古诀主妻子不和）', verdictBase: '平' },
    '子女': { meaning: '子嗣与下属缘分、教养关系（刑杀守之，古诀主子难奉老）', verdictBase: '平' },
    '财帛': { meaning: '钱财来源与聚散（诸凶照之，古诀主聚散无常）', verdictBase: '平' },
    '疾厄': { meaning: '身体健康与情绪隐患（羊陀守之，古诀主眼目昏盲）', verdictBase: '平' },
    '迁移': { meaning: '外出、迁移、外界环境与出行际遇（火铃到此，古诀主长途寂寞）', verdictBase: '平' },
    '奴仆': { meaning: '部属、朋友与人际助力（恶星应之，古诀主奴仆无助）', verdictBase: '平' },
    '官禄': { meaning: '事业、功名与职场发展（紫府临之，古诀主富而且贵）', verdictBase: '平' },
    '田宅': { meaning: '家宅、不动产与家庭根基（破军临之，古诀主先破后成）', verdictBase: '平' },
    '福德': { meaning: '精神享受、兴趣与福泽（空劫临之，古诀主奔走无力）', verdictBase: '平' },
    '父母': { meaning: '父母长辈、先天庇护与文书（相貌宫加刑杀，古诀主刑克难免）', verdictBase: '平' }
  },
  wuxingJu: {
    '水二局': { name: '水二局', number: 2, element: '水' },
    '木三局': { name: '木三局', number: 3, element: '木' },
    '金四局': { name: '金四局', number: 4, element: '金' },
    '土五局': { name: '土五局', number: 5, element: '土' },
    '火六局': { name: '火六局', number: 6, element: '火' }
  }
};

const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const PALACE_NAMES = ['命宫', '兄弟', '夫妻', '子女', '财帛', '疾厄', '迁移', '奴仆', '官禄', '田宅', '福德', '父母'];
// 纳音（六十甲子序，每两项共一纳音）——通行纳音表
const NAYIN_GROUPS = [
  '海中金', '炉中火', '大林木', '路旁土', '剑锋金', '山头火',
  '涧下水', '城头土', '白蜡金', '杨柳木', '泉中水', '屋上土',
  '霹雳火', '松柏木', '长流水', '沙中金', '山下火', '平地木',
  '壁上土', '金箔金', '覆灯火', '天河水', '大驿土', '钗钏金',
  '桑柘木', '大溪水', '沙中土', '天上火', '石榴木', '大海水'
];
const NAYIN = NAYIN_GROUPS.flatMap((x) => [x, x]);
// 紫微星系：自紫微起逆行安六星；天府星系：与紫微相对顺行安八星（通行起例）
const ZIWEI_SERIES = ['紫微', '天机', '太阳', '武曲', '天同', '廉贞'];
const TIANFU_SERIES = ['天府', '太阴', '贪狼', '巨门', '天相', '天梁', '七杀', '破军'];
// 十四正曜庙旺平陷精确表（据用户提供的《主星.docx》，令东来整理本；七档：庙/旺/得/利/平/不/陷）
// 同源数据见 data/ziwei-brightness.json；令东来备注：入庙不一定吉、失陷不一定凶，须合星曜/宫位/四化同看
// 辅佐煞化星亮度（《全书》卷三成表：禄存/擎羊/陀罗/火星/铃星/文昌/文曲），
// 由 app.js fetch data/ziwei-aux-brightness.json 后经 loadAuxBrightness 注入；未注入时辅星回退五行取象
let AUX_BRIGHT = null;
export function loadAuxBrightness(table) {
  AUX_BRIGHT = table && table.table ? table.table : table;
}
const BRIGHT = {
  '紫微': { 子:'平', 丑:'庙', 寅:'旺', 卯:'旺', 辰:'得', 巳:'旺', 午:'庙', 未:'庙', 申:'旺', 酉:'旺', 戌:'得', 亥:'旺' },
  '天机': { 子:'庙', 丑:'陷', 寅:'得', 卯:'旺', 辰:'利', 巳:'平', 午:'庙', 未:'陷', 申:'得', 酉:'旺', 戌:'利', 亥:'平' },
  '太阳': { 子:'陷', 丑:'不', 寅:'旺', 卯:'庙', 辰:'旺', 巳:'旺', 午:'旺', 未:'得', 申:'得', 酉:'平', 戌:'不', 亥:'陷' },
  '武曲': { 子:'旺', 丑:'庙', 寅:'得', 卯:'利', 辰:'庙', 巳:'平', 午:'旺', 未:'庙', 申:'得', 酉:'利', 戌:'庙', 亥:'平' },
  '天同': { 子:'旺', 丑:'不', 寅:'利', 卯:'平', 辰:'平', 巳:'庙', 午:'陷', 未:'不', 申:'旺', 酉:'平', 戌:'平', 亥:'庙' },
  '廉贞': { 子:'平', 丑:'利', 寅:'庙', 卯:'平', 辰:'利', 巳:'陷', 午:'平', 未:'利', 申:'庙', 酉:'平', 戌:'利', 亥:'陷' },
  '天府': { 子:'庙', 丑:'庙', 寅:'庙', 卯:'得', 辰:'庙', 巳:'得', 午:'旺', 未:'庙', 申:'得', 酉:'旺', 戌:'庙', 亥:'得' },
  '太阴': { 子:'庙', 丑:'庙', 寅:'旺', 卯:'陷', 辰:'陷', 巳:'陷', 午:'不', 未:'不', 申:'利', 酉:'旺', 戌:'旺', 亥:'庙' },
  '贪狼': { 子:'旺', 丑:'庙', 寅:'平', 卯:'利', 辰:'庙', 巳:'陷', 午:'旺', 未:'庙', 申:'平', 酉:'利', 戌:'庙', 亥:'陷' },
  '巨门': { 子:'旺', 丑:'不', 寅:'庙', 卯:'庙', 辰:'陷', 巳:'旺', 午:'旺', 未:'不', 申:'庙', 酉:'庙', 戌:'陷', 亥:'旺' },
  '天相': { 子:'庙', 丑:'庙', 寅:'庙', 卯:'陷', 辰:'得', 巳:'得', 午:'庙', 未:'得', 申:'庙', 酉:'陷', 戌:'得', 亥:'得' },
  '天梁': { 子:'庙', 丑:'旺', 寅:'庙', 卯:'庙', 辰:'庙', 巳:'陷', 午:'庙', 未:'旺', 申:'陷', 酉:'得', 戌:'庙', 亥:'陷' },
  '七杀': { 子:'旺', 丑:'庙', 寅:'庙', 卯:'旺', 辰:'庙', 巳:'平', 午:'旺', 未:'庙', 申:'庙', 酉:'旺', 戌:'庙', 亥:'平' },
  '破军': { 子:'庙', 丑:'旺', 寅:'得', 卯:'陷', 辰:'旺', 巳:'平', 午:'庙', 未:'旺', 申:'得', 酉:'陷', 戌:'旺', 亥:'平' }
};

const SOURCE = 'luckclub.cn 紫微斗数古籍《斗数发微论》《斗数骨髓赋》《玄微论》《增补太微赋》原文（见 docs/协纪原文/紫微斗数-典籍摘录.md）；安紫微星诀与安南北斗诸星诀据《紫微斗数全书》卷二（维基文库四库本+明医岛白话本，见 docs/协纪原文/紫微-安星诀落地.md）';
const BOUNDARY = '术数文化层，非确定性预测，不构成现实决策依据；简化排盘，流派有异，精确排盘请用专业软件。';

/** 统一边界说明（可单独调用） */
export function boundaryNote() {
  return BOUNDARY;
}

const mod = (n, m) => ((n % m) + m) % m;

/** 时辰（0–23 的小时数）→ 地支索引：子=0 … 亥=11 */
function hourZhiIndex(hour) {
  if (!Number.isFinite(hour)) return 0;
  const h = mod(Math.round(Number(hour)), 24);
  if (h === 23 || h === 0) return 0;
  return Math.floor((h + 1) / 2);
}

/** 命宫：寅宫（索引2）起正月顺数至生月，再自该宫子时逆数至生时 */
function mingGongIndex(lunarMonth, hour) {
  const monthPos = mod(2 + (lunarMonth - 1), 12);
  return mod(monthPos - hourZhiIndex(hour), 12);
}

/** 六十甲子纳音 → 五行局 */
function wuxingJuFromGanzhi(gzIndex) {
  const naYin = NAYIN[mod(gzIndex, 60)];
  const el = (naYin.match(/[金木水火土]/) || ['土'])[0];
  return ({ 水: '水二局', 木: '木三局', 金: '金四局', 土: '土五局', 火: '火六局' })[el] || '土五局';
}

/**
 * 紫微星落宫（《紫微斗数全书》卷二安紫微星诀，明医岛白话本通用算法，2026-12-31）：
 *   以生日数除局数：除得尽，自寅宫起顺数商数格安紫微；
 *   除不尽，添补数 B=局数−余数 凑整除，商 q=(生日+B)/局数，
 *   自寅宫顺数 q 格后，补数偶数顺行 B 宫、奇数逆退 B 宫。
 * 验证：水二/木三/火六局三十日全表逐格吻合（明医岛白话本）；
 *   口诀首句「六五四三二，酉午亥辰丑」（火土金木水局初一落宫）全合；
 *   白话自例木三局十四日→巳、火六局廿三日→辰 ✓。
 */
function locateZiwei(juNum, lunarDay) {
  const day = Math.max(1, Math.min(30, Math.round(Number(lunarDay) || 1)));
  const J = juNum;
  const B = (J - (day % J)) % J;
  const q = (day + B) / J;
  const idx = 2 + q - 1 + (B % 2 === 1 ? -B : B); // 寅=2（ZHI 序）
  return mod(idx, 12);
}

/** 安紫微星（按局数与农历日）——供测试与前端核对 */
export function anZiweiOf(juNum, lunarDay) {
  return ZHI[locateZiwei(juNum, lunarDay)];
}

/** 安十四主星（按紫微落宫地支）——安南北斗诸星诀，供测试与前端核对 */
export function anStarsOf(ziweiZhi) {
  const z = ZHI.indexOf(ziweiZhi);
  if (z < 0) return null;
  const ZW_OFFSET = [0, -1, -3, -4, -5, -8];
  const TF_OFFSET = [0, 1, 2, 3, 4, 5, 6, 10];
  const tianfuIdx = mod(4 - z, 12);
  const out = {};
  ZIWEI_SERIES.forEach((name, i) => { out[name] = ZHI[mod(z + ZW_OFFSET[i], 12)]; });
  TIANFU_SERIES.forEach((name, i) => { out[name] = ZHI[mod(tianfuIdx + TF_OFFSET[i], 12)]; });
  return out;
}

// 地支五行（墓库从土、四生四败从本气）——用于星级「得垣/失垣」简化推定
const ZHI_ELEMENT = {
  '子': '水', '丑': '土', '寅': '木', '卯': '木', '辰': '土', '巳': '火',
  '午': '火', '未': '土', '申': '金', '酉': '金', '戌': '土', '亥': '水'
};
const SHENG = { '木': '火', '火': '土', '土': '金', '金': '水', '水': '木' }; // 我生
const KE = { '木': '土', '土': '水', '水': '火', '火': '金', '金': '木' };   // 我克
const SHENG_WO = { '木': '水', '火': '木', '土': '火', '金': '土', '水': '金' }; // 宫生星

/** 星曜亮度：十四正曜精确查表（令东来整理本，庙/旺/得/利/平/不/陷），
 *  辅佐煞化星查《全书》卷三成表辅星亮度（loadAuxBrightness 注入），
 *  均无则回退五行取象 */
function brightnessOf(starName, zhi) {
  const exact = BRIGHT[starName];
  if (exact && exact[zhi]) return exact[zhi];
  const aux = AUX_BRIGHT && AUX_BRIGHT[starName];
  if (aux && aux[zhi]) return aux[zhi];
  const starEl = (TABLES.mainStars[starName] || {}).element;
  const gongEl = ZHI_ELEMENT[zhi];
  if (!starEl || !gongEl) return '平';
  if (starEl === gongEl) return '旺';           // 同气得垣
  if (SHENG_WO[starEl] === gongEl) return '利'; // 宫生星，得生扶
  if (SHENG[starEl] === gongEl) return '平';    // 星生宫，泄气
  if (KE[starEl] === gongEl || KE[gongEl] === starEl) return '陷'; // 相克失垣
  return '平';
}

/**
 * 公历 → 农历（仅 ctx.solar=true 时使用）。
 * 优先复用项目内 src/lunar-convert.js（只读动态 import；其反向查表可验证农历）；
 * 若环境无该模块或查不到，则回落到 src/calendar.js 的 lunarFromDate（引力/天文口径）。
 */
async function toLunar(ctx) {
  const year = Number(ctx.year);
  const month = Number(ctx.month);
  const day = Number(ctx.day);
  try {
    const lc = await import('./lunar-convert.js');
    const convert = (lc.LunarConvert || lc.default || lc).lunarToSolar;
    // 在公历前后各约 1 年窗口内反查匹配的农历（含闰月分支）
    for (let ly = year - 1; ly <= year + 1; ly++) {
      for (let lm = 1; lm <= 12; lm++) {
        for (const leap of [false, true]) {
          const probe = convert(ly, lm, 15, leap);
          if (!probe || !probe.found) continue;
          // 逐日核对：以该农历月十五的公历日为锚，前后 31 天内找同月同日
          const anchor = new Date(probe.y, probe.m - 1, probe.d);
          for (let delta = -31; delta <= 31; delta++) {
            const cur = new Date(anchor.getTime());
            cur.setDate(cur.getDate() + delta);
            if (cur.getFullYear() !== year || cur.getMonth() + 1 !== month || cur.getDate() !== day) continue;
            const hit = convert(ly, lm, Math.max(1, Math.min(30, 15 + delta)), leap);
            // 用锚点推算日序更稳妥：直接对候选日做一次精确反查
            for (let ld = 1; ld <= 30; ld++) {
              const r = convert(ly, lm, ld, leap);
              if (r && r.found && r.y === year && r.m === month && r.d === day) {
                return { year: ly, month: lm, day: ld, isLeap: leap };
              }
            }
          }
        }
      }
    }
  } catch (_) { /* 模块缺失或调用失败：回落 */ }

  try {
    const cal = await import('./calendar.js');
    const l = cal.lunarFromDate(year, month, day);
    if (l) {
      const f = (v) => (v && typeof v === 'object' ? (v.year != null ? v : (v.lunarYear != null ? {
        year: v.lunarYear, month: v.lunarMonth, day: v.lunarDay, isLeap: Boolean(v.isLeap || v.leap)
      } : null)) : null);
      const obj = f(l);
      if (obj) return { year: Number(obj.year), month: Number(obj.month), day: Number(obj.day), isLeap: Boolean(obj.isLeap) };
    }
  } catch (_) { /* 再回落：原样返回 */ }

  return { year, month, day, isLeap: false };
}

/** 由落宫星曜与星性给出一宫的吉凶裁决（并列出星曜） */
function palaceVerdict(mainStarNames) {
  if (!mainStarNames.length) return { verdict: '平', note: '本宫无十四主星，取宫位本义，吉凶平看。' };
  let score = 0;
  const notes = [];
  for (const name of mainStarNames) {
    const v = (TABLES.mainStars[name] || {}).verdict;
    score += v === '吉' ? 1 : (v === '凶' ? -1 : 0);
  }
  const verdict = score > 0 ? '吉' : (score < 0 ? '凶' : '平');
  const note = verdict === '吉'
    ? '主星得地，古诀多云吉；但需参三方四正、庙旺陷落与运限，不可执一星定论。'
    : (verdict === '凶'
      ? '主星带凶性或陷地，古诀多警戒；然「凶不皆凶」，须综合会合与得垣失垣。'
      : '主星性质吉凶相杂或中性，须结合三方四正与运限细断。');
  return { verdict, note };
}

/**
 * paipan(ctx) — 紫微斗数排盘
 * ctx = { year, month, day, hour, lunar?:boolean, solar?:boolean, name? }
 * 默认按农历输入；ctx.solar=true 时按公历输入并内部换算为农历。
 */
export async function paipan(ctx = {}) {
  if (!ctx || typeof ctx !== 'object') throw new TypeError('paipan: ctx 须为对象');
  const hour = ctx.hour == null ? 12 : Number(ctx.hour);
  let lunar;
  if (ctx.solar === true || ctx.lunar === false) {
    lunar = await toLunar(ctx);
  } else {
    lunar = {
      year: Number(ctx.year), month: Number(ctx.month), day: Number(ctx.day),
      isLeap: Boolean(ctx.isLeap)
    };
  }
  if (![lunar.year, lunar.month, lunar.day].every(Number.isFinite)) {
    throw new TypeError('paipan: 年月日须为数字');
  }
  const lm = Math.max(1, Math.min(12, Math.round(lunar.month)));
  const mingIdx = mingGongIndex(lm, hour);
  // 命宫天干按五虎遁起（据 calendar.js 同例）：甲己丙寅、乙庚戊寅、丙辛庚寅、丁壬壬寅、戊癸甲寅，
  // 自寅宫顺数至命宫地支得命宫干。命宫干支纳音定五行局（取代旧「年干直接配命宫支」的简化口径）。
  const yearGanIdx = mod(lunar.year - 4, 10);
  const yinGanIdx = mod((yearGanIdx % 5) * 2 + 2, 10); // 寅宫天干（五虎遁）
  const mingGanIdx = mod(yinGanIdx + mod(mingIdx - 2, 12), 10);
  let gzIdx = 0;
  for (let i = 0; i < 60; i++) {
    if (i % 10 === mingGanIdx && i % 12 === mingIdx) { gzIdx = i; break; }
  }
  const juName = wuxingJuFromGanzhi(gzIdx);
  const juNum = TABLES.wuxingJu[juName].number;
  const ziweiIdx = locateZiwei(juNum, lunar.day);

  // 紫微系（《全书》安南北斗诸星诀：「紫微天机逆行旁，隔一阳武天同当，又隔二位廉贞地，空三复见紫微郎」）
  // 偏移：紫微0、天机−1、太阳−3（隔一）、武曲−4、天同−5、廉贞−8（又隔二）
  const ZW_OFFSET = [0, -1, -3, -4, -5, -8];
  const starList = [];
  ZIWEI_SERIES.forEach((name, i) => {
    const zhiIdx = mod(ziweiIdx + ZW_OFFSET[i], 12);
    const def = TABLES.mainStars[name];
    starList.push({
      name, system: '紫微系', zhi: ZHI[zhiIdx],
      brightness: brightnessOf(name, ZHI[zhiIdx]),
      nature: def.nature
    });
  });
  // 天府（《全书》安天府星：与紫微寅申轴对称，紫微寅/申盘与天府同宫）+ 天府系顺行
  // 「天府太阴与贪狼，巨门天相及天梁，七杀空三破军位」：破军=天府+10（七杀后空三宫）
  const tianfuIdx = mod(4 - ziweiIdx, 12);
  const TF_OFFSET = [0, 1, 2, 3, 4, 5, 6, 10];
  TIANFU_SERIES.forEach((name, i) => {
    const zhiIdx = mod(tianfuIdx + TF_OFFSET[i], 12);
    const def = TABLES.mainStars[name];
    starList.push({
      name, system: '天府系', zhi: ZHI[zhiIdx],
      brightness: brightnessOf(name, ZHI[zhiIdx]),
      nature: def.nature
    });
  });
  // 紫微系与天府系各 6 + 8 = 14 星，各落一宫（本简化版不排辅佐煞化）
  // gong 按「命宫地支」起十二宫顺排：命宫地支即第 0 宫，顺行十二宫
  starList.forEach((s) => {
    const offset = mod(ZHI.indexOf(s.zhi) - mingIdx, 12);
    s.gong = PALACE_NAMES[offset];
  });

  const palaces = PALACE_NAMES.map((name, i) => {
    const zhi = ZHI[mod(mingIdx + i, 12)];
    const mainStars = starList.filter((s) => s.zhi === zhi).map((s) => s.name);
    const v = palaceVerdict(mainStars);
    // 三方四正会照：本宫 + 对宫（+6）+ 三合二宫（+4/+8），据《斗数骨髓赋》「三方四正」通例
    const huiIdx = [0, 4, 6, 8].map((d) => mod(i + d, 12));
    const huiStars = [...new Set(huiIdx.flatMap((j) => {
      const hz = ZHI[mod(mingIdx + j, 12)];
      return starList.filter((s) => s.zhi === hz).map((s) => s.name);
    }))];
    return {
      name, zhi, mainStars, verdict: v.verdict,
      huiStars,
      note: `${TABLES.palaces[name].meaning}。${v.note}`
    };
  });

  const mingZhi = ZHI[mingIdx];
  const mingStars = palaces[0].mainStars;
  // 辅佐煞化星：据《紫微斗数全书》卷二安星诀（生年干支 + 农历月日 + 生时支）
  let astrology = null;
  try {
    const hourZhi = ZHI[mod(hour, 12)];
    const yearZhi = ZHI[mod(lunar.year - 4, 12)]; // 公历干支年支（立春前后一日或有异，标注）
    astrology = ziweiAnXing({
      yearGan: GAN[yearGanIdx], yearZhi,
      lunarMonth: lm, lunarDay: lunar.day, hourZhi,
      gender: ctx.gender || '', mingZhi
    });
  } catch (e) { /* 安星失败不影响主星盘 */ }
  const allStars = astrology ? ziweiMergeStars(starList, astrology) : starList;
  // 各宫主星 + 辅佐煞化（分列 mainStars / auxStars）
  palaces.forEach((pal) => {
    pal.auxStars = allStars.filter((s) => s.system === '辅佐煞化' && s.zhi === pal.zhi).map((s) => s.name);
  });
  const summary = `此盘命宫在${mingZhi}${mingStars.length ? '，坐' + mingStars.join('、') : '，无十四主星坐守'}，${juName}。` +
    '据《斗数骨髓赋》「立命可知贵贱，安身便晓根基」，命宫为格局起点；' +
    '《玄微论》云「要看得垣失垣，专论入庙失庙」，吉凶须合三方四正与运限参看，' +
    '「凶不皆凶，吉无纯吉」（《增补太微赋》），不可执一星定论。' + BOUNDARY;

  // 主星格局（《斗数骨髓赋》原文）：格局对象是本盘，年干取生年天干
  let patterns = [];
  try {
    patterns = ziweiPatternsOf(
      { mingGong: { zhi: mingZhi }, palaces, stars: starList },
      GAN[yearGanIdx]
    ) || [];
  } catch (e) { /* 格局判定失败不影响排盘 */ }

  return {
    lunar: { year: lunar.year, month: lm, day: lunar.day, hour, isLeap: Boolean(lunar.isLeap) },
    name: ctx.name || '',
    mingGong: { zhi: mingZhi, name: '命宫' },
    wuxingJu: { name: juName, number: juNum },
    stars: starList.map(({ name, system, gong, zhi, brightness, nature }) => ({
      name, system, gong, zhi, ...(brightness ? { brightness } : {}), nature
    })),
    auxStars: astrology
      ? Object.fromEntries(Object.entries(astrology.stars).map(([k, v]) => [k, { ...v, ...(brightnessOf(v.name || k, v.zhi) ? { brightness: brightnessOf(v.name || k, v.zhi) } : {}) }]))
      : null,
    hua: astrology ? astrology.hua : null,
    astrologySource: astrology ? astrology.source : '',
    palaces,
    patterns,
    summary,
    source: SOURCE,
    boundary: BOUNDARY
  };
}

/** palaceReading(pan, palaceName) — 单宫解读 */
export function palaceReading(pan, palaceName) {
  const palaces = Array.isArray(pan && pan.palaces) ? pan.palaces : [];
  const palace = palaces.find((p) => p && (p.name === palaceName || p.zhi === palaceName));
  const name = palace ? palace.name : String(palaceName || '');
  const stars = palace ? palace.mainStars.slice() : [];
  const verdict = palace ? palace.verdict : '平';
  const detail = palace
    ? `${name}在${palace.zhi}，${stars.length ? '主星：' + stars.join('、') : '无十四主星'}。${palace.note}`
    : `未在命盘中找到「${palaceName}」宫，仅作中性说明。`;
  return {
    palace: name,
    stars,
    verdict,
    detail: `${detail}（《斗数骨髓赋》「论命必推星善恶」，须合三方四正、入庙失庙与运限参看。）${BOUNDARY}`,
    source: SOURCE,
    boundary: BOUNDARY
  };
}

export const Ziwei = { paipan, palaceReading, boundaryNote, loadAuxBrightness, anZiweiOf, anStarsOf };
export default Ziwei;
