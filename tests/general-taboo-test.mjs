/** 通用禁忌测试：node tests/general-taboo-test.mjs */
import assert from 'node:assert/strict';
import { GeneralTaboo } from '../src/index.js';

let pass = 0, fail = 0;
const test = (n, f) => { try { f(); console.log('  ✓ ' + n); pass++; } catch (e) { console.log('  ✗ ' + n + ' → ' + e.message); fail++; } };

console.log('\n[1] 通用禁忌');
test('反支/上朔/人神所在', () => {
  const r = GeneralTaboo.evaluate(2024, 6, 21);
  console.log('   ', r.summary);
  assert.equal(r.items.length, 7);
  assert.ok(r.items.every((x) => x.name && x.source));
  assert.ok(r.hits && Array.isArray(r.hits));
});
test('刊误校订 5 条', () => {
  console.log('    刊误', GeneralTaboo.CORRECTIONS.map((c) => c.item).join('、'));
  assert.equal(GeneralTaboo.CORRECTIONS.length, 5);
  assert.ok(GeneralTaboo.CORRECTIONS.every((c) => c.error && c.ourStance && c.source));
});

console.log('\n[2] 边界');
test('boundaryNote 含文化/待考', () => {
  assert.ok(GeneralTaboo.boundaryNote().includes('文化'));
  assert.ok(GeneralTaboo.boundaryNote().includes('待考'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail ? 1 : 0);
