import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 3, status: 'ready' });

// m3-storage split into six one-idea lessons: the storage-class idea, auto, register, then the
// qualifiers const, volatile and restrict. restrict is only introduced here; pointer aliasing revisits it.
export const parts: Lesson[] = [
  L({
    id: 'm3-storage.1', title: 'Storage classes',
    summary: 'A storage-class specifier decides how long a variable lives and which other files can see its name.',
    prerequisites: ['m3-scope', 'm3-functions'],
    intro: [
      'You have already used two words that go in front of a declaration: `static` (a local that keeps its value between calls, m3-scope) and `extern` (a name defined in another file, m3-linkage). They belong to a small family, the **storage-class specifiers**: `auto`, `register`, `static`, `extern` and `_Thread_local`.',
      'A storage-class specifier answers two questions. How long does the variable live? That is its **storage duration**. Which other parts of the program can use its name? That is its **linkage**. It does not change the type: `static int` and `int` both hold an int.',
      'For locals, compare two durations. **Automatic storage** is a hotel room: created each time the block is entered, cleared when it ends. **Static storage** is a home: created once, before main starts, and kept until the program ends.',
      '**A declaration carries at most one storage-class specifier.** The only exception is `_Thread_local`, which may be combined with static or extern.',
    ],
    terms: [
      { term: 'Storage-class specifier', meaning: 'One of auto, register, static, extern, _Thread_local, written in front of a declaration.' },
      { term: 'Storage duration', meaning: 'How long a variable\'s memory exists: automatic (one block run) or static (the whole program).' },
      { term: 'Automatic storage', meaning: 'Created when the block is entered, gone when it ends. The default for locals.' },
      { term: 'Static storage', meaning: 'Created once before main runs, kept until the program ends. Globals and static locals have it.' },
    ],
    program: { code: `#include <stdio.h>

void visit(void) {
    int fresh = 0;              // automatic: created on every call
    static int kept = 0;        // static: created once, keeps its value
    fresh = fresh + 1;
    kept = kept + 1;
    printf("fresh: %d  kept: %d\\n", fresh, kept);
}

int main(void) {
    visit();
    visit();
    visit();
    return 0;
}
`, note: 'The two locals differ only in their storage class. Step into visit three times: fresh is created again and set to 0 on every call, so it always prints 1. kept is created once and remembers its value, so it prints 1, 2, 3.' },
    internals: [
      '**Automatic.** An automatic local lives in the function\'s stack frame, set up on each call and released on return.',
      '**Static.** A static local lives in the program\'s data area, next to the globals. Its initializer is applied once, before main starts, not each time the line is reached.',
      '**Linkage.** At file scope, static gives a name internal linkage (only this file sees it) and extern refers to a definition elsewhere, as in m3-linkage. auto and register are only allowed inside a block (or for parameters, in register\'s case), so they never affect linkage.',
      'Details (optional): _Thread_local (C11) gives each thread its own copy of a variable with thread storage duration. Threads come in Module 9.',
    ],
    experiments: [
      'Example 1: inside a function, `static int calls = 0; calls = calls + 1;` counts the calls: after three calls, calls is 3. Without static it would be 1 after every call, because a fresh calls is created each time.',
      'Example 2: `static extern int x;` does not compile. gcc says "multiple storage classes in declaration specifiers". One storage-class specifier per declaration.',
      'Example 3: `static int total = 5;` and `int total = 5;` inside main both make an int holding 5. Same type; only how long the variable lives differs.',
    ],
    debug: { brief: 'sum_to(3) should return 6 every time, but the second call returns 12.', code: `#include <stdio.h>

int sum_to(int n) {
    static int total = 0;
    for (int i = 1; i <= n; i++) {
        total = total + i;
    }
    return total;
}

int main(void) {
    printf("%d\\n", sum_to(3));
    printf("%d\\n", sum_to(3));
    return 0;
}
`, hint: 'Is total created fresh on each call, or does it keep the 6 from the first call?', rootCause: 'total has static storage duration: it is set to 0 once, before main starts, and keeps 6 after the first call. The second call adds 1 + 2 + 3 on top of it and returns 12.', fix: 'Make it automatic: int total = 0; (without static), so each call starts from 0.' },
    quiz: [
      { q: 'Which of these is NOT a storage-class specifier?', options: ['const', 'static', 'extern', 'register'], answer: 0, explain: 'const is a type qualifier: it says how the variable may be used, not how long it lives. auto, register, static, extern and _Thread_local are the storage-class specifiers.' },
      { q: 'What does this print?', code: `void tick(void) {\n    static int s = 0;\n    int a = 0;\n    s = s + 1;\n    a = a + 1;\n    printf("%d%d ", s, a);\n}\n/* main calls tick() twice */`, options: ['11 21 ', '11 11 ', '11 22 ', '10 20 '], answer: 0, explain: 's has static storage and keeps its value (1, then 2). a is automatic and starts at 0 on each call, so it is always 1.' },
      { q: 'When is a static local\'s initializer applied?', options: ['Once, before main starts', 'Every time execution reaches the declaration', 'The first time the function returns', 'Never: static locals start indeterminate'], answer: 0, explain: 'Static storage is created and initialized once for the whole program run. That is why a static counter is not reset on each call.' },
      { q: 'What does gcc do with `static extern int x;`?', options: ['Error: multiple storage classes in declaration specifiers', 'Accepts it: x is private and defined elsewhere', 'Warns, then uses the last one (extern)', 'Accepts it: the two words cancel out'], answer: 0, explain: 'A declaration can carry only one storage-class specifier (except _Thread_local with static or extern).' },
    ],
    practical: { task: 'Add a fourth call to visit() in main and run. What does the last line print?', accept: ['fresh: 1  kept: 4', 'fresh: 1 kept: 4', 'fresh:1 kept:4'], hint: 'fresh restarts on every call; kept does not.', explain: 'fresh is automatic and always prints 1; kept has static storage and reaches 4.' },
  }),

  L({
    id: 'm3-storage.2', title: 'auto',
    summary: 'auto is the default storage class of every local variable. Writing it changes nothing.',
    prerequisites: ['m3-storage.1'],
    intro: [
      '**auto** asks for automatic storage: the variable is created when its block is entered and disappears when the block ends. Every local already gets that. So **auto int a = 3; means exactly int a = 3;**, and you will rarely see auto in C code.',
      'Function parameters work the same way. Each call gets fresh copies that vanish on return.',
      'Two things auto does NOT do. It does not set the variable to zero: an automatic local without an initializer is **indeterminate**, as in m3-vars.3. And it is not allowed outside a function, because a global already has static storage.',
    ],
    terms: [
      { term: 'auto', meaning: 'The storage-class specifier for automatic storage. It is the default for locals, so writing it changes nothing.' },
      { term: 'Indeterminate', meaning: 'The unpredictable contents of an automatic variable that was never given a value.' },
    ],
    program: { code: `#include <stdio.h>

int square(int n) {
    auto int result = n * n;    // auto: the same as writing int result
    return result;
}

int main(void) {
    auto int a = 3;             // auto is the default for every local
    int b = 4;                  // so this line means exactly the same
    printf("a: %d  square: %d\\n", a, square(a));
    printf("b: %d  square: %d\\n", b, square(b));
    return 0;
}
`, note: 'a (written with auto) and b (written without) behave identically. Step into square twice: result is created on each call and disappears when square returns, whether or not the word auto is there.' },
    internals: [
      '**Compile.** gcc produces the same machine code for auto int a = 3; and int a = 3;. Both reserve a slot in the stack frame and store 3 there when the declaration is reached.',
      '**Reject.** auto at file scope is an error: gcc says "file-scope declaration of \'g\' specifies \'auto\'".',
      'Details (optional): C23 gives auto a second meaning borrowed from C++. In C23, auto x = 3; with no type makes the compiler deduce the type (int here). This course compiles as C17, where auto is only the storage class and a type is still required.',
    ],
    experiments: [
      'Example 1: `auto int x = 7;` and `int x = 7;` inside main both print `7` with `printf("%d\\n", x);`. The keyword adds nothing a local did not already have.',
      'Example 2: `auto int count;` followed by `printf("%d\\n", count);` prints an unpredictable number. auto means "automatic storage", not "automatically zero".',
      'Example 3: `auto int g = 1;` written above main, outside every function, does not compile: "file-scope declaration of \'g\' specifies \'auto\'". A global always has static storage.',
    ],
    debug: { brief: 'Challenge (uninitialized variable): the program should print `total: 6`, but the number it prints cannot be trusted. Step it and look at total before the loop.', code: `#include <stdio.h>

int main(void) {
    auto int total;
    for (int i = 1; i <= 3; i++) {
        total = total + i;
    }
    printf("total: %d\\n", total);
    return 0;
}
`, hint: 'Does auto give total a starting value?', rootCause: 'total has automatic storage and no initializer, so it starts with leftover bytes. The loop adds 1 + 2 + 3 to that indeterminate value. The simulator warns that total is read before it was given a value.', fix: 'auto int total = 0; (or simply int total = 0;)' },
    quiz: [
      { q: 'In C17, what does `auto int a = 3;` inside main mean?', options: ['The same as int a = 3;', 'a is created once and keeps its value between calls', 'The compiler works out the type of a', 'a is placed in a CPU register'], answer: 0, explain: 'Every local already has automatic storage, so auto changes nothing. Keeping a value between calls is static; deducing the type is the C23 meaning.' },
      { q: 'What does this print?', code: `auto int n;\nprintf("%d\\n", n);`, options: ['Nothing predictable: n is indeterminate', '0', '1', 'It does not compile'], answer: 0, explain: 'Automatic storage is not zeroed. n holds leftover bytes and reading it is a bug.' },
      { q: 'What happens with `auto int g = 1;` at file scope (outside every function)?', options: ['Compile error: auto is not allowed at file scope', 'g becomes a global holding 1', 'g becomes a local of main', 'A warning, then g is a global'], answer: 0, explain: 'gcc reports "file-scope declaration of \'g\' specifies \'auto\'". Globals have static storage.' },
    ],
    practical: { task: 'Change auto int a = 3; to auto int a = 5; and run. What does the first line print?', accept: ['a: 5  square: 25', 'a: 5 square: 25', 'a:5 square:25'], hint: 'square multiplies its parameter by itself.', explain: 'a holds 5, and square(5) returns 25.' },
  }),

  L({
    id: 'm3-storage.3', title: 'register',
    summary: 'register hints that a variable is used heavily, and forbids taking its address.',
    prerequisites: ['m3-storage.2'],
    intro: [
      'A **CPU register** is a tiny slot inside the processor itself, the processor\'s own pocket. Reading it is faster than reading memory. `register int sum = 0;` is a **hint**: "this variable is used a lot, keep it in a register if you can".',
      'It is only a hint. Modern compilers pick register variables on their own, usually better than a programmer can. So register seldom changes the generated code today.',
      'One rule remains, and the compiler enforces it: **you may not take the address of a register variable.** An **address** is a variable\'s position in memory. In m3-arrays, `&vlan[i]` gave an element\'s address; `&sum` is an error when sum is declared register, because a register has no memory address.',
    ],
    terms: [
      { term: 'CPU register', meaning: 'A small, very fast storage slot inside the processor.' },
      { term: 'register', meaning: 'A storage-class specifier: a hint to keep a local in a register. & may not be applied to it.' },
      { term: 'Address', meaning: 'The position of a variable in memory, which &name produces.' },
    ],
    program: { code: `#include <stdio.h>

int main(void) {
    register int sum = 0;       // a hint: "keep sum in a CPU register"
    for (register int i = 1; i <= 4; i++) {
        sum = sum + i;
    }
    printf("sum: %d\\n", sum);
    printf("size: %zu\\n", sizeof sum);
    return 0;
}
`, note: 'sum and i are declared register, and the program behaves exactly as without the keyword: 1 + 2 + 3 + 4 = 10. sizeof still works on a register variable (an int is 4 bytes); only taking its address is forbidden.' },
    internals: [
      '**Declare.** register gives the variable automatic storage, like auto, plus the no-address rule. register is allowed on locals and parameters only; at file scope gcc rejects it.',
      '**Check.** The no-address rule is what makes the hint safe. If no code can ask where sum is in memory, the compiler is free to keep it in a register.',
      '**Place.** Whether the variable really ends up in a register is the compiler\'s choice. With optimization on (-O2), gcc keeps busy locals in registers whether or not they say register.',
    ],
    experiments: [
      'Example 1: `register int n = 5;` then `printf("%d\\n", n);` prints `5`. Reading and assigning work as usual.',
      'Example 2: `register int n = 5;` then `printf("%zu\\n", sizeof n);` prints `4`. sizeof needs only the type, not an address.',
      'Example 3: `register int n = 5;` then `printf("%p\\n", (void *)&n);` does not compile: "address of register variable \'n\' requested".',
    ],
    debug: { brief: 'Challenge (compile error): this program is meant to print where counter lives in memory. gcc refuses to compile it. Run it in the simulator and read the error.', code: `#include <stdio.h>

int main(void) {
    register int counter = 5;
    printf("counter: %d\\n", counter);
    printf("lives at: %p\\n", (void *)&counter);
    return 0;
}
`, hint: 'What does register forbid?', rootCause: 'counter is declared register, and C forbids taking the address of a register variable: gcc says "address of register variable \'counter\' requested".', fix: 'Remove register: int counter = 5;. The compiler places variables in registers better than the hint does anyway.' },
    quiz: [
      { q: 'What does `register int n = 5;` guarantee?', options: ['That &n is a compile error', 'That n is kept in a CPU register', 'That n is faster than other variables', 'That n keeps its value between calls'], answer: 0, explain: 'register is only a hint about placement; the compiler decides. The one firm rule is that the address of n cannot be taken.' },
      { q: 'With gcc on x86-64 Linux, what does this print?', code: `register int n = 5;\nprintf("%zu\\n", sizeof n);`, options: ['4', 'It does not compile', '0', '8'], answer: 0, explain: 'sizeof needs only the type, and an int is 4 bytes. Only & is forbidden on a register variable.' },
      { q: 'Why do modern programs rarely write register?', options: ['Compilers choose register placement themselves, usually better than the hint', 'C17 removed the keyword', 'register makes variables slower', 'register only works on global variables'], answer: 0, explain: 'register is still valid C17, but the optimizer already keeps busy variables in registers. (register is not allowed on globals at all.)' },
    ],
    practical: { task: 'Change the loop condition to i <= 5 and run. What does the first line print?', accept: ['sum: 15', 'sum:15'], hint: '1 + 2 + 3 + 4 + 5.', explain: 'The register hint does not change the arithmetic: the sum is 15.' },
  }),

  L({
    id: 'm3-storage.4', title: 'const objects',
    summary: 'const is a type qualifier. It applies to whole arrays and to parameters, and a const variable is still not a compile-time constant.',
    prerequisites: ['m3-storage.3'],
    intro: [
      'You met `const` in m3-vars.10: a const variable must be initialized and cannot be assigned afterwards. const is a **type qualifier**, a word that adds a rule to a type. It is not a storage class: `static const int` and `const int` differ in lifetime, not in the rule.',
      'A **const array** is behind glass: you can read every element, but change none. After `const int ports[3] = {22, 80, 443};`, `ports[0] = 21;` is a compile error.',
      'On an array parameter, const is a promise made by the function. A parameter `int vals[]` gives the function the caller\'s own array; it is not copied. `const int vals[]` promises the function only reads it, and the compiler holds it to that. Both const and non-const arrays can be passed in.',
      'One trap: **a const variable is not a constant expression.** A constant expression is a value the compiler works out while compiling, such as 3 or 2 * 4, and case labels need one. A const int is only read-only.',
    ],
    terms: [
      { term: 'Type qualifier', meaning: 'A word that adds a rule to a type: const, volatile, restrict (and _Atomic).' },
      { term: 'const array', meaning: 'An array whose elements cannot be assigned after initialization.' },
      { term: 'Constant expression', meaning: 'A value the compiler can work out while compiling, such as 3 or 2 * 4. Needed for case labels.' },
    ],
    program: { code: `#include <stdio.h>

int total(const int vals[], int n) {   // promise: total only reads vals
    int sum = 0;
    for (int i = 0; i < n; i++) {
        sum = sum + vals[i];
    }
    return sum;
}

int main(void) {
    const int ports[3] = {22, 80, 443};  // every element is read-only
    int counts[3] = {5, 7, 9};           // a plain array
    counts[0] = 6;                       // allowed: counts is not const
    printf("ports total: %d\\n", total(ports, 3));
    printf("counts total: %d\\n", total(counts, 3));
    return 0;
}
`, note: 'total accepts both arrays because its parameter is const: it promises not to change what it is given. counts can still be changed in main (6 + 7 + 9 = 22); ports cannot (22 + 80 + 443 = 545).' },
    internals: [
      '**Compile.** const is checked only by the compiler. Assigning to a const object, or to a const parameter\'s elements, is rejected with "assignment of read-only variable" or "assignment of read-only location".',
      '**Run.** No check runs while the program runs. The rule has already done its job.',
      '**Case labels.** In C, a const int is a read-only variable, not a constant expression. `const int n = 3;` cannot be a case label: gcc says "case label does not reduce to an integer constant". Use an enum constant (m3-enum) or #define for that.',
      'Details (optional): a const object with static storage, such as a const global, is usually placed by gcc in a read-only data section. Program memory sections are covered in Module 5.',
    ],
    experiments: [
      'Example 1: `const int ports[3] = {22, 80, 443};` then `ports[1] = 8080;` does not compile: "assignment of read-only location". Every element is const.',
      'Example 2: `int sum3(const int v[]) { return v[0] + v[1] + v[2]; }` called with `int a[3] = {1, 2, 3};` returns 6. A non-const array can go where const is promised; the function just may not change it.',
      'Example 3: `const int n = 3;` then `switch (x) { case n: ... }` does not compile in C: "case label does not reduce to an integer constant". Read-only is not the same as compile-time constant.',
    ],
    debug: { brief: 'Challenge (compile error): a programmer adds `vals[i] = 0;` inside total\'s loop, to clear the array after summing it. gcc stops with "error: assignment of read-only location". Why, and what is the right fix?', hint: 'What did the parameter const int vals[] promise?', rootCause: 'The parameter is declared const int vals[], so total promised to only read the array. Assigning to vals[i] breaks that promise and gcc rejects it. Removing const from the parameter is no fix either: then passing the const array ports makes gcc warn that the call "discards \'const\' qualifier".', fix: 'Keep total read-only and clear the array in a separate function with a non-const parameter, void clear(int vals[], int n), called only with non-const arrays.' },
    quiz: [
      { q: 'Which word is a type qualifier, not a storage class?', options: ['const', 'static', 'auto', 'extern'], answer: 0, explain: 'const adds a rule to the type (read-only). static, auto and extern decide lifetime and linkage.' },
      { q: 'What happens when this compiles?', code: `const int ports[3] = {22, 80, 443};\nports[0] = 21;`, options: ['Compile error: assignment of read-only location', 'ports[0] becomes 21', 'Only a warning; ports[0] becomes 21', 'A crash at run time'], answer: 0, explain: 'Every element of a const array is read-only, and the compiler rejects the assignment.' },
      { q: 'Can `int counts[3]` (not const) be passed to `int total(const int vals[], int n)`?', options: ['Yes: total promises only to read it', 'No: the const must match exactly', 'Only after copying counts to a const array', 'Yes, but counts becomes const afterwards'], answer: 0, explain: 'A function that only reads can be given any array. The const limits what total may do, not what the caller may pass.' },
      { q: 'What does gcc say about this C code?', code: `const int n = 3;\nswitch (x) {\ncase n: printf("three\\n"); break;\n}`, options: ['Error: case label does not reduce to an integer constant', 'Nothing: it compiles and works', 'A warning only', 'Error: n is read-only'], answer: 0, explain: 'In C a const variable is not a constant expression, and case labels need one. Use an enum constant or #define instead.' },
    ],
    practical: { task: 'Change counts[0] = 6; to counts[0] = 10; and run. What does the second line print?', accept: ['counts total: 26', 'counts total:26'], hint: '10 + 7 + 9.', explain: 'counts is not const, so the assignment is allowed: 10 + 7 + 9 = 26.' },
  }),

  L({
    id: 'm3-storage.5', title: 'volatile access',
    summary: 'volatile tells the compiler that every read and write of a variable must really happen, in program order.',
    prerequisites: ['m3-storage.4'],
    intro: [
      '**Optimization** removes work the compiler can prove is useless. Store 1 in a variable, then immediately store 2: nothing can have seen the 1, so gcc -O2 drops the first store. Read the same variable twice with no write between: it may read once and reuse the value.',
      'That reasoning breaks when something outside the program also uses the variable. A **memory-mapped register** is a device control register at a memory address: each write is a command, and each read can return a new value. A flag set by a signal handler is another case.',
      '**volatile** tells the compiler: **every read and every write of this object must really happen, in program order.**',
      'volatile is about the compiler only. It does not make code safe to share between threads (that needs atomics or locks, Module 9).',
    ],
    terms: [
      { term: 'volatile', meaning: 'A type qualifier: every access to the object must really be performed, in program order.' },
      { term: 'Optimization', meaning: 'The compiler rewriting code to be faster or smaller without changing what a normal program can observe (gcc -O2).' },
      { term: 'Memory-mapped register', meaning: 'A device control register that appears at a memory address; reading or writing it talks to hardware.' },
    ],
    program: { code: `#include <stdio.h>

volatile int status = 0;        // every read and write must really happen

int main(void) {
    status = 1;                 // kept even at -O2
    status = 2;                 // kept too, in this order
    int seen = status;          // a real read from memory
    printf("status: %d\\n", status);
    printf("seen: %d\\n", seen);
    return 0;
}
`, note: 'The output is the same with or without volatile: the last store wins, so both lines print 2. The difference is in the machine code an optimizing compiler produces: with volatile, both stores and every read stay, one instruction each.' },
    internals: [
      '**Write.** Compiled with gcc -O2 on x86-64, `int plain; ... plain = 1; plain = 2;` becomes a single store of 2. The same two lines on `volatile int vol;` become two stores, movl $1 then movl $2, in that order.',
      '**Read.** Reads are kept too. With gcc -O2, `return vol + vol;` loads vol twice, while `return plain + plain;` loads it once and adds the value to itself.',
      '**No atomicity.** `counter++` on a volatile int is still a separate read, add and write, which two threads can interleave. Use atomics and locks (Module 9) for shared data, and volatile for device registers (Module 14).',
    ],
    experiments: [
      'Example 1: `int x; x = 1; x = 2;` compiled with gcc -O2 stores only 2. Nothing reads x between the stores, so the program cannot observe the first one.',
      'Example 2: `volatile int x; x = 1; x = 2;` compiled with gcc -O2 keeps both stores. If x were a device register, the device would receive command 1, then command 2.',
      'Example 3: at -O0 (no optimization, as in the simulator) gcc performs every access even without volatile. That is why a missing volatile often shows up only in an optimized build.',
    ],
    debug: { brief: 'Challenge (optimized build): `int ready = 0;` is set to 1 by a hardware device, and main waits with `while (ready == 0) { }`. Built with -O0 the loop ends when the device sets the flag; built with -O2 it never ends. Why?', hint: 'Inside the loop, does the program itself ever write ready?', rootCause: 'Nothing in the loop writes ready, so the compiler may read it once, before the loop, and test that copy forever. The device\'s write to memory is never seen.', fix: 'Declare it volatile int ready = 0; so every test of the loop condition really reads memory.' },
    quiz: [
      { q: 'Which qualifier is required for a memory-mapped hardware status register?', options: ['volatile', 'const', 'restrict', 'register'], answer: 0, explain: 'Every read must actually reach the device, and every write is a command, so no access may be removed or merged.' },
      { q: 'status is a plain (non-volatile) global int. At -O2, gcc sees `status = 1; status = 2;`. What may it do?', options: ['Drop the first store, because nothing reads it before it is overwritten', 'Keep both stores, always', 'Report an error', 'Swap the two stores'], answer: 0, explain: 'For ordinary memory the first store has no visible effect, so removing it is a legal optimization.' },
      { q: 'Two threads both do `counter++` on a `volatile int counter`. Is that safe?', options: ['No: volatile gives no atomicity, so increments can be lost', 'Yes: volatile makes every access atomic', 'Yes, but only on x86-64', 'Yes, if counter is also declared register'], answer: 0, explain: 'counter++ is a read, an add and a write; two threads can interleave them even with volatile. volatile only stops the compiler from removing or merging accesses.' },
      { q: 'What does the lesson\'s program print on its first line?', code: `volatile int status = 0;\n/* in main: */\nstatus = 1;\nstatus = 2;\nprintf("status: %d\\n", status);`, options: ['status: 2', 'status: 1', 'status: 0', 'status: 3'], answer: 0, explain: 'volatile changes which accesses the compiler must keep, not what the value is. The last store, 2, wins.' },
    ],
    practical: { task: 'Add status = 3; just above the printf lines and run. What does the second line (seen) print?', accept: ['seen: 2', 'seen:2'], hint: 'seen copied status before the new store.', explain: 'seen was read when status was 2; changing status afterwards does not change seen.' },
  }),

  L({
    id: 'm3-storage.6', title: 'The restrict contract',
    summary: 'restrict is a promise to the compiler: during a function call, a parameter\'s elements are reached through that parameter only.',
    prerequisites: ['m3-storage.5'],
    intro: [
      'This part introduces **restrict** only as a promise, shown on array parameters, which you already know. It returns with pointers and **aliasing** in Module 5, where the full rules make sense.',
      'Two array parameters might be two names for the same caller array. Then a write through one can change what the other reads. The compiler must allow for that: in `dst[i] = dst[i] + src[0];` it reads src[0] again after every write to dst, because dst[0] might be src[0].',
      'Writing `int dst[restrict]` and `const int src[restrict]` signs a **contract**: **for the duration of the call, nothing changed through dst is also reached through src.** The compiler may then read src[0] once.',
      'C does not check the promise. If the caller breaks it, the behaviour is undefined.',
    ],
    terms: [
      { term: 'Aliasing', meaning: 'Two names that refer to the same memory, such as two parameters given the same array.' },
      { term: 'restrict', meaning: 'A type qualifier that promises no aliasing for the objects changed through it, so the compiler may optimize.' },
      { term: 'Contract', meaning: 'A rule the caller must keep. The compiler trusts it and never checks it.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>

// restrict promise: during a call, dst and src share no element
void add_first(int dst[restrict], const int src[restrict], int n) {
    for (int i = 0; i < n; i++) {
        dst[i] = dst[i] + src[0];
    }
}

int main(void) {
    int x[3] = {1, 2, 3};
    int y[1] = {10};
    add_first(x, y, 3);         // two different arrays: the promise holds
    printf("x: %d %d %d\\n", x[0], x[1], x[2]);
    printf("y: %d\\n", y[0]);
    return 0;
}
`, note: 'x and y are different arrays, so the promise is kept and the result is the same as without restrict: 10 is added to every element of x. restrict changes what the optimizer may do, not what a correct program prints. (Real gcc: the simulator does not accept restrict inside [ ].)' },
    internals: [
      '**Without restrict.** Measured with gcc -O2 on x86-64, the loop body of add_first reads src[0] from memory on every pass, because each store to dst[i] might have changed it.',
      '**With restrict.** src[0] is read once before the loop and kept in a register.',
      '**Broken promise.** Breaking the contract is not a compile error. When the overlap is plain to see, as in add_first(x, x, 3), gcc -Wall warns "passing argument 1 to \'restrict\'-qualified parameter aliases with argument 2". In general the compiler cannot see it, and a call that breaks the promise has undefined behaviour (m3-ub).',
      'Details (optional): restrict is usually written on pointer parameters, as in the C library\'s memcpy, whose source and destination must not overlap. That spelling, and the exact aliasing rules, come with pointers in Module 5.',
    ],
    experiments: [
      'Example 1: `add_first(x, y, 3)` with x = {1, 2, 3} and y = {10} leaves x = {11, 12, 13}. The arrays are distinct, so restrict is harmless.',
      'Example 2: the same function WITHOUT restrict, called as `add_first(x, x, 3)` with x = {1, 2, 3}. x[0] becomes 2, and since src[0] is x[0], later passes add 2: x ends as {2, 4, 5}. Without restrict that call is legal C.',
      'Example 3: the same call `add_first(x, x, 3)` WITH restrict breaks the contract: dst changes x[0] while src reads it. gcc -Wall warns that the arguments alias, and the behaviour is undefined. With gcc 13 on x86-64 this gives {2, 4, 5} at -O0 but {2, 3, 4} at -O2 (src[0] read once). No result is guaranteed.',
    ],
    debug: { brief: 'Challenge (broken contract): a program calls add_first(scores, scores, 4) to add the first score to every score. With -O0 the output looks one way, with -O2 another. What is wrong?', hint: 'Do dst and src share an element in that call?', rootCause: 'Both parameters receive the same array, so dst changes scores[0] while src reads it. The restrict qualifiers promised this never happens, so the program has undefined behaviour and different optimization levels may give different results.', fix: 'Either copy the value first (int first = scores[0];) and use a function that adds a plain int, or remove restrict from add_first so overlapping calls are allowed.' },
    quiz: [
      { q: 'What does restrict on two array parameters promise?', options: ['During the call, nothing changed through one is also reached through the other', 'The arrays cannot be modified', 'The arrays are stored in registers', 'The compiler will check that the arrays are different'], answer: 0, explain: 'restrict is a no-aliasing promise. The compiler trusts it and never checks it.' },
      { q: 'add_first(x, x, 3) is called on the restrict version. What is true?', options: ['It compiles (gcc -Wall may warn) and the call has undefined behaviour', 'It is a compile error: the arguments overlap', 'gcc silently removes restrict for this call', 'gcc copies x so the arrays no longer overlap'], answer: 0, explain: 'Breaking the contract is the caller\'s mistake. gcc -Wall warns when it can see the overlap, as here, but it is not an error, and the call has undefined behaviour.' },
      { q: 'Without restrict, `void add_first(int dst[], const int src[], int n)` adds src[0] to each dst[i]. What is x after add_first(x, x, 3) with x = {1, 2, 3}?', options: ['{2, 4, 5}', '{2, 3, 4}', '{2, 4, 6}', 'Undefined'], answer: 0, explain: 'Without restrict, overlap is allowed. x[0] becomes 1 + 1 = 2; then src[0] is 2, so x[1] = 4 and x[2] = 5.' },
      { q: 'Why does restrict let gcc -O2 produce faster code for add_first?', options: ['It may read src[0] once instead of after every store to dst', 'It skips the loop entirely', 'It stores dst in read-only memory', 'It turns off bounds checks'], answer: 0, explain: 'Without restrict, any store to dst[i] might change src[0], so it must be read again. The promise removes that possibility.' },
    ],
    practical: { task: 'Change y to {5} and run. What does the first line print?', accept: ['x: 6 7 8', 'x:6 7 8'], hint: '5 is added to each of 1, 2, 3.', explain: 'The arrays are still distinct: x becomes 6 7 8.' },
  }),
];
