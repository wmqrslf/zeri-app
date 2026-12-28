/** 协纪月神日神8组起例 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ShenshaMonth as M } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('天恩15日（甲子戊辰/己卯癸未/己酉癸丑）',()=>{
  for(const d of ['甲子','戊辰','己卯','癸未','己酉','癸丑']) assert.ok(M.monthShenshaOf(d,'寅').hits.some(x=>x.name==='天恩'),d);
  assert.ok(!M.monthShenshaOf('己巳','寅').hits.some(x=>x.name==='天恩'));
});
test('天愿逐月表',()=>{
  const tbl={寅:'甲午',卯:'甲戌',辰:'乙酉',巳:'丙子',午:'丁丑',未:'戊午',申:'甲寅',酉:'丙辰',戌:'辛卯',亥:'戊辰',子:'甲子',丑:'癸未'};
  for(const [m,d] of Object.entries(tbl)) assert.ok(M.monthShenshaOf(d,m).hits.some(x=>x.name==='天愿'),m+d);
});
test('母仓/四相按季',()=>{
  assert.ok(M.monthShenshaOf('乙亥','寅').hits.some(x=>x.name==='母仓'));
  assert.ok(M.monthShenshaOf('丙子','寅').hits.some(x=>x.name==='四相'));
});
test('四废/四忌/四穷',()=>{
  assert.ok(M.monthShenshaOf('庚申','寅').hits.some(x=>x.name==='四废'));
  assert.ok(M.monthShenshaOf('甲子','寅').hits.some(x=>x.name==='四忌'));
  assert.ok(M.monthShenshaOf('乙亥','寅').hits.some(x=>x.name==='四穷'));
});
test('归忌孟丑仲寅季子',()=>{
  assert.ok(M.monthShenshaOf('乙丑','寅').hits.some(x=>x.name==='归忌'));
  assert.ok(M.monthShenshaOf('甲寅','卯').hits.some(x=>x.name==='归忌'));
  assert.ok(M.monthShenshaOf('甲子','辰').hits.some(x=>x.name==='归忌'));
});
test('卷六9组起例',()=>{
  const c=[['临日','乙午','寅'],['天马','乙午','寅'],['五富','乙亥','寅'],['要安','乙寅','寅'],
    ['月害','乙巳','寅'],['游祸','乙巳','寅'],['兵禁','乙寅','寅'],['大煞','乙戌','寅'],['天贼','乙丑','寅']];
  for(const [exp,d,m] of c) assert.ok(M.monthShenshaOf(d,m).hits.some(x=>x.name===exp),exp);
  // 顺行四孟/逆行四孟后续月
  assert.ok(M.monthShenshaOf('乙寅','卯').hits.some(x=>x.name==='五富'));
  assert.ok(M.monthShenshaOf('乙亥','辰').hits.some(x=>x.name==='游祸'));
});
test('九神八组逐月表',()=>{
  const c=[['玉宇','乙卯','寅'],['金堂','乙辰','寅'],['敬安','乙未','寅'],['普护','乙申','寅'],
    ['福生','乙酉','寅'],['圣心','乙亥','寅'],['益后','乙子','寅'],['续世','乙丑','寅']];
  for(const [e,d,m] of c) assert.ok(M.monthShenshaOf(d,m).hits.some(x=>x.name===e),e);
});
test('往亡按年支三合局',()=>{
  const c=[['乙寅','寅'],['乙卯','午'],['乙辰','戌'],['乙巳','卯'],['乙申','辰'],['乙亥','巳'],['乙丑','丑']];
  for(const [d,m] of c) assert.ok(M.monthShenshaOf(d,m).hits.some(x=>x.name==='往亡'),d+m);
});
test('阳德/阴德顺逆六阳六阴辰',()=>{
  assert.ok(M.monthShenshaOf('乙戌','寅').hits.some(x=>x.name==='阳德'));
  assert.ok(M.monthShenshaOf('乙酉','寅').hits.some(x=>x.name==='阴德'));
  assert.ok(M.monthShenshaOf('乙子','卯').hits.some(x=>x.name==='阳德'));
});
test('上朔（阳年癸亥/阴年己巳）',()=>{
  assert.ok(M.monthShenshaOf('癸亥','寅',{yearGan:'甲'}).hits.some(x=>x.name==='上朔'));
  assert.ok(M.monthShenshaOf('己巳','寅',{yearGan:'乙'}).hits.some(x=>x.name==='上朔'));
});
test('反支（月朔支定日序）',()=>{
  assert.ok(M.monthShenshaOf('甲子','寅',{monthShuo:'戌',dayOfMonth:1}).hits.some(x=>x.name==='反支'));
  assert.ok(M.monthShenshaOf('甲子','寅',{monthShuo:'申',dayOfMonth:2}).hits.some(x=>x.name==='反支'));
});
test('前端已接入日详情',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('ShenshaMonth')&&app.includes('协纪月神日神'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
