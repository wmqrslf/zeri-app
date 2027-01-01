/** 防回归：ENGINE 声明与 loadEngine 挂载必须覆盖所有新增引擎 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

const app=fs.readFileSync('app.js','utf8');
const idx=fs.readFileSync('src/index.js','utf8');
const need=['TaiyiSuiji','TaiyiJi','TaiyiMen','TaiyiYangjiu','TaiyiZhuShi','TaiyiYueji','NianYun'];

test('src/index.js 导出全部新增引擎',()=>{
  for(const n of need) assert.ok(idx.includes(`export const ${n} =`), 'index.js 未导出 ' + n);
});
test('ENGINE 顶层声明覆盖全部新增引擎',()=>{
  for(const n of need) assert.ok(app.includes(`${n}: null`), 'ENGINE 声明漏 ' + n);
});
test('loadEngine 挂载覆盖全部新增引擎（防漏挂致模块打不开）',()=>{
  for(const n of need) assert.ok(app.includes(`ENGINE.${n} = mod.${n}`), 'loadEngine 漏挂 ' + n);
});
test('引擎未就绪自动重试与提示已接',()=>{
  assert.ok(app.includes('async function ensureEngine')&&app.includes('data-retry-engine'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
