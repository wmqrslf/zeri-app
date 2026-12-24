/** 零引用引擎接入②：奇门五不遇/太乙典籍细断/梅花卦气应期 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MeihuaYingqi as M, Meihua } from '../src/index.js';
const app=fs.readFileSync('app.js','utf8');
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('梅花卦气应期可算',()=>{
  const r=Meihua.cast({date:'2026-12-23',num:12});
  const q=M.qiYingqi(r.tiYong.tiElement,{yong:r.tiYong.yong,hu:r.hu&&r.hu.name,bian:r.bian&&r.bian.name});
  assert.ok(q.known);
});
test('三处前端已接入',()=>{
  assert.ok(app.includes('格局忌讳')&&app.includes('五不遇时'),'奇门五不遇');
  assert.ok(app.includes('太乙典籍细断')&&app.includes('mishuGeju'),'太乙细断');
  assert.ok(app.includes('MeihuaYingqi')&&app.includes('卦气应期'),'梅花卦气');
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
