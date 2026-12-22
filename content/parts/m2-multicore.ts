import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 2, status: 'ready' });

// m2-multicore split into two one-idea parts. The parent has no lab, so each part uses a small C model.
// Architecture comes before the C course: each program note says the C does not need to be read yet.
export const parts: Lesson[] = [
  L({
    id: 'm2-multicore.1', title: 'Multiple cores',
    summary: 'A multicore chip has several complete processors sharing one memory. Each has private caches, and those can hold stale copies.',
    prerequisites: ['m2-cache'],
    intro: [
      'Clock frequencies stopped rising quickly in the mid-2000s because of power and heat, so chips got more cores instead. A **core** is a complete processor (fetch, decode, execute, registers, L1 cache) on the same chip as the others. **Each core runs its own stream of instructions.**',
      'With **SMT** (simultaneous multithreading; Intel calls it **Hyper-Threading**), one core can also run two hardware threads that share its execution units. The operating system then sees two logical CPUs per core; each **logical CPU** is something it can schedule work on.',
      'All cores share main memory, but each has its own L1 and usually its own L2: a **private cache**. The L3 is typically a **shared cache**. Core counts and cache sizes vary from chip to chip. On Linux, `nproc` prints the number of logical CPUs the system can use.',
      'Private caches create a problem. Say core 0 and core 1 both cache the same memory location, and core 0 changes its copy. Core 1 now holds a **stale copy**: an old value. Unless the hardware acts, core 1 keeps reading the old value from its own cache.',
    ],
    terms: [
      { term: 'Core', meaning: 'A complete processor (fetch, decode, execute, registers, L1) on a multicore chip.' },
      { term: 'SMT / Hyper-Threading', meaning: 'One core running two (or more) hardware threads that share its resources.' },
      { term: 'Logical CPU', meaning: 'What the operating system schedules on: one core, or one hardware thread of a core with SMT.' },
      { term: 'Private / shared cache', meaning: 'A cache used by one core only / by several cores.' },
      { term: 'Stale copy', meaning: 'A cached copy that no longer matches the latest value written.' },
    ],
    program: {
      code: `#include <stdio.h>\n\n// Model: one memory location x and two private caches, with NO coherence.\nint memory = 0;\nint cache0, cache1;\nint valid0 = 0, valid1 = 0;\n\nint main(void) {\n    cache0 = memory; valid0 = 1;              // core 0 reads x: copy into its cache\n    cache1 = memory; valid1 = 1;              // core 1 reads x: copy into its cache\n    cache0 = 5;                               // core 0 writes x = 5 in its own cache\n    int seen = valid1 ? cache1 : memory;      // core 1 reads x again: hit in its cache\n    printf("core 0 wrote 5, core 1 reads %d\\n", seen);\n    return 0;\n}\n`,
      note: 'You do not need to read the C yet: run it and read the one output line. Both cores copy x (0) into their own cache. Core 0 then writes 5 into its copy only. Core 1 finds a copy in its own cache and uses it, so it reads the stale value 0. Real multicore chips prevent this; the next part shows how.',
    },
    internals: [
      '**Per core.** Each core has its own fetch, decode and execute hardware, its own registers and its own L1 caches (one for instructions, one for data). Two cores really run two instruction streams at the same moment.',
      '**Per SMT thread.** Two SMT threads on one core take turns on, and share, the same execution units, so they usually do not double the speed.',
      '**Per program.** A single stream of instructions runs on one core at a time. A program gets faster from more cores only if its work is split into several threads or processes that the operating system can place on different cores.',
      '**Per socket (optional).** On servers with several processor chips (sockets), each chip has memory attached to it, and memory attached to the other chip takes longer to reach. This is called NUMA (non-uniform memory access).',
    ],
    experiments: [
      'Example 1: A chip with 4 cores and 2 SMT threads per core shows 8 logical CPUs. The operating system can run 8 threads at once, but only 4 sets of execution hardware exist.',
      'Example 2: A program that does all its work in one thread takes the same time on a 4-core and an 8-core machine of the same design. It uses one core either way.',
      'Example 3: Core 0 and core 1 each cache x = 0. Core 0 writes x = 7 into its cache. Without any extra mechanism, core 1 keeps reading 0 from its own copy until that copy happens to be evicted.',
    ],
    debug: {
      brief: 'A program that does all its work in one thread runs no faster on a new 16-core machine than on the old 4-core machine of the same design. Is the new machine faulty?',
      hint: 'How many instruction streams does the program have, and how many cores can one stream use at once?',
      rootCause: 'The machine is fine. One thread is one stream of instructions, and it runs on one core at a time. Extra cores help only when there is other work to run on them at the same time.',
      fix: 'Split the work into several threads or processes (covered much later, in the threads module), or run several independent programs at once.',
    },
    quiz: [
      { q: 'What is a core?', options: ['A complete processor on a chip that runs its own instruction stream', 'A level of the cache', 'One stage of a pipeline', 'A memory chip'], answer: 0, explain: 'Each core has its own fetch, decode, execute, registers and L1.' },
      { q: 'A chip has 6 cores with 2 SMT threads each. How many logical CPUs does the operating system see?', options: ['12', '6', '2', '8'], answer: 0, explain: '6 × 2 = 12 hardware threads.' },
      { q: 'Which caches are usually private to each core?', options: ['L1 (and usually L2)', 'Only L3', 'None: all caches are shared', 'Main memory'], answer: 0, explain: 'The L3 is typically the shared level.' },
      { q: 'Core 0 and core 1 both cache x. Core 0 writes its copy. Without any coherence mechanism, what can core 1 read?', options: ['The old value from its own stale copy', 'Always the new value', 'Nothing: the program stops', 'A mix of old and new bits'], answer: 0, explain: 'Its own cache still holds the old copy, and a hit returns it.' },
    ],
    practical: { task: 'A chip has 8 cores and SMT with 2 threads per core. How many logical CPUs does Linux report? (number)', accept: ['16', 'sixteen'], hint: 'Cores × threads per core.', explain: '8 × 2 = 16 logical CPUs.' },
  }),

  L({
    id: 'm2-multicore.2', title: 'Coherence',
    summary: 'Cache coherence keeps every core\'s copy of a line consistent. MESI invalidates other copies before a write; false sharing is the price.',
    prerequisites: ['m2-multicore.1'],
    intro: [
      '**Cache coherence** is the hardware guarantee that stale copies cannot be observed: for each memory location, all cores see one consistent order of writes. It works on whole cache lines, not single variables.',
      'The classic protocol is **MESI**. Each cached line is in one of four states. **M**odified: only this cache has it, and it has been changed (it is dirty). **E**xclusive: only this cache has it, unchanged. **S**hared: several caches may have clean copies. **I**nvalid: not usable. Before a core writes a line, it must **invalidate** every other copy. **A core writes only a line it holds alone (E or M).**',
      'A write to a line the core does not hold fetches it and invalidates other copies in one step: a **read-for-ownership** (RFO). Caches hear about each other by **snooping** on a shared interconnect or through a **directory**.',
      'The cost shows up when two cores keep writing **different** variables that sit in the **same** 64-byte line. Each write invalidates the other core\'s copy, and the line bounces between them like a ball in a rally. This is **false sharing**.',
    ],
    terms: [
      { term: 'Cache coherence', meaning: 'Keeping all cached copies of a memory location consistent across cores.' },
      { term: 'MESI', meaning: 'Coherence protocol with line states Modified, Exclusive, Shared, Invalid.' },
      { term: 'Invalidate', meaning: 'A message telling other caches to drop their copy of a line.' },
      { term: 'Read-for-ownership (RFO)', meaning: 'A write miss: fetch the line and invalidate all other copies in one step.' },
      { term: 'Snooping / directory', meaning: 'Caches watch a shared interconnect / a table records which caches hold each line.' },
      { term: 'False sharing', meaning: 'Cores writing different variables in one cache line, forcing the line to bounce between them.' },
    ],
    program: {
      code: `#include <stdio.h>\n\n// MESI model: one cache line, two cores. States: I, S, E, M.\nchar st[2] = {'I', 'I'};\n\nvoid show(const char *what) { printf("%-30s core0=%c core1=%c\\n", what, st[0], st[1]); }\n\nvoid cpu_read(int c) {\n    int o = 1 - c;                              // the other core\n    if (st[c] != 'I') return;                   // hit: no change\n    if (st[o] == 'I') st[c] = 'E';              // nobody else has it\n    else { st[c] = 'S'; st[o] = 'S'; }          // share it (an M copy is written back first)\n}\n\nvoid cpu_write(int c) { st[1 - c] = 'I'; st[c] = 'M'; }   // invalidate the other copy, then own it\n\nint main(void) {\n    cpu_read(0);  show("core 0 reads");\n    cpu_write(0); show("core 0 writes (E->M, silent)");\n    cpu_read(1);  show("core 1 reads (write-back)");\n    cpu_write(1); show("core 1 writes (invalidate)");\n    cpu_write(0); show("core 0 writes (RFO)");\n    return 0;\n}\n`,
      note: 'You do not need to read the C yet: run it and follow the two state letters on each line. After every operation at most one core holds the line in M or E, and never while the other has a valid copy. Each write by one core turns the other core\'s copy into I.',
    },
    internals: [
      '**Track.** Caches learn what the others do either by **snooping** (watching requests on a shared interconnect) or through a **directory** that records which cores hold each line. The E state is an optimisation: a core that read a line nobody else has can later write it with no message at all (E → M silently).',
      '**Supply.** When a core reads a line another core holds in M, that core supplies the dirty data (and it is written back), and both copies become S. Real CPUs use extended protocols: Intel uses MESIF and AMD uses MOESI, which add states to share data more efficiently.',
      '**Order (optional).** Coherence is about one location at a time. The order in which writes to different locations become visible to other cores is a separate set of rules, the **memory consistency model**; x86-64 and ARM64 have different ones. Programs that share data between threads must use locks or atomic operations, which the C and threads modules cover. False sharing is avoided by placing data written by different threads in different 64-byte lines.',
    ],
    experiments: [
      'Example 1: Core 0 reads a line nobody has: it gets it in E. Core 0 then writes it: E → M with no message, because no other copy exists.',
      'Example 2: Core 0 holds a line in M. Core 1 reads it: core 0 supplies the dirty data (and it is written back), and both copies become S.',
      'Example 3: Core 0 and core 1 hold a line in S. Core 1 writes: it sends an invalidate, core 0\'s copy becomes I, core 1\'s becomes M. If core 0 then writes a different variable in the same line, the line must come back to core 0. That is false sharing.',
      'The program ends with core0=M and core1=I. Predict both states if core 1 then reads the line, and say which core supplies the data.',
    ],
    debug: {
      brief: 'In this MESI model, after core 0 writes, the states are core0=M and core1=S: one dirty copy and one "valid" copy with old data. You do not need to read the C yet: run it and find which step forgot something.',
      code: `#include <stdio.h>\n\nchar st[2] = {'I', 'I'};\n\nvoid cpu_read(int c) {\n    int o = 1 - c;\n    if (st[c] != 'I') return;\n    if (st[o] == 'I') st[c] = 'E';\n    else { st[c] = 'S'; st[o] = 'S'; }\n}\n\nvoid cpu_write(int c) {\n    st[c] = 'M';                    // BUG\n}\n\nint main(void) {\n    cpu_read(0);\n    cpu_read(1);\n    cpu_write(0);\n    printf("core0=%c core1=%c\\n", st[0], st[1]);\n    return 0;\n}\n`,
      hint: 'What must happen to every other copy before a core may write a line?',
      rootCause: 'cpu_write moves the writer to M but leaves the other core\'s copy in S. Core 1 would keep reading old data from a copy it believes is valid: exactly the stale-copy problem of the previous part. MESI never allows M in one cache while another cache holds the line in S.',
      fix: 'Invalidate the other copy first: st[1 - c] = \'I\'; then st[c] = \'M\';',
    },
    quiz: [
      { q: 'A line is in state E in core 0\'s cache. Core 0 writes it. What happens?', options: ['It becomes M with no message to other cores', 'An invalidate is broadcast', 'It becomes S', 'It is written to memory immediately'], answer: 0, explain: 'E means no other cache has it, so the write needs no communication.' },
      { q: 'Core 1 reads a line that core 0 holds in M. What are the states afterwards (MESI)?', options: ['Both S, after core 0 supplies the dirty data', 'Core 0 M, core 1 I', 'Both M', 'Core 0 I, core 1 E'], answer: 0, explain: 'The dirty data is shared and both copies are now clean.' },
      { q: 'Two threads update two different counters that sit in the same 64-byte line. What is the effect called?', options: ['False sharing', 'A compulsory miss', 'A misprediction', 'A page fault'], answer: 0, explain: 'The variables are different, but the line is shared, so it bounces between the cores.' },
      { q: 'Before a core writes a line in MESI, what happens to the copies in other caches?', options: ['They are invalidated', 'They are updated to S', 'Nothing', 'They are written to disk'], answer: 0, explain: 'A core may write only a line it holds alone, in E or M.' },
    ],
    practical: { task: 'Which MESI state means "only this cache has the line, and it has been modified"? (one letter)', accept: ['m', 'modified'], hint: 'Dirty and exclusive.', explain: 'M = Modified.' },
  }),
];
