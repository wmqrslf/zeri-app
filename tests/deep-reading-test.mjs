/** 完整解读：断语 + 前因 + 后果 + 建设性建议 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PlainReading as P, Qimen, Taiyi, Liuyao, Meihua, Naming } from '../src/index.js';
const J=f=>JSON.parse(fs.readFileSync('data/'+f,'utf8'));
Qimen.loadTables(J('qimen-tables.json')); Taiyi.loadTables(J('taiyi-tables.json'));
Naming.loadTables(J('naming-tables.json')); Naming.mergeKangxiStrokes(J('kangxi-strokes.json'));
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

const cases=[
 ['奇门',P.deepReading('qimen',Qimen.paiPan({year:2026,month:12,day:23,hour:8,termName:'冬至'}))],
 ['太乙',P.deepReading('taiyi',Taiyi.paipan({year:2026,month:12,day:23,hour:8}))],
 ['六爻',P.deepReading('liuyao',Liuyao.cast({question:'求财',date:'2026-12-23',lines:[6,7,8,9,8,7]}))],
 ['梅花',P.deepReading('meihua',Meihua.cast({date:'2026-12-23',num:12}))],
 ['起名',P.deepReading('naming',Naming.analyzeName({surname:'李',givenName:'哲瑾',chart:{yongshen:['火']}}))],
 ['合婚',P.deepReading('hunyin',{totalScore:55,grade:'平',items:[{title:'生肖',verdict:'凶'},{title:'纳音',verdict:'吉'}]})],
];

console.log('\n[1] 四段式结构完整');
for(const [n,r] of cases){
  test(n+' 有断语/前因/后果/建议',()=>{
    assert.ok(r.known,n+' 未识别');
    assert.ok(r.verdict,n+' 缺断语');
    assert.ok(Array.isArray(r.why)&&r.why.length>0,n+' 缺前因');
    assert.ok(r.how&&r.how.length>0,n+' 缺后果');
    assert.ok(Array.isArray(r.advice)&&r.advice.length>0,n+' 缺建议');
  });
}

console.log('\n[2] 太乙主败/主胜口径一致');
test('主败(客胜)判为进取，与算数说明一致',()=>{
  const p=Taiyi.paipan({year:2026,month:12,day:23,hour:8});
  const r=P.deepReading('taiyi',p);
  const win=p.classic.suan.duoShao.win;
  if(win==='主败') assert.equal(r.verdict,'宜主动进取');
  if(win==='主胜') assert.equal(r.verdict,'宜稳守');
  assert.ok(r.why.some(x=>x.includes('算数多少')),'应说明算数依据');
});

console.log('\n[3] 建议具体可操作');
test('建议不是空话套话',()=>{
  for(const [n,r] of cases){
    for(const a of r.advice) assert.ok(a.length>=6,n+' 建议过短: '+a);
  }
});
test('无输入返回 known:false',()=>{
  const r=P.deepReading('qimen',null);
  assert.equal(r.known,false);
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
