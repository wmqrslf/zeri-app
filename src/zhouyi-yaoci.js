/**
 * zhouyi-yaoci.js — 周易爻辞查表（梅花动爻断辞用）
 *
 * 【依据】《周易》64卦卦辞+爻辞（data/zhouyi-yaoci.json）：
 *   38卦据中华典藏网抓取原文，26卦站点限流用王弼本通行文本补全（逐卦标 source）。
 * 【功能】按卦名/上下卦找到周易卦序，按动爻（1-6）取对应爻辞。
 * 【边界】术数文化层，不构成现实决策依据。
 */

// 由卦名找周易卦序：梅花的卦名如「天火同人」，数据中存「第13卦 同人」
// 用「数据中卦名被梅花卦名包含」匹配，不依赖上下卦表（避免手抄错误）
const PREFIX = ['天','火','水','雷','风','山','泽','地'];

/** 提取卦名的「核心名」：天火同人→同人、乾为天→乾 */
function coreName(name) {
  const s = String(name || '').trim();
  if (s.startsWith('乾为') || s.startsWith('坤为') || s.startsWith('震为') || s.startsWith('艮为') ||
      s.startsWith('坎为') || s.startsWith('离为') || s.startsWith('巽为') || s.startsWith('兑为')) return s[0];
  for (const p of PREFIX) if (s.startsWith(p)) return s.slice(1);
  return s;
}

/** 由卦名/上下卦找周易卦序号（1-64） */
export function seqOfGua(gua, table) {
  if (!gua || !table || !table.guas) return 0;
  const name = gua.name || '';
  // 1) 数据 gua 字段含完整「X上Y下」的，用上下卦精确匹配
  if (gua.upper && gua.lower) {
    for (let s = 1; s <= 64; s++) {
      const g = table.guas[String(s)];
      if (g && g.upper === gua.upper && g.lower === gua.lower) return s;
    }
  }
  // 2) 卦名包含匹配：梅花「天火同人」包含数据核心名「同人」
  const cn = coreName(name);
  let best = 0;
  for (let s = 1; s <= 64; s++) {
    const g = table.guas[String(s)];
    if (!g || !g.gua) continue;
    const dn = coreName(g.gua.replace(/^第\d+卦\s*/, ''));
    if (dn && (name.includes(dn) || cn.includes(dn) || dn.includes(cn))) {
      if (dn === cn) return s; // 完全同名最优先
      if (!best) best = s;
    }
  }
  return best;
}

/** 取动爻爻辞 */
export function yaoCiOf(gua, yaoIndex, table) {
  const seq = seqOfGua(gua, table);
  if (!seq) return { known:false, note:'未能定位卦序，爻辞从略。' };
  const g = table.guas[String(seq)];
  if (!g) return { known:false, note:'卦辞表无此卦。' };
  const idx = Number(yaoIndex);
  if (!Number.isInteger(idx) || idx < 1 || idx > 6) return { known:false, seq, note:`动爻${yaoIndex}无效（须1-6）。`, ci:g.ci };
  const yao = g.yao.find(x => {
    const n = x.yao;
    return (idx === 1 && n.startsWith('初')) || (idx === 2 && n.includes('二')) ||
      (idx === 3 && n.includes('三')) || (idx === 4 && n.includes('四')) ||
      (idx === 5 && n.includes('五')) || (idx === 6 && n.startsWith('上'));
  });
  return {
    known:true, seq, gua:g.gua, ci:g.ci,
    yaoIndex:idx, yaoName:yao ? yao.yao : '', yaoText:yao ? yao.text : '',
    source: g.source || '周易原文（中华典藏网/王弼本）'
  };
}

export const ZhouyiYaoci = { seqOfGua, yaoCiOf };
export default ZhouyiYaoci;
