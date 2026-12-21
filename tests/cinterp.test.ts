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

test('64-bit values beyond 2^53 are exact', () => {
  const r = runC(`#include <stdio.h>\nint main(void) {\n    int n = -5;\n    unsigned long a = (unsigned long)n;\n    printf("%lu\\n", a);\n    return 0;\n}\n`);
  assert.equal(r.output, '18446744073709551611\n');
  const ok = runC(`#include <stdio.h>\nint main(void) {\n    unsigned long long h = 9007199254740993ULL;\n    printf("%llu %llx\\n", h, h + 1);\n    return 0;\n}\n`);
  assert.equal(ok.output, '9007199254740993 20000000000002\n');
});

test('string literals hold UTF-8 bytes, and the output is shown as UTF-8 text (as with gcc)', () => {
  const r = runC('#include <stdio.h>\n#include <string.h>\nint main(void) {\n    const char *s = "Aé€";\n    printf("%zu %s\\n", strlen(s), s);\n    printf("%02x %02x\\n", (unsigned char)s[1], (unsigned char)s[2]);\n    printf("\\xff|\\n");\n    return 0;\n}\n');
  assert.equal(r.compileError, undefined);
  assert.equal(r.output.split('\n').slice(0, 2).join('\n'), '6 Aé€\nc3 a9');
});

test('a one-past-the-end pointer belongs to its array: < and - against it are valid, across arrays they warn', () => {
  const warnings = (src: string) => [...new Set(runC(src).snapshots.flatMap(s => s.warnings ?? []))];
  const ok = warnings('#include <stdio.h>\n#include <stddef.h>\nint main(void) {\n    int a[4] = {1, 2, 3, 4}, s = 0;\n    int *end = a + 4;\n    for (int *q = a; q < end; q++) s += *q;\n    ptrdiff_t n = end - a;\n    printf("%d %td\\n", s, n);\n    return 0;\n}\n');
  assert.deepEqual(ok, []);
  const bad = warnings('#include <stdio.h>\nint main(void) {\n    int a[2] = {1, 2}, b[2] = {3, 4};\n    printf("%d\\n", &b[0] < &a[1]);\n    return 0;\n}\n');
  assert.ok(bad.some(w => /different objects/.test(w)), JSON.stringify(bad));
});

test('a runtime error or the step limit inside a call made from a loop is reported, not replaced by an internal crash', () => {
  const nul = runC('#include <stdio.h>\nstruct t { int n; int *slots; };\nint get(struct t *t) { return t->slots[0]; }\nint main(void) {\n    for (int i = 0; i < 2; i++) {\n        printf("%d\\n", get(NULL));\n    }\n    return 0;\n}\n');
  assert.match(String(nul.snapshots.at(-1)?.error), /NULL pointer/);
  const spin = runC('#include <stdio.h>\nint f(int n) {\n    int s = 0;\n    for (int i = 0; i < n; i++) s += i;\n    return s;\n}\nint main(void) {\n    long t = 0;\n    for (int i = 0; i < 100000; i++) t += f(50);\n    printf("%ld\\n", t);\n    return 0;\n}\n');
  assert.match(String(spin.snapshots.at(-1)?.error), /step/i);
});

test('int main(int argc, char **argv) runs as "./prog" with no arguments, like gcc', () => {
  const src = '#include <stdio.h>\n#include <string.h>\nint main(int argc, char **argv) {\n    printf("argc=%d argv0=%s last=%s len=%zu\\n", argc, argv[0], argv[argc] == NULL ? "NULL" : "set", strlen(argv[0]));\n    argv[0][0] = \'_\';\n    printf("%s\\n", argv[0]);\n    return 0;\n}\n';
  const r = runC(src);
  assert.equal(r.compileError, undefined);
  assert.equal(r.output, 'argc=1 argv0=./prog last=NULL len=6\n_/prog\n');
  assert.deepEqual([...new Set(r.snapshots.flatMap(s => s.warnings ?? []))], []);
});
