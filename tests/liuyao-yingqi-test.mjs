/** 六爻应期兜底与自动起卦白话说明 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Liuyao, LiuyaoYingqi as LY } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('用神不上卦时以世爻算应期',()=>{
  const p=Liuyao.cast({question:'求财',date:'2026-12-30'});
  const ys=p.yongShen||{}, rows=p.naJia||[];
  const yRow=rows.find(x=>Number(x.yao)===Number(ys.yao)&&ys.yao>0);
  const shiRow=rows.find(x=>Number(x.yao)===Number(p.shiYing.shi));
  const main=yRow||shiRow||rows.find(x=>x.dong);
  assert.ok(main&&main.zhi,'无主事爻');
  const yq=LY.yingqiOf({yaoZhi:main.zhi,dong:!!main.dong,strong:'平',scope:'近'});
  assert.ok(yq.known&&yq.rules.length);
});
test('前端应期有三级兜底',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('以用神「')&&app.includes('用神不上卦，以世爻'));
  assert.ok(app.includes('yqBasis'));
});
test('自动起卦说明为人话且不含旧技术文案',()=>{
  const p=Liuyao.cast({question:'求财',date:'2026-12-30'});
  assert.ok(p.note.includes('您未填六爻'));
  assert.ok(!p.note.includes('取模四'));
  assert.ok(!p.note.includes('随机性来源'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
