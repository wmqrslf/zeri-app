/** 候选日卡片与白话层显示协纪月神日神（不计分） */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PlainReading as P } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('候选日白话解释月神日神吉凶',()=>{
  const r=P.deepReading('day',{date:'2026-12-28',grade:'凶',score:40,monthSha:[{name:'四废',auspicious:'凶'},{name:'天恩',auspicious:'吉'}]});
  assert.ok(r.why.some(x=>x.includes('犯凶')&&x.includes('四废')&&x.includes('未计入分数')));
  assert.ok(r.why.some(x=>x.includes('得吉')&&x.includes('天恩')));
});
test('前端候选卡与样式已接',()=>{
  const app=fs.readFileSync('app.js','utf8'),css=fs.readFileSync('styles.css','utf8');
  assert.ok(app.includes('function monthShaBrief'));
  assert.ok(app.includes('monthShaBrief(r.info)'));
  assert.ok(app.includes('r.monthSha = mr.hits'));
  assert.ok(css.includes('.result-card__monthsha'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
