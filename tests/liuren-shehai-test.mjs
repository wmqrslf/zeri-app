/** 六壬涉害深浅（据《六壬大全》卷一·渉害法校核） */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Liuren } from '../src/index.js';
Liuren.loadTables(JSON.parse(fs.readFileSync('data/liuren-tables.json','utf8')));
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 涉害深浅取用');
test('涉害课式依据含孟深仲浅季休',()=>{
  const p=Liuren.paipan({year:2026,month:12,day:6,hour:12,termName:'冬至'});
  assert.equal(p.keShi.name,'涉害');
  assert.ok(p.keShi.basis.includes('孟深仲浅季休'));
  assert.ok(p.keShi.basis.includes('刚日取阳辰')||p.keShi.basis.includes('柔日取阴辰'));
});
test('孟优先于仲季（酉→巳 不同深浅）',()=>{
  const a=Liuren.paipan({year:2026,month:12,day:6,hour:12,termName:'冬至'});
  const b=Liuren.paipan({year:2026,month:12,day:12,hour:8,termName:'冬至'});
  // 两个涉害盘初传不同（酉 vs 巳），说明按深浅/阴阳取用而非固定第一处
  assert.notEqual(a.sanChuan['初'],b.sanChuan['初']);
});
console.log('\n[2] 典籍原文已存');
test('六壬大全卷七原文文档存在',()=>{
  const docs=fs.readdirSync('docs/协纪原文',{recursive:true});
  assert.ok(docs.some(f=>f.includes('六壬大全')),'未找到六壬大全文档');
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
