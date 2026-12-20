// Every Real-only lesson program has a recorded real run, made from exactly the current code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { readyLessons } from '../content/curriculum';

const hash = (code: string, stdin = '') => createHash('sha256').update(code).update('\0').update(stdin).digest('hex').slice(0, 16);
const index: Record<string, string> = JSON.parse(readFileSync('public/recorded/index.json', 'utf8'));
const real = readyLessons().filter(l => l.program?.realOnly);

test('every Real-only lesson has a recording of its current program', () => {
  const missing = real.filter(l => !existsSync(`public/recorded/${l.id}.json.gz`)).map(l => l.id);
  const stale = real.filter(l => index[l.id] !== hash(l.program!.code, l.program!.stdin ?? '')).map(l => l.id);
  assert.deepEqual(missing, [], 'missing: run npm run record:runs');
  assert.deepEqual(stale, [], 'stale: the lesson code changed since it was recorded; run npm run record:runs -- <id>');
});

test('recordings are genuine sandbox results that compiled and ran', () => {
  for (const l of real) {
    const r = JSON.parse(gunzipSync(readFileSync(`public/recorded/${l.id}.json.gz`)).toString());
    assert.equal(r.lessonId, l.id);
    assert.ok(r.result.versions.some((v: string) => /^gcc/.test(v)), `${l.id}: toolchain versions`);
    assert.ok(r.result.compile.ok, `${l.id}: compiled`);
    assert.ok(r.result.trace.steps.length > 0, `${l.id}: has trace steps`);
  }
});

test('every Real playground example has a current recording', async () => {
  const { PLAYGROUND_EXAMPLES } = await import('../content/playground-examples');
  for (const x of PLAYGROUND_EXAMPLES.filter(e => e.mode === 'real')) {
    assert.equal(index[`pg-${x.id}`], hash(x.code, x.stdin ?? ''), `pg-${x.id}: record it with npm run record:runs -- '^pg-'`);
    const r = JSON.parse(gunzipSync(readFileSync(`public/recorded/pg-${x.id}.json.gz`)).toString());
    assert.ok(r.result.compile.ok && r.result.trace.steps.length > 0, `pg-${x.id}: genuine trace`);
  }
});

test('every Real lesson walkthrough has a current recording', async () => {
  const { VISUALS } = await import('../content/visuals');
  for (const [id, v] of Object.entries(VISUALS).filter(([, x]) => x.mode === 'real')) {
    assert.equal(index[`viz-${id}`], hash(v.code, ''), `viz-${id}: record it with npm run record:runs -- '^viz-'`);
    const r = JSON.parse(gunzipSync(readFileSync(`public/recorded/viz-${id}.json.gz`)).toString());
    assert.ok(r.result.compile.ok && r.result.trace.steps.length > 0, `viz-${id}: genuine trace`);
    assert.equal(r.result.trace.stdout, v.expect, `viz-${id}: output`);
  }
});
