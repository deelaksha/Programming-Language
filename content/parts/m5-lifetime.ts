import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 5, status: 'ready' });

// m5-lifetime split into two one-idea lessons: how long objects live, and who must end a heap block's life.
// No program uses an object outside its lifetime: that only appears in debug code.
export const parts: Lesson[] = [
  L({
    id: 'm5-lifetime.1', title: 'Lifetime',
    summary: 'An object\'s lifetime is the part of the run during which it exists, and its storage duration decides how long that is.',
    prerequisites: ['m5-segments', 'm5-frames', 'm3-scope'],
    intro: [
      'Every object has a **lifetime**: the part of the run during which storage is reserved for it and it keeps its value. Before or after its lifetime the object does not exist. A pointer that still holds its address is a **dangling pointer**, and using it is undefined behaviour.',
      'The object\'s **storage duration** decides how long it lives. **Static storage**: globals and `static` locals live for the whole run and start as 0 unless initialized. **Automatic storage**: ordinary locals and parameters live from entry into their block until the block ends (in practice, in the function\'s stack frame). **Allocated**: blocks from malloc live until they are freed; the next part and the malloc lesson cover them. A fourth one, **thread**, belongs to `_Thread_local` objects, one per thread.',
      '**Scope is where a NAME can be used; lifetime is when the OBJECT exists.** Scope is a compile-time idea, lifetime a run-time one. A `static` local has block scope (only its function can name it) but static lifetime (it survives between calls).',
    ],
    terms: [
      { term: 'Lifetime', meaning: 'The period of the run during which an object exists and keeps its value.' },
      { term: 'Storage duration', meaning: 'Static, automatic, allocated or thread: it decides the lifetime.' },
      { term: 'Static storage', meaning: 'Globals and static locals: one object for the whole run, zero unless initialized.' },
      { term: 'Automatic storage', meaning: 'Ordinary locals and parameters: a new object each time the block is entered, gone when it ends.' },
      { term: 'Dangling pointer', meaning: 'A pointer that still holds the address of an object whose lifetime has ended.' },
    ],
    program: { code: `#include <stdio.h>

int total;                      // static storage: the whole run, starts at 0

int next_id(void) {
    static int id = 0;          // static local: one object, kept between calls
    return ++id;
}

int square(int x) {
    int tmp = x * x;            // automatic: a new tmp for every call
    return tmp;                 // the VALUE is copied out to the caller
}

int main(void) {
    int first = next_id();
    int second = next_id();
    printf("ids: %d %d\\n", first, second);
    total = square(7);
    printf("total = %d\\n", total);
    {
        int scoped = 5;         // automatic: lives until the closing brace
        printf("scoped = %d\\n", scoped);
    }
    return 0;
}
`, note: 'Watch the regions. total and id sit in data/BSS for the whole run, and id keeps its value between the two calls, so the ids are 1 and 2. tmp appears in square\'s frame and disappears when square returns; only its value travels back. scoped exists only between its braces.' },
    internals: [
      '**Load.** Static objects are laid out by the compiler in .data (initialized to non-zero) or .bss (zero), and the loader maps them before main starts. So `static int id = 0;` is initialized once, before the first call, not each time next_id runs.',
      '**Reserve.** Automatic objects exist exactly as long as their block in the abstract machine. In practice gcc reserves the whole frame at function entry, so a variable in an inner block may share a stack slot with another block\'s variable. After the function returns, its slots are reused by the next call.',
      '**End.** C17 6.2.4p2: "The value of a pointer becomes indeterminate when the object it points to reaches the end of its lifetime." Even printing or comparing a dangling pointer is technically undefined, not only dereferencing it.',
    ],
    experiments: [
      'Example 1: `int next_id(void) { static int id = 0; return ++id; }` called twice gives 1, then 2. The single static object id survives between the calls; the initializer ran only once.',
      'Example 2: remove `static` from that line and the two calls give 1 and 1. Now id is automatic: every call creates a new id, sets it to 0, increments it, and the object dies when the call returns.',
      'Example 3: `int square(int x) { int tmp = x * x; return tmp; }` is correct even though tmp dies at the return. `return tmp;` copies the VALUE 49 out to the caller; only returning `&tmp` (its address) would leave the caller with a dangling pointer.',
    ],
    debug: {
      brief: 'make_counter returns a pointer to a counter. gcc warns, and a real run crashes on the first *c += 1. The simulator shows why.',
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
`,
      hint: 'When does count stop existing?',
      rootCause: 'count is an automatic object in make_counter\'s frame; its lifetime ends when make_counter returns, so the returned address dangles and *c += 1 is undefined behaviour. The simulator reports a read and a write to memory "whose lifetime has ended". gcc warns "function returns address of local variable" (-Wreturn-local-addr) and, on x86-64 Linux with gcc 13 at -O0, actually returns NULL instead, so the real program dies with SIGSEGV at *c += 1.',
      fix: 'Give the counter a longer lifetime: make it `static int count = 0;`, or let the caller own it (int count = 0; in main, and pass &count to a function that updates it).',
    },
    quiz: [
      { q: 'What is the lifetime of a static local variable?', options: ['The whole program run', 'Until its function returns', 'Until free is called on it', 'Until the end of its block'], answer: 0, explain: 'static gives static storage duration, whatever the scope: one object for the whole run.' },
      { q: 'What do the two calls print?', code: `int tick(void) { int n = 0; return ++n; }\n/* in main: */ printf("%d %d\\n", tick(), tick());`, options: ['1 1', '1 2', '0 1', 'undefined'], answer: 0, explain: 'n is automatic: every call makes a new n starting at 0, so both calls return 1.' },
      { q: 'char *f(void) { char buf[8] = "hi"; return buf; } The returned pointer is…', options: ['dangling: buf\'s lifetime ended when f returned', 'valid until free', 'valid until the next call to f', 'a pointer to a copy of the string'], answer: 0, explain: 'buf is automatic; it dies with f\'s frame.' },
      { q: 'Scope or lifetime: which one is a run-time property?', options: ['Lifetime', 'Scope', 'Both', 'Neither'], answer: 0, explain: 'Scope is where a name is visible in the source; lifetime is when the object exists during the run.' },
    ],
    practical: { task: 'Run the program. What two ids does the first line print?', accept: ['1 2', '1, 2', '1 and 2', 'ids: 1 2'], hint: 'The static id survives between calls.', explain: 'The static local is set to 0 once; each call increments the same object, giving 1 then 2.' },
  }),

  L({
    id: 'm5-lifetime.2', title: 'Ownership transfer',
    summary: 'A heap block has no scope to end it, so exactly one owner must free it. Returning it hands that duty to the caller.',
    prerequisites: ['m5-lifetime.1'],
    intro: [
      'The pair **malloc / free** (from stdlib.h) controls heap blocks. `malloc(n)` reserves n bytes with **allocated** storage duration and returns their address, or NULL if it fails. `free(p)` ends the block\'s lifetime. Nothing else does: no closing brace and no return ends it. The malloc lesson covers both calls in detail; here they are only tools.',
      'C has no garbage collector, so programs follow a convention called ownership: **each block has exactly one owner, which frees it once**. Code that receives a pointer only to use it during a call may **borrow** it: it must neither free it nor keep it after returning.',
      'A function that returns a block it allocated makes an **ownership transfer** to its caller. Its comment should say so ("the caller must free the result"), because the type `char *` does not say who owns the memory. snprintf works the other way round: the caller allocates the buffer and owns it, and snprintf only borrows it.',
    ],
    terms: [
      { term: 'malloc / free', meaning: 'Reserve a block of n bytes on the heap / end that block\'s lifetime.' },
      { term: 'Owner', meaning: 'The code responsible for freeing a block, exactly once.' },
      { term: 'Borrow', meaning: 'Use an object through a pointer during a call, without becoming responsible for freeing it.' },
      { term: 'Ownership transfer', meaning: 'Handing the duty to free a block to other code, for example by returning it.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdlib.h>

// Contract: returns a new block; the CALLER must free() it.
char *make_name(const char *prefix, int n) {
    char *s = malloc(32);
    if (s == NULL) return NULL;
    snprintf(s, 32, "%s%d", prefix, n);
    return s;                              // ownership passes to the caller
}

// Borrows dst only for the call: never frees it, never keeps it.
void copy_into(char *dst, size_t cap, const char *src) {
    snprintf(dst, cap, "%s", src);
}

int main(void) {
    char *name = make_name("Ethernet", 4);  // main now OWNS this block
    if (name == NULL) return 1;
    char local[16];
    copy_into(local, sizeof local, name);   // lend both to copy_into
    printf("name = %s, copy = %s\\n", name, local);
    free(name);                             // the owner frees it, once
    name = NULL;
    return 0;
}
`, note: 'The block made in make_name outlives make_name\'s frame: s dies at the return, but the block does not, and its address travels to main. From then on main is the owner and frees it exactly once. copy_into only borrows local and name; it frees nothing.' },
    internals: [
      '**Reach.** The heap block has no name and no scope. Only pointers lead to it, and it lives until someone passes one of them to free. If every pointer is lost first, the block can never be freed: a leak (the heap-bugs lesson).',
      '**Pattern.** Common ownership patterns: create/destroy pairs (malloc/free, fopen/fclose, port_new/port_free); "caller allocates" APIs such as snprintf(buf, cap, ...), where the caller owns buf; reference counting for shared objects (the Linux kernel\'s kref); and arena or pool allocators that free many objects at once.',
      '**Clear.** Setting the owner\'s pointer to NULL right after free (name = NULL;) makes a later accidental free(name) harmless, because free(NULL) does nothing. It does not help other copies of the address, which still dangle.',
    ],
    experiments: [
      'Example 1: `char *s = make_name("Vlan", 10);` gives the caller a block holding "Vlan10". The caller now owns it, so the matching `free(s);` belongs in the caller, not in make_name.',
      'Example 2: `void print_name(const char *s) { printf("%s\\n", s); }` only borrows s. Calling `print_name(name);` and then `free(name);` in main is correct: the borrower never frees, the owner frees once.',
      'Example 3: if make_name used `char s[32];` instead and returned s, the caller would get a dangling pointer: s is automatic and dies at the return. malloc gives the result a lifetime that ends only at free.',
    ],
    debug: {
      brief: 'show() is only lent a label, but it frees it. A real run aborts; the simulator stops at the faulty line. Who owns label?',
      code: `#include <stdio.h>
#include <stdlib.h>

/* prints a label; it is only lent the pointer */
void show(char *label) {
    printf("label: %s\\n", label);
    free(label);
}

int main(void) {
    char label[16] = "uplink";
    show(label);
    printf("still have: %s\\n", label);
    return 0;
}
`,
      hint: 'Where does label live, and who created it?',
      rootCause: 'label is main\'s automatic array, not a malloc block, and main owns it. show only borrows it, yet calls free: undefined behaviour. The simulator stops with "free(): invalid pointer". glibc 2.39 on x86-64 Linux detected it too and aborted with SIGABRT (its message was "double free or corruption (out)"); with stdout redirected to a file, even the "label:" line was lost, because abort does not flush stdout\'s buffer.',
      fix: 'Delete free(label); from show. A borrower never frees. Only the owner frees, and only blocks that came from malloc.',
    },
    quiz: [
      { q: 'A function is documented "returns a newly allocated string". Who frees the result?', options: ['The caller, exactly once', 'The function, before it returns', 'Nobody: it is freed when the caller returns', 'The operating system, right away'], answer: 0, explain: 'Ownership is transferred to the caller.' },
      { q: 'void log_name(const char *s) only prints s. Should it free s?', options: ['No: it only borrows s', 'Yes: every function that receives a pointer frees it', 'Only if s is not NULL', 'Only if s is longer than 8 characters'], answer: 0, explain: 'The borrower must not free; that is the owner\'s job.' },
      { q: 'When does a block from malloc stop existing?', options: ['When free is called on it', 'When the function that called malloc returns', 'When the pointer variable goes out of scope', 'At the next call to malloc'], answer: 0, explain: 'Allocated storage lives until free. Losing every pointer to it does not end its lifetime; it leaks.' },
      { q: 'In the program, which function owns the block holding "Ethernet4" when printf runs?', options: ['main', 'make_name', 'copy_into', 'snprintf'], answer: 0, explain: 'make_name returned it, transferring ownership to main, which frees it.' },
    ],
    practical: { task: 'Change the call to make_name("Vlan", 10) and run. What does the program print?', accept: ['name = vlan10, copy = vlan10', 'name = vlan10,copy = vlan10', 'vlan10'], hint: 'snprintf joins the prefix and the number.', explain: 'make_name builds "Vlan10" in a new block; copy_into copies it into local.' },
  }),
];
