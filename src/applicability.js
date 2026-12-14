/**
 * applicability.js — 维度适用性规则（可见说明）
 * 明确每个评估维度适用/不适用哪些事项，避免「造葬心法套用到签合同」这类误用。
 * 顶面给用户看「本事项启用了哪些维度、哪些不适用及原因」；引擎据此决定维度是否参与裁决。
 */

// 事项类别（与 affairs.json category 一致）
export const CATEGORIES = ['婚嫁', '营造', '丧葬', '祭祀祈福', '学业仕途', '商贸财务', '出行迁移', '医疗', '其他', '职场事业', '财务投资', '居住生活', '交通出行', '婚恋生育', '健康科技法律'];

// 造葬/风水类事项类别（需要坐山、分金、龙山的维度适用）
export const ZAOZANG_CATEGORIES = ['营造', '丧葬'];

/**
 * 维度适用性规则表
 * scope:
 *   - 'all'        通用（所有事项适用）
 *   - 'zaozang'    仅营造/丧葬类适用
 *   - 'withZuoshan' 需指定坐山才适用（造葬类且填坐山）
 *   - 'personal'   需主命/八字数据才适用
 */
export const DIMENSIONS = [
  {
    id: 'packs', name: '规则包宜忌', scope: 'all',
    applicable: '各事项查对应典籍宜忌规则，为择日主判据。',
    notApplicable: '',
    source: '各流派规则包（《协纪辩方书》/通行黄历/陈子性藏书）'
  },
  {
    id: 'dialectical', name: '辩证裁决（德神解凶·大煞否决）', scope: 'all',
    applicable: '所有事项通用：大煞一票否决、德神化解小煞。',
    notApplicable: '',
    source: '《协纪辩方书》义例'
  },
  {
    id: 'yiji', name: '典籍逐项宜忌（建除/宿曜/黄黑道）', scope: 'all',
    applicable: '所有事项通用：按当日建除、二十八宿、黄黑道的逐项宜忌补充义例。',
    notApplicable: '',
    source: '建除/宿曜/黄黑道宜忌表'
  },
  {
    id: 'shichen', name: '十二时辰吉凶', scope: 'all',
    applicable: '所有事项可用：日为纲、时为目，择定时辰作辅助参考。',
    notApplicable: '',
    source: '时辰神煞通例'
  },
  {
    id: 'bulong', name: '补龙扶山相主', scope: 'withZuoshan',
    applicable: '仅营造/丧葬类且已指定坐山时适用：以日课补益来龙、扶助坐山、不冲主命。',
    notApplicable: '签合同、嫁娶、出行等日常事项不涉及来龙坐山，此维度不适用，不参与裁决。',
    source: '传统造葬心法（原文待考，流派有异）'
  },
  {
    id: 'fangwei', name: '方位煞（太岁/三煞/五黄）', scope: 'all',
    applicable: '所有事项可参考当日方位吉凶；营造动土尤重。',
    notApplicable: '',
    source: '《协纪辩方书·方位》'
  },
  {
    id: 'taiyang', name: '太阳到山到向制煞', scope: 'zaozang',
    applicable: '营造/丧葬类：太阳到山到向可制三煞等，为吉应。',
    notApplicable: '非营造丧葬事项仅作文化层参考，不参与吉凶裁决。',
    source: '太阳到山到向（天文推步，各书有异）'
  },
  {
    id: 'kege', name: '课格识别', scope: 'all',
    applicable: '所有事项：四柱完整时识别天元一气、三合全等格局，作日课形体参考。',
    notApplicable: '时辰未定、四柱不完整时不识别（显示"不适用"而非中性）。',
    source: '传统选择课格通例'
  },
  {
    id: 'zaozang', name: '三位一体（坐山×分金×日课）', scope: 'withZuoshan',
    applicable: '仅营造/丧葬类且已指定坐山时适用。',
    notApplicable: '日常事项无坐山分金可言，不适用，不参与裁决。',
    source: '造葬择日通书粗判'
  },
  {
    id: 'zaoming', name: '造命（以命择日）', scope: 'personal',
    applicable: '提供出生八字时适用：日课补益命局喜用。',
    notApplicable: '未提供八字时不适用（中性从略）。',
    source: '传统造命通例'
  },
  {
    id: 'qimen', name: '奇门择时择方', scope: 'all',
    applicable: '所有事项可参考吉方吉时（文化层简化起局）。',
    notApplicable: '',
    source: '奇门遁甲文化层'
  },
  {
    id: 'xuankong', name: '玄空飞星旺山旺向', scope: 'zaozang',
    applicable: '营造/丧葬类：按元运坐向排山向盘判旺山旺向。',
    notApplicable: '非营造丧葬事项仅作方位文化参考。',
    source: '玄空飞星派'
  },
  {
    id: 'wuhuang', name: '五黄年飞星', scope: 'all',
    applicable: '所有事项可参考流年五黄方（忌坐向动土）。',
    notApplicable: '',
    source: '三元九运年紫白'
  },
  {
    id: 'yunyao', name: '七曜值日·月将', scope: 'all',
    applicable: '所有事项的文化层参考（民俗层面，权重较低）。',
    notApplicable: '',
    source: '七政四余/十二月将'
  }
];

const DIM_MAP = Object.fromEntries(DIMENSIONS.map((d) => [d.id, d]));

/**
 * 判断某维度对当前事项是否适用
 * @param dimId 维度 id
 * @param category 事项分类（中文）
 * @param ctx {zuoshan?:string, hasBirth?:boolean}
 * @returns {applicable:bool, reason:string, dimension:object}
 */
export function checkDimension(dimId, category, ctx = {}) {
  const dim = DIM_MAP[dimId];
  if (!dim) return { applicable: false, reason: '未知维度', dimension: null };
  const isZaozang = ZAOZANG_CATEGORIES.includes(category);
  let applicable = true;
  let reason = dim.applicable;
  switch (dim.scope) {
    case 'zaozang':
      applicable = isZaozang;
      if (!applicable) reason = dim.notApplicable || '此维度仅营造/丧葬类适用';
      break;
    case 'withZuoshan':
      applicable = isZaozang && !!ctx.zuoshan;
      if (!applicable) {
        reason = !isZaozang
          ? (dim.notApplicable || '此维度不适用本事项')
          : '造葬事项但未指定坐山，须先定坐山方可评估';
      }
      break;
    case 'personal':
      applicable = !!ctx.hasBirth;
      if (!applicable) reason = dim.notApplicable || '未提供八字，此维度不适用';
      break;
    default:
      applicable = true;
  }
  return { applicable, reason, dimension: dim };
}

/** 生成某事项的适用性清单（供 UI/报告展示） */
export function applicabilityFor(category, ctx = {}) {
  return DIMENSIONS.map((d) => {
    const r = checkDimension(d.id, category, ctx);
    return {
      id: d.id, name: d.name, applicable: r.applicable,
      reason: r.applicable ? d.applicable : r.reason,
      source: d.source, scope: d.scope
    };
  });
}

/** 判词用：列出适用/不适用维度的一句话摘要 */
export function summaryFor(category, ctx = {}) {
  const list = applicabilityFor(category, ctx);
  const on = list.filter((x) => x.applicable).map((x) => x.name);
  const off = list.filter((x) => !x.applicable).map((x) => x.name);
  return {
    category,
    enabled: on,
    disabled: off,
    text: `本事项启用 ${on.length} 个维度${off.length ? `；${off.join('、')} 不适用，不参与裁决` : ''}。`
  };
}

export const Applicability = { CATEGORIES, ZAOZANG_CATEGORIES, DIMENSIONS, checkDimension, applicabilityFor, summaryFor };
export default Applicability;
