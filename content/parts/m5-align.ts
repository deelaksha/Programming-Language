import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 5, status: 'ready' });

// m5-align split in two: what alignment is (per type, _Alignof), then the padding it forces inside structs.
// Sizes and offsets checked with gcc 13.3 on x86-64 Linux. Offsets are computed by pointer subtraction inside
// one object (the simulator has no offsetof).
export const parts: Lesson[] = [
  L({
    id: 'm5-align.1', title: 'Alignment',
    summary: 'Every type has an alignment: the number its address must be a multiple of, reported by _Alignof.',
    prerequisites: ['m5-strstruct', 'm3-struct'],
    intro: [
      'Every type has an **alignment**: an object of that type must start at an address that is a multiple of this number. On x86-64 Linux, `char` has alignment 1, `short` 2, `int` and `float` 4, `long`, `double` and pointers 8. For these basic types that is **natural alignment**: alignment equals size. The C11 operator **_Alignof**(type) reports it, as a size_t. The platform\'s **ABI** fixes these numbers.',
      'Hardware is the reason. Memory moves in aligned chunks, and an aligned 8-byte value never straddles two cache lines or two pages, so one access is enough. x86-64 tolerates **misaligned** ordinary loads and stores (sometimes more slowly), but some instructions and many other CPUs refuse them.',
      '**Alignment and size are different numbers.** An array has the alignment of its element type: `int[4]` is 16 bytes but needs only 4-byte alignment. A struct has the alignment of its most demanding member.',
    ],
    terms: [
      { term: 'Alignment', meaning: 'The number an object\'s address must be a multiple of; _Alignof(T).' },
      { term: '_Alignof', meaning: 'C11 operator giving a type\'s alignment in bytes (alignof with <stdalign.h>).' },
      { term: 'Natural alignment', meaning: 'Alignment equal to the type\'s size, true for the basic types up to 8 bytes on x86-64.' },
      { term: 'Misaligned', meaning: 'Stored at an address that is not a multiple of the type\'s alignment.' },
      { term: 'ABI', meaning: 'Application binary interface: the platform rules for sizes, alignment, layout and calls (here the System V x86-64 ABI).' },
    ],
    program: { code: `#include <stdio.h>

struct reading {                 // alignment of a struct = largest member alignment
    char   unit;
    double value;
};

int main(void) {
    printf("type      size  alignment\\n");
    printf("char      %4zu  %9zu\\n", sizeof(char), _Alignof(char));
    printf("short     %4zu  %9zu\\n", sizeof(short), _Alignof(short));
    printf("int       %4zu  %9zu\\n", sizeof(int), _Alignof(int));
    printf("double    %4zu  %9zu\\n", sizeof(double), _Alignof(double));
    printf("int *     %4zu  %9zu\\n", sizeof(int *), _Alignof(int *));
    printf("int[4]    %4zu  %9zu\\n", sizeof(int[4]), _Alignof(int[4]));
    printf("reading   %4zu  %9zu\\n", sizeof(struct reading), _Alignof(struct reading));
    return 0;
}
`, note: 'Each line prints a type\'s size and its alignment. For the basic types they are equal. int[4] is 16 bytes but only 4-aligned (its elements are ints). struct reading takes the alignment of its double, 8.' },
    internals: [
      '**Place.** The compiler puts every object it creates at a suitably aligned address: globals, locals and struct members. The System V ABI keeps RSP a multiple of 16 at every call, and glibc\'s malloc returns blocks aligned to 16 bytes on x86-64, enough for any basic type.',
      '**Access.** On x86-64 an ordinary misaligned load such as `mov eax, [rdi]` works, but aligned SSE loads such as `movaps` fault when the address is not a multiple of 16, and a misaligned access is not guaranteed to be atomic. In C, accessing an object through a misaligned pointer is undefined behaviour, and gcc may emit instructions that assume alignment.',
      '**Request more.** Details (optional): `_Alignas(64)` (C11) asks for a stricter alignment, for example to give each thread\'s counter its own 64-byte cache line, and `aligned_alloc(64, size)` does the same for heap blocks. long double is 16 bytes with alignment 16 on x86-64. On the old 32-bit i386 ABI, a double inside a struct was only 4-aligned.',
    ],
    experiments: [
      'Example 1: `_Alignof(double)` is 8, so a double may start at address 0x1000, 0x1008 or 0x1010, but never at 0x100c.',
      'Example 2: `sizeof(int[4])` is 16 but `_Alignof(int[4])` is 4. An array only needs its first element aligned; the others follow at multiples of 4.',
      'Example 3: `struct reading { char unit; double value; };` has alignment 8, the largest of its members (1 and 8). Every struct reading therefore starts at a multiple of 8, which keeps value aligned too.',
    ],
    debug: { brief: 'The program should print the alignment an int[4] needs, which is 4, but it prints 16.', code: `#include <stdio.h>

int main(void) {
    /* should print the alignment an int[4] needs, which is 4 */
    printf("an int[4] must start at a multiple of %zu\\n", sizeof(int[4]));
    return 0;
}
`, hint: 'Which operator gives a size, and which one gives an alignment?', rootCause: 'sizeof(int[4]) is the array\'s size, 4 × 4 = 16 bytes. An array\'s alignment is its element type\'s alignment, 4. Size and alignment are equal for the basic types, which hides the mix-up until an array or struct is involved.', fix: 'Use _Alignof(int[4]) instead of sizeof(int[4]).' },
    quiz: [
      { q: 'What is _Alignof(double) on x86-64 Linux?', options: ['8', '4', '16', '1'], answer: 0, explain: 'double is naturally aligned to 8 on x86-64.' },
      { q: 'What is _Alignof(int[10]) on x86-64 Linux?', options: ['4', '40', '8', '10'], answer: 0, explain: 'An array has the alignment of its element type.' },
      { q: 'An int has alignment 4. At which of these addresses may an int start?', options: ['0x1004', '0x1002', '0x1001', '0x1003'], answer: 0, explain: 'Only 0x1004 is a multiple of 4.' },
      { q: 'What is _Alignof(struct { char c; short s; }) on x86-64 Linux?', options: ['2', '1', '3', '4'], answer: 0, explain: 'A struct takes the largest alignment of its members: short\'s 2.' },
    ],
    practical: { task: 'Run the program. What alignment is printed for struct reading?', accept: ['8'], hint: 'Last line, last column.', explain: 'Its most demanding member is the double, alignment 8.' },
  }),

  L({
    id: 'm5-align.2', title: 'Padding',
    summary: 'To keep every member aligned, the compiler inserts unused padding bytes inside and at the end of structs.',
    prerequisites: ['m5-align.1'],
    intro: [
      'To keep every struct member aligned, the compiler inserts **padding**: unused bytes between members. The rule: **place each member at the next offset that is a multiple of its alignment, then round the size up to the struct\'s alignment** (its largest member\'s). A member\'s **offset** is its distance in bytes from the start of the struct, and **offsetof**(type, member) from <stddef.h> reports it.',
      'In `struct { char flag; double value; short id; }`, flag is at offset 0, then 7 padding bytes so value starts at 8, then id at 16. The size is then rounded up from 18 to 24 with 6 bytes of **tail padding**. Only 11 of the 24 bytes hold data.',
      'Tail padding exists for arrays: in an array of structs, element 1 starts sizeof bytes after element 0, and it must be aligned too. Ordering members from the largest alignment to the smallest usually removes most padding: the same three fields as double, short, char take 16 bytes. gcc\'s **packed** attribute removes padding altogether, at the cost of misaligned members.',
    ],
    terms: [
      { term: 'Padding', meaning: 'Unused bytes the compiler inserts between struct members to keep each one aligned.' },
      { term: 'Tail padding', meaning: 'Padding at the end so that sizeof is a multiple of the struct\'s alignment, keeping array elements aligned.' },
      { term: 'Offset', meaning: 'A member\'s distance in bytes from the start of its struct.' },
      { term: 'offsetof', meaning: 'Macro from <stddef.h>: offsetof(type, member) gives a member\'s offset.' },
      { term: 'packed', meaning: 'gcc attribute __attribute__((packed)): no padding; members may be misaligned.' },
    ],
    lab: { id: 'm5-layout', caption: 'Type any struct (char, short, int, long, float, double, pointers, arrays) and step through the layout gcc computes on x86-64: each member\'s alignment, the padding before it, the tail padding, and the size if you reorder the members.' },
    program: { code: `#include <stdio.h>

struct loose { char flag; double value; short id; };   // "natural" order
struct tight { double value; short id; char flag; };   // largest alignment first

int main(void) {
    struct loose l;
    struct tight t;
    struct loose arr[2];
    // A member's offset = its address minus the struct's address, in bytes.
    printf("loose: value at %td, id at %td, size %zu\\n",
           (char *)&l.value - (char *)&l, (char *)&l.id - (char *)&l, sizeof l);
    printf("tight: id at %td, flag at %td, size %zu\\n",
           (char *)&t.id - (char *)&t, (char *)&t.flag - (char *)&t, sizeof t);
    printf("arr[1] starts %td bytes after arr[0]\\n", (char *)&arr[1] - (char *)&arr[0]);
    return 0;
}
`, note: 'A member\'s offset is computed as its address minus the struct\'s address, counted in bytes through char *. loose wastes 13 bytes on padding and is 24 bytes; tight holds the same fields in 16. arr[1] starts 24 bytes after arr[0]: the tail padding is part of every element.' },
    internals: [
      '**Rule.** The layout rule comes from the System V x86-64 ABI, which gcc follows, so every compiler on the platform agrees on it. C itself only promises that members are in declaration order, that the first is at offset 0, and that there is no padding before it.',
      '**Copy.** Padding bytes have unspecified values. Copying a struct may or may not copy them, so memcmp of two structs with equal members can report a difference. Writing a struct to a file or a socket also writes whatever was in its padding: the Linux kernel has had to fix many such information leaks.',
      '**Pack.** Details (optional): `__attribute__((packed))` removes all padding (the loose struct becomes 11 bytes). gcc then generates code that copes with misaligned members, but a pointer taken to such a member is assumed to be aligned; gcc warns with -Waddress-of-packed-member. gcc\'s -Wpadded warns wherever padding is inserted.',
    ],
    experiments: [
      'Example 1: `struct { char a; int b; char c; }` is 12 bytes: a at 0, 3 padding bytes, b at 4, c at 8, 3 bytes of tail padding. Reordered as `{ int b; char a; char c; }` it is 8 bytes: b at 0, a at 4, c at 5, 2 bytes of tail padding.',
      'Example 2: in `struct loose arr[2];`, arr[1] starts 24 bytes after arr[0], so arr[1].value is at 24 + 8 = 32, a multiple of 8. Without the 6 tail bytes it would be at 18 + 8 = 26: misaligned.',
      'Example 3: adding `char tag;` at the end of struct tight leaves sizeof at 16. tag fits into the tail padding at offset 11, and 12 rounds up to 16 just as 11 did.',
    ],
    debug: { brief: 'A 7-byte header arrives from the network: type 1, length 64, id 42. The program copies it into struct hdr and reads length = 10752 and id = 0.', code: `#include <stdio.h>
#include <string.h>
#include <stdint.h>
struct hdr { uint8_t type; uint32_t length; uint16_t id; };
int main(void) {
    unsigned char wire[16] = {0x01, 0x40, 0x00, 0x00, 0x00, 0x2a, 0x00};
    struct hdr h;
    memcpy(&h, wire, sizeof h);
    printf("sizeof(struct hdr) = %zu\\n", sizeof h);
    printf("type=%u length=%u id=%u\\n", h.type, h.length, h.id);
    return 0;
}
`, hint: 'Compute the offset of length in struct hdr: (char *)&h.length - (char *)&h. Is it 1, as in the wire format?', rootCause: 'length must be 4-aligned, so the struct has 3 padding bytes after type and length is at offset 4, not 1; id is at 8, and 2 bytes of tail padding make sizeof 12. memcpy copies the wire bytes one to one, so length is read from wire bytes 4..7 = 00 2a 00 00, which is 0x2a00 = 10752, and id from bytes 8..9, which are 0.', fix: 'Parse each field from its wire offset: memcpy(&h.length, wire + 1, 4); memcpy(&h.id, wire + 5, 2); (then convert from network byte order if the protocol needs it). A gcc-only alternative is __attribute__((packed)) and copying exactly 7 bytes.' },
    quiz: [
      { q: 'On x86-64 Linux, what is sizeof(struct { char a; int b; char c; })?', options: ['12', '6', '8', '9'], answer: 0, explain: 'a@0, 3 padding, b@4, c@8, 3 tail padding.' },
      { q: 'On x86-64 Linux, what is sizeof(struct { int b; char a; char c; })?', options: ['8', '6', '12', '4'], answer: 0, explain: 'b@0, a@4, c@5, 2 tail padding to reach a multiple of 4.' },
      { q: 'Why is there tail padding?', options: ['So every element of an array of the struct is aligned', 'To store the struct\'s size', 'To hold a null terminator', 'Because the CPU always reads 8 bytes'], answer: 0, explain: 'arr[1] starts sizeof bytes after arr[0] and must be aligned for the struct.' },
      { q: 'On x86-64 Linux, what is sizeof(struct { double v; char c; })?', options: ['16', '9', '8', '12'], answer: 0, explain: '8 + 1 = 9, rounded up to a multiple of 8 (the double\'s alignment): 16.' },
    ],
    practical: { task: 'Run the program. What is the size of struct loose?', accept: ['24', '24 bytes'], hint: 'The "loose:" line.', explain: '1 + 7 padding + 8 + 2 + 6 tail padding = 24.' },
  }),
];
