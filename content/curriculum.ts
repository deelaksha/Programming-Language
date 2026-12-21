// The complete 16-module curriculum. Built lessons come from module files; everything else is
// listed as PLANNED with its target stage, and is never shown as complete or as having content.
import { Lesson, ModuleDef } from '../lib/lesson-types';
import { module0 } from './module0';
import { module1 } from './module1';
import { module3 } from './module3';
import { PARTS } from './parts';
import { module3b } from './module3b';
import { module7a } from './module7a';
import { module7rec } from './module7rec';
import { module7b } from './module7b';
import { module7c } from './module7c';
import { module2 } from './module2';
import { module3c } from './module3c';
import { module4 } from './module4';
import { module5 } from './module5';
import { module6 } from './module6';
import { module7d } from './module7d';
import { module8 } from './module8';
import { module9 } from './module9';
import { module10 } from './module10';
import { module11 } from './module11';
import { module12 } from './module12';
import { module13 } from './module13';
import { module14 } from './module14';
import { module15 } from './module15';
import { module16 } from './module16';


interface Plan { n: number; title: string; stage: number; blurb: string; topics: string[] }

const PLANS: Plan[] = [
  { n: 0, title: 'Computer and programming fundamentals', stage: 1, blurb: 'What a computer, a program, a compiler and an operating system are — before any code.', topics: [] },
  { n: 1, title: 'Binary and digital fundamentals', stage: 1, blurb: 'Bits, number systems, two\'s complement, encodings, logic gates and bit masks.', topics: [] },
  { n: 2, title: 'Digital electronics and computer architecture', stage: 2, blurb: 'From transistors to a CPU executing instructions.', topics: [] },
  { n: 3, title: 'C programming from absolute beginner', stage: 2, blurb: 'Every language construct, each with a stepped program. Lessons that use structs, unions, enums and floating point run for real (gcc + gdb in a sandbox).', topics: [] },
  { n: 4, title: 'Compilation, linking and executable internals', stage: 3, blurb: 'hello.c → hello.i → hello.s → hello.o → ELF → process.', topics: [] },
  { n: 5, title: 'Memory, pointers and allocation', stage: 3, blurb: 'Addresses, pointers, the process memory map and the heap.', topics: [] },
  { n: 6, title: 'C libraries and internal implementations', stage: 3, blurb: 'The standard library, function by function, with from-scratch implementations.', topics: [] },
  { n: 7, title: 'Recursion, data structures and advanced C', stage: 3, blurb: 'Recursion in every pattern, then every core data structure — arrays to graphs — built in C and visualized step by step.', topics: [] },
  { n: 8, title: 'Operating system internals', stage: 3, blurb: 'Boot, processes, scheduling, virtual memory and files.', topics: [] },
  { n: 9, title: 'Linux system programming', stage: 3, blurb: 'POSIX APIs, processes, IPC, threads and event-driven I/O.', topics: [] },
  { n: 10, title: 'Debugging and performance engineering', stage: 3, blurb: 'GDB, sanitizers, tracing and profiling — integrated across all modules.', topics: [] },
  { n: 11, title: 'Networking fundamentals and C socket programming', stage: 4, blurb: 'Packets from the wire to sockets, with an interactive packet builder.', topics: [] },
  { n: 12, title: 'Linux kernel programming', stage: 5, blurb: 'Kernel modules from hello world to a character device. The programs here are user-space models of kernel behaviour; real modules are built and loaded only in your own disposable VM.', topics: [] },
  { n: 13, title: 'Linux networking kernel internals', stage: 5, blurb: 'sk_buff, net_device and the packet RX/TX paths.', topics: [] },
  { n: 14, title: 'Device drivers and hardware communication', stage: 6, blurb: 'Registers, interrupts, DMA and descriptor rings — simulated safely.', topics: [] },
  { n: 15, title: 'ASIC and network switch hardware', stage: 6, blurb: 'Inside a switch ASIC: parsers, tables, TCAM, queues and CPU traps.', topics: [] },
  { n: 16, title: 'SONiC end-to-end architecture', stage: 6, blurb: 'From the CLI through Redis databases and SAI to hardware tables.', topics: [] },
];

const BUILT_PARENTS: Record<number, Lesson[]> = {
  0: module0, 1: module1, 2: module2, 3: [...module3, ...module3b, ...module3c], 4: module4, 5: module5, 6: module6,
  7: [...module7a, ...module7rec, ...module7b, ...module7c, ...module7d],
  8: module8, 9: module9, 10: module10, 11: module11, 12: module12, 13: module13, 14: module14, 15: module15, 16: module16,
};

// every split lesson is followed by its parts
const BUILT: Record<number, Lesson[]> = Object.fromEntries(Object.entries(BUILT_PARENTS).map(([n, ls]) => [n, ls.flatMap(l => [l, ...(PARTS[l.id] ?? [])])]));

function planned(p: Plan): Lesson[] {
  return p.topics.map((t, i) => ({
    id: `m${p.n}-p${i + 1}`, module: p.n, title: t, level: 'intermediate', status: 'planned', plannedStage: p.stage,
    summary: `Planned for Stage ${p.stage}.`, prerequisites: [], intro: [], internals: [], experiments: [],
    debug: { brief: '', hint: '', rootCause: '', fix: '' }, quiz: [], practical: { task: '', accept: [], hint: '', explain: '' },
  }));
}

export const MODULES: ModuleDef[] = PLANS.map(p => ({
  n: p.n, title: p.title, stage: p.stage, blurb: p.blurb,
  lessons: [...(BUILT[p.n] ?? []), ...planned(p)],
}));

export const CAPSTONES = [
  'Mini C standard library', 'Memory allocator with fragmentation view', 'Linux shell with pipes and redirection',
  'Network packet analyzer', 'Linux kernel packet monitor', 'Virtual network device driver',
  'Simulated DMA-based network controller', 'Software Ethernet switch', 'Software router',
  'sFlow implementation', 'SONiC and ASIC configuration simulator',
];

export function allLessons(): Lesson[] { return MODULES.flatMap(m => m.lessons); }
export function lessonById(id: string): Lesson | undefined { return allLessons().find(l => l.id === id); }
export function readyLessons(): Lesson[] { return allLessons().filter(l => l.status === 'ready'); }
export function nextLesson(id: string): Lesson | undefined {
  const r = readyLessons(); const i = r.findIndex(l => l.id === id); return i >= 0 ? r[i + 1] : undefined;
}
export function prevLesson(id: string): Lesson | undefined {
  const r = readyLessons(); const i = r.findIndex(l => l.id === id); return i > 0 ? r[i - 1] : undefined;
}
