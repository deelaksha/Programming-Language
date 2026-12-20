'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, useStepper } from '../common';
import { tcpTrace, TcpScenario, TCP_STATES } from '@/lib/viz/m11-net';

const SCEN: [TcpScenario, string][] = [['normal', 'Connect, echo, close'], ['synloss', 'First SYN lost'], ['refused', 'No listener (refused)']];
const CX = 110, SX = 490, ROW = 38, TOP = 50;

export function TcpLab({ scenario = 'normal' }: { scenario?: TcpScenario }) {
  const [sc, setSc] = useState<TcpScenario>(scenario);
  const [isnC, setIsnC] = useState(1000), [isnS, setIsnS] = useState(5000), [n, setN] = useState(5);
  const steps = useMemo(() => tcpTrace(sc, isnC, isnS, n), [sc, isnC, isnS, n]);
  const { i, controls } = useStepper(steps.length - 1, `${sc}${isnC}${isnS}${n}`, 'step');
  const st = steps[i];
  const rows = steps.slice(1, i + 1);
  const H = TOP + Math.max(steps.length - 1, 4) * ROW + 10;
  return (
    <LabFrame title="TCP: handshake, data and close" kind="sim"
      objective="Step through the segments of a TCP connection: watch the sequence and acknowledgment numbers and the state of each side after every segment.">
      <p className="small muted">A model of the segments one TCP connection exchanges (no options, no delayed ACKs). The initial sequence numbers are examples: real stacks pick them pseudo-randomly. The timers quoted are Linux defaults.</p>
      <LabInputs>
        <div className="seg sm" role="group" aria-label="Scenario">{SCEN.map(([k, t]) => <button key={k} className={sc === k ? 'on' : ''} aria-pressed={sc === k} onClick={() => setSc(k)}>{t}</button>)}</div>
        <label className="small">client ISN <input type="number" min={0} max={4294967295} value={isnC} onChange={e => setIsnC(Math.max(0, Math.min(4294967295, +e.target.value || 0)))} style={{ width: 110 }} /></label>
        <label className="small">server ISN <input type="number" min={0} max={4294967295} value={isnS} onChange={e => setIsnS(Math.max(0, Math.min(4294967295, +e.target.value || 0)))} style={{ width: 110 }} /></label>
        {sc !== 'refused' && <label className="small">data bytes <input type="number" min={1} max={1460} value={n} onChange={e => setN(Math.max(1, Math.min(1460, +e.target.value || 1)))} style={{ width: 70 }} /></label>}
      </LabInputs>
      {controls}
      <div className="m11-tcp">
        <svg viewBox={`0 0 600 ${H}`} className="m11-seq" role="img" aria-label={`Sequence diagram, ${rows.length} segments shown. Client ${st.c}, server ${st.s}.`}>
          <text x={CX} y={18} textAnchor="middle" className="m11-svg-h">Client</text>
          <text x={SX} y={18} textAnchor="middle" className="m11-svg-h">Server</text>
          <text x={CX} y={36} textAnchor="middle" className="m11-svg-s">{st.c}</text>
          <text x={SX} y={36} textAnchor="middle" className="m11-svg-s">{st.s}</text>
          <line x1={CX} y1={TOP - 6} x2={CX} y2={H - 4} className="m11-life" />
          <line x1={SX} y1={TOP - 6} x2={SX} y2={H - 4} className="m11-life" />
          {rows.map((r, k) => {
            const y = TOP + k * ROW + 22, cur = k === rows.length - 1;
            if (!r.seg) return <text key={k} x={300} y={y} textAnchor="middle" className="m11-svg-s">{r.call}</text>;
            const g = r.seg; const x1 = g.dir === 'c2s' ? CX : SX, x2 = g.dir === 'c2s' ? SX : CX;
            const end = g.lost ? (x1 + x2) / 2 : x2;
            return (
              <g key={k} className={`m11-seg ${cur ? 'on' : ''} ${g.lost ? 'lost' : ''} ${g.flags.includes('RST') ? 'rst' : ''}`}>
                <line x1={x1} y1={y - 8} x2={end} y2={y + 8} markerEnd={g.lost ? undefined : 'url(#m11-ah)'} />
                {g.lost && <text x={end} y={y + 14} textAnchor="middle" className="m11-x">✕ lost</text>}
                <text x={300} y={y - 10} textAnchor="middle">{g.flags} seq={g.seq}{g.ack !== undefined ? ` ack=${g.ack}` : ''}{g.len ? ` len=${g.len}` : ''}</text>
              </g>
            );
          })}
          <defs><marker id="m11-ah" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" className="m11-ah" /></marker></defs>
        </svg>
        <div className="m11-states">
          {(['c', 's'] as const).map(side => (
            <div key={side}><h4 className="small">{side === 'c' ? 'Client' : 'Server'} state</h4>
              <ul aria-label={`${side === 'c' ? 'client' : 'server'} states`}>{TCP_STATES.map(x => <li key={x} className={st[side] === x ? 'on' : ''} aria-current={st[side] === x ? 'true' : undefined}>{st[side] === x ? '● ' : ''}{x}</li>)}</ul>
            </div>))}
        </div>
      </div>
      <StepNote tone={i === steps.length - 1 ? (sc === 'refused' ? 'err' : 'ok') : undefined}><b>{st.call}.</b> {st.note}</StepNote>
    </LabFrame>
  );
}
