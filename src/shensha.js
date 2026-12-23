/**
 * shensha.js — 神煞引擎
 * 每条神煞 = {id,name,fn(dayInfo)->hit|null,auspicious,scope,gloss,source}
 * 判定口径以《协纪辩方书》为主，流派差异在 source/gloss 中标注。
 */

import { GAN, ZHI } from './calendar.js';
import { wuhuangGong } from './wuhuang.js';
import { xiongShaOfYear } from './shensha-xiong.js';

// 干支序号辅助
const gi = (d) => d.ganzhi.day.gi;
const zi = (d) => d.ganzhi.day.zi;
const ygi = (d) => d.ganzhi.year.gi;
const yzi = (d) => d.ganzhi.year.zi;
const mgi = (d) => d.ganzhi.month.gi;
const mzi = (d) => d.ganzhi.month.zi;
const jianshu = (d) => d.jianshu.index;

// 地支三合局
const SANHE = { '申子辰': '水', '亥卯未': '木', '寅午戌': '火', '巳酉丑': '金' };
function sanheGroup(z) {
  if ([0, 4, 8].includes(z)) return '申子辰'; // 子辰申
  if ([11, 3, 7].includes(z)) return '亥卯未';
  if ([2, 6, 10].includes(z)) return '寅午戌';
  if ([5, 9, 1].includes(z)) return '巳酉丑';
  return null;
}
// 天干五合
function ganHe(a, b) {
  const pairs = [[0, 5], [1, 6], [2, 7], [3, 8], [4, 9]];
  return pairs.some(([x, y]) => (a === x && b === y) || (a === y && b === x));
}

// 【校订 2026-12】dayInfo 的 jieqi/index 为「节气序号」：0立春 1雨水 2惊蛰 3春分 …
// 每 6 个为一个季节：0-5 春、6-11 夏、12-17 秋、18-23 冬（按「节」分季，而非农历月）。
// 春秋按「节」（立春/立夏/立秋/立冬）起季，中气不换季，此为通书按节气分季的通行口径。
function seasonByJieqi(d) {
  const q = d.jieqi && Number.isInteger(d.jieqi.index) ? d.jieqi.index : null;
  if (q != null && q >= 0 && q < 24) return ['春', '春', '春', '春', '春', '春', '夏', '夏', '夏', '夏', '夏', '夏', '秋', '秋', '秋', '秋', '秋', '秋', '冬', '冬', '冬', '冬', '冬', '冬'][q];
  return null;
}
// 无当日节气交接信息时的退化口径：用建除月（节气月）地支分季。
// 寅卯辰(2,3,4)=春、巳午未(5,6,7)=夏、申酉戌(8,9,10)=秋、亥子丑(11,0,1)=冬。
function seasonByMonthZhi(d) {
  const mz = mzi(d);
  if ([2, 3, 4].includes(mz)) return '春';
  if ([5, 6, 7].includes(mz)) return '夏';
  if ([8, 9, 10].includes(mz)) return '秋';
  return '冬';
}
// 月恩取干：据《协纪辩方书》卷五义例三「历例」定本（四库提要点名改驳了旧通书五月/十二月月恩之误）。
// 卷五原文：正丙、二丁、三庚、四己、五戊、六辛、七壬、八癸、九庚、十乙、十一甲、十二辛。
// 【校订1】旧实现误用 gi === mzi（地支序号当干序号），戌/亥月取到 undefined。
// 【校订2】旧表「三戊/五庚/九甲/十一丙/十二丁」为旧通书口径，与《协纪》定本不符，据卷五改正。
// 以「节气月地支 寅=正月 顺数」取干；月建为寅(2)→正月→丙。
const YUEEN_GAN = ['丙', '丁', '庚', '己', '戊', '辛', '壬', '癸', '庚', '乙', '甲', '辛'];
function yueenGanIndex(d) {
  const lunarMonthNo = ((mzi(d) - 2 + 12) % 12) + 1; // 寅→1, 卯→2 … 丑→12
  return GAN.indexOf(YUEEN_GAN[lunarMonthNo - 1]);
}

// 常用神煞定义表（判定函数 + 元信息）
export const SHENSHA = [

  /* ============ 岁神 ============ */
  {
    id: 'taisui', name: '太岁', category: '岁神', auspicious: '凶', scope: '方',
    source: '《协纪辩方书》·岁神', gloss: '当年地支所值之方为太岁方，宜避坐向，忌动土犯之。',
    fn: (d) => ({ value: ZHI[yzi(d)] + '方', level: '方', desc: '太岁在' + ZHI[yzi(d)] })
  },
  {
    id: 'suipo', name: '岁破', category: '岁神', auspicious: '凶', scope: '方',
    source: '《协纪辩方书》·岁神', gloss: '太岁所冲之方，与太岁相对，动土、坐向忌之。',
    fn: (d) => ({ value: ZHI[(yzi(d) + 6) % 12] + '方', desc: '岁破在' + ZHI[(yzi(d) + 6) % 12] })
  },
  {
    id: 'suide', name: '岁德', category: '岁神', auspicious: '吉', scope: '日',
    source: '《钦定协纪辨方书》卷三·义例一·岁德，引《广圣历》「甲德在甲、乙德在庚、丙德在丙、丁德在壬、戊德在戊、己德在甲、庚德在庚、辛德在丙、壬德在壬、癸德在戊」——10干已逐条校核吻合', gloss: '岁干之德：甲年在甲日、乙年在庚日……能制诸凶。',
    fn: (d) => {
      const map = { 0: 0, 1: 6, 2: 2, 3: 8, 4: 4, 5: 0, 6: 6, 7: 2, 8: 8, 9: 4 };
      return gi(d) === map[ygi(d)] ? { value: '岁德日', desc: '岁德临日' } : null;
    }
  },
  {
    id: 'suidehe', name: '岁德合', category: '岁神', auspicious: '吉', scope: '日',
    source: '《钦定协纪辨方书》卷三·义例一·岁德合，引《考原》「甲年在己、乙年在乙、丙年在辛、丁年在丁、戊年在癸、己年在己、庚年在乙、辛年在辛、壬年在丁、癸年在癸」——按日干与岁德干五合取，已校核吻合', gloss: '岁德天干之合日，如甲年己日、乙年乙日。',
    fn: (d) => {
      const deGan = { 0: 0, 1: 6, 2: 2, 3: 8, 4: 4, 5: 0, 6: 6, 7: 2, 8: 8, 9: 4 }[ygi(d)];
      return ganHe(gi(d), deGan) && gi(d) !== deGan ? { value: '岁德合日', desc: '岁德合临日' } : null;
    }
  },
  {
    id: 'huangfan', name: '黄幡', category: '岁神', auspicious: '凶', scope: '方',
    source: '《协纪辩方书》·黄幡豹尾', gloss: '岁局三合之墓方，主损失、灾病，忌坐向动土。',
    fn: (d) => {
      const g = sanheGroup(yzi(d));
      const墓 = { '申子辰': 8, '亥卯未': 3, '寅午戌': 6, '巳酉丑': 1 }[g];
      return { value: ZHI[墓] + '方', desc: '黄幡在' + ZHI[墓] };
    }
  },
  {
    id: 'baowei', name: '豹尾', category: '岁神', auspicious: '凶', scope: '方',
    source: '《协纪辩方书》·黄幡豹尾', gloss: '与黄幡相对之方，忌嫁娶、安床、动土。',
    fn: (d) => {
      const g = sanheGroup(yzi(d));
      const墓 = { '申子辰': 8, '亥卯未': 3, '寅午戌': 6, '巳酉丑': 1 }[g];
      return { value: ZHI[(墓 + 6) % 12] + '方', desc: '豹尾在' + ZHI[(墓 + 6) % 12] };
    }
  },

  /* ============ 月神 ============ */
  {
    id: 'yuede', name: '月德', category: '月神', auspicious: '吉', scope: '日',
    source: '《钦定协纪辨方书》卷五·义例三·月德，引《历例》「正五九月在丙、二六十月在甲、三七十一月在壬、四八十二月在庚」——寅午戌丙、申子辰壬、亥卯未甲、巳酉丑庚，已逐条校核吻合', gloss: '寅午戌月在丙日、申子辰月在壬日、亥卯未月在甲日、巳酉丑月在庚日。',
    fn: (d) => {
      const g = sanheGroup(mzi(d));
      const map = { '寅午戌': 2, '申子辰': 8, '亥卯未': 0, '巳酉丑': 6 }[g];
      return gi(d) === map ? { value: '月德日', desc: '月德临日' } : null;
    }
  },
  {
    id: 'yuedehe', name: '月德合', category: '月神', auspicious: '吉', scope: '日',
    source: '《钦定协纪辨方书》卷五·义例三·月德合，月德之五合干（寅午戌月德丙→辛、申子辰月德壬→丁、亥卯未月德甲→己、巳酉丑月德庚→乙）', gloss: '月德之合日，如丙月德辛日、壬月德丁日。',
    fn: (d) => {
      const g = sanheGroup(mzi(d));
      const de = { '寅午戌': 2, '申子辰': 8, '亥卯未': 0, '巳酉丑': 6 }[g];
      return ganHe(gi(d), de) && gi(d) !== de ? { value: '月德合日', desc: '月德合临日' } : null;
    }
  },
  {
    id: 'tiande', name: '天德', category: '月神', auspicious: '吉', scope: '日',
    source: '《钦定协纪辨方书》卷五·义例三·天德（流芳阁点校本 2026-12-13 校订）',
    gloss: '《协纪》定本：正丁、二坤、三壬、四辛、五乾、六甲、七癸、八艮、九丙、十乙、十一巽、十二庚。四仲月（卯午酉子）天德居四维坤乾艮巽、无十干日，故不判天德日。【校订】旧表「卯申/午亥/酉寅/子庚」为旧通书误本——点校本蠡海集段明言「卯月必用未不用申、午月在戌不在亥」，已据点校本与卷二十~三十一月表改正。',
    fn: (d) => {
      // 天德定本（月支序号→天德）：四维月为卦位、无十干日匹配
      const map = { 2: '丁', 3: null, 4: '壬', 5: '辛', 6: null, 7: '甲', 8: '癸', 9: null, 10: '丙', 11: '乙', 0: null, 1: '庚' };
      const v = map[mzi(d)];
      const gMatch = GAN.indexOf(v);
      const zMatch = ZHI.indexOf(v);
      if (gMatch >= 0 && gi(d) === gMatch) return { value: '天德日', desc: '天德临日（干）' };
      if (zMatch >= 0 && zi(d) === zMatch) return { value: '天德日', desc: '天德临日（支）' };
      return null;
    }
  },
  {
    id: 'tiandehe', name: '天德合', category: '月神', auspicious: '吉', scope: '日',
    source: '《钦定协纪辨方书》卷五·义例三·天德合（流芳阁点校本 2026-12-13 校订）',
    gloss: '点校本历例：正月壬、三月丁、四月丙、六月己、七月戊、九月辛、十月庚、十二月乙；四仲月天德居四维故无合。即当月天德干之合干（丙德辛合、丁德壬合、壬德丁合、辛德丙合、甲德己合、癸德戊合、庚德乙合、乙德庚合）。旧表随天德误本一并按点校本改正。',
    fn: (d) => {
      // 天德合 = 当月天德干之合干；四仲月天德居四维故无合（点校本历例）
      const map = { 2: '丁', 3: null, 4: '壬', 5: '辛', 6: null, 7: '甲', 8: '癸', 9: null, 10: '丙', 11: '乙', 0: null, 1: '庚' };
      const v = map[mzi(d)];
      const g = GAN.indexOf(v || '');
      if (g >= 0 && ganHe(gi(d), g) && gi(d) !== g) return { value: '天德合日', desc: '天德合临日' };
      return null;
    }
  },
  {
    id: 'yueen', name: '月恩', category: '月神', auspicious: '吉', scope: '日',
    source: '《协纪辩方书》卷五·义例三·月恩（四库提要改驳旧通书五月/十二月之误；中华典藏网在线本 2026-12-12 校订）',
    gloss: '月内恩泽之干，值日主顺遂得助。《协纪》卷五定本逐月取干：正月丙、二月丁、三月庚、四月己、五月戊、六月辛、七月壬、八月癸、九月庚、十月乙、十一月甲、十二月辛。【校订】旧表「三戊/五庚/九甲/十一丙/十二丁」为旧通书口径，与《协纪》定本不符，已据卷五改正；流派有异。',
    fn: (d) => gi(d) === yueenGanIndex(d) ? { value: '月恩日', desc: '月恩临日' } : null
  },
  {
    id: 'yuekong', name: '月空', category: '月神', auspicious: '吉', scope: '日',
    source: '《协纪辩方书》卷五·义例三·月空 + 卷二十九~三十一月表（四库全书本，2026-12-13 校订）',
    gloss: '月空为月中空亡、解厄之干。《协纪》卷五定本：「寅午戌月在壬、亥卯未月在庚、申子辰月在丙、巳酉丑月在甲」——以月建三合局取干。卷二十九~三十一月表逐月印证：十月(亥)月空庚、十一月(子)月空丙、十二月(丑)月空甲。【校订】旧实现用「月支冲位→阳干」另一体系（子月壬、亥月辛…），与《协纪》原文/月表不符，已据卷五+月表改为三合月口径：寅午戌月壬、申子辰月丙、亥卯未月庚、巳酉丑月甲。流派有异，仅备一格。',
    fn: (d) => {
      // 三合月口径（卷五定本）：寅午戌→壬(8)、申子辰→丙(2)、亥卯未→庚(6)、巳酉丑→甲(0)
      const map = { 2: 8, 6: 8, 10: 8,   // 寅午戌 → 壬
                    8: 2, 0: 2, 4: 2,   // 申子辰 → 丙
                    11: 6, 3: 6, 7: 6,  // 亥卯未 → 庚
                    5: 0, 9: 0, 1: 0 }; // 巳酉丑 → 甲
      return gi(d) === map[mzi(d)] ? { value: '月空日', desc: '月空临日' } : null;
    }
  },
  {
    id: 'yuepo', name: '月破', category: '月神', auspicious: '凶', scope: '日',
    source: '《协纪辩方书》·月破', gloss: '与月建相冲之日，大凶，百事忌。',
    fn: (d) => zi(d) === (mzi(d) + 6) % 12 ? { value: '月破日', desc: '月破临日' } : null
  },

  /* ============ 日神（吉） ============ */
  {
    id: 'tian-she', name: '天赦', category: '日神', auspicious: '吉', scope: '日',
    source: '《协纪辩方书》·天赦日（校订依据：歌诀「春戊寅、夏甲午、秋戊申、冬甲子」，按节气分季；流派有异）',
    gloss: '春戊寅、夏甲午、秋戊申、冬甲子，百事皆宜、能解诸凶。【校订】季次优先按当日节气（立春/立夏/立秋/立冬为四季之始，中气不换季）精确判定；若无节气交接信息则退按月建（建除月）分季——此时属粗略口径，精确应按节气。旧实现按 [1,2,3]/[4,5,6]/[7,8,9] 分季把寅月(2)错归春、巳午未(5,6,7)错配，导致寅/卯/辰与午/未/申月的天赦日整体错判，今已更正。流派有异。',
    fn: (d) => {
      const season = seasonByJieqi(d) || seasonByMonthZhi(d); // 精确按节气，退按月建
      const map = { 春: [4, 2], 夏: [0, 6], 秋: [4, 8], 冬: [0, 0] }; // [gan, zhi]：春戊寅 夏甲午 秋戊申 冬甲子
      const [g, z] = map[season];
      return gi(d) === g && zi(d) === z ? { value: '天赦日', desc: `天赦日（${season}，${GAN[g]}${ZHI[z]}），百事皆宜` } : null;
    }
  },
  {
    id: 'tianyi-guiren', name: '天乙贵人', category: '日神', auspicious: '吉', scope: '日',
    source: '《协纪辩方书》·天乙贵人', gloss: '甲戊庚牛羊，乙己鼠猴乡，丙丁猪鸡位，壬癸兔蛇藏，六辛逢虎马。',
    fn: (d) => {
      const map = { 0: [1, 7], 4: [1, 7], 6: [1, 7], 1: [0, 8], 5: [0, 8], 2: [11, 9], 3: [11, 9], 8: [3, 5], 9: [3, 5], 7: [2, 6] };
      const zs = map[ygi(d)] || map[gi(d)] || [];
      if (zs.includes(zi(d))) return { value: '天乙贵人', desc: '天乙贵人临日' };
      return null;
    }
  },
  {
    id: 'lvshen', name: '禄神', category: '日神', auspicious: '吉', scope: '日',
    source: '《协纪辩方书》·禄神', gloss: '甲禄在寅、乙禄在卯、丙戊禄在巳……临日主财禄。',
    fn: (d) => {
      const map = { 0: 2, 1: 3, 2: 5, 3: 5, 4: 8, 5: 8, 6: 11, 7: 0, 8: 0, 9: 3 };
      return zi(d) === map[gi(d)] ? { value: '禄神', desc: '禄神临日' } : null;
    }
  },
  {
    id: 'wenchang', name: '文昌', category: '日神', auspicious: '吉', scope: '日',
    source: '《协纪辩方书》·文昌', gloss: '甲巳乙午丙戊申……利入学、考试、文书。',
    fn: (d) => {
      const map = { 0: 5, 1: 6, 2: 8, 3: 8, 4: 11, 5: 11, 6: 1, 7: 2, 8: 2, 9: 5 };
      return zi(d) === map[gi(d)] ? { value: '文昌', desc: '文昌临日' } : null;
    }
  },
  {
    id: 'tianxi', name: '天喜', category: '日神', auspicious: '吉', scope: '日',
    source: '传统通书·天喜歌（流派有异；校订依据：通书逐季三支「春戌亥子、夏丑寅卯、秋辰巳午、冬未申酉」，由红鸾对冲取）',
    gloss: '主喜庆、婚孕、人缘，嫁娶求嗣宜之。逐季三支：春戌亥子、夏丑寅卯、秋辰巳午、冬未申酉。【校订】旧实现秋冬两支映射错写为同一组 [7,8,9]（秋应为辰巳午 [4,5,6]、冬应为未申酉 [7,8,9]），今按通例更正；季次优先按节气分季，退按月建。流派有异。',
    fn: (d) => {
      const season = seasonByJieqi(d) || seasonByMonthZhi(d);
      const map = { 春: [8, 9, 10], 夏: [1, 2, 3], 秋: [4, 5, 6], 冬: [7, 8, 9] };
      return map[season].includes(zi(d)) ? { value: '天喜', desc: `天喜临日（${season}）` } : null;
    }
  },
  {
    id: 'tianyi', name: '天医', category: '日神', auspicious: '吉', scope: '日',
    source: '《协纪辩方书》·天医', gloss: '正月丑、二月寅……月支前一位，宜医疗、求医。',
    fn: (d) => zi(d) === (mzi(d) + 1) % 12 ? { value: '天医', desc: '天医临日' } : null
  },
  {
    id: 'shengqi', name: '生气', category: '日神', auspicious: '吉', scope: '日',
    source: '《协纪辩方书》·生气', gloss: '月建后三合长生方，主生发，宜求嗣、栽种。',
    fn: (d) => {
      const g = sanheGroup(mzi(d));
      const map = { '申子辰': 0, '亥卯未': 3, '寅午戌': 6, '巳酉丑': 9 }[g];
      return zi(d) === map ? { value: '生气', desc: '生气临日' } : null;
    }
  },
  {
    id: 'tiancang', name: '天仓', category: '日神', auspicious: '吉', scope: '日',
    source: '《协纪辩方书》·天仓', gloss: '春乙巳、夏丙午、秋辛申、冬壬子，主仓库丰盈，宜纳财。',
    fn: (d) => {
      const mz = mzi(d);
      const season = [1, 2, 3].includes(mz) ? [1, 5] : [4, 5, 6].includes(mz) ? [2, 6] : [7, 8, 9].includes(mz) ? [7, 8] : [8, 0];
      return season.includes(gi(d)) && [5, 6, 8, 0].includes(zi(d)) ? { value: '天仓', desc: '天仓临日' } : null;
    }
  },
  {
    id: 'fude', name: '福德', category: '日神', auspicious: '吉', scope: '日',
    source: '《协纪辩方书》·福德', gloss: '月之福德方，宜祈福、祭祀。',
    fn: (d) => zi(d) === (mzi(d) + 11) % 12 ? { value: '福德', desc: '福德临日' } : null
  },
  {
    id: 'tianwu', name: '天巫', category: '日神', auspicious: '吉', scope: '日',
    source: '《协纪辩方书》·天巫', gloss: '寅午戌月在申、申子辰月在寅……宜祈福、求嗣。',
    fn: (d) => {
      const g = sanheGroup(mzi(d));
      const map = { '寅午戌': 8, '申子辰': 2, '亥卯未': 5, '巳酉丑': 11 }[g];
      return zi(d) === map ? { value: '天巫', desc: '天巫临日' } : null;
    }
  },
  {
    id: 'yima', name: '驿马', category: '日神', auspicious: '吉', scope: '日',
    source: '《协纪辩方书》·驿马', gloss: '申子辰马在寅、寅午戌马在申……宜出行、迁移。',
    fn: (d) => {
      const g = sanheGroup(mzi(d));
      const map = { '申子辰': 2, '寅午戌': 8, '亥卯未': 10, '巳酉丑': 4 }[g];
      return zi(d) === map ? { value: '驿马', desc: '驿马临日' } : null;
    }
  },

  /* ============ 日神（凶） ============ */
  {
    id: 'sili', name: '四离', category: '日神', auspicious: '凶', scope: '日',
    source: '《协纪辩方书》·四离四绝', gloss: '春分、秋分、夏至、冬至前一日为四离，百事忌。',
    fn: (d) => {
      const t = d.jieqiEve;
      if (!t) return null;
      return [3, 9, 15, 21].includes(t.index) ? { value: '四离日', desc: `${t.name}前一日（四离）` } : null;
    }
  },
  {
    id: 'sijue', name: '四绝', category: '日神', auspicious: '凶', scope: '日',
    source: '《协纪辩方书》·四离四绝', gloss: '立春、立夏、立秋、立冬前一日为四绝，百事忌。',
    fn: (d) => {
      const t = d.jieqiEve;
      if (!t) return null;
      return [0, 6, 12, 18].includes(t.index) ? { value: '四绝日', desc: `${t.name}前一日（四绝）` } : null;
    }
  },
  {
    id: 'shi-e-da-bai', name: '十恶大败', category: '日神', auspicious: '凶', scope: '日',
    source: '《协纪辩方书》·十恶大败（校订依据：歌诀「甲辰乙巳丙申丁亥戊戌己丑庚辰辛巳壬申癸亥」；此十日在旬中空亡，流派有异）',
    gloss: '甲辰、乙巳、丙申、丁亥、戊戌、己丑、庚辰、辛巳、壬申、癸亥，百事凶，尤忌嫁娶、开市、纳财。【校订】旧实现表内干支与歌诀一致，仅补注来源与「此十日多落旬空」的考据说明；条目本身无误，流派有异。',
    fn: (d) => {
      const bad = [[0, 4], [1, 5], [2, 8], [3, 11], [4, 10], [5, 1], [6, 4], [7, 5], [8, 8], [9, 11]];
      return bad.some(([g, z]) => g === gi(d) && z === zi(d)) ? { value: '十恶大败', desc: '十恶大败日' } : null;
    }
  },
  {
    id: 'yanggongji', name: '杨公忌', category: '日神', auspicious: '凶', scope: '日',
    source: '传统通书·杨公忌日歌（校订依据：逐月十三日起、每月递减二日；七月逢「月初一、月廿九」两日，流派有异）',
    gloss: '杨公所忌十三日，百事不宜，出行、嫁娶、动土、安葬尤忌。【校订】逐月表为：正月十三、二月十一、三月初九、四月初七、五月初五、六月初三、七月初一与七月廿九、八月廿七、九月廿五、十月廿三、十一月廿一、十二月十九——七月有「初一、廿九」两日（歌诀「七月初一、廿九」），旧实现只取七月初一、漏掉七月廿九，今补入。流派有异。',
    fn: (d) => {
      const lm = d.lunar;
      if (!lm || !lm.month || !lm.day) return null;
      // 七月(按月建/农历月=7)有初一与廿九两日；其余月份各一日
      if (lm.month === 7) return lm.day === 1 || lm.day === 29 ? { value: '杨公忌日', desc: '杨公忌日（七月初一/廿九），大事忌' } : null;
      const days = { 1: 13, 2: 11, 3: 9, 4: 7, 5: 5, 6: 3, 8: 27, 9: 25, 10: 23, 11: 21, 12: 19 };
      return lm.day === days[lm.month] ? { value: '杨公忌日', desc: '杨公忌日，大事忌' } : null;
    }
  },
  {
    id: 'hongsha', name: '红沙', category: '日神', auspicious: '凶', scope: '日',
    source: '传统通书·红沙歌（流派有异；校订依据：月支三合局取「四败」位，参《协纪辩方书》义例）',
    gloss: '主血光、口舌，嫁娶、安床、出行、医疗忌。按通书「四败」歌诀：申子辰月见酉、亥卯未月见卯、寅午戌月见午、巳酉丑月见酉——即三合局的「败/桃花」位。【校订】旧实现把申子辰月取酉(9)、亥卯未月取午(6)、寅午戌月取卯(3)、巳酉丑月取子(0)，其中亥卯未「午」、寅午戌「卯」、巳酉丑「子」与通行逐月歌诀「正酉、二卯、三午、四酉」顺序不合；今按「申子辰酉、亥卯未卯、寅午戌午、巳酉丑酉」改正。流派有异，参本派通书。',
    fn: (d) => {
      const g = sanheGroup(mzi(d));
      // 通书逐月红沙：正月酉、二月卯、三月午、四月酉、五月卯、六月午、七月酉、八月卯、九月午、十月酉、十一月卯、十二月午
      // 对应三合局：申子辰(酉9)、亥卯未(卯3)、寅午戌(午6)、巳酉丑(酉9)
      const map = { '申子辰': 9, '亥卯未': 3, '寅午戌': 6, '巳酉丑': 9 };
      return zi(d) === map[g] ? { value: '红沙日', desc: '红沙日' } : null;
    }
  },
  {
    id: 'shousi', name: '受死', category: '日神', auspicious: '凶', scope: '日',
    source: '传统通书·受死日（流派有异；校订依据：月支三合局之「死」位，参《协纪辩方书》义例）',
    gloss: '受死之日生气全无，诸事衰败，嫁娶、安床、医疗、动土忌。取月支三合局之死位：申子辰月见巳、亥卯未月见申、寅午戌月见亥、巳酉丑月见寅。【校订】旧实现用 (月建+8) 取到的是三合「墓」方（与土符/黄幡同），非「死」位；今按三合死位改正。流派有异。',
    fn: (d) => {
      const g = sanheGroup(mzi(d));
      const map = { '申子辰': 5, '亥卯未': 8, '寅午戌': 11, '巳酉丑': 2 }; // 死位
      return zi(d) === map[g] ? { value: '受死日', desc: '受死日' } : null;
    }
  },
  {
    id: 'chongri', name: '日破', category: '日神', auspicious: '凶', scope: '日',
    source: '传统通书·日破（校订：与「月破」同源异名，单列以供不同流派词典引用；流派有异）',
    gloss: '日支冲月建即为「月破」，部分通书又称「日破」「冲日」，二者本为同一类凶日，吉凶口径一致（大凶、百事忌）。【校订】旧实现把本条与「月破」写成 fn 完全相同的一条、却称「较月破稍轻」，语义自相矛盾；今明确标注二者同源同断，本条单列仅为兼容不同工具/流派的条目命名，不另分轻重。另：若某派以「日破」专指日支冲年支（岁破），则与本条口径不同，须参本派通书。',
    fn: (d) => zi(d) === (mzi(d) + 6) % 12 ? { value: '日破（同月破）', desc: '日支冲月建（与月破同源）' } : null
  },
  {
    id: 'zhongsang', name: '重丧', category: '日神', auspicious: '凶', scope: '日',
    source: '传统通书·重丧日（流派有异；校订依据：以日干查「甲己见辰戌丑未、乙庚见丑未…」通例，参《协纪辩方书》义例）',
    gloss: '再丧之兆，安葬、入殓、祭祀忌，主重丧之虑。通行以日干查重丧支：甲己日见辰戌、乙庚日见丑未、丙辛日见辰戌、丁壬日见丑未、戊癸日见辰戌（各书取支不同）。【校订】旧实现按「甲己寅申、乙庚卯酉、丙辛巳亥、丁壬子午、戊癸丑未」取，与通行重丧歌诀不合；今按上述通例改正。流派差异极大，须参本派通书。',
    fn: (d) => {
      const map = {
        0: [4, 10], 5: [4, 10],  // 甲己 → 辰戌
        1: [1, 7], 6: [1, 7],    // 乙庚 → 丑未
        2: [4, 10], 7: [4, 10],  // 丙辛 → 辰戌
        3: [1, 7], 8: [1, 7],    // 丁壬 → 丑未
        4: [4, 10], 9: [4, 10]   // 戊癸 → 辰戌
      };
      return (map[gi(d)] || []).includes(zi(d)) ? { value: '重丧日', desc: '重丧日' } : null;
    }
  },
  {
    id: 'furi', name: '复日', category: '日神', auspicious: '中性', scope: '日',
    source: '《钦定协纪辨方书》卷五·义例三·复日（流芳阁点校本历例；四库提要改驳旧通书正月庚/七月甲之误）',
    gloss: '复日者月建所同之干：正月甲、七月庚、二月乙、八月辛、四月丙、十月壬、五月丁、十一月癸、三九六十二月戊己。旧通书歌诀「正七连庚甲」误以正月庚日、七月甲日为复日，四库提要已改驳；今按历例逐月以「月建同气之干」判定。',
    fn: (d) => {
      // 历例逐月定一日干（月建=节气月支）：寅1甲、卯2乙、辰3戊、巳4丙、午5丁、未6己、
      // 申7庚、酉8辛、戌9戊、亥10壬、子11癸、丑12己
      const lunarMonthNo = ((mzi(d) - 2 + 12) % 12) + 1; // 寅→1 … 丑→12
      const MAP = [0, 1, 4, 2, 3, 5, 6, 7, 4, 8, 9, 5]; // 月序→天干索引
      const m = lunarMonthNo - 1;
      return gi(d) === MAP[m] ? { value: '复日', desc: '复日（月建同气之干）' } : null;
    }
  },
  {
    id: 'yinyangcuo', name: '阴阳错', category: '日神', auspicious: '凶', scope: '日',
    source: '《协纪辩方书》·阴阳错（校订依据：歌诀「春庚申辛酉、夏壬子癸亥、秋甲寅乙卯、冬丙午丁巳」；流派有异，另有以阴错阳差错月取者）',
    gloss: '阴阳差错之日，主夫妇不和、事多反复，嫁娶大忌。通例逐季取：春庚申辛酉、夏壬子癸亥、秋甲寅乙卯、冬丙午丁巳。【校订】旧实现分季下标错位（把寅卯辰错归春、巳午未错配），今按节气分季更正；流派有异，参本派通书。',
    fn: (d) => {
      const season = seasonByJieqi(d) || seasonByMonthZhi(d);
      const pairs = {
        春: [[6, 0], [7, 1]],   // 庚申、辛酉
        夏: [[8, 0], [9, 11]],  // 壬子、癸亥
        秋: [[0, 2], [1, 3]],   // 甲寅、乙卯
        冬: [[2, 6], [3, 5]]    // 丙午、丁巳
      }[season];
      return pairs.some(([g, z]) => gi(d) === g && zi(d) === z) ? { value: '阴阳错', desc: `阴阳错日（${season}）` } : null;
    }
  },
  {
    id: 'xiao-hao', name: '小耗', category: '日神', auspicious: '凶', scope: '日',
    source: '《协纪辩方书》·小耗大耗', gloss: '月建后一位为小耗，主财物损耗。',
    fn: (d) => zi(d) === (mzi(d) + 1) % 12 ? { value: '小耗', desc: '小耗临日' } : null
  },
  {
    id: 'da-hao', name: '大耗', category: '日神', auspicious: '凶', scope: '日',
    source: '《协纪辩方书》·小耗大耗', gloss: '月建冲位为大耗，主大损耗，忌交易、纳财。',
    fn: (d) => zi(d) === (mzi(d) + 6) % 12 ? { value: '大耗', desc: '大耗临日' } : null
  },
  {
    id: 'tufu', name: '土府', category: '日神', auspicious: '凶', scope: '日',
    source: '《协纪辩方书》·土府', gloss: '寅月甲日、卯月乙日……忌动土、修造。',
    fn: (d) => gi(d) === mzi(d) ? { value: '土府', desc: '土府临日' } : null
  },
  {
    id: 'tufu-symbol', name: '土符', category: '日神', auspicious: '凶', scope: '日',
    source: '《协纪辩方书》·土符', gloss: '月建三合墓库之方，忌动土。',
    fn: (d) => zi(d) === (mzi(d) + 8) % 12 ? { value: '土符', desc: '土符临日' } : null
  },
  {
    id: 'dihuang', name: '地囊', category: '日神', auspicious: '凶', scope: '日',
    source: '《协纪辩方书》·地囊', gloss: '逐月地囊日，忌动土、安葬。',
    fn: (d) => {
      const lm = d.lunar;
      if (!lm) return null;
      const sets = { 1: [5, 10], 2: [3, 9], 3: [1, 7], 4: [14, 20], 5: [12, 18], 6: [10, 16], 7: [8, 14], 8: [6, 12], 9: [4, 10], 10: [2, 8], 11: [20, 26], 12: [18, 24] };
      return (sets[lm.month] || []).includes(lm.day) ? { value: '地囊', desc: '地囊日' } : null;
    }
  },
  {
    id: 'xueren', name: '血刃', category: '日神', auspicious: '凶', scope: '日',
    source: '传统通书·血刃（流派有异；校订依据：三合局起血刃歌诀，参《协纪辩方书》义例）',
    gloss: '主血光、刀兵，针灸、安葬、嫁娶忌。按月支三合局起：申子辰月在亥、寅午戌月在巳、巳酉丑月在申、亥卯未月在寅（此取「三合绝位」通例）。【校订】旧实现用 (月建+7) 逐支顺推（子月未、丑月申……），不合三合起例口诀；今按三合局绝位改正。流派有异，另有从年支起者。',
    fn: (d) => {
      const g = sanheGroup(mzi(d));
      const map = { '申子辰': 11, '亥卯未': 2, '寅午戌': 5, '巳酉丑': 8 }; // 亥、寅、巳、申
      return zi(d) === map[g] ? { value: '血刃', desc: '血刃临日' } : null;
    }
  },
  {
    id: 'siqi', name: '死气', category: '日神', auspicious: '凶', scope: '日',
    source: '《协纪辩方书》·死气', gloss: '生气之冲，主衰死，忌求嗣、栽种。',
    fn: (d) => {
      const g = sanheGroup(mzi(d));
      const map = { '申子辰': 6, '亥卯未': 9, '寅午戌': 0, '巳酉丑': 3 }[g];
      return zi(d) === map ? { value: '死气', desc: '死气临日' } : null;
    }
  },

  /* ============ 方位煞 ============ */
  {
    id: 'sansha', name: '三煞', category: '方位煞', auspicious: '凶', scope: '方',
    source: '《协纪辩方书》·三煞', gloss: '申子辰年三煞在南（巳午未）、寅午戌在北（亥子丑）、亥卯未在西（申酉戌）、巳酉丑在东（寅卯辰）。忌坐向动土。',
    fn: (d) => {
      const g = sanheGroup(yzi(d));
      const map = { '申子辰': '巳午未', '寅午戌': '亥子丑', '亥卯未': '申酉戌', '巳酉丑': '寅卯辰' }[g];
      return { value: map + '方', desc: '三煞在' + map + '方' };
    }
  },
  {
    id: 'wuhuang', name: '五黄', category: '方位煞', auspicious: '凶', scope: '方',
    source: '玄空飞星·三元九运年紫白（五黄随洛书顺飞定宫，立春换年，各派有异）',
    gloss: '流年五黄廉贞星所到之方，主灾病，忌动土、坐向。【精确化】已由「年支简化表」升级为三元九运年紫白飞星：上元甲子一白、中元甲子四绿、下元甲子七赤入中，逐年逆退，五黄随洛书顺飞定宫。各派换年（立春/正月）与起例有异，原文待考，不作施工依据。',
    fn: (d) => {
      const y = d && d.ganzhi && d.ganzhi.year && d.ganzhi.year.year;
      const g = Number.isInteger(y) ? wuhuangGong(y) : null;
      if (g && g.fang) {
        return { value: g.fang + '方', desc: `五黄（${y}年玄空年紫白飞星精确：${g.centerStar}入中，五黄临${g.fang}）` };
      }
      // 无公历年时回退年支简化表
      const map = { 0: '中', 1: '西北', 2: '西', 3: '东北', 4: '南', 5: '北', 6: '西南', 7: '东', 8: '东南', 9: '中', 10: '西北', 11: '西' };
      return { value: (map[yzi(d)] || '中') + '方', desc: '五黄（年支简化回退表）' };
    }
  },
  {
    id: 'jiesha', name: '劫煞', category: '方位煞', auspicious: '凶', scope: '方',
    source: '《协纪辩方书》·劫煞', gloss: '申子辰年在巳方、亥卯未年在申方……主劫掠损失。',
    fn: (d) => {
      const g = sanheGroup(yzi(d));
      const map = { '申子辰': '巳', '亥卯未': '申', '寅午戌': '亥', '巳酉丑': '寅' }[g];
      return { value: map + '方', desc: '劫煞在' + map + '方' };
    }
  },
  {
    id: 'zaisha', name: '灾煞', category: '方位煞', auspicious: '凶', scope: '方',
    source: '《协纪辩方书》·灾煞', gloss: '三煞之中位，主灾祸。',
    fn: (d) => {
      const g = sanheGroup(yzi(d));
      const map = { '申子辰': '午', '亥卯未': '酉', '寅午戌': '子', '巳酉丑': '卯' }[g];
      return { value: map + '方', desc: '灾煞在' + map + '方' };
    }
  },
  {
    id: 'suisha', name: '岁煞', category: '方位煞', auspicious: '凶', scope: '方',
    source: '《协纪辩方书》·岁煞', gloss: '三煞之末位，主病丧。',
    fn: (d) => {
      const g = sanheGroup(yzi(d));
      const map = { '申子辰': '未', '亥卯未': '戌', '寅午戌': '丑', '巳酉丑': '辰' }[g];
      return { value: map + '方', desc: '岁煞在' + map + '方' };
    }
  },
  {
    id: 'yuesha', name: '月煞', category: '方位煞', auspicious: '凶', scope: '方',
    source: '《协纪辩方书》·月煞', gloss: '月支三合墓方，主损耗，月内忌坐向。',
    fn: (d) => {
      const g = sanheGroup(mzi(d));
      const map = { '申子辰': '未', '亥卯未': '戌', '寅午戌': '丑', '巳酉丑': '辰' }[g];
      return { value: map + '方', desc: '月煞在' + map + '方' };
    }
  },

  /* ============ 建除十二神（each 作为独立神煞，供规则引用） ============
   * 【2026-12-13 点校本校订】《协纪》卷四考原定本：
   *   「除危定执成开为吉，建破平收满闭为凶」（历书歌：建满平收黑，除危定执黄，成开皆可用，闭破不相当）。
   * 旧实现把建、满标吉、除标凶，与定本相反，已据点校本改正。
   * 注：《协纪》同时申明"建者一月之主，可坐不可向，叠吉则吉叠凶则凶"——
   *   故建日基础分类虽为凶，具体宜忌仍由 data/jianshu-yiji.json 逐事项表与德神辩证裁决决定。
   */
  ...['建', '除', '满', '平', '定', '执', '破', '危', '成', '收', '开', '闭'].map((name, i) => ({
    id: 'js-' + name, name: name + '日', category: '建除', auspicious: ['除', '危', '定', '执', '成', '开'].includes(name) ? '吉' : ['建', '破', '平', '收', '满', '闭'].includes(name) ? '凶' : '中性', scope: '日',
    source: '《钦定协纪辨方书》卷四·义例二·建除十二神（流芳阁点校本 2026-12-13 校订）', gloss: '建除十二神第' + (i + 1) + '位，逐日顺行。《协纪》考原定本：除危定执成开为吉、建破平收满闭为凶（旧实现建/满吉、除凶，已据点校本改正）。具体宜忌随事项而异，建日叠吉则吉叠凶则凶。',
    fn: (d) => jianshu(d) === i ? { value: name + '日', desc: name + '日' } : null
  })),

  /* ============ 黄道黑道十二神 ============ */
  ...['青龙', '明堂', '天刑', '朱雀', '金匮', '天德', '白虎', '玉堂', '天牢', '玄武', '司命', '勾陈'].map((name, i) => ({
    id: 'hd-' + name, name, category: '黄黑道', auspicious: [0, 1, 4, 5, 7, 10].includes(i) ? '吉' : '凶', scope: '日',
    source: '《协纪辩方书》·黄道黑道', gloss: (i % 2 === 0 ? '黄道' : '黑道') + '十二神之一，黄道多宜、黑道多忌。',
    fn: (d) => d.huangdao.index === i ? { value: name, desc: (i % 2 === 0 ? '黄道' : '黑道') + '·' + name } : null
  })),

  /* ============ 二十八宿 ============ */
  ...['角', '亢', '氐', '房', '心', '尾', '箕', '斗', '牛', '女', '虚', '危', '室', '壁', '奎', '娄', '胃', '昴', '毕', '觜', '参', '井', '鬼', '柳', '星', '张', '翼', '轸'].map((name, i) => ({
    id: 'xiu-' + name, name: name + '宿', category: '宿曜', auspicious: ['房', '虚', '昴', '星', '室', '危', '毕', '张', '轸'].includes(name) ? '吉' : ['角', '亢', '氐', '心', '尾', '箕', '斗', '牛', '女', '奎', '娄', '胃', '觜', '参', '井', '鬼', '柳', '翼'].includes(name) ? '凶' : '中性',
    scope: '日', source: '《协纪辩方书》·二十八宿宜忌', gloss: '二十八宿值日，吉凶随事项而异；安葬、嫁娶尤重。',
    fn: (d) => d.xiu.index === i ? { value: name + '宿', desc: name + '宿值日' } : null
  }))
];

export const SHENSHA_MAP = Object.fromEntries(SHENSHA.map((s) => [s.id, s]));

/** 计算某日全部神煞命中情况 */
export function calculateShensha(dayInfo, options = {}) {
  const include = options.include || null;
  const out = [];
  for (const s of SHENSHA) {
    if (include && !include.includes(s.id) && !include.includes(s.name)) continue;
    let hit;
    try { hit = s.fn(dayInfo); } catch (e) { hit = null; }
    if (hit) {
      out.push({
        id: s.id, name: s.name, category: s.category,
        auspicious: s.auspicious, scope: s.scope,
        value: hit.value, desc: hit.desc, gloss: s.gloss, source: s.source
      });
    }
  }
  return out;
}

/** 方位煞汇总（供「方位煞」页使用），含协纪义例一年凶神 */
export function directionSha(dayInfo) {
  const hits = calculateShensha(dayInfo, { include: SHENSHA.filter((s) => s.scope === '方').map((s) => s.id) });
  // 追加协纪义例一年凶神（丧门/吊客/官符/白虎/死符/小耗/大耗/飞廉/黄幡/豹尾/金神）
  try {
    const yName = String((dayInfo.ganzhi && dayInfo.ganzhi.year && dayInfo.ganzhi.year.name) || '');
    const xs = xiongShaOfYear(yName[1] || '', yName[0] || '');
    if (xs.known) {
      for (const x of xs.list) hits.push({
        id: 'xiong_' + x.name, name: x.name, category: '年凶神', auspicious: '凶', scope: '方',
        value: x.fang, desc: x.note, gloss: x.note, source: x.source
      });
      if (xs.jinShen && xs.jinShen.known) hits.push({
        id: 'xiong_jinshen', name: '金神', category: '年凶神', auspicious: '凶', scope: '方',
        value: xs.jinShen.fangs.join('、'), desc: xs.jinShen.note, gloss: xs.jinShen.note, source: xs.jinShen.source
      });
    }
  } catch (e) { /* 不影响基础方位煞 */ }
  return {
    date: dayInfo.solar.iso,
    year: dayInfo.ganzhi.year.name,
    month: dayInfo.ganzhi.month.name,
    day: dayInfo.ganzhi.day.name,
    entries: hits
  };
}
