/** 太乙卷四内外宫与主客相关测试 */
import assert from 'node:assert/strict';
import { TaiyiZhuke as Z } from '../src/index.js';

let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 卷四内外宫');
test('一/八/三/四宫地内助主', () => {
  for(const g of [1,8,3,4]){
    const r=Z.neiWaiGong(g);
    assert.equal(r.type,'地内宫');
    assert.equal(r.aid,'主');
  }
});
test('九/二/七/六宫天外助客', () => {
  for(const g of [9,2,7,6]){
    const r=Z.neiWaiGong(g);
    assert.equal(r.type,'天外宫');
    assert.equal(r.aid,'客');
  }
});
test('中五无效', () => {
  assert.equal(Z.neiWaiGong(5).known,false);
});

console.log('\n[2] 卷四主客相关原文例');
test('太簇(金)天目 vs 高丛(木)地目 → 客关得主，客胜', () => {
  assert.equal(Z.shenElement('太簇'),'金');
  assert.equal(Z.shenElement('高丛'),'木');
  const r=Z.xiangGuan({tianMu:'太簇',diMu:'高丛'});
  assert.equal(r.known,true);
  assert.equal(r.win,'客');
  assert.ok(r.note.includes('客关得主'));
});
test('地主(水)天目 vs 阴主(土)地目 → 主关得客，主胜', () => {
  assert.equal(Z.shenElement('地主'),'水');
  assert.equal(Z.shenElement('阴主'),'土');
  const r=Z.xiangGuan({tianMu:'地主',diMu:'阴主'});
  assert.equal(r.win,'主');
  assert.ok(r.note.includes('主关得客'));
});
test('比和不分胜负', () => {
  const r=Z.xiangGuan({tianMu:'高丛',diMu:'吕申'}); // 木 vs 木
  assert.equal(r.win,'未分');
});

console.log('\n[3] 容错与边界');
test('无效神名返回 known:false', () => {
  assert.equal(Z.xiangGuan({tianMu:'X',diMu:'高丛'}).known,false);
});
test('边界含卷四五待考与不构成现实决策依据', () => {
  const b=Z.boundaryNote();
  assert.ok(b.includes('待考') && b.includes('不构成现实决策依据'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
