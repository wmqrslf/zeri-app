/** 测算总览关键盘面摘要 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
const app=fs.readFileSync('app.js','utf8');
const css=fs.readFileSync('styles.css','utf8');
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('12个模块映射齐全',()=>{
  for(const k of ['奇门','大六壬','太乙','六爻','梅花','八字命盘','起名','合婚','小六壬','金口诀','紫微','梦境'])
    assert.ok(app.includes("'"+k+"':"),k);
});
test('摘要函数与总览卡/导出/打印均接入',()=>{
  assert.ok(app.includes('function overviewBrief'));
  assert.ok(app.includes('overviewBriefs'));
  assert.ok(app.includes('盘面：'));
  assert.ok(app.includes('<b>盘面</b>'));
  assert.ok(css.includes('.overview-brief'));
});
test('模块名映射覆盖12项',()=>{
  const m=/function briefKeyOf\([\s\S]*?\n\}/.exec(app);
  assert.ok(m,'无 briefKeyOf');
  for(const k of ['qimen','liuren','taiyi','liuyao','meihua','bazi','naming','hunyin','xiaoliuren','jinkoujue','ziwei','dream'])
    assert.ok(m[0].includes("'"+k+"'"),k);
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
