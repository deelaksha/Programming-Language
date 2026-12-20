// A small, teaching-sized model of the C preprocessor (module 4, lab m4-cpp).
// It handles comments, object- and function-like #define (with # stringize and ## pasting), #undef,
// #include "file" from a virtual file set, #pragma once, #ifdef/#ifndef/#if/#elif/#else/#endif with
// integer expressions, #error, and -D command-line definitions. It is NOT a complete cpp: no
// trigraphs, no __VA_ARGS__, no __LINE__/__FILE__, system headers (<...>) are not expanded.
// The tests compare its output with real `gcc -E -P` output for every preset.

export interface Macro { name: string; params?: string[]; body: string; origin: string }
export interface Replacement { name: string; from: string; to: string }
export interface CondFrame { file: string; line: number; directive: string; taking: boolean; anyTaken: boolean; parentActive: boolean }
export interface CppStep {
  file: string; line: number; text: string;
  kind: 'directive' | 'text' | 'skip' | 'include' | 'error' | 'end';
  action: string; note: string;
  macros: Macro[]; stack: { file: string; line: number; directive: string; taking: boolean }[];
  includeStack: string[];
  emitted: string[];          // lines this step added to the output
  out: string[];              // output so far
  replacements: Replacement[];
}
export interface CppResult { steps: CppStep[]; out: string[]; errors: string[] }

/* ---------------- tokens ---------------- */
type Tok = { t: 'id' | 'num' | 'str' | 'ws' | 'p'; v: string };
const PUNCT3 = ['<<=', '>>=', '...'];
const PUNCT2 = ['##', '&&', '||', '==', '!=', '<=', '>=', '<<', '>>', '->', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^='];

export function tokenize(s: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { let j = i; while (j < s.length && /\s/.test(s[j])) j++; out.push({ t: 'ws', v: ' ' }); i = j; continue; }
    if (/[A-Za-z_]/.test(c)) { let j = i; while (j < s.length && /\w/.test(s[j])) j++; out.push({ t: 'id', v: s.slice(i, j) }); i = j; continue; }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(s[i + 1] ?? ''))) { let j = i; while (j < s.length && /[\w.]/.test(s[j])) j++; out.push({ t: 'num', v: s.slice(i, j) }); i = j; continue; }
    if (c === '"' || c === "'") {
      let j = i + 1; while (j < s.length && s[j] !== c) { if (s[j] === '\\') j++; j++; }
      out.push({ t: 'str', v: s.slice(i, j + 1) }); i = j + 1; continue;
    }
    const p3 = PUNCT3.find(p => s.startsWith(p, i)); if (p3) { out.push({ t: 'p', v: p3 }); i += 3; continue; }
    const p2 = PUNCT2.find(p => s.startsWith(p, i)); if (p2) { out.push({ t: 'p', v: p2 }); i += 2; continue; }
    out.push({ t: 'p', v: c }); i++;
  }
  return out;
}
const join = (ts: Tok[]) => ts.map(t => t.v).join('');
const trimWs = (ts: Tok[]) => { let a = 0, b = ts.length; while (a < b && ts[a].t === 'ws') a++; while (b > a && ts[b - 1].t === 'ws') b--; return ts.slice(a, b); };

/** Remove comments (keeping newlines so line numbers stay right) and join backslash-continued lines. */
export function stripComments(src: string): string {
  let out = '', i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '"' || c === "'") { let j = i + 1; while (j < src.length && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') j++; j++; } out += src.slice(i, j + 1); i = j + 1; continue; }
    if (src.startsWith('//', i)) { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (src.startsWith('/*', i)) { const e = src.indexOf('*/', i + 2); const body = src.slice(i, e < 0 ? src.length : e + 2); out += ' ' + body.replace(/[^\n]/g, '').replace(/\n/g, '\n'); i = e < 0 ? src.length : e + 2; continue; }
    out += c; i++;
  }
  return out;
}

/* ---------------- macro expansion ---------------- */
class Expander {
  constructor(public macros: Map<string, Macro>) {}
  reps: Replacement[] = [];

  expand(ts: Tok[], disabled: Set<string> = new Set(), top = true): Tok[] {
    const out: Tok[] = [];
    let i = 0;
    while (i < ts.length) {
      const t = ts[i];
      const m = t.t === 'id' ? this.macros.get(t.v) : undefined;
      if (!m || disabled.has(t.v)) { out.push(t); i++; continue; }
      if (!m.params) {
        const res = this.expand(tokenize(m.body), new Set([...disabled, m.name]), false);
        if (top) this.reps.push({ name: m.name, from: m.name, to: join(res) });
        out.push(...res); i++; continue;
      }
      // function-like: needs '(' next (whitespace allowed)
      let j = i + 1; while (j < ts.length && ts[j].t === 'ws') j++;
      if (ts[j]?.v !== '(') { out.push(t); i++; continue; }
      const args: Tok[][] = [[]]; let depth = 0, k = j + 1;
      for (; k < ts.length; k++) {
        const v = ts[k].v;
        if (ts[k].t === 'p' && v === '(') depth++;
        if (ts[k].t === 'p' && v === ')') { if (depth === 0) break; depth--; }
        if (ts[k].t === 'p' && v === ',' && depth === 0) { args.push([]); continue; }
        args[args.length - 1].push(ts[k]);
      }
      if (k >= ts.length) { out.push(t); i++; continue; } // unterminated: leave alone
      const params = m.params;
      const raw = args.map(trimWs);
      if (params.length === 0 && raw.length === 1 && raw[0].length === 0) raw.length = 0;
      const body = tokenize(m.body);
      const sub: Tok[] = [];
      for (let b = 0; b < body.length; b++) {
        const bt = body[b];
        if (bt.t === 'p' && bt.v === '#' ) {
          let n = b + 1; while (body[n]?.t === 'ws') n++;
          const pi = body[n] ? params.indexOf(body[n].v) : -1;
          if (pi >= 0) { sub.push({ t: 'str', v: JSON.stringify(join(raw[pi] ?? [])) }); b = n; continue; }
        }
        const pi = bt.t === 'id' ? params.indexOf(bt.v) : -1;
        if (pi < 0) { sub.push(bt); continue; }
        const prev = (() => { let n = sub.length - 1; while (sub[n]?.t === 'ws') n--; return sub[n]; })();
        const next = (() => { let n = b + 1; while (body[n]?.t === 'ws') n++; return body[n]; })();
        const pasting = prev?.v === '##' || next?.v === '##';
        sub.push(...(pasting ? (raw[pi] ?? []) : this.expand(raw[pi] ?? [], disabled, false)));
      }
      // ## : paste neighbours
      const pasted: Tok[] = [];
      for (let b = 0; b < sub.length; b++) {
        if (sub[b].v === '##') {
          while (pasted.length && pasted[pasted.length - 1].t === 'ws') pasted.pop();
          let n = b + 1; while (sub[n]?.t === 'ws') n++;
          const left = pasted.pop();
          const glued = tokenize((left?.v ?? '') + (sub[n]?.v ?? ''));
          pasted.push(...glued); b = n; continue;
        }
        pasted.push(sub[b]);
      }
      const res = this.expand(pasted, new Set([...disabled, m.name]), false);
      if (top) this.reps.push({ name: m.name, from: join(ts.slice(i, k + 1)), to: join(res) });
      out.push(...res); i = k + 1;
    }
    return out;
  }
}

/* ---------------- #if expressions ---------------- */
export function evalCondition(expr: string, macros: Map<string, Macro>): number {
  // 1. defined X / defined(X) before expansion
  const ts = tokenize(expr);
  const pre: Tok[] = [];
  for (let i = 0; i < ts.length; i++) {
    if (ts[i].t === 'id' && ts[i].v === 'defined') {
      let j = i + 1; while (ts[j]?.t === 'ws') j++;
      let paren = false; if (ts[j]?.v === '(') { paren = true; j++; while (ts[j]?.t === 'ws') j++; }
      const name = ts[j]?.v ?? '';
      if (paren) { j++; while (ts[j]?.t === 'ws') j++; }
      pre.push({ t: 'num', v: macros.has(name) ? '1' : '0' }); i = j; continue;
    }
    pre.push(ts[i]);
  }
  // 2. expand macros, 3. remaining identifiers are 0
  const ex = new Expander(macros).expand(pre).filter(t => t.t !== 'ws').map(t => t.t === 'id' ? { t: 'num' as const, v: '0' } : t);
  let p = 0;
  const peek = () => ex[p]?.v; const take = () => ex[p++]?.v;
  const prim = (): number => {
    const v = take();
    if (v === '(') { const r = cond(); take(); return r; }
    if (v === '!') return prim() ? 0 : 1;
    if (v === '-') return -prim();
    if (v === '+') return prim();
    if (v === '~') return ~prim();
    if (v === undefined) throw new Error('#if with no expression');
    const s = v.replace(/[uUlL]+$/, '');
    if (s.startsWith("'")) return s.charCodeAt(1);
    const n = /^0[xX]/.test(s) ? parseInt(s, 16) : /^0[0-7]+$/.test(s) ? parseInt(s, 8) : parseInt(s, 10);
    if (Number.isNaN(n)) throw new Error(`token "${v}" is not valid in preprocessor expressions`);
    return n;
  };
  const LEVELS: string[][] = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
  const bin = (lv: number): number => {
    if (lv === LEVELS.length) return prim();
    let a = bin(lv + 1);
    while (peek() !== undefined && LEVELS[lv].includes(peek()!)) {
      const op = take()!; const b = bin(lv + 1);
      switch (op) {
        case '||': a = a || b ? 1 : 0; break; case '&&': a = a && b ? 1 : 0; break;
        case '|': a = a | b; break; case '^': a = a ^ b; break; case '&': a = a & b; break;
        case '==': a = a === b ? 1 : 0; break; case '!=': a = a !== b ? 1 : 0; break;
        case '<': a = a < b ? 1 : 0; break; case '>': a = a > b ? 1 : 0; break;
        case '<=': a = a <= b ? 1 : 0; break; case '>=': a = a >= b ? 1 : 0; break;
        case '<<': a = a << b; break; case '>>': a = a >> b; break;
        case '+': a = a + b; break; case '-': a = a - b; break;
        case '*': a = a * b; break;
        case '/': if (!b) throw new Error('division by zero in #if'); a = Math.trunc(a / b); break;
        case '%': if (!b) throw new Error('division by zero in #if'); a = a % b; break;
      }
    }
    return a;
  };
  const cond = (): number => { const c = bin(0); if (peek() === '?') { take(); const x = cond(); take(); const y = cond(); return c ? x : y; } return c; };
  const r = cond();
  if (p < ex.length) throw new Error(`missing binary operator before token "${ex[p].v}"`);
  return r;
}

/* ---------------- driver ---------------- */
export function parseDefine(rest: string, origin: string): Macro | null {
  const m = /^([A-Za-z_]\w*)(\(([^)]*)\))?\s*(.*)$/.exec(rest.trim());
  if (!m) return null;
  return { name: m[1], params: m[2] !== undefined ? m[3].split(',').map(s => s.trim()).filter(Boolean) : undefined, body: m[4].trim(), origin };
}
/** "-D NAME" or "-D NAME=value" as gcc understands them (no value means 1). */
export function cmdlineDefine(d: string): Macro | null {
  const [lhs, ...v] = d.split('=');
  return parseDefine(`${lhs} ${v.length ? v.join('=') : '1'}`, 'command line (-D)');
}
const showMacro = (m: Macro) => `${m.name}${m.params ? `(${m.params.join(', ')})` : ''}`;

export function preprocess(files: Record<string, string>, main: string, opts: { defines?: string[]; predefined?: Record<string, string>; maxSteps?: number } = {}): CppResult {
  const macros = new Map<string, Macro>();
  for (const [k, v] of Object.entries(opts.predefined ?? {})) macros.set(k, { name: k, body: v, origin: 'predefined by the compiler' });
  for (const d of opts.defines ?? []) { const m = cmdlineDefine(d); if (m) macros.set(m.name, m); }
  const steps: CppStep[] = []; const out: string[] = []; const errors: string[] = [];
  const once = new Set<string>();
  const includeStack: string[] = [];
  const maxSteps = opts.maxSteps ?? 600;

  const snapshot = (s: Omit<CppStep, 'macros' | 'stack' | 'out' | 'includeStack'>, stack: CondFrame[]) => {
    if (steps.length >= maxSteps) return;
    steps.push({ ...s, macros: [...macros.values()].filter(m => m.origin !== 'predefined by the compiler' || /^__(x86_64|aarch64|arm|SIZEOF|BYTE_ORDER|ORDER)/.test(m.name)),
      stack: stack.map(f => ({ file: f.file, line: f.line, directive: f.directive, taking: f.taking })), includeStack: [...includeStack], out: [...out] });
  };

  const run = (file: string, depth: number) => {
    if (depth > 20) { errors.push(`#include nested too deeply (${file})`); return; }
    includeStack.push(file);
    const lines = stripComments(files[file] ?? '').split('\n');
    const stack: CondFrame[] = [];
    const active = () => stack.every(f => f.taking);
    for (let n = 0; n < lines.length; n++) {
      const text = lines[n]; const ln = n + 1;
      const d = /^\s*#\s*(\w*)\s*(.*)$/.exec(text);
      if (!d) {
        if (!active()) { if (text.trim()) snapshot({ file, line: ln, text, kind: 'skip', action: 'skipped', note: `This line is inside a false conditional (${stack.find(f => !f.taking)!.directive}), so it is dropped: the compiler never sees it.`, emitted: [], replacements: [] }, stack); continue; }
        if (!text.trim()) continue;
        const ex = new Expander(macros);
        const indent = /^\s*/.exec(text)![0];
        const res = indent + join(trimWs(ex.expand(tokenize(text))));
        out.push(res);
        const note = ex.reps.length
          ? `Macro expansion: ${ex.reps.map(r => `${r.from} → ${r.to}`).join('; ')}. The result is rescanned for more macros, then copied to the output.`
          : 'No macros on this line: copied to the output unchanged.';
        snapshot({ file, line: ln, text, kind: 'text', action: ex.reps.length ? 'expand' : 'copy', note, emitted: [res], replacements: ex.reps }, stack);
        continue;
      }
      const [, dir, restRaw] = d; const rest = restRaw.trim();
      const parentActive = active();
      switch (dir) {
        case 'ifdef': case 'ifndef': {
          const name = rest.split(/\s/)[0]; const has = macros.has(name);
          const taking = parentActive && (dir === 'ifdef' ? has : !has);
          stack.push({ file, line: ln, directive: `#${dir} ${name}`, taking, anyTaken: taking, parentActive });
          snapshot({ file, line: ln, text, kind: 'directive', action: `#${dir}`, note: !parentActive ? 'Inside an outer false block: this whole group is skipped regardless.'
            : `${name} is ${has ? '' : 'not '}defined, so #${dir} is ${taking ? 'true: the lines below are kept' : 'false: the lines below are skipped'} until the matching #else/#elif/#endif.`, emitted: [], replacements: [] }, stack);
          break;
        }
        case 'if': {
          let v = 0, err = '';
          if (parentActive) { try { v = evalCondition(rest, macros); } catch (e) { err = (e as Error).message; errors.push(`${file}:${ln}: ${err}`); } }
          const taking = parentActive && !!v && !err;
          stack.push({ file, line: ln, directive: `#if ${rest}`, taking, anyTaken: taking, parentActive });
          snapshot({ file, line: ln, text, kind: err ? 'error' : 'directive', action: '#if', note: err ? `error: ${err}` : !parentActive ? 'Inside an outer false block: not even evaluated.'
            : `"${rest}" evaluates to ${v}: ${taking ? 'non-zero, so the lines below are kept' : 'zero, so the lines below are skipped'}. (defined X becomes 1 or 0, macros are expanded, and any identifier left over counts as 0.)`, emitted: [], replacements: [] }, stack);
          break;
        }
        case 'elif': {
          const f = stack[stack.length - 1]; if (!f) { errors.push(`${file}:${ln}: #elif without #if`); break; }
          let v = 0, err = '';
          if (f.parentActive && !f.anyTaken) { try { v = evalCondition(rest, macros); } catch (e) { err = (e as Error).message; errors.push(`${file}:${ln}: ${err}`); } }
          const taking = f.parentActive && !f.anyTaken && !!v && !err;
          const already = f.anyTaken;
          f.taking = taking; f.anyTaken ||= taking; f.directive = `#elif ${rest}`; f.line = ln;
          snapshot({ file, line: ln, text, kind: 'directive', action: '#elif', note: already ? 'An earlier branch of this #if was taken, so this #elif is skipped without being evaluated.'
            : `"${rest}" evaluates to ${v}: ${taking ? 'this branch is kept' : 'skipped'}.`, emitted: [], replacements: [] }, stack);
          break;
        }
        case 'else': {
          const f = stack[stack.length - 1]; if (!f) { errors.push(`${file}:${ln}: #else without #if`); break; }
          const taking = f.parentActive && !f.anyTaken;
          f.taking = taking; f.anyTaken = true; f.directive = '#else'; f.line = ln;
          snapshot({ file, line: ln, text, kind: 'directive', action: '#else', note: taking ? 'No earlier branch was taken, so the #else branch is kept.' : 'An earlier branch was taken, so the #else branch is skipped.', emitted: [], replacements: [] }, stack);
          break;
        }
        case 'endif': {
          const f = stack.pop(); if (!f) { errors.push(`${file}:${ln}: #endif without #if`); break; }
          snapshot({ file, line: ln, text, kind: 'directive', action: '#endif', note: `Closes the conditional opened on line ${f.line > 0 ? f.line : '?'}${stack.length ? '; the enclosing one is still open' : ''}.`, emitted: [], replacements: [] }, stack);
          break;
        }
        default: {
          if (!parentActive) { snapshot({ file, line: ln, text, kind: 'skip', action: 'skipped', note: `#${dir} inside a false conditional is ignored.`, emitted: [], replacements: [] }, stack); break; }
          if (dir === 'define') {
            const m = parseDefine(rest, `${file}:${ln}`);
            if (!m) { errors.push(`${file}:${ln}: bad #define`); break; }
            const old = macros.get(m.name);
            macros.set(m.name, m);
            snapshot({ file, line: ln, text, kind: 'directive', action: '#define', note: `${showMacro(m)} is now a ${m.params ? 'function-like' : 'object-like'} macro${m.body ? ` meaning "${m.body}"` : ' with an empty body'}. ${old && old.body !== m.body ? `It replaces an earlier definition ("${old.body}"); gcc warns that it is redefined. ` : ''}Nothing is output: the line itself disappears.`, emitted: [], replacements: [] }, stack);
          } else if (dir === 'undef') {
            const had = macros.delete(rest);
            snapshot({ file, line: ln, text, kind: 'directive', action: '#undef', note: had ? `${rest} is forgotten from here on.` : `${rest} was not defined; #undef does nothing.`, emitted: [], replacements: [] }, stack);
          } else if (dir === 'include') {
            const q = /^"([^"]+)"/.exec(rest); const a = /^<([^>]+)>/.exec(rest);
            if (q && files[q[1]] !== undefined) {
              if (once.has(q[1])) { snapshot({ file, line: ln, text, kind: 'include', action: '#include (skipped)', note: `${q[1]} has #pragma once and was already included, so it is not read again.`, emitted: [], replacements: [] }, stack); break; }
              snapshot({ file, line: ln, text, kind: 'include', action: '#include', note: `Opens ${q[1]} and processes it right here, as if its text were pasted in place of this line. When it ends, processing continues in ${file} at line ${ln + 1}.`, emitted: [], replacements: [] }, stack);
              run(q[1], depth + 1);
            } else if (a) {
              snapshot({ file, line: ln, text, kind: 'include', action: '#include <system>', note: `Real gcc would paste in all of <${a[1]}> (hundreds of lines of declarations). This model does not expand system headers.`, emitted: [], replacements: [] }, stack);
            } else {
              const name = q?.[1] ?? rest; errors.push(`${file}:${ln}: fatal error: ${name}: No such file or directory`);
              snapshot({ file, line: ln, text, kind: 'error', action: '#include', note: `fatal error: ${name}: No such file or directory.`, emitted: [], replacements: [] }, stack);
            }
          } else if (dir === 'pragma' && rest === 'once') {
            once.add(file);
            snapshot({ file, line: ln, text, kind: 'directive', action: '#pragma once', note: `${file} is marked: any later #include of it is skipped (a widely supported extension, not standard C).`, emitted: [], replacements: [] }, stack);
          } else if (dir === 'error') {
            errors.push(`${file}:${ln}: error: #error ${rest}`);
            snapshot({ file, line: ln, text, kind: 'error', action: '#error', note: `#error stops the build with the message "${rest}". It is only reached because every enclosing condition is true.`, emitted: [], replacements: [] }, stack);
          } else {
            snapshot({ file, line: ln, text, kind: 'directive', action: `#${dir}`, note: `#${dir} is not modelled here and is ignored.`, emitted: [], replacements: [] }, stack);
          }
        }
      }
    }
    if (stack.length) errors.push(`${file}: unterminated ${stack[stack.length - 1].directive}`);
    includeStack.pop();
  };
  run(main, 0);
  snapshot({ file: main, line: 0, text: '', kind: 'end', action: 'done', note: `Finished: ${out.length} lines of pure C go to the compiler proper. No # directives and no macro names remain${errors.length ? `, but there ${errors.length === 1 ? 'is 1 error' : `are ${errors.length} errors`}` : ''}.`, emitted: [], replacements: [] }, []);
  return { steps, out, errors };
}

/* ---------------- presets ---------------- */
export interface CppPreset {
  id: 'macros' | 'guards' | 'cond' | 'target'; title: string; main: string; files: Record<string, string>;
  /** -D toggles offered in the lab */
  toggles: { def: string; label: string; on: boolean }[];
  /** extra -D with a value (for example LEVEL) */
  value?: { name: string; label: string; def: string };
  explain: string;
}

export const GUARDED_POINT_H = '#ifndef POINT_H\n#define POINT_H\nstruct point { int x; int y; };\n#endif\n';
export const UNGUARDED_POINT_H = 'struct point { int x; int y; };\n';
/** Real gcc 13.3.0 output for main.c when point.h has no include guard (gcc -std=c17 -Wall -c main.c). */
export const NOGUARD_GCC_ERROR = `In file included from shape.h:1,
                 from main.c:2:
point.h:1:8: error: redefinition of ‘struct point’
    1 | struct point { int x; int y; };
      |        ^~~~~
In file included from main.c:1:
point.h:1:8: note: originally defined here
    1 | struct point { int x; int y; };
      |        ^~~~~`;

/** Real values from `gcc -dM -E - </dev/null` (gcc 13.3.0, x86-64 Ubuntu 24.04). The full list has 401 macros. */
export const X86_64_PREDEF: Record<string, string> = {
  __x86_64__: '1', __linux__: '1', __LP64__: '1', __SIZEOF_LONG__: '8', __SIZEOF_POINTER__: '8', __CHAR_BIT__: '8',
  __ORDER_LITTLE_ENDIAN__: '1234', __ORDER_BIG_ENDIAN__: '4321', __BYTE_ORDER__: '__ORDER_LITTLE_ENDIAN__', __GNUC__: '13', __STDC_VERSION__: '201710L',
};
export const X86_64_PREDEF_TEXT = `#define __CHAR_BIT__ 8
#define __ORDER_LITTLE_ENDIAN__ 1234
#define __GNUC__ 13
#define __SIZEOF_POINTER__ 8
#define __LP64__ 1
#define __SIZEOF_LONG__ 8
#define __x86_64__ 1
#define __STDC_VERSION__ 201710L
#define __linux__ 1
#define __ORDER_BIG_ENDIAN__ 4321
#define __BYTE_ORDER__ __ORDER_LITTLE_ENDIAN__`;
/** Other targets: documented ABI values (GCC manual, AAPCS64, ARM EABI), NOT captured here — no cross compiler is installed. */
export const TARGETS: { id: string; label: string; captured: boolean; predef: Record<string, string> }[] = [
  { id: 'x86_64', label: 'x86-64 Linux (real, captured)', captured: true, predef: X86_64_PREDEF },
  { id: 'aarch64', label: 'AArch64 Linux (documented)', captured: false, predef: { __aarch64__: '1', __linux__: '1', __LP64__: '1', __SIZEOF_LONG__: '8', __SIZEOF_POINTER__: '8', __CHAR_BIT__: '8', __ORDER_LITTLE_ENDIAN__: '1234', __ORDER_BIG_ENDIAN__: '4321', __BYTE_ORDER__: '__ORDER_LITTLE_ENDIAN__' } },
  { id: 'arm32', label: '32-bit ARM Linux, little-endian (documented)', captured: false, predef: { __arm__: '1', __linux__: '1', __SIZEOF_LONG__: '4', __SIZEOF_POINTER__: '4', __CHAR_BIT__: '8', __ORDER_LITTLE_ENDIAN__: '1234', __ORDER_BIG_ENDIAN__: '4321', __BYTE_ORDER__: '__ORDER_LITTLE_ENDIAN__' } },
  { id: 'ppcbe', label: '32-bit PowerPC, big-endian (documented)', captured: false, predef: { __powerpc__: '1', __linux__: '1', __SIZEOF_LONG__: '4', __SIZEOF_POINTER__: '4', __CHAR_BIT__: '8', __ORDER_LITTLE_ENDIAN__: '1234', __ORDER_BIG_ENDIAN__: '4321', __BYTE_ORDER__: '__ORDER_BIG_ENDIAN__' } },
];

export const CPP_PRESETS: CppPreset[] = [
  {
    id: 'macros', title: 'Object-like and function-like macros',
    main: `// macros.c
#define PORTS 48
#define SQUARE_BAD(x) x * x
#define SQUARE(x) ((x) * (x))
#define MAX(a, b) ((a) > (b) ? (a) : (b))
#define STR(x) #x
#define FIELD(name) int port_##name;

int ports = PORTS;
int bad = SQUARE_BAD(1 + 2);     /* you want 9 */
int good = SQUARE(1 + 2);
int big = MAX(ports, 64);
const char *label = STR(PORTS);  /* # makes a string; no expansion */
FIELD(speed)
`, files: {}, toggles: [{ def: 'PORTS=24', label: '-D PORTS=24 (then redefined in the file)', on: false }],
    explain: 'A macro is pure text substitution, done before the compiler sees types or precedence. SQUARE_BAD(1 + 2) becomes 1 + 2 * 1 + 2, which is 5, not 9.',
  },
  {
    id: 'guards', title: 'Include guards',
    main: `// main.c
#include "point.h"
#include "shape.h"   /* shape.h includes point.h again */

int main(void) {
    struct rect r = { {0, 0}, {2, 3} };
    return r.b.x;
}
`, files: { 'point.h': GUARDED_POINT_H, 'shape.h': '#include "point.h"\nstruct rect { struct point a, b; };\n' },
    toggles: [], explain: 'point.h reaches main.c twice: directly and through shape.h. The #ifndef POINT_H guard makes the second copy empty.',
  },
  {
    id: 'cond', title: 'Conditional compilation',
    main: `// log.c
#ifndef LEVEL
#define LEVEL 1
#endif

#ifdef DEBUG
#define LOG(msg) puts(msg)
#else
#define LOG(msg)
#endif

#if LEVEL >= 3
int verbosity = 3;
#elif LEVEL == 2 && defined(DEBUG)
int verbosity = 2;
#else
int verbosity = LEVEL;
#endif

#if 0
this text is never compiled, it does not even need to be valid C
#endif

void work(void) { LOG("working"); }
`, files: {}, toggles: [{ def: 'DEBUG', label: '-D DEBUG', on: true }], value: { name: 'LEVEL', label: '-D LEVEL=', def: '2' },
    explain: 'The same file produces different C depending on -D options: logging calls appear or vanish, and exactly one verbosity line survives.',
  },
  {
    id: 'target', title: 'Target-specific code with predefined macros',
    main: `// target.c
#if defined(__x86_64__)
const char *arch = "x86-64";
#elif defined(__aarch64__)
const char *arch = "AArch64";
#else
const char *arch = "other";
#endif

#if __SIZEOF_LONG__ == 8
const int long_bits = 64;
#else
const int long_bits = 32;
#endif

#if __BYTE_ORDER__ == __ORDER_LITTLE_ENDIAN__
const int little_endian = 1;
#else
const int little_endian = 0;
#endif
`, files: {}, toggles: [],
    explain: 'You never #define __x86_64__ yourself: the compiler predefines it (and about 400 others) to describe the target it generates code for.',
  },
];
