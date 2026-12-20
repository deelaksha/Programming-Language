// Stack-frame / buffer-overflow MODEL for module 5, built from the real frame gcc produced for
//   void greet(const char *name) { char buf[16]; strcpy(buf, name); printf("hello %s\n", buf); }
// Offsets come from objdump -d of gcc -std=c17 -g -O0 builds (gcc 13.3, Ubuntu 24.04, x86-64):
//   with -fstack-protector-strong (Ubuntu's default):  buf = [rbp-0x20], canary = [rbp-0x8]
//   with -fno-stack-protector (Debian 12 gcc 12.2, the workspace sandbox, has the protector off by default): buf = [rbp-0x10]
// Above RBP, every x86-64 frame built with a frame pointer has the saved RBP at [rbp] and the return address at [rbp+8].
// Byte VALUES (canary, saved RBP, return address) are examples; only the layout is real.

export type Tone = 'ok' | 'warn' | 'err';
export type SlotKind = 'buf' | 'pad' | 'canary' | 'rbp' | 'ret' | 'caller';
export interface Slot { kind: SlotKind; name: string; from: number; to: number; rbpRel: string; orig: number[] }
export interface Frame { protector: boolean; slots: Slot[]; size: number }
export interface StackStep { note: string; tone?: Tone; written: number; slot?: number; phase: 'copy' | 'check' | 'leave' | 'ret' | 'done' }
export interface StackRun { frame: Frame; bytes: (number | null)[]; steps: StackStep[]; outcome: 'ok' | 'abort' | 'crash'; damaged: SlotKind[] }

const le = (hex: string) => { const out: number[] = []; for (let i = hex.length; i > 0; i -= 2) out.push(parseInt(hex.slice(Math.max(0, i - 2), i), 16)); while (out.length < 8) out.push(0); return out; };
// Example values. The canary's lowest byte is really always 0x00 in glibc on x86-64, so a string copy stops there.
export const EX_CANARY = le('9a3c51f2e8d74b00');
export const EX_RBP = le('00007ffd5e2c1a40');
export const EX_RET = le('000055d1c4a0123f');
const filler = (n: number) => Array(n).fill(0xcc);

export function frameOf(protector: boolean): Frame {
  const s: Slot[] = protector ? [
    { kind: 'buf', name: 'buf[0..15]', from: 0, to: 16, rbpRel: 'rbp-0x20', orig: filler(16) },
    { kind: 'pad', name: 'unused (alignment)', from: 16, to: 24, rbpRel: 'rbp-0x10', orig: filler(8) },
    { kind: 'canary', name: 'stack canary', from: 24, to: 32, rbpRel: 'rbp-0x8', orig: EX_CANARY },
    { kind: 'rbp', name: "saved RBP (main's frame base)", from: 32, to: 40, rbpRel: 'rbp', orig: EX_RBP },
    { kind: 'ret', name: 'return address (into main)', from: 40, to: 48, rbpRel: 'rbp+0x8', orig: EX_RET },
    { kind: 'caller', name: "main's frame", from: 48, to: 56, rbpRel: 'rbp+0x10', orig: filler(8) },
  ] : [
    { kind: 'buf', name: 'buf[0..15]', from: 0, to: 16, rbpRel: 'rbp-0x10', orig: filler(16) },
    { kind: 'rbp', name: "saved RBP (main's frame base)", from: 16, to: 24, rbpRel: 'rbp', orig: EX_RBP },
    { kind: 'ret', name: 'return address (into main)', from: 24, to: 32, rbpRel: 'rbp+0x8', orig: EX_RET },
    { kind: 'caller', name: "main's frame", from: 32, to: 48, rbpRel: 'rbp+0x10', orig: filler(16) },
  ];
  return { protector, slots: s, size: s[s.length - 1].to };
}

const hx = (b: number[]) => '0x' + [...b].reverse().map(x => x.toString(16).padStart(2, '0')).join('');

export function runOverflow(input: string, protector: boolean): StackRun {
  const frame = frameOf(protector);
  const text = [...input].slice(0, 48).map(c => c.charCodeAt(0) & 0xff);
  const write = [...text, 0];                  // strcpy also copies the terminating '\0'
  const orig: number[] = frame.slots.flatMap(s => s.orig);
  const bytes: (number | null)[] = orig.slice();
  const steps: StackStep[] = [];
  steps.push({ phase: 'copy', written: 0, note: `greet's frame before strcpy. The stack grows DOWN, so buf (lowest address) is drawn at the bottom and everything greet must return through sits ABOVE it. strcpy will copy ${text.length} characters plus the '\\0': ${write.length} bytes, upward from &buf[0]. It does not know buf holds only 16.` });
  let w = 0;
  for (let si = 0; si < frame.slots.length && w < write.length; si++) {
    const sl = frame.slots[si];
    const start = w;
    while (w < write.length && w < sl.to) { bytes[w] = write[w]; w++; }
    if (w === start) continue;
    const changed = orig.slice(sl.from, w).some((b, k) => b !== write[sl.from + k]);
    let note = `Bytes ${start}..${w - 1} land in ${sl.name} (${sl.rbpRel}).`;
    let tone: Tone | undefined;
    if (sl.kind === 'buf') note += ' This is the array: writing here is legal while the index stays below 16.';
    else if (sl.kind === 'pad') { note += ' Past the end of buf: already undefined behaviour in C, but these bytes are unused, so nothing visible breaks yet.'; tone = 'warn'; }
    else if (sl.kind === 'canary') {
      tone = changed ? 'err' : 'warn';
      note += changed ? ' The CANARY is changed. Nothing happens yet: it is only checked when greet returns.'
        : ` Only the '\\0' reached the canary's lowest byte, which glibc always sets to 0x00, so the canary is unchanged and the check will pass. (That zero byte exists precisely to stop string copies.)`;
    } else if (sl.kind === 'rbp') { tone = 'err'; note += ` The SAVED RBP is ${changed ? `now ${hx(bytes.slice(sl.from, sl.to) as number[])}` : 'unchanged'}: main's frame pointer will be restored from it.`; }
    else if (sl.kind === 'ret') { tone = 'err'; note += ` The RETURN ADDRESS is now ${hx(bytes.slice(sl.from, sl.to) as number[])}. ret will jump wherever these bytes say. An attacker who controls the input controls this value.`; }
    else { tone = 'err'; note += " The overflow reaches main's own frame."; }
    steps.push({ phase: 'copy', written: w, slot: si, tone, note });
  }
  const damaged = frame.slots.filter(sl => bytes.slice(sl.from, sl.to).some((b, k) => b !== sl.orig[k])).map(s => s.kind).filter(k => k !== 'buf') as SlotKind[];
  let outcome: StackRun['outcome'] = 'ok';
  if (protector) {
    const cOk = !damaged.includes('canary');
    steps.push({ phase: 'check', written: w, slot: frame.slots.findIndex(s => s.kind === 'canary'), tone: cOk ? 'ok' : 'err',
      note: cOk ? 'Epilogue: mov rax,[rbp-0x8]; sub rax,fs:0x28 compares the canary with the secret copy in thread-local storage. Equal: continue.'
        : 'Epilogue: the canary differs from the secret copy at fs:0x28, so greet calls __stack_chk_fail instead of returning. It prints "*** stack smashing detected ***: terminated" and calls abort(): SIGABRT. The corrupted return address is never used.' });
    if (!cOk) return { frame, bytes, steps, outcome: 'abort', damaged };
  }
  const rbpBad = damaged.includes('rbp'), retBad = damaged.includes('ret');
  steps.push({ phase: 'leave', written: w, slot: frame.slots.findIndex(s => s.kind === 'rbp'), tone: rbpBad ? 'err' : 'ok',
    note: rbpBad ? 'leave = mov rsp,rbp; pop rbp. RBP is loaded with the CORRUPTED saved value, so main will look for its locals and its own saved RBP at a wrong address.'
      : 'leave = mov rsp,rbp; pop rbp. RBP gets main\'s frame base back, intact.' });
  steps.push({ phase: 'ret', written: w, slot: frame.slots.findIndex(s => s.kind === 'ret'), tone: retBad ? 'err' : rbpBad ? 'warn' : 'ok',
    note: retBad ? 'ret pops the return address into RIP. It is not an address of code any more (bytes such as 0x41 = \'A\' form a non-canonical or unmapped address), so the CPU faults: SIGSEGV. With carefully chosen bytes it would instead jump to code of the attacker\'s choice.'
      : rbpBad ? 'ret returns to main correctly, but main now runs with a wrong RBP. In our gcc -O0 tests every such run crashed soon after (SIGSEGV or SIGBUS), when main used RBP or returned.'
        : 'ret pops the intact return address: execution continues in main right after the call.' });
  outcome = retBad || rbpBad ? 'crash' : 'ok';
  steps.push({ phase: 'done', written: w, tone: outcome === 'ok' ? (w > 16 ? 'warn' : 'ok') : 'err',
    note: outcome === 'ok' ? (w > 16 ? `No visible failure, but ${w - 16} byte(s) were written past buf: undefined behaviour that happens to be harmless in this layout.` : `The ${w} bytes fit in buf: correct program.`)
      : 'Result: the program crashes. The standard only says "undefined behaviour"; this crash is what this layout and toolchain typically produce.' });
  return { frame, bytes, steps, outcome, damaged };
}
