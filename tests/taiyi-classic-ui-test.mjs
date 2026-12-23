/** 太乙金镜式经四库本起局接入独立页 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TaiyiClassic as C } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('积年基准与四库本一致',()=>{
  const r=C.juOfYear(724,'阳');
  assert.equal(r.jinian,31001);
  assert.ok(r.source.includes('太乙金镜式经'));
});
test('阴阳两遁起局完整',()=>{
  const a=C.juOfYear(2026,'阳'), b=C.juOfYear(2026,'阴');
  assert.equal(a.jinian,32303); assert.equal(a.zhouYu,263); assert.equal(a.ju,47);
  assert.ok(a.row&&a.row.taibiGong&&a.row.tianMu&&a.row.zhuSuan&&a.row.keMu&&a.row.keSuan&&a.row.jiShen);
  assert.ok(b.row&&b.row.taibiGong);
  assert.notEqual(a.row.taibiGong,b.row.taibiGong);
});
test('太乙独立页显示权威起局',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('TaiyiClassic')&&app.includes('金镜式经·四库本立成起局'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
