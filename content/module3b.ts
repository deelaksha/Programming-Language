import { Lesson } from '../lib/lesson-types';

// These lessons use C that the educational simulator does not execute (struct, union, enum,
// typedef, float, goto…), so their programs run for real: gcc + gdb in the sandbox.
const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 3, status: 'ready' });

export const module3b: Lesson[] = [
  L({
    id: 'm3-fixedwidth', title: 'Fixed-width integer types, limits.h and inttypes.h',
    summary: 'Integer types with exact sizes for protocols and hardware, and how to print them portably.',
    prerequisites: ['m3-vars', 'm1-signed'],
    intro: [
      'The C standard gives only MINIMUM sizes for int and long, so their real sizes differ between platforms. `<stdint.h>` adds types with EXACT sizes, named uintN_t / intN_t: `int8_t`, `uint8_t`, `int16_t`, `uint16_t`, `int32_t`, `uint32_t`, `int64_t` and `uint64_t`. **A uint32_t is 32 bits on every platform that has one.**',
      '`<limits.h>` gives the limits of the basic types, such as INT_MAX and CHAR_BIT, the number of bits in a byte. `<stdint.h>` gives the ranges of the fixed-width types, such as UINT8_MAX and INT64_MIN.',
      'printf has no letter for "uint32_t". `<inttypes.h>` provides macros such as PRId64, PRIu32, PRIX32, which expand to the right letters for the platform. They work through **string-literal concatenation**: in `printf("%" PRIu32, x)`, the compiler joins `"%"` and the macro\'s string into one format.',
    ],
    terms: [
      { term: 'uintN_t / intN_t', meaning: 'Exactly N bits, unsigned / two\'s-complement signed.' },
      { term: 'CHAR_BIT', meaning: 'Bits in a byte (8 on every mainstream platform).' },
      { term: 'PRId64, PRIu32, PRIX32', meaning: 'String macros from <inttypes.h> for printf formats.' },
      { term: 'String-literal concatenation', meaning: '"%" PRIu32 "\\n": the compiler joins adjacent string literals into one.' },
    ],
    program: { realOnly: true, note: 'Look at the Memory tab: each variable occupies exactly the number of bytes its type promises.', code: `#include <stdio.h>
#include <stdint.h>
#include <inttypes.h>
#include <limits.h>

int main(void) {
    uint8_t  port = 48;
    int16_t  temp = -40;
    uint32_t ip   = 0xC0A8010A;
    int64_t  bytes = 5000000000;
    printf("%zu %zu %zu %zu\\n", sizeof port, sizeof temp, sizeof ip, sizeof bytes);
    printf("ip = %" PRIu32 " (0x%" PRIX32 ")\\n", ip, ip);
    printf("bytes = %" PRId64 "\\n", bytes);
    printf("INT_MAX = %d, UINT8_MAX = %d, INT64_MIN = %" PRId64 "\\n", INT_MAX, UINT8_MAX, INT64_MIN);
    printf("CHAR_BIT = %d\\n", CHAR_BIT);
    (void)port; (void)temp;
    return 0;
}
` },
    internals: ['**Typedef.** On glibc x86-64, int64_t is a typedef for long, so PRId64 expands to "ld". On 32-bit platforms it is long long, so PRId64 is "lld". The macro hides the difference.', '**Wire and register.** Network headers (Module 11) and kernel/driver code (Modules 12–14) use fixed-width types, or the kernel\'s u8/u16/u32/__be16, because the size on the wire or in a register is fixed.'],
    experiments: ['Print bytes with %d instead of PRId64 and read gcc\'s warning in the Build & run tab.', 'Assign 300 to port and step past it.'],
    debug: {
      brief: 'The byte counter prints 705032704 instead of 5000000000. Run it and read the compiler warning.',
      realOnly: true,
      code: `#include <stdio.h>
#include <stdint.h>

int main(void) {
    int64_t bytes = 5000000000;
    printf("%d\\n", bytes);
    return 0;
}
`,
      hint: 'Does %d match a 64-bit argument?',
      rootCause: '%d tells printf to read an int (32 bits). Passing an int64_t is undefined behavior; on x86-64 printf reads the low 32 bits of the register, 5000000000 mod 2³² = 705032704. gcc warns: format \'%d\' expects argument of type \'int\'.',
      fix: 'printf("%" PRId64 "\\n", bytes); with #include <inttypes.h>.',
    },
    quiz: [
      { q: 'Which header defines PRIu32?', options: ['<inttypes.h>', '<stdint.h>', '<stdio.h>', '<limits.h>'], answer: 0, explain: '<inttypes.h> includes <stdint.h> and adds the printf/scanf macros.' },
      { q: 'What does this print?', code: 'uint16_t a = 65535;\na = a + 1;\nprintf("%u\\n", (unsigned)a);', options: ['0', '65536', '65535', '-1'], answer: 0, explain: 'uint16_t is exactly 16 bits on every platform that has it, so 65536 does not fit and the stored value wraps to 65536 mod 2¹⁶ = 0. It does not stop at 65535.' },
      { q: 'On x86-64 Linux with glibc, what string does PRId64 expand to?', options: ['"ld"', '"lld"', '"d"', '"I64d"'], answer: 0, explain: 'There int64_t is a typedef for long, so the format is "%ld". On 32-bit platforms it is long long and PRId64 is "lld" — the macro exists so your source code does not have to know which.' },
      { q: 'Why does an IPv4 header struct use uint32_t instead of unsigned long for the address field?', options: ['unsigned long is 8 bytes on x86-64 Linux, but uint32_t is exactly 4 bytes wherever it exists', 'uint32_t is always faster than unsigned long', 'printf cannot print unsigned long', 'uint32_t can hold negative addresses'], answer: 0, explain: 'The address is exactly 32 bits on the wire. unsigned long is only guaranteed to be at least 32 bits, and on LP64 Linux it is 64, which would make the struct the wrong size.' },
    ],
    practical: { task: 'Run the program. What is sizeof(int64_t)?', accept: ['8'], hint: 'The first output line.', explain: '64 bits = 8 bytes.' },
  }),

  L({
    id: 'm3-precedence', title: 'Operator precedence and associativity',
    summary: 'Which operator groups first, and the traps that cause real bugs.', level: 'beginner',
    prerequisites: ['m3-logic', 'm1-bitmask'],
    intro: [
      '**Precedence** decides which operator binds tighter: `a + b * c` is `a + (b * c)`. **Associativity** decides the grouping between operators of equal precedence. `20 - 6 - 4` is `(20 - 6) - 4`, left to right. `x = y = 7` is `x = (y = 7)`, right to left.',
      'From tightest to loosest (simplified): postfix `() [] ++ --` → unary `! ~ - * & ++ -- (cast) sizeof` → `* / %` → `+ -` → `<< >>` → `< <= > >=` → `== !=` → `&` → `^` → `|` → `&&` → `||` → `?:` → assignments → comma.',
      'Two famous traps: `==` binds tighter than `&`, and `+` binds tighter than `<<`. **When bit operators meet comparisons or arithmetic, use parentheses.**',
      'Precedence is not the **order of evaluation**. It fixes how an expression is grouped, not which operand is computed first. That order is mostly unspecified in C.',
    ],
    terms: [{ term: 'Precedence', meaning: 'Priority of an operator when grouping an expression.' }, { term: 'Associativity', meaning: 'Grouping direction for operators of equal precedence.' }, { term: 'Order of evaluation', meaning: 'A DIFFERENT idea: which operand is computed first. Mostly unspecified in C (see the UB lesson).' }],
    program: { note: 'Runs in the simulator too: step each line and read how the expression was grouped. gcc warns about r4 and r6 (-Wparentheses).', code: `#include <stdio.h>

int main(void) {
    int a = 2, b = 3, c = 4;
    int r1 = a + b * c;          // * before +
    int r2 = (a + b) * c;
    int r3 = 20 - 6 - 4;         // left to right: (20 - 6) - 4
    int x, y;
    x = y = 7;                   // right to left: x = (y = 7)
    int flags = 6;
    int r4 = flags & 4 == 4;     // == before & !  -> flags & (4 == 4) -> flags & 1
    int r5 = (flags & 4) == 4;
    int r6 = 1 << 2 + 1;         // + before <<  -> 1 << 3
    printf("%d %d %d %d %d %d %d %d\\n", r1, r2, r3, x, y, r4, r5, r6);
    return 0;
}
` },
    internals: ['**Parse.** Precedence is part of the C grammar: the parser builds a tree from it.', '**Generate.** The compiler generates instructions from that tree. Parentheses change the tree, not the speed.'],
    experiments: ['Add parentheses to r4 and r6 so they compute what the comments intended.', 'Predict a - b - c with a=10, b=5, c=2 before running.'],
    debug: {
      brief: 'The code should increment the first counter, but counts[0] stays 5. Step it in Real mode and watch p and counts.',
      realOnly: true,
      code: `#include <stdio.h>

int main(void) {
    int counts[2] = {5, 7};
    int *p = counts;
    *p++;
    printf("counts[0] = %d, p now points at %d\\n", counts[0], *p);
    return 0;
}
`,
      hint: 'Does * or ++ bind first in *p++?',
      rootCause: 'Postfix ++ binds tighter than unary *, so *p++ means *(p++): it moves the POINTER to counts[1] and reads (and discards) counts[0]. gcc warns "value computed is not used".',
      fix: '(*p)++; increments the value that p points to.',
    },
    quiz: [
      { q: 'What is 1 << 2 + 1?', options: ['8', '5', '6', '3'], answer: 0, explain: '+ binds tighter: 1 << 3 = 8.' },
      { q: 'x = y = 7 is grouped as…', options: ['x = (y = 7)', '(x = y) = 7'], answer: 0, explain: 'Assignment is right-associative.' },
      { q: 'What does this print?', code: 'int counts[2] = {5, 7};\nint *p = counts;\nint v = *p++;\nprintf("%d %d\\n", v, *p);', options: ['5 7', '6 5', '6 7', '7 7'], answer: 0, explain: 'Postfix ++ binds tighter than *, so *p++ is *(p++): it reads counts[0] (5) and then moves p to counts[1] (7). Nothing is incremented in the array; "6" would need (*p)++.' },
      { q: 'How does C group `x & 1 == 0`?', options: ['x & (1 == 0), which is always 0', '(x & 1) == 0, true when x is even', '(x & 1) == 0, true when x is odd', 'It is a syntax error'], answer: 0, explain: '== binds tighter than &, so 1 == 0 is computed first (0) and x & 0 is always 0. gcc -Wall warns "suggest parentheses around comparison in operand of &". Write (x & 1) == 0.' },
    ],
    practical: { task: 'Run the program. What value does r4 have?', accept: ['0'], hint: 'flags & (4 == 4) = 6 & 1', explain: '6 & 1 = 0.' },
  }),

  L({
    id: 'm3-conversions', title: 'Implicit and explicit conversions (casts)',
    summary: 'When C changes a value\'s type for you, and how a cast changes it on purpose.',
    prerequisites: ['m3-overflow', 'm1-float'],
    intro: [
      'When values of different types meet, C converts them for you. This is **implicit conversion**. It happens in arithmetic (the usual arithmetic conversions), in assignment, and when passing arguments.',
      'A **cast**, `(type)expr`, converts on purpose. `(double)total / count` converts total BEFORE dividing, so the division is done in floating point.',
      'Rules to remember. Floating to integer uses **truncation toward zero**: (int)3.99 is 3 and (int)-3.99 is −3. Integer to a smaller unsigned integer keeps the low bits. A value that does not fit a SIGNED target gives an implementation-defined result. Between the double / float types, double to float may lose precision.',
    ],
    terms: [{ term: 'Cast', meaning: '(type)expression: an explicit conversion.' }, { term: 'Truncation toward zero', meaning: 'Dropping the fractional part: 3.99 → 3, −3.99 → −3.' }, { term: 'double / float', meaning: 'IEEE 754 binary64 / binary32 floating-point types (Module 1).' }],
    program: { realOnly: true, note: 'avg1 and avg2 differ only by where the conversion happens. Watch both in the Variables tab.', code: `#include <stdio.h>

int main(void) {
    int total = 7, count = 2;
    double avg1 = total / count;          // integer division happens FIRST
    double avg2 = (double)total / count;  // cast one operand: floating-point division
    int truncated = (int)3.99;            // conversion to int drops the fraction
    int negative = (int)-3.99;
    char c = 'A';
    int promoted = c + 1;                 // char promoted to int
    unsigned int u = 3000000000u;
    int s = (int)u;                       // out of range for int: implementation-defined result
    double d = 16777217;                  // exactly representable in double...
    float f = (float)d;                   // ...but not in float
    printf("%.1f %.1f %d %d %d %d %.1f\\n", avg1, avg2, truncated, negative, promoted, s, f);
    return 0;
}
` },
    internals: ['**Convert.** int → double uses the cvtsi2sd instruction. double → int uses cvttsd2si, "convert with truncation". Open the Registers / Asm tab on those lines.', '**Out of range.** GCC documents its implementation-defined choice for out-of-range signed conversion: the value is reduced modulo 2ᴺ, so 3000000000 becomes −1294967296.'],
    experiments: ['Change avg1 to use 1.0 * total / count.', 'Print (int)2.5 and (int)-2.5.'],
    debug: {
      brief: 'A price of 0.29 becomes 28 cents. Run it and look at the value of the multiplication.',
      realOnly: true,
      code: `#include <stdio.h>

int main(void) {
    double price = 0.29;
    int cents = (int)(price * 100);
    printf("%d cents (exact product %.17f)\\n", cents, price * 100);
    return 0;
}
`,
      hint: 'Is 0.29 stored exactly? What does the cast do to 28.999…?',
      rootCause: '0.29 has no exact binary representation, so price * 100 is 28.999999999999996. The cast truncates toward zero, giving 28.',
      fix: 'Round instead of truncating: (int)(price * 100 + 0.5) for positive values (or lround from <math.h>), or store money as integer cents from the start.',
    },
    quiz: [
      { q: 'double r = 7 / 2; What is r?', options: ['3.0', '3.5', '4.0', 'compile error'], answer: 0, explain: '7 / 2 is integer division (3); then 3 is converted to 3.0.' },
      { q: 'What does this print?', code: 'printf("%d %d\\n", (int)2.5, (int)-2.5);', options: ['2 -2', '3 -3', '2 -3', '3 -2'], answer: 0, explain: 'Conversion to int truncates toward zero: the fraction is simply dropped, for negative values too. "2 -3" is rounding DOWN (floor), and "3 -3" is rounding away from zero; a cast does neither.' },
      { q: 'What does this print?', code: 'int total = 7, count = 2;\ndouble avg = (double)(total / count);\nprintf("%.1f\\n", avg);', options: ['3.0', '3.5', '4.0', '3'], answer: 0, explain: 'The parentheses make the integer division happen first (7 / 2 = 3), and only then is 3 converted to 3.0. Cast an operand instead: (double)total / count gives 3.5.' },
      { q: 'With gcc on x86-64, `unsigned int u = 3000000000u; int s = (int)u;` What happens?', options: ['Implementation-defined result; gcc documents modulo 2³², giving −1294967296', 'Undefined behavior', 's saturates to INT_MAX (2147483647)', 'Compile error'], answer: 0, explain: 'Converting an out-of-range value to a SIGNED integer type is implementation-defined (not undefined), and gcc reduces it modulo 2³²: 3000000000 − 4294967296 = −1294967296. C never saturates integer conversions.' },
    ],
    practical: { task: 'What is (int)-3.99 ?', accept: ['-3'], hint: 'Truncation is toward zero.', explain: 'The fraction is dropped: −3.' },
  }),

  L({
    id: 'm3-goto', title: 'goto and the error-cleanup pattern',
    summary: 'The one place goto is widely used: unwinding resources on error.',
    prerequisites: ['m3-functions', 'm3-if'],
    intro: [
      '`goto label;` jumps to the **label** `label:` in the same function. Free jumping makes code hard to follow, so goto is avoided for loops and ordinary branching.',
      'Its one common use is **error cleanup**, especially in the Linux kernel. Each setup step acquires a **resource**: memory, a file, a lock. In the program, malloc / free stand for "acquire" and "release".',
      'When step N fails, the code jumps to a label that undoes steps N−1 … 1 in reverse order, like taking plates off a stack. **One exit path, so no resource is forgotten.**',
    ],
    terms: [{ term: 'Label', meaning: 'A name followed by a colon, name:, that marks a jump target inside a function.' }, { term: 'malloc / free', meaning: 'Request / release heap memory (Module 5). Here they stand for "acquire" and "release".' }, { term: 'Resource', meaning: 'Anything that must be released: memory, files, locks, devices.' }],
    program: { realOnly: true, note: 'Step into setup(2) and setup(3): watch execution jump to the cleanup labels and release exactly what was acquired.', code: `#include <stdio.h>
#include <stdlib.h>

// goto for error cleanup: one exit path that releases everything acquired so far
int setup(int fail_at) {
    int rc = -1;
    char *a = malloc(16);
    if (!a) goto out;
    char *b = fail_at == 2 ? NULL : malloc(16);   // fail_at simulates malloc failing
    if (!b) goto free_a;
    char *c = fail_at == 3 ? NULL : malloc(16);
    if (!c) goto free_b;
    printf("all three allocated\\n");
    rc = 0;
    free(c);
free_b:
    free(b);
free_a:
    free(a);
out:
    return rc;
}

int main(void) {
    printf("setup(0) = %d\\n", setup(0));
    printf("setup(2) = %d\\n", setup(2));
    printf("setup(3) = %d\\n", setup(3));
    return 0;
}
` },
    internals: ['**Compile.** goto compiles to a single unconditional jmp instruction, the same instruction that loops, break and continue use.', '**In the kernel.** Linux kernel probe() functions use exactly this pattern: err_free_irq:, err_unmap:, err_disable: … (Module 14).'],
    experiments: ['Add a fourth resource d and its cleanup label.', 'Look at the heap pointers in the Memory tab while stepping.'],
    debug: {
      brief: 'The program prints a garbage value. Run it in Real mode and look at value at the printf line.',
      realOnly: true,
      code: `#include <stdio.h>

int main(void) {
    int n = 0;
    if (n == 0) goto done;
    int value = 42;
done:
    printf("value = %d\\n", value);
    return 0;
}
`,
      hint: 'Which statements does the jump skip?',
      rootCause: 'The goto jumps over "int value = 42;", so value exists (its storage is in the frame) but was never initialized. Reading it is undefined behavior; the value is whatever was on the stack.',
      fix: 'Never jump over an initialization that is used later: declare and initialize value before the goto.',
    },
    quiz: [
      { q: 'In the cleanup pattern, labels are released in which order?', options: ['Reverse order of acquisition', 'Same order as acquisition', 'Any order'], answer: 0, explain: 'The last thing acquired is the first released, like a stack.' },
      { q: 'In the lesson program, setup(3) fails at the third allocation. Which frees run?', options: ['free(b) then free(a)', 'free(c), free(b), then free(a)', 'Only free(a)', 'None — it returns at once'], answer: 0, explain: 'goto free_b jumps past free(c) and then falls through the free_b: and free_a: labels, so b and a are released in reverse order. Labels are only jump targets: execution runs straight through them.' },
      { q: 'A goto jumps over `int value = 42;`, and the code after the label prints value. What happens in C?', options: ['It compiles, but value is uninitialized, so reading it is undefined behavior', 'It prints 42', 'It prints 0', 'It never compiles: C forbids jumping past a declaration'], answer: 0, explain: 'C (unlike C++) allows the jump, so the storage exists but the initialization never ran. The printed number is indeterminate, and gcc -O2 warns that value is used uninitialized.' },
      { q: 'Why does Linux kernel code use goto for error cleanup instead of deeply nested ifs?', options: ['There is one exit path, and each label releases exactly what was acquired before the failure', 'goto runs faster than return', 'C has no other way to call free', 'goto automatically frees memory'], answer: 0, explain: 'The labels are stacked in reverse order of acquisition, so jumping to the right one unwinds precisely the finished steps. goto does nothing automatic: the free calls are still written by hand.' },
    ],
    practical: { task: 'Run the program. What does setup(2) return?', accept: ['-1'], hint: 'rc stays −1 on the error path.', explain: 'It jumps to free_a with rc still −1.' },
  }),

  L({
    id: 'm3-linkage', title: 'Linkage: extern, static functions and one definition',
    summary: 'Which names other .c files can see, and how declarations differ from definitions.',
    prerequisites: ['m3-scope'],
    intro: [
      'A **declaration** says a name exists: `extern int counter;`, `int bump(void);`. A **definition** creates it: `int counter = 10;`, or a function with a body. **A name can be declared many times but defined only ONCE.** That is the One Definition Rule.',
      '**Linkage** decides whether the same name in different files means the same thing. A global variable or function has **external linkage** by default: other .c files can see it. `static` at file scope gives **internal linkage**: the name is private to its file.',
      'The keyword extern declares a variable without defining it. The definition is somewhere else: later in this file or in another file. Multi-file builds and the linker are covered in Module 4.',
    ],
    terms: [{ term: 'Linkage', meaning: 'Whether a name in different files refers to the same object (external), only within one file (internal), or not at all (none: locals).' }, { term: 'extern', meaning: 'Declares without defining.' }, { term: 'One Definition Rule', meaning: 'Each object or function with external linkage must be defined exactly once in the whole program.' }],
    program: { realOnly: true, note: 'shared_counter is used before its definition appears — the extern declaration makes that legal.', code: `#include <stdio.h>

extern int shared_counter;        // declaration: defined later (could be another .c file)
static int helper(int x);         // internal linkage: private to this file
int bump(void);                   // external linkage: other files could call it

int main(void) {
    bump();
    bump();
    printf("shared_counter = %d, helper(5) = %d\\n", shared_counter, helper(5));
    return 0;
}

int shared_counter = 10;          // the one definition

int bump(void) {
    shared_counter++;
    return shared_counter;
}

static int helper(int x) {
    return x * 2;
}
` },
    internals: ['**Compile.** Each .c file becomes an object file with a symbol table. It records shared_counter and bump as GLOBAL symbols and helper as LOCAL.', '**Inspect.** nm lists them (Module 4): T bump, t helper, D shared_counter. Upper case means global, lower case means local.'],
    experiments: ['Remove the extern line. What error does gcc give?', 'Make bump static and check it still works in this single file.'],
    debug: {
      brief: 'This does not compile. Read the error.',
      realOnly: true,
      code: `#include <stdio.h>

int limit = 10;

int main(void) {
    printf("%d\\n", limit);
    return 0;
}

int limit = 20;
`,
      hint: 'How many definitions of limit are there?',
      rootCause: 'limit is defined twice with initializers in the same file: "redefinition of \'limit\'". Across files the linker reports "multiple definition of \'limit\'".',
      fix: 'Keep one definition; use extern int limit; everywhere else (normally in a header).',
    },
    quiz: [
      { q: 'A function declared static at file scope can be called from…', options: ['only its own .c file', 'any .c file', 'only main'], answer: 0, explain: 'static gives internal linkage.' },
      { q: 'What does `extern int counter;` at file scope do?', options: ['Declares counter without creating storage; one definition must exist somewhere', 'Creates counter and sets it to 0', 'Makes counter private to this file', 'Gives every file its own copy of counter'], answer: 0, explain: 'extern only announces the name and type. If no file defines counter, the link fails with "undefined reference". Making a name private is what static does.' },
      { q: 'a.c and b.c both contain `int limit = 10;` at file scope and are linked into one program. What happens?', options: ['The linker reports a multiple definition of limit', 'Each file silently gets its own limit', 'The definition in the later file wins', 'The compiler merges them because the values are equal'], answer: 0, explain: 'Both are definitions with external linkage, which breaks the one-definition rule: ld says "multiple definition of `limit\'". Use extern in one file, or static in both if they really should be separate.' },
      { q: 'Which of these has NO linkage?', options: ['A local variable declared inside a function', 'A global int at file scope', 'A static global variable', 'A function without static'], answer: 0, explain: 'Locals cannot be referred to from anywhere else, so they have no linkage. A static global still has INTERNAL linkage (visible throughout its file); a plain global or function has external linkage.' },
    ],
    practical: { task: 'Run the program. What is shared_counter at the end?', accept: ['12'], hint: '10 plus two bumps.', explain: '10 + 1 + 1 = 12.' },
  }),

  L({
    id: 'm3-storage', title: 'auto, register, const, volatile and restrict',
    summary: 'Storage-class specifiers and type qualifiers: what each one promises.',
    prerequisites: ['m3-scope', 'm3-functions'],
    intro: [
      'A **storage-class specifier** describes how a variable is stored. `auto` is the default for local variables (the C meaning, not the C++/C23 type deduction). `register` is a hint to keep a variable in a CPU register. Compilers decide for themselves today, but you still may not take `&` of a register variable.',
      'A **type qualifier** adds a promise about access. `const` means "not modified through this name". `volatile` means "every read and write must really happen, in order", because something outside the normal flow may change or observe the value: a hardware register, a signal handler, or memory shared with a device.',
      '`restrict` on a pointer promises no **aliasing**: while the pointer lives, the object it points to is accessed only through that pointer. The compiler may then optimize as if there were no overlap.',
    ],
    terms: [{ term: 'Storage-class specifier', meaning: 'auto, register, static, extern (and _Thread_local).' }, { term: 'Type qualifier', meaning: 'const, volatile, restrict (and _Atomic).' }, { term: 'Aliasing', meaning: 'Two names or pointers referring to the same memory.' }],
    program: { realOnly: true, note: 'At -O0 every access happens anyway; volatile matters at -O2 and above, and for device registers (Module 14).', code: `#include <stdio.h>
#include <stddef.h>

// restrict: the caller promises dst and src never overlap, so the compiler may optimize
void add_arrays(int *restrict dst, const int *restrict src, size_t n) {
    for (size_t i = 0; i < n; i++)
        dst[i] += src[i];
}

int main(void) {
    auto int a = 1;                // 'auto' is the default for locals (C17 meaning)
    register int r = 2;            // a hint; you may NOT take &r
    const int limit = 3;           // read-only through this name
    volatile int status = 0;       // every access must really happen (hardware registers, signals)
    status = 1;
    status = 2;                    // with volatile, both stores are kept even at -O2
    int x[3] = {1, 2, 3}, y[3] = {10, 20, 30};
    add_arrays(x, y, 3);
    printf("%d %d %d %d | %d %d %d\\n", a, r, limit, status, x[0], x[1], x[2]);
    return 0;
}
` },
    internals: ['**Optimize.** Without volatile, an optimizing compiler may delete "status = 1;" because it is overwritten at once. That is correct for normal memory and wrong for a device register, where each write is a command.', '**Not a lock.** volatile does NOT make code thread-safe: it gives no atomicity and no ordering between CPUs. Use atomics and locks (Module 9).'],
    experiments: ['Look at the Registers / Asm tab on the status lines: each store is one mov instruction.', 'Try to modify limit and read the error.'],
    debug: {
      brief: 'This does not compile. Why?',
      realOnly: true,
      code: `#include <stdio.h>

int main(void) {
    register int counter = 5;
    int *p = &counter;
    printf("%d\\n", *p);
    return 0;
}
`,
      hint: 'What does register forbid?',
      rootCause: 'C does not allow taking the address of a register variable: "address of register variable \'counter\' requested".',
      fix: 'Remove register (compilers allocate registers better than hints anyway).',
    },
    quiz: [
      { q: 'Which qualifier is required for a memory-mapped hardware status register?', options: ['volatile', 'const', 'restrict', 'register'], answer: 0, explain: 'Every read must actually reach the device.' },
      { q: 'What happens when you compile this?', code: 'const int limit = 3;\nlimit = 4;', options: ['Compile error: assignment of read-only variable', 'limit becomes 4', 'It compiles with a warning and limit becomes 4', 'The program crashes at run time'], answer: 0, explain: 'const forbids modification through that name, and the compiler enforces it: gcc says "assignment of read-only variable \'limit\'". Nothing is left for run time.' },
      { q: 'status is a normal (non-volatile) int. At -O2, gcc sees `status = 1; status = 2;`. What may it do?', options: ['Delete the first store, because it is overwritten before anything reads it', 'Keep both stores, always', 'Report an error', 'Swap the two stores'], answer: 0, explain: 'For ordinary memory the first store has no visible effect, so removing it is a legal optimization. For a device register each write is a command, which is why such variables must be volatile.' },
      { q: 'Two threads both do `counter++` on a `volatile int counter`. Is that safe?', options: ['No — volatile gives no atomicity and no ordering between CPUs; use atomics or a lock', 'Yes, volatile makes every access atomic', 'Yes, but only on x86-64', 'Yes, if counter is also declared register'], answer: 0, explain: 'counter++ is a read, an add and a write; two threads can interleave them and lose increments even with volatile. volatile only stops the compiler from removing or merging accesses.' },
    ],
    practical: { task: 'Run the program. What value of status is printed?', accept: ['2'], hint: 'The last store wins.', explain: 'status was last assigned 2.' },
  }),

  L({
    id: 'm3-enum', title: 'Enumerations (enum)',
    summary: 'Named integer constants for states and options.',
    prerequisites: ['m3-switch'],
    intro: [
      '`enum port_state { PORT_DOWN, PORT_TESTING, PORT_UP };` creates named constants 0, 1, 2. Each name is an **enumerator**. You can assign values explicitly, and the next unassigned name counts on from the previous one.',
      'Enums make code readable: `if (st == PORT_UP)` instead of `if (st == 2)`. They also let gcc warn when a switch misses a case (-Wswitch, part of -Wall).',
      '**In C, an enum variable is just an integer.** Its **underlying type** here is int-sized, and nothing stops you from storing 7 in it.',
    ],
    terms: [{ term: 'Enumerator', meaning: 'One named constant inside an enum.' }, { term: 'Underlying type', meaning: 'The integer type the compiler uses for the enum (int-sized here).' }],
    program: { realOnly: true, note: 'gdb shows enum variables by NAME (PORT_UP) in the Variables tab, while the Memory tab shows the raw integer bytes.', code: `#include <stdio.h>

enum port_state { PORT_DOWN, PORT_TESTING, PORT_UP };          // 0, 1, 2
enum speed { SPEED_1G = 1000, SPEED_10G = 10000, SPEED_100G = 100000 };
enum color { RED = 1, GREEN, BLUE = 10, CYAN };                 // GREEN = 2, CYAN = 11

const char *state_name(enum port_state s) {
    switch (s) {
    case PORT_DOWN:    return "down";
    case PORT_TESTING: return "testing";
    case PORT_UP:      return "up";
    }
    return "?";
}

int main(void) {
    enum port_state st = PORT_UP;
    enum speed sp = SPEED_100G;
    printf("%d %s %d\\n", st, state_name(st), sp);
    printf("GREEN=%d CYAN=%d sizeof(enum color)=%zu\\n", GREEN, CYAN, sizeof(enum color));
    st = 7;                         // C allows this: an enum is an integer type
    printf("%s\\n", state_name(st));
    return 0;
}
` },
    internals: ['**Compile.** Enumerators are compile-time constants. Like #define, they take no memory, but they have scope, and gdb knows their names from the debug info.', '**In SONiC.** SONiC and SAI use enums everywhere, for example sai_packet_action_t (FORWARD, DROP, TRAP…) in Module 16.'],
    experiments: ['Add PORT_ERROR without a case in the switch and read the warning in Build & run.', 'Give PORT_DOWN the value 10. What are the others now?'],
    debug: {
      brief: 'A port in the TESTING state is reported as "?". Run it and read the compiler warning.',
      realOnly: true,
      code: `#include <stdio.h>

enum port_state { PORT_DOWN, PORT_TESTING, PORT_UP };

const char *state_name(enum port_state s) {
    switch (s) {
    case PORT_DOWN: return "down";
    case PORT_UP:   return "up";
    }
    return "?";
}

int main(void) {
    printf("%s\\n", state_name(PORT_TESTING));
    return 0;
}
`,
      hint: 'Is every enumerator handled?',
      rootCause: 'The switch has no case for PORT_TESTING. gcc -Wall warns: enumeration value \'PORT_TESTING\' not handled in switch.',
      fix: 'Add case PORT_TESTING: return "testing";',
    },
    quiz: [
      { q: 'enum { A = 5, B, C = 1, D }; What is D?', options: ['2', '7', '4', '1'], answer: 0, explain: 'D follows C = 1, so D = 2.' },
      { q: 'What does this print?', code: 'enum { X, Y = 4, Z };\nprintf("%d %d\\n", X, Z);', options: ['0 5', '1 5', '0 2', '0 3'], answer: 0, explain: 'The first enumerator is 0 unless given a value, and each unassigned one is the previous value + 1: Z follows Y = 4, so Z = 5. Its position in the list (2) does not matter.' },
      { q: 'enum port_state has PORT_DOWN, PORT_TESTING, PORT_UP (0–2). Code does `enum port_state st = PORT_UP; st = 7;`. What happens in C?', options: ['It compiles and st simply holds 7', 'Compile error: 7 is not an enumerator', 'The value is clamped to 2', 'The program stops with a run-time error'], answer: 0, explain: 'In C an enum variable is an ordinary integer, and gcc -Wall -Wextra does not even warn here. Your code (for example the switch default) must handle unexpected values.' },
      { q: 'With gcc on x86-64, what is sizeof(enum color) for `enum color { RED = 1, GREEN, BLUE = 10, CYAN };`?', options: ['4', '1', '8', '4 × the number of enumerators'], answer: 0, explain: 'The enum is stored as an int-sized integer, whatever the number of names. The enumerators themselves are constants and take no memory in the variable.' },
    ],
    practical: { task: 'Run the program. What is the value of CYAN?', accept: ['11'], hint: 'BLUE = 10.', explain: 'CYAN follows BLUE: 11.' },
  }),

  L({
    id: 'm3-typedef', title: 'typedef: naming types',
    summary: 'Readable aliases for integers, structs and function pointers.',
    prerequisites: ['m3-fixedwidth'],
    intro: [
      '`typedef existing_type new_name;` creates an **alias**: a second name for a type. **It does not create a new type.** `ipv4_addr_t` and `uint32_t` are interchangeable, but the alias documents intent.',
      'Common uses: naming a struct, so you can write `mac_addr_t m;` instead of `struct mac_addr m;`, and naming complicated types such as a **function pointer**: `typedef int (*binop_t)(int, int);`.',
      'Convention: many projects end typedef names with `_t`. POSIX reserves that suffix for itself, so some large codebases avoid it. The Linux kernel style discourages typedefs for structs.',
    ],
    terms: [{ term: 'Alias', meaning: 'A second name for the same type.' }, { term: 'Function pointer', meaning: 'A variable holding the address of a function (Module 7).' }],
    program: { realOnly: true, note: 'gdb shows each variable with its typedef name; sizeof shows that nothing changed underneath.', code: `#include <stdio.h>
#include <stdint.h>

typedef uint32_t ipv4_addr_t;                   // a new NAME for an existing type
typedef unsigned char byte;
typedef struct { byte octet[6]; } mac_addr_t;   // name an anonymous struct
typedef int (*binop_t)(int, int);               // name a function-pointer type

int add(int a, int b) { return a + b; }

int main(void) {
    ipv4_addr_t gw = 0x0A000001;
    mac_addr_t m = { { 0x02, 0x00, 0x00, 0xaa, 0xbb, 0xcc } };
    binop_t op = add;
    printf("gw=0x%08x mac=%02x:%02x:..:%02x sizes %zu %zu result %d\\n",
           gw, m.octet[0], m.octet[1], m.octet[5], sizeof(ipv4_addr_t), sizeof(mac_addr_t), op(2, 3));
    return 0;
}
` },
    internals: ['**Compile.** typedef exists only at compile time and in the debug info. The machine code is identical with or without it.'],
    experiments: ['Look at op in the Variables tab: it holds the address of add, which lies in the .text section.', 'Add typedef enum { OFF, ON } switch_t;'],
    debug: {
      brief: 'The programmer thinks a and b are both pointers. Run it and read the warning.',
      realOnly: true,
      code: `#include <stdio.h>

int main(void) {
    int x = 1, y = 2;
    int* a, b;
    a = &x;
    b = &y;
    printf("%d\\n", *a);
    return 0;
}
`,
      hint: 'Which name does the * belong to?',
      rootCause: 'In "int* a, b;" the * belongs to a only: b is a plain int. Storing &y in it converts a pointer to an int (gcc warns: assignment to \'int\' from \'int *\' makes integer from pointer without a cast).',
      fix: 'Write int *a, *b; or use a typedef: typedef int *int_ptr; int_ptr a, b;',
    },
    quiz: [
      { q: 'Does typedef create a new, incompatible type?', options: ['No, it creates an alias', 'Yes'], answer: 0, explain: 'The aliased types are the same type.' },
      { q: 'In `int* a, b;`, what is the type of b?', options: ['int', 'int *', 'int **', 'It does not compile'], answer: 0, explain: 'The * belongs to the declarator a, not to the type int, so only a is a pointer. Write int *a, *b; to get two pointers.' },
      { q: 'After `typedef int *int_ptr; int_ptr a, b;`, what are a and b?', options: ['Both int *', 'a is int * and b is int', 'Both int', 'Both int **'], answer: 0, explain: 'Unlike the `int* a, b;` trap, the typedef names the complete pointer type, so every name declared with int_ptr is a pointer.' },
      { q: 'What is binop_t after `typedef int (*binop_t)(int, int);`?', options: ['A pointer to a function taking two ints and returning int', 'A function returning a pointer to int', 'A pointer to an array of two ints', 'A pointer to int'], answer: 0, explain: 'The parentheses bind * to the name first, so binop_t is a pointer; the (int, int) after it makes it a pointer to a function. Without them, `int *binop_t(int, int)` would declare a function returning int *.' },
    ],
    practical: { task: 'Run the program. What is sizeof(mac_addr_t)?', accept: ['6'], hint: 'Six bytes, no padding is needed for a byte array.', explain: '6 unsigned chars = 6 bytes.' },
  }),

  L({
    id: 'm3-struct', title: 'Structures, member access and memory alignment',
    summary: 'Grouping fields, the . and -> operators, and padding you can see in real memory.',
    prerequisites: ['m3-arrays', 'm3-callstack'],
    intro: [
      'A **structure** groups named fields of different types into one object: `struct packet_stats { char name[8]; int rx; int tx; };`. Each part is a member / field with its own name and type.',
      'Use `.` on a struct (`eth0.rx`) and `->` through a pointer (`s->rx`, which means `(*s).rx`). Structs can be copied with `=` and passed to functions. **A struct is passed by value, as a copy, unless you pass a pointer.**',
      'The CPU reads data fastest at addresses that are a multiple of its size. This is **alignment**. To keep each member aligned, the compiler inserts unused **padding** bytes, so a struct can be larger than the sum of its members. Ordering members from largest to smallest often removes padding.',
    ],
    terms: [{ term: 'Member / field', meaning: 'A named part of a struct.' }, { term: '. and ->', meaning: 'Member access on an object / through a pointer.' }, { term: 'Alignment', meaning: 'The address multiple a type must start at (double: 8 on x86-64).' }, { term: 'Padding', meaning: 'Unused bytes inserted to satisfy alignment.' }, { term: 'offsetof(type, member)', meaning: '<stddef.h> macro: byte offset of a member inside a struct.' }],
    program: { realOnly: true, note: 'Real memory: in the Memory tab, eth0\'s raw bytes show name, rx and tx side by side. Step into count_rx and watch s point at eth0.', code: `#include <stdio.h>
#include <stddef.h>

struct packet_stats {
    char  name[8];
    int   rx;
    int   tx;
};

struct padded   { char a; double b; char c; };   // members in a wasteful order
struct reordered { double b; char a; char c; };  // same members, largest first

void count_rx(struct packet_stats *s) {          // pointer: modifies the caller's struct
    s->rx++;                                      // s->rx is (*s).rx
}

int main(void) {
    struct packet_stats eth0 = { "eth0", 10, 4 };
    struct packet_stats copy = eth0;              // structs can be copied with =
    count_rx(&eth0);
    count_rx(&eth0);
    printf("%s rx=%d tx=%d | copy rx=%d\\n", eth0.name, eth0.rx, eth0.tx, copy.rx);
    printf("sizeof stats=%zu padded=%zu reordered=%zu\\n",
           sizeof(struct packet_stats), sizeof(struct padded), sizeof(struct reordered));
    printf("offsets in padded: a=%zu b=%zu c=%zu\\n",
           offsetof(struct padded, a), offsetof(struct padded, b), offsetof(struct padded, c));
    return 0;
}
` },
    internals: ['**Layout.** struct padded: a at offset 0, 7 padding bytes, b at 8, c at 16, then 7 tail padding bytes so that in an array every element\'s b stays 8-byte aligned: 24 bytes. reordered: b at 0, a at 8, c at 9, 6 bytes padding = 16.', '**Packing.** Packed structures (__attribute__((packed))) remove padding for wire formats, at the cost of slower or even faulting unaligned access on some CPUs (Module 7).', '**Copy.** Copying a struct compiles to plain memory moves: mov instructions, or a memcpy call for large structs.'],
    experiments: ['Reorder struct padded yourself and predict sizeof before running.', 'Pass eth0 by value to a function that increments rx. Does the caller see the change?'],
    debug: {
      brief: 'This does not compile. Read the error.',
      realOnly: true,
      code: `#include <stdio.h>

struct point { int x, y; };

int main(void) {
    struct point a = {1, 2}, b = {1, 2};
    if (a == b) printf("same\\n");
    return 0;
}
`,
      hint: 'Which operators work on whole structs?',
      rootCause: 'C has no == for structs ("invalid operands to binary =="). Padding bytes could differ even when all members are equal, so even memcmp is unreliable for padded structs.',
      fix: 'Compare members: if (a.x == b.x && a.y == b.y).',
    },
    quiz: [
      { q: 'struct { char c; int i; } — sizeof on x86-64?', options: ['8', '5', '4', '6'], answer: 0, explain: 'c at 0, 3 padding bytes, i at 4: 8 bytes.' },
      { q: 'p->x is the same as…', options: ['(*p).x', '*p.x', '&p.x', 'p.x'], answer: 0, explain: '-> dereferences and then selects the member. *p.x would mean *(p.x).' },
      { q: 'What does this print?', code: 'struct s { int rx; };\nvoid inc(struct s v) { v.rx++; }\n/* in main: */\nstruct s a = {10};\ninc(a);\nprintf("%d\\n", a.rx);', options: ['10', '11', '0', 'It does not compile'], answer: 0, explain: 'A struct is passed by VALUE: inc changes its own copy v, and a is untouched. Passing a pointer (struct s *v and v->rx++) would change the caller\'s struct.' },
      { q: 'On x86-64, what is sizeof(struct { char a; short s; int i; })?', options: ['8', '7', '12', '6'], answer: 0, explain: 'a at offset 0, 1 padding byte so the short is 2-aligned (offset 2), then i at offset 4 (already 4-aligned): 8 bytes total. 7 ignores padding; 12 would pad every member to 4.' },
    ],
    practical: { task: 'Run the program. What is sizeof(struct padded)?', accept: ['24'], hint: 'Read the second output line.', explain: '1 + 7 padding + 8 + 1 + 7 tail padding = 24.' },
    revisitedIn: ['m3-union'],
  }),

  L({
    id: 'm3-union', title: 'Unions and tagged unions',
    summary: 'Several members sharing the same bytes.',
    prerequisites: ['m3-struct', 'm1-endian'],
    intro: [
      'A **union** looks like a struct, but all its members start at the SAME address and share the same bytes: one box with several labels. Its size is the size of its largest member, plus padding.',
      'Two uses. First, viewing the same bytes in different ways, such as a 32-bit register as 4 bytes. This is **type punning**. Second, saving memory when only one of several alternatives is in use at a time.',
      'A **tagged union** pairs the union with an enum tag that records which member is currently valid. **C does not check the tag: you must.**',
    ],
    terms: [{ term: 'Union', meaning: 'A type whose members overlap in memory.' }, { term: 'Tagged union', meaning: 'A struct holding a tag plus a union; the tag says which member is valid.' }, { term: 'Type punning', meaning: 'Reading bytes written as one type through another type. Allowed through a union in C (not in C++).' }],
    program: { realOnly: true, note: 'Memory tab: r.word and r.bytes are the same 4 bytes. Little-endian x86-64 puts 0x44 at the lowest address.', code: `#include <stdio.h>
#include <stdint.h>

union reg32 {
    uint32_t word;
    uint8_t  bytes[4];
};

struct value {                     // a "tagged union": the tag says which member is valid
    enum { V_INT, V_STR } kind;
    union { int i; const char *s; } as;
};

void show(struct value v) {
    if (v.kind == V_INT) printf("int %d\\n", v.as.i);
    else                 printf("str %s\\n", v.as.s);
}

int main(void) {
    union reg32 r;
    r.word = 0x11223344;
    printf("sizeof=%zu bytes: %02x %02x %02x %02x\\n", sizeof r, r.bytes[0], r.bytes[1], r.bytes[2], r.bytes[3]);
    r.bytes[0] = 0xff;             // writing one member changes the shared bytes
    printf("word now 0x%08x\\n", r.word);
    struct value a = { V_INT, { .i = 42 } };
    struct value b = { V_STR, { .s = "eth0" } };
    show(a);
    show(b);
    return 0;
}
` },
    internals: ['**Byte order.** The byte order you see in r.bytes is the CPU\'s endianness (Module 1). The same code on a big-endian CPU prints 11 22 33 44.', '**In the kernel.** Netlink attributes and many protocol parsers use tagged unions. The kernel\'s sk_buff contains several unions (Module 13).'],
    experiments: ['Write r.bytes[3] = 0 and predict r.word.', 'Add a double member to the inner union and check sizeof(struct value).'],
    debug: {
      brief: 'This crashes with a signal. Run it in Real mode and read the call stack at the crash.',
      realOnly: true,
      code: `#include <stdio.h>

struct value {
    enum { V_INT, V_STR } kind;
    union { int i; const char *s; } as;
};

int main(void) {
    struct value v;
    v.kind = V_STR;          // tag says "string"...
    v.as.i = 42;             // ...but an int was stored
    printf("%s\\n", v.as.s);
    return 0;
}
`,
      hint: 'What does as.s contain after as.i = 42?',
      rootCause: 'The tag and the stored member disagree. as.s reinterprets the bytes as a pointer (42 in the low bytes, leftover stack bytes above), and printf dereferences that invalid address inside the C library → SIGSEGV.',
      fix: 'Always set the tag and the matching member together, and check the tag before reading.',
    },
    quiz: [
      { q: 'union { char c; int i; double d; } has sizeof…', options: ['8', '13', '16', '4'], answer: 0, explain: 'The largest member (double) is 8 bytes.' },
      { q: 'On x86-64, what is r.word after this?', code: 'union reg32 { uint32_t word; uint8_t bytes[4]; } r;\nr.word = 0x11223344;\nr.bytes[3] = 0;', options: ['0x00223344', '0x11223300', '0x11220044', '0x11223344'], answer: 0, explain: 'On little-endian x86-64 bytes[0] holds the LEAST significant byte (0x44), so bytes[3] holds the most significant one (0x11). Zeroing it gives 0x00223344; 0x11223300 assumes big-endian.' },
      { q: 'Why does a tagged union need its enum tag?', options: ['C does not remember which member was last written, so the tag records which one is valid', 'The compiler refuses to compile a union without an enum', 'The tag makes the union smaller', 'The tag makes C check every member access'], answer: 0, explain: 'All members share the same bytes and C performs no check at all when you read one. The tag is a convention your code must set and test itself — C enforces nothing.' },
      { q: 'On x86-64, what is sizeof(struct value)?', code: 'struct value {\n    enum { V_INT, V_STR } kind;\n    union { int i; const char *s; } as;\n};', options: ['16', '12', '8', '24'], answer: 0, explain: 'kind is 4 bytes, then 4 padding bytes so the union (8 bytes, because of the pointer) is 8-aligned: 4 + 4 + 8 = 16. 12 forgets the padding; 24 would mean storing int and pointer side by side like a struct.' },
    ],
    practical: { task: 'Run the program. What is r.word after r.bytes[0] = 0xff? (hex)', accept: ['0x112233ff', '112233ff'], hint: 'bytes[0] is the least significant byte on x86-64.', explain: 'The low byte 0x44 becomes 0xff: 0x112233ff.' },
  }),

  L({
    id: 'm3-bitfields', title: 'Bit fields',
    summary: 'Struct members measured in bits, and why protocol code often avoids them.',
    prerequisites: ['m3-struct', 'm1-bitmask'],
    intro: [
      'A **bit field** is a struct member with an explicit width in bits: `unsigned vid : 12;`. The compiler packs neighbouring bit fields into one **storage unit** and writes the shifting and masking for you.',
      'A value that does not fit is cut to the field\'s width. For unsigned fields that means modulo 2ⁿ: 9 in a 3-bit field is stored as 1.',
      'The ORDER of bit fields inside the storage unit, and the unit size, are implementation-defined. That makes bit fields fine for in-memory flags but risky for wire formats and hardware registers, where exact bit positions matter. **Portable code uses shifts and masks.**',
    ],
    terms: [{ term: 'Bit field', meaning: 'A struct member with a width in bits.' }, { term: 'Storage unit', meaning: 'The underlying integer the compiler packs bit fields into.' }],
    program: { realOnly: true, note: 'The Memory tab shows t\'s raw bytes: on x86-64 gcc, vid occupies the LOW 12 bits, so the bytes read 64 a0 00 00.', code: `#include <stdio.h>
#include <stdint.h>

struct vlan_tci {                  // 16 bits described field by field
    unsigned vid : 12;
    unsigned dei : 1;
    unsigned pcp : 3;
};

struct flags {
    unsigned up      : 1;
    unsigned promisc : 1;
    unsigned mtu_idx : 3;
};

int main(void) {
    struct vlan_tci t = { .vid = 100, .dei = 0, .pcp = 5 };
    printf("vid=%u dei=%u pcp=%u sizeof=%zu\\n", t.vid, t.dei, t.pcp, sizeof t);
    struct flags f = {0};
    f.up = 1;
    f.mtu_idx = 9;                 // 9 does not fit in 3 bits: stored as 9 % 8 = 1
    printf("up=%u promisc=%u mtu_idx=%u sizeof=%zu\\n", f.up, f.promisc, f.mtu_idx, sizeof f);
    uint16_t manual = (uint16_t)((5u << 13) | (0u << 12) | 100u);   // portable way for wire formats
    printf("manual TCI = 0x%04x\\n", manual);
    return 0;
}
` },
    internals: ['**Extract.** Reading t.pcp compiles to a load, a shift and an AND: exactly the field extraction from Module 1. You can see it in the Registers / Asm tab.', '**Size.** sizeof is 4 because gcc uses the declared type, unsigned int, as the storage unit.'],
    experiments: ['Change vid\'s type to uint16_t and check sizeof.', 'Compare the raw bytes of t with the value of manual.'],
    debug: {
      brief: 'VLAN 4096 shows up as VLAN 0. Run it and read the warning.',
      realOnly: true,
      code: `#include <stdio.h>

struct tag { unsigned vid : 12; };

int main(void) {
    struct tag t;
    t.vid = 4096;
    printf("vid = %u\\n", t.vid);
    return 0;
}
`,
      hint: 'What is the largest value of a 12-bit unsigned field?',
      rootCause: '12 bits hold 0…4095. 4096 mod 4096 = 0. gcc warns: unsigned conversion … changes value from 4096 to 0 (-Woverflow).',
      fix: 'Validate the range before storing (valid VLAN IDs are 1–4094).',
    },
    quiz: [
      { q: 'Is the bit order of bit fields fixed by the C standard?', options: ['No — it is implementation-defined', 'Yes, always LSB first'], answer: 0, explain: 'That is why wire formats use shifts and masks.' },
      { q: 'What does this print?', code: 'struct nib { unsigned v : 4; };\nstruct nib t = {0};\nunsigned n = 20;\nt.v = n;\nprintf("%u\\n", t.v);', options: ['4', '20', '15', '0'], answer: 0, explain: 'A 4-bit unsigned field holds 0…15, and a value that does not fit is reduced modulo 2⁴: 20 mod 16 = 4. It does not saturate at 15.' },
      { q: 'With gcc on x86-64, what is sizeof(struct flags) for `struct flags { unsigned up : 1; unsigned promisc : 1; unsigned mtu_idx : 3; };`?', options: ['4', '1', '5', '3'], answer: 0, explain: 'The 5 bits are packed together, but gcc uses the declared type (unsigned int, 4 bytes) as the storage unit, so sizeof is 4 — not 1, and not one byte per field.' },
      { q: 'What happens with `unsigned *p = &t.vid;` when vid is a bit field?', options: ['Compile error: you cannot take the address of a bit field', 'p points to the byte that holds vid', 'p points to the start of t', 'It compiles with only a warning'], answer: 0, explain: 'A bit field can start in the middle of a byte, and addresses only name whole bytes, so C forbids &. gcc says "cannot take address of bit-field \'vid\'".' },
    ],
    practical: { task: 'Run the program. What value does mtu_idx print?', accept: ['1'], hint: '9 in 3 bits.', explain: '9 mod 8 = 1.' },
  }),

  L({
    id: 'm3-ub', title: 'Undefined, unspecified and implementation-defined behavior',
    summary: 'The three kinds of "it depends" in C, and how sanitizers catch the dangerous one.',
    prerequisites: ['m3-overflow', 'm3-arrays'],
    intro: [
      '**Implementation-defined**: the compiler must pick a behavior and DOCUMENT it. Examples: the size of long, right-shifting a negative number, whether plain char is signed.',
      '**Unspecified**: one of several allowed outcomes, not necessarily documented and possibly different each time. Example: the order in which the operands of + are evaluated.',
      '**Undefined behavior (UB)**: the standard places NO requirements. Examples: signed overflow, out-of-bounds access, using an uninitialized variable, dereferencing NULL, use-after-free. The program may seem to work, crash, or be "optimized" into something surprising. The result can change with the compiler version or flags.',
      'A **sanitizer** catches UB at run time. Tick "ASan+UBSan" in the toolbar to compile with `-fsanitize=address,undefined`, and the errors are reported as they happen.',
    ],
    terms: [{ term: 'Sanitizer', meaning: 'A compiler feature that adds run-time checks: AddressSanitizer (memory errors) and UndefinedBehaviorSanitizer (UB such as overflow).' }, { term: '-fsanitize=address,undefined', meaning: 'The gcc/clang flags that enable them. Tick "ASan+UBSan" in the toolbar.' }],
    program: { realOnly: true, note: 'Run normally first: it "works" and prints wrong values silently. Then tick ASan+UBSan, re-run, and open the Build & run tab to read the reports.', code: `#include <stdio.h>
#include <limits.h>

int main(void) {
    // implementation-defined: the compiler documents the result
    printf("sizeof(long)=%zu, -7 >> 1 = %d, char is %s\\n", sizeof(long), -7 >> 1, (char)-1 < 0 ? "signed" : "unsigned");

    // unspecified: one of several results, not necessarily documented
    int dummy = printf("A") + printf("B");   // the order of the two calls is unspecified
    printf(" (%d)\\n", dummy);

    // undefined: no requirements at all. Run with ASan+UBSan to catch these.
    int a[4] = {1, 2, 3, 4};
    int idx = 4;
    int m = INT_MAX;
    m = m + 1;                               // signed overflow
    printf("%d %d\\n", a[idx], m);            // out-of-bounds read
    return 0;
}
` },
    internals: ['**Instrument.** Sanitizers add checks to the code. UBSan puts overflow and bounds checks around operations. ASan surrounds objects with poisoned "red zones" and checks every memory access against a shadow map.', '**Cost.** The checks slow the program down (ASan ~2×), so sanitizers are used in testing.', '**Optimize.** Compilers use UB to optimize: because signed overflow "cannot happen", gcc -O2 may turn `x + 1 > x` into `1`.'],
    experiments: ['Run with and without ASan+UBSan and compare the outputs.', 'Change idx to 3 and confirm the bounds report disappears.'],
    debug: {
      brief: 'The sum is sometimes wrong. Run with ASan+UBSan ticked and read the report in Build & run.',
      realOnly: true,
      code: `#include <stdio.h>

int main(void) {
    int data[4] = {1, 2, 3, 4};
    int sum = 0;
    for (int i = 0; i <= 4; i++) {
        sum += data[i];
    }
    printf("sum = %d\\n", sum);
    return 0;
}
`,
      hint: 'What does the sanitizer say about index 4?',
      rootCause: 'The loop reads data[4], one past the end: undefined behavior. UBSan reports "index 4 out of bounds for type \'int [4]\'" with the line number; without sanitizers the program silently adds whatever is in the next stack slot.',
      fix: 'Use i < 4.',
    },
    quiz: [
      { q: 'The size of long is…', options: ['implementation-defined', 'undefined', 'unspecified', 'always 8'], answer: 0, explain: 'Each platform documents it (8 on 64-bit Linux, 4 on 64-bit Windows).' },
      { q: 'Reading an array one element past its end is…', options: ['undefined behavior', 'implementation-defined', 'unspecified'], answer: 0, explain: 'There are no requirements at all.' },
      { q: 'What is guaranteed about this line?', code: 'int d = printf("A") + printf("B");', options: ['d is 2, but whether AB or BA is printed is unspecified', 'It always prints AB', 'It is undefined behavior', 'It always prints BA'], answer: 0, explain: 'Each printf returns 1 and the sum is 2, but the order in which the operands of + are evaluated is unspecified. That is an allowed choice between outcomes, not undefined behavior.' },
      { q: 'gcc -O2 may compile `if (x + 1 > x)` (x is an int) as if it were always true. Why is that allowed?', options: ['Signed overflow is undefined behavior, so the compiler may assume x + 1 never overflows', 'It is a gcc bug', 'int arithmetic always saturates at INT_MAX', 'Because x + 1 is computed as unsigned'], answer: 0, explain: 'If overflow cannot happen, x + 1 is always greater than x. When x == INT_MAX the program has UB anyway, so the "wrong" answer breaks no rule.' },
    ],
    practical: { task: 'Signed integer overflow is which kind of behavior? (undefined / unspecified / implementation-defined)', accept: ['undefined', 'undefined behavior', 'ub'], hint: 'The program has no guarantees at all.', explain: 'Signed overflow is undefined behavior; unsigned wrap-around is well-defined.' },
  }),

  L({
    id: 'm3-standards', title: 'C standards: C89 → C99 → C11 → C17 → C23',
    summary: 'What each standard added, and how code can check which one it is compiled with.',
    prerequisites: ['m3-ub'],
    intro: [
      '**C89/C90**: the first ISO standard. **C99**: // comments, declarations anywhere (including in for), `<stdint.h>`, `bool` via `<stdbool.h>`, designated initializers (`.vid = 100`), variable-length arrays. **C11**: `_Static_assert`, `_Alignas`/`_Alignof`, anonymous structs/unions, threads and `<stdatomic.h>`.',
      '**C17**: a bug-fix release of C11, and the default for this course (`-std=c17`). **C23**: `bool`/`true`/`false`/`nullptr` as keywords, `static_assert` without a header, binary literals `0b…`, `typeof`, attributes `[[…]]`, and two\'s complement required.',
      'The predefined macro __STDC_VERSION__ tells code which standard the compiler is using, so it can enable features with `#if`. Its value is the year and month of the standard: 201710L for C17.',
    ],
    terms: [{ term: '-std=c17', meaning: 'The gcc flag that selects the language standard. Change it with the toolbar menu in Real mode.' }, { term: '__STDC_VERSION__', meaning: 'A long constant: 199901L (C99), 201112L (C11), 201710L (C17), 202311L (C23).' }],
    program: { realOnly: true, note: 'Use the standard selector in the toolbar (c99, c11, c17, c2x) and re-run. With gcc 12, -std=c2x reports the provisional value 202000L, because C23 was not final when gcc 12 was released.', code: `#include <stdio.h>

int main(void) {
#ifdef __STDC_VERSION__
    printf("__STDC_VERSION__ = %ldL\\n", (long)__STDC_VERSION__);
#endif
#if __STDC_VERSION__ >= 201112L
    _Static_assert(sizeof(int) >= 4, "need 32-bit int");   // C11
    printf("C11 or later: _Static_assert, _Alignof, anonymous structs, <stdatomic.h>\\n");
#endif
#if __STDC_VERSION__ >= 199901L
    for (int i = 0; i < 1; i++)                             // C99: declarations in for
        printf("C99 or later: // comments, for-loop declarations, <stdint.h>, bool\\n");
#endif
    return 0;
}
` },
    internals: ['**Dialects.** GNU dialects (gnu11, gnu17) add GCC extensions on top of the ISO standard.', '**In the kernel.** The Linux kernel moved from gnu89 to gnu11 in 2022 (Linux 5.18).'],
    experiments: ['Run under c99, c11, c17 and c2x and compare the first line.', 'Add #include <stdbool.h> and use bool.'],
    debug: {
      brief: 'This compile-time check fails. Read the error and explain what it protects against.',
      realOnly: true,
      code: `#include <stdio.h>

_Static_assert(sizeof(long) == 4, "this code assumes a 32-bit long");

int main(void) {
    printf("ok\\n");
    return 0;
}
`,
      hint: 'How big is long on 64-bit Linux?',
      rootCause: 'long is 8 bytes on x86-64 Linux (LP64), so the assertion fails at compile time: "static assertion failed: this code assumes a 32-bit long". The check did its job: it stopped non-portable code from compiling.',
      fix: 'Use int32_t when exactly 32 bits are needed.',
    },
    quiz: [
      { q: 'Which standard introduced <stdint.h>?', options: ['C99', 'C89', 'C11', 'C23'], answer: 0, explain: 'C99 added the fixed-width types.' },
      { q: 'With gcc -std=c17, what value does __STDC_VERSION__ have?', options: ['201710L', '201112L', '201700L', '17L'], answer: 0, explain: 'The value is the year and month of the standard: C17 is 201710L. 201112L is C11.' },
      { q: 'Which standard added _Static_assert?', options: ['C11', 'C99', 'C89', 'C23'], answer: 0, explain: 'C11 added _Static_assert (with a static_assert macro in <assert.h>). C23 made static_assert a keyword, so no header is needed there.' },
      { q: 'Compiling `bool ok = true;` with -std=c17 and no #include gives "unknown type name \'bool\'". Why?', options: ['In C17 bool and true come from <stdbool.h>; they only became keywords in C23', 'bool does not exist in C at all', 'C17 spells it boolean', 'bool requires -std=gnu17'], answer: 0, explain: 'C99 added the _Bool type, and <stdbool.h> defines bool, true and false as macros. C23 made them real keywords, so no header is needed there.' },
    ],
    practical: { task: 'Select c11 in the toolbar and re-run. What number does __STDC_VERSION__ show (without the L)?', accept: ['201112', '201112l'], hint: 'C11 was published in 2011.', explain: '201112L — year and month of the standard.' },
  }),
];
