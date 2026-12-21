import type { IconName } from '@/components/ui/Icon';
import { MODULES, readyLessons, type CatalogLesson } from './catalog';

// Courses are what the learner navigates: a sequence of lessons in topic groups. Each of the 301 lessons
// belongs to exactly one course (tests/courses.test.ts). Modules (and lesson ids) are unchanged; a course
// takes whole modules, or for the first three courses, parts of modules 1 and 2.
export interface CourseGroup { title: string; lessons: CatalogLesson[] }
export interface Course { id: string; title: string; icon: IconName; blurb: string; groups: CourseGroup[]; lessons: CatalogLesson[] }

interface Def { id: string; title: string; icon: IconName; blurb: string; take: (string | number)[]; groups: [string, string][] }

// `take`: module numbers, or lesson ids; `groups`: [title, first lesson id of the group]
const DEFS: Def[] = [
  { id: 'fundamentals', title: 'Computer and programming fundamentals', icon: 'book', blurb: 'What a computer, a program, a compiler and an operating system are — before any code. Start here if you are new.',
    take: [0], groups: [['The computer', 'f01'], ['Programs and languages', 'f05'], ['Inside the machine', 'f07'], ['From source to hardware', 'f11']] },
  { id: 'binary', title: 'Binary and number systems', icon: 'binary', blurb: 'Bits, binary, hexadecimal, two’s complement, floating point, byte order and bit masks.',
    take: ['m1-signals', 'm1-bits', 'm1-decimal', 'm1-binary', 'm1-octal-hex', 'm1-conversions', 'm1-arith', 'm1-signed', 'm1-twos', 'm1-overflow', 'm1-text', 'm1-float', 'm1-endian', 'm1-gates', 'm1-shifts', 'm1-bitmask', 'm1-ethertype'],
    groups: [['Bits and number systems', 'm1-signals'], ['Arithmetic and signed numbers', 'm1-arith'], ['Text, floats and byte order', 'm1-text'], ['Logic and bit manipulation', 'm1-gates']] },
  { id: 'logic', title: 'Digital logic', icon: 'logic', blurb: 'Transistors, gates in silicon, adders, multiplexers, flip-flops and clocks.',
    take: ['m2-transistors', 'm2-adders', 'm2-muxdec', 'm2-latches', 'm2-clock'],
    groups: [['Gates and circuits', 'm2-transistors'], ['Sequential logic', 'm2-latches']] },
  { id: 'arch', title: 'Computer architecture', icon: 'cpu', blurb: 'The CPU, registers, memory and buses, instruction execution, caches and the MMU.',
    take: ['m2-cpu', 'm2-registers', 'm2-memory', 'm2-buses', 'm2-fde', 'm2-asm', 'm2-isa', 'm2-cache', 'm2-pipeline', 'm2-multicore', 'm2-mmu', 'm2-mmio'],
    groups: [['The processor', 'm2-cpu'], ['Memory and buses', 'm2-memory'], ['Executing instructions', 'm2-fde'], ['Performance and protection', 'm2-cache']] },
  { id: 'c', title: 'C programming', icon: 'braces', blurb: 'C from the first program: variables, operators, control flow, functions, arrays, strings and structs.',
    take: [3],
    groups: [['Getting started', 'm3-first'], ['Operators', 'm3-arith'], ['Control flow', 'm3-if'], ['Functions', 'm3-functions'], ['Arrays and strings', 'm3-arrays'],
      ['Integers in depth', 'm3-overflow'], ['Program structure', 'm3-goto'], ['Structs, unions and enums', 'm3-enum'], ['Rules and standards', 'm3-ub']] },
  { id: 'memory', title: 'Memory and pointers', icon: 'memory', blurb: 'Addresses, pointers, pointer arithmetic, the process memory map, the stack and the heap.',
    take: [5], groups: [['Addresses', 'm5-addresses'], ['Pointers', 'm5-addrof'], ['Process memory', 'm5-segments'], ['The heap', 'm5-lifetime']] },
  { id: 'stdlib', title: 'C standard library', icon: 'library', blurb: 'stdio, printf formats, stdlib, string.h and the rest — and how they are implemented.',
    take: [6], groups: [['The standard headers', 'm6-stdio'], ['Inside the library', 'm6-impl-str']] },
  { id: 'ds', title: 'Data structures', icon: 'boxes', blurb: 'Recursion, lists, stacks, queues, hash tables, trees, heaps and graphs, built in C.',
    take: [7], groups: [['Linear structures', 'm7-complexity'], ['Recursion', 'm7-rec-model'], ['Hashing', 'm7-hash'], ['Trees', 'm7-bintree'], ['Graphs', 'm7-graph-rep'],
      ['Bits and probabilistic structures', 'm7-bitset'], ['Advanced C', 'm7-structs'], ['Labs', 'm7-mactable']] },
  { id: 'compile', title: 'Compilation and linking', icon: 'hammer', blurb: 'hello.c → preprocessing → assembly → object file → ELF executable → process.',
    take: [4], groups: [['Source to object file', 'm4-tu'], ['Linking and executables', 'm4-linking'], ['Runtime and ABI', 'm4-start'], ['Build tools', 'm4-opt']] },
  { id: 'os', title: 'Linux and operating systems', icon: 'os', blurb: 'Boot, processes, scheduling, system calls, paging, files and containers.',
    take: [8], groups: [['Booting', 'm8-firmware'], ['Processes and scheduling', 'm8-privilege'], ['Memory', 'm8-paging'], ['Files and devices', 'm8-vfs'], ['Isolation', 'm8-perms']] },
  { id: 'syscalls', title: 'System calls', icon: 'swap', blurb: 'POSIX in C: files, fork and exec, pipes, signals, mmap, threads and epoll.',
    take: [9], groups: [['Files and processes', 'm9-fileio'], ['Inter-process communication', 'm9-pipes'], ['Threads and synchronization', 'm9-pthreads'], ['Event-driven I/O', 'm9-nonblock'], ['Labs', 'm9-minishell']] },
  { id: 'debug', title: 'Debugging and performance', icon: 'bug', blurb: 'Warnings, GDB, core dumps, Valgrind, sanitizers, strace, perf and eBPF.',
    take: [10], groups: [['Debugging', 'm10-warnings'], ['Tracing and profiling', 'm10-strace']] },
  { id: 'net', title: 'Networking and sockets', icon: 'network', blurb: 'Ethernet to TCP, byte order, checksums, switching, routing and socket programming in C.',
    take: [11], groups: [['Layers and frames', 'm11-layers'], ['Sockets and bytes', 'm11-sockets'], ['Switching and routing', 'm11-vlan'], ['Socket programming', 'm11-tcpudp']] },
  { id: 'kernel', title: 'Kernel programming', icon: 'box', blurb: 'Kernel modules, kernel memory, locking, character devices and the networking stack.',
    take: [12, 13], groups: [['Kernel basics', 'm12-arch'], ['Kernel memory and data', 'm12-kmalloc'], ['Concurrency and context', 'm12-locking'], ['Debugging and interfaces', 'm12-oops'],
      ['Packets in the kernel', 'm13-netsrc'], ['Network devices and paths', 'm13-netdev'], ['Forwarding and filtering', 'm13-bridge']] },
  { id: 'drivers', title: 'Device drivers', icon: 'plug', blurb: 'The device model, PCIe, MMIO registers, interrupts, DMA and descriptor rings.',
    take: [14], groups: [['The driver model', 'm14-model'], ['Talking to hardware', 'm14-pci'], ['Interrupts and data movement', 'm14-irq'], ['Network hardware', 'm14-phy']] },
  { id: 'hw', title: 'ASICs, hardware and SONiC', icon: 'server', blurb: 'Switch ASIC pipelines, TCAM, QoS and SAI, then SONiC from the CLI to the hardware tables.',
    take: [15, 16], groups: [['Switch hardware', 'm15-chips'], ['Lookup tables', 'm15-tables'], ['Traffic and the CPU', 'm15-qos'], ['The software interface', 'm15-sai'],
      ['SONiC architecture', 'm16-arch'], ['End-to-end traces', 'm16-trace-vlan']] },
];

const READY = readyLessons();
const byId = new Map(READY.map(l => [l.id, l]));

export const COURSES: Course[] = DEFS.map(d => {
  // a lesson named by id brings its parts ("<id>.1", "<id>.2", …) with it, straight after it
  const withParts = (id: string) => [byId.get(id)!, ...readyLessons().filter(l => l.id.startsWith(id + '.') && /^\d+$/.test(l.id.slice(id.length + 1)))];
  const lessons = d.take.flatMap(t => typeof t === 'number' ? MODULES.find(m => m.n === t)!.lessons.filter(l => l.status === 'ready') : withParts(t)).filter(Boolean);
  const starts = d.groups.map(([, first]) => lessons.findIndex(l => l.id === first));
  const groups = d.groups.map(([title], i) => ({ title, lessons: lessons.slice(starts[i], i + 1 < starts.length ? starts[i + 1] : lessons.length) }));
  return { id: d.id, title: d.title, icon: d.icon, blurb: d.blurb, groups, lessons };
});

const COURSE_OF = new Map(COURSES.flatMap(c => c.lessons.map(l => [l.id, c] as const)));
export const courseOf = (lessonId: string) => COURSE_OF.get(lessonId);
export const courseById = (id: string) => COURSES.find(c => c.id === id);
/** the whole curriculum in course order: previous/next lesson follow it */
export const COURSE_ORDER: CatalogLesson[] = COURSES.flatMap(c => c.lessons);
export function nextInCourses(id: string) { const i = COURSE_ORDER.findIndex(l => l.id === id); return i >= 0 ? COURSE_ORDER[i + 1] : undefined; }
export function prevInCourses(id: string) { const i = COURSE_ORDER.findIndex(l => l.id === id); return i > 0 ? COURSE_ORDER[i - 1] : undefined; }
export const groupOf = (lessonId: string) => courseOf(lessonId)?.groups.find(g => g.lessons.some(l => l.id === lessonId));
