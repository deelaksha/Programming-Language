import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 7, status: 'ready' });

// m7-containerof in three parts: offsetof, an intrusive list (link as first member, so a cast suffices),
// then container_of for a link anywhere in the struct. The simulator has no offsetof, so parts 1 and 3
// run with real gcc; part 2 needs no offsetof and is simulated.
export const parts: Lesson[] = [
  L({
    id: 'm7-containerof.1', title: 'Member offset',
    summary: 'offsetof(type, member) gives the distance in bytes from the start of a struct to one of its members: a constant the compiler knows from the layout.',
    prerequisites: ['m7-dlist', 'm7-structs'],
    intro: [
      'Every member of a struct sits at a fixed distance from the start: its **offset**. The compiler fixes the offsets when it lays out the struct, including any **padding** added for alignment. They are the same for every object of that type.',
      'The standard macro **offsetof(type, member)** from `<stddef.h>` gives that offset in bytes, as a `size_t` constant. No object is needed: `offsetof(struct pkt, node)` is known at compile time.',
      'The offset is also the gap between two addresses in one object: `(char *)&a.node - (char *)&a` equals `offsetof(struct pkt, node)` for any struct pkt a. The conversion to `char *` makes the subtraction count bytes. **Member address = object address + offset.** The next two parts run this backwards, from a member to the whole object.',
    ],
    terms: [
      { term: 'Offset', meaning: 'The number of bytes from the start of a struct to the first byte of a member.' },
      { term: 'offsetof(type, member)', meaning: 'Standard macro from <stddef.h>: the byte offset of member within type, as a size_t constant.' },
      { term: 'Padding', meaning: 'Unused bytes the compiler inserts so each member starts at an address suited to its alignment.' },
    ],
    program: { realOnly: true, note: 'The first three lines print the layout of struct pkt. The fourth computes the same offset from a real object by subtracting two addresses as char *: it matches offsetof. struct item shows padding: link is at 16, not at 1 + 8 = 9.', code: `#include <stdio.h>
#include <stddef.h>

struct list_head { struct list_head *next, *prev; };
struct pkt {
    int id;                    // bytes 0-3
    int len;                   // bytes 4-7
    struct list_head node;     // bytes 8-23: two 8-byte pointers
};
struct item { char tag; double w; struct list_head link; };

int main(void) {
    struct pkt a = { .id = 1, .len = 64 };
    printf("offsetof(struct pkt, id)    = %zu\\n", offsetof(struct pkt, id));
    printf("offsetof(struct pkt, len)   = %zu\\n", offsetof(struct pkt, len));
    printf("offsetof(struct pkt, node)  = %zu\\n", offsetof(struct pkt, node));
    printf("&a.node - &a, in bytes      = %td\\n", (char *)&a.node - (char *)&a);
    printf("offsetof(struct item, link) = %zu\\n", offsetof(struct item, link));
    printf("sizeof(struct item)         = %zu\\n", sizeof(struct item));
    return 0;
}
` },
    internals: [
      '**Lay out.** The compiler places the members in order. The first member is always at offset 0: C guarantees no padding before it. Padding can appear between members and at the end. On x86-64 Linux with gcc, double and pointers have 8-byte alignment, so in struct item the 1-byte tag is followed by 7 padding bytes, w sits at 8 and link at 16, and the struct is 32 bytes.',
      '**Substitute.** offsetof is an integer constant expression: the compiler replaces it with a number from the layout. It costs nothing at run time and can go anywhere a constant can, for example an array size or a static_assert.',
      'Details (optional): the offset changes when the layout changes (reordering members, adding one, or packing the struct). Code that uses offsetof just needs recompiling; code that hard-codes 8 or 16 silently becomes wrong.',
    ],
    experiments: [
      'Example 1: in struct pkt { int id; int len; struct list_head node; }, id is at 0, len at 4 (an int is 4 bytes) and node at 8. No padding is needed before the pointer-aligned member, because 8 is already a multiple of 8.',
      'Example 2: struct item { char tag; double w; struct list_head link; }. tag takes byte 0. w needs an 8-byte-aligned offset, so bytes 1 to 7 are padding and w is at 8; link follows at 16. offsetof(struct item, link) is 16, not 9.',
      'Example 3: for any struct pkt a, `(char *)&a.len - (char *)&a` is 4, the same as offsetof(struct pkt, len). Without the char * conversions, `&a.len - &a` would not even compile: the two pointers have different types.',
      'Move node to the start of struct pkt and predict all three offsetof values before running.',
    ],
    debug: {
      brief: 'The program says link is at byte 12 of struct item, but a debugger shows that link starts at byte 16.',
      code: `#include <stdio.h>

struct list_head { struct list_head *next, *prev; };
struct item {
    int id;
    double w;
    struct list_head link;
};

int main(void) {
    // link comes after id and w, so its offset is their sizes added up
    size_t link_off = sizeof(int) + sizeof(double);
    printf("link is at byte %zu of struct item\\n", link_off);
    return 0;
}
`,
      hint: 'Where does w start, given that a double needs an 8-byte-aligned address?',
      rootCause: 'Adding the member sizes ignores padding. id takes bytes 0 to 3; w must start at a multiple of 8, so the compiler inserts 4 padding bytes and w is at 8 to 15. link starts at 16. The sum 4 + 8 = 12 is not an offset.',
      fix: 'Ask the compiler: `size_t link_off = offsetof(struct item, link);` (include <stddef.h>). It is always correct for the current layout.',
    },
    quiz: [
      { q: '`struct item { int id; double w; struct list_head link; };` on x86-64 Linux with gcc. What is offsetof(struct item, link)?', options: ['4', '12', '16', '24'], answer: 2, explain: 'id at 0, 4 padding bytes, w at 8 (alignment 8), link (two pointers, alignment 8) at 16.' },
      { q: 'What is offsetof of the first member of any struct?', options: ['0', '1', 'The size of the first member', 'It depends on the compiler'], answer: 0, explain: 'C guarantees no padding before the first member, so it is always at offset 0.' },
      { q: 'When is offsetof(struct pkt, node) worked out?', options: ['At compile time, from the layout', 'At run time, by reading an object', 'When the program first allocates a struct pkt', 'By the linker'], answer: 0, explain: 'It is an integer constant expression. No object is needed.' },
      { q: 'Why does `(char *)&a.node - (char *)&a` give a byte count?', options: ['Because subtraction of char * pointers counts in units of char, which is one byte', 'Because %td prints bytes', 'Because node is a pointer', 'Because a is a struct'], answer: 0, explain: 'Pointer subtraction counts in units of the pointed-to type. For char that unit is one byte.' },
    ],
    practical: { task: 'Name the header that defines offsetof.', accept: ['stddef.h', '<stddef.h>', '#include <stddef.h>'], hint: 'The same header defines size_t and ptrdiff_t.', explain: 'offsetof is defined in <stddef.h>.' },
  }),

  L({
    id: 'm7-containerof.2', title: 'Intrusive node',
    summary: 'In an intrusive list the link fields live inside the objects themselves. The list code only ever sees pointers to those embedded links.',
    prerequisites: ['m7-containerof.1'],
    intro: [
      'The linked lists earlier in this module were non-intrusive: each node was a separate allocation holding a value (or a pointer to one) plus next and prev. An **intrusive data structure** turns this inside out: **the object carries its own link.** A packet struct has a `struct list_head node;` member, an **embedded member**, and the list strings those members together. There is no separate node to allocate or free.',
      'The list code only knows **struct list_head**: next and prev pointers to other list_heads. It can add, remove and walk without knowing what the links are embedded in. One implementation serves packets, timers and routes alike.',
      'The list is circular, with a **sentinel head**: a list_head that is not inside any object. An empty list has head.next == head.prev == &head, and a walk stops when it gets back to the head.',
      'Walking gives you a pointer to the **member**, not to the object. In this part node is the first member, at offset 0, so member and object start at the same address and a cast gets you the object. The next part handles a link at any offset.',
    ],
    terms: [
      { term: 'Intrusive data structure', meaning: 'A container whose link fields live inside the stored objects, not in separately allocated nodes.' },
      { term: 'struct list_head', meaning: 'The Linux kernel\'s doubly linked list link: just next and prev pointers to other list_heads.' },
      { term: 'Sentinel head', meaning: 'A list_head that is inside no object and marks the start and end of a circular list.' },
      { term: 'Embedded member', meaning: 'A struct stored by value inside another struct, as opposed to a pointer to it.' },
    ],
    program: { note: 'Step the three list_add_tail calls and watch a.node, b.node and c.node point at each other: next and prev hold the addresses of the node members, not of the packets. In the loop, pos is a struct list_head *; the cast turns it into the struct pkt that starts at the same address.', code: `#include <stdio.h>

struct list_head { struct list_head *next, *prev; };

static void list_init(struct list_head *h) { h->next = h->prev = h; }
static void list_add_tail(struct list_head *n, struct list_head *h) {
    n->prev = h->prev;         // the new link goes between the last one and the head
    n->next = h;
    h->prev->next = n;
    h->prev = n;
}
struct pkt {
    struct list_head node;     // the embedded link, first member: offset 0
    int id;
    int len;
};
int main(void) {
    struct list_head rxq;      // sentinel head: inside no pkt
    list_init(&rxq);
    struct pkt a = { .id = 1, .len = 64 }, b = { .id = 2, .len = 1500 }, c = { .id = 3, .len = 9000 };
    list_add_tail(&a.node, &rxq);
    list_add_tail(&b.node, &rxq);
    list_add_tail(&c.node, &rxq);
    for (struct list_head *pos = rxq.next; pos != &rxq; pos = pos->next) {
        struct pkt *p = (struct pkt *)pos;     // valid only because node is at offset 0
        printf("id=%d len=%d\\n", p->id, p->len);
    }
    printf("rxq.next == &a.node: %s\\n", rxq.next == &a.node ? "yes" : "no");
    return 0;
}
` },
    internals: [
      '**Walk.** The loop follows next pointers from list_head to list_head. Each pos is the address of a node member, never of a packet.',
      '**Cast.** C guarantees that a pointer to a struct, suitably converted, points to its first member, and a pointer to the first member, converted back, points to the struct. node is the first member of struct pkt, so `(struct pkt *)pos` is correct. Move node anywhere else and the member\'s address is no longer the object\'s address: the same cast would point into the middle of the packet.',
      '**Why systems code likes it.** Inserting an object allocates nothing, so it can never fail with out-of-memory. The link and the data share cache lines. Given an object, it can be removed in O(1) without searching for its node. The costs: the struct must declare which lists it can be on, and an object must stay alive while it is linked, because freeing it leaves dangling next and prev pointers in its neighbours.',
      '**Several lists.** An object can be on several lists by having several list_head members, for example `all` and `active`. Only one of them can be the first member, which is one reason the next part needs a general way back from a member to its object.',
    ],
    experiments: [
      'Example 1: after list_init(&rxq), rxq.next and rxq.prev both point to rxq itself. The loop condition pos != &rxq is false at once, so walking an empty list prints nothing.',
      'Example 2: list_add_tail(&a.node, &rxq) on an empty list sets a.node.prev = &rxq and a.node.next = &rxq, then rxq.next = &a.node and rxq.prev = &a.node. The list now holds the address of a.node, which is also the address of a, because node is at offset 0.',
      'Example 3: with a, b, c added, the walk visits rxq.next = &a.node, then a.node.next = &b.node, then &c.node, then c.node.next = &rxq and stops. Each cast gives a, b, c in insertion order, so the program prints ids 1, 2, 3.',
      'Walk the list backwards using prev instead of next and predict the order.',
    ],
    debug: {
      brief: 'Three packets are added to rxq, but the walk prints only `id=3`.',
      code: `#include <stdio.h>

struct list_head { struct list_head *next, *prev; };

static void list_init(struct list_head *h) { h->next = h->prev = h; }
static void list_add_tail(struct list_head *n, struct list_head *h) {
    n->prev = h->prev;
    n->next = h;
    h->prev->next = n;
}
struct pkt { struct list_head node; int id; };

int main(void) {
    struct list_head rxq;
    list_init(&rxq);
    struct pkt a = { .id = 1 }, b = { .id = 2 }, c = { .id = 3 };
    list_add_tail(&a.node, &rxq);
    list_add_tail(&b.node, &rxq);
    list_add_tail(&c.node, &rxq);
    for (struct list_head *pos = rxq.next; pos != &rxq; pos = pos->next)
        printf("id=%d\\n", ((struct pkt *)pos)->id);
    return 0;
}
`,
      hint: 'After the first add, what does rxq.prev point to? Step list_add_tail and watch it.',
      rootCause: 'list_add_tail never updates h->prev, so the head keeps believing it is its own last element. Every add therefore links the new node between the head and the head: h->prev->next = n overwrites rxq.next each time. After three adds rxq.next is &c.node and a and b are no longer reachable from the head.',
      fix: 'Add the fourth step, `h->prev = n;`, so the new node becomes the last element.',
    },
    quiz: [
      { q: 'In an intrusive list of struct pkt, what do the next pointers point to?', options: ['The struct pkt objects', 'The list_head members inside the packets (or the head)', 'Separately allocated nodes', 'The id fields'], answer: 1, explain: 'The list only knows list_heads. Each next holds the address of another embedded list_head, or of the sentinel head.' },
      { q: 'An intrusive list insertion takes an object that is already allocated. Can it fail with out-of-memory?', options: ['Yes, it allocates a node', 'No: the link is inside the object', 'Only for the first element', 'Only on 32-bit systems'], answer: 1, explain: 'No allocation is needed: insertion only writes four pointers. That is one reason kernels prefer intrusive containers.' },
      { q: 'What does an empty circular list with a sentinel head look like?', options: ['head.next == NULL', 'head.next == head.prev == &head', 'head.next == head.prev == NULL', 'head.prev == head.next->next'], answer: 1, explain: 'An empty list points to itself in both directions, so no special case for NULL is needed.' },
      { q: 'Why is `(struct pkt *)pos` correct in this part\'s program?', options: ['Any cast between struct pointers is correct', 'node is the first member, so it starts at the same address as the struct', 'pos was allocated with malloc', 'list_head and pkt have the same size'], answer: 1, explain: 'C guarantees a pointer to a struct\'s first member, converted, points to the struct. For any other member that is not true.' },
    ],
    practical: { task: 'An object of struct pkt is on the list. Should it be freed before or after it is removed from the list? Answer before or after.', accept: ['after'], hint: 'What do its neighbours\' next and prev point to while it is linked?', explain: 'While linked, its neighbours point into it. Remove it first, then free it; otherwise the list holds dangling pointers.' },
  }),

  L({
    id: 'm7-containerof.3', title: 'container_of',
    summary: 'container_of subtracts offsetof(type, member) from a pointer to a member to get back a pointer to the struct that contains it.',
    prerequisites: ['m7-containerof.2'],
    intro: [
      'When the link is not the first member, a cast no longer works: the member starts some bytes after the object. Those bytes are exactly `offsetof(type, member)`. **Object address = member address − offset.**',
      'The macro that does this is **container_of(ptr, type, member)**. `container_of(ptr, struct pkt, node)` turns a `struct list_head *` pointing at a packet\'s node into a pointer to the **enclosing object**, the `struct pkt *` around it. It converts ptr to `char *` so the subtraction counts bytes, then converts the result to the struct pointer type.',
      'The Linux kernel is built on this pattern. list_head, hlist_node, red-black tree nodes and many more are embedded in thousands of structures, and container_of (often through list_entry or list_for_each_entry) recovers the objects.',
    ],
    terms: [
      { term: 'container_of(ptr, type, member)', meaning: 'Macro that subtracts offsetof(type, member) from ptr to get a pointer to the enclosing object of that type.' },
      { term: 'Enclosing object', meaning: 'The struct that contains the member ptr points to.' },
    ],
    lab: { id: 'm7-layout', props: { mode: 'containerof', preset: 'pkt' }, caption: 'Pick the member that p points to and step: p marks that member\'s first byte in the struct\'s byte grid (example addresses), offsetof highlights the bytes back to the start, the subtraction is done on a char * so it counts bytes, and the cast gives obj, the start of the object. Tick packed to see the offset, and therefore the arithmetic, change.' },
    program: { realOnly: true, note: 'node is now at offset 8, so the cast from the previous part would be wrong. In the loop, container_of subtracts 8 from each pos. The last line checks the round trip without printing any address: container_of(&b.node, struct pkt, node) gives &b.', code: `#include <stdio.h>
#include <stddef.h>

struct list_head { struct list_head *next, *prev; };

// From a pointer to a member, back to the struct that contains it
#define container_of(ptr, type, member) \\
    ((type *)((char *)(ptr) - offsetof(type, member)))

static void list_init(struct list_head *h) { h->next = h->prev = h; }
static void list_add_tail(struct list_head *n, struct list_head *h) {
    n->prev = h->prev; n->next = h; h->prev->next = n; h->prev = n;
}
struct pkt {
    int id;
    int len;
    struct list_head node;     // not the first member: offset 8
};
int main(void) {
    struct list_head rxq;
    list_init(&rxq);
    struct pkt a = { .id = 1, .len = 64 }, b = { .id = 2, .len = 1500 }, c = { .id = 3, .len = 9000 };
    list_add_tail(&a.node, &rxq);
    list_add_tail(&b.node, &rxq);
    list_add_tail(&c.node, &rxq);
    for (struct list_head *pos = rxq.next; pos != &rxq; pos = pos->next) {
        struct pkt *p = container_of(pos, struct pkt, node);
        printf("id=%d len=%d\\n", p->id, p->len);
    }
    printf("container_of(&b.node) == &b: %s\\n", container_of(&b.node, struct pkt, node) == &b ? "yes" : "no");
    return 0;
}
` },
    internals: [
      '**Convert.** ptr becomes a `char *`, so arithmetic on it counts single bytes.',
      '**Subtract.** offsetof is a size_t constant from the layout. Subtracting it is pointer arithmetic inside one object (the struct), and converting the result to `struct pkt *` gives a pointer to the object that really exists there. It is only correct if ptr really points at that member of an object of that type. The macro cannot check this: naming the wrong member silently gives a pointer into the middle of something else. Never apply it to the sentinel head, which is inside no object.',
      '**Type check (kernel).** Linux defines container_of roughly as `({ void *__mptr = (void *)(ptr); static_assert(__same_type(*(ptr), ((type *)0)->member) || __same_type(*(ptr), void), "pointer type mismatch in container_of()"); ((type *)(__mptr - offsetof(type, member))); })`. It relies on gcc extensions: statement expressions `({ ... })` (gcc -Wpedantic warns "ISO C forbids braced-groups within expressions"), arithmetic on void *, and typeof (inside __same_type). In -std=c17 the spelling `typeof` is not a keyword, only gcc\'s `__typeof__` is; C23 made typeof standard. With those extensions, passing a pointer of the wrong type becomes a compile error. The version in this lesson is standard C17 without that check.',
      'Details (optional): one object on two lists has two list_head members, say `all` and `active`. A walk of the active list must use `container_of(pos, struct port, active)`, and a walk of the all list `container_of(pos, struct port, all)`. The kernel\'s list_for_each_entry(p, &head, member) takes the member name once and does both the walk and the container_of.',
    ],
    experiments: [
      'Example 1: pos points to b.node. Say b starts at address 0x1000 (an example address; the program never prints real ones), so b.node is at 0x1008. container_of computes (char *)0x1008 - 8 = 0x1000 and converts it to struct pkt *, which is &b. So p->id is 2.',
      'Example 2: with the link first, as in the previous part, offsetof is 0 and container_of subtracts nothing: it reduces to the plain cast. The macro works for every position, including the first.',
      'Example 3: without the char * conversion, `(struct list_head *)pos - 8` would move back 8 whole list_heads, 8 × 16 = 128 bytes, far outside b. The conversion is what makes the 8 mean bytes.',
      'In the lab, choose member data, then id. What is offsetof for id, and what does container_of do when the offset is 0?',
    ],
    debug: {
      brief: 'struct port { int id; int speed; struct list_head all; int cost; int mtu; struct list_head active; }. Every port is on the all list; only port 2 (id 2, speed 25, cost 40, mtu 9100) is on the active list. The walk of the active list uses `struct port *p = container_of(pos, struct port, all);` and prints "active port id=40 speed=9100". Where do 40 and 9100 come from?',
      hint: 'Which member links the active list, and which member name does container_of use?',
      rootCause: 'The active list links the active members, but the loop names all. pos points at p2.active (offset 32 on x86-64 Linux); the macro subtracts offsetof(struct port, all) = 8, and the result is 24 bytes past the start of p2, where cost (offset 24) and mtu (offset 28) live. Reading ->id and ->speed there reads p2.cost (40) and p2.mtu (9100). Strictly this is undefined behaviour: the pointer does not point to a struct port.',
      fix: 'Use the member that links this list: `container_of(pos, struct port, active)`. The kernel\'s list_for_each_entry(p, &active_ports, active) names the member once and avoids this mismatch.',
    },
    quiz: [
      { q: 'p points to the link member of an item at address 0x1010, and offsetof(struct item, link) is 16. What does container_of(p, struct item, link) give?', options: ['0x1000', '0x0f00', '0x1020', '0x1010'], answer: 0, explain: 'Member address minus offset: 0x1010 - 16 = 0x1010 - 0x10 = 0x1000.' },
      { q: 'Why does container_of convert to char * before subtracting?', options: ['To make the result const', 'So the subtraction counts bytes instead of whole list_heads', 'Because offsetof returns a char', 'Because the kernel requires it'], answer: 1, explain: 'Pointer arithmetic scales by the pointed-to size. Subtracting 8 from a struct list_head * would move back 8 × 16 = 128 bytes.' },
      { q: 'What does the plain C17 container_of do if you name the wrong member?', options: ['Compile error', 'It returns NULL', 'It silently computes a pointer to the wrong place', 'It aborts at run time'], answer: 2, explain: 'The plain macro has no type check: any member name of the right struct compiles. Using the result is undefined behaviour. The kernel version adds a compile-time check with gcc extensions.' },
      { q: 'Can container_of be applied to the sentinel head of a list?', options: ['Yes, it gives the first element', 'Yes, it gives the last element', 'No: the head is not inside any object, so the result points at nothing valid', 'Only when the list is empty'], answer: 2, explain: 'The head is a bare list_head. There is no enclosing object, which is why every walk stops at the head before converting.' },
    ],
    practical: { task: 'A member lives at address 0x5040 and offsetof(struct conn, member) is 0x28. Give the address of the struct conn in hex.', accept: ['0x5018', '5018', '0x00005018'], hint: '0x5040 - 0x28.', explain: '0x5040 - 0x28 = 0x5018: that is what container_of computes.' },
  }),
];
