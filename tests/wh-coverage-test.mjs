/** 白话覆盖：各引擎关键维度都进完整解读 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PlainReading as P, Qimen, Taiyi, Liuyao, Meihua, Naming } from '../src/index.js';
const J=f=>JSON.parse(fs.readFileSync('data/'+f,'utf8'));
Qimen.loadTables(J('qimen-tables.json')); Taiyi.loadTables(J('taiyi-tables.json'));
Naming.loadTables(J('naming-tables.json')); Naming.mergeKangxiStrokes(J('kangxi-strokes.json'));
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 奇门：格局吉凶与吉方');
test('格局分吉格凶格并列出名称',()=>{
  const r=P.deepReading('qimen',Qimen.paiPan({year:2026,month:12,day:23,hour:8,termName:'冬至'}));
  assert.ok(r.why.some(x=>x.includes('吉格')&&x.includes('凶格')));
  assert.ok(r.why.some(x=>x.includes('吉门')));
});
console.log('\n[2] 太乙：算值/宫位/秘书/五音');
test('主客算值与秘书格局进白话',()=>{
  const r=P.deepReading('taiyi',Taiyi.paipan({year:2026,month:12,day:23,hour:8}));
  assert.ok(r.why.some(x=>x.includes('主算')&&x.includes('客算')));
  assert.ok(r.why.some(x=>x.includes('太乙落')));
  assert.ok(r.why.some(x=>x.includes('太乙秘书')));
  assert.ok(r.why.some(x=>x.includes('五音')));
});
console.log('\n[3] 六爻：起承转合');
test('timeline 进白话',()=>{
  const r=P.deepReading('liuyao',Liuyao.cast({question:'求财',date:'2026-12-23',lines:[6,7,8,9,8,7]}));
  assert.ok(r.why.some(x=>x.includes('起承转合')));
});
console.log('\n[4] 梅花：互卦变卦');
test('互卦变卦进白话',()=>{
  const r=P.deepReading('meihua',Meihua.cast({date:'2026-12-23',num:12}));
  assert.ok(r.why.some(x=>x.includes('互卦')&&x.includes('变卦')));
});
console.log('\n[5] 起名：分数/三才/音义');
test('五格分数与三才音义进白话',()=>{
  const r=P.deepReading('naming',Naming.analyzeName({surname:'李',givenName:'哲瑾',chart:{yongshen:['火']}}));
  assert.ok(r.why.some(x=>x.includes('五格')&&x.includes('综合')));
  assert.ok(r.why.some(x=>x.includes('三才')));
  assert.ok(r.why.some(x=>x.includes('音韵')));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
