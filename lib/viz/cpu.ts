// A conceptual CPU executing three real x86-64 instructions that gcc 13 (-O0) produced for
//   int n = 13;  n = n + 5;  (and then loading n for printf)
// Encodings and link-time addresses are from objdump of the real program; RBP is an example value.
// The micro-steps (fetch, decode, address, execute, write back) are a teaching model: real x86-64 cores
// pipeline, predict and reorder this work, but the architectural result is the same.
import type { FlowState } from '@/components/viz/Flow';

export const PHASES = ['Fetch', 'Decode', 'Address', 'Read operand', 'Execute', 'Write back', 'Next'];
export const RBP = 0x7ffd5c3a1e20;          // example value: real stack addresses differ on every run (ASLR)
export const N_ADDR = RBP - 4;

export interface Insn { addr: number; bytes: number[]; asm: string; src: string }
export const PROGRAM: Insn[] = [
  { addr: 0x1155, bytes: [0xc7, 0x45, 0xfc, 0x0d, 0x00, 0x00, 0x00], asm: 'mov DWORD PTR [rbp-0x4], 0xd', src: 'int n = 13;' },
  { addr: 0x115c, bytes: [0x83, 0x45, 0xfc, 0x05], asm: 'add DWORD PTR [rbp-0x4], 0x5', src: 'n = n + 5;' },
  { addr: 0x1160, bytes: [0x8b, 0x45, 0xfc], asm: 'mov eax, DWORD PTR [rbp-0x4]', src: 'printf("n = %d\\n", n);  (load n as an argument)' },
];

export interface Regs { RIP: number; RBP: number; RAX: number; IR: string; TMP: string; ZF: number; SF: number; CF: number; OF: number }
export interface CpuStep { insn: number; phase: number; note: string; flow: FlowState; regs: Regs; changedRegs: (keyof Regs)[]; mem: number[]; memPrev?: number[] }

const hx = (n: number) => '0x' + n.toString(16);
const bytesHex = (b: number[]) => b.map(x => x.toString(16).padStart(2, '0')).join(' ');
const le32 = (v: number) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];

export function traceCpu(): CpuStep[] {
  const out: CpuStep[] = [];
  let regs: Regs = { RIP: PROGRAM[0].addr, RBP, RAX: 0, IR: '—', TMP: '—', ZF: 0, SF: 0, CF: 0, OF: 0 };
  let mem = [0xa7, 0x3c, 0x00, 0x00];     // n's 4 bytes before initialization: leftover stack contents (example)
  const push = (insn: number, phase: number, note: string, flow: FlowState, change: Partial<Regs> = {}, newMem?: number[]) => {
    const changedRegs = (Object.keys(change) as (keyof Regs)[]).filter(k => change[k] !== regs[k]);
    regs = { ...regs, ...change };
    const memPrev = newMem ? mem : undefined;
    if (newMem) mem = newMem;
    out.push({ insn, phase, note, flow, regs, changedRegs, mem, memPrev });
  };
  const val = () => ({ regs: hx(regs.RIP), memN: String(mem[0] | (mem[1] << 8) | (mem[2] << 16) | (mem[3] << 24)) });

  PROGRAM.forEach((ins, k) => {
    const len = ins.bytes.length;
    push(k, 0, `Fetch: the address of the next instruction is in RIP (${hx(ins.addr)}). It goes out on the address bus to memory.`,
      { active: ['regs', 'biu', 'code'], edges: ['regs-biu', 'a-code'], packet: { edge: 'a-code', label: hx(ins.addr) }, values: { ...val(), code: hx(ins.addr) } });
    push(k, 0, `Memory answers on the data bus with the instruction's ${len} bytes: ${bytesHex(ins.bytes)}. They are latched into the instruction register.`,
      { active: ['code', 'biu', 'cu'], edges: ['a-code', 'biu-cu'], packet: { edge: 'a-code', label: bytesHex(ins.bytes.slice(0, 4)) + (len > 4 ? '…' : ''), reverse: true }, values: { ...val(), code: hx(ins.addr), cu: 'IR loaded' } },
      { IR: bytesHex(ins.bytes) });
    if (k === 0) {
      push(k, 1, 'Decode: opcode c7 with ModRM byte 45 means "move a 32-bit immediate to memory at [rbp + disp8]". The next byte fc is the displacement −4; the last four bytes 0d 00 00 00 are the immediate 13 (little-endian).',
        { active: ['cu'], values: { ...val(), cu: 'mov m32, imm32' } });
    } else if (k === 1) {
      push(k, 1, 'Decode: opcode 83 with ModRM 45 means an arithmetic operation on a 32-bit memory operand with an 8-bit immediate; the reg field of ModRM (000) selects ADD. Displacement fc = −4, immediate 05.',
        { active: ['cu'], values: { ...val(), cu: 'add m32, imm8' } });
    } else {
      push(k, 1, 'Decode: opcode 8b with ModRM 45 means "load a 32-bit value from [rbp + disp8] into EAX (the low half of RAX)". Displacement fc = −4.',
        { active: ['cu'], values: { ...val(), cu: 'mov r32, m32' } });
    }
    push(k, 2, `Address: the memory operand is RBP + (−4) = ${hx(RBP)} − 4 = ${hx(N_ADDR)}. That is where n lives in main's stack frame.`,
      { active: ['regs', 'alu', 'cu'], edges: ['regs-alu', 'cu-alu'], packet: { edge: 'regs-alu', label: hx(RBP) }, values: { ...val(), alu: hx(N_ADDR) } }, { TMP: hx(N_ADDR) + ' (address)' });
    if (k === 0) {
      push(k, 5, `Write back: the address ${hx(N_ADDR)} goes out on the address bus and the value 13 (bytes 0d 00 00 00) on the data bus. n's old bytes (${bytesHex(mem)}) are overwritten.`,
        { active: ['biu', 'stack'], edges: ['a-stack'], packet: { edge: 'a-stack', label: '13' }, values: { ...val(), stack: '13' }, changed: ['stack'] }, {}, le32(13));
    } else if (k === 1) {
      push(k, 3, `Read operand: send ${hx(N_ADDR)} on the address bus; memory returns n's current bytes 0d 00 00 00 = 13 on the data bus.`,
        { active: ['biu', 'stack'], edges: ['a-stack'], packet: { edge: 'a-stack', label: '13', reverse: true }, values: { ...val(), stack: '13' } }, { TMP: '13 (operand)' });
      push(k, 4, 'Execute: the control unit tells the ALU to add. 13 + 5 = 18. The ALU also sets the flags: ZF = 0 (not zero), SF = 0 (not negative), CF = 0 (no unsigned carry), OF = 0 (no signed overflow).',
        { active: ['alu', 'cu', 'flags'], edges: ['cu-alu', 'alu-flags'], values: { ...val(), alu: '13 + 5 = 18', flags: 'ZF0 SF0 CF0 OF0' }, changed: ['alu'] }, { TMP: '18 (result)', ZF: 0, SF: 0, CF: 0, OF: 0 });
      push(k, 5, 'Write back: the result 18 (bytes 12 00 00 00) is written to the same address. One instruction read memory, computed, and wrote memory: n = n + 5 is done.',
        { active: ['biu', 'stack', 'alu'], edges: ['a-stack'], packet: { edge: 'a-stack', label: '18' }, values: { ...val(), stack: '18' }, changed: ['stack'] }, {}, le32(18));
    } else {
      push(k, 3, `Read operand: memory at ${hx(N_ADDR)} returns 12 00 00 00 = 18.`,
        { active: ['biu', 'stack'], edges: ['a-stack'], packet: { edge: 'a-stack', label: '18', reverse: true }, values: { ...val(), stack: '18' } });
      push(k, 5, 'Write back: 18 goes into EAX. Writing a 32-bit register also clears the upper half of RAX, so RAX = 18. The next instructions copy it into ESI, the register that carries printf’s second argument.',
        { active: ['regs', 'biu'], edges: ['regs-biu'], packet: { edge: 'regs-biu', label: '18', reverse: true }, values: { ...val(), regs: 'RAX = 18' }, changed: ['regs'] }, { RAX: 18, TMP: '—' });
    }
    push(k, 6, `Next: RIP advances by the instruction's length, ${len} bytes: ${hx(ins.addr)} + ${len} = ${hx(ins.addr + len)}.${k === PROGRAM.length - 1 ? ' (The remaining instructions set up and call printf.)' : ''}`,
      { active: ['regs', 'cu'], edges: ['cu-regs'], values: { ...val(), regs: hx(ins.addr + len) }, changed: ['regs'] }, { RIP: ins.addr + len });
  });
  return out;
}
