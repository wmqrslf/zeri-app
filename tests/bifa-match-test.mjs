/** 毕法赋课盘命中：只判可严格计算者，其余待考 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BifaMatch, Liuren } from '../src/index.js';
Liuren.loadTables(JSON.parse(fs.readFileSync('data/liuren-tables.json','utf8')));
const laws=JSON.parse(fs.readFileSync('data/bifa-100.json','utf8')).laws;
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 数据与原文一致');
test('100法齐全，首末条吻合',()=>{
  assert.equal(laws.length,100);
  assert.equal(laws[0].text,'前后引从升迁吉');
  assert.equal(laws[99].text,'已灾凶逃返无疑');
});
console.log('\n[2] 命中判定');
test('课盘判定返回已知与待考数',()=>{
  const pan=Liuren.paipan({year:2026,month:12,day:23,hour:12,termName:'冬至'});
  const r=BifaMatch.matchBifa(pan,laws);
  assert.ok(r.known);
  assert.ok(Array.isArray(r.hits));
  assert.equal(r.hits.length + r.undecided, 100);
  assert.ok(r.note.includes('待考'));
});
test('命中条目有法条原文与依据',()=>{
  const pan=Liuren.paipan({year:2026,month:12,day:23,hour:12,termName:'冬至'});
  const r=BifaMatch.matchBifa(pan,laws);
  for(const h of r.hits){ assert.ok(h.text&&h.why&&h.n>0); }
});
test('无课盘返回 known:false',()=>{
  assert.equal(BifaMatch.matchBifa(null,laws).known,false);
});
console.log('\n[3] 前端接入');
test('六壬独立页显示毕法命中',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('BifaMatch.matchBifa'));
  assert.ok(app.includes('DATA.bifaData.laws'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
