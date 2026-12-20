'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, Val, useStepper } from '../common';
import { SCENARIOS, traceScenario, RNode } from '@/lib/ds/recursion';
import { treeLayout } from '@/lib/ds/layout';

// The recursion lab: call stack (left) and call tree (right), stepped one call/return at a time.
export function RecursionLab({ scenario, scenarios }: { scenario?: string; scenarios?: string[] }) {
  const list = SCENARIOS.filter(s => !scenarios || scenarios.includes(s.id));
  const [id, setId] = useState(scenario && list.some(s => s.id === scenario) ? scenario : list[0].id);
  const sc = list.find(s => s.id === id) ?? list[0];
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const input = inputs[sc.id] ?? sc.input.def;
  const trace = useMemo(() => traceScenario(sc.id, input), [sc.id, input]);
  const total = trace.steps.length - 1;
  const { i, controls } = useStepper(total, `${sc.id}|${input}`, 'step');
  const st = trace.steps[Math.min(i, total)];
  const all = trace.steps[total].nodes;           // final tree: fixes the layout so nodes never move
  const pos = useMemo(() => treeLayout(all.map(n => ({ id: n.id, parent: n.parent }))), [all]);
  const tone = st.kind === 'limit' ? 'err' : st.kind === 'base' ? 'ok' : st.kind === 'end' ? 'ok' : undefined;

  return (
    <LabFrame title="Recursion visualizer: call stack and call tree" objective="Step through every call and return. Watch frames pile up on the way down and come off on the way back up, and see the whole call tree grow.">
      <LabInputs>
        <label className="small">scenario{' '}
          <select value={sc.id} onChange={e => setId(e.target.value)}>
            {list.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}
          </select>
        </label>
        <label className="small">{sc.input.label}{' '}
          <input className="mono" style={{ width: 150 }} value={input} aria-describedby="rec-hint"
            onChange={e => setInputs(m => ({ ...m, [sc.id]: e.target.value }))} />
        </label>
        <span id="rec-hint" className="small muted">{sc.input.hint}</span>
      </LabInputs>
      <pre className="code rec-code">{sc.code}</pre>
      {controls}
      <StepNote tone={tone}>{st.note}</StepNote>
      <div className="vals">
        <Val label="calls so far">{st.calls}</Val>
        <Val label="current depth">{st.depth}</Val>
        <Val label="max depth">{st.maxDepth}</Val>
        {st.kind === 'end' && trace.result !== undefined && <Val label="result">{trace.result}</Val>}
      </div>
      {st.view && <pre className="rec-view mono" aria-label="Data">{st.view.join('\n')}</pre>}
      {st.output !== '' && <div className="rec-out"><b>output</b><pre className="mono">{st.output}</pre></div>}
      <div className="rec-grid">
        <section aria-label="Call stack">
          <h4 className="rec-h">Call stack <span className="muted small">(top = running)</span></h4>
          <ol className="rec-stack" reversed>
            {[...st.stack].reverse().map((f, k) => (
              <li key={f.node} className={k === 0 ? 'top' : ''}>
                <div className="rec-fn mono">{f.fn}({f.args})</div>
                {f.locals.length > 0 && <div className="rec-locals mono">{f.locals.map(([n, v]) => `${n} = ${v}`).join('   ')}</div>}
                {f.waiting && <div className="rec-wait small">waiting for {f.waiting}</div>}
              </li>
            ))}
            <li className="rec-main mono">main</li>
          </ol>
        </section>
        <section aria-label="Call tree">
          <h4 className="rec-h">Call tree <span className="muted small">({st.nodes.length} of {all.length} calls)</span></h4>
          <CallTree nodes={st.nodes} pos={pos} current={st.current} active={new Set(st.stack.map(f => f.node))} />
        </section>
      </div>
      {trace.truncated && <p className="small muted">This input produces too many steps to show; only the first part is traced. Try a smaller input.</p>}
    </LabFrame>
  );
}

function CallTree({ nodes, pos, current, active }: { nodes: RNode[]; pos: { x: number; y: number }[]; current: number | null; active: Set<number> }) {
  const W = 74, H = 58, PAD = 8;
  const maxX = Math.max(0, ...pos.map(p => p.x)), maxY = Math.max(0, ...pos.map(p => p.y));
  const w = (maxX + 1) * W + PAD * 2, h = (maxY + 1) * H + PAD * 2;
  const cx = (x: number) => PAD + x * W + W / 2, cy = (y: number) => PAD + y * H + 18;
  return (
    <div className="rec-tree">
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Call tree with ${nodes.length} calls`}>
        {nodes.map(n => n.parent !== null && (
          <line key={`e${n.id}`} x1={cx(pos[n.parent].x)} y1={cy(pos[n.parent].y) + 13} x2={cx(pos[n.id].x)} y2={cy(pos[n.id].y) - 13}
            className={active.has(n.id) ? 'rec-edge on' : 'rec-edge'} />
        ))}
        {nodes.map(n => {
          const cls = n.id === current ? 'cur' : n.memo ? 'memo' : n.done ? 'done' : active.has(n.id) ? 'act' : '';
          const label = n.label.length > 11 ? n.label.slice(0, 10) + '…' : n.label;
          return (
            <g key={n.id} className={`rec-node ${cls}`}>
              <title>{`${n.label}${n.done ? ` returned ${n.ret}` : ''}${n.memo ? ' (from the memo table)' : ''}`}</title>
              <rect x={cx(pos[n.id].x) - W / 2 + 3} y={cy(pos[n.id].y) - 13} width={W - 6} height={26} rx={6} />
              <text x={cx(pos[n.id].x)} y={cy(pos[n.id].y) + 4} textAnchor="middle">{label}</text>
              {n.done && n.ret !== '' && <text className="rec-ret" x={cx(pos[n.id].x)} y={cy(pos[n.id].y) + 26} textAnchor="middle">{n.memo ? 'memo ' : '→ '}{n.ret}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
