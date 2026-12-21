// Lexer + recursive-descent parser for the teaching subset of C.
import { CType, T, sizeOf, alignOf, typeName } from './types';

export class CompileError extends Error {
  constructor(public line: number, message: string) { super(message); }
}

type TokKind = 'num' | 'fnum' | 'char' | 'str' | 'id' | 'kw' | 'p' | 'eof';
export interface Tok { k: TokKind; v: string; num?: number; big?: bigint; t?: CType; fval?: number; fsize?: 4 | 8 | 16; line: number; pos: number; end: number }

const KEYWORDS = new Set([
  'int', 'char', 'short', 'long', 'unsigned', 'signed', 'void', 'const', 'static', 'volatile',
  'register', 'auto', 'extern', 'if', 'else', 'while', 'do', 'for', 'return', 'break', 'continue',
  'switch', 'case', 'default', 'sizeof', 'float', 'double', 'struct', 'union', 'enum', 'typedef', 'goto',
  '_Bool', 'restrict', 'inline', '_Thread_local', '_Alignof', '_Static_assert', '_Noreturn',
]);

// fixed-width / standard typedefs the simulator understands (glibc on x86-64: int64_t is long)
export const TYPEDEFS: Record<string, CType> = {
  int8_t: { k: 'int', size: 1, signed: true, name: 'int8_t' },
  uint8_t: { k: 'int', size: 1, signed: false, name: 'uint8_t' },
  int16_t: { k: 'int', size: 2, signed: true, name: 'int16_t' },
  uint16_t: { k: 'int', size: 2, signed: false, name: 'uint16_t' },
  int32_t: { k: 'int', size: 4, signed: true, name: 'int32_t' },
  uint32_t: { k: 'int', size: 4, signed: false, name: 'uint32_t' },
  int64_t: { k: 'int', size: 8, signed: true, name: 'int64_t' },
  uint64_t: { k: 'int', size: 8, signed: false, name: 'uint64_t' },
  intptr_t: { k: 'int', size: 8, signed: true, name: 'intptr_t' },
  uintptr_t: { k: 'int', size: 8, signed: false, name: 'uintptr_t' },
  size_t: { k: 'int', size: 8, signed: false, name: 'size_t' },
  ssize_t: { k: 'int', size: 8, signed: true, name: 'ssize_t' },
  ptrdiff_t: { k: 'int', size: 8, signed: true, name: 'ptrdiff_t' },
  bool: { k: 'int', size: 1, signed: false, name: 'bool', bool: true },
};

/** object-like macros from the standard headers the simulator knows (values for glibc on x86-64) */
const HEADER_MACROS: Record<string, Record<string, string>> = {
  'limits.h': {
    CHAR_BIT: '8', SCHAR_MIN: '(-128)', SCHAR_MAX: '127', UCHAR_MAX: '255', CHAR_MIN: '(-128)', CHAR_MAX: '127',
    SHRT_MIN: '(-32768)', SHRT_MAX: '32767', USHRT_MAX: '65535', INT_MIN: '(-2147483647 - 1)', INT_MAX: '2147483647',
    UINT_MAX: '4294967295U', LONG_MIN: '(-9223372036854775807L - 1)', LONG_MAX: '9223372036854775807L', ULONG_MAX: '18446744073709551615UL',
    LLONG_MIN: '(-9223372036854775807LL - 1)', LLONG_MAX: '9223372036854775807LL', ULLONG_MAX: '18446744073709551615ULL',
  },
  'stdint.h': {
    INT8_MIN: '(-128)', INT8_MAX: '127', UINT8_MAX: '255', INT16_MIN: '(-32768)', INT16_MAX: '32767', UINT16_MAX: '65535',
    INT32_MIN: '(-2147483647 - 1)', INT32_MAX: '2147483647', UINT32_MAX: '4294967295U',
    INT64_MIN: '(-9223372036854775807L - 1)', INT64_MAX: '9223372036854775807L', UINT64_MAX: '18446744073709551615UL', SIZE_MAX: '18446744073709551615UL',
  },
  'stdbool.h': { true: '1', false: '0' },
  'stddef.h': { NULL: '((void *)0)' },
  'stdlib.h': { NULL: '((void *)0)', EXIT_SUCCESS: '0', EXIT_FAILURE: '1', RAND_MAX: '2147483647' },
  'stdio.h': { NULL: '((void *)0)', EOF: '(-1)' },
  'string.h': { NULL: '((void *)0)' },
  'math.h': { M_PI: '3.14159265358979323846' },
  'float.h': { FLT_DIG: '6', DBL_DIG: '15', FLT_MANT_DIG: '24', DBL_MANT_DIG: '53', FLT_MAX: '3.40282346638528859812e+38F', DBL_MAX: '1.79769313486231570815e+308',
    FLT_MIN: '1.17549435082228750797e-38F', DBL_MIN: '2.22507385850720138309e-308', FLT_EPSILON: '1.1920928955078125e-07F', DBL_EPSILON: '2.22044604925031308085e-16',
    LDBL_DIG: '18', LDBL_MANT_DIG: '64', LDBL_MAX: '1.18973149535723176502e+4932L', LDBL_MIN: '3.36210314311209350626e-4932L', LDBL_EPSILON: '1.08420217248550443401e-19L' },
};
// <inttypes.h> includes <stdint.h>; its PRI (printf) and SCN (scanf) macros are the length modifier plus
// conversion for each fixed-width type, as glibc defines them on x86-64 (LP64: 64-bit types are long)
HEADER_MACROS['inttypes.h'] = { ...HEADER_MACROS['stdint.h'] };
for (const [bits, pri, scn] of [['8', '', 'hh'], ['16', '', 'h'], ['32', '', ''], ['64', 'l', 'l'], ['MAX', 'l', 'l'], ['PTR', 'l', 'l']] as const)
  for (const c of 'diouxX') {
    HEADER_MACROS['inttypes.h'][`PRI${c}${bits}`] = `"${pri}${c}"`;
    if (c !== 'X') HEADER_MACROS['inttypes.h'][`SCN${c}${bits}`] = `"${scn}${c}"`;
  }

const PUNCT = [
  '<<=', '>>=', '...', '->', '++', '--', '<<', '>>', '<=', '>=', '==', '!=', '&&', '||',
  '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '##',
  '{', '}', '(', ')', '[', ']', ';', ',', '=', '<', '>', '+', '-', '*', '/', '%', '&', '|', '^', '!', '~', '?', ':', '.', '#',
];

const ESC: Record<string, number> = { n: 10, t: 9, r: 13, '\\': 92, "'": 39, '"': 34, a: 7, b: 8, f: 12, v: 11, '?': 63 };

interface Macro { params: string[] | null; body: Tok[] }
export interface LexResult { toks: Tok[]; includes: string[]; warnings: { line: number; message: string }[]; macros: string[] }

/** the C17 type of an integer constant (6.4.4.1): the first type in the list for its suffix and base that can hold it */
function intConstType(val: bigint, decimal: boolean, suffix: string, line: number, warnings: LexResult['warnings']): CType {
  const suf = suffix.toLowerCase();
  if (!['', 'u', 'l', 'ul', 'lu', 'll', 'ull', 'llu'].includes(suf) || /lL|Ll/.test(suffix)) throw new CompileError(line, `invalid suffix "${suffix}" on integer constant`);
  const u = suf.includes('u'); const longs = suf.replace('u', '').length;
  const fits = (t: CType) => t.k === 'int' && val <= (t.signed ? (1n << BigInt(t.size * 8 - 1)) - 1n : (1n << BigInt(t.size * 8)) - 1n);
  const list: CType[] = [];
  const add = (signed: CType, unsigned: CType) => { if (!u) list.push(signed); if (u || !decimal) list.push(unsigned); };
  if (longs === 0) add(T.int, T.uint);
  if (longs <= 1) add(T.long, T.ulong);
  add(T.llong, T.ullong);
  const t = list.find(fits);
  if (t) return t;
  if (val <= 0xffffffffffffffffn) {
    warnings.push({ line, message: `integer constant ${val} is so large that it is unsigned: it does not fit in long long, so gcc gives it an unsigned type.` });
    return T.ullong;
  }
  throw new CompileError(line, `integer constant ${val} is too large for its type (the widest type, unsigned long long, holds up to 18446744073709551615)`);
}

export function lex(src: string, predefined: Map<string, Macro> = new Map()): LexResult {
  const raw: Tok[] = [];           // tokens before macro expansion; directives become '#define'/'#undef' marker tokens
  const includes: string[] = [];
  const warnings: LexResult['warnings'] = [];
  const defs = new Map<number, { name: string; m: Macro | null }[]>();   // raw index → (re)definitions made there, in order
  const addDef = (at: number, d: { name: string; m: Macro | null }) => { const l = defs.get(at) ?? []; l.push(d); defs.set(at, l); };
  const known = new Map(predefined);                                     // macros defined so far (for #if)
  const cond: { active: boolean; taken: boolean; outer: boolean; line: number }[] = [];
  const active = () => cond.every(c => c.active);
  let i = 0, line = 1;
  const n = src.length;
  const readEscape = (): number => {
    // src[i] is the char after backslash
    const c = src[i];
    if (c === 'x') {
      i++; let h = '';
      while (i < n && /[0-9a-fA-F]/.test(src[i])) h += src[i++];
      if (!h) throw new CompileError(line, '\\x used with no following hex digits');
      return parseInt(h, 16) & 0xff;
    }
    if (/[0-7]/.test(c)) {
      let o = '';
      while (i < n && o.length < 3 && /[0-7]/.test(src[i])) o += src[i++];
      return parseInt(o, 8) & 0xff;
    }
    i++;
    if (c in ESC) return ESC[c];
    throw new CompileError(line, `unknown escape sequence '\\${c}'`);
  };
  const defineMacro = (text: string, at: number) => {
    const d = /^([A-Za-z_]\w*)(\(([^)]*)\))?\s*([\s\S]*)$/.exec(text);
    if (!d) throw new CompileError(line, 'macro names must be identifiers');
    const params = d[2] ? d[3].split(',').map(x => x.trim()).filter(Boolean) : null;
    if (params?.some(x => x === '...')) throw new CompileError(line, 'variadic macros (...) are not supported by the simulator; use Real gcc');
    const body = d[4].trim() ? lex(d[4]).toks.filter(t => t.k !== 'eof').map(t => ({ ...t, line })) : [];
    if (body.some(t => t.k === 'p' && (t.v === '#' || t.v === '##'))) throw new CompileError(line, 'the # and ## macro operators are not supported by the simulator; use Real gcc');
    const m = { params, body };
    addDef(at, { name: d[1], m }); known.set(d[1], m);
  };
  /** #if / #elif: defined(X), integer constants, macros and C operators */
  const evalIf = (text: string): boolean => {
    const repl = text.replace(/\bdefined\s*\(\s*(\w+)\s*\)|\bdefined\s+(\w+)/g, (_, a, b) => known.has(a ?? b) ? '1' : '0');
    const toks = lex(repl).toks.filter(t => t.k !== 'eof');
    let p = 0;
    const val = (t: Tok): bigint => {
      if (t.k === 'num') return t.big!;
      if (t.k === 'char') return BigInt(t.num!);
      if (t.k === 'id' || t.k === 'kw') {
        const m = known.get(t.v);
        if (m && !m.params && m.body.length) { const v = lex(m.body.map(x => x.v).join(' ')).toks; if (v[0].k === 'num' || v[0].k === 'char') return val(v[0]); }
        return 0n;   // an unknown identifier is 0 in #if
      }
      throw new CompileError(line, `token "${t.v}" is not valid in a preprocessor expression`);
    };
    const prim = (): bigint => {
      const t = toks[p++];
      if (!t) throw new CompileError(line, '#if with no expression');
      if (t.v === '(') { const v = expr(0); p++; return v; }
      if (t.v === '!') return prim() ? 0n : 1n;
      if (t.v === '-') return -prim();
      if (t.v === '~') return ~prim();
      return val(t);
    };
    const PR: Record<string, number> = { '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5, '==': 6, '!=': 6, '<': 7, '>': 7, '<=': 7, '>=': 7, '<<': 8, '>>': 8, '+': 9, '-': 9, '*': 10, '/': 10, '%': 10 };
    const expr = (min: number): bigint => {
      let a = prim();
      for (let op = toks[p]?.v; op && PR[op] > min; op = toks[p]?.v) {
        p++; const b = expr(PR[op]);
        const B = (x: boolean) => x ? 1n : 0n;
        switch (op) {
          case '||': a = B(!!a || !!b); break; case '&&': a = B(!!a && !!b); break;
          case '|': a |= b; break; case '^': a ^= b; break; case '&': a &= b; break;
          case '==': a = B(a === b); break; case '!=': a = B(a !== b); break;
          case '<': a = B(a < b); break; case '>': a = B(a > b); break; case '<=': a = B(a <= b); break; case '>=': a = B(a >= b); break;
          case '<<': a <<= b; break; case '>>': a >>= b; break; case '+': a += b; break; case '-': a -= b; break; case '*': a *= b; break;
          case '/': if (!b) throw new CompileError(line, 'division by zero in #if'); a /= b; break;
          case '%': if (!b) throw new CompileError(line, 'division by zero in #if'); a %= b; break;
        }
      }
      return a;
    };
    return expr(0) !== 0n;
  };
  let atLineStart = true;
  while (i < n) {
    const c = src[i];
    if (c === '\n') { line++; i++; atLineStart = true; continue; }
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
    if (c === '\\' && src[i + 1] === '\n') { i += 2; line++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') line++; i++; }
      if (i >= n) throw new CompileError(line, 'unterminated comment');
      i += 2; continue;
    }
    if (c === '#' && atLineStart) {
      // a directive runs to the end of the line; a backslash-newline continues it
      let end = i, text = '';
      const dline = line;
      while (end < n && src[end] !== '\n') { if (src[end] === '\\' && src[end + 1] === '\n') { end += 2; line++; text += ' '; continue; } text += src[end++]; }
      const directive = text.slice(1).replace(/\/\*.*?\*\/|\/\/.*$/g, '').trim();
      const [word] = directive.split(/\s/);
      const rest = directive.slice(word.length).trim();
      i = end;
      if (word === 'ifdef' || word === 'ifndef') { const on = known.has(rest.split(/\s/)[0]) === (word === 'ifdef'); cond.push({ active: on, taken: on, outer: active(), line: dline }); continue; }
      if (word === 'if') { const on = active() && evalIf(rest); cond.push({ active: on, taken: on, outer: active(), line: dline }); continue; }
      if (word === 'elif' || word === 'else') {
        const top = cond[cond.length - 1];
        if (!top) throw new CompileError(dline, `#${word} without #if`);
        const on = !top.taken && (word === 'else' || (top.outer && evalIf(rest)));
        top.active = on; top.taken ||= on; continue;
      }
      if (word === 'endif') { if (!cond.pop()) throw new CompileError(dline, '#endif without #if'); continue; }
      if (!active()) continue;
      const m = /^include\s*([<"])([^>"]+)[>"]/.exec(directive);
      if (m) {
        if (m[1] === '"') throw new CompileError(dline, `#include "${m[2]}": the simulator runs one source file; multi-file programs need Real gcc`);
        includes.push(m[2]);
        for (const [k, v] of Object.entries(HEADER_MACROS[m[2]] ?? {})) if (!known.has(k)) defineMacro(`${k} ${v}`, raw.length);
      } else if (word === 'define') defineMacro(rest, raw.length);
      else if (word === 'undef') { addDef(raw.length, { name: rest, m: null }); known.delete(rest); }
      else if (word === 'error') throw new CompileError(dline, `#error ${rest}`);
      else if (word === 'warning') warnings.push({ line: dline, message: `#warning ${rest}` });
      else if (word !== 'pragma' && word !== '') throw new CompileError(dline, `unsupported preprocessor directive '#${word}'`);
      continue;
    }
    atLineStart = false;
    const start = i;
    if (!active()) {   // skipped by #if: only lines are counted
      if (c === '"' || c === "'") { i++; while (i < n && src[i] !== c && src[i] !== '\n') { if (src[i] === '\\') i++; i++; } i++; continue; }
      i++; continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      if (c === '0' && /[xX]/.test(src[i + 1] ?? '')) {
        i += 2; let s = '';
        while (i < n && /[0-9a-fA-F]/.test(src[i])) s += src[i++];
        if (src[i] === '.' || /[pP]/.test(src[i] ?? '')) throw new CompileError(line, 'hexadecimal floating constants are not supported by the simulator; use Real gcc');
        if (!s) throw new CompileError(line, 'invalid hexadecimal constant');
        let suf = ''; while (i < n && /\w/.test(src[i])) suf += src[i++];
        const big = BigInt('0x' + s);
        raw.push({ k: 'num', v: src.slice(start, i), big, line, pos: start, end: i, t: intConstType(big, false, suf, line, warnings) });
        continue;
      }
      if (c === '0' && /[bB]/.test(src[i + 1] ?? '')) {
        i += 2; let s = '';
        while (i < n && /[01]/.test(src[i])) s += src[i++];
        let suf = ''; while (i < n && /\w/.test(src[i])) suf += src[i++];
        const big = BigInt('0b' + (s || '0'));
        raw.push({ k: 'num', v: src.slice(start, i), big, line, pos: start, end: i, t: intConstType(big, false, suf, line, warnings) });
        continue;
      }
      let s = '';
      while (i < n && /[0-9]/.test(src[i])) s += src[i++];
      let isFloat = false;
      if (src[i] === '.') { isFloat = true; s += src[i++]; while (i < n && /[0-9]/.test(src[i])) s += src[i++]; }
      if (/[eE]/.test(src[i] ?? '') && /[0-9]|[+-][0-9]/.test(src.slice(i + 1, i + 3))) {
        isFloat = true; s += src[i++]; if (/[+-]/.test(src[i])) s += src[i++];
        while (i < n && /[0-9]/.test(src[i])) s += src[i++];
      }
      let suf = ''; while (i < n && /\w/.test(src[i])) suf += src[i++];
      if (isFloat) {
        if (suf && !/^[fFlL]$/.test(suf)) throw new CompileError(line, `invalid suffix "${suf}" on floating constant`);
        const d = parseFloat(s);
        // the L suffix makes a long double: the text is kept and rounded exactly to 64 bits when evaluated
        raw.push({ k: 'fnum', v: src.slice(start, i), fval: /[fF]/.test(suf) ? Math.fround(d) : d, fsize: /[fF]/.test(suf) ? 4 : /[lL]/.test(suf) ? 16 : 8, line, pos: start, end: i });
        continue;
      }
      const decimal = !(s.length > 1 && s[0] === '0');
      if (!decimal && /[89]/.test(s)) throw new CompileError(line, `invalid digit "${s.match(/[89]/)![0]}" in octal constant`);
      const big = decimal ? BigInt(s) : BigInt('0o' + s.slice(1));
      raw.push({ k: 'num', v: src.slice(start, i), big, line, pos: start, end: i, t: intConstType(big, decimal, suf, line, warnings) });
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      while (i < n && /\w/.test(src[i])) i++;
      const word = src.slice(start, i);
      raw.push({ k: KEYWORDS.has(word) ? 'kw' : 'id', v: word, line, pos: start, end: i });
      continue;
    }
    if (c === "'") {
      i++;
      let v: number;
      if (src[i] === '\\') { i++; v = readEscape(); } else { v = src.charCodeAt(i); i++; }
      if (src[i] !== "'") throw new CompileError(line, 'unterminated or multi-character character constant');
      i++;
      raw.push({ k: 'char', v: src.slice(start, i), num: v, line, pos: start, end: i });
      continue;
    }
    if (c === '"') {
      i++; let s = '';
      while (i < n && src[i] !== '"') {
        if (src[i] === '\n') throw new CompileError(line, 'missing terminating " character');
        if (src[i] === '\\') { i++; s += String.fromCharCode(readEscape()); }
        else {
          // the source is UTF-8, as gcc reads it: a non-ASCII character is stored as its UTF-8 bytes (one JS char per byte)
          const cp = src.codePointAt(i)!; const ch = String.fromCodePoint(cp); i += ch.length;
          s += cp < 0x80 ? ch : String.fromCharCode(...new TextEncoder().encode(ch));
        }
      }
      i++;
      raw.push({ k: 'str', v: s, line, pos: start, end: i });
      continue;
    }
    const p = PUNCT.find(p => src.startsWith(p, i));
    if (!p) throw new CompileError(line, `stray '${c}' in program`);
    i += p.length;
    raw.push({ k: 'p', v: p, line, pos: start, end: i });
  }
  if (cond.length) throw new CompileError(cond[cond.length - 1].line, 'unterminated #if (missing #endif)');

  // macro expansion, in order: a definition applies from where it appears
  const macros = new Map(predefined);
  const toks: Tok[] = [];
  const expand = (list: Tok[], at: Tok, hide: Set<string>, out: Tok[]) => {
    for (let k = 0; k < list.length; k++) {
      const t = list[k];
      const m = t.k === 'id' || t.k === 'kw' ? macros.get(t.v) : undefined;
      if (!m || hide.has(t.v)) { out.push({ ...t, line: at.line, pos: at.pos, end: at.end }); continue; }
      if (!m.params) { expand(m.body, at, new Set([...hide, t.v]), out); continue; }
      if (list[k + 1]?.v !== '(') { out.push({ ...t, line: at.line, pos: at.pos, end: at.end }); continue; }
      const { args, next } = collectArgs(list, k + 2, t);
      k = next;
      expand(substitute(m, args, t), at, new Set([...hide, t.v]), out);
    }
  };
  const collectArgs = (list: Tok[], from: number, name: Tok) => {
    const args: Tok[][] = [[]]; let depth = 0, k = from;
    for (; k < list.length; k++) {
      const t = list[k];
      if (t.v === '(' && t.k === 'p') depth++;
      if (t.v === ')' && t.k === 'p') { if (depth === 0) break; depth--; }
      if (t.v === ',' && t.k === 'p' && depth === 0) { args.push([]); continue; }
      args[args.length - 1].push(t);
    }
    if (k >= list.length) throw new CompileError(name.line, `unterminated argument list invoking macro "${name.v}"`);
    return { args: args.length === 1 && !args[0].length ? [] : args, next: k };
  };
  const substitute = (m: Macro, args: Tok[][], name: Tok): Tok[] => {
    if (args.length !== m.params!.length) throw new CompileError(name.line, `macro "${name.v}" requires ${m.params!.length} arguments, but ${args.length} given`);
    return m.body.flatMap(b => { const ix = b.k === 'id' ? m.params!.indexOf(b.v) : -1; return ix >= 0 ? args[ix] : [b]; });
  };
  for (let k = 0; k <= raw.length; k++) {
    for (const d of defs.get(k) ?? []) { if (d.m) macros.set(d.name, d.m); else macros.delete(d.name); }
    if (k === raw.length) break;
    const t = raw[k];
    const m = (t.k === 'id' || t.k === 'kw') ? macros.get(t.v) : undefined;
    if (!m) { toks.push(t); continue; }
    if (m.params) {
      if (raw[k + 1]?.v !== '(') { toks.push(t); continue; }
      const { args, next } = collectArgs(raw, k + 2, t);
      const endTok = raw[next];
      expand(substitute(m, args, t), { ...t, end: endTok.end }, new Set([t.v]), toks);
      k = next;
      continue;
    }
    expand(m.body, t, new Set([t.v]), toks);
  }
  // adjacent string literals are one literal
  for (let k = toks.length - 1; k > 0; k--) if (toks[k].k === 'str' && toks[k - 1].k === 'str') { toks[k - 1] = { ...toks[k - 1], v: toks[k - 1].v + toks[k].v, end: toks[k].end }; toks.splice(k, 1); }
  toks.push({ k: 'eof', v: '<end of file>', line, pos: n, end: n });
  return { toks, includes, warnings, macros: [...macros.keys()] };
}

// ---------------- AST ----------------
export type Expr = { line: number; src: string } & (
  | { e: 'num'; v: bigint; t: CType }
  | { e: 'fnum'; v: number; t: CType; text?: string }
  | { e: 'str'; v: string }
  | { e: 'id'; name: string }
  | { e: 'bin'; op: string; a: Expr; b: Expr }
  | { e: 'un'; op: string; a: Expr }          // - + ! ~ * & pre++ pre--
  | { e: 'post'; op: string; a: Expr }        // post++ post--
  | { e: 'assign'; op: string; a: Expr; b: Expr }
  | { e: 'cond'; c: Expr; a: Expr; b: Expr }
  | { e: 'call'; name: string; args: Expr[] }
  | { e: 'index'; a: Expr; i: Expr }
  | { e: 'cast'; t: CType; a: Expr }
  | { e: 'sizeofT'; t: CType }
  | { e: 'sizeofE'; a: Expr }
  | { e: 'comma'; a: Expr; b: Expr }
  | { e: 'member'; a: Expr; name: string; arrow: boolean }
);

/** `field` is a designator: { .x = 1 } */
export type Init = ({ kind: 'expr'; e: Expr } | { kind: 'list'; items: Init[]; line: number }) & { field?: string };

export type Storage = 'auto' | 'static' | 'extern' | 'register' | 'thread' | 'typedef';
export interface Decl { name: string; t: CType; init?: Init; isStatic: boolean; isConst: boolean; line: number; storage: Storage; isVolatile: boolean }

export type Stmt = { line: number } & (
  | { s: 'expr'; e: Expr }
  | { s: 'decl'; decls: Decl[] }
  | { s: 'block'; body: Stmt[]; endLine: number }
  | { s: 'if'; c: Expr; then: Stmt; else?: Stmt }
  | { s: 'while'; c: Expr; body: Stmt }
  | { s: 'do'; body: Stmt; c: Expr; condLine: number }
  | { s: 'for'; init?: Stmt; c?: Expr; step?: Expr; body: Stmt }
  | { s: 'switch'; c: Expr; body: Stmt }
  | { s: 'case'; v: Expr | null }
  | { s: 'break' }
  | { s: 'continue' }
  | { s: 'return'; e?: Expr }
  | { s: 'empty' }
);

export interface Param { name: string; t: CType }
export interface FuncDef { name: string; ret: CType; params: Param[]; body: Stmt & { s: 'block' } | null; line: number }

export interface Program { funcs: Map<string, FuncDef>; globals: Decl[]; includes: string[]; protos: Set<string>; warnings: { line: number; message: string }[] }

interface Spec { t: CType; isStatic: boolean; isConst: boolean; storage: Storage; isVolatile: boolean }

const TYPE_WORDS = ['int', 'char', 'short', 'long', 'unsigned', 'signed', 'void', 'float', 'double', '_Bool', 'const', 'static', 'volatile',
  'register', 'auto', 'extern', 'restrict', 'inline', '_Thread_local', '_Noreturn', 'struct', 'union', 'enum', 'typedef'];

export function parse(src: string): Program {
  const { toks, includes, warnings } = lex(src);
  let p = 0;
  const peek = (o = 0) => toks[Math.min(p + o, toks.length - 1)];
  const next = () => toks[p++];
  const is = (v: string, o = 0) => { const t = peek(o); return (t.k === 'p' || t.k === 'kw') && t.v === v; };
  const accept = (v: string) => { if (is(v)) { p++; return true; } return false; };
  const expect = (v: string, what?: string): Tok => {
    if (!is(v)) {
      const t = peek();
      const prevTok = toks[p - 1];
      // errors such as missing ';' are reported on the previous token's line, like gcc
      const line = v === ';' && prevTok ? prevTok.line : t.line;
      throw new CompileError(line, `expected '${v}'${what ? ' ' + what : ''} before '${t.v}'`);
    }
    return next();
  };
  const srcOf = (a: number, b: number) => src.slice(toks[a].pos, toks[Math.max(a, b - 1)].end);
  // names declared with typedef, and struct types by tag (one scope for the whole file)
  const userTypedefs = new Map<string, CType>();
  const tags = new Map<string, CType & { k: 'struct' }>();
  const enumTags = new Map<string, CType>();
  /** struct, union and enum tags share one namespace (C17 6.2.3) */
  const tagKind = new Map<string, 'struct' | 'union' | 'enum'>();
  const claimTag = (tag: string, kind: 'struct' | 'union' | 'enum', line: number) => {
    const k = tagKind.get(tag);
    if (k && k !== kind) throw new CompileError(line, `'${tag}' defined as wrong kind of tag (it is already a ${k} tag)`);
    tagKind.set(tag, kind);
  };
  /** enumeration constants: names that stand for int values */
  const enumConsts = new Map<string, bigint>();
  const isTypedefName = (v: string) => v in TYPEDEFS || userTypedefs.has(v);

  const isTypeStart = (o = 0) => {
    const t = peek(o);
    if (t.k === 'kw') {
      return TYPE_WORDS.includes(t.v);
    }
    return t.k === 'id' && isTypedefName(t.v);
  };

  const parseSpec = (): Spec => {
    let isConst = false, isVolatile = false, unsigned: boolean | null = null, storage: Storage = 'auto';
    let base: string | null = null; let longs = 0; let td: CType | null = null;
    const line = peek().line;
    while (isTypeStartSilent()) {
      const t = next();
      const setStorage = (s: Storage) => {
        const was = storage as Storage;
        if (was === 'auto') { storage = s; return; }
        // _Thread_local may be combined with static or extern; no other pair is allowed
        const pair = new Set([was, s]);
        if (pair.size === 2 && pair.has('thread') && (pair.has('static') || pair.has('extern'))) { storage = 'thread'; return; }
        throw new CompileError(t.line, 'multiple storage classes in declaration specifiers');
      };
      switch (t.v) {
        case 'static': setStorage('static'); break;
        case 'extern': setStorage('extern'); break;
        case 'register': setStorage('register'); break;
        case 'typedef': setStorage('typedef'); break;
        case 'struct': case 'union': if (td || base) throw new CompileError(t.line, 'two or more data types in declaration specifiers'); td = parseStruct(t.line, t.v === 'union'); break;
        case 'enum': if (td || base) throw new CompileError(t.line, 'two or more data types in declaration specifiers'); td = parseEnum(t.line); break;
        case '_Thread_local': setStorage('thread'); break;
        case 'auto': break;
        case 'const': isConst = true; break;
        case 'volatile': isVolatile = true; break;
        case 'restrict': throw new CompileError(t.line, "'restrict' qualifies a pointer: write it after the '*', as in int *restrict p");
        case 'inline': case '_Noreturn': break;
        case 'unsigned': case 'signed':
          if (unsigned !== null) throw new CompileError(t.line, 'both signed and unsigned (or one of them twice) in declaration specifiers');
          unsigned = t.v === 'unsigned'; break;
        case 'long': if (++longs > 2) throw new CompileError(t.line, "'long long long' is too long for GCC"); break;
        case 'int': case 'char': case 'short': case 'void': case 'float': case 'double': case '_Bool':
          if (base && !(base === 'short' && t.v === 'int') && !(base === 'int' && t.v === 'short')) throw new CompileError(t.line, `two or more data types in declaration specifiers`);
          if (base !== 'short') base = t.v; break;
        default: if (td || base) throw new CompileError(t.line, `two or more data types in declaration specifiers`); td = TYPEDEFS[t.v] ?? userTypedefs.get(t.v)!;
      }
    }
    let ty: CType;
    const bad = (what: string) => { throw new CompileError(line, `'${what}' is not a valid type`); };
    if (td) { if (unsigned !== null || longs) bad(`${unsigned === null ? '' : unsigned ? 'unsigned ' : 'signed '}${'long '.repeat(longs)}${typeName(td)}`); ty = td; }
    else if (base === 'void') { if (unsigned !== null || longs) bad('signed/unsigned/long void'); ty = T.void; }
    else if (base === 'float') { if (unsigned !== null || longs) bad(`${unsigned ? 'unsigned' : longs ? 'long' : 'signed'} float`); ty = T.float; }
    else if (base === 'double') {
      if (unsigned !== null || longs > 1) bad('signed/unsigned double');
      ty = longs ? T.ldouble : T.double;
    }
    else if (base === '_Bool') { if (unsigned !== null || longs) bad('signed/unsigned _Bool'); ty = T.bool; }
    else if (base === 'char') { if (longs) bad('long char'); ty = unsigned ? T.uchar : unsigned === false ? T.schar : T.char; }
    else if (base === 'short') { if (longs) bad('long short'); ty = unsigned ? T.ushort : T.short; }
    else if (longs === 2) ty = unsigned ? T.ullong : T.llong;
    else if (longs === 1) ty = unsigned ? T.ulong : T.long;
    else if (base === 'int' || unsigned !== null) ty = unsigned ? T.uint : T.int;
    else throw new CompileError(line, 'expected a type');
    return { t: ty, isStatic: (storage as Storage) === 'static' || (storage as Storage) === 'thread', isConst, storage, isVolatile };
  };
  function isTypeStartSilent() {
    const t = peek();
    if (t.k === 'kw') return TYPE_WORDS.includes(t.v);
    return t.k === 'id' && isTypedefName(t.v);
  }

  /** enum tag? { A, B = 5, C }  or  enum tag — the 'enum' keyword has been read */
  function parseEnum(line: number): CType {
    const tag = peek().k === 'id' ? next().v : '';
    if (tag) claimTag(tag, 'enum', line);
    if (!is('{')) {
      if (!tag) throw new CompileError(line, "expected '{' or a tag name after 'enum'");
      const et = enumTags.get(tag);
      if (!et) throw new CompileError(line, `'enum ${tag}' is used before it is defined (ISO C has no forward declarations of enum types)`);
      return et;
    }
    next();
    if (tag && enumTags.has(tag)) throw new CompileError(line, `redeclaration of 'enum ${tag}'`);
    const list: [string, bigint][] = [];
    let nextVal = 0n;
    while (!accept('}')) {
      const nt = next();
      if (nt.k !== 'id') throw new CompileError(nt.line, `expected an enumerator name before '${nt.v}'`);
      if (enumConsts.has(nt.v) || userTypedefs.has(nt.v)) throw new CompileError(nt.line, `redeclaration of enumerator '${nt.v}'`);
      if (accept('=')) nextVal = constEval(parseCond());
      if (nextVal < -(1n << 31n) || nextVal > (1n << 31n) - 1n) throw new CompileError(nt.line, `enumerator value for '${nt.v}' is not an integer constant expression in the range of int`);
      list.push([nt.v, nextVal]); enumConsts.set(nt.v, nextVal);
      nextVal++;
      if (!accept(',')) { expect('}', 'at end of enumerator list'); break; }
    }
    if (!list.length) throw new CompileError(line, 'an enum needs at least one enumerator');
    // gcc: the underlying type is unsigned int when no enumerator is negative, int otherwise
    const et: CType = { k: 'int', size: 4, signed: list.some(([, v]) => v < 0n), name: `enum ${tag || '<anonymous>'}`, enumerators: list };
    if (tag) enumTags.set(tag, et);
    return et;
  }
  /** struct|union tag? { members }  or  struct|union tag — the keyword has been read */
  function parseStruct(line: number, isUnion = false): CType {
    const kw = isUnion ? 'union' : 'struct';
    const tag = peek().k === 'id' ? next().v : '';
    if (tag) claimTag(tag, kw, line);
    if (!is('{')) {
      if (!tag) throw new CompileError(line, `expected '{' or a tag name after '${kw}'`);
      let st = tags.get(tag);
      if (!st) { st = { k: 'struct', tag, fields: [], size: 0, align: 1, complete: false, union: isUnion }; tags.set(tag, st); }   // declared now, defined later
      return st;
    }
    next();
    let st = tag ? tags.get(tag) : undefined;
    if (st?.complete) throw new CompileError(line, `redefinition of '${kw} ${tag}'`);
    if (!st) { st = { k: 'struct', tag, fields: [], size: 0, align: 1, complete: false, union: isUnion }; if (tag) tags.set(tag, st); }
    const fields: { name: string; t: CType; line: number }[] = [];
    while (!accept('}')) {
      if (peek().k === 'eof') throw new CompileError(peek().line, "expected '}' at end of struct");
      if (!isTypeStart()) throw new CompileError(peek().line, `expected a member declaration before '${peek().v}'`);
      const spec = parseSpec();
      if (spec.storage !== 'auto') throw new CompileError(peek().line, 'a struct member cannot have a storage class');
      if (accept(';')) throw new CompileError(peek().line, 'anonymous struct members are not supported by the simulator; give the member a name');
      do {
        const d = parseDeclarator(spec.t);
        if (is(':')) throw new CompileError(d.line, 'bit-fields are not supported by the Simulated mode yet: use Real gcc, which shows the real bit allocation');
        if (d.unsized) throw new CompileError(d.line, `flexible array member '${d.name}' is not supported by the simulator`);
        if (d.t.k === 'void') throw new CompileError(d.line, `member '${d.name}' declared void`);
        if (d.t.k === 'struct' && !d.t.complete) throw new CompileError(d.line, `member '${d.name}' has incomplete type '${typeName(d.t)}'${d.t === st ? ` (a ${kw} cannot contain itself; use a pointer: ${kw} ${tag} *${d.name})` : ''}`);
        if (fields.some(f => f.name === d.name)) throw new CompileError(d.line, `duplicate member '${d.name}'`);
        fields.push({ name: d.name, t: d.t, line: d.line });
      } while (accept(','));
      expect(';', 'at end of member declaration');
    }
    if (!fields.length) throw new CompileError(line, `${kw} has no members (an empty ${kw} is a GNU extension)`);
    // x86-64 System V layout: each member at the next multiple of its alignment; the size is rounded up to the
    // largest member alignment so that arrays of the struct keep every element aligned
    let off = 0, align = 1;
    // a union's members all start at offset 0 and share the same bytes; its size is the largest member's
    st.fields = fields.map(f => { const a = alignOf(f.t); align = Math.max(align, a); if (isUnion) { off = Math.max(off, sizeOf(f.t)); return { name: f.name, t: f.t, offset: 0 }; } off = Math.ceil(off / a) * a; const sf = { name: f.name, t: f.t, offset: off }; off += sizeOf(f.t); return sf; });
    st.size = Math.ceil(off / align) * align; st.align = align; st.complete = true;
    return st;
  }
  /** after the specifiers of a declaration: nothing (struct definition only), typedef names, or objects */
  function declarations(spec: Spec): Decl[] {
    if (accept(';')) {
      if (spec.t.k !== 'struct' && !(spec.t.k === 'int' && spec.t.enumerators)) throw new CompileError(toks[p - 1].line, 'declaration does not declare anything');
      return [];
    }
    if (spec.storage === 'typedef') {
      do {
        const d = parseDeclarator(spec.t);
        if (is('(')) throw new CompileError(d.line, 'typedefs of function types are not supported by the simulator');
        const old = userTypedefs.get(d.name);
        if (old && old !== d.t && typeName(old) !== typeName(d.t)) throw new CompileError(d.line, `conflicting types for '${d.name}'`);
        userTypedefs.set(d.name, d.t);
      } while (accept(','));
      expect(';', 'after typedef');
      return [];
    }
    return finishDecls(spec, parseDeclarator(spec.t));
  }

  // declarator: '*'* ident ('[' N? ']')*
  // ptrConst: the outermost pointer itself is const (char *const p). Its absence for a pointer
  // means a leading `const` applied to the pointed-to type, so the pointer variable stays modifiable.
  const parseDeclarator = (base: CType, allowNoName = false): { name: string; t: CType; line: number; unsized: boolean; ptrConst?: boolean } => {
    let t = base; let ptrConst = false;
    while (accept('*')) { t = { k: 'ptr', to: t }; ptrConst = false; for (;;) { if (accept('const')) ptrConst = true; else if (!accept('restrict') && !accept('volatile')) break; } }
    const nameTok = peek();
    let name = '';
    if (nameTok.k === 'id') { name = next().v; }
    else if (!allowNoName) throw new CompileError(nameTok.line, `expected identifier before '${nameTok.v}'`);
    const dims: (number | null)[] = [];
    while (accept('[')) {
      if (accept(']')) { dims.push(null); continue; }
      const e = parseCond();
      const v = Number(constEval(e));
      if (v <= 0) throw new CompileError(e.line, `size of array '${name}' must be positive`);
      dims.push(v);
      expect(']');
    }
    let unsized = false;
    for (let d = dims.length - 1; d >= 0; d--) {
      if (dims[d] === null) { unsized = true; t = { k: 'arr', of: t, len: 0 }; }
      else t = { k: 'arr', of: t, len: dims[d] as number };
    }
    return { name, t, line: nameTok.line, unsized, ptrConst };
  };

  const constEval = (e: Expr): bigint => {
    switch (e.e) {
      case 'num': return e.v;
      case 'un': if (e.op === '-') return -constEval(e.a); if (e.op === '+') return constEval(e.a); if (e.op === '~') return ~constEval(e.a); if (e.op === '!') return constEval(e.a) ? 0n : 1n; break;
      case 'sizeofT': return BigInt(sizeOf(e.t));
      case 'cast': if (e.t.k === 'int') return constEval(e.a); break;
      case 'cond': return constEval(e.c) ? constEval(e.a) : constEval(e.b);
      case 'bin': {
        const a = constEval(e.a), b = constEval(e.b);
        const B = (x: boolean) => x ? 1n : 0n;
        switch (e.op) {
          case '+': return a + b; case '-': return a - b; case '*': return a * b; case '/': if (b) return a / b; break; case '%': if (b) return a % b; break;
          case '<<': return a << b; case '>>': return a >> b; case '&': return a & b; case '|': return a | b; case '^': return a ^ b;
          case '==': return B(a === b); case '!=': return B(a !== b); case '<': return B(a < b); case '>': return B(a > b); case '<=': return B(a <= b); case '>=': return B(a >= b);
          case '&&': return B(!!a && !!b); case '||': return B(!!a || !!b);
        }
      }
    }
    throw new CompileError(e.line, `'${e.src}' is not an integer constant expression (an array size or enumerator value must be computable by the compiler)`);
  };

  const parseInit = (): Init => {
    if (is('{')) {
      const line = next().line; const items: Init[] = [];
      while (!is('}')) {
        if (is('[')) throw new CompileError(peek().line, 'array designators ([i] = …) are not supported by the simulator');
        if (is('.') && peek(1).k === 'id') {
          next(); const field = next().v; expect('=', 'after the designator');
          items.push({ ...parseInit(), field });
        } else items.push(parseInit());
        if (!accept(',')) break;
      }
      expect('}');
      return { kind: 'list', items, line };
    }
    return { kind: 'expr', e: parseAssign() };
  };

  const finishDecls = (spec: Spec, first: { name: string; t: CType; line: number; unsized: boolean; ptrConst?: boolean }): Decl[] => {
    const decls: Decl[] = [];
    let d = first;
    for (;;) {
      if (d.t.k === 'void') throw new CompileError(d.line, `variable '${d.name}' declared void`);
      if (enumConsts.has(d.name)) throw new CompileError(d.line, `'${d.name}' redeclared as different kind of symbol (it is an enumeration constant)`);
      const inner = (t: CType): CType => t.k === 'arr' ? inner(t.of) : t;
      if (inner(d.t).k === 'struct' && !(inner(d.t) as { complete: boolean }).complete && spec.storage !== 'extern') throw new CompileError(d.line, `storage size of '${d.name}' isn't known (${typeName(inner(d.t))} is declared but not defined)`);
      const decl: Decl = { name: d.name, t: d.t, isStatic: spec.isStatic, isConst: d.t.k === 'ptr' ? !!d.ptrConst : spec.isConst, line: d.line, storage: spec.storage, isVolatile: spec.isVolatile };
      if (spec.storage === 'extern' && is('=')) throw new CompileError(d.line, `'${d.name}' is declared extern and initialized: an extern declaration refers to a definition elsewhere`);
      if (accept('=')) decl.init = parseInit();
      if (d.unsized && d.t.k === 'arr') {
        if (!decl.init) throw new CompileError(d.line, `array size missing in '${d.name}'`);
        const len = decl.init.kind === 'list' ? decl.init.items.length
          : decl.init.e.e === 'str' ? decl.init.e.v.length + 1 : 0;
        if (!len) throw new CompileError(d.line, `invalid initializer for array '${d.name}'`);
        decl.t = { k: 'arr', of: d.t.of, len };
      }
      decls.push(decl);
      if (!accept(',')) break;
      d = parseDeclarator(spec.t);
    }
    expect(';', 'after declaration');
    return decls;
  };

  // ---------- expressions ----------
  const mk = (start: number, node: any): Expr => ({ line: toks[start].line, src: srcOf(start, p), ...node });

  function parseExpr(): Expr {
    const s = p; let e = parseAssign();
    while (accept(',')) { const b = parseAssign(); e = mk(s, { e: 'comma', a: e, b }); }
    return e;
  }
  function parseAssign(): Expr {
    const s = p;
    const lhs = parseCond();
    const t = peek();
    if (t.k === 'p' && ['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>='].includes(t.v)) {
      next();
      const rhs = parseAssign();
      return mk(s, { e: 'assign', op: t.v, a: lhs, b: rhs });
    }
    return lhs;
  }
  function parseCond(): Expr {
    const s = p;
    const c = parseBin(0);
    if (accept('?')) {
      const a = parseExpr(); expect(':'); const b = parseCond();
      return mk(s, { e: 'cond', c, a, b });
    }
    return c;
  }
  const PREC: string[][] = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
  function parseBin(level: number): Expr {
    if (level >= PREC.length) return parseUnary();
    const s = p;
    let e = parseBin(level + 1);
    for (;;) {
      const t = peek();
      if (t.k === 'p' && PREC[level].includes(t.v)) {
        next(); const b = parseBin(level + 1);
        e = mk(s, { e: 'bin', op: t.v, a: e, b });
      } else return e;
    }
  }
  function parseUnary(): Expr {
    const s = p; const t = peek();
    if (t.k === 'p' && ['-', '+', '!', '~', '*', '&'].includes(t.v)) { next(); const a = parseUnary(); return mk(s, { e: 'un', op: t.v, a }); }
    if (t.k === 'p' && (t.v === '++' || t.v === '--')) { next(); const a = parseUnary(); return mk(s, { e: 'un', op: 'pre' + t.v, a }); }
    if (t.k === 'kw' && t.v === 'sizeof') {
      next();
      if (is('(') && isTypeStart(1)) {
        next(); const spec = parseSpec(); const d = parseDeclarator(spec.t, true); expect(')');
        return mk(s, { e: 'sizeofT', t: d.t });
      }
      const a = parseUnary();
      return mk(s, { e: 'sizeofE', a });
    }
    if (t.k === 'kw' && t.v === '_Alignof') {
      // C11 _Alignof(type): an integer constant of type size_t
      next();
      if (!(is('(') && isTypeStart(1))) throw new CompileError(t.line, "_Alignof needs a type name in parentheses, such as _Alignof(double)");
      next(); const spec = parseSpec(); const d = parseDeclarator(spec.t, true); expect(')');
      return mk(s, { e: 'num', v: BigInt(alignOf(d.t)), t: T.ulong });
    }
    if (is('(') && isTypeStart(1)) {
      next(); const spec = parseSpec(); const d = parseDeclarator(spec.t, true); expect(')');
      const a = parseUnary();
      return mk(s, { e: 'cast', t: d.t, a });
    }
    return parsePostfix();
  }
  function parsePostfix(): Expr {
    const s = p;
    let e = parsePrimary();
    for (;;) {
      if (is('[')) { next(); const i = parseExpr(); expect(']'); e = mk(s, { e: 'index', a: e, i }); }
      else if (is('++') || is('--')) { const op = next().v; e = mk(s, { e: 'post', op, a: e }); }
      else if (is('(')) {
        if (e.e !== 'id') throw new CompileError(e.line, 'calling through function pointers is taught in Module 7');
        next(); const args: Expr[] = [];
        if (!is(')')) { do { args.push(parseAssign()); } while (accept(',')); }
        expect(')');
        e = mk(s, { e: 'call', name: e.name, args });
      } else if (is('.') || is('->')) {
        const arrow = next().v === '->';
        const nameTok = next();
        if (nameTok.k !== 'id') throw new CompileError(nameTok.line, `expected a member name after '${arrow ? '->' : '.'}'`);
        e = mk(s, { e: 'member', a: e, name: nameTok.v, arrow });
      } else return e;
    }
  }
  function parsePrimary(): Expr {
    const s = p; const t = next();
    switch (t.k) {
      case 'num': return mk(s, { e: 'num', v: t.big, t: t.t });
      case 'fnum': return mk(s, t.fsize === 16 ? { e: 'fnum', v: t.fval!, t: T.ldouble, text: t.v.replace(/[lL]$/, '') } : { e: 'fnum', v: t.fval!, t: t.fsize === 4 ? T.float : T.double });
      case 'char': return mk(s, { e: 'num', v: BigInt(t.num! > 127 ? t.num! - 256 : t.num!), t: T.int }); // character constants have type int (char is signed on x86-64)
      case 'str': return mk(s, { e: 'str', v: t.v });
      case 'id': {
        const ec = enumConsts.get(t.v);
        // an enumeration constant is an int constant (C17 6.4.4.3)
        if (ec !== undefined) return mk(s, { e: 'num', v: ec, t: T.int });
        return mk(s, { e: 'id', name: t.v });
      }
      case 'p':
        if (t.v === '(') { const e = parseExpr(); expect(')'); return { ...e, src: srcOf(s, p) }; }
    }
    throw new CompileError(t.line, `expected expression before '${t.v}'`);
  }

  // ---------- statements ----------
  function parseStmt(): Stmt {
    const t = peek(); const line = t.line;
    if (t.k === 'kw') {
      switch (t.v) {
        case 'if': {
          next(); expect('('); const c = parseExpr(); expect(')');
          const then = parseStmt(); let els: Stmt | undefined;
          if (accept('else')) els = parseStmt();
          return { line, s: 'if', c, then, else: els };
        }
        case 'while': { next(); expect('('); const c = parseExpr(); expect(')'); return { line, s: 'while', c, body: parseStmt() }; }
        case 'do': {
          next(); const body = parseStmt(); const wl = peek().line; expect('while'); expect('(');
          const c = parseExpr(); expect(')'); expect(';');
          return { line, s: 'do', body, c, condLine: wl };
        }
        case 'for': {
          next(); expect('(');
          let init: Stmt | undefined;
          if (accept(';')) init = undefined;
          else if (isTypeStart()) { const spec = parseSpec(); init = { line, s: 'decl', decls: declarations(spec) }; }
          else { init = { line, s: 'expr', e: parseExpr() }; expect(';'); }
          const c = is(';') ? undefined : parseExpr(); expect(';');
          const step = is(')') ? undefined : parseExpr(); expect(')');
          return { line, s: 'for', init, c, step, body: parseStmt() };
        }
        case 'switch': { next(); expect('('); const c = parseExpr(); expect(')'); return { line, s: 'switch', c, body: parseStmt() }; }
        case 'case': { next(); const v = parseCond(); expect(':'); return { line, s: 'case', v }; }
        case 'default': { next(); expect(':'); return { line, s: 'case', v: null }; }
        case 'break': next(); expect(';'); return { line, s: 'break' };
        case 'continue': next(); expect(';'); return { line, s: 'continue' };
        case 'return': { next(); const e = is(';') ? undefined : parseExpr(); expect(';'); return { line, s: 'return', e }; }
        case 'goto': throw new CompileError(line, "'goto' is not executed by the Simulated mode yet: switch to Real gcc to run it");
        case '_Static_assert': throw new CompileError(line, "'_Static_assert' is not supported by the Simulated mode yet: use Real gcc");
      }
      if (isTypeStart()) {
        const spec = parseSpec();
        return { line, s: 'decl', decls: declarations(spec) };
      }
    }
    if (t.k === 'id' && isTypedefName(t.v) && !(peek(1).k === 'p' && ['=', '(', '[', '.', '->', '++', '--', '+=', '-=', ';', ','].includes(peek(1).v))) {
      const spec = parseSpec();
      return { line, s: 'decl', decls: declarations(spec) };
    }
    if (is('{')) return parseBlock();
    if (accept(';')) return { line, s: 'empty' };
    const e = parseExpr(); expect(';');
    return { line, s: 'expr', e };
  }
  function parseBlock(): Stmt & { s: 'block' } {
    const line = expect('{').line; const body: Stmt[] = [];
    while (!is('}')) {
      if (peek().k === 'eof') throw new CompileError(peek().line, "expected '}' at end of input");
      body.push(parseStmt());
    }
    const endLine = next().line;
    return { line, s: 'block', body, endLine };
  }

  // ---------- top level ----------
  const funcs = new Map<string, FuncDef>(); const globals: Decl[] = []; const protos = new Set<string>();
  while (peek().k !== 'eof') {
    if (!isTypeStart()) throw new CompileError(peek().line, `expected a declaration or function definition before '${peek().v}'`);
    const spec = parseSpec();
    if (spec.storage === 'typedef' || is(';')) { declarations(spec); continue; }
    const d = parseDeclarator(spec.t);
    if (is('(')) {
      next(); const params: Param[] = [];
      if (is('void') && peek(1).v === ')') next();
      else if (!is(')')) {
        do {
          const ps = parseSpec(); const pd = parseDeclarator(ps.t, true);
          let pt = pd.t; if (pt.k === 'arr') pt = { k: 'ptr', to: pt.of }; // array parameters adjust to pointers
          params.push({ name: pd.name, t: pt });
        } while (accept(','));
      }
      expect(')');
      if (accept(';')) { protos.add(d.name); continue; }
      const body = parseBlock();
      if (funcs.has(d.name)) throw new CompileError(d.line, `redefinition of '${d.name}'`);
      funcs.set(d.name, { name: d.name, ret: d.t, params, body, line: d.line });
    } else {
      globals.push(...finishDecls(spec, d));
    }
  }
  if (!funcs.has('main')) throw new CompileError(1, "undefined reference to 'main' (every C program needs a main function)");
  return { funcs, globals, includes, protos, warnings };
}
