/**
 * bulong-sanhe.js — 补龙·三合局判定（《协纪辨方书》卷33·利用一·论补龙，点校本）
 *
 * 【原文依据】data/classics-full.json 卷33「论补龙」：
 *   「属木则用亥卯未局，属水土则用申子辰局，属火则用寅午戌局，属金则用巳酉丑局，或印局生之亦可，龙雄带煞者宜用财局」；
 *   「龙气之衰旺全看月令，故补龙者必于三合月或临官月墓月亦作旺月」；
 *   「凡补龙全在四柱地支，盖天干气轻地支力重……三合字不必全，二字亦可」；
 *   「十二净阴龙宜用阴课，十二净阳龙宜用阳课……亥卯未木局、己酉丑金局皆阴，寅午戌火局、申子辰水局皆阳」；
 *   「以三合水局补水龙……为旺局上吉；以金局生水龙……为相局（印局）次吉；水龙用火局者为财局，龙雄带煞者……用财局」。
 *
 * 本模块只做「龙（以坐山五行近似）—四柱地支—三合局」的结构化判定，不替现场格龙（须罗盘中针实测）。
 * 民俗文化层，不构成现实决策依据。
 */

const ZHI = '子丑寅卯辰巳午未申酉戌亥'.split('');
const JU = {
  '申子辰': '水局', '亥卯未': '木局', '寅午戌': '火局', '巳酉丑': '金局'
};
const JU_ZHI = Object.keys(JU);
const YIN_JU = new Set(['亥卯未', '巳酉丑']); // 木局金局皆阴
const YANG_JU = new Set(['寅午戌', '申子辰']); // 火局水局皆阳

// 龙五行 → 各局角色（据卷33逐条，山五行近似龙五行）
const ROLE = {
  '水': { '申子辰': '旺局上吉', '巳酉丑': '印局次吉', '寅午戌': '财局', '亥卯未': '泄局凶', '辰戌丑未': '鬼煞局尤凶' },
  '土': { '申子辰': '财局上吉', '寅午戌': '印局亦吉', '巳酉丑': '泄局凶', '亥卯未': '克局凶' },
  '木': { '亥卯未': '旺局上吉', '申子辰': '印局亦吉', '巳酉丑': '煞局凶', '寅午戌': '泄局凶' },
  '火': { '寅午戌': '旺局上吉', '亥卯未': '印局吉', '巳酉丑': '财局次吉', '申子辰': '煞局凶', '辰戌丑未': '泄气亦凶' }
};
// 临官地支（各五行龙）
const LINGUAN = { '水': '亥', '土': '亥', '木': '寅', '火': '巳' };
// 月令是否作「旺月」：三合月（局中三支之月）或临官月或墓月
// 墓：水土辰、木未、火戌、金丑
const MU = { '水': '辰', '土': '辰', '木': '未', '火': '戌', '金': '丑' };

function zhiOf(pillars) {
  const out = [];
  for (const k of ['year', 'month', 'day', 'hour']) {
    const p = pillars && pillars[k];
    if (!p) continue;
    const z = p.zhi || (p.zi != null ? ZHI[p.zi] : null);
    if (z && ZHI.includes(z)) out.push({ pillar: k, zhi: z });
  }
  return out;
}

/** 判断某局在四柱地支中的成局程度 */
function juCheng(ju, zhis, monthZhi, longEl) {
  const set = new Set(zhis.map((x) => x.zhi));
  const hit = ju.split('').filter((z) => set.has(z));
  const ling = LINGUAN[longEl];
  const mu = MU[longEl];
  const monthOk = ju.split('').includes(monthZhi) || monthZhi === ling || monthZhi === mu;
  let degree;
  if (hit.length === 3) degree = '三字全（旺局成）';
  else if (hit.length === 2 && monthOk) degree = '二字且值三合/临官/墓月（可）';
  else if (hit.length === 2) degree = '二字（力薄）';
  else if (hit.length === 1 && monthOk) degree = '一字值旺月（弱）';
  else degree = '未成局';
  return { ju, name: JU[ju], hit, degree, formed: hit.length >= 2, monthOk };
}

/**
 * 三合局补龙主判。
 * @param longElement 龙/坐山五行（水/土/木/火；金龙按原文本未见专条，归土类提示）
 * @param pillars 四柱 {year:{gan,zhi},...}
 */
export function sanheBulong(longElement, pillars) {
  const zhis = zhiOf(pillars);
  if (!ROLE[longElement] || !zhis.length) {
    return { known: false, verdict: '未详', note: '龙五行或四柱地支不足，三合局从略（来龙须现场格龙）。' };
  }
  const monthZhi = (zhis.find((x) => x.pillar === 'month') || {}).zhi || '';
  const all = JU_ZHI.map((ju) => ({ ...juCheng(ju, zhis, monthZhi, longElement), role: ROLE[longElement][ju] || '' }));
  // 取成局中角色最优者
  const rank = { '旺局上吉': 6, '财局上吉': 5, '印局次吉': 4, '印局亦吉': 4, '印局吉': 4, '财局次吉': 3, '财局': 3, '泄局凶': -2, '煞局凶': -3, '克局凶': -3, '鬼煞局尤凶': -4, '泄气亦凶': -2 };
  const formed = all.filter((x) => x.formed).sort((a, b) => (rank[b.role] || 0) - (rank[a.role] || 0));
  const best = formed[0] || null;
  // 净阴净阳：阴局宜阴课（天干阴：乙丁己辛癸），阳局宜阳课（甲丙戊庚壬）
  const yinYangNote = best
    ? (YIN_JU.has(best.ju) ? '阴局，宜阴干课' : YANG_JU.has(best.ju) ? '阳局，宜阳干课' : '局不属净阴净阳')
    : '';
  let verdict = '平';
  let score = 0;
  if (best) {
    const r = rank[best.role] || 0;
    score = r;
    verdict = r >= 4 ? '吉' : r >= 3 ? '平' : '凶';
  }
  return {
    known: true, longElement, monthZhi,
    best: best ? { ju: best.ju, name: best.name, role: best.role, degree: best.degree, hit: best.hit } : null,
    all, yinYangNote, score, verdict,
    source: '《钦定协纪辨方书》卷33·利用一·论补龙（点校本）',
    note: best
      ? `${best.name}（${best.ju}）${best.role}，${best.degree}；${yinYangNote}。天干气轻、地支力重，三合字不必全、二字亦可。`
      : '四柱地支未成三合局；原文以地支补龙为本，天干补主命为辅，可参字级生克。'
  };
}

export function boundaryNote() {
  return '三合局补龙据《协纪辨方书》卷33「论补龙」，以坐山五行近似来龙五行；真实来龙须罗盘中针现场格龙，软件不作形峦判断。' +
    '各派净阴净阳取用有异，只作理气文化层参考，不构成现实决策依据。';
}

export const BulongSanhe = { sanheBulong, boundaryNote, JU, ROLE };
export default BulongSanhe;
