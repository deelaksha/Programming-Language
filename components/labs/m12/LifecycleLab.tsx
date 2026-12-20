'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, useStepper } from '../common';
import { FlowDiagram, FlowEdge, FlowNode, PhaseBar } from '../../viz/Flow';
import { lifecycle, PHASES, SCENARIOS, Scenario, Actor } from '@/lib/viz/m12-lifecycle';
import { KernelListings } from './Listing';

const NODES: FlowNode[] = [
  { id: 'user', x: 10, y: 20, w: 150, h: 52, label: 'User space', sub: 'insmod / rmmod', kind: 'io' },
  { id: 'syscall', x: 190, y: 20, w: 170, h: 52, label: 'System call', sub: 'finit_module / delete_module', kind: 'ctl' },
  { id: 'loader', x: 390, y: 20, w: 150, h: 52, label: 'Module loader', sub: 'kernel/module/', kind: 'cpu' },
  { id: 'module', x: 570, y: 20, w: 150, h: 52, label: 'Your module', sub: 'init / exit', kind: 'data' },
];
const EDGES: FlowEdge[] = [
  { id: 'e1', from: 'user', to: 'syscall' }, { id: 'e2', from: 'syscall', to: 'loader' }, { id: 'e3', from: 'loader', to: 'module' },
];
const EDGE_TO: Record<Actor, string | undefined> = { user: undefined, syscall: 'e1', loader: 'e2', module: 'e3' };

export function LifecycleLab({ scenario = 'hello', listing }: { scenario?: Scenario; listing?: string | string[] }) {
  const [sc, setSc] = useState<Scenario>(scenario);
  const steps = useMemo(() => lifecycle(sc), [sc]);
  const { i, controls } = useStepper(steps.length - 1, sc, 'step');
  const st = steps[Math.min(i, steps.length - 1)];  // i can lag one render behind a scenario change
  return (
    <LabFrame title="A module's life: insmod → init → Live → rmmod → exit" kind="sim"
      objective="Pick a scenario and step through what insmod, the kernel's module loader and your module's init and exit functions do, and what lsmod would show after each step.">
      <p className="small muted">Educational model of the Linux 6.x/7.0 loader, simplified. The vermagic string and the undefined symbols come from modules really built here; lsmod sizes are example values; log lines show the message format, not captured output.</p>
      <div className="m12-scen" role="group" aria-label="Scenario">
        {SCENARIOS.map(s => <button key={s.id} className={`m12-chip ${s.id === sc ? 'on' : ''}`} aria-pressed={s.id === sc} onClick={() => setSc(s.id)}>{s.label}</button>)}
      </div>
      {controls}
      <PhaseBar phases={PHASES} current={PHASES.indexOf(st.phase)} />
      <FlowDiagram nodes={NODES} edges={EDGES} width={730} height={92} stepKey={`${sc}-${i}`}
        state={{ active: [st.actor], edges: EDGE_TO[st.actor] ? [EDGE_TO[st.actor]!] : [] }}
        label={`Who acts now: ${st.actor}`} />
      <StepNote tone={st.tone}><b>{st.title}.</b> {st.note}</StepNote>
      {st.symbols && (
        <table className="m12-table" aria-label="Symbol resolution">
          <thead><tr><th>undefined symbol</th><th>found in</th><th>result</th></tr></thead>
          <tbody>{st.symbols.map(s => (
            <tr key={s.name} className={s.ok ? 'ok' : 'err'}><td className="mono">{s.name}</td><td className="mono">{s.from}</td><td>{s.ok ? '✓ resolved' : '✗ unknown symbol'}</td></tr>
          ))}</tbody>
        </table>
      )}
      {st.log && <p className="small"><span className="muted">kernel log line (format): </span><code className="m12-log">{st.log}</code></p>}
      <div>
        <h4 className="small">lsmod after this step</h4>
        <table className="m12-table" aria-label="lsmod">
          <thead><tr><th>Module</th><th>Size</th><th>Used by</th><th>state</th></tr></thead>
          <tbody>
            {st.mods.length === 0 && <tr><td colSpan={4} className="muted">(none of our modules loaded)</td></tr>}
            {st.mods.map(m => (
              <tr key={m.name} className={m.state === 'Live' ? 'ok' : 'warn'}>
                <td className="mono">{m.name}</td><td className="mono">{m.size}</td><td className="mono">{m.usedBy} {m.users.join(',')}</td>
                <td>{m.state}{m.state !== 'Live' ? ' (transient: lsmod shows it, but it is not usable)' : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <KernelListings keys={listing} />
    </LabFrame>
  );
}
