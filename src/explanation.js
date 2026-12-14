/**
 * explanation.js — 日课白话详解
 * 把干支、建除、神煞、德神、格局等专业结论逐条转写成白话，并说明「为什么」。
 * 面向普通用户，不堆术语；每条仍可追溯到出处。民俗文化层，不构成现实决策依据。
 */

/** 术语 → 白话词典 */
export const GLOSSARY = {
  '干支': '古人用十天干和十二地支搭配记录年月日时，共六十种组合，俗称「六十甲子」。',
  '建除': '把每个月的第一个「月建日」起名为「建」，然后依次排「除、满、平、定、执、破、危、成、收、开、闭」十二天，像十二个值班神，各有宜忌。',
  '月建': '按月建地支定的当月首气，相当于季节的坐标；建日就是日支和月支相同的日子。',
  '黄道黑道': '古人把十二神分黄道（较吉）与黑道（较凶），用来快速判断日子气势。',
  '德神': '天德、月德、天赦等「贵人星」，传统认为能化解部分凶煞，像有贵人帮忙。',
  '大煞': '月破、四离四绝、十恶大败等力量很强的凶象，传统认为即使有贵人也无法化解。',
  '神煞': '古人为各种吉凶现象起的名字，像「驿马」主出行、「天喜」主喜事，本质是经验口诀的符号化。',
  '纳音': '把六十甲子配成「海中金、炉中火」等五行意象，用于看人与人、日与命的相生相克。',
  '真太阳时': '按你所在经度把钟表时间换算成太阳实际位置对应的时间，比北京时间更适合精细择时。',
  '补龙扶山': '造葬择日心法：用日课的五行去补益来龙、扶助坐山，使墓地气场安稳。',
  '定气': '按太阳走到精确黄经角度划分节气（现代通行）；平气是把一年平均分成24份（古法）。'
};

const JIANSHU_PLAIN = {
  '建': '月初气旺的日子，宜出行、上任、签约；但气太旺，嫁娶动土反而不宜。',
  '除': '扫除旧气的日子，宜清理、打扫、疗病、结束旧事。',
  '满': '盈满的日子，宜喜事、开市、签约；民间极忌安葬。',
  '平': '平常安稳的日子，宜搬家、访友、签普通契约，不宜办大事。',
  '定': '稳定的日子，诸事较宜，尤宜结婚、订约。',
  '执': '执守的日子，宜安葬、捕捉、修造。',
  '破': '冲破之日，诸事不宜，尤忌动土开业。',
  '危': '有倾危之象，忌登高、冒险；安葬修造反而可用。',
  '成': '成就的日子，宜开业、签约、奠基，事情容易成。',
  '收': '收纳的日子，宜讨债、收账、进货。',
  '开': '开通的日子，宜出行、入学、开市。',
  '闭': '闭藏的日子，宜存钱、保管、收藏；不宜开张就医。'
};

function verdictOf(v) { return /吉|宜/.test(v || '') ? '吉' : /凶|忌/.test(v || '') ? '凶' : '中性'; }
function plainVerdict(v) { return v === '吉' ? '偏向有利' : v === '凶' ? '需要避开' : '影响不大'; }

/** 主入口 */
export function explain(ctx = {}) {
  const { dayInfo, shenshaList = [], affairName = '', category = '', verdict = '', packResults = [], tables = {} } = ctx;
  const sections = [];

  // 1. 四柱白话
  if (dayInfo && dayInfo.ganzhi) {
    const g = dayInfo.ganzhi;
    const nm = (p) => p && (p.name || (p.gan && p.zhi ? p.gan + p.zhi : '')) || '未定';
    const items = [
      { term: '年柱 ' + nm(g.year), plain: '代表祖上与早年环境。', why: '传统以立春为岁首，年柱定人出生的年份气运。', verdict: '中性', source: '干支历法' },
      { term: '月柱 ' + nm(g.month), plain: '代表父母、家庭与成长季节，是判断旺衰的关键。', why: '月柱以「节」为界，反映当时的季节五行。', verdict: '中性', source: '节气纪月' },
      { term: '日柱 ' + nm(g.day), plain: '代表自己与配偶，是日课的核心。', why: '日干为日主，日支为夫妻宫，择日先看日柱。', verdict: '中性', source: '子平日主' }
    ];
    sections.push({ id: 'pillars', title: '一、四柱是什么', icon: '柱', summary: `这一天四柱为 ${nm(g.year)} 年、${nm(g.month)} 月、${nm(g.day)} 日${dayInfo.ganzhi.hour ? '、' + nm(dayInfo.ganzhi.hour) + ' 时' : ''}。`, items, verdict: '中性' });
  }

  // 2. 建除白话
  const jsName = dayInfo && dayInfo.jianshu && (dayInfo.jianshu.name || dayInfo.jianshu);
  if (jsName) {
    sections.push({
      id: 'jianshu', title: '二、今天是哪个「值班神」', icon: '建',
      summary: `今天是「${jsName}日」——${JIANSHU_PLAIN[jsName] || '建除十二神之一，宜忌随事项而异。'}`,
      items: [{ term: `${jsName}日`, plain: JIANSHU_PLAIN[jsName] || '建除神值日。', why: '建除把每月按十二神循环排布，是古人快速的宜忌口诀。', verdict: '中性', source: '建除十二神歌诀' }],
      verdict: '中性'
    });
  }

  // 3. 神煞白话（吉凶分组）
  if (shenshaList.length) {
    const good = shenshaList.filter((s) => /吉/.test(s.auspicious || ''));
    const bad = shenshaList.filter((s) => /凶/.test(s.auspicious || ''));
    const dir = shenshaList.filter((s) => s.scope === '方');
    const toItem = (s) => ({ term: s.name + (s.value ? `（${s.value}）` : ''), plain: s.gloss || '传统神煞，主一类吉凶意象。', why: s.desc || `按通书起例判定为${s.name}。`, verdict: verdictOf(s.auspicious), source: s.source || '传统通书' });
    sections.push({
      id: 'shensha', title: '三、这一天的吉神与凶煞',
      icon: '煞', summary: `命中吉神 ${good.length} 个、凶煞 ${bad.length} 个、方位煞 ${dir.length} 个。`,
      items: [...good.slice(0, 6).map(toItem), ...bad.slice(0, 6).map(toItem), ...dir.slice(0, 4).map(toItem)],
      verdict: bad.length > good.length ? '凶' : good.length ? '吉' : '中性'
    });
  }

  // 4. 德神解凶白话（有德神且化解小煞）
  const hasDe = shenshaList.some((s) => /天德|月德|天赦|岁德/.test(s.name));
  if (hasDe) {
    sections.push({
      id: 'deshen', title: '四、有贵人帮忙化解', icon: '德',
      summary: '这天有「德神」临日，传统认为能化解一部分小凶煞，像办事有贵人帮忙。',
      items: shenshaList.filter((s) => /天德|月德|天赦|岁德/.test(s.name)).map((s) => ({ term: s.name, plain: '德神是吉神中的「贵人」，能减轻小煞的不利。', why: '德神解凶要分大小：小煞可解，月破等大煞不可解。', verdict: '吉', source: s.source || '《协纪辩方书》义例' })),
      verdict: '吉'
    });
  }

  // 5. 大煞白话
  const bigNames = ['月破', '四离', '四绝', '十恶大败', '杨公忌', '重丧'];
  const bigHits = shenshaList.filter((s) => bigNames.includes(s.name));
  if (bigHits.length) {
    sections.push({
      id: 'dasha', title: '五、需要注意的大煞', icon: '忌',
      summary: '这天命中传统所说的「大煞」，这类凶象力量强，即使有德神也难以化解，大事宜另择。',
      items: bigHits.map((s) => ({ term: s.name, plain: s.gloss || '传统认为力量很强的凶象。', why: '大煞一票否决，是《协纪辩方书》义例中的核心口径。', verdict: '凶', source: s.source || '《协纪辩方书》义例' })),
      verdict: '凶'
    });
  }

  // 6. 时辰白话
  if (Array.isArray(tables.shichen) && tables.shichen.length) {
    const best = [...tables.shichen].sort((a, b) => b.score - a.score).slice(0, 3);
    sections.push({
      id: 'shichen', title: '六、哪个时辰更好', icon: '时',
      summary: best.length ? `推荐时辰：${best.map((s) => `${s.name}(${s.verdict})`).join('、')}。日子定好后，时辰再作辅助选择。` : '时辰信息未计算。',
      items: best.map((s) => ({ term: s.name, plain: s.summary || `${s.name}的干支与神煞组合。`, why: '时辰以日为纲、时为目，只在选定吉日后作辅助取舍。', verdict: verdictOf(s.verdict), source: '时辰吉凶通例' })),
      verdict: '中性'
    });
  }

  // 7. 规则包白话
  if (packResults.length) {
    const items = packResults.flatMap((p) => (p.evidence || []).slice(0, 3).map((e) => ({
      term: `${p.name || '规则包'} · ${e.ruleId || e.rule || '规则'}`,
      plain: e.reason || e.sourceText || '',
      why: `该派依据「${e.sourceText || '通书口诀'}」判为「${e.verdict}」，权重 ${e.weight || ''}。`,
      verdict: verdictOf(e.verdict), source: e.source || '规则包'
    })));
    sections.push({
      id: 'packs', title: '七、各派典籍怎么说', icon: '典',
      summary: `综合 ${packResults.length} 个流派：${packResults.map((p) => `${p.name || ''}${p.verdict}`).join('、')}。各派并列，不强行合并。`,
      items: items.slice(0, 8),
      verdict: verdictOf(verdict)
    });
  }

  // 整体白话结论
  const v = verdictOf(verdict);
  const overall = {
    verdict: v,
    text: v === '凶'
      ? `综合来看，这一天对「${affairName || '所择事项'}」不算合适：传统口径中有较强的不利信号，建议另择他日，或至少避开相关时辰与方位。`
      : v === '吉'
        ? `综合来看，这一天对「${affairName || '所择事项'}」较为合适：吉神与典籍口径偏向有利，若再配合有利时辰与方位，更为稳妥。`
        : `综合来看，这一天对「${affairName || '所择事项'}」属于平常：没有明显大凶，也没有特别突出的吉象，可按实际情况斟酌使用。`
  };

  // 术语词典（只列本文用到的）
  const usedTerms = [...new Set(sections.flatMap((s) => s.items.map((i) => i.term.split(' ')[0])))];
  const glossary = Object.entries(GLOSSARY).filter(([k]) => usedTerms.some((t) => t.includes(k)) || ['干支', '建除', '神煞', '德神'].includes(k)).map(([term, meaning]) => ({ term, meaning }));

  return {
    sections, overall, glossary,
    note: '白话详解把传统术语转写为通俗表达，结论仍属民俗文化层，不构成现实决策依据；每条均可追溯出处。'
  };
}

export function boundaryNote() {
  return '白话详解为传统择日结论的通俗转述，属民俗文化层，非确定性预测，不宣称科学权威，不构成现实决策依据。';
}

export const Explanation = { GLOSSARY, JIANSHU_PLAIN, explain, boundaryNote };
export default Explanation;
