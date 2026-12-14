/**
 * backup.js — 全量数据备份与恢复（localStorage 数据序列化）
 * 导出/导入用户档案、设置、收藏、历史、合婚历史、权重、自定义规则包等。
 * 纯函数，无 DOM。
 */

export const BACKUP_VERSION = '1.0';
const KEYS = ['profile', 'settings', 'favorites', 'history', 'hunyinHistory', 'recWeights', 'customPacks', 'selectedDate', 'plugins'];

/** 导出全量备份 JSON 字符串 */
export function exportAll(state = {}) {
  const payload = { __backup: true, version: BACKUP_VERSION, exportedAt: new Date().toISOString() };
  for (const k of KEYS) if (state[k] !== undefined) payload[k] = state[k];
  return JSON.stringify(payload, null, 2);
}

/** 校验备份 JSON */
export function validate(json) {
  let obj;
  try { obj = typeof json === 'string' ? JSON.parse(json) : json; }
  catch (e) { return { ok: false, errors: ['JSON 解析失败'], data: null }; }
  const errors = [];
  if (!obj || typeof obj !== 'object') errors.push('备份须为对象');
  if (obj && obj.__backup !== true) errors.push('非本 APP 备份格式（缺 __backup 标记）');
  if (obj && obj.version && obj.version !== BACKUP_VERSION) errors.push(`版本不兼容：${obj.version}（当前 ${BACKUP_VERSION}）`);
  const checkObj = (k) => { if (obj[k] != null && typeof obj[k] !== 'object') errors.push(`${k} 须为对象/数组`); };
  ['profile', 'settings', 'recWeights'].forEach(checkObj);
  ['favorites', 'history', 'hunyinHistory', 'customPacks', 'plugins'].forEach((k) => {
    if (obj[k] != null && !Array.isArray(obj[k])) errors.push(`${k} 须为数组`);
  });
  return { ok: errors.length === 0, errors, data: obj };
}

/** 导入并规范化备份数据 */
export function importAll(json) {
  const v = validate(json);
  if (!v.ok) return { ok: false, errors: v.errors, data: null };
  const src = v.data;
  const data = {};
  for (const k of KEYS) if (src[k] !== undefined) data[k] = src[k];
  // 合并默认设置，避免缺字段
  const defaults = { trueSolarTime: false, ziShiMode: 'ziChu', theme: 'light', termMode: 'dingqi', a11y: { large: false, contrast: false, speak: false } };
  data.settings = { ...defaults, ...(data.settings || {}) };
  data.settings.a11y = { ...defaults.a11y, ...(data.settings.a11y || {}) };
  return { ok: true, errors: [], data };
}

/** 浏览器下载备份 */
export function downloadBackup(json, filename = '择日APP-备份.json') {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return json;
  try {
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch (e) { return json; }
}

/** 读取文件（浏览器 File 对象） → Promise<string> */
export function readFile(file) {
  if (!file) return Promise.resolve(null);
  if (typeof FileReader !== 'undefined') {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ''));
      r.onerror = () => reject(new Error('文件读取失败'));
      r.readAsText(file, 'utf-8');
    });
  }
  if (typeof file.text === 'function') return file.text();
  return Promise.resolve(null);
}

export function boundaryNote() {
  return '备份仅含本地档案与设置，请在可信设备保存；导入会覆盖当前数据，请先导出备份。本 APP 不上传数据。';
}

export const Backup = { BACKUP_VERSION, KEYS, exportAll, validate, importAll, downloadBackup, readFile, boundaryNote };
export default Backup;
