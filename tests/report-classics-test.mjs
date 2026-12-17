/** 报告覆盖本系列新增结论 */
import assert from 'node:assert/strict';
import { Report } from '../src/index.js';

let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 新字段进报告');
test('紫微四化/太乙四格/康熙笔画等字段成为 section', () => {
  const r=Report.buildReport({
    date:'2026-12-17',affairName:'验收',
    ziweiAstrology:{summary:'太阳化禄、武曲化权',source:'紫微斗数全书卷二'},
    taiyiGeju:{summary:'客大将内宫迫',verdict:'平',source:'太乙金镜式经卷三'},
    namingKangxi:{summary:'哲10火、瑾15火',source:'康熙字典'},
    qimenZhiriun:{summary:'超神7日',source:'奇门统宗卷一'}
  });
  const ids=r.sections.map(s=>s.id);
  for(const k of ['ziweiAstrology','taiyiGeju','namingKangxi','qimenZhiriun']) assert.ok(ids.includes(k),k);
  assert.ok(r.evidenceChain.some(e=>String(e.reason).includes('太阳化禄')));
});
test('合婚分项带出 evidence', () => {
  const r=Report.buildReport({
    date:'2026-12-17',affairName:'合婚',
    sections:[{name:'纳音互补',verdict:'吉',score:18,maxScore:20,detail:'相生',evidence:[{rule:'纳音五行',text:'炉中火生壁上土',source:'渊海子平'}]}]
  });
  const s=r.sections.find(x=>x.id==='hunyinSections');
  assert.ok(s,'合婚section存在');
  assert.ok(s.items.some(i=>i.label==='纳音互补'));
  assert.ok(r.evidenceChain.some(e=>String(e.reason).includes('炉中火')));
});
test('Markdown 含新增章节', () => {
  const r=Report.buildReport({date:'2026-12-17',affairName:'测试',taiyiClassic:{summary:'阴遁47局'}});
  const md=Report.toMarkdown(r);
  assert.ok(md.includes('太乙典籍起局'));
});

console.log('\n[2] 边界');
test('无新字段时报告不报错', () => {
  const r=Report.buildReport({date:'2026-12-17',affairName:'空'});
  assert.ok(Array.isArray(r.sections));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
