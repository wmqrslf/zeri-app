/** 择日候选日完整解读 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PlainReading as P } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 候选日四段式');
test('候选日 deepReading 完整',()=>{
  const r=P.deepReading('day',{
    date:'2026-12-23', grade:'吉', score:82,
    packResults:[{packName:'协纪',verdict:'吉'},{packName:'通书',verdict:'宜'},{packName:'陈子性',verdict:'凶'}],
    keyShensha:['天德','月德'],
    zaoming:{verdict:'吉'}, multi:{conflicts:[1,2]}
  });
  assert.ok(r.known&&r.verdict==='吉');
  assert.ok(r.why.some(x=>x.includes('综合分')));
  assert.ok(r.why.some(x=>x.includes('流派判宜')));
  assert.ok(r.why.some(x=>x.includes('关键神煞')));
  assert.ok(r.why.some(x=>x.includes('补益命主')));
  assert.ok(r.why.some(x=>x.includes('冲突')));
  assert.ok(r.advice.length>=2);
});
test('无数据返回 known:false',()=>{
  assert.equal(P.deepReading('day',{}).known,false);
});
console.log('\n[2] 前端接入');
test('候选卡含完整解读',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes("deepReadingHtml('day', r)"));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
