/** 太乙统宗宝鉴系岁计/月计验证（《统宗宝鉴》卷一 +《集成》688卷实算例） */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TaiyiYueji as TJ } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('集成688岁计实算例：天启四年第五壬子元十三局兑宫',()=>{
  const s=TJ.tongZongOf(1624);
  assert.equal(s.jinian,10155541);
  assert.equal(s.r360,301);            // 原文「余三百零一算」
  assert.equal(s.yuanIdx,4);           // 第五元
  assert.equal(s.yuanName,'壬子');
  assert.equal(s.ju,13);               // 「十三局」
  assert.equal(s.gong,6); assert.equal(s.gua,'兑'); // 「太乙入兑宫」
});

test('集成688月计实算例：天启四年正月丙寅第一甲子元三局乾一宫',()=>{
  const m=TJ.tongZongOf(1624,1);
  assert.equal(m.shiJi,121866483);     // (10155541−1)×12+3
  assert.equal(m.r360,3);              // 「除尽无余，另加三数」
  assert.equal(m.yuanIdx,0); assert.equal(m.yuanName,'甲子');
  assert.equal(m.ju,3); assert.equal(m.gong,1); assert.equal(m.gua,'乾');
  assert.equal(m.dun,'阳遁');
});

test('月计立成：乙丑月二局乾宫（集成逐月立成）',()=>{
  const m=TJ.tongZongOf(1624,12);
  assert.equal(m.ju,2); assert.equal(m.gong,1);
  const m11=TJ.tongZongOf(1623,11);    // 天启三年十一月（癸亥月）：除尽无余→局?原文「至十月癸亥止除尽」→十一月为第1数
  assert.ok(m11.known);
});

test('月序映射：天正十一月起（11月→1、12月→2、正月→3）',()=>{
  assert.equal(TJ.yueXuOf(11),1);
  assert.equal(TJ.yueXuOf(12),2);
  assert.equal(TJ.yueXuOf(1),3);
  assert.equal(TJ.yueXuOf(10),12);
});

test('集成688日计实算例：天启三年十一月初八甲子日第三戊子元三十七局兑六宫',()=>{
  const r=TJ.riJiOf(1623,12,29);
  assert.ok(r.known);
  assert.equal(r.shiJiRi,438301);
  assert.equal(r.r360,181);            // 原文「余一百八十一算」
  assert.equal(r.yuanIdx,2); assert.equal(r.yuanName,'戊子'); // 第三戊子元
  assert.equal(r.ju,37);               // 「三十七局」
  assert.equal(r.gongStep,13);         // 宫法「剩十三」
  assert.equal(r.gong,6); assert.equal(r.gua,'兑'); // 兑六宫
  assert.equal(r.riGanZhi,'甲子');     // 初八甲子日
});

test('前端接入与溯源文档',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('TaiyiYueji')&&app.includes('月计·统宗宝鉴系')&&app.includes('日计·统宗宝鉴系'));
  const sw=fs.readFileSync('sw.js','utf8');
  assert.ok(sw.includes('./src/taiyi-yueji.js'), 'sw.js 必须收录 taiyi-yueji.js');
  assert.ok(fs.readdirSync('docs/协纪原文',{recursive:true}).some(f=>f.includes('太乙统宗宝鉴-月计纪元局法')));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
