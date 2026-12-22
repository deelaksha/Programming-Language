import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 7, status: 'ready' });

// m7-variadic in two parts: a generic interface (void *, element size, callback), then a variadic
// interface (<stdarg.h>). Both programs need callbacks or stdarg.h, which the simulator does not run.
export const parts: Lesson[] = [
  L({
    id: 'm7-variadic.1', title: 'Generic interface',
    summary: 'A generic function handles any element type. It takes a void * to the data, the size of one element, and a callback that knows the real type.',
    prerequisites: ['m7-funcptr', 'm3-printf', 'm3-conversions'],
    intro: [
      'C has no templates, yet qsort sorts arrays of any type. It does this with a **generic interface**: the function receives a void * to the first element, the number of elements, the **element size** in bytes, and a **callback** that compares two elements. qsort\'s declaration is exactly that: `void qsort(void *base, size_t n, size_t size, int (*cmp)(const void *, const void *));`.',
      'Inside, the generic code is a courier: it never opens an element. It only steps through memory, `size` bytes at a time, and hands pointers to the callback. **Only the callback knows the real type**: it converts the pointers back and reads the values. So the same function can find the largest MTU in an int array and the alphabetically last name in an array of strings.',
      'The price is type checking. The compiler cannot verify that the callback matches the array or that `size` is right, because a `void *` carries no type. Pass the wrong pair and the program still compiles.',
    ],
    terms: [
      { term: 'Generic interface', meaning: 'A function that works on data of any type, usually through void *, an element size and callbacks.' },
      { term: 'void *', meaning: 'A pointer to memory of unknown type. Any object pointer converts to and from it without a cast; you cannot dereference it or do arithmetic on it in standard C.' },
      { term: 'Element size', meaning: 'The number of bytes one element occupies, passed as sizeof arr[0], so the generic code knows how far apart elements are.' },
      { term: 'Callback', meaning: 'A function passed by pointer to another function, which calls it when it needs type-specific work done.' },
    ],
    program: { realOnly: true, note: 'find_max never mentions int or char *. Step into it for the mtus array and watch p + i * size advance by 4 bytes; for the names array it advances by 8 (the size of a pointer on x86-64). Only cmp_int and cmp_str know the real types.', code: `#include <stdio.h>
#include <string.h>

// Generic: any element type, through void *, the element size and a compare callback
static const void *find_max(const void *base, size_t n, size_t size,
                            int (*cmp)(const void *, const void *)) {
    const char *p = base;                // char * so that + counts bytes
    const char *best = p;
    for (size_t i = 1; i < n; i++)
        if (cmp(p + i * size, best) > 0)
            best = p + i * size;
    return best;
}
static int cmp_int(const void *a, const void *b) {
    int x = *(const int *)a, y = *(const int *)b;
    return (x > y) - (x < y);
}
static int cmp_str(const void *a, const void *b) {   // the elements are const char *
    return strcmp(*(const char *const *)a, *(const char *const *)b);
}
int main(void) {
    int mtus[] = { 1500, 9100, 576, 1280 };
    const char *names[] = { "eth0", "lo", "bond0", "eth1" };
    printf("max mtu: %d\\n", *(const int *)find_max(mtus, 4, sizeof mtus[0], cmp_int));
    printf("max name: %s\\n", *(const char *const *)find_max(names, 4, sizeof names[0], cmp_str));
    return 0;
}
` },
    internals: [
      '**Walk.** Generic code walks memory with char *. Standard C forbids arithmetic on `void *` (gcc allows it as an extension, and -Wpedantic warns), so find_max converts base to `const char *` and computes `p + i * size`. A char is one byte, so this is a byte offset: element i of any array starts exactly `i * size` bytes after the first.',
      '**Compare.** The callback restores the type. cmp_int converts its `const void *` back to `const int *` and reads the int. For the array of strings, each element is itself a `const char *`, so the callback receives a pointer to a pointer and must dereference twice. Getting that level wrong compiles cleanly and compares the wrong bytes.',
      '**Compile-time generics.** C11 added a different kind of generic selection, `_Generic`, which picks an expression at compile time by the type of its argument: `_Generic((x), int: "int", double: "double", default: "other")`. It is how <tgmath.h> makes `sqrt(x)` call sqrtf, sqrt or sqrtl. It works only on the static type, never on run-time values.',
    ],
    experiments: [
      'Example 1: `find_max(mtus, 4, sizeof mtus[0], cmp_int)`. size is 4, so the elements start at byte offsets 0, 4, 8 and 12 from base. cmp_int reads them as ints; 9100 at offset 4 is the largest, and find_max returns a pointer to it.',
      'Example 2: `find_max(names, 4, sizeof names[0], cmp_str)`. Each element is a `const char *`, 8 bytes on x86-64, so the offsets are 0, 8, 16 and 24. cmp_str follows each pointer to its text. strcmp ranks "lo" last because \'l\' comes after \'b\' and \'e\', so the program prints `max name: lo`.',
      'Example 3: an array `double rtt[] = { 0.5, 2.25, 1.0 };` with a new callback `cmp_double` that reads `*(const double *)a`. Call `find_max(rtt, 3, sizeof rtt[0], cmp_double)`. No line of find_max changes; only the size (8) and the callback are new. It returns a pointer to 2.25.',
      'Swap the comparison in cmp_int to `return (x < y) - (x > y);` and predict what find_max now returns for mtus.',
    ],
    debug: {
      brief: 'A colleague wrote the string callback as `return strcmp((const char *)a, (const char *)b);` and called `find_max(names, 4, sizeof names[0], cmp_str)`. It compiles without a warning, but the "max name" printed is not "lo", and it can change when unrelated code is edited.',
      hint: 'What is stored in each element of names, and what does a point to?',
      rootCause: 'Each element of names is a pointer (const char *). find_max passes the address of an element, so a is a pointer to a pointer. Casting it to const char * makes strcmp compare the bytes of the pointer values themselves, not the text they point to. The result depends on where the strings happen to sit in memory, which is why it changes with unrelated edits.',
      fix: 'Dereference once to get the string: `return strcmp(*(const char *const *)a, *(const char *const *)b);`.',
    },
    quiz: [
      { q: 'In a generic function with `const void *base` and `size_t size`, which expression gives the address of element i in standard C?', options: ['base + i', 'base + i * size', '(const char *)base + i * size', '(const int *)base + i'], answer: 2, explain: 'Arithmetic on void * is not allowed in standard C (gcc accepts it as an extension). Converting to char * makes the offset count bytes. (const int *)base + i assumes ints.' },
      { q: 'Inside find_max, which part of the program knows that the elements are ints?', options: ['find_max itself', 'The size argument', 'Only the callback cmp_int', 'The void * pointer'], answer: 2, explain: 'find_max only moves bytes and passes pointers. The callback is the one place that converts back to const int * and reads the values.' },
      { q: 'An array of 5 doubles is passed as `find_max(d, 5, sizeof(int), cmp_double)` on x86-64 Linux. What goes wrong?', options: ['Nothing: size is ignored', 'It does not compile', 'The callback receives pointers 4 bytes apart, into the middle of doubles, so it reads wrong values', 'Only the first element is skipped'], answer: 2, explain: 'The generic code trusts size. With 4 instead of 8 it steps half a double at a time, and the compiler cannot detect the mismatch.' },
      { q: 'For `const char *names[]`, what does the compare callback receive in its `const void *a`?', options: ['The first character of a name', 'A const char * pointing at the text', 'The address of an array element, that is a pointer to a const char *', 'The length of the name'], answer: 2, explain: 'The generic code passes the address of each element. The element is a pointer, so a points to a pointer and needs two dereferences to reach the text.' },
    ],
    practical: { task: 'Write the C expression, in standard C, for the address of element i given `const void *base` and `size_t size`.', accept: ['(const char *)base + i * size', '(char *)base + i * size', '(const char *)base + i*size', '(char *)base + i*size', '(const char*)base + i * size', '(char*)base + i * size', '(const char*)base+i*size', '(char*)base+i*size', '(const char *)base+i*size', '(char *)base+i*size'], hint: 'Convert to a pointer type whose + counts bytes.', explain: 'char is one byte, so (const char *)base + i * size is i elements past the start whatever the element type.' },
  }),

  L({
    id: 'm7-variadic.2', title: 'Variadic interface',
    summary: 'A variadic function such as printf takes any number of arguments after `...`. It walks them with the <stdarg.h> macros and learns their number and types from a fixed argument.',
    prerequisites: ['m7-variadic.1'],
    intro: [
      'printf prints any mix of values because it is a **variadic function**: after its fixed parameter (the format string), its parameter list ends in `...`, which accepts any number of extra arguments of any type. You can write such functions too.',
      'The <stdarg.h> header provides the tools to walk the extra arguments: va_list, va_start, va_arg, va_end. Declare a `va_list`, call `va_start(ap, last_named_param)`, fetch each argument with `va_arg(ap, type)`, and finish with `va_end(ap)`. **Nothing tells the function how many arguments there are or what types they have.** It must learn that from a fixed argument: a count (`sum_ints(3, 10, 20, 30)`), a format string (printf\'s `%d %s`), or a **sentinel** value such as a final NULL.',
      'Arguments that match `...` first go through the **default argument promotions**: char and short become int, float becomes double. So va_arg must ask for int or double, never char, short or float.',
      'To pass the extra arguments on, use a **v-function (vprintf)**: a variant that takes a `va_list` instead of `...`. A logging function can hand its arguments to `vprintf`. gcc can also check calls to your own printf-like function if you mark it with the **format attribute**.',
    ],
    terms: [
      { term: 'Variadic function', meaning: 'A function with ... in its parameter list: it accepts extra arguments of unspecified number and type.' },
      { term: 'va_list, va_start, va_arg, va_end', meaning: 'The <stdarg.h> type and macros that walk the extra arguments one by one.' },
      { term: 'Default argument promotions', meaning: 'Conversions applied to arguments passed through ...: char and short become int, float becomes double.' },
      { term: 'Sentinel', meaning: 'A special final argument, such as NULL, that marks the end of the list.' },
      { term: 'v-function (vprintf)', meaning: 'A variant that takes a va_list instead of ..., so one variadic function can forward its arguments to another.' },
      { term: 'format attribute', meaning: '__attribute__((format(printf, f, a))), a gcc extension: parameter f is a printf format for the arguments starting at a, so gcc can check them.' },
    ],
    program: { realOnly: true, note: 'Step into sum_ints and watch total grow as each va_arg fetches the next int. sum_ints(0) fetches nothing and returns 0. log_msg prints its own prefix, then hands fmt and the va_list to vprintf.', code: `#include <stdio.h>
#include <stdarg.h>

static int sum_ints(int count, ...) {    // the count comes first: the callee cannot see it otherwise
    va_list ap;
    va_start(ap, count);                 // start after the last named parameter
    int total = 0;
    for (int i = 0; i < count; i++)
        total += va_arg(ap, int);        // fetch the next argument AS an int
    va_end(ap);
    return total;
}
__attribute__((format(printf, 2, 3)))    // gcc checks fmt against the arguments
static void log_msg(const char *level, const char *fmt, ...) {
    va_list ap;
    va_start(ap, fmt);
    printf("[%s] ", level);
    vprintf(fmt, ap);                    // forward: the v-version takes a va_list
    printf("\\n");
    va_end(ap);
}
int main(void) {
    printf("sum_ints(3, 10, 20, 30) = %d\\n", sum_ints(3, 10, 20, 30));
    printf("sum_ints(0) = %d\\n", sum_ints(0));
    log_msg("INFO", "port %d is %s", 5, "up");
    return 0;
}
` },
    internals: [
      '**Call.** Nothing records the count or the types. On x86-64 Linux (System V ABI) a variadic call uses the normal convention: the first six integer or pointer arguments go in registers rdi, rsi, rdx, rcx, r8, r9, doubles in xmm0 to xmm7, the rest on the stack. The caller also puts in al the number of vector registers used.',
      '**Fetch.** The variadic function saves those registers on entry, and its va_list is a small struct that va_arg advances. Asking for more arguments than were passed, or for the wrong type (passing an int and reading it as a double), is undefined behaviour: va_arg has no way to notice.',
      '**Promote.** Promotions decide what va_arg may ask for. `va_arg(ap, char)` or `va_arg(ap, float)` ask for a type that can never arrive. gcc warns "\'char\' is promoted to \'int\' when passed through \'...\'" and compiles the call to a trap instruction, so the program dies if it gets there. Ask for int and convert: `char c = (char)va_arg(ap, int);`.',
      '**Forward.** You cannot pass `...` on directly. The wrapper starts its own va_list and gives it to the v-variant, as log_msg does with vprintf. After a va_list has been passed to another function, its value is indeterminate; use `va_copy` if you need to walk the arguments twice. The format attribute is a gcc (and clang) extension; with it, log_msg("WARN", "%s", 42) gets the same -Wformat warning as printf would.',
    ],
    experiments: [
      'Example 1: `sum_ints(3, 10, 20, 30)`. va_start positions ap after count; the loop runs three times, and va_arg(ap, int) returns 10, 20 and 30. The result is 60. Nothing told the function there were three: the 3 in the first argument did.',
      'Example 2: `sum_ints(2, \'a\', (short)5)`. The char literal is already an int in C (97), and the short is promoted to int, so va_arg(ap, int) is correct for both. The result is 102.',
      'Example 3: `log_msg("INFO", "port %d is %s", 5, "up")`. log_msg prints `[INFO] `, then vprintf reads the format and fetches 5 as an int and "up" as a char * from the va_list. The output is `[INFO] port 5 is up`.',
      'Call log_msg("WARN", "%s", 42) and read gcc\'s warning. Then delete the format attribute and compile again: the mistake is no longer caught.',
    ],
    debug: {
      brief: 'print_flags(2, \'U\', \'P\') should print "UP". Inside the loop it fetches each flag with `char c = va_arg(ap, char);`. gcc printed a warning when compiling, and the program dies with "Illegal instruction" instead of printing the flags.',
      hint: 'What type does a char argument have after it passes through ...?',
      rootCause: 'Arguments passed through ... undergo the default argument promotions, so \'U\' and \'P\' arrive as int. va_arg(ap, char) asks for a type that cannot be there, which is undefined behaviour. gcc says so ("\'char\' is promoted to \'int\' when passed through \'...\'", "if this code is reached, the program will abort") and emits a trap instruction (ud2 on x86-64), which raises SIGILL.',
      fix: 'Fetch the promoted type and convert: `char c = (char)va_arg(ap, int);`. The same applies to short (use int) and float (use double).',
    },
    quiz: [
      { q: 'Inside `int f(int n, ...)`, how does f find out how many extra arguments it got?', options: ['va_count(ap)', 'sizeof(...)', 'It cannot: the caller must encode it, for example in n or a format string', 'va_end returns it'], answer: 2, explain: 'Nothing in the calling convention records the count or the types. Variadic APIs pass a count, a format string, or a terminating sentinel.' },
      { q: 'A float is passed to a variadic function. What should the function use to fetch it?', options: ['va_arg(ap, float)', 'va_arg(ap, double)', 'va_arg(ap, int)', 'va_arg(ap, long double)'], answer: 1, explain: 'The default argument promotions turn float into double, so the argument arrives as a double.' },
      { q: 'sum_ints reads every argument with va_arg(ap, int). What does `sum_ints(3, 1, 2, 3.0)` return?', options: ['6', '3', 'The behaviour is undefined', 'It does not compile'], answer: 2, explain: '3.0 is a double. Reading it with va_arg(ap, int) is a type mismatch, which is undefined behaviour. gcc compiles it without a warning, because sum_ints has no format string to check against.' },
      { q: 'A logging wrapper wants printf to format its extra arguments. What does it call?', options: ['printf(fmt, ...)', 'vprintf(fmt, ap) with a va_list it started', 'printf(fmt, ap)', 'va_arg(ap, printf)'], answer: 1, explain: '... cannot be passed on. The wrapper calls va_start and hands the va_list to the v-version, vprintf.' },
    ],
    practical: { task: 'Inside a variadic function with `va_list ap`, write the va_arg call that correctly fetches an argument the caller passed as a short.', accept: ['va_arg(ap, int)', 'va_arg(ap,int)', '(short)va_arg(ap, int)', 'va_arg(ap, int);', '(short)va_arg(ap,int)'], hint: 'Default argument promotions.', explain: 'short is promoted to int when passed through ..., so fetch va_arg(ap, int) and convert to short if needed.' },
  }),
];
