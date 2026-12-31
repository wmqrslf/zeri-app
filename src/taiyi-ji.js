/**
 * taiyi-ji.js — 太乙诸基（《太乙金镜式经》四库本卷五：君基/臣基/民基/五福/大游/小游/四神/天乙/直符）
 *
 * 【依据】识典古籍 SK1615 卷五（2026-12-31 抓取）：
 *  - 推积年法：上元甲寅至开元十二年甲子积 285,011 筭；近元（汉安帝元初甲寅）积 611 筭，
 *    两者 mod360 同余（285011−611=284400=360×790），君臣民基用近元等价。
 *  - 君基：积年去大周360 → 以三十除之为邦数（不满为入邦年数），邦数命起戌邦顺行十二邦算外。
 *  - 臣基：去360 → 小周法36除之 → 又以三约之为邦数，命起戌邦顺行十二邦算外。
 *  - 民基：去360 → 小周十二去之，命起戌邦顺行十二邦算外。
 *  - 五福：独立积年（甲寅上元至开元十二年积 13,331 岁），大周法225去之 → 四五（45）约之为宫数，
 *    命起乾艮巽坤中（黄秘/黄始/黄室/黄庭/玄师）算外；原书自例「开元十二年甲子在辽东十一年」复核吻合。
 *  - 大游：同甲寅积年，「三十六年一移宫，命起七宫顺行八宫不游中五」；元法4320、小周288。
 *  - 小游：演纪上元甲子至开元十二年积 3,361 算（与四神天乙地乙直符同用），
 *    大周240去之 → 小周24除之 → 三约之为宫数，命起一宫顺行八宫算外。
 *  - 四神：积年去180 → 三十六除之为纪数（命起第一纪算外；五纪：甲子/庚子/丙子/壬子/戊子），
 *    入纪年以三除之为宫数，命起一宫顺行尽九宫、又以絳明玉三宫接之算外（12位×3年=36年=一纪）。
 *  - 天乙：入纪与四神同，三除为宫数，命起六宫顺行尽九宫、又以三宫接之（字面序列 6,7,8,9,3）。
 *  - 直符：入纪与四神同，命起五宫顺行尽九宫、又以三宫接之（字面序列 5,6,7,8,9,3）。
 * 【边界】大游天目/小游天目条文系「重留」体系（三处异文），不落地待考；直符章末「四神三元五纪立成」
 *    表文残缺不录入（同胜败钤决定）；天乙/直符「接三宫」循环按字面解读并标注。
 *    术数文化层，不构成现实决策依据。
 */

export const JI_BASE = { baseYear: 724, jinian: 285011, nearJinian: 611 };      // 君臣民基（甲寅上元/近元）
export const WUFU_BASE = { baseYear: 724, jinian: 13331 };                       // 五福/大游（甲寅上元）
export const YOU_BASE = { baseYear: 724, jinian: 3361 };                         // 小游/四神/天乙/直符（甲子上元）
export const GONG_GUA = { 1: '乾', 2: '离', 3: '艮', 4: '震', 6: '兑', 7: '坤', 8: '坎', 9: '巽' };
const OUTER = [1, 2, 3, 4, 6, 7, 8, 9];
const ZHI12 = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const WUFU_GONG = ['黄秘·乾(西北)', '黄始·艮(辽东)', '黄室·巽(东南)', '黄庭·坤(西南)', '玄师·中(洛阳)'];
const SISHEN_JI = ['第一纪甲子', '第二纪庚子', '第三纪丙子', '第四纪壬子', '第五纪戊子'];
const SISHEN_XU = ['一宫', '二宫', '三宫', '四宫', '五宫', '六宫', '七宫', '八宫', '九宫', '絳宫', '明堂', '玉堂'];
const TIANYI_XU = ['六宫', '七宫', '八宫', '九宫', '三宫'];
const ZHIFU_XU = ['五宫', '六宫', '七宫', '八宫', '九宫', '三宫'];

function jinianOf(year, base, opts = {}) {
  const bY = Number.isFinite(Number(opts.baseYear)) ? Number(opts.baseYear) : base.baseYear;
  const bJ = Number.isFinite(Number(opts.jinian)) ? Number(opts.jinian) : base.jinian;
  return bJ + (Number(year) - bY);
}

/** 君基：去360→÷30为邦数，命起戌邦顺行十二邦算外 */
export function junJiOf(year, opts = {}) {
  const j = jinianOf(year, JI_BASE, opts);
  if (!Number.isFinite(j) || j < 1) return { known: false, note: '需有效年份。' };
  const r360 = j % 360;
  const bangShu = Math.floor(r360 / 30);
  const ruBang = r360 % 30;
  const bang = ZHI12[(10 + bangShu) % 12]; // 戌=10，算外 q=0→戌
  return { known: true, name: '君基', jinian: j, r360, bangShu, ruBang, bang,
    summary: `积${j}：去360余${r360}，邦数${bangShu} ⇒ 君基在${bang}邦，入邦第${ruBang + 1}年（每邦30年）`,
    source: '《太乙金镜式经》卷五推君基太乙法（识典 SK1615）', rule: '去大周360，三十除之为邦数，命起戌邦顺行十二邦算外' };
}

/** 臣基：去360→÷36→又三约为邦数，命起戌邦顺行十二邦算外 */
export function chenJiOf(year, opts = {}) {
  const j = jinianOf(year, JI_BASE, opts);
  if (!Number.isFinite(j) || j < 1) return { known: false, note: '需有效年份。' };
  const r360 = j % 360;
  const r36 = r360 % 36;
  const bangShu = Math.floor(r36 / 3);
  const ruBang = r36 % 3;
  const bang = ZHI12[(10 + bangShu) % 12];
  return { known: true, name: '臣基', jinian: j, r360, r36, bangShu, ruBang, bang,
    summary: `积${j}：去360余${r360}，去36余${r36}，邦数${bangShu} ⇒ 臣基在${bang}邦，入邦第${ruBang + 1}年`,
    source: '《太乙金镜式经》卷五推臣基太乙法（识典 SK1615）', rule: '去360，小周法36除之，又三约为邦数，命起戌邦顺行十二邦算外' };
}

/** 民基：去360→小周十二去之，命起戌邦顺行十二邦算外（每年一移） */
export function minJiOf(year, opts = {}) {
  const j = jinianOf(year, JI_BASE, opts);
  if (!Number.isFinite(j) || j < 1) return { known: false, note: '需有效年份。' };
  const r360 = j % 360;
  const r12 = r360 % 12;
  const bang = ZHI12[(10 + r12) % 12];
  return { known: true, name: '民基', jinian: j, r360, r12, bang,
    summary: `积${j}：去360余${r360}，去12余${r12} ⇒ 民基在${bang}邦（每年一移）`,
    source: '《太乙金镜式经》卷五推民基太乙法（识典 SK1615）', rule: '去360，小周十二去之，命起戌邦顺行十二邦算外' };
}

/** 五福：独立积年13331，去225→45约之为宫数，命起乾艮巽坤中算外；开元十二年自例「辽东十一年」已复核 */
export function wuFuOf(year, opts = {}) {
  const j = jinianOf(year, WUFU_BASE, opts);
  if (!Number.isFinite(j) || j < 1) return { known: false, note: '需有效年份。' };
  const r225 = j % 225;
  const gongShu = Math.floor(r225 / 45);
  const ruGong = r225 % 45;
  const gong = WUFU_GONG[gongShu];
  return { known: true, name: '五福', jinian: j, r225, gongShu, ruGong, gong,
    summary: `积${j}：去225余${r225}，宫数${gongShu} ⇒ 五福在${gong}宫，入宫第${ruGong}年（每宫45年，225年一周）`,
    steps: [
      { label: '五福积年', expr: '甲寅上元', value: j },
      { label: '大周法二百二十五', expr: `${j} ÷ 225`, value: `余${r225}` },
      { label: '四五约之', expr: `${r225} ÷ 45`, value: `宫数${gongShu}；入宫${ruGong}年` },
      { label: '命起乾艮巽坤中', expr: '算外', value: gong }
    ],
    source: '《太乙金镜式经》卷五推五福太乙法（识典 SK1615）；原书自例「开元十二年甲子在辽东十一年也」＝积13331去225余56、宫数1黄始宫（辽东）、入宫11年，复核吻合',
    rule: '积年以大周法225去之，四五约之为宫数，命起乾艮巽坤中算外' };
}

/** 大游：同甲寅积年13331，去小周288→36年一移宫，命起七宫顺行八宫算外 */
export function daYouOf(year, opts = {}) {
  const j = jinianOf(year, WUFU_BASE, opts);
  if (!Number.isFinite(j) || j < 1) return { known: false, note: '需有效年份。' };
  const r288 = j % 288;
  const gongShu = Math.floor(r288 / 36);
  const ruGong = r288 % 36;
  const gong = OUTER[(6 + gongShu) % 8]; // 七宫=OUTER[5]，算外 q=0→七宫
  return { known: true, name: '大游', jinian: j, r288, gongShu, ruGong, gong, gua: GONG_GUA[gong],
    summary: `积${j}：去小周288余${r288}，36年一移 ⇒ 大游在${GONG_GUA[gong]}${gong}宫，入宫第${ruGong}年`,
    source: '《太乙金镜式经》卷五（识典 SK1615）：纪法720、元法4320、太乙小周288、太乙行宫36年一移，命起七宫顺行八宫不游中五',
    rule: '积年去太乙小周288，三十六年一移宫，命起七宫顺行八宫算外',
    note: '上元甲寅岁太乙在七宫；36年一移边界按积年直接取模（与五福开元例同构）' };
}

/** 小游：演纪积年3361，去240→去24→三约为宫数，命起一宫顺行八宫算外 */
export function xiaoYouOf(year, opts = {}) {
  const j = jinianOf(year, YOU_BASE, opts);
  if (!Number.isFinite(j) || j < 1) return { known: false, note: '需有效年份。' };
  const r240 = j % 240;
  const r24 = r240 % 24;
  const gongShu = Math.floor(r24 / 3);
  const ruGong = r24 % 3;
  const gong = OUTER[gongShu % 8];
  return { known: true, name: '小游', jinian: j, r240, r24, gongShu, ruGong, gong, gua: GONG_GUA[gong],
    summary: `积${j}：去240余${r240}，去24余${r24}，宫数${gongShu} ⇒ 小游在${GONG_GUA[gong]}${gong}宫，入宫第${ruGong}年（每宫3年）`,
    source: '《太乙金镜式经》卷五推小游太乙积年法（识典 SK1615）：演纪上元甲子至开元十二年积3361筭，与四神天乙地乙直符同用',
    rule: '积年去大周240，小周24除之，三约之为宫数，命起一宫顺行八宫算外' };
}

/** 四神：同积年3361，去180→36除之为纪数（五纪甲庚丙壬戊子）→入纪三除为宫数→命起一宫顺行尽九宫又接絳明玉 */
export function siShenOf(year, opts = {}) {
  const j = jinianOf(year, YOU_BASE, opts);
  if (!Number.isFinite(j) || j < 1) return { known: false, note: '需有效年份。' };
  const r180 = j % 180;
  const jiShu = Math.floor(r180 / 36);
  const ruJi = r180 % 36;
  const gongShu = Math.floor(ruJi / 3);
  const ruGong = ruJi % 3;
  const wei = SISHEN_XU[gongShu % 12];
  return { known: true, name: '四神', jinian: j, r180, jiShu, ruJi, jiName: SISHEN_JI[jiShu % 5], gongShu, ruGong, wei,
    summary: `积${j}：去180余${r180}，${SISHEN_JI[jiShu % 5]}入纪${ruJi}年，宫数${gongShu} ⇒ 四神在${wei}，入宫第${ruGong}年（每宫3年）`,
    source: '《太乙金镜式经》卷五推四神太乙法（识典 SK1615）：水神，积年去180，三十六除之为纪数命起第一纪算外（五纪：甲子庚子丙子壬子戊子），入纪三除为宫数，命起一宫顺行尽九宫又以絳宫明堂玉堂接之算外',
    rule: '12位序列×3年=36年=一纪（一至九宫含中五＋絳明玉）' };
}

/** 天乙：入纪与四神同，命起六宫顺行尽九宫又以三宫接之（字面序列 6,7,8,9,3 循环） */
export function tianYiOf(year, opts = {}) {
  const j = jinianOf(year, YOU_BASE, opts);
  if (!Number.isFinite(j) || j < 1) return { known: false, note: '需有效年份。' };
  const r180 = j % 180;
  const ruJi = r180 % 36;
  const gongShu = Math.floor(ruJi / 3);
  const wei = TIANYI_XU[gongShu % 5];
  return { known: true, name: '天乙', jinian: j, r180, ruJi, gongShu, wei,
    summary: `积${j}：入纪${ruJi}年，宫数${gongShu} ⇒ 天乙在${wei}（六七八九三循环，每宫3年）`,
    source: '《太乙金镜式经》卷五推天乙太乙法（识典 SK1615）：金神主兵革，命起六宫顺行尽九宫又以三宫接之算外',
    rule: '「顺行尽九宫又以三宫接之」按字面数值序列 6→7→8→9→3 循环（待考）' };
}

/** 直符：入纪与四神同，命起五宫顺行尽九宫又以三宫接之（字面序列 5,6,7,8,9,3 循环） */
export function zhiFuOf(year, opts = {}) {
  const j = jinianOf(year, YOU_BASE, opts);
  if (!Number.isFinite(j) || j < 1) return { known: false, note: '需有效年份。' };
  const r180 = j % 180;
  const ruJi = r180 % 36;
  const gongShu = Math.floor(ruJi / 3);
  const wei = ZHIFU_XU[gongShu % 6];
  return { known: true, name: '直符', jinian: j, r180, ruJi, gongShu, wei,
    summary: `积${j}：入纪${ruJi}年，宫数${gongShu} ⇒ 直符在${wei}（五六七八九三循环，每宫3年）`,
    source: '《太乙金镜式经》卷五推直符太乙法（识典 SK1615）：火神天帝使者，命起五宫顺行尽九宫又以三宫接之算外',
    rule: '「顺行尽九宫又以三宫接之」按字面数值序列 5→6→7→8→9→3 循环（待考）' };
}

/** 一次求全部诸基 */
export function allOf(year, opts = {}) {
  const list = [junJiOf, chenJiOf, minJiOf, wuFuOf, daYouOf, xiaoYouOf, siShenOf, tianYiOf, zhiFuOf]
    .map((f) => f(year, opts));
  return { known: list.every((x) => x.known), year: Number(year), items: list,
    source: '《太乙金镜式经》四库本卷五（识典古籍 SK1615，2026-12-31）',
    boundary: '三套积年体系并列（君臣民基285011/近元611同余；五福大游13331；小游四神天乙直符3361）；大游天目、小游天目属重留体系待考；直符章末立成表残缺不录；术数文化层，不构成现实决策依据。' };
}

export const TaiyiJi = { junJiOf, chenJiOf, minJiOf, wuFuOf, daYouOf, xiaoYouOf, siShenOf, tianYiOf, zhiFuOf, allOf, JI_BASE, WUFU_BASE, YOU_BASE };
export default TaiyiJi;
