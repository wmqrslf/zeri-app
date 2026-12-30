/** 每个结果页第一行必须是详细白话判词（判词+前因+后果），不重复 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PlainReading as P } from '../src/index.js';
const app=fs.readFileSync('app.js','utf8');
const css=fs.readFileSync('styles.css','utf8');
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('prependVerdictLine 输出详细判词而非极简断语',()=>{
  const s=P.deepReading('liuyao',{verdict:'小吉',yongShen:{name:'妻财',verdict:'旺'}}).statement;
  assert.ok(s.includes('判词：')&&s.includes('妻财')&&s.includes('顺遂'));
  assert.ok(app.includes('verdict-line__statement'));
  assert.ok(css.includes('.verdict-line__statement'));
});
test('6处调用均传 statement 且 embedded 解读不重复',()=>{
  const calls=[...app.matchAll(/prependVerdictLine\((?!function)[^\n]*statementOf\([^)]*\)/g)];
  assert.equal(calls.length,6,'传statement的调用数='+calls.length);
  assert.equal((app.match(/deepReadingHtml\([^,]+,[^,]+, false\)/g)||[]).length,5);
});
test('statementOf 辅助函数存在',()=>{
  assert.ok(app.includes('function statementOf(module, input)'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
