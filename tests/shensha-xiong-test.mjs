/** 择日凶神方位（协纪义例一起例） */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ShenshaXiong as X } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 起例与协纪原文一致');
test('子年凶神方位',()=>{
  const r=X.xiongShaOfYear('子');
  const m={}; r.list.forEach(x=>m[x.name]=x.zhi);
  assert.equal(m['丧门'],'寅'); assert.equal(m['吊客'],'戌');
  assert.equal(m['官符'],'辰'); assert.equal(m['白虎'],'申');
  assert.equal(m['死符'],'巳'); assert.equal(m['大耗'],'午');
  assert.equal(m['飞廉'],'申');
});
test('飞廉12支逐条',()=>{
  const exp={子:'申',丑:'酉',寅:'戌',卯:'巳',辰:'午',巳:'未',午:'寅',未:'卯',申:'辰',酉:'亥',戌:'子',亥:'丑'};
  for(const [y,z] of Object.entries(exp)){
    const r=X.xiongShaOfYear(y);
    assert.equal(r.list.find(x=>x.name==='飞廉').zhi,z,'飞廉'+y);
  }
});
test('凶神方位犯判',()=>{
  const r=X.fangFanXiong('子','寅');
  assert.equal(r.verdict,'犯凶神');
  assert.ok(r.hits.some(x=>x.name==='丧门'));
});
console.log('\n[2] 前端接入');
test('风水页已接年凶神方',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('ShenshaXiong.xiongShaOfYear')&&app.includes('年凶神方'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
