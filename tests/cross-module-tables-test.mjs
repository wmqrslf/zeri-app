/** 跨模块基础表一致性：六害表据《协纪辨方书》统一 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

const HAI_FILES=['hunyin.js','hour-table.js','shichen.js','hunyin-schools.js','kesi-diagnosis.js'];
test('5处六害表全为协纪标准（子未、申亥）',()=>{
  for(const f of HAI_FILES){
    const s=fs.readFileSync('src/'+f,'utf8');
    const m=/const\s+HAI\s*=\s*(\{[\s\S]*?\})/.exec(s);
    assert.ok(m,f+' 无 HAI 表');
    const v=Function('return ('+m[1]+')')();
    assert.equal(v['子'],'未',f+' 子应害未');
    assert.equal(v['未'],'子',f+' 未应害子');
    assert.equal(v['申'],'亥',f+' 申应害亥');
    assert.equal(v['亥'],'申',f+' 亥应害申');
    assert.equal(v['丑'],'午',f);
    assert.equal(v['寅'],'巳',f);
    assert.equal(v['卯'],'辰',f);
    assert.equal(v['酉'],'戌',f);
  }
});
test('无残留旧错表（子申/亥未）',()=>{
  for(const f of HAI_FILES){
    const s=fs.readFileSync('src/'+f,'utf8');
    const m=/const\s+HAI\s*=\s*(\{[\s\S]*?\})/.exec(s);
    assert.ok(!m[1].includes("'子': '申'"),f+' 仍有子申错误');
    assert.ok(!m[1].includes("'亥': '未'"),f+' 仍有亥未错误');
  }
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
