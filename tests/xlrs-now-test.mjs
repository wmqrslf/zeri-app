/** 诸葛亮行军课：采用当前时辰 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
const html=fs.readFileSync('index.html','utf8');
const app=fs.readFileSync('app.js','utf8');
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('时辰换算边界正确',()=>{
  const Z='子丑寅卯辰巳午未申酉戌亥';
  const hz=h=>Z[Math.floor(((h+1)%24)/2)];
  assert.equal(hz(23),'子'); assert.equal(hz(0),'子');
  assert.equal(hz(1),'丑'); assert.equal(hz(11),'午');
  assert.equal(hz(12),'午'); assert.equal(hz(22),'亥');
});
test('按钮与自动带入函数已接',()=>{
  assert.ok(html.includes('id="xlrsNowBtn"'));
  assert.ok(html.includes('id="xlrsAutoNote"'));
  assert.ok(app.includes('function fillXlrsNow'));
  assert.ok(app.includes("bind") && app.includes("xlrsNowBtn.addEventListener('click', fillXlrsNow)"));
  assert.ok(app.includes('getDayInfo(fmtDate(now))'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
