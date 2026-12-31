/** 太乙诸基（卷五）：君臣民基/五福/大游/小游/四神/天乙/直符 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TaiyiJi as J } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('五福原书自例：开元十二年辽东十一年',()=>{
  const w=J.wuFuOf(724);
  assert.equal(w.jinian,13331);
  assert.equal(w.r225,56);          // 13331÷225=59余56
  assert.equal(w.gongShu,1);        // 56÷45=1余11 → 第二宫
  assert.equal(w.ruGong,11);        // 入宫11年
  assert.ok(w.gong.includes('黄始·艮(辽东)'));
  assert.ok(w.summary.includes('入宫第11年'));
});

test('君臣民基：近元611与远元285011去360同余',()=>{
  assert.equal(285011 % 360, 251);
  assert.equal(611 % 360, 251);
  // 2026年三基已知输出（近元系）
  const a=J.allOf(2026);
  const jun=a.items[0], chen=a.items[1], min=a.items[2];
  assert.equal(jun.jinian, 285011 + (2026-724));
  assert.ok(jun.bang && chen.bang && min.bang);
});

test('五福/大游/小游积年体系并列',()=>{
  assert.equal(J.WUFU_BASE.jinian, 13331);
  assert.equal(J.YOU_BASE.jinian, 3361);
  const dy=J.daYouOf(724);
  assert.equal(dy.jinian,13331);
  const xy=J.xiaoYouOf(724);
  assert.equal(xy.jinian,3361);
  assert.equal(xy.r240,1);          // 3361÷240=14余1
  assert.equal(xy.gongShu,0);       // 1÷24 → 宫数0
  assert.equal(xy.gong,1);          // 一宫入宫1年
});

test('四神：一纪36年=12宫位（九宫含中五+絳明玉）',()=>{
  const s=J.siShenOf(724);
  assert.equal(s.r180,121);         // 3361÷180=18余121
  assert.equal(s.jiShu,3);          // 121÷36=3余13 → 第四纪
  assert.ok(s.jiName.includes('壬子'));
  assert.equal(s.ruJi,13);
  assert.equal(s.gongShu,4);        // 13÷3=4余1 → 第5位=五宫
  assert.equal(s.wei,'五宫');
  assert.equal(s.ruGong,1);
});

test('天乙/直符：起宫与循环序列',()=>{
  const ty=J.tianYiOf(724), zf=J.zhiFuOf(724);
  assert.equal(ty.ruJi,13);
  assert.equal(ty.gongShu,4);       // 13÷3=4 → 序列[6,7,8,9,3]第5位=三宫
  assert.equal(ty.wei,'三宫');
  assert.equal(zf.gongShu,4);       // 序列[5,6,7,8,9,3]第5位=九宫
  assert.equal(zf.wei,'九宫');
  // 循环性：36年后同位
  assert.equal(J.tianYiOf(724+36).wei, ty.wei);
  assert.equal(J.zhiFuOf(724+36).wei, zf.wei);
});

test('前端接入与溯源文档',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('TaiyiJi')&&app.includes('诸基太乙·卷五'));
  const sw=fs.readFileSync('sw.js','utf8');
  assert.ok(sw.includes('./src/taiyi-ji.js'), 'sw.js 必须收录 taiyi-ji.js');
  assert.ok(fs.readdirSync('docs/协纪原文',{recursive:true}).some(f=>f.includes('太乙金镜式经-卷五诸基太乙')));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
