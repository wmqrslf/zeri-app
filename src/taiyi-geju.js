/**
 * taiyi-geju.js — 太乙格局判定（《太乙金镜式经》卷二/三，四库本+中华典藏网本交叉核对）
 *
 * 依据链：
 * - 卷二·运式之仪「第七详置算之数，以定主客大将之宫」→ 大将宫由算数定。
 *   卷六/卷九 9 个示范局逐字验证：算7→大将7、算13→3、算18→8、算19→9、算16→6、
 *   算30→3、算14→4、算9→9、算40→4 —— 即「算数末位非零数字」为宫（算30/40归十位）。
 * - 卷三·推囚法：「文昌将并主、客、大、小四将俱与太乙同宫，总名曰囚」
 *   → 大将与太乙同宫可判「大将囚」（文昌/参将逐宫无规则，不据此判全囚）。
 * - 卷三·推格法：「客目大、小将与太乙对宫为格」→ 客大将与太乙对宫可判「客大将格」。
 * - 卷三·推关法：「客、主、大、小将目相宫齐为关」→ 主客大将同宫可判「大将关」。
 * - 洛书对宫（卷二九宫差一位仍守洛书）：1↔9、2↔8、3↔7、4↔6。
 *
 * 【撤回】此前「掩」用十六神静态地支宫映射判（天目神→宫==太乙宫）——卷六局一示范
 * 「太乙在乾一宫、武德为天目」反证此映射错误（武德申按静态应在坤七宫，实临乾一宫），
 * 神临宫是式盘旋转结果、非静态映射，故撤回该掩判定，标注待考，不臆造。
 *
 * 民俗文化层，非确定性预测，不构成现实决策依据。
 */

// 十六神序列（卷二推十六神所主法，保留作数据参考；不用于静态配宫）
const SHEN16 = ['地主','阳德','和德','吕申','高丛','太阳','太灵','太神','大威','天道','大武','武德','太簇','阴主','阴德','大义'];
const DUI_GONG = { 1:9, 9:1, 2:8, 8:2, 3:7, 7:3, 4:6, 6:4 };

/** 大将宫 = 算数末位非零数字（卷二置算定宫 + 卷六/九 9 例验证） */
export function daJiangGong(suan) {
  const n = Math.abs(Number(suan));
  if (!Number.isInteger(n) || n <= 0) return null;
  const s = String(n);
  for (let i = s.length - 1; i >= 0; i--) {
    const d = Number(s[i]);
    if (d >= 1 && d <= 9) return d; // 跳过末位 0（算30→3、40→4）
  }
  return null;
}

/**
 * 主客格局判定（只依赖太乙宫与主客算）。
 * @param ctx { taiyiGong, zhuSuan, keSuan }
 */
export function panOf(ctx = {}) {
  if (!ctx || typeof ctx !== 'object') ctx = {};
  const g = Number(ctx.taiyiGong);
  const zhuG = daJiangGong(ctx.zhuSuan), keG = daJiangGong(ctx.keSuan);
  if (!Number.isFinite(g) || !zhuG || !keG) return { known:false, note:'太乙宫或主客算无效，格局从略。' };
  const patterns = [];
  if (zhuG === g) patterns.push({ name:'主大将囚', rule:'主大将与太乙同宫（卷三推囚法）' });
  if (keG === g) patterns.push({ name:'客大将囚', rule:'客大将与太乙同宫（卷三推囚法）' });
  if (DUI_GONG[keG] === g) patterns.push({ name:'客大将格', rule:'客大将与太乙对宫（卷三推格法）' });
  if (zhuG === keG) patterns.push({ name:'大将关', rule:'主客大将同宫（卷三推关法）' });
  return {
    known:true, taiyiGong:g, zhuSuan:ctx.zhuSuan, keSuan:ctx.keSuan,
    zhuDaJiangGong:zhuG, keDaJiangGong:keG,
    patterns,
    note:patterns.length
      ? `主大将${zhuG}宫、客大将${keG}宫、太乙${g}宫：${patterns.map(p=>p.name+'（'+p.rule+'）').join('；')}。`
      : `主大将${zhuG}宫、客大将${keG}宫、太乙${g}宫，无囚/格/关可判之格局。`,
    source:'《太乙金镜式经》卷二运式之仪（置算定大将宫）、卷三推囚/格/关法',
    pending:'掩/击/迫/四郭固/执提/提挟需天目/文昌/参将逐将临宫；神临宫是式盘旋转结果，卷二~九未给逐局临宫规则，旧静态映射已撤回，待考不臆造。'
  };
}

export function boundaryNote() {
  return '太乙格局据卷二「置算定主客大将宫」（末位非零数为宫，卷六/九9例验证）与卷三推囚/格/关法：' +
    '大将同太乙宫为囚、客大将对宫为格、主客大将同宫为关。旧「掩」静态神→宫映射已被卷六局一示范反证撤回，' +
    '掩/击/迫等需逐将临宫，待考不臆造。民俗文化层，非确定性预测，不构成现实决策依据。';
}

export const TaiyiGeju = { panOf, daJiangGong, DUI_GONG, SHEN16, boundaryNote };
export default TaiyiGeju;
