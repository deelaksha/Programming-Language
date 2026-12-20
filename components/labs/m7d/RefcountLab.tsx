'use client';
import { LabFrame, StepNote, Val } from '../common';
import { useOpLab } from '../ds/useOpLab';
import { newRc, traceRc, HOLDERS, RcOp } from '@/lib/viz/m7d-refcount';

const HOLD_TEXT = { none: 'no reference', ref: 'holds a reference', dangling: 'dangling pointer!' };

export function RefcountLab() {
  const L = useOpLab(newRc, traceRc,
    'Start with alloc. Then let queue and logger take references (get), use the object, and put them back in any order: the object is freed exactly when the count reaches 0. Then try the bug: put from a holder that never called get.');
  const s = L.st.s;
  const run = (op: RcOp) => L.run(op);
  return (
    <LabFrame title="Reference counting: who keeps the object alive?" kind="sim"
      objective="Take and drop references with get and put, and watch the count decide when the object is freed. Then break the rules and see the dangling pointers it leaves.">
      <p className="small muted">Model of one heap object with an int refcount. In C the counter is a plain field (or an atomic, when threads share the object); nothing checks that each get has a matching put.</p>
      <div className="lab-inputs" role="group" aria-label="Operations">
        <button className="small primary" onClick={() => run({ kind: 'alloc' })}>alloc (creator)</button>
        <button className="small" onClick={() => L.reset()}>reset</button>
      </div>
      <div className="m7-holders">
        {HOLDERS.map(h => (
          <div key={h} className={`m7-holder m7-h-${s.holds[h]}`} aria-label={`${h}: ${HOLD_TEXT[s.holds[h]]}`}>
            <b>{h}</b>
            <span className="small">{s.holds[h] === 'ref' ? '● ' : s.holds[h] === 'dangling' ? '✕ ' : '○ '}{HOLD_TEXT[s.holds[h]]}</span>
            <div className="m7-holder-btns">
              <button className="small" onClick={() => run({ kind: 'get', who: h })}>get</button>
              <button className="small" onClick={() => run({ kind: 'use', who: h })}>use</button>
              <button className="small" onClick={() => run({ kind: 'put', who: h })}>put</button>
            </div>
          </div>
        ))}
      </div>
      {L.controls}
      <StepNote tone={L.st.tone}>{L.st.note}</StepNote>
      <div className={`m7-obj ${s.alive ? 'm7-alive' : s.allocated ? 'm7-freed' : ''}`} aria-label={s.alive ? `object alive, refcount ${s.rc}` : s.allocated ? 'object freed' : 'no object'}>
        <span className="small muted">heap object</span>
        <b className="mono">{s.alive ? `refcount = ${s.rc}` : s.allocated ? 'FREED' : 'not allocated'}</b>
        {s.alive && <span className="m7-dots" aria-hidden>{'●'.repeat(Math.max(0, s.rc))}</span>}
      </div>
      <div className="vals">
        <Val label="refcount">{s.allocated ? s.rc : '—'}</Val>
        <Val label="holders with a reference">{HOLDERS.filter(h => s.holds[h] === 'ref').join(', ') || 'none'}</Val>
        <Val label="free() calls">{s.frees}</Val>
      </div>
    </LabFrame>
  );
}
