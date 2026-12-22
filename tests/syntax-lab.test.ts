import { tokenize, explainToken } from '../lib/c-tokens';
import { checkInputs } from '../lib/syntax-lab';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate, initial, types, operations, loops, forms, binary, type Options, type Family } from '../lib/syntax-lab';
import { runC } from '../lib/cinterp/interp';
import { REFERENCE } from '../content/reference';
import native from '../content/gcc-examples.json';
function simulate(opts:Partial<Options>,family:Family='Expressions'){
  const code=generate(family,{...initial,...opts});
  const r=runC(code);
  assert.ok(r.ok && r.exitCode===0 && !r.snapshots.some(s=>s.error),code+' '+r.compileError?.message);
  return r.output;
}
test('every operator, numeric type and pair of binary operators',()=>{
  for(const op of operations) simulate({op});
  for(const type of types) simulate({type});
  for(const op of binary) for(const second of binary) simulate({op,second,a:'1',b:'2',c:'1'});
});
test('grouping, conversions, shifts and side effects',()=>{
  assert.equal(simulate({}),'3');
  assert.equal(simulate({type:'double'}),'3.5');
  assert.equal(simulate({op:'+',second:'*'}),'13');
  assert.equal(simulate({op:'+',second:'*',group:'Left first'}),'27');
  assert.equal(simulate({op:'<<',a:'0x81',b:'8',second:'|',c:'0'}),'33024');
  assert.equal(simulate({op:'a++'}),'7\na is now 8');
});
test('conditions and loops',()=>{
  for(const form of forms) simulate({form},'Conditions');
  for(const loop of loops) for(const action of ['sum','skip 2','stop at 2']) simulate({loop,action},'Loops');
  assert.equal(simulate({form:'if',a:'1'},'Conditions'),'');
  assert.equal(simulate({form:'nested if',a:'4',c:'6'},'Conditions'),'both\n');
});
test('all examples marked simulated match their reference output',()=>{
  for(const e of REFERENCE) e.examples.forEach((x,i)=>{
    const id=e.id+'-'+i;
    if(native.includes(id))return;
    assert.notEqual(e.cat,'syscall');
    const r=runC(x.code,{stdin:x.stdin});
    assert.ok(r.ok && !r.allWarnings.length && !r.snapshots.some(s=>s.error),id);
    assert.equal(r.output,x.output,id);
  });
});

test('zero divisors and bad shift counts never look like a normal answer',()=>{
  for(const [op,b] of [['/','0'],['%','0'],['<<','32'],['>>','-1']]){
    const r=runC(generate('Expressions',{...initial,op,b}));
    assert.ok(!r.ok || r.allWarnings.length || r.snapshots.some(s=>s.error),op);
  }
});
test('empty fields, incompatible operands and leading signs',()=>{
  assert.match(checkInputs('Expressions',{...initial,a:''}),/number/);
  assert.match(checkInputs('Expressions',{...initial,type:'double',op:'&'}),/integer/);
  assert.equal(checkInputs('Expressions',{...initial,a:'-1.5',type:'double'}),'');
  assert.equal(checkInputs('Conditions',{...initial,a:'0xFF'}),'');
  assert.equal(simulate({limit:'0',loop:'while'},'Loops'),'0');
  const run=runC(generate('Loops',{...initial,limit:'0',loop:'do while'}));
  assert.ok(run.snapshots.some(s=>s.frames.some(f=>f.vars.some(v=>v.name==='i' && v.display==='1'))));
});
test('every C17 keyword has an explanation',()=>{
  const keywords=REFERENCE.filter(x=>x.cat==='keyword');
  assert.equal(new Set(keywords.map(k=>k.name)).size,44);
  for(const e of keywords) assert.ok(['type','kw'].includes(tokenize(e.name)[0].kind),e.name);
});
test('clickable syntax keeps numeric literals and inline comments intact',()=>{
  const tokens=tokenize('1e-5 + .25 /* units */ + 0b101');
  assert.deepEqual(tokens.map(t=>t.text),['1e-5','+','.25','/* units */','+','0b101']);
  assert.match(explainToken(tokens,5).text,/5 in decimal/);
  assert.match(explainToken(tokenize('case 1:'),2).title,/Switch/);
});

import { courseById } from '../content/courses';
import { labTopic, syntaxFor } from '../content/c-templates';
test('each C lesson has a syntax guide and a working lab destination',()=>{
  const course=courseById('c')!;
  const valid=new Set(['conditions','loops','expressions',...REFERENCE.map(e=>e.id)]);
  for(const lesson of course.lessons){
    assert.ok(syntaxFor(lesson.id),lesson.id);
    assert.ok(valid.has(labTopic(lesson.id)),lesson.id);
  }
});
