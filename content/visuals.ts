// Visual walkthroughs for lessons: a short program per concept, executed by the C simulator (or, for
// concepts the simulator does not support, a recorded gcc + gdb run `viz-<lesson id>`), and shown as the
// Visual Execution diagram step by step. Learners watch the concept happen without writing a program.
// Every snippet is run by tests/visuals.test.ts (simulator and gcc).

export interface Visual {
  /** what to watch, one sentence */
  watch: string;
  code: string;
  /** 'real': needs gcc (structs, malloc…): replayed from public/recorded/viz-<lesson>.json.gz */
  mode?: 'sim' | 'real';
  expect?: string;
}

const prog = (body: string, head = '') => `#include <stdio.h>
${head}
int main(void) {
${body}
    return 0;
}
`;

export const VISUALS: Record<string, Visual> = {
  'm5-addrof': {
    watch: 'x is created, &x puts its address into ptr, then ptr is used to read x, write x, and is re-pointed at y. pp shows that ptr has an address of its own.',
    code: prog(`    int x = 13;              // an int object
    int *ptr = &x;           // &x: the address of x, stored in ptr
    int r = *ptr;            // read through ptr: r gets 13
    *ptr = *ptr + 5;         // write through ptr: x becomes 18
    int y = 7;
    ptr = &y;                // ptr now stores the address of y
    *ptr = 1;                // writes y; x keeps 18
    int **pp = &ptr;         // &ptr: the pointer's OWN address
    printf("%d %d %d %d\\n", x, y, r, **pp);`),
    expect: '18 1 13 1\n',
  },
  'm5-ptrdecl': {
    watch: 'Each pointer is an 8-byte object. q is NULL (no arrow); r is declared first and receives an address later.',
    code: prog(`    int speed = 100;
    int *p = &speed;         // declared and initialized
    int *q = NULL;           // points nowhere, on purpose
    int *r;                  // no value yet
    r = &speed;
    *r = *p + 1;
    printf("%d %d\\n", speed, q == NULL);`),
    expect: '101 1\n',
  },
  'm5-voidnull': {
    watch: 'pp → ptr → x: following two arrows. Changing *pp re-points ptr; changing **pp changes x.',
    code: prog(`    int x = 1, y = 2;
    int *ptr = &x;
    int **pp = &ptr;         // pointer to a pointer
    **pp = 10;               // two hops: x becomes 10
    *pp = &y;                // one hop: ptr now points to y
    **pp = 20;               // y becomes 20
    printf("%d %d\\n", x, y);`),
    expect: '10 20\n',
  },
  'm5-passptr': {
    watch: 'swap receives copies of two addresses; its parameters point back into main’s frame, so the writes change a and b.',
    code: `#include <stdio.h>

void swap(int *p, int *q) {
    int t = *p;
    *p = *q;
    *q = t;
}

int main(void) {
    int a = 3, b = 8;
    swap(&a, &b);
    printf("a=%d b=%d\\n", a, b);
    return 0;
}
`,
    expect: 'a=8 b=3\n',
  },
  'm5-arrays': {
    watch: 'p starts at a[0]; p + 1 moves by sizeof(int) = 4 bytes to the next element; *p reads the element the arrow points at.',
    code: prog(`    int a[4] = {10, 20, 30, 40};
    int *p = a;              // the array name gives &a[0]
    int first = *p;
    p = p + 2;               // two elements on: &a[2]
    *p = 99;                 // a[2] changes
    p--;
    printf("%d %d %d\\n", first, *p, a[2]);`),
    expect: '10 20 99\n',
  },
  'm5-lifetime': {
    watch: 'make() returns the address of its local n: after the return the frame is gone and the pointer is dangling.',
    code: `#include <stdio.h>

int *make(void) {
    int n = 5;
    int *p = &n;
    return p;                // returns the address of a local
}

int main(void) {
    int *d = make();         // d points into a frame that no longer exists
    printf("%d\\n", d != 0);
    return 0;
}
`,
    expect: '1\n',
  },
  'm3-vars': {
    watch: 'A definition reserves bytes and stores the value; assignment overwrites the same bytes.',
    code: prog(`    int count = 5;           // 4 bytes on the stack
    char grade = 'B';        // 1 byte: the code 66
    count = count * 3;
    grade = grade + 1;       // 'C'
    printf("%d %c\\n", count, grade);`),
    expect: '15 C\n',
  },
  'm3-incdec': {
    watch: 'i++ uses the old value, ++i the new one; both add 1 to i.',
    code: prog(`    int i = 5;
    int a = i++;             // a = 5, then i = 6
    int b = ++i;             // i = 7, then b = 7
    int c = i-- - 1;
    printf("%d %d %d %d\\n", a, b, c, i);`),
    expect: '5 7 6 6\n',
  },
  'm3-precedence': {
    watch: 'The expression tree shows which operations combine first: * and / before + and -.',
    code: prog(`    int a = 2, b = 3, c = 4;
    int r1 = a + b * c;      // 2 + (3 * 4)
    int r2 = (a + b) * c;
    int r3 = a * b - c / a;
    printf("%d %d %d\\n", r1, r2, r3);`),
    expect: '14 20 4\n',
  },
  'm3-logic': {
    watch: 'Each condition is computed to 0 or 1; && stops early when the left side is 0.',
    code: prog(`    int age = 20, member = 0;
    int adult = age >= 18;
    int both = adult && member;
    if (adult || member) {
        both = both + 10;
    }
    printf("%d %d\\n", adult, both);`),
    expect: '1 10\n',
  },
  'm3-if': {
    watch: 'The condition is evaluated to true or false, and only one branch runs.',
    code: prog(`    int t = 31;
    int fan = 0;
    if (t > 30) {
        fan = 2;
    } else {
        fan = 1;
    }
    printf("fan %d\\n", fan);`),
    expect: 'fan 2\n',
  },
  'm3-switch': {
    watch: 'switch jumps to the matching case; without break it falls through to the next one.',
    code: prog(`    int day = 2, n = 0;
    switch (day) {
    case 1: n = 10; break;
    case 2: n = 20;          // no break here, so it falls through
        /* fall through */
    case 3: n = n + 1; break;
    default: n = -1;
    }
    printf("%d\\n", n);`),
    expect: '21\n',
  },
  'm3-for': {
    watch: 'init once, then: check the condition, run the body, update — until the condition is false.',
    code: prog(`    int sum = 0;
    for (int i = 1; i <= 3; i++) {
        sum = sum + i;
    }
    printf("sum %d\\n", sum);`),
    expect: 'sum 6\n',
  },
  'm3-while': {
    watch: 'The condition is checked before every pass; the loop ends the first time it is false.',
    code: prog(`    int n = 20, steps = 0;
    while (n > 1) {
        n = n / 2;
        steps++;
    }
    printf("%d steps\\n", steps);`),
    expect: '4 steps\n',
  },
  'm3-break': {
    watch: 'break leaves the loop at once; continue skips to the next check.',
    code: prog(`    int found = -1;
    int a[5] = {4, 7, 9, 12, 5};
    for (int i = 0; i < 5; i++) {
        if (a[i] % 2) continue;
        if (a[i] > 10) { found = i; break; }
    }
    printf("%d\\n", found);`),
    expect: '3\n',
  },
  'm3-nested': {
    watch: 'The inner loop runs completely for each pass of the outer loop.',
    code: prog(`    int cells = 0;
    for (int r = 0; r < 2; r++) {
        for (int c = 0; c < 3; c++) {
            cells++;
        }
    }
    printf("%d\\n", cells);`),
    expect: '6\n',
  },
  'm3-functions': {
    watch: 'The call creates a frame for area, copies 3 and 4 into w and h, and the result comes back to main.',
    code: `#include <stdio.h>

int area(int w, int h) {
    int a = w * h;
    return a;
}

int main(void) {
    int r = area(3, 4);
    printf("%d\\n", r);
    return 0;
}
`,
    expect: '12\n',
  },
  'm3-callstack': {
    watch: 'Each call stacks a new frame on top; each return removes the top frame.',
    code: `#include <stdio.h>

int square(int n) {
    return n * n;
}

int sumsq(int a, int b) {
    return square(a) + square(b);
}

int main(void) {
    int s = sumsq(2, 3);
    printf("%d\\n", s);
    return 0;
}
`,
    expect: '13\n',
  },
  'm3-scope': {
    watch: 'The inner x is a different object (a different address) from the outer x; it disappears at the }.',
    code: prog(`    int x = 1;
    {
        int x = 2;           // shadows the outer x
        x = x + 10;
    }
    x = x + 100;
    printf("%d\\n", x);`),
    expect: '101\n',
  },
  'm3-recursion': {
    watch: 'Each call of fact adds a frame with its own n; the results multiply on the way back.',
    code: `#include <stdio.h>

int fact(int n) {
    if (n <= 1) return 1;
    return n * fact(n - 1);
}

int main(void) {
    int f = fact(4);
    printf("%d\\n", f);
    return 0;
}
`,
    expect: '24\n',
  },
  'm3-arrays': {
    watch: 'The elements sit next to each other; a[i] selects one cell, 4 bytes after the previous.',
    code: prog(`    int a[4] = {3, 1, 4, 1};
    a[1] = 9;
    int i = 3;
    a[i] = a[0] + a[1];
    printf("%d %d\\n", a[1], a[3]);`),
    expect: '9 12\n',
  },
  'm3-strings': {
    watch: 'A string is a char array ending with a 0 byte; changing one char changes one cell.',
    code: prog(`    char s[6] = "hello";
    s[0] = 'j';
    int n = 0;
    while (s[n] != '\\0') n++;
    printf("%s %d\\n", s, n);`),
    expect: 'jello 5\n',
  },
  'm3-overflow': {
    watch: 'An unsigned char wraps from 255 to 0; watch its single byte.',
    code: prog(`    unsigned char u = 250;
    u = u + 10;              // 260 does not fit: 260 - 256 = 4
    unsigned int big = 4294967295u;
    big = big + 1;           // wraps to 0
    printf("%d %u\\n", u, big);`),
    expect: '4 0\n',
  },
  'm3-bitwise': {
    watch: 'Compare the bits of the values before and after each operation.',
    code: prog(`    unsigned int flags = 0x0F;
    flags = flags & 0x06;    // keep only bits 1 and 2
    flags = flags | 0x80;    // set bit 7
    flags = flags ^ 0x02;    // toggle bit 1
    unsigned int shifted = flags << 4;
    printf("%x %x\\n", flags, shifted);`),
    expect: '84 840\n',
  },
  'm3-conversions': {
    watch: 'Converting changes the bytes kept: a char keeps only the lowest byte; -1 as unsigned is all ones.',
    code: prog(`    int big = 300;
    char small = (char)big;  // keeps the low byte: 300 - 256 = 44
    int neg = -1;
    unsigned int u = (unsigned int)neg;
    long wide = big;         // widened: same value, 8 bytes
    printf("%d %u %ld\\n", small, u, wide);`),
    expect: '44 4294967295 300\n',
  },
  'm3-storage': {
    watch: 'calls lives in static storage (not in the frame), so it keeps its value between calls; local is new each time.',
    code: `#include <stdio.h>

int tick(void) {
    static int calls = 0;
    int local = 0;
    calls++;
    local++;
    return calls * 10 + local;
}

int main(void) {
    int a = tick();
    int b = tick();
    printf("%d %d\\n", a, b);
    return 0;
}
`,
    expect: '11 21\n',
  },
  'm3-ub': {
    watch: 'The write to a[3] lands outside the array: C does not check, the simulator flags it.',
    code: prog(`    int a[3] = {1, 2, 3};
    int after = 0;
    a[3] = 7;                // index 3 does not exist
    printf("%d\\n", a[0]);`),
    expect: '1\n',
  },
  'm3-struct': {
    mode: 'real',
    watch: 'The members sit at fixed offsets inside one object; p->x writes the member through a pointer.',
    code: `#include <stdio.h>

struct point {
    char tag;
    int x, y;
};

int main(void) {
    struct point a = {'A', 1, 2};
    struct point *p = &a;
    p->x = 10;
    a.y = a.x + 5;
    printf("%c %d %d %zu\\n", a.tag, a.x, a.y, sizeof a);
    return 0;
}
`,
    expect: 'A 10 15 12\n',
  },
  'm3-union': {
    mode: 'real',
    watch: 'All members share the same bytes: writing f changes what u reads.',
    code: `#include <stdio.h>

union word {
    unsigned int u;
    unsigned char b[4];
};

int main(void) {
    union word w;
    w.u = 0x11223344;
    w.b[0] = 0xff;           // the lowest byte (little-endian)
    printf("%x\\n", w.u);
    return 0;
}
`,
    expect: '112233ff\n',
  },
  'm5-strstruct': {
    mode: 'real',
    watch: 'Each node is a struct on the heap; the next member of one node points at the next node.',
    code: `#include <stdio.h>
#include <stdlib.h>

struct node {
    int value;
    struct node *next;
};

int main(void) {
    struct node *head = NULL;
    for (int v = 3; v >= 1; v--) {
        struct node *n = malloc(sizeof *n);
        n->value = v;
        n->next = head;
        head = n;
    }
    printf("%d %d %d\\n", head->value, head->next->value, head->next->next->value);
    return 0;
}
`,
    expect: '1 2 3\n',
  },
  'm5-heapbugs': {
    mode: 'real',
    watch: 'malloc creates a block; after free(p) the arrow turns red: p still holds the address of a released block.',
    code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int *p = malloc(4 * sizeof *p);
    p[0] = 42;
    int *alias = p;
    free(p);                 // the block is released
    p = NULL;                // p is safe again; alias still dangles
    printf("%d\\n", alias != NULL);
    return 0;
}
`,
    expect: '1\n',
  },
  'm3-printf': {
    watch: 'Each printf call turns values into characters by its format: width, alignment, base and escape sequences. Watch them reach the terminal.',
    code: prog(`    int n = 42;
    char c = 'A';
    printf("[%d] [%5d] [%-5d]\\n", n, n, n);   // width and alignment
    printf("hex %x, octal %o, char %c\\n", n, n, c);
    printf("100%% done\\tnext\\n");            // %% and a tab
    n = n + 1;
    printf("%d is %s\\n", n, n % 2 ? "odd" : "even");`),
    expect: '[42] [   42] [42   ]\nhex 2a, octal 52, char A\n100% done\tnext\n43 is odd\n',
  },
  'm3-fixedwidth': {
    mode: 'real',
    watch: 'Each fixed-width type has exactly the size its name says: uint8_t wraps at 256, int32_t stops at INT32_MAX, and PRIu64 prints a 64-bit value portably.',
    code: `#include <stdio.h>
#include <stdint.h>
#include <inttypes.h>

int main(void) {
    uint8_t  small = 250;
    small = small + 10;          // 260 does not fit: wraps to 4
    int32_t  big = INT32_MAX;    // 2147483647
    uint64_t huge = 1;
    huge = huge << 40;           // needs more than 32 bits
    uint16_t port = 0x1F90;      // 8080
    printf("%" PRIu8 " %" PRId32 " %" PRIu64 " %" PRIu16 "\\n", small, big, huge, port);
    return 0;
}
`,
    expect: '4 2147483647 1099511627776 8080\n',
  },
  'm3-goto': {
    mode: 'real',
    watch: 'The second step fails, so goto jumps to the cleanup labels: only what was acquired is released, in reverse order.',
    code: `#include <stdio.h>
#include <stdlib.h>

static int setup(int fail_second) {
    int rc = -1;
    int *a = malloc(16);
    if (!a) goto out;
    int *b = fail_second ? NULL : malloc(16);
    if (!b) goto free_a;          // second step failed: undo the first
    rc = 0;
    free(b);
free_a:
    free(a);
out:
    return rc;
}

int main(void) {
    int r = setup(1);
    printf("setup returned %d\\n", r);
    return 0;
}
`,
    expect: 'setup returned -1\n',
  },
  'm3-linkage': {
    mode: 'real',
    watch: 'counter is a static global: one object, visible only in this file, alive for the whole run. bump() is a static function; total is a global other files could use through an extern declaration.',
    code: `#include <stdio.h>

int total = 0;                 // external linkage: other .c files may declare "extern int total;"
static int counter = 0;        // internal linkage: only this file sees it

static void bump(int by) {     // internal linkage: not visible to the linker
    counter = counter + 1;
    total = total + by;
}

extern int total;              // a declaration: refers to the same object, creates nothing

int main(void) {
    bump(5);
    bump(7);
    printf("counter %d, total %d\\n", counter, total);
    return 0;
}
`,
    expect: 'counter 2, total 12\n',
  },
  'm3-enum': {
    mode: 'real',
    watch: 'An enum variable is an integer whose values have names: watch s change from IDLE (0) to RUNNING (5) to DONE (6).',
    code: `#include <stdio.h>

enum state { IDLE, RUNNING = 5, DONE };   // 0, 5, 6

int main(void) {
    enum state s = IDLE;
    int steps = 0;
    while (s != DONE) {
        switch (s) {
        case IDLE:    s = RUNNING; break;
        case RUNNING: s = DONE;    break;
        default:      break;
        }
        steps = steps + 1;
    }
    printf("state %d after %d steps\\n", s, steps);
    return 0;
}
`,
    expect: 'state 6 after 2 steps\n',
  },
  'm3-typedef': {
    mode: 'real',
    watch: 'typedef creates no objects: u32, point and binop are new names for existing types. The variables made with them look exactly like the originals.',
    code: `#include <stdio.h>

typedef unsigned int u32;                 // a name for an integer type
typedef struct { int x, y; } point;       // a name for a struct type
typedef int (*binop)(int, int);           // a name for a function-pointer type

static int add(int a, int b) { return a + b; }

int main(void) {
    u32 flags = 0x10u;
    point p = { 3, 4 };
    binop f = add;
    int r = f(p.x, p.y);
    printf("%u %d %zu\\n", flags, r, sizeof(point));
    return 0;
}
`,
    expect: '16 7 8\n',
  },
  'm3-bitfields': {
    mode: 'real',
    watch: 'Three members share one 4-byte unit: setting mode changes only bits 1–3 of the same bytes.',
    code: `#include <stdio.h>

struct flags {
    unsigned up   : 1;    // bit 0
    unsigned mode : 3;    // bits 1-3: 0..7
    unsigned prio : 4;    // bits 4-7: 0..15
};

int main(void) {
    struct flags f = { 0, 0, 0 };
    f.up = 1;
    f.mode = 5;
    f.prio = 9;
    f.mode = f.mode + 3;  // 8 does not fit in 3 bits: wraps to 0
    printf("up %u mode %u prio %u, sizeof %zu\\n", f.up, f.mode, f.prio, sizeof f);
    return 0;
}
`,
    expect: 'up 1 mode 0 prio 9, sizeof 4\n',
  },
  'm3-standards': {
    mode: 'real',
    watch: 'Each line uses a feature from a different standard; __STDC_VERSION__ tells the program which standard it was compiled with.',
    code: `#include <stdio.h>
#include <stdbool.h>

struct pt { int x, y; };

int main(void) {
    bool ok = true;                         // C99: bool
    struct pt p = { .y = 2, .x = 1 };       // C99: designated initializers
    for (int i = 0; i < 2; i++)             // C99: declaration in for
        p.x = p.x + i;
    _Static_assert(sizeof(int) >= 2, "int too small");   // C11
    long v = __STDC_VERSION__;              // 201710 for C17
    printf("%d %d %d %s\\n", ok, p.x, p.y, v >= 201112L ? "C11 or later" : "older");
    return 0;
}
`,
    expect: '1 2 2 C11 or later\n',
  },
  'm5-funcptr': {
    mode: 'real',
    watch: 'op holds the address of a function: the arrow goes to add(), then to mul(). Calling op(6, 7) runs whichever function it points to.',
    code: `#include <stdio.h>

static int add(int a, int b) { return a + b; }
static int mul(int a, int b) { return a * b; }

int main(void) {
    int (*op)(int, int) = add;     // the address of add's machine code
    int r1 = op(6, 7);             // calls add
    op = mul;                      // now points at mul
    int r2 = op(6, 7);             // calls mul
    int (*table[2])(int, int) = { add, mul };   // a dispatch table
    int r3 = table[1](2, 3);
    printf("%d %d %d\\n", r1, r2, r3);
    return 0;
}
`,
    expect: '13 42 6\n',
  },
  'm5-objrep': {
    mode: 'real',
    watch: 'b points at the first byte of x: reading through unsigned char shows x\'s bytes lowest address first (little-endian). memcpy copies a float\'s bytes into an integer without breaking aliasing rules.',
    code: `#include <stdio.h>
#include <string.h>
#include <stdint.h>

int main(void) {
    uint32_t x = 0x11223344;
    unsigned char *b = (unsigned char *)&x;   // allowed: any object may be read as bytes
    unsigned first = b[0];                    // 0x44 on little-endian
    float f = 1.0f;
    uint32_t bits;
    memcpy(&bits, &f, sizeof bits);           // the defined way to see a float's bits
    printf("%02x %08x\\n", first, bits);
    return 0;
}
`,
    expect: '44 3f800000\n',
  },
  'm6-stdlib': {
    mode: 'real',
    watch: 'strtol reports where the number ended through end; calloc returns zeroed memory; realloc may move the block, so its result replaces the old pointer.',
    code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    const char *text = "123abc";
    char *end;
    long n = strtol(text, &end, 10);   // stops at 'a'; end points there
    int *v = calloc(2, sizeof *v);     // two ints, both 0
    v[0] = (int)n;
    int *bigger = realloc(v, 4 * sizeof *v);   // may move the block
    if (!bigger) { free(v); return 1; }
    v = bigger;
    v[3] = abs(-9);
    printf("%ld rest=%s %d %d %d\\n", n, end, v[0], v[1], v[3]);
    free(v);
    return 0;
}
`,
    expect: '123 rest=abc 123 0 9\n',
  },
  'm6-errno-assert': {
    mode: 'real',
    watch: 'The return value says that a call failed; only then does errno say why. Watch errno change from 0 to ENOENT (2) and to ERANGE (34).',
    code: `#include <stdio.h>
#include <errno.h>
#include <stdlib.h>
#include <assert.h>

int main(void) {
    errno = 0;
    FILE *f = fopen("/no/such/file", "r");   // fails: returns NULL
    int open_err = (f == NULL) ? errno : 0;  // ENOENT = 2
    errno = 0;
    long v = strtol("99999999999999999999", NULL, 10);   // too large
    int range_err = errno;                   // ERANGE = 34; v is LONG_MAX
    assert(v > 0);                           // an assumption, checked at run time
    printf("%d %d\\n", open_err, range_err);
    return 0;
}
`,
    expect: '2 34\n',
  },
  'm6-allocator': {
    mode: 'real',
    watch: 'A first-fit allocator over a 256-byte arena: each block starts with a header (size, free). Allocating splits the free block; freeing marks it free again.',
    code: `#include <stdio.h>
#include <stddef.h>

struct hdr { size_t size; int free; struct hdr *next; };   // 24 bytes

static _Alignas(16) unsigned char arena[256];
static struct hdr *head;

static void *my_alloc(size_t n) {
    n = (n + 15) & ~(size_t)15;                 // round up to 16
    for (struct hdr *h = head; h; h = h->next) {
        if (!h->free || h->size < n) continue;
        if (h->size >= n + sizeof *h + 16) {    // split off the rest
            struct hdr *rest = (struct hdr *)((unsigned char *)(h + 1) + n);
            rest->size = h->size - n - sizeof *h;
            rest->free = 1;
            rest->next = h->next;
            h->size = n;
            h->next = rest;
        }
        h->free = 0;
        return h + 1;                           // the memory after the header
    }
    return NULL;
}

static void my_free(void *p) { ((struct hdr *)p - 1)->free = 1; }

int main(void) {
    head = (struct hdr *)arena;
    head->size = sizeof arena - sizeof *head;
    head->free = 1;
    head->next = NULL;
    char *a = my_alloc(10);
    char *b = my_alloc(20);
    my_free(a);
    printf("%td %td %zu\\n", a - (char *)arena, b - (char *)arena, head->next->size);
    return 0;
}
`,
    expect: '24 64 32\n',
  },
  'm7-variadic': {
    mode: 'real',
    watch: 'sum() receives a count and then any number of ints: va_arg reads them one at a time from where the caller left them.',
    code: `#include <stdio.h>
#include <stdarg.h>

static int sum(int count, ...) {
    va_list ap;
    va_start(ap, count);             // start after the last named parameter
    int total = 0;
    for (int i = 0; i < count; i++)
        total = total + va_arg(ap, int);
    va_end(ap);
    return total;
}

int main(void) {
    int a = sum(3, 10, 20, 30);
    int b = sum(1, 5);
    printf("%d %d\\n", a, b);
    return 0;
}
`,
    expect: '60 5\n',
  },
  'm7-api': {
    mode: 'real',
    watch: 'Callers get only a pointer to a counter and a few functions; each call reports success or an error code, and the caller checks it.',
    code: `#include <stdio.h>
#include <stdlib.h>

/* --- counter.h: the public API --- */
typedef struct counter counter;          // opaque: callers cannot see the members
enum { CNT_OK = 0, CNT_EINVAL = -1, CNT_EOVERFLOW = -2 };

/* --- counter.c: the implementation --- */
struct counter { int value; int max; };

counter *counter_new(int max) {
    counter *c = malloc(sizeof *c);
    if (c) { c->value = 0; c->max = max; }
    return c;
}
int counter_add(counter *c, int n) {
    if (!c || n < 0) return CNT_EINVAL;
    if (c->value + n > c->max) return CNT_EOVERFLOW;
    c->value = c->value + n;
    return CNT_OK;
}
void counter_free(counter *c) { free(c); }

/* --- main.c: a caller --- */
int main(void) {
    counter *c = counter_new(10);
    int e1 = counter_add(c, 4);
    int e2 = counter_add(c, 20);         // would pass the maximum
    int e3 = counter_add(c, -1);
    printf("%d %d %d\\n", e1, e2, e3);
    counter_free(c);
    return 0;
}
`,
    expect: '0 -2 -1\n',
  },
};
