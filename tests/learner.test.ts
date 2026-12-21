import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '../content/catalog.data';
import { GOALS, mastery, milestones, recommend, recommendLab, todaysPlan, weakConcepts } from '../lib/learner';
import type { Progress } from '../lib/progress';

const fresh = (over: Partial<Progress> = {}): Progress => ({
  completed: {}, quiz: {}, bookmarks: [], notes: {}, code: {}, debug: {}, review: {}, recent: [], labBookmarks: [], recentLabs: [],
  started: {}, hints: {}, practicalTries: {}, practice: {}, dailyMinutes: 30,
  settings: { theme: 'dark', motion: 'full', advancedPanels: false }, ...over,
});
const lessons = CATALOG.flatMap(m => m.lessons);
const byId = new Map(lessons.map(l => [l.id, l]));

test('every goal roadmap names real modules, and its first lesson has no prerequisites', () => {
  for (const g of GOALS) {
    for (const n of g.roadmap) assert.ok(CATALOG.some(m => m.n === n), `${g.id}: module ${n}`);
    const r = recommend(CATALOG, fresh({ goal: g.id }), 1)[0];
    assert.ok(r, g.id);
    assert.deepEqual(r.lesson.prereqs, [], `${g.id} starts at ${r.lesson.id}`);
  }
});

test('recommendations never include a lesson with unfinished prerequisites', () => {
  for (const g of [...GOALS.map(g => g.id), null] as const) {
    // simulate a learner who completes each first recommendation, 60 times
    let p = fresh({ goal: g });
    for (let i = 0; i < 60; i++) {
      const recs = recommend(CATALOG, p, 3);
      for (const r of recs) for (const pre of r.lesson.prereqs) assert.ok(p.completed[pre] || !byId.has(pre), `${g}: ${r.lesson.id} before ${pre}`);
      if (!recs.length) break;
      p = fresh({ ...p, completed: { ...p.completed, [recs[0].lesson.id]: i + 1 } });
    }
  }
});

test('a started lesson comes first; a blocked roadmap lesson brings its prerequisite', () => {
  // m3-first needs only m1-text; the roadmap would otherwise start at m1-signals
  const s = byId.get('m3-first')!;
  assert.deepEqual(s.prereqs, ['m1-text']);
  const p = fresh({ goal: 'c', completed: { 'm1-text': 1 }, started: { [s.id]: 5, 'm1-binary': 9 } });
  const first = recommend(CATALOG, p, 2);
  assert.equal(first[0].lesson.id, s.id, 'the started lesson whose prerequisites are done');
  assert.ok(!first.some(r => r.lesson.id === 'm1-binary'), 'a started lesson with unfinished prerequisites waits');
  // net goal: a lesson in module 11 needs module 7 work, which is not on the net roadmap
  const m11 = lessons.find(l => l.module === 11 && l.prereqs.some(x => x.startsWith('m7')))!;
  const done: Record<string, number> = {};
  for (const l of lessons) if (l.module !== 11 && !l.id.startsWith('m7')) done[l.id] = 1;
  for (const l of lessons) if (l.module === 11 && l.id !== m11.id && !l.prereqs.some(x => x.startsWith('m7'))) done[l.id] = 1;
  const recs = recommend(CATALOG, fresh({ goal: 'net', completed: done }), 5);
  assert.ok(recs.some(r => r.lesson.id.startsWith('m7') && /Needed before/.test(r.why)), JSON.stringify(recs.map(r => [r.lesson.id, r.why])));
});

test('mastery is separate from completion', () => {
  const l = byId.get('m1-bits')!;
  assert.equal(mastery(l, fresh()).state, 'not-started');
  assert.equal(mastery(l, fresh({ started: { 'm1-bits': 1 } })).state, 'in-progress');
  const all = Object.fromEntries(Array.from({ length: l.quizCount }, (_, i) => [i, true]));
  assert.equal(mastery(l, fresh({ completed: { 'm1-bits': 1 }, quiz: { 'm1-bits': all } })).state, 'mastered');
  assert.equal(mastery(l, fresh({ completed: { 'm1-bits': 1 } })).state, 'completed', 'completed without answering the checks');
  assert.equal(mastery(l, fresh({ completed: { 'm1-bits': 1 }, quiz: { 'm1-bits': all }, hints: { 'm1-bits': 1 } })).state, 'completed', 'a hint prevents mastery');
  const wrong = Object.fromEntries(Array.from({ length: l.quizCount }, (_, i) => [i, false]));
  const p = fresh({ completed: { 'm1-bits': 1 }, quiz: { 'm1-bits': wrong } });
  assert.equal(mastery(l, p).state, 'needs-revision');
  assert.equal(weakConcepts(CATALOG, p)[0].lesson.id, 'm1-bits');
  assert.equal(weakConcepts(CATALOG, p)[0].wrong.length, l.quizCount);
});

test('the daily plan fits the chosen time and puts due reviews first', () => {
  const p = fresh({ goal: 'beginner', dailyMinutes: 30, review: { 'm1-bits': { box: 0, due: 0 } }, completed: { 'm1-bits': 1 } });
  const plan = todaysPlan(CATALOG, p, 1000);
  assert.equal(plan[0].kind, 'review');
  const lessonMin = plan.filter(i => i.kind === 'lesson').reduce((a, i) => a + i.minutes, 0);
  assert.ok(plan.some(i => i.kind === 'lesson'));
  assert.ok(lessonMin + plan[0].minutes <= 30 || plan.filter(i => i.kind === 'lesson').length === 1);
  const lab = recommendLab(CATALOG, p);
  assert.ok(lab?.lab && lab.prereqs.every(x => p.completed[x]));
});

test('milestones follow the goal roadmap', () => {
  const ms = milestones(CATALOG, fresh({ goal: 'asic' }));
  assert.deepEqual(ms.map(m => m.module.n), GOALS.find(g => g.id === 'asic')!.roadmap);
  assert.ok(ms.every(m => m.done === 0 && m.total > 0));
});
