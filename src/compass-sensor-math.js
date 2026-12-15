/**
 * compass-sensor-math.js — 罗盘传感器读数换算与平滑（纯函数，无 DOM）
 *
 * 【术语厘清 · 诚实口径】
 *  · iOS 的 webkitCompassHeading：设备指南针给出的磁北方位角（顺时针，0=磁北），
 *    并非地理真北；Android 的 DeviceOrientationEvent 在 absolute===true 时 alpha
 *    也是相对磁北（多数实现），同样不是真北。
 *  · 真北 = 磁北 + 磁偏角（东偏为正、西偏为负）。磁偏角随地理位置与年份变化，
 *    本模块不内置任何地区的磁偏角表（那需要权威地磁模型与坐标输入），只提供
 *    用户手动补偿入口，默认 0 并明确提示「未做磁偏角校正」。
 *  · absolute!==true 且无 webkitCompassHeading 时，alpha 是相对设备初始朝向的
 *    角度，不是任何绝对北；此时盘面仅相对设备初始方向，必须如实告知。
 *
 * 【角度环绕】角度是圆周量，359° 与 1° 的平均必须是 0°，不能线性平均成 180°。
 *   用 circular mean：对单位向量 (cosθ, sinθ) 求平均再 atan2 取回角度。
 * 【死区】抑制静止时的抖动：新读数与当前平滑值角距小于阈值时保持原值。
 *
 * 本模块只做数学换算，不判吉凶，不构成现实决策依据。
 */

/** 归一化到 [0,360) */
export function normDegree(d) {
  const n = Number(d);
  return Number.isFinite(n) ? ((n % 360) + 360) % 360 : 0;
}

/** 两角最短角距（0..180），带符号时范围 (-180,180] */
export function angleDelta(a, b) {
  const d = ((normDegree(a) - normDegree(b) + 540) % 360) - 180;
  return d;
}

/**
 * W3C DeviceOrientationEvent.alpha → 罗盘顺时针方位角。
 * 【依据】MDN：alpha 以设备顶部指北为 0°，逆时针增加（90°=西、180°=南、270°=东）；
 * 而罗盘方位角顺时针（0°=北、90°=东、180°=南、270°=西）。
 * 故 bearing = (360 - alpha) mod 360。
 * 注：iOS 的 webkitCompassHeading 已是顺时针方位角，不经过本函数。
 */
export function alphaToBearing(alpha) {
  const a = Number(alpha);
  return Number.isFinite(a) ? normDegree(360 - a) : null;
}

/**
 * 磁北读数 + 磁偏角 → 真北近似值。
 * @param magnetic 磁北方位角（0=磁北，顺时针）
 * @param declination 磁偏角，东偏为正、西偏为负（度）
 */
export function magneticToTrue(magnetic, declination = 0) {
  return normDegree(normDegree(magnetic) + (Number.isFinite(Number(declination)) ? Number(declination) : 0));
}

/**
 * 圆周平均（circular mean）：对一组角度求环绕安全的平均值。
 * 处理向量和接近 0 的退化情形（如 0° 与 180° 正好对消）——此时返回 null 表示不可平均。
 */
export function circularMean(degrees) {
  const arr = (Array.isArray(degrees) ? degrees : []).map(normDegree).filter(Number.isFinite);
  if (!arr.length) return null;
  let x = 0, y = 0;
  for (const d of arr) {
    const r = d * Math.PI / 180;
    x += Math.cos(r);
    y += Math.sin(r);
  }
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  // 向量和长度接近 0：角度两两对消，无明确平均方向
  if (Math.hypot(x, y) < 1e-9) return null;
  return normDegree(Math.atan2(y, x) * 180 / Math.PI);
}

/**
 * 增量圆周平滑：把新样本按权重并入当前平滑值（EMA 的圆周版）。
 * @param current 当前平滑角度
 * @param sample 新样本角度
 * @param alpha 新样本权重 0..1（越大跟随越快）
 */
export function smoothAngle(current, sample, alpha = 0.5) {
  const c = normDegree(current), s = normDegree(sample);
  const a = Math.min(1, Math.max(0, Number.isFinite(Number(alpha)) ? Number(alpha) : 0.5));
  // 以 current 为基准，走最短角距的 a 比例
  return normDegree(c + angleDelta(s, c) * a);
}

/**
 * 死区：新读数与基准角距小于阈值时保持基准，否则跟随新值。
 * @param threshold 阈值（度），默认 0.6°（约半个 1.5° 山格）
 */
export function deadzone(base, sample, threshold = 0.6) {
  const t = Math.abs(Number.isFinite(Number(threshold)) ? Number(threshold) : 0.6);
  return Math.abs(angleDelta(sample, base)) < t ? normDegree(base) : normDegree(sample);
}

/**
 * 事件快照：raf 排队期间，用最新事件覆盖旧快照，避免读数滞后一帧。
 * 返回应传给下一次读数的事件——有新事件取新事件，否则保留旧快照。
 * （app.js 的 handler 每次事件都调用：s.latestEv = snapshotEvent(s.latestEv, ev)，
 *   raf 回调里读 s.latestEv 而非闭包捕获的 ev。）
 */
export function snapshotEvent(prev, ev) {
  return ev != null ? ev : (prev != null ? prev : null);
}

/** 传感器模式 → 诚实描述（供 UI 状态栏复用，避免各处文案漂移） */
export function modeLabel(mode, declinationApplied) {
  if (mode === 'relative') return '相对方向（非真北）：盘面仅相对设备初始朝向，请以手动方式校准。';
  const decl = Number(declinationApplied);
  const declText = Number.isFinite(decl) && decl !== 0
    ? `已手动补偿磁偏角 ${decl > 0 ? '+' : ''}${decl}°（东偏为正），为真北近似值。`
    : '未做磁偏角校正（补偿 0°），读数为磁北近似值，非地理真北。';
  return mode === 'magnetic'
    ? `磁北方向已连接，盘面随手机转动（读数实时更新，文字结果点「模拟」刷新）。${declText}`
    : `方向传感器已连接，盘面随手机转动（读数实时更新，文字结果点「模拟」刷新）。${declText}`;
}

export function boundaryNote() {
  return '设备方向传感器读数属磁力计/陀螺仪估计，受环境磁场与设备差异影响；' +
    'webkitCompassHeading 与 absolute+alpha 均为磁北参考而非地理真北，磁偏角默认不补偿（0°）；' +
    'relative alpha 仅为设备相对方向。本换算为方位展示用途，不判吉凶、不构成现实决策依据。';
}

export const CompassSensorMath = {
  normDegree, angleDelta, alphaToBearing, magneticToTrue, circularMean, smoothAngle, deadzone, snapshotEvent, modeLabel, boundaryNote
};
export default CompassSensorMath;
