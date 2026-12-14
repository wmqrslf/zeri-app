/**
 * dashboard.js — 决策仪表盘（一站式汇总某日所有维度结论与依据）
 * 不做唯一裁决，按层列出结论、评分、风险与机会，附依据链可追溯。
 * 属民俗文化层，供研究参考。
 */

/**
 * 构建某日的全维度仪表盘
 * @param deps 引擎集合（可选注入）
 * @param ctx {dayInfo, shenshaList, affairName, affairId, zuoshan, mingZhi, tables, options, packResults}
 */
export function buildDashboard(deps = {}, ctx = {}) {
  const { dayInfo, shenshaList = [], affairName = '', zuoshan = '', tables = {}, options = {}, packResults = [] } = ctx;
  if (!dayInfo) throw new Error('缺少日课信息');
  const panels = [];
  const add = (id, title, verdict, score, summary, items, source) => panels.push({ id, title, verdict: verdict || '中性', score: score != null ? score : null, summary: summary || '', items: items || [], source: source || '' });

  // 1. 规则包层
  if (packResults.length) {
    const good = packResults.filter((p) => /吉|宜/.test(p.verdict || '')).length;
    const bad = packResults.filter((p) => /凶|忌/.test(p.verdict || '')).length;
    const avg = Math.round(packResults.reduce((s, p) => s + (p.score || 50), 0) / packResults.length);
    add('packs', '典籍规则包', bad > good ? '凶' : good > bad ? '吉' : '中性', avg,
      `${packResults.length} 个流派：吉 ${good}、凶 ${bad}，平均 ${avg} 分。`,
      packResults.map((p) => ({ rule: p.name || p.packName || '规则包', verdict: p.verdict, note: `得分 ${p.score}`, source: p.source || '各流派规则包' })),
      '各流派规则包（并列呈现）');
  }

  // 2. 辩证层
  if (deps.ruleEngine && deps.ruleEngine.dialecticalJudge) {
    try {
      const dj = deps.ruleEngine.dialecticalJudge(shenshaList, { affairName, folkGujue: options.folkGujue || null });
      add('dialectical', '辩证裁决', dj.verdict, dj.score, dj.summary,
        dj.reasoning.map((r) => ({ rule: `${r.step}·${r.rule}`, verdict: r.verdict, note: r.detail, source: r.source })),
        '德神解凶·大煞否决（民俗义例）');
    } catch (e) { /* ignore */ }
  }

  // 3. 典籍宜忌层
  if (deps.yiji && options.affairObj && tables.yiji) {
    try {
      const ev = deps.yiji.allEvidence(tables.yiji, dayInfo, options.affairObj);
      const good = ev.filter((e) => e.verdict === '宜').length;
      const bad = ev.filter((e) => e.verdict === '忌').length;
      add('yiji', '典籍逐项宜忌', bad > good ? '凶' : good > bad ? '吉' : '中性', null,
        `建除/宿曜/黄黑道：宜 ${good} 条、忌 ${bad} 条。`,
        ev.map((e) => ({ rule: e.rule, verdict: e.verdict, note: e.reason, source: e.source })),
        '建除/宿曜/黄黑道宜忌表');
    } catch (e) { /* ignore */ }
  }

  // 4. 时辰层
  if (deps.shichen) {
    try {
      const list = deps.shichen.dayShichen(dayInfo);
      const best = [...list].sort((a, b) => b.score - a.score).slice(0, 3);
      add('shichen', '十二时辰', '中性', null,
        `最佳时辰：${best.map((s) => `${s.name}(${s.score})`).join('、')}。`,
        best.map((s) => ({ rule: s.name + ' ' + (s.ganzhi && s.ganzhi.name || ''), verdict: s.verdict, note: s.summary, source: '时辰神煞通例' })),
        '十二时辰吉凶（日为纲、时为目）');
    } catch (e) { /* ignore */ }
  }

  // 5. 造葬专属层（仅造葬类且坐山）
  if (zuoshan && options.category && deps.applicability && deps.applicability.ZAOZANG_CATEGORIES.includes(options.category)) {
    if (deps.fangwei && tables.fangwei) {
      try {
        const fw = deps.fangwei.evaluateZuoshan(tables.fangwei, zuoshan, dayInfo, shenshaList);
        add('fangwei', '坐山方位', fw.verdict, fw.score, fw.summary,
          fw.points.map((p) => ({ rule: p.rule, verdict: p.verdict, note: p.note, source: p.source })), '方位煞通书粗判');
      } catch (e) { /* ignore */ }
    }
    if (deps.longshui && tables.longshui && options.longShan && options.shuiKou) {
      try {
        const ls = deps.longshui.evaluateLongshui(options.longShan, options.shuiKou, zuoshan, { tables: tables.longshui });
        add('longshui', '来龙水法', ls.verdict, ls.score, ls.summary,
          ls.points.map((p) => ({ rule: p.rule, verdict: p.verdict, note: p.note, source: p.source })), '理气文化层');
      } catch (e) { /* ignore */ }
    }
  }

  // 6. 造命层（提供八字）
  if (deps.zaoming && options.birthChart) {
    try {
      const zm = deps.zaoming.evaluateZaoming(options.birthChart, dayInfo.ganzhi, options);
      add('zaoming', '造命（以命择日）', zm.verdict, zm.score, zm.summary,
        zm.points.map((p) => ({ rule: p.rule, verdict: p.verdict, note: p.reason, source: p.source })), '造命通例');
    } catch (e) { /* ignore */ }
  }

  // 7. 断语
  let duanyu = null;
  if (deps.duanyu && options.affairId) {
    try { duanyu = deps.duanyu.generate(options.affairId, options.category, '综合', { date: dayInfo.solar.iso, affairName }).text; } catch (e) { /* ignore */ }
  }

  // 综合信号（不合成唯一裁决）：列风险与机会
  const risks = panels.filter((p) => /凶|忌/.test(p.verdict)).map((p) => p.title);
  const opportunities = panels.filter((p) => /吉/.test(p.verdict)).map((p) => p.title);
  const hasFatal = panels.some((p) => p.id === 'dialectical' && /忌/.test(p.verdict));
  const overall = hasFatal || risks.length > opportunities.length ? '慎用' : opportunities.length > risks.length ? '可用' : '中性';

  return {
    date: dayInfo.solar.iso,
    affairName,
    zuoshan,
    ganzhi: dayInfo.ganzhi.day.name,
    panels,
    risks, opportunities,
    overall,
    duanyu,
    summary: hasFatal
      ? '存在大煞否决信号，传统口径宜另择；详见辩证裁决层依据链。'
      : `各层信号：机会 ${opportunities.length}、风险 ${risks.length}，综合参考「${overall}」。`,
    note: '仪表盘并列呈现各层结论与依据，不替用户做唯一裁决；民俗文化层，不构成现实决策依据。'
  };
}

export function boundaryNote() {
  return '决策仪表盘并列展示规则、辩证、宜忌、时辰、方位、造命等层结论与依据链，不合成唯一裁决；民俗文化层参考。';
}

export const Dashboard = { buildDashboard, boundaryNote };
export default Dashboard;
