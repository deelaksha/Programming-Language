import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ELEM_TYPES, ptrArith, EXAMPLE_BASE, maxLen } from '../lib/viz/m5-ptr';
import { parseMaps, parseVars, regionOf, EXPECT } from '../lib/viz/m5-memmap';
import { MAPS_RUN1, MAPS_RUN2_VARS } from '../lib/viz/m5-maps-data';
import { blockSize, newHeap, traceHeap, HeapS, HeapOp, SCENARIOS, freeStats, HEAP_SIZE, usable } from '../lib/viz/m5-heap';
import { parseFields, layout, layoutSteps, PRESETS, reorderBySize } from '../lib/viz/m5-layout';
import { runOverflow, frameOf } from '../lib/viz/m5-stack';

const hasGcc = spawnSync('gcc', ['--version']).status === 0;
function gccOut(code: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'm5-'));
  try {
    writeFileSync(join(dir, 'p.c'), code);
    const c = spawnSync('gcc', ['-std=c17', '-O0', '-o', join(dir, 'p'), join(dir, 'p.c')]);
    assert.equal(c.status, 0, c.stderr.toString());
    return spawnSync(join(dir, 'p')).stdout.toString();
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// ---------- pointer arithmetic ----------
test('m5 ptr: p + k scales by the element size', () => {
  const int = ELEM_TYPES.find(t => t.name === 'int')!;
  const r = ptrArith(int, 5, 3);
  assert.equal(r.addr, EXAMPLE_BASE + 12);
  assert.equal(r.where, 'inside');
  assert.ok(r.steps.some(s => s.code.includes('(char *)p + 3')));
  assert.equal(ptrArith(int, 5, 5).where, 'one-past');
  assert.equal(ptrArith(int, 5, 7).where, 'outside');
  assert.equal(ptrArith(int, 5, -1).where, 'outside');
  assert.equal(ptrArith(int, 5, 7).steps.at(-1)!.tone, 'err');
});
test('m5 ptr: every type keeps the drawing within 64 bytes', () => {
  for (const t of ELEM_TYPES) { assert.ok(maxLen(t.size) * t.size <= 64); assert.equal(ptrArith(t, 999, 1).n, maxLen(t.size)); }
});
test('m5 ptr: sizes match gcc', { skip: !hasGcc }, () => {
  const out = gccOut(`#include <stdio.h>\nstruct rgb { char r, g, b; }; struct pt { int x, y, z; };\nint main(void){ printf("%zu %zu %zu %zu %zu %zu %zu %zu\\n", sizeof(char), sizeof(short), sizeof(int), sizeof(long), sizeof(double), sizeof(int *), sizeof(struct rgb), sizeof(struct pt)); return 0; }\n`);
  assert.equal(out.trim(), ELEM_TYPES.map(t => t.size).join(' '));
});

// ---------- memory map ----------
test('m5 memmap: captured variables fall in the regions their labels claim', () => {
  const rs = parseMaps(MAPS_RUN1);
  const vs = parseVars(MAPS_RUN1);
  assert.equal(vs.length, 8);
  assert.ok(rs.length >= 20);
  for (const v of vs) {
    const i = regionOf(rs, v.addr);
    assert.ok(i >= 0, `${v.name} not mapped`);
    assert.ok(EXPECT[v.claimed].includes(rs[i].kind), `${v.name}: ${rs[i].kind}`);
  }
  const kinds = rs.map(r => r.kind);
  for (const k of ['exe-hdr', 'text', 'rodata', 'relro', 'data', 'heap', 'lib', 'anon', 'stack'] as const) assert.ok(kinds.includes(k), k);
});
test('m5 memmap: ASLR moved every region; all but the stack kept their offset within the page', () => {
  const a = parseVars(MAPS_RUN1), b = parseVars(MAPS_RUN2_VARS);
  assert.equal(b.length, a.length);
  for (let i = 0; i < a.length; i++) {
    assert.notEqual(a[i].addr, b[i].addr, a[i].name);
    if (a[i].name !== 'local') assert.equal(a[i].addr & 0xfffn, b[i].addr & 0xfffn, a[i].name);
  }
});

// ---------- heap model ----------
const run = (s: HeapS, ops: HeapOp[]) => { for (const op of ops) s = traceHeap(s, op).at(-1)!.s; return s; };
test('m5 heap: block sizes follow glibc request2size (checked values from a real run)', () => {
  // measured with glibc 2.39 and 2.36: malloc(1)->0x21, 24->0x21, 25->0x31, 40->0x31, 100->0x71, 1000->0x3f1
  assert.deepEqual([1, 24, 25, 40, 100, 1000].map(blockSize), [32, 32, 48, 48, 112, 1008]);
  assert.deepEqual([1, 24, 25, 100].map(n => usable(blockSize(n))), [24, 24, 40, 104]);
});
test('m5 heap: malloc splits, free coalesces back to one block', () => {
  let s = newHeap(true);
  s = run(s, [{ kind: 'malloc', n: 40 }, { kind: 'malloc', n: 20 }]);
  assert.equal(s.blocks.length, 3);
  assert.equal(s.ptrs.p1.pay % 16, 0);
  s = run(s, [{ kind: 'free', p: 'p1' }, { kind: 'free', p: 'p2' }]);
  assert.equal(s.blocks.length, 1);
  assert.equal(s.blocks[0].size, HEAP_SIZE);
});
test('m5 heap: without coalescing the large request fails despite enough free bytes', () => {
  const sc = SCENARIOS.find(x => x.id === 'frag')!;
  let s = newHeap(sc.coalesce);
  const ops = sc.ops.slice(0, -1);
  s = run(s, ops);
  assert.ok(freeStats(s).total >= 100);
  const last = traceHeap(s, sc.ops.at(-1)!);
  assert.equal(last.at(-1)!.tone, 'err');
  const sc2 = SCENARIOS.find(x => x.id === 'coalesce')!;
  const s2 = run(newHeap(true), sc2.ops.slice(0, -1));
  assert.equal(traceHeap(s2, sc2.ops.at(-1)!).at(-1)!.tone, 'ok');
});
test('m5 heap: double free is detected and use-after-free corrupts the list', () => {
  let s = run(newHeap(true), [{ kind: 'malloc', n: 24 }, { kind: 'malloc', n: 24 }, { kind: 'free', p: 'p1' }]);
  const df = traceHeap(s, { kind: 'free', p: 'p1' });
  assert.match(df.at(-1)!.note, /DOUBLE FREE/);
  s = run(s, [{ kind: 'write', p: 'p1', text: 'AAAA' }]);
  const m = traceHeap(s, { kind: 'malloc', n: 24 });
  assert.match(m.at(-1)!.note, /CORRUPTED/);
});
test('m5 heap: realloc grows in place when the next block is free, else moves', () => {
  let s = run(newHeap(true), [{ kind: 'malloc', n: 24 }]);
  const a = s.ptrs.p1.pay;
  s = run(s, [{ kind: 'realloc', p: 'p1', n: 56 }]);
  assert.equal(s.ptrs.p1.pay, a);
  s = run(s, [{ kind: 'malloc', n: 24 }, { kind: 'realloc', p: 'p1', n: 120 }]);
  assert.notEqual(s.ptrs.p1.pay, a);
  assert.ok(s.blocks.some(b => b.owner === 'p1' && b.size >= 128));
});
test('m5 heap: every scenario runs to the end', () => {
  for (const sc of SCENARIOS) { const s = run(newHeap(sc.coalesce), sc.ops); assert.ok(s.blocks.reduce((a, b) => a + b.size, 0) === HEAP_SIZE, sc.id); }
});

// ---------- struct layout ----------
test('m5 layout: parser and classic example', () => {
  const { fields, error } = parseFields('char a; int b; char c;');
  assert.equal(error, undefined);
  const L = layout(fields);
  assert.deepEqual(L.fields.map(f => f.offset), [0, 4, 8]);
  assert.equal(L.size, 12);
  assert.equal(layout(reorderBySize(fields)).size, 8);
  assert.equal(layout(fields, true).size, 6);
  assert.ok(parseFields('banana x;').error);
  assert.equal(layoutSteps(fields).length, fields.length + 2);
});
test('m5 layout: every preset matches gcc sizeof/offsetof/_Alignof', { skip: !hasGcc }, () => {
  const extra = ['unsigned char a; uint16_t b; uint32_t c; uint64_t d;', 'short s; char c[3]; float f; char *p;', 'char a; char b;', 'double d; char c;', 'int a[3]; char b; long c;'];
  for (const src of [...PRESETS.map(p => p.src), ...extra]) {
    for (const packed of [false, true]) {
      const { fields } = parseFields(src);
      const L = layout(fields, packed);
      const code = `#include <stdio.h>\n#include <stddef.h>\n#include <stdint.h>\nstruct ${packed ? '__attribute__((packed)) ' : ''}s { ${src} };\nint main(void) { printf("%zu %zu", sizeof(struct s), _Alignof(struct s));\n` +
        fields.map(f => `printf(" %zu", offsetof(struct s, ${f.name}));`).join('\n') + '\nputs(""); return 0; }\n';
      assert.equal(gccOut(code).trim(), [L.size, L.align, ...L.fields.map(f => f.offset)].join(' '), `${src} packed=${packed}`);
    }
  }
});

// ---------- stack overflow model (outcomes measured on real builds) ----------
const A = (n: number) => 'A'.repeat(n);
test('m5 stack: frame layouts match the disassembly', () => {
  assert.deepEqual(frameOf(true).slots.map(s => [s.kind, s.from]), [['buf', 0], ['pad', 16], ['canary', 24], ['rbp', 32], ['ret', 40], ['caller', 48]]);
  assert.deepEqual(frameOf(false).slots.map(s => [s.kind, s.from]), [['buf', 0], ['rbp', 16], ['ret', 24], ['caller', 32]]);
});
test('m5 stack: outcomes match the measured runs', () => {
  // gcc 13.3 -fstack-protector-strong: lengths <= 24 exit 0, >= 25 abort. -fno-stack-protector: <= 15 ok, >= 16 crash.
  for (const n of [0, 15, 16, 23, 24]) assert.equal(runOverflow(A(n), true).outcome, 'ok', `sp ${n}`);
  for (const n of [25, 31, 40]) assert.equal(runOverflow(A(n), true).outcome, 'abort', `sp ${n}`);
  for (const n of [0, 15]) assert.equal(runOverflow(A(n), false).outcome, 'ok', `nosp ${n}`);
  for (const n of [16, 23, 24, 40]) assert.equal(runOverflow(A(n), false).outcome, 'crash', `nosp ${n}`);
  assert.ok(runOverflow(A(30), false).damaged.includes('ret'));
});
