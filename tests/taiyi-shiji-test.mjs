/** 太乙时计阴遁七十二局立成（《古今图书集成》689-692卷） */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TaiyiShiji } from '../src/index.js';
import { TaiyiShiji as Direct } from '../src/taiyi-shiji.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

const d=JSON.parse(fs.readFileSync('data/taiyi-shiji-72.json','utf8'));
const dy=JSON.parse(fs.readFileSync('data/taiyi-shiji-yang72.json','utf8'));
Direct.loadShiji72(d, dy);

test('72局齐全且五子元映射完整',()=>{
  assert.equal(d.count,72);
  assert.equal(Direct.shijiCount(),72);
  for(let i=1;i<=72;i++){
    const r=Direct.shijiJuOf(i);
    if (i===51||i===53) { assert.equal(r.known,false,`局${i}原页缺文应标注`); continue; }
    assert.ok(r.known,`局${i}`);
    assert.ok(r.yuan.length===5,`局${i} 五子元`);
    assert.ok(r.taibiGong&&r.li&&r.text.length>100,`局${i} 内容`);
  }
});

test('首局原文核对：太乙九宫理天、主算单五、客算二十九、始击七宫',()=>{
  const r=Direct.shijiJuOf(1);
  assert.equal(r.taibiGong,'九'); assert.equal(r.li,'天');
  assert.equal(r.zhuSuan,'单五');
  assert.equal(r.keSuan,'二十九');
  assert.ok(r.shiJi.includes('七'));
  assert.ok(r.text.includes('太乙九宫'));
});

test('五子元干支→局号映射（甲子一局、乙丑二局、甲子七十三局等）',()=>{
  const a=Direct.shijiOfGanzhi('甲子');
  assert.ok(a.known); assert.equal(a.ju,1); assert.equal(a.total,'一');
  const b=Direct.shijiOfGanzhi('乙丑');
  assert.ok(b.known); assert.equal(b.ju,2);
});

test('前端注入与SW收录',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('ENGINE.TaiyiShiji = mod.TaiyiShiji')&&app.includes('taiyi-shiji-72.json')&&app.includes('taiyi-shiji-yang72.json'));
  assert.ok(app.includes('时计阴阳遁·集成144局立成')&&app.includes('TaiyiTuiBu'));
  const sw=fs.readFileSync('sw.js','utf8');
  assert.ok(sw.includes('./data/taiyi-shiji-72.json')&&sw.includes('./data/taiyi-shiji-yang72.json')&&sw.includes('./src/taiyi-shiji.js'));
  assert.ok(sw.includes('./src/taiyi-tianmu.js'));
});

test('主算推步模型（卷二运式法）：算例与立成对照 30/31',async()=>{
  const { TaiyiTuiBu } = await import('../src/index.js');
  const a=TaiyiTuiBu.suanOf('大义',9);
  assert.equal(a.suan,16);            // 卷二算例：大义1+地主8+和德3+高丛4=16
  const yin=JSON.parse(fs.readFileSync('data/taiyi-shiji-72.json','utf8')).ju;
  const yang=JSON.parse(fs.readFileSync('data/taiyi-shiji-yang72.json','utf8')).ju;
  const CN={'一':1,'二':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9};
  const cn2n=s=>{s=String(s||'').replace('单','').replace('重',''); if(s==='十')return 10; if(s.startsWith('十'))return 10+(CN[s[1]]||0); if(s.includes('十')){const[p,q]=s.split('十');return (CN[p]||1)*10+(CN[q]||0);} return CN[s]||null;};
  let checked=0,hit=0;
  const nm=t=>{const rules=[['太簇','太蔟'],['太蔟','太蔟'],['大炅','太炅'],['太阳','太阳'],['地主','地主'],['阳德','阳德'],['和德','和德'],['吕申','吕申'],['高丛','高丛'],['太神','太神'],['大威','大威'],['天道','天道'],['大武','大武'],['阴德','阴德'],['阴主','阴主'],['武德','武德']];for(const [k,v] of rules) if(t.includes(k)) return v; return '';};
  for(const [dun,dd] of [['阴',yin],['阳',yang]]){
    for(let ju=1;ju<=72;ju++){
      const r=dd[ju]; if(!r.known&&!r.taibiGong) continue;
      if(!r.zhuSuan||!r.wenchang||!r.taibiGong) continue;
      const shen=nm(r.wenchang); if(!shen) continue;
      const zs=cn2n(r.zhuSuan); if(!zs) continue;
      const m=TaiyiTuiBu.suanOf(shen,Number(r.taibiGong));
      if(!m.known) continue;
      checked++; if(m.suan===zs) hit++;
    }
  }
  assert.ok(checked>=28,`样本过少${checked}`);
  assert.ok(hit/checked>=0.95,`主算模型命中 ${hit}/${checked}`);
});

test('阳遁72局齐全（693-696卷），首局太乙一宫理天、主算单七',()=>{
  assert.equal(dy.count,72);
  assert.equal(Direct.shijiCount('阳'),72);
  const r=Direct.shijiJuOf(1,'阳');
  assert.ok(r.known);
  assert.equal(r.taibiGong,'一'); assert.equal(r.li,'天');
  assert.equal(r.zhuSuan,'单七');
  assert.ok(r.text.includes('太乙在一宫'));
  for(let i=1;i<=72;i++){
    const x=Direct.shijiJuOf(i,'阳');
    assert.ok(x.known,`阳遁局${i}`);
    assert.ok(x.yuan.length>=4,`阳遁局${i} 五子元`);
    assert.ok(x.taibiGong&&x.li&&x.text.length>100,`阳遁局${i} 内容`);
  }
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
