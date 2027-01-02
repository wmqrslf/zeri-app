/** 太乙天目文昌十八周法：淘金歌＋144局立成原文交叉校验 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TaiyiTianmu as TM } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

// 原文文昌文本 → 十六神名归一化（按「卷二推十六神所主法」对应宫位/地支）
function normShen(txt) {
  const s = String(txt || '');
  const rules = [
    ['一宫','阴德'], ['在干','阴德'], ['于干','阴德'], ['乾','阴德'],
    ['二宫','大威'], ['午','大威'],
    ['三宫','和德'], ['艮','和德'],
    ['四宫','高丛'], ['卯','高丛'],
    ['六宫','太蔟'], ['太簇','太蔟'], ['太蔟','太蔟'], ['酉','太蔟'],
    ['七宫','大武'], ['坤','大武'],
    ['八宫','地主'], ['子','地主'],
    ['九宫','太炅'], ['大炅','太炅'], ['太炅','太炅'], ['巽','太炅'],
    ['申','武德'], ['武德','武德'],
    ['戌','阴主'], ['戍','阴主'], ['阴主','阴主'],
    ['亥','大义'], ['大义','大义'],
    ['丑','阳德'], ['阳德','阳德'],
    ['寅','吕申'], ['吕申','吕申'],
    ['辰','太阳'], ['太阳','太阳'],
    ['巳','太神'], ['已','太神'], ['太神','太神'],
    ['未','天道'], ['天道','天道']
  ];
  for (const [k, v] of rules) if (s.includes(k)) return v;
  return '';
}

test('阳遁18项：起武德、阴德(乾)与大武(坤)各重留一算',()=>{
  const t=TM.tianMuTable('阳');
  assert.equal(t.length,18);
  assert.equal(t[0].name,'武德');
  assert.equal(t[3].name,'阴德'); assert.equal(t[4].name,'阴德'); assert.equal(t[4].isDouble,true);
  assert.equal(t[16].name,'大武'); assert.equal(t[17].name,'大武'); assert.equal(t[17].isDouble,true);
  assert.equal(TM.tianMuOf(1,'阳').shen,'武德');
  assert.equal(TM.tianMuOf(4,'阳').gong,1);
  assert.equal(TM.tianMuOf(18,'阳').gong,7);
});

test('阴遁18项：起吕申、太炅(巽)与和德(艮)各重留一算',()=>{
  const t=TM.tianMuTable('阴');
  assert.equal(t.length,18);
  assert.equal(t[0].name,'吕申');
  assert.equal(t[3].name,'太炅'); assert.equal(t[4].name,'太炅'); assert.equal(t[4].isDouble,true);
  assert.equal(t[16].name,'和德'); assert.equal(t[17].name,'和德'); assert.equal(t[17].isDouble,true);
  assert.equal(TM.tianMuOf(1,'阴').shen,'吕申');
  assert.equal(TM.tianMuOf(13,'阴').shen,'阴德');
  assert.equal(TM.tianMuOf(72,'阴').shen,'和德');
});

test('144局立成文昌原文逐局交叉校验（归一化后一致）',()=>{
  const cases=[['阳','data/taiyi-shiji-yang72.json'],['阴','data/taiyi-shiji-72.json']];
  let checked=0; const mismatch=[];
  for(const [dun,file] of cases){
    const d=JSON.parse(fs.readFileSync(file,'utf8')).ju;
    for(let ju=1;ju<=72;ju++){
      const raw=d[ju].wenchang;
      const got=normShen(raw);
      if(!got) continue;
      checked++;
      const expect=TM.tianMuOf(ju,dun).shen;
      if(got!==expect) mismatch.push(`${dun}${ju}局 原文「${raw}」→${got} ≠ 表${expect}`);
    }
  }
  assert.ok(checked>=40,`可校验局数过少：${checked}`);
  assert.equal(mismatch.length,0,mismatch.slice(0,8).join('；'));
});

test('前端挂接与SW收录',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('ENGINE.TaiyiTianmu = mod.TaiyiTianmu'));
  const sw=fs.readFileSync('sw.js','utf8');
  assert.ok(sw.includes('./src/taiyi-tianmu.js'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
