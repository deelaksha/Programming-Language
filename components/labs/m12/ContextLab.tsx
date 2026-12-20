'use client';
import { useState } from 'react';
import { LabFrame, LabInputs, StepNote, Val, useStepper } from '../common';
import { Ctx, Held, Call, CTX_LABEL, HELD_LABEL, CALL_LABEL, judge, preemptCount, deadlockSteps } from '@/lib/viz/m12-context';
import { KernelListings } from './Listing';

const CTXS = Object.keys(CTX_LABEL) as Ctx[];
const HELDS = Object.keys(HELD_LABEL) as Held[];
const CALLS = Object.keys(CALL_LABEL) as Call[];

function Rules() {
  const [ctx, setCtx] = useState<Ctx>('softirq');
  const [held, setHeld] = useState<Held>('none');
  const heldOk = (h: Held) => !(h === 'mutex' && ctx !== 'process');
  const h = heldOk(held) ? held : 'none';
  const pc = preemptCount(ctx, h);
  return (
    <div className="lab-sub">
      <h4>What may this code call?</h4>
      <LabInputs>
        <label className="small">running in <select className="small" value={ctx} onChange={e => setCtx(e.target.value as Ctx)} aria-label="execution context">
          {CTXS.map(c => <option key={c} value={c}>{CTX_LABEL[c]}</option>)}</select></label>
        <label className="small">while <select className="small" value={h} onChange={e => setHeld(e.target.value as Held)} aria-label="what is held">
          {HELDS.filter(heldOk).map(x => <option key={x} value={x}>{HELD_LABEL[x]}</option>)}</select></label>
      </LabInputs>
      <div className="vals">
        <Val label="preempt_count (model)">{`0x${pc.toString(16)}`}</Val>
        <Val label="in_task()">{ctx === 'process' ? 'true' : 'false'}</Val>
        <Val label="may sleep?">{ctx === 'process' && (h === 'none' || h === 'mutex') ? 'yes' : 'no (atomic)'}</Val>
      </div>
      <p className="tiny muted">preempt_count bits per include/linux/preempt.h: 0–7 preemption-disable depth (+1 per spinlock held), 8–15 softirq, 16–19 hard IRQ, 20–23 NMI. With CONFIG_PREEMPT_RCU, rcu_read_lock() does not change it, yet the reader still must not sleep.</p>
      <ul className="m12-verdicts" aria-label="Verdict for each call">
        {CALLS.map(c => {
          const v = judge(ctx, h, c);
          return (
            <li key={c} className={v.ok ? 'ok' : 'err'}>
              <span className="m12-mark" aria-hidden>{v.ok ? '✓' : '✗'}</span>
              <div><code>{CALL_LABEL[c]}</code> — <b>{v.title}</b><div className="small muted">{v.why}</div></div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Deadlock() {
  const [irqsave, setIrqsave] = useState(false);
  const steps = deadlockSteps(irqsave);
  const { i, controls } = useStepper(steps.length - 1, irqsave, 'step');
  const st = steps[Math.min(i, steps.length - 1)];  // i can lag one render behind a scenario change
  return (
    <div className="lab-sub">
      <h4>Same CPU, same lock: process code vs an interrupt handler</h4>
      <div className="seg sm" role="group" aria-label="Lock variant">
        <button className={!irqsave ? 'on' : ''} aria-pressed={!irqsave} onClick={() => setIrqsave(false)}>spin_lock</button>
        <button className={irqsave ? 'on' : ''} aria-pressed={irqsave} onClick={() => setIrqsave(true)}>spin_lock_irqsave</button>
      </div>
      {controls}
      <div className="vals">
        <Val label="CPU 0 is running">{st.cpu}</Val>
        <Val label="lock l">{st.lock}</Val>
        <Val label="interrupts on CPU 0">{st.irqs}</Val>
      </div>
      <StepNote tone={st.tone}><b>{st.title}.</b> {st.note}</StepNote>
    </div>
  );
}

export function ContextLab({ listing, first = 'rules' }: { listing?: string | string[]; first?: 'rules' | 'deadlock' }) {
  return (
    <LabFrame title="Process vs interrupt context: who may sleep?" kind="sim"
      objective="Pick where code runs and what it holds, and see which kernel calls are allowed and why. Then step through the classic deadlock between a spinlock holder and an interrupt handler on the same CPU.">
      <p className="small muted">Rules model for a non-RT Linux 6.x/7.0 kernel. preempt_count values are computed from the bit layout in the kernel headers.</p>
      {first === 'rules' ? <><Rules /><Deadlock /></> : <><Deadlock /><Rules /></>}
      <KernelListings keys={listing} />
    </LabFrame>
  );
}
