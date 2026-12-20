'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, Val, useStepper } from '../common';
import { traceStdio, BufMode, IoOp } from '@/lib/viz/m6';
import { STDIO_CAPTURES, STDIO_CAPTURE_SRC } from '@/lib/viz/m6-captures';

const MODES: [BufMode, string][] = [['line', 'terminal: line buffered'], ['full', 'file or pipe: fully buffered'], ['none', 'unbuffered (_IONBF)']];
const PROGRAMS: { label: string; ops: IoOp[] }[] = [
  { label: 'captured program', ops: [{ op: 'printf', text: 'hello ' }, { op: 'printf', text: 'world\n' }, { op: 'printf', text: 'bye\n' }, { op: 'stderr', text: 'err\n' }] },
  { label: 'output lost by _exit', ops: [{ op: 'printf', text: 'saving...' }, { op: 'printf', text: 'done\n' }, { op: '_exit' }] },
  { label: 'progress + fflush', ops: [{ op: 'printf', text: 'working' }, { op: 'fflush' }, { op: 'printf', text: '.' }, { op: 'printf', text: '.' }, { op: 'fflush' }, { op: 'printf', text: ' ok\n' }, { op: 'exit' }] },
];
const vis = (s: string) => s.replace(/\n/g, '\\n');
const opText = (o: IoOp) => o.op === 'printf' ? `printf("${vis(o.text)}");` : o.op === 'stderr' ? `fprintf(stderr, "${vis(o.text)}");` : o.op === 'fflush' ? 'fflush(stdout);' : o.op === 'exit' ? 'exit(0);' : '_exit(0);';

export function StdioBufLab({ mode: mode0 = 'line' }: { mode?: BufMode }) {
  const [mode, setMode] = useState<BufMode>(mode0);
  const [size, setSize] = useState(mode0 === 'line' ? 1024 : 4096);
  const [ops, setOps] = useState<IoOp[]>(PROGRAMS[0].ops);
  const [text, setText] = useState('abc\\n');
  const steps = useMemo(() => traceStdio(ops, mode, size), [ops, mode, size]);
  const { i, controls } = useStepper(steps.length, `${mode}|${size}|${JSON.stringify(ops)}`, 'statement');
  const st = i > 0 ? steps[i - 1] : undefined;
  const buf = st?.buf ?? '';
  const writes = st?.writes ?? [];
  const isCaptured = JSON.stringify(ops) === JSON.stringify(PROGRAMS[0].ops);
  const add = (o: IoOp) => setOps(p => p.length >= 10 ? p : [...p.filter(x => x.op !== 'exit' && x.op !== '_exit'), o, ...p.filter(x => x.op === 'exit' || x.op === '_exit')]);
  const t = text.replace(/\\n/g, '\n').slice(0, 300);
  return (
    <LabFrame title="stdio buffering: when does write() really happen?" kind="sim"
      objective="Step through printf calls and see the text wait in stdout's buffer inside the process, and exactly which statement finally makes the write() system call.">
      <p className="small muted">A model of glibc's stdout buffer (each printf hands its finished text to the stream at once). For the captured program, the write() calls it predicts are identical to the real strace output shown below, captured on x86-64 Ubuntu 24.04 with glibc 2.39. glibc sizes the buffer from fstat's st_blksize: here 4096 bytes for a file or pipe and 1024 for a terminal.</p>
      <LabInputs>
        <div className="seg sm" role="group" aria-label="Where stdout goes">
          {MODES.map(([m, l]) => <button key={m} className={mode === m ? 'on' : ''} aria-pressed={mode === m} onClick={() => { setMode(m); setSize(m === 'line' ? 1024 : 4096); }}>{l}</button>)}
        </div>
        <label className="small">buffer size <select className="small" value={size} onChange={e => setSize(+e.target.value)} aria-label="buffer size in bytes">
          {[16, 128, 1024, 4096].map(s => <option key={s} value={s}>{s}</option>)}</select></label>
      </LabInputs>
      <LabInputs>
        {PROGRAMS.map(p => <button key={p.label} className="small" onClick={() => setOps(p.ops)}>{p.label}</button>)}
        <label className="small">text <input className="mono small" style={{ width: 110 }} value={text} onChange={e => setText(e.target.value)} aria-label="text for the next statement (\n allowed)" /></label>
        <button className="small" onClick={() => add({ op: 'printf', text: t || ' ' })}>+ printf</button>
        <button className="small" onClick={() => add({ op: 'stderr', text: t || ' ' })}>+ fprintf(stderr)</button>
        <button className="small" onClick={() => add({ op: 'fflush' })}>+ fflush</button>
        <button className="small" onClick={() => setOps(p => [...p.filter(x => x.op !== 'exit' && x.op !== '_exit'), { op: '_exit' }])}>end with _exit</button>
        <button className="small" onClick={() => setOps([])}>clear</button>
      </LabInputs>
      {controls}
      <StepNote tone={st?.tone}>{st ? st.note : 'The program has not run yet. Each statement either just copies bytes into the buffer (cheap, no kernel involved) or ends in a write() system call. Press Next.'}</StepNote>
      <div className="m6-grid3">
        <div className="m6-panel">
          <h4>program</h4>
          <ol className="m6-prog" aria-label="Program statements">
            {ops.map((o, k) => <li key={k} className={st?.op === k ? 'cur' : st && st.op > k ? 'done' : ''} aria-current={st?.op === k ? 'step' : undefined}>{opText(o)}
              <button className="x" aria-label={`remove statement ${k + 1}`} onClick={() => setOps(p => p.filter((_, j) => j !== k))}>×</button></li>)}
            {!ops.some(o => o.op === 'exit' || o.op === '_exit') && <li className={st?.op === ops.length ? 'cur' : ''}>return 0;   /* exit() */</li>}
          </ol>
        </div>
        <div className="m6-panel user">
          <h4>stdout buffer</h4>
          <div className="m6-fill" role="meter" aria-valuemin={0} aria-valuemax={size} aria-valuenow={buf.length} aria-label="buffer fill"><div style={{ width: `${Math.min(100, buf.length / size * 100)}%` }} /></div>
          <span className="tiny muted">{buf.length} / {size} bytes {mode === 'none' ? '(not used: unbuffered)' : ''}</span>
          <div className="m6-out" aria-label="buffer contents">{vis(buf) || <span className="sp">empty</span>}</div>
        </div>
        <div className="m6-panel kern">
          <h4>write() calls</h4>
          {writes.length ? <ol className="m6-writes">
            {writes.map((w, k) => <li key={k} className={`${k >= writes.length - (st?.newWrites ?? 0) ? 'new' : ''} ${w.fd === 2 ? 'fd2' : ''}`}>
              write({w.fd}, "{vis(w.text)}", {new TextEncoder().encode(w.text).length}){k >= writes.length - (st?.newWrites ?? 0) ? '  ← now' : ''}</li>)}
          </ol> : <span className="small muted">none yet</span>}
        </div>
      </div>
      <div className="vals"><Val label="system calls so far">{writes.length}</Val><Val label="printf calls so far">{st ? ops.slice(0, st.op + 1).filter(o => o.op === 'printf').length : 0}</Val>
        <Val label="what a terminal would show">{writes.map(w => vis(w.text)).join('') || '—'}</Val></div>
      <details className="m6-details" open={isCaptured}>
        <summary>Real strace output for the captured program ({isCaptured ? 'compare with the model above' : 'load "captured program" to compare'})</summary>
        <pre className="m6-strace">{STDIO_CAPTURE_SRC}</pre>
        {(['line', 'full', 'pipe', 'none'] as const).map(k => <div key={k}><p className="small" style={{ margin: '6px 0 2px' }}><b>{STDIO_CAPTURES[k].title}</b></p><pre className="m6-strace">{STDIO_CAPTURES[k].text}</pre></div>)}
        <p className="tiny muted">Unbuffered: gcc compiled printf("world\n") into puts("world"), which outputs the string and the newline separately, hence two writes.</p>
      </details>
    </LabFrame>
  );
}
