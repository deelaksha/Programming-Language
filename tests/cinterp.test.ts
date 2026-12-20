import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { runC } from '../lib/cinterp/interp';

const dir = join(__dirname, 'programs');

// Differential tests: the simulator's stdout must match what gcc-compiled binaries print.
for (const f of readdirSync(dir).filter(f => f.endsWith('.c'))) {
  test(`simulator output matches gcc: ${f}`, () => {
    const src = readFileSync(join(dir, f), 'utf8');
    const expected = readFileSync(join(dir, f.replace(/\.c$/, '.expected')), 'utf8');
    const r = runC(src);
    assert.equal(r.compileError, undefined, JSON.stringify(r.compileError));
    const last = r.snapshots[r.snapshots.length - 1];
    assert.equal(last.error, undefined, last.error);
    assert.equal(r.output, expected);
  });
}

test('static local keeps value; normal local does not', () => {
  const r = runC('#include <stdio.h>\nvoid f(void){ static int s = 0; int n = 0; s++; n++; printf("%d %d\\n", s, n); }\nint main(void){ f(); f(); return 0; }');
  assert.equal(r.output, '1 1\n2 1\n');
  const g = r.snapshots[0].globals.find(v => v.name.startsWith('s (static'));
  assert.ok(g && g.region === 'bss', 'zero-initialized static goes to .bss');
});

test('division by zero reports simulated SIGFPE', () => {
  const r = runC('int main(void){ int a = 1, b = 0; return a / b; }');
  assert.match(r.snapshots.at(-1)!.error!, /SIGFPE/);
});

test('infinite loop hits step limit', () => {
  const r = runC('int main(void){ int i = 0; while (i < 10) { } return 0; }');
  assert.match(r.snapshots.at(-1)!.error!, /Step limit/);
});

test('out-of-bounds write is flagged', () => {
  const r = runC('int main(void){ int a[3]; a[3] = 7; return 0; }');
  assert.ok(r.allWarnings.some(w => /Out-of-bounds/.test(w.message)));
});

test('compile error has a line number', () => {
  const r = runC('#include <stdio.h>\nint main(void) {\n  int x = 5\n  return x;\n}');
  assert.equal(r.compileError?.line, 3);
});

test('writing to a string literal segfaults', () => {
  const r = runC('int main(void){ char *s = "hi"; s[0] = 72; return 0; }');
  assert.match(r.snapshots.at(-1)!.error!, /read-only/);
});

test('recursion creates one frame per call', () => {
  const r = runC('int f(int n){ if (n == 0) return 0; return f(n - 1); }\nint main(void){ return f(3); }');
  assert.equal(Math.max(...r.snapshots.map(s => s.frames.length)), 5);
});

test('uninitialized read is warned', () => {
  const r = runC('int main(void){ int x; int y = x + 1; return 0; }');
  assert.ok(r.allWarnings.some(w => /before it was given a value/.test(w.message)));
});

test('const applies to the pointed-to type unless it follows the *', () => {
  const ok = runC(`#include <stdio.h>\nint len(const char *s) { const char *p = s; while (*p) p++; return p - s; }\nint main(void) { printf("%d\\n", len("hello")); return 0; }\n`);
  assert.equal(ok.snapshots.at(-1)!.error, undefined);
  assert.equal(ok.output, '5\n');
  const bad = runC(`#include <stdio.h>\nint main(void) { int a = 1; int *const p = &a; p = 0; return 0; }\n`);
  assert.match(bad.snapshots.at(-1)!.error ?? '', /read-only variable 'p'/);
});

test('64-bit values beyond 2^53 stop the simulator instead of printing a wrong number', () => {
  const r = runC(`#include <stdio.h>\nint main(void) {\n    int n = -5;\n    unsigned long a = (unsigned long)n;\n    printf("%lu\\n", a);\n    return 0;\n}\n`);
  assert.match(r.snapshots.at(-1)!.error ?? '', /18446744073709551611.*Real gcc/s);
  assert.equal(r.output, '');
  const ok = runC(`#include <stdio.h>\nint main(void) {\n    long big = 9007199254740991;\n    printf("%ld\\n", big);\n    return 0;\n}\n`);
  assert.equal(ok.output, '9007199254740991\n');
});
