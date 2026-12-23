/** 方位煞汇总含协纪年凶神 + 前端方位页展示 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { directionSha } from '../src/shensha.js';
import { ZR } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('directionSha 含11组年凶神',()=>{
  const r=directionSha(ZR.fromSolar(2026,12,23));
  const xx=r.entries.filter(x=>x.category==='年凶神');
  assert.equal(xx.length,11);
  assert.ok(xx.some(x=>x.name==='丧门')&&xx.some(x=>x.name==='金神'));
  assert.ok(xx.every(x=>x.source.includes('协纪辨方书')));
});
test('方位页与风水页均展示年凶神',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('年凶神方 <small>'));
  assert.ok(app.includes('年凶神方（协纪义例一）'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
