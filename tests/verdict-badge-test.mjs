/** 统一判词层：所有模块都有明确 verdict + 徽章 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PlainReading as P, Qimen, Taiyi, Naming } from '../src/index.js';
const J=f=>JSON.parse(fs.readFileSync('data/'+f,'utf8'));
Qimen.loadTables(J('qimen-tables.json'));
Taiyi.loadTables(J('taiyi-tables.json'));
Naming.loadTables(J('naming-tables.json'));
Naming.mergeKangxiStrokes(J('kangxi-strokes.json'));
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

const readings=[
  ['奇门',P.qimenReading(Qimen.paiPan({year:2026,month:12,day:23,hour:8,termName:'冬至'}))],
  ['太乙',P.taiyiReading(Taiyi.paipan({year:2026,month:12,day:23,hour:8}))],
  ['起名',P.namingReading(Naming.analyzeName({surname:'王',givenName:'哲瑾',chart:{yongshen:['火']}}))],
  ['合婚',P.hunyinReading({totalScore:82,grade:'吉',items:[{verdict:'吉'}]})],
  ['候选卡',P.resultCardReading({grade:'吉',score:82,packResults:[{verdict:'吉'}]})],
  ['喜用',P.yongshenReading({yongshen:['火']})],
];
console.log('\n[1] 所有 reading 都有明确 verdict');
for(const [name,r] of readings){
  test(name+' 有 verdict+kind+徽章',()=>{
    assert.ok(r.verdict,name+' 缺 verdict');
    assert.ok(['good','caution','bad','neutral'].includes(r.verdictKind),name+' kind 非法');
    const html=P.verdictBadge(r);
    assert.ok(html.includes('verdict-badge')&&html.includes(r.verdict));
  });
}
console.log('\n[2] verdict 与 tone 语义一致');
for(const [name,r] of readings){
  test(name+' 语义一致',()=>{
    if(r.tone==='偏谨慎'||r.tone==='谨慎') assert.ok(r.verdictKind==='caution'||r.verdictKind==='bad',name+' 谨慎却 '+(r.verdictKind));
    if(r.tone==='吉'||r.tone==='偏进') assert.ok(r.verdictKind==='good',name+' 吉却 '+(r.verdictKind));
  });
}
console.log('\n[3] 徽章边界');
test('known:false 不出徽章',()=>{assert.equal(P.verdictBadge({known:false}),'');});
test('无 verdict 不出徽章',()=>{assert.equal(P.verdictBadge({known:true,headline:'x'}),'');});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
