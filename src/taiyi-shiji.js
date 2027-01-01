/**
 * taiyi-shiji.js — 太乙时计阴遁七十二局立成（《钦定古今图书集成·艺术典》第689-692卷《太乙局》）
 *
 * 【依据】维基文库四库本《古今图书集成》第689卷（阴遁1-18局）、690卷（19-36局）、
 *   691卷（37-54局）、692卷（55-72局），逐局含五子元干支、太乙宫、理天/地/人、
 *   文昌、主算、始击、客算、客大将、客参将与原文占辞。
 * 【口径】直接查立成表，绕开统宗系「六甲日夜半第一局」与 mod72 局法的公式歧异；
 *   立成五子元表给出干支→局号映射（如甲子〈一局〉、丙子〈七十三局〉……）。
 * 【边界】时计阴遁成局，阳遁时计（冬至后）本立成未收，待考；占辞为古代军国语境原文，
 *   术数文化层，不构成现实决策依据。
 */

let TABLE = null;
export function loadShiji72(table) { TABLE = table && table.ju ? table.ju : table; }

/** 按局号（1-72）查阴遁立成 */
export function shijiJuOf(ju) {
  const n = Number(ju);
  const t = TABLE || {};
  const row = t[n];
  if (!row) return { known: false, note: '需有效局号 1-72，且立成表已注入。' };
  if (!row.taibiGong) return { known: false, note: `阴遁第${n}局维基原页文字缺（仅插图占位），不臆补。`, ju: n };
  return { known: true, ...row,
    summary: `阴遁第${n}局：太乙${row.taibiGong}宫（理${row.li}）、文昌${row.wenchang}、主算${row.zhuSuan}、始击${row.shiJi}、客算${row.keSuan}${row.keDaJiang ? '、客大将' + row.keDaJiang + '宫' : ''}${row.keCanJiang ? '、客参将' + row.keCanJiang + '宫' : ''}` };
}

/** 按干支（如「甲子」）查五子元对应局号；映射来自立成表五子元干支行 */
export function shijiOfGanzhi(ganzhi) {
  const gz = String(ganzhi || '').trim();
  if (!TABLE || !gz) return { known: false, note: '需干支与立成表。' };
  for (const [ju, row] of Object.entries(TABLE)) {
    const hit = (row.yuan || []).find((y) => y.ganzhi === gz);
    if (hit) return { known: true, ganzhi: gz, ju: Number(ju), total: hit.total, ...row };
  }
  return { known: false, note: `立成五子元表未收干支「${gz}」。` };
}

export function shijiCount() { return TABLE ? Object.keys(TABLE).length : 0; }

export const TaiyiShiji = { loadShiji72, shijiJuOf, shijiOfGanzhi, shijiCount };
export default TaiyiShiji;
