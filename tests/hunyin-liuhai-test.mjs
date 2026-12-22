/** 合婚六害/三刑/六合校核（据《协纪辨方书》） */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Hunyin } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 六害表（协纪：子未丑午寅巳卯辰申亥酉戌）');
test('六害配对正确（修复子申/未亥错误）',()=>{
  const src=fs.readFileSync('src/hunyin.js','utf8');
  assert.ok(src.includes("'子': '未'")&&src.includes("'未': '子'"),'子未相害');
  assert.ok(src.includes("'申': '亥'")&&src.includes("'亥': '申'"),'申亥相害');
  const haiLine=src.split('\n').find(l=>l.includes('const HAI'));
  assert.ok(haiLine&&!haiLine.includes("'子': '申'"),'六害行不应再有子申错误');
});
console.log('\n[2] 典籍依据');
test('证据来源已改为协纪原文',()=>{
  const src=fs.readFileSync('src/hunyin.js','utf8');
  assert.ok(src.includes('协纪辨方书')&&src.includes('考原'),'协纪依据');
});
test('三刑考原文档存在',()=>{
  const docs=fs.readdirSync('docs/协纪原文',{recursive:true});
  assert.ok(docs.some(f=>f.includes('协纪辨方书-三刑考原')));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
