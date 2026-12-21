// Starter programs for the playground. Every one is run by tests/playground-examples.test.ts.
import type { Example } from '@/components/stepper/CStepper';

export const PLAYGROUND_EXAMPLES: Example[] = [
  {
    id: 'basics', title: 'Variables, arithmetic and one pointer', mode: 'sim', level: 'beginner', lesson: 'm3-vars',
    about: 'three variables get values, one is computed, and a pointer doubles it — step and watch each box change',
    expect: 'total = 16\n',
    challenge: 'Change *p = *p * 2 to *p = *p + 1. Predict the output, then run it.',
    code: `#include <stdio.h>

int main(void) {
    int apples = 3;
    int oranges = 5;
    int total = apples + oranges;
    int *p = &total;
    *p = *p * 2;
    printf("total = %d\\n", total);
    return 0;
}
`,
  },
  {
    id: 'pointer', title: 'A pointer: read, write and re-point', mode: 'sim', level: 'beginner', lesson: 'm5-addrof',
    about: 'ptr stores the address of x; writing through it changes x, then ptr is pointed at y — watch the arrow move',
    expect: 'x = 18, y = 14\n',
    challenge: 'Before ptr = &y, add int **pp = &ptr; and change x with **pp = 1. Predict what the arrows will look like.',
    code: `#include <stdio.h>

int main(void) {
    int x = 13;
    int *ptr = &x;          // ptr stores the address of x
    *ptr = *ptr + 5;        // write through ptr: x becomes 18
    int y = 7;
    ptr = &y;               // ptr now points to y; x keeps 18
    *ptr = *ptr * 2;        // this time y changes
    printf("x = %d, y = %d\\n", x, y);
    return 0;
}
`,
  },
  {
    id: 'loop', title: 'A loop with a condition', mode: 'sim', level: 'beginner', lesson: 'm3-for',
    about: 'i counts 1 to 6; the if decides which numbers are added',
    expect: 'sum of even numbers = 12\n',
    challenge: 'Make it add the odd numbers instead. What is the new sum?',
    code: `#include <stdio.h>

int main(void) {
    int sum = 0;
    for (int i = 1; i <= 6; i++) {
        if (i % 2 == 0) {
            sum = sum + i;
        }
    }
    printf("sum of even numbers = %d\\n", sum);
    return 0;
}
`,
  },
  {
    id: 'func', title: 'Calling a function', mode: 'sim', level: 'beginner', lesson: 'm3-functions',
    about: 'add() gets copies of the arguments in its own stack frame and returns one value',
    expect: '2 + 3 = 5\n',
    challenge: 'Inside add(), set a = 100 before the return. Does x in main change? Check the Call stack.',
    code: `#include <stdio.h>

int add(int a, int b) {
    int sum = a + b;
    return sum;
}

int main(void) {
    int x = 2;
    int y = 3;
    int result = add(x, y);
    printf("%d + %d = %d\\n", x, y, result);
    return 0;
}
`,
  },
  {
    id: 'array', title: 'An array in memory', mode: 'sim', level: 'beginner', lesson: 'm3-arrays',
    about: 'five ints sit next to each other, 4 bytes apart; the loop finds the largest',
    expect: 'largest = 9\n',
    challenge: 'In the Memory tab, find the address of nums[2]. How far is it from nums[0], and why?',
    code: `#include <stdio.h>

int main(void) {
    int nums[5] = {4, 9, 2, 7, 5};
    int largest = nums[0];
    for (int i = 1; i < 5; i++) {
        if (nums[i] > largest) {
            largest = nums[i];
        }
    }
    printf("largest = %d\\n", largest);
    return 0;
}
`,
  },
  {
    id: 'string', title: 'A string is an array of chars', mode: 'sim', level: 'beginner', lesson: 'm3-strings',
    about: 'the bytes of "hello" end with a 0 byte; the loop counts until it finds it',
    expect: 'hello has 5 characters\n',
    challenge: 'Switch the byte view to ascii. Which byte ends the string?',
    code: `#include <stdio.h>

int main(void) {
    char word[] = "hello";
    int n = 0;
    while (word[n] != '\\0') {
        n++;
    }
    printf("%s has %d characters\\n", word, n);
    return 0;
}
`,
  },
  {
    id: 'hex', title: 'Decimal, hexadecimal and bytes', mode: 'sim', level: 'beginner', lesson: 'm1-octal-hex',
    about: 'the same number printed three ways; the byte map shows it stored least significant byte first',
    expect: '300 = 0x12c, low byte 44\n',
    challenge: 'Use 256 instead of 300. Predict all three values first.',
    code: `#include <stdio.h>

int main(void) {
    int n = 300;
    int low = n & 0xff;
    printf("%d = 0x%x, low byte %d\\n", n, n, low);
    return 0;
}
`,
  },
  {
    id: 'operators', title: 'Every operator, bit by bit', mode: 'sim', level: 'beginner', lesson: 'm3-bitwise',
    about: 'OR, AND, XOR, shifts, arithmetic, a 64-bit value beyond 2^53, a double and a narrowing cast: step to each line and the Calculation view lines up the bits',
    expect: '3 1 6 16 5 18 2 9007199254740993 2.500000 1\n',
    challenge: 'Change 1u << 4 to 1u << 31, then to 1 << 31 (signed). Which one does the simulator flag as undefined behavior, and why?',
    code: `#include <stdio.h>

int main(void) {
    int a = 1 | 2;
    int b = 5 & 3;
    int c = 5 ^ 3;
    unsigned int d = 1u << 4;
    int e = 20 >> 2;
    int f = (7 + 3) * 2 - 8 / 4;
    int g = 17 % 5;
    unsigned long long h = 9007199254740993ULL;
    double i = 5.0 / 2.0;
    unsigned char j = (unsigned char)257;
    printf("%d %d %d %u %d %d %d %llu %f %d\\n", a, b, c, d, e, f, g, h, i, j);
    return 0;
}
`,
  },
  {
    id: 'floats', title: 'float and double: what is really stored', mode: 'sim', level: 'intermediate', lesson: 'm1-float',
    about: '0.1 + 0.2 is not 0.3: open the Calculation view to see the sign, exponent and fraction bits and the exact value each variable holds',
    expect: '0.30000000000000004 0 0.1 3 -2\n',
    challenge: 'Change float f to double f. Does the printed value change? Look at the stored value in the Calculation view.',
    code: `#include <stdio.h>

int main(void) {
    double x = 0.1 + 0.2;
    int same = (x == 0.3);
    float f = 0.1f;
    int n = (int)3.99;
    int m = (int)-2.7;
    printf("%.17g %d %g %d %d\\n", x, same, f, n, m);
    return 0;
}
`,
  },
  {
    id: 'vlan', title: 'Packet header bits: VLAN tag and subnet mask', mode: 'sim', level: 'intermediate', lesson: 'm11-vlan',
    about: 'the 16-bit 802.1Q tag holds a 3-bit priority and a 12-bit VLAN id: masks and shifts pull them out; a subnet mask keeps the network part of an address',
    expect: 'priority 5, dei 0, vlan 123\nnetwork 192.168.10.0\n',
    challenge: 'Build a new tag with priority 3 and VLAN 42: tci = (3u << 13) | 42u; then decode it again.',
    code: `#include <stdio.h>

int main(void) {
    unsigned int tci = 0xA07Bu;                 // the 16-bit Tag Control Information
    unsigned int priority = (tci >> 13) & 0x7u; // top 3 bits
    unsigned int dei = (tci >> 12) & 0x1u;      // 1 bit
    unsigned int vlan = tci & 0x0FFFu;          // low 12 bits
    printf("priority %u, dei %u, vlan %u\\n", priority, dei, vlan);
    unsigned int ip = 0xC0A80A2Au;              // 192.168.10.42
    unsigned int subnet_mask = 0xFFFFFF00u;     // /24
    unsigned int network = ip & subnet_mask;
    printf("network %u.%u.%u.%u\\n", network >> 24, (network >> 16) & 0xFFu, (network >> 8) & 0xFFu, network & 0xFFu);
    return 0;
}
`,
  },
  {
    id: 'simheap', title: 'malloc and free in the simulator', mode: 'sim', level: 'intermediate', lesson: 'm5-malloc',
    about: 'an array on the heap grows with realloc; every block is tracked, so a leak, a double free or a use after free is reported',
    expect: 'sum 60\n',
    challenge: 'Delete the free(v) line and run again: which warning appears at the end?',
    code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int *v = malloc(2 * sizeof(int));
    v[0] = 10;
    v[1] = 20;
    v = realloc(v, 3 * sizeof(int));
    v[2] = 30;
    int sum = v[0] + v[1] + v[2];
    printf("sum %d\\n", sum);
    free(v);
    return 0;
}
`,
  },
  {
    id: 'simstruct', title: 'struct, typedef and a linked list', mode: 'sim', level: 'intermediate', lesson: 'm3-struct',
    about: 'a struct with padding, a typedef, -> through a pointer, and three list nodes on the heap: the Objects view draws each member and the next arrows',
    expect: 'size 16, x at 4\nlist: 30 20 10\n',
    challenge: 'Move char tag after int x. Predict sizeof(struct point) before running, then check the member offsets in the Objects view.',
    code: `#include <stdio.h>
#include <stdlib.h>

struct point { char tag; int x; double y; };
typedef struct node { int value; struct node *next; } Node;

int main(void) {
    struct point pt = { 'A', 3, 2.5 };
    struct point *pp = &pt;
    pp->x = pp->x * 2;
    printf("size %zu, x at %d\\n", sizeof(struct point), (int)((char *)&pt.x - (char *)&pt));
    Node *head = NULL;
    for (int i = 1; i <= 3; i++) {
        Node *n = malloc(sizeof(Node));
        n->value = i * 10;
        n->next = head;
        head = n;
    }
    printf("list:");
    for (Node *p = head; p != NULL; p = p->next) printf(" %d", p->value);
    printf("\\n");
    while (head != NULL) {
        Node *next = head->next;
        free(head);
        head = next;
    }
    return 0;
}
`,
  },
  {
    id: 'simunion', title: 'union and enum: one set of bytes, many views', mode: 'sim', level: 'intermediate', lesson: 'm3-struct',
    about: 'an enum names the kinds of value; a union stores a float and reads the same 4 bytes back as an integer and as single bytes',
    expect: 'kind 1, sizeof 4\nbits 0x3fc00000\nbytes 00 00 c0 3f\n',
    challenge: 'Store -1.5f instead. Which byte changes, and which bit of it is the sign?',
    code: `#include <stdio.h>
#include <stdint.h>

enum kind { AS_INT, AS_FLOAT };
union cell { float f; uint32_t u; uint8_t b[4]; };

int main(void) {
    enum kind k = AS_FLOAT;
    union cell c;
    c.f = 1.5f;
    printf("kind %d, sizeof %zu\\n", k, sizeof c);
    printf("bits 0x%08x\\n", c.u);
    printf("bytes %02x %02x %02x %02x\\n", c.b[0], c.b[1], c.b[2], c.b[3]);
    return 0;
}
`,
  },
  {
    id: 'printftour', title: 'printf: every kind of conversion', mode: 'sim', level: 'intermediate', lesson: 'm6-format',
    about: 'a report table built with widths, precisions, flags, * and %n: open the printf / scanf view on each line to see how every field was made',
    expect: 'port         rx(MB)   util  flags\n' + 'eth0         12.500  +7.5%  0x1f\n' + 'eth12       980.000  -2.2%  0x2\n' + 'total: 992.5 MB = 9.925000e+02 = 0x1.f04p+9\n' + 'header was 33 characters wide\n',
    challenge: 'Why is -2.25 printed as -2.2 and not -2.3? (2.25 is exact in binary: look at the rounding stage.) Then change %-10s to %10s and predict where the spaces move.',
    code: `#include <stdio.h>

int main(void) {
    const char *names[] = { "eth0", "eth12" };
    double rx[] = { 12.5, 980.0 };
    double util[] = { 7.5, -2.25 };
    unsigned flags[] = { 31, 2 };
    int width = 0;
    printf("%-10s %8s %6s  %s\\n%n", "port", "rx(MB)", "util", "flags", &width);
    for (int i = 0; i < 2; i++)
        printf("%-10s %8.3f %+5.1f%%  %#x\\n", names[i], rx[i], util[i], flags[i]);
    double total = rx[0] + rx[1];
    printf("total: %g MB = %e = %a\\n", total, total, total);
    printf("header was %d characters wide\\n", width - 1);
    return 0;
}
`,
  },
  {
    id: 'scancheck', title: 'scanf: return values and failures', mode: 'sim', level: 'intermediate', lesson: 'm6-format', stdin: '12 34\n5 x\n',
    about: 'scanf in a loop, checking what it returns: the second line has a letter where a number should be, so scanf stops there',
    expect: 'pair 1: 12 + 34 = 46\nstopped: scanf returned 1 (the next character is \'x\')\n',
    challenge: 'Change the stdin text to "12 34\\n5 6" (no letter). How many pairs are read, and what does the last scanf return?',
    code: `#include <stdio.h>

int main(void) {
    int a, b, r, pairs = 0;
    while ((r = scanf("%d %d", &a, &b)) == 2) {
        pairs++;
        printf("pair %d: %d + %d = %d\\n", pairs, a, b, a + b);
    }
    if (r == EOF) {
        printf("end of input after %d pair(s)\\n", pairs);
    } else {
        int c = getchar();      // the character that did not match is still unread
        printf("stopped: scanf returned %d (the next character is '%c')\\n", r, c);
    }
    return 0;
}
`,
  },
  {
    id: 'ldouble', title: 'float, double and long double side by side', mode: 'sim', level: 'advanced', lesson: 'm6-format',
    about: 'the same 1/3 and 0.1 in all three floating types: long double is the x87 80-bit format with a 64-bit significand, stored in 16 bytes',
    expect: 'sizes 4 8 16\n' + 'float       0.333333343267440795898\n' + 'double      0.333333333333333314830\n' + 'long double 0.333333333333333333342\n' + '0.1 summed ten times: double 0.99999999999999988898, long double 1.00000000000000000011\n' + '%a: 0x1.555556p-2  0x1.5555555555555p-2  0xa.aaaaaaaaaaaaaabp-5\n',
    challenge: 'Step to the long double line and open the Calculation view: find the explicit integer bit that float and double do not store.',
    code: `#include <stdio.h>

int main(void) {
    float f = 1.0f / 3;
    double d = 1.0 / 3;
    long double ld = 1.0L / 3;
    printf("sizes %zu %zu %zu\\n", sizeof f, sizeof d, sizeof ld);
    printf("float       %.21f\\n", f);
    printf("double      %.21f\\n", d);
    printf("long double %.21Lf\\n", ld);
    double sd = 0;
    long double sl = 0;
    for (int i = 0; i < 10; i++) {
        sd += 0.1;
        sl += 0.1L;
    }
    printf("0.1 summed ten times: double %.20f, long double %.20Lf\\n", sd, sl);
    printf("%%a: %a  %a  %La\\n", f, d, ld);
    return 0;
}
`,
  },
  {
    id: 'countdown', title: 'Recursion: printing on the way back', mode: 'sim', level: 'beginner', lesson: 'm7-rec-model',
    about: 'each call waits on the stack until the one above it finishes; the numbers are printed while the stack unwinds, so they come out 1 to 5',
    expect: '1\n2\n3\n4\n5\n',
    challenge: 'Move the printf above the recursive call. Predict the order of the output, then run it.',
    code: `#include <stdio.h>

void printNumber(int n)
{
    if (n == 0)
        return;              // base case: stop calling
    printNumber(n - 1);      // this call waits here until n - 1 is done
    printf("%d\\n", n);       // runs while the stack unwinds
}

int main(void)
{
    printNumber(5);
    return 0;
}
`,
  },
  {
    id: 'factorial', title: 'Recursion: factorial and return values', mode: 'sim', level: 'beginner', lesson: 'm7-rec-linear',
    about: 'fact(4) waits for fact(3), which waits for fact(2)… then each result is returned and multiplied on the way back',
    expect: '4! = 24\n',
    challenge: 'What happens with fact(0)? Change the base case to n == 0 and check that 0! is 1.',
    code: `#include <stdio.h>

int fact(int n) {
    if (n <= 1)
        return 1;                // base case
    int rest = fact(n - 1);      // wait for the smaller problem
    return n * rest;             // then use its answer
}

int main(void) {
    int r = fact(4);
    printf("4! = %d\\n", r);
    return 0;
}
`,
  },
  {
    id: 'fibtree', title: 'Recursion tree: fib(4)', mode: 'sim', level: 'intermediate', lesson: 'm7-rec-tree',
    about: 'every call to fib makes two more: watch the recursion tree grow left first, and see fib(2) computed twice',
    expect: 'fib(4) = 3\n',
    challenge: 'Count the boxes for fib(4). How many would fib(5) need? Try it.',
    code: `#include <stdio.h>

int fib(int n) {
    if (n < 2)
        return n;                          // fib(0) = 0, fib(1) = 1
    return fib(n - 1) + fib(n - 2);        // two recursive calls
}

int main(void) {
    int r = fib(4);
    printf("fib(4) = %d\\n", r);
    return 0;
}
`,
  },
  {
    id: 'hanoi', title: 'Towers of Hanoi', mode: 'sim', level: 'intermediate', lesson: 'm7-rec-hanoi',
    about: 'to move n disks, move n-1 out of the way, move the largest, then move n-1 back on top: 7 moves for 3 disks',
    expect: 'A->C A->B C->B A->C B->A B->C A->C \n7 moves\n',
    challenge: 'How many moves for 4 disks? Predict, then change the 3.',
    code: `#include <stdio.h>

int moves = 0;

void hanoi(int n, char from, char to, char via) {
    if (n == 0)
        return;
    hanoi(n - 1, from, via, to);     // clear the way
    printf("%c->%c ", from, to);     // move the largest disk
    moves++;
    hanoi(n - 1, via, to, from);     // put the rest back on top
}

int main(void) {
    hanoi(3, 'A', 'C', 'B');
    printf("\\n%d moves\\n", moves);
    return 0;
}
`,
  },
  {
    id: 'bubble', title: 'Bubble sort: i and j move through the array', mode: 'sim', level: 'beginner', lesson: 'm6-sort-search',
    about: 'j walks along the array comparing neighbours and swapping them; after each pass the largest value has bubbled to the end',
    expect: '1 2 4 5 8 \n',
    challenge: 'Add a counter for the swaps. How many swaps does this array need?',
    code: `#include <stdio.h>

int main(void) {
    int a[5] = {5, 1, 4, 2, 8};
    int n = 5;
    for (int i = 0; i < n - 1; i++) {
        for (int j = 0; j < n - 1 - i; j++) {
            if (a[j] > a[j + 1]) {          // neighbours in the wrong order
                int tmp = a[j];
                a[j] = a[j + 1];
                a[j + 1] = tmp;
            }
        }
    }
    for (int k = 0; k < n; k++)
        printf("%d ", a[k]);
    printf("\\n");
    return 0;
}
`,
  },
  {
    id: 'bsearch', title: 'Binary search: lo, mid and hi', mode: 'sim', level: 'beginner', lesson: 'm7-rec-dc',
    about: 'each step looks at the middle element and throws away the half that cannot contain the key',
    expect: 'found 23 at index 5 in 2 steps\n',
    challenge: 'Search for 4, which is not in the array. Where do lo and hi end up?',
    code: `#include <stdio.h>

int main(void) {
    int a[8] = {2, 5, 8, 12, 16, 23, 38, 56};
    int key = 23;
    int lo = 0, hi = 7, steps = 0, found = -1;
    while (lo <= hi) {
        int mid = (lo + hi) / 2;
        steps++;
        if (a[mid] == key) { found = mid; break; }
        if (a[mid] < key)
            lo = mid + 1;        // the key is in the right half
        else
            hi = mid - 1;        // the key is in the left half
    }
    printf("found %d at index %d in %d steps\\n", key, found, steps);
    return 0;
}
`,
  },
  {
    id: 'stack', title: 'A stack (LIFO) in an array', mode: 'sim', level: 'beginner', lesson: 'm7-stack',
    about: 'push puts a value at top and moves top up; pop moves top down: the last value in is the first out',
    expect: 'popped 30 20\ntop is now 0, holding 10\n',
    challenge: 'What happens if you pop three more times? Add a check for an empty stack.',
    code: `#include <stdio.h>

int stack[5];
int top = -1;                 // -1: the stack is empty

void push(int v) {
    top++;
    stack[top] = v;
}

int pop(void) {
    int v = stack[top];
    top--;
    return v;
}

int main(void) {
    push(10);
    push(20);
    push(30);
    int a = pop();
    int b = pop();
    printf("popped %d %d\\n", a, b);
    printf("top is now %d, holding %d\\n", top, stack[top]);
    return 0;
}
`,
  },
  {
    id: 'queue', title: 'A queue (FIFO) as a ring buffer', mode: 'sim', level: 'intermediate', lesson: 'm7-queue',
    about: 'enqueue writes at rear, dequeue reads at front; both wrap around to index 0, so the array is reused',
    expect: 'out: 1 2 3\ncount 2, front 3, rear 1\n',
    challenge: 'Enqueue two more values. Which index does rear wrap to?',
    code: `#include <stdio.h>

#define N 4
int q[N];
int front = 0, rear = 0, count = 0;

void enqueue(int v) {
    q[rear] = v;
    rear = (rear + 1) % N;      // wrap around
    count++;
}

int dequeue(void) {
    int v = q[front];
    front = (front + 1) % N;
    count--;
    return v;
}

int main(void) {
    enqueue(1); enqueue(2); enqueue(3);
    int x = dequeue();
    int y = dequeue();
    enqueue(4); enqueue(5);       // rear wraps to the start
    int z = dequeue();
    printf("out: %d %d %d\\n", x, y, z);
    printf("count %d, front %d, rear %d\\n", count, front, rear);
    return 0;
}
`,
  },
  {
    id: 'minheap', title: 'A binary heap: sift up', mode: 'sim', level: 'intermediate', lesson: 'm7-heap',
    about: 'a min-heap kept in an array: the parent of index i is (i - 1) / 2; a new value swaps upward until its parent is smaller',
    expect: '1 2 3 9 5 \n',
    challenge: 'Insert 0 as well. How many swaps does it take to reach the root?',
    code: `#include <stdio.h>

int h[8];
int size = 0;

void insert(int v) {
    int i = size;
    h[i] = v;
    size++;
    while (i > 0) {
        int parent = (i - 1) / 2;
        if (h[parent] <= h[i])
            break;                 // heap order holds
        int tmp = h[parent];       // swap with the parent
        h[parent] = h[i];
        h[i] = tmp;
        i = parent;
    }
}

int main(void) {
    insert(5); insert(3); insert(2); insert(9); insert(1);
    for (int k = 0; k < size; k++)
        printf("%d ", h[k]);
    printf("\\n");
    return 0;
}
`,
  },
  {
    id: 'dfs', title: 'Depth-first search on a graph', mode: 'sim', level: 'intermediate', lesson: 'm7-dfs',
    about: 'the graph is an adjacency matrix; dfs() visits a node, then recursively each unvisited neighbour — the call stack is the path',
    expect: 'visit order: 0 1 3 2 4 \n',
    challenge: 'Remove the edge 1-3 (set both entries to 0). What is the new order?',
    code: `#include <stdio.h>

#define N 5
int adj[N][N] = {
    {0, 1, 1, 0, 0},
    {1, 0, 0, 1, 0},
    {1, 0, 0, 0, 1},
    {0, 1, 0, 0, 0},
    {0, 0, 1, 0, 0},
};
int visited[N];

void dfs(int v) {
    visited[v] = 1;
    printf("%d ", v);
    for (int w = 0; w < N; w++)
        if (adj[v][w] && !visited[w])
            dfs(w);                 // go deeper first
}

int main(void) {
    printf("visit order: ");
    dfs(0);
    printf("\\n");
    return 0;
}
`,
  },
  {
    id: 'fib', title: 'Recursion: Fibonacci table', mode: 'sim', level: 'intermediate', lesson: 'm3-recursion',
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
    id: 'dblptr', title: 'A pointer to a pointer', mode: 'sim', level: 'intermediate', lesson: 'm5-voidnull',
    about: 'pp holds the address of ptr, which holds the address of x: two arrows in a row',
    expect: 'x = 3\n',
    challenge: 'Add int z = 9; and make **pp read z without naming ptr. Which pointer has to change?',
    code: `#include <stdio.h>

int main(void) {
    int x = 1;
    int *ptr = &x;
    int **pp = &ptr;        // a pointer to a pointer
    **pp = 2;               // follows both arrows: x changes
    *ptr = *ptr + 1;
    printf("x = %d\\n", x);
    return 0;
}
`,
  },
  {
    id: 'invalid', title: 'Invalid memory: out of bounds and NULL', mode: 'sim', level: 'intermediate', lesson: 'm3-ub',
    about: 'a write past the end of an array, then a NULL dereference — see where each access lands',
    challenge: 'Change a[3] to a[2]. Which warning disappears, and which error remains?',
    code: `#include <stdio.h>

int main(void) {
    int a[3] = {1, 2, 3};
    a[3] = 7;               // index 3 is outside a: undefined behaviour
    int *q = NULL;
    printf("a[0] = %d\\n", a[0]);
    *q = 5;                 // NULL dereference: SIGSEGV
    return 0;
}
`,
  },
  {
    id: 'struct', title: 'A structure, its padding and ->', mode: 'real', level: 'intermediate', lesson: 'm3-struct',
    about: 'members sit at fixed offsets; char tag is followed by 3 padding bytes so x is 4-byte aligned',
    expect: 'A: (10, 8), sizeof = 12\n',
    challenge: 'Move char tag to the end of the struct. Predict sizeof before running.',
    code: `#include <stdio.h>

struct point {
    char tag;               // offset 0, then 3 bytes of padding
    int x;                  // offset 4
    int y;                  // offset 8
};

int main(void) {
    struct point p = {'A', 3, 4};
    struct point *pp = &p;
    pp->x = 10;             // same as (*pp).x = 10
    p.y = p.y * 2;
    printf("%c: (%d, %d), sizeof = %zu\\n", p.tag, p.x, p.y, sizeof p);
    return 0;
}
`,
  },
  {
    id: 'tree', title: 'A binary search tree on the heap', mode: 'real', level: 'advanced', lesson: 'm7-bst',
    about: 'insert 50, 30, 70, 20: each malloc adds a node and one pointer member gets an arrow to it',
    expect: 'root 50, left 30, right 70, left-left 20\n',
    challenge: 'Insert 60 as well. Which node does its arrow start from?',
    code: `#include <stdio.h>
#include <stdlib.h>

struct node {
    int key;
    struct node *left, *right;
};

struct node *insert(struct node *t, int key) {
    if (t == NULL) {
        struct node *n = malloc(sizeof *n);
        n->key = key;
        n->left = n->right = NULL;
        return n;
    }
    if (key < t->key) t->left = insert(t->left, key);
    else t->right = insert(t->right, key);
    return t;
}

int main(void) {
    struct node *root = NULL;
    int keys[] = {50, 30, 70, 20};
    for (int i = 0; i < 4; i++) root = insert(root, keys[i]);
    printf("root %d, left %d, right %d, left-left %d\\n",
           root->key, root->left->key, root->right->key, root->left->left->key);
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
    id: 'stdin', title: 'Reading input (scanf)', mode: 'sim', stdin: '5 7',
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
