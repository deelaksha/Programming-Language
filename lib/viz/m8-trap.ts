// Module 8 trap lab: how control crosses from user mode into the kernel and back on x86-64 Linux,
// for a system call, a page fault, a timer interrupt, a breakpoint trap and (with virtualization) a VM exit.
// The mechanisms (registers used, saved state, privilege changes, handler names) follow the Intel SDM and
// Linux 6.x/7.x arch/x86 entry code, simplified. Addresses and register values are EXAMPLES.

export type Scenario = 'syscall' | 'fault' | 'irq' | 'trap' | 'vmexit';
export type Zone = 'user' | 'kernel' | 'guest' | 'host';

export interface TrapNode { id: string; label: string; sub: string; zone: Zone }
export interface TrapStep {
  node: string;              // where execution is now
  from?: string;             // edge travelled to get here
  cpl: 0 | 3;                // current privilege level
  mode?: string;             // extra mode info (VMX root / non-root)
  title: string;
  note: string;
  regs: Record<string, string>;
  changed: string[];
}
export interface ScenarioDef { name: string; kind: string; nodes: TrapNode[]; steps: TrapStep[] }

export const KIND: Record<Scenario, string> = {
  syscall: 'System call: a deliberate request, made with the syscall instruction',
  fault: 'Exception (fault): the instruction could not complete; it is retried after the fix',
  irq: 'Interrupt: asynchronous, raised by a device or timer between two instructions',
  trap: 'Exception (trap): reported after the instruction, for debugging',
  vmexit: 'VM exit: a guest instruction hands control to the hypervisor',
};

const U = (id: string, label: string, sub: string): TrapNode => ({ id, label, sub, zone: 'user' });
const K = (id: string, label: string, sub: string): TrapNode => ({ id, label, sub, zone: 'kernel' });

const SYSCALL: ScenarioDef = {
  name: 'write(1, "hi\\n", 3)', kind: KIND.syscall,
  nodes: [U('app', 'main()', 'your code'), U('libc', 'libc write()', 'wrapper'), K('entry', 'entry_SYSCALL_64', 'kernel entry'),
    K('disp', 'do_syscall_64', 'look up nr 1'), K('handler', 'ksys_write', 'vfs_write → driver')],
  steps: [
    { node: 'app', cpl: 3, title: 'Call the wrapper', regs: { RIP: 'main+0x1d', RAX: '—', RDI: '1', RSI: 'buf', RDX: '3', RCX: '—', R11: '—' }, changed: ['RDI', 'RSI', 'RDX'],
      note: 'Your program calls write(1, buf, 3) like any C function: by the x86-64 calling convention the arguments go in RDI, RSI and RDX.' },
    { node: 'libc', from: 'app', cpl: 3, title: 'Load the system call number', regs: { RIP: 'write+0x10', RAX: '1', RDI: '1', RSI: 'buf', RDX: '3', RCX: '—', R11: '—' }, changed: ['RAX'],
      note: 'The libc wrapper puts the system call number in RAX: 1 is SYS_write on x86-64. (A 4th argument would be moved from RCX to R10, because the syscall instruction overwrites RCX.)' },
    { node: 'entry', from: 'libc', cpl: 0, title: 'syscall instruction', regs: { RIP: 'entry_SYSCALL_64', RAX: '1', RDI: '1', RSI: 'buf', RDX: '3', RCX: 'write+0x12', R11: 'RFLAGS' }, changed: ['RIP', 'RCX', 'R11'],
      note: 'The syscall instruction does four things in hardware: saves the return address in RCX and RFLAGS in R11, loads RIP from the IA32_LSTAR register (set by the kernel at boot to entry_SYSCALL_64), and sets CPL to 0. It does NOT switch stacks: the entry code must do that.' },
    { node: 'entry', cpl: 0, title: 'Save the user state', regs: { RIP: 'entry_SYSCALL_64+0x..', RAX: '1', RDI: '1', RSI: 'buf', RDX: '3', RCX: 'write+0x12', R11: 'RFLAGS' }, changed: [],
      note: 'The entry code runs swapgs (to reach per-CPU data), switches to the kernel page tables if page-table isolation is on (the course machine reports the "pti" CPU flag), loads this task\'s kernel stack and pushes every user register into a struct pt_regs on it.' },
    { node: 'disp', from: 'entry', cpl: 0, title: 'Dispatch on the number', regs: { RIP: 'do_syscall_64', RAX: '1', RDI: '1', RSI: 'buf', RDX: '3', RCX: '…', R11: '…' }, changed: ['RIP'],
      note: 'do_syscall_64 checks that the number is valid and calls the handler for number 1. Kernels since 6.9 use a switch statement (x64_sys_call) instead of an indirect call through sys_call_table, as a defence against Spectre-style attacks.' },
    { node: 'handler', from: 'disp', cpl: 0, title: 'Do the work', regs: { RIP: 'ksys_write', RAX: '3', RDI: '1', RSI: 'buf', RDX: '3', RCX: '…', R11: '…' }, changed: ['RAX'],
      note: 'ksys_write finds fd 1 in the process\'s file table and calls vfs_write, which calls the write function of whatever is behind fd 1 (a terminal, a pipe, a file). It copies the 3 bytes from user memory with copy_from_user and returns 3, stored as the saved RAX in pt_regs.' },
    { node: 'libc', from: 'handler', cpl: 3, title: 'sysret back to user mode', regs: { RIP: 'write+0x12', RAX: '3', RDI: '1', RSI: 'buf', RDX: '3', RCX: 'write+0x12', R11: 'RFLAGS' }, changed: ['RIP', 'RAX'],
      note: 'The exit path restores the user registers, switches back to the user page tables, swapgs, and executes sysretq: RIP ← RCX, RFLAGS ← R11, CPL ← 3. Execution continues at the instruction after syscall.' },
    { node: 'app', from: 'libc', cpl: 3, title: 'Return value', regs: { RIP: 'main+0x22', RAX: '3', RDI: '1', RSI: 'buf', RDX: '3', RCX: '…', R11: '…' }, changed: ['RIP'],
      note: 'RAX holds 3 (bytes written). Had the kernel failed it would return a negative error code such as -9 (EBADF); the wrapper turns that into the return value -1 and sets errno = 9.' },
  ],
};

const FAULT: ScenarioDef = {
  name: 'first write to a fresh malloc/mmap page', kind: KIND.fault,
  nodes: [U('app', 'main()', 'buf[0] = 1'), K('mmu', 'MMU', 'page walk fails'), K('entry', 'asm_exc_page_fault', 'IDT vector 14'),
    K('mm', 'handle_mm_fault', 'find VMA, get page'), K('pt', 'page table', 'PTE updated')],
  steps: [
    { node: 'app', cpl: 3, title: 'Store to memory', regs: { RIP: 'main+0x31', CR2: '—', 'error code': '—', minflt: '0' }, changed: [],
      note: 'The program executes mov byte [rax], 1. RAX holds an address inside a region mmap() reserved a moment ago (example: 0x7f0c2fcdb000). The kernel has not given it any physical memory yet.' },
    { node: 'mmu', from: 'app', cpl: 3, title: 'Translation fails', regs: { RIP: 'main+0x31', CR2: '—', 'error code': '—', minflt: '0' }, changed: [],
      note: 'The MMU walks the page tables for that address and finds a page-table entry whose Present bit is 0. It cannot complete the store, so the CPU raises exception 14, the page fault.' },
    { node: 'entry', from: 'mmu', cpl: 0, title: 'CPU enters the kernel', regs: { RIP: 'asm_exc_page_fault', CR2: '0x7f0c2fcdb000', 'error code': '0x6 (W, U, not present)', minflt: '0' }, changed: ['RIP', 'CR2', 'error code'],
      note: 'The CPU stores the faulting address in CR2, switches to the kernel stack, pushes the user SS, RSP, RFLAGS, CS and RIP plus an error code, and jumps to the handler in IDT entry 14. Error code 0x6: bit 1 = write, bit 2 = user mode, bit 0 = 0 (page was not present).' },
    { node: 'mm', from: 'entry', cpl: 0, title: 'Is the access legal?', regs: { RIP: 'handle_mm_fault', CR2: '0x7f0c2fcdb000', 'error code': '0x6', minflt: '0' }, changed: ['RIP'],
      note: 'The kernel looks up the VMA (virtual memory area) that contains CR2: the mmap region, readable and writable. So this is not a bug, just memory not provided yet. (No VMA → SIGSEGV with SEGV_MAPERR; VMA without write permission → SEGV_ACCERR.)' },
    { node: 'pt', from: 'mm', cpl: 0, title: 'Provide a page', regs: { RIP: 'do_anonymous_page', CR2: '0x7f0c2fcdb000', 'error code': '0x6', minflt: '1' }, changed: ['minflt'],
      note: 'For anonymous memory the kernel allocates a free physical page, fills it with zeros (so you never see another process\'s data), and writes a PTE: present, writable, user, frame number. No disk was involved, so this counts as a minor fault (ru_minflt + 1).' },
    { node: 'app', from: 'pt', cpl: 3, title: 'Retry the instruction', regs: { RIP: 'main+0x31', CR2: '0x7f0c2fcdb000', 'error code': '—', minflt: '1' }, changed: ['RIP'],
      note: 'iretq returns to user mode with RIP still pointing at the same mov: a fault reports the address of the instruction that failed. It runs again and succeeds. The program never noticed, apart from the time it took.' },
  ],
};

const IRQ: ScenarioDef = {
  name: 'timer interrupt during a loop', kind: KIND.irq,
  nodes: [U('app', 'task A', 'for (;;) i++;'), K('apic', 'Local APIC timer', 'interrupt'), K('entry', 'IDT entry', 'save registers'),
    K('tick', 'timer handler', 'sched_tick()'), K('sched', 'schedule()', 'maybe switch'), U('b', 'task B', 'was waiting')],
  steps: [
    { node: 'app', cpl: 3, title: 'User code runs', regs: { RIP: 'A: loop+0x4', 'need_resched': '0', current: 'A' }, changed: [],
      note: 'Task A is in a loop that never makes a system call. Without interrupts it would keep this CPU forever.' },
    { node: 'apic', from: 'app', cpl: 3, title: 'Timer fires', regs: { RIP: 'A: loop+0x4', 'need_resched': '0', current: 'A' }, changed: [],
      note: 'The CPU\'s local APIC timer, programmed by the kernel, raises an interrupt. Interrupts are asynchronous: the CPU finishes the current instruction, then accepts it.' },
    { node: 'entry', from: 'apic', cpl: 0, title: 'Enter the kernel', regs: { RIP: 'timer entry', 'need_resched': '0', current: 'A' }, changed: ['RIP'],
      note: 'Same hardware path as an exception: switch to CPL 0 and the kernel stack, push A\'s RIP, CS, RFLAGS, RSP, SS, jump through the IDT entry for the timer vector. The entry code saves the remaining registers.' },
    { node: 'tick', from: 'entry', cpl: 0, title: 'Account and decide', regs: { RIP: 'sched_tick', 'need_resched': '1', current: 'A' }, changed: ['RIP', 'need_resched'],
      note: 'The handler updates the time, charges A for the CPU time it used and asks the scheduling class whether A should give way. A has used its slice and B is waiting, so the kernel sets A\'s need-resched flag.' },
    { node: 'sched', from: 'tick', cpl: 0, title: 'Preempt on the way out', regs: { RIP: 'schedule', 'need_resched': '0', current: 'B' }, changed: ['RIP', 'need_resched', 'current'],
      note: 'Before returning to user mode, the exit path sees need-resched and calls schedule(). It picks B and context-switches: A\'s registers stay saved on A\'s kernel stack. (Without another runnable task, A would simply continue.)' },
    { node: 'b', from: 'sched', cpl: 3, title: 'B runs', regs: { RIP: 'B: where it stopped', 'need_resched': '0', current: 'B' }, changed: ['RIP'],
      note: 'iretq resumes B in user mode. A counts one involuntary context switch (nonvoluntary_ctxt_switches in /proc/<pid>/status).' },
  ],
};

const TRAP: ScenarioDef = {
  name: 'int3 breakpoint', kind: KIND.trap,
  nodes: [U('app', 'main()', 'int3 (byte 0xCC)'), K('entry', 'asm_exc_int3', 'IDT vector 3'), K('h', 'do_int3_user', 'send SIGTRAP'), U('sig', 'signal delivery', 'default action')],
  steps: [
    { node: 'app', cpl: 3, title: 'Execute int3', regs: { RIP: 'main+0x40', signal: '—' }, changed: [],
      note: 'int3 is a one-byte instruction (0xCC). Debuggers write it over the first byte of an instruction to set a breakpoint.' },
    { node: 'entry', from: 'app', cpl: 0, title: 'Breakpoint exception', regs: { RIP: 'asm_exc_int3', signal: '—', 'saved RIP': 'main+0x41' }, changed: ['RIP', 'saved RIP'],
      note: 'The CPU raises exception 3 (#BP). It is a trap, so the saved RIP points AFTER the int3 instruction, unlike a fault, which saves the address of the faulting instruction so it can be retried.' },
    { node: 'h', from: 'entry', cpl: 0, title: 'Turn it into a signal', regs: { RIP: 'do_int3_user', signal: 'SIGTRAP pending' }, changed: ['signal'],
      note: 'The kernel checks it is not one of its own breakpoints (kprobes) and queues SIGTRAP for the task. If a debugger is attached with ptrace, the debugger is told instead and decides what happens: this is how gdb stops at a breakpoint.' },
    { node: 'sig', from: 'h', cpl: 3, title: 'Default action: terminate', regs: { RIP: '—', signal: 'SIGTRAP: killed' }, changed: ['RIP', 'signal'],
      note: 'On the way back to user mode the kernel delivers pending signals. The program has no SIGTRAP handler, so the default action applies: terminate with a core dump. The parent\'s waitpid() reports "killed by Trace/breakpoint trap".' },
  ],
};

const VMEXIT: ScenarioDef = {
  name: 'guest executes CPUID', kind: KIND.vmexit,
  nodes: [{ id: 'g', label: 'Guest program', sub: 'cpuid (0F A2)', zone: 'guest' }, { id: 'cpu', label: 'CPU (VT-x)', sub: 'VM exit', zone: 'host' },
    { id: 'kvm', label: 'KVM', sub: 'host kernel module', zone: 'host' }, { id: 'qemu', label: 'QEMU', sub: 'host user space', zone: 'host' }],
  steps: [
    { node: 'g', cpl: 3, mode: 'VMX non-root', title: 'Guest runs natively', regs: { 'guest RIP': '0x401136', EAX: '0x40000000', 'exit reason': '—' }, changed: [],
      note: 'Guest code runs directly on the real CPU in VMX non-root mode, at full speed. It has its own ring 0 (its kernel) and ring 3 (its programs), and its own page tables.' },
    { node: 'cpu', from: 'g', cpl: 0, mode: 'VMX root', title: 'VM exit', regs: { 'guest RIP': '0x401136', EAX: '0x40000000', 'exit reason': '10 (CPUID)' }, changed: ['exit reason'],
      note: 'On Intel VT-x, CPUID always causes a VM exit. The CPU saves the guest\'s registers into the VMCS (a per-vCPU control structure in memory), loads the host state from it and continues in the host kernel, recording why it exited.' },
    { node: 'kvm', from: 'cpu', cpl: 0, mode: 'VMX root', title: 'Emulate', regs: { 'guest RIP': '0x401136', EAX: 'highest hv leaf', EBX: '"KVMK"', 'exit reason': '10 (CPUID)' }, changed: ['EAX', 'EBX'],
      note: 'KVM handles the exit in the kernel: it fills the guest\'s EAX, EBX, ECX, EDX with the CPUID values that QEMU configured, including the "running under a hypervisor" bit and the signature "KVMKVMKVM" at leaf 0x40000000.' },
    { node: 'kvm', cpl: 0, mode: 'VMX root', title: 'Skip the instruction', regs: { 'guest RIP': '0x401138', EAX: 'highest hv leaf', EBX: '"KVMK"', 'exit reason': '—' }, changed: ['guest RIP'],
      note: 'KVM advances the guest RIP by the instruction length (2 bytes for CPUID). Forgetting this would make the guest execute CPUID again and exit forever.' },
    { node: 'g', from: 'kvm', cpl: 3, mode: 'VMX non-root', title: 'VM entry', regs: { 'guest RIP': '0x401138', EAX: 'highest hv leaf', EBX: '"KVMK"', 'exit reason': '—' }, changed: [],
      note: 'VMRESUME loads the guest state back and the guest continues at the next instruction. Exits that need a device model (for example an I/O port write to an emulated disk) go one step further: KVM returns from the KVM_RUN ioctl to QEMU in user space, which emulates the device.' },
  ],
};

export const SCENARIOS: Record<Scenario, ScenarioDef> = { syscall: SYSCALL, fault: FAULT, irq: IRQ, trap: TRAP, vmexit: VMEXIT };
