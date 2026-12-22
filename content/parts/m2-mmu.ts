import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 2, status: 'ready' });

// m2-mmu split into three one-idea parts, each built around the parent's MMU lab.
// Architecture comes before the C course: the C programs are optional models, and each note says so.
export const parts: Lesson[] = [
  L({
    id: 'm2-mmu.1', title: 'Address translation',
    summary: 'Programs use virtual addresses. The MMU translates each one to a physical address by walking the page tables: four levels on x86-64.',
    prerequisites: ['m2-cache', 'm2-buses'],
    intro: [
      'The addresses a program uses are **virtual addresses**. The memory chips are reached with **physical addresses**. The **MMU** (memory management unit), part of every core, translates one into the other on every memory access. Every program gets its own private view of memory.',
      'Memory is divided into pages, normally 4 KiB (4096 bytes). The low 12 bits of an address (2¹² = 4096) are the **page offset**, and **the offset is never translated**. The higher bits form the virtual page number, looked up in the **page table** that the operating system keeps in memory. The result is a physical **frame** number; frame × 4096 + offset is the physical address. A **page** is the virtual block; a frame is the physical one.',
      'On x86-64 with 4-level paging, a 48-bit virtual address splits into four 9-bit indexes and the 12-bit offset. The **CR3** register holds the physical address of the top table (PML4). The hardware reads one 8-byte entry from each level in turn, PML4, PDPT, PD and PT, to reach the frame. That is the **page walk**: like following a street address from country to city to street to house.',
      'Bits 63–48 are not translated. In a **canonical address** they all equal bit 47.',
    ],
    terms: [
      { term: 'Virtual / physical address', meaning: 'The address a program uses / the address sent to the memory hardware.' },
      { term: 'MMU', meaning: 'Memory management unit: translates virtual to physical addresses and checks permissions.' },
      { term: 'Page / frame', meaning: 'A 4 KiB block of virtual memory / of physical memory.' },
      { term: 'Page offset', meaning: 'The low 12 bits of an address: the byte inside the page. Not translated.' },
      { term: 'Page table', meaning: 'In-memory table (a 4-level tree on x86-64) mapping virtual pages to frames.' },
      { term: 'Page walk', meaning: 'The hardware reading one entry per page-table level to translate an address.' },
      { term: 'CR3', meaning: 'x86-64 control register holding the physical address of the current top-level table.' },
      { term: 'Canonical address', meaning: 'On x86-64 with 48-bit addresses, bits 63–48 must all equal bit 47.' },
    ],
    lab: { id: 'm2-mmu', caption: 'Pick "read a stack variable" with the TLB cold and step through the translation: the address splits into four 9-bit indexes and a 12-bit offset, CR3 points at the PML4 table, and each level\'s entry gives the next table until the frame is found. Then enter an address on the same page with a different offset (0x7ffd5c3a1000) and see which fields change.' },
    program: {
      code: `#include <stdio.h>\n\n// Split an x86-64 virtual address (4-level paging, 4 KiB pages) into the\n// four table indexes and the page offset. The address is an example value.\nint main(void) {\n    long va = 0x7ffd5c3a1e20;\n    long offset = va & 0xFFF;               // bits 11..0\n    long pt     = (va >> 12) & 0x1FF;       // bits 20..12: page table index\n    long pd     = (va >> 21) & 0x1FF;       // bits 29..21: page directory index\n    long pdpt   = (va >> 30) & 0x1FF;       // bits 38..30: PDPT index\n    long pml4   = (va >> 39) & 0x1FF;       // bits 47..39: PML4 index\n    printf("VA 0x%lx\\n", va);\n    printf("PML4 %ld, PDPT %ld, PD %ld, PT %ld, offset 0x%lx\\n", pml4, pdpt, pd, pt, offset);\n    printf("virtual page number 0x%lx\\n", va >> 12);\n    return 0;\n}\n`,
      note: 'You do not need to read the C yet: run it and compare the output with the lab. It cuts the example stack address into the same fields the lab shows: 9 bits for each of the four tables and 12 bits of offset. The virtual page number is the address without its last three hex digits (12 bits).',
    },
    internals: [
      '**Split.** offset = bits 11–0, PT index = bits 20–12, PD index = bits 29–21, PDPT index = bits 38–30, PML4 index = bits 47–39. Each table is one 4 KiB page holding 512 entries of 8 bytes, which is why each index is 9 bits (2⁹ = 512). 4 × 9 + 12 = 48 bits.',
      '**Walk.** Each process has its own page tables, so the same virtual address in two processes can map to different physical memory. When the operating system switches to another process, it loads that process\'s top-table address into CR3.',
      '**Edge cases (optional).** Bits 63–48 of a 64-bit address are not used for translation and must all equal bit 47 (a **canonical** address). A non-canonical address raises a general-protection fault (#GP), not a page fault. Newer CPUs also support 5-level paging, which translates 57-bit virtual addresses, and large pages (2 MiB or 1 GiB) that end the walk early.',
    ],
    experiments: [
      'Example 1: 0x7ffd5c3a1e20 splits into PML4 255, PDPT 501, PD 225, PT 417 and offset 0xe20. The offset is just the last three hex digits: 12 bits are exactly three hex digits.',
      'Example 2: 0x7ffd5c3a1000 is on the same page. All four indexes are the same; only the offset changes (to 0x000). The two addresses share one translation.',
      'Example 3: 0x555555554139 (an example code address) splits into PML4 170, PDPT 341, PD 170, PT 340 and offset 0x139. It is on a different page, so it needs its own walk.',
      'In the lab, count the memory reads the walk makes with the TLB cold. Which register says where the first table is?',
    ],
    debug: {
      brief: 'An address-splitting program prints PML4 index 2047 for 0x7ffd5c3a1e20, but a PML4 table has only 512 entries. You do not need to read the C yet: run it and compare the shift and mask with the bit positions in this part.',
      code: `#include <stdio.h>\n\nint main(void) {\n    long va = 0x7ffd5c3a1e20;\n    long pml4 = (va >> 36) & 0xFFF;     // BUG\n    printf("PML4 index %ld\\n", pml4);\n    return 0;\n}\n`,
      hint: 'Which bits hold the PML4 index, and how many bits is an index?',
      rootCause: 'The PML4 index is bits 47–39: 9 bits starting at bit 39. The code shifts by 36 and keeps 12 bits, which mixes in 3 bits of the PDPT index and can give values up to 4095.',
      fix: 'long pml4 = (va >> 39) & 0x1FF;   // 9 bits, 0..511',
    },
    quiz: [
      { q: 'How many bits of an x86-64 virtual address are the page offset with 4 KiB pages?', options: ['12', '9', '48', '4'], answer: 0, explain: '4 KiB = 2¹² bytes.' },
      { q: 'With 4-level paging, how many bits wide is each table index on x86-64?', options: ['9', '12', '8', '16'], answer: 0, explain: 'Each table has 512 = 2⁹ entries.' },
      { q: 'What does CR3 hold?', options: ['The physical address of the top-level page table', 'The last address that faulted', 'The current page offset', 'The number of TLB entries'], answer: 0, explain: 'The walk starts from the table CR3 points to.' },
      { q: 'How many virtual-address bits does x86-64 4-level paging translate?', options: ['48', '64', '32', '57'], answer: 0, explain: '4 × 9 + 12 = 48. 5-level paging adds one more 9-bit level, for 57.' },
    ],
    practical: { task: 'What is the PML4 index (bits 47–39) of virtual address 0x7ffd5c3a1e20? (decimal)', accept: ['255'], hint: 'Shift right by 39 and keep 9 bits; the program prints it.', explain: '0x7ffd5c3a1e20 >> 39 = 0xFF = 255.' },
  }),

  L({
    id: 'm2-mmu.2', title: 'TLB',
    summary: 'The TLB caches recent translations, so most memory accesses need no page walk at all.',
    prerequisites: ['m2-mmu.1'],
    intro: [
      'A 4-level page walk reads four page-table entries from memory before the real access can even start. Doing that every time would make every load and store several times slower.',
      'So the MMU keeps recent translations in a small cache of its own: the **TLB** (translation lookaside buffer). It maps a virtual page number straight to a physical frame, with the page\'s permissions. **A TLB hit needs no walk; a TLB miss triggers one**, and the result is stored in the TLB for next time.',
      'One TLB entry covers a whole 4 KiB page, so every access within that page uses the same entry. Programs tend to use nearby data (locality, as with caches), so a small TLB serves most accesses. Entry counts vary by CPU, from dozens in the first level to a few thousand in a second level.',
      'An entry can go out of date when a mapping changes. A **TLB flush** throws such entries away; a **TLB shootdown** asks the other cores to drop theirs too.',
    ],
    terms: [
      { term: 'TLB', meaning: 'Translation lookaside buffer: a cache of recent virtual page → physical frame translations.' },
      { term: 'TLB hit / miss', meaning: 'The translation is / is not in the TLB. A miss causes a page walk.' },
      { term: 'TLB flush', meaning: 'Throwing away TLB entries that may no longer be correct.' },
      { term: 'TLB shootdown', meaning: 'Asking other cores to drop a stale TLB entry after a mapping changes.' },
    ],
    lab: { id: 'm2-mmu', caption: 'Translate "read a stack variable" with the TLB cold and note the "memory reads for translation" count. Then switch to TLB warm and translate it again: the four table reads are skipped and the count drops to 0.' },
    program: {
      code: `#include <stdio.h>\n\n// A tiny TLB model: it remembers the last 2 translated page numbers.\nint main(void) {\n    long tlb[2] = {-1, -1};\n    long pages[6] = {0x7ffd5c3a1, 0x7ffd5c3a1, 0x555555554, 0x7ffd5c3a1, 0x555555555, 0x555555554};\n    int next = 0, walks = 0;\n    for (int i = 0; i < 6; i++) {\n        int hit = tlb[0] == pages[i] || tlb[1] == pages[i];\n        if (!hit) {\n            walks++;                        // 4 memory reads: PML4, PDPT, PD, PT\n            tlb[next] = pages[i];\n            next = 1 - next;                // replace entries in turn\n        }\n        printf("page 0x%lx: TLB %s\\n", pages[i], hit ? "hit" : "miss -> page walk");\n    }\n    printf("%d page walks for 6 accesses\\n", walks);\n    return 0;\n}\n`,
      note: 'You do not need to read the C yet: run it and read the hit and miss lines. The model TLB holds only 2 entries (real TLBs hold many more; the number varies by CPU). Repeated accesses to the same page hit. The fifth access brings in a third page, which pushes out the oldest entry (the stack page). The last access still hits, because its page was not the one pushed out.',
    },
    internals: [
      '**Look up.** A TLB is looked up by virtual page number. On a hit it supplies the frame number and the permission bits, and the page offset is attached unchanged. Many CPUs have separate first-level TLBs for instructions and data, and a larger shared second-level TLB.',
      '**Walk on a miss.** x86-64 hardware walks the page tables by itself. The page-table entries it reads are ordinary memory, so they can be in the data caches, which makes many walks cheaper than four trips to DRAM.',
      '**Keep it correct (optional).** When the operating system switches processes, the old process\'s translations must not be used for the new one. Tagging TLB entries with a process-context identifier (PCID) avoids flushing the whole TLB on every switch. When the kernel changes or removes a mapping, it must invalidate the old entry on every core that may have it cached (a TLB shootdown). Large pages (2 MiB or 1 GiB) let one entry cover much more memory.',
    ],
    experiments: [
      'Example 1: A program reads 1000 numbers that all lie in one 4 KiB page. The first access misses in the TLB and walks the tables. The other 999 hit the same entry.',
      'Example 2: Addresses 0x7ffd5c3a1e20 and 0x7ffd5c3a1004 have the same virtual page number (0x7ffd5c3a1), so after the first is translated, the second is a TLB hit.',
      'Example 3: A program touches one byte in each of 10 000 different pages, more pages than the TLB can hold. Almost every access misses and walks the tables, even if the data itself is cached.',
      'In the lab, translate a code address (0x555555554139, read) cold and then warm. How many memory reads does each need?',
    ],
    debug: {
      brief: 'The kernel moves a page to a different physical frame and updates its page-table entry, but a program on another core keeps reaching the old frame for a while. The page table is correct. What was forgotten?',
      hint: 'Where does that other core get its translation from on most accesses?',
      rootCause: 'The other core still has the old translation in its TLB. A TLB hit skips the page walk, so the updated entry in memory is never read. The hardware does not automatically keep TLBs in step with page-table changes.',
      fix: 'After changing a mapping, the kernel invalidates the stale entry on its own core (on x86-64, the invlpg instruction) and sends a TLB shootdown to the other cores that may cache it.',
    },
    quiz: [
      { q: 'With a cold TLB, how many page-table entries does a 4-level x86-64 walk read?', options: ['4', '1', '12', '0'], answer: 0, explain: 'One entry each from PML4, PDPT, PD and PT.' },
      { q: 'What does a TLB store?', options: ['Recent virtual page → physical frame translations', 'Recently used data bytes', 'The page tables of every process', 'Branch predictions'], answer: 0, explain: 'It is a cache for translations, not for data.' },
      { q: 'Two addresses differ only in their last three hex digits. After the first is translated, is the second a TLB hit?', options: ['Yes: they are on the same 4 KiB page', 'No: every address needs its own entry', 'Only if both are reads', 'Only with 5-level paging'], answer: 0, explain: 'The last three hex digits are the 12-bit page offset, which is not translated.' },
      { q: 'What happens on a TLB miss on x86-64?', options: ['The hardware walks the page tables and stores the result in the TLB', 'The program crashes', 'The access is skipped', 'The operating system is always called'], answer: 0, explain: 'x86-64 walks the tables in hardware; only a missing or forbidden page involves the kernel.' },
    ],
    practical: { task: 'In the TLB program, how many page walks are reported for the 6 accesses? (number)', accept: ['3', 'three'], hint: 'Count the "miss" lines in the output.', explain: 'Only the first access to each of the three pages misses: 0x7ffd5c3a1, 0x555555554 and 0x555555555. The 2-entry TLB pushes out the stack page, but it is not used again, so there are 3 walks.' },
  }),

  L({
    id: 'm2-mmu.3', title: 'Access protection',
    summary: 'Each page-table entry carries permission bits: present, writable, user, no-execute. A forbidden access causes a page fault, which Linux turns into SIGSEGV.',
    prerequisites: ['m2-mmu.2'],
    intro: [
      'A page-table entry holds more than a frame number. Its **permission bits** are a door badge for the page: **P** (present: the mapping exists), **R/W** (writable), **U/S** (user programs may access it, or only the kernel) and **NX** (no-execute: the CPU must not run instructions from it). The MMU checks them on every access, using the copy cached in the TLB on a hit.',
      'If an access breaks the rules (page not present, a write to a read-only page, user code touching kernel memory, or executing data), the CPU raises a **page fault** and the kernel decides what to do. For an invalid access, Linux sends the program the signal **SIGSEGV**; by default it is killed with "Segmentation fault".',
      'Not every page fault is an error. With **demand paging**, a page gets its physical frame only at first touch, via a fault. **Copy-on-write** shares a page read-only and copies it at the first write, again via a fault.',
      'Linux uses these bits to protect a program from itself and from others. Code is readable and executable but not writable. Data and the stack are writable but not executable. Kernel pages are kernel-only. **Page 0 is never mapped**, so using address 0 (a "null pointer") faults instead of silently reading something.',
    ],
    terms: [
      { term: 'P / R/W / U/S / NX', meaning: 'Page-table bits: present, writable, user-accessible, no-execute.' },
      { term: 'Page fault', meaning: 'CPU exception when a translation is missing or a permission check fails.' },
      { term: 'SIGSEGV', meaning: 'The signal Linux sends a program for an invalid memory access ("Segmentation fault").' },
      { term: 'Demand paging', meaning: 'Giving a page its physical frame only when it is first touched, via a page fault.' },
      { term: 'Copy-on-write', meaning: 'Sharing a page read-only and copying it at the first write, again via a page fault.' },
    ],
    lab: { id: 'm2-mmu', caption: 'Try the example buttons: "write to code", "execute global data", "NULL pointer" and "user reads kernel". Each one stops at a different check: read which bit refused the access. Then try "non-canonical": it fails before any table is read, with a different kind of fault.' },
    program: {
      code: `#include <stdio.h>\n\n#define P  1   // bit 0: present\n#define RW 2   // bit 1: writable\n#define US 4   // bit 2: user mode may access\n#define NX 8   // no-execute (bit 63 on x86-64; bit 3 in this small model)\n// Model of the MMU permission check for an access by a user program.\nconst char *check(int flags, char access) {\n    if (!(flags & P)) return "page fault (not present)";\n    if (!(flags & US)) return "page fault (kernel-only page)";\n    if (access == 'w' && !(flags & RW)) return "page fault (read-only)";\n    if (access == 'x' && (flags & NX)) return "page fault (no-execute)";\n    return "allowed";\n}\n\nint main(void) {\n    int code = P | US, data = P | RW | US | NX, kernel = P, null_page = 0;\n    printf("read code:    %s\\n", check(code, 'r'));\n    printf("write code:   %s\\n", check(code, 'w'));\n    printf("execute data: %s\\n", check(data, 'x'));\n    printf("write data:   %s\\n", check(data, 'w'));\n    printf("read kernel:  %s\\n", check(kernel, 'r'));\n    printf("read NULL:    %s\\n", check(null_page, 'r'));\n    return 0;\n}\n`,
      note: 'You do not need to read the C yet: run it and read the six results. Each page has a set of permission bits; the check refuses an access the bits do not allow. The bit values for P, R/W and U/S are the real x86-64 positions; NX is really bit 63, moved to bit 3 here to keep the model small.',
    },
    internals: [
      '**Check.** Entry bits (x86-64): bit 0 P, bit 1 R/W, bit 2 U/S, bits 51–12 the physical frame address, bit 63 NX. The MMU also sets an Accessed bit and a Dirty bit so the kernel knows which pages were used or modified. Permissions combine across the four levels: user code may write a page only if every level allows both writing and user access, and NX set at any level forbids execution.',
      '**Fault.** Page faults are not always errors. Linux gives memory its physical frames lazily: the first touch of a newly allocated page faults, and the kernel then allocates a frame and fills in the entry (**demand paging**). **Copy-on-write** works the same way.',
      '**Signal.** Only an access that no mapping allows becomes SIGSEGV. An address that is not canonical (bits 63–48 not all equal to bit 47) is refused before any table is read, with a general-protection fault (#GP) instead of a page fault; Linux also reports it to the program as SIGSEGV.',
    ],
    experiments: [
      'Example 1: Program code pages have P = 1, R/W = 0, U/S = 1, NX = 0. Reading and executing them is allowed. A write is refused with a page fault, and Linux sends SIGSEGV.',
      'Example 2: The stack has P = 1, R/W = 1, U/S = 1, NX = 1. Reading and writing work. Jumping to instructions placed on the stack is refused, because NX is set.',
      'Example 3: Address 0 lies in page 0, which Linux never maps. Its entry has P = 0, so any access faults. That is why using a null pointer crashes cleanly.',
      'In the lab, try 0x555555554139 with read, then write, then exec. Which are allowed for code pages?',
    ],
    debug: {
      brief: 'A model combines the permissions of the four page-table levels and says a user program may write a page whose last-level entry is read-only. You do not need to read the C yet: run it and look at how the four levels are combined.',
      code: `#include <stdio.h>\n\n#define P  1\n#define RW 2\n#define US 4\n\nint main(void) {\n    int pml4 = P | RW | US, pdpt = P | RW | US, pd = P | RW | US;\n    int pt = P | US;                         // the page itself is read-only\n    int combined = pml4 | pdpt | pd | pt;    // BUG\n    printf("user write allowed: %s\\n", (combined & RW) ? "yes" : "no");\n    return 0;\n}\n`,
      hint: 'Should one level that allows writing be enough, or must every level allow it?',
      rootCause: 'A page is writable only if every level allows writing (and user access, for a user program). Combining the levels with | (OR) lets any single level grant the permission, so the read-only bit in the last level is ignored.',
      fix: 'int combined = pml4 & pdpt & pd & pt;   // every level must allow it',
    },
    quiz: [
      { q: 'A user program writes to a page whose entry has P = 1 and R/W = 0. What happens?', options: ['Page fault; Linux delivers SIGSEGV unless the kernel can fix it, e.g. copy-on-write', 'The write silently goes to physical memory', 'The TLB ignores R/W', 'The page becomes writable'], answer: 0, explain: 'The MMU enforces R/W. Copy-on-write pages are the case where the kernel fixes the fault instead.' },
      { q: 'Why does using address 0 (a null pointer) crash on Linux?', options: ['Page 0 is not mapped, so the access faults', 'Address 0 holds the kernel', 'The CPU has no address 0', 'The TLB refuses the number 0'], answer: 0, explain: 'The walk finds a non-present entry → page fault → SIGSEGV.' },
      { q: 'Which page-table bit stops the CPU from running instructions stored on the stack?', options: ['NX', 'P', 'U/S', 'R/W'], answer: 0, explain: 'Data and stack pages are mapped with NX set.' },
      { q: 'A program touches a newly allocated page for the first time and gets a page fault. What usually happens next?', options: ['The kernel gives the page a frame, fills in the entry, and the program continues', 'The program is always killed', 'The CPU retries forever', 'The page is moved to the stack'], answer: 0, explain: 'Demand paging: this fault is expected and handled by the kernel.' },
    ],
    practical: { task: 'Which page-table bit, when set, forbids executing instructions from a page on x86-64? (its short name)', accept: ['nx', 'no-execute', 'xd'], hint: 'Two letters: "no execute".', explain: 'NX (Intel calls it XD) is bit 63 of the entry.' },
  }),
];
