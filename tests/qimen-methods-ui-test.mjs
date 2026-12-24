/** 奇门三法对照接入独立页 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { QimenMethods as QM } from '../src/index.js';
const app=fs.readFileSync('app.js','utf8');
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('三法对照引擎可用',()=>{
  assert.ok(QM&&typeof QM.compareMethods==='function');
});
test('独立页复用三法对照',()=>{
  assert.ok(app.includes('function qimenMethodsHtml'));
  assert.ok(app.includes('renderQimenMethods(ctx)'));
  assert.ok(app.includes('methodsHtml = qimenMethodsHtml('));
  assert.ok(app.includes("renderSanshiStandalone(box, 'qimen', pan, wubuyuHtml + methodsHtml)"));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
