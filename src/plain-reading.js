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
    parts.push(`从算数看，${c.suan.duoShao.win === '主胜' ? '守的一方占优，宜稳守' : '主动的一方占优，宜进取'}。`);
    tone = c.suan.duoShao.win === '主胜' ? '偏守' : '偏进';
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
  const readings = [];
  if (inputs.qimen) readings.push({ name:'奇门', ...qimenReading(inputs.qimen) });
  if (inputs.bazi) readings.push({ name:'八字', ...yongshenReading(inputs.bazi) });
  if (inputs.taiyi) readings.push({ name:'太乙', ...taiyiReading(inputs.taiyi) });
  if (inputs.naming) readings.push({ name:'起名', ...namingReading(inputs.naming) });
  const good = readings.filter(r => r.known);
  if (!good.length) return { known:false, note:'请先起盘再生成白话解读。' };
  return {
    known:true,
    headline: good.map(r => r.headline).join('；'),
    plain: good.map(r => `【${r.name}】${r.plain}`).join('\n'),
    actions: [...new Set(good.flatMap(r => r.actions || []))],
    readings: good,
    hint:'上面的结论来自你刚起出的盘，换日期时辰会重新计算。'
  };
}

export function boundaryNote() {
  return '白话解读只把已起出的盘面结果翻译成通俗说法，不新增任何测算结论；' +
    '每条白话都能对应到具体引擎字段，术语出处见各引擎。此为民俗文化层，不构成现实决策依据。';
}

export const PlainReading = { qimenReading, yongshenReading, taiyiReading, hunyinReading, namingReading, resultCardReading, verdictBadge, overview, boundaryNote, ZHI_TIME, ZHI_FANG, WX_PLAIN };
export default PlainReading;
