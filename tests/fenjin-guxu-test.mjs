/** 罗盘分金孤虚/龟甲空亡（据《罗经顶门针》卷上） */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FenjinGuxu as F } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('逐格判据与原文一致',()=>{
  assert.equal(F.fenjinGuxuOf('甲子').kind,'孤虚');
  assert.equal(F.fenjinGuxuOf('壬子').kind,'孤虚');
  assert.equal(F.fenjinGuxuOf('戊子').kind,'龟甲空亡');
  assert.equal(F.fenjinGuxuOf('己丑').kind,'龟甲空亡');
  assert.equal(F.fenjinGuxuOf('丙子').kind,'旺相');
  assert.equal(F.fenjinGuxuOf('丁亥').kind,'旺相');
  assert.equal(F.fenjinGuxuOf('庚子').kind,'旺相');
});
test('120分金旺相48位、忌用72位（与原文「止四十八位」吻合）',()=>{
  const t=JSON.parse(fs.readFileSync('data/fenjin-tables.json','utf8'));
  const r=F.annotateFenjin120(t.fenjin120);
  assert.equal(r.total,120);
  assert.equal(r.good,48);
  assert.equal(r.bad,72);
  assert.ok(r.source.includes('罗经顶门针'));
});
test('前端已接入罗盘与速查',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('FenjinGuxu'));
  assert.ok(app.includes('分金孤虚·龟甲空亡速查'));
});
test('典籍原文文档存在',()=>{
  const docs=fs.readdirSync('docs/协纪原文',{recursive:true});
  assert.ok(docs.some(f=>f.includes('罗经顶门针-孤虚龟甲空亡')));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
