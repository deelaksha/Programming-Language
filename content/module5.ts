import { Lesson } from '../lib/lesson-types';

// Module 5: memory, pointers and allocation. Programs marked realOnly use C the simulator does not support
// (structs, malloc, floating point, function pointers, system calls) and run with gcc + gdb in real mode.
// Output, sizes and addresses quoted in the text were measured on x86-64 Ubuntu 24.04 (gcc 13.3, glibc 2.39)
// and in the workspace sandbox (Debian 12, gcc 12.2, glibc 2.36) unless marked as examples.
const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 5, status: 'ready' });

export const module5: Lesson[] = [
  L({
    id: 'm5-addresses', title: 'Memory cells and addresses',
    summary: 'Memory is one long row of numbered bytes. Every object fills some of them, and its address is the number of its first byte.',
    prerequisites: ['m3-vars', 'm3-arrays', 'm1-endian'],
    intro: [
      'To a program, memory is one long row of **bytes**, 8 bits each. Every byte has a number, its **address**, counting up from 0. On x86-64 an address is a 64-bit number, usually written in hex, such as `0x7ffd89dfc0c9`. The CPU reads or writes memory by sending an address and moving the byte or bytes stored there.',
      'Every C **object** (a variable, an array, an element) fills a run of consecutive bytes, and the **sizeof** operator says how many. On x86-64 Linux a `char` takes 1 byte, a `short` 2, an `int` 4 and a `long` 8. **An object\'s address is the address of its first (lowest) byte.** The address-of operator &x gives that address, and the %p conversion prints it: `printf("%p", (void *)&x)`.',
      'A multi-byte value is split into bytes. x86-64 is **little-endian**: the least significant byte goes to the lowest address, so `int i = 0x11223344` is stored as `44 33 22 11`. Array elements are **contiguous**: `a[1]` starts exactly `sizeof(a[0])` bytes after `a[0]`. Separate variables go wherever the compiler puts them; do not rely on their order or the gaps between them.',
      'Addresses change from run to run. Linux places the stack, the heap, the libraries and the program itself at random positions at every start. This is **ASLR** (address space layout randomization), and it makes attacks harder. The simulator uses fixed, illustrative addresses; real mode shows the real ones.',
    ],
    terms: [
      { term: 'Byte', meaning: '8 bits: the smallest unit of memory with its own address.' },
      { term: 'Address', meaning: 'The number of a byte in memory. An object\'s address is the address of its first byte.' },
      { term: 'Object', meaning: 'In C, a region of memory that holds a value: a variable, an array, an element, an allocated block.' },
      { term: 'sizeof', meaning: 'Operator giving the number of bytes an object or type occupies, as a size_t computed at compile time.' },
      { term: '&x', meaning: 'The address-of operator: gives the address of x.' },
      { term: '%p', meaning: 'printf conversion for a pointer value. It expects a void *, so cast other pointers with (void *).' },
      { term: 'Little-endian', meaning: 'Byte order with the least significant byte at the lowest address (x86-64, and ARM64 as normally configured).' },
      { term: 'Contiguous', meaning: 'Side by side with no gaps, as array elements are.' },
      { term: 'ASLR', meaning: 'Address space layout randomization: Linux loads each region at a random address on every run.' },
    ],
    lab: { id: 'endian', caption: 'One value, many cells: store a 16- or 32-bit value one byte at a time and see which byte lands at which address, in little-endian (x86-64) and big-endian order.' },
    program: { code: `#include <stdio.h>

int main(void) {
    char  c = 'A';
    short s = 300;
    int   i = 0x11223344;
    long  l = 5;
    int   a[3] = {10, 20, 30};

    // every object occupies sizeof(object) consecutive bytes
    printf("sizes: c=%zu s=%zu i=%zu l=%zu a=%zu\\n", sizeof c, sizeof s, sizeof i, sizeof l, sizeof a);

    // &x is the address of x's FIRST byte
    printf("&c = %p\\n", (void *)&c);
    printf("&i = %p\\n", (void *)&i);
    printf("&a[0] = %p\\n", (void *)&a[0]);
    printf("&a[1] = %p\\n", (void *)&a[1]);

    // distance between neighbouring elements, in bytes
    long gap = (char *)&a[1] - (char *)&a[0];
    printf("a[1] starts %ld bytes after a[0]\\n", gap);

    // the four bytes of i, lowest address first
    unsigned char *b = (unsigned char *)&i;
    printf("bytes of i: %02x %02x %02x %02x\\n", b[0], b[1], b[2], b[3]);
    return 0;
}
`, note: 'Open the Memory tab and step: each variable is a group of byte cells with an address and a size. The simulator\'s addresses are illustrative; switch to real mode to see real, randomized ones. The last line reads i one byte at a time through an unsigned char pointer (explained in the next lessons).' },
    internals: [
      '**Place.** The compiler decides where locals go. In one real run (gcc 13.3, -O0, x86-64 Ubuntu) `c` was at ...0c9, `i` at ...0cc and `a[0]` at ...0ec: the scalars were packed together and the array sat 32 bytes higher, not in declaration order. With optimization some variables live only in registers and have no address at all, unless you take their address with `&`.',
      '**Order.** The standard only guarantees order inside a single object: array elements in increasing order, struct members in declaration order. Comparing the addresses of two unrelated variables with `<` is undefined behaviour in C17 (6.5.8); `==` and `!=` are fine.',
      '**Translate.** The addresses your program sees are **virtual**. The CPU\'s memory management unit (MMU) translates each one to a physical RAM location, page by page; the next lesson shows how. For now: every process sees its own private row of bytes, numbered from 0 up to about 2^47 (128 TiB) on x86-64 Linux with 4-level page tables.',
      '**Fetch.** The CPU does not fetch single bytes from RAM. It loads whole 64-byte **cache lines**, and an instruction such as `mov eax, [rbp-4]` reads 4 bytes at once. The byte-numbered row is the programming model; the hardware moves memory in larger pieces.',
    ],
    experiments: [
      'Change `i` to 0x01020304 and predict the "bytes of i" line before you run.',
      'Add `long b[2];` and print the distance between `&b[1]` and `&b[0]`. What do you expect, and why?',
      'Run the program twice in real mode and compare the addresses. Which digits change?',
    ],
    debug: {
      brief: 'The program should print the address of vlan, but it prints a negative number (in a real run) and gcc warns. Find out why.',
      code: `#include <stdio.h>

int main(void) {
    int vlan = 100;
    printf("vlan lives at %d\\n", &vlan);
    return 0;
}
`,
      hint: 'Which conversion does printf use for addresses, and how big is an int compared with an address?',
      rootCause: '%d tells printf to read an int (4 bytes), but the argument is an int * (8 bytes). gcc -Wall reports "format \'%d\' expects argument of type \'int\', but argument 2 has type \'int *\'". The mismatch is undefined behaviour; on x86-64 printf typically shows the low 32 bits as a signed number, so the address looks like garbage.',
      fix: 'printf("vlan lives at %p\\n", (void *)&vlan);',
    },
    quiz: [
      { q: 'int a[4] starts at 0x1000. Where does a[3] start?', options: ['0x100c', '0x1003', '0x1004', '0x1010'], answer: 0, explain: 'Each int is 4 bytes, so a[3] starts 3 × 4 = 12 = 0xc bytes after a[0].' },
      { q: 'On x86-64, short s = 0x1234 is at 0x2000. Which byte is at 0x2000?', options: ['0x34', '0x12', '0x00', 'it depends on the compiler'], answer: 0, explain: 'x86-64 is little-endian: the least significant byte comes first.' },
      { q: 'What does &x give?', options: ['The address of x\'s first byte', 'The value of x', 'The size of x', 'A copy of x'], answer: 0, explain: '& is the address-of operator.' },
      { q: 'You run the same program twice. The address of a local variable changes. Why?', options: ['ASLR randomizes where the stack is placed', 'The compiler changed the code', 'RAM was full', 'It is a bug in printf'], answer: 0, explain: 'Linux randomizes the stack, heap, libraries and (for PIE programs) the executable on every run.' },
    ],
    practical: { task: 'Run the program. How many bytes after a[0] does a[1] start?', accept: ['4', 'four', '4 bytes'], hint: 'Read the "a[1] starts" line, or think about sizeof(int).', explain: 'Array elements are contiguous and each int takes 4 bytes.' },
  }),

  L({
    id: 'm5-virtual', title: 'Virtual vs physical memory', level: 'intermediate',
    summary: 'Every process gets its own private address space. The MMU and the kernel\'s page tables map it, page by page, onto physical RAM.',
    prerequisites: ['m5-addresses'],
    intro: [
      'The addresses a program uses are **virtual addresses**, not positions in the RAM chips. Each process has its own **virtual address space**. The **MMU** (memory management unit, part of the CPU) translates every virtual address into a **physical address** while the instruction runs. Think of it as a private phone book per process: the same name can lead to a different house.',
      'Translation works in fixed-size pieces of 4096 bytes (4 KiB) on x86-64 by default: a **page** of virtual memory sits in a **frame** of RAM, one page / frame pair at a time. For every process the kernel keeps a **page table** that says which frame holds each page and what is allowed (read, write, execute, user or kernel only). The low 12 bits of an address, the offset inside the page, are not translated; the upper bits are. A small CPU cache, the **TLB**, remembers recent translations.',
      'Why bother? **Isolation**: process A cannot even name process B\'s memory. **Simplicity**: every program is linked as if it had the whole space to itself. **Flexibility**: pages can be shared (one copy of libc in RAM for every process), loaded lazily, swapped out, or copied only when written. An access to a page that is not mapped, or not allowed, raises a **page fault**, and the kernel decides what happens next.',
      'The program shows it. After **fork()** the parent and the child are two processes with the same virtual addresses. The child changes `value`, yet the parent still reads 1 at the very same address: same virtual address, different physical frames, thanks to **copy-on-write**. Physical addresses stay hidden: `/proc/self/pagemap` tells a process whether each page is present in RAM, but since Linux 4.2 the frame numbers read as 0 unless the reader has the CAP_SYS_ADMIN capability.',
    ],
    terms: [
      { term: 'Virtual address', meaning: 'An address as a program sees it; the MMU translates it on every access.' },
      { term: 'Physical address', meaning: 'A location in RAM (or a device), as seen on the memory bus.' },
      { term: 'MMU', meaning: 'Memory management unit: CPU hardware that translates virtual addresses to physical ones and checks permissions.' },
      { term: 'Page / frame', meaning: 'A 4 KiB unit of virtual memory / of physical memory. Pages are mapped onto frames.' },
      { term: 'Page table', meaning: 'A per-process tree of tables, kept by the kernel, mapping virtual pages to frames with permission bits.' },
      { term: 'TLB', meaning: 'Translation lookaside buffer: a small cache inside the CPU holding recent page translations.' },
      { term: 'Page fault', meaning: 'An exception raised when a page is not mapped or the access is not allowed. The kernel then fixes the mapping or sends SIGSEGV.' },
      { term: 'fork()', meaning: 'POSIX call that creates a child process as a copy of the caller. Both continue from the same point.' },
      { term: 'Copy-on-write', meaning: 'After fork, parent and child share frames read-only; the first write to a page gives the writer its own copy.' },
    ],
    lab: { id: 'm5-memmap', caption: 'A real virtual address space, captured from /proc/self/maps on x86-64 Linux. Every line is a mapping of virtual pages. Note the huge unmapped gaps: a 64-bit space is mostly empty, and only mapped pages use any RAM.' },
    program: { realOnly: true, code: `#define _GNU_SOURCE
#include <stdio.h>
#include <stdint.h>
#include <unistd.h>
#include <fcntl.h>
#include <sys/wait.h>

int value = 1;                     // one global variable

// Look up a virtual address in /proc/self/pagemap: 8 bytes per virtual page.
void show_page(const char *who, void *addr) {
    long page = sysconf(_SC_PAGESIZE);
    uint64_t entry = 0;
    int fd = open("/proc/self/pagemap", O_RDONLY);
    if (fd >= 0) {
        off_t where = (off_t)((uintptr_t)addr / page) * 8;
        if (pread(fd, &entry, 8, where) != 8) entry = 0;
        close(fd);
    }
    printf("%s: virtual page %#lx, present=%d, frame number shown to us=%#llx\\n",
           who, (unsigned long)((uintptr_t)addr / page), (int)(entry >> 63),
           (unsigned long long)(entry & ((1ULL << 55) - 1)));
}

int main(void) {
    printf("page size: %ld bytes\\n", sysconf(_SC_PAGESIZE));
    fflush(stdout);
    pid_t pid = fork();            // a second process: a copy of this one
    if (pid == 0) {                // child
        value = 2;                 // writes ITS copy
        printf("child : &value = %p, value = %d\\n", (void *)&value, value);
        show_page("child ", &value);
        return 0;
    }
    waitpid(pid, NULL, 0);         // parent: wait until the child is done
    printf("parent: &value = %p, value = %d\\n", (void *)&value, value);
    show_page("parent", &value);
    return 0;
}
`, note: 'Real mode only (fork, /proc). Compare the child\'s and the parent\'s &value: identical virtual addresses, different values. The System calls tab shows the clone (fork) and the pagemap reads.' },
    internals: [
      '**Split.** With 4-level paging on x86-64, a virtual address uses 48 bits: four 9-bit indexes (one per table level) and a 12-bit page offset. The CR3 register points to the running process\'s top-level table; the kernel changes CR3 when it switches processes. Bits 48 to 63 must copy bit 47 (a **canonical** address), which is why user addresses top out near 0x7fffffffffff.',
      '**Cache.** Walking four tables on every access would be slow, so the CPU caches translations in the **TLB**. A TLB miss costs a page-table walk (the tables themselves are cached). Huge pages (2 MiB or 1 GiB) cover more memory per TLB entry.',
      '**Fault.** Mapping is lazy. malloc or mmap of 1 GiB only reserves virtual addresses. The first touch of each page causes a **page fault**; the kernel finds a free frame, zero-fills it and installs the mapping. A fault on an address with no mapping at all, or a write to a read-only page, ends in SIGSEGV.',
      '**Copy.** fork does not copy all of memory. It copies the page tables and marks private writable pages read-only in both processes. When the child writes `value = 2`, the write faults, the kernel copies just that 4 KiB page for the child, and the write is retried. That is **copy-on-write**, and it is why fork is cheap.',
      '**Hide.** pagemap entries are 64-bit: bit 63 = present in RAM, bit 62 = swapped, bits 0–54 = frame number. The program reads entry number (address / 4096) at byte offset × 8. Real frame numbers helped Rowhammer-style attacks, so Linux zeroes them for unprivileged readers.',
    ],
    experiments: [
      'Print &value in two separate runs. Do they differ? Then compare child and parent inside one run.',
      'Remove `value = 2;` from the child. The page stays shared (copy-on-write never copies it), and the program cannot tell. That is the point of the abstraction.',
      'malloc 1 MiB and call show_page on an address in the middle of the block, before and after writing to it. Is that page present before the first write?',
    ],
    debug: {
      brief: 'The child sets done = 1 to signal the parent, but the parent always reports that the child never finished. Explain the output.',
      code: `#define _GNU_SOURCE
#include <stdio.h>
#include <unistd.h>
#include <sys/wait.h>

int done = 0;                      /* the child is supposed to set this */

int main(void) {
    pid_t pid = fork();
    if (pid == 0) {
        done = 1;                  /* "tell the parent we finished" */
        printf("child: done = %d at %p\\n", done, (void *)&done);
        return 0;
    }
    waitpid(pid, NULL, 0);
    printf("parent: done = %d at %p\\n", done, (void *)&done);
    if (!done) printf("parent: the child never finished?!\\n");
    return 0;
}
`, realOnly: true,
      hint: 'Compare the addresses both processes print. Are they the same variable?',
      rootCause: 'After fork the two processes have separate address spaces. &done is the same virtual address in both, but the child\'s write triggered copy-on-write and went to the child\'s private copy of the page. The parent\'s page still says 0.',
      fix: 'Use real inter-process communication: the child\'s exit status (exit(1) and WEXITSTATUS in the parent), a pipe, or memory created with mmap(MAP_SHARED | MAP_ANONYMOUS) before fork.',
    },
    quiz: [
      { q: 'Two processes print the same address for their global x but different values. How?', options: ['Each has its own address space; the same virtual address maps to different frames', 'printf is wrong', 'One of them reads a cached value', 'Undefined behaviour'], answer: 0, explain: 'Virtual addresses are per process; the page tables differ.' },
      { q: 'With 4 KiB pages, what is the page offset of address 0x55d4a12f3a7c?', options: ['0xa7c', '0x7c', '0x3a7c', '0x55d'], answer: 0, explain: '4 KiB = 2^12, so the offset is the low 12 bits: the last three hex digits.' },
      { q: 'A program mallocs 1 GiB and never touches it. How much RAM does that use (roughly)?', options: ['Almost none: pages get frames only when first touched', '1 GiB', '512 MiB', 'It depends on the TLB'], answer: 0, explain: 'Mapping is lazy; frames are assigned at the first page fault.' },
      { q: 'Which part translates a virtual address on every access?', options: ['The MMU, using the page tables (and the TLB as a cache)', 'The kernel, by running code on each access', 'The compiler', 'The C library'], answer: 0, explain: 'Translation is done in hardware; the kernel only sets up the tables and handles faults.' },
    ],
    practical: { task: 'Run the program. What page size does it print, in bytes?', accept: ['4096', '4096 bytes', '4 kib', '4kib', '4k'], hint: 'First line of the output.', explain: 'x86-64 uses 4 KiB base pages (huge pages are optional).' },
  }),

  L({
    id: 'm5-addrof', title: 'Address-of and dereference operators',
    summary: '& takes the address of an object. * follows an address to the object stored there.',
    prerequisites: ['m5-addresses'],
    intro: [
      'A **pointer** is a variable whose value is an address. `int *p` declares p as "a pointer to int": it holds the address of an int. The object it points to is its **pointee**.',
      'Two operators link objects and addresses. The **address-of operator &** gives an address: `&x` is "the address of x". The **dereference (indirection) operator** goes back: `*p` is "the object at the address in p". **& turns an object into its address; the star turns an address back into the object.** After `int *p = &x;`, the expression `*p` IS x: reading `*p` reads x, and `*p = 20` writes x.',
      'That is the whole trick. A function, a data structure or another part of the program can hold an object\'s address and work on the object itself, without its name and without a copy.',
      'The `*` symbol has two jobs. In a declaration (`int *p`) it says "p is a pointer"; in an expression (`*p = 5`) it dereferences. `&` and `*` undo each other: `*&x` is x, and `&*p` equals p. Only an **lvalue**, an expression that names an object, has an address to take.',
    ],
    terms: [
      { term: 'Pointer', meaning: 'An object whose value is the address of another object (or NULL).' },
      { term: 'Address-of operator &', meaning: '&x yields a pointer to x.' },
      { term: 'Dereference (indirection) operator *', meaning: '*p designates the object p points to; it can be read or assigned.' },
      { term: 'Pointee', meaning: 'The object a pointer points to.' },
      { term: 'lvalue', meaning: 'An expression that designates an object, so it can be assigned or have its address taken: x, *p, a[i].' },
    ],
    program: { code: `#include <stdio.h>

int main(void) {
    int x = 10;
    int *p = &x;            // & : "address of x"; p now holds that address

    printf("x = %d\\n", x);
    printf("*p = %d\\n", *p); // * : "the int stored at the address in p"

    *p = 20;                // writing through p changes x itself
    printf("after *p = 20: x = %d\\n", x);

    int y = *p + 1;         // reading through p
    printf("y = %d\\n", y);

    p = &y;                 // p can be re-pointed at another int
    *p = *p * 2;
    printf("x = %d, y = %d\\n", x, y);

    // * and & undo each other
    printf("*&x = %d, (&*p == p) is %d\\n", *&x, &*p == p);
    return 0;
}
`, note: 'Step it with the Memory tab open. The pointer diagram draws an arrow from p to the int it points at; watch the arrow move when p = &y runs, and watch x change when *p = 20 runs although x is not named on that line.' },
    internals: [
      '**Check.** You can only take the address of an lvalue that has storage. `&x`, `&a[2]` and `&*p` are fine; `&5` and `&(x + 1)` do not compile, and neither does `&` of a register variable.',
      '**Type.** The pointer\'s TYPE tells the compiler how many bytes to read and how to interpret them: `*p` with `int *p` reads 4 bytes as a signed int; with `char *` it reads 1 byte. The address alone does not say what lives there.',
      '**Compile.** At machine level a pointer is just a 64-bit integer in a register or in memory. `*p` becomes a load or store that uses it as an address: with gcc 13 at -O0, `*p = 20` is `mov rax, QWORD PTR [rbp-0x10]` (load p) then `mov DWORD PTR [rax], 0x14` (store 4 bytes there).',
      '**Run.** Dereferencing a pointer that does not point to a live object (NULL, uninitialized, freed, out of bounds) is undefined behaviour. On Linux a NULL dereference typically ends with SIGSEGV because page 0 is never mapped; the other cases may silently read or overwrite unrelated data.',
    ],
    experiments: [
      'After `p = &y;`, add `*p = 0;` and predict x and y.',
      'Add `int **pp = &p;` and print `**pp`. How many arrows does the diagram draw?',
      'Print `sizeof p` and `sizeof *p`. Why do they differ?',
    ],
    debug: {
      brief: 'The programmer wants to set mtu to 9000 through p. gcc warns, the simulator stops, and a real run crashes. Find the mistake.',
      code: `#include <stdio.h>

int main(void) {
    int mtu = 1500;
    int *p = &mtu;
    p = 9000;              // meant: change mtu to 9000 through p
    printf("mtu = %d\\n", *p);
    return 0;
}
`,
      hint: 'What does p = 9000 change: the pointer or the int it points to?',
      rootCause: 'p = 9000 overwrites the POINTER with the number 9000 (0x2328), so p no longer points to mtu. gcc warns "assignment to \'int *\' from \'int\' makes pointer from integer without a cast" (gcc 14 makes this an error). *p then reads address 0x2328, which is not mapped: SIGSEGV.',
      fix: '*p = 9000; writes the int that p points to.',
    },
    quiz: [
      { q: 'int x = 3; int *p = &x; *p = *p + 4; What is x?', code: 'int x = 3;\nint *p = &x;\n*p = *p + 4;', options: ['7', '3', '4', 'the address of x plus 4'], answer: 0, explain: '*p designates x, so this is x = x + 4.' },
      { q: 'Which expression has type int * if x is an int?', options: ['&x', '*x', 'x', '**x'], answer: 0, explain: '& produces a pointer to its operand\'s type.' },
      { q: 'int a = 1, b = 2; int *p = &a; p = &b; *p = 9; What are a and b?', options: ['a = 1, b = 9', 'a = 9, b = 2', 'a = 9, b = 9', 'a = 1, b = 2'], answer: 0, explain: 'p was re-pointed at b before the store.' },
    ],
    practical: { task: 'Run the program. What is y on the last line?', accept: ['42'], hint: 'y starts as *p + 1 = 21, then p points to y and *p doubles it.', explain: 'y = 21, then *p = *p * 2 with p == &y gives 42.' },
  }),

  L({
    id: 'm5-ptrdecl', title: 'Pointer declarations and initialization',
    summary: 'How to read and write pointer declarations, why every pointer needs a value before use, and where const goes.',
    prerequisites: ['m5-addrof'],
    intro: [
      'A pointer declaration names the pointee\'s type: `int *p;` is a pointer to int, `char *s;` a pointer to char, `double *d;` a pointer to double. All are 8 bytes on x86-64; only what they point AT differs.',
      'The `*` belongs to the **declarator** (the name part), not to the type keyword. `int *r, n;` makes r an `int *` but n a plain `int`. That is why many style guides write one declaration per line, with the star next to the name.',
      'A local pointer declared without a value is an **uninitialized pointer**: it holds leftover bytes, some random address, and using it is undefined behaviour. **Always initialize a pointer**: with an object\'s address (`int *p = &speed;`), with an allocation\'s result, or with **NULL** ("points nowhere") until you have something better.',
      '`const` can lock the pointee, the pointer, or both. Read from the name outwards, right to left. With const int *p, p is a pointer to a const int: you cannot write through it. With int *const p, p itself is const: you cannot re-point it. `const int *const both` locks both.',
    ],
    terms: [
      { term: 'Declarator', meaning: 'The part of a declaration with the name and the *, [ ] or ( ) that build the type around it.' },
      { term: 'Uninitialized pointer', meaning: 'A pointer whose value was never set: its contents are indeterminate (a "wild" pointer).' },
      { term: 'NULL', meaning: 'A null pointer constant (from <stddef.h> and <stdio.h>); a pointer equal to it points to no object.' },
      { term: 'const int *p', meaning: 'Pointer to const int: you cannot modify the pointee through p, but p itself can change.' },
      { term: 'int *const p', meaning: 'Const pointer to int: p cannot be re-pointed, but *p can be modified.' },
    ],
    program: { code: `#include <stdio.h>

int main(void) {
    int speed = 100;
    int mtu = 9100;

    int *p = &speed;        // declare AND initialize: the safe habit
    int *q = NULL;          // "points nowhere", on purpose
    int *r, n;              // careful: r is int *, but n is a plain int
    r = &mtu;
    n = 7;

    printf("*p = %d, *r = %d, n = %d\\n", *p, *r, n);
    printf("q is %s\\n", q == NULL ? "NULL" : "set");

    const int *ro = &speed; // pointer to const int: *ro = 5 would not compile
    int *const fixed = &mtu;// const pointer: fixed = &speed would not compile
    *fixed = 1500;          // allowed: the int itself is not const
    printf("*ro = %d, mtu = %d\\n", *ro, mtu);

    printf("sizeof(int *) = %zu, sizeof(char *) = %zu\\n", sizeof(int *), sizeof(char *));
    return 0;
}
`, note: 'In the Variables panel, compare the types: r is int *, n is int. q shows NULL. The pointer diagram flags uninitialized and NULL pointers instead of drawing an arrow.' },
    internals: [
      '**Declare.** Global and static pointers without an initializer start as null pointers, because static storage is zero-initialized. Local pointers do not: their bytes are whatever an earlier call left in that stack slot.',
      '**Compare.** The standard says a null pointer compares unequal to the address of any object. It does not say NULL is all-zero bits, but on x86-64 Linux it is: the 8 bytes are 00. `if (p)` is the same test as `if (p != NULL)`.',
      '**Type-check.** Assigning a `double *` to an `int *` without a cast is a constraint violation: gcc warns "incompatible pointer type" (gcc 14 makes it an error). Only `void *` converts implicitly to and from other object pointer types (next lessons).',
      '**Enforce.** A const pointee is a compile-time promise: `*ro = 5` does not compile. It does not make the object read-only: `speed` can still change through its own name or another pointer. Casting const away and writing an object that was DEFINED const is undefined behaviour.',
    ],
    experiments: [
      'Add `*ro = 5;` and read gcc\'s error (or the simulator\'s message).',
      'Change `int *r, n;` to `int *r, *n;` and fix the program so it compiles again.',
      'Remove q\'s initializer and step. What does the pointer diagram show?',
    ],
    debug: {
      brief: 'The counter works sometimes and crashes other times. The simulator stops at the first *count. Find the cause.',
      code: `#include <stdio.h>

int main(void) {
    int *count;            // declared, never pointed anywhere
    *count = 0;
    for (int i = 0; i < 3; i++) {
        *count = *count + 1;
    }
    printf("count = %d\\n", *count);
    return 0;
}
`,
      hint: 'Where does count point before the first *count = 0?',
      rootCause: 'count is an uninitialized local pointer, so its value is leftover stack bytes. *count = 0 writes to an unknown address: undefined behaviour. gcc -Wall warns "\'count\' is used uninitialized". In our real test (gcc 13, -O0) the leftover value happened to be a valid stack address and the program even printed 3, silently overwriting some other data; in other builds it crashes.',
      fix: 'Give the pointer an object first: int n = 0; int *count = &n; (or simply use an int).',
    },
    quiz: [
      { q: 'int *a, b; What is the type of b?', options: ['int', 'int *', 'int **', 'a compile error'], answer: 0, explain: 'The * applies to a only.' },
      { q: 'const int *p = &x; Which line does NOT compile?', options: ['*p = 3;', 'p = &y;', 'int v = *p;', 'p = NULL;'], answer: 0, explain: 'The pointee is const through p; p itself can change.' },
      { q: 'A local int *p; is declared and never assigned. What does it hold?', options: ['An indeterminate value: leftover bytes', 'NULL', '0', 'The address of p'], answer: 0, explain: 'Automatic variables are not initialized.' },
    ],
    practical: { task: 'What is sizeof(char *) on x86-64 Linux?', accept: ['8', '8 bytes', 'eight'], hint: 'The program prints it.', explain: 'Every object pointer is 64 bits there, whatever it points to.' },
  }),

  L({
    id: 'm5-ptrarith', title: 'Pointer arithmetic',
    summary: 'p + k moves k ELEMENTS, not k bytes: the compiler scales k by the size of the pointed-to type.',
    prerequisites: ['m5-ptrdecl', 'm3-arrays'],
    intro: [
      'You can add an integer to a pointer into an array. If p points to `a[i]`, then `p + k` points to `a[i + k]`. **The compiler multiplies k by the element size**: for an `int *` that is 4, so `p + 3` is 12 bytes further. This **scaling** is what makes **pointer arithmetic** step element by element.',
      '`p++` moves to the next element, `p--` to the previous one. Subtracting two pointers into the same array gives the number of ELEMENTS between them, as a **ptrdiff_t**, not bytes. Comparing them with `<` tells which comes first.',
      'Arithmetic is only defined inside one array, plus one extra position: **one past the end**. For `int a[5]`, `a + 5` may be computed and compared (it is the usual loop stop marker) but not dereferenced. Anything else is **out of bounds**: even computing `a + 6` or `a - 1` is undefined behaviour.',
      'To move in bytes, use a `char *` (or `unsigned char *`), whose element size is 1. Memory dumps, network parsers and allocators step through raw bytes this way.',
    ],
    terms: [
      { term: 'Pointer arithmetic', meaning: 'Adding or subtracting integers to or from pointers, scaled by sizeof(pointee).' },
      { term: 'Scaling', meaning: 'The multiplication of the integer by the element size, done by the compiler.' },
      { term: 'ptrdiff_t', meaning: 'Signed integer type (in <stddef.h>) of the difference of two pointers; printed with %td.' },
      { term: 'One past the end', meaning: 'The address just after an array\'s last element: valid to compute and compare, not to dereference.' },
      { term: 'Out of bounds', meaning: 'Outside [first element, one past the end]: forming or using such a pointer is undefined behaviour.' },
    ],
    lab: { id: 'm5-ptrarith', props: { type: 'int', n: 5, k: 3 }, caption: 'Choose the element type (char, short, int, long, double, a pointer or a struct), the array length and k. Step p + k: see the scaling k × sizeof, the resulting byte address, the same + k on a char * for comparison, and what happens at one-past-the-end and beyond.' },
    program: { code: `#include <stdio.h>

int main(void) {
    int ports[5] = {1, 2, 49, 50, 52};
    int *p = ports;          // same as &ports[0]
    int *end = ports + 5;    // one past the last element: a stop marker

    printf("p[2] = %d, *(p + 2) = %d\\n", p[2], *(p + 2));

    int sum = 0;
    for (int *q = p; q < end; q++) {   // q++ moves one int = 4 bytes
        sum += *q;
    }
    printf("sum = %d\\n", sum);

    int *hit = p + 3;
    printf("hit - p = %ld elements\\n", (long)(hit - p));
    printf("bytes apart = %ld\\n", (long)((char *)hit - (char *)p));

    short s[4] = {7, 8, 9, 10};
    short *sp = s;
    sp += 2;                  // moves 2 shorts = 4 bytes
    printf("*sp = %d\\n", *sp);
    return 0;
}
`, note: 'Watch q in the pointer diagram walk across the array, one int per q++. The loop stops when q reaches end (one past the last element) without dereferencing it.' },
    internals: [
      '**Define.** C defines `a[i]` as `*(a + i)`, so indexing IS pointer arithmetic.',
      '**Compile.** `p + k` for `int *p` becomes one instruction such as `lea rax, [rdx + rcx*4]`: x86-64 addressing modes scale by 1, 2, 4 or 8 for free. For sizes the addressing mode cannot scale (12 for a struct of three ints), the compiler multiplies (imul or a shift-and-add) and then adds. The source only says `p + k`.',
      '**Optimize.** Undefined behaviour here is not hypothetical. Optimizers assume pointer arithmetic stays in bounds, so `p + n < p` (an "overflow check") can be folded to false: it could only be true after UB. gcc at -O0 just computes the address, so an out-of-bounds pointer usually reads or writes whatever object is next.',
      '**Avoid void.** `void *` has no element size, so ISO C forbids arithmetic on it. gcc allows it as an extension (treating the size as 1) and warns only with -Wpointer-arith or -pedantic. Portable code converts to `char *` first.',
    ],
    experiments: [
      'In the lab, pick `double` and k = 2. How many bytes does p move? Then pick `char` with the same k.',
      'Pick the 12-byte struct and k = 1, then look at (char *)p + 1. Which byte of a[0] does it land on?',
      'In the program, print `(long)(end - p)`. What is it, and why is computing `end` allowed?',
    ],
    debug: {
      brief: 'The sum of {1, 2, 3, 4} should be 10, but a real run prints a large random number. The simulator warns on the last iteration. Find the off-by-one.',
      code: `#include <stdio.h>

int main(void) {
    int ports[4] = {1, 2, 3, 4};
    int *end = ports + 4;
    int sum = 0;
    for (int *q = ports; q <= end; q++) {
        sum += *q;
    }
    printf("sum = %d\\n", sum);
    return 0;
}
`,
      hint: 'How many times does the loop body run? Which element does *q read on the last pass?',
      rootCause: 'q <= end lets q reach end, the one-past-the-end pointer, and *q then reads beyond the array: undefined behaviour. In a real run it reads whatever lies next on the stack (we saw 1991563306 once); the simulator reports "Read from ... is outside every live variable".',
      fix: 'Loop while q < end. The one-past-the-end pointer is a stop marker, never an element.',
    },
    quiz: [
      { q: 'double *d points to 0x1000. What is d + 2?', options: ['0x1010', '0x1002', '0x1008', '0x1020'], answer: 0, explain: 'sizeof(double) is 8, so 2 × 8 = 16 = 0x10.' },
      { q: 'int a[10]; int *p = &a[7], *q = &a[2]; What is p - q?', options: ['5', '20', '-5', '0x14'], answer: 0, explain: 'The difference is in elements.' },
      { q: 'int a[5]; Which expression is allowed?', options: ['a + 5 (but not *(a + 5))', '*(a + 5)', 'a + 6', 'a - 1'], answer: 0, explain: 'Only the one-past-the-end pointer may be formed beyond the last element, and it may not be dereferenced.' },
      { q: 'short *s points to 0x2000. After s++, s is…', options: ['0x2002', '0x2001', '0x2004', '0x2008'], answer: 0, explain: 'A short is 2 bytes.' },
    ],
    practical: { task: 'Run the program. How many bytes apart are hit and p?', accept: ['12', '12 bytes'], hint: 'hit = p + 3, and each int is 4 bytes.', explain: '3 elements × 4 bytes = 12.' },
  }),

  L({
    id: 'm5-voidnull', title: 'void, NULL, double and triple pointers',
    summary: 'Generic void * pointers, the null pointer as "no object", and pointers to pointers that let a function change a caller\'s pointer.',
    prerequisites: ['m5-ptrarith', 'm3-functions'],
    intro: [
      '`void *` is the **generic object pointer**. It can hold the address of any object, and C converts it to and from any other object pointer type without a cast. You cannot dereference it or do arithmetic on it, because it does not say how big the pointee is, so code converts it to a concrete type first. malloc returns `void *`; memcpy and qsort take `void *` parameters. This is how C writes **generic code**: a void * plus a size or a callback.',
      '**NULL** is a null pointer constant, and a **null pointer** points to no object. Functions return it to mean "nothing found" or "failed", and code compares with it before dereferencing. **Never dereference a null pointer**: it is undefined behaviour, and on Linux it typically ends in SIGSEGV.',
      'A pointer is a variable too, so it has an address. `int **pp = &p;` is a pointer to a pointer to int, a **double pointer**. `*pp` is p, and `**pp` is the int p points to. `int ***ppp` adds another level. Each star follows one arrow.',
      'The main use of `T **` is letting a function change the caller\'s pointer. `pick_max(v, 4, &m)` passes the address of m, and the function writes `*out = ...`: out is an **out-parameter**. Other uses: arrays of strings (`char **argv`), 2-D tables of rows, and linked-list code that edits the "next" link itself.',
    ],
    terms: [
      { term: 'void *', meaning: 'Pointer to an object of unknown type. Converts implicitly to and from other object pointer types.' },
      { term: 'Null pointer', meaning: 'A pointer value that points to no object; compares equal to NULL and to 0.' },
      { term: 'Double pointer (T **)', meaning: 'A pointer whose pointee is itself a pointer.' },
      { term: 'Out-parameter', meaning: 'A pointer parameter through which a function stores a result for the caller.' },
      { term: 'Generic code', meaning: 'Code that works on many types, e.g. qsort, by taking void * plus a size or a callback.' },
    ],
    program: { code: `#include <stdio.h>

// a void * can hold the address of any object; the caller says what it is
void dump(const void *data, int n) {
    const unsigned char *b = data;     // view the object as bytes
    for (int i = 0; i < n; i++) {
        printf("%02x ", b[i]);
    }
    printf("\\n");
}

// returns a pointer to the largest element, or NULL if there is none
int *find_max(int *a, int n) {
    if (n <= 0) {
        return NULL;
    }
    int *best = a;
    for (int i = 1; i < n; i++) {
        if (a[i] > *best) {
            best = &a[i];
        }
    }
    return best;
}

// int ** lets a function change the CALLER'S pointer
void pick_max(int *a, int n, int **out) {
    *out = find_max(a, n);
}

int main(void) {
    int v[4] = {7, 42, 3, 19};
    int k = 258;
    dump(&k, 4);

    int *m = NULL;
    pick_max(v, 4, &m);
    if (m != NULL) {
        printf("max = %d at index %ld\\n", *m, (long)(m - v));
    }
    int *none = find_max(v, 0);
    printf("empty array gives %s\\n", none == NULL ? "NULL" : "a pointer");

    int **pp = &m;           // pointer to pointer to int
    int ***ppp = &pp;        // and one more level
    ***ppp = 99;             // m -> v[1]: changes v[1]
    printf("v[1] = %d, **pp = %d\\n", v[1], **pp);
    return 0;
}
`, note: 'Step into pick_max: out holds the address of main\'s m, so *out = ... changes m. At the end, follow the three arrows ppp → pp → m → v[1] in the pointer diagram.' },
    internals: [
      '**Convert.** In C a `void *` converts implicitly: `int *ip = malloc(...)` needs no cast. C++ requires the cast, which is why some C code you read casts malloc\'s result although C does not need it.',
      '**Function pointers.** They are not object pointers: ISO C does not define converting a function pointer to `void *`. POSIX (dlsym) requires it to work, and it does on x86-64 Linux.',
      '**Null.** NULL is defined by the C library, typically as `((void *)0)`. The constant 0 in pointer context is also a null pointer constant, so `p == 0` works. On x86-64 Linux the bit pattern is all zeros and the page at address 0 is never mapped (vm.mmap_min_addr, typically 65536, keeps the lowest pages unmappable), so a NULL dereference faults instead of reading data.',
      '**Load.** Each level of indirection costs a memory load: `***ppp = 99` loads ppp\'s pointee (pp), then pp\'s pointee (m), then stores through m. Structures with many levels (pointer-chasing) are slower than flat arrays because each load can miss the cache.',
    ],
    experiments: [
      'Change dump(&k, 4) to dump the first 8 bytes of v. Predict the bytes first.',
      'Make find_max return NULL for an empty array and call pick_max(v, 0, &m). What does main print?',
      'Add `int ****p4 = &ppp;` and set v[1] through it.',
    ],
    debug: {
      brief: 'pick_max should store a pointer to the largest element in m, but m stays NULL and the program crashes at printf.',
      code: `#include <stdio.h>

int *find_max(int *a, int n) {
    int *best = a;
    for (int i = 1; i < n; i++) {
        if (a[i] > *best) best = &a[i];
    }
    return best;
}

// meant to store the answer in the caller's pointer
void pick_max(int *a, int n, int *out) {
    out = find_max(a, n);
}

int main(void) {
    int v[4] = {7, 42, 3, 19};
    int *m = NULL;
    pick_max(v, 4, m);
    printf("max = %d\\n", *m);
    return 0;
}
`,
      hint: 'C passes every argument by value. What does out = ... change?',
      rootCause: 'pick_max receives a COPY of m (NULL). Assigning out = ... only changes the local copy; main\'s m stays NULL, and *m dereferences a null pointer (SIGSEGV; the simulator stops there). gcc warns "parameter \'out\' set but not used".',
      fix: 'Pass the address of the pointer: void pick_max(int *a, int n, int **out) { *out = find_max(a, n); } and call pick_max(v, 4, &m).',
    },
    quiz: [
      { q: 'Which line is NOT valid C?', options: ['void *v = &x; int y = *v;', 'void *v = &x;', 'int *p = v;', 'v = NULL;'], answer: 0, explain: 'A void * cannot be dereferenced; convert it to int * first.' },
      { q: 'int x = 1; int *p = &x; int **pp = &p; **pp = 5; What is x?', options: ['5', '1', 'the address of p', 'undefined'], answer: 0, explain: '**pp follows two arrows: pp → p → x.' },
      { q: 'A function must make the caller\'s char *s point to a new string. Which parameter type does it need?', options: ['char **', 'char *', 'char', 'void'], answer: 0, explain: 'To change a pointer in the caller you need its address.' },
    ],
    practical: { task: 'Run the program. What bytes does dump(&k, 4) print for k = 258?', accept: ['02 01 00 00', '02 01 00 00 ', '02010000'], hint: '258 = 0x102; x86-64 is little-endian.', explain: '0x00000102 stored least significant byte first: 02 01 00 00.' },
  }),

  L({
    id: 'm5-arrays', title: 'Arrays and pointers',
    summary: 'An array is not a pointer, but in most expressions it decays to a pointer to its first element.',
    prerequisites: ['m5-ptrarith', 'm3-arrays'],
    intro: [
      'An **array** is a block of elements stored side by side: `int a[4]` is 16 bytes of storage at a fixed address. A **pointer** is a separate 8-byte variable that holds an address. They are different things, but C converts one into the other all the time.',
      'In almost every expression an array **decays** into a pointer to its first element: `int *p = a;` means `p = &a[0]`. There are three exceptions. `sizeof a` gives the whole array (16 bytes). `&a` gives a pointer to the whole array, of type int (*)[4]. A string literal that initializes a char array is copied into it.',
      'Because of decay, `a[i]` and `p[i]` mean the same thing: `*(a + i)`. A pointer can move (`p++`); an array name cannot (`a++` does not compile).',
      'An **array parameter** is really a pointer: `long sum(int a[], int n)` is exactly `long sum(int *a, int n)`. The array is not copied, its length is lost, and `sizeof a` inside the function gives 8, the size of a pointer. **The element count idiom sizeof a / sizeof a[0] only works where a is a real array.** That is why C functions take the length as a separate argument.',
    ],
    terms: [
      { term: 'Decay', meaning: 'The automatic conversion of an array expression to a pointer to its first element.' },
      { term: 'Array parameter', meaning: 'A parameter written as T a[]: the compiler adjusts it to T *a.' },
      { term: 'int (*)[4]', meaning: 'Type of &a for int a[4]: pointer to an array of 4 ints. Adding 1 moves 16 bytes.' },
      { term: 'Element count idiom', meaning: 'sizeof a / sizeof a[0]: only valid where a is a real array, not a pointer.' },
    ],
    lab: { id: 'm5-ptrarith', props: { type: 'int', n: 4, k: 2 }, caption: 'a[2], *(a + 2) and p[2] are one access. Step it for int a[4] and k = 2, then try k = 4 (one past the end) and k = 5 (undefined).' },
    program: { code: `#include <stdio.h>

// "int a[]" in a parameter list really means "int *a"
long sum(int a[], int n) {
    printf("  inside sum: sizeof a = %zu (a pointer)\\n", sizeof a);
    long s = 0;
    for (int i = 0; i < n; i++) {
        s += *(a + i);          // identical to a[i]
    }
    return s;
}

int main(void) {
    int a[4] = {5, 10, 15, 20};
    printf("in main: sizeof a = %zu (the whole array)\\n", sizeof a);
    printf("elements = %zu\\n", sizeof a / sizeof a[0]);

    int *p = a;                 // the array "decays" to &a[0]
    printf("a[2] = %d, p[2] = %d, *(a + 2) = %d\\n", a[2], p[2], *(a + 2));
    printf("sum = %ld\\n", sum(a, 4));

    p++;                        // a pointer variable can move...
    printf("after p++: *p = %d\\n", *p);
    // a++ would not compile: an array is not a variable that holds an address

    char word[] = "vlan";       // a char array of 5 bytes: v l a n \\0
    printf("sizeof word = %zu\\n", sizeof word);
    return 0;
}
`, note: 'gcc warns on line 5 ("sizeof on array function parameter will return size of int *"): that warning is the lesson. Step into sum and compare the size of a there with its size in main.' },
    internals: [
      '**Name.** An array name is not stored anywhere. The compiler knows the array\'s address (an offset from RBP for a local, a symbol for a global) and uses it directly. A pointer variable must be loaded from memory first. That is why `a = p` is impossible while `p = a` is fine.',
      '**Rows.** Multidimensional arrays are arrays of arrays, stored row by row: `int m[3][4]` is 3 rows of 4 ints, and `m[i][j]` is at byte offset (i × 4 + j) × 4. `m` decays to `int (*)[4]`, a pointer to a row.',
      '**Pass.** A pointer to an array of known size keeps the size in the type: `void f(int (*row)[4])`. C99 also allows `void f(int n, int a[static n])`, a promise of at least n elements that gcc can check at call sites.',
      '**Strings.** `char word[] = "vlan"` is a char array of 5 bytes including the terminating `\\0`, and it is a modifiable copy. `char *w = "vlan"` is a pointer to a string literal, which must not be modified (next lessons).',
    ],
    experiments: [
      'Print `sizeof &a` and `sizeof *&a` in main. Explain both numbers.',
      'Change sum\'s parameter to `int *a` and confirm that nothing else changes.',
      'Write `a++` in main and read the compile error.',
    ],
    debug: {
      brief: 'The average should be over 6 readings (25), but the program says 2 readings with an average of 21.',
      code: `#include <stdio.h>

int count(int a[]) {
    return sizeof(a) / sizeof(a[0]);     // "number of elements"
}

int main(void) {
    int temps[6] = {20, 22, 24, 26, 28, 30};
    int n = count(temps);
    int sum = 0;
    for (int i = 0; i < n; i++) {
        sum += temps[i];
    }
    printf("average of %d readings = %d\\n", n, sum / n);
    return 0;
}
`,
      hint: 'What is sizeof(a) when a is a parameter?',
      rootCause: 'Inside count, a is an int *, so sizeof(a) / sizeof(a[0]) is 8 / 4 = 2 on x86-64, whatever array was passed. gcc warns "sizeof on array function parameter \'a\' will return size of \'int *\'".',
      fix: 'Compute the count where the real array is visible and pass it: int n = sizeof temps / sizeof temps[0]; then use n (or pass it to functions as a parameter).',
    },
    quiz: [
      { q: 'int a[10]; in main, sizeof a is…', options: ['40', '8', '10', '4'], answer: 0, explain: 'sizeof of an array is the whole array: 10 × 4.' },
      { q: 'void f(int a[10]) { ... sizeof a ... } gives…', options: ['8', '40', '10', 'a compile error'], answer: 0, explain: 'The parameter is adjusted to int *.' },
      { q: 'int a[4]; int *p = a; Which is a compile error?', options: ['a = p;', 'p = a + 1;', 'p++;', 'int x = p[3];'], answer: 0, explain: 'An array cannot be assigned to.' },
      { q: 'int a[4] at 0x100. What is (char *)(&a + 1) - (char *)a?', options: ['16', '4', '1', '8'], answer: 0, explain: '&a points to the whole 16-byte array, so +1 moves 16 bytes.' },
    ],
    practical: { task: 'Run the program. What does sizeof a print inside sum?', accept: ['8'], hint: 'Read the line printed from inside sum.', explain: 'Inside sum, a is a pointer: 8 bytes on x86-64.' },
  }),
  L({
    id: 'm5-strstruct', title: 'String and structure pointers', level: 'intermediate',
    summary: 'Walk strings with char pointers, tell string literals from char arrays, and reach struct members through pointers with ->.',
    prerequisites: ['m5-arrays', 'm3-strings', 'm3-struct'],
    intro: [
      'A C string is a char array that ends with a **terminating null**, the `\\0` byte. Code handles strings through a `char *` to the first character and walks with `p++` until `*p == \'\\0\'`. That is all `strlen` does.',
      'There are two very different ways to "have a string": **char array vs char pointer**. `char buf[] = "Ethernet4";` creates an array of 10 bytes and copies the text into it, so you may modify it. `const char *lit = "Ethernet0";` points at the **string literal** itself, which lives in read-only memory. **Never modify a string literal**: it is undefined behaviour. In C the literal\'s type is `char[]` for historical reasons, so the compiler does not stop you; add the `const` yourself.',
      'Structs are usually passed and linked by pointer. A pointer is 8 bytes, while copying a struct copies all of it, and only through a pointer can a function change the caller\'s struct. For `struct port *pt`, `(*pt).speed` is so common that C has a shorthand, the arrow: pt->speed.',
      'A **self-referential struct** contains a pointer to its own type (`struct port *peer`). That is how linked lists, trees and graphs are built: each node holds the addresses of other nodes. A chain such as `pa->peer->peer->name` follows one arrow per `->`.',
    ],
    terms: [
      { term: 'String literal', meaning: 'Text in double quotes in the source. It is stored once, in read-only data, with static storage duration.' },
      { term: 'char array vs char pointer', meaning: 'char a[] = "x" is a modifiable copy; char *p = "x" points at the literal itself.' },
      { term: '->', meaning: 'Member access through a pointer: p->m is (*p).m.' },
      { term: 'Self-referential struct', meaning: 'A struct with a member that points to the same struct type.' },
      { term: 'Terminating null', meaning: 'The \\0 byte that ends every C string.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <string.h>

struct port {
    char name[16];
    int  speed;          // Mb/s
    struct port *peer;   // a pointer to another struct of the same type
};

// count characters by walking a char pointer up to the '\\0'
size_t my_strlen(const char *s) {
    const char *p = s;
    while (*p != '\\0')
        p++;
    return (size_t)(p - s);
}

// takes a pointer, so it can change the caller's struct (and no copy is made)
void set_speed(struct port *pt, int mbps) {
    pt->speed = mbps;    // pt->speed is (*pt).speed
}

int main(void) {
    const char *lit = "Ethernet0";   // pointer to a string literal (read-only)
    char buf[] = "Ethernet4";        // an array: a writable copy of the literal
    buf[8] = '8';
    printf("%s has %zu chars; buf = %s\\n", lit, my_strlen(lit), buf);

    struct port a = { "Ethernet0", 0, NULL };
    struct port b = { "Ethernet4", 0, NULL };
    a.peer = &b;
    b.peer = &a;

    struct port *pa = &a;
    set_speed(pa, 100000);
    set_speed(pa->peer, 25000);
    printf("%s: %d, peer %s: %d\\n", pa->name, pa->speed, pa->peer->name, (*pa->peer).speed);
    printf("back again: %s\\n", pa->peer->peer->name);
    printf("sizeof(struct port) = %zu, sizeof pa = %zu\\n", sizeof(struct port), sizeof pa);
    strcpy(b.name, "Ethernet8");
    printf("renamed through the struct: %s\\n", a.peer->name);
    return 0;
}
`, note: 'Real mode (the simulator has no structs). Watch the pointer diagram: pa → a, a.peer → b, b.peer → a. set_speed changes the caller\'s structs because it receives their addresses.' },
    internals: [
      '**Store.** gcc places string literals in `.rodata`, which is mapped read-only (see the process-map lesson). Identical literals may be merged into one copy, so two pointers to "eth0" can compare equal; the standard allows this but does not require it.',
      '**Compile.** `->` becomes "load the pointer, add the member\'s offset, access". In set_speed, gcc 13 at -O0 emits `mov rax, QWORD PTR [rbp-0x8]` (load pt) and then `mov DWORD PTR [rax+0x10], edx` (store at pt + 16, the offset of speed). Member offsets are fixed at compile time; the alignment lesson shows how they are chosen.',
      '**Pass.** Passing a struct by value is legal and copies it (the System V ABI passes large structs in memory). Passing `const struct port *` gives the efficiency of a pointer plus a compile-time promise not to modify.',
      '**Walk.** Walking a string with a pointer assumes the `\\0` is there. A char array filled without it (for example by strncpy with a full-length source) makes strlen and printf("%s") run past the end of the array: a buffer over-read.',
    ],
    experiments: [
      'Replace `buf[8] = \'8\';` with `((char *)lit)[8] = \'8\';` and run it. What happens, and why?',
      'Print `sizeof buf` and `sizeof lit`. Explain the difference.',
      'Add a third port c and make the peers a ring a → b → c → a. Print pa->peer->peer->peer->name.',
    ],
    debug: {
      brief: 'shout() should upper-case "eth0" in place, but the program dies with a segmentation fault before printing anything.',
      code: `#include <stdio.h>

void shout(char *s) {
    for (char *p = s; *p != '\\0'; p++)
        if (*p >= 'a' && *p <= 'z')
            *p = *p - 'a' + 'A';      /* modify the string in place */
}

int main(void) {
    char *name = "eth0";               /* points into read-only memory */
    shout(name);
    printf("%s\\n", name);
    return 0;
}
`, realOnly: true,
      hint: 'Where does name point? Is that memory writable?',
      rootCause: 'name points at the string literal "eth0", which gcc puts in .rodata, mapped read-only. The first write *p = ... faults: SIGSEGV. The C standard calls modifying a string literal undefined behaviour; gcc does not warn because the literal has type char[] in C.',
      fix: 'Make a writable copy: char name[] = "eth0"; (and declare pointers to literals as const char * so the compiler catches such writes).',
    },
    quiz: [
      { q: 'char *s = "hi"; s[0] = \'H\'; is…', options: ['undefined behaviour (typically SIGSEGV on Linux)', 'fine', 'a compile error', 'fine only with -O2'], answer: 0, explain: 'String literals must not be modified.' },
      { q: 'struct p { int x; }; struct p v; struct p *q = &v; Which equals v.x?', options: ['q->x', 'q.x', '*q.x', '&q->x'], answer: 0, explain: 'q->x is (*q).x. *q.x parses as *(q.x), which is an error.' },
      { q: 'char a[] = "port"; sizeof a is…', options: ['5', '4', '8', '6'], answer: 0, explain: '4 characters plus the \\0.' },
    ],
    practical: { task: 'Run the program. What does it print for sizeof(struct port)?', accept: ['32'], hint: 'Look at the sizeof line.', explain: '16 bytes of name, 4 of speed, 4 of padding so the 8-byte pointer is 8-aligned, then 8 for peer: 32.' },
  }),

  L({
    id: 'm5-funcptr', title: 'Function pointers', level: 'intermediate',
    summary: 'Code has addresses too. Store them in variables, pass them as callbacks, and build dispatch tables.',
    prerequisites: ['m5-voidnull', 'm3-functions', 'm3-typedef'],
    intro: [
      'A function\'s machine code lives in memory, so a function has an address. A **function pointer** stores that address, and calling through it runs the function. `int (*op)(int, int) = add;` declares op as "pointer to a function taking (int, int) and returning int" and points it at add.',
      'The parentheses matter: `int (*op)(int, int)` is a pointer to a function, while `int *op(int, int)` declares a function returning `int *`. A `typedef` makes it readable: `typedef int (*binop)(int, int);` and then `binop op = add;`.',
      'A function name decays to its address (`add` and `&add` are the same), and a call works with or without the star: `op(2, 3)` and `(*op)(2, 3)` are identical. At machine level this is an **indirect call**: the target address is read at run time.',
      'This is how C does a **callback**: qsort calls your comparison function (a **qsort comparator**), and signal handlers and thread start routines work the same way. It also gives the **dispatch table** (an array indexed by command or opcode) and "objects with methods". The Linux kernel uses structs full of function pointers everywhere: `struct file_operations` holds a device\'s read, write and open functions, and `struct net_device_ops` a network driver\'s transmit function.',
    ],
    terms: [
      { term: 'Function pointer', meaning: 'A pointer whose value is the address of a function\'s code.' },
      { term: 'Callback', meaning: 'A function passed to other code, which calls it back at the right moment.' },
      { term: 'Dispatch table', meaning: 'An array (or struct) of function pointers selected by an index or name.' },
      { term: 'Indirect call', meaning: 'A call whose target address is read from a register or memory at run time (call rax).' },
      { term: 'qsort comparator', meaning: 'int cmp(const void *a, const void *b), returning <0, 0 or >0.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>

int add(int a, int b) { return a + b; }
int sub(int a, int b) { return a - b; }
int mul(int a, int b) { return a * b; }

// a name for the type "pointer to a function taking (int, int) and returning int"
typedef int (*binop)(int, int);

// a callback: apply() does not know which operation it runs
int apply(binop f, int x, int y) {
    return f(x, y);
}

// qsort comparator: negative, zero or positive, without overflow
int ascending(const void *a, const void *b) {
    int x = *(const int *)a, y = *(const int *)b;
    return (x > y) - (x < y);
}

int main(void) {
    int (*op)(int, int) = add;        // a function name decays to its address
    printf("op(2, 3) = %d\\n", op(2, 3));
    op = &mul;                        // & is optional
    printf("(*op)(2, 3) = %d\\n", (*op)(2, 3));

    // a dispatch table: index -> function
    struct { const char *name; binop fn; } table[] = {
        { "add", add }, { "sub", sub }, { "mul", mul },
    };
    for (int i = 0; i < 3; i++)
        printf("%s(7, 5) = %d\\n", table[i].name, apply(table[i].fn, 7, 5));

    int v[] = {42, -7, 19, 0, 3};
    qsort(v, 5, sizeof v[0], ascending);  // qsort calls back into ascending
    for (int i = 0; i < 5; i++) printf("%d ", v[i]);
    printf("\\n");
    printf("add lives at %p, sizeof op = %zu\\n", (void *)(uintptr_t)add, sizeof op);
    return 0;
}
`, note: 'Real mode (the simulator does not support function pointers). Step into apply: the same line calls add, sub, then mul, chosen by the value of f. Stepping into qsort shows it calling ascending repeatedly.' },
    internals: [
      '**Compile.** An indirect call becomes `call rax` (or `call QWORD PTR [rax+8]` for a table entry) instead of `call add`.',
      '**Predict.** The CPU guesses the target with its branch predictor. A wrong guess costs a pipeline flush, which is why tight loops over function pointers are slower than direct calls.',
      '**Convert.** A function pointer is 8 bytes on x86-64 Linux. ISO C does not allow converting it to `void *`; POSIX requires that it works (dlsym returns a void * that you convert), and it does here. The program prints add with %p that way. Calling through a pointer of the wrong type (for example a `void (*)(void)` that really points to `int f(int)`) is undefined behaviour, even if it "works".',
      '**Defend.** Overwriting a function pointer or a return address is how many exploits take control: the program "calls" attacker-chosen code. Defences include non-executable data (NX), CET/IBT on newer Intel and AMD CPUs (indirect calls must land on an `endbr64` instruction; you can see it at the start of every function in gcc\'s output on Ubuntu), and function-pointer tables in read-only memory.',
    ],
    experiments: [
      'Add a "div" entry to the table. What should it do when y is 0?',
      'Change ascending to sort in descending order without changing qsort\'s call.',
      'Print sizeof(binop) and the address of each function. Are they close together? Why?',
    ],
    debug: {
      brief: 'The comparator "a minus b" sorts most arrays correctly, but with INT_MIN and INT_MAX in the data the output is not sorted.',
      code: `#include <stdio.h>
#include <stdlib.h>
#include <limits.h>

int by_value(const void *a, const void *b) {
    return *(const int *)a - *(const int *)b;   /* "a minus b" */
}

int main(void) {
    int v[] = {3, INT_MIN, 7, INT_MAX, -2};
    size_t n = sizeof v / sizeof v[0];
    qsort(v, n, sizeof v[0], by_value);
    for (size_t i = 0; i < n; i++) printf("%d ", v[i]);
    printf("\\n");
    return 0;
}
`, realOnly: true,
      hint: 'What is INT_MAX - INT_MIN? Does it fit in an int?',
      rootCause: 'x - y overflows for values far apart: INT_MAX - (-1) or 3 - INT_MIN do not fit in int. Signed overflow is undefined behaviour; gcc at -O0 typically wraps around, so the "difference" gets the wrong sign and qsort receives inconsistent answers. In our run: 3 7 2147483647 -2147483648 -2.',
      fix: 'Compare instead of subtracting: return (x > y) - (x < y);',
    },
    quiz: [
      { q: 'Which declares a pointer to a function taking a char * and returning void?', options: ['void (*f)(char *);', 'void *f(char *);', 'void (f*)(char *);', 'void f(char *)*;'], answer: 0, explain: 'The name and * go in parentheses; without them it declares a function returning void *.' },
      { q: 'binop t[] = {add, sub}; What does t[1](10, 4) return?', options: ['6', '14', '40', 'a compile error'], answer: 0, explain: 't[1] is sub.' },
      { q: 'At machine level, calling through a function pointer becomes…', options: ['an indirect call such as call rax', 'a jump to a fixed address', 'a system call', 'an inline copy of the function'], answer: 0, explain: 'The target is only known at run time.' },
    ],
    practical: { task: 'Run the program. What does sub(7, 5) print?', accept: ['2'], hint: 'Look at the dispatch-table lines.', explain: '7 - 5 = 2, called through table[1].fn.' },
  }),

  L({
    id: 'm5-passptr', title: 'Passing pointers to functions',
    summary: 'C copies every argument. To let a function change your variable, pass its address.',
    prerequisites: ['m5-addrof', 'm3-functions', 'm3-callstack'],
    intro: [
      'C uses **pass by value**: the function receives copies in its own parameters. If `swap(int a, int b)` exchanges a and b, it only exchanges its copies; the caller\'s variables do not change.',
      '**To let a function change your variable, pass its address**: `swap(&x, &y)`. This is **pass by pointer**. The pointer is still copied, but the copy holds the same address, so `*a = *b` writes x itself. People sometimes call it "pass by reference", but C only simulates that with pointers.',
      'Pointers also let a function return extra results, each through an **out-parameter** (`min_max(v, n, &lo, &hi)`), and work on large data without copying it: passing an array or a big struct passes one 8-byte address.',
      'Mark pointer parameters `const` when the function only reads through them (`const int *v`). Such code is **const-correct**: the contract is documented, the compiler enforces it, and callers can pass read-only data.',
    ],
    terms: [
      { term: 'Pass by value', meaning: 'The parameter starts as a copy of the argument; changing it does not affect the caller.' },
      { term: 'Pass by pointer', meaning: 'Passing an address so the function can read and write the caller\'s object.' },
      { term: 'Out-parameter', meaning: 'A pointer parameter used to deliver a result back to the caller.' },
      { term: 'const-correct', meaning: 'Using const on pointer parameters that are only read through.' },
    ],
    program: { code: `#include <stdio.h>

void swap(int *a, int *b) {
    int t = *a;          // read through the pointers...
    *a = *b;
    *b = t;              // ...and write the caller's variables
}

// "return" two results through out-parameters
void min_max(const int *v, int n, int *lo, int *hi) {
    *lo = v[0];
    *hi = v[0];
    for (int i = 1; i < n; i++) {
        if (v[i] < *lo) *lo = v[i];
        if (v[i] > *hi) *hi = v[i];
    }
}

int main(void) {
    int x = 1, y = 2;
    swap(&x, &y);
    printf("x = %d, y = %d\\n", x, y);

    int temps[5] = {21, 17, 30, 25, 19};
    int lo, hi;
    min_max(temps, 5, &lo, &hi);
    printf("min = %d, max = %d\\n", lo, hi);
    return 0;
}
`, note: 'Step into swap and watch the call stack: swap\'s frame has its own a and b, but they hold the addresses of main\'s x and y. The arrows cross from swap\'s frame into main\'s frame.' },
    internals: [
      '**Call.** On x86-64 Linux (System V ABI) the first six integer or pointer arguments travel in registers RDI, RSI, RDX, RCX, R8 and R9. `swap(&x, &y)` puts two stack addresses in RDI and RSI; at -O0 swap stores them in its own frame so the debugger can show them.',
      '**Write.** Only an address crosses the call, so the callee can write anywhere through it. That is powerful and risky: a function that receives `int *` can modify, and with arithmetic walk beyond, whatever the caller handed over.',
      '**Optimize.** The compiler must assume that a write through a pointer might change any object of a compatible type whose address escaped (aliasing). If two pointer parameters never overlap, C99 `restrict` lets you promise that, and the optimizer can keep values in registers; memcpy\'s parameters are declared restrict.',
      '**Return.** Returning a pointer is fine when it points to something that outlives the call: a global, a heap block, or an element of the caller\'s array. Returning the address of the function\'s own local is a bug: see the lifetime lesson.',
    ],
    experiments: [
      'Call swap(&x, &x). What happens, and is it still correct?',
      'Change min_max\'s v parameter to `int *v` and add `v[0] = 0;` inside it. Then make it const again and read the error.',
      'Write a function `void scale(int *v, int n, int k)` that multiplies every element in place.',
    ],
    debug: {
      brief: 'swap is called, but x and y are unchanged. Step into swap and compare its variables with main\'s.',
      code: `#include <stdio.h>

void swap(int a, int b) {
    int t = a;
    a = b;
    b = t;
}

int main(void) {
    int x = 1, y = 2;
    swap(x, y);
    printf("x = %d, y = %d\\n", x, y);
    return 0;
}
`,
      hint: 'Which variables does swap change: main\'s, or its own copies?',
      rootCause: 'swap takes int a and int b by value. It swaps its local copies, which disappear when it returns; main\'s x and y are untouched.',
      fix: 'void swap(int *a, int *b) { int t = *a; *a = *b; *b = t; } and call swap(&x, &y);',
    },
    quiz: [
      { q: 'void f(int n) { n = 5; } int x = 1; f(x); x is…', options: ['1', '5', 'undefined', '0'], answer: 0, explain: 'f changes its copy.' },
      { q: 'void g(int *p) { *p = 5; } int x = 1; g(&x); x is…', options: ['5', '1', 'the address of x', 'a compile error'], answer: 0, explain: 'g writes through the address of x.' },
      { q: 'void h(int *p) { p = NULL; } int x; int *q = &x; h(q); q is…', options: ['still &x', 'NULL', 'undefined', 'a dangling pointer'], answer: 0, explain: 'The pointer itself was passed by value; changing q would need int **.' },
    ],
    practical: { task: 'Run the program. What is max?', accept: ['30'], hint: 'The largest of 21, 17, 30, 25, 19.', explain: 'min_max wrote 30 into main\'s hi through the pointer.' },
  }),

  L({
    id: 'm5-segments', title: 'Text, rodata, data, BSS, heap and stack', level: 'intermediate',
    summary: 'Where each kind of object lives in a running process, shown on a real memory map.',
    prerequisites: ['m5-virtual', 'm5-strstruct', 'm3-storage'],
    intro: [
      'A running program\'s virtual address space is split into regions (mappings), each with its own permissions. **The region an object lives in decides how long it lives, whether it can be written, and what a bug there looks like.**',
      'The **text segment** holds the machine code: readable and executable, not writable. **rodata** holds string literals and `const` globals: read-only. **data** holds globals and statics with a non-zero initial value: read-write. **BSS** holds globals and statics that start as zero: read-write, and they take no space in the executable file.',
      'The **heap** is where malloc gets small blocks; it grows upward with the `brk` system call. Large blocks (128 KiB and more, by default in glibc) and shared libraries are mapped separately with `mmap`, higher up, in the **mmap region**. The **stack** holds local variables, arguments and return addresses; it starts near the top of the user address space and grows down.',
      'You can see all of this in `/proc/<pid>/maps`, or in /proc/self/maps from inside the program. Each line is one mapping: address range, permissions `rwxp`, file offset, device, inode, and the file or region name such as `[heap]` or `[stack]`. Note **section vs segment**: .text and .data are the linker\'s sections; the loader maps segments, each holding several sections with one set of permissions.',
    ],
    terms: [
      { term: 'text segment', meaning: 'Executable machine code (.text). Mapped r-x.' },
      { term: 'rodata', meaning: 'Read-only data: string literals, const globals (.rodata). Mapped r--.' },
      { term: 'data', meaning: 'Initialized writable globals and statics (.data), copied from the file.' },
      { term: 'BSS', meaning: 'Zero-initialized globals and statics (.bss). Only their size is in the file; the kernel provides zero-filled pages.' },
      { term: 'Heap', meaning: 'The region malloc extends with brk; holds dynamically allocated blocks.' },
      { term: 'mmap region', meaning: 'Area where shared libraries, large allocations and other mappings are placed.' },
      { term: 'Stack', meaning: 'Per-thread region for call frames; grows downward.' },
      { term: '/proc/self/maps', meaning: 'Linux file listing the calling process\'s mappings.' },
      { term: 'Section vs segment', meaning: 'Sections (.text, .data…) are the linker\'s units; the loader maps segments, each holding several sections with one set of permissions.' },
    ],
    lab: { id: 'm5-memmap', caption: 'A real /proc/self/maps captured on x86-64 Linux, with the program\'s own objects located in it: code, a string constant, data and BSS globals, a heap block, a 1 MiB mmap block, libc\'s printf and a local variable. Click any mapping for an explanation; compare two runs to see ASLR.' },
    program: { realOnly: true, code: `#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>

int initialized = 42;          // .data
int zeroed;                    // .bss (zero-initialized)
const int limit = 100;         // .rodata
static int calls;              // .bss too: static storage, starts at 0

// Find the /proc/self/maps line that contains addr and print its permissions and name.
void where(const char *what, const void *addr) {
    FILE *f = fopen("/proc/self/maps", "r");
    char line[256];
    uintptr_t a = (uintptr_t)addr;
    while (f && fgets(line, sizeof line, f)) {
        unsigned long lo, hi;
        char perms[5], path[200] = "";
        if (sscanf(line, "%lx-%lx %4s %*s %*s %*s %199s", &lo, &hi, perms, path) >= 3 && a >= lo && a < hi) {
            char *slash = strrchr(path, '/');
            printf("%-18s %p  %s  %s\\n", what, addr, perms, path[0] ? (slash ? slash + 1 : path) : "(anonymous)");
            break;
        }
    }
    if (f) fclose(f);
}

int main(void) {
    int local = 1;                              // stack
    char *heap = malloc(100);                   // heap (small block)
    char *big = malloc(1 << 20);                // 1 MiB: glibc uses mmap for this
    calls++;
    where("main (code)", (const void *)(uintptr_t)main);
    where("\\"literal\\"", "literal");
    where("limit (const)", &limit);
    where("initialized", &initialized);
    where("zeroed", &zeroed);
    where("heap block", heap);
    where("1 MiB block", big);
    where("local", &local);
    printf("zeroed = %d, calls = %d (static storage starts at 0)\\n", zeroed, calls);
    free(big);
    free(heap);
    return 0;
}
`, note: 'Real mode. Each line shows an object\'s real address and the permissions and name of the mapping that contains it. Your executable is called prog in the sandbox. Run it twice: everything moves (ASLR), but the regions stay in the same order.' },
    internals: [
      '**Load.** The kernel and the dynamic loader map the executable (ELF) from the file as several LOAD segments: headers (r--), code (r-x), read-only data (r--) and data+bss (rw-). The extra r-- page right before the rw- one is **RELRO**: the GOT and .dynamic are written while symbols are resolved, then made read-only with mprotect before main runs.',
      '**Zero-fill.** BSS costs nothing in the file: `readelf -S` shows .bss as NOBITS with only a size. In the captured lab map, a 4000-byte zero array fits into the same rw- page as .data; a larger one would get extra anonymous zero pages.',
      '**Allocate.** malloc does not make a system call for every block. glibc grows the heap with brk in large steps (in the captured map, [heap] is 132 KiB although the program itself asked for 64 bytes; stdio\'s buffers took a few KiB more) and serves blocks from it. Requests at or above M_MMAP_THRESHOLD (128 KiB initially; glibc raises it dynamically when such blocks are freed) get their own mmap.',
      '**Grow.** The main thread\'s stack mapping grows automatically when the program touches pages below it, up to the limit set by `ulimit -s` (RLIMIT_STACK, typically 8 MiB). Thread stacks are fixed-size mmap regions.',
      '**Lay out.** Order on x86-64 Linux, low to high: the executable (randomized base, typically 0x55… or 0x56…), the heap a random distance after it, a huge gap, the mmap area with libraries (typically 0x7f…), and the stack at the top. The kernel itself lives in the upper half (addresses starting with 0xffff…) and is not accessible from user mode.',
    ],
    experiments: [
      'In the lab, find which mapping holds banner and which holds main. Why do their permissions differ?',
      'In the program, change the 1 MiB malloc to 100 KiB. Does it move from an anonymous mapping to [heap]?',
      'Add `static int counter = 5;` inside main and locate it. Which region, and why not the stack?',
    ],
    debug: {
      brief: 'count_up(3) worked when count was a global. After moving it into the function, the result is garbage.',
      code: `#include <stdio.h>

int count_up(int n) {
    int count;               // was a global "int count;" before the refactor
    for (int i = 0; i < n; i++) {
        count++;
    }
    return count;
}

int main(void) {
    printf("count = %d\\n", count_up(3));
    return 0;
}
`,
      hint: 'Which region does a global live in, and what is its initial value? What about a local?',
      rootCause: 'A global without an initializer lives in BSS and is guaranteed to start at 0. A local lives on the stack and is NOT initialized: count starts with leftover bytes, so count++ adds to garbage. gcc -Wall warns "\'count\' is used uninitialized"; the simulator flags the first read.',
      fix: 'int count = 0; (or static int count; if it really should keep its value between calls).',
    },
    quiz: [
      { q: 'Where does `static int hits;` (inside a function, no initializer) live?', options: ['BSS', 'the stack', 'the heap', 'rodata'], answer: 0, explain: 'Static storage, zero-initialized: BSS.' },
      { q: 'Where does the text "hello" in printf("hello") live?', options: ['rodata', 'the stack', 'BSS', 'the heap'], answer: 0, explain: 'String literals go to read-only data.' },
      { q: 'Why does BSS take no space in the executable file?', options: ['Its contents are all zero, so only the size is recorded', 'It is compressed', 'It is created by malloc', 'It is stored in the kernel'], answer: 0, explain: 'The loader maps zero-filled pages for it.' },
      { q: 'Which mapping is executable?', options: ['text (r-x)', 'heap (rw-)', 'stack (rw-)', 'rodata (r--)'], answer: 0, explain: 'Only code is mapped with x; data regions are non-executable (NX).' },
    ],
    practical: { task: 'Run the program. What permission string does the mapping holding limit (a const global) have?', accept: ['r--p', 'r--'], hint: 'Look at the "limit (const)" line.', explain: 'const globals go to .rodata, mapped read-only and private.' },
  }),

  L({
    id: 'm5-frames', title: 'Stack frames and return addresses', level: 'intermediate',
    summary: 'What call and ret do, what a stack frame contains, and how the saved RBP chain links the frames.',
    prerequisites: ['m5-segments', 'm3-callstack'],
    intro: [
      'Every function call gets a **stack frame**: a block of stack memory with the function\'s locals, saved registers and what it needs to return. When the function returns, its frame is released just by moving the stack pointer, and the next call reuses the memory.',
      'Two registers manage the stack on x86-64. **RSP**, the stack pointer, always points to the top of the stack, the lowest used address, because the stack grows down. **RBP**, the base or frame pointer, points to a fixed place in the current frame, so locals sit at `[rbp-4]`, `[rbp-0x20]` and so on. gcc keeps RBP as a frame pointer at -O0 (and with -fno-omit-frame-pointer).',
      '`call f` pushes the **return address**, the address of the instruction after the call, then jumps to f. f\'s **prologue / epilogue** build and release its frame. The prologue `push rbp; mov rbp, rsp; sub rsp, N` saves the caller\'s RBP, sets the new frame base and reserves N bytes for locals. The epilogue `leave; ret` restores RSP and the caller\'s RBP, then pops the return address into RIP.',
      'So in every such frame, **[rbp] holds the saved RBP and [rbp+8] holds the return address**. Following the saved RBPs walks from frame to frame back to main; debuggers do this to print a **backtrace**. The program prints those two slots for real.',
    ],
    terms: [
      { term: 'Stack frame', meaning: 'The part of the stack used by one function call: locals, saved registers, return address.' },
      { term: 'RSP', meaning: 'Stack pointer register: address of the top (lowest used address) of the stack.' },
      { term: 'RBP', meaning: 'Base (frame) pointer register: fixed reference point inside the current frame.' },
      { term: 'Return address', meaning: 'Address of the instruction after a call; pushed by call, popped by ret.' },
      { term: 'Saved RBP', meaning: 'The caller\'s RBP, pushed by the prologue and restored by leave.' },
      { term: 'Prologue / epilogue', meaning: 'The instructions at the start/end of a function that build/destroy its frame.' },
      { term: 'Backtrace', meaning: 'The list of active calls, found by walking the frames.' },
    ],
    lab: { id: 'm5-stack', props: { input: 'Ada', protector: false }, caption: 'The real frame gcc builds for a function with a 16-byte local array: buf, then (with the stack protector) a canary, the saved RBP and the return address above it. Step the strcpy, the leave and the ret. With "Ada" everything returns normally; the overflow lesson makes it go wrong.' },
    program: { realOnly: true, code: `#include <stdio.h>
#include <stdint.h>

// With frame pointers (gcc -O0 keeps them), RBP points into each frame:
// [rbp] = the caller's saved RBP, [rbp+8] = the return address.
void show_frame(const char *who, void **fp) {
    printf("%-6s frame base %p, saved rbp %p, return address %p\\n", who, (void *)fp, fp[0], fp[1]);
}

int depth3(int x) {
    int local3 = x * 3;
    printf("depth3: &local3 = %p\\n", (void *)&local3);
    show_frame("depth3", __builtin_frame_address(0));
    return local3;
}

int depth2(int x) {
    int local2 = x * 2;
    printf("depth2: &local2 = %p\\n", (void *)&local2);
    show_frame("depth2", __builtin_frame_address(0));
    return depth3(local2) + 1;
}

int main(void) {
    printf("main is at %p\\n", (void *)(uintptr_t)main);
    printf("depth2 is at %p\\n", (void *)(uintptr_t)depth2);
    int r = depth2(5);
    printf("result %d\\n", r);
    return 0;
}
`, note: 'Real mode. Compare: depth3\'s saved rbp equals depth2\'s frame base (the chain), and each return address lies just after the call instruction in the caller (a few bytes after the caller\'s start address). Open the Registers and Assembly views to see the prologue and leave/ret.' },
    internals: [
      '**Build.** For `void greet(const char *name) { char buf[16]; ... }`, gcc 13.3 at -O0 on Ubuntu emits `push rbp; mov rbp,rsp; sub rsp,0x30` and stores name at [rbp-0x28], the canary at [rbp-0x8] and buf at [rbp-0x20]. Without the stack protector (Debian\'s gcc 12, as in real mode here) it is `sub rsp,0x20` with buf at [rbp-0x10]. Either way the saved RBP is at [rbp] and the return address at [rbp+8], directly above the locals.',
      '**Align.** The System V ABI requires RSP to be 16-byte aligned at every call instruction, so frames are padded to multiples of 16. Leaf functions may use the 128-byte **red zone** below RSP without moving RSP at all.',
      '**Unwind.** Optimized code (-O2) usually omits the frame pointer and uses RBP as an ordinary register. Debuggers and profilers then unwind the stack with DWARF CFI tables (.eh_frame) instead of the RBP chain. That is why the program reads the chain only at -O0 or with -fno-omit-frame-pointer.',
      '**Release.** A returned frame is not erased. Its bytes stay until the next call overwrites them. That is why an uninitialized local often shows a value from an earlier call (see the debug task), and why returning the address of a local is so dangerous.',
      '**Defend.** The return address on the stack is plain data, writable by any bug that writes past a local array. Overwriting it redirects ret. Stack canaries, non-executable stacks, ASLR and Intel CET shadow stacks (on recent CPUs and kernels) all exist to defend this one slot.',
    ],
    experiments: [
      'In the program, add a depth4 called from depth3 and check that the chain continues.',
      'Print the difference between depth2\'s and depth3\'s frame bases. How big is depth3\'s frame?',
      'In the lab, switch the stack protector on and compare where buf sits relative to RBP.',
    ],
    debug: {
      brief: 'check() forgets to initialize attempts, and instead of a random number it prints 1234, the PIN from a different function. Explain why.',
      code: `#include <stdio.h>

void set_pin(void) {
    int pin = 1234;                     /* a local in set_pin's frame */
    printf("set_pin: pin = %d\\n", pin);
}

void check(void) {
    int attempts;                       /* forgot "= 0" */
    printf("check: attempts = %d\\n", attempts);
}

int main(void) {
    set_pin();
    check();
    return 0;
}
`, realOnly: true,
      hint: 'Both functions are called from main, one after the other. Where are their frames?',
      rootCause: 'set_pin and check are called from the same place, so their frames occupy the same stack addresses. At -O0 both functions put their single int local at the same offset from RBP, so attempts reads the bytes pin left behind. Reading an uninitialized local is undefined behaviour (its value is indeterminate); the leftover value is just what this toolchain typically produces. gcc warns "\'attempts\' is used uninitialized".',
      fix: 'Initialize: int attempts = 0;. Also note the security lesson: data from finished calls stays on the stack until overwritten.',
    },
    quiz: [
      { q: 'What does `call f` push?', options: ['The address of the next instruction (the return address)', 'RBP', 'The arguments', 'f\'s address'], answer: 0, explain: 'call pushes the return address and jumps.' },
      { q: 'In a frame built with push rbp; mov rbp, rsp, what is at [rbp+8]?', options: ['The return address', 'The saved RBP', 'The first local', 'The first argument'], answer: 0, explain: '[rbp] is the saved RBP, pushed after the return address, so the return address is 8 bytes above it.' },
      { q: 'The stack grows…', options: ['toward lower addresses', 'toward higher addresses', 'in both directions', 'only with malloc'], answer: 0, explain: 'On x86-64 push decrements RSP.' },
      { q: 'What does `leave` do?', options: ['mov rsp, rbp then pop rbp', 'pop the return address', 'free the heap', 'clear the locals to zero'], answer: 0, explain: 'It discards the frame and restores the caller\'s RBP; ret then pops the return address.' },
    ],
    practical: { task: 'Which register holds the address of the top of the stack on x86-64?', accept: ['rsp', '%rsp', 'the stack pointer', 'stack pointer'], hint: 'SP = stack pointer.', explain: 'RSP; RBP is the frame base.' },
  }),

  L({
    id: 'm5-align', title: 'Alignment and padding', level: 'intermediate',
    summary: 'An 8-byte double wants an address divisible by 8, and that rule puts invisible padding bytes inside structs.',
    prerequisites: ['m5-strstruct', 'm3-struct'],
    intro: [
      'Every type has an **alignment**: its address must be a multiple of that number. On x86-64 Linux, `char` has alignment 1, `short` 2, `int` and `float` 4, `long`, `double` and pointers 8. For these basic types that is **natural alignment**, equal to the size. `_Alignof(T)` (C11) reports it. The platform\'s **ABI** fixes these numbers.',
      'Hardware is the reason. Memory moves in aligned chunks, and an aligned 8-byte value never straddles two cache lines or two pages, so one access is enough. x86-64 tolerates misaligned data (sometimes more slowly), but some instructions (aligned SSE loads such as movaps) and many other CPUs fault on it, and misaligned accesses are not guaranteed to be atomic.',
      'To keep every member aligned, the compiler inserts **padding** inside structs. In `struct { char flag; double value; short id; }`, flag is at offset 0, then 7 padding bytes so value starts at 8, then id at 16, then 6 bytes of **tail padding** so the size, 24, is a multiple of 8. Only 11 of the 24 bytes are data. gcc\'s **packed** attribute removes padding, at the cost of misaligned members.',
      '**offsetof**(type, member), from <stddef.h>, gives a member\'s offset. **Order members from largest to smallest alignment** to remove most padding: the same three fields as double, short, char take 16 bytes. Changing a struct\'s layout breaks any file format or network protocol that depends on it, so parse wire formats field by field.',
    ],
    terms: [
      { term: 'Alignment', meaning: 'The number an object\'s address must be a multiple of; _Alignof(T).' },
      { term: 'Padding', meaning: 'Unused bytes the compiler inserts between or after struct members.' },
      { term: 'Tail padding', meaning: 'Padding at the end so that sizeof is a multiple of the struct\'s alignment, keeping array elements aligned.' },
      { term: 'offsetof', meaning: 'Macro from <stddef.h> giving a member\'s byte offset in its struct.' },
      { term: 'Natural alignment', meaning: 'Alignment equal to the type\'s size (for the basic types up to 8 bytes on x86-64).' },
      { term: 'packed', meaning: 'gcc attribute __attribute__((packed)): no padding; members may be misaligned.' },
      { term: 'ABI', meaning: 'Application binary interface: the platform rules for sizes, alignment, layout and calls (here the System V x86-64 ABI).' },
    ],
    lab: { id: 'm5-layout', caption: 'Type any struct (char, short, int, long, float, double, pointers, arrays). Step through the layout gcc computes on x86-64: each member\'s alignment, the padding before it, the tail padding, and the size if you reorder the members. Every preset is checked against real gcc in the test suite.' },
    program: { realOnly: true, code: `#include <stdio.h>
#include <stddef.h>
#include <stdint.h>

struct loose {          // fields in "natural" order
    char   flag;
    double value;
    short  id;
};

struct tight {          // the same fields, largest alignment first
    double value;
    short  id;
    char   flag;
};

struct __attribute__((packed)) wire {   // gcc extension: no padding at all
    char   flag;
    double value;
    short  id;
};

int main(void) {
    printf("alignof: char %zu, short %zu, int %zu, double %zu, pointer %zu\\n",
           _Alignof(char), _Alignof(short), _Alignof(int), _Alignof(double), _Alignof(void *));

    printf("loose: size %2zu  flag@%zu value@%zu id@%zu\\n", sizeof(struct loose),
           offsetof(struct loose, flag), offsetof(struct loose, value), offsetof(struct loose, id));
    printf("tight: size %2zu  value@%zu id@%zu flag@%zu\\n", sizeof(struct tight),
           offsetof(struct tight, value), offsetof(struct tight, id), offsetof(struct tight, flag));
    printf("wire : size %2zu  flag@%zu value@%zu id@%zu\\n", sizeof(struct wire),
           offsetof(struct wire, flag), offsetof(struct wire, value), offsetof(struct wire, id));

    struct loose arr[2];
    printf("arr[1] starts %td bytes after arr[0]\\n", (char *)&arr[1] - (char *)&arr[0]);

    double d = 0;
    printf("&d %% 8 = %lu (doubles are kept 8-aligned)\\n", (unsigned long)((uintptr_t)&d % 8));
    return 0;
}
`, note: 'Real mode (structs). Compare loose (24 bytes), tight (16 bytes, same fields) and packed wire (11 bytes). arr[1] starts sizeof(struct loose) bytes after arr[0]: that is why tail padding exists.' },
    internals: [
      '**Lay out.** The rule (System V x86-64 ABI, which gcc follows): place each member at the next offset that is a multiple of its alignment; the struct\'s alignment is the largest member alignment; round sizeof up to a multiple of it. Arrays have the alignment of their element type. long double is 16 bytes with alignment 16 on x86-64.',
      '**Copy.** Padding bytes have unspecified values. Copying a struct with memcpy or assignment may or may not copy them, and memcmp of two structs with equal members can report a difference. Writing a struct to a file or a socket also leaks whatever was in the padding, an information-disclosure bug the Linux kernel has had to fix many times.',
      '**Pack.** `__attribute__((packed))` removes padding. gcc then generates code that works for misaligned members, but a pointer to such a member (int *p = &w.x) is assumed to be aligned and can break on strict CPUs; gcc warns with -Waddress-of-packed-member.',
      '**Allocate.** Alignment also applies to the stack and the heap. The ABI keeps RSP 16-aligned at calls, and malloc returns memory aligned for any basic type (16 bytes on x86-64 glibc). For more, C11 has `_Alignas(64)` and `aligned_alloc`, used for example to give each thread\'s counter its own 64-byte cache line.',
    ],
    experiments: [
      'In the lab, try "char a; char b; int c;" and "char a; int c; char b;". Which is smaller, and why?',
      'Add `long double x;` to the lab struct. What happens to the alignment of the whole struct?',
      'In the program, add `char tag;` at the end of struct tight. Does sizeof change? Why not?',
    ],
    debug: {
      brief: 'A 7-byte header arrives from the network: type 1, length 64, id 42. The program copies it into struct hdr and reads length = 10752 and id = 0.',
      code: `#include <stdio.h>
#include <string.h>
#include <stdint.h>

struct hdr {            /* wire format: 1-byte type, 4-byte length, 2-byte id = 7 bytes */
    uint8_t  type;
    uint32_t length;
    uint16_t id;
};

int main(void) {
    /* 7 bytes as they arrive from the network (little-endian fields) */
    unsigned char wire[16] = {0x01, 0x40, 0x00, 0x00, 0x00, 0x2a, 0x00};
    struct hdr h;
    memcpy(&h, wire, sizeof h);
    printf("sizeof(struct hdr) = %zu\\n", sizeof h);
    printf("type=%u length=%u id=%u\\n", h.type, h.length, h.id);
    return 0;
}
`, realOnly: true,
      hint: 'Print offsetof(struct hdr, length). Is it 1, as in the wire format?',
      rootCause: 'The struct has 3 padding bytes after type (length must be 4-aligned) and 2 bytes of tail padding: sizeof is 12, and length is at offset 4, not 1. memcpy copies the wire bytes 1:1, so length is read from wire bytes 4..7 = 00 2a 00 00, which is 0x2a00 = 10752, and id from bytes 8..9, which are 0.',
      fix: 'Parse each field from its wire offset (memcpy(&len, wire + 1, 4), then convert from network byte order if needed), or, gcc-specific, declare the struct __attribute__((packed)) and copy exactly 7 bytes.',
    },
    quiz: [
      { q: 'struct { char a; int b; char c; } has sizeof…', options: ['12', '6', '8', '9'], answer: 0, explain: 'a@0, 3 pad, b@4, c@8, 3 tail pad.' },
      { q: 'struct { int b; char a; char c; } has sizeof…', options: ['8', '6', '12', '4'], answer: 0, explain: 'b@0, a@4, c@5, 2 tail pad to reach a multiple of 4.' },
      { q: 'Why is there tail padding?', options: ['So every element of an array of the struct is aligned', 'To store the struct\'s size', 'For the null terminator', 'Because the CPU reads 8 bytes'], answer: 0, explain: 'arr[1] must start at an address aligned for the struct.' },
      { q: 'What is _Alignof(double) on x86-64 Linux?', options: ['8', '4', '16', '1'], answer: 0, explain: 'double is naturally aligned to 8 there (unlike the old 32-bit i386 ABI, where it was 4 inside structs).' },
    ],
    practical: { task: 'Run the program. What is sizeof(struct loose)?', accept: ['24', '24 bytes'], hint: 'First "loose:" line.', explain: '1 + 7 padding + 8 + 2 + 6 tail padding = 24.' },
  }),
  L({
    id: 'm5-objrep', title: 'Object representation and strict aliasing', level: 'advanced',
    summary: 'Every object is a sequence of bytes you may inspect with unsigned char. Reading it through an unrelated pointer type is undefined behaviour that optimizers exploit.',
    prerequisites: ['m5-voidnull', 'm5-align', 'm1-float', 'm3-union'],
    intro: [
      'Every object is stored as `sizeof` bytes: its **object representation**. An `int` 1000 is `e8 03 00 00` on x86-64; a `float` 1.0 is `00 00 80 3f` (IEEE 754, little-endian); a null pointer is eight `00` bytes on this platform. Some bits may not contribute to the value at all (**padding / trap bits**, such as struct padding). You may look at any object\'s bytes through `unsigned char *`: the **character types** may alias anything.',
      'Reading the same bytes as a DIFFERENT, unrelated type is **type punning**, and the **strict aliasing rule** (C17 6.5p7) restricts it. **Access an object only through its own (compatible) type**, a signed/unsigned or qualified version of it, an aggregate or union containing it, or a character type. Which type counts is the object\'s **effective type**. `*(uint32_t *)&f` reads a float through a `uint32_t` lvalue: undefined behaviour, even though it "works" in a quick test.',
      'Why such a rule? It lets the compiler assume that a store through an `int *` cannot change a `float`, so it can keep values in registers and reorder loads and stores. Ordinary code gets faster; type-punning code can silently break when optimization is on.',
      'There are defined ways to reinterpret bits. Copy them with **memcpy** into an object of the other type (compilers turn a small memcpy into one move instruction), or write one member of a **union** and read another (allowed in C, where the bytes are reinterpreted; not allowed in C++). gcc also offers `-fno-strict-aliasing`, which the Linux kernel builds with.',
    ],
    terms: [
      { term: 'Object representation', meaning: 'The sequence of bytes that stores an object\'s value; sizeof(object) bytes.' },
      { term: 'Character types', meaning: 'char, signed char, unsigned char: may alias any object.' },
      { term: 'Effective type', meaning: 'The type the standard considers an object to have, which decides which lvalues may access it.' },
      { term: 'Strict aliasing rule', meaning: 'C17 6.5p7: access an object only through compatible types (plus a few exceptions).' },
      { term: 'Type punning', meaning: 'Reading the bytes of one type as another type.' },
      { term: 'Padding / trap bits', meaning: 'Bits of a representation that do not contribute to the value (struct padding; none in x86-64 integers).' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <string.h>
#include <stdint.h>

// Print the object representation: the bytes, lowest address first.
void bytes(const char *label, const void *obj, size_t n) {
    const unsigned char *b = obj;          // char types may inspect ANY object
    printf("%-12s", label);
    for (size_t i = 0; i < n; i++) printf(" %02x", b[i]);
    printf("\\n");
}

int main(void) {
    int    i = 1000;
    int    m = -1;
    float  f = 1.0f;
    double d = 0.1;
    char  *p = NULL;
    bytes("int 1000", &i, sizeof i);
    bytes("int -1", &m, sizeof m);
    bytes("float 1.0", &f, sizeof f);
    bytes("double 0.1", &d, sizeof d);
    bytes("NULL", &p, sizeof p);

    // The defined way to reinterpret bits: copy them with memcpy.
    uint32_t bits;
    memcpy(&bits, &f, sizeof bits);
    printf("bits of 1.0f via memcpy = 0x%08x\\n", bits);

    // Reading a different union member than the one last written is also
    // defined in C (the bytes are reinterpreted).
    union { float f; uint32_t u; } pun = { .f = -2.5f };
    printf("bits of -2.5f via union  = 0x%08x\\n", pun.u);
    return 0;
}
`, note: 'Real mode (float, double, unions). Each line is the real byte sequence, lowest address first. Compare float 1.0 with the memcpy line: the same 4 bytes, read as one little-endian uint32_t.' },
    internals: [
      '**Access.** The aliasing rule is about the LVALUE used for the access, not about pointer conversions: converting `float *` to `uint32_t *` is allowed; reading through it is the problem. Memory from malloc has no effective type until you store into it; the first store through a non-character type gives it one.',
      '**Optimize.** Optimizers use the rule through type-based alias analysis (TBAA). In the debug program, `set_and_read(int *i, float *f)` stores 1 through i, 0.0f through f, and returns *i. With gcc 13.3 -O2 the compiler returns the constant 1, assuming f cannot point at an int; at -O0 it reloads and returns 0. gcc -O2 also warns "dereferencing type-punned pointer will break strict-aliasing rules" for the cast in float_bits. Both measured on x86-64 Ubuntu 24.04.',
      '**Copy.** memcpy(&bits, &f, 4) has defined behaviour and costs nothing after optimization: gcc emits a single `movd eax, xmm0`. A union does the same job. C++20 adds std::bit_cast for it.',
      '**Inspect.** Character types can alias anything, which is why memcpy, memset, hexdump code and network parsers work on `unsigned char *`. Use unsigned char, not char: plain char is signed on x86-64, so bytes ≥ 0x80 would print as negative numbers.',
      '**Surprise.** Some representations are not what a beginner expects. -1 is ff ff ff ff (two\'s complement), 0.1 is 9a 99 99 99 99 99 b9 3f (0.1 cannot be represented exactly), and struct padding bytes have unspecified values. Do not compare structs with memcmp or hash their raw bytes unless you control the padding.',
    ],
    experiments: [
      'Add `bytes("int 1", ...)` for the value 1 and for 256. Predict the bytes.',
      'Change -2.5f in the union to 2.5f. Which bit of the result changes?',
      'Print the bytes of a struct { char c; int i; } after setting both members. Which bytes are padding, and what do they contain?',
    ],
    debug: {
      brief: 'This program passes all tests built with -O0. Built with -O2 for release, set_and_read prints 1 instead of 0 and gcc warns about type punning. Which lines are wrong?',
      code: `#include <stdio.h>
#include <stdint.h>

/* Returns the bits of a float, the "quick" way. */
uint32_t float_bits(float f) {
    return *(uint32_t *)&f;
}

int set_and_read(int *i, float *f) {
    *i = 1;
    *f = 0.0f;
    return *i;
}

int main(void) {
    int x = 0;
    printf("bits of 1.0f = 0x%08x\\n", float_bits(1.0f));
    printf("set_and_read = %d\\n", set_and_read(&x, (float *)&x));
    return 0;
}
`, realOnly: true,
      hint: 'Through which types is the int x accessed? Through which type is the float f accessed?',
      rootCause: 'Both functions break the strict aliasing rule. float_bits reads a float through a uint32_t lvalue, and set_and_read writes the int x through a float lvalue. That is undefined behaviour, so the optimizer may assume *f = 0.0f does not change *i and return the 1 it just stored (gcc 13.3 -O2 does exactly that). At -O0, as in this workspace, you see 0, which hides the bug.',
      fix: 'Use memcpy for punning (uint32_t u; memcpy(&u, &f, sizeof u);) or a union; never write an int object through a float *. As a last resort, -fno-strict-aliasing makes gcc stop assuming the rule.',
    },
    quiz: [
      { q: 'Which access is always allowed by C17?', options: ['Reading any object\'s bytes through unsigned char *', 'Reading a float through int *', 'Reading a long through double *', 'Reading an int through float *'], answer: 0, explain: 'Character types may alias every object.' },
      { q: 'On x86-64, what are the bytes of int 1000 at increasing addresses?', options: ['e8 03 00 00', '00 00 03 e8', '03 e8 00 00', '10 00 00 00'], answer: 0, explain: '1000 = 0x3e8, stored little-endian.' },
      { q: 'What is the portable way to get the bits of a float as uint32_t?', options: ['memcpy into a uint32_t', '*(uint32_t *)&f', '(uint32_t)f', '*(int *)f'], answer: 0, explain: 'memcpy copies the representation; (uint32_t)f converts the VALUE (1.0 → 1).' },
    ],
    practical: { task: 'Run the program. What are the bytes of float 1.0, lowest address first?', accept: ['00 00 80 3f', '0000803f', '00 00 80 3f '], hint: 'The "float 1.0" line.', explain: '1.0f = 0x3f800000, stored little-endian as 00 00 80 3f.' },
  }),

  L({
    id: 'm5-lifetime', title: 'Object lifetime and ownership', level: 'intermediate',
    summary: 'Static, automatic and allocated storage: how long each object lives, and who is responsible for ending it.',
    prerequisites: ['m5-segments', 'm5-frames', 'm3-scope'],
    intro: [
      'Every object has a **lifetime**: the part of the run during which storage is reserved for it and it keeps its value. Outside its lifetime the object does not exist, and any pointer to it becomes a **dangling pointer**. Using it is undefined behaviour.',
      'C has four kinds of **storage duration**. **Static**: globals and `static` locals live for the whole program and start as zero unless initialized. **Automatic**: ordinary locals and parameters live from entry into their block until the block ends (in practice, in the function\'s stack frame). **Allocated**: blocks from malloc/calloc/realloc live until free. **Thread**: `_Thread_local` objects, one per thread.',
      'Scope and lifetime are different things. Scope is where a NAME is visible (compile time). Lifetime is when the OBJECT exists (run time). A `static` local has block scope but static lifetime; a heap block has no name at all, only pointers to it.',
      'C has no garbage collector, so programs follow an ownership convention: **each block has exactly one owner, which frees it once**. A function that returns malloc\'d memory makes an **ownership transfer** to the caller ("the caller must free the result"). A function that only uses a pointer during the call is not the owner: it may only **borrow** the block. Write the contract in a comment, as in the program.',
    ],
    terms: [
      { term: 'Lifetime', meaning: 'The period of execution during which an object exists and keeps its value.' },
      { term: 'Storage duration', meaning: 'Static, automatic, allocated or thread: decides the lifetime.' },
      { term: 'Dangling pointer', meaning: 'A pointer to an object whose lifetime has ended.' },
      { term: 'Owner', meaning: 'The code responsible for freeing a block.' },
      { term: 'Borrow', meaning: 'Using an object through a pointer without becoming responsible for freeing it.' },
      { term: 'Ownership transfer', meaning: 'Handing responsibility for freeing a block to another part of the code (e.g. by returning it).' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int total;                       // static storage duration: lives for the whole run

// static local: one object for the whole run, initialized once
int next_id(void) {
    static int id = 0;
    return ++id;
}

// automatic storage: a new 'tmp' for every call, gone when the call returns
int square(int x) {
    int tmp = x * x;
    return tmp;                  // returning the VALUE is fine
}

// allocated storage: lives until free(). Ownership passes to the caller.
// Contract: the caller must free() the result.
char *make_name(const char *prefix, int n) {
    char *s = malloc(32);
    if (s == NULL) return NULL;
    snprintf(s, 32, "%s%d", prefix, n);
    return s;
}

// the caller keeps ownership: copy_into only borrows 'dst' for the call
void copy_into(char *dst, size_t cap, const char *src) {
    snprintf(dst, cap, "%s", src);
}

int main(void) {
    int first = next_id();
    int second = next_id();
    printf("ids: %d %d\\n", first, second);
    total = square(7);
    printf("total = %d\\n", total);

    char *name = make_name("Ethernet", 4);      // main now OWNS this block
    if (name == NULL) return 1;
    char local[16];                             // main's own automatic array
    copy_into(local, sizeof local, name);       // lend both to copy_into
    printf("name = %s, local copy = %s\\n", name, local);
    free(name);                                 // the owner releases it...
    name = NULL;                                // ...and forgets the address

    {
        int scoped = 5;                         // lifetime: this block only
        printf("scoped = %d\\n", scoped);
    }
    // 'scoped' no longer exists here; its stack bytes may be reused
    return 0;
}
`, note: 'Real mode (malloc). Watch the regions: total and id in data/BSS, tmp and local on the stack, the name block on the heap. After free(name), name is set to NULL so it cannot dangle.' },
    internals: [
      '**Reserve.** Automatic objects exist exactly as long as their block in the abstract machine. In practice gcc reserves the whole frame at function entry, so a variable in an inner block may share a stack slot with another block\'s variable. After the function returns, the slot is reused by the next call.',
      '**End.** C17 6.2.4p2: "The value of a pointer becomes indeterminate when the object it points to reaches the end of its lifetime." Even printing a dangling pointer\'s value is technically undefined; save the address as a uintptr_t beforehand if you need it for logging.',
      '**Warn.** gcc catches the simplest lifetime bug at compile time: returning the address of a local gives "function returns address of local variable" (-Wreturn-local-addr). gcc then actually returns NULL instead of the dangling address (visible in the disassembly as mov eax, 0), so the caller crashes at once instead of corrupting memory later.',
      '**Own.** Common ownership patterns: create/destroy pairs (fopen/fclose, malloc/free, port_new/port_free); "caller allocates" APIs (snprintf(buf, cap, ...), where the caller owns buf); reference counting for shared objects (the Linux kernel\'s kref, sk_buff users); and arena or pool allocators that free many objects at once.',
    ],
    experiments: [
      'Remove `static` from `static int id = 0;`. What do the two ids become, and why?',
      'Make copy_into keep its dst pointer in a global and use it after main\'s block ends. Which storage duration makes that safe, and which does not?',
      'Turn on the sanitizer in real mode and add `printf("%s", name);` after free. Read the AddressSanitizer report.',
    ],
    debug: {
      brief: 'make_counter returns a pointer to a counter. gcc warns, and the program crashes on the very first *c += 1.',
      code: `#include <stdio.h>

int *make_counter(void) {
    int count = 0;
    return &count;                 /* address of a local */
}

int main(void) {
    int *c = make_counter();
    *c += 1;
    printf("count = %d\\n", *c);
    return 0;
}
`, realOnly: true,
      hint: 'When does count stop existing?',
      rootCause: 'count is an automatic object in make_counter\'s frame; its lifetime ends when make_counter returns, so the returned address would dangle. gcc warns "function returns address of local variable" and, at -O0 in gcc 12 and 13, deliberately returns NULL instead, so *c += 1 dereferences NULL: SIGSEGV. (The standard just says undefined behaviour; other compilers may return the stale address.)',
      fix: 'Give the object a longer lifetime: allocate it (int *c = malloc(sizeof *c); *c = 0; return c; and the caller frees it), make it static, or let the caller own it and pass its address in.',
    },
    quiz: [
      { q: 'What is the lifetime of a static local variable?', options: ['The whole program run', 'Until the function returns', 'Until free', 'Until the end of its block'], answer: 0, explain: 'static gives static storage duration, whatever the scope.' },
      { q: 'char *f(void) { char buf[8] = "hi"; return buf; } The returned pointer is…', options: ['dangling (buf\'s lifetime ended)', 'valid until free', 'valid until the next call to f', 'a copy of the string'], answer: 0, explain: 'buf is automatic; it dies with f\'s frame.' },
      { q: 'A function documented "returns a newly allocated string" means…', options: ['the caller owns the result and must free it', 'the function frees it later', 'the string is in rodata', 'nobody may free it'], answer: 0, explain: 'Ownership is transferred to the caller.' },
      { q: 'Scope vs lifetime: which is a run-time property?', options: ['Lifetime', 'Scope', 'Both', 'Neither'], answer: 0, explain: 'Scope is about where a name is visible in the source.' },
    ],
    practical: { task: 'Run the program. What two ids does it print?', accept: ['1 2', '1, 2', '1 and 2'], hint: 'The static id survives between calls.', explain: 'The static local starts at 0 once; each call increments the same object.' },
  }),

  L({
    id: 'm5-malloc', title: 'malloc, calloc, realloc and free', level: 'intermediate',
    summary: 'Request heap memory at run time, grow it safely, and give it back exactly once.',
    prerequisites: ['m5-lifetime', 'm5-voidnull'],
    intro: [
      'Use the **heap** when the size is only known at run time, or when an object must outlive the function that creates it. **malloc**(n) returns a `void *` to n uninitialized bytes, or NULL on failure. **Sizes are in BYTES**: for n ints write `malloc(n * sizeof *v)`. The library code behind these calls is the **allocator**.',
      '**calloc**(count, size) allocates count × size bytes and fills them with zeros. It also checks that count × size does not overflow, which `malloc(count * size)` does not.',
      '**realloc**(p, newsize) changes a block\'s size. It may grow the block in place, or allocate a new one, copy the old contents and free the old block. So the block may MOVE, and every old pointer into it becomes invalid. On failure it returns NULL and leaves the old block alone, so never write `p = realloc(p, n)`: you would lose your only pointer. Use a temporary.',
      '**free**(p) returns a block to the allocator. **Free each block exactly once**, only with a pointer that malloc, calloc or realloc returned, and do not use it afterwards. `free(NULL)` does nothing, which keeps cleanup code simple.',
    ],
    terms: [
      { term: 'Heap', meaning: 'Memory managed by the allocator for objects with allocated storage duration.' },
      { term: 'malloc', meaning: 'Allocate n bytes, uninitialized. Returns void * or NULL.' },
      { term: 'calloc', meaning: 'Allocate count × size bytes, zero-filled, with an overflow check.' },
      { term: 'realloc', meaning: 'Resize a block, possibly moving it; returns the (possibly new) address or NULL.' },
      { term: 'free', meaning: 'Release a block; every pointer to it now dangles.' },
      { term: 'Allocator', meaning: 'The library code behind malloc and free (glibc ptmalloc on Linux).' },
    ],
    lab: { id: 'm5-heap', props: { scenario: 'realloc' }, caption: 'A heap allocator MODEL: see malloc find and split a free block, realloc grow a block in place when the next block is free, and move it (allocate, copy, free) when it is not. Switch to the "malloc, free and reuse" scenario, or type your own malloc/free/realloc sequence.' },
    program: { realOnly: true, code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    size_t n = 4;
    int *v = malloc(n * sizeof *v);          // n elements, NOT n bytes
    if (v == NULL) { perror("malloc"); return 1; }
    for (size_t i = 0; i < n; i++) v[i] = (int)(i * 10);

    int *z = calloc(n, sizeof *z);           // calloc: zero-filled, overflow-checked n * size
    if (z == NULL) { free(v); return 1; }
    printf("calloc gives %d %d %d %d\\n", z[0], z[1], z[2], z[3]);

    // grow v to 8 elements. Keep the old pointer until realloc succeeds.
    int *tmp = realloc(v, 8 * sizeof *v);
    if (tmp == NULL) { free(v); free(z); return 1; }
    v = tmp;                                 // the block may have MOVED
    for (size_t i = n; i < 8; i++) v[i] = (int)(i * 10);
    n = 8;

    printf("v:");
    for (size_t i = 0; i < n; i++) printf(" %d", v[i]);
    printf("\\n");

    free(v);                                 // every successful allocation is freed once
    free(z);
    free(NULL);                              // allowed: does nothing
    printf("done\\n");
    return 0;
}
`, note: 'Real mode (the simulator has no heap). Watch v in the pointer diagram before and after realloc: if the address changed, the block moved. The System calls tab shows brk when the heap grows.' },
    internals: [
      '**Request.** malloc does not call the kernel each time. glibc keeps a heap obtained with brk (and, for big blocks, separate mmap regions) and hands out pieces of it. The allocator internals lesson shows the chunk headers it uses.',
      '**Round.** The block you get is at least the size you asked for, aligned for any basic type (16 bytes on x86-64 glibc). malloc_usable_size (a glibc extension) reports the real size; you may only rely on the size you requested.',
      '**Edge cases.** malloc(0) may return NULL or a unique pointer that must not be dereferenced (glibc returns a minimum-size block). realloc(p, 0) is a trap: C17 leaves its result implementation-defined, and C23 makes it undefined. Free explicitly instead.',
      '**Overcommit.** On Linux, malloc rarely returns NULL for moderate sizes, because memory is overcommitted: the kernel promises address space and assigns frames on first touch. If RAM really runs out later, the OOM killer ends a process. Still check for NULL: limits (ulimit -v, containers with memory limits such as this workspace\'s 256 MB sandbox) make failures real.',
    ],
    experiments: [
      'Print v before and after realloc. Grow it to 8 ints, then to 100 000 ints. When does the address change?',
      'Replace calloc with malloc and step to the line after it. In the Memory tab the four new cells show `?`: their contents are indeterminate, not zero. Do not print them. Write a loop that stores a value in every element first, then print, and compare with what calloc gives you without the loop.',
      'In the lab, run "malloc, free and reuse". Which block does the malloc(16) after free(p1) get?',
    ],
    debug: {
      brief: 'A real run aborts with "malloc(): corrupted top size" before printing anything. The bug is not on the line where it crashes.',
      code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int count = 8;
    int *ids = malloc(count);              /* bytes, not elements */
    if (ids == NULL) return 1;
    for (int i = 0; i < count; i++)
        ids[i] = 100 + i;
    char *name = malloc(32);
    printf("ids[7] = %d, name at %p\\n", ids[7], (void *)name);
    free(name);
    free(ids);
    return 0;
}
`, realOnly: true,
      hint: 'How many bytes does malloc(count) allocate? How many does the loop write?',
      rootCause: 'malloc(count) allocates 8 BYTES, but the loop writes 8 ints = 32 bytes: a heap buffer overflow (undefined behaviour). glibc gave a 32-byte chunk with 24 usable bytes, so the last writes overwrote the size field of the next chunk (the "top" chunk at the end of the heap). The next allocation, malloc(32) for name, found the corrupted size and glibc aborted (SIGABRT) before printf ran. AddressSanitizer would report the first bad write instead.',
      fix: 'int *ids = malloc(count * sizeof *ids); (or calloc(count, sizeof *ids)). Turn on the sanitizer in real mode to catch such overflows at the faulty line.',
    },
    quiz: [
      { q: 'Allocate an array of n doubles:', options: ['double *d = malloc(n * sizeof *d);', 'double *d = malloc(n);', 'double *d = malloc(sizeof d);', 'double d[n] = malloc(n);'], answer: 0, explain: 'malloc counts bytes; sizeof *d is the element size.' },
      { q: 'p = realloc(p, bigger); returns NULL. What happened to the old block?', options: ['It is still allocated, but you lost your only pointer to it (a leak)', 'It was freed', 'It was moved', 'Its contents were cleared'], answer: 0, explain: 'realloc leaves the old block untouched on failure; use a temporary variable.' },
      { q: 'free(NULL) …', options: ['does nothing', 'crashes', 'is undefined behaviour', 'frees the whole heap'], answer: 0, explain: 'The standard defines free(NULL) as a no-op.' },
      { q: 'What does calloc guarantee that malloc does not?', options: ['Zeroed memory and a checked count × size multiplication', 'A faster allocation', 'Memory on the stack', 'Alignment to 64 bytes'], answer: 0, explain: 'malloc memory has indeterminate contents.' },
      { q: 'int *m = malloc(4 * sizeof *m); and nothing is stored yet. What does m[2] hold?',
        options: ['An indeterminate value: it must be written before it is read', '0', 'The value of m[1]', 'NULL'], answer: 0,
        explain: 'malloc does not initialize the block. Reading m[2] before writing it gives no reliable value (and for some types is undefined behavior); the simulator warns and shows an arbitrary number. Assign every element first, or use calloc when you need zeros.' },
    ],
    practical: { task: 'Run the program. What is the last number printed on the "v:" line?', accept: ['70'], hint: 'After realloc, v has 8 elements, each i × 10.', explain: 'v[7] = 7 × 10 = 70, written after the block was grown.' },
  }),

  L({
    id: 'm5-heapbugs', title: 'Leaks, dangling pointers, double free and use-after-free', level: 'intermediate',
    summary: 'The four classic heap bugs: what the standard says, what glibc typically does, and how to catch them.',
    prerequisites: ['m5-malloc'],
    intro: [
      'A **memory leak** is a block that is never freed after its last pointer is lost or forgotten. It is not undefined behaviour, and the memory comes back when the process exits. But a long-running program (a daemon, a switch\'s control-plane process) that leaks a little per request eventually runs out of memory.',
      'A **dangling pointer** still holds the address of a block (or local) whose lifetime ended. Using it is a **use-after-free** (UAF). The allocator reuses freed blocks quickly, so the "freed" memory usually already belongs to someone else: reads return their data, writes corrupt it. UAF is one of the most exploited bug classes in C and C++ programs.',
      'A **double free** passes the same block to free twice. The allocator may then list the block as free twice, and two later mallocs return the same memory. glibc keeps recently freed small blocks in its **tcache**, detects the common cases there, and kills the program with SIGABRT, e.g. "free(): double free detected in tcache 2".',
      'In C17 all three (use after free, double free, freeing a pointer not from malloc) are **undefined behaviour**: nothing is promised, not even a crash. **Do not trust what a run shows; use tools.** **AddressSanitizer** (`-fsanitize=address`, this workspace\'s real-mode sanitizer option) keeps freed blocks in **quarantine** and reports the first bad access. Valgrind and gcc\'s -Wuse-after-free / -Wfree-nonheap-object warnings catch more.',
    ],
    terms: [
      { term: 'Memory leak', meaning: 'Allocated memory that is never freed although the program no longer needs it.' },
      { term: 'Use-after-free (UAF)', meaning: 'Reading or writing a block after it was freed.' },
      { term: 'Double free', meaning: 'Calling free twice on the same block.' },
      { term: 'AddressSanitizer (ASan)', meaning: 'Compiler instrumentation that detects out-of-bounds access, UAF and double free at run time.' },
      { term: 'Quarantine', meaning: 'ASan keeps freed blocks unused for a while, so a UAF hits "poisoned" memory and is reported.' },
      { term: 'tcache', meaning: 'glibc\'s per-thread cache of recently freed small blocks (since glibc 2.26).' },
    ],
    lab: { id: 'm5-heap', props: { scenario: 'bugs' }, caption: 'The allocator MODEL under attack: free p1, free it again (double free), then write through the dangling p1 and watch the write land on the free list\'s own link, so the next malloc follows a corrupted pointer. glibc\'s real reactions are described in each step.' },
    program: { realOnly: true, code: `#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>

// Frees *pp and sets the caller's pointer to NULL, so it cannot dangle.
void free_and_null(char **pp) {
    free(*pp);
    *pp = NULL;
}

int main(void) {
    char *a = malloc(24);
    if (a == NULL) return 1;
    strcpy(a, "config A");
    uintptr_t old = (uintptr_t)a;      // remember the address as a NUMBER

    char *alias = a;                   // a second pointer to the same block
    free_and_null(&a);                 // a is NULL now...
    (void)alias;                       // ...but alias still holds the old address: dangling

    char *b = malloc(24);              // a new, same-sized request
    if (b == NULL) return 1;
    strcpy(b, "config B");
    printf("new block reuses the old address: %s\\n", (uintptr_t)b == old ? "yes" : "no");
    // Reading *alias now would be use-after-free (undefined behaviour). With this
    // allocator it would most likely print "config B": someone else's data.

    if (a == NULL) printf("a is NULL, so a second free(a) is harmless: free(NULL) does nothing\\n");
    free(a);

    for (int i = 0; i < 3; i++) {
        char *tmp = malloc(100);
        if (tmp == NULL) return 1;
        snprintf(tmp, 100, "request %d", i);
        // forgetting free(tmp) here would leak 100 bytes per iteration
        free(tmp);
    }
    free(b);
    printf("all blocks freed exactly once\\n");
    return 0;
}
`, note: 'Real mode. The new block gets the freed block\'s address: that is why a dangling pointer is dangerous. Compare the two addresses safely as integers. Then enable the sanitizer and add `printf("%s\\n", alias);` after malloc(24) to see ASan report heap-use-after-free.' },
    internals: [
      '**Cache.** glibc keeps freed small blocks in per-thread **tcache** bins (up to 7 blocks per size class by default), stored as a singly linked list INSIDE the freed blocks. The next malloc of the same size class pops the most recently freed block. That is why b got exactly a\'s old address.',
      '**Check.** Since glibc 2.29, each tcache entry also stores a "key" that marks the block as being in the tcache; free checks it and aborts with "free(): double free detected in tcache 2". Since 2.32 the list pointers are mangled ("safe-linking") to make a corrupted pointer harder to exploit. Other bins have other checks (for example "double free or corruption (fasttop)"). None of this catches every case.',
      '**Exploit.** A UAF write into a freed block overwrites the allocator\'s list link. The next mallocs may then return an address chosen by whoever wrote the data, giving an attacker a write anywhere in memory. This is the essence of many heap exploits.',
      '**Detect.** ASan replaces malloc and free, surrounds blocks with poisoned "redzones", delays reuse of freed memory (quarantine) and checks every load and store against a shadow map. It slows the program roughly 2× and uses more memory, so it is a testing tool, not a production setting. LeakSanitizer (part of ASan on Linux) reports leaks at exit; this workspace runs ASan with leak detection off.',
    ],
    experiments: [
      'Remove the free(tmp) in the loop and run with the sanitizer. Does anything report it? (Leak detection is off here; under plain ASan with LeakSanitizer on, it would.)',
      'In the lab, run the bugs scenario, then reset and try: malloc 24, free p1, malloc 24. Which address does p2 get?',
      'Replace free_and_null(&a) with free(a) and keep the second free(a) below. What happens in a normal run? With the sanitizer?',
    ],
    debug: {
      brief: 'An error path frees name a second time. A real run aborts. Which message does glibc print, and why does the "port Ethernet0" line sometimes not appear?',
      code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    char *name = malloc(16);
    strcpy(name, "Ethernet0");
    printf("port %s\\n", name);
    free(name);
    /* ... later, in an error path ... */
    free(name);
    printf("done\\n");
    return 0;
}
`, realOnly: true,
      hint: 'Count the calls to free(name). Then think about stdout buffering when output is not a terminal.',
      rootCause: 'The block is freed twice: undefined behaviour. glibc (2.36 and 2.39, tested) finds the block already in its tcache and aborts with "free(): double free detected in tcache 2" (SIGABRT). gcc 12+ warns at compile time: "pointer \'name\' used after \'free\'" (-Wuse-after-free). When stdout is a pipe or file it is fully buffered, and abort() does not flush it, so the earlier printf output is lost; on a terminal it is line-buffered and appears.',
      fix: 'Free once. After free, set the pointer to NULL (free(name); name = NULL;) so a later free(name) is harmless, and give each block one clear owner.',
    },
    quiz: [
      { q: 'Which of these is NOT undefined behaviour in C17?', options: ['A memory leak', 'A double free', 'Reading freed memory', 'free() of a pointer into the middle of a block'], answer: 0, explain: 'A leak wastes memory but is well-defined.' },
      { q: 'char *a = malloc(24); free(a); char *b = malloc(24); With glibc, b most likely…', options: ['equals a\'s old address', 'is NULL', 'is far away from a', 'crashes'], answer: 0, explain: 'tcache returns the most recently freed block of the same size class.' },
      { q: 'What does setting a pointer to NULL after free protect against?', options: ['Double free and accidental reuse through THAT pointer', 'All use-after-free bugs', 'Leaks', 'Buffer overflows'], answer: 0, explain: 'Other copies (aliases) of the address still dangle.' },
      { q: 'Which tool reports a heap-use-after-free at the faulty line?', options: ['AddressSanitizer', 'gcc -O2', 'strace', 'ldd'], answer: 0, explain: 'ASan instruments every memory access.' },
    ],
    practical: { task: 'Run the program. Does the new 24-byte block reuse the old address? (yes/no)', accept: ['yes', 'y'], hint: 'First output line.', explain: 'glibc\'s tcache hands back the most recently freed block of the same size.' },
  }),

  L({
    id: 'm5-overflow', title: 'Buffer overflows and stack overflow', level: 'advanced',
    summary: 'Writing past an array reaches neighbouring data and, on the stack, the saved RBP and return address. Recursing too deep exhausts the stack itself.',
    prerequisites: ['m5-frames', 'm5-heapbugs'],
    intro: [
      'A **buffer overflow** writes past the end (or before the start) of an array. **C does not check bounds**: `buf[16] = x` on a 16-element array simply writes the next byte in memory. The standard calls it undefined behaviour; in practice it overwrites whatever object lies next. Typical culprits: strcpy, strcat, sprintf, gets (removed from C11), and an **off-by-one** loop with `<=` instead of `<`.',
      'On the stack, the next things above a local array are other locals, then (on some builds) the **stack canary**, the saved RBP and the function\'s return address. An overflow that reaches the return address controls where `ret` jumps: the classic **stack smashing** attack. The **stack protector** (gcc -fstack-protector-strong, on by default in Ubuntu\'s gcc; not in Debian\'s gcc 12 used by this workspace\'s real mode) places a random canary between the locals and the saved RBP and checks it before returning. If it changed, the program prints `*** stack smashing detected ***: terminated` and aborts, so the corrupted return address is never used.',
      'A **stack overflow** is different: the stack itself runs out, usually through runaway recursion or huge local arrays. The main thread\'s stack is limited (RLIMIT_STACK, typically 8 MiB). Below it the kernel keeps a **guard gap**, so touching it raises SIGSEGV.',
      'Prevention: bounded functions (snprintf, strncpy with care, fgets), length checks before copying, compiler warnings (-Wall -Wextra, -Wstringop-overflow), and testing with AddressSanitizer, which reports stack-buffer-overflow at the exact write. Defences such as **NX / ASLR** only make overflows harder to exploit.',
    ],
    terms: [
      { term: 'Buffer overflow', meaning: 'A write beyond the bounds of an array (buffer).' },
      { term: 'Off-by-one', meaning: 'A loop or size that is one element too large, often <= instead of <, or forgetting the \\0.' },
      { term: 'Stack smashing', meaning: 'Overflowing a stack buffer far enough to overwrite saved registers and the return address.' },
      { term: 'Stack canary', meaning: 'A secret value placed before the saved RBP and checked at function exit (-fstack-protector).' },
      { term: 'Stack overflow', meaning: 'Exhausting the stack\'s size limit, e.g. by deep recursion.' },
      { term: 'Guard gap', meaning: 'Unmapped pages below the stack, so an overflow faults instead of hitting other memory.' },
      { term: 'NX / ASLR', meaning: 'Non-executable data pages, and randomized addresses: defences that make overflows harder to exploit.' },
    ],
    lab: { id: 'm5-stack', props: { input: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', protector: true }, caption: 'Type a name and step strcpy byte by byte through greet\'s real frame layout: buf, unused padding, the canary, the saved RBP, the return address. Toggle the stack protector to compare Ubuntu\'s default build with the workspace\'s Debian build. Try exactly 15, 16, 24 and 25 characters: the outcomes match runs of the real binaries.' },
    program: { realOnly: true, code: `#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <stdint.h>
#include <sys/resource.h>

// Bounded copies: never write more than the destination holds.
void safe_copy(char *dst, size_t cap, const char *src) {
    int need = snprintf(dst, cap, "%s", src);   // always '\\0'-terminates if cap > 0
    if (need >= 0 && (size_t)need >= cap)
        printf("  truncated: needed %d bytes + '\\\\0', had %zu\\n", need, cap);
}

// Each call uses some stack: a frame with its locals, saved RBP and return address.
static uintptr_t top;
unsigned long depth(unsigned long n, unsigned long stop) {
    char pad[256];                      // a large local array in every frame
    pad[0] = (char)n;
    if (n == 1) top = (uintptr_t)pad;
    if (n == stop) {
        unsigned long used = (unsigned long)(top - (uintptr_t)pad);
        printf("depth %lu: %lu bytes of stack below the first frame, %lu per call\\n", n, used, used / (n - 1));
        return (unsigned char)pad[0];
    }
    return depth(n + 1, stop);
}

int main(void) {
    char name[8];
    safe_copy(name, sizeof name, "Eth0");
    printf("name = %s\\n", name);
    safe_copy(name, sizeof name, "Ethernet100");
    printf("name = %s\\n", name);

    struct rlimit rl;
    if (getrlimit(RLIMIT_STACK, &rl) == 0) {
        if (rl.rlim_cur == RLIM_INFINITY) printf("stack limit: unlimited\\n");
        else printf("stack limit: %lu KiB\\n", (unsigned long)rl.rlim_cur / 1024);
    }
    depth(1, 100);
    return 0;
}
`, note: 'Real mode. safe_copy never writes more than cap bytes and reports truncation. The depth() line measures how much stack each recursive call uses; divide the stack limit by it to estimate the maximum depth.' },
    internals: [
      '**Overflow.** Measured with greet() from the lab (char buf[16]; strcpy(buf, name)) at -O0. With Ubuntu gcc 13.3\'s default -fstack-protector-strong, names up to 24 characters return normally: the 25th byte written, the \\0, lands on the canary\'s lowest byte, which glibc always sets to 0x00 precisely to stop string copies. 25 or more abort with "stack smashing detected". With -fno-stack-protector (and Debian gcc 12.2, whose default it is), 16 or more characters crashed with SIGSEGV or SIGBUS in our tests.',
      '**Guard.** The canary value is chosen randomly at program start and kept in thread-local storage at fs:0x28. -fstack-protector-strong instruments functions with local arrays or address-taken locals; -fstack-protector-all instruments every function. The check costs a few instructions per protected call.',
      '**Blind spots.** Overflows within a struct or between adjacent objects are not caught by the canary at all: the debug program changes vlan, a field next to the array, and nothing complains. _FORTIFY_SOURCE (Ubuntu enables it when optimizing) replaces strcpy, memcpy and friends with checked versions when the compiler knows the destination size, and aborts with "buffer overflow detected".',
      '**Heap.** Heap overflows corrupt the next chunk\'s header or data; glibc may detect the damage later in malloc or free (as in the malloc lesson\'s debug task), far from the faulty line.',
      '**Exhaust.** Stack overflow numbers: the program measured about 300 bytes per depth() call (304 on the sandbox\'s gcc 12, 320 with Ubuntu\'s stack protector), so 8 MiB allows roughly 27 000 levels. Threads usually get 8 MiB stacks from glibc too (the default follows RLIMIT_STACK), and kernel stacks are only 16 KiB on x86-64, which is why kernel code avoids recursion and big locals.',
    ],
    experiments: [
      'In the lab, with the protector on, find the shortest name that aborts. Explain why one character less does not.',
      'In the program, call depth(1, 100000) and run it. Which signal ends it? (Keep the original in mind: tracing 100 000 calls is slow.)',
      'Turn on the sanitizer and change safe_copy to use strcpy. Read the report for "Ethernet100".',
    ],
    debug: {
      brief: 'After copying the 8-character name, the port\'s VLAN changes from 100 to 0. No crash, no warning.',
      code: `#include <stdio.h>

struct port {
    char name[8];
    int  vlan;
};

int main(void) {
    struct port p = { "", 100 };
    const char *src = "Ethernet";          /* 8 characters */
    int i;
    for (i = 0; i <= 8; i++)                /* copies 9 bytes: 8 chars + '\\0' */
        p.name[i] = (i < 8) ? src[i] : '\\0';
    printf("name=%.8s vlan=%d\\n", p.name, p.vlan);
    return 0;
}
`, realOnly: true,
      hint: 'How many bytes does the loop write into name[8]? What lies right after name in the struct?',
      rootCause: 'The loop runs for i = 0..8: 9 writes into an 8-byte array. name[8] is out of bounds (undefined behaviour); in this struct layout the byte after name is the first byte of vlan, the least significant one on x86-64. Writing \\0 there turns 100 (0x64) into 0. The stack protector does not notice: the canary is outside the struct.',
      fix: 'Leave room for the terminator and bound the loop: char name[9] (or more) and for (i = 0; i < 8; i++) … then name[8] = \'\\0\'; or use snprintf(p.name, sizeof p.name, "%s", src), which truncates safely.',
    },
    quiz: [
      { q: 'char buf[16]; strcpy(buf, s); How long may s be (in characters) without overflowing?', options: ['15', '16', '17', '8'], answer: 0, explain: '15 characters plus the \\0 fill 16 bytes.' },
      { q: 'What does the stack protector check, and when?', options: ['That the canary is unchanged, just before the function returns', 'Every array write, as it happens', 'The heap, at free', 'The return address, at call time'], answer: 0, explain: 'The check is in the epilogue, so the overflow itself is not prevented, only its use.' },
      { q: 'Why does the canary\'s lowest byte contain 0x00 in glibc?', options: ['A string copy stops at a zero byte, so it cannot write past the canary while reproducing it', 'For alignment', 'Because it is not random', 'To mark the end of the frame'], answer: 0, explain: 'strcpy cannot copy a \\0 and keep going.' },
      { q: 'Infinite recursion on Linux typically ends with…', options: ['SIGSEGV when the stack limit is exceeded', 'an infinite loop', 'malloc returning NULL', '"stack smashing detected"'], answer: 0, explain: 'The stack hits its guard gap; that is a stack overflow, not a buffer overflow.' },
    ],
    practical: { task: 'Run the program. What does the second "name =" line print?', accept: ['etherne', 'name = etherne'], hint: 'cap is 8: 7 characters plus the \\0.', explain: 'snprintf truncates "Ethernet100" to 7 characters and terminates it.' },
  }),

  L({
    id: 'm5-allocator', title: 'Allocator internals', level: 'advanced',
    summary: 'Inside malloc: block headers, size classes, free lists, splitting, coalescing and fragmentation, with glibc\'s real chunk sizes.',
    prerequisites: ['m5-heapbugs', 'm5-align'],
    intro: [
      'An allocator manages a large region, the heap, and answers two questions fast: "give me n bytes" and "take this block back". Each **chunk / block** carries metadata: a small **header** right before the address malloc returns, holding the block\'s size and a few flag bits. **free(p) reads the size at p − 8**, which is why free needs no size argument.',
      'Free blocks sit on a **free list / bin**, linked through the free blocks themselves: the link lives in the unused payload and costs no extra memory. malloc searches a list for a block big enough (first fit, best fit, or one list per **size class**). If the block is much larger than needed, **splitting** cuts it: the front part is returned and the rest stays free.',
      'free puts a block back. If its neighbour in memory is free too, **coalescing** merges them into one larger block. Without it, memory ends up as many small free pieces: **external fragmentation**, where enough bytes are free in total but no single piece fits. Rounding requests up to the block granularity wastes a little inside each block: **internal fragmentation**.',
      'glibc\'s allocator (ptmalloc2) on x86-64 is the real thing behind malloc in this workspace. Chunks are multiples of 16 bytes, at least 32. The 8-byte size field just before the user pointer has 3 flag bits (PREV_INUSE, IS_MMAPPED, NON_MAIN_ARENA). Small freed chunks go to per-thread **tcache** bins first, then to fastbins, the unsorted bin, and small and large bins. New chunks are carved from the **top chunk** at the end of the heap; big requests use mmap directly. The program reads those headers on a real heap.',
    ],
    terms: [
      { term: 'Chunk / block', meaning: 'A unit of heap memory managed by the allocator, including its header.' },
      { term: 'Header (metadata)', meaning: 'Bookkeeping stored next to a block: its size and flags.' },
      { term: 'Free list / bin', meaning: 'A linked list of free blocks, often one per size class.' },
      { term: 'Splitting', meaning: 'Cutting a large free block into the requested block and a smaller free remainder.' },
      { term: 'Coalescing', meaning: 'Merging adjacent free blocks into one.' },
      { term: 'External fragmentation', meaning: 'Free memory scattered in pieces too small for a request.' },
      { term: 'Internal fragmentation', meaning: 'Unused bytes inside allocated blocks, caused by rounding and minimum sizes.' },
      { term: 'Size class', meaning: 'A range of request sizes served from the same list.' },
      { term: 'Top chunk', meaning: 'glibc: the free space at the end of the heap, from which new chunks are carved.' },
    ],
    lab: { id: 'm5-heap', props: { scenario: 'frag' }, caption: 'A first-fit free-list allocator MODEL. Run "fragmentation without coalescing": after three frees, 176 usable bytes are free in four pieces, yet malloc(100) fails. Then run "the same, with coalescing" and watch neighbours merge. Block sizes use glibc\'s real rounding; the list structure is simplified and labelled as such.' },
    program: { realOnly: true, code: `#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <malloc.h>

// glibc-specific: read the 8-byte "size" field that sits just before the pointer.
// The low 3 bits are flags: 1 = previous chunk in use, 2 = mmapped, 4 = non-main arena.
size_t size_field(void *p) {
    size_t h;
    memcpy(&h, (char *)p - sizeof h, sizeof h);
    return h;
}

int main(void) {
    size_t req[] = {1, 24, 25, 40, 100, 1000};
    char *p[6];
    setvbuf(stdout, NULL, _IONBF, 0);   // unbuffered stdout: printf allocates no buffer
    for (int i = 0; i < 6; i++) {
        p[i] = malloc(req[i]);
        if (p[i] == NULL) return 1;
        size_t h = size_field(p[i]);
        printf("malloc(%4zu): usable %4zu, chunk %4zu bytes, flags %zu\\n",
               req[i], malloc_usable_size(p[i]), h & ~(size_t)7, h & 7);
    }
    for (int i = 1; i < 6; i++)
        printf("p[%d] starts %4lu bytes after p[%d]\\n", i,
               (unsigned long)((uintptr_t)p[i] - (uintptr_t)p[i - 1]), i - 1);

    uintptr_t first = (uintptr_t)p[0];
    free(p[0]);                          // goes into the tcache for 32-byte chunks
    char *again = malloc(10);            // same size class: reused at once (LIFO)
    printf("malloc(10) after free: %s\\n", (uintptr_t)again == first ? "same address as p[0]" : "different address");

    char *big = malloc(200000);          // above the mmap threshold (128 KiB by default)
    if (big == NULL) return 1;
    printf("malloc(200000): flags %zu (2 = obtained with mmap)\\n", size_field(big) & 7);
    free(big);
    free(again);
    for (int i = 1; i < 6; i++) free(p[i]);
    return 0;
}
`, note: 'Real mode, glibc-specific: reading the size field at p − 8 is outside the object you were given, so this is an inspection trick for learning, not portable code. stdout is unbuffered so printf does not allocate between the mallocs.' },
    internals: [
      '**Size.** glibc\'s size rule on x86-64 (request2size): chunk = max(32, (n + 8 + 15) rounded down to a multiple of 16). Measured on glibc 2.36 and 2.39: malloc(1) and malloc(24) → 32-byte chunks with 24 usable bytes; malloc(25) and malloc(40) → 48 (40 usable); malloc(100) → 112 (104 usable); malloc(1000) → 1008 (1000 usable). Usable size is the chunk minus 8, because the next chunk\'s first field (prev_size) is only used while this chunk is free, so an in-use chunk may use it.',
      '**Flag.** In the program the flags are 1 (PREV_INUSE: the chunk before is in use) for heap chunks, and 2 (IS_MMAPPED) for the 200 000-byte block, which got its own mmap because it is above the mmap threshold. Consecutive small mallocs are carved one after another from the top chunk, so the distance between them equals the chunk size.',
      '**Reuse.** tcache (since glibc 2.26) is a per-thread array of 64 singly linked lists for chunks up to 1032 bytes, at most 7 entries each by default, with no locking and no coalescing. That is why malloc(10) right after free(p[0]) returned the same address. Chunks that do not fit there go to fastbins (small, not coalesced immediately) or the unsorted bin, and are sorted into small/large bins later; neighbouring free chunks are coalesced using the PREV_INUSE bit and the prev_size field.',
      '**Compare.** Other allocators make other trade-offs: jemalloc and tcmalloc use size-class "slabs" per thread to reduce contention and fragmentation; the Linux kernel uses the buddy allocator for pages and SLUB caches for objects (module 12); embedded systems often use fixed-size pools with no fragmentation at all.',
      '**Corrupt.** Heap bugs are dangerous because of this design: the metadata lives inline, next to user data. An overflow past a block overwrites the next chunk\'s size; a UAF write overwrites a free-list link. glibc adds integrity checks (the debug task triggers one), but the root fix is in the program.',
    ],
    experiments: [
      'Add malloc(0) and malloc(48) to the req array. Predict the chunk sizes with the rule above, then run.',
      'Free p[2] and p[3] (adjacent 48-byte chunks), then malloc(80) and print its distance from p[5]. Is the freed space reused? (Chunks in the tcache stay marked in use and are not coalesced.)',
      'In the lab, with coalescing off, find a sequence of four operations that makes malloc fail while more than half the heap is free.',
    ],
    debug: {
      brief: 'The trimming loop works and prints "[vlan 100]", then the program aborts with "free(): invalid pointer".',
      code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    char *line = malloc(32);
    if (line == NULL) return 1;
    strcpy(line, "   vlan 100");
    while (*line == ' ')
        line++;                              /* skip leading spaces */
    printf("[%s]\\n", line);
    free(line);
    return 0;
}
`, realOnly: true,
      hint: 'Which address does free receive? Is it one that malloc returned?',
      rootCause: 'line++ moved the pointer 3 bytes into the block, and free(line) passes that address. free reads the "size field" at line − 8, which is really string data, and glibc\'s sanity checks (alignment, plausible size) fail: "free(): invalid pointer" and SIGABRT. In C17 freeing a pointer that malloc did not return is undefined behaviour.',
      fix: 'Keep the original pointer for free: char *buf = malloc(32); char *line = buf; … line++ … free(buf);',
    },
    quiz: [
      { q: 'With glibc on x86-64, what chunk size does malloc(40) use?', options: ['48', '40', '32', '64'], answer: 0, explain: '40 + 8 = 48, already a multiple of 16.' },
      { q: 'How does free(p) know the block\'s size?', options: ['It reads the header stored just before p', 'It scans for a terminator', 'The compiler passes it', 'It asks the kernel'], answer: 0, explain: 'The size field lives at p − 8 in glibc.' },
      { q: '200 bytes are free, split into five separate 40-byte blocks. malloc(100) fails. This is…', options: ['external fragmentation', 'internal fragmentation', 'a leak', 'a double free'], answer: 0, explain: 'Enough memory in total, none of it contiguous.' },
      { q: 'Which allocator step reduces external fragmentation?', options: ['Coalescing adjacent free blocks', 'Splitting', 'Rounding sizes up', 'Using a tcache'], answer: 0, explain: 'Merging restores large contiguous free blocks.' },
    ],
    practical: { task: 'Run the program. What usable size does malloc(100) report?', accept: ['104', '104 bytes'], hint: 'Chunk 112 minus the 8-byte size field.', explain: 'glibc rounds 100 + 8 up to 112; 104 bytes are usable.' },
  }),
];
