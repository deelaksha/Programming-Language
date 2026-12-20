// Module 10 core-dump lab: decode a real kernel "segfault" log line and a real gdb backtrace from a core file
// (both captured on this machine, see lib/viz/m10-captures.ts), and walk from the crash site to the cause.
import { CORE_SESSION, CORE_KERNEL_LINE } from './m10-captures';

export interface Frame { n: number; addr?: string; func: string; args: string; file?: string; line?: number; lib?: string }

/** Parse gdb's backtrace lines: "#1  0x… in find (name=…) at users.c:11" or "#0  __strcmp_avx2_rtm () at ../x.S:283". */
export function parseBacktrace(text: string): Frame[] {
  const frames: Frame[] = [];
  for (const l of text.split('\n')) {
    const m = /^#(\d+)\s+(?:(0x[0-9a-f]+) in )?([\w?]+) \((.*?)\)(?: at ([^\s:]+):(\d+))?(?: from (\S+))?$/.exec(l.trim());
    if (m) frames.push({ n: +m[1], addr: m[2], func: m[3], args: m[4], file: m[5]?.split('/').pop(), line: m[6] ? +m[6] : undefined, lib: m[7] });
  }
  return frames;
}

export interface Segv { comm: string; pid: number; addr: bigint; ip: bigint; sp: bigint; error: number; obj: string; fileOff: bigint; base: bigint; size: bigint }

/** Parse the kernel's log line: "users[123]: segfault at 0 ip … sp … error 4 in libc.so.6[193a6b,7fbb…000+188000]". */
export function parseSegfault(line: string): Segv | null {
  const m = /(\S+)\[(\d+)\]: segfault at ([0-9a-f]+) ip ([0-9a-f]+) sp ([0-9a-f]+) error (\d+) in ([^[\s]+)\[([0-9a-f]+),([0-9a-f]+)\+([0-9a-f]+)\]/.exec(line);
  if (!m) return null;
  const h = (s: string) => BigInt('0x' + s);
  return { comm: m[1], pid: +m[2], addr: h(m[3]), ip: h(m[4]), sp: h(m[5]), error: +m[6], obj: m[7], fileOff: h(m[8]), base: h(m[9]), size: h(m[10]) };
}

/** x86 page-fault error code bits (the "error N" in the kernel's segfault line). */
export const PF_BITS = [
  { bit: 0, name: 'P', set: 'the page was present: the access broke a protection rule', clear: 'the page was not present: nothing is mapped at that address' },
  { bit: 1, name: 'W', set: 'the access was a write', clear: 'the access was a read' },
  { bit: 2, name: 'U', set: 'the CPU was in user mode (your program, not the kernel)', clear: 'the CPU was in kernel mode' },
  { bit: 3, name: 'RSVD', set: 'a reserved bit was set in a page-table entry', clear: '' },
  { bit: 4, name: 'I/D', set: 'the fault was an instruction fetch (jumping to a bad address)', clear: 'the fault was a data access, not an instruction fetch' },
  { bit: 5, name: 'PK', set: 'a protection-key rule was violated', clear: '' },
] as const;

export function decodePfError(code: number) {
  return PF_BITS.map(b => ({ ...b, on: ((code >> b.bit) & 1) === 1, text: ((code >> b.bit) & 1) ? b.set : b.clear })).filter(b => b.on || b.text);
}

/** Offset of the faulting instruction inside the mapped file: what `info symbol` / addr2line need. */
export const mappingOffset = (ip: bigint, base: bigint, pgoffBytes: bigint) => ip - base + pgoffBytes;

export const hex = (v: bigint) => '0x' + v.toString(16);

/** The walkthrough: each step selects a captured gdb command (index into CORE_SESSION) and a frame, and adds evidence. */
export interface CoreStep { title: string; cmd: number; frame: number | null; srcLine?: number; evidence?: string; note: string }
export const CORE_STEPS: CoreStep[] = [
  { title: 'Open the core', cmd: 0, frame: 0, note: 'gdb ./users core.users loads the executable (for symbols and line tables) and the core file (the memory and registers at the moment of the crash). It reports the signal: SIGSEGV. Frame #0 is in __strcmp_avx2_rtm, glibc\'s AVX2 strcmp. gdb cannot show that source because glibc\'s source is not installed, which is normal and not a clue.',
    evidence: 'Killed by SIGSEGV inside strcmp (libc).' },
  { title: 'Read the whole stack', cmd: 1, frame: null, note: 'The backtrace lists every active call, newest first. Read it from the bottom: main called age_of("cy"), which called find("cy"), which called strcmp. The crash is in libc, but the bug is almost never in libc: look for the newest frame in YOUR code, here #1 find.',
    evidence: 'Call chain: main → age_of("cy") → find("cy") → strcmp.' },
  { title: 'Registers of frame 0', cmd: 2, frame: 0, note: 'In the x86-64 System V calling convention, rdi holds the first argument and rsi the second. strcmp(a, b) was called with a = 0 (NULL) and b = the address of "cy".',
    evidence: 'strcmp\'s first argument was NULL (rdi = 0).' },
  { title: 'The faulting instruction', cmd: 3, frame: 0, note: 'vmovdqu (%rdi),%ymm0 loads 32 bytes from the address in rdi. rdi is 0, and nothing is mapped at address 0, so the CPU raises a page fault and the kernel sends SIGSEGV.',
    evidence: 'Faulting load: 32 bytes from address 0.' },
  { title: 'Frame 1: find()', cmd: 4, frame: 1, srcLine: 11, note: 'frame 1 selects find\'s frame. Line 11 is the strcmp call. Its first argument is users[i].name.' },
  { title: 'Loop index', cmd: 5, frame: 1, srcLine: 11, note: 'i = 2. The table has entries 0 and 1 for real users, and entry 2 is the NULL sentinel.', evidence: 'find() was at i = 2.' },
  { title: 'The entry it compared', cmd: 6, frame: 1, srcLine: 11, note: 'users[2] is {name = 0x0, age = 0}: the sentinel that marks the end of the table. The loop compared it as if it were a real name.',
    evidence: 'users[2].name == NULL (the sentinel).' },
  { title: 'The whole table', cmd: 7, frame: 1, srcLine: 10, note: 'Three entries: sizeof users / sizeof users[0] is 3, so the loop condition on line 10 includes the sentinel. With a known name the loop returns before reaching it; with an unknown name ("cy") it reaches index 2.',
    evidence: 'Loop bound counts the sentinel (3 entries).' },
  { title: 'Frame 2: age_of()', cmd: 8, frame: 2, srcLine: 17, note: 'age_of is still inside line 17, waiting for find to return.' },
  { title: 'A misleading local', cmd: 9, frame: 2, srcLine: 17, note: 'u = users+16 looks like a real result, but find has not returned yet, so u has not been assigned on this call. The value is almost certainly left over in that stack slot from the previous call (for "bo"), which returned &users[1] = users+16. In a crashed frame, only trust variables that were already set.',
    evidence: 'Caution: u is stale, not a result.' },
  { title: 'Frame 3: main()', cmd: 10, frame: 3, srcLine: 24, note: 'main is at line 24, in the third iteration.' },
  { title: 'Which input?', cmd: 11, frame: 3, srcLine: 24, note: 'i = 2, so the name was "cy", which is not in the table. Conclusion: an unknown name makes find() walk onto the sentinel and pass NULL to strcmp. Fix: stop at the sentinel (loop while users[i].name != NULL), or loop over the real entries only.',
    evidence: 'Trigger: looking up a name that is not in the table.' },
];

export const coreFrames = () => parseBacktrace(CORE_SESSION[1].out);
export const coreSegv = () => parseSegfault(CORE_KERNEL_LINE);
