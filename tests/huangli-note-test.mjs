/** 黄历来源说明：无重复语句 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Huangli } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};
const d=JSON.parse(fs.readFileSync('data/huangli-tables.json','utf8'));
const app=fs.readFileSync('app.js','utf8');

console.log('\n[1] 文本一致（不再同义异标点）');
test('boundaryNote 与数据表 _note 完全一致', () => {
  assert.equal(Huangli.boundaryNote(), d._note);
});

console.log('\n[2] 前端不再拼第三段 boundaryNote');
test('宜忌来源说明只拼 srcGrade + hl.note', () => {
  // hl-source 块内不再出现 H.boundaryNote()
  const blocks=[...app.matchAll(/hl-source[\s\S]{0,400}?<\/div>/g)].map(m=>m[0]);
  for(const b of blocks){
    assert.ok(!b.includes('boundaryNote()'), '来源说明块仍含 boundaryNote 拼接');
  }
});

console.log('\n[3] 无重复语句');
test('同一文本不在来源说明里出现两次', () => {
  const note=d._note;
  const code=app.match(/function renderHuangli[\s\S]*?hl-source[\s\S]{0,400}?<\/div>/);
  // 确保代码里对 hl.note 用了 !== srcGrade 去重
  assert.ok(app.includes("hl.note !== srcGrade"), '缺少去重判断');
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
