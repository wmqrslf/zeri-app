/**
 * yuejiang.js — 十二月将（月将）纯函数模块
 *
 * 数据由 data/yuejiang.json 提供，前端 fetch 后通过 loadTables(tables) 注入；
 * 所有函数均可显式传入 tables（便于测试与多表替换）。
 *
 * 【边界】月将吉凶各书有异，常与建除配合使用；本模块只做文化层面的静态说明
 * 与「月将 × 建除 × 事项」的粗略叠加评估，不作权威裁决。所有结论带 source 标注。
 */

/** 模块默认持有的数据表（由 loadTables 注入） */
let DEFAULT_TABLES = null;

/** 注入/替换数据表（前端 fetch 后传入；返回所注入的表，便于链式调用） */
export function loadTables(tables) {
  if (!Array.isArray(tables)) throw new TypeError('loadTables: 需传入月将数据数组');
  DEFAULT_TABLES = tables;
  return DEFAULT_TABLES;
}

/** 取得本次调用使用的数据表：显式 tables > 已注入表 > 抛错提示 */
function useTables(tables) {
  const t = tables || DEFAULT_TABLES;
  if (!Array.isArray(t)) {
    throw new Error('尚未注入数据表，请先调用 loadTables(tables) 或向函数显式传入 tables');
  }
  return t;
}

const SRC = {
  yuejiang: '《协纪辩方书·月将》/传统通书（流派有异）',
  combined: '《协纪辩方书·月将》/传统通书（流派有异）；月将常与建除配合使用，各有异说'
};

/** 统一事项名为字符串 */
function affairName(affairName) {
  if (affairName && typeof affairName === 'object') {
    return affairName.name || affairName.id || '';
  }
  return typeof affairName === 'string' ? affairName : '';
}

/** 将条目 宜/忌 列表与事项名匹配（兼容括号附注与包含写法） */
function inList(list, name) {
  if (!Array.isArray(list) || !name) return false;
  return list.some((x) => {
    const s = String(x).replace(/（.*?）/, '').trim();
    return s === name || s.includes(name) || name.includes(s);
  });
}

/** 月将吉凶 → 分值 */
function auspiciousPoints(a) {
  if (a === '吉') return 2;
  if (a === '凶') return -2;
  return 0; // 中性
}

/** 建除吉凶 → 分值（兼容「中性偏吉/中性偏凶」写法） */
function jianshuPoints(a) {
  if (a === '吉' || a === '中性偏吉') return 2;
  if (a === '凶' || a === '中性偏凶') return -2;
  return 0; // 中性
}

/**
 * 取指定农历月的月将条目。
 * @param {number} month 农历月 1-12
 * @param {Array} tables 可选，显式数据表
 * @returns {object|null} 月将条目
 */
export function yuejiangOfMonth(month, tables) {
  const t = useTables(tables);
  const m = typeof month === 'string' && /^\d+$/.test(month) ? Number(month) : month;
  if (!Number.isInteger(m) || m < 1 || m > 12) return null;
  return t.find((r) => r.month === m) || null;
}

/**
 * 取指定农历月的月将地支（传统固定口诀对应表）。
 * @param {number} month 农历月 1-12
 * @param {Array} tables 可选，显式数据表
 * @returns {string|null} 地支，如「亥」
 */
export function yuejiangZhi(month, tables) {
  const row = yuejiangOfMonth(month, tables);
  return row ? row.zhi : null;
}

/**
 * 月将与建除配合评估某事项。
 * @param {number} month 农历月 1-12
 * @param {string|object} jianshuName 建除名，如「成」/「成日」，或 {name, auspicious, 宜, 忌}
 * @param {string|object} affairName 事项名，如「祈福」
 * @param {Array} tables 可选，显式数据表
 * @returns {{verdict:string, note:string, points:Array, source:string}}
 */
export function evaluateWithJianshu(month, jianshuName, affair, tables) {
  const t = useTables(tables);
  const row = yuejiangOfMonth(month, t);
  const points = [];
  if (!row) {
    return {
      verdict: '中性',
      note: '月份无效或无对应月将数据，无法评估。月将常与建除配合使用，各有异说。',
      points,
      source: SRC.combined
    };
  }

  const jsObj = jianshuName && typeof jianshuName === 'object' ? jianshuName : null;
  const jsName = jsObj
    ? String(jsObj.name || '')
    : String(jianshuName || '').replace(/日$/, '').trim();
  const aff = affairName(affair);
  const score = { yuejiang: 0, jianshu: 0, aff: 0 };

  // 1) 月将本体吉凶
  score.yuejiang = auspiciousPoints(row.auspicious);
  points.push({
    rule: `月将·${row.name}（${row.alias || ''}）`,
    verdict: row.auspicious,
    points: score.yuejiang,
    reason: `${row.name}属${row.zhi}（${row.element}），传统标为「${row.auspicious}」。${row.nature || ''}`,
    source: row.source || SRC.yuejiang
  });

  // 2) 事项与月将宜忌
  if (aff) {
    if (inList(row['宜'], aff)) {
      score.aff += 1;
      points.push({ rule: `月将·${row.name}宜${aff}`, verdict: '宜', points: 1, reason: `${row.name}传统列宜${aff}（流派有异）。`, source: row.source || SRC.yuejiang });
    }
    if (inList(row['忌'], aff)) {
      score.aff -= 1;
      points.push({ rule: `月将·${row.name}忌${aff}`, verdict: '忌', points: -1, reason: `${row.name}传统列忌${aff}（流派有异）。`, source: row.source || SRC.yuejiang });
    }
  }

  // 3) 建除吉凶叠加（显式对象用其属性；仅名称则按通行十二神吉凶表近似）
  if (jsName) {
    const JIANSHU_AUSPICIOUS = {
      '建': '中性偏吉', '除': '吉', '满': '中性偏吉', '平': '中性', '定': '吉', '执': '中性偏凶',
      '破': '凶', '危': '中性偏凶', '成': '吉', '收': '中性偏凶', '开': '吉', '闭': '凶'
    };
    const jsAus = jsObj && jsObj.auspicious ? jsObj.auspicious : (JIANSHU_AUSPICIOUS[jsName] || '中性');
    score.jianshu = jianshuPoints(jsAus);
    points.push({
      rule: `建除·${jsName}`,
      verdict: jsAus,
      points: score.jianshu,
      reason: `${jsName}日传统标为「${jsAus}」；${jsObj && jsObj.gloss ? jsObj.gloss : '建除宜忌随事项而异，各书有异。'}`,
      source: jsObj && jsObj.source ? jsObj.source : '《协纪辩方书·建除宜忌》（原文待考，按通行口诀）'
    });

    // 建除逐事项宜忌（若显式给出）
    if (aff && jsObj) {
      if (inList(jsObj['宜'], aff)) {
        score.aff += 1;
        points.push({ rule: `建除·${jsName}宜${aff}`, verdict: '宜', points: 1, reason: `${jsName}日宜${aff}。`, source: jsObj.source || SRC.combined });
      }
      if (inList(jsObj['忌'], aff)) {
        score.aff -= 1;
        points.push({ rule: `建除·${jsName}忌${aff}`, verdict: '忌', points: -1, reason: `${jsName}日忌${aff}。`, source: jsObj.source || SRC.combined });
      }
    }
  }

  const total = score.yuejiang + score.jianshu + score.aff;
  const verdict = total >= 2 ? '吉' : total <= -2 ? '凶' : '中性';
  const note = `月将「${row.name}」（${row.zhi}将）配建除「${jsName || '未指定'}」${aff ? '，事项「' + aff + '」' : ''}：叠加得分 ${total}（月将 ${score.yuejiang} + 建除 ${score.jianshu} + 宜忌 ${score.aff}）。月将吉凶各书有异，常与建除配合使用，各有异说；本评估仅供文化参考，不作权威裁决。${row.note || ''}`;

  return { verdict, note, points, source: SRC.combined };
}

/** 列出全部月将条目（返回原表条目的浅拷贝，不修改原表） */
export function list(tables) {
  return useTables(tables).map((r) => ({ ...r }));
}

export const Yuejiang = {
  loadTables,
  yuejiangOfMonth,
  yuejiangZhi,
  evaluateWithJianshu,
  list
};
export default Yuejiang;
