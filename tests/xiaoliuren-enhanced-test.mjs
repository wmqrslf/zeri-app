/** 小六壬完善：六宫断辞/六神/应期数理/日加时组合 + 独立视图 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Xiaoliuren as X } from '../src/index.js';
const J=f=>JSON.parse(fs.readFileSync('data/'+f,'utf8'));
X.loadData(J('xiaoliuren-tables.json'));
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 资料例子对齐（三月初五辰时→小吉）');
test('三宫 速喜→大安→小吉，时宫小吉',()=>{
  const r=X.paiPan({lunarMonth:3,lunarDay:5,hourZhi:'辰'});
  assert.deepEqual(r.chain,['速喜','大安','小吉']);
  assert.equal(r.verdict,'吉');
});

console.log('\n[2] 六宫数据完整（断辞诗/六神/数理/五行）');
test('小吉属木为六合（修正原表土错误）',()=>{
  const r=X.paiPan({lunarMonth:3,lunarDay:5,hourZhi:'辰'});
  assert.equal(r.hourGod.element,'木');
  assert.equal(r.hourGod.shen,'六合');
});
test('六宫都有断辞诗与应期数理',()=>{
  const d=J('xiaoliuren-tables.json');
  for(const g of d.gods){
    assert.ok(g.verse&&g.verse.length>10,g.name+' 缺断辞');
    assert.ok(Array.isArray(g.numbers)&&g.numbers.length>=3,g.name+' 缺数理');
    assert.ok(g.shen,g.name+' 缺六神');
  }
});
test('解读含断辞诗/应期/六神',()=>{
  const r=X.paiPan({lunarMonth:3,lunarDay:5,hourZhi:'辰'});
  const t=X.interpret(r,'求财');
  assert.ok(t.text.includes('断辞曰'));
  assert.ok(t.text.includes('应期数理'));
  assert.ok(t.text.includes('六合'));
});

console.log('\n[3] 日加时组合断语');
test('命中组合有断语',()=>{
  const r=X.paiPan({lunarMonth:3,lunarDay:5,hourZhi:'辰'});
  assert.ok(r.combo&&r.combo.includes('失物不出门'));
});

console.log('\n[4] 独立视图');
test('index.html 有 view-xiaoliuren 且从 profile 移出',()=>{
  const html=fs.readFileSync('index.html','utf8');
  assert.ok(html.includes('id="view-xiaoliuren"'));
  assert.ok(html.includes('data-go="xiaoliuren"'));
  // 导航项存在（以诸葛亮行军课为主名）
  assert.ok(/data-go="xiaoliuren"><span>诸葛亮行军课/.test(html));
});

console.log('\n[5] 源流与别名（李淳风考据）');
test('以诸葛亮行军课为主名，含六壬时课/马前课别名', () => {
  const r=X.paiPan({lunarMonth:3,lunarDay:5,hourZhi:'辰'});
  assert.ok(r.aliases.includes('诸葛亮行军课'));
  assert.ok(r.aliases.includes('六壬时课') && r.aliases.includes('马前课'));
  assert.ok(r.origin.primaryName.includes('诸葛亮行军课'));
});
test('如实标注李淳风署名无据、诸葛亮所创', () => {
  const r=X.paiPan({lunarMonth:3,lunarDay:5,hourZhi:'辰'});
  assert.ok(r.origin && r.origin.liChunfengCheck.includes('无典籍依据'));
  assert.ok(r.origin.attribution.includes('诸葛亮'));
});
test('协纪不载、与大六壬不同', () => {
  const r=X.paiPan({lunarMonth:3,lunarDay:5,hourZhi:'辰'});
  assert.ok(r.origin.classicStatus.includes('不载') && r.origin.classicStatus.includes('大六壬'));
});

console.log('\n[6] 日加时断语补全（30条）');
test('comboPairs 含30条', () => {
  const d=J('xiaoliuren-tables.json');
  assert.equal(Object.keys(d.comboPairs).length,30);
  assert.ok(d.comboPairs['空亡加小吉'].includes('婚姻有喜事'));
});

console.log('\n[7] 数字起卦（另一路起课法）');
test('5,6,7 → 小吉/赤口/赤口（与资料一致）', () => {
  const r=X.paiPanByNumbers([5,6,7]);
  assert.deepEqual(r.chain,['小吉','赤口','赤口']);
  assert.equal(r.method,'数字起卦');
  assert.equal(r.finalGod.name,'赤口');
  assert.equal(r.verdict,'凶');
});
test('数字起卦带六神取象与边界', () => {
  const r=X.paiPanByNumbers([3,3,3]);
  assert.ok(r.shenDetail && r.shenDetail.name);
  assert.ok(r.boundary.includes('诸葛亮行军课'));
});
test('非法数字抛错', () => {
  assert.throws(()=>X.paiPanByNumbers([5,0,7]));
  assert.throws(()=>X.paiPanByNumbers([5,6]));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
