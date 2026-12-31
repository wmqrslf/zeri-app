/** 太乙八门直使（卷一/卷十）：岁计直门/时计直门/张良旧法 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TaiyiMen as M, TaiyiSuiji as S } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('岁计直门原书自例：开元十二年甲子开门直使',()=>{
  const s=M.suiMenOf(724);
  assert.equal(s.jinian,1937281);
  assert.equal(s.r720,481);         // 1937281÷720=2690余481
  assert.equal(s.r240,1);           // 481÷240=2余1
  assert.equal(s.menShu,0);
  assert.equal(s.men,'开');
});

test('岁计直门原书自例：三十一年甲午休门直使',()=>{
  const s=M.suiMenOf(754);
  assert.equal(s.jinian,1937311);
  assert.equal(s.r720,511);
  assert.equal(s.r240,31);
  assert.equal(s.menShu,1);
  assert.equal(s.men,'休');
});

test('时计直门：张良旧法三十时移门自洽',()=>{
  // 阳遁序开生惊休：甲日夜半(0)→开、30时→丙日日中→生、60时→己日夜半→惊、90时→辛日日中→休、120时→回开
  const seq=['开','生','惊','休'];
  for(const [t,expect] of [[0,'开'],[30,'生'],[60,'惊'],[90,'休'],[120,'开'],[29,'开'],[31,'生']]){
    const menShu=Math.floor(t/30)%4;
    assert.equal(seq[menShu],expect,`t=${t}`);
  }
  // 阴遁序杜死伤景同构
  const yin=['杜','死','伤','景'];
  assert.equal(yin[Math.floor(0/30)%4],'杜');
  assert.equal(yin[Math.floor(30/30)%4],'死');
});

test('时计直门集成：与太乙时计同口径',()=>{
  const r=M.shiMenOf(2026,12,25,14);
  assert.ok(r.known);
  assert.equal(r.label,'冬至');
  assert.equal(r.dun,'阳遁');
  // 与 shiJiOf 时实一致
  const sj=S.shiJiOf(2026,12,25,14);
  assert.equal(r.shiShi,sj.shiShi);
  assert.equal(r.men, ['开','生','惊','休'][Math.floor(sj.shiShi/30)%4]);
});

test('小游系直门原书自例（卷四三门具条文）',()=>{
  const s=M.youMenOf(724);
  assert.equal(s.jinian,3361);
  assert.equal(s.r240,1);
  assert.equal(s.men,'开');         // 「上元甲子开门为直使」
  const s2=M.youMenOf(754);
  assert.equal(s2.men,'休');        // 「满三十年即休门为直使」
});

test('五将发不发判定接入前端',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('五将发不发')&&app.includes('掩|击|迫|囚'));
});

test('择日择时条文展示与边界',()=>{
  assert.ok(M.ZE_SHI_NOTE.rule.includes('门具将发'));
  assert.ok(M.ZE_SHI_NOTE.zeRiNote.includes('掩迫关击'));
});

test('前端接入与溯源文档',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('TaiyiMen')&&app.includes('太乙八门直使与择日择时'));
  const sw=fs.readFileSync('sw.js','utf8');
  assert.ok(sw.includes('./src/taiyi-men.js'), 'sw.js 必须收录 taiyi-men.js');
  assert.ok(fs.readdirSync('docs/协纪原文',{recursive:true}).some(f=>f.includes('太乙金镜式经-卷十择日择时与八门')));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
