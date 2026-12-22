import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 5, status: 'ready' });

// m5-segments split into six one-region lessons, in the order the regions sit in memory: the four parts of
// the executable (text, rodata, data, BSS), then the stack and the heap. Section placement checked with
// gcc 13.3 + objdump/nm on x86-64 Ubuntu 24.04. Programs never print addresses (ASLR changes them every run):
// they print permissions, region names and yes/no comparisons.
export const parts: Lesson[] = [
  L({
    id: 'm5-segments.1', title: 'Text',
    summary: 'The text region holds the program\'s machine code, mapped readable and executable but not writable.',
    prerequisites: ['m5-virtual', 'm5-strstruct', 'm3-storage'],
    intro: [
      'A running program\'s virtual address space is a street of fenced plots. Each plot is a **region (mapping)**: a range of addresses with its own **permissions**. r means it may be read, w written, x executed as instructions. The next six lessons take one region each: text, read-only data, initialized data, BSS, the stack and the heap.',
      'The **text (.text)** region holds the program\'s machine code: every function you write, compiled to instructions. The compiler puts that code in a **section** named .text, and the loader maps it. On x86-64 Linux it is mapped `r-x`. **The CPU may read and execute code, but never write it**, so a bug that writes through a bad pointer cannot change the code.',
      'From inside a process, Linux lists its regions in the file /proc/self/maps. Each line is one region: an address range, a permission string such as `r-xp`, then details and a name. The trailing `p` means **private**: if the region is ever written, the process gets its own copy instead of changing the file it came from.',
    ],
    terms: [
      { term: 'Region (mapping)', meaning: 'A range of a process\'s virtual addresses with one set of permissions.' },
      { term: 'Permissions', meaning: 'r = read, w = write, x = execute; a dash means "not allowed".' },
      { term: 'text (.text)', meaning: 'The section with the compiled machine code. Mapped r-x.' },
      { term: '/proc/self/maps', meaning: 'Linux file listing the regions of the process that reads it.' },
      { term: 'Section', meaning: 'A named block in an object file or executable, such as .text or .data. The linker gathers sections of the same kind.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <stdint.h>

// Print the permissions of the /proc/self/maps line whose range contains address a.
static void perms(const char *what, uintptr_t a) {
    FILE *f = fopen("/proc/self/maps", "r");
    char line[256], p[5];
    unsigned long lo, hi;
    while (f && fgets(line, sizeof line, f))
        if (sscanf(line, "%lx-%lx %4s", &lo, &hi, p) == 3 && a >= lo && a < hi)
            printf("%-7s code is in a mapping with permissions %s\\n", what, p);
    if (f) fclose(f);
}

int square(int x) { return x * x; }

int main(void) {
    perms("main", (uintptr_t)main);
    perms("square", (uintptr_t)square);
    printf("square(7) = %d\\n", square(7));
    return 0;
}
`, note: 'Real mode. perms() reads /proc/self/maps line by line and prints the permissions of the line whose address range contains the given address; (uintptr_t)main is the address of main\'s first instruction. Both functions are in an r-xp region. The program prints permissions, not addresses: addresses change on every run.' },
    internals: [
      '**Compile.** gcc puts each function\'s instructions into a section called .text in the object file. `nm prog` shows functions with the letter T (t for static functions): "T square" means square is a global symbol in the text section.',
      '**Link and load.** The linker joins the .text sections of all object files into the executable. When the program starts, the kernel maps that part of the file with r-x permissions.',
      '**Share.** Because text is never written, every process running the same executable can share the same physical pages of code. Shared libraries work the same way: printf\'s code is in a separate r-x region belonging to libc.',
      '**Sections vs segments.** Details (optional): the linker\'s units are **sections** (.text, .rodata, .data, .bss); what the loader maps are **segments**, each holding several sections with the same permissions. `readelf -S prog` lists the sections and `readelf -l prog` the segments. gcc on Ubuntu builds position-independent executables (PIE), and the kernel loads them at a random address on each run (ASLR). That is why the program prints permissions instead of addresses.',
    ],
    experiments: [
      'Example 1: `int square(int x) { return x * x; }` compiles to a few instructions in .text. After `gcc -o sq sq.c`, `nm sq` prints a line ending in `T square`: T means a global symbol in the text section.',
      'Example 2: `perms("main", (uintptr_t)main);` looks up the address of main\'s first instruction in /proc/self/maps and prints `r-xp`: readable, executable, not writable, private.',
      'Example 3: code such as `*(unsigned char *)(uintptr_t)main = 0xc3;` would try to store a byte into main\'s instructions. Do not run it. In C this is undefined behaviour. On x86-64 Linux the store hits an r-x page, so the kernel stops the program with a segmentation fault (SIGSEGV).',
    ],
    debug: { brief: 'The program should print a `=== report ===` banner line before the total, but only `total: 42` appears. `gcc -Wall` also prints a warning.', code: `#include <stdio.h>

static void banner(void) {
    printf("=== report ===\\n");
}

int main(void) {
    printf("total: %d\\n", 42);
    return 0;
}
`, hint: 'Is banner ever called?', rootCause: 'Defining a function only puts its instructions into the text section; they run only when something calls the function. main never calls banner, so its printf never executes. gcc -Wall warns "\'banner\' defined but not used [-Wunused-function]" (at -O0 the unused code is still in .text: nm shows "t banner").', fix: 'Call it at the start of main: banner();' },
    quiz: [
      { q: 'On x86-64 Linux, which permission string does the region holding a program\'s machine code have?', options: ['r-xp', 'rw-p', 'r--p', 'rwxp'], answer: 0, explain: 'Code must be readable and executable, but not writable.' },
      { q: 'What is stored in the .text section?', options: ['The compiled machine code of the functions', 'String literals', 'Global variables with initial values', 'Blocks returned by malloc'], answer: 0, explain: 'Literals go to .rodata, initialized globals to .data, malloc blocks to the heap.' },
      { q: 'Why does the program print permissions instead of the address of main?', options: ['The address changes on every run (PIE and ASLR), so the output would not be repeatable', 'printf cannot print the address of a function', 'Functions have no address', 'Addresses of code are secret and cause a crash when printed'], answer: 0, explain: 'The executable is loaded at a random base each run; the permissions stay the same.' },
    ],
    practical: { task: 'Run the program. Which permission string is printed for square?', accept: ['r-xp', 'r-x'], hint: 'Look at the "square" line.', explain: 'square\'s instructions are in .text, mapped r-xp like main\'s.' },
  }),

  L({
    id: 'm5-segments.2', title: 'Read-only data',
    summary: 'String literals and const objects with static storage live in .rodata, mapped read-only.',
    prerequisites: ['m5-segments.1'],
    intro: [
      'The **rodata (.rodata)** region, read-only data, is a display case: the program may look but not touch. It holds every **string literal**, such as `"hello"`, and `const` objects with **static storage duration**: `const` globals and `const static` locals. It is mapped `r--`: readable, not writable, not executable.',
      'Look at what exactly is read-only. In `const char *msg = "hello";` inside main, the six bytes `hello\\0` are in .rodata. msg itself is an ordinary local variable that holds their address.',
      '**A const local is not in .rodata.** `const int k = 5;` inside a function lives with the function\'s other local variables. There, const only makes the compiler reject statements that assign to k.',
    ],
    terms: [
      { term: 'rodata (.rodata)', meaning: 'Section for read-only data: string literals and const objects with static storage. Mapped r--.' },
      { term: 'String literal', meaning: 'Text in double quotes in the source, such as "hello". It is an array of char ending in \'\\0\'.' },
      { term: 'Static storage duration', meaning: 'Lives for the whole run of the program: globals and static locals.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <stdint.h>

const int limit = 100;                 // const global: .rodata
const double rates[3] = {0.5, 1.0, 2.5};

static void perms(const char *what, uintptr_t a) {
    FILE *f = fopen("/proc/self/maps", "r");
    char line[256], p[5];
    unsigned long lo, hi;
    while (f && fgets(line, sizeof line, f))
        if (sscanf(line, "%lx-%lx %4s", &lo, &hi, p) == 3 && a >= lo && a < hi)
            printf("%-9s is in a mapping with permissions %s\\n", what, p);
    if (f) fclose(f);
}

int main(void) {
    const char *msg = "hello";         // msg is a local; the 6 bytes it points to are in .rodata
    perms("\\"hello\\"", (uintptr_t)msg);
    perms("limit", (uintptr_t)&limit);
    perms("rates", (uintptr_t)rates);
    printf("%s, limit %d, rates[2] %.1f\\n", msg, limit, rates[2]);
    return 0;
}
`, note: 'Real mode. perms() is the helper from the previous lesson. The literal "hello", the const int limit and the const array rates are all in an r--p region: readable only. The last line shows that reading them works normally.' },
    internals: [
      '**Compile.** `objdump -t` on the object file (gcc 13.3, -O0) lists limit and rates in .rodata, and `objdump -s -j .rodata` shows the bytes of every string literal there, including printf\'s format strings. `nm` marks const globals with R. With -O2, gcc moves string literals to a section named .rodata.str1.1, which lets the linker keep a single copy of identical strings.',
      '**Write attempt.** Writing to a string literal is undefined behaviour in C. With gcc on Linux the literal is in an r-- page, so a write such as `s[0] = \'H\'` makes the kernel stop the program with a segmentation fault. `char s[] = "hi";` is different: it makes a separate, writable array initialized with a copy of the characters.',
      '**Load-time pointers.** Details (optional): a global pointer initialized with an address, such as `const char *const p = "bye";`, needs its value adjusted when a PIE is loaded at a random address. gcc places it in .data.rel.ro: written once by the loader, then made read-only (RELRO) before main runs.',
    ],
    experiments: [
      'Example 1: the global `const int limit = 100;` is in .rodata. `nm prog` shows `R limit`, and `objdump -t` on the .o file lists it under .rodata.',
      'Example 2: `char *s = "hi"; s[0] = \'H\';` compiles without a warning, because C allows a plain char * to point at a literal. It is still undefined behaviour. Compiled with gcc on Linux it stops with a segmentation fault: the store hits a read-only page.',
      'Example 3: `void f(void) { const int k = 7; }` does not put k in .rodata. k is a local of f like any other. `objdump -t` shows no k symbol at all, and `k = 8;` is rejected at compile time.',
    ],
    debug: { brief: 'The program should print `Bob`. Compiled with gcc it stops with "Segmentation fault" instead; the simulator also stops on line 5.', code: `#include <stdio.h>

int main(void) {
    char *name = "bob";
    name[0] = 'B';                      /* capitalize the name */
    printf("%s\\n", name);
    return 0;
}
`, hint: 'Where are the bytes of "bob" stored, and what are that region\'s permissions?', rootCause: 'name points at a string literal, which lives in .rodata. Writing to a string literal is undefined behaviour; on Linux the store hits a read-only (r--) page, so the kernel sends SIGSEGV.', fix: 'char name[] = "bob"; makes a writable array (a local) holding a copy of the characters; changing name[0] is then fine.' },
    quiz: [
      { q: 'Where are the bytes of "hello" in printf("hello") stored?', options: ['.rodata', 'the stack', '.bss', 'the heap'], answer: 0, explain: 'String literals are read-only data.' },
      { q: 'A file-scope declaration `const int limit = 100;` puts limit in…', options: ['.rodata', '.data', '.bss', '.text'], answer: 0, explain: 'A const object with static storage goes to read-only data (nm shows R).' },
      { q: 'Where is k in `void f(void) { const int k = 5; /* ... */ }`?', options: ['With f\'s other local variables, not in .rodata', 'In .rodata, because it is const', 'In .bss', 'In .text, inside f\'s instructions'], answer: 0, explain: 'const on a local only forbids assignment; k still has automatic storage.' },
      { q: 'What happens when this runs (gcc, x86-64 Linux)?', code: `char *s = "hi";\ns[0] = 'H';\nprintf("%s\\n", s);`, options: ['Undefined behaviour: with gcc on Linux it stops with a segmentation fault', 'It prints Hi', 'It does not compile', 'It prints hi'], answer: 0, explain: 'The literal is in a read-only page; writing to it is undefined behaviour, and the kernel stops the store.' },
    ],
    practical: { task: 'Run the program. What permission string is printed for limit?', accept: ['r--p', 'r--'], hint: 'Look at the "limit" line.', explain: 'const globals are in .rodata, mapped read-only and private.' },
  }),

  L({
    id: 'm5-segments.3', title: 'Initialized data',
    summary: 'Globals and static locals with a non-zero initial value live in .data, which is read-write and stored in the executable file.',
    prerequisites: ['m5-segments.2'],
    intro: [
      'The **data (.data)** region holds objects with static storage duration that have a non-zero initial value. Examples are globals such as `int lives = 3;` and static locals such as `static int id = 100;`. It is mapped `rw-`: the program may read and change them.',
      'Their initial values are stored in the executable file and are in place before main starts. So a **static local** is initialized once, not on each call, and it keeps its value from one call to the next.',
      'The kernel maps these pages from the file with **copy-on-write**: the first write to a page gives the process its own private copy, and the file on disk never changes.',
      '**Initialized data costs file space.** A large array with even one non-zero initializer makes the executable that much bigger.',
    ],
    terms: [
      { term: 'data (.data)', meaning: 'Section for writable objects with static storage and a non-zero initial value. Mapped rw-.' },
      { term: 'Static local', meaning: 'A variable declared static inside a function: one object for the whole program, initialized once.' },
      { term: 'Copy-on-write', meaning: 'Pages are shared with the file until the first write, which gives the process its own private copy.' },
    ],
    program: { code: `#include <stdio.h>

int lives = 3;                  // global with a non-zero initial value: .data

int next_id(void) {
    static int id = 100;        // static local, initialized: .data too
    return id++;                // the new value stays for the next call
}

int main(void) {
    printf("lives at start: %d\\n", lives);
    lives = lives - 1;          // .data is writable
    printf("lives now: %d\\n", lives);
    printf("id %d\\n", next_id());
    printf("id %d\\n", next_id());
    printf("id %d\\n", next_id());
    return 0;
}
`, note: 'lives and id both live in .data: they exist before main starts, already holding 3 and 100. Step into next_id: id is not reset on each call, so the three calls return 100, 101 and 102. Changing lives works because .data is writable.' },
    internals: [
      '**Compile.** `objdump -t` on the object file (gcc 13.3) lists lives in .data, and the static local id as "id.0", also in .data. gcc adds a number so that static locals with the same name in different functions stay separate. `nm` marks them D (global) and d (local to the file).',
      '**Load.** The kernel maps .data from the executable file as rw-p. The private flag matters: the first write to a page gives the process its own copy (copy-on-write), so changing lives never changes the file on disk.',
      '**Load-time pointers.** Details (optional): a global pointer initialized with an address, such as `const char *msg = "hello";` at file scope, is placed in .data.rel.local instead of .data. Under PIE its value must be adjusted when the program is loaded.',
    ],
    experiments: [
      'Example 1: the global `int lives = 3;` is in .data. `nm prog` shows `D lives`, and the bytes 03 00 00 00 are in the file.',
      'Example 2: `static int id = 100;` inside next_id is one object shared by all calls. The first call returns 100 and leaves 101 behind. The next calls return 101 and 102.',
      'Example 3: with gcc 13.3, `int big[250000];` gives a 15,800-byte executable, but `int big[250000] = {1};` gives 1,015,816 bytes. One non-zero element moves the whole 1,000,000-byte array to .data, and all of it is stored in the file.',
    ],
    debug: { brief: 'next_ticket should hand out 100, 101, 102, but the program prints `ticket 100` three times.', code: `#include <stdio.h>

int next_ticket(void) {
    int ticket = 100;
    return ticket++;
}

int main(void) {
    printf("ticket %d\\n", next_ticket());
    printf("ticket %d\\n", next_ticket());
    printf("ticket %d\\n", next_ticket());
    return 0;
}
`, hint: 'Where does ticket live, and when is it set to 100?', rootCause: 'ticket is an ordinary local: it is created and set to 100 on every call, and ticket++ changes a copy that disappears when the function returns.', fix: 'static int ticket = 100; makes it a static local in .data: initialized once before main, and the incremented value is kept for the next call.' },
    quiz: [
      { q: 'The file-scope declaration `int lives = 3;` puts lives in…', options: ['.data', '.bss', '.rodata', 'the stack'], answer: 0, explain: 'A writable global with a non-zero initial value: .data.' },
      { q: 'When is `static int id = 100;` (inside a function) set to 100?', options: ['Once, before main starts', 'Every time the function is called', 'Never: static locals start at 0', 'When main returns'], answer: 0, explain: 'Objects with static storage are initialized before the program starts; later calls see the current value.' },
      { q: 'What does this print?', code: `int next(void) { static int n = 5; return n++; }\n/* in main: */\nnext();\nprintf("%d\\n", next());`, options: ['6', '5', '7', '0'], answer: 0, explain: 'The first call returns 5 and leaves 6; the second returns 6.' },
      { q: 'Which permissions does the .data region have on x86-64 Linux?', options: ['rw-p', 'r-xp', 'r--p', 'rwxp'], answer: 0, explain: 'Readable and writable, not executable; private (copy-on-write).' },
    ],
    practical: { task: 'Run the program. What is the last line of output?', accept: ['id 102'], hint: 'next_id is called three times, starting at 100.', explain: 'id keeps its value between calls: 100, 101, 102.' },
  }),

  L({
    id: 'm5-segments.4', title: 'BSS',
    summary: 'Globals and statics that start at zero live in .bss, which takes no space in the executable file.',
    prerequisites: ['m5-segments.3'],
    intro: [
      'C guarantees it: **every object with static storage duration and no initializer starts at zero.** It is **zero-initialized**: 0 for numbers, a null pointer for pointers. `int zeroed;` at file scope and `static int calls;` inside a function both start at 0.',
      'Such objects go into the **BSS (.bss)** region. Every byte is zero, so the executable file does not store them. It records only the size: the ELF section type is **NOBITS**. When the program starts, the kernel provides fresh pages filled with zeros. BSS is mapped `rw-`, like .data.',
      'Ordinary local variables are different. A local without an initializer is **not** set to zero: its value is indeterminate, and reading it is a bug.',
    ],
    terms: [
      { term: 'BSS (.bss)', meaning: 'Section for objects with static storage that start at zero. Only its size is in the file.' },
      { term: 'NOBITS', meaning: 'The ELF section type of .bss: the section has a size but no bytes in the file.' },
      { term: 'Zero-initialized', meaning: 'Starting with every byte (every value) equal to zero.' },
    ],
    program: { code: `#include <stdio.h>

int zeroed;                     // global, no initializer: .bss
int scores[1000];               // 4000 bytes of zeros: .bss, nothing stored in the file

int count_calls(void) {
    static int calls;           // static local, no initializer: .bss
    calls = calls + 1;
    return calls;
}

int main(void) {
    printf("zeroed = %d\\n", zeroed);
    printf("scores[0] = %d, scores[999] = %d\\n", scores[0], scores[999]);
    printf("sizeof scores = %zu\\n", sizeof scores);
    count_calls();
    printf("calls = %d\\n", count_calls());
    return 0;
}
`, note: 'zeroed, the 1000-int array scores and the static local calls have no initializer, so all three are in .bss and start at 0. Nothing in the program stores into scores, yet both ends of it read 0. count_calls is called twice, so calls ends at 2.' },
    internals: [
      '**Compile.** `objdump -t` on the object file (gcc 13.3) lists zeroed, scores and calls in .bss. A global written as `int x = 0;` is placed in .bss too: a zero value needs no bytes in the file. `nm` marks these symbols B (global) or b (static).',
      '**Link.** `readelf -S prog` shows .bss with type NOBITS: it has a size but occupies no bytes of the file. The `size` command reports it in its own bss column.',
      '**Load.** The loader maps zero-filled pages for it, usually right after .data in the same rw- area. On Linux, fresh anonymous pages from the kernel are always zero-filled, which is what makes the zero guarantee free.',
      '**The name.** Details (optional): the name comes from an old assembler directive, "Block Started by Symbol".',
    ],
    experiments: [
      'Example 1: the global `int zeroed;` prints 0 without ever being assigned. `nm prog` shows `B zeroed`.',
      'Example 2: `int explicit_zero = 0;` at file scope also lands in .bss (checked with objdump -t). An initial value of 0 needs no bytes in the file.',
      'Example 3: with gcc 13.3, a program with the global `int big[250000];` is a 15,800-byte executable, although the array is 1,000,000 bytes. `size prog` reports about 1,000,000 bytes in the bss column and only a few hundred in data.',
    ],
    debug: { brief: 'count_up(3) returned 3 while count was a global. After moving count into the function, the result is a large unpredictable number.', code: `#include <stdio.h>

int count_up(int n) {
    int count;               /* was a global "int count;" before the refactor */
    for (int i = 0; i < n; i++)
        count++;
    return count;
}

int main(void) {
    printf("count = %d\\n", count_up(3));
    return 0;
}
`, hint: 'A global without an initializer starts at 0. Does a local?', rootCause: 'The global count was in .bss, so it was guaranteed to start at 0. The local count has no initializer, so its value is indeterminate and count++ adds to leftover bytes. gcc -Wall warns "\'count\' is used uninitialized"; the simulator flags the first read.', fix: 'int count = 0; (or static int count; if it really should keep its value between calls).' },
    quiz: [
      { q: 'Where does `static int hits;` (inside a function, no initializer) live?', options: ['.bss', 'the stack', 'the heap', '.rodata'], answer: 0, explain: 'Static storage and zero initial value: BSS.' },
      { q: 'Why does .bss take no space in the executable file?', options: ['Its bytes are all zero, so only its size is recorded', 'It is compressed', 'It is created by malloc', 'It is kept by the kernel between runs'], answer: 0, explain: 'The loader maps zero-filled pages of the recorded size.' },
      { q: 'What does this print?', code: `int arr[3];          /* file scope */\nint main(void) {\n    printf("%d\\n", arr[2]);\n    return 0;\n}`, options: ['0', 'An indeterminate value', '3', 'It does not compile'], answer: 0, explain: 'A global without an initializer starts at zero, every element included.' },
      { q: 'With gcc, where does the file-scope declaration `int x = 0;` put x?', options: ['.bss', '.data', '.rodata', 'the stack'], answer: 0, explain: 'gcc puts zero-initialized objects in .bss even when the 0 is written out.' },
    ],
    practical: { task: 'Run the program. What size does it print for scores?', accept: ['4000', '4000 bytes'], hint: '1000 ints of 4 bytes each.', explain: 'sizeof scores = 1000 × 4 = 4000 bytes, none of them stored in the file.' },
  }),

  L({
    id: 'm5-segments.5', title: 'Stack',
    summary: 'Local variables live on the stack, a region near the top of user memory that grows toward lower addresses.',
    prerequisites: ['m5-segments.4'],
    intro: [
      'The **stack** holds the local variables and parameters of the functions that are running. This is **automatic storage**: it exists from the moment a block is entered until the block ends. Each call takes a fresh piece of the stack for its locals. When the function returns, that piece is released and later calls reuse it.',
      'The main thread\'s stack sits near the top of the user address space and **grows down: a function called later gets its locals at lower addresses than its caller\'s.** In /proc/self/maps the region is named `[stack]` and mapped `rw-p`: not executable.',
      'The stack is not unlimited. On Linux the main thread\'s stack grows automatically as it is used, up to the **stack limit** (`ulimit -s`, typically 8 MiB). Using more than that stops the program with a segmentation fault.',
    ],
    terms: [
      { term: 'Stack', meaning: 'Region holding the locals and parameters of active function calls. Grows toward lower addresses.' },
      { term: 'Automatic storage', meaning: 'Storage that exists from entry into a block until the block ends: ordinary locals and parameters.' },
      { term: 'Stack limit', meaning: 'The maximum size of the main thread\'s stack (RLIMIT_STACK, shown by ulimit -s in KiB).' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <stdint.h>

static void where(const char *what, uintptr_t a) {  // print a's line from /proc/self/maps
    FILE *f = fopen("/proc/self/maps", "r");
    char line[256], p[5], name[128];
    unsigned long lo, hi;
    while (f && fgets(line, sizeof line, f)) {
        int n = sscanf(line, "%lx-%lx %4s %*s %*s %*s %127s", &lo, &hi, p, name);
        if (n >= 3 && a >= lo && a < hi) printf("%-11s %s %s\\n", what, p, n == 4 ? name : "(anonymous)");
    }
    if (f) fclose(f);
}

static void inner(const int *outer) {
    int deeper = 2;                                 // a local of the called function
    printf("deeper is below outer: %s\\n", (uintptr_t)&deeper < (uintptr_t)outer ? "yes" : "no");
}

int main(void) {
    int outer = 1;                                  // a local of main
    where("outer", (uintptr_t)&outer);
    inner(&outer);
    return 0;
}
`, note: 'Real mode. where() prints the permissions and name of the region containing an address. main\'s local outer is in [stack]. inner is called from main, so its local deeper is stored at a lower address: the program compares the two addresses and prints yes.' },
    internals: [
      '**Call.** On x86-64 the register RSP (the stack pointer) holds the lowest address currently in use. Making room for locals subtracts from RSP.',
      '**Return.** Returning adds the space back to RSP. Nothing is erased: the old bytes stay until a later call overwrites them, which is why an uninitialized local can show leftovers.',
      '**Protect.** The [stack] region is rw-p and non-executable (NX), so bytes written there cannot be run as code.',
      '**Limits and threads.** Details (optional): `ulimit -s` prints 8192 (KiB) on a typical Ubuntu system. Each additional thread gets its own fixed-size stack, allocated as a separate mapping elsewhere in the address space. Comparing addresses of unrelated objects is done here through uintptr_t; the result is implementation-defined but meaningful on x86-64 Linux.',
    ],
    experiments: [
      'Example 1: main\'s local outer and inner\'s local deeper are both in [stack]. deeper has the lower address, because inner was called later and the stack grows down.',
      'Example 2: in a recursive function, `int depth(int n) { int local = n; ... depth(n + 1); }`, every call has its own separate local. Three nested calls mean three locals at three addresses, each lower than the last.',
      'Example 3: a function with a local array `int big[4 * 1024 * 1024];` (16 MiB) needs more than the usual 8 MiB stack limit. With gcc on Linux it stops with a segmentation fault when it uses the array. Large buffers belong on the heap (next lesson) or in static storage.',
    ],
    debug: { brief: 'make_counter should give main a counter to use, but gcc warns about it and the compiled program crashes. The simulator warns too. Why?', code: `#include <stdio.h>

int *make_counter(void) {
    int count = 0;
    return &count;
}

int main(void) {
    int *c = make_counter();
    *c = *c + 1;
    printf("count = %d\\n", *c);
    return 0;
}
`, hint: 'Where does count live, and what happens to that memory when make_counter returns?', rootCause: 'count is a local: its stack space is released when make_counter returns, so the returned pointer refers to an object whose lifetime has ended (a dangling pointer). Using it is undefined behaviour. gcc warns "function returns address of local variable" and, with gcc 13.3, actually returns a null pointer, so *c crashes with a segmentation fault.', fix: 'Keep count alive beyond the call: make it static int count = 0; or allocate it with malloc (next lesson), or let main own the variable and pass its address in.' },
    quiz: [
      { q: 'On x86-64 Linux, the stack grows…', options: ['toward lower addresses', 'toward higher addresses', 'in both directions', 'only when malloc is called'], answer: 0, explain: 'A function called later gets its locals below its caller\'s.' },
      { q: 'Which of these lives on the stack?', options: ['An ordinary local int inside a function', 'A string literal', 'A global int', 'A block returned by malloc'], answer: 0, explain: 'Literals are in .rodata, globals in .data/.bss, malloc blocks on the heap.' },
      { q: 'What is the main thread\'s stack called in /proc/self/maps?', options: ['[stack]', '[heap]', '.stack', '[vdso]'], answer: 0, explain: 'The kernel names that region [stack].' },
      { q: 'What happens to a function\'s locals when it returns?', options: ['Their stack space is released and reused by later calls', 'They are freed with free()', 'They are kept until the program ends', 'They are moved to the heap'], answer: 0, explain: 'Automatic storage ends with the call; the bytes stay until overwritten, but the objects no longer exist.' },
    ],
    practical: { task: 'Run the program. Is deeper below outer? (yes or no)', accept: ['yes'], hint: 'Last line of output.', explain: 'inner was called by main, and the stack grows down, so deeper is at a lower address.' },
  }),

  L({
    id: 'm5-segments.6', title: 'Heap',
    summary: 'malloc takes small blocks from the [heap] region and gives large blocks their own mapping. Both live until free.',
    prerequisites: ['m5-segments.5'],
    intro: [
      'The **heap** holds blocks from malloc, calloc and realloc. **A heap block is not tied to a function call: it lives until the program passes it to free.** So a function can create data and hand it back to its caller.',
      'glibc\'s malloc takes small blocks from the `[heap]` region, which starts a little after the program\'s .bss and grows toward higher addresses. When it runs out of room, malloc asks the kernel to extend it with the brk system call.',
      'Large requests are handled differently. By default a request of 128 KiB or more gets its own separate mapping, made with the mmap system call. It is an **anonymous mapping**: no file behind it, pages starting as zeros, and no name in /proc/self/maps. free gives such a block straight back to the kernel.',
    ],
    terms: [
      { term: 'Heap', meaning: 'The [heap] region from which malloc serves small blocks; extended with brk.' },
      { term: 'brk', meaning: 'System call that moves the end of the [heap] region.' },
      { term: 'mmap', meaning: 'System call that creates a new mapping; glibc uses it for large blocks.' },
      { term: 'Anonymous mapping', meaning: 'A region not backed by a file; its pages start as zeros.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>

static void where(const char *what, uintptr_t a) {  // print a's line from /proc/self/maps
    FILE *f = fopen("/proc/self/maps", "r");
    char line[256], p[5], name[128];
    unsigned long lo, hi;
    while (f && fgets(line, sizeof line, f)) {
        int n = sscanf(line, "%lx-%lx %4s %*s %*s %*s %127s", &lo, &hi, p, name);
        if (n >= 3 && a >= lo && a < hi) printf("%-11s %s %s\\n", what, p, n == 4 ? name : "(anonymous)");
    }
    if (f) fclose(f);
}

int main(void) {
    char *small = malloc(100);                      // small block: carved from [heap]
    char *big = malloc(1 << 20);                    // 1 MiB: glibc maps it separately
    if (!small || !big) return 1;
    where("100 bytes", (uintptr_t)small);
    where("1 MiB block", (uintptr_t)big);
    free(big);
    free(small);
    return 0;
}
`, note: 'Real mode. where() is the helper from the Stack lesson. The 100-byte block is inside [heap]; the 1 MiB block is in an anonymous mapping of its own. Both are rw-p. Both blocks are freed before main returns.' },
    internals: [
      '**Small block.** malloc does not make a system call for every block. glibc extends [heap] with brk in large steps and then hands out pieces of it. A freed small block goes back to malloc\'s free lists and is reused by later calls, not returned to the kernel right away.',
      '**Large block.** The large-block threshold is M_MMAP_THRESHOLD, 128 KiB at start-up. glibc raises it automatically when a program frees such blocks, so later requests of that size may come from [heap] instead. `strace ./prog` shows the brk and mmap calls.',
      '**The whole map.** Details (optional): on x86-64 Linux the order from low to high addresses is: the executable (text, rodata, data, bss), the heap a random distance after it, a large gap, the mmap area with shared libraries and large blocks, and the stack near the top.',
    ],
    experiments: [
      'Example 1: `char *small = malloc(100);` returns a pointer into [heap]. where() prints `rw-p [heap]`.',
      'Example 2: `char *big = malloc(1 << 20);` (1 MiB) is above the 128 KiB threshold, so glibc maps it separately: where() prints `rw-p (anonymous)`. `free(big)` unmaps it at once.',
      'Example 3: change the big request to `malloc(100 * 1024)` (100 KiB, below the threshold) and run again. Now both lines print `[heap]`, because glibc grows the heap with brk to fit the block.',
    ],
    debug: { brief: 'This program runs correctly, but in a long-running server the same loop makes the process use more and more memory. The simulator reports the problem when the program ends. What is missing?', code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    for (int i = 0; i < 3; i++) {
        char *buf = malloc(1000);
        if (!buf) return 1;
        buf[0] = 'a';
        printf("job %d used buf[0] = %c\\n", i, buf[0]);
    }
    return 0;
}
`, hint: 'What happens to each 1000-byte block when the loop moves on to the next iteration?', rootCause: 'Each iteration allocates a new block and then loses its only pointer when buf goes out of scope. A heap block lives until free, so all three blocks stay allocated: a memory leak. In a loop that runs forever, the heap keeps growing.', fix: 'Call free(buf); at the end of the loop body, after the last use of buf.' },
    quiz: [
      { q: 'With glibc, where does malloc(100) normally get its memory?', options: ['From the [heap] region, extended with brk', 'From the stack', 'From .bss', 'From .rodata'], answer: 0, explain: 'Small blocks are carved out of [heap].' },
      { q: 'With default glibc settings, malloc(1 << 20) (1 MiB) returns memory…', options: ['in a separate anonymous mapping made with mmap', 'inside [heap]', 'on the stack', 'in .bss'], answer: 0, explain: 'Requests of 128 KiB or more get their own mapping by default.' },
      { q: 'When does the lifetime of a malloc\'d block end?', options: ['When it is passed to free', 'When the function that called malloc returns', 'When the variable holding the pointer goes out of scope', 'Never: heap blocks cannot be released'], answer: 0, explain: 'Allocated storage lasts until free (or until the process exits).' },
      { q: 'In which direction does the [heap] region grow?', options: ['Toward higher addresses', 'Toward lower addresses', 'It never grows', 'Toward the .text region'], answer: 0, explain: 'brk moves the end of the heap upward, while the stack grows down.' },
    ],
    practical: { task: 'Run the program. Which region name is printed for the 100-byte block?', accept: ['[heap]', 'heap'], hint: 'Look at the "100 bytes" line.', explain: 'Small blocks come from the [heap] region.' },
  }),
];
