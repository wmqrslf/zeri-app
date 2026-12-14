/**
 * api.js — 开放 API 门面（统一 stable API）
 * 对外提供稳定的函数入口，内部转发到各引擎；隐藏内部模块细节，便于第三方集成。
 * 所有接口返回结构化结果，附 source/boundary，不宣称权威。
 */

import * as E from './index.js';

/** API 版本与能力清单 */
export const API_INFO = {
  version: '1.0.0',
  name: '择日专业引擎开放 API',
  capabilities: [
    'calendar.dayInfo', 'calendar.solarTerms', 'calendar.lunar',
    'shensha.ofDay', 'yiji.allEvidence', 'engine.evaluatePack', 'engine.dialecticalJudge',
    'shichen.dayShichen', 'master.evaluate', 'recommend.rank', 'recommend.compare',
    'hunyin.paipan', 'hunyin.match', 'hunyin.schools', 'zaoming.evaluate',
    'fangwei.evaluate', 'fenjin.evaluate', 'xuankong.paiPan', 'qimen.paiPan',
    'qimen.patterns', 'qimen.methods', 'liuren.paipan', 'taiyi.paipan',
    'longshui.evaluate', 'huangli.build', 'cases.search', 'report.build',
    'audit.all', 'plugins.registry'
  ],
  note: '文化民俗层工具集，不构成现实决策依据。'
};

/** 历法 */
export function getDayInfo(y, m, d, options = {}) {
  return E.ZR.fromSolar(y, m, d, options);
}
export function getSolarTerms(year, mode = 'dingqi') {
  return E.CalendarModes.solarTermsByMode(year, mode);
}

/** 神煞与宜忌 */
export function getShensha(dayInfo) {
  return E.ZR.shensha(dayInfo);
}
export function getYijiEvidence(dayInfo, affair, tables) {
  return E.Yiji.allEvidence(tables, dayInfo, affair);
}

/** 规则与辩证 */
export function evaluatePack(pack, dayInfo, shenshaList, options = {}) {
  return E.RuleEngine.evaluatePack(pack, dayInfo, shenshaList, options);
}
export function dialecticalJudge(shenshaList, options = {}) {
  return E.RuleEngine.dialecticalJudge(shenshaList, options);
}

/** 时辰与定课 */
export function getShichen(dayInfo) {
  return E.Shichen.dayShichen(dayInfo);
}
export function evaluateMaster(deps, ctx) {
  return E.Master.masterEvaluate(deps, ctx);
}

/** 推荐与对比 */
export function rankDates(deps, ctx) {
  return E.Recommend.recommendDates(deps, ctx);
}
export function compareDates(deps, ctx) {
  return E.Recommend.compareDates(deps, ctx);
}

/** 合婚 */
export function paipan(profile) {
  return E.Hunyin.paipan(profile);
}
export function matchCharts(male, female) {
  return E.Hunyin.match(male, female);
}
export function matchSchools(male, female) {
  return E.HunyinSchools.matchSchools(male, female);
}
export function evaluateZaoming(chart, dayPillars, options = {}) {
  return E.Zaoming.evaluateZaoming(chart, dayPillars, options);
}

/** 方位/分金/玄空 */
export function evaluateFangwei(tables, zuoshan, dayInfo, shenshaList = []) {
  return E.Fangwei.evaluateZuoshan(tables, zuoshan, dayInfo, shenshaList);
}
export function evaluateFenjin(tables, zuoshan, dayInfo, options = {}) {
  return E.Fenjin.evaluateFenjin(tables, zuoshan, dayInfo, options);
}
export function paiPanXuankong(options) {
  return E.Xuankong.paiPan(options);
}

/** 三式 */
export function paiPanQimen(options) {
  return E.Qimen.paiPan(options);
}
export function recognizeQimenPatterns(pan, tables) {
  return E.Qimen.recognizePatterns(pan, tables);
}
export function compareQimenMethods(ctx, tables) {
  return E.QimenMethods.compareMethods(ctx, tables);
}
export function paiPanLiuren(options) {
  return E.Liuren.paipan(options);
}
export function paiPanTaiyi(options) {
  return E.Taiyi.paipan(options);
}

/** 龙水/黄历/案例 */
export function evaluateLongshui(longShan, shuiKou, zuoshan, options = {}) {
  return E.Longshui.evaluateLongshui(longShan, shuiKou, zuoshan, options);
}
export function buildHuangli(dayInfo, options = {}) {
  return E.Huangli.buildHuangli(dayInfo, options);
}
export function searchCases(query = {}) {
  return E.Cases.searchCases(query);
}

/** 报告/审计 */
export function buildReport(ctx) {
  return E.Report.buildReport(ctx);
}
export function auditAll(packs, affairs) {
  return E.Auditor.auditAll(packs, affairs);
}

/** 统一说明 */
export function boundaryNote() {
  return '本 API 全部能力为民俗文化层工具集，结论不宣称科学权威，不构成医疗、投资、婚姻、工程安全等现实决策依据。';
}

export const API = {
  API_INFO,
  getDayInfo, getSolarTerms, getShensha, getYijiEvidence,
  evaluatePack, dialecticalJudge, getShichen, evaluateMaster,
  rankDates, compareDates, paipan, matchCharts, matchSchools, evaluateZaoming,
  evaluateFangwei, evaluateFenjin, paiPanXuankong,
  paiPanQimen, recognizeQimenPatterns, compareQimenMethods, paiPanLiuren, paiPanTaiyi,
  evaluateLongshui, buildHuangli, searchCases, buildReport, auditAll, boundaryNote
};
export default API;
