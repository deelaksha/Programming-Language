// printf's format processing (C17 7.21.6.1) with glibc's choices on x86-64, in one place: the simulator,
// the format-specifier lab and the playground's printf diagram all call this, and the tests compare it
// with real glibc output. Every conversion records how its text was made (the value fetched, the
// conversion by the length modifier, digit generation, rounding, prefix, padding), so the diagrams show
// the computation that produced the output rather than a separate explanation of it.

import type { FmtView, FmtPieceView, FmtArgView } from './types';

/* ------------------------------------------------------------------ */
/* exact binary floating values                                        */
/* ------------------------------------------------------------------ */

/** (-1)^neg × m × 2^e exactly, or a special value. A double has a 53-bit m, an x87 long double a 64-bit m. */
export interface XF { neg: boolean; m: bigint; e: number; sp?: 'inf' | 'nan' }

export function xfFromDouble(x: number): XF {
  const dv = new DataView(new ArrayBuffer(8)); dv.setFloat64(0, x);
  const bits = dv.getBigUint64(0);
  const neg = (bits >> 63n) === 1n;
  const exp = Number((bits >> 52n) & 0x7ffn), frac = bits & ((1n << 52n) - 1n);
  if (exp === 0x7ff) return { neg, m: 0n, e: 0, sp: frac ? 'nan' : 'inf' };
  return exp === 0 ? { neg, m: frac, e: -1074 } : { neg, m: frac | (1n << 52n), e: exp - 1075 };
}

const LOG10_2 = Math.log10(2);
const bitLen = (n: bigint) => n === 0n ? 0 : n.toString(2).length;

/** round(|x| × 10^p) to an integer, ties to even, computed exactly; how the dropped part compared with one half */
function scaled(x: XF, p: number): { q: bigint; tie: 'exact' | 'below' | 'half' | 'above'; up: boolean } {
  let num = x.m, den = 1n;
  if (x.e >= 0) num <<= BigInt(x.e); else den <<= BigInt(-x.e);
  if (p >= 0) num *= 10n ** BigInt(p); else den *= 10n ** BigInt(-p);
  const q = num / den, r2 = 2n * (num % den);
  const tie = r2 === 0n ? 'exact' : r2 < den ? 'below' : r2 === den ? 'half' : 'above';
  const up = tie === 'above' || (tie === 'half' && (q & 1n) === 1n);
  return { q: up ? q + 1n : q, tie, up };
}

/** every decimal digit of the stored value (finite): a binary fraction always has a finite decimal expansion */
export function xfExact(x: XF): string {
  if (x.sp) return x.sp;
  const p = Math.max(0, -x.e);
  const d = scaled(x, p).q.toString().padStart(p + 1, '0');
  let s = p ? `${d.slice(0, -p)}.${d.slice(-p)}` : d;
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return (x.neg ? '-' : '') + s;
}

/** what %f %e %g %a computed, for the diagrams */
export interface FloatTrace {
  exact: string;                       // the stored value, every digit
  digits: string;                      // the digits kept (after rounding)
  dropped: 'exact' | 'below' | 'half' | 'above';
  roundedUp: boolean;
  exp10?: number;                      // %e / %g: the decimal exponent
  gStyle?: 'f' | 'e'; gP?: number;     // %g: the precision P and the style chosen
  hex?: { lead: string; frac: string; exp: number; bits: number };   // %a
}

function sci(x: XF, prec: number): { digits: string; exp: number; tie: FloatTrace['dropped']; up: boolean } {
  if (x.m === 0n) return { digits: '0'.repeat(prec + 1), exp: 0, tie: 'exact', up: false };
  let X = Math.floor((bitLen(x.m) - 1 + x.e) * LOG10_2);
  for (let k = 0; k < 6; k++) {
    const r = scaled(x, prec - X); const s = r.q.toString();
    if (s.length > prec + 1) { X++; continue; }
    if (s.length < prec + 1) { X--; continue; }
    return { digits: s, exp: X, tie: r.tie, up: r.up };
  }
  const r = scaled(x, prec - X);
  return { digits: r.q.toString().slice(0, prec + 1), exp: X, tie: r.tie, up: r.up };
}

function fBody(x: XF, prec: number, alt: boolean, tr: FloatTrace): string {
  const r = scaled(x, prec);
  const d = r.q.toString().padStart(prec + 1, '0');
  tr.digits = d; tr.dropped = r.tie; tr.roundedUp = r.up;
  return prec ? `${d.slice(0, -prec)}.${d.slice(-prec)}` : d + (alt ? '.' : '');
}
function eBody(x: XF, prec: number, alt: boolean, upper: boolean, tr: FloatTrace): string {
  const { digits, exp, tie, up } = sci(x, prec);
  tr.digits = digits; tr.exp10 = exp; tr.dropped = tie; tr.roundedUp = up;
  return digits[0] + (prec || alt ? '.' : '') + digits.slice(1) + (upper ? 'E' : 'e') + (exp < 0 ? '-' : '+') + String(Math.abs(exp)).padStart(2, '0');
}
function gBody(x: XF, prec: number, alt: boolean, upper: boolean, tr: FloatTrace): string {
  const P = prec === 0 ? 1 : prec;
  const X = x.m === 0n ? 0 : sci(x, P - 1).exp;
  tr.gP = P; tr.exp10 = X; tr.gStyle = P > X && X >= -4 ? 'f' : 'e';
  let s = tr.gStyle === 'f' ? fBody(x, P - 1 - X, alt, tr) : eBody(x, P - 1, alt, upper, tr);
  tr.exp10 = X;
  if (!alt && s.includes('.')) {
    const k = s.search(/[eE]/); const m = k >= 0 ? s.slice(0, k) : s, t = k >= 0 ? s.slice(k) : '';
    s = m.replace(/0+$/, '').replace(/\.$/, '') + t;
  }
  return s;
}
/** %a: hexadecimal digits of the binary significand, exponent of 2 in decimal. glibc layout: a double shows
 *  1.<13 hex digits> (0.<…>p-1022 when subnormal); an x87 long double shows its 64-bit significand as
 *  <top 4 bits>.<15 hex digits>. Rounding to a precision is to nearest, ties to even. */
function aBody(x: XF, prec: number | undefined, alt: boolean, upper: boolean, ld: boolean, tr: FloatTrace): string {
  const fracBits = ld ? 60 : 52;
  let lead: bigint, frac: bigint, exp: number;
  if (x.m === 0n) { lead = 0n; frac = 0n; exp = 0; }
  else if (ld) {
    // normalise to a 64-bit significand with its top bit set (x87 keeps the integer bit explicitly)
    const sh = 64 - bitLen(x.m); const m = x.m << BigInt(sh); const e = x.e - sh;
    lead = m >> 60n; frac = m & ((1n << 60n) - 1n); exp = e + 60;
  } else if (x.m < (1n << 52n)) { lead = 0n; frac = x.m; exp = -1022; }
  else { lead = 1n; frac = x.m - (1n << 52n); exp = x.e + 52; }
  const nib = fracBits / 4;
  let digits: string, tie: FloatTrace['dropped'] = 'exact', up = false;
  if (prec === undefined) digits = frac ? frac.toString(16).padStart(nib, '0').replace(/0+$/, '') : '';
  else if (prec >= nib) digits = frac.toString(16).padStart(nib, '0') + '0'.repeat(prec - nib);
  else {
    const drop = BigInt(fracBits - 4 * prec);
    let q = frac >> drop; const r2 = 2n * (frac & ((1n << drop) - 1n)), half = 1n << drop;
    tie = r2 === 0n ? 'exact' : r2 < half ? 'below' : r2 === half ? 'half' : 'above';
    const last = prec ? q & 1n : lead & 1n;
    if (tie === 'above' || (tie === 'half' && last === 1n)) { q += 1n; up = true; }
    if (q >> BigInt(4 * prec)) { lead += 1n; q &= (1n << BigInt(4 * prec)) - 1n; }    // the carry reaches the leading digit
    digits = prec ? q.toString(16).padStart(prec, '0') : '';
  }
  tr.hex = { lead: lead.toString(16), frac: digits, exp, bits: fracBits }; tr.digits = lead.toString(16) + digits; tr.dropped = tie; tr.roundedUp = up;
  let s = `0x${lead.toString(16)}${digits || alt ? '.' : ''}${digits}p${exp < 0 ? '-' : '+'}${Math.abs(exp)}`;
  if (upper) s = s.toUpperCase();
  return s;
}

/* ------------------------------------------------------------------ */
/* the format string                                                   */
/* ------------------------------------------------------------------ */

export interface FSpec {
  kind: 'spec'; raw: string; start: number;
  pos?: number;                                    // %3$d: POSIX positional argument (glibc)
  flags: string;
  width?: number | '*'; widthPos?: number;         // * or *2$
  prec?: number | '*'; precPos?: number;           // .5 .* .*3$ ; "." alone means 0
  len: '' | 'hh' | 'h' | 'l' | 'll' | 'j' | 'z' | 't' | 'L';
  conv: string;
}
export type FTok = { kind: 'lit'; text: string; start: number } | FSpec | { kind: 'bad'; raw: string; start: number; why: string };

const CONVS = 'diouxXfFeEgGaAcspn%';
const LENS: FSpec['len'][] = ['hh', 'h', 'll', 'l', 'j', 'z', 't', 'L'];

/** split a format string into literal runs and conversion specifications */
export function parseFormat(fmt: string): FTok[] {
  const toks: FTok[] = [];
  let i = 0, lit = '', litStart = 0;
  const flush = () => { if (lit) toks.push({ kind: 'lit', text: lit, start: litStart }); lit = ''; };
  const num = () => { let s = ''; while (/[0-9]/.test(fmt[i] ?? '')) s += fmt[i++]; return s; };
  const dollar = (): number | undefined => {         // "12$" after a number
    const save = i; const n = num();
    if (n && fmt[i] === '$') { i++; return +n; }
    i = save; return undefined;
  };
  while (i < fmt.length) {
    if (fmt[i] !== '%') { if (!lit) litStart = i; lit += fmt[i++]; continue; }
    flush();
    const start = i++;
    const pos = dollar();
    let flags = '';
    while (i < fmt.length && '-+ #0'.includes(fmt[i])) flags += fmt[i++];
    let width: FSpec['width'], widthPos: number | undefined;
    if (fmt[i] === '*') { i++; width = '*'; widthPos = dollar(); } else { const w = num(); if (w) width = +w; }
    let prec: FSpec['prec'], precPos: number | undefined;
    if (fmt[i] === '.') {
      i++;
      if (fmt[i] === '*') { i++; prec = '*'; precPos = dollar(); } else { const p = num(); prec = p ? +p : 0; }
    }
    let len: FSpec['len'] = '';
    for (const l of LENS) if (fmt.startsWith(l, i)) { len = l; i += l.length; break; }
    const conv = fmt[i] ?? '';
    if (!conv || !CONVS.includes(conv)) {
      const raw = fmt.slice(start, i + (conv ? 1 : 0));
      const why = !conv ? 'the format ends in the middle of a conversion specification'
        : conv === 'm' ? '%m (print strerror(errno)) is a glibc extension the simulator does not model'
        : conv === 'C' || conv === 'S' ? `%${conv} is an old synonym of %l${conv.toLowerCase()} (wide characters), which the simulator does not model`
        : `'${conv}' is not a conversion specifier`;
      toks.push({ kind: 'bad', raw, start, why });
      i += conv ? 1 : 0;
      continue;
    }
    i++;
    toks.push({ kind: 'spec', raw: fmt.slice(start, i), start, pos, flags, width, widthPos, prec, precPos, len, conv });
  }
  flush();
  return toks;
}

/* ------------------------------------------------------------------ */
/* arguments                                                           */
/* ------------------------------------------------------------------ */

/** an argument as the callee sees it after the default argument promotions */
export type FArg = { src: string; type: string } & (
  | { k: 'int'; v: bigint; bits: 32 | 64; signed: boolean }
  | { k: 'dbl'; x: XF }                  // float arrives promoted to double
  | { k: 'ldbl'; x: XF }
  | { k: 'ptr'; v: bigint; to?: string; s?: string }   // s: the string it points to, when the caller knows it
);

/** what va_arg must fetch for this specification, in C words */
export function wantedType(s: FSpec): string {
  const ints: Record<string, [string, string]> = { '': ['int', 'unsigned int'], hh: ['int (printed as signed char)', 'int (printed as unsigned char)'], h: ['int (printed as short)', 'int (printed as unsigned short)'],
    l: ['long', 'unsigned long'], ll: ['long long', 'unsigned long long'], j: ['intmax_t', 'uintmax_t'], z: ['ssize_t (signed size_t)', 'size_t'], t: ['ptrdiff_t', 'ptrdiff_t (as unsigned)'], L: ['?', '?'] };
  if ('di'.includes(s.conv)) return ints[s.len][0];
  if ('ouxX'.includes(s.conv)) return ints[s.len][1];
  if (s.conv === 'c') return s.len === 'l' ? 'wint_t' : 'int (converted to unsigned char)';
  if (s.conv === 's') return s.len === 'l' ? 'wchar_t *' : 'char * (a string)';
  if ('fFeEgGaA'.includes(s.conv)) return s.len === 'L' ? 'long double' : 'double (a float argument is promoted to double, so this covers both)';
  if (s.conv === 'p') return 'void *';
  if (s.conv === 'n') return `${({ '': 'int', hh: 'signed char', h: 'short', l: 'long', ll: 'long long', j: 'intmax_t', z: 'size_t', t: 'ptrdiff_t', L: 'int' } as Record<string, string>)[s.len]} * (printf stores the count there)`;
  return '';
}
/** the register class and width va_arg reads, for the x86-64 System V diagram */
export function argClass(s: FSpec): { cls: 'gp' | 'sse' | 'mem'; bytes: number } {
  if ('fFeEgGaA'.includes(s.conv)) return s.len === 'L' ? { cls: 'mem', bytes: 16 } : { cls: 'sse', bytes: 8 };
  if ('diouxX'.includes(s.conv)) return { cls: 'gp', bytes: ['l', 'll', 'j', 'z', 't'].includes(s.len) ? 8 : 4 };
  if (s.conv === 'c') return { cls: 'gp', bytes: 4 };
  return { cls: 'gp', bytes: 8 };
}
const intBits = (len: FSpec['len']) => len === 'hh' ? 8 : len === 'h' ? 16 : ['l', 'll', 'j', 'z', 't'].includes(len) ? 64 : 32;

/* ------------------------------------------------------------------ */
/* one conversion                                                      */
/* ------------------------------------------------------------------ */

/** the output of one conversion in its parts, left to right */
export interface Parts { padL: string; sign: string; prefix: string; zeros: string; body: string; padR: string }
export interface ConvTrace {
  spec: FSpec;
  width?: number; prec?: number;                // after * was resolved (a negative * width means '-')
  argIdx: number[];                             // arguments consumed, in order (width, precision, value)
  arg?: FArg;
  fetched: string;                              // va_arg(ap, T): what was read
  converted?: string;                           // the value after the length modifier's conversion
  int?: { value: bigint; base: number; steps: { n: bigint; q: bigint; r: number }[] };   // repeated division
  flt?: FloatTrace;
  parts: Parts;
  text: string;
  notes: string[];                              // what each flag, width and precision did
  ub?: string;                                  // undefined behaviour: what real printf would do
  stored?: { count: number; bytes: number };    // %n
}
export interface FmtPiece { tok: number; start: number; text: string; conv?: ConvTrace }
export interface FmtResult { out: string; pieces: FmtPiece[]; issues: string[]; used: number; toks: FTok[] }

export interface FmtEnv {
  /** read the C string at addr (up to max bytes when given): throw for an invalid pointer */
  readStr?(addr: bigint, max?: number): string;
  /** %n: store count into the object at addr, `bytes` wide */
  store?(addr: bigint, bytes: number, count: number): void;
}

const descInt = (v: bigint, bits: number, signed: boolean) => `${v} (${signed ? '' : 'unsigned '}${bits}-bit)`;

function convertOne(s: FSpec, a: FArg | undefined, width: number | undefined, prec: number | undefined, outLen: number, env: FmtEnv): Omit<ConvTrace, 'spec' | 'argIdx' | 'width' | 'prec'> {
  const notes: string[] = [];
  const empty: Parts = { padL: '', sign: '', prefix: '', zeros: '', body: '', padR: '' };
  if (s.conv === '%') return { fetched: 'nothing: %% prints one %', parts: { ...empty, body: '%' }, text: '%', notes };
  const want = wantedType(s);
  if (!a) return { fetched: `va_arg(ap, ${want}) — but no argument is left`, parts: empty, text: '', notes,
    ub: `${s.raw} needs an argument but none is left. Undefined behaviour: printf reads whatever happens to be in the next argument register or stack slot.` };
  const flags = s.flags;
  const left = flags.includes('-');
  let fetched = `va_arg(ap, ${want}) → ${a.src}`;
  const fail = (why: string) => ({ arg: a, fetched, parts: empty, text: '', notes, ub: why });
  const parts: Parts = { ...empty };
  let converted: string | undefined, int: ConvTrace['int'], flt: FloatTrace | undefined, stored: ConvTrace['stored'];
  let zeroOk = false;                              // may the 0 flag pad with zeros?

  if ('diouxXc'.includes(s.conv)) {
    if (s.len === 'L') return fail(`'L' applies only to floating conversions: ${s.raw} is undefined behaviour.`);
    if (s.conv === 'c' && s.len === 'l') return fail('%lc prints a wide character (wint_t): the simulator does not model wide characters. Use Real gcc.');
    if (a.k === 'dbl' || a.k === 'ldbl') return fail(`${s.raw} expects ${want}, but ${a.src} is a ${a.type}. Undefined behaviour: on x86-64 a double travels in an SSE register (xmm), while printf reads the next general-purpose register, so the output has nothing to do with the value.`);
    if (a.k === 'ptr' && s.conv !== 'c') notes.push(`${a.src} is a pointer, not an integer: ${s.raw} prints its address bits, but the standard calls the mismatch undefined.`);
    const v0 = a.k === 'int' ? a.v : a.v;
    const argBits = a.k === 'int' ? a.bits : 64;
    if (s.conv === 'c') {
      const c = Number(BigInt.asUintN(8, v0));
      converted = `(unsigned char)${a.src} = ${c}`;
      parts.body = String.fromCharCode(c);
    } else {
      const bits = intBits(s.len);
      if (s.conv !== 'c' && argBits !== (bits === 64 ? 64 : 32) && a.k === 'int')
        return fail(`${s.raw} reads ${bits === 64 ? 8 : 4} bytes (${want}), but ${a.src} is ${a.type} (${argBits / 8} bytes). The sizes differ: undefined behaviour. ${bits === 64 ? `Cast it: (long)${a.src}` : `Use %l${s.conv} for a ${a.type}`}.`);
      const signed = 'di'.includes(s.conv);
      const v = signed ? BigInt.asIntN(bits, v0) : BigInt.asUintN(bits, v0);
      const argSigned = a.k === 'int' && a.signed;
      if (bits < 32) converted = `${s.len === 'hh' ? (signed ? '(signed char)' : '(unsigned char)') : (signed ? '(short)' : '(unsigned short)')}${a.src}: keep the low ${bits} bits → ${v}`;
      else if (a.k === 'int' && argSigned !== signed && v0 !== v) converted = `the same ${bits} bits read as ${signed ? 'signed' : 'unsigned'}: ${v}`;
      if (a.k === 'int' && argSigned !== signed && (signed ? BigInt.asUintN(bits, v0) >= (1n << BigInt(bits - 1)) : BigInt.asIntN(bits, v0) < 0n))
        notes.push(`${a.src} is ${a.type} but ${s.raw} reads ${signed ? 'a signed' : 'an unsigned'} value: the bits are reinterpreted (two's complement). The standard only defines this for values representable in both types.`);
      const base = s.conv === 'o' ? 8 : 'xX'.includes(s.conv) ? 16 : 10;
      const mag = v < 0n ? -v : v;
      const steps: { n: bigint; q: bigint; r: number }[] = [];
      for (let n = mag; n > 0n && steps.length < 24; n /= BigInt(base)) steps.push({ n, q: n / BigInt(base), r: Number(n % BigInt(base)) });
      int = { value: v, base, steps };
      let digits = mag.toString(base); if (s.conv === 'X') digits = digits.toUpperCase();
      const p = prec ?? 1;
      if (p === 0 && mag === 0n) { digits = ''; notes.push('precision 0 and value 0: no digits at all'); }
      if (digits.length < p) { parts.zeros = '0'.repeat(p - digits.length); notes.push(`precision .${p}: at least ${p} digits, so ${p - digits.length} leading zero(s)`); }
      if (flags.includes('#')) {
        if (s.conv === 'o' && !(parts.zeros + digits).startsWith('0')) { parts.zeros = '0' + parts.zeros; notes.push("# with %o: the precision grows so the first digit is 0"); }
        if ('xX'.includes(s.conv) && mag !== 0n) { parts.prefix = s.conv === 'x' ? '0x' : '0X'; notes.push(`# with %${s.conv}: prefix ${parts.prefix} (not for the value 0)`); }
        if ('diu'.includes(s.conv)) notes.push(`# has no effect on %${s.conv}`);
      }
      parts.body = digits;
      if (signed) {
        if (v < 0n) parts.sign = '-';
        else if (flags.includes('+')) { parts.sign = '+'; notes.push('+ flag: a sign even for a non-negative value'); }
        else if (flags.includes(' ')) { parts.sign = ' '; notes.push("space flag: a space where a '+' would go"); }
      }
      zeroOk = prec === undefined;
      if (flags.includes('0') && !zeroOk && !left) notes.push('0 flag ignored: a precision was given for an integer conversion');
    }
    fetched = `va_arg(ap, ${s.conv === 'c' ? 'int' : want.replace(/ \(printed.*\)/, '')}) → ${a.k === 'int' ? descInt(a.v, a.bits, a.signed) : a.src}`;
  } else if ('fFeEgGaA'.includes(s.conv)) {
    if (s.len === 'L' ? a.k !== 'ldbl' : a.k !== 'dbl')
      return fail(a.k === 'ldbl' ? `${s.raw} expects a double but ${a.src} is a long double: write %L${s.conv}. Undefined behaviour: a long double is passed in memory (16 bytes on the stack), a double in an xmm register.`
        : s.len === 'L' ? `%L${s.conv} expects a long double, but ${a.src} is ${a.type}. Write ${a.src}L, or cast to (long double). Undefined behaviour.`
        : `${s.raw} expects a double, but ${a.src} is ${a.type}. Undefined behaviour: on x86-64 printf reads an SSE register (xmm) that was never set for this argument, so the output is unrelated to ${a.src}. Write ${a.k === 'int' ? `${a.src}.0 or (double)${a.src}` : 'a number'}.`);
    if (s.len && s.len !== 'L' && s.len !== 'l') return fail(`'${s.len}' does not apply to %${s.conv}: undefined behaviour.`);
    if (a.k !== 'dbl' && a.k !== 'ldbl') return fail('unreachable');
    const x = a.x, ld = a.k === 'ldbl';
    const up = s.conv === s.conv.toUpperCase();
    const alt = flags.includes('#');
    flt = { exact: xfExact(x), digits: '', dropped: 'exact', roundedUp: false };
    if (x.neg) parts.sign = '-';
    else if (flags.includes('+')) { parts.sign = '+'; notes.push('+ flag: a sign even for a positive value'); }
    else if (flags.includes(' ')) { parts.sign = ' '; notes.push("space flag: a space where a '+' would go"); }
    if (x.sp) { parts.body = up ? x.sp.toUpperCase() : x.sp; notes.push(x.sp === 'inf' ? 'infinity prints as inf (INF for uppercase conversions)' : 'NaN prints as nan; its sign bit is printed too'); }
    else if ('fF'.includes(s.conv)) parts.body = fBody(x, prec ?? 6, alt, flt);
    else if ('eE'.includes(s.conv)) parts.body = eBody(x, prec ?? 6, alt, up, flt);
    else if ('gG'.includes(s.conv)) parts.body = gBody(x, prec ?? 6, alt, up, flt);
    else { const b = aBody(x, prec, alt, up, ld, flt); parts.prefix = b.slice(0, 2); parts.body = b.slice(2); }
    if (prec === undefined && !'aA'.includes(s.conv)) notes.push('no precision: the default 6');
    if (alt && !x.sp) notes.push('gG'.includes(s.conv) ? '# with %g: trailing zeros are kept' : '# flag: the decimal point is always printed');
    zeroOk = !x.sp;
    if (flags.includes('0') && x.sp && !left) notes.push('0 flag ignored for inf and nan (glibc pads with spaces)');
    fetched = `va_arg(ap, ${ld ? 'long double' : 'double'}) → ${a.src}`;
  } else if (s.conv === 's') {
    if (s.len === 'l') return fail('%ls prints a wide string (wchar_t *): the simulator does not model wide characters. Use Real gcc.');
    if (a.k !== 'ptr') return fail(`%s expects a char * pointing to a string, but ${a.src} is ${a.type}. printf would use the number as an address and read memory there: undefined behaviour, usually a crash (SIGSEGV).`);
    if (a.v === 0n) {
      parts.body = prec === undefined || prec >= 6 ? '(null)' : '';
      notes.push('a NULL pointer for %s is undefined behaviour; glibc prints "(null)" (or nothing when the precision is below 6)');
    } else {
      const str = a.s ?? env.readStr?.(a.v, prec) ?? '';
      parts.body = prec !== undefined ? str.slice(0, prec) : str;
      if (prec !== undefined) notes.push(`precision .${prec}: at most ${prec} bytes of the string${str.length > prec ? ` (${str.length - prec} cut off)` : ''}`);
    }
    fetched = `va_arg(ap, char *) → ${a.src}`;
  } else if (s.conv === 'p') {
    if (a.k !== 'ptr') notes.push(`%p expects a pointer, but ${a.src} is ${a.type}: undefined behaviour (it prints the bits).`);
    const v = BigInt.asUintN(64, a.k === 'int' || a.k === 'ptr' ? a.v : 0n);
    if (v === 0n) { parts.body = '(nil)'; notes.push('glibc prints a null pointer as (nil)'); }
    else { parts.prefix = '0x'; parts.body = v.toString(16); notes.push('glibc prints %p like %#lx'); zeroOk = true; }
    if (flags.includes('+')) parts.sign = '+'; else if (flags.includes(' ')) parts.sign = ' ';
    fetched = `va_arg(ap, void *) → ${a.src}`;
  } else if (s.conv === 'n') {
    if (a.k !== 'ptr') return fail(`%n expects a pointer to an int, but ${a.src} is ${a.type}: printf would store through it as an address. Undefined behaviour.`);
    if (s.flags || s.width !== undefined || s.prec !== undefined) notes.push('flags, width and precision mean nothing for %n');
    const bytes = intBits(s.len) / 8;
    if (a.v === 0n) return fail('%n with a NULL pointer: printf stores to address 0, a segmentation fault.');
    env.store?.(a.v, bytes, outLen);
    stored = { count: outLen, bytes };
    notes.push(`%n prints nothing: it stores ${outLen}, the number of characters printed so far, into *${a.src.replace(/^&/, '')}`);
    fetched = `va_arg(ap, ${wantedType(s).replace(/ \(.*/, '')}) → ${a.src}`;
    return { arg: a, fetched, parts, text: '', notes, stored };
  }

  // width: pad to at least `width` characters
  const core = parts.sign + parts.prefix + parts.zeros + parts.body;
  if (width !== undefined && core.length < width) {
    const n = width - core.length;
    if (left) { parts.padR = ' '.repeat(n); notes.push(`width ${width}, - flag: ${n} space(s) on the right`); }
    else if (flags.includes('0') && zeroOk) { parts.zeros = '0'.repeat(n) + parts.zeros; notes.push(`width ${width}, 0 flag: ${n} zero(s) after the sign and prefix`); }
    else { parts.padL = ' '.repeat(n); notes.push(`width ${width}: ${n} space(s) on the left${flags.includes('0') ? ' (0 is ignored here)' : ''}`); }
  } else if (width !== undefined) notes.push(`width ${width} is a minimum: the text is already ${core.length} characters, so nothing is added`);
  const text = parts.padL + parts.sign + parts.prefix + parts.zeros + parts.body + parts.padR;
  return { arg: a, fetched, converted, int, flt, parts, text, notes };
}

/* ------------------------------------------------------------------ */
/* the whole call                                                      */
/* ------------------------------------------------------------------ */

/** run printf's algorithm over fmt and args (the arguments after the format) */
export function formatPrintf(fmt: string, args: FArg[], env: FmtEnv = {}): FmtResult {
  const toks = parseFormat(fmt);
  const pieces: FmtPiece[] = [];
  const issues: string[] = [];
  let out = '', next = 0, maxUsed = 0;
  const specs = toks.filter((t): t is FSpec => t.kind === 'spec' && t.conv !== '%');
  const positional = specs.some(t => t.pos !== undefined);
  if (positional && specs.some(t => t.pos === undefined)) issues.push('This format mixes numbered (%1$d) and unnumbered (%d) conversions: undefined behaviour (glibc may print garbage).');
  const take = (pos?: number) => {
    const k = pos !== undefined ? pos - 1 : next++;
    maxUsed = Math.max(maxUsed, k + 1);
    return k;
  };
  toks.forEach((t, ti) => {
    const start = out.length;
    if (t.kind === 'lit') { out += t.text; pieces.push({ tok: ti, start, text: t.text }); return; }
    if (t.kind === 'bad') { issues.push(`${t.raw}: ${t.why} (undefined behaviour).`); pieces.push({ tok: ti, start, text: '' }); return; }
    const argIdx: number[] = [];
    const intArg = (k: number, what: string): number | undefined => {
      const a = args[k];
      if (!a) { issues.push(`${t.raw}: no argument left for the ${what} (*): undefined behaviour.`); return undefined; }
      if (a.k !== 'int' || a.bits !== 32) issues.push(`${t.raw}: the ${what} given by * must be an int, but ${a.src} is ${a.type}.`);
      return a.k === 'int' ? Number(BigInt.asIntN(32, a.v)) : undefined;
    };
    let width = typeof t.width === 'number' ? t.width : undefined;
    let prec = typeof t.prec === 'number' ? t.prec : undefined;
    const extraNotes: string[] = [];
    let spec = t;
    if (t.width === '*') {
      const k = take(t.widthPos); argIdx.push(k);
      const w = intArg(k, 'width');
      if (w !== undefined && w < 0) { width = -w; spec = { ...t, flags: t.flags + '-' }; extraNotes.push(`* width ${w} is negative: it means the - flag with width ${-w}`); }
      else { width = w; extraNotes.push(`* takes the width from the argument list: ${w}`); }
    }
    if (t.prec === '*') {
      const k = take(t.precPos); argIdx.push(k);
      const p = intArg(k, 'precision');
      if (p !== undefined && p < 0) { prec = undefined; extraNotes.push(`.* precision ${p} is negative: as if no precision were given`); }
      else { prec = p; extraNotes.push(`.* takes the precision from the argument list: ${p}`); }
    }
    let a: FArg | undefined;
    if (t.conv !== '%') { const k = take(t.pos); argIdx.push(k); a = args[k]; }
    const c = convertOne(spec, a, width, prec, out.length, env);
    const conv: ConvTrace = { spec: t, width, prec, argIdx, ...c, notes: [...extraNotes, ...c.notes] };
    if (c.ub) issues.push(c.ub);
    // undefined behaviour: real printf prints something unrelated; the simulator shows '?'
    const text = c.ub && !c.text ? '?' : c.text;
    out += text;
    pieces.push({ tok: ti, start, text, conv: { ...conv, text } });
  });
  if (!positional && maxUsed < args.length) issues.push(`${args.length - maxUsed} argument(s) after the format are never used: they are evaluated, then ignored (not an error, but -Wformat-extra-args warns).`);
  return { out, pieces, issues, used: maxUsed, toks };
}

/* ------------------------------------------------------------------ */
/* decimal text → binary, exactly                                      */
/* ------------------------------------------------------------------ */

/** the value of a decimal or hexadecimal floating constant, rounded to a `bits`-bit significand (ties to even).
 *  bits 64 is the x87 long double; min exponent keeps subnormals right for bits 53 too. */
export function xfFromText(text: string, bits: 24 | 53 | 64 = 64): XF | null {
  const t = text.trim();
  const sp = /^([+-]?)(inf(inity)?|nan)$/i.exec(t);
  if (sp) return { neg: sp[1] === '-', m: 0n, e: 0, sp: /^n/i.test(sp[2]) ? 'nan' : 'inf' };
  let N: bigint, d: bigint, neg: boolean;
  const hx = /^([+-]?)0[xX]([0-9a-fA-F]*)(?:\.([0-9a-fA-F]*))?(?:[pP]([+-]?\d+))?$/.exec(t);
  if (hx && (hx[2] || hx[3])) {
    neg = hx[1] === '-';
    const frac = hx[3] ?? '';
    N = BigInt('0x' + ((hx[2] || '') + frac || '0'));
    let e2 = (hx[4] ? +hx[4] : 0) - 4 * frac.length;
    d = 1n;
    if (e2 >= 0) N <<= BigInt(e2); else d <<= BigInt(-e2);
  } else {
    const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(t);
    if (!m || !(m[2] || m[3])) return null;
    neg = m[1] === '-';
    const frac = m[3] ?? '';
    N = BigInt((m[2] || '') + frac || '0');
    const e10 = (m[4] ? +m[4] : 0) - frac.length;
    d = 1n;
    if (e10 >= 0) N *= 10n ** BigInt(e10); else d = 10n ** BigInt(-e10);
  }
  return xfRound(neg, N, d, bits, 0);
}

/** N / d × 2^e2 (N, d > 0 integers) rounded to a `bits`-bit significand, ties to even, with subnormals;
 *  a long double past the x87 range (2^16384) becomes infinity */
export function xfRound(neg: boolean, N: bigint, d: bigint, bits: 24 | 53 | 64, e2 = 0): XF {
  if (N === 0n) return { neg, m: 0n, e: 0 };
  const minE = bits === 64 ? -16445 : bits === 53 ? -1074 : -149;   // smallest subnormal step
  // find e with 2^(bits-1) ≤ N / d × 2^(e2-e) < 2^bits, then round the quotient
  let e = Math.max(minE, bitLen(N) - bitLen(d) - bits + e2);
  for (;;) {
    const sh = e2 - e;
    const num = sh >= 0 ? N << BigInt(sh) : N, den = sh >= 0 ? d : d << BigInt(-sh);
    let q = num / den;
    if (q >= (1n << BigInt(bits)) && e >= minE) { e++; continue; }
    if (q < (1n << BigInt(bits - 1)) && e > minE) { e--; continue; }
    const r2 = 2n * (num % den);
    if (r2 > den || (r2 === den && (q & 1n) === 1n)) q += 1n;
    if (q === (1n << BigInt(bits))) { q >>= 1n; e++; }
    if (bits === 64 && e + bitLen(q) - 1 >= 16384) return { neg, m: 0n, e: 0, sp: 'inf' };
    return { neg, m: q, e };
  }
}

/** an x87 long double value rounded to the nearest double (ties to even) */
export function xfToDouble(x: XF): number {
  if (x.sp) return x.sp === 'nan' ? NaN : x.neg ? -Infinity : Infinity;
  if (x.m === 0n) return x.neg ? -0 : 0;
  const s = Number(x.neg ? -1 : 1);
  // keep 53 significant bits (fewer for subnormals), ties to even, then scale exactly
  const len = bitLen(x.m);
  const topExp = x.e + len - 1;                                    // exponent of the leading bit
  const keep = Math.max(1, Math.min(53, topExp + 1074 + 1));
  if (topExp < -1075) return s * 0;
  // between 2^-1075 (half the smallest subnormal) and 2^-1074: exactly half rounds to even (0), more rounds up
  if (topExp === -1075) return x.m === 1n << BigInt(len - 1) ? s * 0 : s * 5e-324;
  const drop = len - keep;
  let q = x.m, e = x.e;
  if (drop > 0) {
    const D = BigInt(drop); q = x.m >> D; const r2 = 2n * (x.m & ((1n << D) - 1n)), half = 1n << D;
    if (r2 > half || (r2 === half && (q & 1n) === 1n)) q += 1n;
    e += drop;
  }
  if (e + bitLen(q) - 1 > 1023) return s * Infinity;
  // q < 2^54: exact in a double; multiply by 2^e in two exact steps
  const h = Math.trunc(e / 2);
  return s * Number(q) * 2 ** h * 2 ** (e - h);
}

/* ------------------------------------------------------------------ */
/* arguments typed as C text (the lab)                                 */
/* ------------------------------------------------------------------ */

/** parse "42, -7L, 3u, 2.5, 2.5f, 0.1L, 'c', \"text\", NULL, &n, (short)5" into promoted arguments */
export function parseArgList(text: string): FArg[] | string {
  const parts: string[] = [];
  let cur = '', q: string | null = null;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { cur += c; if (c === '\\') { cur += text[++i] ?? ''; continue; } if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    if (c === ',') { parts.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  if (cur.trim()) parts.push(cur.trim());
  const out: FArg[] = [];
  const unesc = (s: string) => s.replace(/\\(n|t|0|\\|"|')/g, (_, c) => ({ n: '\n', t: '\t', 0: '\0', '\\': '\\', '"': '"', "'": "'" } as Record<string, string>)[c]);
  for (const src of parts) {
    let m: RegExpExecArray | null;
    if ((m = /^"((?:[^"\\]|\\.)*)"$/.exec(src))) { out.push({ src, type: 'char *', k: 'ptr', v: 0x402004n, to: 'char', s: unesc(m[1]) }); continue; }
    if ((m = /^'((?:[^'\\]|\\.)+)'$/.exec(src))) { const ch = unesc(m[1]); if (ch.length !== 1) return `${src}: a character constant holds one character`; out.push({ src, type: 'int (a character constant)', k: 'int', v: BigInt(ch.charCodeAt(0)), bits: 32, signed: true }); continue; }
    if (src === 'NULL') { out.push({ src, type: 'void *', k: 'ptr', v: 0n }); continue; }
    if ((m = /^\(void\s*\*\)\s*(0x[0-9a-fA-F]+|\d+)$/.exec(src))) { out.push({ src, type: 'void *', k: 'ptr', v: BigInt(m[1]) }); continue; }
    if ((m = /^&([A-Za-z_]\w*)$/.exec(src))) { out.push({ src, type: 'int *', k: 'ptr', v: 0x7ffc1000n, to: 'int' }); continue; }
    if ((m = /^\((signed char|unsigned char|char|short|unsigned short)\)\s*(-?\d+)$/.exec(src))) {
      const bits = /char/.test(m[1]) ? 8 : 16, uns = /unsigned/.test(m[1]);
      const v = uns ? BigInt.asUintN(bits, BigInt(m[2])) : BigInt.asIntN(bits, BigInt(m[2]));
      out.push({ src, type: `int (a ${m[1]} promoted to int)`, k: 'int', v, bits: 32, signed: true }); continue;
    }
    if ((m = /^([+-]?)(0[xX][0-9a-fA-F]+|0[0-7]*|[1-9]\d*)([uU]?)(l{0,2}|L{0,2})([uU]?)$/.exec(src))) {
      const v = BigInt(m[1] === '-' ? '-' + (m[2].length > 1 && m[2][0] === '0' && !/x/i.test(m[2]) ? '0o' + m[2].slice(1) : m[2]) : (m[2].length > 1 && m[2][0] === '0' && !/x/i.test(m[2]) ? '0o' + m[2].slice(1) : m[2]));
      const uns = !!(m[3] || m[5]), long = !!m[4];
      const bits: 32 | 64 = long || (uns ? BigInt.asUintN(64, v) > 0xffffffffn : v > 0x7fffffffn || v < -0x80000000n) ? 64 : 32;
      const type = `${uns ? 'unsigned ' : ''}${bits === 64 ? (m[4].length === 2 ? 'long long' : 'long') : 'int'}`;
      out.push({ src, type, k: 'int', v: uns ? BigInt.asUintN(bits, v) : BigInt.asIntN(bits, v), bits, signed: !uns }); continue;
    }
    if ((m = /^([+-]?(?:\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?|0[xX][0-9a-fA-F.]+[pP][+-]?\d+|inf|nan|INFINITY|NAN))([fFlL]?)$/.exec(src))) {
      const body = m[1].replace(/INFINITY/, 'inf').replace(/NAN/, 'nan');
      if (/[lL]/.test(m[2])) { const x = xfFromText(body, 64); if (!x) return `${src}: not a number`; out.push({ src, type: 'long double', k: 'ldbl', x }); continue; }
      const type = /[fF]/.test(m[2]) ? 'double (a float promoted to double)' : 'double';
      // inf and nan keep their sign here (a JavaScript NaN has no reliable sign bit)
      if (/^[+-]?(inf|nan)$/.test(body)) { out.push({ src, type, k: 'dbl', x: xfFromText(body)! }); continue; }
      let d = xfToDouble(xfFromText(body, 53)!);
      if (/[fF]/.test(m[2])) d = Math.fround(d);
      out.push({ src, type, k: 'dbl', x: xfFromDouble(d) }); continue;
    }
    return `I can't read "${src}" as an argument. Use C constants: 42, -7L, 3u, 2.5, 2.5f, 0.1L, 'c', "text", NULL, &n, (short)70000.`;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* scanf (C17 7.21.6.2, glibc behaviour)                               */
/* ------------------------------------------------------------------ */

export interface SSpec { kind: 'spec'; raw: string; start: number; suppress: boolean; width?: number; len: FSpec['len']; conv: string; set?: { neg: boolean; chars: string } }
export type STok = { kind: 'ws'; raw: string; start: number } | { kind: 'lit'; ch: string; start: number } | SSpec | { kind: 'bad'; raw: string; start: number; why: string };

const SCONVS = 'diouxXaAeEfFgGcspn%[';

export function parseScanFormat(fmt: string): STok[] {
  const toks: STok[] = [];
  let i = 0;
  while (i < fmt.length) {
    const start = i;
    if (/\s/.test(fmt[i])) { while (i < fmt.length && /\s/.test(fmt[i])) i++; toks.push({ kind: 'ws', raw: fmt.slice(start, i), start }); continue; }
    if (fmt[i] !== '%') { toks.push({ kind: 'lit', ch: fmt[i++], start }); continue; }
    i++;
    const suppress = fmt[i] === '*'; if (suppress) i++;
    let w = ''; while (/[0-9]/.test(fmt[i] ?? '')) w += fmt[i++];
    let len: FSpec['len'] = '';
    for (const l of LENS) if (fmt.startsWith(l, i)) { len = l; i += l.length; break; }
    const conv = fmt[i] ?? '';
    if (!conv || !SCONVS.includes(conv)) { toks.push({ kind: 'bad', raw: fmt.slice(start, i + 1), start, why: conv ? `'${conv}' is not a scanf conversion specifier` : 'the format ends in the middle of a conversion' }); i++; continue; }
    i++;
    let set: SSpec['set'];
    if (conv === '[') {
      const neg = fmt[i] === '^'; if (neg) i++;
      let body = '';
      if (fmt[i] === ']') body += fmt[i++];                 // a ] right after [ or [^ is a member
      while (i < fmt.length && fmt[i] !== ']') body += fmt[i++];
      if (fmt[i] !== ']') { toks.push({ kind: 'bad', raw: fmt.slice(start), start, why: "the scanset has no closing ']'" }); break; }
      i++;
      // expand a-z ranges (implementation-defined in C; glibc treats them as ranges)
      let chars = '';
      for (let k = 0; k < body.length; k++) {
        if (body[k + 1] === '-' && k + 2 < body.length && body[k + 2] >= body[k]) { for (let c = body.charCodeAt(k); c <= body.charCodeAt(k + 2); c++) chars += String.fromCharCode(c); k += 2; }
        else chars += body[k];
      }
      set = { neg, chars };
    }
    toks.push({ kind: 'spec', raw: fmt.slice(start, i), start, suppress, width: w ? +w : undefined, len, conv, set });
  }
  return toks;
}

/** what a conversion stores, decided by conversion and length modifier */
export type SStore =
  | { k: 'int'; bytes: number; signed: boolean; v: bigint }
  | { k: 'flt'; bytes: 4 | 8 | 16; x: XF }
  | { k: 'chars'; codes: number[]; terminate: boolean }
  | { k: 'ptr'; v: bigint };
export function scanTarget(s: SSpec): string {
  if (s.conv === 'n' || 'diouxX'.includes(s.conv)) {
    const sg = 'din'.includes(s.conv);
    const n = ({ '': 'int', hh: 'char', h: 'short', l: 'long', ll: 'long long', j: 'intmax_t', z: 'size_t', t: 'ptrdiff_t', L: 'long long' } as Record<string, string>)[s.len];
    return `${sg || /_t$/.test(n) ? (s.len === 'hh' && sg ? 'signed ' : '') : 'unsigned '}${n} *`;
  }
  if ('aAeEfFgG'.includes(s.conv)) return s.len === 'l' ? 'double *' : s.len === 'L' ? 'long double *' : 'float *';
  if ('sc['.includes(s.conv)) return 'char * (an array big enough)';
  if (s.conv === 'p') return 'void **';
  return '';
}

export interface ScanStep {
  tok: number;
  skipped: [number, number];          // whitespace skipped before the item
  item: [number, number];             // the characters consumed for this directive
  ok: boolean;
  note: string;
  store?: SStore; argIdx?: number;    // what was assigned (not for %* or literals)
  failure?: 'matching' | 'input';
}
export interface ScanResult { ret: number; assigned: number; pos: number; steps: ScanStep[]; issues: string[]; toks: STok[] }

const isWs = (c: string | undefined) => c !== undefined && ' \t\n\v\f\r'.includes(c);

/** glibc's integer reader: sign, base prefix, digits; strtol/strtoul's overflow rule, then the store truncates */
function readInt(input: string, p: number, max: number, conv: string): { end: number; ok: boolean; v?: bigint; text: string } {
  const lim = Math.min(input.length, p + max);
  let i = p, neg = false;
  if (i < lim && '+-'.includes(input[i])) { neg = input[i] === '-'; i++; }
  let base = conv === 'o' ? 8 : 'xXp'.includes(conv) ? 16 : conv === 'i' ? 0 : 10;
  let digits = '', sawZero = false;
  if ((base === 16 || base === 0) && input[i] === '0' && i < lim) {
    if ((input[i + 1] === 'x' || input[i + 1] === 'X') && i + 1 < lim) { i += 2; base = 16; sawZero = true; }
    else if (base === 0) { base = 8; }
  }
  if (base === 0) base = 10;
  const ok = (c: string) => base === 16 ? /[0-9a-fA-F]/.test(c) : base === 8 ? /[0-7]/.test(c) : /[0-9]/.test(c);
  while (i < lim && ok(input[i])) digits += input[i++];
  if (!digits) {
    // glibc: "0x" with no hex digit after it reads as 0 (the standard calls it a matching failure)
    if (sawZero) return { end: i, ok: true, v: 0n, text: input.slice(p, i) };
    return { end: i, ok: false, text: input.slice(p, i) };
  }
  let v = BigInt((base === 16 ? '0x' : base === 8 ? '0o' : '') + digits);
  if (neg) v = -v;
  return { end: i, ok: true, v, text: input.slice(p, i) };
}
/** glibc's floating reader: [sign] (inf|infinity|nan[(…)] | hex | decimal); a started exponent is consumed even if incomplete */
function readFloat(input: string, p: number, max: number): { end: number; ok: boolean; text: string; num?: string } {
  const lim = Math.min(input.length, p + max);
  let i = p;
  const sign = i < lim && '+-'.includes(input[i]) ? input[i++] : '';
  const rest = input.slice(i, lim).toLowerCase();
  for (const w of ['infinity', 'inf']) if (rest.startsWith(w)) return { end: i + w.length, ok: true, text: input.slice(p, i + w.length), num: sign + 'inf' };
  if (rest.startsWith('nan')) {
    let j = i + 3;
    const m = /^\([0-9A-Za-z_]*\)/.exec(input.slice(j, lim)); if (m) j += m[0].length;
    return { end: j, ok: true, text: input.slice(p, j), num: sign + 'nan' };
  }
  let num = sign, hex = false;
  if (input[i] === '0' && (input[i + 1] === 'x' || input[i + 1] === 'X') && i + 1 < lim) { hex = true; num += '0x'; i += 2; }
  const dig = (c: string) => hex ? /[0-9a-fA-F]/.test(c) : /[0-9]/.test(c);
  let nd = 0;
  while (i < lim && dig(input[i])) { num += input[i++]; nd++; }
  if (i < lim && input[i] === '.') { num += input[i++]; while (i < lim && dig(input[i])) { num += input[i++]; nd++; } }
  if (!nd) return hex ? { end: i, ok: true, text: input.slice(p, i), num: sign + '0' } : { end: i, ok: false, text: input.slice(p, i) };
  let good = num;
  if (i < lim && (hex ? /[pP]/ : /[eE]/).test(input[i])) {
    let exp = input[i++];
    if (i < lim && '+-'.includes(input[i])) exp += input[i++];
    let ed = '';
    while (i < lim && /[0-9]/.test(input[i])) ed += input[i++];
    if (ed) good = num + exp + ed;                    // an incomplete exponent stays consumed (glibc)
  }
  if (hex && !/p/i.test(good)) good += 'p0';
  return { end: i, ok: true, text: input.slice(p, i), num: good };
}

/** run scanf's algorithm over input from position pos. `targets` are the pointer arguments, in order. */
export function scanInput(fmt: string, input: string, pos = 0): ScanResult {
  const toks = parseScanFormat(fmt);
  const steps: ScanStep[] = [];
  const issues: string[] = [];
  let i = pos, assigned = 0, arg = 0, converted = false, failed: ScanStep['failure'];
  const skipWs = () => { const a = i; while (isWs(input[i])) i++; return [a, i] as [number, number]; };
  for (let ti = 0; ti < toks.length && !failed; ti++) {
    const t = toks[ti];
    if (t.kind === 'bad') { issues.push(`${t.raw}: ${t.why} (undefined behaviour).`); failed = 'matching'; break; }
    if (t.kind === 'ws') { const sk = skipWs(); steps.push({ tok: ti, skipped: sk, item: [i, i], ok: true, note: sk[1] > sk[0] ? `whitespace in the format skips ${sk[1] - sk[0]} whitespace character(s) of input` : 'whitespace in the format skips any whitespace (here: none)' }); continue; }
    if (t.kind === 'lit') {
      if (i >= input.length) { failed = 'input'; steps.push({ tok: ti, skipped: [i, i], item: [i, i], ok: false, failure: 'input', note: `the format wants '${t.ch}' but the input has ended: input failure` }); break; }
      if (input[i] !== t.ch) { failed = 'matching'; steps.push({ tok: ti, skipped: [i, i], item: [i, i], ok: false, failure: 'matching', note: `the format wants '${t.ch}' but the input has '${input[i]}': matching failure; '${input[i]}' stays unread` }); break; }
      i++; steps.push({ tok: ti, skipped: [i - 1, i - 1], item: [i - 1, i], ok: true, note: `'${t.ch}' matches the format exactly` }); continue;
    }
    const s = t;
    const W = s.width ?? Infinity;
    const sk: [number, number] = 'c[n'.includes(s.conv) ? [i, i] : skipWs();
    const startItem = i;
    const take = (): number => { if (s.suppress) return -1; return arg++; };
    if (s.conv === 'n') {
      const k = take();
      steps.push({ tok: ti, skipped: sk, item: [i, i], ok: true, argIdx: k >= 0 ? k : undefined, store: k >= 0 ? { k: 'int', bytes: s.len === 'hh' ? 1 : s.len === 'h' ? 2 : ['l', 'll', 'j', 'z', 't'].includes(s.len) ? 8 : 4, signed: true, v: BigInt(i - pos) } : undefined,
        note: `%n reads nothing: it stores ${i - pos}, the number of characters consumed so far (it does not count as an assignment)` });
      continue;
    }
    if (i >= input.length && s.conv !== '%') {
      failed = 'input';
      steps.push({ tok: ti, skipped: sk, item: [i, i], ok: false, failure: 'input', note: `${s.raw}: the input ended before anything could be converted: input failure` });
      break;
    }
    if (s.conv === '%') {
      if (input[i] === '%') { i++; steps.push({ tok: ti, skipped: sk, item: [i - 1, i], ok: true, note: '%% matches one % in the input' }); continue; }
      failed = i >= input.length ? 'input' : 'matching';
      steps.push({ tok: ti, skipped: sk, item: [i, i], ok: false, failure: failed, note: '%% wants a % in the input' }); break;
    }
    let store: SStore | undefined, note = '';
    if ('diouxXp'.includes(s.conv)) {
      const r = readInt(input, i, W, s.conv);
      i = r.end;
      if (!r.ok) { failed = 'matching'; steps.push({ tok: ti, skipped: sk, item: [startItem, i], ok: false, failure: 'matching', note: `${s.raw} found no digits${r.text ? ` after '${r.text}' (consumed)` : ` ('${input[i]}' is not a digit)`}: matching failure` }); break; }
      const bytes = s.conv === 'p' ? 8 : s.len === 'hh' ? 1 : s.len === 'h' ? 2 : ['l', 'll', 'j', 'z', 't'].includes(s.len) ? 8 : 4;
      const signed = 'di'.includes(s.conv);
      // strtol / strtoul: saturate to long's range (for unsigned: a minus sign negates, modulo 2^64)
      let v = r.v!;
      const LMAX = (1n << 63n) - 1n, LMIN = -(1n << 63n), UMAX = (1n << 64n) - 1n;
      let sat = '';
      if (signed) { if (v > LMAX) { v = LMAX; sat = 'LONG_MAX'; } else if (v < LMIN) { v = LMIN; sat = 'LONG_MIN'; } }
      else { const mag = v < 0n ? -v : v; if (mag > UMAX) { v = UMAX; sat = 'ULONG_MAX'; } else v = BigInt.asUintN(64, v); }
      const stored = signed ? BigInt.asIntN(bytes * 8, v) : BigInt.asUintN(bytes * 8, v);
      store = s.conv === 'p' ? { k: 'ptr', v: BigInt.asUintN(64, v) } : { k: 'int', bytes, signed, v: stored };
      note = `${s.raw} read "${r.text}"${s.width !== undefined ? ` (at most ${s.width} characters)` : ''} → ${s.conv === 'p' ? '0x' + BigInt.asUintN(64, v).toString(16) : stored}`;
      if (sat) note += `; the text is out of range, so strtol's rule gives ${sat}, then the store keeps ${bytes * 8} bits — out-of-range input is undefined behaviour in C`;
      else if (stored !== v) note += ` (the value ${v} does not fit ${bytes * 8} bits: the store keeps the low bits — undefined behaviour in C)`;
      if (s.conv === 'i') note += `; %i chose base ${/^[+-]?0[xX]/.test(r.text) ? 16 : /^[+-]?0/.test(r.text) && r.text.replace(/^[+-]/, '').length > 1 ? 8 : 10} from the prefix`;
      if (r.text.endsWith('x') || r.text.endsWith('X')) note += ' (glibc reads "0x" with no digits as 0; ISO C would call this a matching failure)';
    } else if ('aAeEfFgG'.includes(s.conv)) {
      const r = readFloat(input, i, W);
      i = r.end;
      if (!r.ok) { failed = 'matching'; steps.push({ tok: ti, skipped: sk, item: [startItem, i], ok: false, failure: 'matching', note: `${s.raw} found no number here: matching failure` }); break; }
      const bytes: 4 | 8 | 16 = s.len === 'l' ? 8 : s.len === 'L' ? 16 : 4;
      // one rounding, straight from the text to the target's precision (as strtof / strtod / strtold)
      let x = xfFromText(r.num!, bytes === 16 ? 64 : bytes === 8 ? 53 : 24)!;
      if (bytes !== 16 && !x.sp) x = xfFromDouble(bytes === 4 ? Math.fround(xfToDouble(x)) : xfToDouble(x));
      store = { k: 'flt', bytes, x };
      note = `${s.raw} read "${r.text}" → ${bytes === 4 ? 'float' : bytes === 8 ? 'double' : 'long double'} ${xfExact(x).replace(/^(-?\d+\.\d{0,20}).*$/, '$1…')}`;
      if (r.text !== r.num?.replace(/p0$/, '') && !/^[+-]?(inf|nan)/i.test(r.num ?? '')) note += ` (glibc consumed "${r.text}" but converted only "${r.num!.replace(/p0$/, '')}": an incomplete exponent is lost)`;
    } else if (s.conv === 's') {
      while (i < input.length && i - startItem < W && !isWs(input[i])) i++;
      const txt = input.slice(startItem, i);
      store = { k: 'chars', codes: [...txt].map(c => c.charCodeAt(0)), terminate: true };
      note = `%s read "${txt}" (stops at whitespace${s.width !== undefined ? ` or after ${s.width} characters` : ''}) and stores ${txt.length + 1} bytes including the '\\0'${s.width === undefined ? ' — with no width it cannot know the array size' : ''}`;
    } else if (s.conv === 'c') {
      const n = s.width ?? 1;
      if (input.length - i < n) { i = input.length; failed = 'input'; steps.push({ tok: ti, skipped: sk, item: [startItem, i], ok: false, failure: 'input', note: `%${n === 1 ? '' : n}c needs ${n} character(s) but the input ends first: input failure` }); break; }
      i += n;
      const txt = input.slice(startItem, i);
      store = { k: 'chars', codes: [...txt].map(c => c.charCodeAt(0)), terminate: false };
      note = `%${s.width ?? ''}c read ${n} character(s) "${txt.replace(/\n/g, '\\n')}" exactly — it does not skip whitespace and adds no '\\0'`;
    } else if (s.conv === '[') {
      const inSet = (c: string) => s.set!.chars.includes(c) !== s.set!.neg;
      while (i < input.length && i - startItem < W && inSet(input[i])) i++;
      if (i === startItem) { failed = 'matching'; steps.push({ tok: ti, skipped: sk, item: [i, i], ok: false, failure: 'matching', note: `${s.raw}: '${input[i]}' is ${s.set!.neg ? 'in the excluded set' : 'not in the set'}, so nothing matched: matching failure` }); break; }
      const txt = input.slice(startItem, i);
      store = { k: 'chars', codes: [...txt].map(c => c.charCodeAt(0)), terminate: true };
      note = `${s.raw} read "${txt.replace(/\n/g, '\\n')}" (${s.set!.neg ? 'every character not in' : 'characters in'} the set) plus a '\\0'`;
    }
    converted = true;
    const k = take();
    if (k >= 0) assigned++;
    else note += ' — * suppresses the assignment (not counted)';
    steps.push({ tok: ti, skipped: sk, item: [startItem, i], ok: true, note, store: k >= 0 ? store : undefined, argIdx: k >= 0 ? k : undefined });
  }
  const ret = failed === 'input' && !converted ? -1 : assigned;
  return { ret, assigned, pos: i, steps, issues, toks };
}

/* ------------------------------------------------------------------ */
/* plain views for the diagrams                                        */
/* ------------------------------------------------------------------ */


const argView = (a: FArg): FmtArgView => ({ src: a.src, type: a.type, cls: a.k === 'dbl' ? 'sse' : a.k === 'ldbl' ? 'mem' : 'gp' });

export function printfView(fn: string, fmt: string, r: FmtResult, ret: number, retNote: string, args: FArg[], fixed: FmtArgView[]): FmtView {
  const pieces: FmtPieceView[] = r.toks.map((t, k) => {
    const pc = r.pieces.find(p => p.tok === k);
    if (t.kind === 'lit') return { raw: t.text, kind: 'lit', text: t.text };
    if (t.kind === 'bad') return { raw: t.raw, kind: 'bad', text: pc?.text ?? '' };
    const c = pc?.conv;
    const cl = argClass(t);
    return {
      raw: t.raw, kind: 'spec', text: pc?.text ?? '',
      conv: c && {
        flags: t.flags, width: t.width === '*' ? `* (= ${c.width ?? '?'})` : t.width?.toString(), prec: t.prec === '*' ? `.* (= ${c.prec ?? 'none'})` : t.prec !== undefined ? '.' + t.prec : undefined,
        len: t.len, conv: t.conv, pos: t.pos, wants: t.conv === '%' ? 'no argument' : wantedType(t), reg: cl.cls, bytes: cl.bytes,
        fetched: c.fetched, converted: c.converted, argIdx: c.argIdx, parts: c.parts,
        int: c.int && { base: c.int.base, value: c.int.value.toString(), steps: c.int.steps.map(s => [s.n.toString(c.int!.base === 10 ? 10 : 10), s.q.toString(), s.r.toString(c.int!.base).toUpperCase()]) },
        flt: c.flt && { ...c.flt },
        notes: c.notes, ub: c.ub, stored: c.stored ? `${c.stored.count} → ${c.stored.bytes}-byte integer` : undefined,
      },
    };
  });
  return { fn, dir: 'out', format: fmt, pieces, out: r.out, ret, retNote, issues: r.issues, args: [...fixed, ...args.map(argView)], nFixed: fixed.length };
}

const showStore = (s: SStore): string =>
  s.k === 'int' ? `${s.v} (${s.bytes}-byte ${s.signed ? 'signed' : 'unsigned'} integer)`
  : s.k === 'flt' ? `${xfExact(s.x).replace(/^(-?\d+\.\d{0,20}).*$/, '$1…')} (${s.bytes === 4 ? 'float' : s.bytes === 8 ? 'double' : 'long double'})`
  : s.k === 'ptr' ? `0x${s.v.toString(16)} (pointer)`
  : `${s.codes.length + (s.terminate ? 1 : 0)} byte(s): ${s.codes.map(c => c >= 32 && c < 127 ? String.fromCharCode(c) : '\\x' + c.toString(16)).join('')}${s.terminate ? '\\0' : ''}`;

export function scanView(fn: string, fmt: string, input: string, from: number, r: ScanResult, retNote: string, ptrs: FmtArgView[], fixed: FmtArgView[]): FmtView {
  const pieces: FmtPieceView[] = r.toks.map((t, k) => {
    const st = r.steps.find(s => s.tok === k);
    const raw = t.kind === 'lit' ? t.ch : t.raw;
    const kind = t.kind === 'lit' ? 'lit' : t.kind;
    const base: FmtPieceView = { raw, kind };
    if (st) base.scan = { skipped: st.skipped, item: st.item, ok: st.ok, note: st.note, failure: st.failure, stored: st.store ? showStore(st.store) : undefined, argIdx: st.argIdx,
      wants: t.kind === 'spec' ? (t.suppress ? 'nothing (assignment suppressed)' : scanTarget(t)) : '', suppress: t.kind === 'spec' && t.suppress };
    return base;
  });
  return { fn, dir: 'in', format: fmt, pieces, input: { text: input, from, to: r.pos }, ret: r.ret, retNote, issues: r.issues, args: [...fixed, ...ptrs], nFixed: fixed.length };
}
