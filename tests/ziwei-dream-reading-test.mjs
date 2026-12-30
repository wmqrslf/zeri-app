/** 紫微/梦境白话四段式 + 总览覆盖 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PlainReading as P, Ziwei, Dream } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

const zw=await Ziwei.paipan({year:1990,month:6,day:15,hour:6,solar:true});
Dream.loadData(JSON.parse(fs.readFileSync('data/dream-tables.json','utf8')));
const dr=Dream.interpret({text:'梦到水'});

console.log('\n[1] 紫微四段式');
test('紫微 deepReading 完整',()=>{
  const r=P.deepReading('ziwei',zw);
  assert.ok(r.known&&r.verdict&&r.why.length&&r.how&&r.advice.length);
  assert.ok(r.why.some(x=>x.includes('命宫')));
});
console.log('\n[2] 梦境四段式');
test('梦境 deepReading 完整',()=>{
  const r=P.deepReading('dream',dr);
  assert.ok(r.known&&r.verdict&&r.why.length&&r.how&&r.advice.length);
  assert.ok(r.why.some(x=>x.includes('意象')));
});
console.log('\n[3] 总览覆盖12模块');
test('overview 含紫微与梦境',()=>{
  const o=P.overview({ziwei:zw,dream:dr});
  assert.ok(o.known);
  assert.ok(o.readings.length===2);
  assert.ok(o.readings.some(r=>r.name==='紫微')&&o.readings.some(r=>r.name==='梦境'));
});
console.log('\n[4] 前端接入');
test('渲染函数与总览收集器已接',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes("deepReadingHtml('ziwei', pan, false)"));
  assert.ok(app.includes("deepReadingHtml('dream', r)"));
  assert.ok(app.includes('inputs.ziwei')&&app.includes('inputs.dream'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
