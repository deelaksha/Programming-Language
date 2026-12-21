import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COURSES, COURSE_ORDER, courseOf } from '../content/courses';
import { readyLessons } from '../content/catalog';

test('every ready lesson belongs to exactly one course, and every group is non-empty and in order', () => {
  const ready = readyLessons();
  const seen = COURSE_ORDER.map(l => l.id);
  assert.equal(new Set(seen).size, seen.length, 'a lesson is in two courses');
  assert.deepEqual([...seen].sort(), ready.map(l => l.id).sort(), 'a lesson is in no course');
  for (const c of COURSES) {
    assert.ok(c.groups.every(g => g.lessons.length > 0), `${c.id}: empty group (a group's first lesson id is wrong or out of order)`);
    assert.deepEqual(c.groups.flatMap(g => g.lessons.map(l => l.id)), c.lessons.map(l => l.id), `${c.id}: groups do not cover the course in order`);
  }
  assert.equal(courseOf('m3-first')?.id, 'c');
});
