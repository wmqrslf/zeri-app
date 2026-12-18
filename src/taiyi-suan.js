/**
 * taiyi-suan.js — 太乙「算数判定」（《太乙金镜式经》卷六，中华典藏网点校本）
 *
 * 全部规则只依赖主算/客算数字（72局立成表已给出），不依赖缺失的将临宫数据，可严格计算。
 * 卷六原文：
 * - 推孤单：一、三、七、九为单阳；二、四、六、八为单阴；一十、三十为孤阳；二十、四十为孤阴。
 *   单阳并孤阳为重阳，单阴并孤阴为重阴。单阴算不利下、不利客；单阳算不利上、不利主人。
 * - 推多少：客以多算临少，主人败；客以少算临多，主人胜。
 * - 推长短：天目所算主，长算宜缓、短算宜急；十一以上为长，单九以下为短；长为胜、短为负。
 * - 推三才：算中无十者无天；算中无五者无地；算得一十、二十、三十、四十为无人。
 * - 推所主：十为将军、五为吏士、一为兵卒，无此算者凶；数得十六以上将吏卒备，百事吉。
 * - 推阴阳以占厄会：太乙在阳宫算得奇为重阳厄在会；阴宫算得偶为重阳厄在水；主人得主厄、客得客厄。
 * - 推五音：一、二宫、三、四征、五羽、七商、九角，各占君/宗庙/后妃/子孙/疾病。
 * 民俗文化层，非确定性预测，不构成现实决策依据。
 */

const SINGLE_YANG = [1,3,7,9], SINGLE_YIN = [2,4,6,8];
const GU_YANG = [10,30], GU_YIN = [20,40];
const WUYIN = { 1:'宫',2:'比宫',3:'征',4:'比征',5:'羽',7:'商',9:'角' };
const WUYIN_ZHAN = { '宫':'君','比宫':'君','征':'宗庙','比征':'宗庙','羽':'后妃','商':'子孙','角':'疾病' };

const kindOf = (n) => {
  if (SINGLE_YANG.includes(n)) return '单阳';
  if (SINGLE_YIN.includes(n)) return '单阴';
  if (GU_YANG.includes(n)) return '孤阳';
  if (GU_YIN.includes(n)) return '孤阴';
  return '常';
};

/** 孤单：定重阳/重阴与不利主客 */
export function guDan(zhu, ke) {
  const zk = kindOf(zhu), kk = kindOf(ke);
  const chongYang = (zk === '孤阳' && kk === '单阳') || (zk === '单阳' && kk === '孤阳') || (zk === '孤阳' && kk === '孤阳');
  const chongYin = (zk === '孤阴' && kk === '单阴') || (zk === '单阴' && kk === '孤阴') || (zk === '孤阴' && kk === '孤阴');
  const notes = [];
  if ([zk, kk].includes('单阴')) notes.push('单阴算不利下、不利客');
  if ([zk, kk].includes('单阳')) notes.push('单阳算不利上、不利主人');
  if (chongYang) notes.push('单阳并孤阳为重阳');
  if (chongYin) notes.push('单阴并孤阴为重阴');
  return { known:true, zhu, ke, zhuKind:zk, keKind:kk, chongYang, chongYin,
    note:`主算${zhu}（${zk}）、客算${ke}（${kk}）。${notes.join('；') || '无孤单偏颇'}。`, source:'《太乙金镜式经》卷六·推孤单' };
}

/** 多少：客多临少主败、客少临多主胜 */
export function duoShao(zhu, ke) {
  let win = '未分';
  if (ke > zhu) win = '主败';
  else if (ke < zhu) win = '主胜';
  return { known:true, zhu, ke, win,
    note:win === '未分' ? '主客算相等，多少不分' : `客算${ke}${win === '主败' ? '多' : '少'}临主算${zhu}，${win}（卷六推多少）。`,
    source:'《太乙金镜式经》卷六·推多少' };
}

/** 长短：十一以上长、单九以下短，长胜短负 */
export function changDuan(zhu, ke) {
  const f = (n) => n >= 11 ? '长' : n <= 9 ? '短' : '中';
  const zf = f(zhu), kf = f(ke);
  let win = '未分';
  if (zf === '长' && kf === '短') win = '主';
  else if (kf === '长' && zf === '短') win = '客';
  return { known:true, zhu, ke, zhuLen:zf, keLen:kf, win,
    note:`主算${zhu}(${zf})、客算${ke}(${kf})；${win === '未分' ? '长短相当' : win + '胜'}（卷六推长短：长算宜缓、短算宜急，长为胜短为负）。`,
    source:'《太乙金镜式经》卷六·推长短' };
}

/** 三才：无十无天、无五无地、一十/二十/三十/四十无人 */
export function sanCai(zhu, ke) {
  const miss = { tian: zhu % 10 !== 0 && ke % 10 !== 0, di: zhu % 5 !== 0 && ke % 5 !== 0, ren: ![10,20,30,40].includes(zhu) && ![10,20,30,40].includes(ke) };
  const parts = [];
  if (miss.tian) parts.push('算中无十，无天（二曜虚蚀、五纬失度）');
  if (miss.di) parts.push('算中无五，无地（崩震川竭）');
  if (miss.ren) parts.push('无一十/二十/三十/四十，无人（口舌疾疫流亡）');
  return { known:true, zhu, ke, miss, note:parts.length ? parts.join('；') + '（卷六推三才）' : '天地人三才俱备（卷六推三才）。', source:'《太乙金镜式经》卷六·推三才' };
}

/** 所主：十将军、五吏士、一兵卒；十六以上备吉 */
export function suoZhu(zhu, ke) {
  const has = (n) => n % 10 === 1 || n % 10 === 5 || n % 10 === 0;
  const zhuFull = zhu >= 16, keFull = ke >= 16;
  return { known:true, zhu, ke, zhuFull, keFull,
    note:`十为将军、五为吏士、一为兵卒。主算${zhu}${zhuFull ? '（十六以上，将吏卒备，百事吉）' : has(zhu) ? '（有将/吏/卒之一）' : '（缺将吏卒之数，凶）'}；客算${ke}${keFull ? '（十六以上，备）' : has(ke) ? '（有将/吏/卒之一）' : '（缺，凶）'}。`,
    source:'《太乙金镜式经》卷六·推所主' };
}

/**
 * 阴阳厄会（卷六推阴阳以占厄会）：太乙阳宫算奇为重阳厄在会、阴宫算偶厄在水；
 * 主人得（主算触发）主厄、客得客厄。
 */
export function eHui(ctx = {}) {
  if (!ctx || typeof ctx !== 'object') ctx = {};
  const g = Number(ctx.taiyiGong), zhu = Number(ctx.zhuSuan), ke = Number(ctx.keSuan);
  if (![g, zhu, ke].every(Number.isFinite)) return { known:false, note:'太乙宫或主客算缺失，厄会从略。' };
  const YANG = [8,3,4,9], YIN = [2,7,6,1];
  const isYang = YANG.includes(g), isYin = YIN.includes(g);
  const odd = (n) => Math.abs(n) % 2 === 1;
  const hit = (isYang && odd(zhu)) || (isYin && !odd(zhu));
  const hitKe = (isYang && odd(ke)) || (isYin && !odd(ke));
  const eDi = isYang ? '会' : '水';
  return {
    known:true, taiyiGong:g, gongType:isYang ? '阳宫' : isYin ? '阴宫' : '中宫', zhu, ke,
    zhuE: hit, keE: hitKe, eDi,
    note:`太乙在${isYang ? '阳' : isYin ? '阴' : '中'}宫，${eDi === '会' ? '算奇' : '算偶'}为重阳厄在${eDi}；` +
      `主算${zhu}${hit ? '（主厄）' : '未触发'}、客算${ke}${hitKe ? '（客厄）' : '未触发'}（卷六推阴阳以占厄会）。`,
    source:'《太乙金镜式经》卷六·推阴阳以占厄会'
  };
}

/** 内外攻击（卷六推内外）：阴德至太阳八神为内、大炅至阴主八神为外；天目内可攻外、外可攻内 */
const NEI_SHEN = ['阴德','大义','地主','阳德','和德','吕申','高丛','太阳'];
const WAI_SHEN = ['大炅','太炅','太神','大神','大威','天道','大武','武德','太蔟','太簇','阴主'];
export function neiGong(ctx = {}) {
  if (!ctx || typeof ctx !== 'object') ctx = {};
  const tm = String(ctx.tianMu || '');
  const where = NEI_SHEN.includes(tm) ? '内' : WAI_SHEN.includes(tm) ? '外' : null;
  if (!where) return { known:false, note:'天目神名无效或不在内外神之列，攻击从略。' };
  return {
    known:true, tianMu:tm, where,
    note:`天目${tm}属${where}神（阴德至太阳为内、大炅至阴主为外），${where === '内' ? '可以攻外' : '可以攻内'}（卷六推内外）。`,
    source:'《太乙金镜式经》卷六·推内外以占攻击'
  };
}

/** 五音占灾（按算数） */
export function wuYin(n) {
  const k = n % 10 === 0 ? 10 : n % 10;
  const yin = WUYIN[k] || null;
  return { known:!!yin, suan:n, wuyin:yin, zhan:yin ? WUYIN_ZHAN[yin] : null,
    note:yin ? `算得${k}为${yin}，${WUYIN_ZHAN[yin]}有变（卷六推五音）。` : '此算无五音配比。',
    source:'《太乙金镜式经》卷六·推五音' };
}

export function boundaryNote() {
  return '太乙算数判定据《太乙金镜式经》卷六推孤单/多少/长短/三才/所主/五音/阴阳厄会/内外攻击原文，只依赖72局立成表已给的主客算数与天目/宫位，可严格计算；' +
    '此为术数文化层结构化参考，各派取用有异，非确定性预测，不构成现实决策依据。';
}

export const TaiyiSuan = { guDan, duoShao, changDuan, sanCai, suoZhu, eHui, neiGong, wuYin, boundaryNote };
export default TaiyiSuan;
