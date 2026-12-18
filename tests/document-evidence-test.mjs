/** 文书深化：依据链接入 + 白话文书 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Document } from '../src/index.js';
Document.loadTables(JSON.parse(fs.readFileSync('data/document-templates.json','utf8')));

let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};
const ctx={
  date:'2026-12-18',affairName:'嫁娶',
  ganzhi:{year:'丙午',month:'庚子',day:'甲子',hour:'丙寅'},
  evidenceChain:[
    {layer:'规则包',rule:'月德合',verdict:'吉',reason:'月德合日， traditionally 解凶',source:'《协纪辨方书》卷四·义例二'},
    {layer:'神煞',rule:'天德',verdict:'吉',reason:'天德到山',source:'《协纪辨方书》卷二'}
  ]
};

console.log('\n[1] 方向一：依据链入文书');
test('formal 文书含"典籍依据"节，逐条带出处', () => {
  const d=Document.buildDocument(ctx,'formal');
  const sec=d.sections.find(s=>s.label==='典籍依据');
  assert.ok(sec,'正式书应有典籍依据节');
  assert.ok(sec.lines.some(l=>l.includes('协纪辨方书')&&l.includes('卷四')));
  assert.ok(sec.lines.some(l=>l.includes('天德')));
});
test('brief 文书出处精简（rule+source，无 reason）', () => {
  const d=Document.buildDocument(ctx,'brief');
  const sec=d.sections.find(s=>s.label==='典籍依据');
  assert.ok(sec);
  assert.ok(sec.lines.every(l=>!l.includes('【出处：')));
  assert.ok(sec.lines.some(l=>l.includes('协纪辨方书')));
});
test('memorial 不加依据节（保持告白体）', () => {
  const d=Document.buildDocument(ctx,'memorial');
  assert.ok(!d.sections.some(s=>s.label==='典籍依据'));
});
test('无 evidenceChain 时不凭空造节', () => {
  const d=Document.buildDocument({date:'2026-12-18',affairName:'测试'},'formal');
  assert.ok(!d.sections.some(s=>s.label==='典籍依据'));
});

console.log('\n[2] 方向三：plain 白话文书');
test('plain 文书用白话，不套仿古模板', () => {
  const d=Document.buildDocument({
    date:'2026-12-18',affairName:'嫁娶',
    qimen:{dun:'阳',ju:2,wuBuYu:{hit:true}},
    bazi:{yongshen:['火'],jishen:['水']},
    result:{grade:'吉',score:82}
  },'plain');
  assert.equal(d.format,'plain');
  assert.ok(d.sections.some(s=>s.label==='奇门'));
  assert.ok(d.sections.some(s=>s.label==='命局喜用'));
  assert.ok(d.sections.some(s=>s.label==='本日结论'));
  const txt=Document.toText(d);
  assert.ok(txt.includes('换个时辰')||txt.includes('避开'),txt.slice(0,200));
});
test('无结果时 plain 不造假结论', () => {
  const d=Document.buildDocument({date:'2026-12-18',affairName:'测试'},'plain');
  assert.ok(d.sections.some(s=>s.label==='提示'));
  assert.ok(d.sections[0].lines[0].includes('尚未传入'));
});
test('plain 转 HTML/文本不报错', () => {
  const d=Document.buildDocument({date:'2026-12-18',affairName:'测试',hunyin:{totalScore:80,grade:'吉',items:[]}},'plain');
  assert.ok(Document.toText(d).length>0);
  assert.ok(Document.toPrintHtml(d).includes('白话择日单'));
});

console.log('\n[3] 方向二：三文体措辞差异');
test('告白文书 petition 用告白语，正式书用策文语', () => {
  const m=Document.buildDocument(ctx,'memorial');
  const f=Document.buildDocument(ctx,'formal');
  const mp=m.sections.find(s=>s.label==='告白').lines.join('');
  const fp=f.sections.find(s=>s.label==='策文').lines.join('');
  assert.ok(mp.includes('敢告于神明'));
  assert.ok(fp.includes('恭陈策文'));
  assert.ok(!mp.includes('恭陈策文'));
});
test('简明课单 petition 用略陈语', () => {
  const b=Document.buildDocument(ctx,'brief');
  const bp=b.sections.find(s=>s.label==='课由').lines.join('');
  assert.ok(bp.includes('课要略陈'));
});

console.log('\n[4] 方向四：原文引文块');
test('传 verifiedQuotes 时出"典籍原文"节（原文+按语+出处）', () => {
  const d=Document.buildDocument({...ctx, verifiedQuotes:[
    {text:'始擊將臨太乙宫，謂之掩。',source:'《太乙金镜式经》卷三',note:'始击与太乙同宫即掩。'}
  ]},'formal');
  const sec=d.sections.find(s=>s.label==='典籍原文');
  assert.ok(sec);
  assert.ok(sec.lines[0].includes('始擊將臨太乙宫'));
  assert.ok(sec.lines[0].includes('按语'));
  assert.ok(sec.lines[0].includes('卷三'));
});
test('无原文不臆造引文节', () => {
  const d=Document.buildDocument(ctx,'formal');
  assert.ok(!d.sections.some(s=>s.label==='典籍原文'));
});
test('brief 从简不出引文块', () => {
  const d=Document.buildDocument({...ctx, verifiedQuotes:[{text:'原文',source:'出处'}]},'brief');
  assert.ok(!d.sections.some(s=>s.label==='典籍原文'));
});

console.log('\n[5] 方向五：打印 HTML 附录排版');
test('依据节在打印HTML中渲染为附录（小字样式）', () => {
  const d=Document.buildDocument(ctx,'formal');
  const html=Document.toPrintHtml(d);
  assert.ok(html.includes('class="appendix"'));
  assert.ok(html.includes('附：典籍依据'));
  assert.ok(html.includes('appendix-line'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
