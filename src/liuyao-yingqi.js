/**
 * liuyao-yingqi.js — 六爻应期推断（《增删卜易》卷一·各門類應期總注章）
 *
 * 【依据】docs/协纪原文/增删卜易-应期总注章.md（中华典藏网点校本逐字录入）：
 *   静而逢值逢冲、动而逢合逢值、太旺逢墓逢冲、衰绝遇生遇旺、入墓喜冲开、
 *   遇六合宜相击、月破喜填、旬空最爱填冲、化进神逢值逢合、化退神忌值忌冲、
 *   远事定年月近事应日时。
 * 每条返回「应期地支」与原文依据，属文化层结构化参考，非时间点预测。
 */

const ZHI = '子丑寅卯辰巳午未申酉戌亥'.split('');
const EL = { '子':'水','丑':'土','寅':'木','卯':'木','辰':'土','巳':'火','午':'火','未':'土','申':'金','酉':'金','戌':'土','亥':'水' };
const LIUHE = { '子':'丑','丑':'子','寅':'亥','亥':'寅','卯':'戌','戌':'卯','辰':'酉','酉':'辰','巳':'申','申':'巳','午':'未','未':'午' };
const CHONG = { '子':'午','午':'子','丑':'未','未':'丑','寅':'申','申':'寅','卯':'酉','酉':'卯','辰':'戌','戌':'辰','巳':'亥','亥':'巳' };
const MU = { '金':'丑','木':'未','水':'辰','火':'戌','土':'辰' };
const SHENG = { '木':'火','火':'土','土':'金','金':'水','水':'木' };
const WANG = { '金':'酉','木':'卯','水':'子','火':'午','土':'子' }; // 五行帝旺支（土水同）
const mod = (n,m)=>((n%m)+m)%m;

/**
 * 应期推断。
 * @param ctx { yaoZhi 主事爻地支, dong 是否发动, kong 旬空, po 月破,
 *               strong '旺'|'衰', huaJin '进'|'退'|null, he 是否逢合, scope '近'|'远' }
 * @returns { rules:[{name,zhi,note,source}], summary, note }
 */
export function yingqiOf(ctx = {}) {
  if (!ctx || typeof ctx !== 'object') ctx = {};
  const z = String(ctx.yaoZhi || '').charAt(0);
  if (!ZHI.includes(z)) return { known: false, rules: [], note: '主事爻地支缺失，应期从略。' };
  const el = EL[z], rules = [];
  const src = '《增删卜易》卷一·各門類應期總注章';
  const add = (name, zhi, quote) => {
    if (!zhi) return;
    const uniq = [...new Set(Array.isArray(zhi) ? zhi : [zhi])];
    rules.push({ name, zhi: uniq, note: quote, source: src });
  };
  // 静而逢值逢冲
  if (!ctx.dong) add('静而逢值逢冲', [z, CHONG[z]], `主事爻${z}不动，逢${z}日（值）、${CHONG[z]}日（冲）而应`);
  // 动而逢合逢值
  else add('动而逢合逢值', [LIUHE[z], z], `主事爻${z}发动，逢${LIUHE[z]}日（合）、${z}日（值）而应`);
  // 太旺者逢墓逢冲
  if (ctx.strong === '旺') add('太旺逢墓逢冲', [MU[el], CHONG[z]], `主事爻${el}太旺，逢墓${MU[el]}、冲${CHONG[z]}而应`);
  // 衰绝者遇生遇旺
  if (ctx.strong === '衰') add('衰绝遇生遇旺', [SHENG[el] ? ZHI.find((x)=>EL[x]===SHENG[el]) : '', WANG[el]], `主事爻${el}衰绝，遇生扶之月日或旺支${WANG[el]}而应`);
  // 入墓喜冲开（若标记入墓）
  if (ctx.ruMu) add('入墓喜冲开', CHONG[MU[el]], `主事爻${el}入墓于${MU[el]}，逢${CHONG[MU[el]]}冲开而应`);
  // 遇六合宜相击
  if (ctx.he) add('遇六合宜相击', [CHONG[LIUHE[z]], CHONG[z]], `主爻与${LIUHE[z]}作合，待冲开${CHONG[LIUHE[z]]}、${CHONG[z]}之月日应`);
  // 月破喜填
  if (ctx.po) add('月破喜填', [z, LIUHE[z]], `主事爻${z}月破，逢${z}填实之月、${LIUHE[z]}合破而应`);
  // 旬空最爱填冲
  if (ctx.kong) add('旬空填冲', [z, CHONG[z]], `主事爻${z}旬空，逢${z}填实、${CHONG[z]}冲空而应`);
  // 化进神逢值逢合、化退神忌值忌冲
  if (ctx.huaJin === '进') add('化进神逢值逢合', [z, LIUHE[z]], '化进神，为福为祸，应本支值日或合日');
  if (ctx.huaJin === '退') add('化退神忌值忌冲', [z, CHONG[z]], '化退神，应本支值日或冲日');
  const scopeNote = ctx.scope === '远'
    ? '远事定之以年月（上文日支作月支参看）。'
    : '近事应之以日时。';
  return {
    known: true, yaoZhi: z, element: el, rules, scopeNote,
    zhiSet: [...new Set(rules.flatMap((r) => r.zhi))],
    note: rules.length ? rules.map((r) => r.name).join('、') + '；' + scopeNote + '仅为文化层结构化参考，非时间点预测。' : '未见显著应期规则。'
  };
}

export function boundaryNote() {
  return '应期据《增删卜易》卷一「各門類應期總注章」逐条推断（逢值、逢冲、逢合、墓绝、空破、进退），' +
    '远事以年月、近事以日时应；仅为文化层结构化参考，非时间点预测，不构成现实决策依据。';
}

export const LiuyaoYingqi = { yingqiOf, boundaryNote, LIUHE, CHONG, MU };
export default LiuyaoYingqi;
