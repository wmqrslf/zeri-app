/** 紫微辅星亮度（《全书》卷三成表）验证 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Ziwei } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

const aux=JSON.parse(fs.readFileSync('data/ziwei-aux-brightness.json','utf8')).table;
Ziwei.loadAuxBrightness({table:aux});

test('禄存八宫=通行禄位口诀（甲寅乙卯丙戊巳丁己午庚申辛酉壬亥癸子）',()=>{
  const t=aux['禄存'];
  for(const z of ['子','寅','卯','巳','午','申','酉','亥']) assert.equal(t[z],'庙',`禄存${z}`);
  for(const z of ['丑','辰','未','戌']) assert.ok(!t[z],`禄存不应列${z}（不入四墓库）`);
});

test('擎羊居禄前一位、陀罗居禄后一位（成表所列宫）',()=>{
  // 禄子→羊丑陀亥；禄卯→羊辰陀寅；禄午→羊未陀巳；禄酉→羊戌陀申
  assert.equal(aux['擎羊']['丑'],'庙'); assert.equal(aux['陀罗']['丑'],'庙');
  assert.equal(aux['擎羊']['辰'],'庙'); assert.equal(aux['陀罗']['寅'],'陷');
  assert.equal(aux['擎羊']['未'],'庙'); assert.equal(aux['陀罗']['巳'],'陷');
  assert.equal(aux['擎羊']['戌'],'庙'); assert.equal(aux['陀罗']['申'],'陷');
});

test('火星与铃星成表逐宫同档（同为火煞）',()=>{
  assert.deepEqual(aux['火星'],aux['铃星']);
  assert.equal(Object.keys(aux['火星']).length,12); // 十二宫全
});

test('昌曲庙旺：丑巳酉入庙（通行昌曲格互证）',()=>{
  for(const s of ['文昌','文曲']){
    assert.equal(aux[s]['丑'],'庙',`${s}丑`);
    assert.equal(aux[s]['巳'],'庙',`${s}巳`);
    assert.equal(aux[s]['酉'],'庙',`${s}酉`);
    assert.equal(aux[s]['戌'],'陷',`${s}戌`);
  }
});

test('成表未列之星（左辅右弼天魁天钺天马）回退五行取象',()=>{
  for(const s of ['左辅','右弼','天魁','天钺','天马']) assert.ok(!aux[s],`${s}不应有成表档位`);
});

test('端到端：paipan 辅星带亮度（成表星用原文档位）',async()=>{
  const p=await Ziwei.paipan({year:1990,month:6,day:15,hour:6,solar:true});
  const byName={};
  for(const v of Object.values(p.auxStars)) byName[v.name]=v;
  assert.equal(byName['禄存'].brightness,'庙');
  assert.equal(byName['擎羊'].brightness,'陷');
  assert.equal(byName['文昌'].brightness,'得');
  assert.ok(byName['左辅'].brightness);   // 回退档位仍显示
});

test('前端注入与 SW 收录',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('ziwei-aux-brightness.json')&&app.includes('loadAuxBrightness'));
  const sw=fs.readFileSync('sw.js','utf8');
  assert.ok(sw.includes('./data/ziwei-aux-brightness.json'));
  assert.ok(fs.readdirSync('docs/协纪原文',{recursive:true}).some(f=>f.includes('紫微-辅星亮度成表')));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
