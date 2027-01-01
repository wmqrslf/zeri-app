/**
 * plain-reading.js — 白话解读层：把术数结果翻译成普通人看得懂、用得上的话
 *
 * 设计原则（用户要求）：
 * - 通俗易懂：不用术语堆术语，每句都是人话
 * - 判词合理：结论必须来自实际引擎结果，不臆造、不加免责套话
 * - 可操作：给出"该怎么做"（方向、时间、行动倾向）
 * - 不重复免责：边界只在 boundaryNote 一处，判词里不反复说
 *
 * 纯函数，无 DOM。输入各引擎输出，输出 { headline, plain, actions, details, tone }。
 */

// 地支→现代时间（与 plain-terms 同口径，内联避免循环依赖）
const ZHI_TIME = { '子':'晚上11点–凌晨1点','丑':'凌晨1–3点','寅':'凌晨3–5点','卯':'早上5–7点','辰':'上午7–9点','巳':'上午9–11点','午':'中午11点–下午1点','未':'下午1–3点','申':'下午3–5点','酉':'下午5–7点','戌':'晚上7–9点','亥':'晚上9–11点' };
// 地支→方位
const ZHI_FANG = { '子':'正北','丑':'东北偏北','寅':'东北','卯':'正东','辰':'东南','巳':'东南偏南','午':'正南','未':'西南','申':'西南偏西','酉':'正西','戌':'西北','亥':'西北偏北' };
// 八卦→方位
const GUA_FANG = { '乾':'西北','坎':'正北','艮':'东北','震':'正东','巽':'东南','离':'正南','坤':'西南','兑':'正西' };
// 五行→白话
const WX_PLAIN = { '金':'果断、收敛的事','木':'生长、计划的事','水':'流动、沟通的事','火':'行动、宣传的事','土':'稳定、落地的事' };

/** 奇门盘 → 白话解读 */
export function qimenReading(pan = {}) {
  if (!pan || !pan.dun) return { known:false, note:'还没有起出奇门盘。' };
  const parts = [];
  const actions = [];
  let tone = '中性';

  // 五不遇时：明确的不利信号
  if (pan.wuBuYu && pan.wuBuYu.hit) {
    parts.push('这个时辰叫「五不遇时」，传统上认为容易事与愿违，重要大事建议换个时辰。');
    tone = '偏谨慎';
    actions.push('重要决定避开此时辰，改选其他时间');
  }
  // 三奇入墓：不利
  if (pan.sanQiRuMu && pan.sanQiRuMu.hit) {
    parts.push('有「三奇入墓」的情形，意思是好力量被压住了，事情推进会费点劲。');
    tone = '偏谨慎';
  }
  // 典籍置闰判定
  const zr = pan.classic && pan.classic.zhirun;
  if (zr && zr.known) {
    parts.push(`按《奇门遁甲统宗》起局，当前是「${zr.state}」：符头${zr.superDays >= 0 ? '超前' : '落后'}节气${Math.abs(zr.superDays)}天，局数取的是${zr.state.includes('置闰') ? '闰局' : '正局'}。`);
  }
  // 吉方：从九宫/八门里提可用方位（取八门中的开休生）
  const fang = [];
  const men = pan.八门;
  if (Array.isArray(men)) {
    for (const m of men) {
      const n = (m && (m.name || m.门)) || '';
      if (['开门','休门','生门'].includes(n) && m.gong != null) {
        fang.push(`${GUA_FANG[['乾','坎','艮','震','中','兑','坤','离','巽'][m.gong-1]] || ''}方（${n}）`);
      }
    }
  }
  if (fang.length) actions.push('有利方位：' + fang.slice(0,3).join('、'));
  if (!parts.length) parts.push(`起出${pan.dun}${pan.ju}局，盘面没有明显的冲克信号，按常规推进即可。`);
  if (tone === '中性' && pan.patterns && pan.patterns.length) {
    parts.push(`盘中有${pan.patterns.length}个格局，细节可展开看「格局精断」。`);
  }
  return {
    known:true, tone,
    verdict: tone === '偏谨慎' ? '不宜' : '可用',
    verdictKind: tone === '偏谨慎' ? 'caution' : 'good',
    headline: tone === '偏谨慎' ? '这个时辰不太顺，建议避开或谨慎' : '这个时辰可以用，按计划推进',
    plain: parts.join(''),
    actions,
    source:'奇门盘实时结果（五不遇/三奇入墓/典籍置闰/八门）'
  };
}

/** 八字喜用 → 白话解读（这个命局适合补什么） */
export function yongshenReading(info = {}) {
  if (!info || typeof info !== 'object') info = {};
  const ys = Array.isArray(info.yongshen) ? info.yongshen : [];
  if (!ys.length) return { known:false, note:'还没有排八字喜用。' };
  const plain = `这个命局适合补：${ys.map(w => WX_PLAIN[w] || w).join('、')}。` +
    (Array.isArray(info.jishen) && info.jishen.length ? `要少碰的是：${info.jishen.join('、')}相关的事。` : '');
  return {
    known:true, tone:'参考',
    verdict:'参考', verdictKind:'neutral',
    headline:'你的命局喜用',
    plain,
    actions: ys.map(w => `日常多选「${WX_PLAIN[w] || w}」相关的事，比如择日、取名、选方向时往这方面靠`),
    source:'八字喜用（zaoming 精推 + 穷通宝鉴调候）'
  };
}

/** 太乙典籍起局 → 白话解读 */
export function taiyiReading(pan = {}) {
  const c = pan && pan.classic;
  if (!c || !c.row) return { known:false, note:'还没有起出太乙盘。' };
  const parts = [`按《太乙金镜式经》起局，这是${c.dun}遁第${c.ju}局，太乙落在第${c.row.taibiGong}宫。`];
  const actions = [];
  let tone = '中性';
  if (c.he && c.he.known) {
    parts.push(`主客算的配合是「${c.he.he === '和' ? '阴阳和，事情顺' : '阴阳不和，容易有阻力'}」。`);
    if (c.he.benefit && c.he.benefit !== '未分') {
      parts.push(`这一局对${c.he.benefit === '客' ? '主动的一方（客）' : '被动的一方（主）'}更有利。`);
    }
  }
  if (c.suan && c.suan.duoShao && c.suan.duoShao.win !== '未分') {
    const win = c.suan.duoShao.win; // 主败=客方占优，主胜=主方占优
    parts.push(`从算数看，${win === '主胜' ? '守的一方占优，宜稳守' : '主动的一方占优，宜进取'}。`);
    tone = win === '主胜' ? '偏守' : '偏进';
  }
  if (c.geju && c.geju.patterns && c.geju.patterns.length) {
    parts.push(`盘上有${c.geju.patterns.map(p=>p.name).join('、')}的格局，属于需要留意的信号。`);
  }
  if (c.zhuke && c.zhuke.neiWai && c.zhuke.neiWai.known) {
    parts.push(`太乙在${c.zhuke.neiWai.type}，传统上助${c.zhuke.neiWai.aid === '客' ? '主动的一方' : '守的一方'}。`);
  }
  if (c.mishuGeju && c.mishuGeju.patterns && c.mishuGeju.patterns.length) {
    parts.push(`《太乙秘书》逐局将宫显示：${c.mishuGeju.patterns.map(p=>p.name).join('、')}。`);
  }
  if (c.suan && c.suan.suoZhu && c.suan.suoZhu.zhuFull && c.suan.suoZhu.keFull) {
    parts.push('主客算皆十六以上，将吏卒俱备，传统视为诸事吉。');
  }
  if (c.suan && c.suan.wuYin && c.suan.wuYin.known) {
    parts.push(`按卷六五音占，主算${c.suan.wuYin.suan}得「${c.suan.wuYin.wuyin}」，${c.suan.wuYin.zhan || '有变'}。`);
  }
  if (tone === '偏进') actions.push('适合主动推进、先出手');
  if (tone === '偏守') actions.push('适合稳守、后发制人，不宜冒进');
  return {
    known:true, tone,
    verdict: tone === '偏进' ? '进取' : tone === '偏守' ? '稳守' : '平稳',
    verdictKind: tone === '偏进' || tone === '偏守' ? 'good' : 'neutral',
    headline: tone === '偏进' ? '主动的一方占优，可以进取' : tone === '偏守' ? '守的一方占优，宜稳守' : '盘面平稳，按常规推进',
    plain: parts.join(''),
    actions,
    source:'太乙典籍起局（阴阳和否 + 算数多少 + 格局）'
  };
}

/** 合婚结果 → 白话（两人合不合、好在哪、注意什么） */
export function hunyinReading(input = {}) {
  const r = input && typeof input === 'object' ? input : {};
  const total = Number(r.totalScore);
  const grade = String(r.grade || '');
  const parts = [];
  let tone = '中性';
  if (grade === '吉' || total >= 78) { parts.push('两人整体很合'); tone = '吉'; }
  else if (grade === '凶' || total <= 48) { parts.push('两人有些地方要磨合'); tone = '谨慎'; }
  else parts.push('两人属于中等偏稳的组合');

  const items = Array.isArray(r.items) ? r.items : [];
  // 与前端 hyVerdictKind 口径统一：锚定「吉」避免「不吉」误判；不用单字冲/克（「无冲无克」会误判）
  const good = items.filter(x => /大吉|^吉$|宜|上等|中上/.test(String(x.verdict || '')));
  const bad = items.filter(x => /凶|忌|恶|下等|中下/.test(String(x.verdict || '')));
  if (good.length) parts.push(`${good.length}项配合得好`);
  if (bad.length) parts.push(`${bad.length}项需要留意`);
  if (r.yongshen && Array.isArray(r.yongshen.yongshen) && r.yongshen.yongshen.length) {
    parts.push(`命局喜用是${r.yongshen.yongshen.join('、')}，日常往这方面靠更有助`);
  }
  if (r.fallback) parts.push('（当前是简化评分，只作粗略参考）');

  const actions = [];
  if (bad.length) actions.push('重点看那几项需要留意的维度，明白分歧在哪，比看总分更有用');
  if (tone === '吉') actions.push('合婚只是民俗参考，相处之道仍要看现实沟通');
  return {
    known: true, tone,
    verdict: tone === '吉' ? '吉' : tone === '谨慎' ? '需磨合' : '平',
    verdictKind: tone === '吉' ? 'good' : tone === '谨慎' ? 'caution' : 'neutral',
    headline: parts.join('，') + '。',
    plain: Number.isFinite(total) ? `综合 ${total} 分，分越高代表传统口径越合；分数只作文化层参考。` : '',
    actions,
    source:'合婚引擎结果（总分/等级/分项/喜用）'
  };
}

/** 起名结果 → 白话（这名字好不好、为什么、该怎么选） */
export function namingReading(r = {}) {
  if (!r || !r.name) return { known:false, note:'还没有分析名字。' };
  const sc = r.scores || {};
  const total = Number(sc.total);
  const parts = [];
  let tone = '中性';
  if (r.verdict === '吉' || total >= 78) { parts.push('这个名字整体不错'); tone = '吉'; }
  else if (r.verdict === '凶' || total <= 48) { parts.push('这个名字有几处需要留意'); tone = '谨慎'; }
  else parts.push('这个名字中规中矩');

  // 五行补益：最普通人关心的"补不补命"
  if (r.wuxing) {
    if (r.wuxing.match === '吉') parts.push('用字五行正好补上命局喜用');
    else if (r.wuxing.match === '需调和') parts.push('用字五行和喜用有些偏离');
    const src = Array.isArray(r.wuxing.nameElements) && r.wuxing.nameElements.every(e => e.source === '康熙字典');
    if (src) parts.push('（五行按康熙字典取）');
  }
  // 三才：顺不顺
  if (r.sane && r.sane.verdict === '需调和') parts.push('三才配合略有相克');
  else if (r.sane && r.sane.verdict === '吉') parts.push('三才顺遂');
  // 五格是否算得出
  if (!r._wugeDetail) parts.push('笔画未收录，五格没能精确算，分数仅供参考');
  // 音义
  if (r.yinyi && r.yinyi.tone && r.yinyi.tone.verdict === '需调和') parts.push('读起来声调略拗口');

  const actions = [];
  if (tone === '谨慎') actions.push('可以换几个字再算，优先选康熙笔画齐全、五行补喜用的字');
  if (r.wuxing && r.wuxing.match !== '吉') actions.push('取名时优先挑五行补命局喜用的字');
  if (!r._wugeDetail) actions.push('换用康熙笔画表内的常用字，五格才能精确计算');

  return {
    known: true, tone,
    verdict: r.verdict || (tone === '吉' ? '吉' : tone === '谨慎' ? '慎用' : '平'),
    verdictKind: tone === '吉' ? 'good' : tone === '谨慎' ? 'caution' : 'neutral',
    headline: parts.join('，').replace('，（','（') + '。',
    plain: Number.isFinite(total) ? `综合 ${total} 分（五格 ${sc.wuge ?? '—'}、三才 ${sc.sanHe ?? '—'}、五行 ${sc.wuxing ?? '—'}、音义 ${sc.yinyi ?? '—'}），分数只在这批名字之间比较。` : '',
    actions,
    source:'起名引擎结果（康熙笔画/五行 + 五格 + 三才 + 音义）'
  };
}

/** 候择日卡片 → 一句话白话（普通人一眼看懂"这日子好不好、为什么"） */
export function resultCardReading(r = {}) {
  if (!r || typeof r !== 'object') r = {};
  const grade = String(r.grade || '');
  const score = Number(r.score);
  const packs = Array.isArray(r.packResults) ? r.packResults : [];
  // 与前端 verdictKind 同口径：锚定「吉」避免把「不吉」误判为好
  const good = packs.filter(p => /大吉|^吉$|宜|吉神/.test(String(p.verdict || ''))).length;
  const bad = packs.filter(p => /忌|凶|恶/.test(String(p.verdict || ''))).length;
  const parts = [];
  let tone = '中性';
  if (grade === '吉' || score >= 72) { parts.push('这是个好日子'); tone = '吉'; }
  else if (grade === '慎用' || grade === '凶') { parts.push('这天要谨慎'); tone = '谨慎'; }
  else parts.push('这天中性，不算好也不算坏');
  if (good > bad && good > 0) parts.push(`${good}个流派都看好`);
  else if (bad > good && bad > 0) parts.push(`${bad}个流派有保留意见`);
  if (r.zaoming && r.zaoming.verdict === '吉') parts.push('而且补益命主');
  if (r.multi && r.multi.conflicts && r.multi.conflicts.length) parts.push('但两位命主有冲突');
  return {
    known: true, tone,
    verdict: grade || (tone === '吉' ? '吉' : tone === '谨慎' ? '慎用' : '平'),
    verdictKind: tone === '吉' ? 'good' : tone === '谨慎' ? 'caution' : 'neutral',
    headline: parts.join('，') + '。',
    plain: score >= 0 && Number.isFinite(score) ? `综合分 ${score} 分（分数越高越好，仅供这批候选之间互相比较）。` : '',
    hint: '点开看各流派的依据；拿不准时优先选分数高、多个流派都看好的日子。'
  };
}

/**
 * 完整解读：断语 + 前因（从哪些已算出的信号推出）+ 后果（意味着什么）+ 建设性建议（具体可操作）。
 * 只翻译已算出的结果，不新增测算；无数据的维度不写、不臆造。
 * @param {string} module 模块名（qimen/taiyi/liuyao/meihua/naming/hunyin/xiaoliuren/bazi）
 * @param {object} input 该引擎的输出对象
 * @returns {{known:boolean, verdict:string, why:string[], how:string, advice:string[], note:string}}
 */
export function deepReading(module, input) {
  const out = { known:false, verdict:'', why:[], how:'', advice:[], note:'' };
  const d = input && typeof input === 'object' ? input : {};

  if (module === 'jinkoujue') {
    if (!d.four || !d.yongYao) return out;
    out.known = true;
    // 未选问事分类时，仍按五动/旺衰/旬空/合局给出明确倾向，不说「课式已立/需细断」
    if (!d.verdict) {
      const dn = (Array.isArray(d.dongs) ? d.dongs : []).map(x=>x.name).join('、');
      const goodSig = /财动|官动|三合|六合|为「旺」|为「相」/.test(dn + (d.heSummary||'') + (d.points||[]).join(''));
      const badSig = /妻动|贼动|落空|为「囚」|为「死」/.test(dn + (d.points||[]).join(''));
      out.verdict = goodSig && badSig ? '吉中有阻' : goodSig ? '偏吉' : badSig ? '偏凶' : '平势可参';
    } else {
      out.verdict = d.verdict;
    }
    out.why.push(`四位：${d.four.map(x=>x.name+x.value).join('、')}——金口诀预测式`);
    out.why.push(`定用爻：${d.yongRule}，用爻为${d.yongYao.name}「${d.yongYao.value}」`);
    if (Array.isArray(d.dongs)) out.why.push(`五动判：${d.dongs.map(x=>x.name+'（'+x.rule+'）').join('、')}——按四位五行生克推出`);
    if (d.heSummary) out.why.push(`四位合局：${d.heSummary}——原文以三合六合论吉`);
    if (d.starGan && d.jiangGan) out.why.push(`星座、月将配天干为「${d.starGan}」「${d.jiangGan}」，生克更精细`);
    if (d.points) for (const p of d.points) {
      if (/落空|遇空亡/.test(p)) out.why.push(p);
      else if (/三合局|六合相成|半合局/.test(p)) out.why.push(p);
      else if (/为「旺」|为「相」|为「休」|为「囚」|为「死」/.test(p)) out.why.push(p.split('——')[0]); // 去掉通用尾巴，避免"死"却说"旺相有力"
    }
    out.how = /吉中有阻/.test(out.verdict) ? '有利有阻，推进时先避开五动与旬空所示的不利环节，再顺财官之象行事'
      : /吉/.test(out.verdict) ? '民俗口径此课财官得力、合局有助，所问之事倾向顺遂'
      : /凶/.test(out.verdict) ? '民俗口径此课见克害或落空，所问之事易有阻滞，宜缓图或改法'
      : '四位生克无突出偏颇，属平稳之象：按常规推进，不冒进也不必回避';
    const dnTxt = (Array.isArray(d.dongs) ? d.dongs : []).map(x=>x.name).join('、');
    const adv = [];
    if (/贼动/.test(dnTxt)) adv.push('课见贼动：合作与财物往来先核实身份、留书面凭据，防暗损');
    else if (/妻动/.test(dnTxt)) adv.push('课见妻动：求财与交涉留余地，先谈清权责再推进');
    else if (/官动/.test(dnTxt)) adv.push('课见官动：求职、报批、赴任可主动推进，按规矩走流程');
    else if (/财动/.test(dnTxt)) adv.push('课见财动：求财有利，但防「得财防暗损」，到账前不先垫资');
    if ((d.points||[]).some(p=>/落空|遇空亡/.test(p))) adv.push('用爻落旬空：所问事宜缓一拍或换时辰再起，别急着定局');
    if ((d.points||[]).some(p=>/为「囚」|为「死」/.test(p))) adv.push('用爻休囚无力：先补资源与人手，条件齐了再动');
    adv.push(adv.length ? '以上按四位生克与五动给出，落入现实仍以可核实条件为准' : '四位平稳无偏：按原计划推进，不额外加码也不必回避');
    out.advice = adv;
  } else if (module === 'bazi') {
    if (!d.ganzhi || !d.dayMaster) return out;
    out.known = true;
    const ysTxt = Array.isArray(d.yongshen) ? d.yongshen.join('、') : '';
    const thTxt = d.tiaohou && d.tiaohou.known && Array.isArray(d.tiaohou.yongshen) ? d.tiaohou.yongshen.join('、') : '';
    out.verdict = ysTxt ? `喜用${ysTxt}` : `${d.dayMaster}日主`;
    const g = d.ganzhi;
    out.why.push(`四柱：${[g.year, g.month, g.day, g.hour].filter(Boolean).map(x=>x.name).join('、')}——以日主「${d.dayMaster}」为中心`);
    if (d.monthEl) out.why.push(`月令「${d.monthEl}」，得令与否看${d.deLing || '日主旺衰'}`);
    if (Array.isArray(d.yongshen) && d.yongshen.length) out.why.push(`喜用取「${d.yongshen.join('、')}」——补益与取名择日往此方向靠`);
    if (d.yongshenDetail && d.yongshenDetail.note) out.why.push(`喜用说明：${d.yongshenDetail.note}`);
    if (Array.isArray(d.daYun) && d.daYun.length) out.why.push(`大运已排${d.daYun.length}步，可看不同阶段的运势走向`);
    if (d.naYin) out.why.push(`纳音${typeof d.naYin === 'object' ? JSON.stringify(d.naYin).slice(0,40) : d.naYin}，用于合婚等五行参考`);
    if (d.tiaohou && d.tiaohou.known) out.why.push(`《穷通宝鉴》调候要用「${(d.tiaohou.yongshen||[]).join('、')}」——${d.tiaohou.note || '按日主生月取调候用神'}`);
    out.how = `日主「${d.dayMaster}」${d.monthEl ? '生于'+d.monthEl+'月' : ''}${ysTxt ? '，五行补益宜取'+ysTxt : ''}${thTxt ? '；按《穷通宝鉴》调候尚需'+thTxt : ''}——取名、择日、选方位往此方向靠更相契，属先天气质结构而非固定命运`;
    out.advice = [
      ysTxt ? `取名、择日、选方位优先往「${ysTxt}」五行方向靠` : '取名、择日、选方位以日主喜用为准',
      thTxt ? `调候需「${thTxt}」：起居、行事与重要安排可适当补此二行以顺时节` : '结合月令与日主旺衰定补益重点',
      d.monthEl ? `生于${d.monthEl}月，起居与重要安排顺当月气令，避免逆令硬冲；大运若已排则按当前运看阶段侧重` : '结合月令与日主旺衰定补益重点'
    ];
  } else if (module === 'liuren') {
    if (!d.siKe || !d.sanChuan) return out;
    out.known = true;
    const ke = d.keShi || {};
    const chuan = d.sanChuan || {};
    const kn = String(ke.name || '');
    const keVerdictMap = {
      '伏吟':'静守为宜', '反吟':'动荡宜慎', '元首':'顺势可进', '重审':'审慎后动',
      '知一':'择一而行', '涉害':'涉险缓图', '遥克':'以静制动', '昴星':'谨防暗昧',
      '别责':'借力而成', '八专':'事多反复', '贼克':'先辨主客', '比用':'择类取用'
    };
    const rawV = ke.verdict || (d.result && d.result.verdict) || '';
    out.verdict = (!rawV || /需细断|^课式/.test(rawV)) ? (keVerdictMap[kn] || `课式${kn || '未定'}`) : rawV;
    if (ke.name) out.why.push(`课式「${ke.name}」——四课三传取用的核心结论`);
    if (ke.note) out.why.push(`取用说明：${ke.note}`);
    if (d.yuejiang) out.why.push(`月将「${d.yuejiang.jiang || ''}」加时，定四课三传`);
    if (chuan['初']) out.why.push(`三传初「${chuan['初']}」、中「${chuan['中'] || '—'}」、末「${chuan['末'] || '—'}」——示事情起承转合`);
    const course = chuan['初'] && chuan['末'] ? `三传自「${chuan['初']}」至「${chuan['末']}」示事情起落` : '';
    out.how = /静守|以静制动/.test(out.verdict) ? `课式主静，${course}；不宜冒进，守成待时而动`
      : /动荡|反复|涉险|暗昧|宜慎|审慎|缓图/.test(out.verdict) ? `课式多反复，${course}；先核实条件、留余地，不急于定局`
      : /吉|宜/.test(out.verdict) ? `课式民俗口径倾向顺遂，${course}；可顺势推进`
      : /凶|忌/.test(out.verdict) ? `课式民俗口径倾向有阻，${course}；宜改期或调整做法`
      : `${course}；按课式「${kn || '取用'}」的取象推进，先落实可控条件再观后续变化`;
    out.advice = /伏吟|静守|以静制动/.test(out.verdict)
      ? ['课主静守：先守现有盘子，不新开战线，待时机动了再跟进', `三传自「${chuan['初']||'—'}」到「${chuan['末']||'—'}」，把初传所示的事先做实`]
      : /反吟|动荡|反复|涉险|宜慎/.test(out.verdict)
      ? ['课主反复：签约、投入前把退路与备选方案写清，不一次押满', '先核实对方与条件是否前后一致，再决定进或退']
      : [`按课式「${kn||'取用'}」顺势推进，先落实初传「${chuan['初']||'—'}」对应的第一步`, `末传「${chuan['末']||'—'}」示收束方向，提前安排后续衔接`];
  } else if (module === 'qimen') {
    if (!d.dun) return out;
    out.known = true;
    out.verdict = d.wuBuYu && d.wuBuYu.hit ? '不宜大事' : (d.patterns && d.patterns.length ? '吉凶参半' : '可用');
    if (d.wuBuYu && d.wuBuYu.hit) out.why.push('时干克日干，构成「五不遇时」——传统认为此时办事容易事与愿违');
    if (d.sanQiRuMu && d.sanQiRuMu.hit) out.why.push('三奇入墓，有利力量被收住，推进会费力');
    if (d.classic && d.classic.zhirun && d.classic.zhirun.known) out.why.push(`局数按《奇门统宗》取${d.classic.zhirun.state}（符头${d.classic.zhirun.superDays >= 0 ? '超前' : '落后'}${Math.abs(d.classic.zhirun.superDays)}天）——起局有据`);
    if (d.patterns && d.patterns.length) {
      const good = d.patterns.filter(p=>/吉格/.test(String(p.type||'')));
      const bad = d.patterns.filter(p=>/凶格/.test(String(p.type||'')));
      out.why.push(`盘中${d.patterns.length}个格局：吉格${good.length}个（${good.slice(0,3).map(p=>p.name).join('、')||'无'}）${bad.length ? `、凶格${bad.length}个（${bad.slice(0,3).map(p=>p.name).join('、')}）` : ''}——吉凶性质据此细看`);
      if (bad.length) out.why.push(`凶格提示：${bad[0].judge || bad[0].name}`);
    }
    if (d.八门 && Array.isArray(d.八门)) {
      const fang = d.八门.filter(m=>['开门','休门','生门'].includes(m.name||m.门)).map(m=>m.gong);
      if (fang.length) out.why.push(`八门中开/休/生三吉门落第${fang.join('、')}宫——可用方位`);
    }
    if (d.shiganSummary) out.why.push(d.shiganSummary);
    if (d.directionSummary) out.why.push(d.directionSummary);
    out.how = out.verdict === '不宜大事' ? '重要决定此时推进容易反复，宜改期' : out.verdict === '吉凶参半' ? `整体可行，但吉格与凶格并存（${d.patterns ? d.patterns.filter(p=>/凶格/.test(String(p.type||''))).length : 0}个凶格需留意），要挑对方向和时机` : '盘面无重大冲克，可按常规推进';
    out.advice = out.verdict === '不宜大事' ? ['把签约、开业、出行等大事挪到别的时辰', '若必须此时办，先做准备和沟通，不做最终决定'] : ['优先用开、休、生三门对应的方位办事', '动手前把关键条件和人先落实，别只靠时机'];
    if (d.classic && d.classic.zhirun) out.note = '局数依典籍置闰/超接法校正，非随意取局。';
  } else if (module === 'taiyi') {
    const c = d.classic; if (!c || !c.row) return out;
    out.known = true;
    const win = c.suan && c.suan.duoShao && c.suan.duoShao.win;
    // 卷六「多少」win 取值为 主败/主胜/未分：主败=客方占优(宜进取)，主胜=主方占优(宜稳守)
    out.verdict = win === '主败' || win === '客胜' ? '宜主动进取' : win === '主胜' ? '宜稳守' : '平稳';
    if (c.he && c.he.known) out.why.push(`主客算「${c.he.he === '和' ? '阴阳和' : '阴阳不和'}」——${c.he.he === '和' ? '配合顺' : '容易有阻力'}`);
    if (d.zhuSuan && d.keSuan) out.why.push(`主算${d.zhuSuan.value}（${d.zhuSuan.verdict}）、客算${d.keSuan.value}（${d.keSuan.verdict}）——主客算值已起`);
    if (d.taiyiGong) out.why.push(`太乙落第${d.taiyiGong}宫`);
    if (win && win !== '未分') out.why.push(`卷六算数多少判为「${win}」——这是主客胜负的直接依据`);
    if (c.mishuGeju && c.mishuGeju.patterns && c.mishuGeju.patterns.length) out.why.push(`《太乙秘书》逐局将宫：${c.mishuGeju.patterns.map(p=>p.name).join('、')}`);
    if (c.suan && c.suan.wuYin && c.suan.wuYin.known) out.why.push(`卷六五音：主算得「${c.suan.wuYin.wuyin}」`);
    if (c.suan && c.suan.suoZhu && c.suan.suoZhu.zhuFull && c.suan.suoZhu.keFull) out.why.push('主客算皆十六以上，将吏卒俱备，传统视为诸事吉');
    if (c.geju && c.geju.patterns && c.geju.patterns.length) out.why.push(`盘中见「${c.geju.patterns.map(x=>x.name).join('、')}」格局，是需要留意的信号`);
    if (c.zhuke && c.zhuke.neiWai && c.zhuke.neiWai.known) out.why.push(`主客相关·内外宫：${c.zhuke.neiWai.note}`);
    out.how = out.verdict === '宜主动进取' ? '主动方（先出手、求变的一方）占优，局势利于推进' : out.verdict === '宜稳守' ? '守方（后发、守成的一方）占优，贸然冒进不利' : '主客力量接近，宜守常规、不偏激';
    out.advice = out.verdict === '宜主动进取' ? ['先手布局、主动沟通、把握时间窗口', '把最有把握的一步放在前面，用势头带动后面的事'] : out.verdict === '宜稳守' ? ['先稳住基本面，等对方或环境先动再应对', '不急于表态或投入，保留余地'] : ['维持现状、按部就班', '把精力放在准备和观察上，不做大的方向切换'];
  } else if (module === 'liuyao') {
    if (!d.verdict) return out;
    out.known = true;
    out.verdict = d.verdict;
    const y = d.yongShen || {};
    if (y.name) out.why.push(`以「${y.name}」为用神——这是按所问之事取的核心符号`);
    if (y.verdict) out.why.push(`用神状态：${y.verdict}`);
    if (y.relations && y.relations.known) out.why.push(`元神${y.relations.yuan}（${y.relations.yuanState}）、忌神${y.relations.ji}（${y.relations.jiState}）——生扶与克害同看`);
    if (d.shiYing && d.detail && d.detail.text) out.why.push('世应关系与动爻生克已并入综合判定');
    if (d.timeline) {
      const tl = ['start','develop','turn','result'].map(k=>d.timeline[k]).filter(Boolean);
      if (tl.length) out.why.push(`事态起承转合：${tl.join(' → ')}`);
    }
    if (d.yingqi && d.yingqi.known && d.yingqi.rules && d.yingqi.rules.length) {
      out.why.push(`《增删卜易》应期：${d.yingqi.rules.map(r=>r.name + '（' + (r.zhi||[]).join('、') + '）').join('、')}——文化层时间参考`);
    }
    out.how = /吉/.test(d.verdict) ? '用神得力，所问之事民俗口径倾向顺遂' : /凶/.test(d.verdict) ? '用神受制，所问之事民俗口径倾向多阻' : '吉凶不显，事情走向未定';
    const yv = String(y.verdict || '');
    const vRow = y.fushen || null;
    const la = [];
    if (vRow) la.push(`用神「${y.name}」不上本卦，伏于「${vRow.fuYao || '飞神'}」之下${String(vRow.note||'').includes('飞来克伏') ? '且飞来克伏' : ''}：先别投入，待用神透出或飞神受制再议`);
    else if (/不上卦/.test(yv)) la.push(`用神「${y.name}」不上本卦：先确认所问之事对应的落点，暂缓投入，待条件明确或财爻透出再议`);
    const shiQin = (d.naJia || []).find(x => x.shi || x.isShi);
    if (shiQin && /兄弟/.test(String(shiQin.liuQin || ''))) la.push('兄弟持世为劫财之神：涉及分利、合伙先写清权责，不垫资、不口头约定');
    if (d.yingqi && d.yingqi.rules && d.yingqi.rules.length) la.push(`应期看「${d.yingqi.rules[0].name}」，把关键动作排在对应地支时段前后，别抢在条件未齐时动手`);
    if (!la.length) la.push(/吉/.test(d.verdict) ? `用神「${y.name||'—'}」得力：先把最有把握的一步落实，同时留一个备用方案` : `用神「${y.name||'—'}」受制：暂缓重要投入，先补人、财或时机上缺失的一环`);
    out.advice = la.slice(0,3);
  } else if (module === 'meihua') {
    if (!d.verdict) return out;
    out.known = true;
    out.verdict = d.verdict;
    const t = d.tiYong || {};
    if (t.ti) out.why.push(`体卦「${t.ti}」（${t.tiElement || '—'}）代表自己/主体，用卦「${t.yong || '—'}」（${t.yongElement || '—'}）代表外界/事情`);
    if (d.hu && d.hu.name) out.why.push(`互卦「${d.hu.name}」示过程，变卦「${(d.bian && d.bian.name) || '—'}」示结果`);
    if (t.relation) out.why.push(`体用关系为「${t.relation}」——这是梅花定吉凶的核心依据`);
    if (d.changingYao) out.why.push(`动在第${d.changingYao}爻，吉凶应期据此推移`);
    if (d.yaoCi) out.why.push(`动爻爻辞「${d.yaoCi.yaoName}：${d.yaoCi.yaoText}」——原典据此爻断吉凶`);
    if (d.qiYingqi && d.qiYingqi.known && d.qiYingqi.items && d.qiYingqi.items.length) {
      out.why.push(`卦气应期：${d.qiYingqi.items.map(x=>x.layer + '「' + x.gu + '」' + x.relation + '→' + x.speed).join('、')}——生体之卦定迟速`);
    }
    if (d.yingqi) out.why.push(`应期参考：${d.yingqi}`);
    out.how = /吉/.test(d.verdict) ? '体用配合得宜，事情民俗口径倾向顺' : /凶/.test(d.verdict) ? '体用相悖，事情民俗口径倾向有阻' : '体用平势，无大冲克也无突出助力；按常规推进，待动爻与应期所示的时机再作调整';
    out.advice = /吉/.test(d.verdict) ? ['抓住动爻所示的时间窗口推进', '先做自己能掌控的部分，外界配合自然跟上'] : ['先调整自身（体），再看待外界（用）是否转机', '等到应期所示的时间再行动，避免硬冲'];
  } else if (module === 'naming') {
    if (!d.name) return out;
    out.known = true;
    out.verdict = d.verdict || (d.scores && d.scores.total >= 78 ? '吉' : '平');
    if (d._wugeDetail) out.why.push('五格按康熙笔画计算，数理吉凶已逐格核对');
    if (d.wuxing && d.wuxing.match === '吉') out.why.push('用字五行补上命局喜用，取名以命择日思路相合');
    else if (d.wuxing && d.wuxing.match === '需调和') out.why.push('用字五行与喜用有偏离，补益打折');
    if (d.scores) out.why.push(`五格${d.scores.wuge ?? '—'}、三才${d.scores.sanHe ?? '—'}、五行${d.scores.wuxing ?? '—'}、音义${d.scores.yinyi ?? '—'}分，综合${d.scores.total ?? '—'}分`);
    if (d.sane) out.why.push(`三才「${d.sane.verdict}」：${d.sane.config || '天人地五行组合'}`);
    if (d.yinyi && d.yinyi.tone) out.why.push(`音韵「${d.yinyi.tone.verdict}」：${d.yinyi.tone.note || ''}`);
    out.how = /吉/.test(out.verdict) ? '这个名字在康熙笔画、五行补益、音义上整体相合' : '名字可用，但在某些维度还有改进空间';
    out.advice = [];
    if (!d._wugeDetail) out.advice.push('换用康熙笔画表内的字，五格才能精确计算');
    if (d.wuxing && d.wuxing.match !== '吉') out.advice.push('优先挑五行补命局喜用的字重取');
    if (d.yinyi && d.yinyi.tone && d.yinyi.tone.verdict === '需调和') out.advice.push('避开三字同调，换成平仄相间的组合');
    if (!out.advice.length) out.advice.push('这个名字可用，日常按喜用方向行事即可');
  } else if (module === 'hunyin') {
    if (!Number.isFinite(Number(d.totalScore))) return out;
    out.known = true;
    out.verdict = d.grade || (Number(d.totalScore) >= 78 ? '吉' : '平');
    const items = Array.isArray(d.items) ? d.items : [];
    const good = items.filter(x=>/大吉|^吉$|宜|上等|中上/.test(String(x.verdict||'')));
    const bad = items.filter(x=>/凶|忌|恶|下等|中下/.test(String(x.verdict||'')));
    out.why.push(`合婚综合分 ${d.totalScore} 分（各维度加权）`);
    if (good.length) out.why.push(`${good.length}项配合得好（${good.slice(0,2).map(x=>x.title||'分项').join('、')}）`);
    if (bad.length) out.why.push(`${bad.length}项需要留意（${bad.slice(0,2).map(x=>x.title||'分项').join('、')}）——这是拉低总分的主因`);
    out.how = Number(d.totalScore) >= 78 ? '传统口径两人相合度高' : Number(d.totalScore) <= 48 ? '传统口径两人分歧较明显' : '整体中等，有合有需磨合之处';
    out.advice = bad.length ? [`重点沟通「${(bad[0].title||'分歧项')}」对应的现实问题——比分数字更有用`, '把民俗结论当作话题引子，真正看相处中的沟通与分工'] : ['相处之道仍要看现实沟通，合婚只是民俗参考'];
  } else if (module === 'xiaoliuren') {
    if (!d.chain || !d.verdict) return out;
    out.known = true;
    out.verdict = d.verdict;
    out.why.push(`三宫依次为 ${d.chain.join(' → ')}（月上起日、日上起时顺数所得）`);
    if (d.dayGod && d.hourGod) out.why.push(`日宫主事体（${d.dayGod.name}），时宫主去向（${d.hourGod.name}）——吉凶按两宫合看`);
    if (d.combo) out.why.push(`日加时断语：${d.combo}`);
    if (d.finalGod && d.finalGod.numbers && d.finalGod.numbers.length) out.why.push(`应期数理主 ${d.finalGod.numbers.join('、')}`);
    out.how = /吉/.test(d.verdict) ? `三宫落「${d.chain.join('→')}」，民俗口径此事倾向顺遂，可顺势推进`
      : /凶|赤口|空亡|留连/.test(d.verdict) ? `三宫落「${d.chain.join('→')}」，民俗口径此事易有反复或口舌，宜缓一步并先核实`
      : `三宫落「${d.chain.join('→')}」，属不急不滞之象：按原计划稳走，遇阻再调整，不贸然加码`;
    const v = String(d.verdict || '');
    out.advice = /大安/.test(v) ? ['落大安：稳守慢行，按既定节奏办，不急于求变']
      : /速喜/.test(v) ? ['落速喜：时机偏快，有把握就尽早办，别反复斟酌错过窗口']
      : /赤口/.test(v) ? ['落赤口：慎言防口舌，重要沟通留文字记录、避开争执']
      : /小吉/.test(v) ? ['落小吉：和顺可成，借熟人或既有关系推进更省力']
      : /空亡/.test(v) ? ['落空亡：此事易落空或延宕，先补信息或改期再起']
      : /留连/.test(v) ? ['落留连：事多牵缠拖延，主动定节点催办，别被动等']
      : ['三宫已定：按时宫所示去向安排下一步，应期数理只作大致参考'];
  } else if (module === 'day') {
    // 择日候选日：grade/score 来自规则包综合，packResults 为各流派判词，keyShensha 为关键神煞
    if (!d.date && !d.grade) return out;
    out.known = true;
    out.verdict = d.grade || (Number(d.score) >= 72 ? '吉' : Number(d.score) <= 48 ? '凶' : '平');
    const packs = Array.isArray(d.packResults) ? d.packResults : [];
    const good = packs.filter(p=>/大吉|^吉$|宜|吉神/.test(String(p.verdict||'')));
    const bad = packs.filter(p=>/凶|忌|恶/.test(String(p.verdict||'')));
    if (Number.isFinite(Number(d.score))) out.why.push(`规则包综合分 ${d.score}——多流派加权的结果`);
    if (good.length) out.why.push(`${good.length}个流派判宜/吉（${good.slice(0,3).map(p=>p.packName||p.name||'—').join('、')}）`);
    if (bad.length) out.why.push(`${bad.length}个流派有保留意见`);
    if (Array.isArray(d.keyShensha) && d.keyShensha.length) out.why.push(`关键神煞：${d.keyShensha.slice(0,4).join('、')}——吉凶信号已计入`);
    if (d.zaoming && d.zaoming.verdict === '吉') out.why.push('日课补益命主喜用——造命加分');
    if (d.multi && Array.isArray(d.multi.conflicts) && d.multi.conflicts.length) out.why.push(`双命合择有${d.multi.conflicts.length}处冲突——已降等`);
    if (Array.isArray(d.monthSha) && d.monthSha.length) {
      const gh = d.monthSha.filter(x=>x.auspicious==='吉').map(x=>x.name);
      const bh = d.monthSha.filter(x=>x.auspicious==='凶').map(x=>x.name);
      if (bh.length) out.why.push(`协纪月神日神犯凶：${bh.join('、')}——官修义例避忌提示（未计入分数）`);
      if (gh.length) out.why.push(`协纪月神日神得吉：${gh.join('、')}——官修义例吉辰（未计入分数）`);
    }
    out.how = /吉/.test(out.verdict) ? '此日民俗口径判宜，适合办所选事项' : /凶|慎用/.test(out.verdict) ? '此日有不利信号，重要事项宜另择' : '此日中性，可用但无突出助力';
    const mBad = Array.isArray(d.monthSha) ? d.monthSha.filter(x=>x.auspicious==='凶').map(x=>x.name) : [];
    const cAdv = [];
    if (bad.length && good.length) cAdv.push(`流派分歧：${bad.length}个有保留、${good.length}个判宜，先看分歧是否落在你所办之事上`);
    else if (bad.length) cAdv.push(`有${bad.length}个流派持保留意见，此日重要事项宜另择或缩小范围`);
    if (mBad.length) cAdv.push(`协纪月神日神犯「${mBad.slice(0,3).join('、')}」，若涉及远行、嫁娶、开市等宜避开`);
    if (Array.isArray(d.keyShensha) && d.keyShensha.length) cAdv.push(`关键神煞「${d.keyShensha.slice(0,3).join('、')}」与所办事项对照，触及者优先规避`);
    if (d.multi && Array.isArray(d.multi.conflicts) && d.multi.conflicts.length) cAdv.push(`双命合择有${d.multi.conflicts.length}处冲突，另一半的忌讳需一并核对`);
    cAdv.push('候选日之间可横向比较，分数只在同一批内参考');
    out.advice = cAdv;
  } else if (module === 'ziwei') {
    if (!d.mingGong) return out;
    out.known = true;
    const ps = Array.isArray(d.patterns) ? d.patterns : [];
    const hua = d.hua && typeof d.hua === 'object' ? d.hua : {};
    const juName = d.wuxingJu && typeof d.wuxingJu === 'object' ? (d.wuxingJu.name || '') : (d.wuxingJu || '');
    const mgZhi = d.mingGong.zhi || '';
    const mgStars = (Array.isArray(d.stars) ? d.stars : [])
      .filter(s => s && s.gong === '命宫').map(s => s.name).join('、');
    out.verdict = ps.length ? (ps[0].verdict || `${ps[0].name}格`) : (mgStars ? `${mgStars}坐命` : `${mgZhi}宫立命`);
    out.why.push(`命宫在${mgZhi || '—'}宫，坐${mgStars || '主星'}，${juName || '五行局'}——格局起点`);
    const mgBright = (Array.isArray(d.stars) ? d.stars : []).filter(s=>s.gong==='命宫' && s.brightness).map(s=>`${s.name}「${s.brightness}」`);
    if (mgBright.length) out.why.push(`命宫主星亮度：${mgBright.join('、')}（令东来庙旺平陷表；入庙不一定吉、失陷不一定凶，须合宫位四化同看）`);
    if (ps.length) out.why.push(`主星格局：${ps.slice(0,3).map(p=>p.name + '（' + (p.verdict||'') + '）').join('、')}——据《斗数骨髓赋》可定者`);
    if (Object.keys(hua).length) out.why.push(`四化：${Object.entries(hua).map(([k,v])=>k + (typeof v === 'string' ? v : (v && v.star ? v.star : ''))).join('、')}——天干带动的变化`);
    if (d.auxStars && typeof d.auxStars === 'object') {
      const keys = Object.keys(d.auxStars);
      const gm = d.auxStars['天马'] && d.auxStars['天马'].zhi;
      out.why.push(`按《紫微斗数全书》卷二安出${keys.length}颗辅佐煞化星${gm ? '，天马在' + gm + '宫' : ''}——主星之外的细节参照`);
    }
    if (d.summary) out.why.push(String(d.summary).slice(0,90));
    out.how = /吉|上等/.test(out.verdict) ? `命宫${mgStars || '主星'}得${juName || '本局'}之势，民俗口径倾向顺遂，可顺势布局`
      : /凶|下等/.test(out.verdict) ? `命宫${mgStars || '主星'}逢${out.verdict}，民俗口径提示有阻，宜先稳基础再求进`
      : `以${mgStars || '主星'}定基调，${juName || '本局'}配合四化与${Object.keys(d.auxStars||{}).length}颗辅星细化；先按命宫特质取长避短，再合三方四正与运限看阶段重心`;
    const huaStr = Object.keys(hua).length ? Object.entries(hua).map(([k,v])=>k+(typeof v==='string'?v:(v&&v.star||''))).join('、') : '';
    out.advice = [
      mgStars ? `命宫坐${mgStars}：按此星特质取长避短，${juName || '本局'}定行事基调` : `命宫在${mgZhi||'—'}宫：先据此宫定位行事基调`,
      huaStr ? `四化「${huaStr}」标出十年与流年的变化点，重点留意化禄、化忌所落之宫` : '四化未定，先以主星与辅星为参照',
      `辅星${Object.keys(d.auxStars||{}).length}颗已安，可对照天马等星看迁移与行动力，再合三方四正与运限定阶段重点`
    ];
  } else if (module === 'dream') {
    if (!d.symbols || !d.overall) return out;
    out.known = true;
    const themeTxt = Array.isArray(d.themes) && d.themes.length ? d.themes.map(t=>t.name||t).join('、') : '';
    const imgTxt = Array.isArray(d.symbols) && d.symbols.length ? d.symbols.map(s=>s.image).join('、') : '';
    out.verdict = d.overall.verdict || d.overall.tone || (themeTxt ? `${themeTxt}之梦` : (imgTxt ? `梦${imgTxt}` : '意象之梦'));
    if (imgTxt) out.why.push(`梦中意象：${imgTxt}——按传统取象与心理双层解读`);
    if (themeTxt) out.why.push(`主题：${themeTxt}`);
    if (d.overall && d.overall.summary) out.why.push(String(d.overall.summary).slice(0,90));
    if (d.dream && d.dream.text) out.why.push(`所梦：「${d.dream.text}」`);
    out.how = imgTxt ? `梦见「${imgTxt}」${themeTxt ? '，落在'+themeTxt+'主题上' : ''}：民俗取象常作象征提示，心理层多映照近期的压力、期待或未留意的事；把它当作一次自我提醒，对照现实里最挂心的事看看即可`
      : '梦境是情绪与记忆的折射，对照近期最挂心的事看看即可';
    out.advice = Array.isArray(d.advice) && d.advice.length ? d.advice.slice(0,3).map(a=>typeof a==='string'?a:(a.text||'')) : ['把梦境当情绪信号，关注现实中的压力与期待'];
  } else if (module === 'nianYun') {
    // 全年运程结果（nian-yun.js）：只翻译已算出的流年总论与逐月涉及面，不新增结论
    if (!d.liuNian || !Array.isArray(d.months)) return out;
    out.known = true;
    const ln = d.liuNian;
    out.verdict = `${d.year}年${ln.gz}全年基调「${ln.verdict}」`;
    const why = [];
    why.push(`流年${ln.gz}（纳音${ln.nayin}），干为日主之${ln.shiShen}，五行属${ln.wx}，于喜用为「${ln.yong}」`);
    if (ln.zhiTaiSui) why.push('命局年支值太岁（本命年），传统宜稳不宜进');
    if (ln.chongTaiSui) why.push('命局有支冲太岁，传统宜守不宜攻');
    if (Array.isArray(ln.rel) && ln.rel.length) why.push('与命局地支' + ln.rel.map(x => x.rel.note).join('、'));
    if (d.daYun) why.push(`虚岁${d.daYun.xuAge}，当前大运${d.daYun.ganzhi}（${d.daYun.age}岁起，十年基调于喜用「${d.daYun.yong}」）`);
    const best = [...d.months].sort((a, b) => b.score - a.score)[0];
    const worst = [...d.months].sort((a, b) => a.score - b.score)[0];
    if (best) why.push(`最旺为${best.gz}月（${best.verdict}），最需谨慎为${worst.gz}月（${worst.verdict}）`);
    out.why = why;
    const cautions = (d.months || []).filter(m => Array.isArray(m.domains) && m.domains.some(x => x.state === '注意' || x.state === '谨慎'));
    out.how = `全年十二节气月按十神、合冲刑害与月令喜忌分布起伏${cautions.length ? `，其中${cautions.length}个月有涉及面警示，需按领域提前留意` : '，各月无突出警示'}；此判词为传统取象提示而非确定性预测`;
    const adv = [];
    if (best) adv.push(`重要推进尽量安排在${best.gz}月前后`);
    if (worst && (worst.verdict === '凶' || worst.verdict === '慎')) adv.push(`重大决定与签约避开${worst.gz}月`);
    if (ln.zhiTaiSui) adv.push('值太岁之年行事以稳为主，忌大额冒险投资');
    if (ln.chongTaiSui) adv.push('冲太岁之年主动求变好过被动受冲，出行健康多留意');
    const domainsHit = [...new Set((d.months || []).flatMap(m => (m.domains || []).filter(x => x.state === '注意' || x.state === '谨慎').map(x => x.name)))];
    if (domainsHit.length) adv.push(`全年需重点留意领域：${domainsHit.join('、')}（详见逐月注意事项与解决办法）`);
    adv.push('涉及面判词属民俗文化层提示，非医疗/法律/投资建议，重大决定请综合现实条件');
    out.advice = adv;
    out.verdictKind = ln.verdict === '吉' ? 'good' : ln.verdict === '慎' ? 'caution' : 'neutral';
    out.note = '全年运程为子平民俗文化层结构化推演，评分权重为本模块口径，各派细则有异，不构成现实决策依据。';
  } else {
    return out;
  }
  // 统一生成详细白话判词：判词 + 最关键的两条前因 + 后果，直接给结论不绕弯
  // 判词只取实质前因，滤掉「原文待考/流派有异/不构成现实决策」等口径尾巴
  const keyWhy = (out.why || []).filter(s => s && !/原文待考|流派有异|不构成现实决策|不作吉凶定论/.test(String(s)))
    .slice(0, 2).map(s => String(s).replace(/——.*$/, '').trim());

  const stmt = [`判词：${out.verdict}`];
  if (keyWhy.length) stmt.push(keyWhy.join('；'));
  if (out.how) stmt.push(String(out.how).replace(/。$/, ''));
  out.statement = (stmt.join('。') + '。').replace(/undefined/g, '—').replace(/。+/g, '。');
  out.note = out.note || '以上前因后果只翻译已算出的信号，不新增测算；具体决策请结合现实条件。';
  return out;
}

/** 统一判词徽章：把任一 reading 的 verdict 渲染成醒目的 HTML 片段（供前端各结果页复用） */
export function verdictBadge(rd) {
  if (!rd || !rd.known || !rd.verdict) return '';
  const kind = rd.verdictKind || 'neutral';
  const label = { good:'倾向有利', caution:'需要留意', bad:'不宜', neutral:'参考' }[kind] || '参考';
  return `<span class="verdict-badge verdict-badge--${kind}"><b>${String(rd.verdict)}</b><small>${label}</small></span>`;
}

/** 统一入口：把多个引擎结果合成一段"今天这事怎么看"的白话 */
export function overview(inputs = {}) {
  if (!inputs || typeof inputs !== 'object') inputs = {};
  // 用 deepReading 四段式汇总所有已起出的盘；每个模块传入 {input, ctx}
  const defs = [
    ['奇门','qimen'], ['大六壬','liuren'], ['太乙','taiyi'], ['六爻','liuyao'],
    ['梅花','meihua'], ['八字命盘','bazi'], ['起名','naming'], ['合婚','hunyin'],
    ['小六壬','xiaoliuren'], ['金口诀','jinkoujue'], ['紫微','ziwei'], ['梦境','dream'],
    ['全年运程','nianYun']
  ];
  const readings = [];
  for (const [name, mod] of defs) {
    const entry = inputs[mod];
    if (!entry) continue;
    // 兼容直接传结果与传 {input, ctx} 两种形式
    const raw = entry && entry.input ? entry.input : entry;
    const ctx = (entry && entry.ctx) || {};
    const input = Object.keys(ctx).length ? Object.assign({}, raw, ctx) : raw;
    const r = deepReading(mod, input);
    if (r.known) {
      if (!r.why.length) r.why.push('盘面无突出的吉凶信号，按常规看待');
      readings.push({ name, ...r });
    }
  }
  const good = readings.filter(r => r.known);
  if (!good.length) return { known:false, note:'请先起盘再生成白话解读。' };
  return {
    known:true,
    headline: good.map(r => `【${r.name}】${r.statement || ('判词：' + r.verdict)}`).join('；'),
    plain: good.map(r => `【${r.name}】为什么：${r.why.join('；') || '—'}。意味着：${r.how}`).join('\n'),
    actions: [...new Set(good.flatMap(r => r.advice || []))],
    readings: good,
    hint:'上面的结论来自你刚起出的盘，换日期时辰会重新计算。'
  };
}

export function boundaryNote() {
  return '白话解读只把已起出的盘面结果翻译成通俗说法，不新增任何测算结论；' +
    '每条白话都能对应到具体引擎字段，术语出处见各引擎。此为民俗文化层，不构成现实决策依据。';
}

export const PlainReading = { qimenReading, yongshenReading, taiyiReading, hunyinReading, namingReading, resultCardReading, deepReading, verdictBadge, overview, boundaryNote, ZHI_TIME, ZHI_FANG, WX_PLAIN };
export default PlainReading;
