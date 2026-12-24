/** 零引用引擎接入：紫微辅星/八字调候/六爻应期 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TiaohouClassic as T, LiuyaoYingqi as L, Liuyao } from '../src/index.js';
const app=fs.readFileSync('app.js','utf8');
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('调候经典可算',()=>{
  const r=T.tiaohouOf('辛','卯');
  assert.ok(r.known&&r.yongshen.length);
});
test('六爻应期可算',()=>{
  const p=Liuyao.cast({question:'求财',date:'2026-12-23',lines:[6,7,8,9,8,7]});
  const row=p.naJia.find(x=>x.yao===p.yongShen.yao);
  const r=L.yingqiOf({yaoZhi:row.zhi,dong:row.dong,strong:'旺',scope:'近'});
  assert.ok(r.known&&r.rules.length);
});
test('三处前端已接入',()=>{
  assert.ok(app.includes('pan.auxStars'),'紫微辅星');
  assert.ok(app.includes('TiaohouClassic')&&app.includes('调候要用'),'八字调候');
  assert.ok(app.includes('LiuyaoYingqi')&&app.includes('应期推断'),'六爻应期');
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
