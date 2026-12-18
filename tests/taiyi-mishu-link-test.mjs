/** 太乙秘书逐局将宫与金镜经局序联动 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Taiyi, TaiyiClassic as T, TaiyiMishu as M, PlainReading as P } from '../src/index.js';
Taiyi.loadTables(JSON.parse(fs.readFileSync('data/taiyi-tables.json','utf8')));
let pass=0,fail=0;
const test=(n,f)=>{try{f();console.log('  ✓ '+n);pass++;}catch(e){console.log('  ✗ '+n+' → '+e.message);fail++;}};

console.log('\n[1] 局序对应（实测）');
test('阳遁多数局五字段匹配', () => {
  const yOf=(ju)=>724+(((ju-(31001%360))%360)+360)%360;
  let exact=0;
  for(let ju=1;ju<=72;ju++){
    const m=M.YANG[String(ju)], j=T.juOfYear(yOf(ju),'阳').row;
    if(!m||!j)continue;
    if(m.taiyiGong===j.taibiGong&&m.tianMu===j.tianMu&&m.zhuSuan===j.zhuSuan&&m.keSuan===j.keSuan&&m.jiShen===j.jiShen) exact++;
  }
  assert.ok(exact>=60,'实际='+exact);
});

console.log('\n[2] 秘书格局接入主排盘');
test('太乙排盘含 mishuGeju（双字段匹配时）', () => {
  const p=Taiyi.paipan({year:2026,month:1,day:15,hour:8});
  assert.ok(p.classic);
  assert.ok(p.classic.mishuGeju, '应有秘书格局');
  assert.ok(Array.isArray(p.classic.mishuGeju.patterns));
});
test('白话层显示秘书格局', () => {
  const p=Taiyi.paipan({year:2026,month:1,day:15,hour:8});
  const rd=P.taiyiReading(p);
  assert.ok(rd.plain.includes('太乙秘书'));
});

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`);
process.exit(fail?1:0);
