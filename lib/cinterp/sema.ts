// Semantic analysis before execution: every expression in the program is given a static type, and the
// constraints C17 places on operands are checked, so errors gcc reports at compile time are reported for
// code that never runs too (a branch not taken, the right side of a short-circuited &&).
import { CType, T, typeName } from './types';
import { CompileError, Expr, Stmt, Program } from './parser';

const P = (to: CType): CType => ({ k: 'ptr', to });
const decay = (t: CType): CType => t.k === 'arr' ? P(t.of) : t;
const isInt = (t: CType) => t.k === 'int';
const isArith = (t: CType) => t.k === 'int' || t.k === 'flt';
const isScalar = (t: CType) => isArith(t) || t.k === 'ptr';

function promote(t: CType): CType { return t.k === 'int' && (t.size < 4 || t.bool) ? T.int : t.k === 'int' && t.enumerators ? (t.signed ? T.int : T.uint) : t; }
function common(a: CType, b: CType): CType {
  if (a.k === 'flt' || b.k === 'flt') return (a.k === 'flt' ? a.size : 0) >= (b.k === 'flt' ? b.size : 0) ? a : b;
  const pa = promote(a), pb = promote(b);
  if (pa.k !== 'int' || pb.k !== 'int') return T.int;
  if (pa.size !== pb.size) return pa.size > pb.size ? pa : pb;
  return pa.signed ? pb : pa;
}

/** return types of the library functions the simulator provides (kept in step with interp.ts) */
export type Builtins = Record<string, { ret: CType; params?: CType[] }>;

export function check(prog: Program, builtins: Builtins) {
  const globals = new Map<string, CType>();
  for (const d of prog.globals) globals.set(d.name, d.t);
  const scopes: Map<string, CType>[] = [];
  const lookup = (name: string, line: number): CType => {
    for (let i = scopes.length - 1; i >= 0; i--) { const t = scopes[i].get(name); if (t) return t; }
    const g = globals.get(name);
    if (g) return g;
    if (name === 'NULL') return P(T.void);
    if (name === 'true' || name === 'false') return T.int;
    throw new CompileError(line, `'${name}' undeclared (first use in this function)`);
  };
  const bad = (e: Expr, op: string, a: CType, b?: CType): never => {
    throw new CompileError(e.line, `invalid operand${b ? 's' : ''} to ${b ? 'binary' : 'unary'} ${op} (have '${typeName(a)}'${b ? ` and '${typeName(b)}'` : ''})`);
  };
  const lvalue = (e: Expr, what: string) => {
    if (e.e === 'id' || e.e === 'index' || (e.e === 'un' && e.op === '*') || e.e === 'member') return;
    throw new CompileError(e.line, `lvalue required as ${what}`);
  };
  const ty = (e: Expr): CType => {
    switch (e.e) {
      case 'num': case 'fnum': return e.t;
      case 'str': return { k: 'arr', of: T.char, len: e.v.length + 1 };
      case 'id': return lookup(e.name, e.line);
      case 'index': {
        const a = decay(ty(e.a)), i = decay(ty(e.i));
        const [p, n] = a.k === 'ptr' ? [a, i] : [i, a];
        if (p.k !== 'ptr') throw new CompileError(e.line, 'subscripted value is neither array nor pointer');
        if (!isInt(n)) throw new CompileError(e.line, 'array subscript is not an integer');
        return p.to;
      }
      case 'un': {
        const a = ty(e.a), d = decay(a);
        switch (e.op) {
          case '*': if (d.k !== 'ptr') throw new CompileError(e.line, `invalid type argument of unary '*' (have '${typeName(a)}')`); return d.to;
          case '&': lvalue(e.a, "unary '&' operand"); return P(a);
          case '!': if (!isScalar(d)) bad(e, '!', a); return T.int;
          case '~': if (!isInt(a)) throw new CompileError(e.line, `wrong type argument to bit-complement (have '${typeName(a)}')`); return promote(a);
          case '-': case '+': if (!isArith(a)) throw new CompileError(e.line, `wrong type argument to unary ${e.op === '-' ? 'minus' : 'plus'}`); return promote(a);
          default: lvalue(e.a, `${e.op.includes('+') ? 'increment' : 'decrement'} operand`); if (!isScalar(a)) bad(e, e.op.slice(3), a); return a;
        }
      }
      case 'post': { const a = ty(e.a); lvalue(e.a, `${e.op === '++' ? 'increment' : 'decrement'} operand`); if (!isScalar(a)) bad(e, e.op, a); return a; }
      case 'bin': return binType(e, e.op, decay(ty(e.a)), decay(ty(e.b)));
      case 'assign': {
        lvalue(e.a, 'left operand of assignment');
        const a = ty(e.a), b = decay(ty(e.b));
        if (a.k === 'arr') throw new CompileError(e.line, `assignment to expression with array type`);
        if (a.k === 'struct' || b.k === 'struct') {
          if (e.op !== '=' || a !== b) throw new CompileError(e.line, `incompatible types when assigning to type '${typeName(a)}' from type '${typeName(b)}'`);
          return a;
        }
        if (e.op !== '=') binType(e, e.op.slice(0, -1), a, b);
        else if ((a.k === 'ptr' && b.k === 'flt') || (a.k === 'flt' && b.k === 'ptr')) throw new CompileError(e.line, `incompatible types when assigning to type '${typeName(a)}' from type '${typeName(b)}'`);
        return a;
      }
      case 'cond': {
        const c = decay(ty(e.c)); if (!isScalar(c)) throw new CompileError(e.line, 'used a value that is not a scalar where a condition is required');
        const a = decay(ty(e.a)), b = decay(ty(e.b));
        return isArith(a) && isArith(b) ? common(a, b) : a;
      }
      case 'cast': {
        const a = decay(ty(e.a));
        if (e.t.k === 'struct' || a.k === 'struct') throw new CompileError(e.line, `conversion to or from a struct type is not allowed (casts work on scalar types only)`);
        if ((e.t.k === 'flt' && a.k === 'ptr') || (a.k === 'flt' && e.t.k === 'ptr')) throw new CompileError(e.line, `cannot convert between a pointer and a floating type`);
        return e.t;
      }
      case 'sizeofT': return T.ulong;
      case 'sizeofE': ty(e.a); return T.ulong;
      case 'comma': ty(e.a); return decay(ty(e.b));
      case 'member': {
        const a = ty(e.a);
        let st: CType;
        if (e.arrow) {
          const d = decay(a);
          if (d.k !== 'ptr') throw new CompileError(e.line, `invalid type argument of '->' (have '${typeName(a)}')${a.k === 'struct' ? `: ${e.a.src} is a struct, not a pointer, so use ${e.a.src}.${e.name}` : ''}`);
          st = d.to;
          if (st.k !== 'struct') throw new CompileError(e.line, `request for member '${e.name}' in something not a structure (have '${typeName(st)}')`);
          if (!st.complete) throw new CompileError(e.line, `invalid use of incomplete type '${typeName(st)}'`);
        } else {
          st = a;
          if (st.k === 'ptr' && st.to.k === 'struct') throw new CompileError(e.line, `'${e.a.src}' is a pointer to ${typeName(st.to)}; did you mean '${e.a.src}->${e.name}'? ('.' needs the struct itself)`);
          if (st.k !== 'struct') throw new CompileError(e.line, `request for member '${e.name}' in something not a structure (have '${typeName(st)}')`);
        }
        const f = st.fields.find(x => x.name === e.name);
        if (!f) throw new CompileError(e.line, `'${typeName(st)}' has no member named '${e.name}' (members: ${st.fields.map(x => x.name).join(', ')})`);
        return f.t;
      }
      case 'call': {
        e.args.forEach(ty);
        const f = prog.funcs.get(e.name);
        if (f) {
          if (f.params.length !== e.args.length) throw new CompileError(e.line, `too ${e.args.length < f.params.length ? 'few' : 'many'} arguments to function '${e.name}'`);
          return f.ret;
        }
        const b = builtins[e.name];
        if (!b) throw new CompileError(e.line, `implicit declaration of function '${e.name}' (the simulator provides ${Object.keys(builtins).join(', ')})`);
        e.args.forEach((x, i) => { if (ty(x).k === 'struct') throw new CompileError(x.line, `argument ${i + 1} of '${e.name}' is a struct (${typeName(ty(x))}); pass a member or a pointer instead`); });
        if (b.params && e.name !== 'printf' && b.params.length !== e.args.length) throw new CompileError(e.line, `too ${e.args.length < b.params.length ? 'few' : 'many'} arguments to function '${e.name}'`);
        return b.ret;
      }
    }
  };
  const binType = (e: Expr, op: string, a: CType, b: CType): CType => {
    if (op === '&&' || op === '||') { if (!isScalar(a) || !isScalar(b)) bad(e, op, a, b); return T.int; }
    if (['==', '!=', '<', '>', '<=', '>='].includes(op)) {
      if ((a.k === 'ptr') !== (b.k === 'ptr') && !(isInt(a) || isInt(b))) bad(e, op, a, b);
      if (!isScalar(a) || !isScalar(b)) bad(e, op, a, b);
      return T.int;
    }
    if (['%', '&', '|', '^', '<<', '>>'].includes(op)) {
      if (!isInt(a) || !isInt(b)) bad(e, op, a, b);
      return op === '<<' || op === '>>' ? promote(a) : common(a, b);
    }
    if (op === '+' || op === '-') {
      if (a.k === 'ptr' && b.k === 'ptr') { if (op === '+') bad(e, op, a, b); return T.long; }
      if (a.k === 'ptr') { if (!isInt(b)) bad(e, op, a, b); return a; }
      if (b.k === 'ptr') { if (op === '-' || !isInt(a)) bad(e, op, a, b); return b; }
    }
    if (!isArith(a) || !isArith(b)) bad(e, op, a, b);
    return common(a, b);
  };
  const stmt = (s: Stmt) => {
    switch (s.s) {
      case 'expr': ty(s.e); break;
      case 'decl':
        for (const d of s.decls) {
          scopes[scopes.length - 1].set(d.name, d.storage === 'extern' ? (globals.get(d.name) ?? d.t) : d.t);
          const init = (i: typeof d.init) => { if (!i) return; if (i.kind === 'expr') ty(i.e); else i.items.forEach(init); };
          init(d.init);
        }
        break;
      case 'block': scopes.push(new Map()); s.body.forEach(stmt); scopes.pop(); break;
      case 'if': ty(s.c); stmt(s.then); if (s.else) stmt(s.else); break;
      case 'while': ty(s.c); stmt(s.body); break;
      case 'do': stmt(s.body); ty(s.c); break;
      case 'for': scopes.push(new Map()); if (s.init) stmt(s.init); if (s.c) ty(s.c); if (s.step) ty(s.step); stmt(s.body); scopes.pop(); break;
      case 'switch': if (!isInt(ty(s.c))) throw new CompileError(s.line, 'switch quantity not an integer'); stmt(s.body); break;
      case 'case': if (s.v) ty(s.v); break;
      case 'return': if (s.e) ty(s.e); break;
    }
  };
  for (const d of prog.globals) { const init = (i: typeof d.init) => { if (!i) return; if (i.kind === 'expr') ty(i.e); else i.items.forEach(init); }; init(d.init); }
  prog.funcs.forEach(f => {
    if (!f.body) return;
    scopes.push(new Map(f.params.map(p => [p.name, p.t])));
    stmt(f.body);
    scopes.pop();
  });
}
