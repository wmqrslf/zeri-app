/** 神在日：据《协纪·辨讹》照录通书三十五日，玉匣记辨伪标注 */
import assert from 'node:assert/strict';
import { GeneralTaboo as G } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 神在日判定');
test('甲子/乙丑为神在日（与协纪原文一致）',()=>{
  assert.equal(G.shenZai(2000,1,7).dayName,'甲子');
  assert.equal(G.shenZai(2000,1,7).isHit,true);
  assert.equal(G.shenZai(2000,1,8).isHit,true); // 乙丑
});
test('非神在日不误判',()=>{
  // 找一日不在表中：丙子(2000-05-12? 用 anchor 推算：甲子+? ) 直接遍历找首个不值日
  let found=null;
  for(let d=1;d<=30&&!found;d++){const r=G.shenZai(2000,2,d);if(!r.isHit)found=r;}
  assert.ok(found && found.isHit===false);
});

console.log('\n[2] 典籍立场标注');
test('标为民俗通行级，非典籍采纳',()=>{
  assert.equal(G.shenZai(2000,1,7).level,'folk');
});
test('note 含玉匣记辨伪',()=>{
  const r=G.shenZai(2000,1,7);
  assert.ok(r.note.includes('玉匣记'));
  assert.ok(r.source.includes('荒诞不经'));
});
test('边界声明含玉匣记辨伪',()=>{
  assert.ok(G.boundaryNote().includes('玉匣记'));
});
test('evaluate 含神在日项',()=>{
  const e=G.evaluate(2000,1,7);
  assert.ok(e.items.some(x=>x.name==='神在日'));
  assert.ok(e.summary.includes('神在日'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
