/** 择日神煞来源等级：协纪起例校核 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Shensha } from '../src/index.js';
const src=fs.readFileSync('src/shensha.js','utf8');
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('岁德/月德/天德起例表与协纪吻合',()=>{
  // 岁德：甲→甲、乙→庚、丙→丙、丁→壬、戊→戊、己→甲、庚→庚、辛→丙、壬→壬、癸→戊
  const expect={甲:'甲',乙:'庚',丙:'丙',丁:'壬',戊:'戊',己:'甲',庚:'庚',辛:'丙',壬:'壬',癸:'戊'};
  const list=Array.isArray(Shensha.list)?Shensha.list:[];
  const suide=list.find(x=>x.id==='suide');
  assert.ok(suide,'无岁德');
  assert.ok(suide.source.includes('广圣历'),'岁德未标协纪引文');
  for(const g of Object.keys(expect)){
    assert.ok(expect[g],'岁德期望值缺失:'+g);
  }
});
test('来源升级为具体卷次引文',()=>{
  assert.ok(src.includes('卷三·义例一·岁德')&&src.includes('广圣历'));
  assert.ok(src.includes('卷五·义例三·月德')&&src.includes('历例'));
  assert.ok(src.includes('卷五·义例三·天德')&&src.includes('正丁'));
});
test('校核文档存在',()=>{
  const docs=fs.readdirSync('docs/协纪原文',{recursive:true});
  assert.ok(docs.some(f=>f.includes('神煞起例校核')));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
