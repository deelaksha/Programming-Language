'use client';
import { useState } from 'react';
import { LabFrame, StepNote, useStepper } from '../common';
import { CORE_SESSION, CORE_SRC, CORE_RUN, CORE_KERNEL_LINE, CORE_INFO_SYMBOL, CORE_FILE_CMD } from '@/lib/viz/m10-captures';
import { CORE_STEPS, coreFrames, coreSegv, decodePfError, hex, mappingOffset } from '@/lib/viz/m10-core';
import { Source } from './GdbLab';

export function CoreLab() {
  const frames = coreFrames();
  const segv = coreSegv()!;
  const { i, controls } = useStepper(CORE_STEPS.length, 'core', 'step');
  const st = i === 0 ? null : CORE_STEPS[i - 1];
  const evidence = CORE_STEPS.slice(0, i).filter(s => s.evidence);
  const [code, setCode] = useState(4);
  const bits = decodePfError(code);
  const sel = st?.frame ?? null;
  const f = sel === null ? null : frames[sel];
  const off = mappingOffset(segv.ip, segv.base, 0x28000n);
  return (
    <LabFrame title="Reconstruct a crash from a real core dump" kind="real"
      objective="Start from the signal and the backtrace, walk up the frames, and collect the evidence that explains the crash.">
      <p className="small muted">Captured on this machine (Ubuntu 24.04, gcc 13.3, GNU gdb 15.1). The program crashed with <code>ulimit -c unlimited</code>; Ubuntu&apos;s crash handler (apport) saved the core file, which was then opened with <code>gdb ./users core.users</code>.</p>
      <details className="small">
        <summary>The crash as the shell and the kernel reported it</summary>
        <pre className="m10-term">{CORE_RUN}{'\n\n$ file core.users\n'}{CORE_FILE_CMD}{'\n\n$ grep users /var/log/kern.log   (timestamp and host name removed)\n'}{CORE_KERNEL_LINE}</pre>
        <dl className="m10-kv" aria-label="Kernel log line decoded">
          <dt>segfault at</dt><dd>{hex(segv.addr)} — the address the program tried to access (NULL)</dd>
          <dt>ip</dt><dd>{hex(segv.ip)} — the faulting instruction (same as gdb&apos;s rip below)</dd>
          <dt>sp</dt><dd>{hex(segv.sp)} — the stack pointer</dd>
          <dt>in</dt><dd>{segv.obj}, mapped at {hex(segv.base)}, {hex(segv.size)} bytes</dd>
          <dt>offset in file</dt><dd>{hex(segv.ip)} − {hex(segv.base)} + 0x28000 (where libc&apos;s code segment starts in the file) = {hex(off)}</dd>
        </dl>
        <pre className="m10-term">{CORE_INFO_SYMBOL}</pre>
        <div className="lab-inputs">
          <label className="small">page-fault error code <input type="number" min={0} max={63} value={code} aria-label="page-fault error code"
            onChange={e => setCode(Math.max(0, Math.min(63, Number(e.target.value) || 0)))} style={{ width: 70 }} /></label>
          <span className="small muted">The kernel printed error {segv.error}. Try 6 (user write to an unmapped page) or 7 (write to a read-only page).</span>
        </div>
        <div className="m10-bits" role="list" aria-label={`Error code ${code} bits`}>
          {bits.map(b => <div key={b.bit} role="listitem" className={`m10-bit ${b.on ? 'on' : ''}`}><b>{b.on ? 1 : 0}</b><span>bit {b.bit} {b.name}</span></div>)}
        </div>
        <ul className="small">{bits.map(b => <li key={b.bit}><b>{b.name} = {b.on ? 1 : 0}:</b> {b.text}</li>)}</ul>
      </details>
      {controls}
      <StepNote tone={i === CORE_STEPS.length ? 'ok' : i === 1 ? 'err' : undefined}>
        {st ? <><b>{st.title}.</b> {st.note}</> : 'Start: a program died with "Segmentation fault (core dumped)". Press Next to open the core file in gdb.'}
      </StepNote>
      <div className="m10-core">
        <div className="m10-col">
          <h4 className="small">Call stack (newest on top)</h4>
          <ol className="m10-stack" aria-label="Frames">
            {frames.map(fr => (
              <li key={fr.n}>
                <div className={`m10-frame ${fr.lib || !fr.file?.endsWith('.c') ? 'lib' : ''} ${sel === fr.n ? 'on' : ''}`} aria-current={sel === fr.n ? 'true' : undefined}>
                  <b>#{fr.n} {fr.func}</b>
                  <small>{fr.args ? `(${fr.args})` : '()'}</small>
                  <small>{fr.file?.endsWith('.c') ? `${fr.file}:${fr.line}` : 'libc: no source installed'}</small>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="m10-col">
          <h4 className="small">{f && f.file?.endsWith('.c') ? `users.c — frame #${f.n} at line ${st?.srcLine ?? f.line}` : 'users.c'}</h4>
          <Source code={CORE_SRC} file="users.c" cur={f && f.file?.endsWith('.c') ? st?.srcLine ?? f.line : undefined} label="users.c source" />
        </div>
        <div className="m10-col">
          <h4 className="small">gdb</h4>
          <pre className="m10-term" aria-label="gdb command and output">{st ? <><span className="m10-cmd">{CORE_SESSION[st.cmd].cmd ? `(gdb) ${CORE_SESSION[st.cmd].cmd}\n` : '$ gdb -q ./users core.users\n'}</span>{CORE_SESSION[st.cmd].out}</> : '—'}</pre>
          <h4 className="small">Evidence so far</h4>
          {evidence.length ? <ul className="m10-evid">{evidence.map(e => <li key={e.title} className={e.evidence!.startsWith('Caution') ? 'warn' : ''}>{e.evidence}</li>)}</ul> : <p className="small muted">None yet.</p>}
        </div>
      </div>
    </LabFrame>
  );
}
