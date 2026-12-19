'use client';
import { useMemo, useState } from 'react';
import type { Snapshot } from '@/lib/cinterp/types';
import type { RealResult } from '@/lib/real/types';

const REG_HELP: Record<string, string> = {
  rip: 'instruction pointer: address of the NEXT machine instruction',
  rsp: 'stack pointer: current top of the stack (lowest used address)',
  rbp: 'frame pointer: base of the current function\'s stack frame',
  rax: 'return values travel here',
  rdi: '1st integer/pointer argument', rsi: '2nd argument', rdx: '3rd argument', rcx: '4th argument', r8: '5th argument', r9: '6th argument',
  eflags: 'CPU flags (ZF zero, SF sign, CF carry, OF overflow, PF parity, IF interrupts enabled)',
};

export function RegistersAsm({ result, snap, prev }: { result: RealResult; snap: Snapshot; prev?: Snapshot }) {
  const r = snap.real;
  const [showAll, setShowAll] = useState(false);
  if (!r) return null;
  const insns = r.asmFunc ? result.trace?.asm[r.asmFunc] ?? [] : [];
  // pc of the innermost user frame (the library frame's pc is not in this function)
  const userPc = result.trace?.steps[snap.step]?.frames.find(f => f.user)?.pc ?? r.pc;
  const curLine = snap.line;
  const shown = showAll ? insns : insns.filter(i => i.line === curLine || i.addr === userPc);
  return (
    <div>
      <div className="row small" style={{ marginBottom: 6 }}>
        <span className="tag real">read by gdb from the live process</span>
        {result.trace?.aslr && <span className="muted">Addresses change between runs (ASLR is active in the sandbox).</span>}
      </div>
      <b className="small">Registers (x86-64) — changed since the previous step are highlighted</b>
      <table className="vars" style={{ marginBottom: 12 }}><tbody>
        {Object.entries(r.regs).map(([k, v]) => {
          const changed = prev?.real && prev.real.regs[k] !== v;
          return <tr key={k} className={changed ? 'chg' : ''}><td className="nm">{k}</td><td>{v}</td><td className="ty" style={{ whiteSpace: 'normal' }}>{REG_HELP[k] ?? ''}</td></tr>;
        })}
      </tbody></table>
      <div className="row"><b className="small">Machine code of {r.asmFunc}() {showAll ? '' : `for line ${curLine}`}</b>
        <button className="small" onClick={() => setShowAll(s => !s)}>{showAll ? 'only this line' : 'whole function'}</button></div>
      <p className="small muted">One C line usually becomes several instructions. ➜ marks the instruction at rip — the next one the CPU will execute. Bytes are the actual machine code in memory; the text is gdb's disassembly (Intel syntax), compiled with gcc -O0.</p>
      <table className="vars mono"><tbody>
        {shown.map(i => (
          <tr key={i.addr} className={i.addr === userPc ? 'chg' : ''}>
            <td style={{ width: 14 }}>{i.addr === userPc ? '➜' : ''}</td>
            <td className="ty">0x{i.addr.toString(16)}</td>
            <td className="ty">{i.bytes}</td>
            <td>{i.asm}</td>
            <td className="ty">{i.line ? `line ${i.line}` : ''}</td>
          </tr>
        ))}
      </tbody></table>
    </div>
  );
}

export function Syscalls({ result }: { result: RealResult }) {
  const calls = result.run?.syscalls ?? [];
  const [filter, setFilter] = useState('');
  const counts = useMemo(() => {
    const m = new Map<string, number>(); calls.forEach(c => c.name && m.set(c.name, (m.get(c.name) ?? 0) + 1));
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [calls]);
  const firstUser = calls.findIndex(c => c.name === 'write' || c.name === 'read' && c.args.startsWith('0,'));
  const shown = calls.filter(c => !filter || c.name === filter);
  return (
    <div>
      <p className="small"><span className="tag real">strace</span> Every system call the program made in a normal (un-traced by gdb) run. A system call is a request from the program to the Linux kernel. Most of the first calls (execve, brk, mmap, openat of libc.so.6, mprotect…) are the dynamic loader and C library <b>starting up before main()</b>.</p>
      <div className="row small" style={{ marginBottom: 6 }}>
        <button className={`small ${!filter ? 'on' : ''}`} onClick={() => setFilter('')}>all {calls.length}</button>
        {counts.map(([n, c]) => <button key={n} className={`small ${filter === n ? 'on' : ''}`} onClick={() => setFilter(n)}>{n} ×{c}</button>)}
      </div>
      <table className="vars mono"><tbody>
        {shown.map((c, i) => (
          <tr key={i} className={c.name === 'write' ? 'chg' : ''}>
            <td className="nm">{c.name || '—'}</td>
            <td style={{ whiteSpace: 'normal', wordBreak: 'break-all' }}>({c.args})</td>
            <td className="ty">= {c.ret}</td>
          </tr>
        ))}
      </tbody></table>
      {firstUser >= 0 && <p className="small muted">printf/puts output reaches the terminal through <code>write(1, …)</code> (fd 1 = standard output). Note how many printf calls can share one write: the C library buffers output.</p>}
    </div>
  );
}

export function BuildInfo({ result, ms, std, sanitize }: { result: RealResult; ms: number; std: string; sanitize: boolean }) {
  return (
    <div className="small">
      <dl className="kv">
        <dt>Toolchain</dt><dd>{result.versions.join(' · ')}</dd>
        <dt>Compile command</dt><dd>gcc -std={std} -g -O0 -Wall -Wextra -fno-omit-frame-pointer prog.c</dd>
        <dt>Sandbox run</dt><dd>exit status {result.run?.exitCode ?? '—'}{result.run?.exitCode === 139 ? ' (128 + 11 = killed by SIGSEGV)' : result.run?.exitCode === 137 ? ' (128 + 9 = killed: time limit)' : ''}</dd>
        <dt>Total time</dt><dd>{(ms / 1000).toFixed(1)} s (compile + strace run + gdb trace)</dd>
      </dl>
      <b>Compiler output</b>
      <pre className="mono" style={{ whiteSpace: 'pre-wrap', background: 'var(--bg3)', padding: 8, borderRadius: 6 }}>{result.compile.output || '(no warnings)'}</pre>
      {result.run && <>
        <b>Plain run (not under gdb)</b>
        <pre className="mono" style={{ whiteSpace: 'pre-wrap', background: 'var(--bg3)', padding: 8, borderRadius: 6 }}>{result.run.stdout || '(no stdout)'}{result.run.stderr ? `\n[stderr]\n${result.run.stderr}` : ''}</pre>
      </>}
      {sanitize && result.sanitizer && <>
        <b>AddressSanitizer + UndefinedBehaviorSanitizer run</b> (exit status {result.sanitizer.exitCode ?? '—'})
        <pre className="mono" style={{ whiteSpace: 'pre-wrap', background: 'var(--bg3)', padding: 8, borderRadius: 6 }}>{result.sanitizer.compile}{result.sanitizer.stderr || 'No sanitizer reports: no invalid memory access or undefined behavior was detected on this run.'}</pre>
      </>}
      <p className="muted">The gdb trace runs the program with stdout unbuffered (stdbuf) so each line's output appears at the step that produced it. The plain run above uses normal buffering. Programs that read input, use time or randomness may behave differently between the two runs.</p>
    </div>
  );
}
