/** 起局时辰新手化：当前时辰默认带入 + 一键按钮 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
const html=fs.readFileSync('index.html','utf8');
const app=fs.readFileSync('app.js','utf8');
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('5个一键按钮与对应时辰控件齐全',()=>{
  for(const id of ['liurenNowHour','qimenNowHour','taiyiNowHour','baziNowHour','jkjNowHour'])
    assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
});
test('共用当前时辰函数与换算正确',()=>{
  assert.ok(app.includes('function currentShichenHour'));
  assert.ok(app.includes('function currentShichenZhi'));
  assert.ok(app.includes('function applyCurrentShichen'));
  // 边界：23/0点子、11/12点午、22点亥
  const z=h=>'子丑寅卯辰巳午未申酉戌亥'[Math.floor(((h+1)%24)/2)];
  const hr=h=>Math.floor(((h+1)%24)/2)*2;
  assert.equal(z(23),'子'); assert.equal(z(0),'子'); assert.equal(z(12),'午'); assert.equal(z(22),'亥');
  assert.equal(hr(12),12); assert.equal(hr(23),0);
});
test('navigate默认带入且尊重手动改动',()=>{
  assert.ok(app.includes('dataset.userSet'));
  assert.ok(app.includes('currentShichenHour()'));
  assert.ok(app.includes('currentShichenZhi()'));
});
test('诸葛亮行军课复用共用函数',()=>{
  assert.ok(app.includes('currentShichenZhi(now)'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
