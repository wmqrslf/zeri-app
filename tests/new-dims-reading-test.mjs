/** 新接入维度进完整解读白话层 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PlainReading as P } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('八字调候进白话',()=>{
  const r=P.deepReading('bazi',{ganzhi:{year:{name:'庚午'},month:{name:'辛卯'},day:{name:'辛卯'}},dayMaster:'辛',tiaohou:{known:true,yongshen:['壬','甲'],note:'调候壬甲'}});
  assert.ok(r.why.some(x=>x.includes('调候要用')));
});
test('六爻应期进白话',()=>{
  const r=P.deepReading('liuyao',{verdict:'吉',yingqi:{known:true,rules:[{name:'动而逢合逢值',zhi:['辰','酉']}]}});
  assert.ok(r.why.some(x=>x.includes('应期')));
});
test('梅花卦气进白话',()=>{
  const r=P.deepReading('meihua',{verdict:'吉',qiYingqi:{known:true,items:[{layer:'用卦',gu:'坤',relation:'生体',speed:'即应'}]}});
  assert.ok(r.why.some(x=>x.includes('卦气应期')));
});
test('紫微辅星进白话',()=>{
  const r=P.deepReading('ziwei',{mingGong:{zhi:'卯',stars:['天府']},auxStars:{'天马':{zhi:'申'}}});
  assert.ok(r.why.some(x=>x.includes('辅佐煞化星')&&x.includes('天马')));
});
test('太乙主客相关进白话',()=>{
  const r=P.deepReading('taiyi',{classic:{row:{taibiGong:9},zhuke:{neiWai:{known:true,note:'天外宫助于客'}}}});
  assert.ok(r.why.some(x=>x.includes('内外宫')));
});
test('前端挂载顺序正确',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('chart.tiaohou = th'));
  assert.ok(app.includes('p.yingqi = yq'));
  assert.ok(app.includes('r.qiYingqi = q'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
