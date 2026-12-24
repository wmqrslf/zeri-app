/** 测算总览导出/打印 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
const html=fs.readFileSync('index.html','utf8');
const app=fs.readFileSync('app.js','utf8');
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('总览页有导出/打印按钮',()=>{
  assert.ok(html.includes('id="exportOverview"')&&html.includes('id="printOverview"'));
});
test('导出/打印函数与事件齐全',()=>{
  assert.ok(app.includes('function overviewText'));
  assert.ok(app.includes('function exportOverview'));
  assert.ok(app.includes('function printOverview'));
  assert.ok(app.includes("bind('#exportOverview'")&&app.includes("bind('#printOverview'"));
});
test('保存最近总览对象',()=>{
  assert.ok(app.includes('state.ui.overviewLast = r'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
