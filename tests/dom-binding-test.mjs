/** DOM 审计：resultsNote 容器与空值保护 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
const html=fs.readFileSync('index.html','utf8');
const app=fs.readFileSync('app.js','utf8');
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('resultsNote 容器存在',()=>{
  assert.ok(html.includes('id="resultsNote"'),'HTML 缺 resultsNote');
});
test('两处赋值均有空值保护',()=>{
  assert.ok(app.includes('if (rn) rn.textContent'),'引擎缺失分支无保护');
  assert.ok(app.includes('if (resultsNote) resultsNote.textContent'),'筛选成功分支无保护');
});
test('罗盘三针按钮有事件委托',()=>{
  assert.ok(app.includes('#compassNeedleSwitch [data-needle]'),'三针切换未绑定');
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
