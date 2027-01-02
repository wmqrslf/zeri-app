/**
 * index.js — 引擎统一入口（前端唯一 import 点）
 * 导出：ZR（历法+神煞+方位）、Shensha（静态兼容）、RuleEngine（规则评估）
 */

import { dayInfo as calcDayInfo, lunarFromDate, ganzhiYearIndex, ganzhiMonthIndex, dayGanzhiIndex, JIANGSHU, HUANGDAO, XIU, ZHI_ANIMALS } from './calendar.js';
import { calculateShensha, directionSha, SHENSHA, SHENSHA_MAP } from './shensha.js';
import { evaluatePack, evaluateAllPacks, matchCondition, dialecticalJudge, evaluatePackDialectical, DE_SHEN, DA_SHA } from './engine.js';
import { Hunyin as HunyinEngine } from './hunyin.js';
import { Shichen as ShichenEngine } from './shichen.js';
import { Yiji as YijiEngine } from './yiji.js';
import { Fangwei as FangweiEngine } from './fangwei.js';
import { Yuejiang as YuejiangEngine } from './yuejiang.js';
import { Qizheng as QizhengEngine } from './qizheng.js';
import { ScoreEnhance as ScoreEnhanceEngine } from './score-enhance.js';
import { Fenjin as FenjinEngine } from './fenjin.js';
import { Zaozang as ZaozangEngine } from './zaozang.js';
import { Bulong as BulongEngine } from './bulong.js';
import { Master as MasterEngine } from './master.js';
import { Taiyang as TaiyangEngine } from './taiyang.js';
import { Kege as KegeEngine } from './kege.js';
import { Zaoming as ZaomingEngine } from './zaoming.js';
import { Ephemeris as EphemerisEngine } from './ephemeris.js';
import { Report as ReportEngine } from './report.js';
import { Recommend as RecommendEngine } from './recommend.js';
import { Qimen as QimenEngine } from './qimen.js';
import { Xuankong as XuankongEngine } from './xuankong.js';
import { Wuhuang as WuhuangEngine } from './wuhuang.js';
import { Applicability as ApplicabilityEngine } from './applicability.js';
import { Duanyu as DuanyuEngine } from './duanyu.js';
import { Huangli as HuangliEngine } from './huangli.js';
import { PackIO as PackIOEngine } from './packio.js';
import { QizhengApp as QizhengAppEngine } from './qizheng-app.js';
import { HunyinSchools as HunyinSchoolsEngine } from './hunyin-schools.js';
import { solarTermsByMode, solarTermsPingqiUT, dateFromJDWithTZ } from './astro.js';
import { QimenMethods as QimenMethodsEngine } from './qimen-methods.js';
import { Compass as CompassEngine } from './compass.js';
import { Cases as CasesEngine } from './cases.js';
import { Longshui as LongshuiEngine } from './longshui.js';
import { Liuren as LiurenEngine } from './liuren.js';
import { Taiyi as TaiyiEngine } from './taiyi.js';
import { Auditor as AuditorEngine } from './auditor.js';
import { Dashboard as DashboardEngine } from './dashboard.js';
import { Plugins as PluginsEngine } from './plugins.js';
import { Exporter as ExporterEngine } from './exporter.js';
import { Backup as BackupEngine } from './backup.js';
import { ICS as ICSEngine } from './ics.js';
import { Explanation as ExplanationEngine } from './explanation.js';
import { Document as DocumentEngine } from './document.js';
import { MultiChart as MultiChartEngine } from './multichart.js';
import { Yingqi as YingqiEngine } from './yingqi.js';
import { Tiaohou as TiaohouEngine } from './tiaohou.js';
import { ShenshaDetail as ShenshaDetailEngine } from './shensha-detail.js';
import { KesiDiagnosis as KesiDiagnosisEngine } from './kesi-diagnosis.js';
import { RiskAudit as RiskAuditEngine } from './risk-audit.js';
import { ExecutionGuide as ExecutionGuideEngine } from './execution-guide.js';
import { PlainTerms as PlainTermsEngine } from './plain-terms.js';
import { Canonical as CanonicalEngine } from './canonical.js';
import { AnnualCustoms as AnnualCustomsEngine } from './annual-customs.js';
import { Sunrise as SunriseEngine } from './sunrise.js';
import { GeneralTaboo as GeneralTabooEngine } from './general-taboo.js';
import { Youshen as YoushenEngine } from './youshen.js';
import { HourTable as HourTableEngine } from './hour-table.js';
import { Suishen as SuishenEngine } from './suishen.js';
import { Chunniu as ChunniuEngine } from './chunniu.js';
import { ShichenJiuxing as ShichenJiuxingEngine } from './shichen-jiuxing.js';
import { RishenTable as RishenTableEngine } from './rishen-table.js';
import { Classics as ClassicsEngine } from './classics.js';
import { QiliAtlas as QiliAtlasEngine } from './qili-atlas.js';
import { Knowledge as KnowledgeEngine } from './knowledge.js';
import { KeArchive as KeArchiveEngine } from './ke-archive.js';
import { Dahui as DahuiEngine } from './dahui.js';
import { Yanjian as YanjianEngine } from './yanjian.js';
import { Guiren as GuirenEngine } from './guiren.js';
import { Xiuzao as XiuzaoEngine } from './xiuzao.js';
import { RiBiao as RiBiaoEngine } from './ri-biao.js';
import { Tianke as TiankeEngine } from './tianke.js';
import { Zhisha as ZhishaEngine } from './zhisha.js';
import { Wangxiang as WangxiangEngine } from './wangxiang.js';
import { Hongfan as HongfanEngine } from './hongfan.js';
import { Minggua as MingguaEngine } from './minggua.js';
import { YingqiPrecision as YingqiPrecisionEngine } from './yingqi-precision.js';
import { HunyinTiming as HunyinTimingEngine } from './hunyin-timing.js';
import { AnnualOverview as AnnualOverviewEngine } from './annual-overview.js';
import { ZaofuGods as ZaofuGodsEngine } from './zaofu-gods.js';
import { Xiaoliuren as XiaoliurenEngine } from './xiaoliuren.js';
import { LiurenJingduan as LiurenJingduanEngine } from './liuren-jingduan.js';
import { ScenarioForecast as ScenarioForecastEngine } from './scenario-forecast.js';
import { DateScreener as DateScreenerEngine } from './date-screener.js';
import { CalendarHeatmap as CalendarHeatmapEngine } from './calendar-heatmap.js';
import { MultiAffair as MultiAffairEngine } from './multi-affair.js';
import { MarryDateMatch as MarryDateMatchEngine } from './marry-date-match.js';
import { DoneRemedy as DoneRemedyEngine } from './done-remedy.js';
import { LunarConvert as LunarConvertEngine } from './lunar-convert.js';
import { WeddingSchedule as WeddingScheduleEngine } from './wedding-schedule.js';
import { DecisionAdvisor as DecisionAdvisorEngine } from './decision-advisor.js';
import { Ziwei as ZiweiEngine } from './ziwei.js';
import { Liuyao as LiuyaoEngine } from './liuyao.js';
import { Naming as NamingEngine } from './naming.js';
import { Dream as DreamEngine } from './dream.js';
import { Meihua as MeihuaEngine } from './meihua.js';
import { ThreeNeedles as ThreeNeedlesEngine } from './three-needles.js';
import { YouNian as YouNianEngine } from './you-nian.js';
import { NajiaSanhe as NajiaSanheEngine } from './najia-sanhe.js';
import { CompassSensorMath as CompassSensorMathEngine } from './compass-sensor-math.js';
import { Yancuo as YancuoEngine } from './yancuo.js';
import { LiuyaoEnhance as LiuyaoEnhanceEngine } from './liuyao-enhance.js';
import { LiuyaoFushen as LiuyaoFushenEngine } from './liuyao-fushen.js';
import { LiuyaoFushenDetail as LiuyaoFushenDetailEngine } from './liuyao-fushen-detail.js';
import { GuaShen as GuaShenEngine } from './gua-shen.js';
import { ZiweiPatterns as ZiweiPatternsEngine } from './ziwei-patterns.js';
import { LiuyaoJinTui as LiuyaoJinTuiEngine } from './liuyao-jin-tui.js';
import { DaYunLiunian as DaYunLiunianEngine } from './da-yun-liunian.js';
import { MeihuaYao as MeihuaYaoEngine } from './meihua-yao.js';
import { LiuyaoRelations as LiuyaoRelationsEngine } from './liuyao-yongshen-relations.js';
import { BulongSanhe as BulongSanheEngine } from './bulong-sanhe.js';
import { MeihuaYingqi as MeihuaYingqiEngine } from './meihua-yingqi.js';
import { QimenWubuyu as QimenWubuyuEngine } from './qimen-wubuyu.js';
import { ZiweiAstrology as ZiweiAstrologyEngine } from './ziwei-astrology.js';
import { LiuyaoYingqi as LiuyaoYingqiEngine } from './liuyao-yingqi.js';
import { LiurenQuyong as LiurenQuyongEngine } from './liuren-quyong.js';
import { QimenZhiRun as QimenZhiRunEngine } from './qimen-zhirun.js';
import { QimenJieqi as QimenJieqiEngine } from './qimen-jieqi.js';
import { TaiyiGeju as TaiyiGejuEngine } from './taiyi-geju.js';
import { TaiyiZhuke as TaiyiZhukeEngine } from './taiyi-zhuke.js';
import { TaiyiSuan as TaiyiSuanEngine } from './taiyi-suan.js';
import { TaiyiMishu as TaiyiMishuEngine } from './taiyi-mishu.js';
import { TaiyiSigeshu as TaiyiSigeshuEngine } from './taiyi-sigeshu.js';
import { PlainReading as PlainReadingEngine } from './plain-reading.js';
import { TermExplainer as TermExplainerEngine } from './term-explainer.js';
import { Jinkoujue as JinkoujueEngine } from './jinkoujue.js';
import { BifaMatch as BifaMatchEngine } from './bifa-match.js';
import { QimenShigan as QimenShiganEngine } from './qimen-shigan.js';
import { QimenDirection as QimenDirectionEngine } from './qimen-direction.js';
import { ZhouyiYaoci as ZhouyiYaociEngine } from './zhouyi-yaoci.js';
import { ShenshaXiong as ShenshaXiongEngine } from './shensha-xiong.js';
import { ShenshaMonth as ShenshaMonthEngine } from './shensha-month.js';
import { ShenshaLookup as ShenshaLookupEngine } from './shensha-lookup.js';
import { FenjinGuxu as FenjinGuxuEngine } from './fenjin-guxu.js';
import { TaiyiSuiji as TaiyiSuijiEngine } from './taiyi-suiji.js';
import { TaiyiJi as TaiyiJiEngine } from './taiyi-ji.js';
import { TaiyiMen as TaiyiMenEngine } from './taiyi-men.js';
import { TaiyiYangjiu as TaiyiYangjiuEngine } from './taiyi-yangjiu.js';
import { TaiyiZhuShi as TaiyiZhuShiEngine } from './taiyi-zhushi.js';
import { TaiyiYueji as TaiyiYuejiEngine } from './taiyi-yueji.js';
import { NianYun as NianYunEngine } from './nian-yun.js';
import { TaiyiShiji as TaiyiShijiEngine } from './taiyi-shiji.js';
import { TaiyiTianmu as TaiyiTianmuEngine } from './taiyi-tianmu.js';
import { TaiyiTuiBu as TaiyiTuiBuEngine } from './taiyi-zhusuan.js';
import { TiaohouClassic as TiaohouClassicEngine } from './tiaohou-classic.js';
import { TaiyiClassic as TaiyiClassicEngine } from './taiyi-classic.js';
import { TaiyiHe as TaiyiHeEngine } from './taiyi-he.js';

/** 将结构化 dayInfo 适配为前端期望的扁平字符串接口，同时保留结构化字段 */
function adapt(d) {
  if (!d) return d;
  return {
    ...d,
    jieqi: d.jieqi ? (typeof d.jieqi === 'string' ? d.jieqi : d.jieqi.name) : '',
    jianshu: d.jianshu.name,
    huangdao: d.huangdao.name, // '黄道' / '黑道'
    xiu: d.xiu.name.replace('宿', ''),
    zodiac: ZHI_ANIMALS[d.ganzhi.year.zi],
    shen: d.huangdao.shen,
    huangdaoShen: d.huangdao.shen
  };
}

/** 从公历日期取完整择日信息 */
export function fromSolar(y, m, d, options = {}) {
  return adapt(calcDayInfo(y, m, d, options));
}

/** 计算神煞（兼容扁平或结构化 dayInfo） */
export function shensha(day, options = {}) {
  const d = day && day.ganzhi ? day : fromSolar(
    day?.solar?.y, day?.solar?.m, day?.solar?.d, options
  );
  return calculateShensha(d, options);
}

/** 方位煞：mode ∈ 'year'|'month'|'day'（前端可选接口） */
export function fangwei(day, mode = 'year') {
  const d = day && day.ganzhi ? day : fromSolar(day?.solar?.y, day?.solar?.m, day?.solar?.d);
  const ss = calculateShensha(d);
  const entries = ss.filter((s) => s.scope === '方');
  const result = {};
  for (const e of entries) {
    const key = e.name + '方';
    result[key] = e.value;
  }
  // 年月日切换时给不同的强调项（数据本身按年/月支计算，这里做视图筛选）
  if (mode === 'month') result['_focus'] = entries.filter((e) => e.id.includes('yue') || e.id === 'sansha').map((e) => e.name);
  if (mode === 'day') result['_focus'] = entries.filter((e) => e.id === 'taisui' || e.id === 'suipo').map((e) => e.name);
  return result;
}

/** 生肖 / 农历等辅助 */
export const ZR = { fromSolar, shensha, fangwei, direction: fangwei, lunar: lunarFromDate, ganzhiYearIndex, ganzhiMonthIndex, dayGanzhiIndex, JIANGSHU, HUANGDAO, XIU, SHENSHA, SHENSHA_MAP };

/** 神煞静态兼容（前端兜底用） */
export const Shensha = { ofDay: shensha, forDay: shensha, shensha, list: SHENSHA, map: SHENSHA_MAP };

/** 规则引擎（含辩证裁决层） */
export const RuleEngine = { evaluatePack, evaluateAllPacks, matchCondition, dialecticalJudge, evaluatePackDialectical, DE_SHEN, DA_SHA };

/** 八字合婚引擎 */
export const Hunyin = HunyinEngine;

/** 十二时辰吉凶引擎 */
export const Shichen = ShichenEngine;

/** 典籍逐项宜忌模块 */
export const Yiji = YijiEngine;

/** 方位择日深化模块 */
export const Fangwei = FangweiEngine;

/** 十二月将模块 */
export const Yuejiang = YuejiangEngine;

/** 七政四余模块（文化层） */
export const Qizheng = QizhengEngine;

/** 日课评分增强层（七曜/月将纳入评分） */
export const ScoreEnhance = ScoreEnhanceEngine;

/** 分金坐度模块 */
export const Fenjin = FenjinEngine;

/** 造葬三位一体评估 */
export const Zaozang = ZaozangEngine;

/** 补龙扶山相主心法 */
export const Bulong = BulongEngine;

/** 大师级定课决策流程 */
export const Master = MasterEngine;

/** 太阳到山到向制煞模块 */
export const Taiyang = TaiyangEngine;

/** 课格识别模块 */
export const Kege = KegeEngine;

/** 造命择日模块 */
export const Zaoming = ZaomingEngine;

/** 七政四余天文推步模块 */
export const Ephemeris = EphemerisEngine;

/** 专业择日报告生成器 */
export const Report = ReportEngine;

/** 智能日课推荐引擎 */
export const Recommend = RecommendEngine;

/** 奇门遁甲择时择方模块 */
export const Qimen = QimenEngine;

/** 玄空飞星精确排盘模块 */
export const Xuankong = XuankongEngine;

/** 五黄年飞星精确盘 */
export const Wuhuang = WuhuangEngine;

/** 维度适用性规则 */
export const Applicability = ApplicabilityEngine;

/** 分事项判词断语 */
export const Duanyu = DuanyuEngine;

/** 每日黄历 */
export const Huangli = HuangliEngine;

/** 规则包导入导出校验 */
export const PackIO = PackIOEngine;

/** 七政四余到山到向应用 */
export const QizhengApp = QizhengAppEngine;

/** 合婚多派并列 */
export const HunyinSchools = HunyinSchoolsEngine;

/** 历法口径：平气/定气与自定义时区 */
export const CalendarModes = { solarTermsByMode, solarTermsPingqiUT, dateFromJDWithTZ };

/** 奇门三法起局并列 */
export const QimenMethods = QimenMethodsEngine;

/** 罗盘模拟器 */
export const Compass = CompassEngine;

/** 择日案例库 */
export const Cases = CasesEngine;

/** 来龙水法理气 */
export const Longshui = LongshuiEngine;

/** 六壬择时 */
export const Liuren = LiurenEngine;

/** 太乙择时 */
export const Taiyi = TaiyiEngine;

/** 专业校验器 */
export const Auditor = AuditorEngine;

/** 决策仪表盘 */
export const Dashboard = DashboardEngine;

/** 插件化规则系统 */
export const Plugins = PluginsEngine;

/** 报告多格式导出 */
export const Exporter = ExporterEngine;

/** 数据备份恢复 */
export const Backup = BackupEngine;

/** 日历提醒 ICS */
export const ICS = ICSEngine;

/** 日课白话详解 */
export const Explanation = ExplanationEngine;

/** 专业择日文书 */
export const Document = DocumentEngine;

/** 多命主合择 */
export const MultiChart = MultiChartEngine;

/** 应期推断 */
export const Yingqi = YingqiEngine;

/** 调候通关深化 */
export const Tiaohou = TiaohouEngine;

/** 神煞四维精细化 */
export const ShenshaDetail = ShenshaDetailEngine;

/** 课式结构诊断 */
export const KesiDiagnosis = KesiDiagnosisEngine;

/** 定课风险自查 */
export const RiskAudit = RiskAuditEngine;

/** 日课执行指南 */
export const ExecutionGuide = ExecutionGuideEngine;

/** 方位时辰白话转译 */
export const PlainTerms = PlainTermsEngine;

/** 典籍立场（协纪辨方书校订） */
export const Canonical = CanonicalEngine;

/** 岁时纪事（协纪·公规） */
export const AnnualCustoms = AnnualCustomsEngine;

/** 日出日落方位与朦影 */
export const Sunrise = SunriseEngine;

/** 通用禁忌与四库刊误校订 */
export const GeneralTaboo = GeneralTabooEngine;

/** 日游神/鹤神出游方位 */
export const Youshen = YoushenEngine;

/** 六十甲子时辰宜忌精表 */
export const HourTable = HourTableEngine;

/** 岁神体系与干支雅称 */
export const Suishen = SuishenEngine;

/** 春牛经民俗展示 */
export const Chunniu = ChunniuEngine;

/** 协纪卷九·时神测算 */
export const ShichenJiuxing = ShichenJiuxingEngine;

/** 协纪卷九·日神干支精表 */
export const RishenTable = RishenTableEngine;

/** 典籍原文检索 */
export const Classics = ClassicsEngine;

/** 神煞起例图谱 */
export const QiliAtlas = QiliAtlasEngine;

/** APP 内知识中心 */
export const Knowledge = KnowledgeEngine;

/** 日课档案 */
export const KeArchive = KeArchiveEngine;

/** 阴阳大会/小会（协纪卷四） */
export const Dahui = DahuiEngine;

/** 二十种厌建硬凶日（协纪卷四） */
export const Yanjian = YanjianEngine;

/** 精确贵人吉时体系（协纪卷七） */
export const Guiren = GuirenEngine;

/** 修造择方体系（协纪卷八） */
export const Xiuzao = XiuzaoEngine;

/** 时辰定局精表（协纪卷三十二） */
export const RiBiao = RiBiaoEngine;

/** 天克地冲忌日表（协纪卷三十三） */
export const Tianke = TiankeEngine;

/** 制煞方法专家系统（协纪卷三十四） */
export const Zhisha = ZhishaEngine;

/** 用日旺相休囚法（协纪卷三十四） */
export const Wangxiang = WangxiangEngine;

/** 洪范五行山家（协纪卷二） */
export const Hongfan = HongfanEngine;

/** 男女九宫命卦与八宅游年（协纪本原二/附录） */
export const Minggua = MingguaEngine;

/** 精准应期（时辰级窗口） */
export const YingqiPrecision = YingqiPrecisionEngine;

/** 合婚→嫁娶应期建议链 */
export const HunyinTiming = HunyinTimingEngine;

/** 年度方位总览（协纪年表算法汇总） */
export const AnnualOverview = AnnualOverviewEngine;

/** 年度修造吉神（协纪年表四组吉神方） */
export const ZaofuGods = ZaofuGodsEngine;

/** 小六壬（民间占法·独立隔离，不属择日体系） */
export const Xiaoliuren = XiaoliurenEngine;

/** 大六壬课式精断（《六壬大全》课经集） */
export const LiurenJingduan = LiurenJingduanEngine;

/** 事态推演（白话+应期+走向，文化层） */
export const ScenarioForecast = ScenarioForecastEngine;

/** 候选吉日区间筛选（择日决策） */
export const DateScreener = DateScreenerEngine;

/** 月历热力图（择日可视化） */
export const CalendarHeatmap = CalendarHeatmapEngine;

/** 多事项同日合择（择日决策） */
export const MultiAffair = MultiAffairEngine;

/** 合婚择日匹配（双方命主+喜用+嫁娶） */
export const MarryDateMatch = MarryDateMatchEngine;

/** 已成之事化解补救（文化层象征性+务实建议） */
export const DoneRemedy = DoneRemedyEngine;

/** 农历→公历换算 */
export const LunarConvert = LunarConvertEngine;

/** 合婚→婚嫁日程（定亲/嫁娶/安床具体日期） */
export const WeddingSchedule = WeddingScheduleEngine;

/** 决策测算（投资时机/项目评估/事态发展） */
export const DecisionAdvisor = DecisionAdvisorEngine;

/** 紫微斗数（简化排盘，典籍有据） */
export const Ziwei = ZiweiEngine;

/** 六爻纳甲（典籍有据） */
export const Liuyao = LiuyaoEngine;

/** 起名/改名（五格剖象+五行补益，民俗方法） */
export const Naming = NamingEngine;

/** 梦境解读（民俗象征+心理层） */
export const Dream = DreamEngine;

/** 梅花易数（体用生克，典籍有据） */
export const Meihua = MeihuaEngine;

/** 罗盘三针（正针/中针/缝针，协纪卷二） */
export const ThreeNeedles = ThreeNeedlesEngine;

/** 大小游年变卦推演（协纪卷二：大游年爻变定八星，小游年九曜翻卦） */
export const YouNian = YouNianEngine;

/** 八卦纳甲三合（存而不取·典籍辨析，协纪卷二/卷三十一） */
export const NajiaSanhe = NajiaSanheEngine;

/** 罗盘传感器读数换算与平滑（磁北/真北厘清、圆周平滑，纯函数） */
export const CompassSensorMath = CompassSensorMathEngine;

/** 厌建阳错/阴错/阴阳俱错推演（协纪卷四，起例可复现原文逐月列表） */
export const Yancuo = YancuoEngine;

/** 六爻主流标配测算：旬空/月破/暗动（纯函数，接入 Liuyao.cast） */
export const LiuyaoEnhance = LiuyaoEnhanceEngine;

/** 六爻伏神/飞神（用神不上卦时取伏，京房八宫通例） */
export const LiuyaoFushen = LiuyaoFushenEngine;

/** 伏神关系典籍定名（卜筮正宗第二篇：飞来生伏/泄气/出暴/入墓绝） */
export const LiuyaoFushenDetail = LiuyaoFushenDetailEngine;

/** 六爻卦身（卜筮正宗第二篇逐卦定例，48卦照录+16卦不臆补） */
export const GuaShen = GuaShenEngine;

/** 紫微主星格局判定（斗数骨髓赋原文，10格） */
export const ZiweiPatterns = ZiweiPatternsEngine;

/** 六爻动爻进退神（京房通例：寅卯申酉巳午亥子丑辰未戌） */
export const LiuyaoJinTui = LiuyaoJinTuiEngine;

/** 大运流年与命主喜用的损益参考（复用 hunyin.paipan / zaoming 喜用） */
export const DaYunLiunian = DaYunLiunianEngine;

/** 梅花六爻逐爻动变取象（卜筮正宗卷二否卦示例归纳） */
export const MeihuaYao = MeihuaYaoEngine;

/** 六爻元神/忌神/仇神与四时旺相（《卜筮正宗》） */
export const LiuyaoRelations = LiuyaoRelationsEngine;

/** 补龙三合局判定（《协纪辨方书》卷33论补龙） */
export const BulongSanhe = BulongSanheEngine;

/** 梅花卦气应期与行坐动静应期 */
export const MeihuaYingqi = MeihuaYingqiEngine;

/** 奇门五不遇时与三奇入墓（协纪点校本） */
export const QimenWubuyu = QimenWubuyuEngine;

/** 紫微辅佐煞化安星（《紫微斗数全书》卷二安星诀） */
export const ZiweiAstrology = ZiweiAstrologyEngine;

/** 六爻应期（《增删卜易·各門類應期總注章》） */
export const LiuyaoYingqi = LiuyaoYingqiEngine;

/** 大六壬四课取用（《大六壬指南·心印赋》） */
export const LiurenQuyong = LiurenQuyongEngine;

/** 奇门超接置闰（《奇门遁甲统宗》卷一） */
export const QimenZhiRun = QimenZhiRunEngine;
/** 奇门节气交接精确时刻（天文推算） */
export const QimenJieqi = QimenJieqiEngine;
/** 太乙格局判定（金镜式经卷三） */
export const TaiyiGeju = TaiyiGejuEngine;
/** 太乙主客判定（金镜式经卷四） */
export const TaiyiZhuke = TaiyiZhukeEngine;
/** 太乙算数判定（金镜式经卷六） */
export const TaiyiSuan = TaiyiSuanEngine;
/** 太乙秘书逐局完整格局（用户提供整理本） */
export const TaiyiMishu = TaiyiMishuEngine;
/** 太乙四格判定（淘金歌十六位环） */
export const TaiyiSigeshu = TaiyiSigeshuEngine;
/** 白话解读层（把术数结果翻译成普通人看得懂、用得上的话） */
export const PlainReading = PlainReadingEngine;
/** 跨术数术语一键解释 */
export const TermExplainer = TermExplainerEngine;
/** 大六壬金口诀 */
export const Jinkoujue = JinkoujueEngine;
/** 六壬毕法赋课盘命中判定 */
export const BifaMatch = BifaMatchEngine;
/** 奇门十干克应格局 */
export const QimenShigan = QimenShiganEngine;
/** 奇门方位综合研判 */
export const QimenDirection = QimenDirectionEngine;
/** 周易爻辞（梅花动爻用） */
export const ZhouyiYaoci = ZhouyiYaociEngine;
/** 择日凶神方位（协纪义例一） */
export const ShenshaXiong = ShenshaXiongEngine;
/** 协纪月神日神（天恩/天愿/母仓/四相/四废/四忌/四穷/归忌） */
export const ShenshaMonth = ShenshaMonthEngine;
/** 全APP神煞统一速查 */
export const ShenshaLookup = ShenshaLookupEngine;
/** 罗盘分金孤虚/龟甲空亡 */
export const FenjinGuxu = FenjinGuxuEngine;
/** 太乙岁计积算（卷一/卷二） */
export const TaiyiSuiji = TaiyiSuijiEngine;
/** 太乙诸基（卷五：君臣民基/五福/大游/小游/四神/天乙/直符） */
export const TaiyiJi = TaiyiJiEngine;
/** 太乙八门直使（卷一/卷十：岁计直门/时计直门/张良旧法） */
export const TaiyiMen = TaiyiMenEngine;
/** 太岁阳九之灾与太乙百六之厄（卷七） */
export const TaiyiYangjiu = TaiyiYangjiuEngine;
/** 太乙九宫/十六神/八门/五将所主释义（卷二） */
export const TaiyiZhuShi = TaiyiZhuShiEngine;
/** 太乙岁计/月计（统宗宝鉴系：天皇上元甲子，集成688卷实算例） */
export const TaiyiYueji = TaiyiYuejiEngine;
/** 全年运程（流年总论+十二节气月逐月，子平通例） */
export const NianYun = NianYunEngine;
/** 太乙时计阴遁七十二局立成（集成689-692卷） */
export const TaiyiShiji = TaiyiShijiEngine;
/** 太乙天目文昌十八周法（淘金歌＋144局立成反证） */
export const TaiyiTianmu = TaiyiTianmuEngine;
/** 太乙主客算推步（卷二·推太乙运式法） */
export const TaiyiTuiBu = TaiyiTuiBuEngine;

/** 十干逐月调候用神（《穷通宝鉴》） */
export const TiaohouClassic = TiaohouClassicEngine;

/** 太乙神数起局（《太乙金镜式经》卷二/三） */
export const TaiyiClassic = TaiyiClassicEngine;

/** 太乙阴阳和否与主客胜负倾向（《太乙金镜式经》卷二） */
export const TaiyiHe = TaiyiHeEngine;

export default { ZR, Shensha, RuleEngine, Hunyin, Shichen, Yiji, Fangwei, Yuejiang, Qizheng, ScoreEnhance, Fenjin, Zaozang, Bulong, Master, Taiyang, Kege, Zaoming, Ephemeris, Report, Recommend, Qimen, QimenJieqi, Xuankong, Wuhuang, Applicability, Duanyu, Huangli, PackIO, QizhengApp, HunyinSchools, CalendarModes, QimenMethods, Compass, Cases, Longshui, Liuren, Taiyi, TaiyiClassic, TaiyiHe, TaiyiGeju, TaiyiZhuke, TaiyiSuan, TaiyiMishu, TaiyiSigeshu, PlainReading, TermExplainer, Jinkoujue, BifaMatch, QimenShigan, QimenDirection, ZhouyiYaoci, ShenshaXiong, ShenshaMonth, ShenshaLookup, FenjinGuxu, TaiyiSuiji, TaiyiJi, TaiyiMen, TaiyiYangjiu, TaiyiZhuShi, TaiyiYueji, NianYun, TaiyiShiji, TaiyiTianmu, TaiyiTuiBu, Auditor, Dashboard, Plugins, Exporter, Backup, ICS, Explanation, Document, MultiChart, Yingqi, Tiaohou, TiaohouClassic, ShenshaDetail, KesiDiagnosis, RiskAudit, ExecutionGuide, PlainTerms, Canonical, AnnualCustoms, Sunrise, GeneralTaboo, Youshen, HourTable, Suishen, Chunniu, ShichenJiuxing, RishenTable, Classics, QiliAtlas, Knowledge, KeArchive, Dahui, Yanjian, Guiren, Xiuzao, RiBiao, Tianke, Zhisha, Wangxiang, Hongfan, Minggua, YingqiPrecision, HunyinTiming, AnnualOverview, ZaofuGods, Xiaoliuren, LiurenJingduan, ScenarioForecast, DateScreener, CalendarHeatmap, MultiAffair, MarryDateMatch, DoneRemedy, LunarConvert, WeddingSchedule, DecisionAdvisor, Ziwei, Liuyao, Naming, Dream, Meihua, ThreeNeedles, YouNian, NajiaSanhe, CompassSensorMath, Yancuo, LiuyaoEnhance, LiuyaoFushen, LiuyaoFushenDetail, GuaShen, ZiweiPatterns, LiuyaoJinTui, DaYunLiunian, MeihuaYao, LiuyaoRelations, BulongSanhe, MeihuaYingqi, QimenWubuyu, ZiweiAstrology, LiuyaoYingqi, LiurenQuyong, QimenZhiRun };
