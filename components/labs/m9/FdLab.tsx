'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, useStepper } from '../common';
import { runFdScript, FD_PRESETS, initialState, refCounts, pipeEnds, PIPE_CAP, FdState, FdStep, Ofd } from '@/lib/viz/m9fds';
import { ScriptBox, ScriptList, CallRow, TAG_COLORS } from './kit';

const tagColor = (id: number) => TAG_COLORS[(id - 1) % TAG_COLORS.length];
const vis = (t: string) => t.replace(/\n/g, '↵').replace(/\0/g, '·');

function OfdTag({ id }: { id: number }) {
  return <span className="m9-tag mono" style={{ '--tag': tagColor(id) } as React.CSSProperties}>#{id}</span>;
}

export function FdLab({ preset = 'offsets' }: { preset?: string }) {
  const [cur, setCur] = useState(FD_PRESETS[preset] ? preset : 'offsets');
  const [script, setScript] = useState(FD_PRESETS[cur].script);
  const run = useMemo(() => runFdScript(script), [script]);
  const { i, controls } = useStepper(run.steps.length, script, 'call');
  const step: FdStep | undefined = i > 0 ? run.steps[i - 1] : undefined;
  const st: FdState = step?.st ?? initialState();
  const refs = refCounts(st);
  const hlFd = (pid: number, fd: number) => !!step?.hl.fds.some(([p, f]) => p === pid && f === fd);

  return (
    <LabFrame title="File descriptors: the three tables" kind="sim"
      objective="Run system calls one at a time and watch the fd table of each process, the kernel's open file descriptions (offset + flags), and the files and pipes they point to.">
      <p className="small muted">A model of Linux's rules. PIDs are examples, and pipes hold {PIPE_CAP} bytes here instead of the real 64 KiB default so you can fill one. Every process starts with fd 0, 1 and 2 on the terminal.</p>
      <ScriptBox presets={FD_PRESETS} preset={cur} script={script} error={run.error}
        onRun={(s, k) => { setScript(s); setCur(k); }}
        help={<>open NAME [r|w|rw] [trunc] [append] · read FD N · write FD TEXT (\n = newline) · lseek FD OFF [set|cur|end] · dup FD · dup2 OLD NEW · close FD · pipe · fork · nonblock FD · cloexec FD · exec PROG · exit. Prefix a line with &quot;101:&quot; to run it in process 101.</>} />
      {controls}
      <div className="m9-split">
        <ScriptList lines={run.steps} current={i - 1} done={i} />
        <div className="m9-main">
          {step ? <CallRow who={`pid ${step.pid}`} call={step.call} ret={step.ret} tone={step.tone} /> : <CallRow call="(start)" />}
          <StepNote tone={step?.tone}>{step ? step.note : 'Start: one process whose fds 0, 1 and 2 all point at one open file description of the terminal. Press Next to run the first call.'}</StepNote>
          <div className="m9-cols">
            <section aria-label="Per-process fd tables">
              <h4 className="m9-h">Per-process fd tables</h4>
              {st.procs.map(p => (
                <div key={p.pid} className={`m9-card ${p.state !== 'running' ? 'off' : ''}`}>
                  <div className="m9-card-h"><b>pid {p.pid}</b><span className="muted small">{p.prog}{p.state !== 'running' ? ` · ${p.state}` : ''}</span></div>
                  <table className="m9-tbl" aria-label={`fd table of process ${p.pid}`}>
                    <tbody>
                      {p.fds.map((e, fd) => (e || hlFd(p.pid, fd)) && (
                        <tr key={fd} className={hlFd(p.pid, fd) ? 'hl' : ''}>
                          <th className="mono">fd {fd}</th>
                          <td>{e ? <><span aria-hidden>→ </span><OfdTag id={e.ofd} />{e.cloexec && <span className="m9-flag">CLOEXEC</span>}</> : <span className="muted small">(empty)</span>}</td>
                        </tr>
                      ))}
                      {p.state === 'running' && p.fds.every(e => !e) && <tr><td className="muted small">no open fds</td></tr>}
                    </tbody>
                  </table>
                </div>
              ))}
            </section>
            <section aria-label="Open file descriptions">
              <h4 className="m9-h">Open file descriptions <span className="muted small">(kernel)</span></h4>
              {Object.values(st.ofds).map((o: Ofd) => {
                const ob = st.objs[o.obj];
                return (
                  <div key={o.id} className={`m9-card ${step?.hl.ofds.includes(o.id) ? 'hl' : ''}`}>
                    <div className="m9-card-h"><OfdTag id={o.id} /><span className="small">{ob.kind === 'file' ? ob.name : ob.kind === 'tty' ? 'terminal' : `pipe ${ob.n} ${o.end === 'r' ? 'read end' : 'write end'}`}</span></div>
                    <div className="m9-kv small">
                      <span>mode <b className="mono">{o.mode}</b></span>
                      {ob.kind === 'file' && <span>offset <b className="mono">{o.offset}</b></span>}
                      <span>refs <b className="mono">{refs[o.id] ?? 0}</b></span>
                      {o.append && <span className="m9-flag">O_APPEND</span>}
                      {o.nonblock && <span className="m9-flag">O_NONBLOCK</span>}
                    </div>
                  </div>
                );
              })}
            </section>
            <section aria-label="Files, pipes and terminal">
              <h4 className="m9-h">Objects</h4>
              {Object.values(st.objs).map(ob => {
                const hl = step?.hl.objs.includes(ob.id);
                if (ob.kind === 'tty') return (
                  <div key={ob.id} className={`m9-card ${hl ? 'hl' : ''}`}>
                    <div className="m9-card-h"><b>terminal</b></div>
                    <pre className="m9-tty mono" aria-label="Terminal output">{ob.out || ' '}</pre>
                  </div>);
                if (ob.kind === 'file') {
                  const offs = Object.values(st.ofds).filter(o => o.obj === ob.id);
                  return (
                    <div key={ob.id} className={`m9-card ${hl ? 'hl' : ''}`}>
                      <div className="m9-card-h"><b className="mono">{ob.name}</b><span className="muted small">{ob.data.length} bytes</span></div>
                      <div className="m9-bytes" role="list" aria-label={`contents of ${ob.name}`}>
                        {[...ob.data, ''].map((ch, k) => (
                          <span key={k} role="listitem" className={`m9-byte ${ch === '' ? 'end' : ''}`} aria-label={ch === '' ? `end of file at ${k}` : `byte ${k}: ${vis(ch)}`}>
                            <small>{k}</small><b className="mono">{ch === '' ? 'EOF' : vis(ch)}</b>
                            <i>{offs.filter(o => o.offset === k).map(o => <OfdTag key={o.id} id={o.id} />)}</i>
                          </span>
                        ))}
                      </div>
                      {offs.length > 0 && <p className="tiny muted">A tag under a byte marks the offset of that description: the next read or write starts there.</p>}
                    </div>
                  );
                }
                const ends = pipeEnds(st, ob.id);
                return (
                  <div key={ob.id} className={`m9-card ${hl ? 'hl' : ''}`}>
                    <div className="m9-card-h"><b>pipe {ob.n}</b><span className="muted small">{ob.buf.length}/{PIPE_CAP} bytes</span></div>
                    <div className="m9-pipe" role="list" aria-label={`pipe ${ob.n} buffer, ${ob.buf.length} of ${PIPE_CAP} bytes used`}>
                      {Array.from({ length: PIPE_CAP }, (_, k) => <span key={k} role="listitem" className={`mono ${k < ob.buf.length ? 'full' : ''}`}>{k < ob.buf.length ? vis(ob.buf[k]) : ''}</span>)}
                    </div>
                    <div className="m9-kv small">
                      <span className={ends.readers ? '' : 'err-text'}>readers <b className="mono">{ends.readers}</b></span>
                      <span className={ends.writers ? '' : 'warn-text'}>writers <b className="mono">{ends.writers}</b></span>
                      <span className="muted">read side ← front · back ← write side</span>
                    </div>
                  </div>
                );
              })}
            </section>
          </div>
        </div>
      </div>
    </LabFrame>
  );
}
