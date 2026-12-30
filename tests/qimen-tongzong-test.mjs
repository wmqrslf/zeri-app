/** 《奇门统宗》置闰法核校与三元局异说并列 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { QimenZhiRun as Z, Qimen } from '../src/index.js';
const J=f=>JSON.parse(fs.readFileSync('data/'+f,'utf8'));
Qimen.loadTables(J('qimen-tables.json'));
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('超接置闰规则与《奇门统宗》吻合',()=>{
  assert.equal(Z.zhiRunOf({jieQi:'芒种',jieDay:{gan:'甲',zhi:'子'},fuDay:{gan:'甲',zhi:'子'}}).state,'正授');
  const r=Z.zhiRunOf({jieQi:'芒种',jieDay:{gan:'癸',zhi:'酉'},fuDay:{gan:'甲',zhi:'子'}}); // 甲子后9日
  assert.equal(r.state,'置闰');
  assert.equal(r.superDays,9);
  assert.ok(Z.zhiRunOf({jieQi:'立夏',jieDay:{gan:'癸',zhi:'酉'},fuDay:{gan:'甲',zhi:'子'}}).note.includes('不可置闰'));
});
test('起例歌三元局逐字对应原文',()=>{
  assert.deepEqual(Z.juGeOf('冬至','上'),1);
  assert.deepEqual(Z.juGeOf('小寒','上'),2);
  assert.deepEqual(Z.juGeOf('大寒','上'),3);
  assert.deepEqual(Z.juGeOf('立春','上'),8);
  assert.deepEqual(Z.juGeOf('芒种','上'),6);
  assert.deepEqual(Z.juGeOf('大雪','上'),4);
});
test('异说并列已显式标注',()=>{
  assert.ok(fs.readFileSync('src/qimen.js','utf8').includes('两派异说并列'));
  assert.ok(fs.readFileSync('app.js','utf8').includes('juGeNote'));
  assert.ok(fs.readdirSync('docs/协纪原文',{recursive:true}).some(f=>f.includes('奇门统宗-超接置闰与起例歌')));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
