// Binary tree step generators: traversals, binary search tree insert/search/delete, AVL insert with rotations.
// Nodes keep a parent link so every snapshot is a complete, drawable tree.
import { DsStep, Rec, deep } from './oplab';

export interface TNode { id: number; v: number; l: number | null; r: number | null; p: number | null; h: number }
export interface TreeS { nodes: Record<number, TNode>; root: number | null; next: number; avl: boolean;
  order?: number[]; stack?: number[]; queue?: number[]; done?: number[] }

const H = (s: TreeS, id: number | null) => (id === null ? 0 : s.nodes[id].h);
const fix = (s: TreeS, id: number) => { const n = s.nodes[id]; n.h = 1 + Math.max(H(s, n.l), H(s, n.r)); };
export const bf = (s: TreeS, id: number) => H(s, s.nodes[id].l) - H(s, s.nodes[id].r);

export function newTree(values: number[], avl = false): TreeS {
  let s: TreeS = { nodes: {}, root: null, next: 1, avl };
  for (const v of values) s = traceInsert(s, v).at(-1)!.s;
  return s;
}

export function inorder(s: TreeS, id = s.root, out: number[] = []): number[] {
  if (id !== null) { inorder(s, s.nodes[id].l, out); out.push(s.nodes[id].v); inorder(s, s.nodes[id].r, out); }
  return out;
}

/** x: inorder rank, y: depth — a BST drawn this way has its values sorted left to right. */
export function layoutTree(s: TreeS): Record<number, { x: number; y: number }> {
  const pos: Record<number, { x: number; y: number }> = {};
  let k = 0;
  const go = (id: number | null, d: number) => { if (id === null) return; go(s.nodes[id].l, d + 1); pos[id] = { x: k++, y: d }; go(s.nodes[id].r, d + 1); };
  go(s.root, 0);
  return pos;
}

function replaceChild(s: TreeS, parent: number | null, old: number, nu: number | null) {
  if (nu !== null) s.nodes[nu].p = parent;
  if (parent === null) s.root = nu;
  else if (s.nodes[parent].l === old) s.nodes[parent].l = nu;
  else s.nodes[parent].r = nu;
}
function rotate(s: TreeS, x: number, dir: 'left' | 'right'): number {
  const X = s.nodes[x];
  const y = dir === 'left' ? X.r! : X.l!;
  const Y = s.nodes[y];
  const inner = dir === 'left' ? Y.l : Y.r;
  replaceChild(s, X.p, x, y);
  if (dir === 'left') { X.r = inner; Y.l = x; } else { X.l = inner; Y.r = x; }
  if (inner !== null) s.nodes[inner].p = x;
  X.p = y;
  fix(s, x); fix(s, y);
  return y;
}

export function traceInsert(s0: TreeS, v: number): DsStep<TreeS>[] {
  const R = new Rec(deep(s0), deep);
  const s = R.s;
  let cur = s.root, parent: number | null = null;
  R.step(`insert(${v}): start at the root and go left if smaller, right if larger.`, { hl: cur === null ? [] : [cur] });
  while (cur !== null) {
    const n = s.nodes[cur];
    if (v === n.v) { R.step(`${v} is already in the tree: a set keeps one copy, so nothing changes.`, { hl: [cur], tone: 'warn' }); return R.steps; }
    parent = cur; cur = v < n.v ? n.l : n.r;
    R.step(`${v} ${v < n.v ? '<' : '>'} ${n.v}: go ${v < n.v ? 'left' : 'right'}${cur === null ? ' — the spot is empty.' : '.'}`, { hl: [parent] });
  }
  const id = s.next++;
  s.nodes[id] = { id, v, l: null, r: null, p: parent, h: 1 };
  if (parent === null) s.root = id; else if (v < s.nodes[parent].v) s.nodes[parent].l = id; else s.nodes[parent].r = id;
  for (let z = parent; z !== null; z = s.nodes[z].p) fix(s, z);
  R.step(parent === null ? `The tree was empty: ${v} becomes the root.` : `Create the node and link it as the ${v < s.nodes[parent].v ? 'left' : 'right'} child of ${s.nodes[parent].v}.`, { hl: [id], tone: s.avl ? undefined : 'ok' });
  if (!s.avl) return R.steps;
  // walk back up, checking balance factors
  for (let z = parent; z !== null; z = s.nodes[z].p) {
    const b = bf(s, z), Z = s.nodes[z];
    if (b > 1 || b < -1) {
      const childBf = bf(s, b > 1 ? Z.l! : Z.r!);
      const kind = b > 1 ? (childBf >= 0 ? 'LL' : 'LR') : (childBf <= 0 ? 'RR' : 'RL');
      R.step(`Node ${Z.v} has balance factor ${b > 0 ? '+' : ''}${b} (left height ${H(s, Z.l)}, right height ${H(s, Z.r)}): unbalanced. This is the ${kind} case.`, { hl: [z], tone: 'warn' });
      if (kind === 'LR') { const c = Z.l!; rotate(s, c, 'left'); R.step(`LR, first step: rotate left at ${s.nodes[c].v}. Now it is a plain LL case.`, { hl: [s.nodes[z].l!] }); }
      if (kind === 'RL') { const c = Z.r!; rotate(s, c, 'right'); R.step(`RL, first step: rotate right at ${s.nodes[c].v}. Now it is a plain RR case.`, { hl: [s.nodes[z].r!] }); }
      const top = rotate(s, z, kind[0] === 'L' ? 'right' : 'left');
      for (let w = s.nodes[top].p; w !== null; w = s.nodes[w].p) fix(s, w);
      R.step(`Rotate ${kind[0] === 'L' ? 'right' : 'left'} at ${Z.v}: ${s.nodes[top].v} moves up and ${Z.v} becomes its ${kind[0] === 'L' ? 'right' : 'left'} child. The inorder (sorted) order is unchanged, and the subtree is balanced again.`, { hl: [top, z], tone: 'ok' });
      return R.steps;
    }
    R.step(`Back up at ${Z.v}: height ${Z.h}, balance factor ${b > 0 ? '+' : ''}${b} — within −1..+1, fine.`, { hl: [z] });
  }
  R.step('Every node on the path is balanced. No rotation needed.', { tone: 'ok' });
  return R.steps;
}

export function traceSearch(s0: TreeS, v: number): DsStep<TreeS>[] {
  const R = new Rec(deep(s0), deep);
  const s = R.s;
  let cur = s.root, k = 0;
  while (cur !== null) {
    const n = s.nodes[cur]; k++;
    if (n.v === v) { R.step(`${v} == ${n.v}: found after ${k} comparison(s). The tree height is ${H(s, s.root)}, so a search never needs more than that many.`, { hl: [cur], tone: 'ok' }); return R.steps; }
    R.step(`${v} ${v < n.v ? '<' : '>'} ${n.v}: go ${v < n.v ? 'left' : 'right'}. Everything on the other side is skipped.`, { hl: [cur] });
    cur = v < n.v ? n.l : n.r;
  }
  R.step(`Reached an empty child: ${v} is not in the tree (${k} comparison(s)).`, { tone: 'warn' });
  return R.steps;
}

export function traceDelete(s0: TreeS, v: number): DsStep<TreeS>[] {
  const R = new Rec(deep(s0), deep);
  const s = R.s;
  let cur = s.root;
  while (cur !== null && s.nodes[cur].v !== v) {
    R.step(`delete(${v}): ${v} ${v < s.nodes[cur].v ? '<' : '>'} ${s.nodes[cur].v}, go ${v < s.nodes[cur].v ? 'left' : 'right'}.`, { hl: [cur] });
    cur = v < s.nodes[cur].v ? s.nodes[cur].l : s.nodes[cur].r;
  }
  if (cur === null) { R.step(`${v} is not in the tree: nothing to delete.`, { tone: 'warn' }); return R.steps; }
  let n = s.nodes[cur];
  if (n.l !== null && n.r !== null) {
    R.step(`Found ${v}. It has two children — case 3. Replace its value with its inorder successor: the smallest value in the right subtree.`, { hl: [cur] });
    let m = n.r;
    R.step(`Go right once, to ${s.nodes[m].v}…`, { hl: [m] });
    while (s.nodes[m].l !== null) { m = s.nodes[m].l!; R.step(`…then left as far as possible: ${s.nodes[m].v}.`, { hl: [m] }); }
    n.v = s.nodes[m].v;
    R.step(`Copy ${n.v} into the node that held ${v}. Now delete the successor node — it has no left child, so it is case 1 or 2.`, { hl: [cur, m] });
    cur = m; n = s.nodes[m];
  }
  const child = n.l ?? n.r;
  const parent = n.p;
  R.step(child === null ? `Node ${n.v} is a leaf — case 1: just unlink it from its parent.` : `Node ${n.v} has one child (${s.nodes[child].v}) — case 2: the child takes its place.`, { hl: [cur] });
  replaceChild(s, parent, cur, child);
  delete s.nodes[cur];
  for (let z = parent; z !== null; z = s.nodes[z].p) fix(s, z);
  R.step(`Unlinked and freed. Inorder order is still sorted: ${inorder(s).join(' ')}.`, { hl: child === null ? (parent === null ? [] : [parent]) : [child], tone: 'ok' });
  return R.steps;
}

export type Walk = 'pre' | 'in' | 'post' | 'level';
export function traceWalk(s0: TreeS, walk: Walk): DsStep<TreeS>[] {
  const R = new Rec<TreeS>({ ...deep(s0), order: [], stack: [], done: [] }, deep);
  const s = R.s;
  const visit = (id: number, why: string) => { s.order!.push(id); R.step(`Visit ${s.nodes[id].v}${why}. Order so far: ${s.order!.map(x => s.nodes[x].v).join(' ')}.`, { hl: [id], tone: 'ok' }); };
  if (walk === 'level') {
    s.queue = s.root === null ? [] : [s.root];
    R.step('Level order uses a queue, not recursion: start with the root in the queue.', { hl: s.queue });
    while (s.queue.length) {
      const id = s.queue.shift()!;
      visit(id, ' (dequeued from the front)');
      const n = s.nodes[id];
      const kids = [n.l, n.r].filter((x): x is number => x !== null);
      if (kids.length) { s.queue.push(...kids); R.step(`Enqueue its children ${kids.map(k => s.nodes[k].v).join(' and ')} at the back.`, { hl: kids }); }
    }
  } else {
    const go = (id: number | null) => {
      if (id === null) return;
      const n = s.nodes[id];
      s.stack!.push(id);
      R.step(`Call ${walk}order(${n.v}). Recursion stack: ${s.stack!.map(x => s.nodes[x].v).join(' → ')}.`, { hl: [id] });
      if (walk === 'pre') visit(id, ' before its children (preorder: node, left, right)');
      go(n.l);
      if (walk === 'in') visit(id, ' after its left subtree (inorder: left, node, right)');
      go(n.r);
      if (walk === 'post') visit(id, ' after both subtrees (postorder: left, right, node)');
      s.stack!.pop(); s.done!.push(id);
      R.step(`${walk}order(${n.v}) returns.`, { hl: s.stack!.length ? [s.stack![s.stack!.length - 1]] : [] });
    };
    R.step(`${walk === 'pre' ? 'Preorder' : walk === 'in' ? 'Inorder' : 'Postorder'} traversal: a recursive function called on the root.`);
    go(s.root);
  }
  R.step(`Done: ${s.order!.map(x => s.nodes[x].v).join(' ')}.${walk === 'in' ? ' For a BST, inorder is sorted.' : walk === 'post' ? ' Postorder frees children before their parent — the order used to free a tree.' : ''}`, { tone: 'ok' });
  return R.steps;
}
