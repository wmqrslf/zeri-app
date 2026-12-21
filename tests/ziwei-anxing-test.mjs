/** 紫微全书卷二安星诀校核：天马星按年支安放 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ZiweiAstrology as Z } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 天马星（卷二·天马诀）');
test('寅午戌→申、申子辰→寅、巳酉丑→亥、亥卯未→巳',()=>{
  const cases=[['寅','申'],['午','申'],['戌','申'],['申','寅'],['子','寅'],['辰','寅'],['巳','亥'],['酉','亥'],['丑','亥'],['亥','巳'],['卯','巳'],['未','巳']];
  for(const [zhi,expect] of cases){
    const r=Z.anXing({yearGan:'甲',yearZhi:zhi,lunarMonth:6,lunarDay:15,hourZhi:'午',mingGong:'寅'});
    assert.ok(r.stars['天马'],'年支'+zhi+'无天马');
    assert.equal(r.stars['天马'].zhi,expect,'年支'+zhi+'应马居'+expect);
  }
});
test('辅星数从24增至25',()=>{
  const r=Z.anXing({yearGan:'甲',yearZhi:'午',lunarMonth:6,lunarDay:15,hourZhi:'午',mingGong:'寅'});
  assert.ok(Object.keys(r.stars).length>=25);
});
console.log('\n[2] 典籍原文已存');
test('卷二安星诀文档存在',()=>{
  const docs=fs.readdirSync('docs/协纪原文',{recursive:true});
  const hit=docs.find(f=>f.includes('紫微斗数全书-卷二安星诀'));
  assert.ok(hit,'未找到安星诀文档');
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
