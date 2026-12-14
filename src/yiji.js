/**
 * yiji.js — 典籍逐项宜忌模块
 * 加载 data/ 下的建除/二十八宿/黄黑道/时辰逐项宜忌表，
 * 为「日 × 事项」提供带典籍出处的宜忌证据，补充规则包之外的义例层。
 * 本模块纯计算，数据由调用方注入（前端 fetch 后传入），便于离线缓存与测试。
 */

/** 从事项中文名或 id 匹配通用宜/忌列表 */
function inList(list, affair) {
  if (!Array.isArray(list)) return false;
  const name = affair && affair.name ? affair.name : '';
  const id = affair && affair.id ? affair.id : String(affair || '');
  return list.some((x) => {
    const s = String(x).replace(/（.*?）/, '').trim();
    return s === name || s === id || (name && s.includes(name)) || (name && name.includes(s));
  });
}

/** 建除逐项宜忌证据 */
export function jianshuEvidence(table, dayInfo, affair) {
  if (!Array.isArray(table) || !dayInfo || !affair) return [];
  const name = dayInfo.jianshu && (dayInfo.jianshu.name || dayInfo.jianshu);
  const row = table.find((r) => r.name === name);
  if (!row) return [];
  const out = [];
  // perAffair 精确命中优先
  const pa = row.perAffair && (row.perAffair[affair.id] || row.perAffair[affair.name]);
  if (pa && (pa.忌 || pa.宜)) {
    out.push({
      rule: `建除·${row.name}（逐事项）`, verdict: pa.忌 ? '忌' : '宜', weight: pa.忌 ? 7 : 5,
      reason: pa.note || '', sourceText: row.sourceText || '', source: row.source || ''
    });
  } else {
    if (inList(row.general && row.general.宜, affair)) {
      out.push({ rule: `建除·${row.name}宜`, verdict: '宜', weight: 4, reason: `${row.name}日宜${affair.name || affair.id}`, sourceText: row.sourceText || '', source: row.source || '' });
    }
    if (inList(row.general && row.general.忌, affair)) {
      out.push({ rule: `建除·${row.name}忌`, verdict: '忌', weight: 6, reason: `${row.name}日忌${affair.name || affair.id}`, sourceText: row.sourceText || '', source: row.source || '' });
    }
  }
  return out;
}

/** 二十八宿逐项宜忌证据 */
export function xiuEvidence(table, dayInfo, affair) {
  if (!Array.isArray(table) || !dayInfo || !affair) return [];
  const xname = dayInfo.xiu && (typeof dayInfo.xiu === 'string' ? dayInfo.xiu.replace('宿', '') : dayInfo.xiu.name);
  const row = table.find((r) => r.name === xname);
  if (!row) return [];
  const out = [];
  if (inList(row.general && row.general.宜, affair)) {
    out.push({ rule: `宿曜·${row.name}宿宜`, verdict: '宜', weight: 4, reason: `${row.name}宿（${row.animal || ''}）宜${affair.name || affair.id}`, sourceText: row.sourceText || '', source: row.source || '' });
  }
  if (inList(row.general && row.general.忌, affair)) {
    out.push({ rule: `宿曜·${row.name}宿忌`, verdict: '忌', weight: 6, reason: row.note || `${row.name}宿忌${affair.name || affair.id}`, sourceText: row.sourceText || '', source: row.source || '' });
  }
  return out;
}

/** 黄道黑道逐项宜忌证据 */
export function huangdaoEvidence(table, dayInfo, affair) {
  if (!Array.isArray(table) || !dayInfo || !affair) return [];
  const hd = dayInfo.huangdao;
  const shen = dayInfo.huangdaoShen || (hd && hd.shen) || '';
  const row = table.find((r) => r.name === shen);
  if (!row) return [];
  const out = [];
  if (inList(row.general && row.general.宜, affair)) {
    out.push({ rule: `黄黑道·${row.name}宜`, verdict: '宜', weight: 3, reason: `${row.type}${row.name}宜${affair.name || affair.id}`, sourceText: row.sourceText || '', source: row.source || '' });
  }
  if (inList(row.general && row.general.忌, affair)) {
    out.push({ rule: `黄黑道·${row.name}忌`, verdict: '忌', weight: 5, reason: `${row.type}${row.name}忌${affair.name || affair.id}`, sourceText: row.sourceText || '', source: row.source || '' });
  }
  return out;
}

/** 时辰逐项宜忌证据（供时辰详情用） */
export function shichenEvidence(table, zhi, affair) {
  if (!Array.isArray(table) || !zhi || !affair) return [];
  const row = table.find((r) => r.zhi === zhi);
  if (!row) return [];
  const out = [];
  if (inList(row.general && row.general.宜, affair)) {
    out.push({ rule: `时辰·${row.name}宜`, verdict: '宜', weight: 3, reason: `${row.name}宜${affair.name || affair.id}`, sourceText: row.sourceText || '', source: row.source || '' });
  }
  if (inList(row.general && row.general.忌, affair)) {
    out.push({ rule: `时辰·${row.name}忌`, verdict: '忌', weight: 4, reason: row.note || `${row.name}忌${affair.name || affair.id}`, sourceText: row.sourceText || '', source: row.source || '' });
  }
  return out;
}

/** 汇总某日某事项的全部典籍逐项宜忌证据 */
export function allEvidence(data, dayInfo, affair) {
  return [
    ...jianshuEvidence(data.jianshu, dayInfo, affair),
    ...xiuEvidence(data.xiu, dayInfo, affair),
    ...huangdaoEvidence(data.huangdao, dayInfo, affair),
  ];
}

export const Yiji = { jianshuEvidence, xiuEvidence, huangdaoEvidence, shichenEvidence, allEvidence };
export default Yiji;
