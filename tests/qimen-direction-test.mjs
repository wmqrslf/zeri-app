/** 奇门方位综合研判 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { QimenDirection as D, Qimen, PlainReading as P } from '../src/index.js';
Qimen.loadTables(JSON.parse(fs.readFileSync('data/qimen-tables.json','utf8')));
const sg=JSON.parse(fs.readFileSync('data/qimen-shigan.json','utf8'));
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};
const pan=Qimen.paiPan({year:2026,month:12,day:23,hour:8,termName:'冬至'});

console.log('\n[1] 方位研判');
test('九宫综合，含最佳/最忌',()=>{
  const r=D.judgeDirections(pan,sg);
  assert.ok(r.known&&r.list.length===8);
  assert.ok(r.best&&r.worst&&r.best.score>r.worst.score);
  assert.ok(r.summary.includes('最佳')||r.summary.includes('为佳'));
});
test('每宫理由含四维依据',()=>{
  const r=D.judgeDirections(pan,sg);
  for(const x of r.list){ assert.ok(x.reason.includes('门')&&x.grade&&x.advice, '第'+x.gong+'宫信息不全'); }
});
console.log('\n[2] 白话与前端');
test('白话层读方位研判',()=>{
  const r=P.deepReading('qimen',{dun:'阳',ju:2,patterns:[],directionSummary:'本盘方位以西北为佳'});
  assert.ok(r.why.some(x=>x.includes('方位')));
});
test('前端已接',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('QimenDirection.judgeDirections')&&app.includes('directionHtml'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
