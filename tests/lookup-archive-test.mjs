/** 神煞速查 + 我的测算归档 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ZR, ShenshaLookup as L } from '../src/index.js';
const html=fs.readFileSync('index.html','utf8');
const app=fs.readFileSync('app.js','utf8');
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('神煞速查汇总四层并附出处',()=>{
  const d=ZR.fromSolar(2026,12,30);
  const r=L.lookupShensha(d);
  assert.ok(r.known&&r.total>10&&r.list.length===r.matched);
  assert.ok(r.list.every(x=>x.source&&x.layer&&['吉','凶','中性'].includes(x.auspicious)));
  assert.ok(r.list.some(x=>x.layer==='协纪义例三/四'));
  assert.ok(r.list.some(x=>x.layer==='协纪义例一'));
});
test('神煞速查按名称/吉凶筛选',()=>{
  const d=ZR.fromSolar(2026,12,30);
  const r=L.lookupShensha(d,{keyword:'丧门'});
  assert.equal(r.matched,1);
  assert.ok(r.list[0].source.includes('协纪辨方书'));
  const g=L.lookupShensha(d,{auspicious:'吉'});
  assert.ok(g.list.every(x=>/吉/.test(x.auspicious)));
});
test('定义检索可用',()=>{
  assert.ok(L.lookupDefinition('岁德').length>=2);
});
test('两视图与导航入口齐全',()=>{
  assert.ok(html.includes('data-go="shensha-lookup"')&&html.includes('id="view-shensha-lookup"'));
  assert.ok(html.includes('data-go="archive"')&&html.includes('id="view-archive"'));
  for(const id of ['slDate','slKeyword','slFilter','runSlLookup','slResult','arFilter','arExport','arClear','arResult'])
    assert.ok(html.includes('id="'+id+'"'),id);
});
test('归档自动存档与导出已接',()=>{
  assert.ok(app.includes('ARCHIVE_KEY'));
  assert.ok(app.includes('archiveFromReading(module, input)'));
  assert.ok(app.includes('function renderArchive'));
  assert.ok(app.includes('function exportArchive'));
  assert.ok(app.includes('MODULE_LABELS'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
