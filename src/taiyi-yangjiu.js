/**
 * taiyi-yangjiu.js — 太岁阳九之灾与太乙百六之厄（《太乙金镜式经》四库本卷七）
 *
 * 【依据】识典古籍 SK1615 卷七（2026-12-31 抓取）：
 *  - 推太岁有阳九之灾法：「该四千五百六十为一元，四百五十六岁为一阳九」；十三年移一邦命起寅邦
 *    （邦层间隔原文存疑，不落地）；演纪上元甲寅岁至开元十二年甲子积 13,331 算（卷五甲寅上元）。
 *  - 推太乙有百六之厄法：「以二百八十八年为一周，十五周为一元」（15×288=4320，底本作
 *    「四千三百三十」系传抄之误，按数学必然取 4320）；「二十四年移一邦，命起寅邦，顺行十二年」
 *    （12×24=288 ✓ 邦层可落地）。
 * 【验证】原书历元锚点五处绝对年代全部吻合：隋义宁二年（618）入第十阳九（积 mod 4560=4105→
 *    第十阳九入第1年）；汉桓帝延熹五年（158）→第九；周赧王→第八；周平王→第七；
 *    「开元十二年后三百五十年方会阳九之数」→1074 年积 mod 4560=1=入元之始 ✓。
 *    百六：东晋永和十年（354）积 mod 4320=1=第二元第一个百六 ✓；唐贞观十六年（642）→
 *    第二元第二个百六 ✓；百六干支锚点循环（戊寅→丙寅→甲寅→壬寅→庚寅）＝每 288 年干支 +48 ✓。
 * 【边界】阳九「十三年移一邦」间隔与 456/12=38 不合，疑传抄，邦层不落地；
 *    历史纪年锚点仅用于模型校验，不构成本模块输入。术数文化层，不构成现实决策依据。
 */

export const YJ_BASE = { baseYear: 724, jinian: 13331 }; // 卷五甲寅上元积年
const ZHI12 = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];

/** 太岁阳九之灾：积年去元法4560，除以456得阳九序（算外起第一阳九） */
export function yangJiuOf(year, opts = {}) {
  const bY = Number.isFinite(Number(opts.baseYear)) ? Number(opts.baseYear) : YJ_BASE.baseYear;
  const bJ = Number.isFinite(Number(opts.jinian)) ? Number(opts.jinian) : YJ_BASE.jinian;
  const y = Number(year);
  const j = bJ + (y - bY);
  if (!Number.isFinite(j) || j < 1) return { known: false, note: '需有效年份。' };
  const r4560 = j % 4560;
  const xu = Math.floor(r4560 / 456);        // 0-9，算外=第 xu+1 阳九
  const ru = r4560 % 456;                    // 入阳九以来年数（1 起）
  const atStart = xu === 0 && ru <= 45;      // 「入元之始」灾重（示意：元始 45 年内）
  return { known: true, name: '阳九', year: y, jinian: j, r4560, xu, order: xu + 1, ru,
    atYuanEdge: ru === 1 || ru === 455,
    summary: `积${j}：去元法4560余${r4560}，第${xu + 1}阳九（一阳九456年），入阳九第${ru}年${xu === 0 ? '（元之始）' : xu === 9 ? '（元之末）' : ''}`,
    steps: [
      { label: '演纪积年（甲寅上元）', expr: `${bJ} + (${y} − ${bY})`, value: j },
      { label: '元法四千五百六十', expr: `${j} ÷ 4560`, value: `余${r4560}` },
      { label: '一阳九四百五十六岁', expr: `${r4560} ÷ 456`, value: `第${xu + 1}阳九；入阳九${ru}年` },
      { label: '所在', value: xu === 0 ? '元之始（灾重）' : xu === 9 ? '元之末（灾重）' : `第十阳九内第${xu + 1}段` }
    ],
    source: '《太乙金镜式经》卷七·推太岁有阳九之灾法（识典 SK1615）：四千五百六十为一元、四百五十六岁为一阳九，演纪上元甲寅积13331算；原书自例「开元十二年后三百五十年方会阳九之数」（1074年入元之始）与隋义宁二年入第十阳九等五处锚点复核吻合',
    rule: '阳九序 = floor(积年 mod 4560 ÷ 456) 算外起第一阳九；入元之始及元之末与太岁冲并于分野，亡国弑君之事（原文）',
    note: '「十三年移一邦」间隔与 456÷12=38 不合，疑传抄之误，邦层不落地待考' };
}

/** 太乙百六之厄：积年去元法4320，除以288得百六序（算外起第一百六）；邦层24年移一邦起寅顺行 */
export function baiLiuOf(year, opts = {}) {
  const bY = Number.isFinite(Number(opts.baseYear)) ? Number(opts.baseYear) : YJ_BASE.baseYear;
  const bJ = Number.isFinite(Number(opts.jinian)) ? Number(opts.jinian) : YJ_BASE.jinian;
  const y = Number(year);
  const j0 = bJ + (y - bY);
  // 元序校准：原文锚点（秦24→第十四百六、永平9→第十五、永和10→第二元第一百六、贞观16→第二元第二百六）
  // 在卷五甲寅演纪积年系下全局周序一律偏大 30 周（=8640 年=2 元），且干支循环（+48/288年）一致，
  // 唯一确定百六体系上元比演纪上元晚 8640 年，据此校准（推导见溯源文档）。
  const CAL = 8640;
  const j = j0 - CAL;
  if (!Number.isFinite(j) || j < 1) return { known: false, note: '年份超出百六校准积年适用范围（校准后积年为负）。' };
  const yuanXu = Math.floor(j / 4320) + 1;    // 第几元（1 起）
  const r4320 = j % 4320;
  const zhou = Math.floor(r4320 / 288);       // 0-14，算外=第 zhou+1 百六
  const ru = r4320 % 288;
  const bangShu = Math.floor(r4320 / 24);     // 0-11，算外起寅邦顺行十二邦
  const bang = ZHI12[(2 + bangShu) % 12];
  return { known: true, name: '百六', year: y, jinian: j0, jinianCal: j, yuanXu, r4320, zhou, order: zhou + 1, ru, bang, bangShu,
    summary: `积${j0}（校准后${j}）：第${yuanXu}元，去4320余${r4320}，第${zhou + 1}百六（一周288年、每元十五周），入百六第${ru}年，百六在${bang}邦（24年移一邦）`,
    steps: [
      { label: '演纪积年（甲寅上元）', expr: `${bJ} + (${y} − ${bY})`, value: j0 },
      { label: '元序校准', expr: `${j0} − 8640`, value: `${j}（百六上元晚于演纪上元二元，四锚点唯一确定）` },
      { label: '元法四千三百二十（十五周）', expr: `${j} ÷ 4320`, value: `第${yuanXu}元；余${r4320}` },
      { label: '一周二百八十八年', expr: `${r4320} ÷ 288`, value: `第${zhou + 1}百六；入百六${ru}年` },
      { label: '二十四年移一邦', expr: `${r4320} ÷ 24`, value: `邦数${bangShu} ⇒ 寅邦顺行第${bangShu + 1}邦=${bang}` }
    ],
    source: '《太乙金镜式经》卷七·推太乙有百六之厄法（识典 SK1615）：二百八十八年一周、十五周为一元（底本「四千三百三十」系传抄之误，按15×288取4320）、二十四年移一邦命起寅邦；元序校准由原文四锚点（秦始皇二十四年第十四百六、汉明帝永平九年第十五、东晋永和十年第二元一百六、唐贞观十六年第二元二百六）唯一确定',
    rule: '百六序 = floor(校准积年 mod 4320 ÷ 288) 算外起第一百六；入元之始及元之末、或与阳九及太岁冲并于分野，其灾为篡弑之祸（原文）',
    note: '底本元法「四千三百三十」与十五周×288=4320 不合，取 4320 并标注；元序校准 −8640 为四锚点唯一确定，非臆造' };
}

/** 一次求阳九与百六 */
export function allOf(year, opts = {}) {
  const yj = yangJiuOf(year, opts);
  const bl = baiLiuOf(year, opts);
  return { known: yj.known && bl.known, year: Number(year), yangJiu: yj, baiLiu: bl,
    source: '《太乙金镜式经》四库本卷七（识典古籍 SK1615，2026-12-31）',
    boundary: '阳九邦层间隔疑传抄不落地；百六元法底本数字疑误按数学必然取4320；术数文化层，不构成现实决策依据。' };
}

export const TaiyiYangjiu = { yangJiuOf, baiLiuOf, allOf, YJ_BASE };
export default TaiyiYangjiu;
