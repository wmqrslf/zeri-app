/**
 * taiyi-men.js — 太乙八门直使（《太乙金镜式经》四库本卷一「推八门用法」等 + 卷十「推太乙择日/择时法」）
 *
 * 【依据】识典古籍 SK1615（2026-12-31 抓取）：
 *  - 岁计八门直使（卷一·推八门占岁计法，王希明新术）：置上元甲子以来积年，求岁计八门，
 *    以大游纪法七百二十去之，不尽，以三分纪法二百四十除之，余以三十约之为直门数，
 *    不尽即直门所入年，命起开门以次休生门，左行八门周而复始。
 *    原书自例：「今开元十二年甲子即开门为直使，至三十一年甲午岁即休门为直使」——复核吻合。
 *  - 时计所直门（卷一·推八门用法）：张良旧法按甲丙己辛日（阳遁：甲日夜半开门、丙日日中生门、
 *    己日夜半惊门、辛日日中休门；阴遁：杜死伤景），三十时移门；王希明新术「太乙冬至夏至初临之时，
 *    门则随数起，时尽则移，不拘其甲丙己辛日」——即从二至交节起门，每三十时辰一移。
 *    阳遁四门：开、生、惊、休；阴遁四门：杜、死、伤、景。
 *  - 推冬至加时所直门法：置天正时实以二百四十去之，不尽以一百二十去之，不尽以三十约之为门数，
 *    命起开门以次而行。推夏至加时所直门法条文有阙字（门名脱），按阴遁四门序补位并标注。
 * 【边界】卷十择日法（无掩迫关击则吉）依赖天目/掩迫关击体系，跨层耦合未全接，仅存条文；
 *    择时法吉时判据「门具将发、阴阳和、主客无掩迫」依赖时计层门具将发细则（原文未详），仅存条文。
 *    术数文化层，不构成现实决策依据。
 */

import { shiJiOf } from './taiyi-suiji.js';

export const MEN_JI = { baseYear: 724, jinian: 1937281 };                       // 岁计上元甲子积年
const SUI_MEN = ['开', '休', '生', '伤', '杜', '景', '死', '惊'];               // 命起开门以次休生，左行八门
const YANG_MEN = ['开', '生', '惊', '休'];                                     // 阳遁四门（张良序）
const YIN_MEN = ['杜', '死', '伤', '景'];                                      // 阴遁四门（张良序）

/** 岁计八门直使：积年去720→去240→三十约之为直门数，命起开门以次休生 */
export function suiMenOf(year, opts = {}) {
  const bY = Number.isFinite(Number(opts.baseYear)) ? Number(opts.baseYear) : MEN_JI.baseYear;
  const bJ = Number.isFinite(Number(opts.jinian)) ? Number(opts.jinian) : MEN_JI.jinian;
  const y = Number(year);
  const j = bJ + (y - bY);
  if (!Number.isFinite(j) || j < 1) return { known: false, note: '需有效年份。' };
  const r720 = j % 720;
  const r240 = r720 % 240;
  const menShu = Math.floor(r240 / 30);        // 直门数（0-7）
  const ruMen = r240 % 30;                     // 入直门年数
  const men = SUI_MEN[menShu % 8];
  return { known: true, name: '岁计八门直使', year: y, jinian: j, r720, r240, menShu, ruMen, men,
    summary: `积${j}：去720余${r720}，去240余${r240}，直门数${menShu} ⇒ 岁计直使${men}门，入直第${ruMen + 1}年（每门30年）`,
    steps: [
      { label: '岁计积年', expr: '上元甲子起', value: j },
      { label: '大游纪法七百二十', expr: `${j} ÷ 720`, value: `余${r720}` },
      { label: '三分纪法二百四十', expr: `${r720} ÷ 240`, value: `余${r240}` },
      { label: '三十约之', expr: `${r240} ÷ 30`, value: `直门数${menShu}；入直${ruMen}年` },
      { label: '命起开门以次休生', expr: '左行八门周而复始', value: `${men}门` }
    ],
    source: '《太乙金镜式经》卷一·推八门占岁计法（识典 SK1615）；原书自例「开元十二年甲子即开门为直使，至三十一年甲午岁即休门为直使」复核吻合',
    rule: '去720→去240→三十约之为直门数，命起开门以次休生门左行八门' };
}

/**
 * 时计所直门：王希明新术（二至交节起门，三十时辰一移）。
 * 阳遁（冬至后）开生惊休；阴遁（夏至后）杜死伤景。附张良旧法对照说明。
 */
export function shiMenOf(year, month, day, hour, opts = {}) {
  const sj = shiJiOf(year, month, day, hour, opts);
  if (!sj.known) return { known: false, note: sj.note || '时计不可用。' };
  const t = sj.shiShi;                          // 二至以来时实（与 shiJiOf 同口径）
  const menShu = Math.floor(t / 30);
  const seq = sj.dun === '阳遁' ? YANG_MEN : YIN_MEN;
  const men = seq[menShu % 4];
  const ruMen = t % 30;
  return { known: true, name: '时计所直门', year: Number(year), dun: sj.dun, label: sj.label, shiShi: t,
    menShu: menShu % 4, ruMen, men,
    summary: `${sj.label}后时实${t}（第${Math.floor(t / 30)}个三十时段）：${sj.dun}直使${men}门（${sj.dun === '阳遁' ? '开生惊休' : '杜死伤景'}序，三十时辰一移）`,
    steps: [
      { label: '二至交节', value: `${sj.label}（${sj.dun}）` },
      { label: '时实', expr: '与太乙时计同口径', value: String(t) },
      { label: '三十时一移', expr: `${t} ÷ 30`, value: `门数${Math.floor(t / 30)}；入直${ruMen}时辰` },
      { label: '所直门', value: `${men}门（${seq.join('、')}序）` }
    ],
    source: '《太乙金镜式经》卷一·推八门用法/推冬至加时所直门法（识典 SK1615）：张良旧法甲丙己辛日三十时移门（自洽）；王希明新术二至交节起门不拘日。推夏至加时所直门条文有阙字，按阴遁四门序补位',
    rule: '阳遁开生惊休、阴遁杜死伤景，自二至交节起每三十时辰一移' };
}

/** 张良旧法对照：甲丙己辛日起门（相对冬至/夏至后甲子日的夜半与日中） */
export function zhangLiangMen(year, month, day, hour, opts = {}) {
  const sj = shiJiOf(year, month, day, hour, opts);
  if (!sj.known) return { known: false, note: sj.note || '时计不可用。' };
  const t = sj.shiShi;
  const menShu = Math.floor(t / 30);            // 30时=甲→丙→己→辛半个日干周期
  const seq = sj.dun === '阳遁' ? YANG_MEN : YIN_MEN;
  const men = seq[menShu % 4];
  const anchor = ['甲日夜半', '丙日日中', '己日夜半', '辛日日中'][menShu % 4];
  return { known: true, name: '张良旧法直门', dun: sj.dun, men, anchor,
    summary: `张良旧法：${sj.dun}自${anchor}起${men}门直使（三十时移门，不随王希明交节起门）`,
    source: '《太乙金镜式经》卷一·推八门用法所引张良旧法（识典 SK1615）' };
}

/**
 * 小游系直门（卷四·推三门具不具）：置演纪上元甲子所求积年与小游同（3361），
 * 以二百四十去之，不尽以三十约之为直门数，不尽筭外即直门所入年，命起开门次休生左行八门。
 * 原书自例：「假令上元甲子开门为直使，满三十年即休门为直使」。
 * 注：与卷一岁计直门（积1937281、去720）为两套口径，卷四三门具判定用本系。
 */
export function youMenOf(year, opts = {}) {
  const bY = Number.isFinite(Number(opts.baseYear)) ? Number(opts.baseYear) : 724;
  const bJ = Number.isFinite(Number(opts.jinian)) ? Number(opts.jinian) : 3361;
  const y = Number(year);
  const j = bJ + (y - bY);
  if (!Number.isFinite(j) || j < 1) return { known: false, note: '需有效年份。' };
  const r240 = j % 240;
  const menShu = Math.floor(r240 / 30);
  const ruMen = r240 % 30;
  const men = SUI_MEN[menShu % 8];
  return { known: true, name: '小游系直门', year: y, jinian: j, r240, menShu, ruMen, men,
    summary: `积${j}（演纪甲子系）：去240余${r240}，直门数${menShu} ⇒ 直使${men}门，入直第${ruMen + 1}年（每门30年）`,
    source: '《太乙金镜式经》卷四·推三门具不具（识典 SK1615）：置演纪上元甲子所求积年与小游同，以二百四十去之不尽以三十约之为直门数，命起开门次休生左行八门；原书自例「上元甲子开门为直使，满三十年即休门为直使」',
    rule: '演纪甲子积年去240、三十约之为直门数；年月日时直使同此法' };
}

/** 择时法判据说明（卷十·推太乙择时法，规则展示不判定） */
export const ZE_SHI_NOTE = {
  known: true,
  rule: '今所择时，但取时计，太乙门具将发，阴阳和，主客无掩迫，则为吉时。用此征伐、兴造庶务，百事利。',
  note: '吉时判定依赖时计层「门具将发」细则（原文未详）与主客掩迫体系，本 APP 未实现自动判定；岁计直门与时计直门已可查。',
  zeRiNote: '卷十推太乙择日：古法（太阴九地利客/太阳九天利主）王希明删去不取；以日计太乙局法看局在何元纪宫分定上下，无掩迫关击则某日可行师出军、征讨、兴造百事——判定依赖掩迫关击体系，待卷三掩击迫囚关格对法核对后接入。',
  source: '《太乙金镜式经》卷十·推太乙择日/推太乙择时法（识典 SK1615，2026-12-31）'
};

export const TaiyiMen = { suiMenOf, youMenOf, shiMenOf, zhangLiangMen, ZE_SHI_NOTE, MEN_JI, SUI_MEN, YANG_MEN, YIN_MEN };
export default TaiyiMen;
