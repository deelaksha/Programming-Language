'use client';
import { useState } from 'react';
import { LabFrame, StepNote, useStepper } from '../common';
import { PACKET_CASES, PathStep } from '@/lib/viz/m16-data';

function Lane({ title, sub, steps, i }: { title: string; sub: string; steps: PathStep[]; i: number }) {
  const cpu = steps.slice(0, i).filter(s => s.cpu).length;
  return (
    <div className="m16-lane">
      <h4 className="small">{title} <span className="muted">— {sub}</span></h4>
      <ol>
        {steps.map((s, k) => (
          <li key={k} className={`${k === i - 1 ? 'm16-on' : k < i ? 'm16-done' : ''} ${s.cpu ? 'm16-cpu' : 'm16-hw'}`} aria-current={k === i - 1 ? 'step' : undefined}>
            <span className={`m16-where ${s.cpu ? 'm16-cpu' : 'm16-hw'}`}>{s.cpu ? 'CPU / software' : 'ASIC hardware'}</span>
            <b>{s.where}</b>
            {k < i && <p className="small">{s.what}</p>}
          </li>
        ))}
      </ol>
      <p className="tiny muted">{i >= steps.length ? `Done: ${steps.length} stages, ${steps.filter(s => s.cpu).length} on the CPU.` : `${cpu} CPU stage(s) so far.`}</p>
    </div>
  );
}

export function ForwardingLab({ start = 'route' }: { start?: string }) {
  const [cid, setCid] = useState(start);
  const c = PACKET_CASES.find(x => x.id === cid) ?? PACKET_CASES[0];
  const total = Math.max(c.asic.length, c.vs.length);
  const st = useStepper(total, cid, 'stage');
  return (
    <LabFrame title="Who forwards the packet? ASIC vs SONiC VS" kind="sim"
      objective="Send the same packet through a hardware switch and through SONiC VS (the virtual switch) and compare which stages run in silicon and which on the CPU.">
      <p className="small muted">Conceptual pipeline: real ASIC stages and their order are vendor-specific. The VS path follows sonic-sairedis/vslib (HostInterfaceInfo.cpp: veth2tap / tap2veth threads).</p>
      <div className="seg sm m16-tabs" role="group" aria-label="Packet">
        {PACKET_CASES.map(x => <button key={x.id} className={x.id === cid ? 'on' : ''} aria-pressed={x.id === cid} onClick={() => setCid(x.id)}>{x.label}</button>)}
      </div>
      <p className="small">Packet: <code>{c.packet}</code></p>
      {st.controls}
      <div className="m16-lanes">
        <Lane title="Hardware switch" sub="vendor SAI + ASIC" steps={c.asic} i={st.i} />
        <Lane title="SONiC VS" sub="libsaivs in syncd + Linux kernel" steps={c.vs} i={st.i} />
      </div>
      <StepNote tone={st.i >= total ? 'ok' : undefined}>{st.i === 0 ? 'Press Next to move the packet one stage forward in both switches at once.' : st.i >= total ? c.lesson : `Stage ${st.i}: hardware — ${c.asic[st.i - 1]?.where ?? '(already done)'}; VS — ${c.vs[st.i - 1]?.where ?? '(already done)'}.`}</StepNote>
    </LabFrame>
  );
}
