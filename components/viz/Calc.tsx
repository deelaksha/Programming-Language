'use client';
// Calculation view: how the current step's values were computed. Everything here is read from the
// expression trace the simulator recorded while it ran (Snapshot.evals): the operands, their types, the
// conversions applied, every intermediate result and the bytes stored. Nothing is recomputed from the source.
import React, { useEffect, useMemo, useState } from 'react';
import type { EvalNode, Snapshot, VarView } from '@/lib/cinterp/types';
import { exactDecimal } from '@/lib/cinterp/float';
import { xfExact } from '@/lib/cinterp/format';
import { ldFromX87 } from '@/lib/cinterp/ldouble';

const OPS = new Set(['bin', 'un', 'post', 'assign', 'init', 'cast', 'cond', 'call', 'index', 'sizeof']);
const BITWISE = new Set(['&', '|', '^']);
const SHIFT = new Set(['<<', '>>', '<<=', '>>=']);
const COMPARE = new Set(['==', '!=', '<', '>', '<=', '>=']);
const ARITH = new Set(['+', '-', '*', '/', '%']);

const OP_NAME: Record<string, string> = {
  '+': 'addition', '-': 'subtraction', '*': 'multiplication', '/': 'division', '%': 'remainder', '&': 'bitwise AND', '|': 'bitwise OR',
  '^': 'bitwise XOR (exclusive OR)', '~': 'bitwise NOT (complement)', '<<': 'left shift', '>>': 'right shift', '==': 'equal to', '!=': 'not equal to',
  '<': 'less than', '>': 'greater than', '<=': 'less than or equal to', '>=': 'greater than or equal to', '&&': 'logical AND', '||': 'logical OR',
  '!': 'logical NOT', '=': 'assignment', '?:': 'conditional operator', '[]': 'array indexing', 'pre++': 'prefix increment', 'pre--': 'prefix decrement',
  '++': 'postfix increment', '--': 'postfix decrement', '*u': 'dereference', '&u': 'address-of', ',': 'comma operator', sizeof: 'sizeof',
};
const opName = (n: EvalNode) => n.kind === 'un' && (n.op === '*' || n.op === '&') ? OP_NAME[n.op + 'u'] : n.kind === 'cast' ? `cast to ${n.type}` : n.kind === 'call' ? `call ${n.op}()` : n.kind === 'init' ? 'initialization' : OP_NAME[n.op] ?? n.op;

/** C type facts for the LP64 x86-64 model */
interface TypeFacts { size: number; signed: boolean; min: string; max: string; align: number; float?: { mant: number; exp: number; x87?: boolean } }
function facts(type: string): TypeFacts | null {
  if (type.endsWith('*')) return { size: 8, signed: false, min: '0', max: '0xffffffffffffffff', align: 8 };
  const I = (size: number, signed: boolean): TypeFacts => {
    const bits = BigInt(size * 8);
    return { size, signed, align: size, min: signed ? String(-(1n << (bits - 1n))) : '0', max: String(signed ? (1n << (bits - 1n)) - 1n : (1n << bits) - 1n) };
  };
  switch (type) {
    case '_Bool': case 'bool': return { size: 1, signed: false, min: '0', max: '1', align: 1 };
    case 'char': case 'signed char': case 'int8_t': return I(1, true);
    case 'unsigned char': case 'uint8_t': return I(1, false);
    case 'short': case 'int16_t': return I(2, true);
    case 'unsigned short': case 'uint16_t': return I(2, false);
    case 'int': case 'int32_t': return I(4, true);
    case 'unsigned int': case 'uint32_t': return I(4, false);
    case 'long': case 'long long': case 'int64_t': case 'ssize_t': case 'ptrdiff_t': case 'intptr_t': return I(8, true);
    case 'unsigned long': case 'unsigned long long': case 'uint64_t': case 'size_t': case 'uintptr_t': return I(8, false);
    case 'float': return { size: 4, signed: true, min: '-3.40282347e+38', max: '3.40282347e+38', align: 4, float: { mant: 23, exp: 8 } };
    case 'double': return { size: 8, signed: true, min: '-1.7976931348623157e+308', max: '1.7976931348623157e+308', align: 8, float: { mant: 52, exp: 11 } };
    // x87 extended: 80 bits used of 16 bytes; the integer bit is stored, not hidden
    case 'long double': return { size: 16, signed: true, min: '-1.18973149535723176502e+4932', max: '1.18973149535723176502e+4932', align: 16, float: { mant: 63, exp: 15, x87: true } };
  }
  return null;
}

const bitsOf = (n: EvalNode): string => n.pattern !== undefined && n.bits ? BigInt('0x' + n.pattern).toString(2).padStart(n.bits, '0') : '';
const hexOf = (n: EvalNode) => n.pattern !== undefined && n.bits ? '0x' + n.pattern.padStart(n.bits / 4, '0') : '';
/** the number of low bits worth showing for a set of bit strings: whole bytes, at least 8 */
function shownWidth(rows: string[], extra = 0): number {
  const full = Math.max(...rows.map(r => r.length));
  let need = 1;
  for (const r of rows) { const i = r.indexOf('1'); if (i >= 0) need = Math.max(need, r.length - i); }
  return Math.min(full, Math.max(8, Math.ceil((need + extra) / 8) * 8));
}
const low = (s: string, w: number) => s.slice(-w).padStart(w, '0');

function flatten(root: EvalNode): EvalNode[] {
  const out: EvalNode[] = [];
  const walk = (n: EvalNode) => { n.kids.forEach(walk); out.push(n); };
  walk(root);
  return out;
}
const isOp = (n: EvalNode) => OPS.has(n.kind);

/** does this step deserve the calculation view first? */
export function calcWorthy(s: Snapshot | undefined): boolean {
  if (!s?.evals?.length) return false;
  return s.evals.some(r => flatten(r).some(n => (n.kind === 'bin' && n.op !== ',') || n.kind === 'cast' || (n.kind === 'un' && ['~', '-', '!'].includes(n.op))
    || (n.kind === 'assign' && n.op !== '=') || (n.kind === 'init' && !!n.conv?.length) || (n.kind === 'init' && /float|double/.test(n.type))));
}

export default function CalcView({ snap, stepKey }: { snap: Snapshot; stepKey: string | number }) {
  const roots = snap.evals ?? [];
  const [ri, setRi] = useState(roots.length - 1);
  const root = roots[Math.min(ri, roots.length - 1)] ?? roots[0];
  const ops = useMemo(() => root ? flatten(root).filter(isOp) : [], [root]);
  const [upto, setUpto] = useState(ops.length);           // expression-level stepping: operations shown so far
  const [sel, setSel] = useState<EvalNode | null>(null);
  useEffect(() => { setRi(roots.length - 1); setSel(null); }, [stepKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setUpto(ops.length); setSel(null); }, [ops]);
  if (!root) return <p className="empty">This step evaluated no expression.</p>;
  // a tree helps only when operators are nested; one operation is explained by its own diagram alone
  const nested = ops.filter(o => o.kind !== 'init' && !(o.kind === 'assign' && o.op === '=')).length >= 2;
  const order = new Map(ops.map((o, i) => [o, i + 1]));
  const shown = new Set(ops.slice(0, upto));
  // the node explained below: the one picked, else the last operation reached, preferring the operation inside a store
  const last = ops[upto - 1];
  const focus = sel ?? (upto < ops.length ? last : (root.kind === 'init' || (root.kind === 'assign' && root.op === '=')) && root.kids[0] && isOp(root.kids[0]) && root.kids[0].kind !== 'call' ? root.kids[0] : root);
  return (
    <div className="calc" aria-label="Calculation">
      {roots.length > 1 && (
        <div className="seg sm calc-roots" role="group" aria-label="Expression">
          {roots.map((r, i) => <button key={i} className={i === ri ? 'on' : ''} onClick={() => { setRi(i); setSel(null); }}><code>{r.src}</code></button>)}
        </div>
      )}
      {nested && (
        <div className="calc-step">
          <button className="btn sm" disabled={upto <= 1} onClick={() => { setUpto(u => Math.max(1, u - 1)); setSel(null); }} aria-label="Previous operation">◀</button>
          <span className="mono small">operation {Math.min(upto, ops.length)} of {ops.length}{upto <= ops.length && last ? `: ${opName(last)}` : ''}</span>
          <button className="btn sm" disabled={upto >= ops.length} onClick={() => { setUpto(u => Math.min(ops.length, u + 1)); setSel(null); }} aria-label="Next operation">▶</button>
          {upto < ops.length && <button className="btn sm ghost" onClick={() => setUpto(ops.length)}>Show all</button>}
        </div>
      )}
      {nested && <div className="ct-wrap">
        <ul className="ct-tree"><TreeNode n={root} focus={focus} onPick={setSel} done={n => shown.has(n)} order={order} /></ul>
      </div>}
      {nested && <p className="calc-note small">Precedence and parentheses decide how the operators group (the tree). The numbers give the order this run used: C leaves the order of evaluating most operands unspecified, so a compiler may compute sibling branches in either order.</p>}
      <Detail n={focus} snap={snap} key={`${stepKey}-${focus.seq}-${focus.src}`} store={focus !== root && root.target && root.kids[0] === focus ? root : undefined} />
    </div>
  );
}

function TreeNode({ n, focus, onPick, done, order }: { n: EvalNode; focus: EvalNode; onPick: (n: EvalNode) => void; done: (n: EvalNode) => boolean; order: Map<EvalNode, number> }) {
  // operands are read before their operator; an operator not reached yet shows '?'
  const ready = n.kind !== 'skipped' && (!isOp(n) || done(n));
  const label = n.kind === 'init' ? `${n.target?.name} =` : n.kind === 'assign' ? `${n.target?.name ?? ''} ${n.op}` : n.kind === 'lit' ? (/^[-\d'.]/.test(n.src) ? '' : n.src) : n.kind === 'var' || n.kind === 'str' || n.kind === 'member' ? n.src
    : n.kind === 'un' || n.kind === 'post' ? n.op.replace('pre', '') : n.kind === 'call' ? `${n.op}()` : n.kind === 'skipped' ? n.src : n.op;
  return (
    <li>
      <button className={`ct-node k-${n.kind} ${n === focus ? 'on' : ''} ${ready ? '' : 'pending'} ${n.ub ? 'ub' : ''}`} onClick={() => onPick(n)}
        aria-label={`${opName(n)} ${n.src}: ${ready ? n.value : 'not computed yet'}`}>
        {order.get(n) ? <span className="ct-seq">{order.get(n)}</span> : null}
        {label && <span className="ct-op">{label}</span>}
        {n.kind === 'skipped' ? <span className="ct-val skip">not evaluated</span> : <span className="ct-val">{ready ? n.value : '?'}</span>}
        {n.kind !== 'skipped' && <span className="ct-type">{n.type}</span>}
      </button>
      {n.kids.length > 0 && <ul>{n.kids.map((k, i) => <TreeNode key={i} n={k} focus={focus} onPick={onPick} done={done} order={order} />)}</ul>}
    </li>
  );
}

/** the diagram for one operation */
function Detail({ n, snap, store }: { n: EvalNode; snap: Snapshot; store?: EvalNode }) {
  const kids = n.kids.filter(k => k.kind !== 'skipped');
  let body: React.ReactNode = null;
  const op = n.kind === 'assign' && n.op !== '=' ? n.op.slice(0, -1) : n.op;
  if ((n.kind === 'bin' || (n.kind === 'assign' && n.op !== '=')) && BITWISE.has(op) && kids.length === 2) body = <BitOp n={n} a={kids[0]} b={kids[1]} op={op} />;
  else if (n.kind === 'un' && n.op === '~') body = <BitOp n={n} a={kids[0]} op="~" />;
  else if ((n.kind === 'bin' || n.kind === 'assign') && SHIFT.has(n.op) && kids.length === 2) body = <Shift n={n} a={kids[0]} b={kids[1]} op={op} />;
  else if ((n.kind === 'bin' || n.kind === 'assign') && ARITH.has(op) && kids.length === 2) body = /float|double/.test(n.type) ? <FloatOp n={n} a={kids[0]} b={kids[1]} op={op} /> : <Arith n={n} a={kids[0]} b={kids[1]} op={op} />;
  else if (n.kind === 'bin' && COMPARE.has(n.op)) body = <Compare n={n} a={kids[0]} b={kids[1]} />;
  else if (n.kind === 'bin' && (n.op === '&&' || n.op === '||')) body = <Logical n={n} />;
  else if (n.kind === 'cond') body = <Logical n={n} />;
  return (
    <section className="calc-detail" aria-live="polite">
      <h4><span className="calc-opname">{opName(n).charAt(0).toUpperCase() + opName(n).slice(1)}</span> <code>{n.src}</code> → <b className="mono">{n.value || '(stopped)'}</b> <span className="ct-type">{n.type}</span></h4>
      {body}
      {n.conv?.map((c, i) => <Conversion key={i} c={c} n={n} />)}
      {n.note && <p className="calc-callout note">{n.note}</p>}
      {n.ub && <p className="calc-callout ub" role="alert"><b>Undefined behavior or error:</b> {n.ub}</p>}
      {n.target && <Store n={n} snap={snap} />}
      {!n.target && !body && !n.conv?.length && /float|double/.test(n.type) && n.pattern && <Ieee n={n} />}
      {!n.target && !body && !n.conv?.length && !/float|double/.test(n.type) && n.bits && n.pattern !== undefined && <Repr n={n} />}
      {store && <>{store.conv?.map((c, i) => <Conversion key={i} c={c} n={store} />)}{store.note && <p className="calc-callout note">{store.note}</p>}<Store n={store} snap={snap} brief={/float|double/.test(store.type) && /float|double/.test(n.type)} /></>}
    </section>
  );
}

function Cells({ bits, cls, label, value, mark }: { bits: string; cls?: (i: number) => string; label: string; value?: string; mark?: string }) {
  return (
    <div className={`bc-row ${mark ?? ''}`}>
      <span className="bc-label">{label}</span>
      <span className="bc-cells">{[...bits].map((b, i) => <span key={i} className={`bc ${b === '1' ? 'one' : 'zero'} ${cls?.(i) ?? ''} ${(bits.length - i) % 8 === 0 && i ? 'byte' : ''}`}>{b}</span>)}</span>
      {value !== undefined && <span className="bc-val mono">{value}</span>}
    </div>
  );
}
function Ruler({ w }: { w: number }) {
  return (
    <div className="bc-row ruler" aria-hidden>
      <span className="bc-label">bit</span>
      <span className="bc-cells">{Array.from({ length: w }, (_, i) => <span key={i} className={`bc idx ${(w - i) % 8 === 0 && i ? 'byte' : ''}`}>{(w - 1 - i) % 4 === 0 ? w - 1 - i : ''}</span>)}</span>
    </div>
  );
}
const trimNote = (w: number, full: number) => w < full ? <p className="small muted">Bits {full - 1}…{w} are 0 in every row and are not drawn ({full}-bit values).</p> : null;

function BitOp({ n, a, b, op }: { n: EvalNode; a: EvalNode; b?: EvalNode; op: string }) {
  const A = bitsOf(a), B = b ? bitsOf(b) : '', R = bitsOf(n);
  if (!R) return null;
  // operands narrower than the result were promoted: show them at the result's width
  const pad = (s: string, src: EvalNode) => s.length >= R.length ? s.slice(-R.length) : (src.value.trim().startsWith('-') ? s.padStart(R.length, '1') : s.padStart(R.length, '0'));
  const a2 = pad(A, a), b2 = b ? pad(B, b) : '';
  const w = shownWidth(b ? [a2, b2, R] : [a2, R]);
  const ra = low(a2, w), rb = low(b2, w), rr = low(R, w);
  const rule = (x: string, y: string) => op === '&' ? x === '1' && y === '1' : op === '|' ? x === '1' || y === '1' : op === '^' ? x !== y : x === '0';
  const combos = new Set([...rr].map((_, i) => `${ra[i]}${b ? rb[i] : ''}`));
  return (
    <div className="bitop">
      <div className="bc-grid">
        <Ruler w={w} />
        <Cells bits={ra} label={a.src} value={`${a.value}  ${hexOf(a)}`} />
        {b && <Cells bits={rb} label={b.src} value={`${b.value}  ${hexOf(b)}`} />}
        <div className="bc-row op"><span className="bc-label">{op === '~' ? 'NOT' : op === '&' ? 'AND' : op === '|' ? 'OR' : 'XOR'}</span><span className="bc-cells bc-rule" style={{ width: `calc(${w} * var(--bc))` }} /></div>
        <Cells bits={rr} label="result" cls={i => rule(ra[i], rb[i]) ? 'hit' : ''} value={`${n.value}  ${hexOf(n)}`} mark="result" />
      </div>
      {trimNote(w, R.length)}
      <table className="truth" aria-label={`truth table for ${op}`}>
        <thead><tr>{b ? <><th>a</th><th>b</th></> : <th>a</th>}<th>a {op} {b ? 'b' : ''}</th></tr></thead>
        <tbody>
          {(b ? ['00', '01', '10', '11'] : ['0', '1']).map(c => (
            <tr key={c} className={combos.has(c) ? 'used' : ''}>{[...c].map((x, i) => <td key={i}>{x}</td>)}<td><b>{rule(c[0], c[1] ?? '') ? 1 : 0}</b></td></tr>
          ))}
        </tbody>
      </table>
      <p className="small">Each result bit depends only on the bits in the same column. Highlighted result cells are the columns where {op === '&' ? 'both bits are 1' : op === '|' ? 'at least one bit is 1' : op === '^' ? 'the bits differ' : 'the bit was 0'}; highlighted table rows are the combinations that occur.</p>
    </div>
  );
}

function Shift({ n, a, b, op }: { n: EvalNode; a: EvalNode; b: EvalNode; op: string }) {
  const R = bitsOf(n); const A0 = bitsOf(a);
  if (!R) return null;
  const A = A0.length >= R.length ? A0.slice(-R.length) : (a.value.trim().startsWith('-') ? A0.padStart(R.length, '1') : A0.padStart(R.length, '0'));
  const k = Number(b.value) & (R.length - 1);
  const left = op === '<<';
  const w = shownWidth([A, R], left ? k : 0);
  const ra = low(A, w), rr = low(R, w);
  const lost = left ? A.slice(0, k) : A.slice(A.length - k);
  const sign = !left && /^-/.test(a.value);
  return (
    <div className="shift" style={{ '--n': left ? k : -k } as React.CSSProperties}>
      <div className="bc-grid">
        <Ruler w={w} />
        <Cells bits={ra} label={a.src} value={`${a.value}  ${hexOf(a)}`} />
        <div className="bc-row op"><span className="bc-label">{op} {k}</span><span className="small muted">every bit moves {k} place{k === 1 ? '' : 's'} {left ? 'toward the most significant end (left)' : 'toward the least significant end (right)'}</span></div>
        <Cells bits={rr} label="result" mark="result moving" value={`${n.value}  ${hexOf(n)}`}
          cls={i => { const pos = w - 1 - i; return left ? (pos < k ? 'fill' : 'moved') : (pos >= w - k ? 'fill' : 'moved'); }} />
      </div>
      {trimNote(w, R.length)}
      <p className="small">
        {k === 0 ? 'Shifting by 0 leaves the value unchanged.' : <>
          New bits shifted in are <span className="bc one fill inline">{sign ? '1' : '0'}</span>{sign ? ' (gcc copies the sign bit into a negative signed value: an arithmetic shift)' : ''}.
          {' '}{lost.includes('1') ? <>The bit(s) <code>{lost}</code> shifted out of the {R.length}-bit value are lost.</> : `The ${k} bit(s) shifted out were 0.`}
          {' '}{left ? `For values that do not overflow, x << ${k} = x × ${2 ** k}.` : `For non-negative values, x >> ${k} = x / ${2 ** k}, rounded down.`}
        </>}
      </p>
    </div>
  );
}

function Arith({ n, a, b, op }: { n: EvalNode; a: EvalNode; b: EvalNode; op: string }) {
  const ok = /^-?\d+$/.test(a.value.split(' ')[0]) && /^-?\d+$/.test(b.value.split(' ')[0]);
  if (!ok) return null;
  const x = BigInt(a.value.split(' ')[0]), y = BigInt(b.value.split(' ')[0]);
  if (op === '/' || op === '%') {
    if (y === 0n) return null;
    const q = x / y, r = x % y;
    return (
      <div className="arith">
        <div className="eq mono"><span>{String(x)}</span> = <span>{String(y)}</span> × <span className={op === '/' ? 'hl' : ''}>{String(q)}</span> + <span className={op === '%' ? 'hl' : ''}>{String(r)}</span></div>
        <p className="small">Integer division gives the quotient {String(q)} {x % y !== 0n ? `(the exact ${Number(x) / Number(y)} truncated toward zero)` : ''} and the remainder {String(r)}; <code>{op}</code> returns the {op === '/' ? 'quotient' : 'remainder'}. {r !== 0n && x < 0n ? 'The remainder has the sign of the dividend.' : ''}</p>
      </div>
    );
  }
  const exact = op === '+' ? x + y : op === '-' ? x - y : x * y;
  // binary column arithmetic with carries or borrows, for small non-negative operands
  const binary = (op === '+' || op === '-') && x >= 0n && y >= 0n && x < 1n << 32n && y < 1n << 32n && (op === '+' || x >= y);
  let rows: React.ReactNode = null;
  if (binary) {
    const r = op === '+' ? x + y : x - y;
    const w = Math.max(8, Math.ceil(Math.max(x.toString(2).length, y.toString(2).length, r.toString(2).length) / 8) * 8);
    const xs = x.toString(2).padStart(w, '0'), ys = y.toString(2).padStart(w, '0'), rs = r.toString(2).padStart(w, '0');
    const carry: string[] = Array(w).fill(' ');
    let c = 0;
    for (let i = w - 1; i >= 0; i--) {
      const p = +xs[i], q = +ys[i];
      if (op === '+') { const s = p + q + c; c = s >> 1; if (i > 0 && c) carry[i - 1] = '1'; }
      else { const s = p - q - c; c = s < 0 ? 1 : 0; if (i > 0 && c) carry[i - 1] = '1'; }
    }
    rows = (
      <div className="bc-grid">
        <div className="bc-row carry"><span className="bc-label">{op === '+' ? 'carry' : 'borrow'}</span><span className="bc-cells">{carry.map((ch, i) => <span key={i} className={`bc carry ${(w - i) % 8 === 0 && i ? 'byte' : ''}`}>{ch === '1' ? '1' : ''}</span>)}</span></div>
        <Cells bits={xs} label={a.src} value={String(x)} />
        <Cells bits={ys} label={`${op} ${b.src}`} value={String(y)} />
        <div className="bc-row op"><span className="bc-label" /><span className="bc-cells bc-rule" style={{ width: `calc(${w} * var(--bc))` }} /></div>
        <Cells bits={rs} label="result" mark="result" value={String(r)} />
      </div>
    );
  }
  return (
    <div className="arith">
      <div className="eq mono"><span>{String(x)}</span> {op === '*' ? '×' : op} <span>{String(y)}</span> = <span className="hl">{String(exact)}</span>{n.value.split(' ')[0] !== String(exact) && <> → stored in {n.bits} bits as <span className="hl">{n.value}</span></>}</div>
      {rows}
      {binary && <p className="small">{op === '+' ? 'Column by column from the right: 1 + 1 = 10 in binary, so the 1 is carried into the next column.' : 'Column by column from the right: where the top bit is smaller, 1 is borrowed from the next column.'}</p>}
    </div>
  );
}

function FloatOp({ n, a, b, op }: { n: EvalNode; a: EvalNode; b: EvalNode; op: string }) {
  return (
    <div className="arith">
      <div className="eq mono"><span>{a.value}</span> {op === '*' ? '×' : op} <span>{b.value}</span> = <span className="hl">{n.value}</span></div>
      <p className="small">Floating-point arithmetic computes the exact result and rounds it to the nearest value the {n.type} format can hold (IEEE 754, round to nearest, ties to even).</p>
      <Ieee n={n} />
    </div>
  );
}

function Ieee({ n }: { n: EvalNode }) {
  const f = facts(n.type)?.float;
  const bits = bitsOf(n);
  if (!f || !bits) return null;
  const x87 = !!f.x87;
  const s = bits[0], e = bits.slice(1, 1 + f.exp), ib = x87 ? bits[1 + f.exp] : '', m = bits.slice(1 + f.exp + (x87 ? 1 : 0));
  const bias = (1 << (f.exp - 1)) - 1; const ev = parseInt(e, 2);
  const special = ev === (1 << f.exp) - 1 ? (/[1]/.test(m) ? 'NaN (all exponent bits 1, fraction not 0)' : 'infinity (all exponent bits 1, fraction 0)') : ev === 0 ? (/[1]/.test(m) ? `subnormal: ${x87 ? 'integer bit 0' : 'no hidden 1'}, exponent fixed at ${1 - bias}` : 'zero') : null;
  const exact = x87 ? xfExact(ldFromX87(BigInt('0x' + n.pattern))) : (() => {
    const x = n.type === 'float' ? new DataView(new Uint32Array([parseInt(n.pattern!, 16)]).buffer).getFloat32(0, true) : (() => { const dv = new DataView(new ArrayBuffer(8)); dv.setBigUint64(0, BigInt('0x' + n.pattern)); return dv.getFloat64(0); })();
    return Number.isFinite(x) ? exactDecimal(x) : null;
  })();
  return (
    <div className="ieee">
      <div className="ieee-fields" role="img" aria-label={`${x87 ? 'x87 extended' : 'IEEE 754'} ${n.type}: sign ${s}, exponent ${e}${x87 ? `, integer bit ${ib}` : ''}, fraction ${m}`}>
        <span className="f sign" title="sign"><b>sign</b>{s}</span>
        <span className="f exp" title="exponent"><b>exponent ({f.exp} bits)</b><span className="mono">{e}</span></span>
        {x87 && <span className="f int" title="the integer bit: stored explicitly in the x87 format"><b>integer bit</b><span className="mono">{ib}</span></span>}
        <span className="f mant" title="fraction"><b>fraction ({f.mant} bits)</b><span className="mono">{m}</span></span>
      </div>
      <p className="small mono">
        {special ? special : <>(−1)<sup>{s}</sup> × {x87 ? ib : 1}.{m.replace(/0+$/, '') || '0'}₂ × 2<sup>{ev} − {bias} = {ev - bias}</sup></>}
      </p>
      {x87 && <p className="small">long double on x86-64 is the x87 <b>80-bit extended</b> format: unlike float and double, the leading 1 (the integer bit) is stored, so the significand has 64 bits. The object takes 16 bytes; the last 6 are padding that only keeps it 16-byte aligned.</p>}
      {exact && !special?.startsWith('NaN') && !special?.startsWith('inf') && <p className="small">Value actually stored: <code className="mono">{exact}</code>{exact.replace(/\.0$/, '') !== n.value.replace(/\.0$/, '') ? ' — the printed value is the shortest decimal that reads back as the same bits.' : ''}</p>}
    </div>
  );
}

function Compare({ n, a, b }: { n: EvalNode; a?: EvalNode; b?: EvalNode }) {
  if (!a || !b) return null;
  const t = n.value === '1';
  return (
    <div className="cmp">
      <div className="eq mono"><span>{a.value}</span> {n.op} <span>{b.value}</span> → <span className={t ? 'ok' : 'no'}>{n.value} ({t ? 'true' : 'false'})</span></div>
      <p className="small">A comparison has type int: 1 when the relation holds, 0 when it does not.</p>
    </div>
  );
}

function Logical({ n }: { n: EvalNode }) {
  return (
    <ol className="logic">
      {n.kids.map((k, i) => (
        <li key={i} className={k.kind === 'skipped' ? 'skip' : ''}>
          <code>{k.src}</code> {k.kind === 'skipped' ? <span className="muted">— {k.note}</span> : <>→ <b className="mono">{k.value}</b> ({k.value === '0' || k.value === '0.0' || k.value === 'NULL' ? 'false' : 'true'})</>}
        </li>
      ))}
    </ol>
  );
}

function Conversion({ c, n }: { c: NonNullable<EvalNode['conv']>[number]; n: EvalNode }) {
  const from = facts(c.from), to = facts(c.to);
  const intBoth = from && to && !from.float && !to.float;
  let bits: React.ReactNode = null;
  if (intBoth && /^-?\d+/.test(c.before) && /^-?\d+/.test(c.after)) {
    const fb = from!.size * 8, tb = to!.size * 8;
    const bv = BigInt.asUintN(fb, BigInt(c.before.split(' ')[0])).toString(2).padStart(fb, '0');
    const av = BigInt.asUintN(tb, BigInt(c.after.split(' ')[0])).toString(2).padStart(tb, '0');
    const w = Math.max(fb, tb);
    const shownW = Math.min(w, Math.max(16, shownWidth([bv, av])));
    bits = (
      <div className="bc-grid">
        <Cells bits={low(bv.padStart(w, ' '), shownW).replace(/ /g, '·')} label={`${c.from}`} value={c.before} cls={i => (shownW - 1 - i) >= fb ? 'absent' : (shownW - 1 - i) >= tb ? 'drop' : ''} />
        <Cells bits={low(av.padStart(w, ' '), shownW).replace(/ /g, '·')} label={`${c.to}`} value={c.after} mark="result" cls={i => (shownW - 1 - i) >= tb ? 'absent' : (shownW - 1 - i) >= fb ? 'ext' : ''} />
      </div>
    );
  }
  return (
    <div className="conv">
      <p><b>Conversion</b> of <code>{c.what}</code>: {c.from} {from ? `(${from.size} byte${from.size > 1 ? 's' : ''})` : ''} → {c.to} {to ? `(${to.size} byte${to.size > 1 ? 's' : ''})` : ''}: <span className="mono">{c.before}</span> becomes <span className="mono">{c.after}</span>.</p>
      <p className="small muted">{c.why}.{intBoth && to!.size < from!.size ? ' Only the low bits fit; the struck-out bits are dropped.' : intBoth && to!.size > from!.size ? (from!.signed ? ' Widening a signed value copies its sign bit into the new bits (sign extension).' : ' Widening an unsigned value fills the new bits with 0 (zero extension).') : ''}</p>
      {bits}
    </div>
  );
}

function Repr({ n }: { n: EvalNode }) {
  const bits = bitsOf(n); const w = shownWidth([bits]);
  return <div className="bc-grid"><Ruler w={w} /><Cells bits={low(bits, w)} label="bits" value={`${n.value}  ${hexOf(n)}`} mark="result" /></div>;
}

/** the object written: its type, range, and the bytes now in memory */
function Store({ n, snap, brief = false }: { n: EvalNode; snap: Snapshot; brief?: boolean }) {
  const t = n.target!;
  const all: VarView[] = [...snap.frames.flatMap(f => f.vars), ...snap.globals];
  const f = facts(n.type);
  const v = all.find(x => t.addr >= x.addr && t.addr < x.addr + Math.max(1, x.size));
  const off = v ? t.addr - v.addr : 0;
  const size = f?.size ?? (v ? v.size - off : 0);
  const bytes = v ? v.bytes.slice(off, off + size) : [];
  return (
    <div className="store">
      <p><b>{t.name}</b> {t.before !== '?' && t.before !== t.after ? <>changes from <span className="mono">{t.before}</span> to</> : 'now holds'} <b className="mono">{t.after}</b>{n.bits && n.pattern !== undefined && !/float|double/.test(n.type) ? <> = <span className="mono">{hexOf(n)}</span></> : null}.</p>
      {f && (
        <dl className="type-card">
          <div><dt>type</dt><dd>{n.type}</dd></div>
          <div><dt>size</dt><dd>{f.size} byte{f.size > 1 ? 's' : ''} ({f.size * 8} bits)</dd></div>
          <div><dt>alignment</dt><dd>{f.align}</dd></div>
          <div><dt>{f.float ? 'format' : 'signedness'}</dt><dd>{f.float ? `IEEE 754 binary${f.size * 8}` : f.signed ? "signed (two's complement)" : 'unsigned'}</dd></div>
          <div><dt>range</dt><dd className="mono">{f.min} … {f.max}</dd></div>
        </dl>
      )}
      {!/float|double/.test(n.type) && n.bits && n.pattern !== undefined && <Repr n={n} />}
      {/float|double/.test(n.type) && !brief && <Ieee n={n} />}
      {bytes.length > 0 && (
        <div className="bytes">
          <span className="small muted">In memory at {'0x' + t.addr.toString(16)}, lowest address first (x86-64 is little-endian: the least significant byte comes first):</span>
          <div className="byte-row">{bytes.map((b, i) => <span key={i} className="byte" title={'0x' + (t.addr + i).toString(16)}><b className="mono">{b.toString(16).padStart(2, '0')}</b><small>+{i}</small></span>)}</div>
        </div>
      )}
    </div>
  );
}
