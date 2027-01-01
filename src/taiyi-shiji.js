/**
 * taiyi-shiji.js — 太乙时计阴阳二遁七十二局立成（《钦定古今图书集成·艺术典》第689-696卷）
 *
 * 【依据】维基文库四库本《古今图书集成》第689-692卷（阴遁1-72局）、
 *   第693-696卷（阳遁1-72局），逐局含五子元干支、太乙宫、理天/地/人、
 *   文昌、主算、始击、客算、客大将、客参将与原文占辞。
 * 【口径】直接查立成表，绕开统宗系「六甲日夜半第一局」与 mod72 局法的公式歧异；
 *   立成五子元表给出干支→局号映射（如甲子〈一局〉、丙子〈七十三局〉……）。
 * 【边界】第51、53局阴遁维基原页文字缺（仅插图占位），第59局阳遁五子元「庾戌」底本刻误，
 *   均如实标注不臆补；占辞为古代军国语境原文，术数文化层，不构成现实决策依据。
 */

let YIN = null, YANG = null;
export function loadShiji72(yin, yang) {
  // 兼容单表调用（仅阴遁）与双表调用
  if (yang) { YIN = yin && yin.ju ? yin.ju : yin; YANG = yang && yang.ju ? yang.ju : yang; }
  else { YIN = yin && yin.ju ? yin.ju : yin; YANG = null; }
}
function tableOf(dun) { return dun === '阳' ? YANG : YIN; }

/** 按局号（1-72）与阴阳遁查立成 */
export function shijiJuOf(ju, dun = '阴') {
  const n = Number(ju);
  const t = tableOf(dun) || {};
  const row = t[n];
  if (!row) return { known: false, note: `需有效局号 1-72 且${dun}遁立成已注入。` };
  if (!row.taibiGong) return { known: false, note: `${dun}遁第${n}局维基原页文字缺（仅插图占位），不臆补。`, ju: n };
  return { known: true, dun, ...row,
    summary: `${dun}遁第${n}局：太乙${row.taibiGong}宫（理${row.li}）、文昌${row.wenchang}、主算${row.zhuSuan}、始击${row.shiJi}、客算${row.keSuan}${row.keDaJiang ? '、客大将' + row.keDaJiang + '宫' : ''}${row.keCanJiang ? '、客参将' + row.keCanJiang + '宫' : ''}` };
}

/** 按干支（如「甲子」）查五子元对应局号；映射来自立成表五子元干支行 */
export function shijiOfGanzhi(ganzhi, dun = '阴') {
  const gz = String(ganzhi || '').trim();
  const t = tableOf(dun);
  if (!t || !gz) return { known: false, note: '需干支与立成表。' };
  for (const [ju, row] of Object.entries(t)) {
    const hit = (row.yuan || []).find((y) => y.ganzhi === gz);
    if (hit) return { known: true, ganzhi: gz, dun, ju: Number(ju), total: hit.total, ...row };
  }
  return { known: false, note: `立成五子元表未收干支「${gz}」。` };
}

export function shijiCount(dun) { const t = tableOf(dun); return t ? Object.keys(t).length : 0; }

export const TaiyiShiji = { loadShiji72, shijiJuOf, shijiOfGanzhi, shijiCount };
export default TaiyiShiji;
