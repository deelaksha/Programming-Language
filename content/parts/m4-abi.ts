import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 4, status: 'ready' });
const C = String.raw;

// m4-abi in two parts: what an ABI fixes (type sizes, alignment, struct layout), then the calling convention.
// Assembly was produced here with gcc 13.3 (Ubuntu 24.04, x86-64):
//   gcc -std=c17 -O1 -S -masm=intel -fno-asynchronous-unwind-tables -fcf-protection=none -fno-stack-protector
// (-fno-inline added where a call would otherwise be inlined away). Both programs run in the simulator.
export const m4AbiParts: Lesson[] = [
  L({
    id: 'm4-abi.1', title: 'ABI',
    summary: 'An ABI is the contract for compiled code: type sizes, alignment, struct layout and register use. Separately compiled code fits together only when both sides follow it.',
    prerequisites: ['m4-compile', 'm3-callstack', 'm3-functions'],
    intro: [
      "An **API** (application programming interface) is a contract in source code: function names, parameter types, headers. An **ABI** (application binary interface) is the same kind of contract for machine code. It fixes how big each type is, how it is aligned, where each struct member sits, how arguments and results travel, which registers a function may change, and the object-file format.",
      "The C standard leaves many of these choices open. It only says, for example, that `long` has at least 32 bits. The platform's ABI makes the choice. Linux on x86-64 follows the **System V AMD64 ABI** (psABI): `int` is 4 bytes, `long` and pointers are 8. 64-bit Windows uses a different ABI, where `long` is 4 bytes.",
      "**Alignment** is part of the contract. An `int` must start at an address that is a multiple of 4, a `double` at a multiple of 8. So the compiler inserts **padding** bytes inside a struct and rounds its size up to a multiple of its strictest member. Think of two people reading the same paper form: they agree only if both use the same box positions. **Two pieces of code can share a struct only if both follow the same ABI.**",
    ],
    terms: [
      { term: 'ABI', meaning: 'Application Binary Interface: the machine-level rules (sizes, alignment, struct layout, calling convention, registers, object format) compiled code must agree on.' },
      { term: 'API', meaning: 'Application Programming Interface: the source-level contract of names, types and headers.' },
      { term: 'System V AMD64 ABI', meaning: 'The ABI of Linux, the BSDs and macOS on x86-64, also called the x86-64 psABI.' },
      { term: 'Alignment', meaning: 'The number an object\'s address must be a multiple of; _Alignof(int) is 4 on x86-64 Linux.' },
      { term: 'Padding', meaning: 'Unused bytes the compiler puts inside or at the end of a struct so every member stays aligned.' },
    ],
    program: {
      note: 'Every number printed here is an ABI decision, not a C rule. Watch the struct: its members add up to 6 bytes, but count must start at a multiple of 4, so 3 padding bytes come before it (offset 4), and the size is rounded up from 9 to 12. The offset is computed by subtracting two addresses, which works in the simulator and in gcc.',
      code: C`#include <stdio.h>

struct rec {        // the ABI decides this layout, not the C standard
    char tag;       // offset 0
    int count;      // offset 4: 3 bytes of padding before it
    char flag;      // offset 8
};                  // size 12: rounded up to a multiple of 4

int main(void) {
    struct rec r;
    printf("char %zu, short %zu, int %zu, long %zu\n",
           sizeof(char), sizeof(short), sizeof(int), sizeof(long));
    printf("long long %zu, pointer %zu, double %zu\n",
           sizeof(long long), sizeof(int *), sizeof(double));
    printf("count is at offset %d\n", (int)((char *)&r.count - (char *)&r));
    printf("struct rec %zu, alignment of int %zu\n",
           sizeof(struct rec), _Alignof(int));
    return 0;
}
`,
    },
    internals: [
      "**Compile.** Each compiler turns the ABI's choices into fixed offsets, sizes and registers in its machine code. The object file records none of these decisions.",
      "**Link.** A call to a function in another .o file is just a jump to a symbol. A struct passed between two files is just bytes at an address. If one file was compiled believing count is at offset 4 and the other believing offset 2, nothing detects it: each reads the bytes it expects. Agreement comes only from both compilers following the same ABI.",
      "**Upgrade.** So changing a struct in a library's header changes the library's ABI, even when the API looks the same. Every program built against the old layout must be recompiled. Libraries announce such a break by changing their soname (libfoo.so.1 → libfoo.so.2, m4-libs).",
      "**Data models.** Details (optional): the System V AMD64 ABI is an LP64 model (long and pointers 64 bits); 64-bit Windows is LLP64 (long 32 bits, long long and pointers 64 bits); 32-bit x86 Linux is ILP32. On x86-64 Linux with gcc, `long double` is the 80-bit x87 format stored in 16 bytes.",
    ],
    experiments: [
      'Example 1: `printf("%zu\\n", sizeof(long));` prints 8 on x86-64 Linux with gcc. The same source built for 64-bit Windows prints 4. Code that stores a pointer in a long works on one ABI and silently cuts the pointer in half on the other. uintptr_t exists for that job.',
      'Example 2: reorder the struct as `struct rec { int count; char tag; char flag; };`. count moves to offset 0, tag to 4, flag to 5, and the size drops from 12 to 8: only 2 padding bytes remain, at the end. Largest members first often saves space.',
      'Example 3: `struct a { char c; double d; };` has size 16 on x86-64 Linux. _Alignof(double) is 8, so d starts at offset 8 and 7 padding bytes follow c.',
    ],
    debug: {
      brief: 'The programmer computed 10 records × (1 + 4 + 1) bytes = 60 bytes, but the program prints 120. Is the compiler wrong?',
      code: C`#include <stdio.h>

struct rec {
    char tag;
    int count;
    char flag;
};

int main(void) {
    struct rec table[10];
    printf("table uses %zu bytes (expected 60)\n", sizeof table);
    return 0;
}
`,
      hint: 'Where must count start? What must the size of one struct be so that every element of an array is aligned?',
      rootCause: 'The ABI requires count to be 4-byte aligned, so the compiler adds 3 padding bytes after tag, and rounds the struct up to 12 bytes so that count is aligned in every array element. 10 × 12 = 120. The sum of the member sizes is only a lower bound on sizeof.',
      fix: 'Always use sizeof(struct rec) rather than adding member sizes by hand. To save space, order members from largest to smallest: { int count; char tag; char flag; } is 8 bytes, 80 for the table.',
    },
    quiz: [
      { q: 'On x86-64 Linux with gcc, what is sizeof(long)?', options: ['8', '4', '16', 'It depends on the optimisation level'], answer: 0, explain: 'The System V AMD64 ABI is LP64: long and pointers are 8 bytes.' },
      { q: 'On x86-64 Linux with gcc, what is sizeof(struct s) for `struct s { char a; int b; char c; };`?', options: ['12', '6', '9', '8'], answer: 0, explain: 'b needs offset 4 (3 padding bytes), c is at 8, and the size is rounded up to a multiple of 4: 12.' },
      { q: 'Which of these is part of an ABI, not of an API?', options: ['The offset of each struct member in memory', 'The name of a function in a header', 'The parameter types written in a prototype', 'The comments in a header file'], answer: 0, explain: 'Names and types are the source-level API; byte offsets, sizes and register use are the binary-level ABI.' },
      { q: 'A library changes a struct in its header from { int a; int b; } to { long a; int b; }. Programs built against the old header are not recompiled. What happens?', options: ['They can read the struct\'s bytes at the wrong offsets: the ABI changed', 'Nothing: the API is the same', 'The dynamic loader converts the struct', 'The programs refuse to start with a clear error'], answer: 0, explain: 'Nothing checks struct layout at run time. Old programs still use the old offsets and sizes.' },
    ],
    practical: { task: 'Reorder the members of struct rec to int count; char tag; char flag; and run. What size does the last line print for struct rec?', accept: ['8', 'struct rec 8'], hint: 'count at 0, tag at 4, flag at 5, then round up to a multiple of 4.', explain: '6 bytes of members, rounded up to 8 so the next array element\'s count is aligned.' },
  }),

  L({
    id: 'm4-abi.2', title: 'Calling convention',
    summary: 'On x86-64 Linux, integer arguments go in rdi, rsi, rdx, rcx, r8, r9 and doubles in xmm0–xmm7. Results come back in rax or xmm0.',
    prerequisites: ['m4-abi.1'],
    intro: [
      "The **calling convention** is the part of the ABI that says how a call works. On x86-64 Linux the first six integer or pointer arguments go in **rdi, rsi, rdx, rcx, r8, r9**, in that order. The first eight floating-point arguments go in **xmm0–xmm7**. Further arguments go on the stack in 8-byte slots, the 7th integer argument at the lowest address. An integer result comes back in **rax** (eax for 32-bit values), a floating-point result in **xmm0**.",
      "**Integer and floating-point arguments are counted separately.** Two queues fill side by side. For `double mix(int i, double x, long j, double y, const char *p)` gcc puts i in edi, x in xmm0, j in rsi, y in xmm1 and p in rdx.",
      "Registers are shared, so the convention also says who may destroy what. A **caller-saved register** (rax, rcx, rdx, rsi, rdi, r8–r11, every xmm register) may be overwritten by any call. A **callee-saved register** (rbx, rbp, r12–r15) must hold its old value again when the function returns, so a function that uses one saves and restores it.",
      "Stack rules finish the picture. **Stack alignment**: rsp must be a multiple of 16 at every `call`, so on entry to a function, after the 8-byte return address is pushed, rsp is 8 more than a multiple of 16. A function may use the 128 bytes just below rsp, the **red zone**, without moving rsp; signal handlers will not overwrite it. A **variadic function** such as printf adds one more rule: the caller sets al to an upper bound on the number of xmm registers it used for arguments.",
    ],
    terms: [
      { term: 'Calling convention', meaning: 'The part of the ABI that says where arguments and results go and which registers each side must preserve.' },
      { term: 'Caller-saved register', meaning: 'Any call may overwrite it; the caller saves it if it needs the value afterwards (rax, rcx, rdx, rsi, rdi, r8–r11, xmm0–15).' },
      { term: 'Callee-saved register', meaning: 'A function must restore it before returning: rbx, rbp, r12–r15 (and rsp).' },
      { term: 'Stack alignment', meaning: 'rsp is a multiple of 16 at each call instruction, so rsp ≡ 8 (mod 16) on entry to a function.' },
      { term: 'Red zone', meaning: '128 bytes below rsp a function may use without moving rsp. The Linux kernel is built without it (-mno-red-zone).' },
      { term: 'Variadic function', meaning: 'A function with ... parameters, like printf. The caller sets al to an upper bound on the xmm registers used for arguments.' },
    ],
    program: {
      note: 'The simulator runs the C, not the machine code, so it cannot show registers; the gcc -O1 assembly for these exact functions is in Internals. Read each call with the convention in mind: sum8 has eight int arguments, so g and h travel on the stack; mix interleaves integers and doubles, which fill the two register lists independently. Check the results by hand: 1+…+8 = 36, and 10 + 1.5 + 20 + 2.5 + 1 = 35.0.',
      code: C`#include <stdio.h>

// a..f travel in edi, esi, edx, ecx, r8d, r9d; g and h on the stack.
long sum8(int a, int b, int c, int d, int e, int f, int g, int h) {
    return a + b + c + d + e + f + g + h;
}

// i -> edi, x -> xmm0, j -> rsi, y -> xmm1, p -> rdx. Result in xmm0.
double mix(int i, double x, long j, double y, const char *p) {
    return i + x + j + y + *p;
}

int main(void) {
    char ch = 1;
    long s = sum8(1, 2, 3, 4, 5, 6, 7, 8);
    double m = mix(10, 1.5, 20, 2.5, &ch);
    printf("sum8 = %ld\n", s);
    printf("mix  = %.1f\n", m);
    return 0;
}
`,
    },
    internals: [
      "**Callee.** gcc 13.3 -O1 for sum8: `add edi, esi` · `add edi, edx` · `add edi, ecx` · `add edi, r8d` · `add edi, r9d` · `add edi, DWORD PTR 8[rsp]` · `add edi, DWORD PTR 16[rsp]` · `movsx rax, edi` · `ret`. Six arguments arrive in registers. g and h are read from the stack just above the return address at 0[rsp]. The int sum is sign-extended into rax because the return type is long. mix converts with `cvtsi2sd`, adds with `addsd` and leaves its result in xmm0.",
      "**Caller.** With -O1 -fno-inline, so the calls are kept: `push rbx` · `sub rsp, 32` · ... · `push 8` · `push 7` · `mov r9d, 6` · `mov r8d, 5` · `mov ecx, 4` · `mov edx, 3` · `mov esi, 2` · `mov edi, 1` · `call sum8` · `add rsp, 16` · `mov rbx, rax`. The caller pushes the stack arguments last-first and removes them afterwards. main keeps s in rbx across the call to mix because rbx is callee-saved; that is also why main pushes rbx first and pops it before returning. The double result of mix is stored to 8[rsp] before the first printf: xmm0 is caller-saved and printf may destroy it.",
      "**Align.** On entry rsp ≡ 8 (mod 16). `push rbx` and `sub rsp, 32` make it a multiple of 16, and the two pushes, 16 bytes in all, keep it so at `call sum8`. Before each printf gcc writes `mov eax, 0` (no xmm arguments) or `mov eax, 1` (the double in xmm0).",
      "**Red zone.** For `int pick(int i) { int t[4] = {10, 20, 30, 40}; return t[i & 3]; }` gcc -O1 stores the array at -24[rsp] … -12[rsp] without moving rsp. With -mno-red-zone it adds `sub rsp, 24` and `add rsp, 24`.",
      "**Other ABIs.** Details (optional): Windows x64 passes the first four arguments in rcx, rdx, r8, r9 and reserves 32 bytes of shadow space. 32-bit x86 Linux passes all arguments on the stack.",
    ],
    experiments: [
      'Example 1: `long f(long a, long b, long c)` receives c in rdx, the third register in rdi, rsi, rdx, rcx, r8, r9. If f returns a + c, gcc -O1 typically writes `lea rax, [rdi+rdx]` and `ret`. The result is left in rax for the caller.',
      'Example 2: `double g(double x, int n)` receives x in xmm0 and n in edi. n is the second argument overall but the first integer one: the integer and xmm lists fill independently.',
      'Example 3: add a ninth int parameter to sum8 and pass 9. It becomes the third stack argument, and gcc -O1 reads it from 24[rsp] (8[rsp] and 16[rsp] hold g and h). A caller that does nothing else compiles to `push 9` · `push 8` · `push 7` · six register moves · `call sum9` · `add rsp, 24`. On entry its rsp was 8 more than a multiple of 16, and the 24 pushed bytes make it a multiple of 16 at the call. With sum8\'s two stack arguments the same kind of caller starts with `sub rsp, 8` to make up the difference, and removes 24 bytes after the call.',
    ],
    debug: {
      brief: 'The price prints as a meaningless integer, and a different one on different runs. gcc warned, but nobody read the build log. Run it and explain the number.',
      code: C`#include <stdio.h>

int main(void) {
    double price = 2.5;
    printf("price = %d\n", price);   // %d expects an int
    return 0;
}
`,
      hint: 'Which register does the caller put a double argument in? Where does printf look for the value of a %d?',
      rootCause: "The format does not match the argument, which is undefined behaviour. Under the System V ABI the caller puts price in xmm0 and sets al = 1 (gcc's code: `movq xmm0, rax` · `mov eax, 1` · `call printf`). %d makes printf take the next integer argument from esi, which still holds whatever an earlier instruction left there. gcc 13.3 warns: format '%d' expects argument of type 'int', but argument 2 has type 'double' [-Wformat=]. Two runs here printed -1611673368 and -2064658616.",
      fix: 'Use %f (or %.2f) for a double, and build with -Wall -Werror=format so such mismatches stop the build.',
    },
    quiz: [
      { q: 'f(long a, long b, long c) is called. Which register holds c?', options: ['rdx', 'rcx', 'r8', 'the stack'], answer: 0, explain: 'Integer arguments go in rdi, rsi, rdx, rcx, r8, r9. The third is rdx.' },
      { q: 'g(double x, int n) is called. Where does n go?', options: ['edi', 'esi', 'xmm1', 'the stack'], answer: 0, explain: 'Integer and floating-point arguments are counted separately: n is the first integer argument.' },
      { q: 'A function wants to use rbx for its own value. What must it do?', options: ['Save rbx (e.g. push it) and restore it before returning', 'Nothing: rbx is caller-saved', 'Use rbx only for return values', 'Ask the caller to save it'], answer: 0, explain: 'rbx is callee-saved in the System V AMD64 ABI.' },
      { q: 'On entry to a function, before it pushes anything, what is true of rsp under this ABI?', options: ['rsp is 8 more than a multiple of 16', 'rsp is a multiple of 16', 'rsp is a multiple of 128', 'Nothing: rsp can be any value'], answer: 0, explain: 'rsp is a multiple of 16 at the call; the call pushes the 8-byte return address.' },
    ],
    practical: { task: 'In the System V AMD64 ABI, which register holds an integer return value?', accept: ['rax', 'eax', '%rax'], hint: 'sum8 ends with movsx rax, edi and ret.', explain: 'rax (eax for a 32-bit int); floating-point results use xmm0.' },
  }),
];
