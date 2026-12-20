// Lexer + recursive-descent parser for the teaching subset of C.
import { CType, T } from './types';

export class CompileError extends Error {
  constructor(public line: number, message: string) { super(message); }
}

type TokKind = 'num' | 'char' | 'str' | 'id' | 'kw' | 'p' | 'eof';
export interface Tok { k: TokKind; v: string; num?: number; line: number; pos: number; end: number }

const KEYWORDS = new Set([
  'int', 'char', 'short', 'long', 'unsigned', 'signed', 'void', 'const', 'static', 'volatile',
  'register', 'auto', 'extern', 'if', 'else', 'while', 'do', 'for', 'return', 'break', 'continue',
  'switch', 'case', 'default', 'sizeof', 'float', 'double', 'struct', 'union', 'enum', 'typedef', 'goto',
]);

// fixed-width / standard typedefs the simulator understands
export const TYPEDEFS: Record<string, CType> = {
  int8_t: { k: 'int', size: 1, signed: true, name: 'int8_t' },
  uint8_t: { k: 'int', size: 1, signed: false, name: 'uint8_t' },
  int16_t: { k: 'int', size: 2, signed: true, name: 'int16_t' },
  uint16_t: { k: 'int', size: 2, signed: false, name: 'uint16_t' },
  int32_t: { k: 'int', size: 4, signed: true, name: 'int32_t' },
  uint32_t: { k: 'int', size: 4, signed: false, name: 'uint32_t' },
  int64_t: { k: 'int', size: 8, signed: true, name: 'int64_t' },
  uint64_t: { k: 'int', size: 8, signed: false, name: 'uint64_t' },
  size_t: { k: 'int', size: 8, signed: false, name: 'size_t' },
  bool: { k: 'int', size: 1, signed: false, name: 'bool' },
};

const PUNCT = [
  '<<=', '>>=', '...', '->', '++', '--', '<<', '>>', '<=', '>=', '==', '!=', '&&', '||',
  '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=',
  '{', '}', '(', ')', '[', ']', ';', ',', '=', '<', '>', '+', '-', '*', '/', '%', '&', '|', '^', '!', '~', '?', ':', '.',
];

const ESC: Record<string, number> = { n: 10, t: 9, r: 13, '0': 0, '\\': 92, "'": 39, '"': 34, a: 7, b: 8, f: 12, v: 11, '?': 63 };

export interface LexResult { toks: Tok[]; includes: string[] }

export function lex(src: string): LexResult {
  const toks: Tok[] = [];
  const includes: string[] = [];
  const macros = new Map<string, Tok[]>();
  let i = 0, line = 1;
  const n = src.length;
  const readEscape = (): number => {
    // src[i] is the char after backslash
    const c = src[i];
    if (c === 'x') {
      i++; let h = '';
      while (i < n && /[0-9a-fA-F]/.test(src[i])) h += src[i++];
      return parseInt(h || '0', 16) & 0xff;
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
  let atLineStart = true;
  while (i < n) {
    const c = src[i];
    if (c === '\n') { line++; i++; atLineStart = true; continue; }
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') line++; i++; }
      if (i >= n) throw new CompileError(line, 'unterminated comment');
      i += 2; continue;
    }
    if (c === '#' && atLineStart) {
      let end = i; while (end < n && src[end] !== '\n') end++;
      const directive = src.slice(i + 1, end).trim();
      const m = /^include\s*[<"]([^>"]+)[>"]/.exec(directive);
      const d = /^define\s+([A-Za-z_]\w*)(\(?)\s*(.*)$/.exec(directive);
      if (m) includes.push(m[1]);
      else if (d) {
        if (d[2]) throw new CompileError(line, 'function-like macros are not supported by the simulator yet (Module 4)');
        const body = lex(d[3]).toks.filter(t => t.k !== 'eof').map(t => ({ ...t, line }));
        macros.set(d[1], body);
      } else if (!/^(pragma|ifndef|ifdef|endif|if|else|undef)/.test(directive)) {
        throw new CompileError(line, `unsupported preprocessor directive '#${directive.split(/\s/)[0]}'`);
      }
      i = end; continue;
    }
    atLineStart = false;
    const start = i;
    if (/[0-9]/.test(c)) {
      let s = '';
      let val: number;
      if (c === '0' && (src[i + 1] === 'x' || src[i + 1] === 'X')) {
        i += 2; while (i < n && /[0-9a-fA-F]/.test(src[i])) s += src[i++];
        val = parseInt(s, 16);
      } else if (c === '0' && (src[i + 1] === 'b' || src[i + 1] === 'B')) {
        i += 2; while (i < n && /[01]/.test(src[i])) s += src[i++];
        val = parseInt(s, 2);
      } else {
        while (i < n && /[0-9.]/.test(src[i])) s += src[i++];
        if (s.includes('.')) throw new CompileError(line, 'floating-point numbers are not supported by the simulator yet (Module 1 explains IEEE 754 interactively)');
        val = s.length > 1 && s[0] === '0' ? parseInt(s, 8) : parseInt(s, 10);
      }
      let suf = '';
      while (i < n && /[uUlL]/.test(src[i])) suf += src[i++];
      toks.push({ k: 'num', v: src.slice(start, i), num: val, line, pos: start, end: i });
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      while (i < n && /\w/.test(src[i])) i++;
      const word = src.slice(start, i);
      const mac = macros.get(word);
      if (mac) { for (const t of mac) toks.push({ ...t, line, pos: start, end: i }); continue; }
      toks.push({ k: KEYWORDS.has(word) ? 'kw' : 'id', v: word, line, pos: start, end: i });
      continue;
    }
    if (c === "'") {
      i++;
      let v: number;
      if (src[i] === '\\') { i++; v = readEscape(); } else { v = src.charCodeAt(i); i++; }
      if (src[i] !== "'") throw new CompileError(line, 'unterminated or multi-character character constant');
      i++;
      toks.push({ k: 'char', v: src.slice(start, i), num: v, line, pos: start, end: i });
      continue;
    }
    if (c === '"') {
      i++; let s = '';
      while (i < n && src[i] !== '"') {
        if (src[i] === '\n') throw new CompileError(line, 'missing terminating " character');
        if (src[i] === '\\') { i++; s += String.fromCharCode(readEscape()); }
        else s += src[i++];
      }
      i++;
      const prev = toks[toks.length - 1];
      if (prev && prev.k === 'str') { prev.v += s; prev.end = i; } // adjacent literal concatenation
      else toks.push({ k: 'str', v: s, line, pos: start, end: i });
      continue;
    }
    const p = PUNCT.find(p => src.startsWith(p, i));
    if (!p) throw new CompileError(line, `stray '${c}' in program`);
    i += p.length;
    toks.push({ k: 'p', v: p, line, pos: start, end: i });
  }
  toks.push({ k: 'eof', v: '<end of file>', line, pos: n, end: n });
  return { toks, includes };
}

// ---------------- AST ----------------
export type Expr = { line: number; src: string } & (
  | { e: 'num'; v: number; t: CType }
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
);

export type Init = { kind: 'expr'; e: Expr } | { kind: 'list'; items: Init[]; line: number };

export interface Decl { name: string; t: CType; init?: Init; isStatic: boolean; isConst: boolean; line: number }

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

export interface Program { funcs: Map<string, FuncDef>; globals: Decl[]; includes: string[]; protos: Set<string> }

interface Spec { t: CType; isStatic: boolean; isConst: boolean }

export function parse(src: string): Program {
  const { toks, includes } = lex(src);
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

  const isTypeStart = (o = 0) => {
    const t = peek(o);
    if (t.k === 'kw') {
      if (['struct', 'union', 'enum', 'typedef', 'float', 'double'].includes(t.v)) {
        throw new CompileError(t.line, `'${t.v}' is taught in a later lesson and is not supported by this simulator stage yet`);
      }
      return ['int', 'char', 'short', 'long', 'unsigned', 'signed', 'void', 'const', 'static', 'volatile', 'register', 'auto', 'extern'].includes(t.v);
    }
    return t.k === 'id' && t.v in TYPEDEFS;
  };

  const parseSpec = (): Spec => {
    let isStatic = false, isConst = false, unsigned: boolean | null = null;
    let base: string | null = null; let longs = 0; let td: CType | null = null;
    const line = peek().line;
    while (isTypeStartSilent()) {
      const t = next();
      switch (t.v) {
        case 'static': isStatic = true; break;
        case 'const': isConst = true; break;
        case 'volatile': case 'register': case 'auto': case 'extern': break;
        case 'unsigned': unsigned = true; break;
        case 'signed': unsigned = false; break;
        case 'long': longs++; break;
        case 'int': case 'char': case 'short': case 'void':
          if (base) throw new CompileError(t.line, `two or more data types in declaration specifiers`);
          base = t.v; break;
        default: td = TYPEDEFS[t.v];
      }
    }
    let ty: CType;
    if (td) ty = td;
    else if (base === 'void') ty = T.void;
    else if (base === 'char') ty = unsigned ? T.uchar : (unsigned === false ? { k: 'int', size: 1, signed: true, name: 'signed char' } : T.char);
    else if (base === 'short') ty = unsigned ? T.ushort : T.short;
    else if (longs > 0) ty = unsigned ? { ...T.ulong, name: longs > 1 ? 'unsigned long long' : 'unsigned long' } as CType : { ...T.long, name: longs > 1 ? 'long long' : 'long' } as CType;
    else if (base === 'int' || unsigned !== null) ty = unsigned ? T.uint : T.int;
    else throw new CompileError(line, 'expected a type');
    return { t: ty, isStatic, isConst };
  };
  function isTypeStartSilent() {
    const t = peek();
    if (t.k === 'kw') return ['int', 'char', 'short', 'long', 'unsigned', 'signed', 'void', 'const', 'static', 'volatile', 'register', 'auto', 'extern'].includes(t.v);
    return t.k === 'id' && t.v in TYPEDEFS;
  }

  // declarator: '*'* ident ('[' N? ']')*
  // ptrConst: the outermost pointer itself is const (char *const p). Its absence for a pointer
  // means a leading `const` applied to the pointed-to type, so the pointer variable stays modifiable.
  const parseDeclarator = (base: CType, allowNoName = false): { name: string; t: CType; line: number; unsized: boolean; ptrConst?: boolean } => {
    let t = base; let ptrConst = false;
    while (accept('*')) { t = { k: 'ptr', to: t }; ptrConst = false; while (accept('const')) ptrConst = true; }
    const nameTok = peek();
    let name = '';
    if (nameTok.k === 'id') { name = next().v; }
    else if (!allowNoName) throw new CompileError(nameTok.line, `expected identifier before '${nameTok.v}'`);
    const dims: (number | null)[] = [];
    while (accept('[')) {
      if (accept(']')) { dims.push(null); continue; }
      const e = parseCond();
      const v = constEval(e);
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

  const constEval = (e: Expr): number => {
    switch (e.e) {
      case 'num': return e.v;
      case 'un': if (e.op === '-') return -constEval(e.a); if (e.op === '+') return constEval(e.a); break;
      case 'bin': {
        const a = constEval(e.a), b = constEval(e.b);
        switch (e.op) { case '+': return a + b; case '-': return a - b; case '*': return a * b; case '/': return Math.trunc(a / b); case '<<': return a << b; }
      }
    }
    throw new CompileError(e.line, 'array size must be an integer constant in this simulator');
  };

  const parseInit = (): Init => {
    if (is('{')) {
      const line = next().line; const items: Init[] = [];
      while (!is('}')) { items.push(parseInit()); if (!accept(',')) break; }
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
      const decl: Decl = { name: d.name, t: d.t, isStatic: spec.isStatic, isConst: d.t.k === 'ptr' ? !!d.ptrConst : spec.isConst, line: d.line };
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
        throw new CompileError(peek().line, 'structures are taught in a later lesson and are not supported by this simulator stage yet');
      } else return e;
    }
  }
  function parsePrimary(): Expr {
    const s = p; const t = next();
    switch (t.k) {
      case 'num': {
        const suf = t.v.replace(/^[0-9a-fA-Fx.bB]+/, '').toLowerCase();
        let ty: CType = T.int;
        const v = t.num as number;
        if (suf.includes('l')) ty = suf.includes('u') ? T.ulong : T.long;
        else if (suf.includes('u')) ty = v > 0xffffffff ? T.ulong : T.uint;
        else if (v > 0x7fffffff) ty = (t.v.startsWith('0') && v <= 0xffffffff) ? T.uint : T.long;
        return mk(s, { e: 'num', v, t: ty });
      }
      case 'char': return mk(s, { e: 'num', v: t.num, t: T.int }); // character constants have type int in C
      case 'str': return mk(s, { e: 'str', v: t.v });
      case 'id': return mk(s, { e: 'id', name: t.v });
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
          else if (isTypeStart()) { const spec = parseSpec(); init = { line, s: 'decl', decls: finishDecls(spec, parseDeclarator(spec.t)) }; }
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
        case 'goto': throw new CompileError(line, "'goto' is explained in the control-flow lesson but not executed by this simulator stage");
      }
      if (isTypeStart()) {
        const spec = parseSpec();
        return { line, s: 'decl', decls: finishDecls(spec, parseDeclarator(spec.t)) };
      }
    }
    if (t.k === 'id' && t.v in TYPEDEFS) {
      const spec = parseSpec();
      return { line, s: 'decl', decls: finishDecls(spec, parseDeclarator(spec.t)) };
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
  return { funcs, globals, includes, protos };
}
