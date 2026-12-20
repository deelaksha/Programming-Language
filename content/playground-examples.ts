// Starter programs for the playground. Every one is run by tests/playground-examples.test.ts.
import type { Example } from '@/components/stepper/CStepper';

export const PLAYGROUND_EXAMPLES: Example[] = [
  {
    id: 'fib', title: 'Recursion: Fibonacci table', mode: 'sim',
    about: 'each call to fib() pushes a frame; watch Call stack and Address space',
    code: `#include <stdio.h>

int fib(int n) {
    if (n < 2) return n;
    return fib(n - 1) + fib(n - 2);
}

int main(void) {
    int table[8];
    for (int i = 0; i < 8; i++) {
        table[i] = fib(i);
    }
    for (int i = 0; i < 8; i++) {
        printf("%d ", table[i]);
    }
    printf("\\n");
    return 0;
}
`,
  },
  {
    id: 'regions', title: 'Where variables live', mode: 'real',
    about: 'a global, a static, a string literal, a local and a malloc block — one in each region',
    code: `#include <stdio.h>
#include <stdlib.h>

int counter = 7;              /* .data: initialized global */
int zeroed;                   /* .bss: zero-initialized global */
const char *msg = "hello";    /* msg in .data, the characters in .rodata */

int main(void) {
    static int calls = 0;     /* .data: static local, lives for the whole run */
    int local = 42;           /* stack */
    int *box = malloc(sizeof *box);   /* the pointer is on the stack, the int on the heap */
    *box = local + counter;
    calls++;
    printf("%p stack\\n%p heap\\n%p .data\\n%p .bss\\n%p .rodata\\n",
           (void *)&local, (void *)box, (void *)&counter, (void *)&zeroed, (void *)msg);
    free(box);
    return 0;
}
`,
  },
  {
    id: 'heap', title: 'malloc, free and a dangling pointer', mode: 'real',
    about: 'open the Heap tab: real block sizes from glibc, then free() and a large mmap block',
    code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    int *nums = malloc(5 * sizeof *nums);   /* 20 bytes requested */
    char *name = malloc(100);
    strcpy(name, "Ada");
    for (int i = 0; i < 5; i++) nums[i] = i * i;
    free(nums);                             /* nums still holds the old address: dangling */
    nums = NULL;
    char *big = malloc(200000);             /* large: glibc gives it its own mmap mapping */
    big[0] = 'x';
    printf("%s %c\\n", name, big[0]);
    free(big);                              /* the mapping is returned to the kernel */
    free(name);
    return 0;
}
`,
  },
  {
    id: 'list', title: 'Linked list on the heap', mode: 'real',
    about: 'three nodes, each a separate malloc block linked by next pointers',
    code: `#include <stdio.h>
#include <stdlib.h>

struct node { int value; struct node *next; };

struct node *push(struct node *head, int v) {
    struct node *n = malloc(sizeof *n);
    n->value = v;
    n->next = head;
    return n;
}

int main(void) {
    struct node *head = NULL;
    for (int i = 1; i <= 3; i++) head = push(head, i * 10);
    for (struct node *p = head; p; p = p->next) printf("%d -> ", p->value);
    printf("NULL\\n");
    while (head) { struct node *next = head->next; free(head); head = next; }
    return 0;
}
`,
  },
  {
    id: 'swap', title: 'Pointers: swap through addresses', mode: 'sim',
    about: 'swap() receives two addresses; the Pointer diagram shows the arrows',
    code: `#include <stdio.h>

void swap(int *a, int *b) {
    int t = *a;
    *a = *b;
    *b = t;
}

int main(void) {
    int x = 3, y = 8;
    swap(&x, &y);
    printf("x=%d y=%d\\n", x, y);
    return 0;
}
`,
  },
  {
    id: 'stdin', title: 'Reading input (scanf)', mode: 'real', stdin: '5 7',
    about: 'the stdin box in the toolbar is the program’s input',
    code: `#include <stdio.h>

int main(void) {
    int a, b;
    if (scanf("%d %d", &a, &b) != 2) {
        printf("expected two numbers\\n");
        return 1;
    }
    printf("%d + %d = %d\\n", a, b, a + b);
    return 0;
}
`,
  },
  {
    id: 'overflow', title: 'Stack buffer overflow', mode: 'real',
    about: 'writes past a local array; tick ASan + UBSan to see the report',
    code: `#include <stdio.h>
#include <string.h>

int main(void) {
    char small[8];
    int guard = 1234;
    strcpy(small, "this string is far too long");
    printf("%s %d\\n", small, guard);
    return 0;
}
`,
  },
];
