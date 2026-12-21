import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

// m7-dlist split into two parts: the doubly linked list itself, then the circular list with a sentinel.
export const parts: Lesson[] = [
  L({
    id: 'm7-dlist.1', title: 'Doubly linked list',
    summary: 'Every node links to both neighbours, so a node you already hold can be removed in O(1).',
    prerequisites: ['m7-slist'],
    intro: [
      'A singly linked list can only move forward. To remove a node you need the node BEFORE it, and the only way to find it is to walk from the head: O(n). A **doubly linked list** gives every node two links: **next** to the node after it and **prev** to the node before it.',
      'With a pointer to any node you can reach both neighbours, so removing it takes two pointer writes and no search: `n->prev->next = n->next;` makes the left neighbour skip n, and `n->next->prev = n->prev;` makes the right neighbour point back past n. This is called **unlinking** n. It is O(1).',
      'Inserting a new node n after a node pos takes four writes: `n->prev = pos; n->next = pos->next; pos->next->prev = n; pos->next = n;`. As in a singly linked list, the order matters: read pos->next before you overwrite it.',
      'In this part the list simply ends in NULL at both ends: the first node\'s prev is NULL and the last node\'s next is NULL. That means the two-line unlink only works on a node that has a neighbour on each side. Removing the first or last node needs an if, and must also update whatever pointer the program keeps to that end.',
    ],
    terms: [
      { term: 'prev pointer', meaning: 'The link to the previous node, in addition to next.' },
      { term: 'Doubly linked list', meaning: 'A list whose nodes have both prev and next pointers.' },
      { term: 'Unlink', meaning: 'Make a node\'s neighbours point to each other, taking the node out of the list (without freeing it).' },
    ],
    lab: { id: 'linkedlist', props: { kind: 'double' }, caption: 'Each node box shows its value with a prev and a next pointer, and arrows in both directions; head and tail point at the ends. Insert after a position and delete by value, one pointer write per step: count the four links an insertion changes and the two that a deletion changes.' },
    program: { note: 'Step it. After the three nodes are linked, watch the two unlink lines: the first changes 10\'s next, the second changes 30\'s prev, and no loop searches for anything. The forward walk follows next from the first node, the backward walk follows prev from the last; both stop at NULL. Every node is freed before main returns.', code: `#include <stdio.h>
#include <stdlib.h>

struct dnode { int value; struct dnode *prev, *next; };

int main(void) {
    struct dnode *a = malloc(sizeof *a), *b = malloc(sizeof *b), *c = malloc(sizeof *c);
    if (a == NULL || b == NULL || c == NULL) { free(a); free(b); free(c); return 1; }
    a->value = 10; a->prev = NULL; a->next = b;    // 10 <-> 20 <-> 30
    b->value = 20; b->prev = a;    b->next = c;
    c->value = 30; c->prev = b;    c->next = NULL;

    b->prev->next = b->next;       // unlink b: 10 now skips forward to 30
    b->next->prev = b->prev;       //           30 now points back to 10
    free(b);

    for (struct dnode *p = a; p != NULL; p = p->next) printf("%d ", p->value);
    printf("| ");
    for (struct dnode *p = c; p != NULL; p = p->prev) printf("%d ", p->value);
    printf("\\n");
    free(a);
    free(c);
    return 0;
}
` },
    internals: [
      'Unlinking only touches the two neighbours. It does not free the node, so the caller decides what happens next: free it (as the program does) or put it into another list. Keeping "unlink" and "free" separate is what makes moving a node between lists O(1).',
      'In insert_after the write `pos->next = n` must come last: once pos->next is overwritten, the old right neighbour can no longer be found. If pos is the last node, pos->next is NULL and the line `pos->next->prev = n` must be skipped, another end-of-list special case.',
      'sizeof(struct dnode) is 24 bytes on x86-64 Linux with gcc: the 4-byte int, 4 bytes of padding so the pointers are 8-byte aligned, and two 8-byte pointers. The second pointer is the memory price paid for O(1) removal and backward traversal.',
    ],
    experiments: [
      'Example 1: in 10 <-> 20 <-> 30, let n point at 20. `n->prev->next = n->next;` sets 10\'s next to 30, and `n->next->prev = n->prev;` sets 30\'s prev to 10. Two writes, no loop: neither line depends on how long the list is.',
      'Example 2: insert 15 after pos = 10 in 10 <-> 20: `n->prev = pos;` (15 points back to 10), `n->next = pos->next;` (15 points on to 20), `pos->next->prev = n;` (20 points back to 15), `pos->next = n;` (10 points on to 15). Doing the last write first would make `n->next = pos->next` store n itself, and 20 would be lost.',
      'Example 3: with c pointing at the last node, `for (p = c; p != NULL; p = p->prev)` prints 30 20 10: the list walked backwards. A singly linked list cannot do this without first reversing itself.',
      'In the lab, delete a middle node and count the pointer writes. Compare with the singly linked lab, where the list is walked to find the previous node first.',
    ],
    debug: { brief: 'After removing 20, the forward walk prints `10 30` but the backward walk still prints `30 20 10`. Step unlink_node and look at the links of the node holding 30.', code: `#include <stdio.h>
#include <stdlib.h>

struct dnode { int value; struct dnode *prev, *next; };

// Remove n from the list (n has a node on each side).
void unlink_node(struct dnode *n) {
    n->prev->next = n->next;
}

int main(void) {
    struct dnode *a = malloc(sizeof *a), *b = malloc(sizeof *b), *c = malloc(sizeof *c);
    if (a == NULL || b == NULL || c == NULL) { free(a); free(b); free(c); return 1; }
    a->value = 10; a->prev = NULL; a->next = b;
    b->value = 20; b->prev = a;    b->next = c;
    c->value = 30; c->prev = b;    c->next = NULL;
    unlink_node(b);                                  // remove 20
    for (struct dnode *p = a; p != NULL; p = p->next) printf("%d ", p->value);
    printf("| ");
    for (struct dnode *p = c; p != NULL; p = p->prev) printf("%d ", p->value);
    printf("\\n");
    free(a); free(b); free(c);                       // freed only after printing
    return 0;
}
`, hint: 'A node in a doubly linked list is pointed at by two neighbours. How many pointers does unlink_node change?', rootCause: 'unlink_node fixes only the forward link (10\'s next now skips 20). The node holding 30 still has prev pointing at 20, so the backward walk goes 30, 20, 10. If 20 had been freed right after unlinking, the backward walk would read freed memory.', fix: 'Update both neighbours: `n->prev->next = n->next; n->next->prev = n->prev;`.' },
    quiz: [
      { q: 'You hold a pointer to a node in the middle of a list. What does it cost to remove it from a singly and from a doubly linked list?', options: ['O(1) and O(1)', 'O(n) and O(1)', 'O(1) and O(n)', 'O(n) and O(n)'], answer: 1, explain: 'The singly linked list must find the previous node by walking from the head; the doubly linked node knows its prev.' },
      { q: 'How many pointer writes does inserting a new node after a middle node of a doubly linked list take?', options: ['2', '3', '4', '6'], answer: 2, explain: 'n->prev, n->next, the old right neighbour\'s prev, and pos->next: four.' },
      { q: 'struct dnode { int value; struct dnode *prev, *next; }; What is sizeof(struct dnode) on x86-64 Linux with gcc?', options: ['16', '20', '24', '32'], answer: 2, explain: '4 (int) + 4 padding + 8 + 8 = 24.' },
      { q: 'In a NULL-terminated doubly linked list, a is the first node (a->prev == NULL). What happens when this runs?', code: `a->prev->next = a->next;`, options: ['It removes a correctly', 'Undefined behaviour: it writes through a NULL pointer (on Linux usually a segmentation fault)', 'It does nothing, because prev is NULL', 'It makes a the last node'], answer: 1, explain: 'a->prev is NULL, so a->prev->next writes through NULL. The first and last nodes need their own if in a NULL-terminated list.' },
    ],
    practical: { task: 'Run the program. What does the backward walk print, after the | ? (numbers separated by spaces)', accept: ['30 10'], hint: '20 was unlinked before either walk ran.', explain: 'The walk starts at the last node, 30, follows prev to 10, and stops at 10\'s prev, which is NULL.' },
  }),

  L({
    id: 'm7-dlist.2', title: 'Circular list',
    summary: 'The ends link back to a sentinel node, so there is no NULL: insert and remove need no special cases, and every walk stops when it comes back to the start.',
    prerequisites: ['m7-dlist.1'],
    intro: [
      'In a **circular list** the last node does not point to NULL: its next leads back to the start. In a circular doubly linked list the first node\'s prev also leads to the last node. There is no NULL anywhere in the list.',
      'Most circular lists add a **sentinel** (also called a **dummy head**): an extra node that holds no data and is never removed. The last node\'s next points to the sentinel and the sentinel\'s prev points to the last node. An **empty list is a sentinel pointing at itself** in both directions.',
      'Now every real node always has a real prev and a real next, so the four-write insert and the two-write unlink from the previous part work everywhere with no if-statements. Inserting at the front is "insert after the sentinel"; inserting at the back is "insert after sentinel.prev".',
      'The price is the **stop condition**. A walk cannot stop at NULL, because there is none: it stops when it comes back to where it started, `for (p = s.next; p != &s; p = p->next)`. Freeing the list uses the same condition: save next, free the node, move on, and stop at the sentinel, which must not be freed.',
    ],
    terms: [
      { term: 'Circular list', meaning: 'A list whose last node links back to the first (or to the sentinel) instead of NULL.' },
      { term: 'Sentinel / dummy head', meaning: 'A node without data that is always present, so the list is never truly empty and edge cases disappear.' },
      { term: 'Stop condition', meaning: 'The test that ends a walk. In a circular list it is "back at the start", never "reached NULL".' },
    ],
    program: { note: 'Step the declaration of s: both of its links point at s itself, the empty list. Each append writes four links between the last node and s. Both walks stop when p comes back to &s. The freeing loop reads next before free(p) and stops at the sentinel, which lives on main\'s stack and is not freed.', code: `#include <stdio.h>
#include <stdlib.h>

struct dnode { int value; struct dnode *prev, *next; };

int main(void) {
    struct dnode s = { 0, &s, &s };          // sentinel: an empty circular list
    for (int v = 10; v <= 30; v += 10) {      // append 10, 20, 30
        struct dnode *n = malloc(sizeof *n);
        if (n == NULL) break;
        n->value = v;
        n->prev = s.prev; n->next = &s;      // between the last node and s
        s.prev->next = n; s.prev = n;
    }
    for (struct dnode *p = s.next; p != &s; p = p->next) printf("%d ", p->value);
    printf("| ");
    for (struct dnode *p = s.prev; p != &s; p = p->prev) printf("%d ", p->value);
    printf("\\n");
    struct dnode *p = s.next;
    while (p != &s) {                        // stop when back at the sentinel
        struct dnode *next = p->next;        // read next BEFORE freeing p
        free(p);
        p = next;
    }
    return 0;
}
` },
    internals: [
      '`struct dnode s = { 0, &s, &s };` is valid C: the name s is in scope from its declarator onward, so its own initializer may take its address. On the first append, s.prev is &s, so `s.prev->next = n` sets s.next: the empty case needs no special code.',
      'The freeing loop leaves s pointing at freed nodes. That is fine here because main returns right after; a list that is used again must be reset to `s.next = s.prev = &s` after freeing.',
      'This is exactly how the Linux kernel builds its lists: `struct list_head { struct list_head *next, *prev; }` is a circular doubly linked list with a sentinel head. The kernel embeds the list_head inside its own structures instead of allocating separate nodes. Details (optional): list_del also writes poison values (LIST_POISON1 and LIST_POISON2) into the removed entry\'s links, so a later use of a removed entry faults at a recognisable address.',
    ],
    experiments: [
      'Example 1: with the empty list `struct dnode s = { 0, &s, &s };`, the walk `for (p = s.next; p != &s; p = p->next)` starts with p == &s, so its body never runs and nothing is printed. No NULL check is needed.',
      'Example 2: appending n to that empty list: `n->prev = s.prev;` (that is &s), `n->next = &s;`, `s.prev->next = n;` (this sets s.next, because s.prev is &s), `s.prev = n;`. Now s.next and s.prev are both n, and both of n\'s links point at s.',
      'Example 3: writing the walk as `for (p = s.next; p != NULL; p = p->next)` never stops: after 30 comes the sentinel (its value 0 is printed), then 10 again, round and round. Only `p != &s` ends it.',
      'Circular lists are also used without a sentinel for round-robin work: a scheduler keeps a pointer to the current task and moves to cur->next forever. A walk of one full round must remember its starting node and stop when it returns to it.',
    ],
    debug: { brief: 'This program should free the list and print `freed`, but it aborts inside free() first (glibc on this machine reports "double free or corruption (out)"). Step the freeing loop and watch p after the third free.', code: `#include <stdio.h>
#include <stdlib.h>

struct dnode { int value; struct dnode *prev, *next; };

int main(void) {
    struct dnode s = { 0, &s, &s };          // sentinel of an empty circular list
    for (int v = 10; v <= 30; v += 10) {
        struct dnode *n = malloc(sizeof *n);
        if (n == NULL) break;
        n->value = v;
        n->prev = s.prev; n->next = &s;
        s.prev->next = n; s.prev = n;
    }
    struct dnode *p = s.next;
    while (p != NULL) {                      // free every node
        struct dnode *next = p->next;
        free(p);
        p = next;
    }
    printf("freed\\n");
    return 0;
}
`, hint: 'Which node comes after 30 in a circular list? Was it returned by malloc?', rootCause: 'A circular list has no NULL, so `p != NULL` never stops the loop. After the three real nodes, p becomes &s, the sentinel on main\'s stack, and free(&s) passes free a pointer malloc never returned. glibc detects the bad pointer and aborts the program (SIGABRT).', fix: 'Stop at the sentinel: `while (p != &s) { ... }`.' },
    quiz: [
      { q: 'In a circular doubly linked list with a sentinel s, what is true when the list is empty?', options: ['s.next == NULL', 's.next == &s and s.prev == &s', 's.next == NULL and s.prev == NULL', 'The sentinel has been freed'], answer: 1, explain: 'An empty list is the sentinel pointing at itself in both directions; there is no NULL to check.' },
      { q: 'What happens with this loop on a circular list with sentinel s?', code: `for (struct dnode *p = s.next; p != NULL; p = p->next)
    printf(" %d", p->value);`, options: ['It prints every value once', 'It never stops: there is no NULL, so it keeps cycling and even visits the sentinel', 'It prints nothing', 'It does not compile'], answer: 1, explain: 'In a circular list next is never NULL. The loop must stop when it returns to the sentinel: p != &s.' },
      { q: 'With a sentinel s, which call inserts n as the new LAST node? (insert_after(pos, n) puts n right after pos.)', options: ['insert_after(&s, n)', 'insert_after(s.prev, n)', 'insert_after(s.next, n)', 'insert_after(NULL, n)'], answer: 1, explain: 's.prev is the last node, so inserting after it makes n the last node. insert_after(&s, n) would make n the first node.' },
      { q: 'Why does the program\'s freeing loop save p->next in a variable before calling free(p)?', options: ['To make the loop faster', 'After free(p), reading p->next would read freed memory', 'free sets p to NULL', 'free(p) also frees p->next'], answer: 1, explain: 'Once p is freed its memory may be reused (glibc stores its own bookkeeping there), so p->next must be read first.' },
    ],
    practical: { task: 'Run the program. What does the forward walk print, before the | ? (numbers separated by spaces)', accept: ['10 20 30'], hint: 'Each value was appended after the last node.', explain: 'The walk starts at s.next, the first node, and stops when it comes back to &s: 10 20 30.' },
  }),
];
