/** 六爻结果页去重、建议醒目、首行详细判词 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Liuyao, PlainReading as P } from '../src/index.js';
const app=fs.readFileSync('app.js','utf8');
const css=fs.readFileSync('styles.css','utf8');
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('首行判词用详细 statement，不塞技术长文',()=>{
  assert.ok(app.includes("prependVerdictLine(box, p.verdict, null, null, statementOf('liuyao', p))"));
  const p=Liuyao.cast({question:'求财',date:'2026-12-30',lines:[6,7,8,9,8,7]});
  const r=P.deepReading('liuyao',p);
  assert.ok(r.statement.startsWith('判词：')&&r.advice.length);
});
test('白话解卦重复区块已移除，建议单独醒目',()=>{
  assert.ok(!app.includes('liuyaoInterpretBtn'));
  assert.ok(!app.includes('interpretHtml'));
  assert.ok(app.includes('ly-advice'));
  assert.ok(css.includes('.ly-advice'));
});
test('未填事项文案友好',()=>{
  const p=Liuyao.cast({question:'',date:'2026-12-30',lines:[6,7,8,9,8,7]});
  assert.ok(!String(p.detail.text).includes('（未填所问事项）'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
