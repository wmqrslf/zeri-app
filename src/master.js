/**
 * master.js — 大师级定课决策流程
 * 把择日从「单日宜忌」升级为「定课」的完整链路：
 *   ①定事项坐山 ②排四柱 ③避大煞 ④德神解凶 ⑤补龙扶山相主
 *   ⑥太阳到山到向制煞 ⑦课格识别 ⑧三位一体复核 ⑨综合裁决
 * 每一步产出可解释的结论与依据链；不作唯一裁决，供专业参考与文化研究。
 */

/**
 * 完整定课评估
 * @param deps 引擎集合（可选注入）：{ruleEngine, fangwei, fenjin, zaozang, bulong, taiyang, kege}
 * @param ctx {tables, dayInfo, shenshaList, pillars, zuoshan, affairName, options}
 */
export function masterEvaluate(deps, ctx) {
  const { tables = {}, dayInfo, shenshaList = [], pillars, zuoshan, affairName = '', options = {}, packResults = [] } = ctx;
  if (!dayInfo) throw new Error('缺少日课信息');
  const steps = [];
  const add = (id, title, result) => { steps.push({ id, title, ...result }); };

  // ①定事项坐山（上下文中已给定）
  add('setup', '①定事项坐山', {
    verdict: zuoshan ? '中性' : '提示',
    detail: `事项「${affairName || '未指定'}」，坐山「${zuoshan || '未指定'}」。`,
    source: '定课以事项与坐山为先'
  });

  // ②排四柱：优先用上下文 pillars，否则从 hunyin 引擎排
  let siZhu = pillars;
  if (!siZhu && deps.hunyin && options.birth) {
    try { siZhu = deps.hunyin.paipan(options.birth).ganzhi; } catch (e) { /* ignore */ }
  }
  if (!siZhu && dayInfo && dayInfo.ganzhi) {
    let hourPillar = options.hourPillar || null;
    // 真四柱：给定时辰序号则用五鼠遁精确排时柱（子时换日口径由 options.ziShiMode 标记）
    if (!hourPillar && options.shiIndex != null && deps.shichen && typeof deps.shichen.shichenGanzhi === 'function') {
      try {
        const gz = deps.shichen.shichenGanzhi(dayInfo, options.shiIndex);
        hourPillar = { gi: gz.gi, zi: gz.zi, gan: gz.gan, zhi: gz.zhi, name: gz.name };
      } catch (e) { /* ignore */ }
    }
    siZhu = {
      year: dayInfo.ganzhi.year, month: dayInfo.ganzhi.month,
      day: dayInfo.ganzhi.day, hour: hourPillar
    };
  }
  add('pillars', '②排四柱干支', {
    verdict: '中性',
    detail: siZhu ? `年${siZhu.year && siZhu.year.name || '?'} 月${siZhu.month && siZhu.month.name || '?'} 日${siZhu.day && siZhu.day.name || '?'} 时${siZhu.hour && siZhu.hour.name || '未定（四柱时辰未指定，限用三柱）'}。` : '四柱未定。',
    source: '干支以节气定年月日柱、五鼠遁定时柱；真太阳时/子初子正换日见历法设置'
  });

  // ③避大煞 + ④德神解凶（辩证裁决）
  let dj = null;
  if (deps.ruleEngine && typeof deps.ruleEngine.dialecticalJudge === 'function') {
    dj = deps.ruleEngine.dialecticalJudge(shenshaList, {
      affairName, folkGujue: options.folkGujue || null
    });
    add('dasha', '③避大煞', {
      verdict: dj.descriptor.bigSha.length ? '凶' : '吉',
      detail: dj.descriptor.bigSha.length ? `命中大煞[${dj.descriptor.bigSha.join('、')}]，须避。` : '未命中大煞。',
      source: '《协纪辩方书》义例·凶煞分级'
    });
    add('deshen', '④德神解凶', {
      verdict: dj.descriptor.resolved ? '吉' : '中性',
      detail: dj.descriptor.deFound.length ? `德神[${dj.descriptor.deFound.join('、')}]临日，化解${dj.descriptor.resolved}条小煞。` : '无德神化解。',
      source: '《协纪辩方书》义例·德神解凶'
    });
  }

  // ⑤补龙扶山相主——造葬/风水专属心法；是否适用由统一的「维度适用性规则」判定，
  //   判定过程会随结果返回，供界面与报告可见展示。
  const category = options.category || '';
  const isZaozang = !!(category && deps.applicability && deps.applicability.ZAOZANG_CATEGORIES.includes(category))
    || (!category && ['安葬', '动土', '破土', '修造', '起基', '上梁', '安门', '立碑', '造屋', '装修', '盖屋'].some((k) => affairName.includes(k)));
  const checkDim = (id) => {
    if (deps.applicability && typeof deps.applicability.checkDimension === 'function') {
      return deps.applicability.checkDimension(id, category, { zuoshan, hasBirth: !!(options.birth || options.birthChart) });
    }
    // 未注入适用性规则时回退到保守判断：造葬维度需造葬类+坐山；其余默认适用
    if (['bulong', 'zaozang'].includes(id)) {
      const ok = isZaozang && !!zuoshan;
      return { applicable: ok, reason: ok ? '' : '不适用：造葬心法仅在营造/丧葬类且指定坐山时启用（未注入适用性规则时的保守回退）' };
    }
    if (id === 'taiyang') return { applicable: !!zuoshan, reason: '' };
    return { applicable: true, reason: '' };
  };
  const appBulong = checkDim('bulong');
  const appZaozang = checkDim('zaozang');
  const appTaiyang = checkDim('taiyang');
  let blzz = null;
  if (deps.bulong && typeof deps.bulong.evaluateBulongFushanXiangzhu === 'function' && siZhu
      && appBulong.applicable) {
    blzz = deps.bulong.evaluateBulongFushanXiangzhu(zuoshan, siZhu, {
      mingZhi: options.mingZhi || null, dayInfo
    });
    add('bulong', '⑤补龙扶山相主', {
      verdict: blzz.verdict, detail: blzz.summary,
      dimensions: blzz.dimensions, source: '传统造葬心法（原文待考，流派有异）'
    });
  } else {
    add('bulong', '⑤补龙扶山相主', {
      verdict: '中性',
      detail: appBulong.reason || (isZaozang
        ? '造葬事项但未指定坐山，补龙扶山相主从略（须先定坐山）。'
        : `事项「${affairName || '本事项'}」非营造丧葬类，补龙扶山相主为造葬心法，不适用，不参与裁决。`),
      source: '传统造葬心法适用边界（原文待考，流派有异）'
    });
  }

  // ⑥太阳到山到向制煞
  let ty = null;
  if (deps.taiyang && typeof deps.taiyang.evaluateTaiyang === 'function' && zuoshan) {
    try {
      ty = deps.taiyang.evaluateTaiyang(tables.taiyang, dayInfo, zuoshan, options);
      add('taiyang', '⑥太阳到山到向', {
        verdict: ty.verdict,
        detail: ty.summary + (appTaiyang.applicable ? '' : '（本事项非营造丧葬类，此项仅作文化层参考，不参与裁决）'),
        points: ty.points,
        source: '太阳到山到向制煞（原文待考，流派有异）'
      });
    } catch (e) { /* 太阳到山表未注入时跳过 */ }
  }

  // ⑦课格识别
  let kg = null;
  if (deps.kege && typeof deps.kege.analyzeKege === 'function' && siZhu) {
    try {
      kg = deps.kege.analyzeKege(siZhu, tables.kege);
      add('kege', '⑦课格识别', {
        verdict: kg.topPattern && /凶/.test(kg.topPattern.verdict) ? '凶' : kg.topPattern && /吉/.test(kg.topPattern.verdict) ? '吉' : '中性',
        detail: kg.summary, patterns: kg.patterns,
        source: '传统选择课格通例（流派有异，原文待考）'
      });
    } catch (e) { /* 课格数据表未注入时跳过该维度，不影响整体定课 */ }
  }

  // ⑦·造命：以命择日（主命喜用补益）——并入相主心法
  let zm = null;
  if (deps.zaoming && typeof deps.zaoming.evaluateZaoming === 'function' && options.birthChart) {
    zm = deps.zaoming.evaluateZaoming(options.birthChart, siZhu, options);
    add('zaoming', '⑦·造命（以命择日）', {
      verdict: zm.verdict, detail: zm.summary, points: zm.points,
      source: '传统造命通例（民俗参考，喜用简化）'
    });
  } else if (deps.zaoming && typeof deps.zaoming.takeYongshen === 'function' && options.birth) {
    try {
      const chart = deps.hunyin && deps.hunyin.paipan ? deps.hunyin.paipan(options.birth) : null;
      if (chart) {
        zm = deps.zaoming.evaluateZaoming(chart, siZhu, options);
        add('zaoming', '⑦·造命（以命择日）', {
          verdict: zm.verdict, detail: zm.summary, points: zm.points,
          source: '传统造命通例（民俗参考，喜用简化）'
        });
      }
    } catch (e) { /* ignore */ }
  }

  // ⑧三位一体复核（坐山×分金×日课）——同为造葬专属，非造葬事项不启用
  let zz = null;
  if (deps.zaozang && typeof deps.zaozang.evaluateZaozang === 'function' && appZaozang.applicable) {
    zz = deps.zaozang.evaluateZaozang(
      { fangwei: deps.fangwei, fenjin: deps.fenjin, ruleEngine: deps.ruleEngine },
      { tables: { fangwei: tables.fangwei, fenjin: tables.fenjin }, zuoshan, dayInfo, shenshaList, options }
    );
    add('zaozang', '⑧三位一体复核', {
      verdict: zz.verdict, detail: zz.summary, layers: zz.layers,
      source: '坐山×分金×日课（日课为主，通书粗判）'
    });
  }

  // ⑨综合裁决：日课大煞为否决（造葬专属维度仅在造葬类参与）；规则包/德神/课格/造命等为加减
  const fatal = (dj && dj.descriptor.bigSha.length)
    || (zz && /凶|忌/.test(zz.verdict))      // 仅造葬类才会生成 zz
    || (blzz && blzz.verdict === '凶')        // 仅造葬类才会生成 blzz
    || (kg && kg.topPattern && /凶/.test(kg.topPattern.verdict))
    || (zm && zm.verdict === '凶');
  // 规则包（各流派并列）纳入评分：避免「规则包全吉但定课判凶」的割裂
  const packGood = packResults.filter((p) => /吉|宜/.test(p.verdict || '')).length;
  const packBad = packResults.filter((p) => /凶|忌/.test(p.verdict || '')).length;
  const packAvg = packResults.length
    ? packResults.reduce((s, p) => s + (Number.isFinite(p.score) ? p.score : 50), 0) / packResults.length
    : 50;
  const plus = (ty && /吉/.test(ty.verdict) ? 10 : 0)
    + (blzz && blzz.verdict === '吉' ? 10 : 0)
    + (kg && kg.topPattern && /吉/.test(kg.topPattern.verdict) ? 8 : 0)
    + (zm && zm.verdict === '吉' ? 8 : 0)
    + (packResults.length ? Math.round((packAvg - 50) * 0.35) + packGood * 3 - packBad * 8 : 0);
  let score = fatal ? 20 : 60 + plus;
  if (dj) score += Math.round((dj.score - 62) * 0.3);
  if (zz && Number.isFinite(zz.score)) score += Math.round((zz.score - 50) * 0.2);
  score = Math.max(0, Math.min(100, score));
  const verdict = fatal ? '忌' : score >= 85 ? '大吉' : score >= 72 ? '吉' : score >= 55 ? '可用' : '慎用';

  const summary = fatal
    ? '定课链路中存在否决项（大煞/三位一体大凶/补龙相主冲克/凶格），传统口径判「忌」，宜另择。'
    : `九步定课链路整体「${verdict}」；请结合各步依据链与师承判断。`;

  const applicability = deps.applicability && typeof deps.applicability.applicabilityFor === 'function'
    ? deps.applicability.applicabilityFor(category || (isZaozang ? '营造' : '其他'), { zuoshan, hasBirth: !!(options.birth || options.birthChart) })
    : [];
  // 判词断语：按所选事项、综合等级生成对应事项的断语
  let duanyu = null;
  if (deps.duanyu && typeof deps.duanyu.generate === 'function' && options.affairId) {
    try {
      duanyu = deps.duanyu.generate(options.affairId, category, verdict, { date: dayInfo.solar.iso, affairName });
    } catch (e) { /* ignore */ }
  }

  return {
    verdict, score, summary, steps, applicability, duanyu,
    results: { dialectical: dj, bulong: blzz, taiyang: ty, kege: kg, zaozang: zz, zaoming: zm },
    note: '大师级定课流程为传统选择术的现代化梳理，属民俗文化层；不替代师承口传与罗盘实测，不构成现实决策依据。'
  };
}

export const Master = { masterEvaluate };
export default Master;
