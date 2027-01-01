/** 全年运程引擎验证（流年总论 + 十二节气月） */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { NianYun } from '../src/nian-yun.js';
import { Hunyin } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('流年干支与纳音：2027 丁未（天河水）按立春换年',()=>{
  const ln=NianYun.nianYunOf({ganzhi:{year:{name:'庚午'},month:{name:'壬午'},day:{name:'甲寅'},hour:{name:'甲子'}},dayMaster:'甲',yongshen:['水'],jishen:['土']},2027).liuNian;
  assert.equal(ln.gz,'丁未');
  assert.equal(ln.nayin,'天河水');
  assert.equal(ln.shiShen,'伤官');   // 甲日主见丁：木生火、阴阳异 → 伤官
});

test('五虎遁逐月干支：丁年壬寅起、序列完整十二节气月',()=>{
  const chart={ganzhi:{year:{name:'庚午'},month:{name:'壬午'},day:{name:'甲寅'},hour:{name:'甲子'}},dayMaster:'甲',yongshen:['水'],jishen:['土']};
  const r=NianYun.nianYunOf(chart,2027);
  assert.ok(r.known);
  assert.deepEqual(r.months.map(m=>m.gz),['壬寅','癸卯','甲辰','乙巳','丙午','丁未','戊申','己酉','庚戌','辛亥','壬子','癸丑']);
  assert.equal(r.months[0].localDate,'2027-2-4'); // 2027年立春约2月4日
});

test('太岁关系：命局年支未值太岁（2027丁未）',()=>{
  const chart={ganzhi:{year:{name:'辛未'},month:{name:'甲午'},day:{name:'丙寅'},hour:{name:'戊子'}},dayMaster:'丙',yongshen:['木'],jishen:['金']};
  const r=NianYun.nianYunOf(chart,2027);
  assert.equal(r.liuNian.zhiTaiSui,true);   // 年支未=值太岁
  const chart2={ganzhi:{year:{name:'辛丑'},month:{name:'甲午'},day:{name:'丙寅'},hour:{name:'戊子'}},dayMaster:'丙',yongshen:['木'],jishen:['金']};
  const r2=NianYun.nianYunOf(chart2,2027);
  assert.equal(r2.liuNian.chongTaiSui,true); // 年支丑冲未=冲太岁
});

test('逐月判词：非空、含判词行与建议行、无 [object Object]',()=>{
  const chart={ganzhi:{year:{name:'庚午'},month:{name:'壬午'},day:{name:'甲寅'},hour:{name:'甲子'}},dayMaster:'甲',yongshen:['水'],jishen:['土']};
  const r=NianYun.nianYunOf(chart,2027);
  for(const m of r.months){
    assert.ok(m.statement.length>40,m.gz);
    assert.ok(m.statement.includes('依据：'),m.gz);
    assert.ok(m.statement.includes('建议：'),m.gz);
    assert.ok(!m.statement.includes('[object Object]'),m.gz);
    assert.ok(m.statement.split('\n')[0].includes('运势评「'),m.gz);
  }
});

test('地支关系：冲刑害合判定（zhiRel）',()=>{
  assert.equal(NianYun.zhiRel('子','午').type,'冲');
  assert.equal(NianYun.zhiRel('子','丑').type,'合');
  assert.equal(NianYun.zhiRel('寅','巳').type,'刑');
  assert.equal(NianYun.zhiRel('子','未').type,'害');
  assert.equal(NianYun.zhiRel('未','未').type,'值');
  assert.equal(NianYun.zhiRel('辰','酉').type,'合');
});

test('端到端：Hunyin 排盘 + 2027 流年（跨模块）',async()=>{
  const chart=await Hunyin.paipan({year:1990,month:6,day:15,hour:6,gender:'男'});
  const r=NianYun.nianYunOf(chart,2027);
  assert.ok(r.known&&r.months.length===12);
  assert.ok(r.summary.length>30);
});

test('涉及面：八领域俱全、注意事项与解决办法非空',()=>{
  const chart={ganzhi:{year:{name:'庚午'},month:{name:'壬午'},day:{name:'甲寅'},hour:{name:'甲子'}},dayMaster:'甲',yongshen:['水'],jishen:['土']};
  const r=NianYun.nianYunOf(chart,2027);
  const names=['事业官禄','财运','健康','感情婚姻','家庭六亲','人际口舌','学业文书','出行变动'];
  for(const m of r.months){
    assert.deepEqual(m.domains.map(d=>d.name),names,m.gz);
    for(const d of m.domains){
      assert.ok(['顺','平','注意','谨慎'].includes(d.state),`${m.gz}${d.name}`);
      assert.ok(d.note&&d.note.length>=2,`${m.gz}${d.name} note`);
      assert.ok(d.advice&&d.advice.length>=2,`${m.gz}${d.name} advice`);
    }
  }
});

test('全年重点提示：最旺/最慎月、驿马月、太岁提示',()=>{
  const chart={ganzhi:{year:{name:'辛未'},month:{name:'甲午'},day:{name:'丙寅'},hour:{name:'戊子'}},dayMaster:'丙',yongshen:['木'],jishen:['金']};
  const r=NianYun.nianYunOf(chart,2027); // 未年值太岁
  assert.ok(r.highlights.some(h=>h.includes('最旺月')));
  assert.ok(r.highlights.some(h=>h.includes('最需谨慎月')));
  assert.ok(r.highlights.some(h=>h.includes('值太岁')));
  assert.ok(r.highlights.some(h=>h.includes('驿马月')||h.includes('驿马'))); // 午日?? 年支未→驿马巳
});

test('大运接入：十年基调×流年触发（复用 daYunAtAge）',async()=>{
  const c=await Hunyin.paipan({year:1990,month:6,day:15,hour:6,gender:'男'});
  const r=NianYun.nianYunOf(c,2027);
  assert.ok(r.daYun);
  assert.equal(r.daYun.ganzhi,'乙酉');       // 37岁起（虚岁38）
  assert.equal(r.daYun.xuAge,38);
  assert.ok(r.summary.includes('当前大运乙酉'));
  assert.ok(r.highlights.some(h=>h.includes('当前大运')));
});

test('逐月神煞与可用/避开日（六合三合/月破岁破三煞）',()=>{
  const c={ganzhi:{year:{name:'庚午'},month:{name:'壬午'},day:{name:'甲寅'},hour:{name:'甲子'}},dayMaster:'甲',yongshen:['水'],jishen:['土']};
  const r=NianYun.nianYunOf(c,2027);
  for(const m of r.months){
    assert.ok(m.shenSha&&Array.isArray(m.shenSha.sanShaZhis)&&m.shenSha.sanShaZhis.length===3,m.gz);
    assert.ok(m.dayHints&&Array.isArray(m.dayHints.goodDays)&&Array.isArray(m.dayHints.avoidDays),m.gz);
    assert.ok(m.dayHints.avoidDays.length>=1,m.gz);
    for(const d of m.dayHints.goodDays) assert.ok(!d.reason.includes('三合')||d.gz[1]!==m.monthZhi,`${m.gz} 同支误判三合`);
  }
});

test('前端接入（八字页入口）',()=>{
  const html=fs.readFileSync('index.html','utf8');
  assert.ok(html.includes('runNianYun')&&html.includes('nianYunYear')&&html.includes('nianYunResult'));
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('runNianYun')&&app.includes('全年运程'));
  const sw=fs.readFileSync('sw.js','utf8');
  assert.ok(sw.includes('./src/nian-yun.js'), 'sw.js 必须收录 nian-yun.js');
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
