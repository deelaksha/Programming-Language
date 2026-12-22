import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

// m7-slist split into three one-idea lessons: the node and its links, inserting, and removing.
// Every program checks each malloc and frees every node (saving next before free).
export const parts: Lesson[] = [
  L({
    id: 'm7-slist.1', title: 'List node',
    summary: 'A singly linked list is a chain of heap nodes. Each node holds a value and the address of the next one, and the last one points to NULL.',
    prerequisites: ['m7-dynarray', 'm3-struct'],
    intro: [
      'An array keeps its elements side by side, so inserting at the front means shifting every element one place: O(n). A **linked list** is a chain instead. Each element lives in its own heap block, a **node**, and each node holds the address of the next one. The nodes can sit anywhere in memory; the **next pointer** in each node defines the order.',
      'In C a node is a struct that contains a pointer to its own type: `struct node { int value; struct node *next; };`. The list itself is just a pointer to the first node, the **head**. **The last node\'s next is NULL**, which marks the end. An empty list is `head == NULL`.',
      'You reach a node\'s members through a pointer with p->field, as in `cur->next`. **Traversal** visits every node in order: `for (cur = head; cur != NULL; cur = cur->next)`. It stops at the NULL in the last node, so that NULL must really be there.',
      'Every node came from malloc, so every node must be freed. The freeing loop must save `cur->next` before `free(cur)`: after free, the node must not be read.',
    ],
    terms: [
      { term: 'Node', meaning: 'One heap block of the list: the stored value plus the link to the next node.' },
      { term: 'next pointer', meaning: 'The field that holds the address of the following node, or NULL at the end.' },
      { term: 'head', meaning: 'Pointer to the first node. NULL means the list is empty.' },
      { term: 'NULL', meaning: 'The null pointer: it points to no object. Dereferencing it crashes on Linux.' },
      { term: 'p->field', meaning: 'Access a member through a pointer; the same as (*p).field (see m3-struct).' },
      { term: 'Traversal', meaning: 'Visit every node in order by following next pointers.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdlib.h>

struct node {
    int          value;
    struct node *next;      // address of the next node, or NULL at the end
};

int main(void) {
    struct node *a = malloc(sizeof *a), *b = malloc(sizeof *b), *c = malloc(sizeof *c);
    if (a == NULL || b == NULL || c == NULL) { free(a); free(b); free(c); return 1; }
    a->value = 10; a->next = b;
    b->value = 20; b->next = c;
    c->value = 30; c->next = NULL;          // the last node marks the end
    struct node *head = a;

    for (struct node *cur = head; cur != NULL; cur = cur->next)
        printf("%d ", cur->value);
    printf("\\n");
    while (head != NULL) {                  // free every node
        struct node *next = head->next;     // save the link BEFORE freeing
        free(head);
        head = next;
    }
    return 0;
}
`, note: 'Three separate malloc blocks, linked by hand: a points to b, b to c, and c\'s next is NULL. Step the for loop and watch cur jump from node to node by following next, then stop when it becomes NULL. The while loop frees the nodes one by one; next is read before each free.' },
    internals: [
      '**Allocate.** sizeof(struct node) is 16 on x86-64 with gcc: a 4-byte int, 4 bytes of padding so the pointer is 8-byte aligned, and an 8-byte pointer. glibc adds its own bookkeeping, so each node occupies a 32-byte heap chunk. A list of ints uses several times the memory of an int array.',
      '**Walk.** Traversal is a chain of dependent loads: the CPU cannot fetch node 3 until node 2 has arrived and revealed its next field.',
      '**Cache.** With nodes scattered across memory, each step can be a cache miss. That is why traversing a list is slower than scanning an array of the same length.',
      '**Free.** free(NULL) does nothing, so the early-exit line can free all three pointers even when some of the mallocs failed.',
    ],
    experiments: [
      'Example 1: with head → 10 → 20 → 30 → NULL, the traversal prints `10 20 30`. cur takes the values a, b, c and then NULL, which ends the loop.',
      'Example 2: `struct node *head = NULL;` is an empty list. The traversal loop does not run at all, and the free loop frees nothing.',
      'Example 3: `head = b;` instead of `head = a;` makes the traversal print `20 30`. Node a is still allocated, but no pointer in the list reaches it, so the free loop never frees it: a memory leak.',
    ],
    debug: {
      brief: 'The program should print `10 20 30` and stop. It prints `10 20 30`, then the traversal keeps going: the simulator stops with a segmentation fault, and a real run may print garbage or crash.',
      code: `#include <stdio.h>
#include <stdlib.h>

struct node { int value; struct node *next; };

int main(void) {
    struct node *a = malloc(sizeof *a), *b = malloc(sizeof *b), *c = malloc(sizeof *c);
    if (a == NULL || b == NULL || c == NULL) { free(a); free(b); free(c); return 1; }
    a->value = 10; a->next = b;
    b->value = 20; b->next = c;
    c->value = 30;
    for (struct node *cur = a; cur != NULL; cur = cur->next)
        printf("%d ", cur->value);
    printf("\\n");
    free(a); free(b); free(c);
    return 0;
}
`,
      hint: 'What does c->next hold? malloc does not clear the block.',
      rootCause: 'c->next was never set. malloc returns uninitialized memory, so c->next holds an indeterminate value instead of NULL. After printing 30 the loop reads it and follows it as if it were a node: undefined behaviour.',
      fix: 'Terminate the list: `c->value = 30; c->next = NULL;`. Every new last node must get next = NULL.',
    },
    quiz: [
      { q: 'struct node { int value; struct node *next; }; What is sizeof(struct node) on x86-64 Linux with gcc?', options: ['12', '16', '8', '24'], answer: 1, explain: '4 bytes for value, 4 bytes of padding so that next is 8-byte aligned, then 8 bytes for next: 16.' },
      { q: 'How does a traversal know it has reached the end of the list?', options: ['The last node\'s next is NULL', 'It counts up to the list\'s length', 'The last value is 0', 'free returns NULL'], answer: 0, explain: 'The loop runs while cur != NULL; the NULL stored in the last node\'s next ends it.' },
      { q: 'Why is this loop wrong?', code: `for (struct node *p = head; p != NULL; p = p->next)
    free(p);`, options: ['It frees the nodes in the wrong order', 'p = p->next reads a node that was just freed (use-after-free)', 'It skips the last node', 'free cannot take a struct pointer'], answer: 1, explain: 'The increment p = p->next runs after free(p), reading freed memory: undefined behaviour. glibc reuses the start of freed chunks for its own bookkeeping, so this can crash or follow garbage. Save next first.' },
      { q: 'What does an empty list look like?', options: ['head == NULL', 'One node whose value is 0', 'head->next == NULL', 'head points to itself'], answer: 0, explain: 'The list is just its head pointer; with no nodes there is nothing to point at.' },
    ],
    practical: { task: 'Change the program so the list starts at b (head = b;) and also frees a separately with free(a); before the loop. What does the program print?', accept: ['20 30'], hint: 'The traversal starts wherever head points.', explain: 'The traversal starts at b, so it prints 20 30. a is no longer in the list, so it must be freed on its own to avoid a leak.' },
  }),

  L({
    id: 'm7-slist.2', title: 'Insert',
    summary: 'Insert at the head in O(1): link the new node first, move head second. Inserting at the tail needs an O(n) walk.',
    prerequisites: ['m7-slist.1'],
    intro: [
      '**Insert at head** is O(1) and takes two pointer writes, in this order: `n->next = head;` (the new node points at the old first node), then `head = n;` (head points at the new node). **Link the new node first, then move head.** Reverse them and the new node points to itself, and the rest of the list is lost.',
      'A function that inserts at the head must change the caller\'s head variable, so it takes the head\'s address: `void push_front(struct node **head, int value)`, called as `push_front(&head, 10)`. Inside, `*head` is the caller\'s head pointer. With a plain `struct node *head` parameter it would change only its own copy.',
      '**Insert at tail** must first walk to the last node, the one whose next is NULL, then set that next to the new node: O(n). An empty list is a special case: there is no last node, so head itself must be set. Keeping a separate **tail pointer** makes tail insertion O(1).',
    ],
    terms: [
      { term: 'Insert at head', meaning: 'Make a new node the first node: O(1).' },
      { term: 'Insert at tail', meaning: 'Append after the last node: O(n) without a tail pointer.' },
      { term: 'struct node **head', meaning: 'The address of the caller\'s head pointer, so a function can change which node is first.' },
      { term: 'Tail pointer', meaning: 'A second pointer kept on the last node, so appending needs no walk.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdlib.h>

struct node { int value; struct node *next; };

// Insert at the head: O(1). Link the new node first, then move head.
int push_front(struct node **head, int value) {
    struct node *n = malloc(sizeof *n);
    if (n == NULL) return -1;
    n->value = value;
    n->next = *head;          // 1: new node points at the old first node
    *head = n;                // 2: head now points at the new node
    return 0;
}

int main(void) {
    struct node *head = NULL;                  // empty list
    for (int v = 10; v <= 30; v += 10)
        if (push_front(&head, v) != 0) break;
    for (struct node *cur = head; cur != NULL; cur = cur->next)
        printf("%d ", cur->value);
    printf("\\n");
    while (head != NULL) { struct node *next = head->next; free(head); head = next; }
    return 0;
}
`, note: 'Step into push_front and watch the two pointer writes: n->next takes the old first node (NULL on the first call, so the first node is also the last), then *head, which is main\'s head, moves to n. Each new node goes in front, so the list prints in reverse order of insertion: 30 20 10.' },
    internals: [
      '**First call.** On the first call *head is NULL, so `n->next = *head` also terminates the list. Insertion at the head never has to set next = NULL separately.',
      '**Append.** push_back needs the empty-list case: `if (*head == NULL) { *head = n; } else { struct node *cur = *head; while (cur->next != NULL) cur = cur->next; cur->next = n; }`, with `n->next = NULL` set first because n becomes the last node.',
      '**Stay put.** Inserting never moves the existing nodes, so their addresses stay valid. That is the advantage over a dynamic array, whose growth may move every element.',
    ],
    experiments: [
      'Example 1: push_front of 1, then 2, then 3 on an empty list gives `3 2 1`. Each new node becomes the first.',
      'Example 2: push_back of 1, 2, 3 on an empty list gives `1 2 3`, but the third push_back walks past two nodes to find the last one. For a list of n nodes it walks n nodes: O(n).',
      'Example 3: inserting after a known node p is O(1): `n->next = p->next; p->next = n;`. Same rule as at the head: link the new node first, then redirect the old link.',
    ],
    debug: {
      brief: 'The program should print `30 20 10`, but the traversal prints 30 forever (the simulator stops at its step limit).',
      code: `#include <stdio.h>
#include <stdlib.h>

struct node { int value; struct node *next; };

int push_front(struct node **head, int value) {
    struct node *n = malloc(sizeof *n);
    if (n == NULL) return -1;
    n->value = value;
    *head = n;
    n->next = *head;
    return 0;
}

int main(void) {
    struct node *head = NULL;
    for (int v = 10; v <= 30; v += 10)
        if (push_front(&head, v) != 0) break;
    for (struct node *cur = head; cur != NULL; cur = cur->next)
        printf("%d ", cur->value);
    printf("\\n");
    return 0;
}
`,
      hint: 'After `*head = n;`, what does `*head` evaluate to on the next line?',
      rootCause: 'head is moved first, so `n->next = *head` stores n into its own next: the node points at itself. The old first node is no longer reachable from head (it is lost and leaked), and the traversal loops on n forever.',
      fix: 'Swap the two lines: `n->next = *head;` then `*head = n;`. (And free every node at the end of main.)',
    },
    quiz: [
      { q: 'push_front inserts at the head. What does the traversal print after these calls on an empty list?', code: `push_front(&head, 1);
push_front(&head, 2);
push_front(&head, 3);`, options: ['1 2 3', '3 2 1', '3', '1'], answer: 1, explain: 'Each new node becomes the first one, so the last inserted value comes first: 3 2 1.' },
      { q: 'What goes wrong with this head insertion?', code: `n->value = v;
*head = n;
n->next = *head;`, options: ['Nothing, the order of the two lines does not matter', 'n->next points to n itself: the old list is lost and traversal never ends', 'head becomes NULL', 'It does not compile'], answer: 1, explain: 'After *head = n, reading *head gives n, so n->next = n. The old first node is no longer reachable (a leak), and a traversal loops on n forever.' },
      { q: 'You have only a head pointer (no tail pointer). What is the cost of inserting at the end of a list of n nodes?', options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'], answer: 2, explain: 'You must walk all n nodes to find the last one. Keeping a tail pointer makes it O(1).' },
      { q: 'push_front is declared as `void push_front(struct node *head, int v)` and sets `head = n;` inside. What does main\'s list look like after push_front(head, 5) on an empty list?', options: ['Still empty: only the function\'s copy of head changed', 'One node holding 5', 'It does not compile', 'head points to freed memory'], answer: 0, explain: 'C passes the pointer by value. The new node is reachable only from the function\'s copy, which disappears on return, so the node leaks and main\'s head stays NULL.' },
    ],
    practical: { task: 'Change the first loop to `for (int v = 1; v <= 4; v++)` and run. What does the program print? (numbers separated by spaces)', accept: ['4 3 2 1'], hint: 'Each new value goes in front.', explain: 'Inserting 1, 2, 3, 4 at the head gives 4 3 2 1.' },
  }),

  L({
    id: 'm7-slist.3', title: 'Remove',
    summary: 'Reroute the link that points at the node, then free it. Walking the links with a pointer to a pointer means the head needs no special case.',
    prerequisites: ['m7-slist.2'],
    intro: [
      'To remove a node, **unlink** it: change the pointer that points **at** it so that it skips the node, then free the node. For a middle node that pointer is the previous node\'s next field; for the first node it is head itself. A version with a `prev` variable needs two code paths: `if (prev == NULL) head = cur->next; else prev->next = cur->next;`.',
      'The neat way walks a **pointer to a pointer**, `struct node **pp`. It holds the address of "the link we are looking at": first `&head`, then `&node->next` of each node in turn. When `*pp` is the victim, `*pp = victim->next` reroutes that link, whether it is head or some node\'s next. **One assignment covers both cases.**',
      'Order matters again: read `victim->next` before `free(victim)`. After free, every read of the victim is a **use-after-free**.',
    ],
    terms: [
      { term: 'Unlink', meaning: 'Change the link that points at a node so it points at the node after it.' },
      { term: 'struct node **pp', meaning: 'A pointer to a pointer: here, the address of a link (head or some node\'s next), so that link can be changed.' },
      { term: 'Use-after-free', meaning: 'Reading or writing a heap block after it was freed: undefined behaviour.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdlib.h>

struct node { int value; struct node *next; };

// Unlink and free the first node holding value. pp walks the links themselves
// (&head, then &node->next ...), so removing the head needs no special case.
int remove_value(struct node **head, int value) {
    for (struct node **pp = head; *pp != NULL; pp = &(*pp)->next) {
        if ((*pp)->value == value) {
            struct node *victim = *pp;
            *pp = victim->next;        // the link now skips the victim
            free(victim);
            return 1;
        }
    }
    return 0;
}

int main(void) {
    struct node *head = NULL;
    for (int v = 40; v >= 10; v -= 10) {          // build 10 20 30 40
        struct node *n = malloc(sizeof *n);
        if (n == NULL) break;
        n->value = v; n->next = head; head = n;
    }
    remove_value(&head, 10);                      // the head
    remove_value(&head, 30);                      // a middle node
    for (struct node *cur = head; cur != NULL; cur = cur->next) printf("%d ", cur->value);
    printf("\\n");
    while (head != NULL) { struct node *next = head->next; free(head); head = next; }
    return 0;
}
`, note: 'Step into remove_value(&head, 10): pp starts as the address of main\'s head, so *pp = victim->next moves head to the node holding 20. In remove_value(&head, 30), pp has moved to &(node 20)->next before it finds 30, so the same line makes node 20 point at node 40. The list prints 20 40.' },
    internals: [
      '**Step.** `pp = &(*pp)->next` reads as: *pp is the current node, (*pp)->next is its next field, and & takes that field\'s address. So pp always points at a link, never at a node.',
      '**Miss.** If the value is missing, pp ends at the address of the final NULL link, the loop stops, and the function returns 0 without changing anything.',
      '**Cost.** Removing from the middle is O(1) once you hold the link that points at the node, but finding it by value is O(n). A singly linked list cannot step backwards, which is why removal walks links rather than nodes.',
    ],
    experiments: [
      'Example 1: removing 10 from `10 20 30 40`. pp = &head and *pp is the 10 node, so `*pp = victim->next` sets head to the 20 node. The list is now `20 30 40`.',
      'Example 2: removing 30 from `20 30 40`. pp moves to &(20 node)->next, whose value *pp is the 30 node. The same line sets the 20 node\'s next to the 40 node: `20 40`.',
      'Example 3: removing 50 from `20 40`. No node matches, pp reaches the address of the 40 node\'s next field, which holds NULL, and the function returns 0. Nothing is changed or freed.',
    ],
    debug: {
      brief: 'The program removes 20 and prints `10 30`, which looks right, but the simulator warns about a use after free inside remove_value (and AddressSanitizer reports heap-use-after-free). Find the line.',
      code: `#include <stdio.h>
#include <stdlib.h>

struct node { int value; struct node *next; };

void remove_value(struct node **head, int value) {
    for (struct node **pp = head; *pp != NULL; pp = &(*pp)->next) {
        if ((*pp)->value == value) {
            free(*pp);
            *pp = (*pp)->next;
            return;
        }
    }
}

int main(void) {
    struct node *head = NULL;
    for (int v = 30; v >= 10; v -= 10) {
        struct node *n = malloc(sizeof *n);
        if (n == NULL) break;
        n->value = v; n->next = head; head = n;
    }
    remove_value(&head, 20);
    for (struct node *cur = head; cur != NULL; cur = cur->next) printf("%d ", cur->value);
    printf("\\n");
    while (head != NULL) { struct node *next = head->next; free(head); head = next; }
    return 0;
}
`,
      hint: 'On the line after free(*pp), which block does (*pp)->next read?',
      rootCause: 'free(*pp) releases the victim, and the next line reads (*pp)->next from that freed node: a use-after-free, undefined behaviour. It may happen to work, or follow whatever glibc wrote into the freed chunk.',
      fix: 'Save the victim and unlink it before freeing: `struct node *victim = *pp; *pp = victim->next; free(victim);`.',
    },
    quiz: [
      { q: 'In remove_value, what does pp point at when it starts?', options: ['main\'s head variable', 'The first node', 'The first node\'s next field', 'NULL'], answer: 0, explain: 'pp = head, and head is &head from main. So *pp = victim->next changes main\'s head when the first node is removed.' },
      { q: 'The list is 5 7 9. What does it look like after remove_value(&head, 7)?', options: ['5 9', '7 9', '5 7', '9'], answer: 0, explain: 'The 5 node\'s next is rerouted from the 7 node to the 9 node, and the 7 node is freed.' },
      { q: 'Using a prev pointer instead of pp, which case needs separate code?', options: ['Removing the first node, because head itself must change', 'Removing the last node', 'Removing a value that is missing', 'Removing from a list of two nodes'], answer: 0, explain: 'The first node has no previous node, so `prev->next = cur->next` cannot be used; head must be updated instead. The pointer-to-pointer walk treats head like any other link.' },
      { q: 'What is the cost of removing a value from a list of n nodes?', options: ['O(n), to find the node; the unlink itself is O(1)', 'O(1) always', 'O(n²)', 'O(log n)'], answer: 0, explain: 'The walk may visit every node; once the link is found, rerouting it and freeing the node take constant time.' },
    ],
    practical: { task: 'Change the second call to remove_value(&head, 40) and run. What does the program print? (numbers separated by spaces)', accept: ['20 30'], hint: 'The list was 10 20 30 40 and 10 is removed first.', explain: 'Removing the head (10) and the last node (40) leaves 20 30; the 30 node\'s next becomes NULL, so the list still ends correctly.' },
  }),
];
