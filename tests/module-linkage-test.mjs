/** 全年运程联动：白话四段式 + 总览 + 归档 + 级联开关 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { NianYun } from '../src/nian-yun.js';
import { PlainReading } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

const chart={ganzhi:{year:{name:'辛未'},month:{name:'甲午'},day:{name:'丙寅'},hour:{name:'戊子'}},dayMaster:'丙',yongshen:['木'],jishen:['金']};
const r=NianYun.nianYunOf(chart,2027);

test('PlainReading.deepReading 支持 nianYun 且四段式完整',()=>{
  const rd=PlainReading.deepReading('nianYun',r);
  assert.ok(rd.known);
  assert.ok(rd.statement.includes('判词：'));
  assert.ok(rd.why.length>=3);
  assert.ok(rd.how && rd.how.includes('十二节气月'));
  assert.ok(rd.advice.length>=2);
  assert.ok(!rd.statement.includes('undefined')&&!rd.statement.includes('[object Object]'));
  assert.ok(rd.statement.includes('前因')||rd.statement.includes('判词：'));
});

test('PlainReading.overview 汇总含全年运程（13 模块）',()=>{
  const ov=PlainReading.overview({ nianYun:r, bazi:chart });
  assert.ok(ov.known);
  assert.ok(ov.readings.some(x=>x.name==='全年运程'));
  assert.ok(ov.readings.some(x=>x.name==='八字命盘'));
});

test('前端联动接线：总览/归档/级联开关',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes("nianYun:'全年运程'"), 'MODULE_LABELS');
  assert.ok(app.includes("'全年运程':'nianYun'"), 'briefKeyOf');
  assert.ok(app.includes("case '全年运程':"), 'overviewBrief');
  assert.ok(app.includes('if (ui.nianYunLast) inputs.nianYun = ui.nianYunLast;'), 'runOverview');
  assert.ok(app.includes("archiveFromReading('nianYun', r)"), '归档');
  assert.ok(app.includes('function setSelectedDate')&&app.includes('state.settings.cascadeDate'), '级联开关');
  const html=fs.readFileSync('index.html','utf8');
  assert.ok(html.includes('setCascadeDate'), '设置开关');
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
