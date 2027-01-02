/** 太乙阴阳和否测试：据太乙金镜式经卷二推阴遁和不和 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TaiyiHe as T } from '../src/index.js';

let pass=0, fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 太乙宫阴阳');
test('阳宫八三四九、阴宫二七六一', () => {
  assert.equal(T.yinYangHe({taiyiGong:9,zhuSuan:14,keSuan:18}).gongYinYang,'阳');
  assert.equal(T.yinYangHe({taiyiGong:1,zhuSuan:14,keSuan:18}).gongYinYang,'阴');
});

console.log('\n[2] 重阳/重阴不和');
test('阳宫算奇 → 重阳不和', () => {
  const r=T.yinYangHe({taiyiGong:9,tianMu:'吕申',zhuSuan:13,keSuan:18}); // 主算13奇
  assert.ok(r.taiyiState.includes('重阳'));
  assert.equal(r.he,'不和');
});
test('阴宫算偶 → 重阴不和', () => {
  const r=T.yinYangHe({taiyiGong:1,tianMu:'吕申',zhuSuan:14,keSuan:18}); // 阴宫主算14偶
  assert.ok(r.taiyiState.includes('重阴'));
});
test('下目立间神(大义/吕申)为阴，算偶 → 重阴不和', () => {
  const r=T.yinYangHe({taiyiGong:3,tianMu:'大义',zhuSuan:14,keSuan:18});
  assert.equal(r.xiaYinYang,'阴');
  assert.ok(r.xiaState.includes('重阴'));
  assert.equal(T.yinYangHe({taiyiGong:3,tianMu:'吕申',zhuSuan:14,keSuan:18}).xiaYinYang,'阴');
});
test('卷二算例自证：和德(艮)为正宫为阳、大义为间神为阴', () => {
  const a=T.yinYangHe({taiyiGong:9,tianMu:'艮',zhuSuan:16,keSuan:18});
  assert.equal(a.xiaMu,'和德');
  assert.equal(a.xiaYinYang,'阳');
  assert.equal(T.yinYangHe({taiyiGong:9,tianMu:'亥',zhuSuan:16,keSuan:18}).xiaYinYang,'阴'); // 亥=大义间神
});

console.log('\n[3] 上中下和、利主利客');
test('14/18上和、23次和、12下和', () => {
  const r=T.yinYangHe({taiyiGong:9,tianMu:'吕申',zhuSuan:14,keSuan:18});
  assert.equal(r.zhuHe,'上和');
  assert.equal(T.yinYangHe({taiyiGong:9,zhuSuan:23,keSuan:12}).zhuHe,'次和');
  assert.equal(T.yinYangHe({taiyiGong:9,zhuSuan:12,keSuan:18}).zhuHe,'下和');
  assert.ok(r.caveats.includes('主算十二') && r.caveats.includes('异文'));
});
test('算阳多利客、阴多利主（原文）', () => {
  assert.equal(T.yinYangHe({taiyiGong:9,zhuSuan:13,keSuan:11}).benefit,'客'); // 13,11皆阳数
  assert.equal(T.yinYangHe({taiyiGong:1,zhuSuan:22,keSuan:24}).benefit,'主'); // 22,24皆阴数
});

console.log('\n[4] 边界');
test('缺主客算返回 known:false', () => {
  assert.equal(T.yinYangHe({taiyiGong:9}).known,false);
});
test('caveats 标注立成表OCR错位不臆造', () => {
  const r=T.yinYangHe({taiyiGong:9,zhuSuan:14,keSuan:18});
  assert.ok(r.caveats.includes('OCR') && r.caveats.includes('待考'));
});
test('边界含不构成现实决策依据', () => {
  assert.ok(T.boundaryNote().includes('不构成现实决策依据'));
});
test('前端挂接与溯源文档', () => {
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('ENGINE.TaiyiHe = mod.TaiyiHe') && app.includes('卷二·阴阳和否'));
  const doc=fs.readFileSync('docs/协纪原文/太乙金镜式经-卷二阴阳和否校核.md','utf8');
  assert.ok(doc.includes('主算十二') && doc.includes('和德(艮)'));
  const idx=JSON.parse(fs.readFileSync('data/classics-sources.json','utf8'));
  assert.ok(idx.docs.some(d=>d.file.includes('太乙金镜式经-卷二阴阳和否校核.md')));
});

console.log('\n[5] 144局立成「上/下和」原文交叉核对');
test('11处原文判语：8处吻合卷二表，3处主算十二两源异文如实标注', () => {
  const CN={'一':1,'二':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9};
  const cn2n=s=>{s=String(s||'').replace(/[单重]|[《》”，,\s]/g,''); if(s==='十')return 10; if(s.startsWith('十'))return 10+(CN[s[1]]||0); if(s.includes('十')){const[p,q]=s.split('十');return (CN[p]||1)*10+(CN[q]||0);} return CN[s]||null;};
  let tot=0,hit=0,diff12=0;
  for(const fn of ['data/taiyi-shiji-72.json','data/taiyi-shiji-yang72.json']){
    const d=JSON.parse(fs.readFileSync(fn,'utf8')).ju;
    for(let i=1;i<=72;i++){
      const m=(d[i].text||'').match(/[《“]?主算[》”]?[\s\S]{0,60}?(?=主大将|主参将|始击|客算|主二将|$)/);
      if(!m) continue;
      const near=m[0].replace(/\n/g,'');
      const tag=/上和/.test(near)?'上和':/次和/.test(near)?'次和':/下和/.test(near)?'下和':null;
      if(!tag) continue;
      const numStr=(near.match(/主算[》”」《“「，,、\s]{0,10}([一二三四五六七八九十]+)/)||[])[1]||'';
      const n=cn2n(numStr); if(!n) continue;
      const got=T.yinYangHe({taiyiGong:9,zhuSuan:n,keSuan:18}).zhuHe;
      tot++;
      if(got===tag) hit++; else if(n===12&&got==='下和'&&tag==='上和') diff12++;
    }
  }
  assert.equal(tot,11);
  assert.equal(hit,8);
  assert.equal(diff12,3);
  assert.ok(T.HETERODOXY_12.includes('阴14'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
