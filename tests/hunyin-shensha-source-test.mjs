/** 合婚神煞来源等级标注（协纪辨伪） */
import assert from 'node:assert/strict';
import fs from 'node:fs';
const src=fs.readFileSync('src/hunyin.js','utf8');
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('天喜证据含协纪辨伪说明',()=>{ assert.ok(src.includes('术士所推衍')&&src.includes('协纪辨方书')); });
test('桃花标注民俗通说/原文待考',()=>{ assert.ok(src.includes('咸池桃花歌')&&src.includes('原文待考')); });
test('注释不再误称红鸾已实现',()=>{ assert.ok(src.includes('工程未实现红鸾')); });
test('辨伪文档存在',()=>{
  const docs=fs.readdirSync('docs/协纪原文',{recursive:true});
  assert.ok(docs.some(f=>f.includes('红鸾天喜辨伪')));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
