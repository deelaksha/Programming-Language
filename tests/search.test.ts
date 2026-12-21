import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, search, tokens } from '../lib/search';
import { COURSES } from '../content/courses';
import { REFERENCE } from '../content/reference';

const idx = buildIndex({ courses: COURSES, refs: REFERENCE });
const top = (q: string, n = 1) => search(idx, q, 8).slice(0, n).map(r => r.href);

test('question words are dropped and symbols are kept', () => {
  assert.deepEqual(tokens('What is a pointer?'), ['pointer']);
  assert.deepEqual(tokens('how do I print text'), ['print', 'text']);
  assert.deepEqual(tokens('<<'), ['<<']);
  assert.deepEqual(tokens('%d'), ['%d']);
});

// the queries the external review tried (A17), plus the release checklist's list
test('"C programming" leads with the C course', () => assert.deepEqual(top('C programming'), ['/courses/c']));
test('"what is a pointer" leads with a pointer lesson', () => {
  const r = search(idx, 'what is a pointer');
  assert.ok(r.length > 0 && r[0].kind === 'lesson' && /pointer/i.test(r[0].title + r[0].body), JSON.stringify(r[0]));
});
test('"how do I print text" leads with first output', () => {
  const r = search(idx, 'how do I print text');
  assert.ok(r.length > 0, 'no results');
  assert.ok(['/learn/m3-first', '/learn/m3-printf', '/reference/fn-printf', '/reference/fn-puts'].includes(r[0].href), r[0].href);
});
test('exact names win: printf, malloc, <<, %d', () => {
  assert.equal(top('printf')[0], '/reference/fn-printf');
  assert.equal(top('malloc')[0], '/reference/fn-malloc');
  assert.equal(top('<<')[0], '/reference/op-left-shift');
  assert.ok(top('%d')[0].startsWith('/reference/fmt-'), top('%d')[0]);
});
test('"segmentation fault" finds something', () => assert.ok(search(idx, 'segmentation fault').length > 0));
test('an empty query gives nothing', () => assert.deepEqual(search(idx, '   '), []));
