// Linked list step generator (singly, doubly, circular). Nodes live in a map keyed by an illustrative heap
// address; every step records which pointer was just changed so the drawing can highlight it.
import { DsStep, Rec, deep } from './oplab';

export type ListKind = 'single' | 'double' | 'circular';
export interface LNode { addr: number; v: number; next: number | null; prev: number | null }
export interface ListS { kind: ListKind; nodes: Record<number, LNode>; head: number | null; tail: number | null; nextAddr: number; cursors: Record<string, number | null>; freed?: number }
export type ListOp = { kind: 'head' | 'tail'; v: number } | { kind: 'after'; pos: number; v: number } | { kind: 'delete' | 'search'; v: number };

export const hex = (a: number | null) => (a === null ? 'NULL' : '0x' + a.toString(16));

export function newList(kind: ListKind, values = [10, 20, 30]): ListS {
  const s: ListS = { kind, nodes: {}, head: null, tail: null, nextAddr: 0x5592a0, cursors: {} };
  let prev: number | null = null;
  for (const v of values) {
    const a = s.nextAddr; s.nextAddr += 0x20;
    s.nodes[a] = { addr: a, v, next: null, prev: kind === 'double' ? prev : null };
    if (prev === null) s.head = a; else s.nodes[prev].next = a;
    prev = a;
  }
  s.tail = prev;
  if (kind === 'circular' && s.tail !== null) s.nodes[s.tail].next = s.head;
  return s;
}

/** Addresses in list order, following next from head (stops at NULL or when it comes back round). */
export function order(s: ListS): number[] {
  const out: number[] = [];
  for (let a = s.head; a !== null && !out.includes(a); a = s.nodes[a]?.next ?? null) out.push(a);
  return out;
}

export function traceList(s0: ListS, op: ListOp): DsStep<ListS>[] {
  const R = new Rec(deep(s0), deep);
  const s = R.s;
  s.cursors = {}; s.freed = undefined;
  const dbl = s.kind === 'double', circ = s.kind === 'circular';
  const N = (a: number) => s.nodes[a];
  const step = (note: string, hl: number[] = [], tone?: 'ok' | 'warn' | 'err') => R.step(note, { hl, tone });
  const alloc = (v: number) => {
    const a = s.nextAddr; s.nextAddr += 0x20;
    s.nodes[a] = { addr: a, v, next: null, prev: null };
    s.cursors = { ...s.cursors, new: a };
    step(`n = malloc(sizeof *n) returns ${hex(a)}; n->val = ${v}, n->next = NULL${dbl ? ', n->prev = NULL' : ''}. The node exists but nothing points to it yet.`, [a]);
    return a;
  };

  if (op.kind === 'head') {
    const n = alloc(op.v);
    N(n).next = s.head;
    step(`n->next = head (${hex(s.head)}): link the new node in front of the old first node FIRST, so the rest of the list is never lost.`, [n]);
    if (dbl && s.head !== null) { N(s.head).prev = n; step(`head->prev = n: the old first node points back at the new one.`, [s.head]); }
    if (circ && s.tail !== null) { N(s.tail).next = n; step(`tail->next = n: the last node must point round to the new first node.`, [s.tail]); }
    s.head = n; if (s.tail === null) { s.tail = n; if (circ) N(n).next = n; }
    step(`head = n (${hex(n)}). Insert at head is O(1): no traversal.`, [n], 'ok');
  } else if (op.kind === 'tail') {
    const n = alloc(op.v);
    if (s.head === null) { s.head = s.tail = n; if (circ) N(n).next = n; step(`The list was empty: head = tail = n.`, [n], 'ok'); return R.steps; }
    if (circ) { N(n).next = s.head; step(`n->next = head: in a circular list the last node points back to the first.`, [n]); }
    N(s.tail!).next = n; step(`tail->next = n: the old last node (${N(s.tail!).v}) now points to the new node.`, [s.tail!]);
    if (dbl) { N(n).prev = s.tail; step(`n->prev = tail.`, [n]); }
    s.tail = n; step(`tail = n. With a tail pointer, appending is O(1); without one you would walk the whole list first.`, [n], 'ok');
  } else if (op.kind === 'after') {
    let cur = s.head, k = 0;
    s.cursors = { cur };
    if (cur === null) { step('The list is empty: there is no node to insert after.', [], 'err'); return R.steps; }
    step(`Walk to position ${op.pos}: cur = head (position 0).`, [cur]);
    while (k < op.pos && N(cur!).next !== null && N(cur!).next !== s.head) { cur = N(cur!).next; k++; s.cursors = { cur }; step(`cur = cur->next (position ${k}, value ${N(cur!).v}).`, [cur!]); }
    if (k < op.pos) step(`The list has only ${k + 1} node(s); inserting after the last one instead.`, [cur!], 'warn');
    const n = alloc(op.v); s.cursors = { cur, new: n };
    N(n).next = N(cur!).next; step(`n->next = cur->next (${hex(N(n).next)}).`, [n]);
    if (dbl && N(cur!).next !== null) { N(N(cur!).next!).prev = n; step(`cur->next->prev = n.`, [N(n).next!]); }
    if (dbl) { N(n).prev = cur; step(`n->prev = cur.`, [n]); }
    N(cur!).next = n; step(`cur->next = n. Done: the order of these two assignments matters — swap them and the rest of the list is lost.`, [cur!], 'ok');
    if (s.tail === cur) s.tail = n;
  } else {
    let prev: number | null = null, cur = s.head;
    s.cursors = { prev, cur };
    step(`${op.kind === 'search' ? 'Search' : 'Delete'} ${op.v}: start with cur = head${op.kind === 'delete' && !dbl ? ', prev = NULL' : ''}.`, cur === null ? [] : [cur]);
    let seen = 0;
    while (cur !== null && N(cur).v !== op.v) {
      prev = cur; cur = N(cur).next; seen++;
      if (cur === s.head) cur = null;
      s.cursors = op.kind === 'delete' && !dbl ? { prev, cur } : { cur };
      step(cur === null ? `cur reached ${circ ? 'head again' : 'NULL'}: ${op.v} is not in the list (${seen} node(s) checked — O(n)).` : `${N(prev).v} ≠ ${op.v}: move on. cur = ${hex(cur)} (value ${N(cur).v}).`, cur === null ? [] : [cur], cur === null ? 'warn' : undefined);
    }
    if (cur === null) return R.steps;
    if (op.kind === 'search') { step(`Found ${op.v} at ${hex(cur)} after ${seen + 1} comparison(s).`, [cur], 'ok'); return R.steps; }
    step(`Found ${op.v} at ${hex(cur)}. Unlink it before freeing it.`, [cur]);
    const nx = N(cur).next === cur ? null : N(cur).next;
    if (dbl) prev = N(cur).prev;
    if (prev === null || (circ && cur === s.head)) {
      if (circ && s.tail !== null && s.tail !== cur) { N(s.tail).next = nx; step(`tail->next = cur->next: the last node skips the deleted first node.`, [s.tail]); }
      s.head = nx === s.head ? null : nx; step(`Deleting the first node: head = cur->next (${hex(s.head)}). This special case is why delete often takes a pointer to the head.`, s.head === null ? [] : [s.head]);
    } else { N(prev).next = nx; step(`prev->next = cur->next (${hex(nx)}): the list now skips ${op.v}.`, [prev]); }
    if (dbl && nx !== null) { N(nx).prev = prev; step(`cur->next->prev = cur->prev: the backward link skips it too. With prev pointers, unlinking a known node is O(1).`, [nx]); }
    if (s.tail === cur) s.tail = prev ?? (s.head === null ? null : prev);
    if (circ && s.head === null) s.tail = null;
    s.freed = cur; s.cursors = {};
    delete s.nodes[cur];
    step(`free(cur): the node's memory goes back to the allocator. cur is now dangling — do not touch cur->next after this line.`, [], 'ok');
  }
  return R.steps;
}
