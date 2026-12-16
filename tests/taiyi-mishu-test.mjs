/** 太乙秘书逐局格局测试 */
import assert from 'node:assert/strict';
import { TaiyiMishu as M } from '../src/index.js';

let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 逐局数据完整');
test('阳阴各72局（第60局据武经总要补齐）', () => {
  assert.equal(Object.keys(M.YANG).length,72);
  assert.equal(Object.keys(M.YIN).length,72);
});
test('阳局1与金镜式经示范完全一致', () => {
  const d=M.juOf('阳',1);
  assert.equal(d.taiyiGong,1); assert.equal(d.tianMu,'武德');
  assert.equal(d.zhuSuan,7); assert.equal(d.zhuDaJiang,7); assert.equal(d.zhuCanJiang,1);
  assert.equal(d.keSuan,13); assert.equal(d.keDaJiang,3); assert.equal(d.keCanJiang,9);
  assert.equal(d.jiShen,'寅');
});
test('第60局已补齐且与太乙顺逆公式一致', () => {
  const y=M.juOf('阳',60), n=M.juOf('阴',60);
  assert.equal(y.known,true); assert.equal(y.taiyiGong,4); assert.equal(y.tianMu,'大义');
  assert.equal(y.zhuDaJiang,2); assert.equal(y.zhuCanJiang,6); assert.equal(y.keDaJiang,3); assert.equal(y.keCanJiang,9); assert.equal(y.jiShen,'卯');
  assert.equal(n.known,true); assert.equal(n.taiyiGong,6); assert.equal(n.tianMu,'大神');
  assert.equal(n.zhuDaJiang,1); assert.equal(n.zhuCanJiang,3); assert.equal(n.jiShen,'酉');
});

console.log('\n[2] 格局判定（将宫几何+原文验证）');
test('阳局1：参将囚(1宫)、客参将格(9宫对太乙1)', () => {
  const r=M.gejuOf('阳',1);
  assert.ok(r.patterns.some(p=>p.name==='参将囚'));
  assert.ok(r.patterns.some(p=>p.name==='客参将格'));
});
test('阳局11：主客大将同在4宫 → 大将关', () => {
  const r=M.gejuOf('阳',11);
  assert.ok(r.patterns.some(p=>p.name==='大将关'));
});
test('阳局17：主大将7宫=太乙7宫 → 主大将囚', () => {
  const r=M.gejuOf('阳',17);
  assert.ok(r.patterns.some(p=>p.name==='主大将囚'));
});
test('阴局9：主大将7宫=太乙7宫 → 主大将囚', () => {
  const r=M.gejuOf('阴',9);
  assert.ok(r.patterns.some(p=>p.name==='主大将囚'));
});
test('每局格局判定零异常', () => {
  for(const dun of ['阳','阴']) for(let ju=1;ju<=72;ju++){
    const r=M.gejuOf(dun,ju);
    if(r.known) assert.ok(Array.isArray(r.patterns),`${dun}${ju}`);
  }
});

console.log('\n[3] 边界');
test('无效局号返回 known:false', () => {
  assert.equal(M.gejuOf('阳',99).known,false);
});
test('边界含不构成现实决策依据', () => {
  assert.ok(M.boundaryNote().includes('不构成现实决策依据'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
