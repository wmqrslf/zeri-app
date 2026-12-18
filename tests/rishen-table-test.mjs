/** 卷九日神干支精表测试：node tests/rishen-table-test.mjs */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { RishenTable, GeneralTaboo } from '../src/index.js';

const data = JSON.parse(fs.readFileSync(new URL('../data/rishen-tables.json', import.meta.url)));
RishenTable.loadData(data);
let pass = 0, fail = 0;
const test = (n, f) => { try { f(); console.log('  ✓ ' + n); pass++; } catch (e) { console.log('  ✗ ' + n + ' → ' + e.message); fail++; } };

console.log('\n[1] 精表数据');
test('13 个日类干支照录', () => {
  const keys = Object.keys(data).filter((k) => !k.startsWith('_'));
  console.log('    日类', keys.length, keys.join('、'));
  assert.equal(keys.length, 13);
  assert.ok(data['鸣吠'].list.includes('甲午'));
  assert.ok(data['八专'].list.includes('甲寅'));
});

console.log('\n[2] 日神分类');
test('classify 甲午含鸣吠/宝日', () => {
  const c = RishenTable.classify('甲午', data);
  console.log('    甲午', c.map((x) => x.type).join('、'));
  assert.ok(c.some((x) => x.type === '鸣吠'));
  assert.ok(c.some((x) => x.type === '宝日'));
});
test('evaluate 癸亥命中专日/无禄', () => {
  const r = RishenTable.evaluate(2024, 2, 29, data);
  console.log('    2024-2-29', r.dayName, r.classes.map((x) => x.type).join('、'));
  assert.equal(r.dayName, '癸亥');
  assert.ok(r.classes.some((x) => x.type === '专日'));
  assert.ok(r.classes.some((x) => x.type === '无禄'));
});
test('安葬宜鸣吠', () => {
  const r = RishenTable.mingfeiSuitability('甲午', '安葬', data);
  assert.equal(r.suitable, true);
  assert.ok(RishenTable.mingfeiSuitability('甲寅', '嫁娶', data).suitable === false);
});

console.log('\n[3] 长星短星与九丑');
test('长星/九丑命中', () => {
  const cx = GeneralTaboo.changxingDuanxing(1, 7);
  console.log('    正月初七', cx.which, cx.isHit);
  assert.equal(cx.isHit, true);
  assert.equal(cx.which, '长星');
  assert.ok(GeneralTaboo.jiuChou(2024, 5, 6).source.includes('卷九'));
});
test('evaluate items 6项含长星/九丑', () => {
  const r = GeneralTaboo.evaluate(2024, 1, 7);
  assert.equal(r.items.length, 7);
  assert.ok(r.items.some((x) => x.name === '长星'));
  assert.ok(r.items.some((x) => x.name === '九丑'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail ? 1 : 0);
