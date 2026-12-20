import type { StrictRun } from './gcc';

// What each real-only debug program in module 4 must show (the lesson text relies on it).
const q = (s: string) => s.replace(/[‘’]/g, "'");
export const DEBUG_M4: Record<string, (r: StrictRun) => boolean> = {
  // static then non-static declaration of the same name in one TU
  'm4-tu': r => !r.ok && /non-static declaration of 'count' follows static declaration/.test(q(r.diag)),
  // unparenthesised macros: 9, 7 and 144
  'm4-preproc': r => r.ok && r.status === 0 && r.out.includes('SQUARE(side + 1) = 7') && r.out.includes('2 * BUFFER_BYTES = 144'),
  // #ifdef ignores the value 0: the debug dump still runs
  'm4-cond': r => r.ok && r.status === 0 && r.out.startsWith('debug: dumping 4096 table entries...\nforwarding started'),
  // implicit int declaration, then conflicting types
  'm4-compile': r => !r.ok && /implicit declaration of function 'half'/.test(q(r.diag)) && /conflicting types for 'half'/.test(q(r.diag)),
  // compiles, but the linker finds no definition of scale
  'm4-objfile': r => !r.ok && /undefined reference to [`']scale'/.test(q(r.diag)) && /ld returned 1 exit status/.test(r.diag),
  // dlopen/dlsym return NULL, calling through NULL: killed by SIGSEGV after the first line
  'm4-libs': r => r.ok && r.diag === '' && r.status === null && r.out === 'checking VLAN 100...\n',
  // writing to a string literal in a read-only segment: SIGSEGV after "before"
  'm4-elfsec': r => r.ok && r.diag === '' && r.status === null && r.out === 'before: hello\n',
  // the executable's own puts swallows printf("...\n"), which gcc turned into puts
  'm4-gotplt': r => r.ok && r.status === 0 && !r.out.includes('hello from main') && r.out.includes('value = 42'),
  // _exit skips the stdio flush: nothing is printed
  'm4-start': r => r.ok && r.status === 0 && r.out === '',
  // %d with a double argument: -Wformat warning (the printed value is garbage)
  'm4-abi': r => r.ok && /format '%d' expects argument of type 'int', but argument 2 has type 'double'/.test(q(r.diag)) && r.out.startsWith('price = '),
  // at -O0 the wrapped add "detects" the overflow (at -O1 and above it never does)
  'm4-opt': r => r.ok && r.status === 0 && r.out === 'overflow detected for 2147483597\n',
  // little-endian x86-64: b[0] is the low byte
  'm4-cross': r => r.ok && r.status === 0 && r.out.includes('first octet: 1\n') && r.out.includes('address: 1.0.168.192'),
};
