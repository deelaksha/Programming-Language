import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 8, status: 'ready' });

// m8-paging split into two parts: the page table (translation), then the page fault (what happens when it fails).
export const parts: Lesson[] = [
  L({
    id: 'm8-paging.1', title: 'Page table',
    summary: 'The MMU translates every virtual address into a physical one. It walks four levels of page tables, and 9 bits of the address pick the entry at each level.',
    prerequisites: ['m8-syscall', 'm1-bitmask'],
    intro: [
      'Every process sees its own **virtual address space**: the pointer values a program prints are virtual addresses. The RAM chips are reached with **physical addresses**. The **MMU** (memory management unit) in the CPU translates one into the other on every memory access. It reads tables the kernel keeps for each process: the **page tables**. So two processes can use the same virtual address and reach different RAM.',
      'Translation works in **pages** of 4096 bytes (4 KiB) on x86-64 Linux. **The low 12 bits of an address are the offset inside the page, and they are copied unchanged.** The bits above them name the page. The tables map that page to a physical **frame**: a page-sized piece of RAM.',
      'On x86-64 the tables form a tree with **4 levels**, read like a postal address: country, city, street, house. A 48-bit address is cut into four 9-bit indexes plus the 12-bit offset. The register **CR3** holds the physical address of the top page table. Each index picks one of 512 entries in a table, which points to the next table, until the last entry gives the frame. The program below models this split for one fixed address and one made-up entry.',
      'Each **page-table entry** (PTE) holds the frame number plus flags. The **Present**, **R/W** (writable), **U/S** (user mode may access it) and **NX** (no execute) bits decide what is allowed. Walking four tables on every access would be slow, so the CPU caches recent translations in the **TLB**.',
    ],
    terms: [
      { term: 'Virtual / physical address', meaning: 'The address a program uses / the address on the memory bus. The MMU translates the first into the second.' },
      { term: 'MMU', meaning: 'Memory Management Unit: the CPU hardware that translates addresses and checks permissions.' },
      { term: 'Page, frame', meaning: 'A 4 KiB block of virtual memory / of physical memory. Pages are mapped to frames.' },
      { term: 'Page table, PTE', meaning: 'Kernel-maintained tables read by the MMU; a page-table entry maps one page and holds its flags.' },
      { term: 'CR3', meaning: 'x86 control register holding the physical address of the current process\'s top-level page table.' },
      { term: 'Present, R/W, U/S, NX bits', meaning: 'PTE flags: mapping exists, writable, user-accessible, not executable.' },
      { term: 'TLB', meaning: 'Translation Lookaside Buffer: a small CPU cache of recent virtual-to-physical translations.' },
    ],
    program: { code: `#include <stdio.h>

int main(void) {
    unsigned long long va = 0x7f0c2fcdb123ULL;      // a 48-bit virtual address
    printf("PML4 index %llu\\n", (va >> 39) & 511);  // bits 47-39
    printf("PDPT index %llu\\n", (va >> 30) & 511);  // bits 38-30
    printf("PD index   %llu\\n", (va >> 21) & 511);  // bits 29-21
    printf("PT index   %llu\\n", (va >> 12) & 511);  // bits 20-12
    printf("offset     %llu\\n", va & 4095);         // bits 11-0

    unsigned long long pte = 0x8000000123456067ULL; // a made-up last-level entry
    printf("present %llu, writable %llu, user %llu, no-exec %llu\\n",
           pte & 1, (pte >> 1) & 1, (pte >> 2) & 1, pte >> 63);
    unsigned long long frame = (pte >> 12) & 0xFFFFFFFFFULL; // bits 47-12
    printf("frame 0x%llx -> physical address 0x%llx\\n", frame, (frame << 12) | (va & 4095));
    return 0;
}
`, note: 'Each printf shifts the address right so the wanted field reaches bit 0, then masks it: & 511 keeps 9 bits (511 = 0x1FF), & 4095 keeps 12. Expect PML4 254, PDPT 48, PD 382, PT 219, offset 291 (0x123). The entry 0x…067 has bits 0, 1 and 2 set (present, writable, user) and bit 63 set (no-exec); its frame 0x123456 followed by the unchanged offset gives physical address 0x123456123.' },
    internals: [
      '**Walk.** Each table has 512 entries of 8 bytes: exactly one 4 KiB page. So a table is itself a page, and 9 bits select an entry. Four levels of 9 bits plus the 12-bit offset make 48 bits: a 256 TiB address space, half of it for user space. The levels are called PML4, PDPT, PD and PT.',
      '**Check the entry.** A 64-bit x86 entry: bit 0 Present, bit 1 R/W, bit 2 U/S, bit 5 Accessed and bit 6 Dirty (set by the CPU on use and on write), bit 7 PS (in a higher-level entry: this entry maps a huge page directly, 2 MiB at the PD level or 1 GiB at the PDPT level), bits 12 and up the frame address, bit 63 NX. The model keeps bits 47–12 for the frame; real entries may use up to bit 51.',
      '**Cache in the TLB.** The CPU keeps recent translations in the **TLB**, so most accesses skip the walk. When the kernel changes or removes a mapping, it must remove stale TLB entries too: invlpg on the local CPU, and an interrupt to other CPUs that may hold the entry. Details (optional): some CPUs support 5-level paging (57-bit addresses, CPU flag la57); the course machine reports `48 bits virtual` and has no la57.',
    ],
    experiments: [
      'Example 1: one page later, 0x7f0c2fcdc123, the address is 4096 larger. Only the PT index changes, from 219 to 220. The offset stays 291 because the low 12 bits did not change.',
      'Example 2: the offset is never translated. 0x7f0c2fcdb000 and 0x7f0c2fcdbfff lie in the same page (same four indexes), at offsets 0 and 4095. Both use the same frame.',
      'Example 3: an entry ending in 0x065 instead of 0x067 has bit 1 (R/W) clear. Reads through it are allowed, but the MMU refuses a write. The next part shows what happens then.',
      'Change va in the program to 0x7f0c2fcdc123 and check Example 1.',
      'Change the entry to 0x0000000123456065 and predict the flag line before running.',
    ],
    debug: {
      brief: 'The PT index of 0x7f0c2fcdb123 should be 219, but the program prints 0.',
      code: `#include <stdio.h>

int main(void) {
    unsigned long long va = 0x7f0c2fcdb123ULL;
    printf("PD index %llu\\n", (va >> 21) & 511);
    printf("PT index %llu\\n", (va >> 12) & 512);   // should be 219
    return 0;
}
`,
      hint: 'Write 512 and 511 in binary. Which one keeps nine bits?',
      rootCause: '512 is 0x200, a single 1 bit (bit 9). & 512 keeps only that bit, and 219 is below 512, so the result is 0. A 9-bit field needs a mask of nine 1 bits: 511 (0x1FF).',
      fix: 'printf("PT index %llu\\n", (va >> 12) & 511);',
    },
    quiz: [
      { q: 'With 4 KiB pages, how many low bits of a virtual address are the offset inside the page?', options: ['9', '12', '21', '48'], answer: 1, explain: '2¹² = 4096. Those bits are copied unchanged into the physical address.' },
      { q: 'Why does each x86-64 page-table level use exactly 9 bits of the address?', options: ['Tradition', 'A table is one 4 KiB page of 8-byte entries: 512 = 2⁹ entries', 'There are 9 flag bits', 'To reach 9 GiB'], answer: 1, explain: '4096 / 8 = 512 entries, so 9 bits select an entry.' },
      { q: 'What does this print?', code: `unsigned long long va = 0x7f0c2fcdb123ULL;\nprintf("%llu\\n", va & 4095);`, options: ['291', '219', '4095', '0'], answer: 0, explain: '& 4095 keeps the low 12 bits, 0x123 = 291: the offset.' },
      { q: 'What is the TLB?', options: ['A CPU cache of recent virtual-to-physical translations', 'The top-level page table', 'The register that holds the top table\'s address', 'A list of free frames'], answer: 0, explain: 'It saves walking four tables on every access. CR3 holds the top table\'s address.' },
    ],
    practical: { task: 'Using the program\'s formula, what is the PT index (bits 20–12) of 0x7f0c2fcdc000, one page after 0x7f0c2fcdb000?', accept: ['220'], hint: 'Adding one page adds 1 to the page number.', explain: 'The PT index of 0x7f0c2fcdb000 is 219; one page later it is 220 (no carry into the PD index, since 219 < 511).' },
  }),

  L({
    id: 'm8-paging.2', title: 'Page fault',
    summary: 'When a translation is missing or forbids the access, the CPU raises a page fault. The kernel then either provides the page or sends SIGSEGV.',
    prerequisites: ['m8-paging.1'],
    intro: [
      'The MMU\'s walk can find no present entry, or an entry that forbids the access (a write to a read-only page, for example). Then the CPU stops the instruction and raises a **page fault** (exception 14). It hands the kernel the faulting address and what was tried: read, write or instruction fetch.',
      'Often this is not an error at all. The kernel leaves memory unmapped on purpose until it is used, like a hotel that hands out a room key only when the guest arrives. It looks up which memory area, or **VMA**, contains the address. If that area allows the access, the kernel provides a page, fills in the entry and lets the instruction run again. No disk I/O makes it a **minor fault**; data read from disk makes it a **major fault**.',
      '**If no VMA contains the address, or the VMA forbids the access, the process gets SIGSEGV**: a segmentation fault. The program below reserves 64 pages with mmap() and counts minor faults with getrusage(). The first touch of each page faults; the second does not.',
    ],
    terms: [
      { term: 'Page fault', meaning: 'CPU exception 14: no valid translation for an access. The faulting address goes into register CR2.' },
      { term: 'VMA', meaning: 'Virtual Memory Area: one contiguous range of a process\'s addresses with the same permissions and backing (each line of /proc/self/maps).' },
      { term: 'Minor / major fault', meaning: 'A fault fixed without disk I/O / one that had to read data from disk. Counted in ru_minflt / ru_majflt.' },
      { term: 'SIGSEGV', meaning: 'The signal sent for an invalid memory access; its default action ends the process.' },
      { term: 'mmap()', meaning: 'A system call that creates a new VMA. MAP_ANONYMOUS asks for memory not backed by a file.' },
      { term: 'getrusage()', meaning: 'Returns resource counters for the process, including ru_minflt, the number of minor faults so far.' },
    ],
    lab: { id: 'm8-paging', props: { mode: 'fault' }, caption: 'Choose an address and an access (read, write, execute) and follow it: the address split, the MMU check, the page fault, the VMA lookup and the kernel\'s fix. Try a read before a write on a fresh heap page, a write to the code page, and NULL.' },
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
    long page = sysconf(_SC_PAGESIZE);
    int pages = 64;
    char *buf = mmap(NULL, (size_t)pages * page, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (buf == MAP_FAILED) { perror("mmap"); return 1; }
    long t0 = minor_faults();
    for (int i = 0; i < pages; i++) buf[(long)i * page] = 1;   // first touch: page fault
    long t1 = minor_faults();
    for (int i = 0; i < pages; i++) buf[(long)i * page] = 2;   // already mapped: no fault
    long t2 = minor_faults();
    printf("first pass over %d pages added at least %d minor faults: %s\\n", pages, pages, t1 - t0 >= pages ? "yes" : "no");
    printf("second pass added no faults: %s\\n", t2 == t1 ? "yes" : "no");
    return munmap(buf, (size_t)pages * page);
}
`, note: 'Runs for real. mmap() only creates a VMA: no RAM yet. The first loop writes one byte per page, so every page faults once; the second loop finds every entry present. Fault counts can differ between machines (huge pages could map all 64 with one fault), so the program prints comparisons. On the course machine and in the sandbox it prints yes and yes; on the course machine the first pass was exactly 64 faults.' },
    internals: [
      '**Look up.** The kernel\'s handler (exc_page_fault → do_user_addr_fault → handle_mm_fault) reads the faulting address from CR2 and the error code the CPU pushed (present?, write?, user?, instruction fetch?). It finds the VMA with find_vma(). No VMA or wrong permissions means SIGSEGV, with si_code SEGV_MAPERR (nothing mapped there) or SEGV_ACCERR (mapped, but not for this access).',
      '**Fill in.** Otherwise it allocates any missing table levels and the page itself. Anonymous memory gets a zero-filled frame. A file mapping gets a page-cache page, read from the file first if it is not cached (a major fault).',
      '**Retry.** The handler returns, and the CPU runs the same instruction again. This time the translation exists, so it succeeds.',
      '**Huge pages and prefaulting (optional).** The course machine has `/sys/kernel/mm/transparent_hugepage/enabled` set to `always [madvise] never`, so only regions that ask with madvise(MADV_HUGEPAGE) get 2 MiB pages, and the program saw one fault per page. With MAP_POPULATE in the mmap flags the kernel fills the pages during mmap() itself, and a test run reported 0 faults in the first pass.',
    ],
    experiments: [
      'Example 1: `char *buf = mmap(...)` for 64 pages, then `buf[0] = 1;`. The VMA allows writes but no entry is present, so the CPU faults. The kernel maps a zeroed frame and the write runs again. One minor fault, no error.',
      'Example 2: `int *p = NULL; *p = 1;`. No VMA contains address 0 (Linux keeps the lowest addresses unmapped), so the kernel sends SIGSEGV with si_code SEGV_MAPERR. Tested with gcc 13.3 on x86-64 Ubuntu.',
      'Example 3: `char *s = (char *)"hi"; s[0] = \'H\';`. The string literal lives in a read-only VMA. The page is present but the write is forbidden: SIGSEGV with si_code SEGV_ACCERR (same test).',
      'In the program, set pages to 256. The first pass adds at least 256 faults.',
      'Write only every second page in the first loop (i += 2). The second loop over all pages then faults on the 32 pages that were skipped.',
    ],
    debug: {
      brief: 'An allocator maps whole pages for a buffer and one PROT_NONE guard page right after them, so running off the end crashes at once. Filling a 5000-byte buffer with memset crashes with a segmentation fault. This program prints the sizes the allocator computes.',
      code: `#include <stdio.h>

// The allocator maps \`pages\` usable pages, then one PROT_NONE guard page after them.
int main(void) {
    long page = 4096;
    long want = 5000;                    // bytes the caller will write
    long pages = want / page;            // usable pages to map
    printf("usable bytes: %ld\\n", pages * page);
    printf("first guard-page byte: buf[%ld]\\n", pages * page);
    printf("last byte written: buf[%ld]\\n", want - 1);
    return 0;
}
`,
      hint: 'How many pages does 5000 / 4096 give in integer arithmetic? Compare the last byte written with the first guard-page byte.',
      rootCause: 'pages = 5000 / 4096 = 1 (integer division rounds down), so only 4096 usable bytes are mapped and the guard page starts at buf[4096]. memset writes up to buf[4999]; the write to buf[4096] hits the guard page, whose VMA forbids access, and the kernel sends SIGSEGV (SEGV_ACCERR). The guard page did its job: a silent overflow became an immediate crash.',
      fix: 'Round up: long pages = (want + page - 1) / page; gives 2 pages (8192 bytes) for 5000.',
    },
    quiz: [
      { q: 'A program touches a page of freshly mmap\'d anonymous memory for the first time. What happens?', options: ['SIGSEGV', 'A minor page fault: the kernel maps a zeroed frame and the instruction runs again', 'A major fault: the page is read from disk', 'Nothing: mmap already provided RAM'], answer: 1, explain: 'The VMA allows the access; only the entry is missing. No disk is involved.' },
      { q: 'A program reads address 0 (NULL). What does the kernel find, and what does it do?', options: ['A read-only page full of zeros', 'No VMA contains address 0, so it sends SIGSEGV with SEGV_MAPERR', 'It maps a new page', 'It returns 0 to the program'], answer: 1, explain: 'Linux keeps the lowest addresses unmapped (vm.mmap_min_addr) so that NULL dereferences fault.' },
      { q: 'What makes a page fault "major"?', options: ['The data had to be read from disk', 'It ended in SIGSEGV', 'It happened in the kernel', 'It mapped a huge page'], answer: 0, explain: 'Major faults wait for I/O; minor faults are fixed from memory alone.' },
      { q: 'After the first loop, why does the second loop over the same 64 pages add no faults?', options: ['Every page now has a present, writable entry', 'getrusage stops counting', 'The TLB holds all pages forever', 'The kernel turned faults off'], answer: 0, explain: 'The first fault on each page installed its entry; later accesses translate without the kernel.' },
    ],
    practical: { task: 'With pages set to 256, how many minor faults would the first pass add on the course machine, where each page faults exactly once?', accept: ['256'], hint: 'One fault per page touched for the first time.', explain: 'Each of the 256 pages is touched once for the first time: 256 minor faults.' },
    revisitedIn: ['m8-cow', 'm8-vm'],
  }),
];
