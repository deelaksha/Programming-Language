'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, useStepper } from '../common';
import { runEpScript, EP_PRESETS, initialEp, readyList, readable, EpStep } from '@/lib/viz/m9epoll';
import { ScriptBox, ScriptList, CallRow } from './kit';

export function EpollLab({ preset = 'level' }: { preset?: string }) {
  const [cur, setCur] = useState(EP_PRESETS[preset] ? preset : 'level');
  const [script, setScript] = useState(EP_PRESETS[cur].script);
  const [idle, setIdle] = useState(1000);
  const run = useMemo(() => runEpScript(script, idle), [script, idle]);
  const { i, controls } = useStepper(run.steps.length, script, 'call');
  const step: EpStep | undefined = i > 0 ? run.steps[i - 1] : undefined;
  const st = step?.st ?? initialEp();
  const ready = step?.ready ?? readyList(st);
  const isWait = step?.text.startsWith('wait');
  const watched = st.interest.length + idle;
  const returned = isWait ? st.lastReturned.length : 0;

  return (
    <LabFrame title="epoll: interest list → ready list → event loop" kind="sim"
      objective="Register sockets once, let data arrive, and see which file descriptors epoll_wait returns — level-triggered and edge-triggered — compared with what poll() would have to scan.">
      <p className="small muted">A model of Linux epoll with non-blocking sockets. fd numbers are examples (fd 3 is a listening TCP socket); byte counts are what you type.</p>
      <ScriptBox presets={EP_PRESETS} preset={cur} script={script} error={run.error}
        onRun={(s, k) => { setScript(s); setCur(k); }}
        help={<>add FD [et] · del FD · connect · accept · data FD N · hup FD · wait · read FD N · close FD</>} />
      <div className="lab-inputs">
        <label className="small">extra idle connections watched <input type="number" min={0} max={100000} className="small mono" style={{ width: 100 }} value={idle}
          onChange={e => setIdle(Math.max(0, Math.min(100000, Math.trunc(Number(e.target.value)) || 0)))} /></label>
      </div>
      {controls}
      <div className="m9-split">
        <ScriptList lines={run.steps} current={i - 1} done={i} />
        <div className="m9-main">
          {step ? <CallRow call={step.call} ret={step.ret} tone={step.tone} /> : <CallRow call="epoll_create1(0) → ep" />}
          <StepNote tone={step?.tone}>{step ? step.note : 'Start: an epoll instance exists, but its interest list is empty. fd 3 is a listening socket.'}</StepNote>
          <div className="m9-cols">
            <section className="m9-card" aria-label="Sockets">
              <div className="m9-card-h"><b>Sockets</b><span className="muted small">receive buffers</span></div>
              <table className="m9-tbl"><tbody>
                {Object.values(st.socks).map(s => (
                  <tr key={s.fd} className={step?.text.split(/\s+/)[1] === String(s.fd) ? 'hl' : ''}>
                    <th className="mono">fd {s.fd}</th>
                    <td>{s.kind === 'listen' ? <>listening · <b>{s.backlog}</b> waiting to be accepted</> : <>
                      <span className="m9-bar" aria-hidden><span style={{ width: `${Math.min(100, s.bytes)}%` }} /></span>
                      <b className="mono">{s.bytes}</b> bytes{s.hup && <span className="m9-flag">peer closed</span>}</>}
                      {readable(s) && <span className="m9-flag ok">readable</span>}
                    </td>
                  </tr>
                ))}
              </tbody></table>
            </section>
            <section className="m9-card" aria-label="Interest list">
              <div className="m9-card-h"><b>Interest list</b><span className="muted small">registered once (epoll_ctl)</span></div>
              {st.interest.length ? <ul className="m9-chips">{st.interest.map(x => <li key={x.fd} className="mono">fd {x.fd} · {x.et ? 'edge (ET)' : 'level (LT)'}</li>)}</ul> : <p className="small muted">empty</p>}
            </section>
            <section className="m9-card" aria-label="Ready list">
              <div className="m9-card-h"><b>Ready list</b><span className="muted small">kept by the kernel</span></div>
              {ready.length ? <ul className="m9-chips ready">{ready.map(f => <li key={f} className="mono">● fd {f}</li>)}</ul> : <p className="small muted">empty: epoll_wait would sleep</p>}
              {isWait && <p className="small">last epoll_wait returned: <b className="mono">{st.lastReturned.length ? st.lastReturned.map(f => 'fd ' + f).join(', ') : 'nothing (blocks)'}</b></p>}
            </section>
          </div>
          <section className="m9-card" aria-label="Cost per wait call">
            <div className="m9-card-h"><b>Work per wait call</b><span className="muted small">{isWait ? 'this call' : 'at the next wait'}</span></div>
            <div className="m9-cost">
              <span>poll / select check every watched fd</span><span className="m9-bar big" aria-hidden><span style={{ width: '100%' }} /></span><b className="mono">{watched.toLocaleString('en-US')}</b>
              <span>epoll_wait hands back only ready fds</span><span className="m9-bar big ep" aria-hidden><span style={{ width: `${watched ? Math.max(returned ? 1 : 0, (returned / watched) * 100) : 0}%` }} /></span><b className="mono">{isWait ? returned : ready.length}</b>
            </div>
            <p className="tiny muted">Counts, not measured times. With many idle connections, poll's work grows with the number watched; epoll's grows with the number ready.</p>
          </section>
        </div>
      </div>
    </LabFrame>
  );
}
