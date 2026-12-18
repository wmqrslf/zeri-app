/** 六爻断语：必须有明确结论，不留"需细断" */
import assert from 'node:assert/strict';
import { Liuyao } from '../src/index.js';
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 断语明确');
test('64卦全部给出明确断语，无"需细断"', () => {
  const seen={};
  for(let a=6;a<=9;a++)for(let b=6;b<=9;b++)for(let c=6;c<=9;c++){
    const p=Liuyao.cast({question:'测',date:'2026-12-23',lines:[a,b,c,a,b,c]});
    assert.ok(!/需细断|细断/.test(p.verdict),'出现模糊档: '+p.verdict);
    assert.ok(/^(吉|小吉|平|小凶|凶)$/.test(p.verdict),'非法断语: '+p.verdict);
    seen[p.verdict]=(seen[p.verdict]||0)+1;
  }
  assert.ok(Object.keys(seen).length>=4,'断语分级不足: '+JSON.stringify(seen));
});
test('断语不含提示性括号词', () => {
  for(let a=6;a<=9;a++){
    const p=Liuyao.cast({question:'测',date:'2026-12-23',lines:[a,a,a,a,a,a]});
    assert.ok(!p.verdict.includes('看')&&!p.verdict.includes('（'),p.verdict);
  }
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
