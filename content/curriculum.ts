// The complete 16-module curriculum. Built lessons come from module files; everything else is
// listed as PLANNED with its target stage, and is never shown as complete or as having content.
import { Lesson, ModuleDef } from '../lib/lesson-types';
import { module1 } from './module1';
import { module3 } from './module3';
import { module3b } from './module3b';
import { module7a } from './module7a';
import { module7rec } from './module7rec';
import { module7b } from './module7b';
import { module7c } from './module7c';

interface Plan { n: number; title: string; stage: number; blurb: string; topics: string[] }

const PLANS: Plan[] = [
  { n: 1, title: 'Binary and digital fundamentals', stage: 1, blurb: 'Bits, number systems, two\'s complement, encodings, logic gates and bit masks.', topics: [] },
  { n: 2, title: 'Digital electronics and computer architecture', stage: 2, blurb: 'From transistors to a CPU executing instructions.', topics: ['Transistors and logic circuits', 'Half adders and full adders', 'Multiplexers and decoders', 'Latches, flip-flops and registers', 'Clock signals', 'CPU architecture: ALU, control unit, program counter, stack pointer', 'General-purpose registers, flags and the instruction register', 'RAM, ROM, SRAM and DRAM', 'Memory addressing; address, data and control buses', 'Fetch, decode and execute cycle', 'Machine instructions and assembly language', 'x86-64 and ARM64 architecture', 'CPU caches, cache lines and cache misses', 'Pipelines and branch prediction', 'Multicore processors and cache coherence', 'MMU, TLB and hardware memory protection', 'Memory-mapped I/O'] },
  { n: 3, title: 'C programming from absolute beginner', stage: 2, blurb: 'Every language construct, each with a stepped program. Lessons that use structs, unions, enums and floating point run for real (gcc + gdb in a sandbox).', topics: ['Escape sequences and literals in depth'] },
  { n: 4, title: 'Compilation, linking and executable internals', stage: 3, blurb: 'hello.c → hello.i → hello.s → hello.o → ELF → process.', topics: ['Translation units', 'Preprocessing, macros and include guards', 'Conditional compilation', 'Compilation to assembly', 'Assembling and object files', 'Static and dynamic linking', 'Static (.a) and shared (.so) libraries', 'ELF sections and segments', 'Symbol tables and relocation', 'Dynamic loader, GOT and PLT', '_start, C runtime initialization and main()', 'ABI and calling conventions', 'Compiler optimization levels', 'Cross-compilation', 'Make, Makefiles and CMake', 'Lab: gcc -E/-S/-c, objdump, readelf, nm, ldd, file, size'] },
  { n: 5, title: 'Memory, pointers and allocation', stage: 3, blurb: 'Addresses, pointers, the process memory map and the heap.', topics: ['Memory cells and addresses', 'Virtual vs physical memory', 'Address-of and dereference operators', 'Pointer declarations and initialization', 'Pointer arithmetic', 'void, NULL, double and triple pointers', 'Arrays and pointers', 'String and structure pointers', 'Function pointers', 'Passing pointers to functions', 'Text, rodata, data, BSS, heap and stack', 'Stack frames and return addresses', 'Alignment and padding', 'Object representation and strict aliasing', 'Object lifetime and ownership', 'malloc, calloc, realloc and free', 'Leaks, dangling pointers, double free and use-after-free', 'Buffer overflows and stack overflow', 'Allocator internals'] },
  { n: 6, title: 'C libraries and internal implementations', stage: 3, blurb: 'The standard library, function by function, with from-scratch implementations.', topics: ['stdio.h', 'stdlib.h', 'string.h', 'stdint.h, stddef.h, stdbool.h', 'limits.h and float.h', 'math.h', 'ctype.h', 'errno.h and assert.h', 'stdarg.h', 'time.h and signal.h', 'stdatomic.h', 'inttypes.h, wchar.h, locale.h, setjmp.h', 'Implementing strlen, strcpy, strcmp', 'Implementing memcpy, memmove, memset', 'Implementing atoi and basic formatted output', 'Sorting and searching', 'A simplified memory allocator', 'Tracing printf down to write()', 'Tracing malloc down to brk()/mmap()'] },
  { n: 7, title: 'Recursion, data structures and advanced C', stage: 3, blurb: 'Recursion in every pattern, then every core data structure — arrays to graphs — built in C and visualized step by step.', topics: ['Nested and packed structures', 'Function pointers, callbacks and dispatch tables', 'Generic APIs and variadic functions', 'Intrusive data structures, offsetof and container_of', 'State machines', 'Reference counting', 'Modular architecture, API design and error handling', 'Lab: MAC address table in C', 'Lab: routing table using a trie', 'Lab: packet queue and interface state machine'] },
  { n: 8, title: 'Operating system internals', stage: 3, blurb: 'Boot, processes, scheduling, virtual memory and files.', topics: ['BIOS, UEFI and bootloaders', 'Linux boot and kernel initialization', 'User space vs kernel space and privilege levels', 'Processes, PIDs, states and threads', 'Process descriptors', 'Scheduling and context switching', 'CPU affinity', 'System calls, interrupts, exceptions and traps', 'Page tables, paging and page faults', 'Demand paging and copy-on-write', 'File descriptors, filesystems and the VFS', 'Device files, /proc, /sys and /dev', 'Permissions and capabilities', 'Namespaces, cgroups and containers', 'Virtual machines'] },
  { n: 9, title: 'Linux system programming', stage: 3, blurb: 'POSIX APIs, processes, IPC, threads and event-driven I/O.', topics: ['open, read, write, close and file offsets', 'fork, exec, wait and exit', 'dup and dup2', 'Pipes and named pipes', 'Shared memory and message queues', 'Signals and signal handlers', 'mmap and munmap', 'ioctl and fcntl', 'POSIX threads', 'Mutexes, semaphores and condition variables', 'Spinlocks and atomics', 'Race conditions and deadlocks', 'Memory ordering and barriers', 'Blocking and non-blocking I/O', 'select, poll and epoll', 'Unix domain sockets', 'Netlink and D-Bus', 'Lab: mini shell', 'Lab: event-driven server'] },
  { n: 10, title: 'Debugging and performance engineering', stage: 3, blurb: 'GDB, sanitizers, tracing and profiling — integrated across all modules.', topics: ['Compiler warnings and debug symbols', 'GDB: breakpoints, watchpoints, stepping, backtrace', 'Registers, memory and disassembly in GDB', 'Core dumps and segmentation faults', 'Valgrind', 'AddressSanitizer, UBSan and ThreadSanitizer', 'strace and ltrace', 'perf, ftrace and tracepoints', 'eBPF and bpftrace', 'CPU, memory and cache profiling', 'Lab: debugging multi-file programs'] },
  { n: 11, title: 'Networking fundamentals and C socket programming', stage: 4, blurb: 'Packets from the wire to sockets, with an interactive packet builder.', topics: ['OSI and TCP/IP models', 'Ethernet frames, MAC addresses and EtherType', 'IPv4, IPv6 and subnet masks', 'ARP and neighbor discovery', 'ICMP, TCP and UDP', 'Ports and sockets', 'Network byte order: htons, htonl, ntohs, ntohl', 'Checksums', 'Packet serialization and parsing', 'VLAN tagging', 'L2 switching and MAC tables', 'L3 routing and longest prefix match', 'OSPF and BGP', 'VXLAN and sFlow', 'TCP and UDP client/server programming', 'Raw sockets and AF_PACKET', 'libpcap and packet capture', 'XDP, AF_XDP and DPDK fundamentals'] },
  { n: 12, title: 'Linux kernel programming', stage: 5, blurb: 'Kernel modules in disposable VMs, from hello world to a character device.', topics: ['Kernel architecture and source organization', 'Kernel configuration and compilation', 'Loadable modules: insmod, modprobe, rmmod, lsmod', 'module_init, module_exit and printk', 'Kernel symbols and EXPORT_SYMBOL', 'kmalloc, kzalloc, vmalloc, kfree and GFP flags', 'Page, slab and SLUB allocation', 'copy_to_user and copy_from_user', 'Kernel linked lists', 'Spinlocks, mutexes, atomics and RCU', 'Process vs interrupt context', 'Kernel threads, timers and workqueues', 'Oops and panic', 'procfs, sysfs and debugfs', 'Character devices and file operations'] },
  { n: 13, title: 'Linux networking kernel internals', stage: 5, blurb: 'sk_buff, net_device and the packet RX/TX paths.', topics: ['Networking source structure', 'struct sk_buff, headroom and tailroom', 'skb_push, skb_pull and skb_put', 'Nonlinear and fragmented buffers', 'struct net_device and net_device_ops', 'Packet receive path and NAPI', 'Packet transmit path', 'Network softirqs', 'Linux bridge and FDB', 'VLAN processing', 'Neighbor subsystem, routing and FIB', 'Netfilter', 'Traffic control and qdiscs', 'Network namespaces', 'Generic Netlink and psample', 'GRO, GSO, TSO and checksum offload'] },
  { n: 14, title: 'Device drivers and hardware communication', stage: 6, blurb: 'Registers, interrupts, DMA and descriptor rings — simulated safely.', topics: ['Drivers vs modules; the Linux device model', 'Discovery, binding, probe and remove', 'Character, block and network devices', 'Platform drivers', 'PCI, PCIe, configuration space and BARs', 'MMIO, port I/O, ioremap, readl and writel', 'Register bit masking', 'Interrupts, IRQ handlers, MSI and MSI-X', 'DMA, DMA mapping and IOMMU', 'Descriptor rings and RX/TX queues', 'Hardware synchronization and barriers', 'Firmware, PHY, MAC and MDIO', 'ethtool', 'GPIO, I2C, SPI and UART'] },
  { n: 15, title: 'ASIC and network switch hardware', stage: 6, blurb: 'Inside a switch ASIC: parsers, tables, TCAM, queues and CPU traps.', topics: ['CPU vs ASIC vs FPGA vs NPU', 'Switch ASIC architecture', 'Control plane vs data plane', 'Ingress and egress pipelines', 'Packet parser and match-action', 'SRAM and TCAM lookup tables', 'MAC learning and FDB', 'VLAN membership and tagging', 'L3 route and next-hop tables', 'ACLs and policers', 'Buffers, queues, scheduling and QoS', 'CPU traps, CPU codes and CoPP', 'Packet sampling, sFlow and counters', 'ASIC SDK, HAL and SAI', 'Host interfaces and ASIC kernel modules', 'Lab: interactive switch ASIC simulator'] },
  { n: 16, title: 'SONiC end-to-end architecture', stage: 6, blurb: 'From the CLI through Redis databases and SAI to hardware tables.', topics: ['SONiC architecture and containers', 'Management framework: CLI, RESTCONF, gNMI', 'YANG and translib', 'Redis: CONFIG_DB, APPL_DB, STATE_DB, ASIC_DB, COUNTERS_DB', 'SWSS and manager daemons', 'orchagent', 'syncd, SAI Redis and vendor SAI', 'SDK, kernel drivers and host interfaces', 'Trace: VLAN creation and membership', 'Trace: interface IP and static routes', 'Trace: neighbors, ACLs, sFlow and CoPP', 'SONiC VS vs physical ASIC forwarding'] },
];

const BUILT: Record<number, Lesson[]> = { 1: module1, 3: [...module3, ...module3b], 7: [...module7a, ...module7rec, ...module7b, ...module7c] };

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
