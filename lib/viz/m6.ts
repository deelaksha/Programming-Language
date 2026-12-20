// Pure logic for the Module 6 labs (C library internals). Every function returns a list of steps;
// the lab components only render them. Unit-tested in tests/m6-labs.test.ts.

export type Tone = 'ok' | 'warn' | 'err' | undefined;

/* ------------------------------------------------------------------ */
/* String functions: strlen, strcpy, strncpy, strcmp, byte by byte    */
/* ------------------------------------------------------------------ */

export type StrFn = 'strlen' | 'strcpy' | 'strncpy' | 'strcmp';
/** A byte in a cell; null = not written yet (indeterminate contents). */
export type Cell = number | null;
export interface StrStep {
  a: Cell[]; b: Cell[];               // a = s / dst / s1, b = src / s2
  ia?: number; ib?: number;           // indexes being read/written
  oob: number[];                      // indexes of a written outside the declared array
  result?: string;                    // return value, once known
  note: string; tone?: Tone;
}

export const utf8 = (s: string): number[] => Array.from(new TextEncoder().encode(s));
/** How a byte is shown in a cell. */
export function showByte(b: Cell): string {
  if (b === null) return '?';
  if (b === 0) return '\\0';
  if (b >= 0x20 && b < 0x7f) return String.fromCharCode(b);
  return 'x' + b.toString(16).padStart(2, '0');
}
const q = (b: number) => b === 0 ? "'\\0'" : b >= 0x20 && b < 0x7f ? `'${String.fromCharCode(b)}' (${b})` : `0x${b.toString(16)} (${b})`;

/**
 * Steps for one string function. A and B are the two input strings (UTF-8 encoded),
 * size the declared length of the destination array (strcpy/strncpy), n the strncpy count.
 */
export function traceStr(fn: StrFn, A: string, B: string, size: number, n: number): StrStep[] {
  const a = [...utf8(A), 0], b = [...utf8(B), 0];
  const out: StrStep[] = [];
  if (fn === 'strlen') {
    for (let i = 0; ; i++) {
      if (a[i] === 0) {
        out.push({ a, b: [], ia: i, oob: [], result: String(i), tone: 'ok',
          note: `s[${i}] is '\\0', the terminator. strlen stops and returns ${i}: the number of bytes before it. The terminator itself is not counted, so the array needs ${i + 1} bytes.` });
        return out;
      }
      out.push({ a, b: [], ia: i, oob: [], note: `s[${i}] = ${q(a[i])} is not '\\0', so count it: ${i + 1} byte${i ? 's' : ''} so far. strlen has no other way to know where the string ends: it must look at every byte.` });
    }
  }
  if (fn === 'strcmp') {
    for (let i = 0; ; i++) {
      const x = a[i], y = b[i];
      if (x !== y) {
        const d = x - y;
        out.push({ a, b, ia: i, ib: i, oob: [], result: d < 0 ? `negative (${d} here)` : `positive (${d} here)`, tone: 'ok',
          note: `First difference at index ${i}: ${q(x)} vs ${q(y)}. Compared as unsigned char, ${x} ${d < 0 ? '<' : '>'} ${y}, so s1 sorts ${d < 0 ? 'before' : 'after'} s2. glibc happens to return a value with this sign (the standard only promises the sign: < 0, 0 or > 0, never a specific number).` });
        return out;
      }
      if (x === 0) {
        out.push({ a, b, ia: i, ib: i, oob: [], result: '0', tone: 'ok',
          note: `Both strings reach '\\0' at index ${i} with no difference: they are equal and strcmp returns 0. (Note that !strcmp(s1, s2) means "equal".)` });
        return out;
      }
      out.push({ a, b, ia: i, ib: i, oob: [], note: `Index ${i}: ${q(x)} == ${q(y)}. Equal and not the end of the string, so move on to the next byte.` });
    }
  }
  // strcpy / strncpy: a is the destination, its declared array is `size` bytes
  const src = b;
  const limit = fn === 'strcpy' ? src.length : n;
  const dst: Cell[] = Array(Math.max(size, limit)).fill(null);
  const oob: number[] = [];
  let ended = false;
  out.push({ a: [...dst], b: src, oob: [], note: `dst is char[${size}], not yet written (shown as ?). ${fn === 'strcpy' ? `strcpy will copy ${src.length - 1} characters plus the terminator: ${src.length} bytes. It never looks at the size of dst.` : `strncpy writes exactly n = ${n} bytes: characters of src, then '\\0' padding if src ends early.`}` });
  for (let i = 0; i < limit; i++) {
    const v = ended ? 0 : src[i];
    dst[i] = v;
    if (i >= size) oob.push(i);
    const over = i >= size;
    let note = ended
      ? `src already ended, so strncpy pads: dst[${i}] = '\\0'.`
      : `dst[${i}] = src[${i}] = ${q(v)}.`;
    if (!ended && v === 0) { ended = true; if (fn === 'strcpy') note += ' That was the terminator: strcpy stops here and returns dst.'; else note += ' src ended here.'; }
    if (over) note += ` But dst only has ${size} bytes (indexes 0–${size - 1}): this write is outside the array. That is undefined behaviour: in a real program it overwrites whatever is stored next to dst (another variable, a saved return address…), and nothing reports it.`;
    out.push({ a: [...dst], b: src, ia: i, ib: Math.min(i, src.length - 1), oob: [...oob], note, tone: over ? 'err' : undefined });
  }
  const terminated = dst.slice(0, Math.min(limit, size)).includes(0);
  const last = out[out.length - 1];
  if (oob.length) {
    last.result = 'dst (after overflowing it)';
    last.note += ` Result: ${oob.length} byte${oob.length > 1 ? 's' : ''} written past the end. Fix: check strlen(src) < sizeof dst first, or use snprintf(dst, sizeof dst, "%s", src), which truncates and always terminates.`;
    last.tone = 'err';
  } else if (!terminated) {
    last.result = 'dst (NOT terminated)';
    last.note += ` Done: n = ${n} bytes written, but strlen(src) = ${src.length - 1} ≥ n, so no '\\0' was copied. dst is not a string: strlen(dst) or printf("%s", dst) would read past its end (undefined behaviour). Add dst[n - 1] = '\\0' yourself.`;
    last.tone = 'warn';
  } else {
    last.result = 'dst';
    last.note += fn === 'strncpy' && n > src.length ? ` Done: ${n - src.length} padding byte${n - src.length > 1 ? 's' : ''} of '\\0' written. dst is a valid string.` : ' Done: dst is a valid, terminated string.';
    last.tone = 'ok';
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* memcpy / memmove on overlapping regions                            */
/* ------------------------------------------------------------------ */

export type CopyMethod = 'forward' | 'backward' | 'memmove';
export interface CopyStep {
  buf: number[]; from?: number; to?: number;   // absolute indexes of the byte copied in this step
  stale: boolean;                               // the byte read had already been overwritten by this copy
  note: string; tone?: Tone;
  wrong?: number[];                             // at the end: dst bytes that differ from a correct copy
}

/** Validate the copy parameters against the buffer length; returns an error message or null. */
export function copyError(len: number, src: number, dst: number, n: number): string | null {
  if (![src, dst, n].every(Number.isInteger) || src < 0 || dst < 0 || n < 0) return 'Offsets and n must be whole numbers ≥ 0.';
  if (src + n > len || dst + n > len) return `Both regions must fit in the ${len}-byte buffer (offset + n ≤ ${len}).`;
  return null;
}
export const overlaps = (src: number, dst: number, n: number) => n > 0 && src < dst + n && dst < src + n;

export function traceCopy(init: number[], src: number, dst: number, n: number, method: CopyMethod): CopyStep[] {
  const buf = [...init];
  const correct = [...init];
  for (let k = 0; k < n; k++) correct[dst + k] = init[src + k];
  const ov = overlaps(src, dst, n);
  const backward = method === 'backward' || (method === 'memmove' && dst > src && ov);
  const written = new Set<number>();
  const out: CopyStep[] = [];
  const why = method === 'memmove'
    ? (!ov ? 'The regions do not overlap, so memmove can copy in any order; it copies forward.'
      : dst > src ? 'dst starts inside src (dst > src): memmove copies backward, last byte first, so every source byte is read before it is overwritten.'
      : dst < src ? 'dst starts before src (dst < src): memmove copies forward, first byte first, which reads each source byte before it is overwritten.' : 'src == dst: nothing changes.')
    : method === 'forward' ? 'A simple byte loop from the first byte to the last, like a naive memcpy.' : 'A byte loop from the last byte to the first.';
  out.push({ buf: [...buf], stale: false, note: `Copy n = ${n} bytes from offset ${src} to offset ${dst}. ${ov ? 'The two regions OVERLAP.' : 'The regions do not overlap.'} ${why}` });
  for (let s = 0; s < n; s++) {
    const k = backward ? n - 1 - s : s;
    const from = src + k, to = dst + k;
    const stale = written.has(from);
    buf[to] = buf[from];
    written.add(to);
    out.push({ buf: [...buf], from, to, stale, tone: stale ? 'err' : undefined,
      note: `byte ${k}: buf[${to}] = buf[${from}] = ${q(buf[to])}.` + (stale ? ` buf[${from}] was already overwritten earlier in this copy: the original byte ${q(init[from])} is lost, and the copy now repeats data it wrote itself.` : '') });
  }
  const wrong: number[] = [];
  for (let k = 0; k < n; k++) if (buf[dst + k] !== correct[dst + k]) wrong.push(dst + k);
  const last = out[out.length - 1];
  last.wrong = wrong;
  if (wrong.length) {
    last.tone = 'err';
    last.note += ` Finished: ${wrong.length} of ${n} destination bytes are wrong. This byte-by-byte model shows one way an overlapping copy fails; with memcpy the C standard makes overlap undefined behaviour, so a real memcpy (which copies 16–64 bytes at a time, in an order it chooses) may give a different result or even appear to work.`;
  } else {
    last.tone = 'ok';
    last.note += method === 'memmove' || !ov
      ? ' Finished: dst now holds exactly the original src bytes.'
      : ' Finished: correct this time, because this direction happens to read each byte before overwriting it. For memcpy it is still undefined behaviour: a real memcpy does not promise any direction.';
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* printf format strings                                              */
/* ------------------------------------------------------------------ */

export interface Spec {
  kind: 'spec'; raw: string; flags: string; width?: number | '*'; prec?: number | '*'; len: string; conv: string;
}
export type FmtTok = { kind: 'lit'; text: string } | Spec | { kind: 'bad'; raw: string; why: string };

const CONVS = 'diouxXcsfFeEgGpn%';
const LENS = ['hh', 'h', 'll', 'l', 'j', 'z', 't', 'L'];

/** Split a format string into literal text and conversion specifications (C17 7.21.6.1). */
export function parseFormat(fmt: string): FmtTok[] {
  const toks: FmtTok[] = [];
  let i = 0, lit = '';
  const flushLit = () => { if (lit) { toks.push({ kind: 'lit', text: lit }); lit = ''; } };
  while (i < fmt.length) {
    if (fmt[i] !== '%') { lit += fmt[i++]; continue; }
    flushLit();
    const start = i++;
    let flags = '';
    while (i < fmt.length && '-+ #0'.includes(fmt[i])) flags += fmt[i++];
    let width: Spec['width'];
    if (fmt[i] === '*') { width = '*'; i++; } else { let w = ''; while (/[0-9]/.test(fmt[i] ?? '')) w += fmt[i++]; if (w) width = +w; }
    let prec: Spec['prec'];
    if (fmt[i] === '.') {
      i++;
      if (fmt[i] === '*') { prec = '*'; i++; } else { let p = ''; while (/[0-9]/.test(fmt[i] ?? '')) p += fmt[i++]; prec = p ? +p : 0; }
    }
    let len = '';
    for (const l of LENS) if (fmt.startsWith(l, i)) { len = l; i += l.length; break; }
    const conv = fmt[i] ?? '';
    if (!conv || !CONVS.includes(conv)) {
      toks.push({ kind: 'bad', raw: fmt.slice(start, i + (conv ? 1 : 0)), why: conv ? `'${conv}' is not a conversion specifier: undefined behaviour.` : 'The format ends in the middle of a conversion specification: undefined behaviour.' });
      i += conv ? 1 : 0;
      continue;
    }
    i++;
    toks.push({ kind: 'spec', raw: fmt.slice(start, i), flags, width, prec, len, conv });
  }
  flushLit();
  return toks;
}

/** An argument typed in the lab: 42, -7L, 3u, 2.5, 'x', "text". */
export interface Arg { src: string; type: 'int' | 'long' | 'llong' | 'uint' | 'ulong' | 'double' | 'char' | 'string'; i?: bigint; d?: number; s?: string }

export function parseArgs(text: string): Arg[] | string {
  const parts: string[] = [];
  let cur = '', quote = '';
  for (const ch of text) {
    if (quote) { cur += ch; if (ch === quote) quote = ''; continue; }
    if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
    if (ch === ',') { parts.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  if (quote) return 'Unterminated quote in the argument list.';
  if (cur.trim()) parts.push(cur.trim());
  const args: Arg[] = [];
  for (const p of parts) {
    let m: RegExpMatchArray | null;
    if ((m = p.match(/^"(.*)"$/))) args.push({ src: p, type: 'string', s: m[1].replace(/\\n/g, '\n') });
    else if ((m = p.match(/^'(.)'$/))) args.push({ src: p, type: 'char', i: BigInt(m[1].charCodeAt(0)) });
    else if ((m = p.match(/^([-+]?)(0x[0-9a-f]+|\d+)(u|l|ul|lu|ll|ull|llu)?$/i))) {
      const v = BigInt(m[1] === '-' ? '-' + m[2] : m[2]);
      const suf = (m[3] ?? '').toLowerCase();
      // the type C gives the literal (C17 6.4.4.1): the first type in the list that can hold the value
      const hex = /^0x/i.test(m[2]);
      const mag = v < 0n ? -v : v;           // the minus sign is an operator applied to the literal
      const fitsI = mag <= 0x7fffffffn, fitsU = mag <= 0xffffffffn;
      let type: Arg['type'];
      if (suf.includes('u')) type = suf.includes('l') || !fitsU ? 'ulong' : 'uint';
      else if (suf.includes('l')) type = suf === 'll' ? 'llong' : 'long';
      else type = fitsI ? 'int' : hex && fitsU ? 'uint' : 'long';
      args.push({ src: p, type, i: v });
    } else if (/^[-+]?(\d+\.\d*|\.\d+|\d+)(e[-+]?\d+)?$/i.test(p) && /[.e]/i.test(p)) args.push({ src: p, type: 'double', d: Number(p) });
    else return `Cannot read the argument ${p}: use numbers (42, -7, 3u, 5L, 2.5), 'c' or "text".`;
  }
  return args;
}

const wrap = (v: bigint, bits: number, signed: boolean) => signed ? BigInt.asIntN(bits, v) : BigInt.asUintN(bits, v);
const bitsOf = (len: string) => len === 'hh' ? 8 : len === 'h' ? 16 : ['l', 'll', 'j', 'z', 't'].includes(len) ? 64 : 32;
const ctype = (len: string, signed: boolean) => {
  const base: Record<string, string> = { hh: 'char', h: 'short', '': 'int', l: 'long', ll: 'long long', j: 'intmax_t', z: 'size_t', t: 'ptrdiff_t' };
  if (len === 'z') return signed ? 'signed size_t' : 'size_t';
  if (len === 't' || len === 'j') return signed ? base[len] : 'unsigned ' + base[len];
  return (signed ? (len === 'hh' ? 'signed ' : '') : 'unsigned ') + base[len];
};
/** C type printf will fetch with va_arg for this spec (after default argument promotions). */
export function expectedType(s: Spec): string {
  if ('di'.includes(s.conv)) return s.len === 'hh' || s.len === 'h' ? 'int (promoted; printed as ' + ctype(s.len, true) + ')' : ctype(s.len, true);
  if ('ouxX'.includes(s.conv)) return s.len === 'hh' || s.len === 'h' ? 'int (promoted; printed as ' + ctype(s.len, false) + ')' : ctype(s.len, false);
  if (s.conv === 'c') return 'int (converted to unsigned char)';
  if (s.conv === 's') return 'char * (pointer to a string)';
  if ('fFeEgG'.includes(s.conv)) return s.len === 'L' ? 'long double' : 'double (float arguments are promoted to double)';
  if (s.conv === 'p') return 'void *';
  if (s.conv === 'n') return 'int * (printf stores the count there)';
  return '';
}
/** Does the typed argument match? 'ok', 'sign' (same size, other signedness, value-dependent) or a UB message. */
function argCheck(s: Spec, a: Arg): { ok: true; note?: string } | { ok: false; why: string } {
  const isInt = ['int', 'uint', 'long', 'ulong', 'llong', 'char'].includes(a.type);
  const intConv = 'diouxXc'.includes(s.conv);
  if (intConv) {
    if (!isInt) return { ok: false, why: `${s.raw} expects ${expectedType(s)}, but the argument ${a.src} is a ${a.type === 'double' ? 'double' : 'char *'}. Undefined behaviour: on x86-64 the value is even passed in a different register, so printf prints garbage.` };
    const wide = ['long', 'ulong', 'llong'].includes(a.type);
    const want64 = bitsOf(s.len) === 64;
    if (s.conv !== 'c' && wide !== want64) return { ok: false, why: `${s.raw} expects ${expectedType(s)}, but ${a.src} is ${a.type === 'int' || a.type === 'char' ? 'an int' : a.type === 'uint' ? 'an unsigned int' : 'a long'}. The sizes differ: undefined behaviour. Use ${want64 ? `${a.src}L or a cast to (long)` : `%l${s.conv} for a long`}.` };
    const signedArg = ['int', 'long', 'llong', 'char'].includes(a.type);
    const signedConv = 'di'.includes(s.conv);
    if (s.conv !== 'c' && signedArg !== signedConv && a.i! < 0n) return { ok: true, note: `a negative ${signedArg ? 'signed' : ''} value passed for an unsigned conversion: printf reads the same bits as unsigned (two's complement), which is what every mainstream ABI does, although the standard only blesses values representable in both types.` };
    return { ok: true };
  }
  if ('fFeEgG'.includes(s.conv)) {
    if (s.len === 'L') return { ok: false, why: `%L${s.conv} expects a long double; ${a.src} is not one (write 2.5L in C). Undefined behaviour.` };
    if (a.type !== 'double') return { ok: false, why: `${s.raw} expects a double, but ${a.src} is ${a.type === 'string' ? 'a char *' : 'an integer'}. Undefined behaviour: printf reads a floating-point register that was never set. Write ${a.type === 'string' ? 'the number' : a.src + '.0'} or cast to (double).` };
    return { ok: true };
  }
  if (s.conv === 's') {
    if (a.type !== 'string') return { ok: false, why: `%s expects a char * to a terminated string, but ${a.src} is a number. printf would treat the number as an address and read memory there: undefined behaviour, usually a crash (SIGSEGV).` };
    return { ok: true };
  }
  return { ok: false, why: `${s.raw} is not modelled by this lab.` };
}

/** Exact decimal digits of a finite double's magnitude: value = digits × 10^-scale. */
function exactDecimal(x: number): { digits: bigint; scale: number } {
  const buf = new DataView(new ArrayBuffer(8)); buf.setFloat64(0, Math.abs(x));
  const hi = buf.getUint32(0), lo = buf.getUint32(4);
  const e = (hi >>> 20) & 0x7ff;
  let mant = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  let exp: number;
  if (e === 0) exp = -1074; else { mant |= 1n << 52n; exp = e - 1075; }
  if (exp >= 0) return { digits: mant << BigInt(exp), scale: 0 };
  return { digits: mant * 5n ** BigInt(-exp), scale: -exp };
}
/** Round digits×10^-scale to `p` decimals, ties to even (glibc in the default rounding mode). */
function roundTo(d: { digits: bigint; scale: number }, p: number): bigint {
  if (p >= d.scale) return d.digits * 10n ** BigInt(p - d.scale);
  const div = 10n ** BigInt(d.scale - p);
  const qv = d.digits / div, r = d.digits % div;
  if (r * 2n > div || (r * 2n === div && qv % 2n === 1n)) return qv + 1n;
  return qv;
}
function fmtF(x: number, p: number, alt: boolean): string {
  const v = roundTo(exactDecimal(x), p).toString().padStart(p + 1, '0');
  const ip = v.slice(0, v.length - p), fp = v.slice(v.length - p);
  return p ? `${ip}.${fp}` : ip + (alt ? '.' : '');
}
function fmtE(x: number, p: number, alt: boolean, upper: boolean): string {
  let e = 0;
  let m: string;
  if (x === 0) m = '0'.repeat(p + 1);
  else {
    const d = exactDecimal(x);
    const s = d.digits.toString();
    e = s.length - 1 - d.scale;                       // decimal exponent of the leading digit
    // round to p+1 significant digits, ties to even
    const shift = s.length - (p + 1);
    if (shift > 0) {
      const div = 10n ** BigInt(shift);
      let qv = d.digits / div; const r = d.digits % div;
      if (r * 2n > div || (r * 2n === div && qv % 2n === 1n)) qv += 1n;
      m = qv.toString();
      if (m.length > p + 1) { m = m.slice(0, p + 1); e += 1; }
    } else m = s + '0'.repeat(-shift);
  }
  const mant = m[0] + (p || alt ? '.' : '') + m.slice(1);
  const es = (e < 0 ? '-' : '+') + String(Math.abs(e)).padStart(2, '0');
  return mant + (upper ? 'E' : 'e') + es;
}
function fmtG(x: number, prec: number, alt: boolean, upper: boolean): string {
  const P = prec === 0 ? 1 : prec;
  const ee = fmtE(x, P - 1, false, false);
  const X = +ee.slice(ee.indexOf('e') + 1);
  let s = P > X && X >= -4 ? fmtF(x, P - 1 - X, alt) : fmtE(x, P - 1, alt, upper);
  if (!alt) {
    const ePos = s.search(/[eE]/);
    let m = ePos >= 0 ? s.slice(0, ePos) : s; const tail = ePos >= 0 ? s.slice(ePos) : '';
    if (m.includes('.')) m = m.replace(/0+$/, '').replace(/\.$/, '');
    s = m + tail;
  }
  return s;
}

/** Format one value. Returns the text, or null when the combination is undefined behaviour. */
export function formatOne(s: Spec, a: Arg | undefined, widthArg?: number, precArg?: number): { text: string; note?: string; ub?: string } {
  if (s.conv === '%') return { text: '%' };
  if (!a) return { text: '', ub: `${s.raw} needs an argument but none is left. Undefined behaviour: printf reads whatever happens to be in the next argument register or stack slot.` };
  const chk = argCheck(s, a);
  if (!chk.ok) return { text: '', ub: chk.why };
  let width = s.width === '*' ? widthArg : s.width;
  let flags = s.flags;
  if (width !== undefined && width < 0) { flags += '-'; width = -width; }
  let prec = s.prec === '*' ? (precArg !== undefined && precArg < 0 ? undefined : precArg) : s.prec;
  let body = '', sign = '', prefix = '';
  const numeric = s.conv !== 's' && s.conv !== 'c';
  if ('di'.includes(s.conv)) {
    const v = wrap(a.i!, bitsOf(s.len), true);
    sign = v < 0n ? '-' : flags.includes('+') ? '+' : flags.includes(' ') ? ' ' : '';
    body = (v < 0n ? -v : v).toString();
    const p = prec ?? 1;
    if (p === 0 && v === 0n) body = ''; else body = body.padStart(p, '0');
  } else if ('ouxX'.includes(s.conv)) {
    const v = wrap(a.i!, bitsOf(s.len), false);
    const base = s.conv === 'o' ? 8 : s.conv === 'u' ? 10 : 16;
    body = v.toString(base); if (s.conv === 'X') body = body.toUpperCase();
    const p = prec ?? 1;
    if (p === 0 && v === 0n) body = ''; else body = body.padStart(p, '0');
    if (flags.includes('#')) {
      if (s.conv === 'o' && !body.startsWith('0')) body = '0' + body;
      if ('xX'.includes(s.conv) && v !== 0n) prefix = s.conv === 'x' ? '0x' : '0X';
    }
  } else if (s.conv === 'c') {
    const v = Number(BigInt.asUintN(8, a.i!));
    body = String.fromCharCode(v);
  } else if (s.conv === 's') {
    body = a.s!;
    if (prec !== undefined) body = body.slice(0, prec);
  } else {
    const x = a.d!;
    const p = prec ?? 6;
    const neg = x < 0 || Object.is(x, -0);
    sign = neg ? '-' : flags.includes('+') ? '+' : flags.includes(' ') ? ' ' : '';
    const ax = Math.abs(x);
    const up = s.conv === s.conv.toUpperCase();
    if (!Number.isFinite(ax)) body = up ? 'INF' : 'inf';
    else if ('fF'.includes(s.conv)) body = fmtF(ax, p, flags.includes('#'));
    else if ('eE'.includes(s.conv)) body = fmtE(ax, p, flags.includes('#'), up);
    else body = fmtG(ax, p, flags.includes('#'), up);
  }
  let text = sign + prefix + body;
  if (width !== undefined && text.length < width) {
    const zero = flags.includes('0') && !flags.includes('-') && numeric && (prec === undefined || 'fFeEgG'.includes(s.conv));
    if (flags.includes('-')) text = text.padEnd(width);
    else if (zero) text = sign + prefix + body.padStart(width - sign.length - prefix.length, '0');
    else text = text.padStart(width);
  }
  return { text, note: chk.note };
}

export interface PfStep { tok: number; out: string; piece: string; argIdx: number[]; note: string; tone?: Tone }
/** Step printf through the whole format: one step per token. */
export function tracePrintf(fmt: string, args: Arg[]): PfStep[] {
  const toks = parseFormat(fmt);
  const steps: PfStep[] = [];
  let out = '', ai = 0, dead = false;
  toks.forEach((t, k) => {
    if (dead) return;
    if (t.kind === 'lit') {
      out += t.text;
      steps.push({ tok: k, out, piece: t.text, argIdx: [], note: `Ordinary characters are copied to the output unchanged: "${t.text.replace(/\n/g, '\\n')}".` });
      return;
    }
    if (t.kind === 'bad') { dead = true; steps.push({ tok: k, out, piece: '', argIdx: [], note: t.why + ' The lab stops here.', tone: 'err' }); return; }
    if (t.conv === '%') { out += '%'; steps.push({ tok: k, out, piece: '%', argIdx: [], note: '%% prints one % and uses no argument.' }); return; }
    if (t.conv === 'n' || t.conv === 'p') {
      dead = true;
      steps.push({ tok: k, out, piece: '', argIdx: [], tone: 'warn', note: t.conv === 'n' ? '%n prints nothing: it stores the number of characters written so far through an int * argument. Not modelled here; it is the classic tool of format-string attacks, which is why a user-supplied string must never be the format.' : '%p prints a pointer value in an implementation-defined form (glibc: 0x… in hex). Not modelled here: the lab has no pointers.' });
      return;
    }
    const used: number[] = [];
    let wArg: number | undefined, pArg: number | undefined;
    const take = (what: string): number | undefined => {
      const a = args[ai];
      if (!a || !['int', 'char'].includes(a.type)) { dead = true; steps.push({ tok: k, out, piece: '', argIdx: [ai], tone: 'err', note: `${t.raw}: the ${what} * takes an int argument, but ${a ? a.src + ' is not an int' : 'none is left'}: undefined behaviour.` }); return undefined; }
      used.push(ai++); return Number(a.i);
    };
    if (t.width === '*') { wArg = take('width'); if (dead) return; }
    if (t.prec === '*') { pArg = take('precision'); if (dead) return; }
    const a = args[ai];
    if (a) used.push(ai);
    ai++;
    const r = formatOne(t, a, wArg, pArg);
    if (r.ub) { dead = true; steps.push({ tok: k, out, piece: '', argIdx: used, note: r.ub, tone: 'err' }); return; }
    out += r.text;
    const parts = [
      t.flags && `flags "${t.flags}"`, t.width !== undefined && `width ${t.width === '*' ? `* = ${wArg}` : t.width}`,
      t.prec !== undefined && `precision ${t.prec === '*' ? `* = ${pArg}` : t.prec}`, t.len && `length "${t.len}"`, `conversion '${t.conv}'`,
    ].filter(Boolean).join(', ');
    steps.push({ tok: k, out, piece: r.text, argIdx: used, tone: r.note ? 'warn' : undefined,
      note: `${t.raw}: ${parts}. printf fetches the next argument as ${expectedType(t)} (va_arg) and gets ${a!.src}, which it formats as "${r.text.replace(/\n/g, '\\n')}" (${r.text.length} character${r.text.length === 1 ? '' : 's'}).` + (r.note ? ' Note: ' + r.note : '') });
  });
  if (!dead) {
    const extra = args.length - ai;
    steps.push({ tok: -1, out, piece: '', argIdx: [], tone: 'ok', note: `End of the format. printf returns ${new TextEncoder().encode(out).length}, the number of bytes it output.` + (extra > 0 ? ` ${extra} argument${extra > 1 ? 's were' : ' was'} never used: that is allowed (they are evaluated and ignored), but gcc -Wall warns "too many arguments for format".` : '') });
  }
  return steps;
}

/* ------------------------------------------------------------------ */
/* stdio buffering: when does write() happen?                         */
/* ------------------------------------------------------------------ */

export type BufMode = 'line' | 'full' | 'none';
export type IoOp = { op: 'printf'; text: string } | { op: 'stderr'; text: string } | { op: 'fflush' } | { op: 'exit' } | { op: '_exit' };
export interface IoWrite { fd: number; text: string }
export interface IoStep { op: number; buf: string; writes: IoWrite[]; newWrites: number; note: string; tone?: Tone }

const vis = (s: string) => s.replace(/\n/g, '\\n');

/**
 * Model of glibc's stdout buffer (libio fileops.c _IO_new_file_xsputn, simplified): each printf hands
 * its finished text to the stream in one piece. size is the buffer size (glibc uses the st_blksize
 * that fstat reports, typically 4096 for pipes and files; 1024 for a terminal).
 */
export function traceStdio(ops: IoOp[], mode: BufMode, size: number): IoStep[] {
  const steps: IoStep[] = [];
  let buf = '';
  const writes: IoWrite[] = [];
  let ended = false;
  const push = (op: number, before: number, note: string, tone?: Tone) => steps.push({ op, buf, writes: [...writes], newWrites: writes.length - before, note, tone });
  ops.forEach((o, k) => {
    if (ended) return;
    const before = writes.length;
    if (o.op === 'stderr') {
      writes.push({ fd: 2, text: o.text });
      push(k, before, `stderr is unbuffered: fprintf(stderr, …) calls write(2, "${vis(o.text)}", ${o.text.length}) at once.${buf ? ` stdout still holds "${vis(buf)}", so on a shared terminal the error appears BEFORE that earlier stdout text.` : ''}`);
      return;
    }
    if (o.op === 'fflush') {
      if (buf) { writes.push({ fd: 1, text: buf }); buf = ''; push(k, before, `fflush(stdout) writes everything buffered: write(1, …) with ${writes[writes.length - 1].text.length} bytes.`); }
      else push(k, before, 'fflush(stdout) with an empty buffer: nothing to write, no system call.');
      return;
    }
    if (o.op === 'exit' || o.op === '_exit') {
      ended = true;
      if (o.op === 'exit') {
        if (buf) { writes.push({ fd: 1, text: buf }); buf = ''; push(k, before, 'exit() (or return from main) flushes every open stream: the remaining bytes are written now, then the process ends with exit_group.', 'ok'); }
        else push(k, before, 'exit(): the buffer is already empty, so no write is needed. The process ends with exit_group.', 'ok');
      } else {
        const lost = buf;
        push(k, before, lost ? `_exit() ends the process immediately WITHOUT flushing stdio: "${vis(lost)}" is lost. The same happens when the program crashes (SIGSEGV, abort) before the buffer is written.` : '_exit() ends the process without flushing, but nothing was buffered.', lost ? 'err' : 'ok');
      }
      return;
    }
    // printf
    let s = o.text;
    if (mode === 'none') {
      if (s.length > 1 && s.endsWith('\n') && !s.includes('%')) {
        // gcc compiles printf("text\n") to puts("text"); unbuffered puts writes the text, then the newline
        writes.push({ fd: 1, text: s.slice(0, -1) }, { fd: 1, text: '\n' });
        push(k, before, `Unbuffered, and two writes: gcc compiles printf("${vis(s)}") (a constant ending in \\n) into puts("${vis(s.slice(0, -1))}"), and puts outputs the string and then the newline. With no buffer to collect them, each becomes its own write(1, …).`);
        return;
      }
      writes.push({ fd: 1, text: s });
      push(k, before, `Unbuffered: this printf call writes its output immediately with one write(1, "${vis(s)}", ${s.length}).`);
      return;
    }
    let mustFlush = false;
    let count: number;
    const space = size - buf.length;
    if (mode === 'line') {
      count = space;
      if (count >= s.length) { const nl = s.lastIndexOf('\n'); if (nl >= 0) { count = nl + 1; mustFlush = true; } }
    } else count = space;
    count = Math.min(count, s.length);
    buf += s.slice(0, count); s = s.slice(count);
    const parts: string[] = [];
    if (count) parts.push(`${count} byte${count > 1 ? 's' : ''} copied into the buffer (${buf.length}/${size} used)`);
    if (s.length || mustFlush) {
      if (buf) { writes.push({ fd: 1, text: buf }); parts.push(mustFlush && !s.length ? `the text contains '\\n' and the stream is line buffered, so the buffer is written: write(1, …, ${buf.length})` : `the buffer is full, so it is written: write(1, …, ${buf.length})`); buf = ''; }
      const block = size;
      const direct = s.length - (block >= 128 ? s.length % block : 0);
      if (direct > 0) { writes.push({ fd: 1, text: s.slice(0, direct) }); parts.push(`${direct} more bytes (whole buffer-sized blocks) are written directly, without copying`); s = s.slice(direct); }
      if (s.length) { buf += s; parts.push(`the remaining ${s.length} byte${s.length > 1 ? 's wait' : ' waits'} in the buffer`); }
    }
    const nw = writes.length - before;
    push(k, before, `printf("${vis(o.text)}"): ${parts.join('; ')}.` + (nw === 0 ? ` No system call yet: the text only sits in memory inside the process.` : ''));
  });
  if (!ended) {
    const before = writes.length;
    if (buf) { writes.push({ fd: 1, text: buf }); buf = ''; }
    steps.push({ op: ops.length, buf, writes: [...writes], newWrites: writes.length - before, tone: 'ok', note: 'main returns, which calls exit(): any buffered output is flushed now.' });
  }
  return steps;
}

/* ------------------------------------------------------------------ */
/* qsort comparators and bsearch                                       */
/* ------------------------------------------------------------------ */

export type Cmp = 'asc' | 'desc' | 'sub';
export const CMP_SRC: Record<Cmp, string> = {
  asc: 'return (x > y) - (x < y);',
  desc: 'return (x < y) - (x > y);',
  sub: 'return x - y;   /* overflows! */',
};
/** What the comparator returns. 'sub' shows the wrapped 32-bit result typical on x86-64 (in C, signed overflow is UB). */
export function compare(cmp: Cmp, x: number, y: number): { r: number; overflow: boolean } {
  if (cmp === 'asc') return { r: Number(x > y) - Number(x < y), overflow: false };
  if (cmp === 'desc') return { r: Number(x < y) - Number(x > y), overflow: false };
  const exact = x - y;
  const r = Number(BigInt.asIntN(32, BigInt(exact)));
  return { r, overflow: r !== exact };
}

export interface SortStep { a: number[]; i?: number; j?: number; calls: number; sorted: number; note: string; tone?: Tone; bad?: boolean }
/** Insertion sort (a model of "a sort that calls your comparator"), one step per comparator call. */
export function traceSort(input: number[], cmp: Cmp): SortStep[] {
  const a = [...input];
  const steps: SortStep[] = [{ a: [...a], calls: 0, sorted: 1, note: `Unsorted array of ${a.length} ints. The sort never looks at the values itself: it only calls cmp(&a[j-1], &a[j]) and moves elements when cmp returns > 0.` }];
  let calls = 0, overflowed = false;
  for (let i = 1; i < a.length; i++) {
    for (let j = i; j > 0; j--) {
      const { r, overflow } = compare(cmp, a[j - 1], a[j]);
      calls++;
      if (overflow) overflowed = true;
      const x = a[j - 1], y = a[j];
      const ovNote = overflow ? ` ${x} − ${y} = ${x - y} does not fit in an int (range −2147483648 … 2147483647). Signed overflow is undefined behaviour; on x86-64 it typically wraps to ${r}, which has the WRONG sign.` : '';
      if (r > 0) {
        a[j - 1] = y; a[j] = x;
        steps.push({ a: [...a], i: j - 1, j, calls, sorted: i + 1, tone: overflow ? 'err' : undefined, bad: overflow,
          note: `cmp(${x}, ${y}) returned ${r} (> 0): "first goes after second", so swap them.${ovNote}` });
      } else {
        steps.push({ a: [...a], i: j - 1, j, calls, sorted: i + 1, tone: overflow ? 'err' : undefined, bad: overflow,
          note: `cmp(${x}, ${y}) returned ${r} (≤ 0): already in order, element ${i} has reached its place.${ovNote}` });
        break;
      }
    }
  }
  const ok = a.every((v, k) => k === 0 || compare(cmp === 'sub' ? 'asc' : cmp, a[k - 1], v).r <= 0);
  steps.push({ a: [...a], calls, sorted: a.length, tone: ok ? 'ok' : 'err',
    note: ok ? `Sorted with ${calls} comparator calls.${cmp === 'sub' && !overflowed ? ' The a − b comparator worked here only because no subtraction overflowed; try values near INT_MIN and INT_MAX.' : ''}`
      : `Finished after ${calls} calls, but the array is NOT in ascending order: the overflowing comparator gave inconsistent answers. With an inconsistent comparator the C standard makes qsort's behaviour undefined; real implementations may misorder, loop or read out of bounds.` });
  return steps;
}

export interface BsStep { lo: number; hi: number; mid?: number; r?: number; found?: number | null; note: string; tone?: Tone }
/** bsearch over a sorted array, the same loop as glibc's bsearch: [l, u) halves until found or empty. */
export function traceBsearch(sorted: number[], key: number): BsStep[] {
  let l = 0, u = sorted.length;
  const steps: BsStep[] = [{ lo: l, hi: u, note: `Search for ${key} in ${sorted.length} sorted ints. The candidates are the half-open range [l, u) = [0, ${u}). The array MUST already be sorted the same way the comparator orders it.` }];
  while (l < u) {
    const idx = (l + u) >> 1;
    const r = compare('asc', key, sorted[idx]).r;
    if (r < 0) { steps.push({ lo: l, hi: idx, mid: idx, r, note: `mid = (${l} + ${u}) / 2 = ${idx}. cmp(key ${key}, a[${idx}] = ${sorted[idx]}) = ${r} < 0: the key can only be left of mid, so u = ${idx}.` }); u = idx; }
    else if (r > 0) { steps.push({ lo: idx + 1, hi: u, mid: idx, r, note: `mid = (${l} + ${u}) / 2 = ${idx}. cmp(key ${key}, a[${idx}] = ${sorted[idx]}) = ${r} > 0: the key can only be right of mid, so l = ${idx + 1}.` }); l = idx + 1; }
    else { steps.push({ lo: l, hi: u, mid: idx, r, found: idx, tone: 'ok', note: `mid = ${idx}: cmp returned 0, a match. bsearch returns a pointer to a[${idx}] after ${steps.length} comparisons.` }); return steps; }
  }
  steps.push({ lo: l, hi: u, found: null, tone: 'warn', note: `The range [${l}, ${u}) is empty: ${key} is not in the array. bsearch returns NULL, which the caller must check before dereferencing.` });
  return steps;
}
