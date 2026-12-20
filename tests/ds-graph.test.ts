import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, preset, matrix, nbrs, floyd, traceBFS, traceDFS, traceDijkstra, traceTopo } from '../lib/ds/graph';
import { newUF, traceUF, ufRoot, kruskalOrder, traceKruskal, UFS } from '../lib/ds/unionfind';

const last = <T,>(a: T[]) => a[a.length - 1];

test('BFS distances equal brute-force shortest hop counts', () => {
  for (const p of PRESETS) {
    const hops = floyd({ ...p, edges: p.edges.map(([u, v]) => [u, v, 1]) });
    for (let s = 0; s < p.names.length; s++) {
      const st = last(traceBFS(p, s)).s;
      assert.deepEqual(st.dist, hops[s], `${p.id} from ${s}`);
      assert.equal(new Set(st.order).size, st.order.length);
    }
  }
});

test('BFS visits neighbours in increasing order and marks on enqueue', () => {
  const st = last(traceBFS(preset('undirected'), 0)).s;
  assert.deepEqual(st.order.map(v => 'ABCDEFG'[v]).join(''), 'ABDCEGF');
});

test('Dijkstra distances equal Floyd–Warshall on every preset and source', () => {
  for (const p of PRESETS) {
    const d = floyd(p);
    for (let s = 0; s < p.names.length; s++) assert.deepEqual(last(traceDijkstra(p, s)).s.dist, d[s], `${p.id} from ${s}`);
  }
  assert.deepEqual(last(traceDijkstra(preset('weighted'), 0)).s.dist, [0, 3, 2, 8, 10, 13]);
});

test('DFS visits every vertex exactly once; the first tree is exactly the reachable set', () => {
  for (const p of PRESETS) {
    const m = matrix(p);
    for (let s = 0; s < p.names.length; s++) {
      const steps = traceDFS(p, s), st = last(steps).s;
      assert.deepEqual([...st.order].sort(), p.names.map((_, i) => i), p.id);
      assert.deepEqual([...st.finish].sort(), p.names.map((_, i) => i), p.id);
      const reach = new Set([s]); const q = [s];
      while (q.length) for (const v of nbrs(m, q.shift()!)) if (!reach.has(v)) { reach.add(v); q.push(v); }
      assert.deepEqual(new Set(st.order.slice(0, reach.size)), reach, `${p.id} from ${s}`);
    }
  }
  assert.equal(last(traceDFS(preset('disconnected'), 0)).s.comps, 3);
  assert.ok(last(traceDFS(preset('cyclic'), 0)).s.bad.length > 0);
  assert.equal(last(traceDFS(preset('dag'), 0)).s.bad.length, 0);
  assert.equal(last(traceDFS(preset('directed'), 0)).s.bad.length, 0);
});

test('Kahn order respects every edge on the DAG and stops early on a cycle', () => {
  const p = preset('dag');
  const st = last(traceTopo(p)).s;
  assert.equal(st.order.length, p.names.length);
  const at = new Map(st.order.map((v, i) => [v, i]));
  for (const [u, v] of p.edges) assert.ok(at.get(u)! < at.get(v)!);
  const c = last(traceTopo(preset('cyclic')));
  assert.equal(c.tone, 'err');
  assert.deepEqual(c.s.order, [0, 3]);
});

test('union-find connectivity matches a naive labeling', () => {
  let seed = 7;
  const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (let round = 0; round < 30; round++) {
    let s: UFS = newUF(); const lab = [0, 1, 2, 3, 4, 5, 6, 7];
    for (let k = 0; k < 10; k++) {
      const a = rnd(8), b = rnd(8);
      if (rnd(4) === 0) { s = last(traceUF(s, { kind: 'find', x: a })).s; continue; }
      s = last(traceUF(s, { kind: 'union', a, b })).s;
      const la = lab[a], lb = lab[b];
      for (let i = 0; i < 8; i++) if (lab[i] === lb) lab[i] = la;
      for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) assert.equal(ufRoot(s.parent, x) === ufRoot(s.parent, y), lab[x] === lab[y]);
    }
  }
});

test('union by rank and path compression', () => {
  let s = newUF();
  for (const [a, b] of [[0, 1], [2, 3], [0, 2]] as [number, number][]) s = last(traceUF(s, { kind: 'union', a, b })).s;
  assert.deepEqual(s.parent.slice(0, 4), [0, 0, 0, 2]);
  assert.equal(s.rank[0], 2);
  s = last(traceUF(s, { kind: 'find', x: 3 })).s;
  assert.equal(s.parent[3], 0);
});

test('Kruskal total equals the brute-force minimum spanning tree weight', () => {
  const p = preset('weighted'), n = p.names.length, E = p.edges;
  let best = Infinity;
  const pick = (from: number, chosen: number[]) => {
    if (chosen.length === n - 1) {
      const par = [...Array(n).keys()]; const f = (x: number): number => (par[x] === x ? x : f(par[x]));
      for (const i of chosen) { const a = f(E[i][0]), b = f(E[i][1]); if (a === b) return; par[a] = b; }
      best = Math.min(best, chosen.reduce((t, i) => t + E[i][2], 0)); return;
    }
    for (let i = from; i < E.length; i++) pick(i + 1, [...chosen, i]);
  };
  pick(0, []);
  const st = last(traceKruskal(p)).s;
  assert.equal(st.total, best);
  assert.equal(st.count, n - 1);
  assert.deepEqual(kruskalOrder(p).map(i => E[i][2]), [...E.map(e => e[2])].sort((a, b) => a - b));
});
