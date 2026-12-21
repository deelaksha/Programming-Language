// Differential tests: the simulator against gcc on this machine (x86-64, LP64, -std=c17 -O0).
// Random expressions over every arithmetic type are generated from fixed seeds. Each one first runs in the
// simulator alone: if the simulator reports undefined behavior (signed overflow, a bad shift count, an
// out-of-range float conversion) or an error (division by zero, % on a double), it is left out, because C
// gives such programs no defined output. The rest are printed by one program built with gcc and by the
// simulator, and every line must match.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { runC } from '../lib/cinterp/interp';
import { gccStrict } from './gcc';
import type { EvalNode } from '../lib/cinterp/types';

const hasGcc = spawnSync('gcc', ['--version']).status === 0;

// §26 of the playground specification: the mandatory acceptance set
const ACCEPT = `#include <stdio.h>
int main(void) {
    int a = 1 | 2;
    int b = 5 & 3;
    int c = 5 ^ 3;
    unsigned int d = 1u << 4;
    int e = 20 >> 2;
    int f = (7 + 3) * 2 - 8 / 4;
    int g = 17 % 5;
    unsigned long long h = 9007199254740993ULL;
    double i = 5.0 / 2.0;
    unsigned char j = (unsigned char)257;
    printf("%d %d %d %u %d %d %d %llu %f %d\\n", a, b, c, d, e, f, g, h, i, j);
    return 0;
}
`;

const le = (pattern: bigint, n: number) => Array.from({ length: n }, (_, k) => Number((pattern >> BigInt(8 * k)) & 0xffn));

test('§26 acceptance: values, types, memory bytes and the recorded calculation for each declaration', () => {
  const r = runC(ACCEPT);
  assert.equal(r.snapshots.at(-1)!.error, undefined);
  assert.equal(r.output, '3 1 6 16 5 18 2 9007199254740993 2.500000 1\n');
  const expect: [string, string, string, number[], string, string[]][] = [
    // name, type, value, little-endian bytes, the top operator, operand values
    ['a', 'int', '3', le(3n, 4), '|', ['1', '2']],
    ['b', 'int', '1', le(1n, 4), '&', ['5', '3']],
    ['c', 'int', '6', le(6n, 4), '^', ['5', '3']],
    ['d', 'unsigned int', '16', le(16n, 4), '<<', ['1', '4']],
    ['e', 'int', '5', le(5n, 4), '>>', ['20', '2']],
    ['f', 'int', '18', le(18n, 4), '-', ['20', '2']],
    ['g', 'int', '2', le(2n, 4), '%', ['17', '5']],
    ['h', 'unsigned long long', '9007199254740993', le(9007199254740993n, 8), '', []],
    ['i', 'double', '2.5', le(0x4004000000000000n, 8), '/', ['5.0', '2.0']],
    ['j', 'unsigned char', '1', [1], '(unsigned char)', ['257']],
  ];
  for (const [name, type, value, bytes, op, operands] of expect) {
    const s = r.snapshots.find(x => x.kind === 'stmt' && x.evals?.[0]?.target?.name === name)!;
    assert.ok(s, `a step declares ${name}`);
    const init = s.evals![0];
    assert.equal(init.kind, 'init');
    assert.equal(init.type, type, `${name} type`);
    assert.equal(init.value, value, `${name} value`);
    const v = s.frames.at(-1)!.vars.find(x => x.name === name)!;
    assert.deepEqual(v.bytes, bytes, `${name} bytes in memory`);
    if (op) {
      const top = init.kids[0];
      assert.equal(top.op, op, `${name} operator`);
      assert.deepEqual(top.kids.map(k => k.value), operands, `${name} operands`);
    }
  }
  // intermediate results of f = (7 + 3) * 2 - 8 / 4
  const f = r.snapshots.find(x => x.evals?.[0]?.target?.name === 'f')!.evals![0];
  const all: EvalNode[] = []; const walk = (n: EvalNode) => { all.push(n); n.kids.forEach(walk); }; walk(f);
  const ops = all.filter(n => n.kind === 'bin').sort((x, y) => x.seq - y.seq).map(n => `${n.src}=${n.value}`);
  assert.deepEqual(ops, ['(7 + 3)=10', '(7 + 3) * 2=20', '8 / 4=2', '(7 + 3) * 2 - 8 / 4=18']);
  // j: the cast keeps the low 8 bits of 257
  const j = r.snapshots.find(x => x.evals?.[0]?.target?.name === 'j')!.evals![0].kids[0];
  assert.deepEqual(j.conv?.[0] && [j.conv[0].from, j.conv[0].to, j.conv[0].before, j.conv[0].after], ['int', 'unsigned char', '257', '1']);
  // bit patterns for the diagrams
  const a = r.snapshots.find(x => x.evals?.[0]?.target?.name === 'a')!.evals![0].kids[0];
  assert.deepEqual([a.bits, a.pattern, a.kids[0].pattern, a.kids[1].pattern], [32, '3', '1', '2']);
  const i = r.snapshots.find(x => x.evals?.[0]?.target?.name === 'i')!.evals![0];
  assert.equal(i.pattern, '4004000000000000');
});

test('§26 acceptance matches gcc', { skip: !hasGcc }, () => {
  const g = gccStrict(ACCEPT);
  assert.ok(g.ok, g.diag);
  assert.equal(runC(ACCEPT).output, g.out);
});

// ---------------- random differential testing ----------------
const TYPES = ['char', 'signed char', 'unsigned char', 'short', 'unsigned short', 'int', 'unsigned int', 'long', 'unsigned long',
  'long long', 'unsigned long long', '_Bool', 'float', 'double'];
const INT_TYPES = TYPES.filter(t => t !== 'float' && t !== 'double');

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

function generator(seed: number) {
  const r = rng(seed);
  const pick = <T,>(a: T[]): T => a[Math.floor(r() * a.length)];
  const vars = TYPES.map((t, i) => ({ name: `v${i}`, t }));
  const lit = (): string => {
    switch (Math.floor(r() * 9)) {
      case 0: return String(Math.floor(r() * 10));
      case 1: return String(Math.floor(r() * 70));                       // shift counts and small values
      case 2: return '0x' + Math.floor(r() * 0xffffffff).toString(16) + pick(['', 'u', 'UL', 'll']);
      case 3: return String(BigInt(Math.floor(r() * 2 ** 31)) * BigInt(Math.floor(r() * 2 ** 31)) + 7n) + pick(['', 'u', 'LL', 'ULL']);
      case 4: return pick(["'A'", "'z'", "'\\n'", "'\\xff'", "'0'"]);
      case 5: return (r() * 1000 - 500).toFixed(pick([1, 2, 3])) + pick(['', 'f']);
      case 6: return pick(['0.1', '1e10', '3.5e-3', '0.5f', '1e20']);
      case 7: return pick(['2147483647', '4294967295u', '9223372036854775807LL', '18446744073709551615ULL']);
      default: return String(-Math.floor(r() * 100));
    }
  };
  const BIN = ['+', '-', '*', '/', '%', '&', '|', '^', '<<', '>>', '==', '!=', '<', '>', '<=', '>=', '&&', '||'];
  const expr = (d: number): string => {
    const k = r();
    if (d <= 0 || k < 0.25) return r() < 0.6 ? pick(vars).name : lit();
    if (k < 0.7) return `(${expr(d - 1)} ${pick(BIN)} ${expr(d - 1)})`;
    if (k < 0.8) return `(${pick(['-', '~', '!', '+'])}${expr(d - 1)})`;
    if (k < 0.92) return `((${pick(TYPES)})${expr(d - 1)})`;
    return `(${expr(d - 1)} ? ${expr(d - 1)} : ${expr(d - 1)})`;
  };
  const init = (t: string) => t === 'float' || t === 'double' ? (r() * 2000 - 1000).toFixed(3) : t === '_Bool' ? String(Math.floor(r() * 2)) : lit().replace(/\.\d+f?$|e[-\d]+f?$/, '');
  return { vars, expr, init, pick, r };
}

/** the printf statement that prints expression e of the given C type exactly */
function printStmt(e: string, type: string): string {
  if (type === 'float' || type === 'double') return `printf("%.17g\\n", (double)(${e}));`;
  const unsigned = /unsigned|_Bool|size_t/.test(type);
  return unsigned ? `printf("%llu\\n", (unsigned long long)(${e}));` : `printf("%lld\\n", (long long)(${e}));`;
}

function programFor(decls: string[], body: string[]) {
  return `#include <stdio.h>\nint main(void) {\n${decls.map(d => '    ' + d).join('\n')}\n${body.map(b => '    ' + b).join('\n')}\n    return 0;\n}\n`;
}

for (const seed of [1, 2, 3, 4, 5, 6]) {
  test(`random expressions over all arithmetic types match gcc (seed ${seed})`, { skip: !hasGcc }, () => {
    const g = generator(seed);
    const decls = g.vars.map(v => `${v.t} ${v.name} = ${g.init(v.t)};`);
    const kept: string[] = []; let tried = 0, dropped = 0;
    while (kept.length < 70 && tried < 400) {
      tried++;
      let stmt: string;
      if (g.r() < 0.2) {
        // compound assignment to a variable, then print it
        const v = g.pick(g.vars); const op = g.pick(['+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=']);
        stmt = `${v.name} ${op} ${g.expr(2)}; ${printStmt(v.name, v.t)}`;
      } else {
        const e = g.expr(3);
        const probe = runC(programFor(decls, [`${e};`]));
        const s = probe.snapshots.find(x => x.kind === 'stmt' && x.evals?.length && x.line === g.vars.length + 3);
        if (!s || probe.snapshots.at(-1)!.error || !probe.ok) { dropped++; continue; }
        stmt = printStmt(e, s.evals![0].type);
      }
      const solo = runC(programFor(decls, [...kept, stmt]));
      const bad = !solo.ok || solo.snapshots.at(-1)!.error || solo.allWarnings.some(w => w.line > g.vars.length + 2 + kept.length);
      if (bad) { dropped++; continue; }
      kept.push(stmt);
    }
    assert.ok(kept.length >= 50, `enough defined expressions (${kept.length} of ${tried}, ${dropped} dropped)`);
    const prog = programFor(decls, kept);
    const gc = gccStrict(prog);
    assert.ok(gc.ok, gc.diag);
    const sim = runC(prog);
    const a = sim.output.split('\n'), b = gc.out.split('\n');
    for (let k = 0; k < Math.max(a.length, b.length); k++) {
      assert.equal(a[k], b[k], `line ${k + 1}: ${kept[k]}\n--- program ---\n${prog}`);
    }
  });
}

test('literal types follow C17 6.4.4.1 (checked with sizeof against gcc)', { skip: !hasGcc }, () => {
  const lits = ['2147483647', '2147483648', '0x7fffffff', '0x80000000', '0xffffffff', '0x100000000', '4294967295u', '1l', '1ll', '1ul',
    '9223372036854775807', '0x8000000000000000', "'a'", '1.0f', '1.0', '1e3'];
  const prog = `#include <stdio.h>\nint main(void) {\n${lits.map(l => `    printf("%zu %d\\n", sizeof(${l}), (${l}) > 0 && -(${l}) > 0);`).join('\n')}\n    return 0;\n}\n`;
  const gc = gccStrict(prog);
  assert.ok(gc.ok, gc.diag);
  assert.equal(runC(prog).output, gc.out);
});

test('printf floating formats match glibc', { skip: !hasGcc }, () => {
  const vals = ['0.0', '-0.0', '1.0', '0.1', '2.5', '0.125', '1e300', '1e-300', '123456789.0', '0.000012345', '1.0/3.0', '2.0/3.0', '1e21', '5e-324', '9.5', '-7.25'];
  const fmts = ['%f', '%.2f', '%.0f', '%e', '%.3e', '%g', '%.10g', '%#g', '%12.4f', '%-12.3e|', '%+g', '%010.2f', '%G', '%E'];
  const prog = `#include <stdio.h>\nint main(void) {\n${vals.map(v => `    printf("${fmts.join(' ')}\\n", ${fmts.map(() => v).join(', ')});`).join('\n')}\n    return 0;\n}\n`;
  const gc = gccStrict(prog);
  assert.ok(gc.ok, gc.diag);
  const a = runC(prog).output.split('\n'), b = gc.out.split('\n');
  b.forEach((line, k) => assert.equal(a[k], line, `value ${vals[k]}`));
});

test('preprocessor: #if/#ifdef/#else, function-like macros and header constants', { skip: !hasGcc }, () => {
  const prog = `#include <stdio.h>
#include <limits.h>
#include <stdint.h>
#define DEBUG 1
#define SQUARE(x) ((x) * (x))
#define MAX(a, b) ((a) > (b) ? (a) : (b))
#define VLAN_MASK 0x0FFFu
#ifndef DEBUG
#error not taken
#endif
int main(void) {
#if DEBUG && defined(VLAN_MASK)
    printf("debug %d %d\\n", SQUARE(3 + 1), MAX(4, SQUARE(2)));
#elif 0
    printf("never\\n");
#else
    printf("release\\n");
#endif
#ifdef UNDEFINED_THING
    printf("no\\n");
#endif
    unsigned int tci = 0xA07Bu;
    printf("%u %u %d %u %lld\\n", tci & VLAN_MASK, (tci >> 13) & 0x7u, INT_MAX, UINT8_MAX, LLONG_MIN);
    return 0;
}
`;
  const gc = gccStrict(prog);
  assert.ok(gc.ok, gc.diag);
  const r = runC(prog);
  assert.equal(r.compileError, undefined, JSON.stringify(r.compileError));
  assert.equal(r.output, gc.out);
});

test('heap: malloc, realloc and free with leak, double-free and use-after-free diagnostics', () => {
  const ok = runC(`#include <stdio.h>\n#include <stdlib.h>\nint main(void) {\n    int *p = malloc(3 * sizeof(int));\n    for (int i = 0; i < 3; i++) p[i] = i * 10;\n    p = realloc(p, 4 * sizeof(int));\n    p[3] = 30;\n    printf("%d %d\\n", p[1], p[3]);\n    free(p);\n    return 0;\n}\n`);
  assert.equal(ok.output, '10 30\n');
  assert.equal(ok.allWarnings.length, 0, JSON.stringify(ok.allWarnings));
  const block = ok.snapshots.find(s => s.globals.some(g => g.region === 'heap' && g.type === 'int[3]'));
  assert.ok(block, 'the block takes the type int[3] from the pointer it is stored in');
  const leak = runC(`#include <stdlib.h>\nint main(void) {\n    char *s = malloc(8);\n    s[0] = 'x';\n    return 0;\n}\n`);
  assert.match(leak.allWarnings.map(w => w.message).join(' '), /Memory leak: 1 heap block/);
  const dbl = runC(`#include <stdlib.h>\nint main(void) {\n    int *p = malloc(4);\n    free(p);\n    free(p);\n    return 0;\n}\n`);
  assert.match(dbl.snapshots.at(-1)!.error ?? '', /double free/);
  const uaf = runC(`#include <stdlib.h>\nint main(void) {\n    int *p = malloc(4);\n    *p = 1;\n    free(p);\n    *p = 2;\n    return 0;\n}\n`);
  assert.match(uaf.allWarnings.map(w => w.message).join(' '), /Use after free/);
});

test('string and memory functions match gcc, and strcpy overflow is reported', { skip: !hasGcc }, () => {
  const prog = `#include <stdio.h>\n#include <string.h>\n#include <stdlib.h>\n#include <ctype.h>\nint main(void) {\n    char a[16] = "hello";\n    char b[16];\n    strcpy(b, a);\n    strcat(b, " you");\n    memset(a, 'z', 2);\n    printf("%s|%s|%zu|%d|%d|%d|%c\\n", a, b, strlen(b), strcmp("abc", "abd") < 0, atoi("  -42x"), memcmp(a, "zzl", 3), toupper('q'));\n    return 0;\n}\n`;
  const gc = gccStrict(prog);
  assert.ok(gc.ok, gc.diag);
  assert.equal(runC(prog).output, gc.out);
  const of = runC(`#include <string.h>\nint main(void) {\n    char small[4];\n    strcpy(small, "too long");\n    return 0;\n}\n`);
  assert.match(of.allWarnings.map(w => w.message).join(' '), /strcpy writes 9 byte\(s\).*'small' has only 4/);
});

test('register, extern, static and _Thread_local', () => {
  const reg = runC(`int main(void) {\n    register int r = 1;\n    int *p = &r;\n    return *p;\n}\n`);
  assert.match(reg.snapshots.at(-1)!.error ?? '', /address of register variable 'r'/);
  const ext = runC(`#include <stdio.h>\nextern int counter;\nint counter = 5;\nint main(void) {\n    extern int counter;\n    counter++;\n    printf("%d\\n", counter);\n    return 0;\n}\n`);
  assert.equal(ext.output, '6\n');
  const missing = runC(`extern int nowhere;\nint main(void) {\n    return nowhere;\n}\n`);
  assert.match(missing.snapshots.at(-1)!.error ?? '', /undefined reference to 'nowhere'/);
});

test('sizeof does not evaluate its operand', () => {
  const r = runC(`#include <stdio.h>\nint main(void) {\n    int i = 0;\n    unsigned long s = sizeof(i++);\n    printf("%lu %d\\n", s, i);\n    return 0;\n}\n`);
  assert.equal(r.output, '4 0\n');
});

test('unsequenced modifications are reported; sequenced ones are not', () => {
  const ub = runC(`int main(void) {\n    int i = 0;\n    int j = i++ + ++i;\n    return j;\n}\n`);
  assert.match(ub.allWarnings.map(w => w.message).join(' '), /unsequenced modification/);
  const ok = runC(`int main(void) {\n    int i = 0, j = 0;\n    i++, i++;\n    j = (i++ > 0) && (i++ > 0);\n    i = i + 1;\n    j += j;\n    for (int k = 0; k < 3; k++) i++;\n    return i;\n}\n`);
  assert.equal(ok.allWarnings.length, 0, JSON.stringify(ok.allWarnings));
});

// ---------------- struct and typedef ----------------
test('structs and typedefs: layout, designated initializers, copies, pass and return by value, a heap list — matches gcc', { skip: !hasGcc }, async () => {
  const { readFileSync } = await import('node:fs');
  const prog = readFileSync('tests/programs/structs.c', 'utf8');
  const gc = gccStrict(prog);
  assert.ok(gc.ok, gc.diag);
  const r = runC(prog);
  assert.equal(r.compileError, undefined, JSON.stringify(r.compileError));
  assert.equal(r.snapshots.at(-1)!.error, undefined);
  assert.equal(r.output, gc.out);
  assert.equal(r.allWarnings.length, 0, JSON.stringify(r.allWarnings));
});

test('struct member offsets and sizes follow the x86-64 ABI (checked with offsetof against gcc)', { skip: !hasGcc }, () => {
  const decls = `struct a { char c; int i; };
struct b { char c; double d; char e; };
struct c { short s; char c[3]; long l; };
struct d { struct a inner; char tail; };
struct e { char x; struct b nested[2]; int *p; };`;
  const q = [['a', 'c'], ['a', 'i'], ['b', 'd'], ['b', 'e'], ['c', 'c'], ['c', 'l'], ['d', 'tail'], ['e', 'nested'], ['e', 'p']];
  const gccProg = `#include <stdio.h>\n#include <stddef.h>\n${decls}\nint main(void) {\n${'abcde'.split('').map(t => `    printf("%zu %zu\\n", sizeof(struct ${t}), _Alignof(struct ${t}));`).join('\n')}\n${q.map(([t, f]) => `    printf("%zu\\n", offsetof(struct ${t}, ${f}));`).join('\n')}\n    return 0;\n}\n`;
  const gc = gccStrict(gccProg);
  assert.ok(gc.ok, gc.diag);
  // the simulator has no offsetof or _Alignof: read the layout it computed from a run instead
  const r = runC(`${decls}\nint main(void) {\n    struct a va; struct b vb; struct c vc; struct d vd; struct e ve;\n    return 0;\n}\n`);
  const vars = r.snapshots.at(-1)!.frames.at(-1)?.vars ?? r.snapshots.at(-2)!.frames.at(-1)!.vars;
  const v = (t: string) => vars.find(x => x.name === `v${t}`)!;
  const lines = [...'abcde'.split('').map(t => `${v(t).size} ${t === 'a' || t === 'd' ? 4 : 8}`), ...q.map(([t, f]) => String(v(t).fields!.find(x => x.name === f)!.offset))];
  assert.equal(lines.join('\n') + '\n', gc.out);
});

test('struct values in the diagrams: members with offsets, pointer members as arrows, member access in the trace', () => {
  const r = runC(`#include <stdlib.h>\nstruct node { int value; struct node *next; };\nint main(void) {\n    struct node *a = malloc(sizeof(struct node));\n    struct node *b = malloc(sizeof(struct node));\n    a->value = 1;\n    a->next = b;\n    b->value = 2;\n    b->next = NULL;\n    int v = a->next->value + 40;\n    free(b);\n    free(a);\n    return v;\n}\n`);
  assert.equal(r.snapshots.at(-1)!.error, undefined);
  assert.equal(r.exitCode, 42);
  const s = r.snapshots.find(x => x.line === 10)!;
  const blocks = s.globals.filter(g => g.region === 'heap');
  assert.deepEqual(blocks.map(b => b.type), ['struct node', 'struct node']);
  const [ha, hb] = blocks;
  assert.deepEqual(ha.fields!.map(f => [f.name, f.offset, f.size]), [['value', 0, 4], ['next', 8, 8]]);
  assert.equal(ha.fields![1].pointsTo, hb.addr);
  assert.equal(hb.fields![1].pointsTo, 0);
  // the trace records each member access
  const root = s.evals![0];
  const all: EvalNode[] = []; const walk = (n: EvalNode) => { all.push(n); n.kids.forEach(walk); }; walk(root);
  const m = all.filter(n => n.kind === 'member').map(n => `${n.src}=${n.value}`);
  assert.deepEqual(m, ['a->next->value=2', 'a->next=' + '0x' + hb.addr.toString(16)]);
});

test('struct diagnostics name the mistake', () => {
  const err = (body: string, pre = 'struct p { int x; };\n') => {
    const r = runC(`#include <stdio.h>\n${pre}int main(void) {\n${body}\n    return 0;\n}\n`);
    return r.compileError?.message ?? r.snapshots.at(-1)!.error ?? '';
  };
  assert.match(err('    struct p s; struct p *q = &s; q.x = 1;'), /did you mean 'q->x'/);
  assert.match(err('    struct p s; s->x = 1;'), /use s\.x/);
  assert.match(err('    struct p s; s.y = 1;'), /has no member named 'y'/);
  assert.match(err('', 'struct r { int v; struct r inner; };\n'), /a struct cannot contain itself/);
  assert.match(err('    struct q s;'), /storage size of 's' isn't known/);
  assert.match(err('    struct p s = {1}; printf("%d", s);'), /is a struct/);
  assert.match(err('    struct p s = {1}, t = {2}; int e = s == t;'), /invalid operands/);
  assert.match(err('    struct p *q = NULL; int v = q->x;'), /NULL pointer/);
  assert.match(err('', 'struct p { int x; };\nstruct p { int y; };\n'), /redefinition of 'struct p'/);
  assert.match(err('', 'struct f { int b : 3; };\n'), /bit-fields are not supported/);
});

test('typedef: scalar, pointer and struct aliases', { skip: !hasGcc }, () => {
  const prog = `#include <stdio.h>\ntypedef unsigned char byte;\ntypedef int *intptr;\ntypedef struct pair { int a, b; } Pair;\nint main(void) {\n    byte x = 300;\n    int n = 5;\n    intptr p = &n;\n    *p += 1;\n    Pair q = { 2, 3 };\n    struct pair *pp = &q;\n    pp->b = sizeof(Pair) + x;\n    printf("%d %d %d %d\\n", x, n, q.a, q.b);\n    return 0;\n}\n`;
  const gc = gccStrict(prog);
  const r = runC(prog);
  assert.equal(r.compileError, undefined, JSON.stringify(r.compileError));
  assert.equal(r.output, gc.out);
});

// ---------------- union and enum ----------------
test('unions: members share offset 0, size is the largest member, reading another member reinterprets the bytes — matches gcc', { skip: !hasGcc }, () => {
  const prog = `#include <stdio.h>\n#include <stdint.h>\nunion u { uint64_t q; uint16_t h[4]; double d; char c; };\nint main(void) {\n    union u x = { .d = -0.5 };\n    printf("%zu %llx %x %x\\n", sizeof x, (unsigned long long)x.q, x.h[3], x.h[0]);\n    x.c = 'A';\n    printf("%llx\\n", (unsigned long long)x.q);\n    return 0;\n}\n`;
  const gc = gccStrict(prog);
  assert.ok(gc.ok, gc.diag);
  const r = runC(prog);
  assert.equal(r.compileError, undefined, JSON.stringify(r.compileError));
  assert.equal(r.output, gc.out);
  const s = r.snapshots.find(x => x.line === 6)!;
  const v = s.frames.at(-1)!.vars.find(x => x.name === 'x')!;
  assert.equal(v.type, 'union u');
  assert.deepEqual(v.fields!.map(f => f.offset), [0, 0, 0, 0]);
});

test('enums: constant values, an unsigned underlying type when no value is negative (as gcc), names in the display', { skip: !hasGcc }, () => {
  const prog = `#include <stdio.h>\nenum e { A, B = 10, C };\nenum s { NEG = -2, Z };\nint main(void) {\n    enum e x = C;\n    enum s y = NEG;\n    printf("%d %d %d %d\\n", x, (x - 12) > 0, y < 0, (int)sizeof(enum e));\n    return 0;\n}\n`;
  const gc = gccStrict(prog);
  const r = runC(prog);
  assert.equal(r.compileError, undefined, JSON.stringify(r.compileError));
  assert.equal(r.output, gc.out);
  assert.equal(r.output, '11 1 1 4\n');   // x - 12 is unsigned arithmetic: it wraps to a huge value, so > 0
  const s = r.snapshots.find(x => x.line === 7)!;
  const vars = s.frames.at(-1)!.vars;
  assert.equal(vars.find(v => v.name === 'x')!.display, '11 (C)');
  assert.equal(vars.find(v => v.name === 'y')!.display, '-2 (NEG)');
});

test('union and enum diagnostics', () => {
  const err = (pre: string, body = '') => {
    const r = runC(`${pre}int main(void) {\n${body}\n    return 0;\n}\n`);
    return r.compileError?.message ?? r.snapshots.at(-1)!.error ?? '';
  };
  assert.match(err('struct t { int a; };\nunion t { int b; };\n'), /wrong kind of tag/);
  assert.match(err('enum a { X };\nenum b { X };\n'), /redeclaration of enumerator 'X'/);
  assert.match(err('enum a { X };\n', '    int X = 2;'), /enumeration constant/);
  assert.match(err('', '    enum later v;'), /before it is defined/);
  assert.match(err('int n = 3;\nenum a { X = n };\n'), /not an integer constant expression/);
  const r = runC('union u { int i; char c; };\nint main(void) {\n    union u v = { 1, 2 };\n    return v.i;\n}\n');
  assert.match(r.allWarnings.map(w => w.message).join(' '), /excess elements in union initializer/);
});
