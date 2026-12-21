// The shared printf engine (lib/cinterp/format.ts) against real glibc on this machine: every case below is
// printed by one gcc-built program and by the engine, line by line. The cases cover every conversion,
// flag, width/precision form, length modifier, rounding tie, special value and glibc-specific output.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { formatPrintf, parseArgList, parseFormat, xfFromText, xfToDouble, xfFromDouble, xfExact, FArg } from '../lib/cinterp/format';

const hasGcc = spawnSync('gcc', ['--version']).status === 0;

/** [format, C arguments] */
export const CASES: [string, string][] = [
  // integers: every conversion, flag and width/precision form
  ['%d|%i|%u|%o|%x|%X', '42, -42, 42u, 42, 255, 255'],
  ['%5d|%-5d|%05d|%+d|% d|%+ d', '42, 42, -42, 7, 7, 7'],
  ['%.3d|%.0d|%.0d|%8.3d|%-8.3d|%08.3d', '7, 0, 5, -7, 7, -7'],
  ['%#o|%#x|%#X|%#o|%#x|%#.0o|%#08x|%#-8x|', '8, 255, 255, 0, 0, 0, 255, 255'],
  ['%x|%u|%d', '-1, -1, 4294967295u'],
  ['%hhd|%hhu|%hd|%hu|%hhx', '300, -1, 70000, -1, 511'],
  ['%ld|%lu|%lx|%lld|%llu|%llx', '-9000000000L, 18446744073709551615UL, 255L, -1LL, 1ULL, 9007199254740993ULL'],
  ['%zu|%zd|%zx|%jd|%ju|%td', '8UL, -5L, 4096UL, -1L, 7UL, 12L'],
  ['%*d|%-*d|%*d|%.*d|%.*d|%*.*d', '6, 42, 6, 42, -6, 42, 4, 7, -1, 7, 8, 3, 9'],
  // characters and strings
  ['%c|%5c|%-5c|%c', "'A', 'b', 'c', 97"],
  ['%s|%10s|%-10s|%.3s|%10.2s|%.0s|', '"hello", "hi", "hi", "hello", "hello", "x"'],
  ['%s|%.3s|%.6s|%8s', 'NULL, NULL, NULL, NULL'],
  ['%%|%5%|%c%c', "'o', 'k'"],
  // pointers
  ['%p|%p|%20p|%-20p|%020p|%+p|% p', '(void*)0x7ffc1234, NULL, (void*)0x1234, (void*)0x1234, (void*)0x1234, (void*)16, (void*)16'],
  // %f %e %g: rounding of the exact binary value, ties to even
  ['%f|%.2f|%.0f|%.0f|%.0f|%.0f|%#.0f', '3.14159265, 2.675, 0.5, 1.5, 2.5, -0.5, 3.0'],
  ['%.3f|%.1f|%.20f|%.17f', '2.0005, 0.25, 0.1, 0.1'],
  ['%10.3f|%-10.3f|%010.3f|%+.2f|% .2f|%+010.2f', '3.14159, 3.14159, -3.14159, 2.5, 2.5, 2.5'],
  ['%e|%.2e|%E|%.0e|%#.0e|%e|%e', '12345.678, 0.000123456, 1e100, 15.0, 15.0, 0.0, -1e-300'],
  ['%g|%g|%g|%g|%g|%g|%g', '100000.0, 1000000.0, 0.0001, 0.00001, 123.456, 1e-10, 0.0'],
  ['%.3g|%#.3g|%.0g|%.10g|%G|%g|%#g', '3.14159, 1.0, 123.0, 0.1, 1e-5, 1e15, 1.5'],
  ['%f|%.2f|%e|%g', '1e300, 1.7976931348623157e308, 5e-324, 2.2250738585072014e-308'],
  ['%.30f|%.0f|%f', '1e-20, 1e22, 9007199254740993.0'],
  ['%f|%F|%e|%g|%5f|%-6f|%06f', 'INFINITY, -INFINITY, NAN, -NAN, INFINITY, INFINITY, -INFINITY'],
  ['%.2f|%.1f|%f', '1.5f, 0.1f, 16777217.0f'],
  // %a %A: hexadecimal floating output
  ['%a|%A|%a|%a|%a|%a', '1.0, 3.0, 0.1, 0.0, -2.5, 1e100'],
  ['%.0a|%.0a|%.1a|%.1a|%.1a|%.2a|%#a|%.0a', '1.5, 2.5, 0x1.28p+0, 0x1.38p+0, 0x1.2800001p+0, 1.0/3, 1.0, 1.9999999'],
  ['%a|%a|%.3a|%15a|%-15a|%015a|%+a', '5e-324, 1.1125369292536007e-308, 5e-324, 1.0, 1.0, 1.0, 1.0'],
  // long double
  ['%Lf|%.25Lf|%Le|%Lg|%.20Lg', '0.1L, 0.1L, 0.1L, 0.1L, 0.1L'],
  ['%La|%La|%La|%.2La|%.0La|%.1La|%La|%LA', '1.0L, 0.1L, 3.0L, 0.1L, 0x8.8p-3L, 0x8.18p-3L, 0.0L, -1.5L'],
  ['%Lf|%.30Lf|%Le', '1e4000L, 1e-30L, 1.18973149535723176502e+4932L'],
  // positional arguments (POSIX, supported by glibc)
  ['%2$s %1$d|%3$*1$d|%1$d', '5, "world", 42'],
];

function cArgs(a: string) { return a.replace(/\(void\*\)/g, '(void *)'); }

test('printf engine matches glibc for every conversion, flag, width, precision and length modifier', { skip: !hasGcc }, () => {
  const lines = CASES.map(([f, a]) => `    printf("${f}\\n", ${cArgs(a)});`).join('\n');
  const prog = `#include <stdio.h>\n#include <math.h>\n#include <stddef.h>\n#pragma GCC diagnostic ignored "-Wformat"\n#pragma GCC diagnostic ignored "-Wformat-extra-args"\nint main(void) {\n${lines}\n    return 0;\n}\n`;
  const dir = mkdtempSync(join(tmpdir(), 'b2h-fmt-'));
  try {
    writeFileSync(join(dir, 'p.c'), prog);
    const c = spawnSync('gcc', ['-std=c17', '-O0', '-o', join(dir, 'p'), join(dir, 'p.c'), '-lm']);
    assert.equal(c.status, 0, c.stderr.toString());
    const want = spawnSync(join(dir, 'p')).stdout.toString().split('\n');
    CASES.forEach(([f, a], i) => {
      const args = parseArgList(a.replace(/1\.0\/3/, '0.333333333333333314829616256247390992939472198486328125'));
      assert.ok(Array.isArray(args), `${a}: ${args}`);
      const r = formatPrintf(f, args as FArg[]);
      assert.equal(r.out, want[i], `printf("${f}", ${a})`);
    });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('%n stores the count of characters printed so far, with the size its length modifier names', () => {
  const stores: [bigint, number, number][] = [];
  const r = formatPrintf('abc%nde%hhnf%ln|%n', parseArgList('&n1, &hn, &ln, &n2') as FArg[], { store: (a, b, c) => { stores.push([a, b, c]); } });
  assert.equal(r.out, 'abcdef|');
  assert.deepEqual(stores.map(s => [s[1], s[2]]), [[4, 3], [1, 5], [8, 6], [4, 7]]);
});

test('mismatched arguments are reported as undefined behaviour, not printed as if they were right', () => {
  const ub = (f: string, a: string) => formatPrintf(f, parseArgList(a) as FArg[]).issues.join(' ');
  assert.match(ub('%d', '2.5'), /SSE register/);
  assert.match(ub('%f', '3'), /never set/);
  assert.match(ub('%d', '5L'), /sizes differ/);
  assert.match(ub('%s', '42'), /SIGSEGV/);
  assert.match(ub('%Lf', '2.5'), /long double/);
  assert.match(ub('%f', '2.5L'), /%Lf/);
  assert.match(ub('%d %d', '1'), /none is left/);
  assert.match(ub('%d', '1, 2'), /never used/);
  assert.match(ub('%y', ''), /not a conversion specifier/);
  assert.match(ub('%1$d %d', '1, 2'), /mixes numbered/);
});

test('exact decimal → long double / double rounding (ties to even), and back', () => {
  assert.equal(xfToDouble(xfFromText('0.1', 53)!), 0.1);
  assert.equal(xfToDouble(xfFromText('9007199254740993', 53)!), 9007199254740992);
  assert.equal(xfToDouble(xfFromText('5e-324', 53)!), 5e-324);
  assert.equal(xfToDouble(xfFromText('2.4703282292062328e-324', 53)!), 5e-324);   // just above half the smallest subnormal
  assert.equal(xfExact(xfFromDouble(0.1)), '0.1000000000000000055511151231257827021181583404541015625');
  assert.equal(xfFromText('0.1', 64)!.m, 0xcccccccccccccccdn);
});

test('the trace explains what each part of the output came from', () => {
  const r = formatPrintf('[%+08.3f] [%#x] [%-6s]', parseArgList('-3.14159, 255, "ab"') as FArg[]);
  const [f, x, s] = r.pieces.filter(p => p.conv).map(p => p.conv!);
  assert.deepEqual(f.parts, { padL: '', sign: '-', prefix: '', zeros: '00', body: '3.142', padR: '' });
  assert.equal(f.flt!.exact, '-3.14158999999999988261834005243144929409027099609375');
  assert.equal(f.flt!.dropped, 'above');
  assert.deepEqual(x.int!.steps.map(s => s.r), [15, 15]);
  assert.equal(x.parts.prefix, '0x');
  assert.equal(s.parts.padR, '    ');
  assert.equal(parseFormat('%-*.*lld').filter(t => t.kind === 'spec').length, 1);
});

// ---------------- scanf ----------------
type V = 'int' | 'long' | 'uint' | 'schar' | 'short' | 'double' | 'float' | 'ldouble' | 'str' | 'ptr';
/** [format, input, the variables the pointers point to] */
export const SCAN_CASES: [string, string, V[]][] = [
  ['%d %d', '  42 abc', ['int', 'int']],
  ['%d', '', ['int']],
  ['%d', '   ', ['int']],
  ['%3d%d', '12345', ['int', 'int']],
  ['%x %i %i %i %n', '0x1F 0x1F 010 -0x10 ', ['int', 'int', 'int', 'int', 'int']],
  ['%d%n', '77xyz', ['int', 'int']],
  ['%*d %d', '1 2', ['int']],
  ['%d,%d', '1, 2', ['int', 'int']],
  ['%d ,%d', '1 ,2', ['int', 'int']],
  ['%d%%%d', '5% 6', ['int', 'int']],
  ['%d', '+5', ['int']],
  ['%d', '-x', ['int']],
  ['abc%d', 'abd5', ['int']],
  ['%d', '0x10', ['int']],
  ['%o%d', '0789', ['int', 'int']],
  ['%x%s', '0xg', ['int', 'str']],
  ['%d', '99999999999', ['int']],
  ['%ld', '99999999999999999999', ['long']],
  ['%ld', '-99999999999999999999', ['long']],
  ['%hhd %hd', '300 70000', ['schar', 'short']],
  ['%u %u', '-1 4294967296', ['uint', 'uint']],
  ['%lf %lf %lf %lf', '1e5 inf 0x1p3 -nan(123)', ['double', 'double', 'double', 'double']],
  ['%f %f %f', '.5 0.1 16777217', ['float', 'float', 'float']],
  ['%lf%s', '1e+x', ['double', 'str']],
  ['%lf%s', '1ex', ['double', 'str']],
  ['%3lf%d', '1.234', ['double', 'int']],
  ['%Lf %Lf', '0.1 1e-4000', ['ldouble', 'ldouble']],
  ['%lf', '2.4703282292062328e-324', ['double']],
  ['%5s%s', 'abcdefgh', ['str', 'str']],
  ['%s %s', ' one\ttwo\n', ['str', 'str']],
  ['%[a-z]%[^\n]', 'abcXYZ def\nrest', ['str', 'str']],
  ['%[]a]%s', ']a]ab', ['str', 'str']],
  ['%[0-9]', 'abc', ['str']],
  ['%p', '0x7ffc10', ['ptr']],
  ['%d %d %d', '1 2', ['int', 'int', 'int']],
];
const C_DECL: Record<V, [string, string, string]> = {   // declaration, printf format, initial value
  int: ['int', '%d', '-99'], long: ['long', '%ld', '-99'], uint: ['unsigned', '%u', '99'], schar: ['signed char', '%d', '-99'], short: ['short', '%d', '-99'],
  double: ['double', '%a', '-99'], float: ['float', '%a', '-99'], ldouble: ['long double', '%La', '-99'], str: ['char', '%s', ''], ptr: ['void *', '%p', '0'],
};

test('scanf engine matches glibc sscanf: return value, what each conversion stores, where it stops', { skip: !hasGcc }, async () => {
  const { scanInput } = await import('../lib/cinterp/format');
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/\t/g, '\\t').replace(/"/g, '\\"');
  const body = SCAN_CASES.map(([f, inp, vs], k) => {
    const decl = vs.map((v, j) => v === 'str' ? `char v${k}_${j}[32] = "?";` : `${C_DECL[v][0]} v${k}_${j} = ${C_DECL[v][2]};`).join(' ');
    const ptrs = vs.map((v, j) => v === 'str' ? `v${k}_${j}` : `&v${k}_${j}`).join(', ');
    const outs = vs.map((v, j) => `printf(" ${C_DECL[v][1]}", ${v === 'float' ? '(double)' : ''}v${k}_${j});`).join(' ');
    return `    { ${decl} int r = sscanf("${esc(inp)}", "${esc(f)}", ${ptrs}); printf("%d", r); ${outs} printf("\\n"); }`;
  }).join('\n');
  const prog = `#include <stdio.h>\n#pragma GCC diagnostic ignored "-Wformat"\nint main(void) {\n${body}\n    return 0;\n}\n`;
  const dir = mkdtempSync(join(tmpdir(), 'b2h-scan-'));
  try {
    writeFileSync(join(dir, 'p.c'), prog);
    const c = spawnSync('gcc', ['-std=c17', '-O0', '-o', join(dir, 'p'), join(dir, 'p.c')]);
    assert.equal(c.status, 0, c.stderr.toString());
    const want = spawnSync(join(dir, 'p')).stdout.toString().split('\n');
    SCAN_CASES.forEach(([f, inp, vs], k) => {
      const r = scanInput(f, inp);
      // the variables, as the engine leaves them
      const vals: FArg[] = vs.map(v => v === 'str' ? { src: 's', type: 'char *', k: 'ptr' as const, v: 1n, s: '?' }
        : v === 'double' || v === 'float' ? { src: 'd', type: 'double', k: 'dbl' as const, x: xfFromDouble(-99) }
        : v === 'ldouble' ? { src: 'L', type: 'long double', k: 'ldbl' as const, x: xfFromText('-99')! }
        : v === 'ptr' ? { src: 'p', type: 'void *', k: 'ptr' as const, v: 0n }
        : { src: 'i', type: v, k: 'int' as const, v: v === 'uint' ? 99n : -99n, bits: v === 'long' ? 64 : 32, signed: v !== 'uint' });
      for (const st of r.steps) {
        if (st.argIdx === undefined || !st.store) continue;
        const s = st.store, j = st.argIdx, cur = vals[j];
        if (s.k === 'chars') vals[j] = { ...cur, k: 'ptr', v: 1n, s: String.fromCharCode(...s.codes) } as FArg;
        else if (s.k === 'flt') vals[j] = s.bytes === 16 ? { ...cur, k: 'ldbl', x: s.x } as FArg : { ...cur, k: 'dbl', x: s.x } as FArg;
        else if (s.k === 'ptr') vals[j] = { ...cur, k: 'ptr', v: s.v } as FArg;
        else vals[j] = { ...cur, k: 'int', v: vs[j] === 'uint' ? BigInt.asUintN(32, s.v) : s.v, bits: vs[j] === 'long' ? 64 : 32, signed: vs[j] !== 'uint' } as FArg;
      }
      const fmt = '%d' + vs.map(v => ' ' + C_DECL[v][1]).join('');
      const got = formatPrintf(fmt, [{ src: 'r', type: 'int', k: 'int', v: BigInt(r.ret), bits: 32, signed: true }, ...vals]).out;
      assert.equal(got, want[k], `sscanf("${esc(inp)}", "${esc(f)}")`);
    });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
