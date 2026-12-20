'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, useStepper } from './common';
import { FlowDiagram, FlowEdge, FlowNode, ByteStrip, PhaseBar } from '../viz/Flow';
import { PHASES, PROGRAM, N_ADDR, traceCpu, Regs } from '@/lib/viz/cpu';
import * as P from '@/content/pipeline';

/* ---------------- conceptual CPU ---------------- */
const CPU_NODES: FlowNode[] = [
  { id: 'cu', x: 20, y: 20, w: 200, h: 60, label: 'Control unit', sub: 'decodes, sequences', kind: 'ctl' },
  { id: 'alu', x: 250, y: 20, w: 190, h: 60, label: 'ALU', sub: 'told what to do by the CU', kind: 'cpu' },
  { id: 'regs', x: 20, y: 120, w: 200, h: 60, label: 'Registers', sub: 'RIP, RBP, RAX…', kind: 'cpu' },
  { id: 'flags', x: 250, y: 120, w: 190, h: 60, label: 'Flags', sub: 'ZF SF CF OF', kind: 'cpu' },
  { id: 'biu', x: 20, y: 220, w: 420, h: 44, label: 'Bus interface', sub: 'drives the address and data buses', kind: 'neutral' },
  { id: 'code', x: 540, y: 20, w: 190, h: 64, label: 'Memory: code', sub: 'instruction bytes', kind: 'mem' },
  { id: 'stack', x: 540, y: 150, w: 190, h: 64, label: 'Memory: n', sub: `[rbp-4] = 0x${N_ADDR.toString(16)}`, kind: 'data' },
];
const CPU_EDGES: FlowEdge[] = [
  { id: 'regs-biu', from: 'regs', to: 'biu', bidir: true },
  { id: 'biu-cu', from: 'biu', to: 'cu', via: [[8, 242], [8, 50]] },
  { id: 'cu-alu', from: 'cu', to: 'alu' },
  { id: 'regs-alu', from: 'regs', to: 'alu', bidir: true },
  { id: 'alu-flags', from: 'alu', to: 'flags' },
  { id: 'cu-regs', from: 'cu', to: 'regs' },
  { id: 'a-code', from: 'biu', to: 'code', label: 'address + data bus', bidir: true, via: [[490, 242], [490, 52]] },
  { id: 'a-stack', from: 'biu', to: 'stack', bidir: true, via: [[490, 242], [490, 182]] },
];
const REG_ORDER: (keyof Regs)[] = ['RIP', 'IR', 'RBP', 'RAX', 'TMP', 'ZF', 'SF', 'CF', 'OF'];
const fmtReg = (k: keyof Regs, v: Regs[keyof Regs]) => typeof v === 'number' && k !== 'ZF' && k !== 'SF' && k !== 'CF' && k !== 'OF' ? (k === 'RAX' ? `${v}` : '0x' + v.toString(16)) : String(v);

export function CpuLab() {
  const steps = useMemo(() => traceCpu(), []);
  const { i, controls } = useStepper(steps.length, 'cpu', 'micro-step');
  const st = i === 0 ? null : steps[i - 1];
  const insn = st ? PROGRAM[st.insn] : PROGRAM[0];
  const regs = st?.regs ?? { ...steps[0].regs, IR: '—' };
  const memPrev = st?.memPrev;
  return (
    <LabFrame title="Inside the CPU: three real instructions" kind="sim"
      objective="Follow fetch, decode, address calculation, execute and write-back for the machine code gcc produced for n = n + 5, and see which part of the processor does each job.">
      <p className="small muted">Conceptual model, not a circuit diagram. The instruction bytes and addresses are real gcc 13 output (link-time addresses; a PIE program is loaded at a random base). RBP is an example value. Real x86-64 cores split, overlap and reorder this work, but the visible result — registers, flags and memory — is the same.</p>
      {controls}
      <div className="cpu-insns" role="list" aria-label="Instructions">
        {PROGRAM.map((p, k) => (
          <div key={p.addr} role="listitem" className={`cpu-insn ${st && st.insn === k ? 'on' : ''} ${st && st.insn > k ? 'done' : ''}`}>
            <span className="mono muted">0x{p.addr.toString(16)}</span>
            <span className="mono cpu-bytes">{p.bytes.map(b => b.toString(16).padStart(2, '0')).join(' ')}</span>
            <span className="mono">{p.asm}</span>
            <span className="small muted">{p.src}</span>
          </div>
        ))}
      </div>
      <PhaseBar phases={PHASES} current={st ? st.phase : -1} />
      <StepNote tone={i >= steps.length ? 'ok' : undefined}>{st ? st.note : `Start: RIP holds 0x${PROGRAM[0].addr.toString(16)}, the address of the instruction for "int n = 13;". Press Next to fetch it.`}</StepNote>
      <div className="cpu-grid">
        <FlowDiagram nodes={CPU_NODES} edges={CPU_EDGES} state={st?.flow ?? { values: { regs: '0x' + PROGRAM[0].addr.toString(16) } }} width={750} height={280} stepKey={i}
          label={`CPU diagram. Active: ${(st?.flow.active ?? []).join(', ') || 'none'}`} />
        <div className="cpu-side">
          <table className="cpu-regs" aria-label="Registers">
            <tbody>{REG_ORDER.map(k => (
              <tr key={k} className={st?.changedRegs.includes(k) ? 'chg' : ''}><th>{k}</th><td className="mono">{fmtReg(k, regs[k])}</td></tr>
            ))}</tbody>
          </table>
          <ByteStrip label={`n @ 0x${N_ADDR.toString(16)}`} base={N_ADDR} bytes={st?.mem ?? steps[0].mem}
            changed={memPrev ? Object.fromEntries(memPrev.map((b, j) => [j, b]).filter(([j, b]) => b !== st!.mem[j as number])) : {}} />
          <p className="tiny muted">Before the first instruction, n's bytes are whatever was left on the stack (example values shown).</p>
        </div>
      </div>
      <p className="small muted">Current instruction: <span className="mono">{insn.asm}</span> — from the C line <span className="mono">{insn.src}</span>.</p>
    </LabFrame>
  );
}

/* ---------------- compilation pipeline ---------------- */
interface Stage { id: string; name: string; cmd: string; input: string; output: string; what: string; why: string; show: { title: string; text: string; lang?: string }[] }
const STAGES: Stage[] = [
  { id: 'src', name: 'C source', cmd: 'cat hello.c', input: '—', output: 'hello.c (text)', what: 'You write C in a plain text file.',
    why: 'Nothing has happened yet: the computer cannot run this text. Every following stage transforms it.', show: [{ title: 'hello.c', text: P.SRC }] },
  { id: 'pre', name: 'Preprocess', cmd: 'gcc -E hello.c -o hello.i', input: 'hello.c', output: `hello.i (${P.PRE_LINES} lines of C)`, what: 'The preprocessor (cpp) handles every # line: #include pastes in the whole of stdio.h, #define names are replaced (START → 13), comments are removed.',
    why: 'The compiler proper only understands C, not # directives. After this stage, printf is declared (so the call can be type-checked) and START no longer exists.',
    show: [{ title: `hello.i — first lines (of ${P.PRE_LINES})`, text: P.PRE_HEAD + '…' }, { title: 'the declaration that came from stdio.h', text: P.PRE_PRINTF }, { title: 'hello.i — your code at the end', text: P.PRE_TAIL }] },
  { id: 'cc', name: 'Compile', cmd: 'gcc -S -O0 -masm=intel hello.c', input: 'hello.i', output: 'hello.s (assembly text)', what: 'The compiler (cc1) parses the C, checks types, and translates it into assembly for x86-64: one text line per machine instruction, still with symbolic names (main, printf, .LC0).',
    why: 'This is where C semantics become machine operations. At -O0 every variable lives in memory (n at -4[rbp]) so it is easy to debug; -O2 would fold n = 13 + 5 into the constant 18.',
    show: [{ title: 'hello.s', text: P.ASM, lang: 'asm' }] },
  { id: 'as', name: 'Assemble', cmd: 'gcc -c hello.c -o hello.o', input: 'hello.s', output: `hello.o (ELF relocatable, ${P.OBJ_SIZE} bytes)`, what: 'The assembler (as) encodes each instruction as bytes. Addresses it cannot know yet — where printf and the string will end up — are left as zeros and recorded as relocations.',
    why: 'Each .c file becomes an object file on its own, so large programs can be compiled in pieces. "U printf" means: used here, defined somewhere else.',
    show: [{ title: 'objdump -d -M intel hello.o', text: P.OBJDUMP_O }, { title: 'nm hello.o (symbols)', text: P.NM_O }, { title: 'objdump -r hello.o (relocations: holes to fill)', text: P.RELOCS_O }] },
  { id: 'ld', name: 'Link', cmd: 'gcc hello.o -o hello', input: 'hello.o + C runtime + libc', output: `hello (ELF executable, ${P.EXE_SIZE} bytes)`, what: 'The linker (ld) combines hello.o with the C runtime start-up code, gives every section an address, and fills the relocation holes: the zeros become real offsets (e8 d7 fe ff ff → call printf@plt).',
    why: 'Only now is the program complete. printf itself stays in the shared library libc.so.6; the executable gets a small stub (PLT entry) that jumps to it at run time.',
    show: [{ title: 'objdump -d hello — main after linking', text: P.OBJDUMP_EXE }, { title: 'readelf -h / nm summary', text: P.EXE_FACTS }] },
  { id: 'run', name: 'Load & run', cmd: './hello', input: 'hello', output: 'a process; prints n = 18', what: 'The shell calls execve. The kernel maps the file’s LOAD segments into a new address space with the permissions shown (R = read, E = execute, W = write), and starts the dynamic loader named in INTERP. It maps libc, resolves printf, then jumps to _start, which calls main.',
    why: 'A program on disk is just a file; a process is that file mapped into memory with registers, a stack and a heap. Code is mapped read+execute but not writable; data is writable but not executable.',
    show: [{ title: 'readelf -lW hello (program headers)', text: P.SEGMENTS }, { title: 'output', text: P.OUTPUT }] },
];
const PIPE_NODES: FlowNode[] = STAGES.map((s, k) => ({ id: s.id, x: 10 + k * 122, y: 20, w: 108, h: 52, label: s.name, sub: s.output.split(' ')[0], kind: k === 0 ? 'data' : k === STAGES.length - 1 ? 'io' : 'cpu' }));
const PIPE_EDGES: FlowEdge[] = STAGES.slice(1).map((s, k) => ({ id: `e${k}`, from: STAGES[k].id, to: s.id }));

function asmLineMap() {
  const lines = P.ASM.split('\n');
  const start = lines.findIndex(l => l.startsWith('main:'));
  const map: Record<number, number[]> = {};
  let j = start + 1;
  for (const [src, pats] of Object.entries(P.LINE_MAP)) {
    map[+src] = [];
    for (const pat of pats) { while (j < lines.length && lines[j].trim() !== pat) j++; if (j < lines.length) map[+src].push(j++); }
  }
  return { lines, map };
}

export function PipelineLab() {
  const { i, setI, controls } = useStepper(STAGES.length - 1, 'pipe', 'stage');
  const s = STAGES[i];
  const [srcLine, setSrcLine] = useState<number | null>(7);
  const { lines: asmLines, map } = useMemo(asmLineMap, []);
  return (
    <LabFrame title="From hello.c to a running process" kind="real"
      objective="Walk through preprocessing, compiling, assembling, linking and loading, and inspect the real file each stage produces.">
      <p className="small muted">Every listing below is real output from {P.TOOLCHAIN}. Your machine's exact bytes and addresses may differ.</p>
      {controls}
      <FlowDiagram nodes={PIPE_NODES} edges={PIPE_EDGES} width={10 + STAGES.length * 122} height={92} stepKey={i}
        state={{ active: [s.id], edges: i > 0 ? [`e${i - 1}`] : [], packet: i > 0 ? { edge: `e${i - 1}`, label: STAGES[i - 1].output.split(' ')[0] } : undefined, changed: [s.id] }}
        label={`Pipeline, current stage: ${s.name}`} />
      <div className="seg sm pipe-tabs" role="group" aria-label="Jump to stage">
        {STAGES.map((x, k) => <button key={x.id} className={k === i ? 'on' : ''} aria-pressed={k === i} onClick={() => setI(k)}>{k + 1}. {x.name}</button>)}
      </div>
      <div className="pipe-io">
        <div><small>input</small><span className="mono">{s.input}</span></div>
        <div><small>command</small><code>{s.cmd}</code></div>
        <div><small>output</small><span className="mono">{s.output}</span></div>
      </div>
      <StepNote>{s.what} <span className="muted">{s.why}</span></StepNote>
      {s.id === 'cc' ? (
        <div className="pipe-map">
          <div>
            <h4 className="small">hello.c — select a line</h4>
            <pre className="code pipe-pre" aria-label="Source">{P.SRC.split('\n').map((l, k) => (
              <span key={k} className={`pipe-l ${map[k + 1] ? 'map' : ''} ${srcLine === k + 1 ? 'on' : ''}`} onClick={() => map[k + 1] && setSrcLine(k + 1)}
                role={map[k + 1] ? 'button' : undefined} tabIndex={map[k + 1] ? 0 : undefined} onKeyDown={e => { if (map[k + 1] && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setSrcLine(k + 1); } }}>
                <i>{k + 1}</i>{l || ' '}{'\n'}</span>))}</pre>
          </div>
          <div>
            <h4 className="small">hello.s — instructions for line {srcLine}</h4>
            <pre className="code pipe-pre" aria-label="Assembly">{asmLines.map((l, k) => (
              <span key={k} className={`pipe-l ${srcLine && map[srcLine]?.includes(k) ? 'on' : ''}`}>{l || ' '}{'\n'}</span>))}</pre>
          </div>
          <p className="small muted" style={{ gridColumn: '1 / -1' }}>One C statement can become several instructions (line 8 needs six to pass two arguments and call printf), and some lines produce none (#include, #define). With optimization the mapping changes again.</p>
        </div>
      ) : (
        s.show.map(x => <details key={x.title} className="pipe-file" open><summary className="small">{x.title}</summary><pre className="code pipe-pre">{x.text}</pre></details>)
      )}
    </LabFrame>
  );
}
