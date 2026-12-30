/** 去除通用建议套话：各模块建议基于已算信号 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PlainReading as P, Liuren, Jinkoujue, Hunyin, Meihua } from '../src/index.js';
Liuren.loadTables(JSON.parse(fs.readFileSync('data/liuren-tables.json','utf8')));
Meihua.loadTables(JSON.parse(fs.readFileSync('data/meihua-tables.json','utf8')));
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};
const cliche=/一课只断一事|把八字当自我认知|把命盘当自我认知|关键仍看现实条件与沟通|重大决定仍看现实努力/;

test('源码已无跨模块套话',()=>{
  const s=fs.readFileSync('src/plain-reading.js','utf8');
  assert.ok(!cliche.test(s),'仍有套话');
});
test('金口诀按五动/旬空给具体建议',()=>{
  const jk=Jinkoujue.paiShi({diFen:'午',yueJiangZhi:'丑',hourZhi:'未',dayGan:'丙',isNight:false});
  const r=P.deepReading('jinkoujue',jk);
  assert.ok(r.advice.length&&!cliche.test(r.advice.join('')));
});
test('大六壬按课式给具体建议',()=>{
  const l=Liuren.paipan({year:2026,month:12,day:30,hour:14,termName:'冬至'});
  const r=P.deepReading('liuren',l);
  assert.ok(r.advice.some(a=>/退路|初传/.test(a)),r.advice.join('|'));
});
test('八字按喜用与月令给具体建议',()=>{
  const bz=Hunyin.paipan({year:1990,month:6,day:15,hour:6,gender:'男'});
  const r=P.deepReading('bazi',bz);
  assert.ok(r.advice.some(a=>/五行方向靠/.test(a)));
  assert.ok(r.advice.some(a=>/生于.*月/.test(a)));
});
test('小六壬按落宫给具体建议',()=>{
  const r=P.deepReading('xiaoliuren',{chain:['大安','速喜','小吉'],verdict:'速喜',dayGod:{name:'大安'},hourGod:{name:'速喜'}});
  assert.ok(r.advice.some(a=>/速喜|尽早/.test(a)),r.advice.join('|'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
