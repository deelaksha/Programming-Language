'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, useStepper } from '../common';
import { PhaseBar } from '../../viz/Flow';
import { runOverflow } from '@/lib/viz/m5-stack';

const SRC = `void greet(const char *name) {
    char buf[16];
    strcpy(buf, name);          // copies until '\\0', never checks the size
    printf("hello %s\\n", buf);
}                               // epilogue: (canary check) leave; ret`;
const PHASES = ['strcpy', 'canary check', 'leave', 'ret', 'result'];
const PHASE_IX = { copy: 0, check: 1, leave: 2, ret: 3, done: 4 } as const;
const show = (b: number) => b >= 0x21 && b < 0x7f ? String.fromCharCode(b) : b === 0 ? '\\0' : '';

/** Overwriting past a local array: what reaches the canary, the saved RBP and the return address. */
export function StackLab({ input: in0 = 'Ada', protector: p0 = false }: { input?: string; protector?: boolean }) {
  const [input, setInput] = useState(in0);
  const [prot, setProt] = useState(p0);
  const r = useMemo(() => runOverflow(input, prot), [input, prot]);
  const { i, controls } = useStepper(r.steps.length - 1, `${input}-${prot}`, 'step');
  const st = r.steps[Math.min(i, r.steps.length - 1)];
  const rbp0 = r.frame.slots.find(s => s.kind === 'rbp')!.from;
  const rel = (b: number) => b === rbp0 ? 'rbp' : b < rbp0 ? `rbp-0x${(rbp0 - b).toString(16)}` : `rbp+0x${(b - rbp0).toString(16)}`;
  // one row per 8 bytes, highest address first
  const rows = r.frame.slots.flatMap((sl, idx) => Array.from({ length: (sl.to - sl.from) / 8 }, (_, k) => ({ sl, idx, from: sl.from + 8 * k }))).reverse();
  return (
    <LabFrame title="Stack frame and buffer overflow" kind="sim"
      objective="Type a name longer than 15 characters and step through strcpy: watch the bytes climb out of buf into the canary, the saved RBP and the return address, then see what the function's epilogue does with them.">
      <p className="m5-note">A model of a real frame. The layout (which slot sits where) is taken from objdump of gcc -O0 builds of this function: with the stack protector (Ubuntu's gcc enables -fstack-protector-strong by default) and without it (Debian 12's gcc 12.2, used by this workspace's real mode, does not). The canary, saved RBP and return address bytes are example values. Outcomes match runs of the real binaries.</p>
      <pre className="m5-code">{SRC}</pre>
      <div className="lab-inputs">
        <label>name <input className="m5-input" style={{ width: 'min(100%, 340px)' }} maxLength={48} value={input} onChange={e => setInput(e.target.value)} aria-label="name passed to greet" /></label>
        <span className="small muted">{input.length} chars + '\0' = {Math.min(input.length, 48) + 1} bytes written</span>
        <label><input type="checkbox" checked={prot} onChange={e => setProt(e.target.checked)} /> stack protector (canary)</label>
      </div>
      {controls}
      <PhaseBar phases={prot ? PHASES : PHASES.filter(p => p !== 'canary check')} current={prot || st.phase === 'copy' ? PHASE_IX[st.phase] : PHASE_IX[st.phase] - 1} />
      <StepNote tone={st.tone}>{st.note}</StepNote>
      <div className="m5-stack" role="list" aria-label="greet's stack frame, highest address first">
        {rows.map(({ sl, idx, from }) => {
          const touched = (b: number) => b < st.written;
          const val = (b: number) => (touched(b) ? r.bytes[b]! : sl.orig[b - sl.from]);
          const dmg = sl.kind !== 'buf' && Array.from({ length: sl.to - sl.from }, (_, k) => sl.from + k).some(b => touched(b) && val(b) !== sl.orig[b - sl.from]);
          return (
            <div key={from} role="listitem" className={`m5-srow ${sl.kind} ${st.slot === idx ? 'on' : ''}`}
              aria-label={`${sl.name} at ${rel(from)}${dmg ? ', overwritten' : ''}`}>
              <span className="rel">{rel(from)}</span>
              <span className="m5-sbytes">
                {Array.from({ length: 8 }, (_, c) => {
                  const b = from + 7 - c;   // lowest address on the right, so an 8-byte value reads as hex
                  const now = val(b);
                  const bad = touched(b) && sl.kind !== 'buf' && now !== sl.orig[b - sl.from];
                  return <span key={c} className={`m5-sb ${touched(b) ? 'w' : ''} ${bad ? 'bad' : ''}`} title={`+${b} from &buf[0]`}>
                    {now.toString(16).padStart(2, '0')}<small>{touched(b) ? show(now) || '·' : '+' + b}</small></span>;
                })}
              </span>
              <span className="what">{sl.name}{sl.to - sl.from > 8 ? ` (bytes ${from - sl.from}..${from - sl.from + 7})` : ''}
                {sl.kind !== 'buf' && sl.kind !== 'pad' && sl.kind !== 'caller' && <span className={`m5-tag ${dmg ? 'err' : 'ok'}`}>{dmg ? 'overwritten' : 'intact'}</span>}</span>
            </div>
          );
        })}
      </div>
      <p className="m5-note">Each row is 8 bytes; within a row the byte at the lowest address is on the RIGHT, so an 8-byte value reads left to right as hex (x86-64 is little-endian). Bytes strcpy has written are highlighted; the small text under them is the character.
        {` buf starts at ${r.frame.slots[0].rbpRel}; the return address is ${r.frame.slots.find(s => s.kind === 'ret')!.from} bytes above it.`}</p>
    </LabFrame>
  );
}
