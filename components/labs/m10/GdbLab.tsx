'use client';
import { useEffect, useRef, useState } from 'react';
import { LabFrame, StepNote, useStepper } from '../common';
import { SESSIONS } from '@/lib/viz/m10-captures';
import { NOTES, sessionView } from '@/lib/viz/m10-gdb';

const TITLES: Record<string, string> = {
  symbols: 'Debug symbols: the same program without and with -g',
  basics: 'Breakpoints, stepping, finish and a watchpoint',
  regs: 'Registers, memory and disassembly',
  multifile: 'Debugging a program built from two .c files',
};

export function Source({ code, file, cur, marks, label }: { code: string; file: string; cur?: number; marks?: Record<number, string>; label: string }) {
  const ref = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const pre = ref.current; const el = pre?.querySelector<HTMLElement>('.m10-ln.cur');
    if (pre && el) pre.scrollTop = Math.max(0, el.offsetTop - pre.clientHeight / 2);
  }, [cur, file]);
  return (
    <pre ref={ref} className="m10-src" aria-label={label} tabIndex={0} style={{ maxHeight: 340 }}>
      {code.replace(/\n$/, '').split('\n').map((l, k) => {
        const n = k + 1, mk = marks?.[n];
        return (
          <span key={k} className={`m10-ln ${cur === n ? 'cur' : ''} ${mk ? 'bp' : ''}`} aria-current={cur === n ? 'true' : undefined}>
            <i aria-hidden>{cur === n ? '▶ ' : ''}{n}</i><span className="m10-mk" aria-label={mk ? `breakpoint ${mk}` : undefined}>{mk ?? ''}</span>{l || ' '}{'\n'}
          </span>
        );
      })}
    </pre>
  );
}

export function GdbLab({ session = 'basics' }: { session?: string }) {
  const [sid, setSid] = useState(SESSIONS[session] ? session : 'basics');
  const s = SESSIONS[sid];
  const { i, setI, controls } = useStepper(s.steps.length - 1, sid, 'command');
  const v = sessionView(s, i);
  const files = Object.keys(s.files);
  const [pick, setPick] = useState<string | null>(null);
  useEffect(() => setPick(null), [i, sid]);
  const file = pick ?? v.loc.file ?? files[0];
  const marks: Record<number, string> = {};
  for (const p of v.points) if (p.kind === 'breakpoint' && p.line && (p.file ?? files[0]) === file) marks[p.line] = `B${p.num}`;
  const termRef = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const pre = termRef.current; const el = pre?.querySelector<HTMLElement>('.m10-now');
    if (pre && el) pre.scrollTop = Math.max(0, el.offsetTop - 8);
  }, [i, sid]);
  const shown = s.steps.slice(0, i + 1).map((st, k) => ({ ...st, k })).filter(st => st.part === v.step.part);
  const stopped = v.proc === 'stopped' || v.proc === 'signal';
  return (
    <LabFrame title={`A real gdb session: ${TITLES[sid] ?? sid}`} kind="real"
      objective="Replay a real gdb session one command at a time: watch where the program is stopped, which breakpoints exist, and what each command printed.">
      <p className="small muted">Every line of output was captured from GNU gdb 13.1 and gcc 12.2 in the same Debian 12 sandbox that Real mode uses, driven through a terminal. Only the colours were switched off. Addresses change from run to run (ASLR), so yours will differ.</p>
      <div className="seg sm m10-tabs" role="group" aria-label="Choose a session">
        {Object.keys(SESSIONS).map(k => <button key={k} className={k === sid ? 'on' : ''} aria-pressed={k === sid} onClick={() => setSid(k)}>{TITLES[k]?.split(':')[0] ?? k}</button>)}
      </div>
      {controls}
      <StepNote tone={v.proc === 'signal' ? 'err' : i === s.steps.length - 1 ? 'ok' : undefined}>
        {v.step.cmd ? <><b className="mono">(gdb) {v.step.cmd}</b> — </> : <b>{s.parts[v.step.part]}. </b>}{NOTES[sid][i]}
      </StepNote>
      <div className="m10-chips" role="group" aria-label="Jump to a command">
        {s.steps.map((st, k) => (
          <button key={k} className={`${k === i ? 'on' : ''} ${k < i ? 'done' : ''}`} aria-pressed={k === i} onClick={() => setI(k)}
            title={st.cmd ?? 'start gdb'}>{st.cmd ?? (s.parts.length > 1 ? `start (${st.part + 1})` : 'start')}</button>
        ))}
      </div>
      <div className="m10-gdb">
        <div className="m10-col">
          {files.length > 1 && (
            <div className="seg sm m10-tabs" role="group" aria-label="Source file">
              {files.map(f => <button key={f} className={f === file ? 'on' : ''} aria-pressed={f === file} onClick={() => setPick(f)}>{f}{f === v.loc.file ? ' ▶' : ''}</button>)}
            </div>
          )}
          <Source code={s.files[file]} file={file} cur={file === v.loc.file ? v.loc.line : undefined} marks={marks}
            label={`Source ${file}${v.loc.line && file === v.loc.file ? `, stopped before line ${v.loc.line}` : ''}`} />
          <ul className="m10-pts" aria-label="Program state">
            <li><span className={`m10-pill ${v.proc === 'signal' ? 'err' : stopped ? 'st' : v.proc === 'exited' ? 'ok' : 'off'}`}>{v.proc.toUpperCase()}</span>
              {stopped && <span className="mono">{v.loc.func ?? '?'}{v.loc.line ? ` at ${v.loc.file}:${v.loc.line}` : ' (no line information)'}</span>}</li>
            {v.points.length === 0 && <li className="muted">No breakpoints or watchpoints.</li>}
            {v.points.map(p => (
              <li key={p.num}><span className={`m10-pill ${p.kind === 'breakpoint' ? 'bp' : 'wp'}`}>{p.kind === 'breakpoint' ? `B${p.num}` : `W${p.num}`}</span>
                <span className="mono">{p.kind === 'breakpoint' ? (p.line ? `${p.file}:${p.line}` : `${p.addr} (address only)`) : `watch ${p.expr}`}</span></li>
            ))}
          </ul>
        </div>
        <div className="m10-col">
          <pre ref={termRef} className="m10-term" aria-label="gdb terminal" tabIndex={0}>
            {shown.map(st => (
              <span key={st.k} className={st.k === i ? 'm10-now' : 'm10-old'}>
                {st.cmd !== null && <span className="m10-cmd">(gdb) {st.cmd}{'\n'}</span>}{st.out ? st.out + '\n' : ''}
              </span>
            ))}
          </pre>
        </div>
      </div>
    </LabFrame>
  );
}
