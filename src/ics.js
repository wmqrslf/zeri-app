/**
 * ics.js — 吉日日历提醒引擎（ICS 导出 + 浏览器通知封装）
 *
 * 提供两大能力：
 *   1) 将择日结果生成标准 iCalendar(.ics) 文本，供手机/桌面日历导入；
 *      每个事件带 VALARM 提前 N 天提醒（TRIGGER:-P{n}D）。
 *   2) 封装浏览器 Notification API 的权限请求与通知发送；在 Node 环境
 *      自动降级（downloadICS 返回文本、权限/通知返回 false），不抛错。
 *
 * 边界：提醒为辅助工具，吉日结论属民俗文化层，不构成现实决策依据；
 *       通知权限由用户授予且可随时撤销。
 */

/** 默认日历名 */
const DEFAULT_CALNAME = '择日吉日';
/** ICS 产品标识 */
const DEFAULT_PRODID = '-//择日APP//吉日日历提醒//ZH-CN';

/**
 * 转义 ICS 文本。
 * 规则（RFC 5545）：反斜杠必须最先转义，其次分号、逗号、换行；
 * 换行统一折叠为 \\n。
 * @param {*} text 任意输入，内部转成字符串
 * @returns {string} 转义后的文本
 */
export function escapeICS(text) {
  if (text === null || text === undefined) return '';
  return String(text)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/**
 * 把 'YYYY-MM-DD' 日期串格式化为 ICS 日期/日期时间格式。
 * @param {string} dateStr 形如 'YYYY-MM-DD'，可带时间部分
 * @param {boolean} allDay 为 true 输出 YYYYMMDD（DATE）；
 *        为 false 输出 YYYYMMDDTHHMMSSZ（UTC 日期时间，未给时间按 00:00:00）
 * @returns {string} ICS 日期串；无法识别时回退为紧凑数字或空串
 */
export function formatICSDate(dateStr, allDay = true) {
  if (dateStr === null || dateStr === undefined) return '';
  const s = String(dateStr).trim();

  // 先抓日期部分：YYYY-MM-DD 或 YYYYMMDD
  const m = s.match(/^(\d{4})-?(\d{2})-?(\d{2})/);
  if (!m) return '';
  const [, y, mo, d] = m;
  const datePart = `${y}${mo}${d}`;

  if (allDay) return datePart;

  // 抓时间部分：THHMM(SS)?(Z 或 ±HH:MM)?，允许空格分隔
  const tm = s.match(/[T ](\d{2}):?(\d{2})(?::?(\d{2}))?(?:Z|[+-]\d{2}:?\d{2})?/);
  const hh = tm ? tm[1] : '00';
  const mm = tm ? tm[2] : '00';
  const ss = tm && tm[3] ? tm[3] : '00';
  return `${datePart}T${hh}${mm}${ss}Z`;
}

/**
 * 生成单个 VEVENT 字符串数组（每行不含 CRLF，由 buildICS 统一拼接）。
 * @param {object} opts 事件参数
 * @param {string} opts.date 日期 'YYYY-MM-DD'
 * @param {string} opts.title 事件标题
 * @param {string} [opts.description] 事件描述
 * @param {boolean} [opts.allDay] 是否全天事件，默认 true
 * @param {number} [opts.reminderDaysBefore] 提前几天提醒；<=0 不生成 VALARM，默认 1
 * @param {string} [opts.uid] 事件 UID；缺省按日期+标题生成稳定 UID
 * @returns {string[]} VEVENT 各行
 */
export function createEvent({
  date,
  title,
  description = '',
  allDay = true,
  reminderDaysBefore = 1,
  uid
} = {}) {
  const eventUid = uid && String(uid).trim()
    ? String(uid).trim()
    : `jiri-${formatICSDate(date, true)}-${Date.now().toString(36)}@zeri.app`;

  const dtstartValue = allDay ? ';VALUE=DATE' : '';
  const dtstart = formatICSDate(date, allDay);

  const lines = [
    'BEGIN:VEVENT',
    `UID:${escapeICS(eventUid)}`,
    `DTSTAMP:${formatICSDate(new Date().toISOString(), false)}`,
    `DTSTART${dtstartValue}:${dtstart}`,
    `SUMMARY:${escapeICS(title || '')}`
  ];

  if (description !== null && description !== undefined && String(description) !== '') {
    lines.push(`DESCRIPTION:${escapeICS(description)}`);
  }

  // VALARM：提前 N 天提醒（TRIGGER:-P{n}D）
  const days = Number(reminderDaysBefore);
  if (Number.isFinite(days) && days > 0) {
    lines.push(
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `TRIGGER:-P${days}D`,
      `DESCRIPTION:${escapeICS(title || '吉日提醒')}`,
      'END:VALARM'
    );
  }

  lines.push('END:VEVENT');
  return lines;
}

/**
 * 把若干事件组装为完整 ICS 文本（CRLF 行尾）。
 * @param {Array<string[]|string>} events createEvent 返回的 VEVENT 行数组，或直接是 ICS 行
 * @param {string} [calName] 日历名称，默认「择日吉日」
 * @returns {string} 完整 ICS 文本
 */
export function buildICS(events, calName = DEFAULT_CALNAME) {
  const head = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:${DEFAULT_PRODID}`,
    `X-WR-CALNAME:${escapeICS(calName)}`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH'
  ];
  const body = [];
  const list = Array.isArray(events) ? events : [];
  for (const ev of list) {
    if (Array.isArray(ev)) {
      for (const line of ev) body.push(line);
    } else if (typeof ev === 'string') {
      body.push(ev);
    }
  }
  const tail = ['END:VCALENDAR'];
  return head.concat(body, tail).join('\r\n') + '\r\n';
}

/**
 * 浏览器端下载 ICS 文件；Node（无 document）环境返回文本而不抛错。
 * @param {string} icsText ICS 文本
 * @param {string} [filename] 下载文件名，默认 '择日吉日.ics'
 * @returns {string} Node 环境返回原 ICS 文本；浏览器返回文件名/提示串
 */
export function downloadICS(icsText, filename = '择日吉日.ics') {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return typeof icsText === 'string' ? icsText : String(icsText || '');
  }
  try {
    const blob = new Blob([icsText], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    if (document.body && typeof document.body.appendChild === 'function') document.body.appendChild(a);
    if (typeof a.click === 'function') a.click();
    if (a.parentNode && typeof a.parentNode.removeChild === 'function') a.parentNode.removeChild(a);
    if (typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
    return filename;
  } catch (e) {
    return typeof icsText === 'string' ? icsText : String(icsText || '');
  }
}

/**
 * 请求浏览器通知权限。
 * @returns {Promise<boolean>} 授权成功 true；不支持/拒绝/Node 环境返回 false
 */
export async function requestNotificationPermission() {
  if (typeof Notification === 'undefined') return false;
  try {
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;
    if (typeof Notification.requestPermission !== 'function') return false;
    const result = await Notification.requestPermission();
    return result === 'granted';
  } catch (e) {
    return false;
  }
}

/**
 * 发送浏览器通知（仅在已授权时）；Node 或未授权返回 false。
 * @param {string} title 通知标题
 * @param {string} [body] 通知正文
 * @param {object} [options] 传给 Notification 的额外选项
 * @returns {boolean} 是否成功发出通知
 */
export function notify(title, body, options = {}) {
  if (typeof Notification === 'undefined') return false;
  try {
    if (Notification.permission !== 'granted') return false;
    const opts = Object.assign({ body: body || '' }, options || {});
    new Notification(title || '吉日提醒', opts);
    return true;
  } catch (e) {
    return false;
  }
}

/**
 * 边界说明：提醒为辅助工具，吉日结论属民俗文化层，不构成现实决策依据；
 * 通知权限由用户授予且可随时撤销。
 * @returns {string} 边界说明文本
 */
export function boundaryNote() {
  return '提醒为辅助工具，吉日结论属民俗文化层，不构成现实决策依据；通知权限由用户授予且可随时撤销。';
}

/** ICS 引擎聚合对象（与工程其它模块风格一致） */
export const ICS = {
  escapeICS,
  formatICSDate,
  createEvent,
  buildICS,
  downloadICS,
  requestNotificationPermission,
  notify,
  boundaryNote
};

export default ICS;
