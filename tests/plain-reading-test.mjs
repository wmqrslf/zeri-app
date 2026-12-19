/** 白话解读层测试 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PlainReading as P, Qimen, Taiyi, Zaoming } from '../src/index.js';

let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

Qimen.loadTables(JSON.parse(fs.readFileSync('data/qimen-tables.json','utf8')));
Taiyi.loadTables(JSON.parse(fs.readFileSync('data/taiyi-tables.json','utf8')));

console.log('\n[1] 奇门白话');
test('五不遇时→提醒避开，不用术语', () => {
  const r=P.qimenReading({dun:'阳',ju:2,wuBuYu:{hit:true}});
  assert.equal(r.tone,'偏谨慎');
  assert.ok(r.plain.includes('换个时辰') && !r.plain.includes('干克'));
  assert.ok(r.actions.some(a=>a.includes('避开')));
});
test('典籍置闰判定进白话', () => {
  const r=P.qimenReading({dun:'阳',ju:2,classic:{zhirun:{known:true,state:'超神',superDays:7}}});
  assert.ok(r.plain.includes('超神') && r.plain.includes('7天'));
});
test('无盘返回 known:false', () => {
  assert.equal(P.qimenReading({}).known,false);
});

console.log('\n[2] 八字喜用白话');
test('喜用土金→人话，不堆五行术语', () => {
  const r=P.yongshenReading({yongshen:['土','金'],jishen:['木']});
  assert.ok(r.plain.includes('稳定') && r.plain.includes('果断'));
  assert.ok(r.plain.includes('少碰') && r.plain.includes('木'));
  assert.ok(r.actions.length>0);
});

console.log('\n[3] 太乙白话');
test('典籍起局→和否/多少变人话', () => {
  const pan=Taiyi.paipan({year:2026,month:12,day:23,hour:8});
  const r=P.taiyiReading(pan);
  assert.equal(r.known,true);
  assert.ok(r.plain.includes('太乙') && r.plain.includes('局'));
  assert.ok(r.headline.length>0);
});
test('主动方占优→可以进取', () => {
  const r=P.taiyiReading({classic:{row:{taibiGong:4},he:{known:true,he:'和',benefit:'客'},suan:{duoShao:{win:'客胜'}}}});
  assert.equal(r.tone,'偏进');
  assert.ok(r.headline.includes('进取'));
  assert.ok(r.actions.some(a=>a.includes('主动')));
});

console.log('\n[4] 统一入口');
test('多引擎合成一段白话', () => {
  const o=P.overview({
    qimen:{dun:'阳',ju:2,wuBuYu:{hit:true}},
    bazi:{ganzhi:{year:{name:'庚午'},month:{name:'壬午'},day:{name:'辛卯'}},dayMaster:'辛',yongshen:['水']},
    taiyi:{classic:{row:{taibiGong:4},he:{known:true,he:'不和',benefit:'未分'}}}
  });
  assert.equal(o.known,true);
  assert.equal(o.readings.length,3);
  assert.ok(o.plain.includes('【奇门】') && o.plain.includes('【八字命盘】') && o.plain.includes('【太乙】'));
  assert.ok(o.plain.includes('为什么') && o.plain.includes('意味着'));
  assert.ok(o.actions.length>0);
});

console.log('\n[5] 候选日卡片白话');
test('吉日→"这是个好日子，几个流派都看好"', () => {
  const r=P.resultCardReading({grade:'吉',score:82,packResults:[{verdict:'吉'},{verdict:'宜'},{verdict:'平'}]});
  assert.ok(r.headline.includes('好日子') && r.headline.includes('2个流派'));
  assert.equal(r.tone,'吉');
});
test('慎用+命主冲突→提醒', () => {
  const r=P.resultCardReading({grade:'慎用',score:55,packResults:[{verdict:'凶'},{verdict:'吉'}],zaoming:{verdict:'吉'},multi:{conflicts:[1,2]}});
  assert.ok(r.headline.includes('谨慎') && r.headline.includes('冲突') && r.headline.includes('补益命主'));
  assert.equal(r.tone,'谨慎');
});
test('白话用中文不用英文', () => {
  const r=P.resultCardReading({grade:'中',score:60,packResults:[]});
  assert.ok(!/[a-zA-Z]/.test(r.headline+r.plain));
});

console.log('\n[6] 起名白话');
test('吉名→好话+补益说明', () => {
  const r=P.namingReading({name:'王哲瑾',verdict:'吉',scores:{total:80,wuge:72,sanHe:70,wuxing:100,yinyi:70},wuxing:{match:'吉',nameElements:[{source:'康熙字典'}]},sane:{verdict:'吉'},_wugeDetail:{}});
  assert.ok(r.headline.includes('不错') && r.headline.includes('康熙字典'));
  assert.equal(r.tone,'吉');
});
test('五格算不出→如实说明不装精确', () => {
  const r=P.namingReading({name:'王',verdict:'平',scores:{total:55},_wugeDetail:null});
  assert.ok(r.headline.includes('没能精确算'));
  assert.ok(r.actions.some(a=>a.includes('笔画表内')));
});
test('无名字返回 known:false', () => {
  assert.equal(P.namingReading({}).known,false);
});

console.log('\n[7] 合婚白话');
test('高分合婚→好话+留意项', () => {
  const r=P.hunyinReading({totalScore:82,grade:'吉',items:[{verdict:'吉'},{verdict:'吉'},{verdict:'凶'}]});
  assert.ok(r.headline.includes('很合') && r.headline.includes('2项配合得好') && r.headline.includes('1项需要留意'));
  assert.equal(r.tone,'吉');
});
test('简化评分→如实说明', () => {
  const r=P.hunyinReading({totalScore:55,grade:'平',fallback:true,items:[]});
  assert.ok(r.headline.includes('简化评分'));
});

console.log('\n[8] 判词口径边界（防"不吉"误判）');
test('候选卡：不吉不算好', () => {
  const r=P.resultCardReading({grade:'中',score:60,packResults:[{verdict:'不吉'},{verdict:'大吉'}]});
  assert.ok(!r.headline.includes('2个流派'));
});
test('合婚：无冲无克不算凶', () => {
  const r=P.hunyinReading({totalScore:80,grade:'吉',items:[{verdict:'无冲无克'},{verdict:'上等'}]});
  assert.ok(r.headline.includes('1项配合得好'));
  assert.ok(!r.headline.includes('需要留意'));
});

console.log('\n[9] 边界');
test('边界含不构成现实决策依据', () => {
  assert.ok(P.boundaryNote().includes('不构成现实决策依据'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
