import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CPP_PRESETS, GUARDED_POINT_H, UNGUARDED_POINT_H, X86_64_PREDEF, evalCondition, preprocess, stripComments } from '../lib/viz/m4cpp';
import { ELF_FILES, loadSteps, offToVaddr, sectionLoad, vaddrToOff } from '../lib/viz/m4elf';
import { REAL_LAYOUT, RELOCS, REAL_PATCHED, applyReloc, MAIN_TEXT_SIZE } from '../lib/viz/m4link';
import { lazySteps, nowSteps, PUTS_LIBC, BASE } from '../lib/viz/m4plt';
import { ABI_PRESETS, OPT_ASM, classify, countInsns, functionLines, runSumTo, spillRegs, stackReads } from '../lib/viz/m4asm';
import * as D from '../lib/viz/m4data';

const hasGcc = spawnSync('gcc', ['--version']).status === 0;
const norm = (s: string) => s.split('\n').map(l => l.replace(/\s+/g, '')).filter(Boolean).join('\n');

function gccE(files: Record<string, string>, defines: string[], extra: string[] = []): { out: string; err: string; status: number | null } {
  const dir = mkdtempSync(join(tmpdir(), 'm4cpp-'));
  try {
    for (const [k, v] of Object.entries(files)) writeFileSync(join(dir, k), v);
    const r = spawnSync('gcc', ['-E', '-P', ...defines.map(d => `-D${d}`), ...extra, 'main.c'], { cwd: dir });
    return { out: r.stdout.toString(), err: r.stderr.toString(), status: r.status };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const presetRun = (id: string, over: { defines?: string[]; files?: Record<string, string> } = {}) => {
  const p = CPP_PRESETS.find(x => x.id === id)!;
  const defines = over.defines ?? [...p.toggles.filter(t => t.on).map(t => t.def), ...(p.value ? [`${p.value.name}=${p.value.def}`] : [])];
  const files = { ...p.files, ...(over.files ?? {}), 'main.c': p.main };
  return { files, defines, res: preprocess(files, 'main.c', { defines, predefined: id === 'target' ? X86_64_PREDEF : undefined }) };
};

/* ---------- m4-cpp ---------- */
test('m4-cpp: every preset (default options) matches real gcc -E -P', { skip: !hasGcc }, () => {
  for (const p of CPP_PRESETS) {
    const { files, defines, res } = presetRun(p.id);
    const g = gccE(files, defines);
    assert.equal(g.status, 0, g.err);
    assert.equal(norm(res.out.join('\n')), norm(g.out), p.id);
    assert.deepEqual(res.errors, [], p.id);
  }
});
test('m4-cpp: option variants match gcc (no DEBUG, LEVEL 1/3, no guard, -D PORTS)', { skip: !hasGcc }, () => {
  const cases: [string, { defines?: string[]; files?: Record<string, string> }][] = [
    ['cond', { defines: [] }], ['cond', { defines: ['LEVEL=3'] }], ['cond', { defines: ['DEBUG', 'LEVEL=1'] }], ['cond', { defines: ['LEVEL=2'] }],
    ['guards', { files: { 'point.h': UNGUARDED_POINT_H } }], ['macros', { defines: ['PORTS=24'] }],
  ];
  for (const [id, over] of cases) {
    const { files, defines, res } = presetRun(id, over);
    const g = gccE(files, defines);
    assert.equal(norm(res.out.join('\n')), norm(g.out), `${id} ${JSON.stringify(over)}`);
  }
});
test('m4-cpp: SQUARE pitfall, stringize and paste', () => {
  const out = presetRun('macros').res.out.join('\n');
  assert.match(out, /int bad = 1 \+ 2 \* 1 \+ 2;/);
  assert.match(out, /int good = \(\(1 \+ 2\) \* \(1 \+ 2\)\);/);
  assert.match(out, /const char \*label = "PORTS";/);
  assert.match(out, /int port_speed;/);
});
test('m4-cpp: include guard keeps one struct point; without it there are two', () => {
  const g = presetRun('guards').res.out.filter(l => l.includes('struct point {'));
  const ng = presetRun('guards', { files: { 'point.h': UNGUARDED_POINT_H } }).res.out.filter(l => l.includes('struct point {'));
  assert.equal(g.length, 1); assert.equal(ng.length, 2);
  assert.ok(GUARDED_POINT_H.startsWith('#ifndef POINT_H'));
});
test('m4-cpp: #if expressions', () => {
  const M = new Map([['A', { name: 'A', body: '2', origin: 't' }], ['B', { name: 'B', body: 'A * 3', origin: 't' }]]);
  assert.equal(evalCondition('defined(A) && B == 6', M), 1);
  assert.equal(evalCondition('defined C || UNKNOWN', M), 0);
  assert.equal(evalCondition('(1 + 2) * 3 >= 9 && !0', M), 1);
  assert.equal(evalCondition('0x10 > 15 ? 4 : 5', M), 4);
  assert.equal(evalCondition('201710L >= 201112L', M), 1);
});
test('m4-cpp: comments are removed but line numbers kept; steps are consistent', () => {
  assert.equal(stripComments('a /* x\ny */ b // c\nd').split('\n').length, 3);
  const { res } = presetRun('cond');
  assert.equal(res.steps.at(-1)!.kind, 'end');
  for (const s of res.steps) if (s.kind !== 'end') assert.ok(s.line >= 1);
  assert.deepEqual(res.steps.at(-1)!.out, res.out);
});
test('m4-cpp: model target values for x86-64 equal gcc -dM -E', { skip: !hasGcc }, () => {
  const r = spawnSync('sh', ['-c', 'gcc -dM -E - </dev/null']);
  const txt = r.stdout.toString();
  for (const [k, v] of Object.entries(X86_64_PREDEF)) if (k !== '__STDC_VERSION__') assert.ok(txt.includes(`#define ${k} ${v}\n`), k);
});

/* ---------- m4-elf ---------- */
test('m4-elf: parsed headers are consistent with the real file size', () => {
  const e = ELF_FILES.exe, o = ELF_FILES.obj;
  assert.equal(e.fileSize, 15960); assert.equal(o.fileSize, 1520);
  assert.equal(e.sections.length, 30); assert.equal(o.sections.length, 13);
  assert.equal(e.segments.length, 13); assert.equal(e.segments.filter(s => s.type === 'LOAD').length, 4);
  assert.equal(e.entry, 0x1060);
});
test('m4-elf: section-to-segment mapping computed from addresses equals readelf\'s mapping', () => {
  const e = ELF_FILES.exe;
  for (const s of e.sections) {
    const seg = sectionLoad(e, s);
    const real = e.segments.find(g => g.type === 'LOAD' && g.sections.includes(s.name));
    assert.equal(seg?.idx, real?.idx, s.name);
  }
});
test('m4-elf: offset <-> vaddr conversion', () => {
  const e = ELF_FILES.exe;
  assert.equal(offToVaddr(e, 0x1149)!.vaddr, 0x1149);       // main: offset == vaddr in this segment
  assert.equal(offToVaddr(e, 0x2fb8)!.vaddr, 0x3fb8);       // .got: vaddr - offset = 0x1000
  assert.equal(vaddrToOff(e, 0x4000)!.off, 0x3000);         // .data
  assert.equal(vaddrToOff(e, 0x4010)!.off, null);           // .bss: no file bytes
  assert.equal(offToVaddr(e, 0x3040), null);                // .symtab is not loaded
  assert.equal(vaddrToOff(e, 0x9000), null);
  assert.ok(loadSteps(e).length >= 6);
});

/* ---------- m4-link ---------- */
test('m4-link: S + A - P with the real layout reproduces the real patched bytes', () => {
  RELOCS.forEach((r, k) => assert.deepEqual(applyReloc(r, REAL_LAYOUT).bytes, REAL_PATCHED[k], `${r.obj}+${r.off.toString(16)}`));
  assert.equal(REAL_LAYOUT.mainText + MAIN_TEXT_SIZE, REAL_LAYOUT.utilText);
});
test('m4-link: real patched bytes appear in objdump -d prog', () => {
  for (const b of REAL_PATCHED) assert.ok(D.OBJDUMP_PROG.includes(b.map(x => x.toString(16).padStart(2, '0')).join(' ')));
  assert.equal(D.PROG_OUT, 'r=5 counter=1\n');
});
test('m4-link: patched value lands on the target; moving a section changes the value', () => {
  for (const r of RELOCS) { const p = applyReloc(r, REAL_LAYOUT); assert.equal(p.target, p.S + p.A + 4); assert.ok(p.fits); }
  const moved = applyReloc(RELOCS[1], { ...REAL_LAYOUT, counter: 0x5014 });
  assert.equal(moved.value, 0x2ea7 + 0x1000);
  assert.equal(applyReloc(RELOCS[1], { ...REAL_LAYOUT, counter: 0x2_0000_0000 }).fits, false);
});

/* ---------- m4-plt ---------- */
test('m4-plt: lazy slot starts at base+0x1030 and is patched once; now is filled before main', () => {
  const l = lazySteps();
  assert.equal(l[0].got[3].value, BASE + 0x1030);
  const k = l.findIndex(s => s.changed === 3);
  assert.ok(k > 0);
  assert.ok(l.slice(0, k).every(s => s.got[3].value === BASE + 0x1030));
  assert.ok(l.slice(k).every(s => s.got[3].value === PUTS_LIBC));
  assert.ok(D.GDB_LAZY.includes('0x0000555555555030') && D.GDB_LAZY.includes('0x00007ffff7c879d0'));
  assert.ok(D.PLT_GOTPLT.includes('30100000'));
  const n = nowSteps();
  assert.ok(n.slice(2).every(s => s.got[0].value === PUTS_LIBC));
  assert.ok(D.GDB_NOW.includes('0x00007ffff7c879d0'));
  assert.match(D.PLT_FLAGS_NOW, /BIND_NOW/); assert.doesNotMatch(D.PLT_FLAGS_LAZY, /BIND_NOW/);
});

/* ---------- m4-asm ---------- */
test('m4-asm: classification matches the registers in the real gcc -O0 listings', () => {
  const sum8 = classify(ABI_PRESETS[0].types, 'long');
  assert.deepEqual(sum8.args.slice(0, 6).map(a => a.regView), spillRegs(D.ABI_ASM, 'sum8'));
  assert.deepEqual(sum8.args.slice(6).map(a => a.calleeAt), stackReads(D.ABI_ASM, 'sum8'));
  assert.equal(sum8.padding, 0);
  const mix = classify(ABI_PRESETS[1].types, 'double');
  assert.deepEqual(mix.args.map(a => a.regView), spillRegs(D.ABI_ASM, 'mix'));
  assert.equal(mix.ret, 'xmm0');
  // caller pushes 8 then 7 (right to left) for sum8
  assert.match(D.ABI_ASM, /push\t8\n\tpush\t7\n\tmov\tr9d, 6/);
});
test('m4-asm: odd number of stack slots needs 8 bytes of padding; doubles beyond xmm7 go to the stack', () => {
  assert.equal(classify(Array(7).fill('int')).padding, 8);
  const p = classify(Array(10).fill('double'));
  assert.equal(p.args[7].reg, 'xmm7'); assert.equal(p.args[8].calleeAt, '16[rbp]'); assert.equal(p.args[9].calleeAt, '24[rbp]');
});
test('m4-asm: the interpreter returns n(n+1)/2 at every modelled level', () => {
  for (const lvl of ['O0', 'O1', 'O2', 'Os'] as const)
    for (const n of [0, 1, 2, 3, 7, 10, 99, 1000, -5]) assert.equal(runSumTo(lvl, n).result, n > 0 ? (n * (n + 1)) / 2 : 0, `${lvl} n=${n}`);
});
test('m4-asm: -O0 executes more instructions and touches memory far more than -O1/-O2', () => {
  for (const n of [5, 100, 1000]) {
    const o0 = runSumTo('O0', n), o1 = runSumTo('O1', n), o2 = runSumTo('O2', n);
    assert.ok(o0.insns > o1.insns && o0.insns > o2.insns, `n=${n}`);
    assert.ok(o0.memReads + o0.memWrites > 3 * n);
    assert.equal(o1.memReads + o1.memWrites, 1);   // only ret reads memory
  }
  assert.ok(countInsns(functionLines(OPT_ASM.O3, 'sum_to')) > countInsns(functionLines(OPT_ASM.O2, 'sum_to')));
});
