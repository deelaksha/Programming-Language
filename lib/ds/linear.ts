// Step generators for the array-based linear structures: stack, ring-buffer queue, deque, bracket matching,
// and the growable (dynamic) array. Each mirrors the C code used in the Module 7 lessons.
import { DsStep, Rec, deep } from './oplab';

export const CAP = 8;

// ---------- stack: int a[CAP]; int top = -1; ----------
export interface StackS { a: (number | null)[]; top: number }
export type StackOp = { kind: 'push'; v: number } | { kind: 'pop' } | { kind: 'peek' };
export const newStack = (): StackS => ({ a: Array(CAP).fill(null), top: -1 });

export function traceStack(s0: StackS, op: StackOp): DsStep<StackS>[] {
  const R = new Rec(deep(s0), deep);
  const s = R.s;
  if (op.kind === 'push') {
    R.step(`push(${op.v}): is there room? top + 1 = ${s.top + 1}, capacity is ${CAP}.`, { ptr: { top: s.top } });
    if (s.top + 1 >= CAP) { R.step(`Stack overflow: top = ${s.top} is already the last slot. push must refuse (return an error).`, { tone: 'err', ptr: { top: s.top } }); return R.steps; }
    s.top++;
    R.step(`top++ → top = ${s.top}.`, { ptr: { top: s.top }, hl: [s.top] });
    s.a[s.top] = op.v;
    R.step(`a[${s.top}] = ${op.v}. The new value is on top — Last In.`, { tone: 'ok', ptr: { top: s.top }, hl: [s.top] });
  } else {
    R.step(`${op.kind}(): is the stack empty? top = ${s.top}.`, { ptr: { top: s.top } });
    if (s.top < 0) { R.step(`Stack underflow: top = -1 means empty. ${op.kind} must report an error instead of reading a[-1].`, { tone: 'err', ptr: { top: s.top } }); return R.steps; }
    const v = s.a[s.top]!;
    if (op.kind === 'peek') { R.step(`peek returns a[${s.top}] = ${v} and leaves the stack unchanged.`, { tone: 'ok', ptr: { top: s.top }, hl: [s.top] }); return R.steps; }
    R.step(`value = a[${s.top}] = ${v} — the Last In is the First Out.`, { ptr: { top: s.top }, hl: [s.top] });
    s.a[s.top] = null; s.top--;
    R.step(`top-- → top = ${s.top}. pop returns ${v}. (The old slot is simply ignored from now on.)`, { tone: 'ok', ptr: { top: s.top } });
  }
  return R.steps;
}

// ---------- bracket matching with a stack of chars ----------
export interface BracketS { text: string; pos: number; stack: string[]; ok?: boolean }
const PAIR: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
export function traceBrackets(text: string): DsStep<BracketS>[] {
  const R = new Rec<BracketS>({ text, pos: -1, stack: [] }, deep);
  const s = R.s;
  R.step(`Scan "${text}" left to right. Push every opening bracket; every closing bracket must match the top.`);
  for (let i = 0; i < text.length; i++) {
    const c = text[i]; s.pos = i;
    if ('([{'.includes(c)) { s.stack.push(c); R.step(`'${c}' opens: push it. Stack depth ${s.stack.length}.`, { hl: [i] }); }
    else if (c in PAIR) {
      if (!s.stack.length) { s.ok = false; R.step(`'${c}' closes, but the stack is empty: nothing to match. Unbalanced.`, { tone: 'err', hl: [i] }); return R.steps; }
      const t = s.stack[s.stack.length - 1];
      if (t !== PAIR[c]) { s.ok = false; R.step(`'${c}' closes, but the top is '${t}': wrong kind of bracket. Unbalanced.`, { tone: 'err', hl: [i] }); return R.steps; }
      s.stack.pop(); R.step(`'${c}' matches the top '${t}': pop it.`, { hl: [i] });
    } else R.step(`'${c}' is not a bracket: skip it.`, { hl: [i] });
  }
  s.pos = text.length;
  s.ok = s.stack.length === 0;
  R.step(s.ok ? 'End of text and the stack is empty: balanced.' : `End of text but ${s.stack.length} bracket(s) were never closed: unbalanced.`, { tone: s.ok ? 'ok' : 'err' });
  return R.steps;
}

// ---------- ring buffer queue / deque: int a[CAP]; int head, tail, count; ----------
export interface RingS { a: (number | null)[]; head: number; tail: number; count: number }
export type RingOp = { kind: 'push_back' | 'push_front'; v: number } | { kind: 'pop_front' | 'pop_back' };
export const newRing = (): RingS => ({ a: Array(CAP).fill(null), head: 0, tail: 0, count: 0 });

export function traceRing(s0: RingS, op: RingOp, queue: boolean): DsStep<RingS>[] {
  const R = new Rec(deep(s0), deep);
  const s = R.s;
  const ptr = () => ({ head: s.head, tail: s.tail });
  const name = queue ? (op.kind === 'push_back' ? `enqueue(${(op as { v: number }).v})` : 'dequeue()') : op.kind === 'push_back' || op.kind === 'push_front' ? `${op.kind}(${op.v})` : `${op.kind}()`;
  if (op.kind === 'push_back' || op.kind === 'push_front') {
    R.step(`${name}: is it full? count = ${s.count}, capacity ${CAP}.`, { ptr: ptr() });
    if (s.count === CAP) { R.step(`Full: count == ${CAP}. Without the count field, head == tail would look exactly like "empty" — that is why we keep count.`, { tone: 'err', ptr: ptr() }); return R.steps; }
    if (op.kind === 'push_back') {
      s.a[s.tail] = op.v;
      R.step(`a[tail] = a[${s.tail}] = ${op.v}. tail always points at the next free slot at the back.`, { ptr: ptr(), hl: [s.tail] });
      const old = s.tail; s.tail = (s.tail + 1) % CAP;
      R.step(`tail = (${old} + 1) % ${CAP} = ${s.tail}.${old === CAP - 1 ? ' It wrapped around to the start of the array.' : ''}`, { ptr: ptr(), hl: [s.tail] });
    } else {
      const old = s.head; s.head = (s.head - 1 + CAP) % CAP;
      R.step(`head = (${old} - 1 + ${CAP}) % ${CAP} = ${s.head}.${old === 0 ? ' It wrapped around to the end of the array.' : ''}`, { ptr: ptr(), hl: [s.head] });
      s.a[s.head] = op.v;
      R.step(`a[head] = a[${s.head}] = ${op.v}: it is the new front.`, { ptr: ptr(), hl: [s.head] });
    }
    s.count++;
    R.step(`count++ → ${s.count}.`, { tone: 'ok', ptr: ptr() });
  } else {
    R.step(`${name}: is it empty? count = ${s.count}.`, { ptr: ptr() });
    if (s.count === 0) { R.step('Empty: nothing to remove. Report an error instead of returning a stale value.', { tone: 'err', ptr: ptr() }); return R.steps; }
    let v: number, at: number;
    if (op.kind === 'pop_front') {
      at = s.head; v = s.a[at]!;
      R.step(`value = a[head] = a[${at}] = ${v} — the oldest element: First In, First Out.`, { ptr: ptr(), hl: [at] });
      s.a[at] = null; s.head = (s.head + 1) % CAP;
      R.step(`head = (${at} + 1) % ${CAP} = ${s.head}.${at === CAP - 1 ? ' It wrapped around.' : ''}`, { ptr: ptr(), hl: [s.head] });
    } else {
      const old = s.tail; s.tail = (s.tail - 1 + CAP) % CAP; at = s.tail; v = s.a[at]!;
      R.step(`tail = (${old} - 1 + ${CAP}) % ${CAP} = ${s.tail}; value = a[${at}] = ${v}.`, { ptr: ptr(), hl: [at] });
      s.a[at] = null;
    }
    s.count--;
    R.step(`count-- → ${s.count}. Returned ${v}.`, { tone: 'ok', ptr: ptr() });
  }
  return R.steps;
}

// ---------- dynamic array: int *data; size_t size, cap; growth by doubling ----------
export interface DynS { cap: number; data: (number | null)[]; size: number; addr: number; next?: { cap: number; data: (number | null)[]; addr: number }; pushes: number; copies: number }
export type DynOp = { kind: 'push'; v: number } | { kind: 'pop' };
export const newDyn = (): DynS => ({ cap: 1, data: [null], size: 0, addr: 0x4052a0, pushes: 0, copies: 0 });

export function traceDyn(s0: DynS, op: DynOp): DsStep<DynS>[] {
  const R = new Rec(deep(s0), deep);
  const s = R.s;
  if (op.kind === 'pop') {
    if (s.size === 0) { R.step('pop on an empty array: size is 0, nothing to remove.', { tone: 'err' }); return R.steps; }
    s.size--; const v = s.data[s.size]; s.data[s.size] = null;
    R.step(`size-- → ${s.size}; returned ${v}. The capacity stays ${s.cap} — shrinking is optional (a common rule: halve when only a quarter is used).`, { tone: 'ok', hl: [s.size] });
    return R.steps;
  }
  R.step(`push(${op.v}): size = ${s.size}, capacity = ${s.cap}.${s.size < s.cap ? ' There is room.' : ' The block is full.'}`);
  if (s.size === s.cap) {
    const nc = s.cap * 2;
    s.next = { cap: nc, data: Array(nc).fill(null), addr: s.addr + 0x40 + s.cap * 4 };
    R.step(`Grow: allocate a new block of ${nc} ints (double the capacity). realloc usually has to do exactly this when the block cannot be extended in place.`, { tone: 'warn' });
    for (let k = 0; k < s.size; k++) {
      s.next.data[k] = s.data[k]; s.copies++;
      R.step(`Copy element ${k} (${s.data[k]}) into the new block. Copies so far: ${s.copies}.`, { hl: [k] });
    }
    s.cap = nc; s.data = s.next.data; s.addr = s.next.addr; s.next = undefined;
    R.step(`free the old block and point data at the new one. Capacity is now ${nc}.`);
  }
  s.data[s.size] = op.v; s.size++; s.pushes++;
  R.step(`data[${s.size - 1}] = ${op.v}; size++ → ${s.size}. Average copies per push so far: ${(s.copies / s.pushes).toFixed(2)} — with doubling it never exceeds 1, which is why push is amortized O(1).`, { tone: 'ok', hl: [s.size - 1] });
  return R.steps;
}
