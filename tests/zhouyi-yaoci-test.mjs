/** 周易爻辞：64卦数据 + 梅花动爻接入 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ZhouyiYaoci as Z, PlainReading as P } from '../src/index.js';
const tbl=JSON.parse(fs.readFileSync('data/zhouyi-yaoci.json','utf8'));
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 64卦数据');
test('64卦齐全，每卦6爻',()=>{
  assert.equal(Object.keys(tbl.guas).length,64);
  for(let i=1;i<=64;i++){const g=tbl.guas[String(i)];assert.ok(g&&g.ci&&g.yao&&g.yao.length>=6,'卦'+i);}
});
test('乾卦爻辞正确',()=>{
  const g=tbl.guas['1'];
  assert.ok(g.yao[0].yao==='初九'&&g.yao[0].text.includes('潜龙'));
  assert.ok(g.yao[5].yao==='上九'&&g.yao[5].text.includes('亢龙'));
});
console.log('\n[2] 卦名→周易序');
test('常见卦名映射正确',()=>{
  assert.equal(Z.seqOfGua({name:'天火同人'},tbl),13);
  assert.equal(Z.seqOfGua({name:'火水未济'},tbl),64);
  assert.equal(Z.seqOfGua({name:'乾为天'},tbl),1);
  assert.equal(Z.seqOfGua({name:'山水蒙'},tbl),4);
});
test('动爻取爻辞',()=>{
  const r=Z.yaoCiOf({name:'天火同人'},4,tbl);
  assert.ok(r.known&&r.yaoName==='六四'&&r.yaoText.includes('乘其墉'));
});
console.log('\n[3] 白话与前端');
test('白话层读爻辞',()=>{
  const r=P.deepReading('meihua',{verdict:'吉',tiYong:{ti:'乾',yong:'离'},changingYao:4,yaoCi:{yaoName:'六四',yaoText:'乘其墉，弗克攻，吉。'}});
  assert.ok(r.why.some(x=>x.includes('爻辞')));
});
test('前端加载与显示已接',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('zhouyi-yaoci.json')&&app.includes('Z.yaoCiOf'));
  assert.ok(app.includes('mh-yaoci')&&app.includes('r.yaoCi'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
