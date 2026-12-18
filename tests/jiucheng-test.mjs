/** 卷九立成测算测试：node tests/jiucheng-test.mjs */
import assert from 'node:assert/strict';
import { GeneralTaboo } from '../src/index.js';

let pass = 0, fail = 0;
const test = (n, f) => { try { f(); console.log('  ✓ ' + n); pass++; } catch (e) { console.log('  ✗ ' + n + ' → ' + e.message); fail++; } };

console.log('\n[1] 上朔校正（卷九精确表）');
test('甲年上朔为癸亥日', () => {
  const r = GeneralTaboo.shangShuo(2024, 2, 29); // 2024甲辰年 2/29 癸亥
  console.log('    2024-2-29', r.target, r.isHit);
  assert.equal(r.target, '癸亥');
  assert.equal(r.isHit, true);
  assert.ok(r.source.includes('卷九'));
});
test('非上朔日不命中', () => {
  assert.equal(GeneralTaboo.shangShuo(2024, 2, 28).isHit, false);
});

console.log('\n[2] 气往亡');
test('立春后七日命中', () => {
  const r = GeneralTaboo.qiWangWang(2024, 2, 11);
  console.log('    2024-2-11', r.term, r.afterDays + '日', r.isHit);
  assert.equal(r.isHit, true);
  assert.equal(r.term, '立春');
  assert.equal(r.afterDays, 7);
  assert.equal(GeneralTaboo.qiWangWang(2024, 2, 12).isHit, false);
});
test('evaluate 含4项（含气往亡）', () => {
  const r = GeneralTaboo.evaluate(2024, 2, 11);
  assert.equal(r.items.length, 7);
  assert.ok(r.summary.includes('气往亡'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail ? 1 : 0);
