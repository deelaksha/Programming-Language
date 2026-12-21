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

test('every prerequisite and "comes back in" link names a lesson that exists', async () => {
  const { allLessons } = await import('../content/curriculum');
  const ids = new Set(allLessons().map(l => l.id));
  const bad: string[] = [];
  for (const l of allLessons()) {
    if (l.status !== 'ready') continue;
    const lx = l as { prerequisites?: string[]; revisitedIn?: string[] };
    for (const k of ['prerequisites', 'revisitedIn'] as const) for (const r of lx[k] ?? []) if (!ids.has(r)) bad.push(`${l.id}.${k} → ${r}`);
  }
  assert.deepEqual(bad, []);
});

test('in the full course order every prerequisite comes before the lesson that needs it', async () => {
  const { allLessons } = await import('../content/curriculum');
  const pos = new Map(COURSE_ORDER.map((l, i) => [l.id, i]));
  const fwd: string[] = [];
  for (const l of allLessons()) for (const p of (l as { prerequisites?: string[] }).prerequisites ?? [])
    if ((pos.get(p) ?? -1) > (pos.get(l.id) ?? -1)) fwd.push(`${l.id} needs ${p}, which comes later`);
  assert.deepEqual(fwd, []);
});
