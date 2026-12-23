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
console.log('\n[2] 黄幡/豹尾交叉验证');
test('黄幡豹尾与官符/白虎/吊客/丧门/太岁/岁破吻合',()=>{
  // 子年：黄幡=官符辰、豹尾=吊客戌
  const a=X.xiongShaOfYear('子','甲'); const ma={}; a.list.forEach(x=>ma[x.name]=x.zhi);
  assert.equal(ma['黄幡'],ma['官符']); assert.equal(ma['豹尾'],ma['吊客']);
  // 寅年：黄幡=白虎戌、豹尾=丧门辰
  const b=X.xiongShaOfYear('寅','丙'); const mb={}; b.list.forEach(x=>mb[x.name]=x.zhi);
  assert.equal(mb['黄幡'],mb['白虎']); assert.equal(mb['豹尾'],mb['丧门']);
  // 辰年：黄幡=太岁辰、豹尾=岁破戌
  const c=X.xiongShaOfYear('辰','戊'); const mc={}; c.list.forEach(x=>mc[x.name]=x.zhi);
  assert.equal(mc['黄幡'],'辰'); assert.equal(mc['豹尾'],'戌');
});
console.log('\n[3] 金神（堪舆经按年干）');
test('金神逐干表正确',()=>{
  assert.deepEqual(X.xiongShaOfYear('子','甲').jinShen.zhis,['午','未','申','酉']);
  assert.deepEqual(X.xiongShaOfYear('子','乙').jinShen.zhis,['辰','巳']);
  assert.deepEqual(X.xiongShaOfYear('子','丙').jinShen.zhis,['子','丑','寅','卯','午','未']);
  const f=X.fangFanXiong('子','午','甲');
  assert.ok(f.hits.some(x=>x.name==='金神'));
});
console.log('\n[4] 前端接入');
test('风水页已接年凶神方与金神',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('ShenshaXiong.xiongShaOfYear')&&app.includes('年凶神方')&&app.includes('jinShen.fangs'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
