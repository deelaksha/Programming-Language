import { test } from 'node:test';
import assert from 'node:assert/strict';
import { basics, drills, projects } from '../content/c-basics';
import { lessonById } from '../content/catalog';
import { runCase } from '../lib/drill-run';

test('beginner path uses unique routes and existing lessons',()=>{
  assert.equal(basics.length,15);
  assert.equal(projects.length,7); // the eighth uses the real socket lab
  assert.ok(lessonById('m11-tcpudp'));
  assert.equal(new Set(drills.map(d=>d.id)).size,drills.length);
  for (const d of drills) assert.ok(lessonById(d.lesson),d.lesson);
});
for (const d of drills) test('practice · '+d.id,()=>{
  assert.ok(d.cases.some((_,i)=>!runCase(d,d.starter,i).pass),'starter must require an edit');
  for(const [i] of d.cases.entries()){
    const result=runCase(d,d.solution,i);
    assert.equal(result.error,'');
    assert.equal(result.output,result.expected);
    assert.ok(result.pass);
  }
});
test('wrong case, hardcoded answers and invalid code are rejected',()=>{
  const hello=drills.find(d=>d.id==='hello')!;
  const loop=drills.find(d=>d.id==='loops')!;
  assert.ok(!runCase(hello,'puts("i am learning c");',0).pass);
  assert.ok(!runCase(hello,'printf("I am learning C")',0).pass);
  assert.ok(!runCase(basics.find(d=>d.id==='variables')!,'puts("score: 25");',0).pass);
  assert.ok(!runCase(loop,'int sum=10;',1).pass);
});
