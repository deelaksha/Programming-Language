// The system stack the curriculum climbs, from electricity to SONiC, and which layer each lesson is about.
export interface Layer { id: string; title: string; what: string; modules: number[] }

export const LAYERS: Layer[] = [
  { id: 'electricity', title: 'Electricity', what: 'Voltages on wires; a high or low level is one bit.', modules: [1] },
  { id: 'gates', title: 'Logic gates', what: 'Transistors combine bits: AND, OR, NOT, adders, latches, clocks.', modules: [1, 2] },
  { id: 'binary', title: 'Binary data', what: 'Numbers, text and floating point encoded as bit patterns.', modules: [1] },
  { id: 'cpu', title: 'CPU', what: 'Registers and the fetch–decode–execute cycle run instructions.', modules: [2] },
  { id: 'memory', title: 'Memory', what: 'Addresses, caches, virtual memory, the stack and the heap.', modules: [2, 5] },
  { id: 'isa', title: 'Machine instructions', what: 'The instruction set: what one line of assembly does to registers and memory.', modules: [2] },
  { id: 'c', title: 'C', what: 'Variables, functions, pointers and data structures: names for memory and instructions.', modules: [3, 6, 7, 10] },
  { id: 'compiler', title: 'Compiler and linker', what: 'gcc and ld turn C into an executable file.', modules: [4] },
  { id: 'os', title: 'Operating system', what: 'Processes, virtual memory and scheduling share one machine.', modules: [8] },
  { id: 'syscalls', title: 'System calls', what: 'The boundary where a program asks the kernel to do I/O, create processes, map memory.', modules: [9] },
  { id: 'kernel', title: 'Linux kernel', what: 'Kernel code, modules, interrupts and kernel data structures.', modules: [12] },
  { id: 'drivers', title: 'Device drivers', what: 'Kernel code that talks to hardware through registers, interrupts and DMA.', modules: [14] },
  { id: 'net', title: 'Networking', what: 'Frames, packets and sockets; the kernel stack that carries them.', modules: [11, 13] },
  { id: 'asic', title: 'Switch ASIC', what: 'Hardware pipelines that parse, look up and forward packets at line rate.', modules: [15] },
  { id: 'sonic', title: 'SONiC', what: 'Switch software: CLI, Redis, orchagent, SAI and syncd program the ASIC.', modules: [16] },
];

const MEMORY_IDS = /^m2-(memory|cache|mmu|buses)$/;
const ISA_IDS = /^m2-(asm|isa)$/;

/** The layer a lesson is mainly about. */
export function layerOf(l: { id: string; module: number; lab?: { category: string } }): string {
  if (l.module === 0) return 'overview';   // Fundamentals span every layer, so the map shows none of them
  if (l.id === 'm1-signals') return 'electricity';
  if (l.module === 1 || l.module === 2) {
    if (l.lab?.category === 'Digital electronics' || /^m1-gates$/.test(l.id)) return 'gates';
    if (l.module === 1) return 'binary';
    if (MEMORY_IDS.test(l.id)) return 'memory';
    if (ISA_IDS.test(l.id)) return 'isa';
    if (l.id === 'm2-mmio') return 'drivers';
    return 'cpu';
  }
  return LAYERS.find(x => x.id !== 'gates' && x.id !== 'memory' && x.modules.includes(l.module))?.id ?? (l.module === 5 ? 'memory' : 'c');
}
