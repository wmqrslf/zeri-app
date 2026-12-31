/** 太乙卷二所主法释义数据验证 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TaiyiZhuShi as Z } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('九宫所主：外八宫俱全（主州+占验+阴阳特性）',()=>{
  const gongs=[1,2,3,4,6,7,8,9];
  for(const g of gongs){
    const z=Z.JIU_GONG_ZHU[g];
    assert.ok(z&&z.gua&&z.zhou&&z.zhan,`宫${g}`);
  }
  assert.ok(Z.JIU_GONG_ZHU[1].te.includes('纯阳'));
  assert.ok(Z.JIU_GONG_ZHU[9].te.includes('纯阴'));
  assert.ok(Z.JIU_GONG_CHAYI.includes('差一宫以就乾位'));
});

test('十六神所主：十六神俱全（子地主…亥大义）',()=>{
  const names=Object.keys(Z.SHEN16_ZHU);
  assert.equal(names.length,16);
  for(const n of ['地主','阳德','和德','吕申','高丛','太阳','太炅','太神','大威','天道','大武','武德','太蔟','阴主','阴德','大义']){
    assert.ok(Z.SHEN16_ZHU[n]&&Z.SHEN16_ZHU[n].includes('故曰'),n);
  }
});

test('八门所主：八门俱全（吉凶分级原文）',()=>{
  const names=Object.keys(Z.BA_MEN_ZHU);
  assert.equal(names.length,8);
  assert.ok(Z.BA_MEN_ZHU['开'].ji.includes('大吉'));
  assert.ok(Z.BA_MEN_ZHU['景'].ji.includes('小吉'));
  assert.ok(Z.BA_MEN_ZHU['惊'].ji.includes('小凶'));
  assert.ok(Z.BA_MEN_ZHU['死'].ji.includes('大凶'));
  assert.ok(Z.BA_MEN_BEIZHU.includes('各王四十五日'));
});

test('五将所主：五将精气+乘生气死气',()=>{
  assert.equal(Object.keys(Z.WU_JIANG_ZHU).length,5);
  assert.ok(Z.WU_JIANG_ZHU['始击将（上目）'].includes('属客'));
  assert.ok(Z.WU_JIANG_ZHU['文昌将（下目）'].includes('属主'));
  assert.ok(Z.SHENG_SI_QI.includes('乘生气者胜'));
});

test('太乙页释义接入',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('TaiyiZhuShi')&&app.includes('直使门释义'));
  const sw=fs.readFileSync('sw.js','utf8');
  assert.ok(sw.includes('./src/taiyi-zhushi.js'), 'sw.js 必须收录 taiyi-zhushi.js');
  assert.ok(fs.readdirSync('docs/协纪原文',{recursive:true}).some(f=>f.includes('太乙金镜式经-卷二所主法')));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
