import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

// m7-queue split into two parts: the queue operations on a plain array, then the ring buffer.
export const parts: Lesson[] = [
  L({
    id: 'm7-queue.1', title: 'Queue operations',
    summary: 'A queue serves items in arrival order: enqueue at the tail, dequeue at the head.',
    prerequisites: ['m7-stack'],
    intro: [
      'A **queue** is a line at a counter. Items leave in the order they arrived: **FIFO**, **first in, first out**. New items join at the **tail** (**enqueue**); the oldest leaves from the **head** (**dequeue**). A stack is the opposite: the newest item leaves first.',
      'The simplest array queue keeps two indexes. **head** is the index of the oldest item, the next one to leave. **tail** is the index where the next item will be stored. Enqueue does `q[tail++] = v`; dequeue does `return q[head++]`. Both are O(1).',
      'The queued items are q[head] up to q[tail − 1]. So the queue holds `tail − head` items, and it is **empty when head == tail**. Dequeue must check for empty first. Enqueue must check that tail has not reached the end of the array.',
      'Queues appear wherever work is served fairly in arrival order: packets waiting to be sent, print jobs, requests waiting for a server, keystrokes waiting to be read.',
    ],
    terms: [
      { term: 'Queue', meaning: 'A collection where items are added at one end and removed at the other.' },
      { term: 'FIFO', meaning: 'First in, first out: the oldest item leaves first.' },
      { term: 'Enqueue / dequeue', meaning: 'Add at the tail / remove from the head.' },
      { term: 'head / tail', meaning: 'Index of the oldest item / index where the next item will be stored.' },
    ],
    program: { note: 'Step it and watch head and tail in the Variables panel. Each enqueue stores at q[tail] and moves tail right; each dequeue reads q[head] and moves head right. The values come out in the order they went in: 10, 20, 30. When head catches up with tail the queue is empty and the loop ends.', code: `#include <stdio.h>

#define CAP 4

int q[CAP];
int head = 0;                 // index of the oldest item: the next to leave
int tail = 0;                 // index where the next item will be stored

int enqueue(int v) {
    if (tail == CAP) { printf("enqueue %d: no room\\n", v); return 0; }
    q[tail++] = v;            // add at the tail
    return 1;
}

int dequeue(int *out) {
    if (head == tail) { printf("dequeue: empty\\n"); return 0; }
    *out = q[head++];         // remove from the head
    return 1;
}

int main(void) {
    int v;
    enqueue(10); enqueue(20); enqueue(30);
    while (dequeue(&v)) printf("dequeued %d\\n", v);
    return 0;
}
` },
    internals: [
      '**Two ends.** Two indexes are needed because the ends move independently: tail moves on every enqueue, head on every dequeue. A stack needs only one index because it adds and removes at the same end.',
      '**No reuse.** In this version head and tail only ever move right. Slots before head have been dequeued but are never used again, so once tail reaches CAP the queue says "no room", even when it is completely empty. Shifting every item left on each dequeue would reuse the space, but makes dequeue O(n).',
      '**Linked alternative.** A queue can also be a linked list with a head and a tail pointer: enqueue appends after the tail node, dequeue removes the head node, both O(1). It has no fixed size, but each item costs a malloc and a pointer.',
    ],
    experiments: [
      'Example 1: enqueue 10, 20, 30, then dequeue once. The result is 10, the oldest item. A stack given the same pushes would pop 30 first.',
      'Example 2: with CAP 4, after enqueue(10), enqueue(20) and one dequeue, head is 1 and tail is 2. One item (20) is queued, because tail − head = 1.',
      'Example 3: with CAP 4, enqueue four items and dequeue all four: head == tail == 4, so the queue is empty. Now enqueue(50) prints "no room", because tail == CAP, although every slot is free. This array queue never reuses its slots.',
    ],
    debug: { brief: 'Customers should be served in the order they arrived (10, 20, 30), but the program serves 30 first. Step dequeue and watch head and tail.', code: `#include <stdio.h>

#define CAP 4

int q[CAP];
int head = 0;                 // index of the oldest item
int tail = 0;                 // index where the next item will be stored

void enqueue(int v) { q[tail++] = v; }

int dequeue(void) { return q[--tail]; }   // take the next item out

int is_empty(void) { return head == tail; }

int main(void) {
    enqueue(10); enqueue(20); enqueue(30);
    while (!is_empty()) printf("served %d\\n", dequeue());
    return 0;
}
`, hint: 'Which end does dequeue take from: the oldest item or the newest?', rootCause: 'dequeue takes q[--tail], the most recently added item, and moves tail back. That is a stack pop (LIFO), so the output is 30, 20, 10. head never moves.', fix: '`int dequeue(void) { return q[head++]; }`: remove from the head, the oldest item.' },
    quiz: [
      { q: 'A queue receives enqueue(1), enqueue(2), enqueue(3). What do two dequeues return, in order?', options: ['1, 2', '3, 2', '1, 3', '2, 3'], answer: 0, explain: 'FIFO: the oldest item, 1, leaves first, then 2.' },
      { q: 'In this lesson\'s array queue, when is the queue empty?', options: ['head == 0', 'tail == CAP', 'head == tail', 'tail == 0'], answer: 2, explain: 'The items are q[head] … q[tail − 1]. When head == tail there are none.' },
      { q: 'With CAP 4, the program enqueues 4 items and dequeues all 4. What does enqueue(5) do next?', options: ['Stores 5 in q[0]', 'Prints "no room": tail == CAP even though the queue is empty', 'Stores 5 in q[4]', 'Overwrites the oldest item'], answer: 1, explain: 'head and tail only move right. tail is 4 == CAP, so enqueue refuses; the freed slots are never reused.' },
      { q: 'Which of these is naturally a queue?', options: ['Undo history in an editor', 'Network packets waiting to be sent, in arrival order', 'Checking balanced brackets', 'Function calls and returns'], answer: 1, explain: 'Arrival order is FIFO. The other three are last in, first out: stacks.' },
    ],
    practical: { task: 'In main, add enqueue(40); enqueue(50); right after enqueue(30); and run. What is the first line printed?', accept: ['enqueue 50: no room'], hint: 'CAP is 4, and nothing has been dequeued yet when 50 arrives.', explain: '10, 20, 30 and 40 fill q[0] … q[3], so tail == CAP when enqueue(50) runs and it prints enqueue 50: no room. Then the loop dequeues 10, 20, 30, 40.' },
  }),

  L({
    id: 'm7-queue.2', title: 'Ring buffer',
    summary: 'A ring buffer wraps its indexes around a fixed array with modulo, and keeps a count to tell full from empty.',
    prerequisites: ['m7-queue.1'],
    intro: [
      'The array queue from the previous part wastes every slot it has dequeued. A **ring buffer** (circular buffer) bends the array into a circle. When an index steps past the last slot it wraps back to 0 with **modulo**, the `%` operator: `i = (i + 1) % CAP`. head and tail chase each other round the circle, every slot is reused, and enqueue and dequeue stay O(1).',
      'Wrapping creates a new problem: telling **full from empty**. After the queue is emptied, head has caught up with tail. After it is filled, tail has gone all the way round and caught up with head. Both states have **head == tail**, so the two indexes alone cannot tell them apart.',
      'There are two standard fixes. Keep a **count** of stored items: **empty when count == 0, full when count == CAP**. Or **leave one slot always empty**: empty when `head == tail`, full when `(tail + 1) % CAP == head`. The second needs no extra variable but stores only CAP − 1 items. This part\'s program uses a count.',
      'Ring buffers are everywhere in systems code. A network card and its driver exchange packets through rings of descriptors, device drivers buffer bytes in them (the Linux kernel has kfifo), and logging systems keep the most recent messages in one.',
    ],
    terms: [
      { term: 'Ring buffer', meaning: 'A fixed array used as a circle: indexes wrap from the last slot back to 0.' },
      { term: 'Modulo, %', meaning: 'The remainder of a division. (i + 1) % 8 counts 0 … 7 and then wraps to 0.' },
      { term: 'count', meaning: 'The number of items stored. It tells a full ring (count == CAP) from an empty one (count == 0).' },
    ],
    lab: { id: 'stackqueue', props: { mode: 'queue' }, caption: 'A ring buffer of capacity 8 with head, tail and count. Enqueue past slot 7 to see the wrap-around computed as index = (i + 1) % 8. Fill it and note that head equals tail; empty it and note that head equals tail again. Only count tells the two states apart.' },
    program: { note: 'CAP is only 3 so the wrap-around comes quickly. After 1 is dequeued, slot 0 is free: 3 goes to slot 2 and tail wraps to 0, so 4 lands in slot 0. Compare the two printed lines: head and tail are 1 and 1 when the ring is full AND when it is empty. Only count differs.', code: `#include <stdio.h>
#define CAP 3
int buf[CAP], head = 0, tail = 0, count = 0;

int enqueue(int v) {
    if (count == CAP) return 0;            // full: refuse
    buf[tail] = v;
    tail = (tail + 1) % CAP;               // step forward, wrapping CAP-1 -> 0
    count++; return 1;
}

int dequeue(int *out) {
    if (count == 0) return 0;              // empty: nothing to take
    *out = buf[head];
    head = (head + 1) % CAP;
    count--; return 1;
}

int main(void) {
    int v, i = 3;
    enqueue(1); enqueue(2); dequeue(&v);   // slot 0 is free again
    while (enqueue(i)) i++;                // 3 goes to slot 2, 4 wraps to slot 0
    printf("full:  head=%d tail=%d count=%d\\n", head, tail, count);
    while (dequeue(&v)) printf("%d ", v);
    printf("\\nempty: head=%d tail=%d count=%d\\n", head, tail, count);
    return 0;
}
` },
    internals: [
      '**Locate.** The item at position i (counting from the oldest) lives at buf[(head + i) % CAP], and tail is always (head + count) % CAP. So a ring could store only head and count; keeping tail as well is redundant but makes the code easier to read.',
      '**Wrap cheaply.** Division is relatively slow on CPUs. When CAP is a power of two, `(i + 1) % CAP` gives the same result as `(i + 1) & (CAP - 1)`, a single AND. The Linux kernel\'s kfifo rounds its size up to a power of two for this reason.',
      '**Handle full.** A full ring must decide what to do with a new item: refuse it (as here), make the producer wait until there is room, or overwrite the oldest item (common for logs and audio).',
    ],
    experiments: [
      'Example 1: CAP is 8 and tail is 7. After one enqueue, `tail = (7 + 1) % 8` is 0. The next item goes into slot 0, freed earlier by a dequeue.',
      'Example 2: CAP is 8, head is 6 and count is 3. The items, oldest first, are in slots (6 + 0) % 8 = 6, (6 + 1) % 8 = 7 and (6 + 2) % 8 = 0, and tail is (6 + 3) % 8 = 1.',
      'Example 3: with the one-empty-slot rule and CAP 4, start at head = tail = 0 and enqueue 1, 2, 3. tail is 3, and (3 + 1) % 4 == 0 == head, so the ring is full with 3 items. One slot stays unused so that head == tail can only mean empty.',
      'In the program, change CAP to 4 and predict the "full:" line before you run it.',
    ],
    debug: { brief: 'Four values go into a ring buffer with four slots, but then the queue claims to be empty and nothing comes out. Step it and watch head and tail.', code: `#include <stdio.h>

#define CAP 4

int buf[CAP];
int head = 0;                 // next element to dequeue
int tail = 0;                 // next free slot

int is_empty(void) { return head == tail; }

void enqueue(int v) {
    buf[tail] = v;
    tail = (tail + 1) % CAP;
}

int dequeue(void) {
    int v = buf[head];
    head = (head + 1) % CAP;
    return v;
}

int main(void) {
    for (int v = 1; v <= CAP; v++) {   // the ring has CAP slots, so CAP values fit... right?
        enqueue(v);
    }
    printf("after %d enqueues: empty=%d\\n", CAP, is_empty());
    while (!is_empty()) {
        printf("dequeued %d\\n", dequeue());
    }
    printf("done\\n");
    return 0;
}
`, hint: 'What are head and tail after the fourth enqueue? What were they before the first one?', rootCause: 'After CAP enqueues, tail has gone all the way round and is back at 0, equal to head. With only head and tail, "completely full" and "empty" look identical, and is_empty() says 1. The four values are still in buf but can never be dequeued.', fix: 'Track a count (empty when count == 0, full when count == CAP) and refuse enqueue when full, or keep one slot empty: full when (tail + 1) % CAP == head, so at most CAP − 1 items are stored.' },
    quiz: [
      { q: 'CAP is 8 and tail is 7. After one enqueue, what is tail?', code: `tail = (tail + 1) % CAP;`, options: ['8', '0', '1', '7'], answer: 1, explain: '(7 + 1) % 8 = 0: the index wraps to the start of the array.' },
      { q: 'A ring buffer with CAP 8 uses the "one empty slot" rule (no count). How many items can it hold at most?', options: ['8', '7', '9', '4'], answer: 1, explain: 'One slot always stays empty, so full is reached at CAP − 1 = 7 items.' },
      { q: 'A ring buffer with a count shows head == tail. What can you conclude?', options: ['It is empty', 'It is full', 'It is either full or empty: check count', 'It is corrupted'], answer: 2, explain: 'head == tail both when nothing is stored and when tail has wrapped all the way round. count == 0 means empty, count == CAP means full.' },
      { q: 'CAP is 8, head is 6 and count is 3. Which array indexes hold the items, oldest first?', options: ['6, 7, 8', '6, 7, 0', '3, 4, 5', '0, 1, 2'], answer: 1, explain: '(6 + 0) % 8 = 6, (6 + 1) % 8 = 7, (6 + 2) % 8 = 0.' },
    ],
    practical: { task: 'Run the program. What is count on the "full:" line?', accept: ['3', 'count=3'], hint: 'Enqueue refuses only when count == CAP.', explain: 'The ring holds 2, 3 and 4, so count is 3 == CAP. head and tail are both 1, exactly as on the "empty:" line, where count is 0.' },
  }),
];
