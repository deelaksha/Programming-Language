import type { IconName } from '@/components/ui/Icon';

// The 16 modules grouped into learning paths (navigation only; module numbers are unchanged).
export interface LearningPath { id: string; title: string; short: string; icon: IconName; desc: string; modules: number[] }

export const PATHS: LearningPath[] = [
  { id: 'binary', title: 'Digital fundamentals', short: 'Fundamentals', icon: 'binary', modules: [0, 1],
    desc: 'Bits, number systems, two’s complement, text encoding, floating point, logic gates and bit manipulation.' },
  { id: 'arch', title: 'Computer architecture', short: 'Architecture', icon: 'cpu', modules: [2],
    desc: 'From transistors and adders to registers, the fetch–decode–execute cycle, caches and the MMU.' },
  { id: 'c', title: 'C programming and memory', short: 'C & memory', icon: 'braces', modules: [3, 4, 5, 6, 7, 10],
    desc: 'C from the first program to structs and undefined behavior, recursion and every core data structure, then compilation, pointers, the heap and debugging.' },
  { id: 'os', title: 'Operating systems and Linux', short: 'OS & Linux', icon: 'os', modules: [8, 9],
    desc: 'Processes, virtual memory, scheduling, files, signals, threads and system calls.' },
  { id: 'net', title: 'Networking', short: 'Networking', icon: 'network', modules: [11],
    desc: 'Ethernet to TCP, byte order, checksums and socket programming in C.' },
  { id: 'kernel', title: 'Kernel, drivers, ASIC and SONiC', short: 'Kernel → ASIC', icon: 'server', modules: [12, 13, 14, 15, 16],
    desc: 'Kernel modules, the networking stack, device drivers, switch ASIC pipelines and SONiC.' },
];

export const pathOfModule = (n: number) => PATHS.find(p => p.modules.includes(n))!;
