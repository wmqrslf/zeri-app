/**
 * jinkoujue.js — 大六壬金口诀（文化层纯函数模块）
 *
 * 【依据】《新编大六壬金口诀》第二章起法、第三章断解方法
 *   （国学典籍网 ab.newdu.com/book/mb4352.html，用户提供，2026-12-18 抓取）。
 * 【口径】只落地原文中可严格计算的起式与五行生克判定：
 *   四位（地分/月将/星座/人元）起法、定用爻、五动（妻动/官动/贼动/财动…）生克断法。
 *   分类断事（婚姻/求财/疾病）的具体口诀只作民俗话术，不新增测算。
 * 【边界】金口诀属术数文化层，与大六壬（liuren.js）同源但起式不同，不参与择日。
 *   本模块不 import 任何评分/报告/择日模块；干支与月将由调用方传入。
 */

import { GAN, ZHI } from './calendar.js';

export const BOUNDARY = '大六壬金口诀（文化层）：据《新编大六壬金口诀》起式与生克断法，民俗文化层参考，与大六壬三式体系不同，不参与择日，不构成现实决策依据';

const WUXING = { 甲:'木',乙:'木',丙:'火',丁:'火',戊:'土',己:'土',庚:'金',辛:'金',壬:'水',癸:'水',
  子:'水',丑:'土',寅:'木',卯:'木',辰:'土',巳:'火',午:'火',未:'土',申:'金',酉:'金',戌:'土',亥:'水' };
const SHENG = { 木:'火',火:'土',土:'金',金:'水',水:'木' };
const KE = { 木:'土',土:'水',水:'火',火:'金',金:'木' };
// 十二贵神顺序（起星座用）：贵人→腾蛇→朱雀→六合→勾陈→青龙→天空→白虎→太常→玄武→太阴→天后
const GUISHEN = ['贵人','腾蛇','朱雀','六合','勾陈','青龙','天空','白虎','太常','玄武','太阴','天后'];
const GUISHEN_ZHI = ['丑','寅','卯','辰','巳','午','未','申','酉','戌','亥','子'];
// 三合局（据第二章：申子辰水局、亥卯未木局、寅午戌火局、巳酉丑金局）与六合（子丑、寅亥、卯戌、辰酉、巳申、午未）
const SANHE = [
  { zhi:['申','子','辰'], element:'水', note:'主行移、争战' },
  { zhi:['亥','卯','未'], element:'木', note:'主交易、婚姻、和会' },
  { zhi:['寅','午','戌'], element:'火', note:'主文书、财帛之喜' },
  { zhi:['巳','酉','丑'], element:'金', note:'主阴阳淫滥、轻薄' }
];
const LIUHE = { '子':'丑','丑':'子','寅':'亥','亥':'寅','卯':'戌','戌':'卯','辰':'酉','酉':'辰','巳':'申','申':'巳','午':'未','未':'午' };
// 贵人起点（按日干，白昼顺行/夜晚逆行）：甲戊庚牛羊(丑未)、乙己鼠猴(子申)、丙丁猪鸡(亥酉)、壬癸蛇兔(巳卯)、六辛马虎(午寅)
const GUIREN_START = { 甲:['丑','未'],戊:['丑','未'],庚:['丑','未'],乙:['子','申'],己:['子','申'],
  丙:['亥','酉'],丁:['亥','酉'],壬:['巳','卯'],癸:['巳','卯'],辛:['午','寅'] };
// 五鼠遁：日干→子时天干
const WUSHU = { 甲:'甲',己:'甲',乙:'丙',庚:'丙',丙:'戊',辛:'戊',丁:'庚',壬:'庚',戊:'壬',癸:'壬' };
const zhIdx = z => ZHI.indexOf(String(z||'').replace(/时$/,''));
const gIdx = g => GAN.indexOf(String(g||'').trim());

function rel(a, b) {
  if (!a || !b) return '无';
  if (WUXING[a] === WUXING[b]) return '比和';
  if (SHENG[WUXING[a]] === WUXING[b]) return '我生';
  if (SHENG[WUXING[b]] === WUXING[a]) return '生我';
  if (KE[WUXING[a]] === WUXING[b]) return '我克';
  if (KE[WUXING[b]] === WUXING[a]) return '克我';
  return '无';
}

/**
 * 起预测式（四位）
 * @param {object} c {diFen(地分地支), yueJiangZhi(当月月将地支), hourZhi(时辰地支),
 *                     dayGan(日干), isNight(是否夜间)}
 */
export function paiShi(c = {}) {
  if (!c || typeof c !== 'object') c = {};
  const di = zhIdx(c.diFen), yj = zhIdx(c.yueJiangZhi), hr = zhIdx(c.hourZhi);
  if (di < 0 || yj < 0 || hr < 0) throw new TypeError('需提供地分、月将、时辰的地支（如 午、戌、申）');
  const dayGan = String(c.dayGan || '').trim();
  if (gIdx(dayGan) < 0) throw new TypeError('需提供日干（甲~癸）');
  // 月将加时：月将放时辰上，顺数到地分
  const yueJiang = ZHI[((yj + (di - hr)) % 12 + 12) % 12];
  // 星座：按日干定贵人起点，白昼顺/夜晚逆，数到地分
  const pair = GUIREN_START[dayGan] || ['丑','未'];
  const startZhi = pair[c.isNight ? 1 : 0];
  const dir = c.isNight ? -1 : 1;
  const step = ((di - zhIdx(startZhi)) * dir % 12 + 12) % 12;
  const shenIdx = (GUISHEN_ZHI.indexOf(startZhi) + step) % 12;
  const xingZuo = GUISHEN[shenIdx];
  // 人元：五鼠遁日上起时，从子时天干起，数到地分
  const ziGan = WUSHU[dayGan];
  const renYuan = GAN[((gIdx(ziGan) + di) % 10 + 10) % 10];
  const four = [
    { name:'人元', value:renYuan, element:WUXING[renYuan], role:'君祖元首天气客外' },
    { name:'星座', value:xingZuo, element:WUXING[GUISHEN_ZHI[shenIdx]], role:'官禄大臣父亲主' },
    { name:'月将', value:yueJiang, element:WUXING[yueJiang], role:'己身妻妾亲戚内' },
    { name:'地分', value:ZHI[di], element:WUXING[ZHI[di]], role:'子孙田宅六畜车马' },
  ];
  // 定用爻：三阴一阳取阳、三阳一阴取阴、二阴二阳取将、纯阴反阳取阳、纯阳反阴取星
  const yang = four.filter(x => ['木','火','金'].includes(x.element) || (x.name==='人元' && ['甲','丙','戊','庚','壬'].includes(x.value))).length;
  // 简化阴阳判定：以五行属性 + 地支阴阳综合（地支阳：子寅辰午申戌）
  const isYang = x => {
    if (x.name === '人元') return ['甲','丙','戊','庚','壬'].includes(x.value);
    if (x.name === '星座') return ['贵人','腾蛇','朱雀','勾陈','青龙','天空','白虎','太常'].includes(x.value); // 阳贵神
    const z = x.name === '月将' ? x.value : x.value;
    return ['子','寅','辰','午','申','戌'].includes(z);
  };
  const yangCount = four.filter(isYang).length;
  let yongYao, yongRule;
  if (yangCount === 1) { yongYao = four.find(x => !isYang(x)); yongRule = '三阴一阳，以阳为用（原文：三阴一阳以阳为用）'; }
  else if (yangCount === 3) { yongYao = four.find(x => !isYang(x)); yongRule = '三阳一阴，以阴为用（原文：三阳一阴以阴为用）'; }
  else if (yangCount === 2) { yongYao = four.find(x => x.name === '月将'); yongRule = '二阴二阳，以将为用'; }
  else if (yangCount === 0) { yongYao = four.find(isYang); yongYao = yongYao || four[0]; yongRule = '纯阴反阳，以阳为用'; }
  else { yongYao = four.find(x => x.name === '星座'); yongRule = '纯阳反阴，以星为用'; }
  // 星干/将干：按日上起时法（五鼠遁）为星座、月将配天干，使生克更精细（原文第六章）
  const ganOfZhi = z => GAN[((gIdx(ziGan) + zhIdx(z)) % 10 + 10) % 10];
  const xingZuoZhi = GUISHEN_ZHI[shenIdx];
  const starGan = ganOfZhi(xingZuoZhi);
  const jiangGan = ganOfZhi(yueJiang);
  four[1].gan = starGan; four[1].full = starGan + xingZuoZhi;
  four[2].gan = jiangGan; four[2].full = jiangGan + yueJiang;
  // 三合/六合局：看四位地支（星座、月将、地分）能否成局
  const zhiSet = [...new Set([xingZuoZhi, yueJiang, ZHI[di]])]; // 去重，避免同一六合正反列两次
  const sanhe = SANHE.map(g => {
    const hit = g.zhi.filter(z => zhiSet.includes(z));
    return { ...g, hit, complete:hit.length===3 };
  }).filter(g => g.hit.length>=2);
  const liuhe = [];
  for (let i=0;i<zhiSet.length;i++) for (let j=i+1;j<zhiSet.length;j++) {
    if (LIUHE[zhiSet[i]] === zhiSet[j]) liuhe.push([zhiSet[i], zhiSet[j]]);
  }
  const heSummary = [
    ...sanhe.map(g=>`${g.complete?'三合':'半合'}${g.element}局（${g.hit.join('')}）`),
    ...liuhe.map(p=>`六合${p.join('')}`)
  ].join('、');
  const summary = `四位（自上而下）：${four.map(x=>x.name+x.value).join('、')}。${yongRule}，用爻为${yongYao.name}「${yongYao.value}」。` + (heSummary ? `合局：${heSummary}。` : '');
  return { four, yongYao, yongRule, summary, boundary:BOUNDARY,
    starGan, jiangGan, sanhe, liuhe, heSummary,
    _detail:{ diFen:ZHI[di], yueJiangInput:yueJiang, hourZhi:ZHI[hr], dayGan, isNight:!!c.isNight, yangCount, xingZuoZhi, ziGan } };
}

/** 十二贵神所主（据第四章：星座所主与断式口诀） */
const SHEN_SUO = {
  '贵人': { element:'己丑土', main:'印信、文书、官禄、首饰、珍宝；人君大臣贤士大夫；厚重，相生为美', verse:'天乙贵人喜庆多，投知参谒事皆和，须知接引来成就，旺相相生贵客多。' },
  '腾蛇': { element:'丁巳火', main:'惊恐、怪异、勾连、虚声', verse:'' },
  '朱雀': { element:'丙午火', main:'口舌、文书、信息、火光、马惊', verse:'' },
  '六合': { element:'乙卯木', main:'和合、交易、婚姻、赏赐、酒食', verse:'六合婚姻赏赐财，酒食交易合和谐。' },
  '勾陈': { element:'戊辰土', main:'勾连、田土、狱讼、迟滞', verse:'' },
  '青龙': { element:'甲寅木', main:'财帛、官禄、喜事、大树；旺主大树，休主小树，死主无树，囚主树死', verse:'青龙富足贵人名，旺相资财喜自生，益禄官迁进人口，适逢百事尽欢荣。' },
  '天空': { element:'庚戌土', main:'小人、奴仆、僧道、坟墓、孤寒贫恶', verse:'' },
  '白虎': { element:'庚申金', main:'道路、凶丧、惊恐、血光、刀剑、军人、丧服', verse:'' },
  '太常': { element:'己未土', main:'婚姻、酒食、买卖、衣服、破财；妇人宴会', verse:'太常妇人酒食宴，婚姻口愿两相关。' },
  '玄武': { element:'壬子水', main:'盗贼、遗失、眼斜、图书、技艺、丑恶', verse:'' },
  '太阴': { element:'辛酉金', main:'阴私蔽匿、暧昧不明、好女恬静、碾磨石头沟河', verse:'' },
  '天后': { element:'癸亥水', main:'阴私、喜美、妇女之事；良家妇女', verse:'天后良家妇女名，临金婚姻嫁娶成。' }
};
/** 十二月将所主（据第五章：月将所主与断式口诀） */
const JIANG_SUO = {
  '亥': { name:'登明', main:'田宅、文书、徵召、争讼、妇人婚姻、乞索之物', note:'见金木则吉，见土主争斗，见水火主妇人病患。' },
  '戌': { name:'河魁', main:'田宅、斗讼、坟墓、孤寡、僧人、武夫、骸骨', note:'逢木主刑狱口舌，逢水主争田土，见金火稍吉。' },
  '酉': { name:'从魁', main:'阴私、口舌、女子之事', note:'囚死主阴私祸、劳病多。' },
  '申': { name:'传送', main:'道路、行人、传递、刀枪', note:'临巳午为军人辈，客途车碾患喉疮。' },
  '未': { name:'小吉', main:'酒食、婚姻、交易、妇女', note:'有气婚姻珠宝吉。' },
  '午': { name:'胜光', main:'文书、财帛、喜庆、炉灶', note:'当旺足资财，子孙富贵。' },
  '巳': { name:'太乙', main:'文书、口舌、蛇虫、炉灶', note:'为死期之说属民俗，不作确定性判断。' },
  '辰': { name:'天罡', main:'斗讼、田土、六畜、奴仆', note:'旺处家不和，六畜频伤官事多。' },
  '卯': { name:'太冲', main:'交易、婚姻、和会、门窗、车船', note:'受克损门窗，怪见虚惊贼盗伤。' },
  '寅': { name:'功曹', main:'官禄、文书、林木、猫犬', note:'有克必伤尊长。' },
  '丑': { name:'大吉', main:'田宅、坟墓、酒食、土', note:'土旺主坟墓或近丘墓。' },
  '子': { name:'神后', main:'财帛、妇女、盗贼、沟涧', note:'为水，主流动之事。' }
};
export function suoOf(shi) {
  if (!shi || !Array.isArray(shi.four)) return { known:false };
  const f = {}; for (const x of shi.four) f[x.name] = x;
  const shen = f['星座'] ? (SHEN_SUO[f['星座'].value] || null) : null;
  const jiang = f['月将'] ? (JIANG_SUO[f['月将'].value] || null) : null;
  return { known:true,
    shen: shen ? { name:f['星座'].value, ...shen } : null,
    jiang: jiang ? { name:jiang.name, zhi:f['月将'].value, ...jiang } : null,
    source:'《新编大六壬金口诀》第四章星座所主 / 第五章月将所主' };
}
/**
 * 旺衰判断（旺相休囚死，五行月令通说；原文反复以「旺相则吉、休囚死则凶」为断）
 * 当令者旺、我生者相、生我者休、克我者囚、我克者死。
 * @param {string} element 用爻五行（金木水火土）
 * @param {string} monthZhi 月支（寅卯春、巳午夏、申酉秋、亥子冬、辰戌丑未土旺）
 */
export function wangShuai(element, monthZhi) {
  const e = String(element || ''), z = String(monthZhi || '');
  const monthEl = ['寅','卯'].includes(z) ? '木' : ['巳','午'].includes(z) ? '火'
    : ['申','酉'].includes(z) ? '金' : ['亥','子'].includes(z) ? '水' : (['辰','戌','丑','未'].includes(z) ? '土' : '');
  let state;
  if (!['木','火','土','金','水'].includes(e) || !monthEl) state = '未定';
  else if (e === monthEl) state = '旺';
  else if (SHENG[monthEl] === e) state = '相';
  else if (SHENG[e] === monthEl) state = '休';
  else if (KE[monthEl] === e) state = '囚';
  else if (KE[e] === monthEl) state = '死';
  else state = '未定';
  const good = ['旺','相'].includes(state), bad = ['囚','死'].includes(state);
  return { known:state!=='未定', element:e, monthEl, monthZhi:z, state,
    note: state==='未定' ? '五行或月支无效，旺衰从略' : `用爻${e}生于${monthZhi}月（${monthEl}）为「${state}」——${good?'旺相有力':bad?'休囚无力':'平势'}`,
    source:'五行旺相休囚死通说（当令旺、我生相、生我休、克我囚、我克死）；《新编大六壬金口诀》原文以旺衰定吉凶成色' };
}

/**
 * 旬空（六十甲子旬空）：甲子旬空戌亥、甲戌旬空申酉、甲申旬空午未、
 * 甲午旬空辰巳、甲辰旬空寅卯、甲寅旬空子丑。原文：「遇空亡难成」「久病见空亡脱气，新病见空亡立愈」。
 * @param {string} dayGanZhi 日干支（如 甲子）
 * @param {string} targetZhi 要判空的支（用爻地支）
 */
export function xunKong(dayGanZhi, targetZhi) {
  const s = String(dayGanZhi || '').trim();
  const gi = s ? gIdx(s[0]) : -1, zi = s.length>1 ? zhIdx(s[1]) : -1;
  const t = zhIdx(targetZhi);
  if (gi<0 || zi<0 || t<0) return { known:false, note:'需日干支与目标地支。' };
  // 该日干支在六十甲子中的序号：干支同步递增，序 = 满足 (n%10=gi, n%12=zi)
  let n = -1;
  for (let k=0;k<60;k++){ if(k%10===gi && k%12===zi){ n=k; break; } }
  if (n<0) return { known:false, note:'日干支无效。' };
  // 所属旬的起点：n - (n%10)；该旬空亡 = 起点支+10、+11
  const start = n - (n % 10);
  const kong1 = ZHI[(zi - (n - start) + 10) % 12]; // 起点支往后数10
  const kong2 = ZHI[(zi - (n - start) + 11) % 12];
  const kongs = [kong1, kong2];
  const isKong = kongs.includes(ZHI[t]);
  return { known:true, dayGanZhi:s, kongs, targetZhi:ZHI[t], isKong,
    note: isKong ? `${s}属旬空${kongs.join('、')}，${ZHI[t]}落空——原文：遇空亡难成` : `${s}旬空${kongs.join('、')}，${ZHI[t]}不空`,
    source:'六十甲子旬空（甲子旬空戌亥等）；《新编大六壬金口诀》第九、十章「遇空亡难成」' };
}

/** 分类断事：按问事类别给出可计算的判定（据第九、十章规则） */
export function categorize(shi, category, ctx = {}) {
  if (!shi || !Array.isArray(shi.four)) return { known:false };
  const f = {}; for (const x of shi.four) f[x.name] = x;
  const yong = shi.yongYao;
  // 旺衰与旬空：原文反复以「旺相则吉、休囚死则凶」「遇空亡难成」为断
  const ws = (ctx.monthZhi && yong) ? wangShuai(yong.element, ctx.monthZhi) : null;
  const xk = (ctx.dayGanZhi && yong) ? xunKong(ctx.dayGanZhi, yong.value) : null;
  const r = (a,b) => rel(f[a] && f[a].value, f[b] && f[b].value);
  const wd = shi.dongs || [];
  const has = n => wd.some(x => x.name === n);
  const out = { known:true, category, points:[], verdict:'平', advice:[] };
  if (category === '求财') {
    // 原文：月将为财爻，旺相+主客相合必得；将克星为财动利求财；干克将/方克将求财不得
    if (r('月将','星座') === '我克') out.points.push('将克星为财动——原文：财动利求财');
    if (r('人元','月将') === '我克') out.points.push('干克将——原文：求财不得，常人破财忧病');
    if (r('地分','月将') === '我克') out.points.push('方克将——原文：钱财散失，失财后得');
    if (r('人元','月将') === '生我' || r('月将','人元') === '我生') out.points.push('将生干/主客相生——原文：求财大利');
    if (yong && ['青龙','贵人','太常','六合'].includes(f['星座'] && f['星座'].value)) out.points.push('财星（青龙/贵人/太常/六合）入式——原文：求财必利');
    const bad = r('人元','月将') === '我克' || r('地分','月将') === '我克';
    const good = has('财动') || out.points.some(x=>x.includes('财星')||x.includes('相生'));
    out.verdict = bad && good ? '先阻后得' : has('财动') ? '吉' : bad ? '凶' : good ? '吉' : '平';
    out.advice = out.verdict === '吉' ? ['财动利求财，可推进，但防暗损（原文：得财防暗损）'] : ['求财不利时先守后取，避免大额投入'];
  } else if (category === '婚姻') {
    // 原文：用爻为六合/太常/青龙/天后且旺相则顺；干方相生心意合，刑克两情疏；星将相克难白头
    if (f['星座'] && ['六合','太常','青龙','天后'].includes(f['星座'].value)) out.points.push(`用神/星座为${f['星座'].value}——原文：婚姻顺利之象`);
    if (r('人元','地分') === '生我' || r('地分','人元') === '我生') out.points.push('干方相生——原文：心意合');
    else if (['我克','克我'].includes(r('人元','地分'))) out.points.push('干方刑克——原文：两情疏');
    if (['我克','克我'].includes(r('星座','月将'))) out.points.push('星将相克——原文：夫妻不和，难以白头到老');
    out.verdict = out.points.some(x=>x.includes('相克')||x.includes('刑克')) ? '凶' : out.points.length ? '吉' : '平';
    out.advice = ['星将相克时重点沟通，别把民俗断语当定论', '相生相合也需现实经营，婚姻靠双方而非课象'];
  } else if (category === '疾病') {
    // 原文：星克干病在喉咽、星克将病非轻、将克星病在心胸难好、方克干病在目头痛；用爻旺相康健休囚有病
    if (r('星座','人元') === '我克') out.points.push('星克干——原文：病在喉咽');
    if (r('星座','月将') === '我克') out.points.push('星克将——原文：病恐亦非轻');
    if (r('月将','星座') === '我克') out.points.push('将克星——原文：病在心胸，主难好');
    if (r('地分','人元') === '我克') out.points.push('方克干——原文：病在目，主头痛头晕');
    if (yong) out.points.push(`用爻${yong.name}「${yong.value}」——按原文以用爻察病位与旺衰`);
    out.verdict = out.points.filter(x=>x.includes('原文')).length >= 2 ? '凶' : '需细断';
    out.advice = ['疾病请以医生诊断为准，民俗取象只作文化参考', '用爻休囚之说不可代替检查与治疗'];
  } else if (category === '出行') {
    // 原文：下克上出行有阻、下生上出行有利、上克下不可出行；游星子午卯申主出行
    if (r('地分','人元') === '我克') out.points.push('下克上——原文：被迫出行，出行有阻');
    if (r('地分','人元') === '我生') out.points.push('下生上——原文：自愿出行，出行有利');
    if (r('人元','地分') === '我克') out.points.push('上克下——原文：不可出行，被迫返回');
    if (yong && ['子','午','卯','申'].includes(yong.value)) out.points.push('游星（子午卯申）入式——原文：主出行、找人不见');
    out.verdict = out.points.some(x=>x.includes('有阻')||x.includes('不可')) ? '凶' : out.points.some(x=>x.includes('有利')) ? '吉' : '平';
    out.advice = ['出行以安全与现实条件为先，课象只作参考', '逢阻之象可改期或改道，不必硬行'];
  } else {
    out.known = false; out.note = '暂未支持该分类，可选：求财/婚姻/疾病/出行。';
  }
  if (out.known && ws && ws.known) {
    out.points.push(`用爻${yong.element}处${ws.monthZhi}月为「${ws.state}」——旺相有力、休囚无力`);
    if (ws.state === '囚' || ws.state === '死') out.verdict = out.verdict === '吉' ? '平' : out.verdict === '平' ? '凶' : out.verdict;
  }
  if (out.known && xk && xk.known && xk.isKong) {
    out.points.push('用爻落旬空——原文：遇空亡难成');
    out.verdict = out.verdict === '吉' ? '先成后空' : out.verdict;
  }
  // 三合/六合局：原文「四位相生或逢三合六合，求财大利」「分局相克皆主求财难成」，婚姻亦喜合
  if (out.known && (shi.sanhe || shi.liuhe) && ['求财','婚姻'].includes(category)) {
    const full = (shi.sanhe || []).some(g => g.complete);
    const half = (shi.sanhe || []).some(g => !g.complete);
    const liu = (shi.liuhe || []).length > 0;
    if (full || liu) {
      out.points.push(`${full ? '三合局成' : '六合相成'}——原文：三合六合求财/婚姻大利`);
      if (out.verdict === '平') out.verdict = '吉';
    } else if (half) {
      out.points.push('半合局——合而未全，力减');
    }
  }
  if (out.known) out.summary = `${category}：${out.points.join('；') || '四位未见明确信号'}。倾向「${out.verdict}」。`;
  out.source = '《新编大六壬金口诀》第九、十章分类预测（可计算规则部分，民俗文化层）';
  return out;
}

/** 五动断（据第三章生克关系） */
export function wuDong(shi = {}) {
  if (!shi || !Array.isArray(shi.four) || shi.four.length !== 4) return { known:false, note:'请先起预测式。' };
  const f = {}; for (const x of shi.four) f[x.name] = x;
  const r = (a,b) => rel(f[a] && f[a].value, f[b] && f[b].value);
  const renKeFang = r('人元','地分');
  const xingKeRen = r('星座','人元');
  const xingKeJiang = r('星座','月将');
  const jiangKeXing = r('月将','星座');
  const dongs = [];
  if (renKeFang === '我克') dongs.push({ name:'妻动', rule:'干克方', text:'干克方为妻动：求财不利而有损折，访人受阻、防口舌。' });
  if (xingKeRen === '我克') dongs.push({ name:'官动', rule:'星克干', text:'星克干为官动：利求官、逢禄位迁；常人有公府之事。' });
  if (xingKeJiang === '我克') dongs.push({ name:'贼动', rule:'星克将', text:'星克将为贼动：主内贼生、财物有失、谋望难成。' });
  if (jiangKeXing === '我克') dongs.push({ name:'财动', rule:'将克星', text:'将克星为财动：求财必得，但须防暗损。' });
  if (!dongs.length) dongs.push({ name:'无动', rule:'四位无上述生克', text:'四位间未见五动格局，以用爻与月将旺衰细断。' });
  const verdict = dongs.some(x=>['贼动','妻动'].includes(x.name)) ? '凶' : dongs.some(x=>['财动','官动'].includes(x.name)) ? '吉' : '平';
  const summary = `五动：${dongs.map(x=>x.name+'（'+x.rule+'）').join('、')}。综合倾向「${verdict}」。`;
  return { known:true, dongs, verdict, summary, boundary:BOUNDARY,
    source:'《新编大六壬金口诀》第三章·五动爻诵（干克方妻动、星克干官动、星克将贼动、将克星财动）' };
}

export function boundaryNote() { return BOUNDARY; }
export const Jinkoujue = { paiShi, wuDong, suoOf, categorize, wangShuai, xunKong, boundaryNote };
export default Jinkoujue;
