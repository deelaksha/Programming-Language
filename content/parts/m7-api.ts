import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 7, status: 'ready' });

// m7-api in three parts. Each program is one file with comment blocks marking what would be the
// header, the implementation and the user in a real multi-file build, so it can be checked as one
// program. Parts 1 and 2 run in the simulator; part 3 needs errno.h and goto, so it runs with real gcc.
export const parts: Lesson[] = [
  L({
    id: 'm7-api.1', title: 'Module boundary',
    summary: 'A module shows other code only its header. An opaque type and static helpers keep everything else private.',
    prerequisites: ['m3-linkage', 'm3-goto', 'm7-refcounting'],
    intro: [
      'Large C programs are split into **modules**. Each **module** has a `.h` header that declares what other code may use, its **API** (application programming interface), and a `.c` file with the implementation. Other modules include only the header. Everything else is `static` in the .c file, so its name is invisible elsewhere. **The header is the only door into a module.** Each module can then be read, tested and changed on its own.',
      'An **opaque type** hides the inside of a struct. The header says only `typedef struct counter counter;`. Callers can hold a `counter *` and pass it to the API, but they cannot read or change its fields: they never see the definition. To them it is an **incomplete type**. The implementation can change its fields without breaking any caller. That is **encapsulation**. `FILE` in <stdio.h> works the same way.',
      'The program below must be one file so it can run here. Comment blocks mark what would be counter.h, counter.c and main.c in a real project. In one file, main could technically reach into the struct. In a real build it could not, so write it as if it could not.',
    ],
    terms: [
      { term: 'Module', meaning: 'A unit of code with a header (interface) and a .c file (implementation).' },
      { term: 'API', meaning: 'The set of types and functions a module promises to other code.' },
      { term: 'Opaque type', meaning: 'A struct declared but not defined in the header, so users can only handle pointers to it.' },
      { term: 'Incomplete type', meaning: 'A struct type whose name is known but not its members or size, as struct counter is in main.c.' },
      { term: 'Encapsulation', meaning: 'Hiding implementation details so they can change without affecting users.' },
    ],
    program: { note: 'Read the three comment blocks as three files. main uses only the four functions declared in the "header"; it never touches value. no_negative is static: in a real build it would exist only inside counter.c. The -3 is ignored by the module\'s rule, so rx ends at 12.', code: `#include <stdio.h>
#include <stdlib.h>

/* ===== counter.h: the public API. main.c would #include only this. ===== */
typedef struct counter counter;            // opaque: callers never see the fields
counter *counter_create(void);             // NULL if out of memory
void counter_add(counter *c, long n);
long counter_get(const counter *c);
void counter_destroy(counter *c);

/* ===== counter.c: the implementation. Everything not in the header is static. ===== */
struct counter { long value; };
static long no_negative(long n) { return n < 0 ? 0 : n; }   // private helper: counters never go down
counter *counter_create(void) { return calloc(1, sizeof(counter)); }
void counter_add(counter *c, long n) { c->value += no_negative(n); }
long counter_get(const counter *c) { return c->value; }
void counter_destroy(counter *c) { free(c); }

/* ===== main.c: a user of the API ===== */
int main(void) {
    counter *rx = counter_create();
    if (!rx) return 1;
    counter_add(rx, 5);
    counter_add(rx, -3);
    counter_add(rx, 7);
    printf("rx = %ld\\n", counter_get(rx));
    counter_destroy(rx);
    return 0;
}
` },
    internals: [
      '**Compile main.c.** There, struct counter is an incomplete type: the compiler knows the name, not the size or fields. You may declare pointers to it and pass them around, but `sizeof(counter)`, `counter c;` or `rx->value` is a compile error. Only counter.c, which has the full definition, can allocate one. That is why the API needs a create function. Adding a field later changes nothing for callers, because their code never depended on the layout.',
      '**Link.** A static function has internal linkage: other .c files cannot call it, and another module may use the same name without a clash. Non-static functions share one global namespace across the whole program, so public names get a module prefix (counter_, cs_) to avoid collisions.',
      'Details (optional): a switch software stack is a chain of such modules. In SONiC, daemons program the hardware through the SAI (Switch Abstraction Interface), a C API that each ASIC vendor implements; the daemons see only the SAI headers, never the vendor\'s structs.',
    ],
    experiments: [
      'Example 1: main.c contains `counter *rx = counter_create();`. This compiles with only the header, because a pointer to an incomplete type is allowed. The pointer value comes from counter.c, which knows the size.',
      'Example 2: main.c tries `printf("%ld\\n", rx->value);`. With only counter.h visible, gcc says "invalid use of incomplete typedef \'counter\'". The field exists, but main.c may not know about it.',
      'Example 3: counter.c renames value to total. counter.c changes in two places. main.c does not change at all, because it only ever called counter_add and counter_get.',
      'Add a second module in the same file, say a gauge with gauge_set and gauge_get, with its own static helper. Why does each public function need a prefix?',
    ],
    debug: {
      brief: 'The project is split into real files: counter.h (as in the program), counter.c and main.c. A new line in main.c, `rx->value = 0;   // reset`, does not compile: gcc reports "invalid use of incomplete typedef \'counter\'".',
      hint: 'Which file contains the definition of struct counter, and which files can see it?',
      rootCause: 'main.c includes only counter.h, where struct counter is declared but never defined. To main.c it is an incomplete type, so its members cannot be accessed. That is the point of the opaque type: callers may not touch the fields.',
      fix: 'Do not reach into the struct. Add the operation to the API, declare `void counter_reset(counter *c);` in counter.h and define it in counter.c, then call counter_reset(rx) from main.c.',
    },
    quiz: [
      { q: 'counter.h contains only `typedef struct counter counter;` and function declarations. In main.c, which line compiles?', options: ['counter c;', 'counter *c = counter_create();', 'size_t n = sizeof(counter);', 'c->value = 0;'], answer: 1, explain: 'Pointers to an incomplete type are fine. Declaring an object, sizeof and member access all need the full definition, which only counter.c has.' },
      { q: 'Why is no_negative declared static in counter.c?', options: ['To make it faster', 'So it is private to counter.c and its name cannot clash with other modules', 'Because main calls it', 'Because static functions can return long'], answer: 1, explain: 'static gives internal linkage: the helper is not part of the API and other files cannot see or call it.' },
      { q: 'counter.c adds a new field to struct counter. What must change in main.c?', options: ['Every use of counter', 'The typedef', 'Nothing: main.c never depended on the layout', 'The calls to counter_create'], answer: 2, explain: 'main.c only holds pointers and calls API functions, so it is unaffected by changes inside the struct.' },
    ],
    practical: { task: 'Write the line for counter.h that declares the opaque type counter for struct counter.', accept: ['typedef struct counter counter;', 'typedef struct counter counter'], hint: 'Name the struct and give it a typedef, but do not list any fields.', explain: 'typedef struct counter counter; declares the type without defining it, so callers can use counter * but not its fields.' },
  }),

  L({
    id: 'm7-api.2', title: 'API contract',
    summary: 'A good API says in its declarations who creates and destroys each object, who owns each pointer, what each function may change, and how it reports failure.',
    prerequisites: ['m7-api.1'],
    intro: [
      'A header is a **contract** between a module and its callers. For every function, its declarations and comments should answer four questions: **who creates and who destroys** each object, **who owns** each pointer passed in or out (its **ownership**), **what it may change**, and **what can fail and how it is reported**.',
      'Objects come in a **constructor / destructor pair**: every successful counter_create needs exactly one counter_destroy. A destroy function that accepts NULL, like free, makes cleanup code simpler. **Const correctness** marks parameters the function only reads: `long counter_get(const counter *c)` promises in its signature not to change the counter.',
      'For failures, pick one convention and use it everywhere. Here every int-returning function gives a **return code**: 0 for success or a negative code. The contract adds one more promise: **on failure the object is left unchanged.** Consistency matters more than any single choice, because callers can then check every call the same way.',
    ],
    terms: [
      { term: 'Contract', meaning: 'What a function promises (results, side effects, ownership) and what it requires from the caller.' },
      { term: 'Constructor / destructor pair', meaning: 'Functions that create and destroy an object (counter_create / counter_destroy); each successful create needs one destroy.' },
      { term: 'Ownership', meaning: 'Responsibility for eventually destroying or freeing an object.' },
      { term: 'Const correctness', meaning: 'Mark pointer parameters const when the function only reads through them, so the signature documents it.' },
      { term: 'Return code', meaning: 'An int a function returns to say whether it succeeded and, if not, why.' },
    ],
    program: { note: 'The header comments are the contract. The second add would take the value to 12, past the limit of 10, so counter_add returns CTR_ERANGE (-1) and changes nothing; the third add then fits exactly. The value is 10, not 16 or 12.', code: `#include <stdio.h>
#include <stdlib.h>

/* ===== counter.h: the contract lives in the declarations and their comments ===== */
typedef struct counter counter;
enum { CTR_OK = 0, CTR_ERANGE = -1 };     // int-returning calls: CTR_OK or a negative code
counter *counter_create(long limit);      // caller owns the result; NULL if out of memory
void counter_destroy(counter *c);         // accepts NULL, like free()
int  counter_add(counter *c, long n);     // CTR_ERANGE if value would pass limit; value unchanged then
long counter_get(const counter *c);       // const: only reads

/* ===== counter.c ===== */
struct counter { long value, limit; };
counter *counter_create(long limit) {
    counter *c = calloc(1, sizeof *c);
    if (c) c->limit = limit;
    return c;
}
void counter_destroy(counter *c) { free(c); }
int counter_add(counter *c, long n) {
    if (n > c->limit - c->value) return CTR_ERANGE;   // check first: no half-done update
    c->value += n;
    return CTR_OK;
}
long counter_get(const counter *c) { return c->value; }

/* ===== main.c ===== */
int main(void) {
    counter *c = counter_create(10);
    if (!c) return 1;
    printf("add 6 -> %d\\n", counter_add(c, 6));
    printf("add 6 -> %d\\n", counter_add(c, 6));
    printf("add 4 -> %d\\n", counter_add(c, 4));
    printf("value = %ld\\n", counter_get(c));
    counter_destroy(c);
    return 0;
}
` },
    internals: [
      '**Check.** counter_add tests `n > limit - value` before touching anything, so a failed call leaves the object exactly as it was. Writing `value += n; if (value > limit) ...` would need an undo step, and the check `value + n > limit` could overflow for huge n.',
      '**Change.** Only after the check passes does counter_add update the value. Leaving state unchanged on failure is what lets a caller simply report the error and carry on.',
      '**Own.** counter_create returns an object the caller now owns; the caller must pass it to counter_destroy exactly once. For pointers passed in, the comment should say whether the module keeps the pointer (the caller must keep the object alive) or copies the data (the caller may free it at once). The compiler checks none of this: only the documentation and the caller\'s discipline do.',
      'Details (optional): validate inputs at the boundary, where untrusted data enters (a public function that takes a name from a config file should check its length), and use assert for internal invariants whose failure means a bug in the module itself. Keep headers small: every declaration is a promise you must keep.',
    ],
    experiments: [
      'Example 1: counter_create(10), then counter_add(c, 6). 6 > 10 - 0 is false, so value becomes 6 and the call returns 0.',
      'Example 2: the next counter_add(c, 6). 6 > 10 - 6 is true, so it returns CTR_ERANGE (-1) before changing anything. value stays 6, as the contract promises.',
      'Example 3: `counter_get` takes `const counter *`. If its body tried `c->value = 0;`, gcc would reject it: "assignment of member \'value\' in read-only object". The const in the signature is a promise the compiler enforces.',
      'Call counter_destroy(NULL) in main. Nothing happens, because free(NULL) does nothing. Why is that handy for cleanup code?',
    ],
    debug: {
      brief: 'The program sends three 400-byte messages and should count all of them, but it prints `sent 1200, counted 800`.',
      code: `#include <stdio.h>
#include <stdlib.h>

/* ===== counter.h ===== */
typedef struct counter counter;
enum { CTR_OK = 0, CTR_ERANGE = -1 };
counter *counter_create(long limit);      // NULL if out of memory
void counter_destroy(counter *c);
int  counter_add(counter *c, long n);     // CTR_ERANGE if value would pass limit; value unchanged then
long counter_get(const counter *c);

/* ===== counter.c ===== */
struct counter { long value, limit; };
counter *counter_create(long limit) {
    counter *c = calloc(1, sizeof *c);
    if (c) c->limit = limit;
    return c;
}
void counter_destroy(counter *c) { free(c); }
int counter_add(counter *c, long n) {
    if (n > c->limit - c->value) return CTR_ERANGE;
    c->value += n;
    return CTR_OK;
}
long counter_get(const counter *c) { return c->value; }

/* ===== main.c ===== */
int main(void) {
    counter *bytes = counter_create(1000);
    if (!bytes) return 1;
    long sent = 0;
    for (int i = 0; i < 3; i++) {
        counter_add(bytes, 400);
        sent += 400;
    }
    printf("sent %ld, counted %ld\\n", sent, counter_get(bytes));
    counter_destroy(bytes);
    return 0;
}
`,
      hint: 'Read counter_add\'s contract in the header. What does the third call return?',
      rootCause: 'The counter was created with a limit of 1000. The third add would make 1200, so counter_add returns CTR_ERANGE and, as its contract says, leaves the value at 800. main ignores the return code, so it never learns that the call failed.',
      fix: 'Check the code the contract defines: `if (counter_add(bytes, 400) != CTR_OK) printf("byte counter full\\n");`, and create the counter with a limit large enough for the traffic. gcc can flag ignored results of functions declared with __attribute__((warn_unused_result)), a gcc extension.',
    },
    quiz: [
      { q: 'counter_add(c, 5) returns CTR_ERANGE. According to this lesson\'s contract, what is the counter\'s value afterwards?', options: ['The old value plus 5', 'The limit', 'Unchanged', '0'], answer: 2, explain: 'The contract promises that a failed call changes nothing, which is why counter_add checks before it updates.' },
      { q: 'What does the const in `long counter_get(const counter *c)` tell the caller?', options: ['The result is constant', 'counter_get will not change the counter through c', 'c must not be NULL', 'The counter can never change'], answer: 1, explain: 'const on the pointed-to type is a promise that the function only reads through the pointer. The compiler enforces it inside counter_get.' },
      { q: 'A program calls counter_create five times, and all succeed. How many counter_destroy calls does a correct program make?', options: ['0', '1', '5', 'It depends on the limits'], answer: 2, explain: 'Create and destroy are a pair: each successful create transfers ownership to the caller, who must destroy that object once.' },
      { q: 'Why is it useful that counter_destroy(NULL) does nothing?', options: ['It frees all counters', 'Cleanup code can call it on a pointer that may never have been created, without an extra check', 'It resets errno', 'It makes counter_create faster'], answer: 1, explain: 'Like free(NULL), it lets one cleanup path handle objects that were and were not created.' },
    ],
    practical: { task: 'counter_create(10), then counter_add(c, 7), counter_add(c, 7), counter_add(c, 3). What does counter_get(c) return?', accept: ['10'], hint: 'Which of the three adds fails, and what does a failed add change?', explain: '7 fits (value 7). The second 7 would make 14 > 10, so it fails and changes nothing. 3 fits exactly: 7 + 3 = 10.' },
  }),

  L({
    id: 'm7-api.3', title: 'Error propagation',
    summary: 'C reports errors through return values or errno. Each caller checks, undoes what it already did, and passes the error up.',
    prerequisites: ['m7-api.2'],
    intro: [
      'C has no exceptions: an error travels only as far as code carries it. Each function checks every call that can fail and, on failure, returns the error to its own caller, usually unchanged. That is **error propagation**: it carries the error up to the code that can actually handle or report it.',
      'Two conventions dominate. The Linux kernel uses the **negative errno convention**: return 0, or a negative code such as `-EINVAL` (bad argument) or `-ENOMEM` (out of memory). The libc style returns NULL or -1 and puts the reason in **errno**, a thread-local int declared in <errno.h>. **strerror** turns a code into text such as "Invalid argument".',
      'A function that fails halfway must also **undo** what it already did, such as freeing what it allocated. The `goto cleanup` pattern from the goto lesson gives every failure one **cleanup path** that releases resources in one place. **Check, undo, pass it up.**',
    ],
    terms: [
      { term: 'Error propagation', meaning: 'Passing an error code from a failed call up to the caller instead of handling or hiding it locally.' },
      { term: 'errno', meaning: 'A thread-local int set by many library functions to say why they failed; <errno.h> names the codes (EINVAL, ENOMEM, ...).' },
      { term: 'Negative errno convention', meaning: 'Return 0 on success or -ECODE on failure, as the Linux kernel does.' },
      { term: 'strerror', meaning: 'Returns a text description of an errno code, such as "Invalid argument" for EINVAL.' },
      { term: 'Cleanup path', meaning: 'A single block at the end of a function, reached with goto, that releases what was acquired before a failure.' },
    ],
    program: { realOnly: true, note: 'bring_up(0): port_open rejects the size with -EINVAL, and bring_up passes it up unchanged; main prints the code and strerror\'s text. bring_up(4) succeeds. Step into port_open to see where the fail: label would take a failed allocation.', code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>

struct port { int *rx, *tx; };

static int port_open(struct port *p, size_t slots) {   // 0 or a negative errno code
    if (slots == 0) return -EINVAL;
    p->rx = calloc(slots, sizeof *p->rx);
    if (!p->rx) goto fail;
    p->tx = calloc(slots, sizeof *p->tx);
    if (!p->tx) goto fail;
    return 0;
fail:                                       // one cleanup path: undo what already succeeded
    free(p->rx);
    p->rx = NULL;
    return -ENOMEM;
}
static int bring_up(struct port *p, size_t slots) {
    int rc = port_open(p, slots);
    if (rc) return rc;                      // propagate the code unchanged
    printf("up with %zu slots\\n", slots);
    return 0;
}
int main(void) {
    struct port p = { NULL, NULL };
    int rc = bring_up(&p, 0);
    printf("bring_up(0) = %d: %s\\n", rc, strerror(-rc));
    rc = bring_up(&p, 4);
    printf("bring_up(4) = %d\\n", rc);
    free(p.rx);
    free(p.tx);
    return rc ? 1 : 0;
}
` },
    internals: [
      '**Report.** Returning `-EINVAL` keeps the error in the return value: it is easy to propagate (`int rc = f(); if (rc) return rc;`) and nothing else can overwrite it. errno is thread-local, so it is safe with threads, but read it right after the failing call: a later library call may change it, and functions set it only on failure, never to 0 on success. The numeric codes are platform-specific: on Linux, EINVAL is 22, ENOMEM 12, ENOENT 2.',
      '**Clean up.** If the second calloc fails, the first allocation must be released. Every failure jumps to `fail:`. free(p->rx) works whether or not rx was allocated, because a failed calloc stored NULL there and `free(NULL)` does nothing. With more resources, release them in reverse order of acquisition, often with several labels (err_free_tx:, err_free_rx:).',
      '**Pass it up.** Never swallow an error. A function that detects a failure and then returns success hides it from every caller above, who carry on as if the work were done. Either handle the error completely (and document that) or pass it up. Printing a message is not handling it.',
    ],
    experiments: [
      'Example 1: bring_up(&p, 0). port_open returns -EINVAL, which is -22 on Linux. bring_up sees a nonzero rc and returns it unchanged. main prints `bring_up(0) = -22: Invalid argument`. strerror takes the positive code, so main passes -rc.',
      'Example 2: suppose the second calloc fails. p->rx holds a valid allocation, p->tx is NULL. goto fail frees p->rx, sets it to NULL so no one frees it twice, and returns -ENOMEM (-12, "Cannot allocate memory").',
      'Example 3: the libc style. `FILE *f = fopen("/nonexistent", "r");` returns NULL and sets errno to ENOENT; `perror("fopen")` then prints `fopen: No such file or directory`. The return value says that it failed; errno says why.',
      'Add a third step to bring_up that can fail (for example, a check that slots is at most 1024). Make sure the memory from port_open is freed on that failure too.',
    ],
    debug: {
      brief: 'The MTU 20000 is invalid, and set_mtu says so, but the program still reports `port configured, mtu 1500`.',
      code: `#include <stdio.h>

// 0 on success, -1 if v is not a valid MTU for this switch (mtu unchanged then)
static int set_mtu(int *mtu, int v) {
    if (v < 68 || v > 9216) return -1;
    *mtu = v;
    return 0;
}
// 0 on success, or the error code from the step that failed
static int configure_port(int *mtu, int v) {
    int rc = set_mtu(mtu, v);
    if (rc) printf("  set_mtu(%d) failed: %d\\n", v, rc);
    return 0;
}
int main(void) {
    int mtu = 1500;
    if (configure_port(&mtu, 20000) == 0)
        printf("port configured, mtu %d\\n", mtu);
    else
        printf("port not configured\\n");
    return 0;
}
`,
      hint: 'What does configure_port return after set_mtu fails? Compare it with its comment.',
      rootCause: 'configure_port detects the failure and prints it, then returns 0 anyway: the error is swallowed. Its comment promises to return the failing step\'s code, so main trusts the 0 and reports success with the old MTU.',
      fix: 'Propagate the code: `if (rc) { printf(...); return rc; }`, or simply `return set_mtu(mtu, v);` and let the caller decide what to print.',
    },
    quiz: [
      { q: 'A function returns -ENOSPC. On Linux, ENOSPC is 28. What integer does the caller receive?', options: ['28', '-28', '0', '-1'], answer: 1, explain: 'The negative errno convention returns minus the code: -28. strerror(28) gives "No space left on device".' },
      { q: 'Why can the fail: path in port_open call free(p->rx) even when the first calloc failed?', options: ['free checks errno first', 'The failed calloc stored NULL in p->rx, and free(NULL) does nothing', 'The operating system frees it anyway', 'goto resets memory'], answer: 1, explain: 'A failed calloc returns NULL, which was stored in p->rx, and free(NULL) is defined to do nothing.' },
      { q: 'fopen fails and sets errno. The program then calls printf before reading errno. What can it rely on?', options: ['errno still holds fopen\'s code', 'errno is 0', 'Nothing: printf may have changed errno', 'errno holds printf\'s return value'], answer: 2, explain: 'Library functions may change errno even when they succeed. Save it (int e = errno;) or use it immediately after the failing call.' },
      { q: 'In `int rc = port_open(p, n); if (rc) return rc;` what is the second statement doing?', options: ['Handling the error', 'Propagating the error to the caller', 'Ignoring the error', 'Retrying the call'], answer: 1, explain: 'It passes the code up unchanged, so a caller with more context can report or handle it.' },
    ],
    practical: { task: 'Name the standard C function that returns the text for an errno code, for example "Invalid argument" for EINVAL.', accept: ['strerror', 'strerror()', 'strerror(errno)'], hint: 'It is declared in <string.h>.', explain: 'strerror(code) returns a description of the error; perror(prefix) prints one for the current errno.' },
  }),
];
