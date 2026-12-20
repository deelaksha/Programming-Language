import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SESSIONS, CORE_SESSION, CORE_KERNEL_LINE, REPORTS, GPROF_GRAPH, GPROF_FLAT } from '../lib/viz/m10-captures';
import { NOTES, sessionView, stopLocation, updatePoints } from '../lib/viz/m10-gdb';
import { parseBacktrace, parseSegfault, decodePfError, mappingOffset, hex, CORE_STEPS, coreFrames } from '../lib/viz/m10-core';
import { RULES, reportSegments, shadowFor, shadowText, checkAccess } from '../lib/viz/m10-san';
import { simulate, offsetOf, traversal } from '../lib/viz/m10-cache';
import { parseCallGraph, buildFlame, flatten, parseFlat, samples } from '../lib/viz/m10-flame';

/* ---------- gdb sessions ---------- */
test('every captured gdb step has exactly one note', () => {
  for (const [k, s] of Object.entries(SESSIONS)) {
    assert.equal(NOTES[k]?.length, s.steps.length, `notes for ${k}`);
    for (const n of NOTES[k]) assert.ok(n.length > 10, `empty note in ${k}`);
  }
});

test('stop location is read from gdb output', () => {
  assert.deepEqual(stopLocation('run', 'Starting program: /work/g1 \n\nBreakpoint 1, scale (x=3, factor=10) at g1.c:4\n4\t    int r = x * factor;'), { func: 'scale', file: 'g1.c', line: 4 });
  assert.deepEqual(stopLocation('stepi', '0x000056412cffb146\t5\t    uint32_t t = a ^ b;'), { line: 5 });
  assert.equal(stopLocation('list', '3\tint square(int x) {\n4\t    return x * x;'), null);
  assert.deepEqual(stopLocation('run', 'Breakpoint 1, 0x000055cccd11c14c in main ()'), { func: 'main' });
});

test('basics session: breakpoints, watchpoints and current line follow gdb', () => {
  const s = SESSIONS.basics;
  const v2 = sessionView(s, 2);
  assert.deepEqual(v2.loc, { file: 'g1.c', line: 4, func: 'scale' });
  assert.deepEqual(v2.points.map(p => [p.num, p.kind, p.line]), [[1, 'breakpoint', 4]]);
  const v7 = sessionView(s, 7);                                   // finish → back in main, line 12
  assert.equal(v7.loc.line, 12); assert.equal(v7.loc.func, 'main');
  const v9 = sessionView(s, 9);                                   // watchpoint hit → line 11
  assert.equal(v9.loc.line, 11);
  assert.deepEqual(v9.points.map(p => p.kind), ['breakpoint', 'watchpoint']);
  assert.equal(v9.points[1].expr, 'total');
  assert.deepEqual(sessionView(s, 12).points.map(p => p.num), [2]);   // delete 1
  assert.equal(sessionView(s, 19).points.length, 0);                  // delete
  assert.equal(sessionView(s, 20).proc, 'exited');
  assert.ok(s.steps[20].out.includes('total = 140'));
});

test('symbols session: no line info without -g, lines with -g', () => {
  const s = SESSIONS.symbols;
  assert.equal(sessionView(s, 2).loc.line, undefined);
  assert.equal(sessionView(s, 2).loc.func, 'main');
  assert.equal(sessionView(s, 9).loc.line, 8);
  assert.equal(sessionView(s, 8).points[0].line, 8);
  assert.equal(sessionView(s, 1).points[0].line, undefined);
});

test('multifile session switches between source files', () => {
  const s = SESSIONS.multifile;
  assert.deepEqual(Object.keys(s.files).sort(), ['main.c', 'stats.c', 'stats.h']);
  assert.equal(sessionView(s, 4).loc.file, 'stats.c');
  assert.equal(sessionView(s, 4).loc.line, 12);
  assert.equal(sessionView(s, 13).loc.file, 'main.c');
  assert.equal(sessionView(s, 13).loc.line, 7);
  assert.ok(s.steps[17].out.includes('mean = 0.00'));
  assert.deepEqual(updatePoints([], 'break mean', 'Breakpoint 2 at 0x11cc: file stats.c, line 3.'), [{ num: 2, kind: 'breakpoint', addr: '0x11cc', file: 'stats.c', line: 3 }]);
});

/* ---------- core dump ---------- */
test('backtrace of the real core file', () => {
  const f = coreFrames();
  assert.deepEqual(f.map(x => x.func), ['__strcmp_avx2_rtm', 'find', 'age_of', 'main']);
  assert.deepEqual(f.map(x => x.line), [283, 11, 17, 24]);
  assert.equal(f[1].file, 'users.c');
  assert.equal(parseBacktrace('#0  0x00007f7f6fb5e60c in ?? () from /lib/x86_64-linux-gnu/libc.so.6')[0].lib, '/lib/x86_64-linux-gnu/libc.so.6');
});

test('kernel segfault line decodes consistently with gdb', () => {
  const s = parseSegfault(CORE_KERNEL_LINE)!;
  assert.equal(s.comm, 'users'); assert.equal(s.addr, 0n); assert.equal(s.error, 4);
  // the kernel's file offset equals ip - mapping start + 0x28000 (libc's executable LOAD segment offset)
  assert.equal(hex(mappingOffset(s.ip, s.base, 0x28000n)), hex(s.fileOff));
  assert.equal(hex(s.fileOff), '0x193a6b');
  // gdb's rip in the core equals the kernel's ip
  assert.ok(CORE_SESSION[2].out.includes('0x' + s.ip.toString(16)));
  const bits = decodePfError(4);
  assert.deepEqual(bits.filter(b => b.on).map(b => b.name), ['U']);
  assert.deepEqual(decodePfError(7).filter(b => b.on).map(b => b.name), ['P', 'W', 'U']);
});

test('core walkthrough steps point at real commands', () => {
  for (const st of CORE_STEPS) assert.ok(CORE_SESSION[st.cmd], st.title);
  assert.equal(CORE_SESSION[CORE_STEPS[6].cmd].cmd, 'print users[i]');
});

/* ---------- sanitizer reports ---------- */
test('every non-blank line of every real report is annotated', () => {
  for (const k of Object.keys(RULES)) {
    const lines = REPORTS[k].text.split('\n');
    for (const seg of reportSegments(k)) {
      assert.notEqual(seg.title, '?', `${k}: unannotated line ${seg.from}: ${lines[seg.from]}`);
    }
    const segs = reportSegments(k);
    assert.equal(segs[0].from, 0); assert.equal(segs[segs.length - 1].to, lines.length - 1);
  }
});

test('ASan shadow model reproduces the real report', () => {
  // malloc(36): granules 0..3 fully addressable, granule 4 has 4 valid bytes, then red zone ("00 00 00 00 [04] fa")
  assert.deepEqual(shadowFor(36, 6).map(shadowText), ['00', '00', '00', '00', '04', 'fa']);
  const a = checkAccess(36, 36, 4);                                  // sq[9] = …: 4-byte write at offset 36
  assert.equal(a.ok, false); assert.equal(a.shadow, '04'); assert.equal(a.bytesPastEnd, 0); assert.equal(a.granule, 4);
  assert.ok(REPORTS.asan.text.includes('[04]'));
  assert.ok(REPORTS.asan.text.includes('0 bytes to the right of 36-byte region'));
  assert.equal(checkAccess(36, 32, 4).ok, true);
  assert.equal(checkAccess(36, 40, 4).bytesPastEnd, 4);
  assert.equal(checkAccess(36, -4, 4).shadow, 'fa');
});

/* ---------- cache model ---------- */
test('row-major misses once per line, column-major misses every time when the cache is small', () => {
  const base = { rows: 8, cols: 8, elem: 4, lineBytes: 16, lines: 4 };
  const row = simulate({ ...base, order: 'row' });
  const col = simulate({ ...base, order: 'col' });
  assert.equal(row.misses, 16); assert.equal(row.hits, 48);
  assert.equal(col.misses, 64); assert.equal(col.hits, 0);
  assert.equal(row.linesTouched, 16); assert.equal(col.linesTouched, 16);
  // with room for all 16 lines, column-major only pays the 16 first-touch misses
  assert.equal(simulate({ ...base, lines: 16, order: 'col' }).misses, 16);
  assert.equal(offsetOf({ cols: 8, elem: 4 }, 2, 3), 76);
  assert.deepEqual(traversal({ rows: 2, cols: 3, order: 'col' }), [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]]);
  assert.ok(col.accesses.every(a => a.cache.length <= 4));
});

/* ---------- flame graph ---------- */
test('flame graph from the real gprof call graph', () => {
  const e = parseCallGraph(GPROF_GRAPH);
  assert.deepEqual(e.map(x => x.name), ['main', 'insertion_sort', 'checksum', 'report', 'load_data', 'next_rand', 'count_distinct']);
  const root = buildFlame(e);
  assert.equal(root.name, 'main'); assert.equal(samples(root.total), 41); assert.equal(root.w, 1);
  const byPath = Object.fromEntries(flatten(root).map(n => [n.path.join('>'), n]));
  assert.equal(samples(byPath['main>insertion_sort'].total), 19);
  assert.equal(samples(byPath['main>report>checksum'].total), 12);
  assert.equal(samples(byPath['main>load_data'].total), 10);
  assert.equal(samples(byPath['main>load_data'].self), 5);
  assert.equal(samples(byPath['main>load_data>next_rand'].total), 5);
  for (const n of flatten(root)) {
    const kids = n.children.reduce((a, c) => a + c.w, 0);
    assert.ok(kids <= n.w + 1e-9, `${n.name} children wider than parent`);
    for (const c of n.children) assert.ok(c.x >= n.x - 1e-9 && c.x + c.w <= n.x + n.w + 1e-9);
  }
  const flat = parseFlat(GPROF_FLAT);
  assert.equal(flat[0].name, 'insertion_sort'); assert.equal(flat.length, 6);
  assert.equal(flat.find(r => r.name === 'next_rand')!.calls, 25600000);
});

test('flame explanations mention self time correctly', async () => {
  const { explainNode } = await import('../lib/viz/m10-flame');
  const root = buildFlame(parseCallGraph(GPROF_GRAPH));
  const byName = Object.fromEntries(flatten(root).map(n => [n.name, n]));
  assert.match(explainNode(byName.report, root), /self time is 0/);
  assert.match(explainNode(byName.insertion_sort, root), /all of its width is self time/);
  assert.match(explainNode(byName.next_rand, root), /25,600,000 calls/);
  assert.match(explainNode(byName.count_distinct, root), /No sample landed/);
});
