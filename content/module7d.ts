import { Lesson } from '../lib/lesson-types';

// Module 7, part D: advanced C (structures, function pointers, variadics, intrusive lists, state machines,
// reference counting, API design) and three networking labs built from them.
const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 7, status: 'ready' });

export const module7d: Lesson[] = [
  // ------------------------------------------------------------------ 1
  L({
    id: 'm7-structs', title: 'Nested and packed structures', level: 'intermediate',
    summary: 'A struct can contain another struct. The compiler pads members to their alignment; packed removes that padding so a struct can match a wire format byte for byte.',
    prerequisites: ['m3-struct', 'm3-union', 'm1-endian'],
    intro: [
      'A **nested structure** is a struct member whose type is itself a struct. Packet metadata might hold a `struct vlan_tag` inside a `struct pkt_meta`. You reach the inner fields with two dots, `m.tag.tci`, or `p->tag.tci` through a pointer. Nesting names a group of fields once so many structs can reuse it, and a **designated initializer** names the members it sets at any depth: `{ .in_port = 3, .tag = { .tci = 100 } }`.',
      'As the structures lesson showed, the compiler places each member at an offset that is a multiple of its **alignment** and inserts **padding** bytes where needed. A nested struct is placed like any other member: at a multiple of its own alignment, which is the strictest alignment of its members. Its internal padding comes with it.',
      'Padding is invisible inside one program. It matters as soon as bytes leave the program: a network header, a file format, a hardware register block. Such a **wire format** is fixed by a specification, byte by byte. An Ethernet header is exactly 14 bytes: 6 destination, 6 source, 2 EtherType. One padding byte and the struct no longer describes the wire.',
      'A **packed structure** has no padding. `__attribute__((packed))` (a gcc and clang extension, not standard C; `#pragma pack(1)` is the MSVC-compatible spelling) places each member right after the previous one and gives the struct alignment 1. **Packed removes padding; the price is unaligned members.** An **unaligned access** costs extra instructions on some CPUs and is only safe through the struct itself. A **_Static_assert** on sizeof turns an accidental layout change into a compile error. In the lab, place members one at a time and watch where padding appears, then pack the struct or reorder its members largest-first and compare sizeof. The program checks the same numbers with real gcc and parses a real Ethernet header.',
    ],
    terms: [
      { term: 'Nested structure', meaning: 'A struct used as the type of a member of another struct.' },
      { term: 'Designated initializer', meaning: 'C99 syntax that names the member being initialized: { .in_port = 3, .tag = { .tci = 100 } }.' },
      { term: 'Alignment', meaning: 'The number an object\'s address must be a multiple of. On x86-64 Linux, uint16_t: 2, uint32_t: 4, uint64_t and pointers: 8.' },
      { term: 'Padding', meaning: 'Unused bytes the compiler inserts between members, or at the end (tail padding), to keep members aligned.' },
      { term: 'Packed structure', meaning: 'A struct declared with __attribute__((packed)): no padding, alignment 1. A compiler extension.' },
      { term: 'Wire format', meaning: 'The exact byte layout of data on a network or in a file, defined by a protocol specification.' },
      { term: 'Unaligned access', meaning: 'Reading or writing a multi-byte value at an address that is not a multiple of its size.' },
      { term: '_Static_assert', meaning: 'A C11 compile-time check: compilation fails with your message if the condition is false.' },
    ],
    lab: { id: 'm7-layout', props: { preset: 'nested' }, caption: 'Pick a struct and step through it: each step places one member at the next offset its alignment allows, and the byte grid fills in with the member\'s name or with hatched padding. Tick "packed" and step again, or tick "largest alignment first" to reorder. The nested preset shows a struct vlan_tag inside struct pkt_meta; the Ethernet header needs no padding at all.' },
    program: { realOnly: true, note: 'Real gcc on x86-64. Compare the two sizeof lines with the lab, then look at the EtherType: the bytes 08 06 read on a little-endian CPU give 0x0608 until they are swapped.', code: `#include <stdio.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>

struct vlan_tag {                 // 802.1Q tag: 4 bytes
    uint16_t tpid;
    uint16_t tci;
};

struct pkt_meta {                 // natural layout: the compiler may add padding
    uint8_t in_port;
    struct vlan_tag tag;          // a nested struct is just a member whose type is a struct
    uint32_t hash;
};

struct pkt_meta_packed {          // same members, no padding at all
    uint8_t in_port;
    struct vlan_tag tag;
    uint32_t hash;
} __attribute__((packed));

// An Ethernet header is exactly 14 bytes on the wire
struct eth_hdr {
    uint8_t  dst[6];
    uint8_t  src[6];
    uint16_t type;
} __attribute__((packed));
_Static_assert(sizeof(struct eth_hdr) == 14, "eth_hdr must match the wire format");

int main(void) {
    struct pkt_meta m = { .in_port = 3, .tag = { .tpid = 0x8100, .tci = 100 }, .hash = 0xdeadbeef };
    printf("m.tag.tci = %u (two dots: member of a member)\\n", (unsigned)m.tag.tci);

    printf("pkt_meta:        sizeof %zu, tag at %zu, hash at %zu\\n", sizeof(struct pkt_meta),
           offsetof(struct pkt_meta, tag), offsetof(struct pkt_meta, hash));
    printf("pkt_meta_packed: sizeof %zu, tag at %zu, hash at %zu\\n", sizeof(struct pkt_meta_packed),
           offsetof(struct pkt_meta_packed, tag), offsetof(struct pkt_meta_packed, hash));

    // Parse raw frame bytes by copying them into the packed header
    const uint8_t frame[14] = { 0xff, 0xff, 0xff, 0xff, 0xff, 0xff,
                                0x02, 0x00, 0x00, 0x00, 0x00, 0x0a,
                                0x08, 0x06 };                 // EtherType 0x0806 = ARP
    struct eth_hdr h;
    memcpy(&h, frame, sizeof h);
    printf("src ends in %02x, type as read on x86-64: 0x%04x\\n", h.src[5], (unsigned)h.type);
    printf("type in network byte order: 0x%04x\\n", (unsigned)((h.type >> 8) | (h.type << 8)) & 0xffff);
    return 0;
}
` },
    internals: [
      '**The layout rules (x86-64 System V ABI).** A scalar\'s alignment is its size. A struct\'s alignment is the largest alignment of its members, and its size is rounded up to a multiple of that alignment, so that in an array every element starts aligned. In `struct pkt_meta`, in_port is at 0, the nested tag (alignment 2) at 2 after one padding byte, and hash (alignment 4) at 6 rounded up to 8: 12 bytes. The C standard itself only says padding may exist; the exact rules come from the platform ABI.',
      '**What packed changes.** With `__attribute__((packed))` on the struct, every member gets alignment 1 and the struct has alignment 1: in_port 0, tag 1, hash 5, sizeof 9. Packing the outer struct does not repack a nested struct type that was declared without packed: its own internal padding stays. A packed struct also makes arrays of it unaligned, because there is no tail padding.',
      '**The cost of unaligned access.** x86-64 allows unaligned loads and stores; they are usually as fast as aligned ones unless they cross a cache-line boundary. Some other architectures (older ARM cores, SPARC, many microcontrollers) fault or need several instructions. Because gcc knows a packed member may be unaligned, it generates safe code when you access it as `h.type`. Taking its address loses that knowledge: `uint32_t *p = &pk.hash;` makes gcc warn "taking address of packed member ... may result in an unaligned pointer value" (-Waddress-of-packed-member, on by default since gcc 9).',
      '**Packed is not about byte order.** Packing removes padding; it does not change how a multi-byte field is stored. On the wire, protocols use big-endian (network byte order), while x86-64 is little-endian, so the EtherType bytes 08 06 read as 0x0608. Convert with `ntohs()` from <arpa/inet.h> (POSIX) or by swapping bytes, as the program does.',
      '**Portable alternatives.** Many codebases avoid packed structs for parsing and instead copy each field out of the byte buffer with `memcpy` at known offsets, then convert byte order. That works with any compiler and alignment. When a packed struct is used, a `_Static_assert(sizeof(struct eth_hdr) == 14, "...")` next to it turns an accidental layout change into a compile error. The Linux kernel uses both styles: `struct ethhdr` is declared with `__attribute__((packed))` in its uapi header.',
    ],
    experiments: [
      'In the lab, choose struct port_stats and step through it. Predict where each padding byte goes before pressing Next. Then tick "largest alignment first": how many bytes are saved without packing?',
      'In the program, add a uint64_t member to the end of struct pkt_meta and predict the new sizeof before running (hint: where does offset 12 round up to?).',
      'Remove __attribute__((packed)) from struct eth_hdr. The _Static_assert still passes. Why? Then add a uint32_t member and watch it fail.',
      'Add `uint32_t *p = &((struct pkt_meta_packed){0}).hash;` to main and read the warning gcc prints.',
    ],
    debug: {
      brief: 'A message header on the wire is 5 bytes: a 1-byte type and a 4-byte little-endian length of 64. The program copies the header into a struct and prints len = 3434850816. Find out which bytes ended up in len.',
      realOnly: true,
      code: `#include <stdio.h>
#include <stdint.h>
#include <string.h>

// Wire format: 1 byte type, then a 4-byte little-endian length: 5 bytes in total
struct msg_hdr {
    uint8_t  type;
    uint32_t len;
};

int main(void) {
    // type 1, len 64, then three payload bytes
    const uint8_t wire[8] = { 0x01, 0x40, 0x00, 0x00, 0x00, 0xaa, 0xbb, 0xcc };
    struct msg_hdr h = {0};
    memcpy(&h, wire, sizeof h);
    printf("sizeof h = %zu, type = %u, len = %u\\n", sizeof h, (unsigned)h.type, (unsigned)h.len);
    return 0;
}
`,
      hint: 'Print sizeof h. How many bytes did memcpy copy, and at what offset does len start?',
      rootCause: 'struct msg_hdr is not packed, so gcc puts 3 padding bytes after type and len at offset 4: sizeof is 8, not 5. memcpy copied 8 bytes; the length bytes 40 00 00 landed in the padding and len got wire[4..7] = 00 aa bb cc, which is 0xccbbaa00 = 3434850816 read little-endian.',
      fix: 'Declare the struct with __attribute__((packed)) and add _Static_assert(sizeof(struct msg_hdr) == 5, "wire size"), or skip the struct: h.type = wire[0]; memcpy(&h.len, wire + 1, 4);.',
    },
    quiz: [
      { q: 'On x86-64 Linux, what is sizeof(struct outer)?', code: 'struct in    { uint16_t s; uint32_t i; };\nstruct outer { char c; struct in in; char d; };', options: ['8', '10', '12', '16'], answer: 3, explain: 'struct in is 8 bytes with alignment 4 (s at 0, 2 padding, i at 4). In outer: c at 0, in at 4, d at 12, then 3 tail padding bytes to reach a multiple of 4: 16. Checked with gcc 13.3.' },
      { q: 'Now struct outer is declared __attribute__((packed)) (struct in is not). sizeof?', options: ['7', '8', '10', '16'], answer: 2, explain: 'Packing removes padding in outer: 1 + 8 + 1 = 10. The 2 padding bytes inside struct in remain, because that type was not packed.' },
      { q: 'A packed header has a uint16_t type field holding the wire bytes 08 00 (IPv4). On x86-64, h.type == ?', options: ['0x0800', '0x0008', '0x8000', 'It depends on packing'], answer: 1, explain: 'x86-64 is little-endian: the first byte, 08, is the low byte, so the value is 0x0008. Packing only removes padding; ntohs() gives 0x0800.' },
    ],
    practical: { task: 'struct s { char a; double b; char c; } on x86-64 Linux is 24 bytes. What is its sizeof with __attribute__((packed))?', accept: ['10'], hint: 'No padding at all.', explain: '1 + 8 + 1 = 10 bytes, alignment 1.' },
  }),

  // ------------------------------------------------------------------ 2
  L({
    id: 'm7-funcptr', title: 'Function pointers, callbacks and dispatch tables',
    summary: 'A function pointer holds the address of a function. Use it to pass behaviour to other code as a callback, or to replace a long switch with a dispatch table of handlers.',
    prerequisites: ['m3-functions', 'm3-typedef', 'm3-arrays'],
    intro: [
      'A function lives in memory like data: its machine code starts at an address. A **function pointer** is a variable that holds that address. `int (*fn)(int, int) = op_add;` declares fn as a pointer to a function taking two ints and returning int, and points it at op_add; `fn(2, 3)` then calls op_add. Here op_add is a **function designator**: a function name used as a value converts to its address automatically. The parentheses around `*fn` matter: without them, `int *fn(int, int)` declares a function returning `int *`.',
      'The syntax is hard to read, so almost everyone names the type with typedef: `typedef int (*op_fn)(int a, int b, int *out);`. Now `op_fn f;` is a pointer to any function with that exact signature, and the compiler checks every assignment and call against it.',
      'A **callback** is a function you pass to other code so that it can call you back. `qsort` does not know how to compare your elements, so you give it a compare function. GUI toolkits, event loops, timers and the Linux kernel all work this way: "when this happens, call this function". Many callback APIs also take a context pointer (void *ctx) and pass it through unchanged, so the callback can reach the caller\'s data.',
      'A **dispatch table** is an array of function pointers indexed by a number: an **opcode**, a command id, a message type. `table[op](a, b, &out)` replaces a long `switch`, and adding a command means adding a table entry. **Check the index and the pointer before every call through the table.** The Linux kernel\'s `struct net_device_ops` and `struct file_operations` are each an **ops struct**: a table of named function pointers that each driver fills in with its own handlers. In the lab, follow one call: the bounds check, the address of the table entry, the 8-byte pointer loaded from it, the NULL check, and the **indirect call** into the handler.',
    ],
    terms: [
      { term: 'Function pointer', meaning: 'A variable holding the address of a function. Declared as return_type (*name)(parameter types).' },
      { term: 'Function designator', meaning: 'A function\'s name used in an expression. It converts to a pointer automatically, so op_add and &op_add are the same.' },
      { term: 'Callback', meaning: 'A function passed as an argument so the receiver can call it later.' },
      { term: 'Context pointer (void *ctx)', meaning: 'An extra argument a callback API passes through unchanged, so the callback can reach the caller\'s data.' },
      { term: 'Dispatch table', meaning: 'An array (or struct) of function pointers; a number or name selects which function runs.' },
      { term: 'Indirect call', meaning: 'A call whose target address is read from a register or memory at run time, instead of being fixed in the instruction.' },
      { term: 'Opcode', meaning: 'A number that identifies an operation, used here as the index into the table.' },
      { term: 'ops struct', meaning: 'A struct of named function pointers (open, stop, xmit…) that a driver fills in: a dispatch table with names instead of indexes.' },
    ],
    lab: { id: 'm7-dispatch', caption: 'Enter an opcode and two operands and press dispatch. The steps show the bounds check, the address table + opcode × 8 of the entry, the function pointer stored there, the NULL check, and the call stack growing as dispatch calls the handler through the pointer. Try opcode 4 (a NULL entry), 9 (out of range) and opcode 3 with b = 0.' },
    program: { realOnly: true, note: 'Step into dispatch and then into table[op](...): the debugger lands in a different handler each time round the loop, chosen only by the index. qsort calls by_value several times; for_each calls add_to once per element.', code: `#include <stdio.h>
#include <stdlib.h>

typedef int (*op_fn)(int a, int b, int *out);   // pointer to a function taking (int, int, int *)

static int op_add(int a, int b, int *out) { *out = a + b; return 0; }
static int op_sub(int a, int b, int *out) { *out = a - b; return 0; }
static int op_mul(int a, int b, int *out) { *out = a * b; return 0; }
static int op_div(int a, int b, int *out) {
    if (b == 0) return -1;                       // refuse: division by zero is undefined
    *out = a / b;
    return 0;
}

// The dispatch table: the opcode is the index
static op_fn table[] = { op_add, op_sub, op_mul, op_div, NULL };
#define N_OPS (sizeof table / sizeof table[0])

static int dispatch(unsigned op, int a, int b, int *out) {
    if (op >= N_OPS || table[op] == NULL)        // bounds check, then NULL check
        return -1;
    return table[op](a, b, out);                 // indirect call
}

// A callback for qsort: negative, zero or positive like strcmp
static int by_value(const void *x, const void *y) {
    int a = *(const int *)x, b = *(const int *)y;
    return (a > b) - (a < b);
}

// A callback with a context pointer: the caller's data travels through void *
static void for_each(const int *v, size_t n, void (*fn)(int, void *), void *ctx) {
    for (size_t i = 0; i < n; i++)
        fn(v[i], ctx);
}
static void add_to(int x, void *ctx) { *(int *)ctx += x; }

int main(void) {
    int r = 0;
    for (unsigned op = 0; op < 6; op++) {
        if (dispatch(op, 12, 4, &r) == 0) printf("op %u: %d\\n", op, r);
        else                              printf("op %u: rejected\\n", op);
    }
    int v[] = { 42, 7, 19, 3 };
    qsort(v, 4, sizeof v[0], by_value);
    printf("sorted: %d %d %d %d\\n", v[0], v[1], v[2], v[3]);
    int sum = 0;
    for_each(v, 4, add_to, &sum);
    printf("sum via callback: %d\\n", sum);
    printf("table[1] == op_sub: %s\\n", table[1] == op_sub ? "yes" : "no");
    return 0;
}
` },
    internals: [
      '**What a function pointer contains.** On x86-64 Linux it is simply the 8-byte address of the function\'s first instruction. `table[op](a, b, out)` compiles to: load table[op] (address table + op × 8) into a register, then `call *%rax`, an indirect call. A direct call `op_add(...)` encodes the target in the instruction itself. Indirect calls are slightly harder for the CPU to predict and usually cannot be inlined, which is why hot paths sometimes prefer a switch.',
      '**Types must match.** Calling a function through a pointer of an incompatible type is undefined behaviour, even if it seems to work. That is why qsort\'s comparator takes `const void *` parameters and casts inside, rather than being declared with `const int *`. C17 also does not define converting a function pointer to `void *` or back; POSIX requires it to work for dlsym(), so on Linux it does.',
      '**Validate before you call.** An index from outside (a packet, a file, a user) must be bounds-checked: reading table[9] of a 5-entry table is undefined behaviour, and the "pointer" found there is whatever bytes follow the array. Calling a NULL function pointer is undefined too; on Linux it typically jumps to address 0, which is unmapped, and the process gets SIGSEGV. Making the table `static const` puts it in read-only memory, so a memory-corruption bug cannot overwrite the pointers; attackers target writable function pointers for exactly that reason.',
      '**Callbacks need context.** A plain function pointer carries no data. APIs therefore pass a `void *ctx` (also called user data or cookie) along with the function: `for_each(v, n, add_to, &sum)` hands &sum back to add_to on every call. qsort has no context parameter, which is why comparators that need extra state end up using globals; glibc\'s qsort_r and C11\'s optional qsort_s add one.',
      '**Ops structs in the kernel (listing only, not runnable here).** A network driver fills in a table such as `static const struct net_device_ops my_ops = { .ndo_open = my_open, .ndo_stop = my_stop, .ndo_start_xmit = my_xmit };`. When you run `ip link set eth0 up`, the kernel calls `dev->netdev_ops->ndo_open(dev)` without knowing which driver it is talking to. This is how C does what other languages call interfaces or virtual methods.',
    ],
    experiments: [
      'In the lab, run opcodes 0 to 3 with the same operands and compare the addresses loaded from the table. Then try opcode 4 and opcode 9 and note which check stops each one.',
      'In the program, add op_mod (a % b, refusing b == 0) at index 4 instead of NULL. Which other lines need to change? (None: N_OPS is computed from the table.)',
      'Change by_value so the array is sorted in descending order and predict the output. Why can the shortcut `return a - b;` give wrong results for large ints?',
      'Make table `static const op_fn table[]` and then try to assign `table[0] = op_sub;` in main. Read the compiler error.',
    ],
    debug: {
      brief: 'A command dispatcher prints "show 1" and "clear 2" and then the process is killed by a signal before "done". Step into run(2, 3).',
      realOnly: true,
      code: `#include <stdio.h>

typedef void (*handler_fn)(int arg);

static void cmd_show(int arg)  { printf("show %d\\n", arg); }
static void cmd_clear(int arg) { printf("clear %d\\n", arg); }

// index 2 is reserved for a command that is not implemented yet
static handler_fn handlers[4] = { cmd_show, cmd_clear, NULL, cmd_show };

static void run(unsigned cmd, int arg) {
    if (cmd >= 4) {
        printf("bad command %u\\n", cmd);
        return;
    }
    handlers[cmd](arg);
}

int main(void) {
    setvbuf(stdout, NULL, _IOLBF, 0);   // line-buffered: each line appears before a crash
    run(0, 1);
    run(1, 2);
    run(2, 3);
    printf("done\\n");
    return 0;
}
`,
      hint: 'What does handlers[2] contain?',
      rootCause: 'Entry 2 is NULL (a reserved command). run() checks the bounds but not for NULL, so handlers[2](arg) is a call through a null function pointer: undefined behaviour. On x86-64 Linux the CPU jumps to address 0, which is not mapped, and the kernel kills the process with SIGSEGV.',
      fix: 'Check the entry too: if (cmd >= 4 || handlers[cmd] == NULL) { printf("bad command %u\\n", cmd); return; }. Or fill unused slots with a cmd_unsupported handler so every entry is callable.',
    },
    quiz: [
      { q: 'Which declaration makes fp a pointer to a function taking a char * and returning int?', options: ['int *fp(char *);', 'int (*fp)(char *);', 'int (*fp(char *));', '(int *)fp(char *);'], answer: 1, explain: 'The parentheses bind * to fp first: fp is a pointer, to a function (char *), returning int. Option A declares a function returning int *.' },
      { q: 'static op_fn table[5]; on x86-64. If table starts at 0x4020, where is table[3]?', options: ['0x4023', '0x402c', '0x4038', '0x4050'], answer: 2, explain: 'Each function pointer is 8 bytes: 0x4020 + 3 × 8 = 0x4020 + 0x18 = 0x4038.' },
      { q: 'qsort(v, 4, sizeof v[0], by_value): who calls by_value?', options: ['main, once per element', 'qsort, as many times as its algorithm needs', 'The compiler, at compile time', 'Nobody until main calls it'], answer: 1, explain: 'by_value is a callback: qsort calls it whenever it must compare two elements. How many times depends on qsort\'s algorithm and the data.' },
      { q: 'An opcode read from a packet is used as table[op]() with no checks, and op is 200. What does C17 say?', options: ['It calls table[0]', 'It is a compile error', 'Undefined behaviour', 'It returns -1'], answer: 2, explain: 'Reading past the array is undefined behaviour, and so is calling whatever bytes were read as a function. In practice it may crash or, worse, jump to attacker-controlled code.' },
    ],
    practical: { task: 'Write the typedef for a pointer type named handler_t to a function that takes an int and returns void.', accept: ['typedef void (*handler_t)(int);', 'typedef void (*handler_t)(int)', 'typedef void(*handler_t)(int);', 'typedef void (* handler_t)(int);'], hint: 'Start from void handler(int); and replace the name with (*handler_t).', explain: 'typedef void (*handler_t)(int); then handler_t h = my_func; h(5);' },
  }),

  // ------------------------------------------------------------------ 3
  L({
    id: 'm7-variadic', title: 'Generic APIs and variadic functions',
    summary: 'Generic code in C works on void *, an element size and callbacks; _Generic chooses by type at compile time; variadic functions like printf take a variable number of arguments.',
    prerequisites: ['m7-funcptr', 'm3-printf', 'm3-conversions'],
    intro: [
      'C has no templates or generics, yet qsort sorts arrays of any type and printf prints any mix of values. A **generic API** works on raw memory: it takes a `void *` to the data, the size of one element, and a callback that knows the real type. The recipe is qsort\'s: `void qsort(void *base, size_t n, size_t size, int (*cmp)(const void *, const void *));`. Inside, the code steps through memory `size` bytes at a time with a `char *` and never looks inside an element: only cmp does. So one function can find the largest MTU in an int array and the last name in an array of strings.',
      'A **variadic function** accepts a variable number of extra arguments, written `...` in its parameter list. It walks them with **va_list, va_start, va_arg, va_end** from `<stdarg.h>`: declare a `va_list`, call `va_start(ap, last_named_param)`, fetch each argument with `va_arg(ap, type)`, and finish with `va_end(ap)`. **The function is not told how many arguments there are, or their types.** It must learn that from a fixed argument: a count (`sum_ints(3, 10, 20, 30)`), a format string (printf\'s `%d %s`), or a sentinel such as a final NULL.',
      'The extra arguments go through the **default argument promotions**: char and short arrive as int, float as double. To forward them to another function, use a **v-function (vprintf)**: a variant that takes a va_list instead of `...`. C11 added **_Generic**, which picks an expression at compile time by the type of its argument: `_Generic((x), int: "int", double: "double", default: "other")`. It is how <tgmath.h> makes `sqrt(x)` call sqrtf, sqrt or sqrtl automatically.',
      'The trade-off: all three give up some type checking. The compiler cannot verify that cmp matches the array, or that the arguments match the format, unless you help it. gcc\'s **format attribute** does this for printf-like functions.',
    ],
    terms: [
      { term: 'Generic API', meaning: 'A function that works on data of any type, usually through void *, an element size and callbacks.' },
      { term: 'void *', meaning: 'A pointer to memory of unknown type. Any object pointer converts to and from it without a cast; you cannot dereference it or do arithmetic on it in standard C.' },
      { term: 'Variadic function', meaning: 'A function with ... in its parameter list, accepting extra arguments of unspecified number and type.' },
      { term: 'va_list, va_start, va_arg, va_end', meaning: 'The <stdarg.h> type and macros that walk the extra arguments one by one.' },
      { term: 'Default argument promotions', meaning: 'Conversions applied to arguments passed through ...: char and short become int, float becomes double.' },
      { term: 'v-function (vprintf)', meaning: 'A variant taking a va_list instead of ..., so one variadic function can forward its arguments to another.' },
      { term: 'format attribute', meaning: '__attribute__((format(printf, f, a))): tells gcc that parameter f is a printf format for arguments starting at a, so it can check them.' },
      { term: '_Generic', meaning: 'A C11 compile-time selection: chooses one of several expressions by the type of a controlling expression.' },
    ],
    program: { realOnly: true, note: 'Step into sum_ints and watch total grow as va_arg fetches each argument. In find_max, watch p + i * size advance by 4 bytes for ints and by 8 bytes for string pointers.', code: `#include <stdio.h>
#include <stdarg.h>
#include <string.h>

// Variadic: the callee cannot see how many arguments were passed, so the count comes first
static int sum_ints(int count, ...) {
    va_list ap;
    va_start(ap, count);                 // start after the last named parameter
    int total = 0;
    for (int i = 0; i < count; i++)
        total += va_arg(ap, int);        // fetch the next argument AS an int
    va_end(ap);
    return total;
}

// Forwarding: a printf-like logger. The attribute lets gcc check the format string.
__attribute__((format(printf, 2, 3)))
static void log_msg(const char *level, const char *fmt, ...) {
    va_list ap;
    va_start(ap, fmt);
    printf("[%s] ", level);
    vprintf(fmt, ap);                    // the v-version takes a va_list
    printf("\\n");
    va_end(ap);
}

// Generic API: any element type, through void *, the element size and a compare callback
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
static int cmp_str(const void *a, const void *b) {
    return strcmp(*(const char *const *)a, *(const char *const *)b);
}

// _Generic (C11): pick a result by the static type of an expression
#define type_name(x) _Generic((x), int: "int", double: "double", char *: "char *", default: "other")

int main(void) {
    printf("sum_ints(3, 10, 20, 30) = %d\\n", sum_ints(3, 10, 20, 30));
    printf("sum_ints(0) = %d\\n", sum_ints(0));
    log_msg("INFO", "port %d is %s", 5, "up");

    int mtus[] = { 1500, 9100, 576, 1280 };
    const char *names[] = { "eth0", "lo", "bond0", "eth1" };
    printf("max mtu: %d\\n", *(const int *)find_max(mtus, 4, sizeof mtus[0], cmp_int));
    printf("max name: %s\\n", *(const char *const *)find_max(names, 4, sizeof names[0], cmp_str));
    printf("%s %s %s\\n", type_name(42), type_name(1.5), type_name("x"));
    return 0;
}
` },
    internals: [
      '**How the extra arguments travel (x86-64 System V).** Variadic calls use the normal convention: the first six integer or pointer arguments go in registers rdi, rsi, rdx, rcx, r8, r9, doubles in xmm0-xmm7, the rest on the stack. The caller also sets al to the number of vector registers used. A variadic function saves those registers into a "register save area" on entry, and its va_list is a small struct (gp_offset, fp_offset, overflow_arg_area, reg_save_area) that va_arg advances. Nothing in it records the types or the count.',
      '**Default argument promotions decide what va_arg may ask for.** Arguments matching `...` are promoted: char and short to int, float to double. So `va_arg(ap, char)` or `va_arg(ap, float)` ask for a type that can never arrive. That is undefined behaviour; gcc warns "\'char\' is promoted to \'int\' when passed through \'...\'" and replaces the call with a trap instruction. Ask for int and convert: `char c = (char)va_arg(ap, int);`. Asking for more arguments than were passed, or the wrong type (`%d` given a long), is undefined as well.',
      '**Forwarding requires a v-function.** You cannot pass `...` on to another function. Instead the wrapper starts a va_list and hands it to the v-variant: log_msg calls vprintf(fmt, ap). A va_list that has been passed to another function is indeterminate afterwards; use `va_copy` if you need to walk the arguments twice.',
      '**Generic code walks memory with char *.** Standard C forbids arithmetic on void *, so find_max converts base to `const char *` and computes `p + i * size`, a byte offset. Only the callback converts an element pointer back to its real type: `*(const int *)a`. For an array of strings the elements are `const char *`, so the callback receives a pointer to a pointer and must dereference twice. Getting that level wrong compiles cleanly and compares garbage.',
      '**_Generic is resolved at compile time.** The controlling expression is not evaluated; only its type matters, after lvalue conversion, so an array decays to a pointer: "x" selects the `char *` branch. Typical uses are type-safe macros (a max() that picks the right function per type) and <tgmath.h>. It cannot inspect values or run-time types.',
    ],
    experiments: [
      'Call sum_ints(4, 1, 2, 3) (one argument short). It compiles without a warning. What does the C standard say about the result?',
      'Call log_msg("WARN", "%s", 42) and read gcc\'s warning. Then delete the format attribute from log_msg and compile again: the mistake is no longer caught.',
      'Use find_max on an array of doubles: write cmp_double and pass sizeof(double). Which lines of find_max had to change? (None.)',
      'Extend type_name with a long: branch and try type_name(42L) and type_name(\'A\'). Why is \'A\' an int?',
    ],
    debug: {
      brief: 'print_flags(2, \'U\', \'P\') should print "flags: UP". It prints "flags: " and the process dies with "Illegal instruction". gcc printed a warning: read it.',
      realOnly: true,
      code: `#include <stdio.h>
#include <stdarg.h>

// Print \`count\` single-character flags, for example 'U' 'P'
static void print_flags(int count, ...) {
    va_list ap;
    va_start(ap, count);
    for (int i = 0; i < count; i++) {
        char c = va_arg(ap, char);
        putchar(c);
    }
    va_end(ap);
    putchar('\\n');
}

int main(void) {
    printf("flags: ");
    fflush(stdout);
    print_flags(2, 'U', 'P');
    return 0;
}
`,
      hint: 'What type does a char argument have after it passes through ...?',
      rootCause: 'Arguments passed through ... undergo the default argument promotions: \'U\' and \'P\' arrive as int. va_arg(ap, char) asks for a type that cannot be there, which is undefined behaviour. gcc says so ("\'char\' is promoted to \'int\' when passed through \'...\'", "if this code is reached, the program will abort") and emits a trap instruction (ud2 on x86-64), which raises SIGILL.',
      fix: 'Fetch the promoted type and convert: char c = (char)va_arg(ap, int);. The same applies to short (use int) and float (use double).',
    },
    quiz: [
      { q: 'Inside int f(int n, ...), how does f find out how many extra arguments it got?', options: ['va_count(ap)', 'sizeof(...)', 'It cannot: the caller must encode it, e.g. in n or a format string', 'va_end returns it'], answer: 2, explain: 'Nothing in the calling convention records the count or the types. Variadic APIs pass a count, a format string, or a terminating sentinel.' },
      { q: 'A float is passed to a variadic function. What should the function use?', options: ['va_arg(ap, float)', 'va_arg(ap, double)', 'va_arg(ap, int)', 'va_arg(ap, long double)'], answer: 1, explain: 'The default argument promotions turn float into double, so the argument arrives as a double.' },
      { q: 'In a generic function with const void *base and size_t size, which expression gives the address of element i in standard C?', options: ['base + i', 'base + i * size', '(const char *)base + i * size', '(const int *)base + i'], answer: 2, explain: 'Arithmetic on void * is not allowed in standard C (gcc accepts it as an extension). Converting to char * makes the offset count bytes. (const int *)base + i assumes ints.' },
      { q: 'What does _Generic((x), int: 1, long: 2, default: 3) give for x = 5L?', options: ['1', '2', '3', 'It depends on the value of x'], answer: 1, explain: 'The L suffix makes 5L a long, so the long branch is chosen at compile time. The value is never inspected.' },
    ],
    practical: { task: 'Inside a variadic function, write the va_arg call that correctly fetches an argument the caller passed as a short.', accept: ['va_arg(ap, int)', 'va_arg(ap,int)', '(short)va_arg(ap, int)', 'va_arg(ap, int);'], hint: 'Default argument promotions.', explain: 'short is promoted to int when passed through ..., so fetch va_arg(ap, int) and convert to short if needed.' },
  }),

  // ------------------------------------------------------------------ 4
  L({
    id: 'm7-containerof', title: 'Intrusive data structures, offsetof and container_of',
    summary: 'An intrusive list puts the links inside the objects themselves. container_of subtracts offsetof to get from a pointer to the link member back to the whole object.',
    prerequisites: ['m7-dlist', 'm7-structs'],
    intro: [
      'The linked lists earlier in this module were non-intrusive: each node was a separate allocation holding a value (or a pointer to one) plus next and prev. An **intrusive data structure** turns this inside out: the object itself contains the links. A packet struct has a `node` member of type **struct list_head**, an **embedded member** stored by value, and the list strings those members together. There is no separate node to allocate or free.',
      'The generic list code only ever sees `struct list_head` pointers. It can add, remove and walk without knowing what the links are embedded in, so one implementation serves packets, timers and routes alike. An object can even sit on several lists at once by having several list_head members: all ports on one list, active ports on another. A **sentinel head**, a list_head inside no object, marks the start and end of the circular list.',
      'The catch: walking the list gives you a pointer to the **member**, not to the object. **offsetof(type, member)** from <stddef.h> is the distance in bytes from the start of the struct to that member, a constant the compiler knows from the layout. **Object address = member address minus offsetof.** The macro that does this is **container_of(ptr, type, member)**: `container_of(ptr, struct pkt, node)` turns a `struct list_head *` into the `struct pkt *` around it.',
      'The Linux kernel is built on this pattern: `struct list_head`, `hlist_node`, red-black tree nodes and many more are embedded in thousands of structures, and container_of (often through `list_entry` or `list_for_each_entry`) recovers the objects. The lab shows the arithmetic byte by byte.',
    ],
    terms: [
      { term: 'Intrusive data structure', meaning: 'A container whose link fields live inside the stored objects, instead of in separately allocated nodes.' },
      { term: 'struct list_head', meaning: 'The Linux kernel\'s doubly linked list link: just next and prev pointers to other list_heads.' },
      { term: 'Sentinel head', meaning: 'A list_head that is not inside any object and marks the start and end of a circular list.' },
      { term: 'offsetof(type, member)', meaning: 'Standard macro from <stddef.h>: the byte offset of member within type, as a size_t constant.' },
      { term: 'container_of(ptr, type, member)', meaning: 'Macro that subtracts offsetof(type, member) from ptr to get a pointer to the enclosing type object.' },
      { term: 'Embedded member', meaning: 'A struct stored by value inside another struct, as opposed to a pointer to it.' },
    ],
    lab: { id: 'm7-layout', props: { mode: 'containerof', preset: 'pkt' }, caption: 'Pick the member that p points to and step: p marks that member\'s first byte in the struct\'s byte grid (example addresses), offsetof highlights the bytes back to the start, the subtraction is done on a char * so it counts bytes, and the cast gives obj, the start of the object. Tick packed to see the offset, and therefore the arithmetic, change.' },
    program: { realOnly: true, note: 'Real memory: in the Memory tab, a.node, b.node and c.node point at each other, not at a, b and c. Step through the loop and compare pos with p: they always differ by 8.', code: `#include <stdio.h>
#include <stddef.h>

// An intrusive list: the links live INSIDE the objects
struct list_head {
    struct list_head *next, *prev;
};

// From a pointer to a member, back to the struct that contains it
#define container_of(ptr, type, member) \\
    ((type *)((char *)(ptr) - offsetof(type, member)))

static void list_init(struct list_head *h) { h->next = h->prev = h; }
static void list_add_tail(struct list_head *n, struct list_head *h) {
    n->prev = h->prev;
    n->next = h;
    h->prev->next = n;
    h->prev = n;
}

struct pkt {
    int id;
    int len;
    struct list_head node;     // embedded link: no separate node allocation
};

int main(void) {
    struct list_head rxq;
    list_init(&rxq);
    struct pkt a = { .id = 1, .len = 64 }, b = { .id = 2, .len = 1500 }, c = { .id = 3, .len = 9000 };
    list_add_tail(&a.node, &rxq);
    list_add_tail(&b.node, &rxq);
    list_add_tail(&c.node, &rxq);

    printf("offsetof(struct pkt, node) = %zu\\n", offsetof(struct pkt, node));
    // The list only knows list_head pointers; container_of recovers each pkt
    for (struct list_head *pos = rxq.next; pos != &rxq; pos = pos->next) {
        struct pkt *p = container_of(pos, struct pkt, node);
        printf("node at +%td from pkt: id=%d len=%d\\n", (char *)pos - (char *)p, p->id, p->len);
    }
    struct pkt *back = container_of(&b.node, struct pkt, node);
    printf("container_of(&b.node) == &b: %s\\n", back == &b ? "yes" : "no");
    return 0;
}
` },
    internals: [
      '**Why it is legal.** offsetof is an integer constant expression of type size_t computed from the layout. Converting the member pointer to `char *` and subtracting the offset is ordinary pointer arithmetic inside one object (the struct), and converting the result to `struct pkt *` gives a pointer to the object that really exists there. It is only correct if ptr really points at that member of a struct of that type: the macro cannot check this, and getting the member name wrong silently produces a pointer into the middle of something else.',
      '**The kernel\'s version (listing, not runnable here).** Linux defines roughly: `#define container_of(ptr, type, member) ({ void *__mptr = (void *)(ptr); static_assert(__same_type(*(ptr), ((type *)0)->member) || __same_type(*(ptr), void), "pointer type mismatch in container_of()"); ((type *)(__mptr - offsetof(type, member))); })`. It uses gcc extensions (statement expressions, arithmetic on void *, typeof) to add the type check the plain C version lacks: passing a pointer of the wrong type becomes a compile error. Our version is standard C17 without that check.',
      '**Why intrusive lists are popular in systems code.** No allocation per insertion (the link is already in the object, so adding can never fail with out-of-memory), better cache behaviour (the link and the data share cache lines), O(1) removal given only the object (no search for its node), and membership in several lists at once. The costs: the object type must know which lists it can be on, and the object must outlive its membership: freeing an object still linked corrupts the list.',
      '**Circular list with a sentinel.** The head is a list_head that is not inside any object; an empty list has head.next == head.prev == &head. Insertion and removal then need no special cases for the first or last element, and iteration stops when pos comes back to &head. container_of must never be applied to the head itself, because no object surrounds it.',
    ],
    experiments: [
      'In the lab, choose member data, then id. What is offsetof for id, and what does container_of do when the offset is 0?',
      'Tick packed in the lab with member node selected: offsetof changes from 8 to 6. Why must the C code be recompiled, but not changed, when the layout changes?',
      'In the program, move the node member to the start of struct pkt and predict the new "node at +" values.',
      'Add a second list_head named by_len to struct pkt, put only b and c on a second list, and walk it with container_of(pos, struct pkt, by_len).',
    ],
    debug: {
      brief: 'Only port 2 is on the active list, but the program prints "active port id=40 speed=9100". Port 2\'s id is 2 and its speed is 25. Where do 40 and 9100 come from?',
      realOnly: true,
      code: `#include <stdio.h>
#include <stddef.h>

struct list_head { struct list_head *next, *prev; };

#define container_of(ptr, type, member) \\
    ((type *)((char *)(ptr) - offsetof(type, member)))

static void list_init(struct list_head *h) { h->next = h->prev = h; }
static void list_add_tail(struct list_head *n, struct list_head *h) {
    n->prev = h->prev; n->next = h; h->prev->next = n; h->prev = n;
}

// One object, two lists: every port is on \`all\`; enabled ports are also on \`active\`
struct port {
    int id;
    int speed;
    struct list_head all;
    int cost;
    int mtu;
    struct list_head active;
};

int main(void) {
    struct list_head all_ports, active_ports;
    list_init(&all_ports);
    list_init(&active_ports);
    struct port p1 = { .id = 1, .speed = 10, .cost = 100, .mtu = 1500 };
    struct port p2 = { .id = 2, .speed = 25, .cost = 40, .mtu = 9100 };
    list_add_tail(&p1.all, &all_ports);
    list_add_tail(&p2.all, &all_ports);
    list_add_tail(&p2.active, &active_ports);       // only port 2 is active

    for (struct list_head *pos = active_ports.next; pos != &active_ports; pos = pos->next) {
        struct port *p = container_of(pos, struct port, all);
        printf("active port id=%d speed=%d\\n", p->id, p->speed);
    }
    return 0;
}
`,
      hint: 'Which member links the active list, and which member name does container_of use?',
      rootCause: 'The active list links the active members, but the loop calls container_of(pos, struct port, all). pos points at p2.active (offset 24), the macro subtracts offsetof(struct port, all) = 8, and the result is 16 bytes past the start of p2. Reading ->id and ->speed there reads p2.cost (40) and p2.mtu (9100). Strictly, this is undefined behaviour: the pointer does not point to a struct port.',
      fix: 'Use the member that links this list: container_of(pos, struct port, active). The kernel\'s list_for_each_entry(p, &active_ports, active) names the member once and avoids this mismatch.',
    },
    quiz: [
      { q: 'struct item { int id; double w; struct list_head link; }; on x86-64 Linux. offsetof(struct item, link)?', options: ['4', '12', '16', '24'], answer: 2, explain: 'id at 0, 4 padding bytes, w at 8 (alignment 8), link (two pointers, alignment 8) at 16.' },
      { q: 'p points to the link member of an item at address 0x1010 (offsetof = 16). container_of(p, struct item, link) is…', options: ['0x1000', '0x0f00', '0x1020', '0x1010'], answer: 0, explain: 'Member address minus offset: 0x1010 - 16 = 0x1010 - 0x10 = 0x1000.' },
      { q: 'Why does container_of cast to char * before subtracting?', options: ['To make the result const', 'So the subtraction counts bytes instead of whole list_heads', 'Because offsetof returns a char', 'It is required by the kernel only'], answer: 1, explain: 'Pointer arithmetic scales by the pointed-to size. Subtracting 8 from a struct list_head * would move back 8 × 16 = 128 bytes.' },
      { q: 'An intrusive list insertion takes an object that is already allocated. Can it fail with out-of-memory?', options: ['Yes, it allocates a node', 'No: the link is inside the object', 'Only for the first element', 'Only on 32-bit systems'], answer: 1, explain: 'No allocation is needed: insertion only writes four pointers. That is one reason kernels prefer intrusive containers.' },
    ],
    practical: { task: 'A member lives at address 0x5040 and offsetof(struct conn, member) is 0x28. Give the address of the struct conn in hex.', accept: ['0x5018', '5018', '0x00005018'], hint: '0x5040 - 0x28.', explain: '0x5040 - 0x28 = 0x5018: that is what container_of computes.' },
  }),

  // ------------------------------------------------------------------ 5
  L({
    id: 'm7-statemachine', title: 'State machines',
    summary: 'A state machine models behaviour as states, events and transitions. Written as a table indexed by [state][event], it is easy to check and extend.',
    prerequisites: ['m7-funcptr', 'm3-enum', 'm3-switch'],
    intro: [
      'Many programs react to events: a link comes up, a packet arrives, a timer fires, a user presses a key. What to do often depends on what happened before. A **finite state machine (FSM)** keeps that history in a single variable, the **state**, chosen from a small fixed set. Each **event** may cause a **transition** to another state and run an **action**.',
      'A network interface is a good example. Its **admin state** is what the administrator asked for; its **operational state** is what it can actually do. We model three states: **ADMIN_DOWN** (switched off by the administrator), **DOWN** (switched on, but no link: no **carrier** on the cable) and **UP** (switched on and linked). The events are admin_up, admin_down, link_up and link_down. link_up while ADMIN_DOWN only records that the cable is connected; the same event while DOWN moves the interface to UP.',
      'There are two common ways to write an FSM in C. A **switch on the state**, with an inner switch or if-chain on the event, is fine for a handful of cases. A **transition table** `table[state][event]`, holding the next state and an action function, makes the whole behaviour one data structure: you can print it, test every cell and see at a glance which combinations are handled. An action can contain a **guard** that chooses between targets, such as "carrier present ? UP : DOWN".',
      'The rule that keeps state machines robust: **every (state, event) pair has a defined outcome**, even if that outcome is "ignore". Bugs come from the pairs nobody thought about, such as link_down arriving while the interface is already DOWN. Protocols are specified this way: TCP\'s eleven states in RFC 793, and the interface operational states of RFC 2863 that Linux reports in `ip link` (UP, DOWN, LOWERLAYERDOWN and others).',
    ],
    terms: [
      { term: 'Finite state machine (FSM)', meaning: 'A model with a fixed set of states, a current state, and rules saying how events change it.' },
      { term: 'State', meaning: 'The summary of the past that matters for the future, here one enum value.' },
      { term: 'Event', meaning: 'An input that may change the state: a command, a signal from hardware, a timer.' },
      { term: 'Transition', meaning: 'A move from one state to another caused by an event.' },
      { term: 'Action', meaning: 'Work done during a transition, such as recording the carrier or draining a queue.' },
      { term: 'Guard', meaning: 'A condition that chooses between transitions for the same event, such as "carrier present ? UP : DOWN".' },
      { term: 'Transition table', meaning: 'A 2-D array indexed by [state][event] whose entries give the next state and the action.' },
      { term: 'Carrier', meaning: 'The physical-layer signal that a link partner is present on the cable.' },
      { term: 'Admin state / operational state', meaning: 'What the administrator asked for (up or down) vs what the interface can actually do.' },
    ],
    lab: { id: 'm7-fsm', caption: 'Press event buttons. Each event is stepped: the lookup of table[state][event] highlights one cell, the action runs, and the state diagram moves to the next state along the matching arrow. Try link_up while ADMIN_DOWN, then admin_up: the guard sends the interface straight to UP. Send admin_up twice and see the "ignore" entry handle it.' },
    program: { realOnly: true, note: 'All behaviour is in the table. Step into handle() and see that it is the same three lines for every event; only the table entry differs. The actions are function pointers, so a guard (a_enable) can pick the next state.', code: `#include <stdio.h>

enum state { S_ADMIN_DOWN, S_DOWN, S_UP, N_STATES };
enum event { E_ADMIN_UP, E_ADMIN_DOWN, E_LINK_UP, E_LINK_DOWN, N_EVENTS };

static const char *state_name[N_STATES] = { "ADMIN_DOWN", "DOWN", "UP" };
static const char *event_name[N_EVENTS] = { "admin_up", "admin_down", "link_up", "link_down" };

struct iface { enum state st; int carrier; };

// Actions: what to do on a transition. They may change the next state (a guard).
typedef enum state (*action_fn)(struct iface *, enum state next);
static enum state a_none(struct iface *i, enum state next)  { (void)i; return next; }
static enum state a_enable(struct iface *i, enum state next) { (void)next; return i->carrier ? S_UP : S_DOWN; }
static enum state a_carrier_on(struct iface *i, enum state next)  { i->carrier = 1; return next; }
static enum state a_carrier_off(struct iface *i, enum state next) { i->carrier = 0; return next; }

struct transition { enum state next; action_fn action; };

// The whole behaviour in one table: rows are states, columns are events
static const struct transition table[N_STATES][N_EVENTS] = {
    [S_ADMIN_DOWN] = { [E_ADMIN_UP]  = { S_DOWN, a_enable },        [E_ADMIN_DOWN] = { S_ADMIN_DOWN, a_none },
                       [E_LINK_UP]   = { S_ADMIN_DOWN, a_carrier_on }, [E_LINK_DOWN] = { S_ADMIN_DOWN, a_carrier_off } },
    [S_DOWN]       = { [E_ADMIN_UP]  = { S_DOWN, a_none },           [E_ADMIN_DOWN] = { S_ADMIN_DOWN, a_none },
                       [E_LINK_UP]   = { S_UP, a_carrier_on },       [E_LINK_DOWN]  = { S_DOWN, a_none } },
    [S_UP]         = { [E_ADMIN_UP]  = { S_UP, a_none },             [E_ADMIN_DOWN] = { S_ADMIN_DOWN, a_none },
                       [E_LINK_UP]   = { S_UP, a_none },             [E_LINK_DOWN]  = { S_DOWN, a_carrier_off } },
};

static void handle(struct iface *i, enum event e) {
    const struct transition *t = &table[i->st][e];
    enum state next = t->action(i, t->next);
    printf("%-10s + %-10s -> %s\\n", state_name[i->st], event_name[e], state_name[next]);
    i->st = next;
}

int main(void) {
    struct iface eth0 = { S_ADMIN_DOWN, 0 };
    enum event script[] = { E_LINK_UP, E_ADMIN_UP, E_LINK_DOWN, E_ADMIN_UP, E_LINK_UP, E_ADMIN_DOWN };
    for (size_t k = 0; k < sizeof script / sizeof script[0]; k++)
        handle(&eth0, script[k]);
    return 0;
}
` },
    internals: [
      '**Why a table.** handle() is three lines: find the entry, run its action, store the next state. Adding an event means adding a column, and the compiler helps: with designated initializers `[S_DOWN] = { [E_LINK_UP] = ... }` each cell is named, and any cell you forget is zero-initialized (state 0, action NULL), which a startup check can detect. A switch-based machine spreads the same information over many lines where a missing case or a missing break is easy to overlook (gcc -Wswitch warns about unhandled enum values, -Wimplicit-fallthrough about missing breaks).',
      '**Actions and guards.** Pure tables say "in state S on event E go to T". Real machines also need to do work and sometimes decide between targets based on data, such as carrier. Storing an action function pointer in each cell handles both: a_enable returns UP or DOWN depending on carrier. Keep guards simple and side-effect free so the table remains readable.',
      '**Events must be processed one at a time.** An FSM assumes each event sees the state left by the previous one. In an event loop that is automatic. If events come from several threads (a driver interrupt and a user command), they must be serialized, for example by a lock around handle() or by putting events on a queue that one thread drains. Otherwise two events can read the same old state and both act on it.',
      '**Real interface states.** Linux tracks admin state (the IFF_UP flag set by `ip link set dev X up`) separately from carrier (netif_carrier_on/off, called by the driver), and reports the combination as an RFC 2863 operstate. Our three-state model is a simplification of that. Switch software such as SONiC similarly keeps an admin status and an operational status per port and reacts to changes of either.',
    ],
    experiments: [
      'In the lab, find the sequence of events that goes ADMIN_DOWN → DOWN → UP → DOWN → ADMIN_DOWN, and check each cell it uses in the table.',
      'In the program, add a state S_TESTING and an event E_TEST that enters it from UP and leaves on E_ADMIN_DOWN. How many table cells must you fill?',
      'Comment out one cell of the table in the program. What happens when that (state, event) occurs? Add a check at the start of main that every action pointer is non-NULL.',
      'Rewrite handle() with a switch on the state and an inner switch on the event. Count the lines and compare.',
    ],
    debug: {
      brief: 'A switch-based link FSM. After the second link_down it prints "link went down" again, although the link was already down. gcc also printed a warning.',
      realOnly: true,
      code: `#include <stdio.h>

enum state { DOWN, UP };
enum event { LINK_UP, LINK_DOWN };

static enum state step(enum state s, enum event e) {
    switch (s) {
    case DOWN:
        if (e == LINK_UP) {
            printf("  link came up\\n");
            s = UP;
        }
    case UP:
        if (e == LINK_DOWN) {
            printf("  link went down\\n");
            s = DOWN;
        }
        break;
    }
    return s;
}

int main(void) {
    enum state s = DOWN;
    s = step(s, LINK_UP);
    printf("after link_up: %s\\n", s == UP ? "UP" : "DOWN");
    s = step(s, LINK_DOWN);
    printf("after link_down: %s\\n", s == UP ? "UP" : "DOWN");
    s = step(s, LINK_DOWN);
    printf("after another link_down: %s\\n", s == UP ? "UP" : "DOWN");
    return 0;
}
`,
      hint: 'What happens at the end of case DOWN when the event is not LINK_UP?',
      rootCause: 'case DOWN has no break, so execution falls through into case UP. In state DOWN, a LINK_DOWN event runs UP\'s code and prints "link went down" (and in a real driver would repeat the link-down actions). gcc -Wextra warns "this statement may fall through".',
      fix: 'Add break; at the end of case DOWN. If a fall-through is ever intended, mark it with a /* fall through */ comment or [[fallthrough]] (C23). A transition table avoids the problem entirely.',
    },
    quiz: [
      { q: 'In the lesson\'s model, the interface is ADMIN_DOWN with carrier = 1. Which state does admin_up lead to?', options: ['ADMIN_DOWN', 'DOWN', 'UP', 'It depends on the queue'], answer: 2, explain: 'The admin_up entry has a guard: carrier ? UP : DOWN. The link_up seen earlier set carrier, so the interface goes straight to UP.' },
      { q: 'A table-driven FSM has 4 states and 5 events. How many entries must the table define?', options: ['9', '20', '5', '4'], answer: 1, explain: 'One entry per (state, event) pair: 4 × 5 = 20, including the "ignore" entries.' },
      { q: 'link_down arrives while the interface is DOWN. In a well-designed FSM, what should happen?', options: ['Undefined behaviour', 'A defined entry runs, here "ignore"', 'The program asserts', 'The state becomes ADMIN_DOWN'], answer: 1, explain: 'Every pair needs a defined outcome. Here nothing changes, but it is a deliberate decision recorded in the table.' },
    ],
    practical: { task: 'In table[N_STATES][N_EVENTS], which index comes first when looking up the transition for the current state st and event e? Type the expression.', accept: ['table[st][e]', 'table[st][e];', '&table[st][e]'], hint: 'Rows are states.', explain: 'table[st][e]: the state selects the row, the event the column.' },
  }),

  // ------------------------------------------------------------------ 6
  L({
    id: 'm7-refcounting', title: 'Reference counting',
    summary: 'Several owners can share one object if it counts its references: each owner holds one, and the put that brings the count to zero frees it.',
    prerequisites: ['m7-containerof', 'm7-slist'],
    intro: [
      'In C you free memory yourself, so every object needs an answer to "who frees it, and when?": that is **ownership**. With exactly one owner, that owner frees it. But a received packet may be on a transmit queue, being logged and being captured all at the same time, and any of them may finish last. Free it early and the others are left with a **dangling pointer**; never free it and you have a **leak**.',
      '**Reference counting** stores a number in the object: the **reference count (refcount)**, how many owners currently hold a **reference** (a counted pointer) to it. Creating the object sets the count to 1, the creator\'s reference. Anyone who wants to keep a pointer calls **get**, which increments the count. An owner who is finished calls **put**, which decrements it; the put that brings the count to **zero** frees the object. Whoever is last cleans up, without anyone having to know who that is.',
      'The rules are simple to state and easy to break: **every get must be matched by exactly one put**, and **after your put, you must not touch the object**. A missing put leaks the object forever. An extra put (or a put by code that never did a get) frees it while others still use it, and their next access is a **use after free**. Objects that hold references to each other form a **reference cycle**: their counts never reach zero.',
      'Reference counting is everywhere in systems software: the Linux kernel\'s `struct sk_buff` (packets), `struct net_device` (dev_hold / dev_put), files and modules all have counts, built on the `refcount_t` and `kref` helpers. Outside C, C++\'s std::shared_ptr, Python objects and Swift classes use the same idea. Try both the correct pattern and the bugs in the lab.',
    ],
    terms: [
      { term: 'Ownership', meaning: 'The responsibility for eventually releasing an object.' },
      { term: 'Reference', meaning: 'An owned pointer to the object; each one is counted.' },
      { term: 'Reference count (refcount)', meaning: 'The number of references currently held, stored in the object.' },
      { term: 'get / put', meaning: 'Take a reference (count + 1) / drop a reference (count - 1, free at 0). The kernel names include refcount_inc and refcount_dec_and_test, kref_get and kref_put.' },
      { term: 'Dangling pointer', meaning: 'A pointer to memory that has been freed.' },
      { term: 'Use after free', meaning: 'Accessing an object through a dangling pointer: undefined behaviour.' },
      { term: 'Leak', meaning: 'An object that is never freed because a reference was never dropped.' },
      { term: 'Reference cycle', meaning: 'Objects that hold references to each other, so their counts never reach zero.' },
    ],
    lab: { id: 'm7-refcount', caption: 'Allocate the object, then press get, use and put for the creator, queue and logger. The object box shows the current refcount and each holder card shows whether it holds a reference. Do it correctly first: every get has a put, and the object is freed by the last one. Then press put on a holder that never did get, and watch the object be freed under the others and their pointers turn into dangling ones.' },
    program: { realOnly: true, note: 'Watch b->refcount in the Locals view: 1, 3, 2, 1, then the free. After each put the program sets its own pointer to NULL so it cannot use the object by accident.', code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

struct buf {
    int refcount;                // how many owners hold this object
    char data[32];
};

static int live = 0;             // objects currently allocated (for the demo)

static struct buf *buf_new(const char *text) {
    struct buf *b = malloc(sizeof *b);
    if (!b) return NULL;
    b->refcount = 1;             // the creator owns the first reference
    strncpy(b->data, text, sizeof b->data - 1);
    b->data[sizeof b->data - 1] = '\\0';
    live++;
    return b;
}

static struct buf *buf_get(struct buf *b) {   // take a reference
    b->refcount++;
    return b;
}

static void buf_put(struct buf *b) {          // drop a reference; the last one frees
    if (--b->refcount == 0) {
        printf("  refcount 0: free \\"%s\\"\\n", b->data);
        free(b);
        live--;
    }
}

int main(void) {
    struct buf *b = buf_new("hello");
    printf("new:          refcount %d\\n", b->refcount);

    struct buf *queued = buf_get(b);          // the tx queue keeps a pointer too
    struct buf *logged = buf_get(b);          // and so does the logger
    printf("2 more owners: refcount %d\\n", b->refcount);

    buf_put(b);                               // the creator is done with it
    b = NULL;
    printf("creator put:  refcount %d (still alive)\\n", queued->refcount);

    printf("queue sends:  %s\\n", queued->data);
    buf_put(queued);
    queued = NULL;
    printf("logger reads: %s, refcount %d\\n", logged->data, logged->refcount);
    buf_put(logged);                          // the last owner: this one frees
    logged = NULL;
    printf("live objects: %d\\n", live);
    return 0;
}
` },
    internals: [
      '**Where the count lives.** The count is a field of the object, usually at a fixed place so generic helpers can reach it; with container_of, one embedded `struct kref` can serve any object type. In the kernel, `kref_put(&obj->ref, release_fn)` decrements and, at zero, calls release_fn, which uses container_of to find the object and free it.',
      '**Threads need atomic counts.** If two threads may get or put the same object, `refcount++` is not safe: it is a load, an add and a store, and two threads can interleave them and lose an update. Use atomic operations (C11 <stdatomic.h>: atomic_fetch_add, atomic_fetch_sub). The thread whose atomic decrement returns 1 (old value) is the last owner and frees the object. Production code also orders memory correctly around that decrement (release on the decrement, acquire before freeing) so the freeing thread sees every other thread\'s writes.',
      '**Overflow and underflow.** A count that wraps around from INT_MAX, or goes below zero after an extra put, leads to an early free. The kernel\'s refcount_t saturates instead of wrapping and warns on increments from zero, turning a potential use-after-free exploit into a leak and a log message. The lab shows what happens without such protection.',
      '**Cycles.** If object A holds a reference to B and B holds one to A, neither count can reach zero even after everyone else lets go: a leak. Designs break cycles by making one direction a non-owning (weak) pointer, typically from child to parent.',
      '**Finding the bugs.** A leaked reference shows up as memory that never goes away (Valgrind\'s "definitely lost", or a counter that grows). An extra put shows up as a use after free somewhere else, often much later: AddressSanitizer (`gcc -fsanitize=address`) reports heap-use-after-free with the stack traces of the free and the bad access.',
    ],
    experiments: [
      'In the lab: alloc, queue get, logger get, then put creator, put logger, put queue. At which put is the object freed? Repeat with the puts in a different order.',
      'In the lab: alloc, queue get, then put logger (logger never did get). Then use queue. Explain the message.',
      'In the program, delete the line buf_put(queued);. What does "live objects" print, and why does nothing crash?',
      'In the program, move printf("...", logged->data) to after buf_put(logged). Compile with -fsanitize=address on your own machine and read the report.',
    ],
    debug: {
      brief: 'Every route takes a reference while forwarding a packet and drops it afterwards, yet at exit one route is still alive. Which packets leak?',
      realOnly: true,
      code: `#include <stdio.h>
#include <stdlib.h>

struct route { int refcount; int prefix_len; };

static int live = 0;

static struct route *route_new(int len) {
    struct route *r = malloc(sizeof *r);
    if (!r) return NULL;
    r->refcount = 1;
    r->prefix_len = len;
    live++;
    return r;
}
static struct route *route_get(struct route *r) { r->refcount++; return r; }
static void route_put(struct route *r) {
    if (--r->refcount == 0) { free(r); live--; }
}

// Use a route for one packet. Takes its own reference while it works.
static int forward(struct route *r, int ttl) {
    route_get(r);
    if (ttl <= 1)
        return -1;                     // TTL expired: drop the packet
    /* ... send the packet ... */
    route_put(r);
    return 0;
}

int main(void) {
    struct route *r = route_new(24);
    int ttls[] = { 64, 1, 32, 0 };
    for (int i = 0; i < 4; i++)
        printf("packet ttl=%d: %s\\n", ttls[i], forward(r, ttls[i]) == 0 ? "sent" : "dropped");
    route_put(r);                      // the creator's reference
    printf("live routes at exit: %d (expected 0)\\n", live);
    return 0;
}
`,
      hint: 'Follow forward() for ttl = 1 and ttl = 0. Which line does it skip?',
      rootCause: 'forward() takes a reference with route_get and then returns early on the TTL-expired path, skipping route_put. Each dropped packet leaks one reference: after two drops the count is 2 too high, and the final route_put leaves it at 2, so the route is never freed ("live routes at exit: 1").',
      fix: 'Release on every path: check the TTL before route_get, or use a single exit with goto out: and route_put(r) there. Many projects make "every get has a put on every return path" a review rule.',
    },
    quiz: [
      { q: 'An object has refcount 2. Owner A calls put, then owner B calls put. When is it freed?', options: ['At A\'s put', 'At B\'s put', 'Never', 'At the next get'], answer: 1, explain: 'A\'s put takes the count to 1. B\'s put takes it to 0, so B\'s put frees the object.' },
      { q: 'A function stores a pointer to a shared object in a global cache. What must it do?', options: ['Nothing', 'Call get, and arrange a put when the cache entry is removed', 'Call put', 'Copy the refcount'], answer: 1, explain: 'Keeping a pointer means owning a reference. The cache must put it when it drops the pointer.' },
      { q: 'Two threads run obj->refcount-- on a plain int at the same time, starting at 2. What can happen?', options: ['Always 0', 'It can end at 1, so the object is never freed (or freed twice in other interleavings)', 'Compile error', 'The CPU serializes it'], answer: 1, explain: 'Both may load 2 and both store 1: a lost update. This is a data race, undefined behaviour in C11; use atomic operations.' },
    ],
    practical: { task: 'An object is created (refcount 1), then three owners call get, then two of them call put. What is the refcount now?', accept: ['2'], hint: '1 + 3 - 2.', explain: '1 + 3 = 4, minus 2 = 2. The creator and one other owner still hold references.' },
  }),

  // ------------------------------------------------------------------ 7
  L({
    id: 'm7-api', title: 'Modular architecture, API design and error handling',
    summary: 'Split a program into modules with small public headers, hide implementation details behind opaque types, and report errors the same way everywhere.',
    prerequisites: ['m3-linkage', 'm3-goto', 'm7-refcounting'],
    intro: [
      'Large C programs are split into modules. Each **module** is a `.h` header that declares what other code may use, its **API** (application programming interface), plus a `.c` file with the implementation. Other modules include only the header. Anything not in the header is `static` in the .c file and invisible elsewhere. This keeps a 100 000-line program understandable: each module can be read, tested and changed on its own.',
      'An **opaque type** hides the inside of a struct. The header says only `typedef struct counter_set counter_set;`: callers can hold a `counter_set *` and pass it to the API, but cannot read or change its fields, because they never see the definition. This **encapsulation** lets the implementation change its internals (an array today, a hash table tomorrow) without breaking a single caller. `FILE` in <stdio.h> is used this way.',
      'A good API answers a few questions in its declarations and comments: **who creates and who destroys** each object (a **constructor / destructor pair** such as cs_create / cs_destroy), **who owns** each pointer passed in or out, and **what can fail** and how failure is reported. **Const correctness** puts "only reads" into the signature. Consistency matters more than any single choice: if every function returns 0 for success and a negative error code on failure, callers can check every call the same way.',
      'C has no exceptions: error handling is manual. Common conventions are the **negative errno convention**, returning 0 or a negative code such as `-EINVAL` or `-ENOMEM` (the Linux kernel style); returning **NULL** for a failed constructor with the reason in **errno** (the libc style); or returning -1 and setting errno (system calls). **strerror** turns a code into readable text. The caller must check, and on failure must undo whatever it already did, typically with the `goto cleanup` pattern from the goto lesson. The program below puts a whole module into one file, with comments marking what would be counter.h, counter.c and main.c in a real project, so it can run here.',
    ],
    terms: [
      { term: 'Module', meaning: 'A unit of code with a header (interface) and a .c file (implementation).' },
      { term: 'API', meaning: 'The set of types and functions a module promises to other code.' },
      { term: 'Opaque type', meaning: 'A struct declared but not defined in the header, so users can only handle pointers to it.' },
      { term: 'Encapsulation', meaning: 'Hiding implementation details so they can change without affecting users.' },
      { term: 'Constructor / destructor pair', meaning: 'Functions that create and destroy an object (cs_create / cs_destroy); every successful create needs one destroy.' },
      { term: 'errno', meaning: 'A thread-local int set by many library functions to say why they failed; <errno.h> names the codes (EINVAL, ENOMEM, ...).' },
      { term: 'Negative errno convention', meaning: 'Returning 0 on success or -ECODE on failure, as the Linux kernel does.' },
      { term: 'strerror', meaning: 'Returns a text description of an errno code, such as "No space left on device".' },
      { term: 'Const correctness', meaning: 'Marking pointer parameters const when the function only reads through them, so the signature documents it.' },
    ],
    program: { realOnly: true, note: 'Step into cs_add for the duplicate name and see which check returns -EEXIST. The error texts come from glibc\'s strerror.', code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>

/* ===== counter.h: the public API (what other modules see) ===== */
typedef struct counter_set counter_set;        // opaque: callers never see the fields

counter_set *cs_create(size_t capacity);       // NULL on failure
void cs_destroy(counter_set *cs);              // accepts NULL, like free()
int  cs_add(counter_set *cs, const char *name);       // 0 or a negative errno code
int  cs_inc(counter_set *cs, const char *name, long by);
int  cs_get(const counter_set *cs, const char *name, long *out);

/* ===== counter.c: the implementation (private) ===== */
struct counter_set {
    size_t n, cap;
    char (*names)[16];
    long *values;
};

counter_set *cs_create(size_t capacity) {
    if (capacity == 0) { errno = EINVAL; return NULL; }
    counter_set *cs = calloc(1, sizeof *cs);
    if (!cs) goto fail;
    cs->names = calloc(capacity, sizeof *cs->names);
    if (!cs->names) goto fail;
    cs->values = calloc(capacity, sizeof *cs->values);
    if (!cs->values) goto fail;
    cs->cap = capacity;
    return cs;
fail:                                          // one cleanup path for every failure
    cs_destroy(cs);
    errno = ENOMEM;
    return NULL;
}

void cs_destroy(counter_set *cs) {
    if (!cs) return;
    free(cs->names);
    free(cs->values);
    free(cs);
}

static long *find(const counter_set *cs, const char *name) {
    for (size_t i = 0; i < cs->n; i++)
        if (strcmp(cs->names[i], name) == 0) return &cs->values[i];
    return NULL;
}

int cs_add(counter_set *cs, const char *name) {
    if (!cs || !name || strlen(name) >= sizeof cs->names[0]) return -EINVAL;
    if (find(cs, name)) return -EEXIST;
    if (cs->n == cs->cap) return -ENOSPC;
    strcpy(cs->names[cs->n], name);
    cs->values[cs->n++] = 0;
    return 0;
}

int cs_inc(counter_set *cs, const char *name, long by) {
    long *v = cs ? find(cs, name) : NULL;
    if (!v) return -ENOENT;
    *v += by;
    return 0;
}

int cs_get(const counter_set *cs, const char *name, long *out) {
    const long *v = cs ? find(cs, name) : NULL;
    if (!v) return -ENOENT;
    *out = *v;
    return 0;
}

/* ===== main.c: a user of the API ===== */
static void check(const char *what, int rc) {
    printf("%-22s -> %d%s%s\\n", what, rc, rc ? " " : "", rc ? strerror(-rc) : "");
}

int main(void) {
    counter_set *cs = cs_create(2);
    if (!cs) { perror("cs_create"); return 1; }
    check("cs_add(rx_packets)", cs_add(cs, "rx_packets"));
    check("cs_add(rx_packets)", cs_add(cs, "rx_packets"));
    check("cs_add(tx_packets)", cs_add(cs, "tx_packets"));
    check("cs_add(drops)", cs_add(cs, "drops"));
    check("cs_inc(rx_packets, 5)", cs_inc(cs, "rx_packets", 5));
    check("cs_inc(errors, 1)", cs_inc(cs, "errors", 1));
    long v = 0;
    if (cs_get(cs, "rx_packets", &v) == 0) printf("rx_packets = %ld\\n", v);
    cs_destroy(cs);

    if (!cs_create(0)) printf("cs_create(0): NULL, errno = %s\\n", strerror(errno));
    return 0;
}
` },
    internals: [
      '**Opaque types and the compiler.** In main.c, `struct counter_set` is an incomplete type: the compiler knows the name but not the size or fields. You may declare pointers to it and pass them around, but `sizeof(counter_set)` or `cs->n` is a compile error there. Only counter.c, which has the full definition, can allocate it, which is why the API needs a create function. The bonus is binary compatibility: adding a field changes nothing for callers that were compiled against the header.',
      '**Choosing an error convention.** Returning `-ENOSPC` keeps the error in the return value and is thread-safe and easy to propagate (`int rc = f(); if (rc) return rc;`). errno is a thread-local variable (so it is safe with threads too) but must be read immediately, because any later library call may change it, and functions set it only on failure. Whatever you pick, document it, and make output parameters (like `long *out` in cs_get) untouched on failure. The numeric values are platform-specific: on Linux, ENOENT is 2, EEXIST 17 and ENOSPC 28, as the program prints.',
      '**One cleanup path.** cs_create allocates three things and any allocation can fail. Instead of freeing in three places, every failure jumps to `fail:`, which calls cs_destroy. That works because calloc zeroed the struct, so pointers not yet allocated are NULL, and `free(NULL)` does nothing. Making destroy functions accept NULL, like free does, keeps callers simple.',
      '**Designing the surface.** Keep headers small: every declaration is a promise. Mark read-only parameters `const` (cs_get takes a `const counter_set *`). Validate inputs at the boundary (cs_add checks NULL and name length) and use `assert` for internal invariants that indicate a bug rather than bad input. Prefix every public name with the module name (cs_), since C has a single global namespace for functions.',
      '**Layers in practice.** A switch software stack is a chain of such modules: a CLI calls a management API, which writes a database, which a daemon reads and turns into calls through a hardware abstraction API (in SONiC, the SAI: Switch Abstraction Interface, a C API of function-pointer tables that each ASIC vendor implements). Each layer sees only the interface of the next.',
    ],
    experiments: [
      'In the program, try to write printf("%zu\\n", cs->n); in main. In a real multi-file build (main.c including only counter.h) this would not compile. Why does it compile here?',
      'Change cs_create(2) to cs_create(3) and predict which call stops failing.',
      'Make cs_inc report a different error for a NULL set (-EINVAL) than for a missing name (-ENOENT), and print both cases.',
      'Add a function cs_foreach(const counter_set *cs, void (*fn)(const char *name, long value, void *ctx), void *ctx) that visits every counter, and use it to print them all.',
    ],
    debug: {
      brief: 'The first table is created and used fine. For the second size the program prints "creating table of 0" and is killed by a signal. Read table_create\'s comment.',
      realOnly: true,
      code: `#include <stdio.h>
#include <stdlib.h>

typedef struct table { size_t cap; int *slots; } table;

// Returns NULL when capacity is 0 or memory runs out
static table *table_create(size_t cap) {
    if (cap == 0) return NULL;
    table *t = malloc(sizeof *t);
    if (!t) return NULL;
    t->slots = calloc(cap, sizeof *t->slots);
    if (!t->slots) { free(t); return NULL; }
    t->cap = cap;
    return t;
}

static void table_set(table *t, size_t i, int v) { t->slots[i % t->cap] = v; }

int main(void) {
    size_t sizes[] = { 4, 0 };          // the second size comes from a bad config file
    for (int k = 0; k < 2; k++) {
        printf("creating table of %zu\\n", sizes[k]);
        fflush(stdout);
        table *t = table_create(sizes[k]);
        table_set(t, 1, 42);
        printf("ok\\n");
        free(t->slots);
        free(t);
    }
    return 0;
}
`,
      hint: 'What does table_create return for cap 0, and what does main do with it?',
      rootCause: 'table_create documents that it returns NULL when cap is 0, but main never checks the result. table_set(NULL, ...) reads t->slots through a null pointer: undefined behaviour, and on Linux a SIGSEGV. (Had it not crashed, i % t->cap would also divide by zero.)',
      fix: 'Check every constructor: if (!t) { fprintf(stderr, "bad table size %zu\\n", sizes[k]); continue; }. Better still, reject the bad size where the config is parsed, and give table_create a way to report why it failed (errno or an error code).',
    },
    quiz: [
      { q: 'counter.h contains only typedef struct counter_set counter_set; and the function declarations. In main.c, which line compiles?', options: ['counter_set cs;', 'counter_set *cs = cs_create(4);', 'sizeof(counter_set)', 'cs->n = 0;'], answer: 1, explain: 'Pointers to an incomplete type are fine. Declaring an object, sizeof and member access all need the full definition, which only counter.c has.' },
      { q: 'A function returns -ENOSPC. On Linux, ENOSPC is 28. What integer does the caller receive?', options: ['28', '-28', '0', '-1'], answer: 1, explain: 'The negative errno convention returns minus the code: -28. strerror(28) gives "No space left on device".' },
      { q: 'Why can cs_create\'s cleanup path call cs_destroy even when only the first allocation succeeded?', options: ['cs_destroy checks errno', 'calloc zeroed the struct, unallocated pointers are NULL, and free(NULL) does nothing', 'The OS frees it anyway', 'goto resets memory'], answer: 1, explain: 'Zero-initialization plus free(NULL) being a no-op makes partial cleanup safe without tracking how far creation got.' },
    ],
    practical: { task: 'Name the standard C function that returns the text for an errno code, for example "Invalid argument" for EINVAL.', accept: ['strerror', 'strerror()', 'strerror(errno)'], hint: 'It is declared in <string.h>.', explain: 'strerror(code) returns a description of the error; perror(prefix) prints one for the current errno.' },
  }),

  // ------------------------------------------------------------------ 8
  L({
    id: 'm7-mactable', title: 'Lab: MAC address table in C',
    summary: 'The heart of an Ethernet switch: learn source MACs, forward by destination MAC, flood the unknown, filter the local, and age out stale entries.',
    prerequisites: ['m7-hash-probe', 'm7-structs'],
    intro: [
      'An Ethernet **switch** connects several devices, each on a **port**. Every frame carries a destination and a source **MAC address** (6-byte hardware addresses). To send a frame only where it needs to go, the switch keeps a MAC address table, the **FDB** (forwarding database), mapping each known MAC to the port it was seen on.',
      'The table fills itself by **learning**: whenever a frame arrives, the switch records "source MAC lives on the ingress port". To forward, it looks up the destination. **Hit: send it out of that one port. Miss or group address: flood it. Destination on the ingress port: filter it.** A miss (unknown unicast) or a broadcast or multicast destination, such as the **broadcast address** ff:ff:ff:ff:ff:ff, is sent out of every port except the one it came in on: that is **flooding**. A frame whose destination is on its own ingress port is dropped, **filtering**: the destination has already seen it.',
      'Devices move and disappear, so entries must not live forever. Each entry records when its MAC was last seen as a source, and **ageing** removes entries idle for longer than the ageing time (300 seconds is the Linux bridge default and a common switch default). A device that moves to another port is fixed immediately: its next frame updates the entry\'s port, a **station move**.',
      'In C, the table is a hash table keyed by the 6-byte MAC. The program uses open addressing with linear probing, the structure from the hash-probing lesson, and runs the same scenario as the lab. Real switch ASICs do the lookup in hardware at line rate, but the logic is the same.',
    ],
    terms: [
      { term: 'MAC address', meaning: 'A 6-byte link-layer address, written as 02:00:00:00:00:0a. The lowest bit of the first byte (I/G bit) set means a group (multicast or broadcast) address.' },
      { term: 'Port', meaning: 'A physical (or virtual) interface of the switch.' },
      { term: 'MAC table / FDB', meaning: 'The forwarding database: MAC address → port (and VLAN, in real switches), plus a last-seen time.' },
      { term: 'Learning', meaning: 'Recording the source MAC of each received frame against its ingress port.' },
      { term: 'Flooding', meaning: 'Sending a copy out of every port except the ingress port, used for unknown unicast and broadcast.' },
      { term: 'Filtering', meaning: 'Dropping a frame whose destination is on the port it arrived on.' },
      { term: 'Ageing', meaning: 'Removing entries not refreshed within the ageing time.' },
      { term: 'Station move', meaning: 'A known MAC appearing on a different port; the entry is updated to the new port.' },
      { term: 'Broadcast address', meaning: 'ff:ff:ff:ff:ff:ff, delivered to every device on the segment.' },
    ],
    lab: { id: 'm7-mac', caption: 'Choose a source host, a destination (or broadcast) and the ingress port, then send frames. Each frame is stepped in two phases: learn (insert, refresh or move the source entry) and forward (hit, filter, or flood to the other ports). The port strip shows where the frame came in and went out. Use the time buttons to age entries out.' },
    program: { realOnly: true, note: 'Same scenario as the lab with example MACs (only the last byte is printed). The slot numbers come from the FNV-1a hash of each MAC; step into fdb_find to watch the probe.', code: `#include <stdio.h>
#include <stdint.h>
#include <string.h>

#define N_PORTS  4
#define N_SLOTS  16              // open-addressing hash table, power of two
#define AGEING   300             // seconds

struct fdb_entry {
    uint8_t  mac[6];
    uint16_t port;               // 0 = empty slot
    long     seen;               // time of the last frame from this MAC
};

static struct fdb_entry fdb[N_SLOTS];

static unsigned mac_hash(const uint8_t mac[6]) {   // FNV-1a over the 6 bytes
    uint32_t h = 2166136261u;
    for (int i = 0; i < 6; i++) { h ^= mac[i]; h *= 16777619u; }
    return h & (N_SLOTS - 1);
}

static struct fdb_entry *fdb_find(const uint8_t mac[6]) {
    for (unsigned i = mac_hash(mac), n = 0; n < N_SLOTS; i = (i + 1) & (N_SLOTS - 1), n++) {
        if (fdb[i].port == 0) return NULL;                      // empty slot: not present
        if (memcmp(fdb[i].mac, mac, 6) == 0) return &fdb[i];
    }
    return NULL;
}

static void fdb_learn(const uint8_t mac[6], int port, long now) {
    struct fdb_entry *e = fdb_find(mac);
    if (e) {
        if (e->port != port) printf("  move: %02x now on port %d (was %d)\\n", mac[5], port, e->port);
        e->port = (uint16_t)port;
        e->seen = now;
        return;
    }
    for (unsigned i = mac_hash(mac), n = 0; n < N_SLOTS; i = (i + 1) & (N_SLOTS - 1), n++) {
        if (fdb[i].port == 0) {
            memcpy(fdb[i].mac, mac, 6);
            fdb[i].port = (uint16_t)port;
            fdb[i].seen = now;
            printf("  learn: %02x on port %d (slot %u)\\n", mac[5], port, i);
            return;
        }
    }
    printf("  table full: %02x not learned\\n", mac[5]);
}

static void fdb_age(long now) {
    // Simplification: clearing slots in place can break probe chains; a real table
    // would use tombstones or re-insert the entries that follow.
    for (int i = 0; i < N_SLOTS; i++)
        if (fdb[i].port && now - fdb[i].seen > AGEING) {
            printf("  age out: %02x (idle %ld s)\\n", fdb[i].mac[5], now - fdb[i].seen);
            fdb[i].port = 0;
        }
}

static void frame(long now, const uint8_t src[6], const uint8_t dst[6], int in_port) {
    printf("t=%ld: %02x -> %02x on port %d\\n", now, src[5], dst[5], in_port);
    fdb_learn(src, in_port, now);
    const struct fdb_entry *d = (dst[0] & 1) ? NULL : fdb_find(dst);   // group bit: always flood
    if (!d) {
        printf("  flood to:");
        for (int p = 1; p <= N_PORTS; p++) if (p != in_port) printf(" %d", p);
        printf("\\n");
    } else if (d->port == in_port) {
        printf("  filter (destination is on the ingress port)\\n");
    } else {
        printf("  forward to port %d\\n", d->port);
    }
}

int main(void) {
    const uint8_t A[6] = {0x02, 0, 0, 0, 0, 0x0a}, B[6] = {0x02, 0, 0, 0, 0, 0x0b};
    const uint8_t C[6] = {0x02, 0, 0, 0, 0, 0x0c}, BC[6] = {0xff, 0xff, 0xff, 0xff, 0xff, 0xff};
    frame(0, A, B, 1);          // B unknown: flood
    frame(1, B, A, 2);          // A known: forward
    frame(2, C, A, 1);          // A is on port 1 too: filter
    frame(3, A, BC, 3);         // broadcast, and A moved to port 3
    fdb_age(302);               // B idle 301 s: aged out. C idle exactly 300 s: kept
    frame(303, A, B, 3);        // B aged out: flood again
    return 0;
}
` },
    internals: [
      '**Learning and forwarding are independent lookups.** Each frame costs two table operations: an insert-or-update for the source and a find for the destination. Group addresses (I/G bit set, including broadcast) are never learned as sources and always flooded as destinations (a real switch may limit multicast flooding with IGMP snooping).',
      '**Ageing and deletion in an open-addressing table.** Clearing a slot in place can cut a probe chain, so an entry stored after it becomes unreachable. The program notes this simplification; a real implementation uses tombstones or re-inserts the entries that follow (see the hash-probing lesson). Chained hash tables, as the Linux bridge uses for its FDB, avoid the issue.',
      '**VLANs and the real key.** Real switches key the table by (VLAN, MAC): the same MAC may appear in different VLANs on different ports. On Linux, `bridge fdb show` lists a software bridge\'s table. On hardware switches the ASIC learns and forwards at line rate; software is notified of learned entries and handles configuration (depending on the platform, ageing is done by the hardware or by software).',
      '**Table capacity and attacks.** The table has a fixed capacity. Flooding a switch with frames from random source MACs (MAC flooding) fills it, after which legitimate destinations are unknown and all traffic is flooded, visible to every port. Switches counter this with per-port MAC limits (port security).',
    ],
    experiments: [
      'In the lab, send A → B from port 1, B → A from port 2, then A → B again. Compare the verdicts of the first and the third frame.',
      'Make host A "move": send a frame from A on port 3. Then send B → A from port 2 and see where it goes.',
      'Press +100 s twice, send a frame from B only, then press +100 s twice more. Which entries survive, and why?',
      'In the program, set N_SLOTS to 4 and add a fourth host. Which line prints "table full"?',
    ],
    debug: {
      brief: 'Host 0a moves from port 1 to port 3, so learn() should update its entry. Instead the table ends up with two entries for 0a. gcc also printed a warning.',
      realOnly: true,
      code: `#include <stdio.h>
#include <stdint.h>
#include <string.h>

struct entry { uint8_t mac[6]; uint16_t port; };
struct frame { uint8_t dst[6]; uint8_t src[6]; uint16_t in_port; };

static struct entry table[8];
static int n_entries = 0;

static int mac_eq(const uint8_t *a, const uint8_t *b) {
    return memcmp(a, b, sizeof a) == 0;
}

static void learn(const struct frame *f) {
    for (int i = 0; i < n_entries; i++)
        if (mac_eq(table[i].mac, f->src)) {      // known MAC: update its port
            table[i].port = f->in_port;
            return;
        }
    memcpy(table[n_entries].mac, f->src, 6);
    table[n_entries].port = f->in_port;
    n_entries++;
}

int main(void) {
    struct frame f1 = { .src = {0x02, 0, 0, 0, 0, 0x0a}, .in_port = 1 };
    struct frame f2 = { .src = {0x02, 0, 0, 0, 0, 0x0a}, .in_port = 3 };   // same host, moved
    learn(&f1);
    learn(&f1);
    learn(&f2);
    printf("entries: %d\\n", n_entries);
    for (int i = 0; i < n_entries; i++)
        printf("  %02x on port %u\\n", table[i].mac[5], (unsigned)table[i].port);
    return 0;
}
`,
      hint: 'How many bytes does memcmp compare in mac_eq, and what comes after the MAC in each struct?',
      rootCause: 'In mac_eq, a is a pointer parameter, so sizeof a is 8 (the pointer size), not 6. memcmp compares 8 bytes: the MAC plus the next 2 bytes, which are the entry\'s port and the frame\'s in_port. When the port changes the "MACs" differ, so learn() appends a duplicate instead of updating. gcc warns (-Wsizeof-pointer-memaccess).',
      fix: 'Compare the real length: memcmp(a, b, 6), ideally with a named constant (#define ETH_ALEN 6, as Linux does).',
    },
    quiz: [
      { q: 'The table is empty. A frame from A to B arrives on port 1 of a 4-port switch. What happens?', options: ['Forward to B\'s port', 'Learn A on port 1, flood to ports 2, 3, 4', 'Drop it', 'Learn B on port 1'], answer: 1, explain: 'The source A is learned. B is unknown, so the frame is flooded out of every port except the ingress port.' },
      { q: 'A is on port 1 in the table. A frame to A arrives on port 1. Verdict?', options: ['Forward to port 1', 'Flood', 'Filter (drop)', 'Learn A again on port 2'], answer: 2, explain: 'The destination is reachable through the port the frame came in on; it has already seen the frame. The switch filters it.' },
      { q: 'Which destination is always flooded?', options: ['02:00:00:00:00:0a', 'ff:ff:ff:ff:ff:ff', 'Any MAC on port 1', 'The switch\'s own MAC'], answer: 1, explain: 'ff:ff:ff:ff:ff:ff is the broadcast address; its I/G bit is set, so it is never looked up as a unicast destination.' },
      { q: 'Ageing time 300 s. B was last seen at t = 100. At t = 350, is B still in the table?', options: ['Yes: idle 250 s', 'No: idle 350 s', 'No: entries live 300 s from insertion regardless', 'Only if B was forwarded to'], answer: 0, explain: 'Ageing measures time since B was last seen as a source: 350 - 100 = 250 s, under 300.' },
    ],
    practical: { task: 'What is the destination MAC address of an Ethernet broadcast frame? Write it in the usual colon notation.', accept: ['ff:ff:ff:ff:ff:ff', 'ff-ff-ff-ff-ff-ff', 'ffff.ffff.ffff'], hint: 'All 48 bits are 1.', explain: 'ff:ff:ff:ff:ff:ff. Every station accepts it, and switches flood it.' },
  }),

  // ------------------------------------------------------------------ 9
  L({
    id: 'm7-routetrie', title: 'Lab: routing table using a trie',
    summary: 'Longest prefix match: store IPv4 routes in a binary trie and find the most specific route for an address in at most 32 steps.',
    prerequisites: ['m7-trie', 'm3-bitwise'],
    intro: [
      'A router decides where to send each IP packet by looking up its destination address in a **routing table**. Each route is a **prefix** in CIDR notation, plus a **next hop**: `10.1.0.0/16` means "every address whose first 16 bits equal those of 10.1.0.0", and 16 is the **prefix length**. A **mask** with L leading ones keeps exactly those bits: addr & mask.',
      'Prefixes overlap, so 10.1.2.3 can match 10.0.0.0/8, 10.1.0.0/16 and 10.1.2.0/24 at once. The rule is **longest prefix match (LPM)**: **the most specific route, the one with the most matching bits, wins.** The **default route** 0.0.0.0/0 matches everything and is used only if nothing else does.',
      'Checking every route in turn works, but costs O(number of routes) per packet, and Internet routers hold close to a million routes. A **binary trie** fixes that. It is the trie from the earlier lesson, but each level consumes one **bit** of the address instead of one character: a 0 bit goes to the left child, a 1 bit to the right. A route with prefix length L is stored in the node at depth L. To look up an address, start at the root and follow its bits. Every node on the way that stores a route is a match, each longer than the last, so remember the latest as the **best match so far**. Stop when there is no child for the next bit: the best match then is the longest matching prefix. At most 32 steps for IPv4, however many routes there are.',
      'The lab walks the bits of an address through a trie holding five example routes. The program builds the same trie in C with malloc\'d nodes and prints each lookup with the number of bits it walked.',
    ],
    terms: [
      { term: 'Routing table', meaning: 'The set of routes a host or router uses to choose the next hop for each destination.' },
      { term: 'Prefix (CIDR notation)', meaning: 'An address and a length, a.b.c.d/L: all addresses whose first L bits match.' },
      { term: 'Prefix length', meaning: 'The number of leading bits that must match, 0 to 32 for IPv4.' },
      { term: 'Longest prefix match (LPM)', meaning: 'Among matching routes, choose the one with the greatest prefix length.' },
      { term: 'Default route', meaning: '0.0.0.0/0: prefix length 0, matches every address.' },
      { term: 'Next hop', meaning: 'Where a matching packet is sent: a neighbour address and/or an outgoing interface (shown here as eth0, eth1, ...).' },
      { term: 'Binary trie', meaning: 'A tree where each level tests one bit; the path from the root spells a bit string.' },
      { term: 'Mask', meaning: 'A 32-bit value with L leading ones: addr & mask keeps the first L bits.' },
    ],
    lab: { id: 'm7-lpm', caption: 'Type an address and press lookup. The 32 address bits fill in as the walk follows them; each step stops at a node that holds a route (a flag under the bit where that prefix ends) and updates the best match in the route table. Add a more specific route such as 10.1.2.128/25 and look up 10.1.2.200 and 10.1.2.3 again.' },
    program: { realOnly: true, note: 'Step into route_lookup for 10.1.2.3 and watch best change three times (eth0, eth1, eth2, then eth3) as deeper routes are passed. The routes and next hops are examples.', code: `#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>

// A binary trie: one level per address bit, most significant bit first
struct node {
    struct node *child[2];
    int has_route;
    const char *nexthop;
};

static int nodes = 0;

static struct node *node_new(void) {
    struct node *n = calloc(1, sizeof *n);
    if (!n) { perror("calloc"); exit(1); }
    nodes++;
    return n;
}

static uint32_t ip(int a, int b, int c, int d) {
    return (uint32_t)a << 24 | (uint32_t)b << 16 | (uint32_t)c << 8 | (uint32_t)d;
}

static void route_add(struct node *root, uint32_t prefix, int len, const char *nh) {
    struct node *n = root;
    for (int i = 0; i < len; i++) {
        int bit = (prefix >> (31 - i)) & 1;
        if (!n->child[bit]) n->child[bit] = node_new();
        n = n->child[bit];
    }
    n->has_route = 1;            // the route lives at depth == prefix length
    n->nexthop = nh;
}

// Longest prefix match: walk the bits, remember the deepest node with a route
static const char *route_lookup(const struct node *root, uint32_t addr, int *depth) {
    const struct node *n = root;
    const char *best = root->has_route ? root->nexthop : NULL;
    int i = 0;
    while (i < 32) {
        const struct node *next = n->child[(addr >> (31 - i)) & 1];
        if (!next) break;        // no longer prefix can match
        n = next;
        i++;
        if (n->has_route) best = n->nexthop;
    }
    *depth = i;
    return best;
}

static void trie_free(struct node *n) {
    if (!n) return;
    trie_free(n->child[0]);
    trie_free(n->child[1]);
    free(n);
}

int main(void) {
    struct node *root = node_new();
    route_add(root, ip(0, 0, 0, 0), 0, "eth0");        // default route
    route_add(root, ip(10, 0, 0, 0), 8, "eth1");
    route_add(root, ip(10, 1, 0, 0), 16, "eth2");
    route_add(root, ip(10, 1, 2, 0), 24, "eth3");
    route_add(root, ip(192, 168, 0, 0), 16, "eth4");
    printf("%d trie nodes for 5 routes\\n", nodes);

    uint32_t q[] = { ip(10, 1, 2, 3), ip(10, 1, 9, 9), ip(10, 200, 0, 1), ip(8, 8, 8, 8), ip(192, 168, 1, 1) };
    for (int k = 0; k < 5; k++) {
        int depth;
        const char *nh = route_lookup(root, q[k], &depth);
        printf("%u.%u.%u.%u -> %s (walked %d bits)\\n", q[k] >> 24, (q[k] >> 16) & 255,
               (q[k] >> 8) & 255, q[k] & 255, nh ? nh : "no route", depth);
    }
    trie_free(root);
    return 0;
}
` },
    internals: [
      '**Why the last route on the path is the longest match.** Nodes on the lookup path are at increasing depth, and a route at depth L on that path agrees with the address in its first L bits, which is exactly what "the prefix matches" means. So the deepest route seen is the longest matching prefix. The walk can stop at the first missing child: no route below that point can share the next bit with the address.',
      '**Cost.** Lookup and insertion take at most 32 steps for IPv4 (128 for IPv6), independent of the table size. The program needs 41 nodes for 5 routes, because each route creates a chain of single-child nodes. Real implementations compress such chains: a Patricia/radix trie stores skipped bits in one node, and Linux\'s IPv4 FIB uses an LC-trie (level-compressed) that also consumes several bits per level.',
      '**Hardware.** A switch ASIC cannot afford dozens of dependent memory reads per packet at hundreds of millions of packets per second. It uses TCAM (ternary content-addressable memory), which compares the address against every prefix in parallel and returns the highest-priority (longest) match in one lookup, or algorithmic LPM structures in SRAM. The result is the same answer the trie gives.',
      '**Bits and byte order.** The program builds addresses in host byte order as a uint32_t so that bit 31 is the first bit of the first octet, and tests bits with `(addr >> (31 - i)) & 1`. Addresses read from a packet are in network byte order (big-endian) and must be converted with ntohl first; mixing the two is a classic routing bug.',
    ],
    experiments: [
      'In the lab, look up 10.1.2.3, 10.1.9.9 and 10.200.0.1. How many bits does each walk use before it stops?',
      'Add 10.1.2.128/25 via eth5. Which of 10.1.2.3 and 10.1.2.200 now changes next hop, and why?',
      'Remove the default route from the program (comment out its route_add) and look up 8.8.8.8 again.',
      'Add a counter of nodes visited to route_lookup and compare it with a linear scan over an array of the same 5 routes.',
    ],
    debug: {
      brief: 'With routes 10.0.0.0/8 and 10.1.2.0/24, address 10.1.2.3 correctly finds eth3, but 10.1.9.9 reports "no route", although it is inside 10.0.0.0/8.',
      realOnly: true,
      code: `#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>

struct node { struct node *child[2]; int has_route; const char *nexthop; };

static struct node *node_new(void) {
    struct node *n = calloc(1, sizeof *n);
    if (!n) exit(1);
    return n;
}

static void route_add(struct node *root, uint32_t prefix, int len, const char *nh) {
    struct node *n = root;
    for (int i = 0; i < len; i++) {
        int bit = (prefix >> (31 - i)) & 1;
        if (!n->child[bit]) n->child[bit] = node_new();
        n = n->child[bit];
    }
    n->has_route = 1;
    n->nexthop = nh;
}

static const char *route_lookup(const struct node *root, uint32_t addr) {
    const struct node *n = root;
    for (int i = 0; i < 32; i++) {
        const struct node *next = n->child[(addr >> (31 - i)) & 1];
        if (!next) break;
        n = next;
    }
    return n->has_route ? n->nexthop : NULL;     // the node where the walk stopped
}

static void trie_free(struct node *n) {
    if (n) { trie_free(n->child[0]); trie_free(n->child[1]); free(n); }
}

int main(void) {
    struct node *root = node_new();
    route_add(root, 10u << 24, 8, "eth1");                        // 10.0.0.0/8
    route_add(root, 10u << 24 | 1u << 16 | 2u << 8, 24, "eth3");  // 10.1.2.0/24
    const char *a = route_lookup(root, 10u << 24 | 1u << 16 | 2u << 8 | 3u);   // 10.1.2.3
    const char *b = route_lookup(root, 10u << 24 | 1u << 16 | 9u << 8 | 9u);   // 10.1.9.9
    printf("10.1.2.3 -> %s\\n", a ? a : "no route");
    printf("10.1.9.9 -> %s\\n", b ? b : "no route");
    trie_free(root);
    return 0;
}
`,
      hint: 'Which node does route_lookup check for a route? Is it the deepest route on the path?',
      rootCause: 'route_lookup only looks at the node where the walk stopped. For 10.1.9.9 the walk follows the /24 route\'s chain until bit 20, where the address goes a different way, and stops at a node in the middle of that chain, which holds no route. The /8 route it passed on the way was never remembered.',
      fix: 'Track the best match during the walk: start with best = root->has_route ? root->nexthop : NULL, and after each step do if (n->has_route) best = n->nexthop; then return best.',
    },
    quiz: [
      { q: 'Routes: 0.0.0.0/0 → A, 10.0.0.0/8 → B, 10.1.0.0/16 → C. Destination 10.2.3.4 goes to…', options: ['A', 'B', 'C', 'No route'], answer: 1, explain: '10.2.3.4 matches /0 and /8 but not 10.1.0.0/16 (second octet 2, not 1). The longest match is the /8: B.' },
      { q: 'In the binary trie, at which depth is the route 192.168.0.0/16 stored?', options: ['2', '16', '24', '32'], answer: 1, explain: 'A route is stored at the depth equal to its prefix length: after 16 bits.' },
      { q: 'A table has 1 000 000 IPv4 routes. In the simple binary trie, at most how many child links does a lookup follow?', options: ['20', '32', '1 000 000', '500 000'], answer: 1, explain: 'One per address bit, so at most 32, regardless of the number of routes.' },
      { q: 'What is 10.1.2.77 & mask(/24)?', options: ['10.1.2.77', '10.1.2.0', '10.1.0.0', '0.0.0.77'], answer: 1, explain: 'A /24 mask is 255.255.255.0: it keeps the first three octets and clears the host bits.' },
    ],
    practical: { task: 'Write the IPv4 default route in CIDR notation.', accept: ['0.0.0.0/0', '0/0'], hint: 'Prefix length zero.', explain: '0.0.0.0/0 has no bits to match, so it matches every address and is used only when nothing longer does.' },
  }),

  // ------------------------------------------------------------------ 10
  L({
    id: 'm7-ifqueue', title: 'Lab: packet queue and interface state machine',
    summary: 'A ring-buffer transmit queue driven by an interface state machine: packets are sent, queued or dropped depending on the state, and the queue drains when the link comes up.',
    prerequisites: ['m7-statemachine', 'm7-queue'],
    intro: [
      'A network interface cannot always send. The administrator may have disabled it, or it may be enabled but waiting for the link. Software that wants to transmit needs a policy for each case, and that policy is a state machine: **in UP, send; in DOWN, queue; in ADMIN_DOWN, drop**.',
      'The **transmit (TX) queue** is the **ring buffer** from the queue lesson: a fixed array of slots with a head index and a count. Packets wait there in arrival order (**FIFO**) while the link is down. When the queue is full, the arriving packet is discarded and a drop counter records it: a **tail drop**.',
      'The transitions do the queue management. Entering UP wakes the queue and does a **drain**: the waiting packets go to the wire oldest first. Going DOWN (link lost) stops the queue but keeps its contents, because the link may come back. Going ADMIN_DOWN does a **flush**: a disabled interface must not suddenly send stale traffic when it is enabled again.',
      'Real kernels follow the same idea. A Linux driver calls `netif_stop_queue()` when it cannot accept more packets and `netif_wake_queue()` when it can (**stop / wake queue**), and packets wait in a queueing discipline (qdisc) in between. This lab is a simplified user-space model of that behaviour. Step through it in the lab, then read the C version.',
    ],
    terms: [
      { term: 'Transmit (TX) queue', meaning: 'Packets accepted for sending but not yet on the wire.' },
      { term: 'Ring buffer', meaning: 'A fixed array used as a circular queue: indexes wrap around with % capacity.' },
      { term: 'Tail drop', meaning: 'Discarding the arriving packet when the queue is full.' },
      { term: 'Drain', meaning: 'Sending every queued packet, oldest first.' },
      { term: 'Flush', meaning: 'Discarding every queued packet without sending it.' },
      { term: 'Stop / wake queue', meaning: 'Telling the producer to stop handing over packets / that it may continue.' },
      { term: 'FIFO', meaning: 'First in, first out: the order a queue preserves.' },
    ],
    lab: { id: 'm7-fsm', props: { queue: true }, caption: 'The interface state machine with a 4-slot transmit queue. Send tx in each state and see the table entry decide: transmit, enqueue (watch head and the slots), or drop. Bring the link up and step through the drain one packet at a time. Fill the queue while DOWN to see a tail drop, then admin_down to see the flush.' },
    program: { realOnly: true, note: 'The script follows the lab\'s suggested sequence. Watch eth0.q.head and eth0.q.count in the Locals view during the drain, and compare sent and dropped at the end.', code: `#include <stdio.h>

#define QCAP 4

enum state { ADMIN_DOWN, DOWN, UP };
static const char *names[] = { "ADMIN_DOWN", "DOWN", "UP" };

struct txq {                     // ring buffer of packet ids
    int slot[QCAP];
    int head, count;
};

struct iface {
    enum state st;
    int carrier;
    struct txq q;
    int sent, dropped;
};

static int q_push(struct txq *q, int id) {
    if (q->count == QCAP) return -1;                  // full: caller drops
    q->slot[(q->head + q->count) % QCAP] = id;
    q->count++;
    return 0;
}

static int q_pop(struct txq *q) {                     // caller checks count first
    int id = q->slot[q->head];
    q->head = (q->head + 1) % QCAP;
    q->count--;
    return id;
}

static void wire_send(struct iface *i, int id) { printf("  send #%d\\n", id); i->sent++; }

static void set_state(struct iface *i, enum state next) {
    if (next == i->st) return;
    printf("  %s -> %s\\n", names[i->st], names[next]);
    i->st = next;
    if (next == UP)                                   // entering UP: drain the queue, oldest first
        while (i->q.count) wire_send(i, q_pop(&i->q));
    if (next == ADMIN_DOWN) {                         // disabled: throw the backlog away
        i->dropped += i->q.count;
        i->q.count = 0;
    }
}

static void tx(struct iface *i, int id) {
    printf("tx #%d in %s\\n", id, names[i->st]);
    switch (i->st) {
    case UP:         wire_send(i, id); break;
    case DOWN:       if (q_push(&i->q, id)) { printf("  queue full: drop #%d\\n", id); i->dropped++; }
                     else printf("  queued (%d/%d)\\n", i->q.count, QCAP);
                     break;
    case ADMIN_DOWN: printf("  disabled: drop #%d\\n", id); i->dropped++; break;
    }
}

static void admin_up(struct iface *i)   { printf("admin_up\\n");   if (i->st == ADMIN_DOWN) set_state(i, i->carrier ? UP : DOWN); }
static void admin_down(struct iface *i) { printf("admin_down\\n"); set_state(i, ADMIN_DOWN); }
static void link_up(struct iface *i)    { printf("link_up\\n");    i->carrier = 1; if (i->st == DOWN) set_state(i, UP); }
static void link_down(struct iface *i)  { printf("link_down\\n");  i->carrier = 0; if (i->st == UP) set_state(i, DOWN); }

int main(void) {
    struct iface eth0 = { .st = ADMIN_DOWN };
    tx(&eth0, 1);
    admin_up(&eth0);
    tx(&eth0, 2);
    tx(&eth0, 3);
    link_up(&eth0);
    tx(&eth0, 4);
    link_down(&eth0);
    for (int id = 5; id <= 9; id++) tx(&eth0, id);
    admin_down(&eth0);
    printf("sent %d, dropped %d, queued %d\\n", eth0.sent, eth0.dropped, eth0.q.count);
    return 0;
}
` },
    internals: [
      '**Why count, not just head and tail.** A ring buffer with only head and tail indexes cannot tell full from empty: both look like head == tail. Keeping a count (as here) or leaving one slot always empty resolves it. The debug exercise shows what happens otherwise.',
      '**Where packets can be lost, and why that is accepted.** Networks drop packets on purpose: when a queue is full, holding more would only add delay (bufferbloat). Protocols above, such as TCP, detect the loss and retransmit. What matters is that every drop is counted, so `ip -s link` (or a switch\'s port counters) can show it. Here dropped = 6: one packet while disabled, one tail drop, and four flushed at admin_down.',
      '**Producer and consumer.** In a real system, packets are produced by the network stack (possibly on several CPUs) and consumed by the driver or a hardware DMA ring. The state machine and the queue then need locking, or a lock-free single-producer/single-consumer ring. The kernel\'s stop/wake calls are the flow control between the two sides.',
      '**Order guarantees.** The drain sends #2 before #3 because the ring is FIFO, and new packets that arrive during the drain must queue behind the old ones, not jump ahead, or packets of one connection would be reordered. Entering UP and draining is one action of the transition, so no tx event can be handled halfway through it.',
    ],
    experiments: [
      'In the lab: admin_up, then tx four times, then link_up. Step through the drain and check the order packets leave in.',
      'Keep sending tx while DOWN until a packet is dropped. Then send link_up: how many are sent?',
      'In the program, change QCAP to 2 and predict "sent" and "dropped" before running.',
      'Change set_state so that entering ADMIN_DOWN keeps the queue instead of flushing it. Then add admin_up after admin_down in main: which old packets are sent? Why is that a bad idea?',
    ],
    debug: {
      brief: 'Four packets are queued while the link is down. When the link comes up the drain loop sends nothing: "link up, draining:" is followed directly by "end of drain".',
      realOnly: true,
      code: `#include <stdio.h>

#define QCAP 4

// Ring buffer with only two indexes: empty when head == tail
struct txq { int slot[QCAP]; int head, tail; };

static int q_empty(const struct txq *q) { return q->head == q->tail; }

static void q_push(struct txq *q, int id) {
    q->slot[q->tail] = id;
    q->tail = (q->tail + 1) % QCAP;
}

static int q_pop(struct txq *q) {
    int id = q->slot[q->head];
    q->head = (q->head + 1) % QCAP;
    return id;
}

int main(void) {
    struct txq q = {0};
    for (int id = 1; id <= 4; id++)    // link is down: four packets wait
        q_push(&q, id);
    printf("link up, draining:");
    while (!q_empty(&q))
        printf(" #%d", q_pop(&q));
    printf("\\nend of drain\\n");
    return 0;
}
`,
      hint: 'After four pushes into a ring of 4, what are head and tail? What does q_empty say?',
      rootCause: 'Each push advances tail. After 4 pushes into a capacity-4 ring, tail has wrapped back to 0, equal to head. With only two indexes, a full ring looks exactly like an empty one, so q_empty() returns true and the four packets are silently stranded. q_push also never checks for full, so a fifth push would overwrite packet #1.',
      fix: 'Keep a count (empty: count == 0, full: count == QCAP) as the lesson\'s program does, or treat the ring as full when (tail + 1) % QCAP == head, which wastes one slot.',
    },
    quiz: [
      { q: 'The interface is DOWN with 2 queued packets. link_up arrives. What happens, in order?', options: ['State UP, then the 2 packets are sent oldest first', 'The 2 packets are dropped, then UP', 'Nothing until the next tx', 'The packets are sent newest first'], answer: 0, explain: 'Entering UP drains the queue in FIFO order.' },
      { q: 'The queue holds 4 of 4 while DOWN and a fifth packet arrives. With tail drop:', options: ['The oldest packet is discarded', 'The new packet is discarded and counted', 'The queue grows', 'The interface goes UP'], answer: 1, explain: 'Tail drop discards the arriving packet and increments the drop counter.' },
      { q: 'Why does entering ADMIN_DOWN flush the queue instead of keeping it?', options: ['To save memory only', 'So a re-enabled interface does not send stale traffic', 'Because the ring cannot hold packets in that state', 'Because carrier is 0'], answer: 1, explain: 'An administrator disabling an interface expects its pending traffic to be discarded, not delivered later, possibly much later.' },
    ],
    practical: { task: 'A ring buffer has capacity 8, head = 6 and count = 3. At which index is the next packet stored?', accept: ['1'], hint: '(head + count) % capacity.', explain: '(6 + 3) % 8 = 9 % 8 = 1: the tail has wrapped around to the start of the array.' },
  }),
];
