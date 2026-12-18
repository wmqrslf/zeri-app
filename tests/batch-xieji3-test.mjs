/** 协纪第三轮测试：日游神/时辰精表/通用禁忌：node tests/batch-xieji3-test.mjs */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Youshen, HourTable, GeneralTaboo, ZR } from '../src/index.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL('../data/' + p, import.meta.url)));
HourTable.loadData(read('hour-table.json'));
let pass = 0, fail = 0;
const test = (n, f) => { try { f(); console.log('  ✓ ' + n); pass++; } catch (e) { console.log('  ✗ ' + n + ' → ' + e.message); fail++; } };

console.log('\n[1] 日游神/鹤神');
test('出游方位与避忌', () => {
  const idx = Youshen.dayGzIndex(2025, 8, 8);
  const r = Youshen.riyouPosition(idx);
  const h = Youshen.heshenPosition(idx);
  const adv = Youshen.avoidAdvice(r, '安床');
  console.log('    甲子序号', idx, '日游', r.location, r.modern, '| 鹤神', h.location, h.modern);
  assert.ok(['在室', '出游'].includes(r.location) && ['在室', '出游'].includes(h.location));
  assert.ok(r.fang && r.source && h.fang && h.source);
  assert.ok(adv.avoid && adv.source);
});

console.log('\n[2] 时辰宜忌精表');
test('五鼠遁与时辰评估', () => {
  const d = ZR.fromSolar(2024, 5, 1);
  const r = HourTable.bestHours(d, '嫁娶', read('hour-table.json'));
  console.log('    12时辰', r.all.length, '最佳', r.best.map((x) => `${x.ganZhi}:${x.score}`).join('、'));
  assert.equal(r.all.length, 12);
  assert.equal(r.best.length, 3);
  assert.equal(r.avoid.length, 3);
  assert.ok(r.all.every((x) => x.score >= 0 && x.score <= 100 && x.reasons.every((y) => y.source)));
});
test('五鼠遁正确', () => {
  assert.equal(HourTable.hourGanzhi(0, 0), '甲子'); // 甲日子时
  assert.equal(HourTable.hourGanzhi(1, 0), '丙子'); // 乙日子时
});

console.log('\n[3] 通用禁忌与刊误');
test('反支/上朔/人神+刊误5条', () => {
  const r = GeneralTaboo.evaluate(2024, 6, 21);
  console.log('   ', r.summary, '| 刊误', r.corrections.length);
  assert.equal(r.items.length, 7);
  assert.equal(r.corrections.length, 5);
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail ? 1 : 0);
