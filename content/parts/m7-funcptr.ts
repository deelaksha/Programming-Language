import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 7, status: 'ready' });

// m7-funcptr split into 2 one-idea lessons: callbacks, then dispatch tables. The simulator cannot declare
// function pointers at all, so both programs run with real gcc; the dispatch-table debug has no code.
export const parts: Lesson[] = [
  L({
    id: 'm7-funcptr.1', title: 'Callback',
    summary: 'A function pointer holds the address of a function. Pass one to other code and that code can call you back.',
    prerequisites: ['m3-functions', 'm3-typedef', 'm3-arrays'],
    intro: [
      'A function lives in memory like data does: its machine code starts at an address. A **function pointer** is a variable that holds that address. `int (*fn)(int, int) = op_add;` makes fn point at op_add, and `fn(2, 3)` then calls op_add. Mind the parentheses around `*fn`: without them, `int *fn(int, int)` declares a function that returns `int *`.',
      'A function\'s name used in an expression is a **function designator**. It turns into a pointer on its own, so `op_add` and `&op_add` are the same value. The full pointer type is hard to read, so most code names it once with typedef: `typedef void (*visit_fn)(int x, void *ctx);`. The compiler then checks every assignment and call against that exact signature.',
      'A **callback** is a function you hand to other code so that it can call you back. `qsort` does not know how to compare your elements, so you pass it a compare function, and qsort calls it for every pair it must order. Event loops, timers and the Linux kernel all work this way: "when this happens, call this function".',
      'A function pointer carries no data. So callback APIs usually take a **context pointer** as well: a `void *ctx` that they pass back to the callback unchanged. Through it, the callback reaches the caller\'s data.',
    ],
    terms: [
      { term: 'Function pointer', meaning: 'A variable holding a function\'s address. Declared as return_type (*name)(parameter types).' },
      { term: 'Function designator', meaning: 'A function\'s name in an expression. It converts to a pointer automatically, so op_add and &op_add are the same.' },
      { term: 'Callback', meaning: 'A function passed as an argument so the receiver can call it later.' },
      { term: 'Context pointer (void *ctx)', meaning: 'An extra argument the API passes through unchanged, so the callback can reach the caller\'s data.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <stdlib.h>

// A callback for qsort: negative, zero or positive, like strcmp
static int by_value(const void *x, const void *y) {
    int a = *(const int *)x, b = *(const int *)y;
    return (a > b) - (a < b);
}

// for_each calls fn once per element and passes ctx through unchanged
static void for_each(const int *v, size_t n, void (*fn)(int, void *), void *ctx) {
    for (size_t i = 0; i < n; i++) fn(v[i], ctx);
}
static void add_to(int x, void *ctx) { *(int *)ctx += x; }

int main(void) {
    int (*cmp)(const void *, const void *) = by_value;   // a function pointer variable
    int v[] = { 42, 7, 19, 3 };
    qsort(v, 4, sizeof v[0], cmp);                       // qsort calls cmp back
    printf("sorted: %d %d %d %d\\n", v[0], v[1], v[2], v[3]);
    int sum = 0;
    for_each(v, 4, add_to, &sum);                        // add_to gets &sum as ctx
    printf("sum via callback: %d\\n", sum);
    printf("cmp == by_value: %s\\n", cmp == by_value ? "yes" : "no");
    return 0;
}
`, note: 'Runs with real gcc (the simulator cannot declare function pointers). Step into qsort\'s calls: the debugger lands in by_value several times, called by qsort, not by main. for_each calls add_to once per element, and each call receives &sum as ctx, so the total ends up in main\'s sum.' },
    internals: [
      '**Store.** On x86-64 Linux a function pointer is the 8-byte address of the function\'s first instruction. `cmp = by_value` copies that address into cmp.',
      '**Call.** A call through the pointer compiles to an **indirect call**: load the address into a register, then `call *%rax`. A direct call `by_value(...)` encodes the target in the instruction itself. Indirect calls usually cannot be inlined.',
      '**Match the type.** Calling a function through a pointer of an incompatible type is undefined behaviour, even if it seems to work. That is why qsort\'s comparator takes `const void *` parameters and casts inside, instead of being declared with `const int *`.',
      '**Pass context.** The pointer itself carries no data, so APIs pass a `void *ctx` (also called user data or cookie) next to it: `for_each(v, 4, add_to, &sum)` hands &sum back to add_to on every call. qsort has no context parameter, so comparators that need extra state end up using globals; glibc\'s qsort_r adds one.',
    ],
    experiments: [
      'Example 1: `int (*fn)(int, int) = op_add; printf("%d\\n", fn(2, 3));` prints 5. After `fn = op_sub;` the same line calls op_sub instead: the call goes wherever the pointer points.',
      'Example 2: change by_value to `return (a < b) - (a > b);` and the array sorts descending: `sorted: 42 19 7 3`. qsort did not change. Only the callback\'s answer did.',
      'Example 3: the shortcut `return a - b;` breaks for large values. With a = INT_MAX and b = -1, a - b overflows a signed int, which is undefined behaviour. `(a > b) - (a < b)` gives -1, 0 or 1 and cannot overflow.',
      'Write a second callback `static void count_odd(int x, void *ctx) { if (x % 2) ++*(int *)ctx; }` and call for_each(v, 4, count_odd, &n). Predict n before you run it.',
    ],
    debug: {
      brief: 'Challenge (does not compile): the programmer wanted fn to be a pointer to op_add. gcc stops with "error: function \'fn\' is initialized like a variable". Why?',
      code: `#include <stdio.h>

static int op_add(int a, int b) { return a + b; }

int main(void) {
    int *fn(int, int) = op_add;
    printf("%d\\n", fn(2, 3));
    return 0;
}
`,
      hint: 'Without parentheses, what does * attach to: fn or int?',
      rootCause: 'Function-call parentheses bind tighter than *, so `int *fn(int, int)` declares fn as a FUNCTION taking two ints and returning int *. A function cannot be initialized with =, hence the error.',
      fix: 'Put the * with the name: `int (*fn)(int, int) = op_add;`, or use a typedef: `typedef int (*binop)(int, int); binop fn = op_add;`.',
    },
    quiz: [
      { q: 'Which declaration makes fp a pointer to a function taking a char * and returning int?', options: ['int *fp(char *);', 'int (*fp)(char *);', 'int (*fp(char *));', '(int *)fp(char *);'], answer: 1, explain: 'The parentheses bind * to fp first: fp is a pointer, to a function (char *), returning int. Option A declares a function returning int *.' },
      { q: 'qsort(v, 4, sizeof v[0], by_value): who calls by_value?', options: ['main, once per element', 'qsort, as many times as its algorithm needs', 'The compiler, at compile time', 'Nobody until main calls it'], answer: 1, explain: 'by_value is a callback: qsort calls it whenever it must compare two elements. How many times depends on qsort\'s algorithm and the data.' },
      { q: 'What does the program print as its second line?', options: ['sum via callback: 71', 'sum via callback: 0', 'sum via callback: 42', 'It is undefined: ctx is a void *'], answer: 0, explain: 'add_to adds each element to *(int *)ctx, and ctx is &sum: 3 + 7 + 19 + 42 = 71.' },
      { q: 'Why does for_each take a void *ctx argument?', options: ['So the callback can reach the caller\'s data without globals', 'Because function pointers must be void *', 'To store the callback\'s return value', 'It is required by the C standard for callbacks'], answer: 0, explain: 'A function pointer carries no data. The context pointer travels with it, unchanged, so the callback can use the caller\'s variables.' },
    ],
    practical: { task: 'Write the typedef for a pointer type named handler_t to a function that takes an int and returns void.', accept: ['typedef void (*handler_t)(int);', 'typedef void (*handler_t)(int)', 'typedef void(*handler_t)(int);', 'typedef void (* handler_t)(int);'], hint: 'Start from void handler(int); and replace the name with (*handler_t).', explain: 'typedef void (*handler_t)(int); then handler_t h = my_func; h(5);' },
  }),

  L({
    id: 'm7-funcptr.2', title: 'Dispatch table',
    summary: 'A dispatch table is an array of function pointers indexed by a number. It replaces a long switch, as long as every index is checked before the call.',
    prerequisites: ['m7-funcptr.1'],
    intro: [
      'A **dispatch table** is a menu of functions: an array of function pointers indexed by an **opcode**, a command id or a message type. `table[op](a, b, &out)` picks the handler and calls it in one expression, replacing a long `switch`. A new command is one new table entry.',
      'Every handler must share one signature, named once with typedef: `typedef int (*op_fn)(int a, int b, int *out);` and then `static const op_fn table[] = { op_add, op_sub, ... };`. Declaring the table `const` puts it in read-only memory, so a bug elsewhere cannot overwrite a pointer in it.',
      'The index usually comes from outside: a packet, a file, a user. So **check before you call: the index must be inside the array, and the entry must not be NULL**. A NULL entry is a common way to mark a reserved or unimplemented command.',
      'Every call through the table is an **indirect call**: its target is read from memory at run time. The Linux kernel uses the same idea with names instead of numbers, an **ops struct** of function pointers that each driver fills in.',
    ],
    terms: [
      { term: 'Dispatch table', meaning: 'An array (or struct) of function pointers; a number or a name selects which function runs.' },
      { term: 'Opcode', meaning: 'A number that names an operation; here it is the index into the table.' },
      { term: 'Indirect call', meaning: 'A call whose target address is read from a register or memory at run time.' },
      { term: 'ops struct', meaning: 'A struct of named function pointers (open, stop, xmit…) that a driver fills in: a dispatch table with names instead of indexes.' },
    ],
    lab: { id: 'm7-dispatch', caption: 'Enter an opcode and two operands and press dispatch. The steps show the bounds check, the address table + opcode × 8 of the entry, the function pointer stored there, the NULL check, and the call stack growing as dispatch calls the handler. Try opcode 4 (a NULL entry), 9 (out of range) and opcode 3 with b = 0.' },
    program: { realOnly: true, code: `#include <stdio.h>

typedef int (*op_fn)(int a, int b, int *out);   // every handler has this signature

static int op_add(int a, int b, int *out) { *out = a + b; return 0; }
static int op_sub(int a, int b, int *out) { *out = a - b; return 0; }
static int op_mul(int a, int b, int *out) { *out = a * b; return 0; }
static int op_div(int a, int b, int *out) { if (b == 0) return -1; *out = a / b; return 0; }

// The dispatch table: the opcode is the index. Slot 4 is reserved (NULL).
static const op_fn table[] = { op_add, op_sub, op_mul, op_div, NULL };
#define N_OPS (sizeof table / sizeof table[0])

static int dispatch(unsigned op, int a, int b, int *out) {
    if (op >= N_OPS || table[op] == NULL) return -1;   // bounds check, then NULL check
    return table[op](a, b, out);                       // indirect call through the table
}

int main(void) {
    int r = 0;
    for (unsigned op = 0; op < 6; op++) {
        if (dispatch(op, 12, 4, &r) == 0) printf("op %u: %d\\n", op, r);
        else                              printf("op %u: rejected\\n", op);
    }
    printf("op 3 with b = 0: %s\\n", dispatch(3, 12, 0, &r) == 0 ? "ok" : "rejected");
    return 0;
}
`, note: 'Runs with real gcc (the simulator cannot declare function pointers). Step into dispatch and then into table[op](...): the debugger lands in a different handler each time round the loop, chosen only by the index. op 4 is stopped by the NULL check and op 5 by the bounds check; op_div refuses b = 0 itself.' },
    internals: [
      '**Index.** On x86-64 Linux each entry is an 8-byte address, so `table[op](a, b, out)` loads the 8 bytes at table + op × 8 into a register. N_OPS is computed with sizeof, so adding an entry needs no other change.',
      '**Validate.** Reading table[9] of a 5-entry table is undefined behaviour: the "pointer" found there is whatever bytes follow the array. Calling a NULL function pointer is undefined too; on Linux it typically jumps to address 0, which is not mapped, and the process is killed with SIGSEGV.',
      '**Call.** The loaded address feeds an indirect `call`. Attackers look for writable function pointers they can overwrite to redirect such calls, which is another reason to make tables `const`.',
      '**Ops structs in the kernel (listing only).** A network driver fills in `static const struct net_device_ops my_ops = { .ndo_open = my_open, .ndo_stop = my_stop, .ndo_start_xmit = my_xmit };`. When you run `ip link set eth0 up`, the kernel calls `dev->netdev_ops->ndo_open(dev)` without knowing which driver it is talking to. This is how C does what other languages call interfaces or virtual methods.',
    ],
    experiments: [
      'Example 1: dispatch(2, 12, 4, &r) passes both checks: 2 < 5, and table[2] is op_mul. It calls op_mul, and r becomes 48.',
      'Example 2: put an op_mod handler (a % b, refusing b == 0) at index 4 instead of NULL. No other line changes: N_OPS is still 5, and op 4 now prints 0 (12 % 4).',
      'Example 3: add `table[0] = op_sub;` to main. It does not compile: table is const, so gcc reports "assignment of read-only location". A writable table would accept it, and every later op 0 would subtract.',
      'In the lab, run opcodes 0 to 3 with the same operands and compare the addresses loaded from the table.',
    ],
    debug: {
      brief: 'A command dispatcher has `static handler_fn handlers[4] = { cmd_show, cmd_clear, NULL, cmd_show };` (slot 2 is reserved) and `run(cmd, arg)` checks only `if (cmd >= 4) return;` before calling `handlers[cmd](arg)`. run(0, 1) and run(1, 2) print their lines, then run(2, 3) kills the process with a signal before "done" is printed. What happened?',
      hint: 'What does handlers[2] contain, and which check would catch it?',
      rootCause: 'Entry 2 is NULL. run() checks the bounds but not for NULL, so handlers[2](arg) is a call through a null function pointer: undefined behaviour. On x86-64 Linux the CPU jumps to address 0, which is not mapped, and the kernel kills the process with SIGSEGV.',
      fix: 'Check the entry too: `if (cmd >= 4 || handlers[cmd] == NULL) { printf("bad command %u\\n", cmd); return; }`. Or fill unused slots with a cmd_unsupported handler so every entry is callable.',
    },
    quiz: [
      { q: 'static op_fn table[5]; on x86-64. If table starts at 0x4020, where is table[3]?', options: ['0x4023', '0x402c', '0x4038', '0x4050'], answer: 2, explain: 'Each function pointer is 8 bytes: 0x4020 + 3 × 8 = 0x4020 + 0x18 = 0x4038.' },
      { q: 'An opcode read from a packet is used as table[op]() with no checks, and op is 200. What does C17 say?', options: ['It calls table[0]', 'It is a compile error', 'Undefined behaviour', 'It returns -1'], answer: 2, explain: 'Reading past the array is undefined behaviour, and so is calling whatever bytes were read as a function. In practice it may crash or, worse, jump to attacker-controlled code.' },
      { q: 'What does the program print for op 4?', options: ['op 4: rejected', 'op 4: 0', 'op 4: 3', 'It crashes'], answer: 0, explain: 'table[4] is NULL, so dispatch returns -1 before calling anything, and main prints "rejected".' },
      { q: 'Why declare the table `static const op_fn table[]`?', options: ['So the pointers live in read-only memory and cannot be overwritten', 'Because function pointers must be const', 'To make the calls direct instead of indirect', 'So that NULL entries are skipped automatically'], answer: 0, explain: 'const makes any assignment a compile error and lets the linker place the table in read-only memory, which also protects it from memory-corruption bugs.' },
    ],
    practical: { task: 'In the program, what does the line for op 1 print?', accept: ['op 1: 8', 'op 1:8', '8'], hint: 'table[1] is op_sub, called with 12 and 4.', explain: 'dispatch(1, 12, 4, &r) passes both checks and calls op_sub: 12 - 4 = 8.' },
  }),
];
