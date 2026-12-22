'use client';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Card, Cells, Cheat, Code, Controls, Ctrl, Grid2, Guide, Note, Out, Panel } from './kit';
import type { CellKind } from './kit';

/* scanf and sscanf, as stacked live cards. The scanner below follows glibc's rules
   (checked against real glibc sscanf on random formats and inputs). */
export default function ScanfGuide() {
  return (
    <Guide nav={['Anatomy', 'Integers', 'Floats', 'Chars & Strings', 'Scansets', '& and Return', 'Whitespace & Literals', 'Leftover Newline', 'fgets + sscanf', 'Cheat Sheet']}>
      <Anatomy /><Integers /><Floats /><Strings /><Scansets /><Returns /><Literals /><Leftover /><FgetsPattern /><CheatSheet />
    </Guide>
  );
}

// SIM-BEGIN
const isWs = (c?: string | null) => c === ' ' || c === '\t' || c === '\n' || c === '\v' || c === '\f' || c === '\r';
const isDig = (c?: string | null) => !!c && c >= '0' && c <= '9';
const isHex = (c?: string | null) => !!c && /^[0-9a-fA-F]$/.test(c);
const low = (c?: string | null) => (c ?? '').toLowerCase();

type Conv = { t: 'conv'; text: string; sup: boolean; width: number; len: string; conv: string; set?: boolean[] };
type Dir = { t: 'ws'; text: string } | { t: 'lit'; text: string } | Conv;
type Kind = 'int' | 'short' | 'long' | 'llong' | 'float' | 'double' | 'char' | 'chars' | 'str' | 'count';
type Got = { d: Conv; kind: Kind; v: bigint | number | string; neg?: boolean; ub?: string };
type Step = { d: Dir; from: number; to: number; at?: number; res: string; bad?: boolean };
type ScanRes = { ret: number; pos: number; steps: Step[]; got: Got[] };

function parseFmt(f: string): Dir[] {
  const out: Dir[] = [];
  let i = 0;
  while (i < f.length) {
    if (isWs(f[i])) { const j = i; while (i < f.length && isWs(f[i])) i++; out.push({ t: 'ws', text: f.slice(j, i) }); continue; }
    if (f[i] !== '%') { out.push({ t: 'lit', text: f[i++] }); continue; }
    const s = i++;
    let sup = false; if (f[i] === '*') { sup = true; i++; }
    let width = 0; while (isDig(f[i])) width = width * 10 + Number(f[i++]);
    let len = '';
    if (f.startsWith('hh', i) || f.startsWith('ll', i)) { len = f.slice(i, i + 2); i += 2; } else if (f[i] === 'h' || f[i] === 'l' || f[i] === 'L') len = f[i++];
    const conv = f[i++] ?? '';
    let set: boolean[] | undefined;
    if (conv === '[') {
      set = Array(256).fill(false); let neg = false;
      if (f[i] === '^') { neg = true; i++; }
      if (f[i] === ']' || f[i] === '-') set[f.charCodeAt(i++)] = true;
      while (i < f.length && f[i] !== ']') {
        const fc = f[i++];
        if (fc === '-' && i < f.length && f[i] !== ']' && f.charCodeAt(i - 2) <= f.charCodeAt(i)) { for (let k = f.charCodeAt(i - 2); k <= f.charCodeAt(i); k++) set[k] = true; }
        else set[fc.charCodeAt(0)] = true;
      }
      i++;
      if (neg) set = set.map(b => !b);
    }
    out.push({ t: 'conv', text: f.slice(s, i), sup, width, len, conv, set });
  }
  return out;
}

/** glibc's float scanner: which characters a %f/%lf field takes (and whether it fails before strtod). */
function floatField(inp: string, p: number, width: number): { q: number; buf: string; err: boolean } {
  const n = inp.length; let q = p, w = width > 0 ? width : -1, buf = '';
  const inchar = (): string | null => (q < n ? inp[q++] : null);
  const fail = () => ({ q, buf, err: true });
  const need = (word: string) => {
    for (const ch of word) { if (w === 0) return false; const c = inchar(); if (c === null || low(c) !== ch) return false; if (w > 0) w--; buf += c; }
    return true;
  };
  let c = inchar(); if (w > 0) w--;
  let gotSign = false;
  if (c === '-' || c === '+') { gotSign = true; buf += c; if (w === 0) return fail(); c = inchar(); if (c === null) return fail(); if (w > 0) w--; }
  if (low(c) === 'n') { buf += c; return need('an') ? { q, buf, err: false } : fail(); }
  if (low(c) === 'i') {
    buf += c; if (!need('nf')) return fail();
    if (w !== 0) { const c2 = inchar(); if (c2 !== null) { if (low(c2) === 'i') { if (w > 0) w--; buf += c2; if (!need('nity')) return fail(); } else q--; } }
    return { q, buf, err: false };
  }
  let gotDigit = false, gotDot = false, gotE = false, hexa = false, exp = 'e';
  if (w !== 0 && c === '0') {
    buf += c; c = inchar(); if (w > 0) w--;
    if (w !== 0 && low(c) === 'x') { buf += c; hexa = true; exp = 'p'; c = inchar(); if (w > 0) w--; }
    else gotDigit = true;
  }
  for (;;) {
    if (isDig(c)) { buf += c; gotDigit = true; }
    else if (!gotE && hexa && isHex(c)) { buf += c; gotDigit = true; }
    else if (gotE && buf[buf.length - 1] === exp && (c === '-' || c === '+')) buf += c;
    else if (gotDigit && !gotE && low(c) === exp) { buf += exp; gotE = gotDot = true; }
    else if (!gotDot && c === '.') { buf += c; gotDot = true; }
    else { if (c !== null) q--; break; }
    if (w === 0) break;
    c = inchar(); if (c === null) break; if (w > 0) w--;
  }
  if (buf.length === 0 || (gotSign && buf.length === 1) || (hexa && buf.length === (gotSign ? 3 : 2))) return fail();
  return { q, buf, err: false };
}

/** strtod on a collected field: the value and how many characters it used (0 = no number). */
function strtodPrefix(b: string): { v: number; len: number; neg: boolean } {
  let m = /^([+-]?)(infinity|inf|nan)/i.exec(b);
  if (m) { const neg = m[1] === '-'; return { v: m[2].toLowerCase() === 'nan' ? NaN : neg ? -Infinity : Infinity, len: m[0].length, neg }; }
  m = /^([+-]?)0x([0-9a-f]+\.?[0-9a-f]*|\.[0-9a-f]+)(p[+-]?\d+)?/i.exec(b);
  if (m) {
    const [ip, fp = ''] = m[2].split('.');
    const big = BigInt('0x' + ((ip + fp).replace(/^0+/, '') || '0'));
    const sh = -4 * fp.length + (m[3] ? parseInt(m[3].slice(1), 10) : 0);
    let v = Number(big); v = sh >= 0 ? v * 2 ** sh : v / 2 ** -sh;
    const neg = m[1] === '-';
    return { v: neg ? -v : v, len: m[0].length, neg };
  }
  m = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(b);
  if (m) return { v: parseFloat(m[0]), len: m[0].length, neg: m[0][0] === '-' };
  return { v: 0, len: 0, neg: false };
}


/** printf("%.Pg") as glibc does it: rounds the exact binary value, ties to even. */
function cg(x: number, P = 6, negNaN = false): string {
  if (Number.isNaN(x)) return negNaN ? '-nan' : 'nan';
  const sign = x < 0 || Object.is(x, -0) ? '-' : '';
  if (!Number.isFinite(x)) return sign + 'inf';
  if (x === 0) return sign + '0';
  const dv = new DataView(new ArrayBuffer(8)); dv.setFloat64(0, Math.abs(x));
  const bits = dv.getBigUint64(0), be = Number((bits >> 52n) & 0x7ffn), fr = bits & ((1n << 52n) - 1n);
  const m = be === 0 ? fr : fr | (1n << 52n), e2 = be === 0 ? -1074 : be - 1075;
  let digs: string, pt: number;
  if (e2 >= 0) { digs = (m << BigInt(e2)).toString(); pt = digs.length; }
  else { digs = (m * 5n ** BigInt(-e2)).toString(); pt = digs.length + e2; }
  if (P === 0) P = 1;
  let keep = digs.slice(0, P).padEnd(P, '0');
  const rest = digs.slice(P);
  const up = rest.length > 0 && (rest[0] > '5' || (rest[0] === '5' && (/[1-9]/.test(rest.slice(1)) || Number(keep[P - 1]) % 2 === 1)));
  if (up) { const k = (BigInt(keep) + 1n).toString(); if (k.length > P) { keep = k.slice(0, P); pt++; } else keep = k; }
  const X = pt - 1;
  const trim = (t: string) => t.includes('.') ? t.replace(/0+$/, '').replace(/\.$/, '') : t;
  if (X < -4 || X >= P) return sign + trim(keep[0] + '.' + keep.slice(1)) + 'e' + (X < 0 ? '-' : '+') + String(Math.abs(X)).padStart(2, '0');
  if (X >= 0) return sign + trim(keep.slice(0, X + 1) + '.' + keep.slice(X + 1));
  return sign + trim('0.' + '0'.repeat(-X - 1) + keep);
}
const show = (g: Got): string => g.kind === 'float' || g.kind === 'double' ? cg(g.v as number, 6, g.neg) : g.kind === 'char' || g.kind === 'chars' ? `'${[...(g.v as string)].map(vis).join('')}'` : g.kind === 'str' ? `"${[...(g.v as string)].map(vis).join('')}"` : String(g.v);

const kindOf = (d: Conv): Kind => d.conv === 'd' ? ({ h: 'short', l: 'long', ll: 'llong' } as Record<string, Kind>)[d.len] ?? 'int'
  : d.conv === 'f' ? (d.len === 'l' ? 'double' : 'float') : d.conv === 'c' ? (d.width > 1 ? 'chars' : 'char') : d.conv === 'n' ? 'count' : 'str';
const RANGE: Partial<Record<Kind, [bigint, bigint]>> = { short: [-32768n, 32767n], int: [-2147483648n, 2147483647n], long: [-(2n ** 63n), 2n ** 63n - 1n], llong: [-(2n ** 63n), 2n ** 63n - 1n] };
const vis = (c: string) => c === '\n' ? '\\n' : c === '\t' ? '\\t' : c;

/** Runs sscanf/scanf's directive loop over inp from start, as glibc does. strCap = size of each char array. */
function scan(inp: string, fmt: string, start = 0, strCap = 16): ScanRes {
  const n = inp.length; let p = start, done = 0;
  const steps: Step[] = [], got: Got[] = [];
  const fin = (ret: number): ScanRes => ({ ret, pos: p, steps, got });
  for (const d of parseFmt(fmt)) {
    const from = p;
    const stop = (res: string, input: boolean) => { steps.push({ d, from, to: p, res, bad: true }); return fin(input && done === 0 ? -1 : done); };
    if (d.t === 'ws') { while (p < n && isWs(inp[p])) p++; steps.push({ d, from, to: p, res: p > from ? `skipped ${p - from} whitespace` : 'nothing to skip' }); continue; }
    if (d.t === 'lit') {
      if (p >= n) return stop('input ended (input failure)', true);
      if (inp[p] !== d.text) return stop(`'${vis(inp[p])}' is not '${d.text}' (matching failure)`, false);
      p++; steps.push({ d, from, to: p, res: 'matched' }); continue;
    }
    if (!'dfcs[n%'.includes(d.conv) || !d.conv) return stop('unknown conversion: scanning stops', false);
    if (d.conv === 'n') { if (!d.sup) got.push({ d, kind: 'count', v: BigInt(p - start) }); steps.push({ d, from, to: p, res: `stores ${p - start}, not counted` }); continue; }
    if (d.conv !== 'c' && d.conv !== '[') while (p < n && isWs(inp[p])) p++;
    if (p >= n) return stop('input ended (input failure)', true);
    const W = d.width > 0 ? d.width : Infinity;
    const s0 = p;
    let g: Got | null = null;
    const kind = kindOf(d);
    if (d.conv === '%') {
      if (inp[p] !== '%') return stop(`'${vis(inp[p])}' is not '%' (matching failure)`, false);
      p++; steps.push({ d, from, to: p, res: 'matched' }); continue;
    } else if (d.conv === 'd') {
      let w = W, q = p;
      if (inp[q] === '+' || inp[q] === '-') { q++; w--; }
      while (w > 0 && q < n && isDig(inp[q])) { q++; w--; }
      const field = inp.slice(p, q); p = q;
      if (!/\d/.test(field)) return stop(`no digits${q < n ? ` at '${vis(inp[q])}'` : ''} (matching failure)`, false);
      const v = BigInt(field); const [lo, hi] = RANGE[kind]!;
      g = { d, kind, v, ub: v < lo || v > hi ? `${field} does not fit in ${kind === 'llong' ? 'long long' : kind}` : undefined };
    } else if (d.conv === 'f') {
      const r = floatField(inp, p, d.width); p = r.q;
      const t = r.err ? { v: 0, len: 0, neg: false } : strtodPrefix(r.buf);
      if (t.len === 0) return stop('not a number (matching failure)', false);
      g = { d, kind, v: kind === 'float' ? Math.fround(t.v) : t.v, neg: t.neg };
    } else if (d.conv === 'c') {
      const k = Math.min(d.width > 0 ? d.width : 1, n - p); p += k;
      g = { d, kind, v: inp.slice(s0, p) };
    } else {
      const ok = d.conv === 's' ? (c: string) => !isWs(c) : (c: string) => !!d.set![c.charCodeAt(0)];
      while (p < n && p - s0 < W && ok(inp[p])) p++;
      if (p === s0) return stop(`'${vis(inp[p])}' is not in the set (matching failure)`, false);
      const v = inp.slice(s0, p);
      g = { d, kind, v, ub: v.length + 1 > strCap ? `${v.length} chars + '\\0' overflow char[${strCap}]` : undefined };
    }
    if (!d.sup) { got.push(g); done++; }
    steps.push({ d, from, to: p, at: s0, res: d.sup ? 'read and discarded' : `stored ${show(g)}` });
  }
  return fin(done);
}
// SIM-END

/* ---------- turning a scan into C source and its exact output ---------- */
/** Text typed in a box: the two characters \n and \t stand for a newline and a tab. Non-ASCII is dropped. */
const decode = (s: string) => s.replace(/[^\x20-\x7e]/g, '').replace(/\\n/g, '\n').replace(/\\t/g, '\t');
/** A C string literal body for s. */
const lit = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\t/g, '\\t');
const SUPPORTED = 'this guide runs %d %hd %ld %lld %f %lf %c %s %[...] %n and %% (with * and a width)';
/** null when the scanner here can run fmt, else why not. */
function unsupported(fmt: string): string | null {
  let convs = 0;
  for (let i = 0; i < fmt.length; i++) {
    if (fmt[i] !== '%') continue;
    const m = /^%(\*?)(\d*)(hh|h|ll|l|L)?(\[\^?\]?[^\]]*\]|.?)/.exec(fmt.slice(i));
    const [, , , len = '', conv = ''] = m ?? [];
    const ok = conv === 'd' ? ['', 'h', 'l', 'll'].includes(len) : conv === 'f' ? ['', 'l'].includes(len) : (['c', 's', 'n', '%'].includes(conv) || (conv[0] === '[' && conv.endsWith(']') && conv.length > 2)) && len === '';
    if (!m || !ok) return `${fmt.slice(i, i + 4)}... is not supported: ${SUPPORTED}.`;
    if (conv !== '%') convs++;
    i += m[0].length - 1;
  }
  return convs > 6 ? 'Use at most 6 conversions here.' : null;
}

const NAMES: Record<Kind, string[]> = { int: ['a', 'b', 'k', 'm', 'v', 'z'], short: ['h', 'h2', 'h3'], long: ['l', 'l2', 'l3'], llong: ['q', 'q2', 'q3'], float: ['f', 'g', 'f3'], double: ['x', 'y', 'x3'], char: ['c', 'c2', 'c3'], chars: ['w', 'w2', 'w3'], str: ['s', 't', 'u'], count: ['n', 'n2', 'n3'] };
const CTYPE: Record<Kind, string> = { int: 'int', short: 'short', long: 'long', llong: 'long long', float: 'float', double: 'double', char: 'char', chars: 'char', str: 'char', count: 'int' };
type Var = { d: Conv; k: Kind; name: string };
function varsOf(fmt: string): Var[] {
  const used: Partial<Record<Kind, number>> = {};
  return parseFmt(fmt).filter((d): d is Conv => d.t === 'conv' && !d.sup && d.conv !== '%').map(d => {
    const k = kindOf(d); const i = used[k] = (used[k] ?? -1) + 1;
    return { d, k, name: NAMES[k][i] ?? k + i };
  });
}
const declOf = (v: Var) => v.k === 'str' ? `char ${v.name}[16] = "";` : v.k === 'chars' ? `char ${v.name}[${v.d.width}] = "";` : v.k === 'char' ? `char ${v.name} = '?';` : `${CTYPE[v.k]} ${v.name} = 0;`;
const PF: Record<Kind, string> = { int: '%d', short: '%hd', long: '%ld', llong: '%lld', float: '%g', double: '%g', char: '', chars: '', str: '', count: '%d' };
const printOf = (v: Var) => v.k === 'char' ? `printf("${v.name}='%c' (%d)\\n", ${v.name}, ${v.name});` : v.k === 'str' ? `printf("${v.name}=\\"%s\\"\\n", ${v.name});`
  : v.k === 'chars' ? `printf("${v.name}=\\"%.${v.d.width}s\\"\\n", ${v.name});` : `printf("${v.name}=${PF[v.k]}\\n", ${v.name});`;
/** The text one printOf line prints for the value g (or the initial value when nothing was stored). */
function printed(v: Var, g?: Got): string {
  if (v.k === 'char') { const ch = g ? (g.v as string) : '?'; return `${v.name}='${ch}' (${ch.charCodeAt(0)})\n`; }
  if (v.k === 'str' || v.k === 'chars') return `${v.name}="${g ? (g.v as string) : ''}"\n`;
  if (v.k === 'float' || v.k === 'double') return `${v.name}=${g ? cg(g.v as number, 6, g.neg) : '0'}\n`;
  return `${v.name}=${g ? String(g.v) : '0'}\n`;
}
type Prog = { code: string; out: string; r: ScanRes; ub: string[] };
/** A whole sscanf program for one line and one format, and exactly what it prints. */
function sscanfProg(line: string, fmt: string, noAmp = -1): Prog {
  const vars = varsOf(fmt), r = scan(line, fmt);
  const args = vars.map((v, i) => (v.k === 'str' || v.k === 'chars' || i === noAmp ? '' : '&') + v.name);
  const code = [`char line[] = "${lit(line)}";`, ...vars.map(declOf), `int r = sscanf(line, "${lit(fmt)}"${args.map(a => ', ' + a).join('')});`, 'printf("r=%d\\n", r);', ...vars.map(printOf)].join('\n');
  const out = `r=${r.ret}\n` + vars.map((v, i) => printed(v, r.got[i])).join('');
  return { code, out, r, ub: r.got.map(g => g.ub).filter((u): u is string => !!u) };
}

function floatsProg(line: string) {
  const r1 = scan(line, '%f'), r2 = scan(line, '%lf');
  const f = r1.got[0], x = r2.got[0];
  const fv = f ? (f.v as number) : 0, xv = x ? (x.v as number) : 0;
  const code = `char line[] = "${lit(line)}";\nfloat f = 0;\ndouble x = 0;\nint r1 = sscanf(line, "%f", &f);   // float *\nint r2 = sscanf(line, "%lf", &x);  // double *\nprintf("r1=%d f=%.9g\\n", r1, f);\nprintf("r2=%d x=%.17g\\n", r2, x);`;
  const out = `r1=${r1.ret} f=${cg(fv, 9, f?.neg)}\nr2=${r2.ret} x=${cg(xv, 17, x?.neg)}\n`;
  return { r1, r2, fv, xv, code, out };
}
function leftoverProg(inp: string, sp: boolean) {
  const f2 = sp ? ' %c' : '%c';
  const a = scan(inp, '%d'), b = scan(inp, f2, a.pos);
  const n = a.got[0], c = b.got[0];
  const ch = c ? (c.v as string) : '?';
  const code = `int n = 0;\nchar c = '?';\nint r1 = scanf("%d", &n);\nint r2 = scanf("${f2}", &c);\nprintf("r1=%d n=%d\\n", r1, n);\nprintf("r2=%d c='%c' (%d)\\n", r2, c, c);`;
  const out = `r1=${a.ret} n=${n ? String(n.v) : '0'}\nr2=${b.ret} c='${ch}' (${ch.charCodeAt(0)})\n`;
  return { a, b, ub: n?.ub, code, out };
}
function fgetsProg(inp: string, size: number) {
  const rows: { chunk: string; r: ScanRes; msg: string }[] = [];
  let out = '', pos = 0, lineno = 0, ub = '';
  while (pos < inp.length) {
    let end = pos;
    while (end < inp.length && end - pos < size - 1) { end++; if (inp[end - 1] === '\n') break; }
    const chunk = inp.slice(pos, end); pos = end; lineno++;
    const r = scan(chunk, '%d %d');
    let msg = `${lineno}: bad input`;
    if (r.ret === 2) {
      const x = r.got[0].v as bigint, y = r.got[1].v as bigint, sum = x + y;
      if (!ub && (sum > 2147483647n || sum < -2147483648n)) ub = `${x} + ${y} overflows int`;
      msg = `${lineno}: sum=${sum}`;
    }
    if (!ub) ub = r.got.find(g => g.ub)?.ub ?? '';
    out += msg + '\n'; rows.push({ chunk, r, msg });
  }
  const code = `char line[${size}];\nint a, b, lineno = 0;\nwhile (fgets(line, sizeof line, stdin) != NULL) {\n    lineno++;\n    if (sscanf(line, "%d %d", &a, &b) == 2)\n        printf("%d: sum=%d\\n", lineno, a + b);\n    else\n        printf("%d: bad input\\n", lineno);\n}`;
  return { rows, out, ub, code };
}

/* ---------- visuals ---------- */
const glyph = (c: string) => c === '\n' ? '↵' : c === '\t' ? '⇥' : c;
/** The input as character cells, coloured by what the scan did with each one. */
function Trace({ inp, r }: { inp: string; r: ScanRes }) {
  const kinds: CellKind[] = [...inp].map(() => 'plain');
  for (const s of r.steps) {
    for (let i = s.from; i < s.to; i++) {
      kinds[i] = s.d.t === 'ws' || i < (s.at ?? s.from) ? 'space' : s.d.t === 'lit' || (s.d.t === 'conv' && s.d.conv === '%') ? 'zero' : 'data';
    }
  }
  const failed = r.steps.length > 0 && r.steps[r.steps.length - 1].bad;
  if (failed && r.pos < inp.length) kinds[r.pos] = 'null';
  return (
    <>
      {inp.length ? <Cells text={[...inp].map(glyph).join('')} kind={(_, i) => kinds[i]} /> : <div className="ig-g5-legend">(empty input)</div>}
      <div className="ig-g5-legend"><span className="data">read by a conversion</span><span className="space">whitespace skipped</span><span className="zero">literal matched</span><span className="null">stopped here</span><span className="plain">never read</span></div>
    </>
  );
}
function Steps({ inp, r }: { inp: string; r: ScanRes }) {
  return <Cheat head={['Directive', 'Input used', 'What happened']} rows={r.steps.map(s => [
    <code key="d">{s.d.t === 'ws' ? `"${lit(s.d.text)}" (whitespace)` : s.d.t === 'lit' ? `'${s.d.text}' (literal)` : s.d.text.replace(/\n/g, '\\n')}</code>,
    <code key="u">&quot;{[...inp.slice(s.from, s.to)].map(vis).join('')}&quot;</code>,
    s.bad ? <b key="r" style={{ color: 'var(--pink)' }}>{s.res}</b> : s.res,
  ])} />;
}
function ProgOut({ p, ret }: { p: Prog; ret?: ReactNode }) {
  return p.ub.length ? <Out head="stdout" ret="undefined behaviour">{`No reliable output: ${p.ub.join('; ')}.`}</Out>
    : <Out ret={ret ?? `sscanf returned ${p.r.ret}`}>{p.out}</Out>;
}
const UbNote = ({ p }: { p: Prog }) => p.ub.length ? <Note warn><b>Undefined behaviour:</b> {p.ub.join('; ')}. The C standard does not say what happens, so no output is shown. Add a width or use a value that fits.</Note> : null;

/* ---------- cards ---------- */
function Anatomy() {
  const [sup, setSup] = useState(false), [width, setWidth] = useState(0), [conv, setConv] = useState('d'), [len, setLen] = useState(''), [raw, setRaw] = useState('  42abc');
  const lens = conv === 'd' ? ['', 'h', 'l', 'll'] : conv === 'f' ? ['', 'l'] : [''];
  const L = lens.includes(len) ? len : '';
  const fmt = `%${sup ? '*' : ''}${width || ''}${L}${conv}`;
  const line = decode(raw), p = sscanfProg(line, fmt);
  return (
    <Card n={1} title={<>The Anatomy of <code>scanf</code></>} badge="%[*][width][length]conversion" tone="green">
      <Controls>
        <Ctrl><input type="checkbox" checked={sup} onChange={e => setSup(e.target.checked)} /><b>* (discard)</b></Ctrl>
        <Ctrl label="width:"><input type="range" min={0} max={12} value={width} onChange={e => setWidth(+e.target.value)} /><span className="mono">{width || 'none'}</span></Ctrl>
        <Ctrl label="length:"><select value={L} onChange={e => setLen(e.target.value)}>{lens.map(l => <option key={l} value={l}>{l || '(none)'}</option>)}</select></Ctrl>
        <Ctrl label="conversion:"><select value={conv} onChange={e => setConv(e.target.value)}>
          <option value="d">d (integer)</option><option value="f">f (floating)</option><option value="c">c (characters)</option><option value="s">s (word)</option><option value="[a-z]">[a-z] (scanset)</option></select></Ctrl>
        <Ctrl label="input line:"><input type="text" maxLength={24} value={raw} onChange={e => setRaw(e.target.value)} /></Ctrl>
      </Controls>
      <div className="ig-strip">
        {[['%', 'Start', ''], [sup ? '*' : '∅', 'Discard', 'pink'], [width ? String(width) : '∅', 'Max Width', 'amber'], [L || '∅', 'Length', 'blue'], [conv, 'Conversion', '']].map(([t, l, c]) =>
          <div key={l} className={`ig-part ${c}`}><div className="tok">{t}</div><div className="lbl">{l}</div></div>)}
      </div>
      <Grid2>
        <Panel title="C Code" aside="arguments are addresses"><Code src={p.code} /></Panel>
        <Panel title="Input Line & stdout" aside="· = space"><Trace inp={line} r={p.r} /><div style={{ marginTop: 10 }}><ProgOut p={p} /></div></Panel>
      </Grid2>
      <UbNote p={p} />
      <Note>A <code>scanf</code> conversion reads text and <b>stores</b> it through a pointer, so every argument is an address. The width is a <b>maximum</b> number of characters to read (in <code>printf</code> it is a minimum). <code>*</code> reads a field and throws it away. Type <code>\n</code> in the box for a newline.</Note>
    </Card>
  );
}

function Integers() {
  const [raw, setRaw] = useState('123abc'), [len, setLen] = useState('');
  const fmt = `%${len}d%n`, line = decode(raw), p = sscanfProg(line, fmt);
  return (
    <Card n={2} title={<>Integer Conversions (<code>%d</code>, <code>%hd</code>, <code>%ld</code>, <code>%lld</code>)</>} badge="digits until the first non-digit">
      <Controls>
        <Ctrl label="input line:"><input type="text" maxLength={24} value={raw} onChange={e => setRaw(e.target.value)} /></Ctrl>
        <Ctrl label="type:"><select value={len} onChange={e => setLen(e.target.value)}>
          <option value="h">%hd (short)</option><option value="">%d (int)</option><option value="l">%ld (long)</option><option value="ll">%lld (long long)</option></select></Ctrl>
        {['42', '  -17', '+8 apples', '0x1F', '3.99', 'abc', '99999999999'].map(s => <button key={s} type="button" className="ig-g5-chip" onClick={() => setRaw(s)}>{s}</button>)}
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="%n = characters used so far"><Code src={p.code} /></Panel>
        <Panel title="Input Line & stdout" aside="where %d stopped"><Trace inp={line} r={p.r} /><div style={{ marginTop: 10 }}><ProgOut p={p} /></div></Panel>
      </Grid2>
      <UbNote p={p} />
      <Note><code>%d</code> skips leading whitespace, takes an optional sign, then digits, and stops at the first character that cannot continue the number. That character stays unread. <code>0x1F</code> reads only <code>0</code>, and <code>3.99</code> reads <code>3</code>. If no digit is found, nothing is stored and <code>%n</code> never runs.</Note>
    </Card>
  );
}

/** The raw bytes of a float or double, high byte first. */
function bitsHex(x: number, size: 4 | 8) {
  const dv = new DataView(new ArrayBuffer(8));
  if (size === 4) dv.setFloat32(0, x); else dv.setFloat64(0, x);
  return Array.from({ length: size }, (_, i) => dv.getUint8(i).toString(16).padStart(2, '0')).join(' ');
}
function Floats() {
  const [raw, setRaw] = useState('0.1');
  const line = decode(raw);
  const { r1, r2, fv, xv, code, out } = floatsProg(line);
  return (
    <Card n={3} title={<>Floating Conversions (<code>%f</code> vs <code>%lf</code>)</>} badge="float * vs double *" tone="pink">
      <Controls>
        <Ctrl label="input line:"><input type="text" maxLength={24} value={raw} onChange={e => setRaw(e.target.value)} /></Ctrl>
        {['0.1', '3.14159265358979', '-2.5e3', '1e40', '.5x', 'inf', 'abc'].map(s => <button key={s} type="button" className="ig-g5-chip" onClick={() => setRaw(s)}>{s}</button>)}
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="two sizes, two specifiers"><Code src={code} />
          <div className="ig-mem"><div className="ig-mem-meta"><span style={{ color: 'var(--blue)' }}>float f (4 bytes)</span><span>{bitsHex(fv, 4)}</span></div>
            <div className="ig-mem-meta"><span style={{ color: 'var(--pink)' }}>double x (8 bytes)</span><span>{bitsHex(xv, 8)}</span></div></div>
        </Panel>
        <Panel title="Input Line & stdout" aside="%.9g / %.17g show the stored value"><Trace inp={line} r={r2} /><div style={{ marginTop: 10 }}><Out ret={`returned ${r1.ret} and ${r2.ret}`}>{out}</Out></div></Panel>
      </Grid2>
      <Note warn>In <code>printf</code>, <code>%f</code> prints a <code>double</code>. In <code>scanf</code>, <code>%f</code> stores a 4-byte <code>float</code> and <code>%lf</code> stores an 8-byte <code>double</code>. Passing <code>&amp;x</code> (a <code>double *</code>) to <code>%f</code> is undefined behaviour: only 4 of its 8 bytes get written. A float keeps about 7 significant digits, a double about 16.</Note>
    </Card>
  );
}

function Strings() {
  const [raw, setRaw] = useState('hello world'), [w, setW] = useState(15), [sp, setSp] = useState(false);
  const fmt = `%${w || ''}s${sp ? ' ' : ''}%c`, line = decode(raw), p = sscanfProg(line, fmt);
  const s = (p.r.got[0]?.v as string | undefined) ?? '';
  return (
    <Card n={4} title={<>Characters &amp; Strings (<code>%c</code>, <code>&quot; %c&quot;</code>, <code>%s</code>, <code>%15s</code>)</>} badge="char s[16]: 15 chars + \0">
      <Controls>
        <Ctrl label="input line:"><input type="text" maxLength={30} value={raw} onChange={e => setRaw(e.target.value)} /></Ctrl>
        <Ctrl label="%s width:"><input type="range" min={0} max={15} value={w} onChange={e => setW(+e.target.value)} /><span className="mono">{w || 'none'}</span></Ctrl>
        <Ctrl><input type="checkbox" checked={sp} onChange={e => setSp(e.target.checked)} /><b>space before %c</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code & the array s" aside="%s adds the \0">
          <Code src={p.code} />
          {!p.ub.length && <div className="ig-bytes" style={{ marginTop: 10 }}>
            {Array.from({ length: 16 }, (_, i) => i < s.length ? <div key={i} className="ig-byte hot"><div className="ch">{s[i]}</div><div className="hx">[{i}]</div></div>
              : <div key={i} className={`ig-byte ${i === s.length ? 'null' : ''}`}><div className="ch">\0</div><div className="hx">[{i}]</div></div>)}
          </div>}
        </Panel>
        <Panel title="Input Line & stdout" aside="· = space"><Trace inp={line} r={p.r} /><div style={{ marginTop: 10 }}><ProgOut p={p} /></div></Panel>
      </Grid2>
      <UbNote p={p} />
      <Note><code>%s</code> skips whitespace, then reads one word: it stops at the next space, tab or newline. Without a width it can write past the end of the array, so give <code>%15s</code> for <code>char s[16]</code>. <code>%c</code> does <b>not</b> skip whitespace and happily stores a space; a space before it in the format (<code>&quot; %c&quot;</code>) skips the blanks first. Arrays need no <code>&amp;</code>: <code>s</code> is already an address.</Note>
    </Card>
  );
}

function Scansets() {
  const [raw, setRaw] = useState('red,green;blue'), [set, setSet] = useState('^,'), [w, setW] = useState(15);
  const body = decode(set).replace(/]/g, '') || 'a-z';
  const fmt = `%${w || ''}[${body}]`, line = decode(raw), p = sscanfProg(line, fmt);
  return (
    <Card n={5} title={<>Scansets (<code>%[a-z]</code>, <code>%[^,]</code>, <code>%[^\n]</code>)</>} badge="read while in the set" tone="green">
      <Controls>
        <Ctrl label="input line:"><input type="text" maxLength={30} value={raw} onChange={e => setRaw(e.target.value)} /></Ctrl>
        <Ctrl label="set:"><input type="text" maxLength={12} value={set} onChange={e => setSet(e.target.value)} style={{ width: 90 }} /></Ctrl>
        {['a-z', '^,', '^\\n', '0-9', 'a-zA-Z', '^;,'].map(s => <button key={s} type="button" className="ig-g5-chip" onClick={() => setSet(s)}>[{s}]</button>)}
        <Ctrl label="width:"><input type="range" min={0} max={15} value={w} onChange={e => setW(+e.target.value)} /><span className="mono">{w || 'none'}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="^ = every char NOT listed"><Code src={p.code} /></Panel>
        <Panel title="Input Line & stdout" aside="· = space"><Trace inp={line} r={p.r} /><div style={{ marginTop: 10 }}><ProgOut p={p} /></div></Panel>
      </Grid2>
      <UbNote p={p} />
      <Note>A scanset reads the longest run of characters that are in the set; <code>a-z</code> is a range and a leading <code>^</code> inverts the set. It does <b>not</b> skip leading whitespace, and it fails if the very first character is outside the set. <code>%[^\n]</code> reads the rest of a line, spaces included, but leaves the <code>\n</code> unread.</Note>
    </Card>
  );
}

function Returns() {
  const [raw, setRaw] = useState('10 20 x'), [noAmp, setNoAmp] = useState(false);
  const line = decode(raw), p = sscanfProg(line, '%d %d %d', noAmp ? 1 : -1);
  const meaning: [string, string][] = [['3', 'all three assigned'], ['2', 'a and b assigned; the third did not match'], ['1', 'only a assigned'], ['0', 'the first conversion did not match'], ['-1 (EOF)', 'input ended before any conversion']];
  const cur = p.r.ret === -1 ? '-1 (EOF)' : String(p.r.ret);
  return (
    <Card n={6} title={<>The <code>&amp;</code> Rule &amp; the Return Value (<code>r = sscanf(...)</code>, <code>EOF</code>)</>} badge="items assigned, or EOF" tone="pink">
      <Controls>
        <Ctrl label="input line:"><input type="text" maxLength={24} value={raw} onChange={e => setRaw(e.target.value)} /></Ctrl>
        {['10 20 30', '10 20 x', '10', 'x', '', '   '].map(s => <button key={s || 'empty'} type="button" className="ig-g5-chip" onClick={() => setRaw(s)}>{s ? `"${s}"` : '""'}</button>)}
        <Ctrl><input type="checkbox" checked={noAmp} onChange={e => setNoAmp(e.target.checked)} /><b>forget the &amp; on b</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="check r before using a, b, k"><Code src={p.code} /></Panel>
        <Panel title={noAmp ? 'gcc -Wall' : 'Input Line & stdout'} aside={noAmp ? 'compiler warning' : '· = space'}>
          {noAmp ? <Out head="stderr (compile time)" ret="warning">{`warning: format '%d' expects argument of type 'int *', but argument 4 has type 'int' [-Wformat=]`}</Out>
            : <><Trace inp={line} r={p.r} /><div style={{ marginTop: 10 }}><ProgOut p={p} /></div></>}
        </Panel>
      </Grid2>
      <div style={{ marginTop: 12 }}><Cheat head={['r', 'Meaning']} rows={meaning.map(([r, m]) => [r === cur && !noAmp ? <b key="r" style={{ color: 'var(--green-ink)' }}>{r} ← now</b> : r, m])} /></div>
      {noAmp ? <Note warn><b>Undefined behaviour:</b> without <code>&amp;</code>, <code>sscanf</code> receives the <b>value</b> of <code>b</code> (0) and uses it as an address. It writes to a random place or crashes. Always compile with <code>-Wall</code>: gcc catches this.</Note>
        : <Note>The return value counts the items actually <b>assigned</b> (<code>%n</code> and <code>%*d</code> do not count). Variables after a failure are left untouched, so test <code>if (r == 3)</code> before you use them. <code>EOF</code> (-1) means the input ran out before the first conversion.</Note>}
    </Card>
  );
}

const PRESETS: [string, string][] = [['%d,%d', '3,4'], ['%d ,%d', '3   ,4'], ['%d-%d-%d', '2024-12-25'], ['%2d%2d%2d', '231225'], ['%*s %d', 'temp 42'], ['%d%%', '75%'], ['%15s%n', 'abc def'], ['(%d, %d)', '( 1, 2)']];
function Literals() {
  const [fmtRaw, setFmt] = useState('%d,%d'), [raw, setRaw] = useState('3 ,4');
  const fmt = decode(fmtRaw), line = decode(raw), bad = unsupported(fmt);
  const p = bad ? null : sscanfProg(line, fmt);
  return (
    <Card n={7} title={<>Whitespace, Literals &amp; Skips (<code>&quot; &quot;</code>, <code>&quot;,&quot;</code>, <code>%*d</code>, <code>%n</code>, <code>%%</code>)</>} badge="format directives, one by one">
      <Controls>
        <Ctrl label="format:"><input type="text" maxLength={24} value={fmtRaw} onChange={e => setFmt(e.target.value)} /></Ctrl>
        <Ctrl label="input line:"><input type="text" maxLength={24} value={raw} onChange={e => setRaw(e.target.value)} /></Ctrl>
        {PRESETS.map(([f, i]) => <button key={f} type="button" className="ig-g5-chip" onClick={() => { setFmt(f); setRaw(i); }}>{f}</button>)}
      </Controls>
      {p ? <>
        <Grid2>
          <Panel title="C Code" aside="the format is a small program"><Code src={p.code} /></Panel>
          <Panel title="Input Line & stdout" aside="· = space"><Trace inp={line} r={p.r} /><div style={{ marginTop: 10 }}><ProgOut p={p} /></div></Panel>
        </Grid2>
        <div style={{ marginTop: 12 }}><Steps inp={line} r={p.r} /></div>
        <UbNote p={p} />
      </> : <Note warn>{bad}</Note>}
      <Note>Each piece of the format is a directive. A space (or any whitespace) skips <b>any amount</b> of whitespace in the input, including none. Any other character must match exactly, and is <b>not</b> preceded by a skip: <code>&quot;%d,%d&quot;</code> fails on <code>3 ,4</code>, while <code>&quot;%d ,%d&quot;</code> accepts it. Numeric conversions and <code>%s</code> skip whitespace on their own.</Note>
    </Card>
  );
}

function Leftover() {
  const [raw, setRaw] = useState('42\\nx\\n'), [sp, setSp] = useState(false);
  const inp = decode(raw);
  const { a, b, ub, code, out } = leftoverProg(inp, sp);
  return (
    <Card n={8} title={<>The Leftover Newline (<code>scanf(&quot;%d&quot;)</code> then <code>scanf(&quot;%c&quot;)</code>)</>} badge="stdin keeps what scanf did not read" tone="pink">
      <Controls>
        <Ctrl label="typed on stdin:"><input type="text" maxLength={24} value={raw} onChange={e => setRaw(e.target.value)} /></Ctrl>
        <Ctrl><input type="checkbox" checked={sp} onChange={e => setSp(e.target.checked)} /><b>use &quot; %c&quot; (space first)</b></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="two scanf calls, one stream"><Code src={code} />
          <div className="ig-bytes" style={{ marginTop: 10 }}>
            {[...inp].map((x, i) => <div key={i} className={`ig-byte ${i < a.pos ? 'hot' : i < b.pos ? 'null' : ''}`}><div className="ch">{x === '\n' ? '\\n' : x === ' ' ? '·' : x === '\t' ? '\\t' : x}</div><div className="hx">{i < a.pos ? 'scanf 1' : i < b.pos ? 'scanf 2' : 'unread'}</div></div>)}
          </div>
        </Panel>
        <Panel title="stdout" aside="./a.out, input typed as shown">
          {ub ? <Out ret="undefined behaviour">{`No reliable output: ${ub}.`}</Out> : <Out ret={`scanf returned ${a.ret}, then ${b.ret}`}>{out}</Out>}
        </Panel>
      </Grid2>
      <Note warn>When you type <code>42</code> and press Enter, stdin holds <code>4</code>, <code>2</code>, <code>\n</code>. <code>%d</code> stops before the <code>\n</code> and leaves it in the stream, so the next <code>scanf(&quot;%c&quot;)</code> gets the newline (code 10) at once, without waiting for you. A space before <code>%c</code> skips it. The same leftover trips up <code>fgets</code> after <code>scanf</code>.</Note>
    </Card>
  );
}

function FgetsPattern() {
  const [raw, setRaw] = useState('3 4\\nseven 8\\n10 20 30\\n'), [size, setSize] = useState(32);
  const inp = decode(raw);
  const { rows, out, ub, code } = fgetsProg(inp, size);
  return (
    <Card n={9} title={<>The Safe Pattern: <code>fgets</code> + <code>sscanf</code></>} badge="read a line, then parse it" tone="green">
      <Controls>
        <Ctrl label="stdin:"><input type="text" maxLength={48} value={raw} onChange={e => setRaw(e.target.value)} style={{ width: 230 }} /></Ctrl>
        <Ctrl label="char line[N]:"><input type="range" min={4} max={32} value={size} onChange={e => setSize(+e.target.value)} /><span className="mono">{size}</span></Ctrl>
      </Controls>
      <Grid2>
        <Panel title="C Code" aside="a bad line cannot jam the loop"><Code src={code} /></Panel>
        <Panel title="stdout" aside="./a.out < input.txt">
          {ub ? <Out ret="undefined behaviour">{`No reliable output: ${ub}.`}</Out> : <Out ret={`${rows.length} fgets call${rows.length === 1 ? '' : 's'} read a line`}>{out}</Out>}
        </Panel>
      </Grid2>
      <div style={{ marginTop: 12 }}><Cheat head={['fgets got', 'sscanf returned', 'Printed']} rows={rows.map(x => [<code key="c">&quot;{[...x.chunk].map(vis).join('')}&quot;</code>, String(x.r.ret), <code key="m">{ub ? '?' : x.msg}</code>])} /></div>
      {ub ? <Note warn><b>Undefined behaviour:</b> {ub}. Keep the numbers inside the range of <code>int</code>.</Note>
        : <Note><code>fgets</code> reads at most <code>N - 1</code> characters and stops after a newline, so it can never overflow <code>line</code>. A bad line is simply skipped. With a bare <code>while (scanf(&quot;%d %d&quot;, &amp;a, &amp;b) == 2)</code> the loop would stop at <code>seven</code> and leave it unread forever. If a line is longer than <code>N - 1</code>, the next <code>fgets</code> gets the rest of it.</Note>}
    </Card>
  );
}

function CheatSheet() {
  const c = (s: string) => <code>{s}</code>;
  const rows: ReactNode[][] = [
    [c('%d'), c('int *'), 'yes', <>Stops at the first non-digit; {c('%hd')} {c('short *')}, {c('%ld')} {c('long *')}.</>],
    [c('%f'), c('float *'), 'yes', <>Not for {c('double')}: that needs {c('%lf')}.</>],
    [c('%lf'), c('double *'), 'yes', <>Accepts {c('1.5')}, {c('-2e3')}, {c('inf')}, {c('0x1p4')}.</>],
    [c('%c'), c('char *'), 'no', <>Reads the newline left by an earlier call; use {c('" %c"')}.</>],
    [c('%s'), c('char *'), 'yes', <>One word. Always give a width: {c('%15s')} for {c('char s[16]')}.</>],
    [c('%[a-z]'), c('char *'), 'no', <>{c('%[^\\n]')} reads to the end of the line, spaces included.</>],
    [c('%*d'), '(none)', 'yes', 'Reads and discards; not counted in the return value.'],
    [c('%n'), c('int *'), 'no', 'Stores how many characters were read so far; not counted.'],
    [c('%%'), '(none)', 'yes', <>Matches a literal {c('%')}.</>],
    [c('" "'), '(none)', '-', 'Skips any amount of whitespace, including none.'],
    [c('return'), c('int'), '-', <>Items assigned; {c('EOF')} if input ended before the first conversion.</>],
  ];
  return (
    <Card n={10} title="Quick Reference Cheat-Sheet" badge="scanf / sscanf / fscanf" tone="green">
      <Cheat head={['Directive', 'Argument', 'Skips leading space?', 'Common Gotcha']} rows={rows} />
    </Card>
  );
}
