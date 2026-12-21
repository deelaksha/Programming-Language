import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { REFERENCE } from '../content/reference';
import { allLessons } from '../content/curriculum';

const lessonIds = new Set(allLessons().map(l => l.id));
const ids = new Set(REFERENCE.map(e => e.id));

function run(code: string, stdin: string, flags: string[]) {
  const dir = mkdtempSync(join(tmpdir(), 'b2h-ref-'));
  try {
    writeFileSync(join(dir, 'p.c'), code);
    const c = spawnSync('gcc', ['-std=c17', '-O0', '-Wall', '-Wextra', '-o', join(dir, 'p'), join(dir, 'p.c'), ...flags]);
    if (c.status !== 0) return { ok: false, diag: c.stderr.toString(), out: '', status: null as number | null };
    const r = spawnSync(join(dir, 'p'), { timeout: 5000, input: stdin, cwd: dir });
    return { ok: true, diag: c.stderr.toString(), out: r.stdout.toString(), status: r.status };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('reference: ids are unique, slugs are valid, links resolve', () => {
  assert.equal(ids.size, REFERENCE.length, 'duplicate ids');
  for (const e of REFERENCE) {
    assert.match(e.id, /^(kw|op|type|fmt|fn|sys)-[a-z0-9-]+$/, e.id);
    assert.ok(e.name && e.summary && e.syntax && e.group, `${e.id}: missing fields`);
    assert.ok(e.explain.length && e.examples.length && e.behavior.length && e.mistakes.length, `${e.id}: explain, examples, behavior and mistakes are required`);
    for (const r of e.related ?? []) assert.ok(ids.has(r), `${e.id}: related ${r} does not exist`);
    for (const l of e.lessons ?? []) assert.ok(lessonIds.has(l), `${e.id}: lesson ${l} does not exist`);
  }
});

for (const e of REFERENCE) {
  test(`reference ${e.cat} ${e.id}: examples compile without warnings and print the stated output`, () => {
    e.examples.forEach((x, i) => {
      const r = run(x.code, x.stdin ?? '', x.flags ?? []);
      assert.ok(r.ok, `${e.id} example ${i + 1} does not compile:\n${r.diag}`);
      assert.equal(r.diag, '', `${e.id} example ${i + 1} has warnings:\n${r.diag}`);
      assert.equal(r.out, x.output, `${e.id} example ${i + 1}: output differs`);
    });
  });
}
