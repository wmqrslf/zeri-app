/** 消除模棱两可判词：金口诀/大六壬/八字给明确断语 */
import assert from 'node:assert/strict';
import { PlainReading as P, Liuren, Jinkoujue, Hunyin, Ziwei, Dream, Meihua } from '../src/index.js';
import fs from 'node:fs';
Liuren.loadTables(JSON.parse(fs.readFileSync('data/liuren-tables.json','utf8')));
Meihua.loadTables(JSON.parse(fs.readFileSync('data/meihua-tables.json','utf8')));
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};
const vague=/课式已立|命盘已立|需细断|吉凶不显/;

test('大六壬反吟给明确判词「动荡宜慎」',()=>{
  const l=Liuren.paipan({year:2026,month:12,day:29,hour:14,termName:'冬至'});
  const r=P.deepReading('liuren',l);
  assert.equal(r.verdict,'动荡宜慎');
  assert.ok(!vague.test(r.statement));
  assert.ok(r.statement.includes('先核实条件'));
});
test('金口诀未分类时给明确倾向',()=>{
  const jk=Jinkoujue.paiShi({diFen:'午',yueJiangZhi:'丑',hourZhi:'未',dayGan:'丙',isNight:false});
  const r=P.deepReading('jinkoujue',jk);
  assert.ok(!vague.test(r.statement),r.statement);
  assert.ok(['偏吉','偏凶','吉中有阻','平势可参'].includes(r.verdict),r.verdict);
});
test('八字命盘给喜用方向判词',()=>{
  const bz=Hunyin.paipan({year:1990,month:6,day:15,hour:6,gender:'男'});
  const r=P.deepReading('bazi',bz);
  assert.ok(r.verdict.startsWith('喜用'),r.verdict);
  assert.ok(!vague.test(r.statement));
});
test('判词无双句号',()=>{
  const l=Liuren.paipan({year:2026,month:12,day:29,hour:14,termName:'冬至'});
  assert.ok(!P.deepReading('liuren',l).statement.includes('。。'));
});

const zwSample=await Ziwei.paipan({year:1990,month:6,day:15,hour:6,solar:true});
Dream.loadData(JSON.parse(fs.readFileSync('data/dream-tables.json','utf8')));
const drSample=Dream.interpret({text:'梦到水'});
test('紫微/梦境不给模棱两可判词',()=>{
  const zr=P.deepReading('ziwei',zwSample);
  assert.ok(!vague.test(zr.statement),zr.statement);
  // 命宫主星按新安星诀（1990-06-15 命宫卯，紫微贪狼同宫）动态断言，防判词漏主星/漏对象
  const mingStar=(zwSample.stars||[]).find(s=>s.gong==='命宫');
  assert.ok(mingStar&&zr.statement.includes(mingStar.name)&&zr.statement.includes('坐命')&&!zr.statement.includes('[object Object]'),zr.statement);
  const dr=P.deepReading('dream',drSample);
  assert.ok(!vague.test(dr.statement),dr.statement);
  assert.ok(dr.statement.includes('水'));
});

test('判词不含免责/模糊尾巴',()=>{
  const cases=[
    ['liuren',Liuren.paipan({year:2026,month:12,day:30,hour:14,termName:'冬至'})],
    ['meihua',Meihua.cast({date:'2026-12-30',num:30})],
    ['hunyin',{totalScore:62,grade:'平',items:[]}],
    ['xiaoliuren',{chain:['大安','速喜','小吉'],verdict:'平',dayGod:{name:'大安'},hourGod:{name:'小吉'}}]
  ];
  for(const [m,d] of cases){
    const s=P.deepReading(m,d).statement;
    assert.ok(!/原文待考|流派有异|吉凶不显|顺逆未明|随缘自处/.test(s),m+': '+s);
  }
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
