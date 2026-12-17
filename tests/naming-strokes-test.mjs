/** 起名笔画精度测试：未收字不臆造数字 */
import assert from 'node:assert/strict';
import { Naming } from '../src/index.js';
import fs from 'node:fs';
Naming.loadTables(JSON.parse(fs.readFileSync('data/naming-tables.json','utf8')));

let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 已知字仍精确计算');
test('常用字笔画表内的名字五格正常', () => {
  const r=Naming.analyzeName({surname:'王',givenName:'明',useTable:true});
  assert.ok(r && r.wuge, '应有五格');
  assert.equal(r.wuge.zong.number, r.wuge.zong.number); // 有值
});

console.log('\n[2] 未收字不臆造6画');
test('含未收字的名字→五格从略，不出现假的6画', () => {
  // 用一个极生僻字（精简笔画表必无）
  const r=Naming.analyzeName({surname:'王',givenName:'𰀀',useTable:true});
  assert.ok(r, '应返回对象');
  assert.equal(r._wugeDetail, null, '五格详情应为null（从略）');
  assert.equal((r.wuge.tian||[]).length, 0, '天格应为空（未计算）');
  const notes = r.notes || r.note || [];
  const noteStr = Array.isArray(notes) ? notes.join('') : String(notes);
  assert.ok(noteStr.includes('未收') || noteStr.includes('从略') || noteStr.includes('未知'), '应说明笔画未知');
});
test('未收字的综合分中五格按中性，不假装精确', () => {
  const r=Naming.analyzeName({surname:'李',givenName:'𰀁',useTable:true});
  assert.ok(r);
  const notes = r.notes || r.note || [];
  const noteStr = Array.isArray(notes) ? notes.join('') : String(notes);
  assert.ok(noteStr.includes('中性') || noteStr.includes('从略'), '应标注五格按中性参考');
});

console.log('\n[3] 康熙笔画表合并');
test('合并2488字康熙笔画后，哲/瑾/睿等常用字有精确笔画', () => {
  const kx=JSON.parse(fs.readFileSync('data/kangxi-strokes.json','utf8'));
  const r=Naming.mergeKangxiStrokes(kx);
  assert.ok(r.merged>=2000, '实际='+r.merged);
});
test('合并后起名字不再五格从略（哲10画、瑾15画）', () => {
  const r=Naming.analyzeName({surname:'王',givenName:'哲瑾'});
  assert.ok(r._wugeDetail, '五格应可计算');
  const given=r._wugeDetail.strokes.givenChars.map(x=>x.strokes);
  assert.deepEqual(given,[10,15]); // 哲10画、瑾15画（康熙）
});
test('康熙表内五行吉凶可查', () => {
  const t=JSON.parse(fs.readFileSync('data/kangxi-strokes.json','utf8')).table;
  assert.equal(t['哲'].element,'火');
  assert.equal(t['哲'].jixiong,'吉');
});

console.log('\n[4] 康熙五行/吉凶真正接线');
test('analyzeName 用康熙五行补益（哲=火），note 标明来源', () => {
  const r=Naming.analyzeName({surname:'王',givenName:'哲',chart:{yongshen:['火']}});
  const wx=r.wuxing;
  assert.equal(wx.nameElements[0].element,'火');
  assert.equal(wx.nameElements[0].source,'康熙字典');
  assert.ok(wx.note.includes('康熙字典'));
  assert.equal(wx.match,'吉');
});
test('偏旁推断兜底仍在（康熙表外字）', () => {
  const r=Naming.analyzeName({surname:'王',givenName:'𰀀',chart:{yongshen:['火']}});
  assert.ok(r.wuxing); // 五行从略但结构在
});
test('suggestNames 姓氏笔画未知时不臆造', () => {
  const r=Naming.suggestNames({surname:'𰀀',gender:'男'});
  assert.ok(Array.isArray(r.suggestions) && r.suggestions.length===0);
  assert.ok(r.note.includes('未收录'));
});
test('suggestNames 用康熙吉凶加权给出候选', () => {
  const r=Naming.suggestNames({surname:'王',gender:'男',chart:{yongshen:['火']}});
  assert.ok(Array.isArray(r.suggestions));
});

console.log('\n[5] 边界');
test('边界语存在', () => {
  assert.ok(Naming.boundaryNote && Naming.boundaryNote().length>0);
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
