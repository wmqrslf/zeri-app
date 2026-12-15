/**
 * gua-shen.js — 六爻卦身（《卜筮正宗》第二篇逐卦定例）
 *
 * 【依据】data/gua-shen-table.json 逐卦照录《卜筮正宗》第二篇
 * 「卦爻呈象并飞伏神卦身定例」原文标注（luckclub.cn/liuyao/001/006/）。
 * 卦身是每卦的核心能量聚焦之爻，主流六爻软件常标。
 *
 * 【口径】本模块不自行起卦身（原文本篇用逐卦定例表，未给可复原的简洁起例），
 * 一律按原文逐卦标注照录：
 *   · 明卦身：卦身显在该爻，记其六亲与地支；
 *   · 伏卦身：卦身不上卦而伏藏，记其伏藏六亲与地支（fu:true）；
 *   · 原文未标注的卦（含八纯卦，及天山遯、水雷屯等共16卦）：不臆补，如实返回 known:false。
 *   · 地风升、地泽临原文有两处卦身标注，并列照录（entries 数组）。
 *
 * 只作卦身位置提示，不替吉凶裁决；民俗文化层，不构成现实决策依据。
 */

let DEFAULT_TABLE = null;
export function loadData(table) {
  if (!table || typeof table !== 'object' || !table.guaShen) throw new TypeError('loadData: 需传入卦身数据表');
  DEFAULT_TABLE = table;
  return DEFAULT_TABLE;
}
function useTable(t) { return t || DEFAULT_TABLE; }

/**
 * 查某卦卦身。
 * @returns { known, gua, entries:[{yao,liuQin,zhi,fu}], note, source } 或 known:false
 */
export function guaShenOf(guaName, table) {
  const t = useTable(table);
  if (!t) return { known: false, gua: guaName, note: '卦身数据表未加载，无法查询。' };
  const entries = t.guaShen && t.guaShen[guaName];
  if (!Array.isArray(entries) || !entries.length) {
    return {
      known: false, gua: guaName, entries: [],
      note: `《卜筮正宗》第二篇原文未标注「${guaName}」的卦身位置（含八纯卦等），按「不确定不臆补」原则不推测。`,
      source: t._source || ''
    };
  }
  return {
    known: true, gua: guaName,
    entries: entries.map((e) => ({ yao: e.yao, liuQin: e.liuQin, zhi: e.zhi, fu: !!e.fu })),
    note: entries.map((e) => e.fu
      ? `伏卦身「${e.liuQin}·${e.zhi}」伏于第${e.yao}爻`
      : `卦身「${e.liuQin}·${e.zhi}」在第${e.yao}爻`).join('；') + '。' + (t._note || ''),
    source: t._source || ''
  };
}

/** 已录入卦身标注的卦名列表（供核对与展示） */
export function listGua(table) {
  const t = useTable(table);
  return t && t.guaShen ? Object.keys(t.guaShen) : [];
}

export function boundaryNote() {
  return '卦身据《卜筮正宗》第二篇逐卦定例照录：明卦身记所在爻的六亲与地支，伏卦身记其伏藏六亲与地支；' +
    '原文未标注的卦（含八纯卦等16卦）不臆补。地风升、地泽临原文两处标注并列。' +
    '卦身只作卦象主旨提示，各派起例与用法有异，不替吉凶裁决；民俗文化层，不构成现实决策依据。';
}

export const GuaShen = { loadData, guaShenOf, listGua, boundaryNote };
export default GuaShen;
