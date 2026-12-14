/**
 * fangwei.js — 方位择日深化（纯函数，无 DOM / 无副作用）
 *
 * 数据由 data/fangwei-tables.json 提供，前端 fetch 后通过 loadTables(tables) 注入；
 * 所有函数均可显式传入 tables（便于测试与多表替换）。
 *
 * 【边界】坐山分金、兼向与玄空飞星精确排盘涉及师承口传与三元九运元运，
 * 本模块仅做通书层面的粗判，绝不作精确玄空/分金依据。所有结论带 source 标注。
 *
 * 【考据校核·2026-12】年三煞起例已据《协纪辨方书》卷三·义例一核对：
 *   申子辰年三煞在巳午未（南）、寅午戌在亥子丑（北）、巳酉丑在寅卯辰（东）、
 *   亥卯未在申酉戌（西）——与卷三「考原：三合五行当旺之冲」口径一致，未回退。
 *   注意：本模块所谓「月三煞」是把同一三合局口诀套用于月支的通书民俗口径；
 *   《协纪》卷三「月煞」条实为「岁煞」（年支三合墓库）之别名，并非以月支起例，
 *   二者名同实异，故相关 note/source 已改诚实标注（详见 SRC.sanshaMonth）。
 */

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';

/** 模块默认持有的数据表（由 loadTables 注入） */
let DEFAULT_TABLES = null;

/** 注入/替换数据表（前端 fetch 后传入；返回所注入的表，便于链式调用） */
export function loadTables(tables) {
  if (!tables || typeof tables !== 'object') throw new TypeError('loadTables: 需传入数据表对象');
  DEFAULT_TABLES = tables;
  return DEFAULT_TABLES;
}

/** 取得本次调用使用的数据表：显式 tables > 已注入表 > 抛错提示 */
function useTables(tables) {
  const t = tables || DEFAULT_TABLES;
  if (!t || typeof t !== 'object') {
    throw new Error('尚未注入数据表，请先调用 loadTables(tables) 或向函数显式传入 tables');
  }
  return t;
}

const SRC = {
  ershisiShan: '传统罗盘二十四山/分金体系（师承口传，此为通书粗判）',
  sanshaYear: '《协纪辨方书》卷三·义例一·三煞（三合当旺之冲；申子辰煞南等）',
  // 《协纪》卷三「月煞」是岁煞（年支三合墓库）的别名，并非以月支起例；
  // 这里的「月三煞」是通书把三合口诀套到月支的民俗口径，不能冒称《协纪》原文。
  sanshaMonth: '通书民俗口径·月三煞（按三合局套用于月支；《协纪》卷三「月煞」本指年支三合墓库之岁煞，名同实异，流派有异，原文待考）',
  wuhuang: '玄空飞星·年紫白口诀（民俗简化表，流派有异；精确排盘按元运与坐向另计）',
  taisui: '《协纪辨方书》卷三·义例一·太岁（太岁方忌坐忌动土；卷三引神枢经「不可向之」）',
  suipo: '《协纪辨方书》卷三·义例一·岁破（太岁所冲之辰）',
  yuede: '《协纪辨方书》·月德（月德起例见义例月神条）',
  tiande: '《协纪辨方书》·天德（天德起例见义例月神条）',
  guiren: '天乙贵人到山到向（民俗通书说；贵人起例各派有异，《协纪》卷七考原另订阳贵/阴贵完整表，本模块仅按日课神煞命中名提示，原文待考）',
  yuepo: '月破（月支冲方；日级月破见通书，《协纪》以日支冲月建为月破日，方位「月破方」为其民俗引申，原文待考）',
  advice: '《协纪辨方书》卷十·宜忌/传统通书（流派有异，原文待考）',
  boundary: '坐山分金涉及师承口传，此为通书层面的粗判'
};

/** 从表中读取「地支 -> 值」的辅助：兼容 {地支: {dir|dirs,...}} 与 {地支: 值} 两种写法 */
function lookup(t, table, key) {
  const cell = t[table] && t[table][key];
  if (cell == null) return null;
  if (typeof cell === 'object' && !Array.isArray(cell)) {
    return {
      value: cell.value !== undefined ? cell.value : (cell.dir !== undefined ? cell.dir : cell.dirs),
      source: cell._source || cell.source || null
    };
  }
  return { value: cell, source: null };
}

/** dayInfo 中的年支/月支/日支：兼容 {ganzhi:{year/month/day:{zi}}} 与直接的 zi 数字/汉字 */
function zhiOf(unit) {
  if (unit == null) return null;
  if (typeof unit === 'string') {
    const byChar = ZHI.indexOf(unit);
    if (byChar >= 0) return unit;              // "子"
    if (/^\d+$/.test(unit)) return ZHI[Number(unit)]; // "0"
    return null;
  }
  if (typeof unit === 'object') {
    if (typeof unit.zhi === 'string') return unit.zhi;
    if (typeof unit.name === 'string' && unit.name.length >= 2) {
      const z = unit.name[1];
      if (ZHI.includes(z)) return z;
    }
    if (Number.isInteger(unit.zi)) return ZHI[unit.zi];
  }
  if (Number.isInteger(unit)) return ZHI[unit];
  return null;
}
function dayPart(dayInfo, part) {
  if (!dayInfo) return null;
  if (dayInfo.ganzhi && dayInfo.ganzhi[part] != null) return dayInfo.ganzhi[part];
  return dayInfo[part] != null ? dayInfo[part] : null;
}
/** 从 shenshaList（calculateShensha 产物 [{name/id/...}]）中提取命中名称集合 */
function hitNames(list) {
  const out = new Set();
  for (const s of Array.isArray(list) ? list : []) {
    if (!s) continue;
    if (typeof s === 'string') { out.add(s); continue; }
    if (s.name) out.add(s.name);
    if (s.id) out.add(s.id);
  }
  return out;
}

/**
 * 由方位名取二十四山列表。
 * directionName 例："正北" / "北" / "子" / "子山" / "东北"。
 * 返回 {name,zhi,tianGan,group,direction,degrees,element}[]（原表条目，不修改）。
 */
export function shanOfDirection(directionName, tables) {
  const t = useTables(tables);
  const list = Array.isArray(t.ershisiShan) ? t.ershisiShan : [];
  if (typeof directionName !== 'string') return [];
  const q = directionName.trim().replace(/山$/, '');
  if (!q) return [];
  // 方位精确匹配 / 地支匹配 / 单字方位包含（「北」亦匹配「正北/东北偏北」）
  let hit = list.filter((s) => s.direction === q || s.zhi === q || s.name === q);
  if (hit.length === 0) hit = list.filter((s) => s.direction && s.direction.includes(q));
  return hit;
}

/** 数组去重后拼成「巳午未方」显示串 */
function dirsText(v) {
  const a = Array.isArray(v) ? v : [v];
  return [...new Set(a.filter(Boolean))].join('') + '方';
}

/**
 * yearSha(tables, yearZhi, level='year')
 * 返回 {太岁方, 岁破方, 三煞方, 五黄方, 月煞方?...}，每项含 {方, 宜忌, note, source}。
 * level='month' 时附带月煞方/月破方（需第三参 monthZhi），缺省仅年级。
 */
export function yearSha(tables, yearZhi, level = 'year', monthZhi) {
  const t = useTables(tables);
  const z = typeof yearZhi === 'string' && ZHI.includes(yearZhi) ? yearZhi : zhiOf(yearZhi);
  if (!z || !ZHI.includes(z)) throw new TypeError('yearSha: 无效的年支 ' + yearZhi);
  const item = (fang, yiji, note, source) => ({ 方: fang, 宜忌: yiji, note, source });
  const ts = lookup(t, 'taisuiDirection', z);
  const sp = lookup(t, 'suipoDirection', z);
  const ss = lookup(t, 'sanshaByYear', z);
  const wh = lookup(t, 'wuhuangByYear', z);
  const out = {
    太岁方: item(ts ? ts.value : ZHI[ZHI.indexOf(z)] + '方', '忌坐、忌动土', '本年太岁所值之方，宜向不宜坐。', ts && ts.source || SRC.taisui),
    岁破方: item(sp ? sp.value : ZHI[(ZHI.indexOf(z) + 6) % 12] + '方', '忌坐、忌动土、忌迁居', '太岁对冲之方，与太岁相对。', sp && sp.source || SRC.suipo),
    三煞方: item(ss ? dirsText(ss.value) : '—', '忌坐、忌动土、忌安葬', '申子辰年煞南、寅午戌年煞北、巳酉丑年煞东、亥卯未年煞西。', ss && ss.source || SRC.sanshaYear),
    五黄方: item(wh ? wh.value : '中宫', '忌坐、忌动土、忌安床', '五黄廉贞所到之方；' + ((t.notes && t.notes.wuhuang) || '此为通表，精确排盘按元运与坐向另计。'), wh && wh.source || SRC.wuhuang)
  };
  if (level === 'month') {
    const mz = typeof monthZhi === 'string' && ZHI.includes(monthZhi) ? monthZhi : zhiOf(monthZhi);
    if (mz && ZHI.includes(mz)) {
      const ms = lookup(t, 'sanshaByMonth', mz);
      const po = ZHI[(ZHI.indexOf(mz) + 6) % 12] + '方';
      out.月煞方 = item(ms ? dirsText(ms.value) : '—', '忌坐、月内忌动土', '通书民俗口径：按月建三合局起月三煞（申子辰月煞南等）；《协纪》卷三「月煞」本指年支三合墓库之岁煞，与此名同实异。', ms && ms.source || SRC.sanshaMonth);
      out.月破方 = item(po, '忌坐、忌动土', '月支所冲之方。', SRC.yuepo);
    }
  }
  return out;
}

/**
 * monthSha(tables, monthZhi) → 月三煞/月五黄（若有）/月破方
 */
export function monthSha(tables, monthZhi) {
  const t = useTables(tables);
  const z = typeof monthZhi === 'string' && ZHI.includes(monthZhi) ? monthZhi : zhiOf(monthZhi);
  if (!z || !ZHI.includes(z)) throw new TypeError('monthSha: 无效的月支 ' + monthZhi);
  const item = (fang, yiji, note, source) => ({ 方: fang, 宜忌: yiji, note, source });
  const ms = lookup(t, 'sanshaByMonth', z);
  const out = {
    月三煞方: item(ms ? dirsText(ms.value) : '—', '忌坐、月内忌动土', '通书民俗口径：按月建三合局起月三煞（申子辰月煞南等）；《协纪》卷三「月煞」本指年支三合墓库之岁煞，与此名同实异。', ms && ms.source || SRC.sanshaMonth),
    月破方: item(ZHI[(ZHI.indexOf(z) + 6) % 12] + '方', '忌坐、忌动土', '月支所冲之方。', SRC.yuepo)
  };
  if (t.wuhuangByMonth && t.wuhuangByMonth[z]) {
    const mw = lookup(t, 'wuhuangByMonth', z);
    out.月五黄方 = item(mw ? mw.value : '—', '忌坐、忌动土', '月五黄（如表提供）；' + SRC.wuhuang, mw && mw.source || SRC.wuhuang);
  }
  return out;
}

/** 解析「子山午向」→ {shan:'子', xiang:'午'}；兼容「子山」「坐子向午」 */
export function parseZuoshan(text) {
  if (typeof text !== 'string') return { shan: null, xiang: null };
  const Z = '子丑寅卯辰巳午未申酉戌亥';
  // 「子山午向」= 坐子山、朝午向（山在前、向后缀于第二支）
  let m = text.match(new RegExp('^\\s*坐?\\s*([' + Z + '])\\s*山\\s*([' + Z + '])\\s*向\\s*$'));
  if (m) return { shan: m[1], xiang: m[2] };
  // 「坐子向午」「子向午」
  m = text.match(new RegExp('^\\s*坐?\\s*([' + Z + '])\\s*向\\s*([' + Z + '])\\s*$'));
  if (m) return { shan: m[1], xiang: m[2] };
  m = text.match(new RegExp('^\\s*([' + Z + '])\\s*山\\s*$'));
  return { shan: m ? m[1] : null, xiang: null };
}

/** 取某煞条目中的地支/方位值数组 */
function entryDirs(cell) {
  if (!cell) return [];
  const v = cell.value !== undefined ? cell.value : (cell.dirs !== undefined ? cell.dirs : cell.dir);
  return Array.isArray(v) ? v : (v ? [v] : []);
}

/**
 * evaluateZuoshan(tables, zuoshan, dayInfo, shenshaList)
 * 坐山与日课配合评估：年三煞/月三煞/五黄/太岁/岁破 + 日德月德/贵人到山到向。
 * 返回 {verdict:'吉/凶/中性/大凶', score, points:[{rule,verdict,note,source}], summary}
 */
export function evaluateZuoshan(tables, zuoshan, dayInfo, shenshaList = []) {
  const t = useTables(tables);
  const { shan, xiang } = parseZuoshan(zuoshan);
  if (!shan) throw new TypeError('evaluateZuoshan: 无法解析坐山 ' + zuoshan);

  const yearZhi = zhiOf(dayPart(dayInfo, 'year')) || '子';
  const monthZhi = zhiOf(dayPart(dayInfo, 'month')) || yearZhi;
  const dayZhi = zhiOf(dayPart(dayInfo, 'day'));
  const hits = hitNames(shenshaList);

  const points = [];
  const push = (rule, verdict, note, source) => points.push({ rule, verdict, note, source });
  let score = 60; // 基准分（中性）
  const zi = ZHI.indexOf(shan);

  // 1) 年三煞：坐山犯其支 → 大凶
  const ss = lookup(t, 'sanshaByYear', yearZhi);
  const ssDirs = entryDirs(ss);
  if (ssDirs.includes(shan)) {
    score -= 30;
    push('坐山犯年三煞', '凶', `坐${shan}山落在${yearZhi}年三煞方（${dirsText(ssDirs)}），忌坐忌动土。`, ss && ss.source || SRC.sanshaYear);
  } else {
    push('坐山避年三煞', '吉', `坐${shan}山未犯${yearZhi}年三煞方（${dirsText(ssDirs)}）。`, ss && ss.source || SRC.sanshaYear);
  }

  // 2) 月三煞
  const ms = lookup(t, 'sanshaByMonth', monthZhi);
  const msDirs = entryDirs(ms);
  if (msDirs.includes(shan)) {
    score -= 15;
    push('坐山犯月三煞', '凶', `坐${shan}山落在${monthZhi}月三煞方（${dirsText(msDirs)}）。`, ms && ms.source || SRC.sanshaMonth);
  } else if (msDirs.length) {
    push('坐山避月三煞', '吉', `坐${shan}山未犯${monthZhi}月三煞方（${dirsText(msDirs)}）。`, ms && ms.source || SRC.sanshaMonth);
  }

  // 3) 五黄（年通表）；中宫无坐向可犯，仅作提示
  const wh = lookup(t, 'wuhuangByYear', yearZhi);
  const whDir = wh ? wh.value : null;
  if (whDir && whDir !== '中宫' && (whDir.includes(shan) || shanOfDirection(whDir, t).some((s) => s.zhi === shan))) {
    score -= 20;
    push('坐山犯五黄', '凶', `${yearZhi}年五黄在${whDir}方，坐${shan}山犯之；` + ((t.notes && t.notes.wuhuang) || '精确排盘按元运另计。'), wh && wh.source || SRC.wuhuang);
  } else {
    push('五黄方', '中性', `${yearZhi}年五黄在${whDir || '中宫'}方，坐${shan}山未见明显相犯（通表粗判）。`, wh && wh.source || SRC.wuhuang);
  }

  // 4) 太岁 / 岁破：太岁方以地支方位表述，岁破为对冲支
  const ts = lookup(t, 'taisuiDirection', yearZhi);
  const tsDir = ts ? ts.value : ZHI[zi] + '方';
  if (tsDir && (tsDir.includes(shan) || ZHI.indexOf(shan) === ZHI.indexOf(yearZhi))) {
    score -= 15;
    push('坐山犯太岁', '凶', `坐${shan}山犯${yearZhi}年太岁方（${tsDir}）。`, ts && ts.source || SRC.taisui);
  }
  const sp = lookup(t, 'suipoDirection', yearZhi);
  const spDir = sp ? sp.value : ZHI[(zi + 6) % 12] + '方';
  if (spDir && (spDir.includes(shan) || shan === ZHI[(ZHI.indexOf(yearZhi) + 6) % 12])) {
    score -= 15;
    push('坐山犯岁破', '凶', `坐${shan}山犯${yearZhi}年岁破方（${spDir}）。`, sp && sp.source || SRC.suipo);
  }
  if (!points.some((p) => p.rule === '坐山犯太岁')) push('坐山避太岁岁破', '吉', `坐${shan}山未直接犯${yearZhi}年太岁（${tsDir}）或岁破（${spDir}）。`, SRC.taisui);

  // 5) 吉神到山到向（以 shenshaList 命中名为准）
  const DE = ['月德', '月德合', '天德', '天德合', '岁德', '岁德合'];
  const GUI = ['天乙贵人', '贵人'];
  const deHit = DE.find((n) => hits.has(n));
  const guiHit = GUI.find((n) => hits.has(n));
  if (deHit) {
    score += 10;
    push('德神到山到向', '吉', `日课得${deHit}，可解诸凶，坐向皆宜。`, DE.indexOf(deHit) >= 2 ? SRC.tiande : SRC.yuede);
  }
  if (guiHit) {
    score += 8;
    push('贵人到山到向', '吉', `日课得${guiHit}（以日干起贵人，到山到向为吉）。`, SRC.guiren);
  }
  // 6) 凶煞叠见则加重
  const badHits = ['月破', '日破', '受死', '十恶大败', '杨公忌'].filter((n) => hits.has(n));
  if (badHits.length) {
    score -= 8 * badHits.length;
    push('日课凶煞叠见', '凶', `日课见${badHits.join('、')}，方位之吉亦减。`, SRC.advice);
  }
  if (dayZhi && dayZhi === ZHI[(ZHI.indexOf(monthZhi) + 6) % 12]) {
    score -= 5;
    push('日辰月破', '凶', `日支${dayZhi}冲月建${monthZhi}（月破日），百事忌。`, SRC.yuepo);
  }

  score = Math.max(0, Math.min(100, score));
  const verdict = score <= 20 ? '大凶' : score < 50 ? '凶' : score >= 75 ? '吉' : '中性';
  const summary = `坐${shan}山${xiang ? '向' + xiang : ''}：${verdict}（${score}分）。` +
    (points.filter((p) => p.verdict === '凶').length
      ? '犯忌：' + points.filter((p) => p.verdict === '凶').map((p) => p.rule).join('、') + '。'
      : '未见明显方位冲煞。') + SRC.boundary + '。';

  return { verdict, score, points, summary, zuoshan: { shan, xiang }, source: SRC.boundary };
}

/**
 * directionAdvice(tables, dayInfo, affair) → 该日该事项的方位宜忌建议（宜向/忌向）
 * 返回 {affair, yiXiang:[{方,方向,宜忌,note,source}], jiXiang:[...], summary, source}
 */
export function directionAdvice(tables, dayInfo, affair) {
  const t = useTables(tables);
  const yearZhi = zhiOf(dayPart(dayInfo, 'year')) || '子';
  const monthZhi = zhiOf(dayPart(dayInfo, 'month')) || yearZhi;
  const dayZhi = zhiOf(dayPart(dayInfo, 'day'));
  const ys = yearSha(t, yearZhi, 'month', monthZhi);
  const yi = [], ji = [];

  // 忌向：太岁、岁破、三煞、五黄、月破之方
  const taboo = [
    ['太岁', ys.太岁方], ['岁破', ys.岁破方], ['年三煞', ys.三煞方],
    ['五黄', ys.五黄方], ['月三煞', ys.月煞方], ['月破', ys.月破方]
  ].filter((x) => x[1]);
  for (const [name, e] of taboo) {
    ji.push({ 方: e.方, 事项: name, 宜忌: '忌向', note: `${name}：${e.note}`, source: e.source });
  }
  // 宜向：取与忌方对冲、且非凶方者（以地支方位对冲近似）
  const badDirs = new Set(taboo.map(([, e]) => e.方).filter(Boolean));
  const allDirs = ['正北', '东北', '正东', '东南', '正南', '西南', '正西', '西北'];
  const opp = { '正北': '正南', '正南': '正北', '东北': '西南', '西南': '东北', '正东': '正西', '正西': '正东', '东南': '西北', '西北': '东南' };
  for (const d of allDirs) {
    if (!badDirs.has(d) && !badDirs.has(opp[d]) && !ji.some((x) => x.方 === d)) {
      yi.push({ 方: d, 事项: affair || '通用', 宜忌: '宜向', note: `该方未犯${yearZhi}年太岁/岁破/三煞/五黄，可作为候选向（通书粗判）。`, source: SRC.advice });
    }
  }
  const scope = typeof affair === 'string' ? affair : (affair && affair.name) || '通用';
  const summary = `${scope}方位建议：宜向 ${yi.map((x) => x.方).join('、') || '无特别吉方'}；忌向 ${ji.map((x) => x.方).join('、') || '无'}。` +
    (dayZhi ? `（日支${dayZhi}）` : '') + SRC.boundary + '。';
  return { affair: scope, yiXiang: yi, jiXiang: ji, summary, source: SRC.advice };
}

export const Fangwei = {
  loadTables, shanOfDirection, yearSha, monthSha, parseZuoshan, evaluateZuoshan, directionAdvice
};
export default Fangwei;
