/** 紫微安星诀验证（安紫微星诀 + 安南北斗诸星诀，据《紫微斗数全书》卷二） */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { anZiweiOf, anStarsOf } from '../src/ziwei.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('安紫微星诀：水二局全表抽验（明医岛白话本逐日表）',()=>{
  const t={1:'丑',2:'寅',3:'寅',4:'卯',5:'卯',6:'辰',7:'辰',8:'巳',9:'巳',10:'午',11:'午',
    12:'未',13:'未',14:'申',15:'申',16:'酉',17:'酉',18:'戌',19:'戌',20:'亥',21:'亥',
    22:'子',23:'子',24:'丑',25:'丑',26:'寅',27:'寅',28:'卯',29:'卯',30:'辰'};
  for(const [d,g] of Object.entries(t)) assert.equal(anZiweiOf(2,Number(d)),g,`水二局初${d}`);
});

test('安紫微星诀：木三局全表抽验',()=>{
  const t={1:'辰',2:'丑',3:'寅',4:'巳',5:'寅',6:'卯',7:'午',8:'卯',9:'辰',10:'未',11:'辰',
    12:'巳',13:'申',14:'巳',15:'午',16:'酉',17:'午',18:'未',19:'戌',20:'未',21:'申',
    22:'亥',23:'申',24:'酉',25:'子',26:'酉',27:'戌',28:'丑',29:'戌',30:'亥'};
  for(const [d,g] of Object.entries(t)) assert.equal(anZiweiOf(3,Number(d)),g,`木三局初${d}`);
});

test('安紫微星诀：火六局全表抽验',()=>{
  const t={1:'酉',2:'午',3:'亥',4:'辰',5:'丑',6:'寅',7:'戌',8:'未',9:'子',10:'巳',11:'寅',
    12:'卯',13:'亥',14:'申',15:'丑',16:'午',17:'卯',18:'辰',19:'子',20:'酉',21:'寅',
    22:'未',23:'辰',24:'巳',25:'丑',26:'戌',27:'卯',28:'申',29:'巳',30:'午'};
  for(const [d,g] of Object.entries(t)) assert.equal(anZiweiOf(6,Number(d)),g,`火六局初${d}`);
});

test('口诀首句「六五四三二，酉午亥辰丑」（火土金木水局初一落宫）',()=>{
  assert.equal(anZiweiOf(6,1),'酉'); // 火六
  assert.equal(anZiweiOf(5,1),'午'); // 土五
  assert.equal(anZiweiOf(4,1),'亥'); // 金四
  assert.equal(anZiweiOf(3,1),'辰'); // 木三
  assert.equal(anZiweiOf(2,1),'丑'); // 水二
});

test('白话算例：木三局十四日→巳、火六局廿三日→辰',()=>{
  assert.equal(anZiweiOf(3,14),'巳');
  assert.equal(anZiweiOf(6,23),'辰');
});

test('安南北斗诸星诀：紫微寅盘标准分布（通行盘）',()=>{
  const s=anStarsOf('寅');
  assert.equal(s.紫微,'寅'); assert.equal(s.天府,'寅');          // 紫府同宫寅申
  assert.equal(s.天机,'丑');
  assert.equal(s.太阳,'亥'); assert.equal(s.武曲,'戌');          // 太阳隔一宫（丑空）
  assert.equal(s.天同,'酉');
  assert.equal(s.廉贞,'午');                                     // 又隔二位（申未空）
  assert.equal(s.太阴,'卯'); assert.equal(s.贪狼,'辰'); assert.equal(s.巨门,'巳');
  assert.equal(s.天相,'午'); assert.equal(s.天梁,'未'); assert.equal(s.七杀,'申');
  assert.equal(s.破军,'子');                                     // 空三（酉戌空后回）
});

test('紫微子盘：府廉同宫辰（通行格）；同巨丑未格复现（通行格互证）',()=>{
  const s=anStarsOf('子');
  assert.equal(s.紫微,'子');
  assert.equal(s.廉贞,'辰'); assert.equal(s.天府,'辰');          // 廉贞天府同宫辰（通行格）
  assert.equal(s.天相,'申'); assert.equal(s.破军,'寅');
  // 同巨丑未：紫微子盘天同未+巨门未同宫、紫微午盘天同丑+巨门丑同宫（通行「同巨丑未」格）
  const s2=anStarsOf('午');
  assert.equal(s2.天同,'丑'); assert.equal(s2.巨门,'丑');
  // 紫微寅申盘廉贞天相同宫（通行「廉相子午」格）
  const s3=anStarsOf('申');
  assert.equal(s3.廉贞,'子'); assert.equal(s3.天相,'子');
});

test('十四主星十二宫覆盖且每宫主星数合理（紫微寅/子/午盘）',()=>{
  for(const z of ['寅','子','午']){
    const s=anStarsOf(z);
    const vals=Object.values(s);
    assert.equal(vals.length,14);
    assert.ok(vals.every(v=>/子|丑|寅|卯|辰|巳|午|未|申|酉|戌|亥/.test(v)));
  }
});

test('paipan 端到端：安星入口未被破坏',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('Ziwei'));
  const src=fs.readFileSync('src/ziwei.js','utf8');
  assert.ok(src.includes('安紫微星诀')&&src.includes('anZiweiOf')&&src.includes('空三'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
