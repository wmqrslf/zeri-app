/** 三式补全：太乙所主/五音接入主排盘与白话 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Taiyi, PlainReading as P } from '../src/index.js';
Taiyi.loadTables(JSON.parse(fs.readFileSync('data/taiyi-tables.json','utf8')));
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 太乙算数全字段接入');
test('suan 含所主与五音',()=>{
  const p=Taiyi.paipan({year:2026,month:12,day:23,hour:8});
  const s=p.classic.suan;
  assert.ok(s.suoZhu && s.suoZhu.known);
  assert.ok(s.wuYin && s.wuYin.suan>0);
});
test('白话层显示所主/五音',()=>{
  const p=Taiyi.paipan({year:2026,month:12,day:23,hour:8});
  const rd=P.taiyiReading(p);
  assert.ok(rd.plain.includes('五音') || rd.plain.includes('将吏卒'),rd.plain.slice(0,100));
});
test('遍历多局不报错且字段齐全',()=>{
  for(let mo=1;mo<=12;mo++){
    const p=Taiyi.paipan({year:2026,month:mo,day:15,hour:8});
    assert.ok(p.classic.suan.suoZhu && p.classic.suan.wuYin,'月'+mo);
  }
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
