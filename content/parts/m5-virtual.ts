import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 5, status: 'ready' });

// m5-virtual split into two one-idea parts: what a virtual address is, and what backs it in RAM.
// Both programs use fork or /proc, which the simulator cannot run, so they are real-gcc programs.
export const parts: Lesson[] = [
  L({
    id: 'm5-virtual.1', title: 'Virtual addresses',
    summary: 'Every process has its own virtual address space, so the same address in two processes can name two different objects.',
    prerequisites: ['m5-addresses'],
    intro: [
      'The addresses a program uses are **virtual addresses**. They are not positions in the RAM chips. Each running program, a **process**, gets its own **virtual address space**: its own private row of numbered bytes, from 0 up to about 0x7fffffffffff for user programs on x86-64 Linux.',
      '**An address means something only inside one process.** Process A cannot even name process B\'s memory: the same number in B refers to B\'s own bytes, or to nothing at all.',
      'The program below shows it. fork() makes a second process that is a copy of the first. After the fork, both processes have a variable `value` at the very same virtual address. The child stores 2 in it, yet the parent still reads 1 there.',
      'Most of the space is empty. Only some ranges are mapped. Each **mapping** is a range the process may use: the program\'s code, its globals, the heap, the stack, the libraries. Using an address in a gap is not allowed. On Linux the program is stopped with a segmentation fault, the signal **SIGSEGV**.',
    ],
    terms: [
      { term: 'Process', meaning: 'A running program, with its own memory and its own state.' },
      { term: 'Virtual address', meaning: 'An address as a program sees it. It only has a meaning inside one process.' },
      { term: 'Virtual address space', meaning: 'The whole range of virtual addresses one process can use; each process has its own.' },
      { term: 'Mapping', meaning: 'A range of virtual addresses that the process may use, such as its stack or its code.' },
      { term: 'fork()', meaning: 'POSIX call that creates a child process as a copy of the caller. Both continue from the same point; fork returns 0 in the child.' },
      { term: 'SIGSEGV', meaning: 'The signal Linux sends to a process that uses an address it may not use; it ends the program with "Segmentation fault".' },
    ],
    lab: { id: 'm5-memmap', caption: 'A real virtual address space, captured from /proc/self/maps on x86-64 Linux. Each line is one mapping: a range of virtual addresses and what it may be used for (r = read, w = write, x = execute). Note the huge unmapped gaps between them: a 64-bit space is mostly empty.' },
    program: { realOnly: true, code: `#include <stdio.h>
#include <unistd.h>
#include <sys/wait.h>

int value = 1;                      // one global variable

int main(void) {
    int *before = &value;           // its address, taken before the fork
    fflush(stdout);
    pid_t pid = fork();             // now there are two processes
    if (pid == 0) {                 // the child
        value = 2;                  // writes the child's own value
        printf("child : value = %d, same address as before fork: %d\\n",
               value, &value == before);
        return 0;
    }
    waitpid(pid, NULL, 0);          // the parent waits for the child
    printf("parent: value = %d, same address as before fork: %d\\n",
           value, &value == before);
    return 0;
}
`, note: 'Real mode only: fork is a system call the simulator does not run. Both lines say "same address as before fork: 1", so child and parent use one and the same virtual address for value, yet the child prints 2 and the parent 1. Two processes, two different bytes behind one address. The program compares addresses with == instead of printing them, because the numbers change from run to run; the Memory view shows them.' },
    internals: [
      '**Load.** Linux places the stack, the heap, the libraries and (for position-independent executables, the default on Ubuntu) the program itself at random addresses on every run. This is **ASLR** (address space layout randomization). It makes attacks that need a known address harder, and it is why the lessons compare addresses instead of printing them.',
      '**Switch.** The kernel keeps a separate description of the address space for every process. When the CPU switches from one process to another, the kernel switches that description too, so the same virtual address now leads somewhere else. The next part shows how the CPU turns a virtual address into a place in RAM.',
      '**Address format.** Details (optional): on x86-64 with 4-level paging a virtual address uses 48 bits, and bits 48 to 63 must be copies of bit 47 (a **canonical** address). User space is the lower half, ending at 0x7fffffffffff; the kernel uses the upper half.',
    ],
    experiments: [
      'Example 1: `int x;` in a program run twice. With ASLR on, the Memory view (or gdb\'s `print &x`) shows a different address for x on each run. The program still works, because it never depends on the exact number.',
      'Example 2: in the program, the child stores 2 into value, and the parent then reads 1 at the same address. `&value == before` is 1 in both processes: one virtual address, two separate values.',
      'Example 3: in the lab, a stack line such as `7ffd5c381000-7ffd5c3a2000 rw-p ... [stack]` is a mapped range that may be read and written. An address in the gap above or below it belongs to nothing, and using it ends the program with SIGSEGV.',
      'Remove `value = 2;` from the child, and predict both lines before running.',
    ],
    debug: {
      brief: 'A program forks. The child sets a global `done = 1;` to tell the parent it finished, then returns. The parent waits for the child with waitpid and then prints done, which is always 0, so it reports "the child never finished". Explain the output.',
      hint: 'After the fork, is done one variable or two?',
      rootCause: 'After fork the two processes have separate address spaces. &done is the same virtual address in both, but the child wrote to its own copy. The parent\'s done still holds 0.',
      fix: 'Use real communication between processes, such as the child\'s exit status (exit(1) in the child, WEXITSTATUS in the parent) or a pipe.',
    },
    quiz: [
      { q: 'Two processes print the same address for their global x but different values. How?', options: ['Each process has its own address space; the same virtual address names a different object in each', 'printf is wrong', 'One of them reads a stale value', 'Undefined behaviour'], answer: 0, explain: 'A virtual address only has a meaning inside one process.' },
      { q: 'After fork, the child writes value = 2. What does the parent then read in its value?', options: ['Its own value, unchanged', '2, because the address is the same', 'An indeterminate value', 'Nothing: the parent crashes'], answer: 0, explain: 'The parent and the child have separate address spaces; the child changed only its own copy.' },
      { q: 'A program uses an address in a gap between its mappings on Linux. What happens?', options: ['It is stopped with SIGSEGV (segmentation fault)', 'It reads 0', 'It reads another process\'s memory', 'The kernel maps a new page there silently'], answer: 0, explain: 'Unmapped addresses belong to nothing; the access is refused and the kernel sends SIGSEGV.' },
      { q: 'Why do these lessons compare addresses (p == q) instead of printing them?', options: ['With ASLR, addresses change from run to run', 'printf cannot print addresses', 'Addresses are always 0', 'Printing an address is undefined behaviour'], answer: 0, explain: 'Linux randomizes the layout on every run, so a printed address would differ each time. Comparisons give the same answer every run.' },
    ],
    practical: { task: 'Run the program. What value does the parent print?', accept: ['1', 'value = 1'], hint: 'Look at the line that starts with parent.', explain: 'The child changed only its own copy; the parent\'s value is still 1.' },
  }),

  L({
    id: 'm5-virtual.2', title: 'Physical backing',
    summary: 'The MMU maps each 4 KiB virtual page onto a physical frame of RAM through the kernel\'s page tables. A page gets a frame only when it is first used.',
    prerequisites: ['m5-virtual.1'],
    intro: [
      'Behind every virtual address there must be real memory. Its location in RAM is a **physical address**. The **MMU** (memory management unit, part of the CPU) translates each virtual address into a physical one while the instruction runs.',
      'Translation works in fixed-size units, the **page / frame**: a page is 4096 bytes (4 KiB) of virtual memory on x86-64 by default, and a frame is 4 KiB of RAM. The kernel keeps a **page table** for every process. For each virtual page it says which frame holds it and what is allowed (read, write, execute). The low 12 bits of an address, the **page offset**, are not translated; only the page number is.',
      '**Frames are given out lazily.** A global array of 1 MiB uses almost no RAM until the program writes to it. The first access to a page without a frame causes a **page fault**. The kernel finds a free frame, fills it with zeros, records it in the page table, and the instruction runs again.',
      'This also explains the previous part. After `fork()`, parent and child share frames until one of them writes. The write faults, and the kernel gives the writer its own copy of that one page. That is **copy-on-write**.',
    ],
    terms: [
      { term: 'Physical address', meaning: 'A location in RAM, as seen on the memory bus.' },
      { term: 'MMU', meaning: 'Memory management unit: CPU hardware that translates virtual addresses to physical ones and checks permissions.' },
      { term: 'Page / frame', meaning: 'A 4 KiB unit of virtual memory / of physical memory. Pages are mapped onto frames.' },
      { term: 'Page offset', meaning: 'The low 12 bits of an address: the byte inside its page. Not translated.' },
      { term: 'Page table', meaning: 'A per-process table, kept by the kernel, that maps virtual pages to frames with permission bits.' },
      { term: 'Page fault', meaning: 'An exception raised when a page has no frame or the access is not allowed; the kernel then fixes the mapping or sends SIGSEGV.' },
      { term: 'Copy-on-write', meaning: 'After fork, parent and child share frames read-only; the first write to a page gives the writer its own copy.' },
    ],
    program: { realOnly: true, code: `#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <stdint.h>
#include <unistd.h>
#include <fcntl.h>

static char big[1 << 20];           // 1 MiB of globals that start as zeros

// /proc/self/pagemap has one 8-byte entry per virtual page; bit 63 = in RAM.
int in_ram(void *addr) {
    uint64_t entry = 0;
    int fd = open("/proc/self/pagemap", O_RDONLY);
    off_t where = (off_t)((uintptr_t)addr / 4096) * 8;
    if (fd < 0 || pread(fd, &entry, 8, where) != 8) entry = 0;
    if (fd >= 0) close(fd);
    return (int)(entry >> 63);
}

int main(void) {
    char *mid = &big[1 << 19];      // a byte in the middle of the array
    printf("page size: %ld bytes\\n", sysconf(_SC_PAGESIZE));
    printf("before the first write: in RAM = %d\\n", in_ram(mid));
    *mid = 'x';                     // page fault: the kernel gives it a frame
    printf("after the first write:  in RAM = %d\\n", in_ram(mid));
    return 0;
}
`, note: 'Real mode only: it reads /proc/self/pagemap, a Linux file the simulator does not have. You do not need to follow in_ram yet: it asks the kernel whether the page holding an address is in RAM. Watch the two lines: the page in the middle of big has no frame before the first write (0) and has one right after it (1). The System calls tab shows the pagemap reads.' },
    internals: [
      '**Split.** On x86-64 with 4-level paging, the 48-bit virtual address is split into four 9-bit indexes, one per table level, and the 12-bit offset.',
      '**Walk.** The CR3 register points to the top table of the running process, and the kernel changes CR3 when it switches processes. That is how the same virtual address leads to different frames in different processes.',
      '**Cache.** Walking four tables for every access would be slow, so the CPU keeps recent translations in the **TLB** (translation lookaside buffer), a small cache inside the CPU. Translation is done by hardware; the kernel only fills in the tables and handles page faults.',
      '**Peek from user space.** Details (optional): each pagemap entry is 64 bits: bit 63 = present in RAM, bit 62 = swapped out, bits 0–54 = frame number. Since Linux 4.2 the frame number reads as 0 unless the reader has the CAP_SYS_ADMIN capability, because real frame numbers helped Rowhammer-style attacks. Ordinary programs never see physical addresses.',
    ],
    experiments: [
      'Example 1: with 4 KiB pages, the address 0x55d4a12f3a7c has page offset 0xa7c (the low 12 bits, the last three hex digits) and virtual page number 0x55d4a12f3. Only the page number is translated. The offset is copied into the physical address unchanged.',
      'Example 2: `static char big[1 << 20];` reserves 256 pages of addresses. Yet the program above shows a page in the middle is not in RAM until `*mid = \'x\';` runs. The write faults in that one 4 KiB page, not the whole MiB.',
      'Example 3: after fork, the child writes `value = 2`. The write faults because the shared page is read-only for both. The kernel copies just that 4 KiB page for the child and retries the write. The parent keeps the original frame, so it still reads 1.',
      'Change the program to read *mid (for example, print it) before writing it. Is the page in RAM after only a read? (It is: for a read, Linux maps one shared, read-only page of zeros there. The first write then replaces it with a private frame.)',
    ],
    debug: {
      brief: 'The program should print the page offset of an example address with 4 KiB pages, 0xa7c, but it prints 0x7c.',
      code: `#include <stdio.h>

int main(void) {
    long va = 0x55d4a12f3a7c;          // an example virtual address
    long offset = va & 0xFF;           // the byte offset inside its 4 KiB page
    printf("page offset = 0x%lx\\n", offset);
    return 0;
}
`,
      hint: 'How many bits is the offset inside a 4096-byte page, and how many does 0xFF keep?',
      rootCause: '4096 = 2^12, so the offset is the low 12 bits. The mask 0xFF keeps only 8 bits, which drops the a of a7c.',
      fix: 'long offset = va & 0xFFF;   // 12 bits, 0..4095',
    },
    quiz: [
      { q: 'With 4 KiB pages, what is the page offset of address 0x55d4a12f3a7c?', options: ['0xa7c', '0x7c', '0x3a7c', '0x55d'], answer: 0, explain: '4 KiB = 2^12, so the offset is the low 12 bits: the last three hex digits.' },
      { q: 'A program has a 1 GiB global array and never touches it. Roughly how much RAM does the array use?', options: ['Almost none: pages get frames only when first touched', '1 GiB', '512 MiB', 'It depends on the TLB'], answer: 0, explain: 'Mapping is lazy; a frame is assigned at the first page fault on each page.' },
      { q: 'Which part translates a virtual address on every access?', options: ['The MMU, using the page tables (with the TLB as a cache)', 'The kernel, by running code on each access', 'The compiler', 'The C library'], answer: 0, explain: 'Translation is done in hardware; the kernel only sets up the tables and handles faults.' },
      { q: 'After fork, the child writes one int in a 4 KiB page. What does the kernel copy?', options: ['That one page', 'The whole address space', 'Only the 4 bytes of the int', 'Nothing: both processes keep sharing the frame'], answer: 0, explain: 'Copy-on-write works page by page: the written page gets a private copy.' },
    ],
    practical: { task: 'Run the program. What page size does it print, in bytes?', accept: ['4096', '4096 bytes', 'page size: 4096 bytes'], hint: 'First line of the output.', explain: 'x86-64 uses 4 KiB base pages (huge pages are optional).' },
  }),
];
