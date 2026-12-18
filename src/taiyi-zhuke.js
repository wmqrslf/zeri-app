/**
 * taiyi-zhuke.js — 太乙主客判定（《太乙金镜式经》卷四，中华典藏网点校本）
 *
 * 依据：
 * - 卷四·推太乙在天外地法：「太乙在一、八、三、四宫者，为地内宫，助主人；
 *   太乙在九、二、七、六宫者，为天外宫，助于客。」（注意：这是内/外宫，与卷二阴/阳宫是不同维度）
 * - 卷四·推主客相关：「高丛为地目，木神也；太簇为天目，金神也。金制木，此为客关得主人，客胜。
 *   阴主为地目，土神也；地主为天目，水神也。土能制水，此谓主人关得客，主人胜也。」
 *   → 天目（客方）五行克地目（主方）五行 = 客关得主，客胜；地目克天目 = 主关得客，主胜。
 * 十六神五行按其所配地支（子水丑土寅木卯木辰土巳火午火未土申金酉金戌土亥水，四维艮巽坤乾随相邻）。
 * 民俗文化层，非确定性预测，不构成现实决策依据。
 */

const ZHI_EL = { '子':'水','丑':'土','寅':'木','卯':'木','辰':'土','巳':'火','午':'火','未':'土','申':'金','酉':'金','戌':'土','亥':'水' };
const KE = { '木':'土','土':'水','水':'火','火':'金','金':'木' };
// 十六神 → 地支（卷二推十六神所主法）
const SHEN_ZHI = {
  '地主':'子','阳德':'丑','和德':'艮','吕申':'寅','高丛':'卯','太阳':'辰','太炅':'巽','太神':'巳',
  '大威':'午','天道':'未','大武':'坤','武德':'申','太蔟':'酉','太簇':'酉','阴主':'戌','阴德':'乾','大义':'亥',
  '大神':'巳' // 大神=太神异体（卷二）
};
const NEI_GONG = [1,8,3,4];   // 地内宫，助主人
const WAI_GONG = [9,2,7,6];   // 天外宫，助客

export function shenElement(shen) {
  const z = SHEN_ZHI[String(shen || '')];
  if (!z) return null;
  return ZHI_EL[z] || (['艮','巽','坤','乾'].includes(z) ? '土' : null); // 四维随土
}

/** 太乙在内/外宫 → 助主/助客 */
export function neiWaiGong(gong) {
  const g = Number(gong);
  if (NEI_GONG.includes(g)) return { known:true, gong:g, type:'地内宫', aid:'主',
    note:`太乙在${g}宫为地内宫，助主人；安居之时利为客后应（卷四推太乙在天外地法）。`, source:'《太乙金镜式经》卷四' };
  if (WAI_GONG.includes(g)) return { known:true, gong:g, type:'天外宫', aid:'客',
    note:`太乙在${g}宫为天外宫，助于客；原野之时利为主后应（卷四推太乙在天外地法）。`, source:'《太乙金镜式经》卷四' };
  return { known:false, note:'宫数无效（中五不游）' };
}

/**
 * 主客相关：天目（客）与地目（主）五行相克定胜负。
 * @param ctx { tianMu 天目神名（客方）, diMu 地目神名（主方，即文昌/下目） }
 */
export function xiangGuan(ctx = {}) {
  if (!ctx || typeof ctx !== 'object') ctx = {};
  const tianEl = shenElement(ctx.tianMu), diEl = shenElement(ctx.diMu);
  if (!tianEl || !diEl) return { known:false, note:'天目/地目神名无效，主客相关从略。' };
  let win = '未分', relation = '比和';
  if (KE[tianEl] === diEl) { win = '客'; relation = '客关得主'; }
  else if (KE[diEl] === tianEl) { win = '主'; relation = '主关得客'; }
  return {
    known:true, tianMu:ctx.tianMu, diMu:ctx.diMu, tianElement:tianEl, diElement:diEl,
    win, relation,
    note:`天目${ctx.tianMu}（${tianEl}）克地目${ctx.diMu}（${diEl}）→${relation}，${win === '未分' ? '五行不制，胜负未分' : win + '胜'}（卷四推主客相关）。`,
    source:'《太乙金镜式经》卷四·推主客相关'
  };
}

export function boundaryNote() {
  return '太乙内/外宫助主客与主客五行相关据《太乙金镜式经》卷四：一/八/三/四地内助主、九/二/七/六天外助客；' +
    '天目（客）克地目（主）为客关得主，反之为主关得客。此为文化层结构化参考，' +
    '卷四/五无参将与文昌逐局临宫规则，掩/击/迫/囚等格局仍待考；非确定性预测，不构成现实决策依据。';
}

export const TaiyiZhuke = { neiWaiGong, xiangGuan, shenElement, NEI_GONG, WAI_GONG, boundaryNote };
export default TaiyiZhuke;
