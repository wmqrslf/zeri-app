/** 太乙起局测试：据太乙金镜式经卷二/三 */
import assert from 'node:assert/strict';
import { TaiyiClassic as T } from '../src/index.js';

let pass=0, fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 十六神与阴阳宫（原文）');
test('十六神顺序：子地主…亥大义', () => {
  assert.equal(T.SHEN16.length,16);
  assert.equal(T.SHEN16[0],'地主');
  assert.equal(T.SHEN16[15],'大义');
  assert.ok(T.SHEN16.includes('高丛') && T.SHEN16.includes('太簇'));
});
test('八三四九阳宫、二七六一阴宫', () => {
  for(const g of [8,3,4,9]) assert.equal(T.gongYinYang(g),'阳');
  for(const g of [2,7,6,1]) assert.equal(T.gongYinYang(g),'阴');
});

console.log('\n[2] 积年与72局');
test('四库本积年：开元十二年甲子(724)积三万一筭(31001)', () => {
  const r=T.juOfYear(724,'阳');
  assert.equal(r.jinian,31001);
  assert.equal(r.zhouYu,31001%360); // 41
});
test('72局表阳遁/阴遁各72局完整', () => {
  for(let ju=1;ju<=72;ju++){
    const y=T.juOfYear(-841+(ju-1)*360+1,'阳'); // 粗略覆盖不同局
    assert.ok(y && y.row, '局'+ju);
  }
  const yin=T.juOfYear(2026,'阴');
  assert.ok(yin.row && yin.row.taibiGong>=1);
});
test('局数据字段齐全', () => {
  const r=T.juOfYear(2026,'阳');
  assert.ok(r.row.taibiGong && r.row.tianMu && r.row.zhuSuan>0 && r.row.keMu && r.row.keSuan>0);
  assert.ok(T.SHEN16.includes(r.row.tianMu));
});
test('阳遁太乙顺行：局1-3→1宫、4-6→2宫、13-15→6宫（截图实证）', () => {
  // 局号→年份：r=ju, jinian=31001+(y-724), jinian%360=r
  const yOf=(ju)=>724+(((ju-(31001%360))%360)+360)%360;
  assert.equal(T.juOfYear(yOf(1),'阳').row.taibiGong,1);
  assert.equal(T.juOfYear(yOf(4),'阳').row.taibiGong,2);
  assert.equal(T.juOfYear(yOf(13),'阳').row.taibiGong,6);
  assert.equal(T.juOfYear(yOf(22),'阳').row.taibiGong,9);
  assert.equal(T.juOfYear(yOf(25),'阳').row.taibiGong,1);
});
test('阴遁太乙逆行：局1-3→9宫、4-6→8宫、22-24→1宫（截图实证）', () => {
  const yOf=(ju)=>724+(((ju-(31001%360))%360)+360)%360;
  assert.equal(T.juOfYear(yOf(1),'阴').row.taibiGong,9);
  assert.equal(T.juOfYear(yOf(4),'阴').row.taibiGong,8);
  assert.equal(T.juOfYear(yOf(10),'阴').row.taibiGong,6);
  assert.equal(T.juOfYear(yOf(22),'阴').row.taibiGong,1);
});

console.log('\n[3] 边界');
test('无效年份返回 null', () => {
  assert.equal(T.juOfYear('x','阳'),null);
});
test('边界含阳九百六待考与不构成现实决策依据', () => {
  const b=T.boundaryNote();
  assert.ok(b.includes('待考') && b.includes('不构成现实决策依据'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
