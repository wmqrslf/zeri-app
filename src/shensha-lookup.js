/**
 * shensha-lookup.js — 全 APP 神煞统一速查（串起已有引擎成果，不新增测算）
 *
 * 汇总四层：
 *   1) shensha.js 核心神煞（99条，含建除/黄黑道/二十八宿）
 *   2) shensha-month.js 协纪月神日神（30组，义例三/四）
 *   3) shensha-xiong.js 年凶神（11组，义例一，含金神）
 *   4) 三煞（劫煞/灾煞/岁煞，已在核心神煞中，此处不重复）
 * 【口径】每条都带 source 与 category，按名称/吉凶/类别检索；文化层参考，不作现实决策依据。
 */

import { calculateShensha, directionSha, SHENSHA } from './shensha.js';
import { xiongShaOfYear } from './shensha-xiong.js';
import { monthShenshaOf } from './shensha-month.js';

/** 汇总某日全部命中神煞；opts: {yearGan, monthShuo, dayOfMonth, keyword, auspicious, includeDirection} */
export function lookupShensha(dayInfo, opts = {}) {
  if (!dayInfo || !dayInfo.ganzhi) return { known:false, note:'需有效日课信息。' };
  const g = dayInfo.ganzhi;
  const dayName = (g.day && g.day.name) || '';
  const yearName = (g.year && g.year.name) || '';
  const monthZhi = String((g.month && g.month.name) || '')[1] || '';
  const out = [];
  // 1) 核心神煞
  try {
    for (const s of calculateShensha(dayInfo)) {
      out.push({ name:s.name, auspicious:s.auspicious, category:s.category, source:s.source,
        value:s.value, desc:s.desc, gloss:s.gloss, layer:'核心神煞' });
    }
  } catch (e) { /* 不影响其余层 */ }
  // 2) 协纪月神日神（30组）
  try {
    const yName = String(g.year && g.year.name || '')[0] || '';
    const zhiArr = '子丑寅卯辰巳午未申酉戌亥';
    const dayZ = dayName[1] || '';
    const ld = Number(opts.dayOfMonth || (dayInfo.lunar && dayInfo.lunar.day) || 0);
    const shuo = opts.monthShuo || (dayZ && ld > 0 ? zhiArr[((zhiArr.indexOf(dayZ) - (ld - 1)) % 12 + 12) % 12] : '');
    const mr = monthShenshaOf(dayName, monthZhi, {
      yearGan: opts.yearGan || yName, monthShuo:shuo, dayOfMonth:ld
    });
    if (mr && mr.known) for (const h of mr.hits) {
      out.push({ name:h.name, auspicious:h.auspicious, category:'协纪月神日神', source:h.source,
        value:dayName, desc:h.note, gloss:h.note, layer:'协纪义例三/四' });
    }
  } catch (e) { /* 不影响其余层 */ }
  // 3) 年凶神方位（11组，义例一）
  try {
    const xr = xiongShaOfYear(yearName[1] || '', yearName[0] || '');
    if (xr && xr.known) for (const h of xr.list) {
      out.push({ name:h.name, auspicious:'凶', category:'年凶神方', source:h.source,
        value:h.fang, desc:h.note, gloss:h.note, layer:'协纪义例一' });
    }
    if (xr && xr.jinShen && xr.jinShen.known) {
      out.push({ name:'金神', auspicious:'凶', category:'年凶神方', source:xr.jinShen.source,
        value:xr.jinShen.fangs.join('、'), desc:xr.jinShen.note, gloss:xr.jinShen.note, layer:'协纪义例一' });
    }
  } catch (e) { /* 不影响其余层 */ }
  // 4) 方位煞汇总（与核心神煞 scope='方' 有重叠，默认不并入以免重复；可选开启）
  if (opts.includeDirection) {
    try {
      const ds = directionSha(dayInfo);
      for (const e of (ds.entries || [])) {
        if (!out.some(x => x.name === e.name && x.value === e.value)) {
          out.push({ name:e.name, auspicious:e.auspicious, category:e.category || '方位煞',
            source:e.source, value:e.value, desc:e.desc, gloss:e.gloss, layer:'方位煞汇总' });
        }
      }
    } catch (e) { /* 不影响 */ }
  }
  // 过滤
  const kw = String(opts.keyword || '').trim();
  let list = out;
  if (kw) list = list.filter(x => (x.name + (x.category||'') + (x.gloss||'') + (x.value||'')).includes(kw));
  if (opts.auspicious && opts.auspicious !== 'all') list = list.filter(x => x.auspicious === opts.auspicious);
  // 排序：吉在前、凶在后，同类按名称
  const rank = x => /大吉|吉/.test(x.auspicious) ? 0 : /凶/.test(x.auspicious) ? 2 : 1;
  list.sort((a,b) => rank(a) - rank(b) || String(a.name).localeCompare(String(b.name), 'zh'));
  const good = list.filter(x => /吉/.test(x.auspicious)).length;
  const bad = list.filter(x => /凶/.test(x.auspicious)).length;
  return { known:true, date:dayInfo.solar && dayInfo.solar.iso, day:dayName, year:yearName,
    total:out.length, matched:list.length, good, bad, list,
    boundary:'全APP神煞速查：汇总核心神煞、协纪月神日神、协纪年凶神，各条附典籍出处；官修《协纪》收录不代表预测准确，不构成现实决策依据。' };
}

/** 按名称在核心神煞定义表中检索（不依赖日期，查该神煞是什么、出处在哪） */
export function lookupDefinition(keyword) {
  const kw = String(keyword || '').trim();
  return (SHENSHA || []).filter(s =>
    !kw || (String(s.name) + ' ' + String(s.id) + ' ' + (s.gloss||'') + ' ' + (s.source||'')).includes(kw)
  ).map(s => ({ id:s.id, name:s.name, auspicious:s.auspicious, category:s.category, scope:s.scope, gloss:s.gloss, source:s.source }));
}

export const ShenshaLookup = { lookupShensha, lookupDefinition };
export default ShenshaLookup;
