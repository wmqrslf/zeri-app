/** 新手可用性 + 详细白话判词 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PlainReading as P } from '../src/index.js';
const html=fs.readFileSync('index.html','utf8');
const app=fs.readFileSync('app.js','utf8');
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 详细白话判词覆盖全部模块');
const cases=[
  ['qimen',{dun:'阳遁',ju:2,wuBuYu:{hit:false},patterns:[]}],
  ['liuren',{siKe:['a'],sanChuan:{'初':'酉'},keShi:{name:'比用'}}],
  ['taiyi',{classic:{row:{taibiGong:9},he:{known:true,he:'和'},suan:{duoShao:{win:'主败'}}}}],
  ['liuyao',{verdict:'小吉',yongShen:{name:'妻财',verdict:'旺'}}],
  ['meihua',{verdict:'吉',tiYong:{ti:'乾',yong:'坤'}}],
  ['bazi',{ganzhi:{year:{name:'庚午'},month:{name:'辛卯'},day:{name:'辛卯'}},dayMaster:'辛'}],
  ['jinkoujue',{four:[{name:'人元',value:'甲'},{name:'星座',value:'青龙'},{name:'月将',value:'丑'},{name:'地分',value:'子'}],yongYao:{name:'月将',value:'丑'},yongRule:'二阴二阳',dongs:[]}],
  ['ziwei',{mingGong:{zhi:'卯',stars:['天府']}}],
  ['naming',{name:'李哲瑾',scores:{total:86}}],
  ['dream',{symbols:[{image:'水'}],overall:{verdict:'吉'}}],
];
test('各模块均产出「判词：…」详细白话句',()=>{
  for(const [m,d] of cases){
    const r=P.deepReading(m,d);
    assert.ok(r.known,m+' 未识别');
    assert.ok(r.statement&&r.statement.startsWith('判词：'),m+' 无详细判词');
    assert.ok(!r.statement.includes('undefined'),m+' 判词含 undefined');
  }
});
test('总览 headline 使用详细判词',()=>{
  const o=P.overview({qimen:cases[0][1],bazi:cases[5][1]});
  assert.ok(o.headline.includes('判词：'));
});
test('前端醒目展示详细判词',()=>{
  assert.ok(app.includes('r.statement ||'));
  assert.ok(app.includes('详细判词 · 前因 · 后果 · 建议'));
});
console.log('\n[2] 新手引导提示');
test('5个无提示模块已补引导',()=>{
  for(const k of ['起课并解读','起局并解读','排盘并解读','掐指一算'])
    assert.ok(html.includes('新手用法'),'缺新手用法提示');
  const hints=(html.match(/新手用法/g)||[]).length;
  assert.ok(hints>=5,'新手提示数='+hints);
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
