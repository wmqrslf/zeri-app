/** 紫微十四正曜庙旺平陷精确表（据用户 主星.docx） */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Ziwei, PlainReading as P } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

const doc=JSON.parse(fs.readFileSync('data/ziwei-brightness.json','utf8')).table;
const src=fs.readFileSync('src/ziwei.js','utf8');
const brightBlock=/const BRIGHT = \{([\s\S]*?)\n\};/.exec(src)[1];

test('14星×12宫=168格与docx原表逐格一致',()=>{
  let cnt=0;
  for(const [star,row] of Object.entries(doc)){
    const m=new RegExp("'"+star+"':\\s*\\{([^}]+)\\}").exec(brightBlock);
    assert.ok(m,star+' 缺行');
    for(const [zhi,level] of Object.entries(row)){
      assert.ok(m[1].includes(zhi+":'"+level+"'"),`${star}@${zhi} 应为${level}`);
      cnt++;
    }
  }
  assert.equal(cnt,168);
});
test('七档齐全且含令东来备注',()=>{
  const all=new Set(Object.values(doc).flatMap(r=>Object.values(r)));
  assert.deepEqual([...all].sort(),['不','利','平','庙','得','旺','陷'].sort());
  assert.ok(src.includes('入庙不一定吉、失陷不一定凶'));
});
const sample=await Ziwei.paipan({year:1990,month:6,day:15,hour:6,solar:true});
test('排盘与白话均输出亮度',()=>{
  const p=sample;
  const mg=p.stars.find(s=>s.gong==='命宫');
  assert.ok(mg&&mg.brightness);
  assert.equal(mg.brightness,doc[mg.name][p.mingGong.zhi]);
  assert.ok(P.deepReading('ziwei',p).why.some(x=>x.includes('命宫主星亮度')));
  assert.ok(fs.readFileSync('app.js','utf8').includes('brightMap'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
