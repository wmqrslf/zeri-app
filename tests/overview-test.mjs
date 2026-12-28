/** overview 汇总：覆盖所有模块、用四段式 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PlainReading as P } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 单模块汇总');
test('单个奇门也能汇总',()=>{
  const r=P.overview({qimen:{dun:'阳',ju:2,patterns:[],wuBuYu:{hit:false}}});
  assert.ok(r.known);
  assert.ok(r.headline.includes('奇门')&&r.headline.includes('判词：'));
  assert.ok(r.readings.length===1&&r.readings[0].why.length>0);
});
console.log('\n[2] 多模块汇总');
test('10个模块都能进总览',()=>{
  const inputs={
    qimen:{dun:'阳',ju:2,patterns:[]},
    liuren:{siKe:['a'],sanChuan:{'初':'酉'},keShi:{name:'比用',note:'取用'},yuejiang:{jiang:'大吉'}},
    taiyi:{classic:{row:{taibiGong:7},he:{known:true,he:'和'},suan:{duoShao:{win:'主败'},wuYin:{known:true,wuyin:'比征'}}}},
    liuyao:{verdict:'小吉',yongShen:{name:'妻财',verdict:'旺'},shiYing:{shi:3,ying:6}},
    meihua:{verdict:'吉',tiYong:{ti:'乾',yong:'坤',element:'金',relation:'比和'},hu:{name:'互'}},
    bazi:{ganzhi:{year:{name:'庚午'},month:{name:'壬午'},day:{name:'辛卯'}},dayMaster:'辛',yongshen:['土','金'],daYun:[{}]},
    naming:{name:'李哲瑾',verdict:'吉',scores:{wuge:93,total:86},_wugeDetail:{},wuxing:{match:'吉'},sane:{verdict:'平',config:'比和'},yinyi:{tone:{verdict:'平'}}},
    hunyin:{totalScore:55,grade:'平',items:[{title:'生肖',verdict:'凶'},{title:'纳音',verdict:'吉'}]},
    xiaoliuren:{chain:['大安','速喜','小吉'],verdict:'吉',dayGod:{name:'大安'},hourGod:{name:'小吉'},combo:'大安加小吉'},
    jinkoujue:{four:[{name:'人元',value:'甲'},{name:'星座',value:'青龙'},{name:'月将',value:'丑'},{name:'地分',value:'子'}],yongYao:{name:'月将',value:'丑'},yongRule:'二阴二阳',dongs:[],heSummary:'六合子丑',starGan:'甲',jiangGan:'乙'}
  };
  const r=P.overview(inputs);
  assert.ok(r.known);
  assert.ok(r.readings.length===10,'实际='+r.readings.length);
  for(const rd of r.readings){ assert.ok(rd.verdict&&rd.why.length>0&&rd.how&&rd.advice.length>0, rd.name+' 四段式不全'); }
  assert.ok(r.plain.includes('为什么')&&r.plain.includes('意味着'));
});
console.log('\n[3] 无输入');
test('无输入返回 known:false',()=>{
  assert.equal(P.overview({}).known,false);
});

console.log('\n[4] 前端总览入口');
test('导航/视图/按钮/收集器齐全',()=>{
  const html=fs.readFileSync('index.html','utf8');
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(html.includes('data-go="overview"')&&html.includes('id="view-overview"'));
  assert.ok(html.includes('id="runOverview"'));
  assert.ok(app.includes('function runOverview'));
  for(const k of ['qimenStandaloneLast','liurenStandaloneLast','taiyiStandaloneLast','liuyaoLast','mhLast','baziStandaloneLast','nmLast','lastHunyinResult','xlrsLast','jkjStandaloneLast']) assert.ok(app.includes(k),k);
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
