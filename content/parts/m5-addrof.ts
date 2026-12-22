import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 5, status: 'ready' });

// m5-addrof split into two one-idea parts: & takes an address, * reads and writes through it.
export const parts: Lesson[] = [
  L({
    id: 'm5-addrof.1', title: 'Take an address',
    summary: 'The & operator gives the address of a variable, and a pointer variable can store that address.',
    prerequisites: ['m5-addresses'],
    intro: [
      'Every variable fills some bytes of memory, and its **address** is the number of its first byte. The **address-of operator &** gives you that address: `&x` reads "the address of x".',
      'An address can be kept in a variable made for it: a **pointer**. `int *p = &x;` declares p as "a pointer to int" and stores x\'s address in it. The next lessons look at declarations closely; for now, read the type `int *` as "address of an int".',
      '**Taking an address does not read or change x: it only says where x lives.** Two different variables never share an address, so `&x == &y` is 0 (false), and after `p = &x`, `p == &x` is 1 (true). Only an **lvalue**, an expression that names an object in memory, has an address to take.',
      'The exact numbers change from run to run, so the programs here compare addresses with `==` instead of printing them. The simulator\'s Memory view shows the numbers for you.',
    ],
    terms: [
      { term: 'Address-of operator &', meaning: '&x yields the address of x, as a pointer to x\'s type.' },
      { term: 'Pointer', meaning: 'A variable whose value is an address.' },
      { term: 'int *', meaning: 'The type "pointer to int": the address of an int.' },
      { term: 'lvalue', meaning: 'An expression that names an object in memory, such as x or a[2]. Only an lvalue has an address to take.' },
    ],
    program: { code: `#include <stdio.h>

int main(void) {
    int x = 10;
    int y = 20;
    int *p = &x;            // & gives the address of x; p stores it

    printf("p == &x: %d\\n", p == &x);
    printf("p == &y: %d\\n", p == &y);
    printf("&x == &y: %d\\n", &x == &y);

    p = &y;                 // now p holds the address of y
    printf("after p = &y: p == &y is %d\\n", p == &y);
    printf("x = %d, y = %d\\n", x, y);
    return 0;
}
`, note: 'Open the Memory tab: x, y and p each have their own address, and p\'s value is the address of x, drawn as an arrow. Step p = &y and watch the arrow move to y. The last line shows that taking addresses did not change x or y.' },
    internals: [
      '**Check.** Only something stored in memory has an address. `&x` and `&a[2]` are fine, but `&5` and `&(x + 1)` do not compile: 5 and x + 1 are values, not objects. gcc reports "lvalue required as unary \'&\' operand".',
      '**Type.** The type of &x follows the type of x: if x is an int, &x is an `int *`; if c is a char, &c is a `char *`. The address alone does not say what lives there; the type does.',
      '**Emit.** Without optimization, gcc on x86-64 computes &x with a single lea instruction (load effective address), such as `lea rax, [rbp-0x14]`: it adds x\'s position in the stack frame to the frame\'s base address. No byte of x is read.',
    ],
    experiments: [
      'Example 1: `int a = 1, b = 2;` then `printf("%d\\n", &a == &b);` prints `0`. Two separate objects never share an address.',
      'Example 2: `int x = 10; int *p = &x;` then `printf("%d %d\\n", p == &x, x);` prints `1 10`. p holds x\'s address, and x itself is unchanged.',
      'Example 3: `int *p = &(x + 1);` does not compile. x + 1 is a computed value that lives in no variable, so it has no address. gcc says "lvalue required as unary \'&\' operand".',
      'Add `int z = 30;` and a line that makes p point at z. What does `p == &x` print now?',
    ],
    debug: {
      brief: 'This program does not compile. Find the line gcc rejects and explain why.',
      code: `#include <stdio.h>

int main(void) {
    int total = 5;
    int *p = &(total + 1);
    printf("%d\\n", *p);
    return 0;
}
`,
      hint: 'Which object in memory holds the value total + 1?',
      rootCause: 'total + 1 is a value computed on the fly; it is not stored in any variable, so it has no address. & needs an lvalue, and gcc stops with "lvalue required as unary \'&\' operand".',
      fix: 'Store the value first: int next = total + 1; int *p = &next;',
    },
    quiz: [
      { q: 'If x is an int, which expression has type int *?', options: ['&x', '*x', 'x', 'x + 1'], answer: 0, explain: '& produces a pointer to its operand\'s type.' },
      { q: 'What does this print?', code: `int x = 4;\nint *p = &x;\nprintf("%d\\n", p == &x);`, options: ['1', '0', '4', 'The address of x'], answer: 0, explain: 'p holds the address of x, so the comparison is true: 1.' },
      { q: 'What does this print?', code: `int a = 7, b = 7;\nprintf("%d\\n", &a == &b);`, options: ['0', '1', '7', 'It does not compile'], answer: 0, explain: 'a and b hold equal values but are two different objects with two different addresses.' },
      { q: 'Which line does NOT compile?', options: ['int *p = &5;', 'int *p = &x;', 'int *p = &a[2];', 'int *p = &x; p = &y;'], answer: 0, explain: '5 is a constant, not an object in memory, so it has no address.' },
    ],
    practical: { task: 'Run the program. What does its second line print?', accept: ['p == &y: 0', '0'], hint: 'At that point p still holds the address of x.', explain: 'p points at x, not y, so p == &y is false: 0.' },
  }),

  L({
    id: 'm5-addrof.2', title: 'Read through a pointer',
    summary: 'The * operator follows the address in a pointer to the object stored there, so *p can be read and assigned like that object.',
    prerequisites: ['m5-addrof.1'],
    intro: [
      'The **dereference (indirection) operator** `*` goes the other way from `&`: `*p` means "the object at the address stored in p". That object is the **pointee**. After `int *p = &x;`, the expression `*p` IS x: reading `*p` reads x, and `*p = 20;` writes x.',
      '**Whoever holds an object\'s address can read and change the object itself**, without knowing its name and without copying it. That is the point of pointers. Storing a new address in p is **re-pointing**: after `p = &y;`, `*p` means y.',
      'The `*` symbol has two jobs. In a declaration (`int *p`) it says "p is a pointer"; in an expression (`*p = 5`) it dereferences. `&` and `*` undo each other: `*&x` is x, and `&*p` equals p.',
    ],
    terms: [
      { term: 'Dereference (indirection) operator *', meaning: '*p designates the object p points to; it can be read or assigned.' },
      { term: 'Pointee', meaning: 'The object a pointer points to.' },
      { term: 'Re-pointing', meaning: 'Storing a new address in a pointer (p = &y), so that *p now means another object.' },
    ],
    program: { code: `#include <stdio.h>

int main(void) {
    int x = 10;
    int *p = &x;            // p holds the address of x

    printf("x = %d\\n", x);
    printf("*p = %d\\n", *p); // * : "the int stored at the address in p"

    *p = 20;                // writing through p changes x itself
    printf("after *p = 20: x = %d\\n", x);

    int y = *p + 1;         // reading through p
    printf("y = %d\\n", y);

    p = &y;                 // p can be re-pointed at another int
    *p = *p * 2;
    printf("x = %d, y = %d\\n", x, y);
    printf("*&x = %d, (&*p == p) is %d\\n", *&x, &*p == p);
    return 0;
}
`, note: 'Step it with the Memory tab open. Watch x change when *p = 20 runs, although x is not named on that line. Then watch the arrow move when p = &y runs: from then on, *p means y.' },
    internals: [
      '**Type.** The pointer\'s type tells the compiler how many bytes to read or write and how to interpret them: `*p` with `int *p` reads 4 bytes as a signed int; with a `char *` it reads 1 byte.',
      '**Load and store.** At machine level a pointer is a 64-bit number in a register or in memory, and `*p` is a load or store that uses it as an address. With gcc at -O0, `*p = 20` becomes `mov rax, QWORD PTR [rbp-0x10]` (load p) then `mov DWORD PTR [rax], 0x14` (store 4 bytes at that address).',
      '**Fault.** Dereferencing a pointer that does not point to a live object (NULL, never set, or pointing past an array) is undefined behaviour. On Linux a NULL dereference usually ends with SIGSEGV because page 0 is never mapped; the other cases may silently read or overwrite unrelated data.',
    ],
    experiments: [
      'Example 1: `int x = 3; int *p = &x; *p = *p + 4;` leaves x = 7. *p designates x, so the line is x = x + 4.',
      'Example 2: `int a = 1, b = 2; int *p = &a; p = &b; *p = 9;` leaves a = 1 and b = 9. p was re-pointed at b before the store.',
      'Example 3: `int x = 5; int *p = &x; int copy = *p; *p = 8;` leaves copy = 5 and x = 8. Reading *p copies the value at that moment; copy is a separate variable.',
      'After `p = &y;`, add `*p = 0;` and predict x and y before running.',
    ],
    debug: {
      brief: 'The programmer wants to set mtu to 9000 through p. gcc warns, the simulator stops, and a real run crashes. Find the mistake.',
      code: `#include <stdio.h>

int main(void) {
    int mtu = 1500;
    int *p = &mtu;
    p = 9000;              // meant: change mtu to 9000 through p
    printf("mtu = %d\\n", *p);
    return 0;
}
`,
      hint: 'What does p = 9000 change: the pointer or the int it points to?',
      rootCause: 'p = 9000 overwrites the POINTER with the number 9000 (0x2328), so p no longer points to mtu. gcc warns "assignment to \'int *\' from \'int\' makes pointer from integer without a cast" (gcc 14 makes this an error). *p then reads address 0x2328, which is not mapped: SIGSEGV.',
      fix: '*p = 9000; writes the int that p points to.',
    },
    quiz: [
      { q: 'What is x after these lines?', code: 'int x = 3;\nint *p = &x;\n*p = *p + 4;', options: ['7', '3', '4', 'the address of x plus 4'], answer: 0, explain: '*p designates x, so this is x = x + 4.' },
      { q: 'What are a and b after these lines?', code: 'int a = 1, b = 2;\nint *p = &a;\np = &b;\n*p = 9;', options: ['a = 1, b = 9', 'a = 9, b = 2', 'a = 9, b = 9', 'a = 1, b = 2'], answer: 0, explain: 'p was re-pointed at b before the store.' },
      { q: 'p holds the address of x. Which line changes x?', options: ['*p = 5;', 'p = 5;', 'p = &x;', 'int *q = p;'], answer: 0, explain: '*p = 5 stores into the object p points to. p = 5 (which gcc warns about) changes the pointer itself.' },
      { q: 'What does this print?', code: 'int x = 6;\nint *p = &x;\nprintf("%d\\n", *&x + *p);', options: ['12', '6', '0', 'It does not compile'], answer: 0, explain: '*&x is x (6) and *p is also x (6): 6 + 6 = 12.' },
    ],
    practical: { task: 'Run the program. What value of y does the line "x = …, y = …" show?', accept: ['42', 'y = 42'], hint: 'y starts as *p + 1 = 21, then p points to y and *p doubles it.', explain: 'y = 21, then *p = *p * 2 with p == &y gives 42.' },
  }),
];
