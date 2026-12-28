/** 协纪30组月神日神全组合覆盖校验（12月×60甲子） */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ShenshaMonth as M } from '../src/index.js';
const GAN='甲乙丙丁戊己庚辛壬癸', ZHI='子丑寅卯辰巳午未申酉戌亥';
const months=[...ZHI];
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

test('30组神煞在720组合中均有命中',()=>{
  const seen=new Map();
  for(let k=0;k<60;k++){
    const day=GAN[k%10]+ZHI[k%12];
    const gi=k%10, zi=k%12;
    for(let mi=0;mi<12;mi++){
      const mz=ZHI[(mi+2)%12]; // 寅=正月
      const ym=GAN[(gi+mi)%10]; // 年干变化以覆盖上朔
      const r=M.monthShenshaOf(day,mz,{yearGan:ym,monthShuo:ZHI[(zi-(mi+1)+120)%12],dayOfMonth:mi+1});
      assert.ok(r.known);
      for(const h of r.hits){
        assert.ok(h.source.includes('协纪辨方书'),h.name+' 缺协纪出处');
        assert.ok(['吉','凶'].includes(h.auspicious),h.name+' 吉凶缺失');
        seen.set(h.name,(seen.get(h.name)||0)+1);
      }
    }
  }
  assert.equal(seen.size,30,'实际覆盖 '+seen.size+' 组: '+[...seen.keys()].join('、'));
  console.log('    覆盖',seen.size,'组，命中总次',[...seen.values()].reduce((a,b)=>a+b,0));
});
test('SW v9 预缓存覆盖全部运行文件',()=>{
  const sw=fs.readFileSync('sw.js','utf8');
  assert.ok(sw.includes('zerri-v9'));
  const cached=new Set([...sw.matchAll(/'\.\/((?:src|data)\/[^']+)'/g)].map(m=>m[1]));
  const all=[...fs.readdirSync('src').filter(f=>f.endsWith('.js')).map(f=>'src/'+f)];
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(d+'/'+e.name):(e.name.endsWith('.json')?[d+'/'+e.name]:[]));
  all.push(...walk('data'));
  const miss=all.filter(p=>!cached.has(p));
  assert.equal(miss.length,0,'漏缓存: '+miss.slice(0,5).join(','));
});
test('前端月神日神参数构造统一',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.ok(app.includes('function monthShaResult'));
  assert.equal((app.match(/monthShenshaOf\(/g)||[]).length,1,'应只在共用函数中调用一次');
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
