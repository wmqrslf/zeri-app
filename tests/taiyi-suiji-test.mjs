/** 太乙卷一积算与卷二宫序 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TaiyiSuiji as S } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('开元十二年原典算例逐级吻合',()=>{
  const r=S.suijiOf(724);
  assert.equal(r.jinian,1937281);
  assert.equal(r.r360,121);
  assert.equal(r.r72,49);
  assert.equal(r.r24,1);
  assert.equal(r.q3,0);
  assert.equal(r.rem3,1);
  assert.equal(r.gong,1);
  assert.equal(r.gua,'乾');
  assert.equal(r.endpoint,false);
  assert.ok(r.summary.includes('乾1宫')&&r.summary.includes('入宫第1年'));
});
test('卷二宫序一乾二离三艮四震六兑七坤八坎九巽',()=>{
  assert.deepEqual(S.GONG_GUA,{1:'乾',2:'离',3:'艮',4:'震',6:'兑',7:'坤',8:'坎',9:'巽'});
});
test('余0端点如实标注待考',()=>{
  const r=S.suijiOf(724,{baseJinian:1937281+2}); // r24=3 → q3=1,rem3=0
  assert.equal(r.endpoint,true);
  assert.ok(r.summary.includes('待考'));
});
test('前端接入与溯源文档',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('TaiyiSuiji')&&app.includes('太乙岁计·卷一积算'));
  assert.ok(fs.readdirSync('docs/协纪原文',{recursive:true}).some(f=>f.includes('太乙金镜式经-卷一积算与卷二宫序')));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
