// Graph presets and step generators for the graph lab: BFS, DFS, Dijkstra and Kahn's topological sort.
// Each mirrors the adjacency-matrix C code of the Module 7 lessons: neighbours are visited in increasing
// vertex order, BFS marks a vertex visited when it is enqueued, Dijkstra breaks ties by the lowest index.
import { DsStep, Rec } from './oplab';

export type Edge = [number, number, number];   // u, v, weight (1 when unweighted)
export interface Preset {
  id: string; title: string; directed: boolean; weighted: boolean;
  names: string[]; xy: [number, number][]; edges: Edge[];
}

const L = (n: number) => 'ABCDEFGH'.slice(0, n).split('');
const P6: [number, number][] = [[60, 70], [200, 40], [340, 70], [60, 200], [200, 160], [340, 200]];
const W6: [number, number][] = [[50, 125], [150, 40], [150, 210], [270, 40], [270, 210], [370, 125]];

export const PRESETS: Preset[] = [
  { id: 'undirected', title: 'Undirected, 7 vertices', directed: false, weighted: false, names: L(7),
    xy: [[60, 60], [180, 40], [300, 60], [60, 190], [180, 130], [300, 190], [380, 125]],
    edges: [[0, 1, 1], [0, 3, 1], [1, 2, 1], [1, 4, 1], [3, 4, 1], [4, 5, 1], [2, 6, 1], [5, 6, 1]] },
  { id: 'disconnected', title: 'Disconnected, 8 vertices', directed: false, weighted: false, names: L(8),
    xy: [[50, 60], [150, 40], [100, 160], [200, 140], [270, 50], [370, 60], [300, 170], [390, 200]],
    edges: [[0, 1, 1], [0, 2, 1], [1, 3, 1], [2, 3, 1], [4, 5, 1], [4, 6, 1], [5, 6, 1]] },
  { id: 'directed', title: 'Directed, 6 vertices', directed: true, weighted: false, names: L(6), xy: P6,
    edges: [[0, 1, 1], [0, 3, 1], [1, 2, 1], [1, 4, 1], [3, 4, 1], [4, 2, 1], [4, 5, 1], [2, 5, 1]] },
  { id: 'weighted', title: 'Weighted, undirected', directed: false, weighted: true, names: L(6), xy: W6,
    edges: [[0, 1, 4], [0, 2, 2], [1, 2, 1], [1, 3, 5], [2, 3, 8], [2, 4, 10], [3, 4, 2], [3, 5, 6], [4, 5, 3]] },
  { id: 'wdirected', title: 'Weighted, directed', directed: true, weighted: true, names: L(6), xy: W6,
    edges: [[0, 1, 4], [0, 2, 2], [2, 1, 1], [1, 3, 5], [2, 3, 8], [2, 4, 10], [3, 4, 2], [3, 5, 6], [4, 5, 3]] },
  { id: 'dag', title: 'DAG (prerequisites)', directed: true, weighted: false, names: L(7),
    xy: [[50, 60], [50, 190], [170, 60], [170, 190], [290, 125], [390, 60], [390, 190]],
    edges: [[0, 2, 1], [0, 3, 1], [1, 3, 1], [2, 4, 1], [3, 4, 1], [4, 5, 1], [4, 6, 1], [2, 5, 1]] },
  { id: 'cyclic', title: 'Directed with a cycle', directed: true, weighted: false, names: L(6), xy: P6,
    edges: [[0, 1, 1], [1, 2, 1], [2, 4, 1], [4, 1, 1], [0, 3, 1], [3, 4, 1], [4, 5, 1]] },
];
export const preset = (id: string) => PRESETS.find(p => p.id === id) ?? PRESETS[0];

/** Adjacency matrix: 0 = no edge, otherwise the weight. */
export function matrix(p: Preset, edges: Edge[] = p.edges): number[][] {
  const n = p.names.length;
  const m = Array.from({ length: n }, () => Array(n).fill(0));
  for (const [u, v, w] of edges) { m[u][v] = w; if (!p.directed) m[v][u] = w; }
  return m;
}
export const nbrs = (m: number[][], u: number) => m[u].map((w, v) => (w ? v : -1)).filter(v => v >= 0);

export interface GS {
  visited: boolean[]; done: boolean[]; order: number[]; finish: number[];
  parent: (number | null)[]; dist: number[]; frontier: number[]; indeg: number[];
  tree: [number, number][]; bad: [number, number][]; cur: number | null; edge: [number, number] | null; comps: number;
}
const cloneG = (s: GS): GS => ({
  ...s, visited: [...s.visited], done: [...s.done], order: [...s.order], finish: [...s.finish], parent: [...s.parent],
  dist: [...s.dist], frontier: [...s.frontier], indeg: [...s.indeg], tree: s.tree.map(e => [...e] as [number, number]),
  bad: s.bad.map(e => [...e] as [number, number]), edge: s.edge ? [...s.edge] as [number, number] : null,
});
const initG = (n: number): GS => ({
  visited: Array(n).fill(false), done: Array(n).fill(false), order: [], finish: [], parent: Array(n).fill(null),
  dist: Array(n).fill(Infinity), frontier: [], indeg: Array(n).fill(0), tree: [], bad: [], cur: null, edge: null, comps: 0,
});
export const fmtDist = (d: number) => (d === Infinity ? '∞' : String(d));

export function traceBFS(p: Preset, start: number): DsStep<GS>[] {
  const m = matrix(p), N = p.names, R = new Rec(initG(N.length), cloneG), s = R.s;
  const q = () => s.frontier.map(v => N[v]).join(' ') || 'empty';
  s.visited[start] = true; s.dist[start] = 0; s.frontier = [start];
  R.step(`Start at ${N[start]}: mark it visited, dist = 0, and enqueue it. Queue: ${q()}.`, { hl: [start] });
  while (s.frontier.length) {
    const u = s.frontier.shift()!; s.cur = u; s.edge = null; s.order.push(u);
    R.step(`Dequeue ${N[u]} (dist ${s.dist[u]}). Examine its neighbours in order. Queue: ${q()}.`, { hl: [u] });
    for (const v of nbrs(m, u)) {
      s.edge = [u, v];
      if (!s.visited[v]) {
        s.visited[v] = true; s.dist[v] = s.dist[u] + 1; s.parent[v] = u; s.frontier.push(v); s.tree.push([u, v]);
        R.step(`${N[v]} is new: mark it visited now, dist = ${s.dist[u]} + 1 = ${s.dist[v]}, parent = ${N[u]}, enqueue. Queue: ${q()}.`, { hl: [v] });
      } else R.step(`${N[v]} is already visited — skip it, so it never enters the queue twice.`, { hl: [v] });
    }
    s.done[u] = true; s.edge = null;
  }
  s.cur = null;
  const un = N.filter((_, v) => !s.visited[v]);
  R.step(`Queue empty: BFS is done. Visit order ${s.order.map(v => N[v]).join(' ')}. dist is the fewest edges from ${N[start]}${un.length ? `; ${un.join(', ')} cannot be reached (dist ∞)` : ''}. The green parent edges form the BFS tree.`, { tone: 'ok' });
  return R.steps;
}

export function traceDFS(p: Preset, start: number): DsStep<GS>[] {
  const m = matrix(p), N = p.names, n = N.length, R = new Rec(initG(n), cloneG), s = R.s;
  const st = () => s.frontier.map(v => N[v]).join(' → ') || 'empty';
  const unit = p.directed ? 'DFS tree' : 'component';
  const visit = (u: number) => {
    s.visited[u] = true; s.frontier.push(u); s.order.push(u); s.cur = u; s.edge = null;
    R.step(`dfs(${N[u]}): mark it visited and push it on the stack. Stack: ${st()}.`, { hl: [u] });
    for (const v of nbrs(m, u)) {
      s.cur = u; s.edge = [u, v];
      if (!s.visited[v]) {
        s.parent[v] = u; s.tree.push([u, v]);
        R.step(`${N[u]} → ${N[v]}: ${N[v]} is unvisited, so this is a tree edge. Call dfs(${N[v]}) — go deeper before trying ${N[u]}'s other neighbours.`, { hl: [v] });
        visit(v);
        s.cur = u; s.edge = null;
        R.step(`Back in dfs(${N[u]}): continue with its next neighbour. Stack: ${st()}.`, { hl: [u] });
      } else if (s.frontier.includes(v) && (p.directed || v !== s.parent[u])) {
        s.bad.push([u, v]);
        R.step(`${N[u]} → ${N[v]}: ${N[v]} is still on the stack — a back edge. Following it leads back to an ancestor: the graph has a cycle.`, { hl: [v], tone: 'warn' });
      } else R.step(`${N[u]} → ${N[v]}: ${N[v]} is already visited${v === s.parent[u] && !p.directed ? ' (it is the vertex we came from)' : ''} — skip.`, { hl: [v] });
    }
    s.frontier.pop(); s.done[u] = true; s.finish.push(u); s.cur = u; s.edge = null;
    R.step(`dfs(${N[u]}) is finished: every neighbour was explored. Pop it. Finish order so far: ${s.finish.map(v => N[v]).join(' ')}.`, { hl: [u] });
  };
  s.comps = 1; visit(start);
  for (let v = 0; v < n; v++) {
    if (s.visited[v]) continue;
    s.comps++; s.cur = v;
    R.step(`${N[v]} was never reached from ${N[start]}. Start a new DFS from it: ${unit} #${s.comps}.`, { hl: [v], tone: 'warn' });
    visit(v);
  }
  s.cur = null;
  R.step(`Done. Discovery order ${s.order.map(v => N[v]).join(' ')}; finish order ${s.finish.map(v => N[v]).join(' ')}. ${s.comps} ${unit}${s.comps > 1 ? 's' : ''}${s.bad.length ? `; ${s.bad.length} back edge${s.bad.length > 1 ? 's' : ''} found, so there is a cycle` : '; no back edges, so no cycle'}.`, { tone: 'ok' });
  return R.steps;
}

export function traceDijkstra(p: Preset, src: number): DsStep<GS>[] {
  const m = matrix(p), N = p.names, n = N.length, R = new Rec(initG(n), cloneG), s = R.s;
  s.dist[src] = 0;
  R.step(`dist[${N[src]}] = 0, every other dist = ∞ (INF). No vertex is finalized yet.`, { hl: [src] });
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!s.done[i] && s.dist[i] !== Infinity && (u < 0 || s.dist[i] < s.dist[u])) u = i;
    if (u < 0) break;
    s.done[u] = true; s.order.push(u); s.cur = u; s.edge = null;
    if (s.parent[u] !== null) s.tree.push([s.parent[u]!, u]);
    R.step(`Finalize ${N[u]}: it has the smallest dist (${s.dist[u]}) among unfinished vertices. With no negative weights, no other route can be shorter.`, { hl: [u] });
    for (const v of nbrs(m, u)) {
      if (s.done[v]) continue;
      s.edge = [u, v];
      const nd = s.dist[u] + m[u][v], old = s.dist[v];
      if (nd < old) {
        s.dist[v] = nd; s.parent[v] = u;
        R.step(`Relax ${N[u]} → ${N[v]} (weight ${m[u][v]}): ${s.dist[u]} + ${m[u][v]} = ${nd} < ${fmtDist(old)}, so dist[${N[v]}] becomes ${nd} and prev[${N[v]}] = ${N[u]}.`, { hl: [v] });
      } else R.step(`Relax ${N[u]} → ${N[v]} (weight ${m[u][v]}): ${s.dist[u]} + ${m[u][v]} = ${nd} is not better than ${fmtDist(old)} — no improvement.`, { hl: [v] });
    }
  }
  s.cur = null; s.edge = null;
  R.step(`No reachable unfinished vertex is left. Final distances: ${N.map((x, v) => `${x}=${fmtDist(s.dist[v])}`).join(', ')}. The green prev edges form the shortest-path tree.`, { tone: 'ok' });
  return R.steps;
}

export function traceTopo(p: Preset): DsStep<GS>[] {
  const m = matrix(p), N = p.names, n = N.length, R = new Rec(initG(n), cloneG), s = R.s;
  const q = () => s.frontier.map(v => N[v]).join(' ') || 'empty';
  for (const [, v] of p.edges) s.indeg[v]++;
  R.step(`Count in-degrees (incoming edges): ${N.map((x, v) => `${x}=${s.indeg[v]}`).join(', ')}.`);
  for (let v = 0; v < n; v++) if (s.indeg[v] === 0) s.frontier.push(v);
  R.step(`Enqueue every vertex with in-degree 0 — nothing must come before them. Queue: ${q()}.`, { hl: [...s.frontier] });
  while (s.frontier.length) {
    const u = s.frontier.shift()!; s.cur = u; s.edge = null; s.order.push(u); s.done[u] = true;
    R.step(`Dequeue ${N[u]} and output it. Output: ${s.order.map(v => N[v]).join(' ')}.`, { hl: [u] });
    for (const v of nbrs(m, u)) {
      s.edge = [u, v]; s.indeg[v]--;
      if (s.indeg[v] === 0) { s.frontier.push(v); R.step(`Remove edge ${N[u]} → ${N[v]}: in-degree of ${N[v]} drops to 0 — all its prerequisites are output. Enqueue it. Queue: ${q()}.`, { hl: [v] }); }
      else R.step(`Remove edge ${N[u]} → ${N[v]}: in-degree of ${N[v]} drops to ${s.indeg[v]}. It still waits for another vertex.`, { hl: [v] });
    }
  }
  s.cur = null; s.edge = null;
  if (s.order.length < n) {
    const left = N.map((_, v) => v).filter(v => !s.done[v]);
    s.bad = p.edges.filter(([u, v]) => !s.done[u] && !s.done[v]).map(([u, v]) => [u, v]);
    R.step(`Queue empty, but only ${s.order.length} of ${n} vertices were output. ${left.map(v => N[v]).join(', ')} still have in-degree > 0: they wait on each other in a cycle, so no topological order exists.`, { tone: 'err', hl: left });
  } else R.step(`All ${n} vertices output: ${s.order.map(v => N[v]).join(' ')} is a topological order — every edge points from earlier to later.`, { tone: 'ok' });
  return R.steps;
}

/** Floyd–Warshall all-pairs distances (used by the tests as an independent check). */
export function floyd(p: Preset): number[][] {
  const m = matrix(p), n = m.length;
  const d = m.map((row, i) => row.map((w, j) => (i === j ? 0 : w || Infinity)));
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (d[i][k] + d[k][j] < d[i][j]) d[i][j] = d[i][k] + d[k][j];
  return d;
}
