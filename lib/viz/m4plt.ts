// GOT/PLT call path for lab m4-plt. Addresses are the real ones from plt_lazy / plt_now
// (gcc 13.3.0, ld 2.42, glibc 2.39), observed under gdb 15.1, which disables ASLR, so the PIE base is 0x555555554000.

export const BASE = 0x555555554000;
export const PUTS_LIBC = 0x7ffff7c879d0;       // gdb: puts in section .text of libc.so.6
export const LINK_MAP = 0x7ffff7ffe2e0;        // gdb: GOT[1]
export const RESOLVER = 0x7ffff7fda210;        // gdb: GOT[2] = _dl_runtime_resolve_xsave
export const hex = (n: number) => '0x' + n.toString(16);

export interface GotCell { off: number; name: string; value: number | null; note: string }
export type Where = 'main' | 'plt.sec' | 'plt0' | 'resolver' | 'libc' | 'loader';
export interface PltStep { where: Where; code: string; addr?: number; got: GotCell[]; changed?: number; active?: number; note: string; title: string }

const lazyGot = (slot: number | null): GotCell[] => [
  { off: 0x3fe8, name: 'GOT[0]', value: 0x3de0, note: 'link-time address of _DYNAMIC (not relocated)' },
  { off: 0x3ff0, name: 'GOT[1]', value: LINK_MAP, note: 'loader\'s link_map for this program (filled at load time)' },
  { off: 0x3ff8, name: 'GOT[2]', value: RESOLVER, note: '_dl_runtime_resolve_xsave in ld-linux-x86-64.so.2' },
  { off: 0x4000, name: 'GOT[3] puts', value: slot, note: 'R_X86_64_JUMP_SLOT for puts' },
];

export function lazySteps(): PltStep[] {
  const unresolved = BASE + 0x1030;
  const g0 = lazyGot(unresolved), g1 = lazyGot(PUTS_LIBC);
  return [
    { title: 'Before main', where: 'loader', code: '', got: g0, active: 3, note: `With lazy binding the loader does NOT look puts up at start-up. It only relocates the slot by the load base: the file holds 0x1030 (objdump -s .got.plt), so at run time the slot holds ${hex(unresolved)} — the address of the second half of the PLT, just after .plt's first 16 bytes. gdb confirms: ${hex(unresolved)}.` },
    { title: 'main calls puts@plt', where: 'main', addr: BASE + 0x115b, code: 'call 1050 <puts@plt>', got: g0, note: 'main cannot call puts directly: libc\'s address was unknown at link time. The linker made the call go to a small stub in this executable, puts@plt.' },
    { title: 'Stub jumps through the GOT', where: 'plt.sec', addr: BASE + 0x1054, code: 'jmp QWORD PTR [rip+0x2fa6]   # 4000 <puts@GLIBC_2.2.5>', got: g0, active: 3, note: `The stub jumps to whatever address is stored in the GOT slot at 0x4000. The slot still holds ${hex(unresolved)}, so the jump lands back in the PLT, not in libc.` },
    { title: 'Push the relocation index', where: 'plt0', addr: BASE + 0x1034, code: 'push 0x0', got: g0, note: '0 is the index of puts\'s entry in .rela.plt (R_X86_64_JUMP_SLOT at offset 0x4000). It tells the resolver which symbol to find.' },
    { title: 'Jump to PLT0', where: 'plt0', addr: BASE + 0x1039, code: 'jmp 1020 <.plt>', got: g0, note: 'Every unresolved function shares this common entry PLT0.' },
    { title: 'PLT0 pushes GOT[1]', where: 'plt0', addr: BASE + 0x1020, code: 'push QWORD PTR [rip+0x2fca]   # 3ff0 <_GLOBAL_OFFSET_TABLE_+0x8>', got: g0, active: 1, note: `GOT[1] = ${hex(LINK_MAP)}, the loader's record for this program (its link_map). Now the stack holds: which program, which symbol.` },
    { title: 'PLT0 jumps to the resolver', where: 'plt0', addr: BASE + 0x1026, code: 'jmp QWORD PTR [rip+0x2fcc]   # 3ff8 <_GLOBAL_OFFSET_TABLE_+0x10>', got: g0, active: 2, note: `GOT[2] = ${hex(RESOLVER)}: _dl_runtime_resolve_xsave in ld-linux-x86-64.so.2. It saves the argument registers (puts's argument is still in rdi).` },
    { title: '_dl_fixup looks up puts', where: 'resolver', code: '_dl_fixup(link_map, 0)', got: g0, note: 'The resolver reads .rela.plt[0] → symbol puts, version GLIBC_2.2.5, then searches the loaded libraries\' hash tables (.gnu.hash) and finds puts in libc.so.6.' },
    { title: 'Patch the GOT slot', where: 'resolver', code: `*(0x${(BASE + 0x4000).toString(16)}) = ${hex(PUTS_LIBC)}`, got: g1, changed: 3, active: 3, note: `The resolver writes puts's real address, ${hex(PUTS_LIBC)}, into the slot. This is why the GOT must be writable with lazy binding.` },
    { title: 'Jump to puts', where: 'libc', addr: PUTS_LIBC, code: 'puts("first call")', got: g1, note: 'The resolver restores the registers and jumps to puts, which prints "first call" and returns straight to main (the PLT and resolver left no frame behind).' },
    { title: 'Second call: fast path', where: 'plt.sec', addr: BASE + 0x1054, code: 'jmp QWORD PTR [rip+0x2fa6]   # 4000', got: g1, active: 3, note: `The second call takes the same stub, but now the slot holds ${hex(PUTS_LIBC)}: one indirect jump goes straight to libc. gdb before the second call: 0x555555558000 <puts@got.plt>: 0x00007ffff7c879d0.` },
    { title: 'puts runs', where: 'libc', addr: PUTS_LIBC, code: 'puts("second call")', got: g1, note: 'Cost of lazy binding: one slow lookup per function, on first use; functions never called are never looked up.' },
  ];
}

export function nowSteps(): PltStep[] {
  // plt_now: default Ubuntu build (-z now): .got.plt is merged into .got and the slot is at 0x3fd0
  const got: GotCell[] = [{ off: 0x3fd0, name: 'GOT slot puts', value: PUTS_LIBC, note: 'R_X86_64_JUMP_SLOT for puts, filled before main' }];
  const empty: GotCell[] = [{ off: 0x3fd0, name: 'GOT slot puts', value: 0x1030, note: 'as stored in the file (objdump -s -j .got): a link-time PLT address, overwritten before use' }];
  return [
    { title: 'At load time', where: 'loader', code: '', got: empty, active: 0, note: 'The binary has FLAGS BIND_NOW (Ubuntu\'s gcc passes -z now to the linker by default). Before running any program code the loader processes every R_X86_64_JUMP_SLOT relocation.' },
    { title: 'Loader resolves puts', where: 'loader', code: `*(0x${(BASE + 0x3fd0).toString(16)}) = ${hex(PUTS_LIBC)}`, got, changed: 0, active: 0, note: 'puts is looked up in libc.so.6 and its address written into the slot. Then RELRO makes the GOT read-only (mprotect).' },
    { title: 'main calls puts@plt', where: 'main', addr: BASE + 0x115b, code: 'call 1050 <puts@plt>', got, note: 'Same call instruction as with lazy binding.' },
    { title: 'Stub jumps through the GOT', where: 'plt.sec', addr: BASE + 0x1054, code: 'jmp QWORD PTR [rip+0x2f76]   # 3fd0 <puts@GLIBC_2.2.5>', got, active: 0, note: `gdb at the first call already shows 0x555555557fd0 <puts@got.plt>: 0x00007ffff7c879d0 — no resolver, no PLT0.` },
    { title: 'puts runs', where: 'libc', addr: PUTS_LIBC, code: 'puts("first call")', got, note: 'Trade-off: a little more start-up work, but the GOT can be read-only for the whole run (full RELRO), which blocks GOT-overwrite attacks.' },
  ];
}
