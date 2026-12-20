'use client';
import { useId, useMemo, useState } from 'react';
import { LabFrame, StepNote, Val, useStepper } from '../common';
import { useOpLab } from './useOpLab';
import { Cells } from './kit';
import { Preset, Edge, preset, matrix, traceBFS, traceDFS, traceDijkstra, traceTopo, fmtDist, GS } from '@/lib/ds/graph';
import { UF_N, newUF, traceUF, UFOp, kruskalOrder, traceKruskal } from '@/lib/ds/unionfind';
import { treeLayout } from '@/lib/ds/layout';

type Algo = 'rep' | 'bfs' | 'dfs' | 'dijkstra' | 'topo';
const ALGO_PRESETS: Record<Algo, string[]> = {
  rep: ['undirected', 'directed', 'weighted', 'disconnected'],
  bfs: ['undirected', 'disconnected', 'directed'],
  dfs: ['undirected', 'disconnected', 'cyclic', 'directed'],
  dijkstra: ['weighted', 'wdirected'],
  topo: ['dag', 'cyclic'],
};
const TITLES: Record<Algo, [string, string]> = {
  rep: ['Graph representations: adjacency matrix and adjacency lists', 'Build the graph edge by edge and see the matrix and the lists change together. Then click two vertices to add an edge, or click an edge to remove it.'],
  bfs: ['Breadth-first search', 'Explore the graph level by level with a queue: every vertex gets its distance in edges from the start, and the parent edges form a shortest-path tree.'],
  dfs: ['Depth-first search', 'Go as deep as possible before backing up. Watch the recursion stack, the discovery and finish orders, back edges (cycles) and the number of components.'],
  dijkstra: ['Dijkstra shortest paths', 'Repeatedly finalize the closest unfinished vertex and relax its edges, until every reachable vertex has its shortest distance.'],
  topo: ["Topological sort (Kahn's algorithm)", 'Output vertices whose prerequisites are all done, using in-degrees and a queue. A cycle makes the algorithm stop early.'],
};
const sameEdge = (p: Preset, a: [number, number], u: number, v: number) => (a[0] === u && a[1] === v) || (!p.directed && a[0] === v && a[1] === u);

/** The graph drawing: fixed preset coordinates, scaled to the container. */
export function GraphSvg({ p, edges = p.edges, vClass, eClass, vLabel, onVertex, onEdge, sel }: {
  p: Preset; edges?: Edge[]; vClass?: (v: number) => string; eClass?: (u: number, v: number) => string; vLabel?: (v: number) => string;
  onVertex?: (v: number) => void; onEdge?: (u: number, v: number) => void; sel?: number | null;
}) {
  const id = useId().replace(/:/g, '');
  const R = 17;
  const marks = [['n', 'var(--text-3)'], ['on', 'var(--accent)'], ['tree', 'var(--ok)'], ['bad', 'var(--err)']];
  return (
    <svg className="ds-svg" viewBox="0 0 420 250" style={{ width: "100%", maxWidth: 620 }} role="img" aria-label={`${p.title}: ${edges.length} edges`}>
      {p.directed && <defs>{marks.map(([k, c]) => (
        <marker key={k} id={`${id}${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" style={{ fill: c }} /></marker>))}</defs>}
      {edges.map(([u, v, w]) => {
        const [x1, y1] = p.xy[u], [x2, y2] = p.xy[v];
        const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
        const rev = p.directed && edges.some(e => e[0] === v && e[1] === u);
        const ox = rev ? -uy * 5 : 0, oy = rev ? ux * 5 : 0;
        const cls = eClass?.(u, v) ?? '';
        const mk = cls.includes('tree') ? 'tree' : cls.includes('bad') ? 'bad' : cls.includes('on') ? 'on' : 'n';
        return (
          <g key={`${u}-${v}`} onClick={onEdge ? () => onEdge(u, v) : undefined} style={onEdge ? { cursor: 'pointer' } : undefined}>
            {onEdge && <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={12}><title>{`Remove ${p.names[u]}${p.directed ? '→' : '–'}${p.names[v]}`}</title></line>}
            <line className={`edge ${cls}`} x1={x1 + ux * R + ox} y1={y1 + uy * R + oy} x2={x2 - ux * (R + (p.directed ? 2 : 0)) + ox} y2={y2 - uy * (R + (p.directed ? 2 : 0)) + oy}
              markerEnd={p.directed ? `url(#${id}${mk})` : undefined} />
            {p.weighted && <text x={(x1 + x2) / 2 + ox * 2 - uy * 9} y={(y1 + y2) / 2 + oy * 2 + ux * 9 + 4} textAnchor="middle" className="lbl"
              style={{ paintOrder: 'stroke', stroke: 'var(--surface-2)', strokeWidth: 4 }}>{w}</text>}
          </g>
        );
      })}
      {p.names.map((nm, v) => {
        const [x, y] = p.xy[v];
        return (
          <g key={nm} className={`node ${sel === v ? 'hl' : vClass?.(v) ?? ''}`}
            {...(onVertex ? { role: 'button', tabIndex: 0, 'aria-label': `vertex ${nm}`, onClick: () => onVertex(v), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onVertex(v); } }, style: { cursor: 'pointer' } } : {})}>
            <circle cx={x} cy={y} r={R} />
            <text x={x} y={y + 4} textAnchor="middle">{nm}</text>
            {vLabel && <text x={x} y={y + R + 13} textAnchor="middle" className="lbl" style={{ paintOrder: "stroke", stroke: "var(--surface-2)", strokeWidth: 4 }}>{vLabel(v)}</text>}
          </g>
        );
      })}
    </svg>
  );
}

export function GraphLab({ algo = 'bfs', preset: pre }: { algo?: Algo; preset?: string }) {
  const ids = ALGO_PRESETS[algo] ?? ALGO_PRESETS.bfs;
  const [pid, setPid] = useState(pre && ids.includes(pre) ? pre : ids[0]);
  const p = preset(pid);
  const [title, objective] = TITLES[algo];
  return (
    <LabFrame title={title} objective={objective}>
      <div className="lab-inputs">
        <label className="small">graph{' '}
          <select value={pid} onChange={e => setPid(e.target.value)}>
            {ids.map(i => <option key={i} value={i}>{preset(i).title}</option>)}
          </select>
        </label>
      </div>
      {algo === 'rep' ? <RepView key={pid} p={p} /> : <AlgoView key={pid} p={p} algo={algo} />}
    </LabFrame>
  );
}

function RepView({ p }: { p: Preset }) {
  const [edges, setEdges] = useState<Edge[]>(p.edges);
  const [sel, setSel] = useState<number | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const { i, setI, controls } = useStepper(edges.length, p.id, 'edge');
  const N = p.names, n = N.length, arrow = p.directed ? '→' : '–';
  const shown = edges.slice(0, i);
  const m = matrix(p, shown);
  const last = i > 0 ? edges[i - 1] : null;
  const apply = (next: Edge[], msg: string) => { setEdges(next); setI(next.length); setEdit(msg); setSel(null); };
  const toggle = (u: number, v: number) => {
    const k = edges.findIndex(e => sameEdge(p, [e[0], e[1]], u, v));
    if (k >= 0) apply(edges.filter((_, j) => j !== k), `Removed ${N[u]}${arrow}${N[v]}: matrix[${N[u]}][${N[v]}]${p.directed ? '' : ` and matrix[${N[v]}][${N[u]}]`} become 0, and ${N[v]} leaves ${N[u]}'s list${p.directed ? '' : ` (and ${N[u]} leaves ${N[v]}'s)`}.`);
    else apply([...edges, [u, v, 1]], `Added ${N[u]}${arrow}${N[v]}${p.weighted ? ' with weight 1' : ''}: one matrix cell${p.directed ? '' : ' pair'} set, one list entry${p.directed ? '' : ' per endpoint'} appended.`);
  };
  const onVertex = (v: number) => { if (sel === null) { setSel(v); setEdit(`Selected ${N[v]}. Click another vertex to add or remove the edge ${N[v]}${arrow}?.`); } else if (sel === v) { setSel(null); setEdit(null); } else toggle(sel, v); };
  const note = edit && i === edges.length ? edit
    : last ? `Add edge ${N[last[0]]}${arrow}${N[last[1]]}${p.weighted ? ` (weight ${last[2]})` : ''}: matrix[${N[last[0]]}][${N[last[1]]}] = ${last[2]}${p.directed ? '' : ` and matrix[${N[last[1]]}][${N[last[0]]}] = ${last[2]}`}; append ${N[last[1]]} to ${N[last[0]]}'s list${p.directed ? '' : ` and ${N[last[0]]} to ${N[last[1]]}'s`}.`
    : `No edges yet: the ${n}×${n} matrix is all 0 and every list is empty. Press Next to add the edges one at a time.`;
  const hot = (a: number, b: number) => !!last && (sameEdge(p, [last[0], last[1]], a, b));
  const entries = shown.length * (p.directed ? 1 : 2);
  return (
    <>
      {controls}
      <StepNote>{note}</StepNote>
      <GraphSvg p={p} edges={shown} sel={sel} onVertex={onVertex} onEdge={(u, v) => toggle(u, v)}
        eClass={(u, v) => (hot(u, v) ? 'on' : '')} vClass={v => (last && (last[0] === v || last[1] === v) ? 'seen' : '')} />
      <div className="ds-scroll">
        <table className="ds-table" aria-label="Adjacency matrix">
          <thead><tr><th>{p.directed ? 'from \\ to' : ''}</th>{N.map(x => <th key={x}>{x}</th>)}</tr></thead>
          <tbody>{m.map((row, a) => <tr key={a}><th>{N[a]}</th>{row.map((w, b) => <td key={b} className={hot(a, b) && (!p.directed || last![0] === a) ? 'hl' : w ? 'ok' : ''}>{w}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <div className="ds-row" aria-label="Adjacency lists">
        <div className="ds-row-label small">adjacency lists</div>
        {N.map((x, a) => (
          <div key={x} className="mono small" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <b style={{ width: 16 }}>{x}</b>
            {m[a].map((w, b) => (w ? <span key={b} className={`ds-cell ${hot(a, b) && (!p.directed || last![0] === a) ? 'hl' : ''}`} style={{ height: 26, minWidth: 34 }}>{N[b]}{p.weighted ? `(${w})` : ''}</span> : null))}
            {m[a].every(w => !w) && <span className="muted">—</span>}
          </div>
        ))}
      </div>
      <div className="vals">
        <Val label="V, E">{n}, {shown.length}</Val>
        <Val label="matrix cells (V²)">{n * n}</Val>
        <Val label="list entries">{entries} {p.directed ? '(E)' : '(2E)'}</Val>
      </div>
    </>
  );
}

function AlgoView({ p, algo }: { p: Preset; algo: Exclude<Algo, 'rep'> }) {
  const [start, setStart] = useState(0);
  const N = p.names;
  const steps = useMemo(() => (algo === 'bfs' ? traceBFS(p, start) : algo === 'dfs' ? traceDFS(p, start) : algo === 'dijkstra' ? traceDijkstra(p, start) : traceTopo(p)), [p, algo, start]);
  const total = steps.length - 1;
  const { i, controls } = useStepper(total, `${p.id}|${algo}|${start}`, 'step');
  const st = steps[Math.min(i, total)];
  const s: GS = st.s;
  const hl = st.hl ?? [];
  const vClass = (v: number) => (hl.includes(v) || s.cur === v ? 'hl' : s.done[v] ? 'done' : s.visited[v] || s.frontier.includes(v) ? 'seen' : '');
  const eClass = (u: number, v: number) => {
    if (s.edge && sameEdge(p, s.edge, u, v)) return 'on';
    if (s.bad.some(e => sameEdge(p, e, u, v))) return 'bad';
    if (s.tree.some(e => sameEdge(p, e, u, v))) return 'tree';
    return '';
  };
  const vLabel = algo === 'bfs' || algo === 'dijkstra' ? (v: number) => `d=${fmtDist(s.dist[v])}` : algo === 'topo' ? (v: number) => (s.done[v] ? 'out' : `in=${s.indeg[v]}`) : undefined;
  const names = (a: number[]) => a.map(v => N[v]);
  return (
    <>
      {algo !== 'topo' && (
        <div className="lab-inputs">
          <label className="small">{algo === 'dijkstra' ? 'source' : 'start'}{' '}
            <select value={start} onChange={e => setStart(+e.target.value)}>{N.map((x, v) => <option key={x} value={v}>{x}</option>)}</select>
          </label>
        </div>
      )}
      {controls}
      <StepNote tone={st.tone}>{st.note}</StepNote>
      <GraphSvg p={p} vClass={vClass} eClass={eClass} vLabel={vLabel} />
      {algo === 'bfs' && <Cells label="queue (front → back)" cells={names(s.frontier)} />}
      {algo === 'dfs' && <Cells label="recursion stack (bottom → top)" cells={names(s.frontier)} />}
      {algo === 'topo' && <Cells label="queue (front → back)" cells={names(s.frontier)} />}
      <Cells label={algo === 'dijkstra' ? 'finalized order' : algo === 'topo' ? 'output order' : algo === 'dfs' ? 'discovery order' : 'visit (dequeue) order'} cells={names(s.order)} />
      {algo === 'dfs' && <Cells label="finish order" cells={names(s.finish)} />}
      {(algo === 'bfs' || algo === 'dijkstra') && (
        <div className="ds-scroll">
          <table className="ds-table" aria-label={algo === 'bfs' ? 'BFS state per vertex' : 'Dijkstra state per vertex'}>
            <thead><tr><th>vertex</th>{N.map(x => <th key={x}>{x}</th>)}</tr></thead>
            <tbody>
              <tr><th>dist</th>{N.map((x, v) => <td key={x} className={hl.includes(v) && s.edge ? 'hl' : s.done[v] && algo === 'dijkstra' ? 'ok' : ''}>{fmtDist(s.dist[v])}</td>)}</tr>
              <tr><th>{algo === 'bfs' ? 'parent' : 'prev'}</th>{N.map((x, v) => <td key={x}>{s.parent[v] === null ? '—' : N[s.parent[v]!]}</td>)}</tr>
              <tr><th>{algo === 'bfs' ? 'visited' : 'final'}</th>{N.map((x, v) => <td key={x}>{(algo === 'bfs' ? s.visited[v] : s.done[v]) ? 'yes' : 'no'}</td>)}</tr>
            </tbody>
          </table>
        </div>
      )}
      {algo === 'topo' && (
        <div className="ds-scroll">
          <table className="ds-table" aria-label="In-degree per vertex">
            <thead><tr><th>vertex</th>{N.map(x => <th key={x}>{x}</th>)}</tr></thead>
            <tbody><tr><th>in-degree</th>{N.map((x, v) => <td key={x} className={hl.includes(v) ? 'hl' : s.done[v] ? 'ok' : ''}>{s.done[v] ? 'out' : s.indeg[v]}</td>)}</tr></tbody>
          </table>
        </div>
      )}
      {algo === 'dfs' && <div className="vals"><Val label={p.directed ? 'DFS trees' : 'components'}>{s.comps}</Val><Val label="back edges (cycles)">{s.bad.length}</Val></div>}
    </>
  );
}

// ---------- union-find ----------
export function UnionFindLab({ mode = 'uf' }: { mode?: 'uf' | 'kruskal' }) {
  return mode === 'kruskal' ? <KruskalLab /> : <UFLab />;
}

function Forest({ parent, hl = [], name = (i: number) => String(i) }: { parent: number[]; hl?: number[]; name?: (i: number) => string }) {
  const pos = treeLayout(parent.map((p, i) => ({ id: i, parent: p === i ? null : p })));
  const W = 48, H = 54, PAD = 14;
  const w = (Math.max(...pos.map(q => q.x)) + 1) * W + PAD * 2, h = (Math.max(...pos.map(q => q.y)) + 1) * H + PAD;
  const cx = (i: number) => PAD + pos[i].x * W + W / 2, cy = (i: number) => PAD + pos[i].y * H + 14;
  return (
    <svg className="ds-svg" viewBox={`0 0 ${w} ${h}`} style={{ maxWidth: w * 1.4 }} role="img" aria-label="Forest of set trees: each root is a set's representative">
      {parent.map((p, i) => p !== i && <line key={`e${i}`} className={`edge ${hl.includes(i) && hl.includes(p) ? 'on' : ''}`} x1={cx(i)} y1={cy(i) - 14} x2={cx(p)} y2={cy(p) + 14} />)}
      {parent.map((p, i) => (
        <g key={i} className={`node ${hl.includes(i) ? 'hl' : p === i ? 'done' : ''}`}>
          <circle cx={cx(i)} cy={cy(i)} r={14} />
          <text x={cx(i)} y={cy(i) + 4} textAnchor="middle">{name(i)}</text>
        </g>
      ))}
    </svg>
  );
}

function UFLab() {
  const L = useOpLab(() => newUF(), (s, op: UFOp) => traceUF(s, op), `${UF_N} elements, each in its own set: parent[i] = i, rank[i] = 0. Union some pairs, then find.`);
  const s = L.st.s;
  const [a, setA] = useState('1'), [b, setB] = useState('2');
  const num = (x: string) => Math.max(0, Math.min(UF_N - 1, Math.trunc(Number(x)) || 0));
  const sets = new Map<number, number[]>();
  s.parent.forEach((_, i) => { let r = i; while (s.parent[r] !== r) r = s.parent[r]; (sets.get(r) ?? sets.set(r, []).get(r)!).push(i); });
  return (
    <LabFrame title="Union-find (disjoint sets)" objective="Merge sets with union and ask which set an element is in with find. Watch path compression flatten the trees and union by rank keep them short.">
      <div className="lab-inputs">
        <label className="small">a <input className="mono" style={{ width: 48 }} value={a} onChange={e => setA(e.target.value)} /></label>
        <label className="small">b <input className="mono" style={{ width: 48 }} value={b} onChange={e => setB(e.target.value)} /></label>
        <button className="small" onClick={() => L.run({ kind: 'union', a: num(a), b: num(b) })}>union(a, b)</button>
        <button className="small" onClick={() => L.run({ kind: 'find', x: num(a) })}>find(a)</button>
        <button className="small" onClick={() => L.reset()}>reset</button>
        <span className="small muted">elements 0–{UF_N - 1}</span>
      </div>
      {L.controls}
      <StepNote tone={L.st.tone}>{L.st.note}</StepNote>
      <Cells label="parent[]" cells={s.parent} hl={L.st.hl} />
      <Cells label="rank[]" cells={s.rank} />
      <Forest parent={s.parent} hl={L.st.hl} />
      <div className="vals"><Val label="number of sets">{sets.size}</Val>
        <Val label="sets">{[...sets.values()].map(m => `{${m.join(',')}}`).join(' ')}</Val></div>
    </LabFrame>
  );
}

function KruskalLab() {
  const p = preset('weighted');
  const steps = useMemo(() => traceKruskal(p), [p]);
  const order = useMemo(() => kruskalOrder(p), [p]);
  const total = steps.length - 1;
  const { i, controls } = useStepper(total, 'kruskal', 'step');
  const st = steps[Math.min(i, total)];
  const s = st.s, N = p.names, hl = st.hl ?? [];
  const statusOf = (u: number, v: number) => { const k = order.findIndex(j => p.edges[j][0] === u && p.edges[j][1] === v); return { k, st: s.status[k] }; };
  return (
    <LabFrame title="Kruskal's minimum spanning tree" objective="Take edges from lightest to heaviest; union-find tells you instantly whether an edge would close a cycle. Accepted edges form the minimum spanning tree.">
      {controls}
      <StepNote tone={st.tone}>{st.note}</StepNote>
      <GraphSvg p={p}
        vClass={v => (hl.includes(v) ? 'hl' : '')}
        eClass={(u, v) => { const r = statusOf(u, v); return r.k === s.idx && r.st === null ? 'on' : r.st === 'ok' ? 'tree' : r.st === 'bad' ? 'bad' : ''; }} />
      <div className="ds-row">
        <div className="ds-row-label small">edges sorted by weight</div>
        <div className="ds-cells">
          {order.map((j, k) => {
            const [u, v, w] = p.edges[j];
            return <div key={j} className={`ds-cell ${k === s.idx ? 'hl' : ''} ${s.status[k] === 'ok' ? 'ok' : s.status[k] === 'bad' ? 'bad' : ''}`}
              aria-label={`${N[u]}${N[v]} weight ${w}${s.status[k] === 'ok' ? ', accepted' : s.status[k] === 'bad' ? ', rejected' : ''}`}>
              <span className="ds-v mono" style={{ fontSize: 13 }}>{N[u]}{N[v]}</span><span className="ds-ptr">{w}{s.status[k] === 'ok' ? ' ✓' : s.status[k] === 'bad' ? ' ✗' : ''}</span></div>;
          })}
        </div>
      </div>
      <Cells label="parent[] (union-find)" cells={s.parent.map(x => N[x])} hl={hl} />
      <div className="vals"><Val label="tree edges">{s.count} / {N.length - 1}</Val><Val label="total weight">{s.total}</Val></div>
    </LabFrame>
  );
}
