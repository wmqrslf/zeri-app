/** 典籍溯源：35篇原文 APP 内检索 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
const d=JSON.parse(fs.readFileSync('data/classics-sources.json','utf8'));
const html=fs.readFileSync('index.html','utf8');
const app=fs.readFileSync('app.js','utf8');
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('典籍原文齐全',()=>{
  assert.ok(d.count>=35);
  assert.equal(d.docs.length,d.count);
  assert.ok(d.docs.every(x=>x.title&&x.text&&x.file));
});
test('含新落地典籍',()=>{
  const all=d.docs.map(x=>x.keywords+x.text).join('');
  for(const k of ['罗经顶门针','奇门统宗','主星.docx','毕法赋','金口诀','周易','十干克应','紫微斗数全书']) assert.ok(all.includes(k),k);
});
test('前端视图与检索已接',()=>{
  assert.ok(html.includes('data-go="sources"')&&html.includes('id="view-sources"'));
  assert.ok(html.includes('id="srcKeyword"')&&html.includes('id="srcResult"'));
  assert.ok(app.includes('classics-sources.json')&&app.includes('function runSources'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
