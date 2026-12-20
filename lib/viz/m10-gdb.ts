// Module 10 gdb-session lab: replays a REAL captured gdb session (lib/viz/m10-captures.ts) one command at a time
// and derives, from gdb's own output, where the program is stopped and which breakpoints/watchpoints exist.
import { SESSIONS, CapSession, CapStep } from './m10-captures';

export interface Loc { file?: string; line?: number; func?: string }
export interface Point { num: number; kind: 'breakpoint' | 'watchpoint'; file?: string; line?: number; expr?: string; addr?: string }
export type Proc = 'not started' | 'stopped' | 'exited' | 'signal';
export interface View { step: CapStep; loc: Loc; points: Point[]; proc: Proc }

/**
 * Where gdb says the selected frame is, from one command's output. gdb prints the location as
 * "func (args) at file:line" and then the source line as "<line>\t<text>" (after stepi: "<addr>\t<line>\t<text>").
 * Listings (`list`) and backtraces only describe code, so they never move the current location.
 */
export function stopLocation(cmd: string | null, out: string): Loc | null {
  if (cmd && /^(list|backtrace|bt|info (line|breakpoints|source|sharedlibrary|frame|registers|locals|args)|disassemble|print|p |x\/|ptype|watch|break|delete|set )/.test(cmd)) return null;
  let loc: Loc | null = null;
  for (const raw of out.split('\n')) {
    const at = /(?:^|\s)([A-Za-z_]\w*) \(.*\) at ([\w./-]+\.[ch]):(\d+)$/.exec(raw);
    if (at) loc = { func: at[1], file: at[2].split('/').pop(), line: +at[3] };
    const src = /^(?:0x[0-9a-f]+\t)?(\d+)\t/.exec(raw);
    if (src) loc = { ...(loc ?? {}), line: +src[1] };
    const nosrc = /^(?:Breakpoint \d+, )?(?:#\d+\s+)?0x[0-9a-f]+ in ([\w?]+) \(\)(?: from .*)?$/.exec(raw);
    if (nosrc) loc = { func: nosrc[1] };
  }
  return loc;
}

/** Breakpoints and watchpoints after a command, from gdb's confirmations ("Breakpoint 1 at …", "Hardware watchpoint 2: total"). */
export function updatePoints(points: Point[], cmd: string | null, out: string): Point[] {
  let next = points;
  if (cmd) {
    const del = /^delete(?:\s+(\d+(?:\s+\d+)*))?$/.exec(cmd.trim());
    if (del) next = del[1] ? next.filter(p => !del[1].split(/\s+/).map(Number).includes(p.num)) : [];
  }
  if (cmd && /^(break|tbreak|b) /.test(cmd)) {
    const m = /^Breakpoint (\d+) at (0x[0-9a-f]+)(?:: file ([\w./-]+), line (\d+)\.)?/m.exec(out);
    if (m) next = [...next, { num: +m[1], kind: 'breakpoint', addr: m[2], file: m[3], line: m[4] ? +m[4] : undefined }];
  }
  if (cmd && /^watch /.test(cmd)) {
    const m = /^(?:Hardware )?[Ww]atchpoint (\d+): (.+)$/m.exec(out);
    if (m) next = [...next, { num: +m[1], kind: 'watchpoint', expr: m[2] }];
  }
  return next;
}

export function procState(prev: Proc, out: string): Proc {
  if (/\[Inferior \d+ \(process \d+\) exited/.test(out)) return 'exited';
  if (/Program (received|terminated with) signal/.test(out)) return 'signal';
  if (/Starting program:|Breakpoint \d+, |Continuing\.|^Run till exit/m.test(out)) return 'stopped';
  return prev;
}

/** The state of the session after step i (0 = gdb has just started). A new part (another binary) resets everything. */
export function sessionView(s: CapSession, i: number): View {
  let loc: Loc = {}, points: Point[] = [], proc: Proc = 'not started', part = -1;
  for (let k = 0; k <= i && k < s.steps.length; k++) {
    const st = s.steps[k];
    if (st.part !== part) { part = st.part; loc = {}; points = []; proc = 'not started'; }
    points = updatePoints(points, st.cmd, st.out);
    proc = procState(proc, st.out);
    const l = stopLocation(st.cmd, st.out);
    if (l) loc = { file: l.file ?? (l.line ? loc.file : undefined), line: l.line, func: l.func ?? (l.line ? loc.func : undefined) };
  }
  if (!loc.file && loc.line) loc.file = Object.keys(s.files)[0];
  if (proc === 'exited') loc = {};
  return { step: s.steps[Math.min(i, s.steps.length - 1)], loc, points, proc };
}

export const sessionIds = () => Object.keys(SESSIONS);

/** What each step shows and why. One note per captured step, in order (checked by tests/m10-labs.test.ts). */
export const NOTES: Record<string, string[]> = {
  symbols: [
    'gdb loads the program. It finds no DWARF sections (.debug_info, .debug_line), so it says "No debugging symbols found". It still has the ELF symbol table, so names such as main are known.',
    'break main works because "main" is in the ELF symbol table, but gdb can only give an address (0x114c, an offset in the PIE file). There is no file name or line number to report.',
    'The program stops at main+N, shown as a raw address "in main ()". No source line appears: gdb has nothing that maps this address back to d1.c. (The ASLR warning appears because this ran in an unprivileged container; normally gdb disables address randomization.)',
    'list has no source to show: without -g, gdb does not even know which file main came from.',
    'info locals fails: variable names, types and stack locations are debug information, and there is none. s is just some bytes at an unknown place on the stack.',
    'next means "run to the next source line", but there are no lines. gdb runs until main returns; the program prints 49 and we land in libc, which has no debug info either (??).',
    'A backtrace still works for frames that have ELF symbols (__libc_start_main, _start), but there are no arguments, files or lines.',
    'Same source, now compiled with -g. gdb reads the DWARF sections the compiler added.',
    'Now the breakpoint has a file and line: gdb used the line table (.debug_line) to turn "main" into the address of the first line after the function prologue, d1.c line 8.',
    'The stop is shown as source: main () at d1.c:8, followed by the line itself. Line 8 has NOT run yet; gdb shows the next line to execute.',
    'list prints the source around the current line. gdb reads d1.c from disk using the file name and directory stored in the debug info.',
    's is printed by name. Its value here is whatever was in that stack slot before line 8 runs (0 in this run, 32767 in another run we made): it has not been assigned yet.',
    'next runs line 8 completely (including the whole call to square) and stops before line 9.',
    'The backtrace now has a file and line for main.',
  ],
  basics: [
    'gdb reads g1 and its debug info. Nothing runs yet: the program starts only on "run".',
    'A breakpoint on the function scale. gdb places it after scale\'s prologue, at line 4. 0x1143 is an offset in the file; the real address is known only after the program is loaded.',
    'run starts the program. It stops the first time scale is called, and shows the arguments: x=3 (data[0]) and factor=10. Line 4 is about to run.',
    'backtrace lists the active calls, newest first: frame #0 is scale, frame #1 is main, stopped inside line 12 at the return address 0x…1a2.',
    'info args prints the parameters of the selected frame.',
    'next runs line 4 (r = x * factor) and stops before line 5.',
    'print evaluates any C expression in the current frame. r was just computed: 3 * 10 = 30.',
    'finish runs until scale returns, then shows where we are back in main (still in the middle of line 12: the addition is not done yet) and the returned value, saved as $2.',
    'A watchpoint stops the program whenever the value of an expression changes. "Hardware" means gdb uses the CPU\'s debug registers, so the program runs at full speed between stops.',
    'continue resumes. The watchpoint fires as soon as total changes: old value 0, new value 30. The stop is reported at the statement after the change: the loop header on line 11.',
    'continue again. This time the breakpoint in scale is reached first (second call, x=1), before total changes again.',
    'info breakpoints lists both stop points with their hit counts. The breakpoint now shows a full runtime address (0x0000…143) because the program is loaded.',
    'delete 1 removes the breakpoint on scale. The watchpoint stays.',
    'up selects the caller\'s frame (main) without running anything, so we can inspect main\'s variables while scale is still active.',
    'The whole array, printed with its type knowledge from the debug info.',
    'The @ operator prints a run of consecutive elements: 3 elements starting at data[2].',
    'i is 1: we are in the second iteration.',
    'Format letters change how a value is printed: /x is hex. total is 30 = 0x1e.',
    'continue: the watchpoint fires again when total goes from 30 to 40.',
    'delete with no number removes every breakpoint and watchpoint (the confirmation question was switched off for this capture).',
    'Nothing stops the program now. It prints total = 140 (3+1+4+1+5 = 14, times 10) and exits normally.',
  ],
  regs: [
    'gdb loads g2.',
    'Show assembly in Intel syntax (destination first), the same syntax this course uses. gdb\'s default is AT&T syntax.',
    'Breakpoint on mix: after its prologue, at line 5.',
    'mix(0x11223344, 0xff) is called. On x86-64 Linux (System V ABI) the first integer arguments arrive in rdi and rsi.',
    'The registers at the stop. rdi and rsi hold the two arguments; rip points at the next instruction (mix+10). rsp equals rbp: mix calls nothing, so gcc did not reserve stack space; its locals sit below rsp in the "red zone".',
    'disassemble shows the machine code of the current function; => marks the instruction at rip. The prologue (push rbp; mov rbp,rsp) and the copies of edi/esi to the stack have already run.',
    'stepi executes exactly one machine instruction (the load of a into eax). One C line is often several instructions, so the line number stays 5.',
    'x/i $pc disassembles the instruction at the program counter: the xor that computes a ^ b.',
    'nexti 4 executes four more instructions: the xor, the store into t, the reload of a, and the lea that computes a << 3 (lea with *8 is a cheap way to multiply by 8). We are now on line 6.',
    'eax holds a again (0x11223344): it was reloaded from [rbp-0x14] for the shift.',
    'edx = a * 8 = 0x89119a20, the value of (a << 3).',
    'eflags shows only the flags that are set: PF (parity) and IF (interrupts enabled). xor wrote the flags; lea does not change them.',
    'up selects main\'s frame. Registers shown now are main\'s view as gdb reconstructs it, and expressions use main\'s variables.',
    '&key is an address on main\'s stack.',
    'x/4xb shows the 4 bytes of key: 44 33 22 11. The lowest address holds the least significant byte: x86-64 is little-endian.',
    'x/xw reads the same 4 bytes as one 32-bit word, and gdb reassembles them: 0x11223344.',
    'x/s reads memory as a C string up to the terminating 0.',
    'The 8 bytes of tag: \'g\' \'d\' \'b\' \'!\' and four zero bytes, because char tag[8] = "gdb!" fills the rest with zeros.',
    'info frame describes the selected frame: where it is on the stack, the return address it will jump to (saved rip, inside libc) and where the caller\'s rbp and rip were saved.',
    'down goes back to frame 0 (mix).',
    'finish runs to the end of mix and prints the return value: 2587086299.',
    'The return value travels in rax (eax for a 32-bit value): 0x9a33cddb = 0x112233bb + 0x89119a20.',
  ],
  multifile: [
    'gdb loads prog, built from two object files. The debug info of each .o file remembers its own source file.',
    'info line shows where a function starts in the line table. mean is in stats.c, line 2.',
    'A breakpoint by file:line: line 12 of stats.c, inside max_of. Use this form when two files have lines with the same number.',
    'A breakpoint by function name; gdb finds which file defines it.',
    'run: max_of is called first (main.c line 6) and stops at the breakpoint in stats.c.',
    'The backtrace crosses files: frame #0 is in stats.c, frame #1 in main.c.',
    'info source tells which file and compiler produced the current code: stats.c, compiled by GCC 12.2 with -g -O0 -std=c17, DWARF 5.',
    'Loop state inside max_of: i = 1, the loop is at the second element.',
    'm = 21: the largest value seen so far (a[0]).',
    'a[i] = 23 is bigger than m, so line 13 will update m.',
    'We have seen max_of work; remove that breakpoint.',
    'continue: main prints "max  = 25" (shown at once because gdb runs the program on a terminal, so stdout is line-buffered), then calls mean and stops at its first line.',
    'mean was called from main.c line 7.',
    'finish: gdb reads the return type from stats.c\'s debug info (int) and prints the value 23 (= 115 / 5). But main.c was compiled against stats.h, which says mean returns double.',
    'rax holds 23: the System V ABI returns an int in eax/rax.',
    'A double is returned in xmm0, and that is where main reads it. xmm0 holds an unrelated tiny value (4.65e-310), which printf shows as 0.00.',
    'ptype shows the type the definition has: int (const int *, int). The header says double. Nothing checked that they agree.',
    'The program prints the wrong mean. Each file compiled cleanly with -Wall -Wextra and the linker matched names only, not types.',
  ],
};
