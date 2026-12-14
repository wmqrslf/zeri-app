/**
 * xuankong.js — 玄空飞星精确排盘（纯函数 ESM，无 DOM / 无副作用）
 *
 * 文化层模块：按主流「玄空大卦/飞星派」下卦排法，由坐向 + 元运排出
 * 运盘、山盘、向盘九宫飞星，并判断旺山旺向 / 上山下水 / 双星到山到向 /
 * 零神正神等格局；是 fenjin-tables.json 中简化旺山旺向表的精确替代，
 * 供专业用户选用。已附简化替卦兼向排盘（通表替星）：替卦口诀各派差异极大，
 * 本模块按『兼向隔位替星』简化，精确替卦须师承，不宣称权威。
 * 【起例依据·诚实标注】本模块起例据玄空飞星派三元九运与洛书九宫口诀体系，
 * 不冒充官修典籍原文：《协纪辨方书》卷二本原二所载为「大/小游年变卦」，与
 * 玄空飞星下卦排法并非同一体系。玄空飞星起例各派（大卦/飞星/替卦）口诀互异，
 * 原文待考、不编页码；此处按文化层通表整理，不作实战施工依据。
 *
 * 数据由 data/xuankong-tables.json 提供，前端 fetch 后通过 loadTables(tables)
 * 注入；所有函数均可显式传入 tables（便于测试与多表替换）。
 *
 * 排盘算法（主流下卦，五大步骤）：
 *  1. 运盘：运数入中宫，沿洛书轨迹 中→乾→兑→艮→离→坎→坤→震→巽→中 顺飞九宫。
 *  2. 分山向：取坐山宫、向首宫在运盘上的星数，作为山盘/向盘的入中星。
 *  3. 顺逆：以坐山/朝向本身的元龙阴阳定飞星方向——阳顺飞、阴逆飞。
 *     例：坐子（天元阳）顺飞、坐午（天元阴）逆飞；入中星只提供起点星号。
 *     顺飞星号递增（如 8→9→1…）、逆飞星号递减（如 8→7→6…），均沿同一洛书
 *     轨迹布宫（中→乾→兑→艮→离→坎→坤→震→巽）；轨迹方向不变，变的是星号
 *     增减方向。三元龙配阴阳各派口诀有异；替卦兼向时改以替星入中（简化通表，流派有异）。
 *  4. 山盘：坐山宫运盘星入中，按上述顺/逆飞布九宫。
 *  5. 向盘：向首宫运盘星入中，按上述顺/逆飞布九宫。
 *  6. 格局：当运星同时到山到向为旺山旺向；反之到向到山为上山下水；
 *     仅到山为双星到山、仅到向为双星到向；正神宜静、零神宜水。
 *  7. 替卦兼向：若显式 jian:true 或自动判定为兼向，山/向入中星改取替卦表
 *     （tiGuaStar），各派替星口诀差异极大，此为简化通表，不作施工依据。
 */

const ZHI = '子丑寅卯辰巳午未申酉戌亥';

/** 洛书九宫飞星轨迹（宫数）：中5→乾6→兑7→艮8→离9→坎1→坤2→震3→巽4→中5 */
const FEI_XING_PATH = [5, 6, 7, 8, 9, 1, 2, 3, 4];
/** 对宫（零神/正神互为对宫）；上山下水判断亦用 */
const DUI_GONG = { 1: 9, 9: 1, 2: 8, 8: 2, 3: 7, 7: 3, 4: 6, 6: 4, 5: 5 };
/** 地支 → 本卦宫（仅给地支时回退定位用） */
const ZHI_GONG = {
  子: 1, 丑: 8, 寅: 8, 卯: 3, 辰: 4, 巳: 4,
  午: 9, 未: 2, 申: 2, 酉: 7, 戌: 6, 亥: 6
};
/** 地支六冲（坐山与向首对冲且同元 → 下卦；否则按兼向处理，简化口径） */
const ZHI_CHONG = {
  子: '午', 午: '子', 丑: '未', 未: '丑', 寅: '申', 申: '寅',
  卯: '酉', 酉: '卯', 辰: '戌', 戌: '辰', 巳: '亥', 亥: '巳'
};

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

/** 去除山名后缀的「山」并校验：支持「子山」「子」「壬山」「坐子向午」里的单字山 */
function normalizeShan(x) {
  if (typeof x !== 'string') return null;
  const s = x.trim().replace(/^坐/, '').replace(/山$/, '');
  return s || null;
}

/** 由山名（如「子山」「壬山」）或单字地支/天干，从二十四山表中取行 */
function shanRow(t, shan) {
  const key = normalizeShan(shan);
  if (!key) return null;
  const list = Array.isArray(t.shanXiang24) ? t.shanXiang24 : [];
  // 全名精确匹配优先（「壬山」而非把「壬」当宫地支误判）
  let row = list.find((s) => normalizeShan(s && s.shan) === key);
  if (!row && key.length === 1) {
    // 单字：地支取该支天元山；或按天干取山
    const zhiIdx = ZHI.indexOf(key);
    if (zhiIdx >= 0) row = list.find((s) => s.zhi === key && s.yuan === '天元');
    if (!row) row = list.find((s) => s.tianGan === key);
  }
  return row || null;
}

/** 从山行取宫数：优先表内 gong；地支山按本卦宫回退 */
function gongOfRow(row) {
  if (!row) return null;
  if (Number.isInteger(row.gong) && row.gong >= 1 && row.gong <= 9) return row.gong;
  if (row.zhi && ZHI_GONG[row.zhi]) return ZHI_GONG[row.zhi];
  return null;
}

/**
 * gongOfShan(shan, tables) → 某山所属宫 1-9
 * 支持「子山」「壬山」「子」「壬」；无法识别返回 null。
 */
export function gongOfShan(shan, tables) {
  const t = useTables(tables);
  return gongOfRow(shanRow(t, shan));
}

/**
 * isJianxiang(zuoshan, xiangshan, tables) → {isJian, jianGong, note}
 *
 * 简化判定口径（各派有异）：
 *  - 坐山与向首地支「对冲」（六冲，如子—午）且同为天元/地元/人元 → 下卦（非兼向）。
 *    例：子山午向（子午冲、同天元）为天元下卦；癸山丁向（同为地支子午对冲）若同元亦下卦。
 *  - 否则按兼向处理：jianGong 取坐山的元龙（天元/地元/人元），
 *    如子山兼壬（同坎宫子—壬相邻，不同地支对冲）判为兼向（地元兼向，坐山属天元，记为坐山元龙）。
 * 注：严格兼向须由罗盘度数（偏离正向约 3°—15°）判定，本函数仅按山名作近似，
 *     同宫相邻兼向与跨宫情况各派宽严不同，精确须师承，不作施工依据。
 */
export function isJianxiang(zuoshan, xiangshan, tables) {
  const t = useTables(tables);
  const zuoRow = shanRow(t, zuoshan);
  const xiangRow = shanRow(t, xiangshan);
  const zuoZhi = zuoRow && zuoRow.zhi;
  const xiangZhi = xiangRow && xiangRow.zhi;
  const zuoYuan = (zuoRow && (zuoRow.yuan || zuoRow.group)) || null;
  const xiangYuan = (xiangRow && (xiangRow.yuan || xiangRow.group)) || null;
  const chong = zuoZhi && xiangZhi && ZHI_CHONG[zuoZhi] === xiangZhi;
  const sameYuan = zuoYuan && xiangYuan && zuoYuan === xiangYuan;
  if (chong && sameYuan) {
    return {
      isJian: false,
      jianGong: zuoYuan,
      note: `${normalizeShan(zuoshan) || ''}与${normalizeShan(xiangshan) || ''}地支对冲（${zuoZhi}—${xiangZhi}）且同为${zuoYuan}龙，按天/地/人元下卦处理（简化口径，流派有异）。`
    };
  }
  return {
    isJian: true,
    jianGong: zuoYuan || '未知元',
    note: `${normalizeShan(zuoshan) || ''}与${normalizeShan(xiangshan) || ''}非同元地支对冲（或山名无法识别），按兼向处理；坐山属${zuoYuan || '未知元'}龙。兼向度数（约3°—15°）各派有异，精确须师承，不作施工依据。`
  };
}

/**
 * tiGuaStar(shan, yuan, tables) → 替卦星数 1-9（或 null）
 *
 * 查替卦表（data/xuankong-tables.json 的『替卦表』）：有替星则用替星入中；
 * 无替星返回 null，由调用方回落到本运盘星。替星口诀各派差异极大，此为简化通表。
 * yuan 参数仅用于提示兼向元龙（天/地/人元），本表不按元拆分替星。
 */
export function tiGuaStar(shan, yuan, tables) {
  const t = useTables(tables);
  const key = normalizeShan(shan);
  if (!key) return null;
  const table = t.替卦表 || {};
  const entries = table.entries && typeof table.entries === 'object' ? table.entries : {};
  const raw = entries[key] !== undefined ? entries[key] : entries[`${key}山`];
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 9 ? n : null;
}

/** 由公历年份取运数 1-9（按 yuanYun 表起止年）；超出 1864-2043 返回 null */
export function yunOfYear(year, tables) {
  const t = useTables(tables);
  const y = Number(year);
  if (!Number.isInteger(y)) return null;
  const rows = Array.isArray(t.yuanYun) ? t.yuanYun : [];
  const hit = rows.find((r) => y >= r.起年 && y <= r.止年);
  return hit ? hit.yun : null;
}

/**
 * 顺/逆飞九宫：入中星 start 落在「中宫（宫5）」，再沿洛书轨迹飞布其余八宫。
 * path[0]=5（中宫），path[1]=6（乾）……即中→乾→兑→艮→离→坎→坤→震→巽。
 * 顺飞（forward=true）时第 k 步星 = start + k；逆飞（forward=false）时 = start - k。
 * 轨迹 path 方向为 中→乾→兑→艮→离→坎→坤→震→巽，顺飞沿此轨迹星号递增。
 * +18 保证逆飞取模前为正；mod 9 实现 1-9 循环。
 * 返回 {宫:星}（键 1-9）。
 */
function fly(start, forward) {
  const path = FEI_XING_PATH;
  const out = {};
  for (let k = 0; k < 9; k++) {
    // +18 保证取模前为正；mod 9 实现 1-9 循环
    const s = forward
      ? ((start - 1 + k) % 9) + 1
      : ((start - 1 - k + 18) % 9) + 1;
    out[path[k]] = s;
  }
  return out;
}

/** pan[gong] → 星数（宫为键 1-9 的对象） */
function starAt(pan, gong) {
  return pan[gong];
}

/**
 * 判断山盘/向盘入中星的顺逆飞方向（玄空下卦核心口诀）。
 *
 * 取「坐山/朝向本身」所属元龙（天/地/人）的阴阳，阳顺阴逆：
 *  - 天元：子(阳) 午(阴) 卯(阴) 酉(阴) 乾(阳) 坤(阳) 艮(阳) 巽(阴)
 *  - 地元：甲(阳) 庚(阳) 丙(阳) 壬(阳) 辰(阴) 戌(阴) 丑(阴) 未(阴)
 *  - 人元：寅(阳) 申(阳) 巳(阴) 亥(阴) 乙(阴) 辛(阴) 丁(阴) 癸(阴)
 * 玄空口诀「阳顺阴逆」以山/向的元龙阴阳定飞星方向；入中星仅提供起点星号，
 * 其所属卦的元龙用于核对「山向卦与运星卦是否同元」（本模块取主流下卦口径，
 * 以山/向元龙阴阳定顺逆，与各派口诀互有出入，流派有异）。
 * 返回 {yinYang, forward, yuan, note}。
 */
function directionOf(shanInfo, t) {
  const yy = shanInfo && shanInfo.yinYang;
  const yuan = shanInfo && (shanInfo.yuan || shanInfo.group) || null;
  if (yy !== '阳' && yy !== '阴') {
    return { yinYang: '阳', forward: true, yuan, note: '未查到该山阴阳字段，按阳顺处理（保守回退，流派有异）。' };
  }
  const forward = yy === '阳';
  return {
    yinYang: yy,
    forward,
    yuan,
    note: `${shanInfo.shan || ''}属${yuan || '某元'}龙${yy}，${forward ? '顺飞' : '逆飞'}（阳顺阴逆；三元龙配阴阳各派有异）。`
  };
}

/**
 * paiPan({yun, zuoshan, xiangshan, jian, tables}) →
 * {yun, zuoshan, xiangshan, isJian, tiGua, 运盘, 山盘, 向盘, 格局:{name,verdict,note}, note}
 *
 * 运盘/山盘/向盘均为长度 9 的数组，下标 0-8 对应宫 1-9，每宫一个 1-9 的星数。
 * jian:true 显式指定兼向；未指定时由 isJianxiang 自动判定。兼向时山/向入中星
 * 改取替卦表（tiGuaStar），无替星则回落到本运盘星；返回 isJian 与 tiGua 字段说明。
 */
export function paiPan(options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const t = useTables(opts.tables);
  const yun = Number(opts.yun);
  if (!Number.isInteger(yun) || yun < 1 || yun > 9) {
    throw new TypeError('paiPan: yun 必须为 1-9 的整数');
  }
  const zuo = normalizeShan(opts.zuoshan);
  const xiang = normalizeShan(opts.xiangshan);
  if (!zuo || !xiang) throw new TypeError('paiPan: 需提供 zuoshan 与 xiangshan（如「子山」「午山」）');

  // 1) 运盘：运数入中顺飞九宫
  const yunMap = fly(yun, true);
  const yunPan = Array.from({ length: 9 }, (_, i) => yunMap[i + 1]);

  // 2) 坐山宫、向首宫的运盘星（山盘/向盘入中星）
  const zuoRow = shanRow(t, zuo);
  const xiangRow = shanRow(t, xiang);
  const zuoGong = gongOfRow(zuoRow);
  const xiangGong = gongOfRow(xiangRow);
  if (!zuoGong || !xiangGong) throw new TypeError('paiPan: 无法从二十四山表定位坐山或向首的宫位');
  const shanCenterBase = starAt(yunMap, zuoGong);
  const xiangCenterBase = starAt(yunMap, xiangGong);

  // 2b) 兼向判定：显式 jian:true 优先，否则由 isJianxiang 自动判定
  const autoJian = isJianxiang(zuo, xiang, t);
  const isJian = opts.jian === true || autoJian.isJian === true;

  // 2c) 兼向取替卦星（简化通表），无替星则回落本运盘星
  const zuoTiStar = isJian ? tiGuaStar(zuo, autoJian.jianGong, t) : null;
  const xiangTiStar = isJian ? tiGuaStar(xiang, autoJian.jianGong, t) : null;
  const shanCenter = zuoTiStar !== null ? zuoTiStar : shanCenterBase;
  const xiangCenter = xiangTiStar !== null ? xiangTiStar : xiangCenterBase;
  const tiGua = {
    used: isJian && (zuoTiStar !== null || xiangTiStar !== null),
    shan: zuoTiStar,
    xiang: xiangTiStar,
    note: isJian
      ? `兼向入中星：坐山${zuoTiStar !== null ? `替星${zuoTiStar}` : `无替回落运盘星${shanCenterBase}`}，向首${xiangTiStar !== null ? `替星${xiangTiStar}` : `无替回落运盘星${xiangCenterBase}`}；替卦口诀各派差异极大，此为简化通表，不作施工依据。`
      : '下卦排法，未用替卦（替卦从略）。'
  };

  // 3) 顺逆：按坐山/朝向本身的元龙阴阳（阳顺阴逆）
  const shanDir = directionOf(zuoRow, t);
  const xiangDir = directionOf(xiangRow, t);

  // 4/5) 山盘、向盘
  const shanMap = fly(shanCenter, shanDir.forward);
  const xiangMap = fly(xiangCenter, xiangDir.forward);
  const shanPan = Array.from({ length: 9 }, (_, i) => shanMap[i + 1]);
  const xiangPan = Array.from({ length: 9 }, (_, i) => xiangMap[i + 1]);

  // 6) 格局：山盘坐山宫之星、向盘向首宫之星
  const shanStar = shanMap[zuoGong];
  const xiangStar = xiangMap[xiangGong];
  const geju = judgePattern(yun, shanStar, xiangStar, zuoGong, xiangGong);

  return {
    yun,
    zuoshan: zuo,
    xiangshan: xiang,
    isJian,
    tiGua,
    运盘: yunPan,
    山盘: shanPan,
    向盘: xiangPan,
    格局: geju,
    note: `${isJian ? '按玄空飞星派替卦兼向排盘（简化替星表）' : '按玄空飞星派下卦排法'}：${yun}运${zuo}山${xiang}向；` +
      `坐山宫${zuoGong}${isJian ? '替/运盘' : '运盘'}星${shanCenter}、${shanDir.note}` +
      `向首宫${xiangGong}${isJian ? '替/运盘' : '运盘'}星${xiangCenter}、${xiangDir.note}` +
      tiGua.note +
      '各派顺逆、寄宫与替星口诀有异，不作实战施工依据，原文待考。'
  };
}

/**
 * 格局判断：以当运星（yun）是否到山、到向为主。
 * - 旺山旺向：当运星同时到山、到向（吉）
 * - 上山下水：当运星到向、到山反向，即两星互易（凶）
 * - 双星到向/到山：仅一向得运星
 * - 零神正神：当运宫为正神宜静、对宫零神宜水（补充注记）
 */
function judgePattern(yun, shanStar, xiangStar, zuoGong, xiangGong) {
  const shanHas = shanStar === yun;
  const xiangHas = xiangStar === yun;
  let name, verdict, note;
  if (shanHas && xiangHas) {
    name = '旺山旺向';
    verdict = '吉';
    note = `当运${yun}紫白星同时飞临坐山与向首，为旺山旺向（丁财两旺之格局）；仍须合龙山形势与日课，各派取舍有异。`;
  } else if (!shanHas && !xiangHas) {
    name = '上山下水';
    verdict = '凶';
    note = `当运${yun}星既不到山亦不到向（山星到向、向星到山），为上山下水之反局，主丁财两损之虞；形势若不得宜更忌。`;
  } else if (xiangHas) {
    name = '双星到向';
    verdict = '中性';
    note = `当运${yun}星到向而未到山，向盘得气、山盘失令，于财有利而人丁稍弱；各派细判有异。`;
  } else {
    name = '双星到山';
    verdict = '中性';
    note = `当运${yun}星到山而未到向，山盘得气、向盘失令，于丁有利而财气稍弱；各派细判有异。`;
  }
  const zhengGong = yun;                 // 当运宫 = 正神方（宜静宜坐）
  const lingGong = DUI_GONG[zhengGong];  // 对宫 = 零神方（宜水宜向）
  const shanOnZheng = zuoGong === zhengGong;
  const xiangOnLing = xiangGong === lingGong;
  const zeroNote = `零神正神：${zhengGong}宫为正神宜静、${lingGong}宫为零神宜水；` +
    (shanOnZheng && xiangOnLing
      ? '本局坐山落正神、向首落零神，合「正神宜坐、零神宜向」通例（文化层注记）。'
      : '本局坐向未同时落正神/零神通例方位；实际零正随飞星与山水形势而变，流派有异。');
  return { name, verdict, note: note + zeroNote, zeroZhengGong: zhengGong, zeroLingGong: lingGong };
}

/**
 * judgeZuowang(pan) → {verdict, note, source}
 * 由 paiPan 产物判断旺山旺向是否成立。
 */
export function judgeZuowang(pan) {
  if (!pan || !Array.isArray(pan.运盘) || !Array.isArray(pan.山盘) || !Array.isArray(pan.向盘)) {
    throw new TypeError('judgeZuowang: 需传入 paiPan 的产物');
  }
  const yun = Number(pan.yun);
  const g = pan.格局 || {};
  const isWang = g.name === '旺山旺向';
  const verdict = isWang ? '旺山旺向成立' : (g.verdict === '凶' ? '不成立（上山下水）' : '不成立');
  return {
    verdict,
    note: isWang
      ? `${yun}运山盘到山、向盘到向皆见当运星，旺山旺向成立；${g.note || ''}`
      : `${yun}运格局为「${g.name || '未判'}」，旺山旺向不成立；${g.note || ''}`,
    source: '玄空飞星派·三元九运排盘（文化层，含简化替卦兼向，流派有异，原文待考，不编页码）'
  };
}

/** 边界说明：诚实标注本法适用边界与不确定性 */
export function boundaryNote() {
  return [
    '本模块按玄空大卦/飞星派主流下卦排法实现，并已实现替卦兼向排盘（简化替星表）；替卦口诀各派差异极大，仍不作施工依据。',
    '飞星顺逆取坐山/向首自身的元龙阴阳（阳顺阴逆：如运星1属坎，坐子天元阳则顺飞、坐午天元阴则逆飞）；三元龙配阴阳各家口诀有异，结果仅供文化研究。',
    '替卦兼向按『兼向隔位替星』简化通表处理：有替星则用替星入中，无替则回落本运盘星；兼向度数（约3°—15°）与可兼之山各派宽严不同，精确替卦须师承。',
    '旺山旺向、上山下水、双星到山到向、零神正神等格局须合龙山形势、日课与现场因素，单凭飞星盘不足以定吉凶。',
    '本模块是 fenjin-tables.json 简化旺山旺向表的精确替代，供专业用户选用；不宣称权威，不作实战施工依据，原文待考，不编页码。'
  ].join(' ');
}

export const Xuankong = {
  loadTables, yunOfYear, gongOfShan, isJianxiang, tiGuaStar, paiPan, judgeZuowang, boundaryNote
};
export default Xuankong;
