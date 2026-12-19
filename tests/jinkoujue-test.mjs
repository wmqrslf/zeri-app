/** 大六壬金口诀：起式/五动/完整解读/独立页 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Jinkoujue as J, PlainReading as P } from '../src/index.js';
const html=fs.readFileSync('index.html','utf8');
const app=fs.readFileSync('app.js','utf8');
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 起式与资料例子一致');
test('戊日未时午位二月戌将 → 人元戊/青龙/酉/午',()=>{
  const shi=J.paiShi({diFen:'午',yueJiangZhi:'戌',hourZhi:'未',dayGan:'戊',isNight:false});
  assert.deepEqual(shi.four.map(x=>x.value),['戊','青龙','酉','午']);
  assert.equal(shi.yongYao.value,'酉'); // 三阳一阴以阴为用
});
test('夜间起课用逆行贵人',()=>{
  const day=J.paiShi({diFen:'午',yueJiangZhi:'戌',hourZhi:'未',dayGan:'戊',isNight:false});
  const night=J.paiShi({diFen:'午',yueJiangZhi:'戌',hourZhi:'未',dayGan:'戊',isNight:true});
  assert.notEqual(day.four[1].value,night.four[1].value);
});
console.log('\n[2] 五动断（生克可计算）');
test('干克方=妻动等可判',()=>{
  const shi=J.paiShi({diFen:'子',yueJiangZhi:'午',hourZhi:'子',dayGan:'庚',isNight:false});
  const wd=J.wuDong(shi);
  assert.ok(wd.known&&Array.isArray(wd.dongs)&&wd.dongs.length>0);
  assert.ok(['吉','凶','平'].includes(wd.verdict));
});
console.log('\n[3] 金口诀完整解读');
test('deepReading 四段式',()=>{
  const shi=J.paiShi({diFen:'午',yueJiangZhi:'戌',hourZhi:'未',dayGan:'戊',isNight:false});
  const wd=J.wuDong(shi);
  const r=P.deepReading('jinkoujue',Object.assign({},shi,wd));
  assert.ok(r.known&&r.verdict&&r.why.length&&r.how&&r.advice.length);
});
console.log('\n[4] 独立页面');
test('导航/视图/输入/按钮齐全',()=>{
  assert.ok(html.includes('data-go="jinkoujue"'));
  assert.ok(html.includes('id="view-jinkoujue"'));
  for(const id of ['jkjDayGan','jkjYueJiang','jkjHour','jkjDiFen','jkjNight','runJkjStandalone']) assert.ok(html.includes('id="'+id+'"'),id);
  assert.ok(app.includes('runJkjStandalone'));
});

console.log('\n[5] 所主表与分类断事');
test('星座/月将所主表可查',()=>{
  const shi=J.paiShi({diFen:'午',yueJiangZhi:'戌',hourZhi:'未',dayGan:'戊',isNight:false});
  const s=J.suoOf(shi);
  assert.ok(s.known && s.shen.name==='青龙' && s.shen.main.includes('财帛'));
  assert.ok(s.jiang && s.jiang.name==='从魁');
});
test('四类断事均可计算',()=>{
  const shi=J.paiShi({diFen:'午',yueJiangZhi:'戌',hourZhi:'未',dayGan:'戊',isNight:false});
  for(const c of ['求财','婚姻','疾病','出行']){
    const r=J.categorize(shi,c);
    assert.ok(r.known,c+' 未识别');
    assert.ok(r.points.length>0,c+' 无判据');
    assert.ok(r.verdict&&r.advice.length>0,c+' 无结论/建议');
  }
});
test('未知分类返回 known:false',()=>{
  const shi=J.paiShi({diFen:'午',yueJiangZhi:'戌',hourZhi:'未',dayGan:'戊'});
  assert.equal(J.categorize(shi,'风水').known,false);
});
test('前端有分类选择',()=>{
  assert.ok(html.includes('id="jkjCategory"'));
  assert.ok(app.includes('J.categorize'));
});

console.log('\n[6] 旺衰与旬空');
test('旺衰：当令旺、我克者死',()=>{
  assert.equal(J.wangShuai('木','卯').state,'旺');
  assert.equal(J.wangShuai('金','午').state,'囚'); // 火克金 → 克我者囚
  assert.equal(J.wangShuai('水','卯').state,'休'); // 水生木
});
test('旬空：甲子空戌亥、甲戌空申酉',()=>{
  assert.deepEqual(J.xunKong('甲子','戌').kongs,['戌','亥']);
  assert.equal(J.xunKong('甲子','戌').isKong,true);
  assert.equal(J.xunKong('甲戌','亥').isKong,false);
});
test('旺衰/旬空修正分类判定',()=>{
  const shi=J.paiShi({diFen:'午',yueJiangZhi:'戌',hourZhi:'未',dayGan:'戊',isNight:false});
  const base=J.categorize(shi,'求财');
  const weak=J.categorize(shi,'求财',{monthZhi:'午',dayGanZhi:'甲子'}); // 用爻酉金处午月=死，且甲子旬空戌亥(酉不空)
  assert.ok(weak.points.some(x=>x.includes('用爻')&&x.includes('月')));
  assert.ok(weak.verdict!==base.verdict || weak.points.length>base.points.length);
});
test('前端有日干支/月支输入',()=>{
  assert.ok(html.includes('id="jkjDayGanZhi"')&&html.includes('id="jkjMonthZhi"'));
  assert.ok(app.includes('J.wangShuai')&&app.includes('J.xunKong'));
});

console.log('\n[7] 三合六合与星将干');
test('星干/将干按五鼠遁配出',()=>{
  // 原文例：甲日、方午 → 子甲子、卯丁卯(将)、辰戊辰(星)、午庚(人元)
  const shi=J.paiShi({diFen:'午',yueJiangZhi:'戌',hourZhi:'未',dayGan:'甲',isNight:false});
  assert.ok(shi.starGan && /^[甲乙丙丁戊己庚辛壬癸]$/.test(shi.starGan));
  assert.ok(shi.jiangGan && /^[甲乙丙丁戊己庚辛壬癸]$/.test(shi.jiangGan));
  assert.ok(shi.four[1].full.startsWith(shi.starGan));
  assert.ok(shi.four[2].full.startsWith(shi.jiangGan));
});
test('三合局可判（含半合）',()=>{
  const shi=J.paiShi({diFen:'戌',yueJiangZhi:'寅',hourZhi:'午',dayGan:'甲',isNight:false});
  assert.ok(Array.isArray(shi.sanhe)&&shi.sanhe.some(g=>g.element==='火'&&g.hit.length>=2),'应识别寅午戌火局半合');
});
test('六合可判（子丑）',()=>{
  const shi=J.paiShi({diFen:'子',yueJiangZhi:'子',hourZhi:'亥',dayGan:'甲',isNight:false});
  assert.ok(shi.liuhe.length>0,'应识别六合');
});
test('合局修正分类判定',()=>{
  const shi=J.paiShi({diFen:'子',yueJiangZhi:'子',hourZhi:'亥',dayGan:'甲',isNight:false});
  const r=J.categorize(shi,'求财',{});
  assert.ok(r.points.some(x=>x.includes('三合')||x.includes('六合')),'求财应体现合局');
});
test('前端显示星将干与合局',()=>{
  assert.ok(app.includes('shi.starGan')&&app.includes('shi.heSummary'));
});

console.log('\n[8] 白话层覆盖金口诀全部维度');
test('完整解读含合局/星将干/旺衰',()=>{
  const shi=J.paiShi({diFen:'子',yueJiangZhi:'子',hourZhi:'亥',dayGan:'甲',isNight:false});
  const cat=J.categorize(shi,'求财',{monthZhi:'子',dayGanZhi:'甲子'});
  const r=P.deepReading('jinkoujue',Object.assign({},shi,J.wuDong(shi),cat));
  assert.ok(r.why.some(x=>x.includes('合局')));
  assert.ok(r.why.some(x=>x.includes('配天干')));
  assert.ok(r.why.some(x=>x.includes('为「')));
  assert.ok(!r.why.some(x=>x.includes('旺相有力、休囚无力')),'不应带通用尾巴');
});
test('六合不重复列',()=>{
  const shi=J.paiShi({diFen:'子',yueJiangZhi:'子',hourZhi:'亥',dayGan:'甲',isNight:false});
  assert.equal((shi.heSummary.match(/六合/g)||[]).length,1);
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
