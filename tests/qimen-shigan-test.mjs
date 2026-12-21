/** 奇门十干克应：81格查表 + 九宫格局 + 前端接入 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { QimenShigan as S, Qimen, PlainReading as P } from '../src/index.js';
const tbl=JSON.parse(fs.readFileSync('data/qimen-shigan.json','utf8'));
Qimen.loadTables(JSON.parse(fs.readFileSync('data/qimen-tables.json','utf8')));
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 81格数据');
test('81格齐全，关键格局对',()=>{
  assert.equal(Object.keys(tbl.geju).length,81);
  assert.equal(tbl.geju['戊丙'].name,'青龙返首');
  assert.equal(tbl.geju['庚丙'].name,'太白入荧');
  assert.equal(tbl.geju['丙戊'].name,'飞鸟跌穴');
});
test('Excel校正格（与OCR表格一致）',()=>{
  assert.equal(tbl.geju['乙壬'].name,'日奇入天罗');
  assert.equal(tbl.geju['庚丁'].name,'亭亭之格');
  assert.equal(tbl.geju['丁庚'].name,'星奇受阻');
  assert.equal(tbl.geju['壬壬'].text.includes('内事索索'),true);
  assert.equal(tbl.geju['癸壬'].name,'复见腾蛇');
  assert.equal(tbl.geju['壬癸'].name,'幼女奸淫');
});
console.log('\n[2] 单宫查表');
test('按天盘+地盘查格局',()=>{
  const pan=Qimen.paiPan({year:2026,month:12,day:23,hour:8,termName:'冬至'});
  const r=S.gongGeju(pan,tbl,1);
  assert.ok(r.known&&r.key==='戊丙'&&r.name==='青龙返首');
});
test('中宫无干从略',()=>{
  const pan=Qimen.paiPan({year:2026,month:12,day:23,hour:8,termName:'冬至'});
  assert.equal(S.gongGeju(pan,tbl,5).known,false);
});
console.log('\n[3] 九宫格局');
test('全盘格局概要',()=>{
  const pan=Qimen.paiPan({year:2026,month:12,day:23,hour:8,termName:'冬至'});
  const r=S.shiGanKeYing(pan,tbl);
  assert.ok(r.known&&r.list.length===8);
  assert.ok(r.summary.includes('九宫格局')&&r.summary.includes('吉象'));
});
console.log('\n[4] 白话与前端');
test('白话层读格局概要',()=>{
  const r=P.deepReading('qimen',{dun:'阳',ju:2,patterns:[],shiganSummary:'九宫格局：第1宫青龙返首'});
  assert.ok(r.why.some(x=>x.includes('九宫格局')));
});
test('前端加载与显示已接',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('qimen-shigan.json')&&app.includes('DATA.qimenShigan'));
  assert.ok(app.includes('QimenShigan.shiGanKeYing'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
