// Union-find (disjoint-set union) with path compression and union by rank, and Kruskal's MST built on it.
// Mirrors the C code: int parent[N], rank[N]; find compresses the path; union links root to root.
import { DsStep, Rec, deep } from './oplab';
import type { Preset } from './graph';

export const UF_N = 8;
export interface UFS { parent: number[]; rank: number[] }
export type UFOp = { kind: 'union'; a: number; b: number } | { kind: 'find'; x: number };
export const newUF = (n = UF_N): UFS => ({ parent: Array.from({ length: n }, (_, i) => i), rank: Array(n).fill(0) });
export const ufRoot = (parent: number[], x: number) => { while (parent[x] !== x) x = parent[x]; return x; };

function find(R: Rec<UFS>, x: number, name = (i: number) => String(i)): number {
  const s = R.s, path: number[] = [];
  let r = x;
  R.step(`find(${name(x)}): follow parent pointers up to the root.`, { hl: [x] });
  while (s.parent[r] !== r) { path.push(r); const p = s.parent[r]; R.step(`parent[${name(r)}] = ${name(p)}: go up to ${name(p)}.`, { hl: [p] }); r = p; }
  R.step(`parent[${name(r)}] = ${name(r)}: ${name(r)} is the root, the representative of this set.`, { hl: [r] });
  for (const v of path) {
    if (s.parent[v] === r) continue;
    s.parent[v] = r;
    R.step(`Path compression: parent[${name(v)}] = ${name(r)}. Next time, find(${name(v)}) reaches the root in one step.`, { hl: [v, r] });
  }
  return r;
}

export function traceUF(s0: UFS, op: UFOp): DsStep<UFS>[] {
  const R = new Rec(deep(s0), deep), s = R.s;
  if (op.kind === 'find') {
    const r = find(R, op.x);
    R.step(`find(${op.x}) returns ${r}.`, { hl: [r], tone: 'ok' });
    return R.steps;
  }
  const { a, b } = op;
  R.step(`union(${a}, ${b}): find both roots first — we always link root to root.`, { hl: [a, b] });
  const ra = find(R, a), rb = find(R, b);
  if (ra === rb) { R.step(`Both roots are ${ra}: ${a} and ${b} are already in the same set. Nothing to do.`, { hl: [ra], tone: 'warn' }); return R.steps; }
  if (s.rank[ra] < s.rank[rb]) { s.parent[ra] = rb; R.step(`rank[${ra}] = ${s.rank[ra]} < rank[${rb}] = ${s.rank[rb]}: attach the shorter tree under the taller one, parent[${ra}] = ${rb}. The height does not grow.`, { hl: [ra, rb], tone: 'ok' }); }
  else if (s.rank[ra] > s.rank[rb]) { s.parent[rb] = ra; R.step(`rank[${ra}] = ${s.rank[ra]} > rank[${rb}] = ${s.rank[rb]}: attach the shorter tree under the taller one, parent[${rb}] = ${ra}. The height does not grow.`, { hl: [ra, rb], tone: 'ok' }); }
  else { s.parent[rb] = ra; s.rank[ra]++; R.step(`Equal ranks (${s.rank[ra] - 1}): parent[${rb}] = ${ra} and rank[${ra}]++ → ${s.rank[ra]}. Only equal-rank unions make a tree taller.`, { hl: [ra, rb], tone: 'ok' }); }
  return R.steps;
}

// ---------- Kruskal ----------
export interface KS extends UFS { idx: number; status: ('ok' | 'bad' | null)[]; total: number; count: number }
/** Edge indices sorted by weight; ties keep the preset order (a stable sort, like qsort with an index tie-break). */
export const kruskalOrder = (p: Preset) => p.edges.map((_, i) => i).sort((x, y) => p.edges[x][2] - p.edges[y][2] || x - y);

export function traceKruskal(p: Preset): DsStep<KS>[] {
  const N = p.names, n = N.length, order = kruskalOrder(p);
  const R = new Rec<KS>({ ...newUF(n), idx: -1, status: Array(order.length).fill(null), total: 0, count: 0 }, deep);
  const s = R.s, name = (i: number) => N[i];
  R.step(`Sort the ${order.length} edges by weight: ${order.map(i => `${N[p.edges[i][0]]}${N[p.edges[i][1]]}(${p.edges[i][2]})`).join(' ')}. Every vertex starts as its own set.`);
  for (let k = 0; k < order.length; k++) {
    if (s.count === n - 1) break;
    const [u, v, w] = p.edges[order[k]];
    s.idx = k;
    R.step(`Next lightest edge: ${N[u]}–${N[v]} (weight ${w}). Would it close a cycle? Compare the roots of both ends.`, { hl: [u, v] });
    const ru = ufRoot(s.parent, u), rv = ufRoot(s.parent, v);
    if (ru === rv) {
      s.status[k] = 'bad';
      R.step(`find(${N[u]}) = find(${N[v]}) = ${N[ru]}: both ends are already connected. Adding this edge would form a cycle — reject it.`, { hl: [u, v], tone: 'err' });
      continue;
    }
    if (s.rank[ru] < s.rank[rv]) s.parent[ru] = rv;
    else if (s.rank[ru] > s.rank[rv]) s.parent[rv] = ru;
    else { s.parent[rv] = ru; s.rank[ru]++; }
    s.status[k] = 'ok'; s.total += w; s.count++;
    R.step(`find(${name(u)}) = ${name(ru)}, find(${name(v)}) = ${name(rv)}: different sets. Accept the edge and union the sets. Tree edges: ${s.count} of ${n - 1}; total weight ${s.total}.`, { hl: [u, v], tone: 'ok' });
  }
  s.idx = -1;
  R.step(s.count === n - 1
    ? `${n - 1} edges accepted for ${n} vertices: the minimum spanning tree is complete. Total weight ${s.total}.${order.length > 0 && s.status.some(x => x === null) ? ' The remaining edges are never examined.' : ''}`
    : `Edges exhausted with only ${s.count} accepted: the graph is disconnected, so this is a minimum spanning forest (weight ${s.total}).`, { tone: 'ok' });
  return R.steps;
}
