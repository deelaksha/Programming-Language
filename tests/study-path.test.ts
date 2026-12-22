import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drills } from '../content/c-basics';
import { COURSES } from '../content/courses';
import { nextExercise, tracks, units, worked } from '../content/study-path';

test('every exercise has a worked example and appears once in order',()=>{
  assert.deepEqual(units.flatMap(u=>u.items),drills);
  for (const d of drills) assert.ok(worked[d.id]?.every(Boolean),d.id);
  assert.deepEqual(tracks.flatMap(t=>t.courses),COURSES);
});
test('resume unfinished drafts, skip passes and finish with the socket project',()=>{
  const code={'scratch:loops':'int sum = 0;'};
  const pass={first:true,tries:1,last:true,at:1};
  assert.equal(nextExercise({practice:{},code:{}}).href,'/c-basics#hello');
  assert.equal(nextExercise({practice:{},code}).href,'/c-basics#loops');
  assert.equal(nextExercise({practice:{'scratch:loops':pass},code}).href,'/c-basics#hello');
  assert.equal(nextExercise({practice:Object.fromEntries(drills.map(d=>['scratch:'+d.id,pass])),code}).href,'/learn/m11-tcpudp');
});
