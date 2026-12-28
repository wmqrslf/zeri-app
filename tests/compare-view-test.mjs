/** 多方案对比增强：协纪月神日神 + 白话断语展示行 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
const app=fs.readFileSync('app.js','utf8');
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('对比表含协纪月神日神行（不计分）',()=>{
  assert.ok(app.includes("协纪月神日神<small>（官修义例，不计分）</small>"));
  assert.ok(app.includes('monthShaResult(info && info.info)'));
});
test('对比表含白话断语行',()=>{
  assert.ok(app.includes('白话断语'));
  assert.ok(app.includes('resultCardReading(item).headline'));
});
test('沿用共用参数构造',()=>{
  assert.equal((app.match(/monthShenshaOf\(/g)||[]).length,1);
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
