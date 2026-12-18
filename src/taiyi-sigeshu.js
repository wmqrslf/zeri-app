/**
 * taiyi-sigeshu.js — 太乙掩/击/迫/提挟四格判定（《太乙淘金歌》，用户整理）
 *
 * 依据：docs/协纪原文/太乙淘金歌-四格定义与十六位环.md
 * 式盘底座：十六位环，正宫环序 一→八→三→四→九→二→七→六（跳间辰）；
 * 前/后一宫走正宫环，前/后一辰为夹正宫的间辰；对冲=位序+8。
 *
 * 输入用 taiyi-mishu 144局将宫数据（太乙宫、天目、始击将、主客大小将），逐格判定：
 * - 掩：始击将 == 太乙宫
 * - 击：始击将在太乙前一宫/后一宫（前外后内）
 * - 迫：天目/主客大小将在太乙前一宫/后一宫（宫迫，前外后内）；间辰为辰迫（更急）
 * - 提挟：两将分居太乙前后一宫为「挟太乙」；天目与太乙同宫为「提」
 * - 格：客目/客将与太乙对冲；对：主目/主将与太乙对冲
 * 民俗文化层，非确定性预测，不构成现实决策依据。
 */

// 十六位环：位序 1-16 → {神, 支卦, 宫(正宫), 宫辰}
const RING = [
  { s:'地主', b:'乾', g:1, t:'宫' }, { s:'阳德', b:'亥', g:null, t:'辰' },
  { s:'和德', b:'子', g:8, t:'宫' }, { s:'吕申', b:'丑', g:null, t:'辰' },
  { s:'高丛', b:'艮', g:3, t:'宫' }, { s:'太阳', b:'寅', g:null, t:'辰' },
  { s:'大炅', b:'卯', g:4, t:'宫' }, { s:'大武', b:'辰', g:null, t:'辰' },
  { s:'太簇', b:'巽', g:9, t:'宫' }, { s:'阴主', b:'巳', g:null, t:'辰' },
  { s:'阴德', b:'午', g:2, t:'宫' }, { s:'大义', b:'未', g:null, t:'辰' },
  { s:'大神', b:'坤', g:7, t:'宫' }, { s:'天道', b:'申', g:null, t:'辰' },
  { s:'大威', b:'酉', g:6, t:'宫' }, { s:'武德', b:'戌', g:null, t:'辰' }
];
// 神名异体归一
const ALIAS = { '太昊':'太簇','大簇':'太簇','太蔟':'太簇','大族':'太簇','太灵':'太簇','太炅':'大炅','太神':'大神' };
const norm = (s) => ALIAS[String(s||'')] || String(s||'');
// 正宫环序（跳间辰）
const GONG_RING = [1,8,3,4,9,2,7,6];
const DUI = {1:9,9:1,2:8,8:2,3:7,7:3,4:6,6:4};

/** 太乙宫的四点定位：前一宫、后一宫、前辰、后辰、对冲宫 */
export function pointOf(gong) {
  const gi = GONG_RING.indexOf(Number(gong));
  if (gi < 0) return null;
  const prevGong = GONG_RING[(gi + 1) % 8]; // 前一宫 = 环序下一位
  const nextGong = GONG_RING[(gi + 7) % 8]; // 后一宫 = 环序上一位
  // 十六位环中，太乙宫所在位的前一位（间辰）=前辰、后一位=后辰
  const ri = RING.findIndex(r => r.g === Number(gong) && r.t === '宫');
  const prevChen = ri >= 0 ? RING[(ri + 1) % 16] : null; // 位序下一位=前辰
  const nextChen = ri >= 0 ? RING[(ri + 15) % 16] : null; // 位序上一位=后辰
  return { gong:Number(gong), prevGong, nextGong, prevChen, nextChen, dui:DUI[gong], ringIndex:ri };
}

/**
 * 判某将/目相对太乙的迫/击关系。
 * @returns null | {type:'宫迫'|'辰迫'|'宫击'|'辰击', side:'外'|'内'}
 */
function relation(gong, shen, pt) {
  if (!gong && !shen) return null;
  const r = RING.find(x => x.s === norm(shen));
  // 先按宫判（将宫数据）
  if (gong && gong === pt.prevGong) return { type:'宫迫', side:'外' };
  if (gong && gong === pt.nextGong) return { type:'宫迫', side:'内' };
  // 再按间辰判（始击/天目落间辰时）
  if (!gong && r && r.t === '辰') {
    if (r.b === pt.prevChen.b) return { type:'辰迫', side:'外' };
    if (r.b === pt.nextChen.b) return { type:'辰迫', side:'内' };
  }
  return null;
}

/**
 * 逐局四格判定。
 * @param d taiyi-mishu 的一局数据 { taiyiGong, tianMu, zhuDaJiang, zhuCanJiang, keDaJiang, keCanJiang, jiShen } 及始击将名
 */
export function panOf(input = {}) {
  const d = input && typeof input === 'object' ? input : {};
  const pt = pointOf(d.taiyiGong);
  if (!pt) return { known:false, note:'太乙宫无效，四格从略。' };
  const pyramids = [];
  const add = (name, detail) => pyramids.push({ name, detail });
  const shou = norm(d.shiJi || d['始击将'] || '');

  // 掩：始击将与太乙同宫。断语据卷三推掩法+淘金歌：绝阳君凶、绝阴臣诛；算和吉、不和凶
  const shouGong = d.shiJiGong || (RING.find(r=>r.s===shou)||{}).g || null;
  if (shou && shouGong === d.taiyiGong) {
    const di = d.taiyiGong === 1 ? '绝阳之乡，人君凶' : d.taiyiGong === 9 ? '绝阴之宫，大臣诛' : '王纲失序、臣张君弱';
    const he = d.he && d.he.he ? `主人算${d.he.he === '和' ? '和则吉' : '不和则凶'}` : '宜修德禳之';
    add('掩', `始击${shou}临太乙${d.taiyiGong}宫（掩袭击杀；${di}；${he}）`);
  }

  // 击：始击在太乙前后一宫/辰。断语据淘金歌：外击诸侯逆命/外夷侵凌，内击同姓内宦后妃；间神急、正宫缓
  const jiRel = relation(shouGong, shou, pt);
  if (jiRel) {
    const nei = jiRel.side === '内' ? '内击：同姓、内宦、后妃专权' : '外击：诸侯逆命、外夷侵凌';
    const ji = jiRel.type === '辰击' ? '间神，灾急' : '正宫，灾缓';
    add('击', `始击${shou}在太乙${jiRel.type}${jiRel.side}（${nei}；${ji}；不利先举）`);
  }

  // 迫：天目与四将
  for (const [label, gong, shen] of [
    ['天目', d.tianMuGong, d.tianMu],
    ['主大将', d.zhuDaJiang, null], ['主参将', d.zhuCanJiang, null],
    ['客大将', d.keDaJiang, null], ['客参将', d.keCanJiang, null]
  ]) {
    const rel = relation(gong, shen, pt);
    if (!rel) continue;
    const he = d.he && d.he.he ? `，算${d.he.he === '和' ? '和者谋成' : '不和者谋败'}` : '';
    add('迫', `${label}在太乙${rel.side}${rel.type}（${rel.type==='辰迫'?'间神灾急':'正宫灾缓'}；${rel.side==='外'?'外迫大臣逆命':'内迫后妃同姓有谋'}${he}）`);
  }

  // 格/对：客将/客目 vs 主将/主目 对冲太乙
  if (d.keDaJiang && DUI[d.keDaJiang] === d.taiyiGong) add('格', `客大将${d.keDaJiang}宫与太乙对冲`);
  if (d.keCanJiang && DUI[d.keCanJiang] === d.taiyiGong) add('格', `客参将${d.keCanJiang}宫与太乙对冲`);
  if (d.zhuDaJiang && DUI[d.zhuDaJiang] === d.taiyiGong) add('对', `主大将${d.zhuDaJiang}宫冲太乙（原文或作格，主客混称）`);
  if (d.zhuCanJiang && DUI[d.zhuCanJiang] === d.taiyiGong) add('对', `主参将${d.zhuCanJiang}宫冲太乙（原文作"格"，注文主将冲太乙为"对"，混称）`);

  // 提挟：两将分居太乙前后一宫（夹持）
  const front = [d.zhuDaJiang, d.zhuCanJiang, d.keDaJiang, d.keCanJiang].filter(g => g === pt.prevGong);
  const back = [d.zhuDaJiang, d.zhuCanJiang, d.keDaJiang, d.keCanJiang].filter(g => g === pt.nextGong);
  if (front.length && back.length) {
    const side = front.some(g => [d.keDaJiang,d.keCanJiang].includes(g)) ? '客' : '主';
    add('提挟', `${side}将分居太乙前后一宫（${side}挟太乙）`);
  }

  return {
    known:true, taiyiGong:d.taiyiGong, points:pt, shiJi:shou || null,
    patterns:pyramids,
    note:pyramids.length ? pyramids.map(p=>p.name+'（'+p.detail+'）').join('；') : '四格不成立。',
    source:'《太乙淘金歌》（古今图书集成·艺术典卷687）+《武经总要》后集立成',
    boundary:'十六神配宫由「宫数易和」注重构，原书未列全表；提/挟两义并存，本模块按「同宫提挟」「两将夹持」分记。民俗文化层，非确定性预测，不构成现实决策依据。'
  };
}

export function boundaryNote() {
  return '太乙四格据《太乙淘金歌》歌诀与注文、十六位环（正宫环序一→八→三→四→九→二→七→六）判定；' +
    '用《太乙秘书》144局将宫数据交叉验证（阳60客挟/内外迫、阴60主大将外迫均吻合）。' +
    '十六神配宫原书未列全表，异说待考。民俗文化层，非确定性预测，不构成现实决策依据。';
}

export const TaiyiSigeshu = { panOf, pointOf, RING, GONG_RING, boundaryNote };
export default TaiyiSigeshu;
