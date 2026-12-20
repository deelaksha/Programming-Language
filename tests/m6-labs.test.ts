import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  traceStr, traceCopy, copyError, overlaps, parseFormat, parseArgs, tracePrintf, traceStdio, traceSort, traceBsearch, compare, Arg, IoOp,
} from '../lib/viz/m6';

/* ---------- string functions ---------- */
test('strlen counts bytes before the terminator', () => {
  const s = traceStr('strlen', 'hello', '', 0, 0);
  assert.equal(s.length, 6);
  assert.equal(s.at(-1)!.result, '5');
  assert.equal(traceStr('strlen', '', '', 0, 0).at(-1)!.result, '0');
  assert.equal(traceStr('strlen', 'é', '', 0, 0).at(-1)!.result, '2', 'UTF-8: é is two bytes');
});
test('strcmp: sign of the first differing unsigned bytes', () => {
  assert.match(traceStr('strcmp', 'abc', 'abd', 0, 0).at(-1)!.result!, /^negative \(-1/);
  assert.match(traceStr('strcmp', 'ab', 'a', 0, 0).at(-1)!.result!, /^positive \(98/);
  assert.equal(traceStr('strcmp', 'same', 'same', 0, 0).at(-1)!.result, '0');
  // 'é' starts with byte 0xc3 = 195: as unsigned char it is greater than 'z'
  assert.match(traceStr('strcmp', 'é', 'z', 0, 0).at(-1)!.result!, /^positive/);
});
test('strcpy writes the terminator and flags overflow', () => {
  const ok = traceStr('strcpy', '', 'hi', 8, 0).at(-1)!;
  assert.deepEqual(ok.a.slice(0, 3), [104, 105, 0]);
  assert.equal(ok.oob.length, 0);
  assert.equal(ok.tone, 'ok');
  const bad = traceStr('strcpy', '', 'overflow', 4, 0).at(-1)!;
  assert.deepEqual(bad.oob, [4, 5, 6, 7, 8]);
  assert.equal(bad.tone, 'err');
});
test('strncpy pads short sources and leaves long ones unterminated', () => {
  const pad = traceStr('strncpy', '', 'ab', 8, 6).at(-1)!;
  assert.deepEqual(pad.a.slice(0, 6), [97, 98, 0, 0, 0, 0]);
  assert.equal(pad.a[6], null, 'bytes after n are untouched');
  const unterm = traceStr('strncpy', '', 'hello', 5, 5).at(-1)!;
  assert.deepEqual(unterm.a, [104, 101, 108, 108, 111]);
  assert.equal(unterm.tone, 'warn');
});

/* ---------- memcpy / memmove ---------- */
const BUF = Array.from('ABCDEFGHIJKL', c => c.charCodeAt(0));
const str = (b: number[]) => String.fromCharCode(...b);
test('copy parameters are validated and overlap is detected', () => {
  assert.equal(copyError(12, 0, 2, 10), null);
  assert.ok(copyError(12, 0, 3, 10));
  assert.ok(overlaps(0, 2, 4));
  assert.ok(!overlaps(0, 4, 4));
});
test('forward copy into an overlapping later region repeats bytes', () => {
  const s = traceCopy(BUF, 0, 2, 6, 'forward');
  assert.equal(str(s.at(-1)!.buf), 'ABABABABIJKL');
  assert.ok(s.some(x => x.stale));
  assert.ok(s.at(-1)!.wrong!.length > 0);
});
test('memmove picks the safe direction both ways', () => {
  assert.equal(str(traceCopy(BUF, 0, 2, 6, 'memmove').at(-1)!.buf), 'ABABCDEFIJKL');
  assert.equal(str(traceCopy(BUF, 2, 0, 6, 'memmove').at(-1)!.buf), 'CDEFGHGHIJKL');
  assert.deepEqual(traceCopy(BUF, 0, 2, 6, 'memmove').at(-1)!.wrong, []);
  // backward copy is wrong when dst < src
  assert.ok(traceCopy(BUF, 2, 0, 6, 'backward').at(-1)!.wrong!.length > 0);
});

/* ---------- printf: expected strings are real output of glibc 2.39 (gcc 13.3) ---------- */
function run(fmt: string, args: string): string {
  const a = parseArgs(args) as Arg[];
  assert.ok(Array.isArray(a), String(a));
  const st = tracePrintf(fmt, a);
  assert.notEqual(st.at(-1)!.tone, 'err', st.at(-1)!.note);
  return st.at(-1)!.out;
}
const CASES: [string, string, string][] = [
  ['%d|%5d|%-5d|%05d|%+d|% d', '42, 42, 42, 42, 42, 42', '42|   42|42   |00042|+42| 42'],
  ['%.3d|%8.3d|%-08d|%.0d|%+.0d', '7, -7, -42, 0, 0', '007|    -007|-42     ||+'],
  ['%x|%#x|%X|%#o|%o|%u', '255, 255, 255, 8, 0, 3000000000u', 'ff|0xff|FF|010|0|3000000000'],
  ['%x|%u', '-1, -1', 'ffffffff|4294967295'],
  ['%hhd|%hhu|%hd|%hx', '300, 300, 70000, -1', '44|44|4464|ffff'],
  ['%ld|%lx|%llu', '-5L, 255L, 18446744073709551615ull', '-5|ff|18446744073709551615'],
  ['%c%c|%5c|%-3c|', "'h', 'i', 'x', 'y'", 'hi|    x|y  |'],
  ['%s|%10s|%-10s|%.2s|%*d|%-*d|%.*s', '"hey", "hey", "hey", "hey", 6, 9, 4, 9, 1, "abc"', 'hey|       hey|hey       |he|     9|9   |a'],
  ['%f|%.2f|%10.3f|%-10.1f|%+f|%.0f|%.0f|%.0f|%#.0f', '3.14159, 2.675, -1.5, 2.25, 1.0, 0.5, 1.5, 2.5, 3.0', '3.141590|2.67|    -1.500|2.2       |+1.000000|0|2|2|3.'],
  ['%e|%.2e|%E|%.0e|%e|%e', '12345.678, 0.000123456, 1e100, 5e-324, 0.0, 9.9999999', '1.234568e+04|1.23e-04|1.000000E+100|5e-324|0.000000e+00|1.000000e+01'],
  ['%g|%g|%g|%g|%.3g|%#g|%g|%G', '100000.0, 1000000.0, 0.0001, 0.00001, 3.14159, 1.0, 123456789.0, 1e-10', '100000|1e+06|0.0001|1e-05|3.14|1.00000|1.23457e+08|1E-10'],
  ['%08.2f|%-+8.2f|%010.3e|%%|%.1f|%.1f', '-3.14159, 3.14159, 1234.5, 0.05, 0.25', '-0003.14|+3.14   |01.234e+03|%|0.1|0.2'],
  ['%.20f|%.3f', '0.1, 1e21', '0.10000000000000000555|1000000000000000000000.000'],
  ['%5.1f|%g|%g', '99.95, 0.0, 1e21', '100.0|0|1e+21'],
];
for (const [fmt, args, want] of CASES) test(`printf ${JSON.stringify(fmt)} matches glibc`, () => assert.equal(run(fmt, args), want));

test('printf parser splits flags, width, precision, length and conversion', () => {
  const t = parseFormat('x=%-08.3lx%%');
  assert.deepEqual(t[0], { kind: 'lit', text: 'x=' });
  assert.deepEqual(t[1], { kind: 'spec', raw: '%-08.3lx', flags: '-0', width: 8, prec: 3, len: 'l', conv: 'x' });
  assert.equal((t[2] as { conv: string }).conv, '%');
  assert.equal(parseFormat('%y')[0].kind, 'bad');
});
test('argument literals get their C types', () => {
  const t = (x: string) => (parseArgs(x) as Arg[])[0].type;
  assert.equal(t('42'), 'int');
  assert.equal(t('-9000000000'), 'long');
  assert.equal(t('4294967040'), 'long');
  assert.equal(t('0xffffff00'), 'uint');
  assert.equal(t('4294967040u'), 'uint');
  assert.equal(t('5L'), 'long');
  assert.equal(tracePrintf('%ld|%08x', parseArgs('-9000000000, 4294967040u') as Arg[]).at(-1)!.out, '-9000000000|ffffff00');
});
test('printf flags type mismatches and missing arguments as undefined behaviour', () => {
  const ub = (fmt: string, args: string) => tracePrintf(fmt, parseArgs(args) as Arg[]).at(-1)!.tone;
  assert.equal(ub('%d', '2.5'), 'err');
  assert.equal(ub('%f', '2'), 'err');
  assert.equal(ub('%s', '42'), 'err');
  assert.equal(ub('%ld', '42'), 'err');
  assert.equal(ub('%d %d', '1'), 'err');
  assert.equal(ub('%d', '1, 2'), 'ok');
  assert.equal(tracePrintf('héllo\n', []).at(-1)!.note.includes('returns 7'), true, 'return value counts bytes');
});

/* ---------- stdio buffering ---------- */
const OPS: IoOp[] = [{ op: 'printf', text: 'hello ' }, { op: 'printf', text: 'world\n' }, { op: 'printf', text: 'bye\n' }, { op: 'stderr', text: 'err\n' }];
const fdText = (s: { writes: { fd: number; text: string }[] }) => s.writes.map(w => `${w.fd}:${w.text}`);
test('line buffered: one write per newline', () => {
  const s = traceStdio(OPS, 'line', 1024);
  assert.deepEqual(fdText(s.at(-1)!), ['1:hello world\n', '1:bye\n', '2:err\n']);
  assert.equal(s[0].newWrites, 0);
});
test('fully buffered: everything in one write at exit, after stderr', () => {
  assert.deepEqual(fdText(traceStdio(OPS, 'full', 4096).at(-1)!), ['2:err\n', '1:hello world\nbye\n']);
});
test('unbuffered: printf("x\\n") became puts, so text and newline are separate writes (as strace showed)', () => {
  assert.deepEqual(fdText(traceStdio(OPS, 'none', 4096).at(-1)!), ['1:hello ', '1:world', '1:\n', '1:bye', '1:\n', '2:err\n']);
});
test('fflush, _exit and a full buffer', () => {
  assert.deepEqual(fdText(traceStdio([{ op: 'printf', text: 'a' }, { op: 'fflush' }, { op: 'printf', text: 'b' }, { op: '_exit' }], 'full', 4096).at(-1)!), ['1:a']);
  // glibc: fill the buffer, write it, then (buffer < 128 bytes) write the rest directly
  const s = traceStdio([{ op: 'printf', text: '0123456789' }, { op: 'printf', text: 'abcdefghij' }], 'full', 16);
  assert.deepEqual(fdText(s[1]), ['1:0123456789abcdef', '1:ghij']);
  // with a 128-byte buffer: fill, write, then whole blocks directly, and the tail waits in the buffer
  const big = traceStdio([{ op: 'printf', text: 'x'.repeat(100) }, { op: 'printf', text: 'y'.repeat(300) }], 'full', 128);
  assert.deepEqual(big[1].writes.map(w => w.text.length), [128, 256]);
  assert.equal(big[1].buf.length, 16);
});

/* ---------- qsort / bsearch ---------- */
test('comparators', () => {
  assert.equal(compare('asc', 1, 2).r, -1);
  assert.equal(compare('desc', 1, 2).r, 1);
  const o = compare('sub', -2147483648, 1);
  assert.ok(o.overflow);
  assert.equal(o.r, 2147483647, 'INT_MIN - 1 wraps to INT_MAX on x86-64');
});
test('insertion-sort model sorts with good comparators and fails with a - b overflow', () => {
  const data = [42, -7, 2147483647, 0, -2147483648, 13];
  assert.deepEqual(traceSort(data, 'asc').at(-1)!.a, [-2147483648, -7, 0, 13, 42, 2147483647]);
  assert.deepEqual(traceSort(data, 'desc').at(-1)!.a, [2147483647, 42, 13, 0, -7, -2147483648]);
  const bad = traceSort(data, 'sub');
  assert.equal(bad.at(-1)!.tone, 'err');
  assert.ok(bad.some(s => s.bad));
  assert.equal(traceSort([3, 1, 2], 'sub').at(-1)!.tone, 'ok');
});
test('bsearch halves [l, u) like glibc', () => {
  const a = [2, 5, 8, 12, 16, 23, 38, 56];
  const s = traceBsearch(a, 56);
  assert.equal(s.at(-1)!.found, 7);
  assert.deepEqual(s.slice(1).map(x => x.mid), [4, 6, 7]);
  assert.equal(traceBsearch(a, 3).at(-1)!.found, null);
  assert.equal(traceBsearch([], 3).at(-1)!.found, null);
});

/* the stdio model must reproduce the real strace captures (lib/viz/m6-captures.ts) */
import { STDIO_CAPTURES } from '../lib/viz/m6-captures';
const straceWrites = (text: string) => [...text.matchAll(/^write\((\d), "((?:[^"\\]|\\.)*)", \d+\)/gm)].map(m => `${m[1]}:${m[2].replace(/\\n/g, '\n')}`);
for (const [mode, cap, size] of [['line', 'line', 1024], ['full', 'full', 4096], ['full', 'pipe', 4096], ['none', 'none', 4096]] as const) {
  test(`stdio model matches the real strace capture: ${cap}`, () => {
    assert.deepEqual(fdText(traceStdio(OPS, mode, size).at(-1)!), straceWrites(STDIO_CAPTURES[cap].text));
  });
}
