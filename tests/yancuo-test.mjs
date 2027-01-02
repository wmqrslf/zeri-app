/** 厌建阳错/阴错推演测试：node tests/yancuo-test.mjs
 *  基准：《协纪辨方书》卷四·义例二起例 + 原文逐月列表（12 月，见点校本）。
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Yancuo, Yanjian } from '../src/index.js';

let pass = 0, fail = 0;
const test = (n, f) => { try { f(); console.log('  ✓ ' + n); pass++; } catch (e) { console.log('  ✗ ' + n + ' → ' + e.message); fail++; } };

console.log('\n[1] 阳建/阴建起例');
test('阳建正月寅顺行、阴建（月厌）正月戌逆行', () => {
  assert.equal(Yancuo.yangJian(1), '寅');
  assert.equal(Yancuo.yangJian(2), '卯');
  assert.equal(Yancuo.yangJian(12), '丑');
  assert.equal(Yancuo.yinJian(1), '戌');
  assert.equal(Yancuo.yinJian(2), '酉');
  assert.equal(Yancuo.yinJian(3), '申');
  assert.equal(Yancuo.yinJian(12), '亥');
  assert.equal(Yancuo.yangJian(13), null);
});

console.log('\n[2] 原文逐月列表（阳错 10 月 / 阴错 10 月，12 月全核）');
const YANG = { 1:['甲寅'],2:['乙卯'],3:['甲辰'],4:['丁巳','己巳'],6:['丁未','己未'],7:['庚申'],8:['辛酉'],9:['庚戌'],10:['癸亥'],12:['癸丑'] };
const YIN  = { 1:['庚戌'],2:['辛酉'],3:['庚申'],4:['丁未','己未'],6:['丁巳','己巳'],7:['甲辰'],8:['乙卯'],9:['甲寅'],10:['癸丑'],12:['癸亥'] };
test('阳错逐月与原文完全一致（含四月/六月双干）', () => {
  for (let m = 1; m <= 12; m++) assert.deepEqual(Yancuo.yangCuo(m), YANG[m] || [], `阳错${m}月`);
});
test('阴错逐月与原文完全一致（补全旧版未列之月）', () => {
  for (let m = 1; m <= 12; m++) assert.deepEqual(Yancuo.yinCuo(m), YIN[m] || [], `阴错${m}月`);
});
test('五月/十一月二建会子午：阳错阴错皆无，另立阴阳俱错', () => {
  assert.deepEqual(Yancuo.yangCuo(5), []);
  assert.deepEqual(Yancuo.yinCuo(5), []);
  assert.deepEqual(Yancuo.yangCuo(11), []);
  assert.deepEqual(Yancuo.yinCuo(11), []);
  assert.deepEqual(Yancuo.yinYangJuCuo(5), ['丙午']);
  assert.deepEqual(Yancuo.yinYangJuCuo(11), ['壬子']);
  assert.deepEqual(Yancuo.yinYangJuCuo(3), []);
});
test('原文起例三例：正甲寅/二乙卯/三甲辰（阳）、正庚戌/二辛酉/三庚申（阴）', () => {
  assert.deepEqual([Yancuo.yangCuo(1)[0], Yancuo.yangCuo(2)[0], Yancuo.yangCuo(3)[0]], ['甲寅','乙卯','甲辰']);
  assert.deepEqual([Yancuo.yinCuo(1)[0], Yancuo.yinCuo(2)[0], Yancuo.yinCuo(3)[0]], ['庚戌','辛酉','庚申']);
});

console.log('\n[3] 与 yanjian 数据表一致性');
const tbl = JSON.parse(fs.readFileSync(new URL('../data/yanjian-tables.json', import.meta.url), 'utf8'));
test('数据表阳错 list = 推演全集（旧简化序列已纠正）', () => {
  const derived = [...new Set(Object.values(Yancuo.allYangCuo()).flat())].sort();
  const inTable = [...tbl.days['阳错'].list].sort();
  assert.deepEqual(inTable, derived);
  assert.ok(!inTable.includes('丙午') && !inTable.includes('壬子'), '五月十一月应为阴阳俱错，不在阳错表');
});
test('数据表阴错 list = 推演全集（旧仅3项已补全）', () => {
  const derived = [...new Set(Object.values(Yancuo.allYinCuo()).flat())].sort();
  const inTable = [...tbl.days['阴错'].list].sort();
  assert.deepEqual(inTable, derived);
  assert.ok(inTable.includes('甲寅') && inTable.includes('癸亥'), '旧版缺的月份应补上');
});
test('数据表 months 与原文 10 个月一致（5、11 不在）', () => {
  assert.deepEqual(tbl.days['阳错'].months, [1,2,3,4,6,7,8,9,10,12]);
  assert.deepEqual(tbl.days['阴错'].months, [1,2,3,4,6,7,8,9,10,12]);
});
test('yanjian.check 能命中补全后的阴错日', () => {
  Yanjian.loadData(tbl);
  const hits = Yanjian.check('甲寅', tbl).map(h => h.name);
  assert.ok(hits.includes('阴错'), '甲寅为九月阴错，应命中');
  // 注：check 按干支串匹配、不分月份；甲寅既为正月阳错又为九月阴错，故两者都应命中。
  assert.ok(hits.includes('阳错'), '甲寅亦为正月阳错（扁平表按干支匹配，不分月）');
  const hits2 = Yanjian.check('庚戌', tbl).map(h => h.name);
  assert.ok(hits2.includes('阳错'), '庚戌为九月阳错');
});

console.log('\n[4] 边界措辞');
test('边界含「推演与原文吻合」「不构成现实决策依据」', () => {
  const b = Yancuo.boundaryNote();
  assert.ok(b.includes('吻合'));
  assert.ok(b.includes('不构成现实决策依据'));
  assert.ok(!/必然|一定|保证|必定|血光|破财/.test(b));
});

console.log('\n[5] 按公历日期的节气月逐月判定与前端挂接');
test('ofDate 按节气月判阳错：2026-02-09 正月甲寅 → 阳错', () => {
  const r = Yancuo.ofDate(2026, 2, 9);
  assert.equal(r.known, true);
  assert.equal(r.monthNo, 1);
  assert.equal(r.dayGanZhi, '甲寅');
  assert.equal(r.hit, '阳错');
  assert.ok(r.note.includes('阳错'));
});
test('ofDate 判阴阳俱错：2024-06-11 五月丙午、2024-12-14 十一月壬子', () => {
  const a = Yancuo.ofDate(2024, 6, 11), b = Yancuo.ofDate(2024, 12, 14);
  assert.equal(a.monthNo, 5); assert.equal(a.dayGanZhi, '丙午'); assert.equal(a.hit, '阴阳俱错');
  assert.equal(b.monthNo, 11); assert.equal(b.dayGanZhi, '壬子'); assert.equal(b.hit, '阴阳俱错');
  assert.deepEqual(Yancuo.yangCuo(5), []); assert.deepEqual(Yancuo.yinCuo(11), []);
});
test('allMonths 十二月全表与原文一致', () => {
  const m = Yancuo.allMonths();
  assert.equal(m.length, 12);
  assert.deepEqual(m[0], { month:1, yangJian:'寅', yinJian:'戌', yangCuo:['甲寅'], yinCuo:['庚戌'], juCuo:[] });
  assert.deepEqual(m[3].yangCuo, ['丁巳','己巳']);
  assert.deepEqual(m[4].juCuo, ['丙午']);
  assert.deepEqual(m[10].juCuo, ['壬子']);
});
test('前端「厌建吉凶」卡已接入 Yancuo', () => {
  const app = fs.readFileSync('app.js', 'utf8');
  assert.ok(app.includes('ENGINE.Yancuo') && app.includes('YC.ofDate') && app.includes('阳错／阴错／阴阳俱错'));
  const idx = JSON.parse(fs.readFileSync('data/classics-sources.json','utf8'));
  assert.ok(idx.count >= 61);
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail ? 1 : 0);
