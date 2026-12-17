/**
 * report.js — 专业择日报告生成器
 *
 * 把择日评估的全链路结果（规则包 / 辩证裁决 / 时辰 / 方位 / 坐山 /
 * 补龙扶山相主 / 太阳到山 / 课格 / 三位一体 / 大师定课）整合成一份
 * 结构化、可导出（JSON / Markdown）的专业报告。
 *
 * 边界：本报告属于民俗文化研究层，不替代师承与专业判断，
 * 不构成现实决策依据。仅新建本文件，不修改工程内任何现有文件。
 */

/** 引擎版本标识 */
export const ENGINE_VERSION = '1.0.0';

/* ======================== 通用小工具 ======================== */

/** 安全转对象 */
function asObject(v) {
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
}

/** 安全转数组 */
function asArray(v) {
  return Array.isArray(v) ? v : [];
}

/** 有限数字，否则 null */
function finite(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** 从多个候选键里取第一个非空值 */
function pick(o, keys) {
  const obj = asObject(o);
  for (const k of keys) {
    const v = obj[k];
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return '';
}

/** 把任意值安全地转成中文可读文本 */
function text(v, depth = 0) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (v instanceof Date) return v.toISOString();
  if (depth > 2) return '';
  if (Array.isArray(v)) return v.map((x) => text(x, depth + 1)).filter(Boolean).join('、');
  const direct = pick(v, ['name', 'label', 'title', 'ruleId', 'rule', '方', 'summary', 'detail', 'value', 'text', 'note', 'reason', '宜忌']);
  if (direct !== '') return text(direct, depth + 1);
  try { return JSON.stringify(v); } catch (e) { return String(v); }
}

/** 归一到粗略吉凶类：bad / good / neutral */
function coarse(v) {
  const s = text(v);
  if (/忌|凶|恶|败|大凶|慎用/.test(s)) return 'bad';
  if (/吉|宜|化解/.test(s)) return 'good';
  return 'neutral';
}

/** 保留原始结论文字；无则给「中性」 */
function verdictOf(v) {
  const s = text(v);
  return s || '中性';
}

/** 日期标准化：Date / {y,m,d} / 字符串 → 字符串 */
function dateText(v) {
  if (v === undefined || v === null || v === '') return '未提供日期';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    const y = pick(v, ['y', 'year', '公历年']);
    const m = pick(v, ['m', 'month', '公历月']);
    const d = pick(v, ['d', 'day', '公历日']);
    if (y !== '' && m !== '' && d !== '') {
      const pad = (n) => String(n).padStart(2, '0');
      return `${y}-${pad(m)}-${pad(d)}`;
    }
    return text(pick(v, ['text', 'solar', 'date', 'lunar'])) || JSON.stringify(v);
  }
  return text(v);
}

/** 取分数：优先 score / totalScore */
function scoreOf(o) {
  const r = asObject(o);
  return finite(r.score) ?? finite(r.totalScore) ?? finite(r['综合分']) ?? null;
}

/* ======================== 条目构造 ======================== */

/** 统一的 section item */
function makeItem(label, value, verdict, note, source) {
  return {
    label: text(label) || '—',
    value: text(value),
    verdict: verdictOf(verdict),
    note: text(note),
    source: text(source)
  };
}

/** 规则包名称 */
function packName(p, i) {
  return text(pick(p, ['packName', 'name', 'packId', 'id'])) || `规则包${i + 1}`;
}

/**
 * 从某个模块结果里抽出 items。
 * 覆盖工程内实际存在的数据结构：evidence / reasoning / points /
 * steps / dimensions / patterns / layers / yiXiang / jiXiang /
 * 方位映射对象（{太岁方:{方,宜忌,...}}）以及时辰数组。
 */
function extractItems(result, kind, defaultSource) {
  const items = [];
  const src = defaultSource || '择日引擎（来源待考，流派有异）';

  // ① 规则包列表：每包一条总览 + 其 evidence 明细
  if (kind === 'packs') {
    asArray(result).forEach((raw, i) => {
      const p = asObject(raw);
      const name = packName(p, i);
      const st = asObject(p.stats);
      items.push(makeItem(
        name,
        `结论「${verdictOf(p.verdict)}」${scoreOf(p) != null ? `，得分 ${scoreOf(p)}` : ''}`,
        p.verdict,
        [st.good != null ? `吉 ${st.good}` : '', st.bad != null ? `凶 ${st.bad}` : '', st.neutral != null ? `中性 ${st.neutral}` : '', p.packId ? `包ID ${text(p.packId)}` : ''].filter(Boolean).join('；'),
        pick(p, ['source']) || src
      ));
      asArray(p.evidence).forEach((ev) => {
        const e = asObject(ev);
        items.push(makeItem(
          `${name}·${pick(e, ['ruleId', 'rule', 'name', 'label', 'id']) || '规则'}`,
          pick(e, ['reason', 'detail', 'text', 'value', 'sourceText']) || text(e),
          e.verdict,
          [e.weight != null ? `权重 ${text(e.weight)}` : '', text(pick(e, ['sourceText', 'note']))].filter(Boolean).join('；'),
          pick(e, ['source', '_source']) || pick(p, ['source']) || src
        ));
      });
    });
    return items;
  }

  // ①a 合婚分项：name/verdict/score/detail/evidence 完整带出
  if (kind === 'hunyinSections') {
    asArray(result).forEach((raw, i) => {
      const a = asObject(raw);
      const name = text(pick(a, ['name', 'title', 'key'])) || `分项${i + 1}`;
      const ev = asArray(a.evidence).map((e) => {
        const x = asObject(e);
        return `${text(pick(x, ['rule', 'label'])) || '依据'}：${text(pick(x, ['text', 'detail', 'reason']))}（${text(pick(x, ['source'])) || src}）`;
      }).filter(Boolean);
      items.push(makeItem(
        name,
        [text(pick(a, ['detail', 'text', 'note'])), ...ev].filter(Boolean).join('；') || (scoreOf(a) != null ? `得分 ${scoreOf(a)}` : ''),
        a.verdict,
        scoreOf(a) != null ? `得分 ${scoreOf(a)}${a.maxScore != null ? '/' + text(a.maxScore) : ''}` : '',
        pick(a, ['source']) || src
      ));
    });
    return items;
  }

  // ①b 维度适用性：逐维列出适用/不适用与原因
  if (kind === 'applicability') {
    asArray(result).forEach((raw) => {
      const a = asObject(raw);
      items.push(makeItem(
        text(pick(a, ['name', 'id'])) || '维度',
        `${a.applicable ? '适用' : '不适用'}：${text(pick(a, ['reason'])) || ''}`,
        a.applicable ? '宜' : '中性',
        a.scope ? `范围 ${text(a.scope)}` : '',
        pick(a, ['source']) || src
      ));
    });
    return items;
  }

  // ①c 判词断语：所选事项的对应断语
  if (kind === 'duanyu') {
    const d = asObject(result);
    if (d.text) {
      items.push(makeItem(
        `判词断语 · ${text(pick(d, ['affair', 'grade'])) || ''}`,
        d.text,
        d.verdict || '中性',
        d.source ? `来源 ${text(d.source)}` : '',
        src
      ));
    }
    return items;
  }

  const r = asObject(result);

  // ①d 新维度统一转换：把课式诊断/风险自查/执行指南/应期/合择/白话/神煞四维/权重 转成条目
  if (['kesi', 'checks', 'execution', 'yingqi', 'multi', 'explanation', 'shenshaDetail', 'recWeights', 'canonical', 'youshen', 'hourTable', 'generalTaboo', 'annualCustoms', 'sunrise', 'juan4', 'tiyong'].includes(kind)) {
    const pushAll = (arr, labelKeys = ['label', 'name', 'rule', 'title', 'key', 'id'], valKeys = ['value', 'detail', 'note', 'reason', 'text', 'governs', 'modern']) => {
      asArray(arr).forEach((raw) => {
        const o = asObject(raw);
        items.push(makeItem(
          pick(o, labelKeys) || labelKeys[0],
          pick(o, valKeys) || text(o),
          pick(o, ['verdict', 'status', 'auspicious', 'intensity']) || '',
          [text(pick(o, ['reason', 'resolve', 'detail', 'note', 'when', 'trigger', 'domains'])), o.weight != null ? `权重 ${text(o.weight)}` : ''].filter(Boolean).join('；'),
          pick(o, ['source', '_source']) || src
        ));
      });
    };
    if (kind === 'kesi') {
      pushAll(asArray(r.stems && r.stems.chain), ['from', 'type'], ['type', 'verdict']);
      pushAll(asArray(r.branches && r.branches.relations), ['a', 'type'], ['type', 'note']);
      pushAll(asArray(r.purity && r.purity.factors), ['level'], ['level']);
      if (r.pattern) items.push(makeItem('格局', r.pattern.name, r.pattern.verdict, `${r.pattern.success || ''} ${text(r.pattern.note)}`, pick(r.pattern, ['source']) || src));
      pushAll(asArray(r.tenGods && r.tenGods.items));
      if (r.overall) items.push(makeItem('课式综合', r.overall.summary, r.overall.verdict, r.overall.score != null ? `得分 ${r.overall.score}` : '', src));
    } else if (kind === 'checks') {
      pushAll(asArray(r.checks));
      pushAll(asArray(r.conditions), ['id', 'title'], ['title', 'detail']);
      if (r.summary) items.push(makeItem('自查结论', r.summary, r.verdict, r.score != null ? `得分 ${r.score}` : '', src));
    } else if (kind === 'execution') {
      pushAll(asArray(r.hours && r.hours.best), ['name', 'zhi'], ['reason', 'modern']);
      pushAll(asArray(r.hours && r.hours.avoid), ['name', 'zhi'], ['reason', 'modern']);
      pushAll(asArray(r.directions && r.directions.best), ['fang', 'name'], ['reason']);
      pushAll(asArray(r.directions && r.directions.avoid), ['fang', 'name'], ['reason']);
      pushAll(asArray(r.precautions && r.precautions.do), ['do', 'name'], ['do']);
      pushAll(asArray(r.precautions && r.precautions.dont), ['dont', 'name'], ['dont']);
      for (const key of ['missedHour', 'wrongDirection', 'tabooDay']) {
        const rem = asObject(r.remedies && r.remedies[key]);
        if (rem.steps) pushAll(asArray(rem.steps), ['step', 'name'], ['step', 'note']);
      }
      if (r.summary) items.push(makeItem('执行概要', r.summary, '', '', src));
    } else if (kind === 'yingqi') {
      pushAll(asArray(r.items));
      if (r.summary) items.push(makeItem('应期总述', r.summary, '', '', src));
    } else if (kind === 'multi') {
      pushAll(asArray(r.conflicts), ['element'], ['note']);
      pushAll(asArray(r.points));
      pushAll(asArray(r.perChart));
      if (r.summary) items.push(makeItem('合择结论', r.summary, r.verdict, r.score != null ? `得分 ${r.score}` : '', src));
    } else if (kind === 'explanation') {
      pushAll(asArray(r.sections), ['title'], ['summary']);
      if (r.overall) items.push(makeItem('白话结论', r.overall.text, r.overall.verdict, '', src));
    } else if (kind === 'shenshaDetail') {
      pushAll(asArray(result), ['name'], ['governs', 'resolve']);
      if (r.summary) items.push(makeItem('神煞概要', r.summary, '', '', src));
    } else if (kind === 'recWeights') {
      for (const [key, val] of Object.entries(asObject(result))) {
        items.push(makeItem(key, `权重 ${text(val)}`, '', '', src));
      }
    } else if (kind === 'canonical') {
      if (r.book) items.push(makeItem('典籍', `${r.book.name}（${r.book.era} ${r.book.year}，${r.book.volumes}卷，${r.book.author}）`, '', `立场：${text(r.book.stance)}`, pick(r.book, ['url']) || src));
      pushAll(asArray(r.keyRules), ['id', 'rule'], ['rule', 'note']);
      pushAll(asArray(r.hits), ['name'], ['note']);
      if (r.stance) items.push(makeItem('典籍立场', r.stance.text || text(r.stance), '', '', pick(r.stance, ['source']) || src));
    } else if (kind === 'youshen') {
      if (r.riyou) items.push(makeItem('日游神', `在${text(r.riyou.fang)}·${text(r.riyou.location)}`, '', text(r.riyou.note), pick(r.riyou, ['source']) || src));
      if (r.heshen) items.push(makeItem('鹤神', `在${text(r.heshen.fang)}·${text(r.heshen.location)}`, '', text(r.heshen.note), pick(r.heshen, ['source']) || src));
      pushAll(asArray(r.advice && r.advice.avoid), ['id', 'fang'], ['fang', 'note']);
    } else if (kind === 'hourTable') {
      pushAll(asArray(r.best), ['ganZhi', 'zhi'], ['summary']);
      pushAll(asArray(r.avoid), ['ganZhi', 'zhi'], ['summary']);
      if (r.summary) items.push(makeItem('时辰总述', r.summary, '', '', src));
    } else if (kind === 'generalTaboo') {
      pushAll(asArray(r.items));
      pushAll(asArray(r.corrections), ['item'], ['error', 'ourStance', 'source']);
      if (r.summary) items.push(makeItem('通用禁忌', r.summary, '', '', src));
    } else if (kind === 'annualCustoms') {
      pushAll(asArray(r.items), ['title', 'text'], ['text', 'note']);
    } else if (kind === 'sunrise') {
      if (r.sunrise) items.push(makeItem('日出', `${text(r.sunrise)}，方位 ${text(r.sunriseAzimuth)}°`, '', '自正北顺时针计', src));
      if (r.sunset) items.push(makeItem('日落', `${text(r.sunset)}，方位 ${text(r.sunsetAzimuth)}°`, '', '', src));
      if (r.dayLength) items.push(makeItem('昼长', `${text(r.dayLength)} 小时`, '', '', src));
    } else if (kind === 'juan4') {
      if (r.dahui) { pushAll(asArray(r.dahui.meetings), ['type', 'name'], ['note']); pushAll(asArray(r.dahui.led), ['type', 'role'], ['note']); }
      if (r.yanjian) {
        pushAll(asArray(r.yanjian.hits), ['name'], ['note']);
        if (r.yanjian.veto) items.push(makeItem('厌建硬凶', '虽遇天德月德亦不可用，一票否决', '凶', '', src));
      }
    } else if (kind === 'tiyong') {
      if (r.wangxiang) items.push(makeItem('日干旺相', r.wangxiang.summary, r.wangxiang.verdict, text(r.wangxiang.note), pick(r.wangxiang, ['source']) || src));
      if (r.tianke) { pushAll(asArray(r.tianke.hits), ['life', 'name'], ['note']); if (r.tianke.summary) items.push(makeItem('天克地冲', r.tianke.summary, r.tianke.verdict, '', src)); }
      if (r.zhisha) { pushAll(asArray(r.zhisha.avoid), ['name'], ['remedy', 'caution']); pushAll(asArray(r.zhisha.control), ['name'], ['remedy', 'caution']); }
    }
    return items;
  }

  // ② 辩证裁决：reasoning[] + 总述
  if (kind === 'dialectical') {
    asArray(r.reasoning).forEach((raw) => {
      const e = asObject(raw);
      items.push(makeItem(
        [text(pick(e, ['step'])), text(pick(e, ['rule']))].filter(Boolean).join('·') || '推理步骤',
        pick(e, ['detail', 'reason', 'text', 'value']),
        e.verdict,
        text(pick(e, ['note'])),
        pick(e, ['source']) || src
      ));
    });
    if (r.summary) {
      const d = asObject(r.descriptor);
      items.push(makeItem(
        '辩证结论',
        r.summary,
        r.verdict,
        [d.bigSha && d.bigSha.length ? `大煞：${text(d.bigSha)}` : '', d.deFound && d.deFound.length ? `德神：${text(d.deFound)}` : '', d.smallSha && d.smallSha.length ? `小煞：${text(d.smallSha)}` : '', text(pick(r, ['method']))].filter(Boolean).join('；'),
        src
      ));
    }
    return items;
  }

  // ③ 时辰：dayShichen 数组 / 单时辰对象 / 时辰数组
  if (kind === 'shichen') {
    let list = null;
    if (Array.isArray(result)) list = result;
    else if (Array.isArray(r.dayShichen)) list = r.dayShichen;
    else if (r.name || r.index != null) list = [result];
    if (list) {
      list.forEach((raw) => {
        const e = asObject(raw);
        const gz = asObject(e.ganzhi);
        const ev = asArray(e.evidence).map((x) => text(pick(asObject(x), ['rule', 'label', 'name']))).filter(Boolean);
        const label = [text(pick(e, ['name'])), text(pick(e, ['hours']))].filter(Boolean).join('（') + (e.hours ? '）' : '');
        items.push(makeItem(
          label || '时辰',
          [gz.name ? `${gz.name}时` : '', text(pick(e, ['summary', 'detail', 'value']))].filter(Boolean).join('：') || (e.verdict ? `结论「${verdictOf(e.verdict)}」` : ''),
          e.verdict,
          ev.length ? `要点：${ev.slice(0, 4).join('、')}` : '',
          '传统时辰吉凶通例（原文待考，按通行口诀）'
        ));
      });
      if (r.summary) items.push(makeItem('时辰总述', r.summary, r.verdict, '', src));
      return items;
    }
  }

  // ④ 方位映射对象：{太岁方:{方,宜忌,note,source}, ...} 或宜向/忌向数组
  if (kind === 'direction' || kind === 'fangwei') {
    for (const key of ['yiXiang', 'jiXiang']) {
      asArray(r[key]).forEach((raw) => {
        const e = asObject(raw);
        items.push(makeItem(
          [text(pick(e, ['方'])), text(pick(e, ['事项', 'name', 'rule']))].filter(Boolean).join('·') || key,
          text(pick(e, ['note', 'detail', 'value'])),
          pick(e, ['宜忌', 'verdict']) || (key === 'jiXiang' ? '忌' : '宜'),
          key === 'yiXiang' ? '宜向候选' : '忌向提示',
          pick(e, ['source']) || src
        ));
      });
    }
    if (!Array.isArray(r.points)) {
      let mapped = 0;
      for (const [key, val] of Object.entries(r)) {
        if (key.startsWith('_') || ['summary', 'verdict', 'score', 'source', 'affair', 'note', 'points', 'yiXiang', 'jiXiang', 'layers', 'evidence', 'reasoning'].includes(key)) continue;
        const o = asObject(val);
        items.push(makeItem(
          key,
          [text(pick(o, ['方', 'value', 'dir', 'dirs'])), text(pick(o, ['note', 'detail']))].filter(Boolean).join('：') || text(val),
          pick(o, ['宜忌', 'verdict']) || '',
          text(pick(o, ['note', '宜忌'])),
          pick(o, ['source', '_source']) || src
        ));
        mapped++;
      }
      if (mapped) {
        if (r.summary) items.push(makeItem('方位总述', r.summary, r.verdict || pick(r, ['宜忌']), '', pick(r, ['source']) || src));
        return items;
      }
    }
  }

  // ⑤ points[]（zuoshan / taiyang / bulong 各维度 / 通用）
  if (Array.isArray(r.points)) {
    r.points.forEach((raw) => {
      const e = asObject(raw);
      items.push(makeItem(
        pick(e, ['rule', 'label', 'name', 'id']) || '要点',
        pick(e, ['note', 'detail', 'reason', 'text', 'value']) || text(e),
        pick(e, ['verdict', '宜忌']) || '',
        text(pick(e, ['note', 'sourceText'])),
        pick(e, ['source', '_source']) || src
      ));
    });
  }

  // ⑥ dimensions{}（补龙扶山相主）
  const dimNames = { bulong: '补龙', fushan: '扶山', xiangzhu: '相主' };
  if (r.dimensions) {
    for (const [key, val] of Object.entries(asObject(r.dimensions))) {
      const d = asObject(val);
      const subPoints = asArray(d.points).map((p) => text(pick(asObject(p), ['rule', 'label', 'name']))).filter(Boolean);
      items.push(makeItem(
        dimNames[key] || key,
        [text(pick(d, ['note'])), subPoints.length ? `要点：${subPoints.join('、')}` : ''].filter(Boolean).join('；') || (scoreOf(d) != null ? `得分 ${scoreOf(d)}` : ''),
        d.verdict,
        scoreOf(d) != null ? `维度得分 ${scoreOf(d)}` : '',
        pick(d, ['source']) || src
      ));
    }
  }

  // ⑦ patterns[]（课格识别）
  if (Array.isArray(r.patterns)) {
    r.patterns.forEach((raw) => {
      const e = asObject(raw);
      const ev = asArray(e.evidence).map((x) => text(x)).filter(Boolean);
      items.push(makeItem(
        pick(e, ['name', 'id', 'label']) || '课格',
        [text(pick(e, ['note', 'summary', 'detail'])), ev.length ? `依据：${ev.join('、')}` : ''].filter(Boolean).join('；') || (scoreOf(e) != null ? `得分 ${scoreOf(e)}` : ''),
        e.verdict,
        [scoreOf(e) != null ? `得分 ${scoreOf(e)}` : '', text(pick(e, ['note']))].filter(Boolean).join('；'),
        pick(e, ['source']) || src
      ));
    });
  }

  // ⑧ layers[]（三位一体复核）
  if (Array.isArray(r.layers)) {
    r.layers.forEach((raw) => {
      const l = asObject(raw);
      items.push(makeItem(
        text(pick(l, ['layer', 'name', 'title'])) || '层',
        text(pick(l, ['summary', 'detail', 'note'])) || (scoreOf(l) != null ? `得分 ${scoreOf(l)}` : ''),
        l.verdict,
        scoreOf(l) != null ? `层得分 ${scoreOf(l)}` : '',
        pick(l, ['source']) || src
      ));
      asArray(l.points).forEach((rawP) => {
        const p = asObject(rawP);
        items.push(makeItem(
          `${text(pick(l, ['layer'])) || '层'}·${text(pick(p, ['rule', 'label', 'name'])) || '要点'}`,
          pick(p, ['note', 'detail', 'reason', 'text', 'value']),
          p.verdict,
          text(pick(p, ['note'])),
          pick(p, ['source']) || pick(l, ['source']) || src
        ));
      });
    });
  }

  // ⑨ steps[]（大师定课）
  if (Array.isArray(r.steps)) {
    r.steps.forEach((raw) => {
      const s = asObject(raw);
      const dims = asObject(s.dimensions);
      const dimText = Object.keys(dims).map((k) => `${dimNames[k] || k}${scoreOf(dims[k]) != null ? ` ${scoreOf(dims[k])}分` : ''}`).join('、');
      items.push(makeItem(
        text(pick(s, ['title', 'name', 'id'])) || '步骤',
        pick(s, ['detail', 'summary', 'value', 'note']),
        s.verdict,
        [dimText, text(pick(s, ['note']))].filter(Boolean).join('；'),
        pick(s, ['source']) || src
      ));
    });
  }

  // ⑩ 总述兜底
  if (r.summary && !items.some((x) => x.value === text(r.summary))) {
    items.push(makeItem('综合结论', r.summary, r.verdict, text(pick(r, ['method', 'note'])), pick(r, ['source']) || src));
  }

  // ⑪ 仍为空：把可枚举字段平铺（跳过元字段）
  if (!items.length) {
    const skip = new Set(['summary', 'verdict', 'score', 'totalScore', 'source', 'note', 'method', 'boundary', 'results']);
    for (const [key, val] of Object.entries(r)) {
      if (skip.has(key) || key.startsWith('_')) continue;
      const o = asObject(val);
      items.push(makeItem(
        key,
        text(pick(o, ['summary', 'detail', 'value', 'note', 'name'])) || text(val),
        pick(o, ['verdict', '宜忌']) || '',
        text(pick(o, ['note'])),
        pick(o, ['source']) || src
      ));
    }
  }

  return items;
}

/* ======================== 汇总判定 ======================== */

/** packs 多数 verdict：按粗略吉凶计数，平局取保守（凶 > 中性 > 吉），返回原始措辞 */
function majorityVerdict(packs) {
  const list = asArray(packs).map(asObject).filter((p) => p.verdict);
  if (!list.length) return '中性';
  const tally = { bad: 0, neutral: 0, good: 0 };
  for (const p of list) tally[coarse(p.verdict)]++;
  const rank = { bad: 3, neutral: 2, good: 1 };
  const winner = Object.keys(tally).sort((a, b) => (tally[b] - tally[a]) || (rank[b] - rank[a]))[0];
  const rep = list.find((p) => coarse(p.verdict) === winner);
  return verdictOf(rep.verdict);
}

/** 综合分：master.score 优先，否则 packs 均分（无则 null） */
function majorityScore(master, packs) {
  const ms = scoreOf(master);
  if (ms !== null) return ms;
  const scores = asArray(packs).map(scoreOf).filter((s) => s !== null);
  if (!scores.length) return null;
  return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
}

/** 等级标签 */
function gradeFor(score, verdict) {
  const c = coarse(verdict);
  if (c === 'bad') return '凶';
  if (score === null) return c === 'good' ? '吉' : '平';
  if (score >= 85) return c === 'good' ? '上吉' : '上';
  if (score >= 72) return '吉';
  if (score >= 55) return '中平';
  if (score >= 40) return '慎用';
  return '凶';
}

/** 从依据链里挑关键吉象 / 风险（去重，各取前 3） */
function keyPoints(chain, kind) {
  const out = [];
  const seen = new Set();
  for (const e of chain) {
    if (coarse(e.verdict) !== kind) continue;
    const label = text(e.rule) || '—';
    if (seen.has(label)) continue;
    seen.add(label);
    out.push(label);
    if (out.length >= 3) break;
  }
  return out;
}

/* ======================== 主构建函数 ======================== */

const SECTION_DEFS = [
  { id: 'packs', title: '规则包评估', field: 'packs', source: '各流派规则包（并列呈现，不替用户裁决）' },
  { id: 'dialectical', title: '辩证裁决', field: 'dialectical', source: '《协纪辩方书》义例·德神解凶·凶煞分级·大煞否决（原文待考，流派有异）' },
  { id: 'shichen', title: '十二时辰', field: 'shichen', source: '传统时辰吉凶通例（原文待考，按通行口诀）' },
  { id: 'direction', title: '方位宜忌', field: 'direction', source: '《协纪辩方书·义例》/传统通书（通书粗判）' },
  { id: 'fangwei', title: '方位深化', field: 'fangwei', source: '二十四山/分金与年度煞方（师承口传，此为通书粗判）' },
  { id: 'zuoshan', title: '坐山评估', field: 'zuoshan', source: '坐山×方位煞（通书粗判，坐山分金涉及师承）' },
  { id: 'bulong', title: '补龙扶山相主', field: 'bulong', source: '传统造葬心法（原文待考，流派有异）' },
  { id: 'taiyang', title: '太阳到山到向', field: 'taiyang', source: '太阳到山到向制煞（原文待考，流派有异）' },
  { id: 'kege', title: '课格识别', field: 'kege', source: '传统选择课格通例（流派有异，原文待考）' },
  { id: 'zaozang', title: '三位一体复核', field: 'zaozang', source: '坐山×分金×日课（日课为主，通书粗判）' },
  { id: 'master', title: '大师级定课', field: 'master', source: '九步定课流程（民俗文化层，不替代师承口传与罗盘实测）' },
  { id: 'applicability', title: '维度适用性说明', field: 'applicability', source: '维度适用性规则（各维度适用/不适用事项及原因，可见说明）' },
  { id: 'duanyu', title: '判词断语（按所选事项）', field: 'duanyu', source: '分事项判词断语（民俗文化层话术，非确定性预测）' },
  { id: 'kesi', title: '课式结构诊断', field: 'kesiDiagnosis', source: '天干生化/地支网络/清浊纯杂/格局成败/十神组合（民俗文化层）' },
  { id: 'checks', title: '定课风险自查', field: 'riskAudit', source: '七维自查清单（民俗文化层决策辅助，不替师承裁决）' },
  { id: 'execution', title: '日课执行指南', field: 'executionGuide', source: '最佳时辰/宜忌方位/注意事项/失误补救（民俗文化层）' },
  { id: 'yingqi', title: '应期推断', field: 'yingqi', source: '六合三合值日应期（民俗文化层推测，非确定性预测）' },
  { id: 'multi', title: '多命主合择', field: 'multiChart', source: '双命喜用交集/冲突（民俗文化层，流派有异）' },
  { id: 'explanation', title: '日课白话详解', field: 'explanation', source: '术语白话转述（民俗文化层，每条附出处）' },
  { id: 'shenshaDetail', title: '神煞四维（主事/强度/化解）', field: 'shenshaDetail', source: '神煞主事领域/影响强度/化解方式（民俗文化层，各书有异）' },
  { id: 'recWeights', title: '推荐权重设置', field: 'recWeights', source: '用户自定义的智能推荐维度权重（算法辅助比较）' },
  { id: 'canonical', title: '典籍立场校订', field: 'canonical', source: '《钦定协纪辨方书》卷十宜忌/卷三十六辨讹（文献考据层，与民俗口径并列）' },
  { id: 'youshen', title: '游神方位避忌', field: 'youshen', source: '《协纪辩方书》卷三义例一·日游神/鹤神（简化推演，民俗文化层）' },
  { id: 'hourTable', title: '时辰宜忌精表', field: 'hourTable', source: '《协纪辨方书》卷三十二日表：甲子等9日有原文逐时定局（引擎优先采用、逐条标注），其余51日网页原文OCR错位不可靠还原，按文化层推演并如实标注；各书有异，不构成现实决策依据' },
  { id: 'generalTaboo', title: '通用禁忌与刊误', field: 'generalTaboo', source: '反支/上朔/人神所在日 + 四库提要刊误（民俗文化层）' },
  { id: 'annualCustoms', title: '岁时纪事', field: 'annualCustoms', source: '《协纪辩方书》卷十二·公规（民俗文化层）' },
  { id: 'sunrise', title: '日出日落方位', field: 'sunrise', source: '现代天文算法 + 《协纪》卷十二方位对照' },
  { id: 'juan4', title: '厌建吉凶（卷四义例）', field: 'juan4', source: '《协纪辨方书》卷四·阴阳大小会/二十种厌建硬凶日（各书有异）' },
  { id: 'tiyong', title: '体用制煞（卷三十三~三十四）', field: 'tiyong', source: '《协纪辨方书》·用日旺相/制煞四法/天克地冲（各书有异）' },
  // —— 典籍补强批次（2026-12）：以下字段由对应引擎输出，传入即进报告并带典籍出处 ——
  { id: 'hunyinSections', title: '合婚分项', field: 'sections', source: '八字合婚分项评分与依据链（民俗文化层）' },
  { id: 'ziweiAstrology', title: '紫微安星（卷二）', field: 'ziweiAstrology', source: '《紫微斗数全书》卷二·安星诀/四化诀' },
  { id: 'ziweiPatterns', title: '紫微格局', field: 'ziweiPatterns', source: '《紫微斗数全书》·骨髓赋格局（文化层）' },
  { id: 'liuyaoYingqi', title: '六爻应期', field: 'liuyaoYingqi', source: '《增删卜易》·应期总注章（静值冲/动合值/墓冲/空填）' },
  { id: 'liuyaoRelations', title: '六爻元忌仇', field: 'liuyaoRelations', source: '《增删卜易》·用神元忌仇（文化层）' },
  { id: 'liurenQuyong', title: '六壬取用', field: 'liurenQuyong', source: '《大六壬指南》·心印赋四课取用' },
  { id: 'qimenZhiriun', title: '奇门超接置闰', field: 'qimenZhiriun', source: '《奇门遁甲统宗》卷一·超接置闰法' },
  { id: 'qimenMethods', title: '奇门三法对照', field: 'qimenMethods', source: '奇门拆补/置闰/茅山三法（置闰茅山据天文精确节气）' },
  { id: 'tiaohou', title: '八字调候', field: 'tiaohou', source: '《穷通宝鉴》·十干逐月调候取用表' },
  { id: 'taiyiClassic', title: '太乙典籍起局', field: 'taiyiClassic', source: '《太乙金镜式经》四库本·积年/72局/和否/算数' },
  { id: 'taiyiGeju', title: '太乙四格', field: 'taiyiGeju', source: '《太乙金镜式经》卷三/《太乙淘金歌》·掩击迫囚关格对提挟' },
  { id: 'taiyiMishu', title: '太乙秘书逐局', field: 'taiyiMishu', source: '《太乙秘书》阳阴72局立成（用户提供整理本）' },
  { id: 'namingKangxi', title: '起名康熙笔画五行', field: 'namingKangxi', source: '《康熙字典》笔画+五行（取名专用站点校，2488常用字）' },
  { id: 'meihuaYingqi', title: '梅花应期', field: 'meihuaYingqi', source: '《梅花易数》·卦气/行坐动静应期' },
  { id: 'bulongSanhe', title: '补龙三合局', field: 'bulongSanhe', source: '《协纪辨方书》卷三十三·论补龙三合局' }
];

/**
 * 构建结构化报告。
 * @param {object} ctx {date, affairName, packs, dialectical, shichen, direction,
 *   fangwei, zuoshan, bulong, taiyang, kege, zaozang, master, profile}
 * @returns {object} 结构化报告
 */
export function buildReport(ctx = {}) {
  const c = asObject(ctx);
  const date = dateText(c.date);
  const affairName = text(c.affairName) || '未命名事项';
  const master = asObject(c.master);
  const packs = asArray(c.packs);

  // —— 章节
  const sections = [];
  for (const def of SECTION_DEFS) {
    const raw = c[def.field];
    if (raw === undefined || raw === null || (Array.isArray(raw) && !raw.length)) continue;
    const obj = asObject(raw);
    const v = def.id === 'packs' ? majorityVerdict(raw) : pick(obj, ['verdict', '宜忌']);
    sections.push({
      id: def.id,
      title: def.title,
      verdict: verdictOf(v),
      score: def.id === 'packs' ? majorityScore({}, raw) : scoreOf(obj),
      items: extractItems(raw, def.id, def.source)
    });
  }

  // —— 依据链：汇总所有 section 的 items（已覆盖 packs 的 evidence 与各层 points）
  const evidenceChain = [];
  for (const s of sections) {
    for (const it of s.items) {
      evidenceChain.push({
        layer: s.title,
        rule: it.label,
        verdict: it.verdict,
        reason: it.value || it.note,
        source: it.source
      });
    }
  }
  if (!evidenceChain.length) {
    evidenceChain.push({ layer: '系统', rule: '无依据数据', verdict: '中性', reason: '本次输入未携带可解析的各层依据。', source: 'report.js' });
  }

  // —— 综合摘要：master 优先，其次 packs 多数；score 同理
  const verdict = master.verdict ? verdictOf(master.verdict) : majorityVerdict(packs);
  const score = majorityScore(master, packs);
  const grade = gradeFor(score, verdict);
  const good = keyPoints(evidenceChain, 'good');
  const bad = keyPoints(evidenceChain, 'bad');
  const oneLiner = `「${affairName}」${date !== '未提供日期' ? `于 ${date}` : ''}综合判为「${verdict}」（${grade}${score !== null ? `，${score} 分` : ''}）` +
    (good.length ? `；吉：${good.join('、')}` : '') + (bad.length ? `；忌：${bad.join('、')}` : '') + '。';

  // —— 免责声明与边界
  const disclaimer = boundaryNote();
  const caveats = [
    '本报告属民俗文化研究层，不具科学实证意义，不构成现实决策依据。',
    '不替代师承口传与罗盘实测；坐山分金、玄空排盘等须由专业人士当面裁定。',
    '典籍精确卷次、歌诀逐字原文与神煞宜忌条目待考，条目来自通行整理本，请以原书或权威点校本为准。',
    '传统内部流派口径存在差异，本报告并列呈现各层结论，不替用户裁决哪一家正确。',
    '节气换日临界、真太阳时近似与地点/时区误差可能影响结论，专业用途请交叉验证。',
    '医疗、投资、签约、婚姻、工程安全等重大事项，请以专业意见、法律法规与现实条件为准。'
  ];
  if (master.note) caveats.push(text(master.note));

  // —— 结论文字
  const masterSummary = text(pick(master, ['summary', 'note']));
  const djSummary = text(pick(asObject(c.dialectical), ['summary']));
  const parts = [
    `综合「${affairName}」（${date}）各层评估，`,
    `综合结论为「${verdict}」，等级「${grade}」${score !== null ? `，综合得分 ${score} 分` : '（分数未定）'}。`,
    good.length ? `关键吉象：${good.join('、')}。` : '未见显著吉象条目。',
    bad.length ? `关键风险：${bad.join('、')}。` : '未见显著凶煞条目。',
    masterSummary ? `大师定课提示：${masterSummary}` : (djSummary ? `辩证裁决提示：${djSummary}` : ''),
    '以上为民俗文化层参考，请结合现实条件与专业意见判断。'
  ].filter(Boolean);

  return {
    meta: {
      title: `择日专业报告 · ${affairName}${date !== '未提供日期' ? ` · ${date}` : ''}`,
      generatedAt: new Date().toISOString(),
      engineVersion: ENGINE_VERSION,
      disclaimer
    },
    subject: { date, affairName, profile: c.profile === undefined ? null : c.profile },
    summary: { verdict, score, grade, oneLiner },
    sections,
    evidenceChain,
    conclusion: { text: parts.join(''), caveats },
    disclaimer
  };
}

/* ======================== 导出 / 展示 ======================== */

/** Markdown 单元格转义 */
function cell(v) {
  return text(v).replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
}

/** 报告 → Markdown 文本 */
export function toMarkdown(report) {
  const r = asObject(report);
  const meta = asObject(r.meta);
  const subject = asObject(r.subject);
  const summary = asObject(r.summary);
  const conclusion = asObject(r.conclusion);
  const L = [];

  L.push(`# ${text(meta.title) || '择日专业报告'}`, '');
  L.push(`> 生成时间：${text(meta.generatedAt) || '—'} ｜ 引擎版本：${text(meta.engineVersion) || '—'}`, '');

  L.push('## 摘要', '');
  L.push('| 项目 | 内容 |', '| --- | --- |');
  L.push(`| 事项 | ${cell(subject.affairName)} |`);
  L.push(`| 日期 | ${cell(subject.date)} |`);
  L.push(`| 综合结论 | ${cell(summary.verdict)} |`);
  L.push(`| 综合得分 | ${summary.score === null || summary.score === undefined ? '—' : cell(summary.score)} |`);
  L.push(`| 等级 | ${cell(summary.grade)} |`);
  L.push(`| 一句话 | ${cell(summary.oneLiner)} |`, '');

  (asArray(r.sections)).forEach((s, i) => {
    const sec = asObject(s);
    L.push(`## ${i + 1}. ${cell(sec.title || sec.id || '未命名章节')}（${cell(sec.verdict)}）`, '');
    if (sec.score !== null && sec.score !== undefined) L.push(`章节得分：${cell(sec.score)}`, '');
    const items = asArray(sec.items);
    if (items.length) {
      L.push('| 条目 | 结论 | 值 / 说明 | 备注 | 来源 |', '| --- | --- | --- | --- | --- |');
      for (const raw of items) {
        const it = asObject(raw);
        L.push(`| ${cell(it.label)} | ${cell(it.verdict)} | ${cell(it.value)} | ${cell(it.note)} | ${cell(it.source)} |`);
      }
    } else {
      L.push('（本节无可解析条目）');
    }
    L.push('');
  });

  L.push('## 依据链', '');
  const chain = asArray(r.evidenceChain);
  if (chain.length) {
    L.push('| 层 | 规则 / 要点 | 结论 | 理由 | 来源 |', '| --- | --- | --- | --- | --- |');
    for (const raw of chain) {
      const e = asObject(raw);
      L.push(`| ${cell(e.layer)} | ${cell(e.rule)} | ${cell(e.verdict)} | ${cell(e.reason)} | ${cell(e.source)} |`);
    }
  } else {
    L.push('（无依据数据）');
  }
  L.push('');

  L.push('## 结论', '');
  L.push(cell(conclusion.text) || '（无结论）', '');
  const caveats = asArray(conclusion.caveats);
  if (caveats.length) {
    L.push('**诚实边界**：', '');
    caveats.forEach((x) => L.push(`- ${cell(x)}`));
    L.push('');
  }

  L.push('## 免责声明', '');
  L.push(cell(r.disclaimer || meta.disclaimer || boundaryNote()), '');

  return L.join('\n');
}

/** 报告 → JSON 文本 */
export function toJSON(report) {
  return JSON.stringify(report === undefined ? null : report, null, 2);
}

/** 边界说明 */
export function boundaryNote() {
  return '本报告为择日全链路结果的结构化整理，属民俗文化与传统文化研究层，不宣称吉凶具有科学依据，不构成医疗、投资、婚姻、工程安全等现实决策依据；不替代师承口传、罗盘实测与专业意见。传统流派口径有异，部分典籍原文与卷次待考，报告并列呈现各层依据，宁缺毋编，请使用者理性判断并自行承担决策后果。';
}

/**
 * 浏览器端触发下载。
 * format 'json' | 'md'；Node 环境无 document 时返回字符串而不报错。
 */
export function download(report, format = 'json') {
  const f = String(format || 'json').toLowerCase() === 'md' ? 'md' : 'json';
  const content = f === 'md' ? toMarkdown(report) : toJSON(report);
  if (typeof document === 'undefined' || typeof Blob === 'undefined' ||
      typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return content; // Node / 非浏览器环境：静默返回文本
  }
  try {
    const blob = new Blob([content], { type: f === 'md' ? 'text/markdown;charset=utf-8' : 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    a.download = `择日报告_${stamp}.${f}`;
    if (document.body && document.body.appendChild) document.body.appendChild(a);
    if (typeof a.click === 'function') a.click();
    if (a.remove) a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } }, 1000);
    return content;
  } catch (e) {
    return content; // 浏览器策略限制时退化为返回文本
  }
}

/** Report 聚合对象 */
export const Report = { buildReport, toMarkdown, toJSON, download, boundaryNote, ENGINE_VERSION };
export default Report;
