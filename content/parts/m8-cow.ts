import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 8, status: 'ready' });

// m8-cow split into two parts: demand paging (memory assigned on first touch), then copy-on-write after fork.
export const parts: Lesson[] = [
  L({
    id: 'm8-cow.1', title: 'Demand paging',
    summary: 'Linux gives a mapping RAM one page at a time, at the first access to each page, through page faults.',
    prerequisites: ['m8-paging', 'm8-process'],
    intro: [
      'When a program calls mmap(), or malloc() for a large block, the kernel hands it no RAM. It only records a new VMA: "these addresses are valid, readable and writable". A VMA is a promise, not memory. **RAM arrives page by page, at the first access, through a page fault.** This is **demand paging**. Programs start fast, and memory reserved but never used costs nothing.',
      'Reads get a shortcut. **Anonymous memory** (heap, stack, not backed by a file) must read as zeros. So on a read fault the kernel maps one shared, read-only **zero page** instead of allocating a frame. Only the first write gives the page a private, zero-filled frame of its own.',
      'Programs load the same lazy way. The pages of an executable or library are read from the file, through the **page cache**, only when the code first touches them.',
      'Memory is promised before it exists, so Linux can promise more than it has: **overcommit**. If programs then touch it all and RAM plus swap runs out, the kernel\'s **OOM killer** picks a process to kill.',
    ],
    terms: [
      { term: 'Demand paging', meaning: 'Assigning physical pages only when they are first accessed, through page faults.' },
      { term: 'Anonymous memory', meaning: 'Memory not backed by a file (heap, stack, MAP_ANONYMOUS). Starts as zeros.' },
      { term: 'Zero page', meaning: 'One shared physical page of zeros, mapped read-only for reads of untouched anonymous memory.' },
      { term: 'Page cache', meaning: 'The kernel\'s cache of file contents in RAM, used by read(), write() and file mappings.' },
      { term: 'Overcommit', meaning: 'Promising more virtual memory than RAM + swap, on the bet that not all of it is touched.' },
      { term: 'OOM killer', meaning: 'The kernel code that kills a process when memory is exhausted.' },
    ],
    program: { realOnly: true, code: `#define _GNU_SOURCE
#include <stdio.h>
#include <unistd.h>
#include <sys/mman.h>
#include <sys/resource.h>

static long minor_faults(void) {   // page faults fixed without disk I/O, so far
    struct rusage ru;
    getrusage(RUSAGE_SELF, &ru);
    return ru.ru_minflt;
}

int main(void) {
    long page = sysconf(_SC_PAGESIZE), t0 = minor_faults();
    int pages = 64, sum = 0;
    char *buf = mmap(NULL, (size_t)pages * page, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (buf == MAP_FAILED) { perror("mmap"); return 1; }
    long t1 = minor_faults();
    for (int i = 0; i < pages; i++) sum += buf[(long)i * page];   // read: map the zero page
    long t2 = minor_faults();
    for (int i = 0; i < pages; i++) buf[(long)i * page] = 'x';    // write: a private frame each
    long t3 = minor_faults();
    printf("mmap of %d pages added fewer than %d faults: %s\\n", pages, pages, t1 - t0 < pages ? "yes" : "no");
    printf("reading them: every byte was 0: %s\\n", sum == 0 ? "yes" : "no");
    printf("reading them added at least %d faults: %s\\n", pages, t2 - t1 >= pages ? "yes" : "no");
    printf("writing them added at least %d faults: %s\\n", pages, t3 - t2 >= pages ? "yes" : "no");
    return munmap(buf, (size_t)pages * page);
}
`, note: 'Runs for real. mmap() itself adds no per-page faults: it only creates the VMA. Reading each page faults once (the kernel maps the zero page) and every byte read is 0. Writing each page faults again, because the zero page is read-only and the write needs a private frame. Exact counts can differ between machines, so the program prints comparisons; it prints four yes lines on the course machine and in the sandbox.' },
    internals: [
      '**Read fault.** A read of an untouched private anonymous page installs a read-only entry pointing at the zero page.',
      '**Write fault.** A later write finds that entry present but read-only in a writable VMA. The kernel allocates a zeroed frame, points the entry at it and makes it writable. That is why each page in the program faulted twice: once to read, once to write.',
      '**Resident memory.** The zero page explains a surprise: reading every page of a huge untouched block does not raise the process\'s resident memory (VmRSS in /proc/self/status). All those pages map the same frame.',
      '**Overcommit policy (optional).** The overcommit policy is in `/proc/sys/vm/overcommit_memory`: 0 (heuristic, the default and the value on the course machine) refuses only obviously impossible requests, 1 always says yes, 2 enforces a strict limit (swap plus a ratio of RAM). Under policy 0 a malloc() can succeed and the process can still be killed later, when it touches the memory and none is left.',
    ],
    experiments: [
      'Example 1: `char *p = malloc(1 << 30);` succeeds, and the process\'s resident memory barely changes. glibc serves such a big request with mmap(), which only creates a VMA. Frames come later, one per page touched.',
      'Example 2: `int sum = buf[0];` on a fresh anonymous mapping reads 0. The read faults and the kernel maps the shared zero page. No new frame is used.',
      'Example 3: starting a program does not read the whole executable. Its code pages are mapped from the file and read through the page cache on first execution. That is a major fault if the file is not cached yet, a minor fault if it is.',
      'In the program, remove the read loop. The write loop still adds at least 64 faults: each write now gets its zeroed frame directly.',
    ],
    debug: {
      brief: 'A service calls malloc() for 8 GiB at start-up "to make sure the memory is there", and logs "memory reserved" when malloc returns non-NULL. Hours later, under load, the kernel\'s OOM killer kills it. The team says the check proved the memory was available. What is wrong with that reasoning?',
      hint: 'What does a successful malloc of a huge block actually create?',
      rootCause: 'A successful malloc() of a large block only creates a VMA: with demand paging and the default overcommit policy, no frames are assigned until pages are touched. The success says nothing about free RAM later. When the service finally touched the pages and RAM plus swap ran out, the OOM killer chose it.',
      fix: 'Touch the memory at start-up (write every page, or mmap with MAP_POPULATE) so frames are assigned up front, and lock it with mlock() if it must stay resident; or size the service for the RAM really available. With overcommit_memory set to 2 the kernel refuses requests it cannot back.',
    },
    quiz: [
      { q: 'A program mallocs 1 GiB and never touches it. How much RAM does that use?', options: ['1 GiB', 'Almost none: only bookkeeping, no frames until pages are touched', '512 MiB', 'It fails unless 1 GiB is free'], answer: 1, explain: 'Demand paging: the VMA exists, frames do not.' },
      { q: 'A program reads an untouched page of an anonymous mapping. What does it get, and what does the kernel map?', options: ['Zeros; the shared read-only zero page', 'Leftover data from another process', 'Zeros; a new private frame', 'Nothing: SIGSEGV'], answer: 0, explain: 'A read only needs zeros, so the shared zero page is enough. A private frame waits for the first write.' },
      { q: 'In the program, why does writing a page that was already read cause another fault?', options: ['The zero page is mapped read-only, so the write needs a private frame', 'getrusage counts every write', 'The TLB was flushed', 'Writes are always major faults'], answer: 0, explain: 'The write finds a present but read-only entry in a writable VMA, and the kernel replaces it with a private zeroed frame.' },
      { q: 'What does the OOM killer do?', options: ['Kills a process when memory is exhausted', 'Refuses malloc calls that are too large', 'Frees the page cache', 'Compresses idle pages'], answer: 0, explain: 'With overcommit, memory can run out after allocation succeeded; the kernel then picks a process to kill.' },
    ],
    practical: { task: 'In the program\'s pattern (read every page, then write every page), how many page faults does each untouched page take?', accept: ['2', 'two'], hint: 'One for the read, one for the write.', explain: 'The read maps the zero page (one fault); the write replaces it with a private frame (a second fault).' },
  }),

  L({
    id: 'm8-cow.2', title: 'Copy on write',
    summary: 'After fork() parent and child share every page read-only. A page is copied only when one of them writes to it.',
    prerequisites: ['m8-cow.1'],
    intro: [
      'fork() makes a child that is a copy of the parent, but it does not copy memory. The child gets a copy of the parent\'s page tables, so both processes map the same frames. For private writable memory, the kernel marks the entries **read-only in both processes**. Reads run at full speed.',
      'When either process writes, the CPU raises a fault: the entry is read-only, but the VMA allows writes. The kernel sees that the page is **copy-on-write (COW)**. It copies the 4096 bytes to a new frame, points the writer\'s entry at the copy and makes it writable. **Share until someone writes; then copy that one page.** From then on each side has its own page, and the child\'s writes are invisible to the parent.',
      'The kernel copies only if the frame\'s **map count** is greater than one. If the writer is the last one mapping it, the entry is simply made writable again. COW applies to private mappings; with MAP_PRIVATE / MAP_SHARED you choose between a private copy on write and one page that everyone sees.',
      'Most forks are followed by exec(), which throws the whole address space away. With COW almost nothing was copied for nothing, and vfork / posix_spawn skip even the page-table copy. The program below fills 100 pages with P, forks, and lets the child write C into each page. Every write costs a COW fault, and the parent still sees P.',
    ],
    terms: [
      { term: 'Copy-on-write (COW)', meaning: 'Sharing a page read-only between mappings and copying it only when one of them writes.' },
      { term: 'MAP_PRIVATE / MAP_SHARED', meaning: 'Private mappings get COW copies on write; shared mappings write into the one page that everyone sees.' },
      { term: 'Map count', meaning: 'How many page-table entries map a frame. COW copies only if it is greater than one.' },
      { term: 'vfork / posix_spawn', meaning: 'Ways to start a program without even copying page tables.' },
    ],
    lab: { id: 'm8-paging', props: { mode: 'cow' }, caption: 'Write a heap page in the parent, fork, then read and write the page in the child and in the parent. Watch the page-table entries turn read-only in both processes, the frame\'s mapping count, and the moment a copy is made or avoided.' },
    program: { realOnly: true, code: `#define _GNU_SOURCE
#include <stdio.h>
#include <unistd.h>
#include <sys/mman.h>
#include <sys/resource.h>
#include <sys/wait.h>

static long minor_faults(void) {   // page faults fixed without disk I/O, so far
    struct rusage ru;
    getrusage(RUSAGE_SELF, &ru);
    return ru.ru_minflt;
}

int main(void) {
    long page = sysconf(_SC_PAGESIZE);
    int pages = 100;
    char *buf = mmap(NULL, (size_t)pages * page, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (buf == MAP_FAILED) { perror("mmap"); return 1; }
    for (int i = 0; i < pages; i++) buf[(long)i * page] = 'P';      // parent fills every page
    pid_t pid = fork();                     // child gets copies of the page tables, not the pages
    if (pid == 0) {
        long t0 = minor_faults();
        for (int i = 0; i < pages; i++) buf[(long)i * page] = 'C';  // write: copy-on-write fault
        printf("child wrote %d pages, at least %d faults: %s\\n", pages, pages,
               minor_faults() - t0 >= pages ? "yes" : "no");
        printf("child sees buf[0] = %c\\n", buf[0]);
        fflush(stdout);
        _exit(0);
    }
    waitpid(pid, NULL, 0);
    printf("parent sees buf[0] = %c\\n", buf[0]);
    return munmap(buf, (size_t)pages * page);
}
`, note: 'Runs for real (the step view follows the parent; the child counts its own faults with getrusage). The child\'s writes fault once per page, because every entry was made read-only at fork. The child then sees C, while the parent\'s page was never changed and still holds P. On the course machine and in the sandbox: yes, C, P.' },
    internals: [
      '**Fork.** copy_page_range() walks the parent\'s VMAs. For a private writable VMA with pages present, it copies each entry to the child and clears the write bit in BOTH entries, raising the page\'s map count. So the child\'s reads find present entries and cost no faults. With the parent lesson\'s program, reading the 100 pages in the child measured 0 faults on the course machine and in the sandbox.',
      '**Write fault.** A write to a present, read-only entry in a writable VMA reaches do_wp_page(). If this process is the only one still mapping the page (the other side already copied it or exited), it just makes the entry writable again.',
      '**Copy.** Otherwise it allocates a frame, copies the 4096 bytes, installs the copy writable and drops one reference to the original.',
      '**Shared mappings (optional).** With MAP_SHARED instead of MAP_PRIVATE there is no COW: the child\'s writes go into the page the parent reads, and a test run on the course machine printed "parent sees buf[0] = C". Shared anonymous memory created before fork is one way for related processes to communicate; pipes and sockets are others.',
    ],
    experiments: [
      'Example 1: `int x = 1;` then fork(), and the child does `x = 2;`. The child\'s write faults and gets its own copy of the page. The child sees x = 2; the parent still sees x = 1.',
      'Example 2: after fork the child only reads the 100 pages. No faults and no copies: the entries were copied read-only at fork, and reading is allowed.',
      'Example 3: after the child has exited, the parent writes its 100 pages. Each write faults once, because the entries are still read-only. But nothing is copied: each page now has a single mapping, so the kernel just makes the entry writable again.',
      'In the program, make the child write only every second page and predict the fault count.',
      'Change MAP_PRIVATE to MAP_SHARED and compare what the parent prints.',
    ],
    debug: {
      brief: 'A program declares a global `int result = 0;` and calls fork(). The child sets `result = 6 * 7;`, prints it and calls _exit(0); the parent calls waitpid() and then prints result. The child prints `child: result = 42`, the parent prints `parent: result = 0` (tested with gcc on the course machine). Why does the parent not see 42?',
      hint: 'After fork, is result one variable or two?',
      rootCause: 'After fork the child has its own copy of the address space. Both copies of result start on the same physical page, but the child\'s write triggers copy-on-write: the child gets a private copy of the page, and the parent\'s page is never touched. Processes do not share ordinary memory.',
      fix: 'Pass the result through something shared: the exit status for a small number (_exit(42), then WEXITSTATUS), a pipe, or memory mapped with MAP_SHARED | MAP_ANONYMOUS before the fork.',
    },
    quiz: [
      { q: 'Right after fork, the child reads 100 pages that the parent had written. How many page faults does the child take?', options: ['0', '1', '100', '200'], answer: 0, explain: 'The entries were copied (read-only) at fork, so reads find present mappings. Measured: 0.' },
      { q: 'The child then writes those 100 pages. How many copy-on-write faults?', options: ['0', '1', '100', '200'], answer: 2, explain: 'Each first write to a COW page faults once and copies that page.' },
      { q: 'Why is fork() followed by exec() cheap despite "copying" the process?', options: ['exec runs first', 'Only page tables are copied; pages are shared COW and are discarded by exec before most are ever written', 'The kernel detects exec in advance', 'It is not cheap'], answer: 1, explain: 'Few or no pages are copied between fork and exec.' },
      { q: 'With a MAP_SHARED anonymous mapping created before fork, the child writes C to buf[0]. What does the parent then read?', options: ['C', 'P', '0', 'It is undefined'], answer: 0, explain: 'Shared mappings are not copy-on-write: both processes map the one page.' },
    ],
    practical: { task: 'If the child wrote only to every second page of the 100, how many copy-on-write faults would that take?', accept: ['50'], hint: 'One fault per page written.', explain: 'Pages 0, 2, 4 … 98: 50 pages, 50 COW faults.' },
  }),
];
