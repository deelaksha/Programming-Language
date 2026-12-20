// Explanatory micro-steps for one integer assignment such as `result = (a + b) * (c - d);`.
// These are NOT machine instructions: they show how the expression's value is formed (read operands,
// apply operators by precedence, store). C leaves the order in which operands are evaluated unspecified,
// so the order shown is one valid order. The caller shows the steps only when the computed result equals
// the value the program actually stored.
import { tokenize, type Tok } from './c-tokens';

export type Node =
  | { k: 'num'; v: number; text: string }
  | { k: 'var'; name: string }
  | { k: 'bin'; op: string; l: Node; r: Node }
  | { k: 'neg'; e: Node };

const PREC: Record<string, number> = { '*': 3, '/': 3, '%': 3, '+': 2, '-': 2 };

/** Parse an expression made of names, integer constants, + - * / %, unary minus and parentheses. */
export function parseExpr(toks: Tok[]): Node | null {
  let i = 0;
  const primary = (): Node | null => {
    const t = toks[i];
    if (!t) return null;
    if (t.text === '(') { i++; const e = expr(0); if (toks[i]?.text !== ')') return null; i++; return e; }
    if (t.text === '-') { i++; const e = primary(); return e && { k: 'neg', e }; }
    if (t.kind === 'num' && /^\d+$|^0[xX][0-9a-fA-F]+$/.test(t.text)) { i++; return { k: 'num', v: Number(t.text), text: t.text }; }
    if (t.kind === 'ident' && toks[i + 1]?.text !== '(' && toks[i + 1]?.text !== '[') { i++; return { k: 'var', name: t.text }; }
    return null;
  };
  const expr = (min: number): Node | null => {
    let l = primary(); if (!l) return null;
    for (let op = toks[i]?.text; op && PREC[op] !== undefined && PREC[op] > min; op = toks[i]?.text) {
      i++; const r = expr(PREC[op]); if (!r) return null;
      l = { k: 'bin', op, l, r };
    }
    return l;
  };
  const e = expr(0);
  return e && i === toks.length ? e : null;
}

export interface MicroStep { text: string; value?: number }
export interface Breakdown { target: string; declared: boolean; tree: Node; steps: MicroStep[]; result: number; notes: string[] }

const INT_MIN = -(2 ** 31), INT_MAX = 2 ** 31 - 1;
const show = (n: Node): string => n.k === 'num' ? n.text : n.k === 'var' ? n.name : n.k === 'neg' ? `-${show(n.e)}` : `(${show(n.l)} ${n.op} ${show(n.r)})`;

/**
 * Break `[type] target = expression;` into micro-steps using `values` (int variables before the line ran).
 * Returns null when the line is not a plain int assignment this explainer handles, or a value is unknown.
 */
export function breakdown(line: string, values: Map<string, number>): Breakdown | null {
  const toks = tokenize(line.trim()).filter(t => t.kind !== 'cmt');
  if (toks.at(-1)?.text !== ';') return null;
  let j = 0; let declared = false;
  if (toks[0]?.text === 'int' || toks[0]?.text === 'long' || toks[0]?.text === 'short') { declared = true; j = 1; }
  if (toks[j]?.kind !== 'ident' || toks[j + 1]?.text !== '=') return null;
  const target = toks[j].text;
  const tree = parseExpr(toks.slice(j + 2, -1));
  if (!tree || tree.k === 'num' || tree.k === 'var') return null;       // nothing to break down
  const steps: MicroStep[] = []; const notes: string[] = []; let ok = true;
  const ev = (n: Node): number => {
    if (n.k === 'num') return n.v;
    if (n.k === 'var') {
      const v = values.get(n.name);
      if (v === undefined) { ok = false; return 0; }
      steps.push({ text: `Read ${n.name}`, value: v });
      return v;
    }
    if (n.k === 'neg') { const v = -ev(n.e); steps.push({ text: `Negate ${show(n.e)}`, value: v }); return v; }
    const a = ev(n.l), b = ev(n.r);
    if ((n.op === '/' || n.op === '%') && b === 0) { ok = false; notes.push('Division by zero is undefined behavior.'); return 0; }
    const v = n.op === '+' ? a + b : n.op === '-' ? a - b : n.op === '*' ? a * b : n.op === '/' ? Math.trunc(a / b) : a - Math.trunc(a / b) * b;
    if (v < INT_MIN || v > INT_MAX) notes.push(`${a} ${n.op} ${b} does not fit in an int: signed overflow is undefined behavior.`);
    if (n.op === '/' && a % b !== 0) notes.push(`${a} / ${b}: integer division truncates toward zero, so the fraction is dropped.`);
    steps.push({ text: `Compute ${a} ${n.op} ${b}${n.l.k === 'bin' || n.r.k === 'bin' ? '' : ''}`, value: v });
    return v;
  };
  const result = ev(tree);
  if (!ok) return null;
  steps.push({ text: `Store ${result} in ${target}${declared ? ' (its initial value)' : ''}`, value: result });
  if (hasSiblingOperands(tree)) notes.push('C does not specify which operand is evaluated first; the order above is one valid order. Operator precedence only decides which operations combine.');
  return { target, declared, tree, steps, result, notes };
}

const hasSiblingOperands = (n: Node): boolean => n.k === 'bin' && (n.l.k !== 'num' && n.r.k !== 'num' || hasSiblingOperands(n.l) || hasSiblingOperands(n.r));
export { show as showExpr };
