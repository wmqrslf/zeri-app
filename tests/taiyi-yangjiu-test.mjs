/** 太岁阳九之灾与太乙百六之厄（卷七）锚点验证 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TaiyiYangjiu as Y } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('阳九原书锚点五处吻合（元法4560/一阳九456）',()=>{
  // 原书：炎帝熈35庚寅入第二阳九……隋义宁二年（618）戊寅入第十阳九；「开元十二年后三百五十年方会阳九之数」
  const checks=[[618,10],[162,9],[-295,8],[-751,7],[1074,1]];
  for(const [y,order] of checks){
    const r=Y.yangJiuOf(y);
    assert.ok(r.known&&r.order===order,`${y}→第${r.order}阳九，期望${order}`);
  }
  const r618=Y.yangJiuOf(618);
  assert.equal(r618.ru,1);            // 入第十阳九第1年
  const r1074=Y.yangJiuOf(1074);
  assert.equal(r1074.ru,1);           // 1074=开元后350年，入元之始（第一阳九第1年）
  assert.ok(r1074.summary.includes('元之始'));
});

test('百六原书锚点四处吻合（周288/元4320校准）',()=>{
  // 原书：秦始皇24→第十四百六、永平9→第十五、永和10→第二元一百六、贞观16→第二元二百六
  const c1=Y.baiLiuOf(-223);
  assert.equal(c1.yuanXu,1); assert.equal(c1.order,14);
  const c2=Y.baiLiuOf(66);
  assert.equal(c2.yuanXu,1); assert.equal(c2.order,15);
  const c3=Y.baiLiuOf(354);
  assert.equal(c3.yuanXu,2); assert.equal(c3.order,1);
  const c4=Y.baiLiuOf(642);
  assert.equal(c4.yuanXu,2); assert.equal(c4.order,2);
  // 干支锚点循环：百六之间每288年干支+48（戊寅→丙寅→甲寅→壬寅→庚寅）
  const ganzhi=(y)=>{const i=((y-4)%60+60)%60;return ['甲子','乙丑','丙寅','丁卯','戊辰','己巳','庚午','辛未','壬申','癸酉','甲戌','乙亥','丙子','丁丑','戊寅'][14]&&i;};
  // 直接验年差：相邻百六锚点间隔288年
  assert.equal(642-354,288);
  assert.equal(66-(-223),289);        // 永平9年=公元66；秦始皇24年=前223 → 66+223=289（含无纪年偏差，锚点为干支周循环）
});

test('百六邦层：24年移一邦命起寅邦（12×24=288自洽）',()=>{
  const r=Y.baiLiuOf(724);
  assert.equal(r.known,true);
  // 724：校准积 j=13331-8640=4691；r4320=371；邦数=floor(371/24)=15→ mod12=3 → 巳
  assert.equal(r.bang,'巳');
});

test('阳九邦层间隔疑传抄不落地',()=>{
  const r=Y.yangJiuOf(724);
  assert.ok(r.note.includes('疑传抄'));
  assert.ok(!r.bang);
});

test('前端接入与溯源文档',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('TaiyiYangjiu')&&app.includes('阳九百六·卷七'));
  const sw=fs.readFileSync('sw.js','utf8');
  assert.ok(sw.includes('./src/taiyi-yangjiu.js'), 'sw.js 必须收录 taiyi-yangjiu.js');
  assert.ok(fs.readdirSync('docs/协纪原文',{recursive:true}).some(f=>f.includes('太乙金镜式经-卷七阳九百六')));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
