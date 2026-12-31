/** 太乙卷一积算与卷二宫序 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TaiyiSuiji as S } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('开元十二年原典算例逐级吻合',()=>{
  const r=S.suijiOf(724);
  assert.equal(r.jinian,1937281);
  assert.equal(r.r360,121);
  assert.equal(r.r72,49);
  assert.equal(r.r24,1);
  assert.equal(r.q3,0);
  assert.equal(r.rem3,1);
  assert.equal(r.gong,1);
  assert.equal(r.gua,'乾');
  assert.equal(r.endpoint,false);
  assert.ok(r.summary.includes('乾1宫')&&r.summary.includes('入宫第1年'));
});
test('卷二宫序一乾二离三艮四震六兑七坤八坎九巽',()=>{
  assert.deepEqual(S.GONG_GUA,{1:'乾',2:'离',3:'艮',4:'震',6:'兑',7:'坤',8:'坎',9:'巽'});
});
test('余0端点如实标注待考',()=>{
  const r=S.suijiOf(724,{baseJinian:1937281+2}); // r24=3 → q3=1,rem3=0
  assert.equal(r.endpoint,true);
  assert.ok(r.summary.includes('待考'));
});
test('四计口径辨析：岁/时已落地，月/日条文已得常数待考',()=>{
  const n=S.SCALES_NOTE;
  assert.ok(n&&n.known&&n.scales.length===4);
  assert.equal(n.scales[0].status,'已落地');
  assert.equal(n.scales[1].status,'条文已得·常数待考');
  assert.equal(n.scales[2].status,'条文已得·常数待考');
  assert.equal(n.scales[3].status,'已落地');
  assert.ok(n.note.includes('不可互套'));
});

test('时计纯算：阳遁起一宫顺行/阴遁起九宫逆行/计神寅申',()=>{
  // 时实0：阳遁乾1宫计神寅（直使法"夜半甲子太乙在一宫…计神寅"）；阴遁巽9宫计神申（"夏至起巽…計神申"）
  const L0=S.shiJiLayout(0);
  assert.equal(L0.yang.gua+L0.yang.gong,'乾1');
  assert.equal(L0.yang.jiShen,'寅');
  assert.equal(L0.yin.gua+L0.yin.gong,'巽9');
  assert.equal(L0.yin.jiShen,'申');
  // 三时一移：时实3→阳遁宫2/阴遁宫8；时实6→宫3/宫7
  assert.equal(S.shiJiLayout(3).yang.gong,2);
  assert.equal(S.shiJiLayout(3).yin.gong,8);
  assert.equal(S.shiJiLayout(6).yang.gong,3);
  assert.equal(S.shiJiLayout(6).yin.gong,7);
  // 周法24循环：时实24≡0
  assert.equal(S.shiJiLayout(24).r24,0);
  // 计神逆行：阳遁 r12=1→丑；阴遁 r12=1→未
  assert.equal(S.shiJiLayout(1).yang.jiShen,'丑');
  assert.equal(S.shiJiLayout(1).yin.jiShen,'未');
  // 不游中五：遍历 r24 全程不含宫5
  for(let s=0;s<96;s++){
    const L=S.shiJiLayout(s);
    assert.notEqual(L.yang.gong,5);
    assert.notEqual(L.yin.gong,5);
  }
});

test('时计集成：定二至/时实链/落宫与纯算一致',()=>{
  const r=S.shiJiOf(2026,12,25,14);
  assert.ok(r.known);
  assert.ok(r.label==='冬至'||r.label==='夏至');
  assert.ok(r.dun==='阳遁'||r.dun==='阴遁');
  // 时实可复算：daysSince×12+二至时数+所求时数
  const L=S.shiJiLayout(r.shiShi);
  const side=r.dun==='阳遁'?L.yang:L.yin;
  assert.equal(r.gong,side.gong);
  assert.equal(r.jiShen,side.jiShen);
  assert.equal(r.r24,L.r24);
  // 时辰数与小时一致（14时=未 idx7）
  assert.ok(r.steps.some(x=>x.label==='二至以来'&&Number(x.value.split(' ')[0])>=0));
});

test('岁计入纪与计神：条文落地且与卷三复现吻合',()=>{
  const r=S.suijiOf(724);
  assert.equal(r.jiShen,'丑');           // 卷三复现：724→计神丑
  assert.equal(r.jiXu,3);                // r360=121 → 纪数2 → 第三纪
  assert.equal(r.ruJi,1);                // 入纪1年
  const r2=S.suijiOf(723);
  assert.equal(r2.jiShen,'寅');          // 卷三复现：723→计神寅
  assert.ok(r.summary.includes('计神丑')&&r.summary.includes('第3纪'));
});

test('原书日计自举例：周纪法360复核（识典卷一）',()=>{
  // 识典原文：积至梁天监三年六月八日凡得707,501,061日，以周纪法除之得1,965,280不尽（261）
  const total=707501061;
  assert.equal(Math.floor(total/360),1965280);
  assert.equal(total%360,261);
  // 不尽261以纪法60除之得4不尽21→入第五纪（算外）
  assert.equal(Math.floor(261/60),4);
  assert.equal(261%60,21);
});

test('直使法六纪锚点互证：太乙宫一六交替/计神寅（卷一推求阳遁太乙直使法）',()=>{
  // 原文：乾一纪夜半甲子太乙在一宫武德为天目计神寅；乾二纪六宫地主；乾三纪一宫大炅；乾四纪六宫武德；乾五纪一宫地主；乾六纪六宫大炅
  // 每纪60时辰，时实=0/60/120/180/240/300
  const expect=[[0,1],[60,6],[120,1],[180,6],[240,1],[300,6]];
  for(const [t,gong] of expect){
    const L=S.shiJiLayout(t);
    assert.equal(L.yang.gong,gong,`时实${t}`);
    assert.equal(L.yang.jiShen,'寅',`时实${t} 计神`);
  }
});

test('前端接入与溯源文档',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('TaiyiSuiji')&&app.includes('太乙岁计·卷一积算'));
  assert.ok(app.includes('太乙时计·冬夏二至后')&&app.includes('taiyiHour'));
  assert.ok(fs.readdirSync('docs/协纪原文',{recursive:true}).some(f=>f.includes('太乙金镜式经-卷一积算与卷二宫序')));
  assert.ok(fs.readdirSync('docs/协纪原文',{recursive:true}).some(f=>f.includes('太乙金镜式经-卷一月日时计条文')));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
