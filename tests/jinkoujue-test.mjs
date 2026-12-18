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

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
