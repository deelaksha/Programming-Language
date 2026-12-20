'use client';
import { useState } from 'react';
import { LabFrame, StepNote, useStepper } from '../common';
import { FlowDiagram, FlowEdge, FlowNode } from '../../viz/Flow';
import { SCENARIOS, Scenario, Zone } from '@/lib/viz/m8-trap';

const ZONE_ROW: Record<Zone, number> = { user: 0, guest: 0, kernel: 1, host: 1 };
const ZONE_NAME: Record<Zone, string> = { user: 'user mode, ring 3', guest: 'inside the VM (guest)', kernel: 'kernel mode, ring 0', host: 'host (outside the VM)' };
const SHORT: Record<Scenario, string> = { syscall: 'system call', fault: 'page fault', irq: 'timer interrupt', trap: 'int3 trap', vmexit: 'VM exit' };
const W = 168, GX = 184;

export function TrapLab({ scenario = 'syscall', choices }: { scenario?: Scenario; choices?: Scenario[] }) {
  const [sc, setSc] = useState<Scenario>(scenario);
  const def = SCENARIOS[sc];
  const { i, controls } = useStepper(def.steps.length - 1, sc, 'step');
  const st = def.steps[i];
  const cols: Record<number, number> = { 0: 0, 1: 0 };
  const nodes: FlowNode[] = def.nodes.map(n => {
    const row = ZONE_ROW[n.zone], col = cols[row]++;
    return { id: n.id, x: 12 + col * GX + (row ? 40 : 0), y: 30 + row * 120, w: W, h: 54, label: n.label, sub: n.sub,
      kind: n.zone === 'user' || n.zone === 'guest' ? 'data' : 'cpu' };
  });
  const perRow = Math.max(cols[0], cols[1]);
  const width = 12 + perRow * GX + 40;
  const edges: FlowEdge[] = [];
  def.steps.forEach(s => { if (s.from && !edges.some(e => e.id === `${s.from}>${s.node}`)) edges.push({ id: `${s.from}>${s.node}`, from: s.from, to: s.node }); });
  const keys = Object.keys(st.regs);
  const prev = i > 0 ? def.steps[i - 1].regs : null;
  const zones = [...new Set(def.nodes.map(n => n.zone))];
  return (
    <LabFrame title="Crossing into the kernel and back" kind="sim"
      objective="Follow one event from user code into privileged code and back, and see which registers and privilege level change at each step.">
      <p className="small muted">Teaching model of x86-64 Linux. The registers used, the saved state and the handler names are the real ones (simplified); addresses and values are examples. {def.kind}.</p>
      {(choices?.length ?? 0) > 1 && (
        <div className="seg sm" role="group" aria-label="Scenario">
          {choices!.map(c => <button key={c} className={sc === c ? 'on' : ''} aria-pressed={sc === c} onClick={() => setSc(c)}>{SHORT[c]}</button>)}
        </div>
      )}
      {controls}
      <div className="m8-zones" aria-hidden>{zones.map(z => <span key={z} className={`m8-zone ${ZONE_ROW[z] ? 'k' : 'u'}`}>{ZONE_ROW[z] ? '▼ bottom row' : '▲ top row'}: {ZONE_NAME[z]}</span>)}</div>
      <FlowDiagram nodes={nodes} edges={edges} width={width} height={214} stepKey={`${sc}-${i}`}
        state={{ active: [st.node], edges: st.from ? [`${st.from}>${st.node}`] : [], packet: st.from ? { edge: `${st.from}>${st.node}`, label: st.cpl === 0 ? 'CPL 0' : 'CPL 3' } : undefined }}
        label={`${def.name}: now at ${def.nodes.find(n => n.id === st.node)!.label}, privilege level ${st.cpl}`} />
      <div className={`m8-cpl ${st.cpl === 0 ? 'k' : 'u'}`}>
        {st.cpl === 0 ? 'CPL 0: privileged (kernel / hypervisor)' : 'CPL 3: unprivileged (user program)'}{st.mode ? ` · ${st.mode}` : ''} · step {i + 1}: {st.title}
      </div>
      <StepNote tone={i === def.steps.length - 1 ? 'ok' : undefined}>{st.note}</StepNote>
      <div className="m8-scroll">
        <table className="m8-table" aria-label="Registers and state (example values)">
          <thead><tr><th>register / state</th><th>value</th><th>before this step</th></tr></thead>
          <tbody>{keys.map(k => (
            <tr key={k} className={st.changed.includes(k) ? 'm8-chg' : ''}>
              <th className="mono">{k}</th><td className="mono">{st.regs[k]}{st.changed.includes(k) && ' ◀ changed'}</td><td className="mono muted">{prev ? prev[k] ?? '—' : '—'}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </LabFrame>
  );
}
