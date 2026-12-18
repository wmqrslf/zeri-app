/** 三式独立模块：导航入口 + 视图 + 输入 + liuren 完整解读 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PlainReading as P } from '../src/index.js';
const html=fs.readFileSync('index.html','utf8');
const app=fs.readFileSync('app.js','utf8');
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 三式独立视图');
for(const v of ['liuren','qimen','taiyi']){
  test(v+' 有导航入口与独立视图',()=>{
    assert.ok(html.includes(`data-go="${v}"`),v+' 导航入口');
    assert.ok(html.includes(`id="view-${v}"`),v+' 视图');
    assert.ok(html.includes(`id="${v}Date"`),v+' 日期输入');
    assert.ok(html.includes(`id="run${v[0].toUpperCase()+v.slice(1)}Standalone"`),v+' 起局按钮');
  });
}
console.log('\n[2] 前端绑定');
test('三式起局函数已绑定',()=>{
  for(const v of ['liuren','qimen','taiyi']) assert.ok(app.includes(`run${v[0].toUpperCase()+v.slice(1)}Standalone`),v);
});
console.log('\n[3] 六壬完整解读');
test('liuren deepReading 四段式',()=>{
  const r=P.deepReading('liuren',{
    siKe:['课一','课二','课三','课四'],
    keShi:{name:'元首',verdict:'吉',note:'一上克下为用'},
    sanChuan:{'初':'子','中':'卯','末':'午'},
    yuejiang:{jiang:'寅'},
    summary:'测试课'
  });
  assert.ok(r.known);
  assert.ok(r.why.some(x=>x.includes('元首')));
  assert.ok(r.why.some(x=>x.includes('三传')));
  assert.ok(r.how.length>0&&r.advice.length>0);
});
test('无课式返回 known:false',()=>{
  assert.equal(P.deepReading('liuren',{}).known,false);
});

console.log('\n[4] 八字命盘独立页');
test('bazi 导航/视图/输入/按钮',()=>{
  assert.ok(html.includes('data-go="bazi"'));
  assert.ok(html.includes('id="view-bazi"'));
  assert.ok(html.includes('id="baziDate"'));
  assert.ok(app.includes('runBaziStandalone'));
});
test('bazi deepReading 四段式',()=>{
  const r=P.deepReading('bazi',{
    ganzhi:{year:{name:'庚午'},month:{name:'壬午'},day:{name:'辛卯'},hour:{name:'壬辰'}},
    dayMaster:'辛',monthEl:'火',deLing:'失令',yongshen:['土','金'],
    daYun:[{},{},{},{}],naYin:'路旁土'
  });
  assert.ok(r.known);
  assert.ok(r.why.some(x=>x.includes('四柱')));
  assert.ok(r.why.some(x=>x.includes('喜用')));
  assert.ok(r.advice.length>=2);
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
