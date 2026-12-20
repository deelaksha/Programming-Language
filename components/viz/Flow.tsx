'use client';
/**
 * Reusable systems-visualization primitives: a node/edge diagram with highlighted operations and a value
 * ("packet") travelling along an edge, a byte strip with before/after values, and a labelled timeline.
 * Built for the CPU and compilation labs; intended for later modules (processes, syscalls, networking, drivers).
 */
import { useEffect, useState } from 'react';

export type FlowKind = 'cpu' | 'data' | 'mem' | 'io' | 'ctl' | 'neutral';
export interface FlowNode { id: string; x: number; y: number; w: number; h: number; label: string; sub?: string; kind?: FlowKind }
export interface FlowEdge { id: string; from: string; to: string; label?: string; via?: [number, number][]; bidir?: boolean }
export interface FlowState {
  active?: string[];                         // nodes taking part in the current operation
  edges?: string[];                          // edges carrying data now
  packet?: { edge: string; label: string; reverse?: boolean };   // value moving along an edge
  values?: Record<string, string>;           // text shown inside a node (register value, memory word…)
  changed?: string[];                        // nodes whose value changed in this step
}

const centre = (n: FlowNode): [number, number] => [n.x + n.w / 2, n.y + n.h / 2];
/** Point where the segment from the centre of n towards (tx, ty) leaves n's rectangle. */
function exit(n: FlowNode, tx: number, ty: number): [number, number] {
  const [cx, cy] = centre(n); const dx = tx - cx, dy = ty - cy;
  if (!dx && !dy) return [cx, cy];
  const s = Math.min(dx ? (n.w / 2) / Math.abs(dx) : Infinity, dy ? (n.h / 2) / Math.abs(dy) : Infinity);
  return [cx + dx * s, cy + dy * s];
}
function edgePath(e: FlowEdge, nodes: Record<string, FlowNode>, reverse = false) {
  const a = nodes[e.from], b = nodes[e.to];
  const pts: [number, number][] = e.via ?? [];
  const first = pts[0] ?? centre(b), last = pts[pts.length - 1] ?? centre(a);
  let p: [number, number][] = [exit(a, ...first), ...pts, exit(b, ...last)];
  if (reverse) p = [...p].reverse();
  return 'M ' + p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L ');
}

function useReducedMotion() {
  const [r, setR] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const f = () => setR(mq.matches || document.documentElement.dataset.motion === 'reduced');
    f(); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f);
  }, []);
  return r;
}

export function FlowDiagram({ nodes, edges, state, width, height, label, stepKey }: {
  nodes: FlowNode[]; edges: FlowEdge[]; state: FlowState; width: number; height: number; label: string; stepKey: string | number;
}) {
  const reduced = useReducedMotion();
  const byId = Object.fromEntries(nodes.map(n => [n.id, n]));
  const pk = state.packet && edges.find(e => e.id === state.packet!.edge);
  const pkPath = pk ? edgePath(pk, byId, state.packet!.reverse) : '';
  return (
    <svg className="flow" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} style={{ width: '100%', maxWidth: width }}>
      <defs>
        <marker id="flow-ah" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" className="flow-ah" /></marker>
        <marker id="flow-ah-on" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" className="flow-ah on" /></marker>
      </defs>
      {edges.map(e => {
        const on = state.edges?.includes(e.id);
        return (
          <g key={e.id} className={`flow-edge ${on ? 'on' : ''}`}>
            <path d={edgePath(e, byId)} markerEnd={`url(#flow-ah${on ? '-on' : ''})`} markerStart={e.bidir ? `url(#flow-ah${on ? '-on' : ''})` : undefined} />
            {e.label && (() => { const [x1, y1] = centre(byId[e.from]); const [x2, y2] = centre(byId[e.to]); const m = e.via?.[0] ?? [(x1 + x2) / 2, (y1 + y2) / 2];
              return <text x={m[0] + 6} y={m[1] - 6} className="flow-elabel">{e.label}</text>; })()}
          </g>
        );
      })}
      {nodes.map(n => {
        const on = state.active?.includes(n.id), ch = state.changed?.includes(n.id);
        return (
          <g key={n.id} className={`flow-node k-${n.kind ?? 'neutral'} ${on ? 'on' : ''} ${ch ? 'chg' : ''}`}>
            <rect x={n.x} y={n.y} width={n.w} height={n.h} rx={8} />
            <text x={n.x + 10} y={n.y + 18} className="flow-label">{n.label}</text>
            {n.sub && <text x={n.x + 10} y={n.y + 32} className="flow-sub">{n.sub}</text>}
            {state.values?.[n.id] !== undefined && (
              <text x={n.x + n.w - 10} y={n.y + (n.h > 40 ? n.h - 12 : 18)} textAnchor="end" className="flow-val">{state.values[n.id]}</text>
            )}
          </g>
        );
      })}
      {pk && (
        <g key={`pk-${stepKey}`} className="flow-packet">
          {reduced ? (() => { const pts = pkPath.replace('M ', '').split(' L ').map(p => p.split(' ').map(Number)); const k = Math.floor((pts.length - 1) / 2);
            const m = [(pts[k][0] + pts[k + 1][0]) / 2, (pts[k][1] + pts[k + 1][1]) / 2 - 14]; return (
            <g transform={`translate(${m[0]} ${m[1]})`}><rect x={-4} y={-11} width={state.packet!.label.length * 7.4 + 8} height={20} rx={10} /><text x={0} y={3}>{state.packet!.label}</text></g>); })()
            : (
              <g>
                <rect x={-4} y={-11} width={state.packet!.label.length * 7.4 + 8} height={20} rx={10} />
                <text x={0} y={3}>{state.packet!.label}</text>
                <animateMotion dur="0.9s" fill="freeze" path={pkPath} />
                <animate attributeName="opacity" values="1;1;0" keyTimes="0;0.75;1" dur="1.4s" fill="freeze" />
              </g>
            )}
        </g>
      )}
    </svg>
  );
}

/** A row of bytes with addresses; bytes in `changed` show their previous value underneath. */
export function ByteStrip({ bytes, base, changed = {}, label }: { bytes: number[]; base: number; changed?: Record<number, number>; label?: string }) {
  return (
    <div className="bytestrip" role="group" aria-label={label ?? 'bytes'}>
      {label && <span className="bytestrip-l">{label}</span>}
      {bytes.map((b, i) => (
        <span key={i} className={`bytestrip-b ${changed[i] !== undefined ? 'chg' : ''}`} title={`0x${(base + i).toString(16)}: 0x${b.toString(16).padStart(2, '0')}${changed[i] !== undefined ? ` (was 0x${changed[i].toString(16).padStart(2, '0')})` : ''}`}>
          <small>+{i}</small><b>{b.toString(16).padStart(2, '0')}</b>{changed[i] !== undefined && <i>was {changed[i].toString(16).padStart(2, '0')}</i>}
        </span>
      ))}
    </div>
  );
}

/** Named phases of a process (fetch → decode → …), with the current one highlighted. */
export function PhaseBar({ phases, current }: { phases: string[]; current: number }) {
  return (
    <ol className="phasebar" aria-label="Phases">
      {phases.map((p, i) => <li key={p} className={i === current ? 'on' : i < current ? 'done' : ''} aria-current={i === current ? 'step' : undefined}>{p}</li>)}
    </ol>
  );
}
