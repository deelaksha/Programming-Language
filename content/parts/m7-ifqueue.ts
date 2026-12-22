import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 7, status: 'ready' });

// m7-ifqueue in two parts: the transmit queue on its own (ring buffer, tail drop), then the interface
// state machine that decides whether to send, queue or drop, and drains or flushes on transitions.
export const parts: Lesson[] = [
  L({
    id: 'm7-ifqueue.1', title: 'Queue packets',
    summary: 'A transmit queue is a ring buffer that holds packets in arrival order. When it is full, new packets are tail-dropped.',
    prerequisites: ['m7-statemachine', 'm7-queue'],
    intro: [
      'A network interface cannot always send at once: the link may be down for a moment. Packets that are accepted but not yet on the wire wait in a **transmit (TX) queue**.',
      'The queue is the **ring buffer** from the queue lesson: a fixed array of slots, a **head** index (the oldest packet) and a **count**. A new packet goes into slot `(head + count) % QCAP`, so the tail wraps round to the start of the array. Packets leave from head, oldest first: the queue is **FIFO**.',
      'When every slot is full, a new packet has nowhere to go. The simplest policy is **tail drop**: **discard the arriving packet and count the drop**. Nothing already queued is touched.',
    ],
    terms: [
      { term: 'Transmit (TX) queue', meaning: 'Packets accepted for sending but not yet on the wire.' },
      { term: 'Ring buffer', meaning: 'A fixed array used as a circular queue: indexes wrap around with % capacity.' },
      { term: 'FIFO', meaning: 'First in, first out: the order a queue preserves.' },
      { term: 'Tail drop', meaning: 'Discard the arriving packet when the queue is full.' },
    ],
    program: { note: 'Watch q.head and q.count in the Variables panel. Packets 1 to 4 fill the four slots; #5 is tail-dropped. One pop frees slot 0 and moves head to 1, so #6 is stored at (1 + 3) % 4 = 0: the tail has wrapped. The drain still sends 2, 3, 4, 6 in arrival order.', code: `#include <stdio.h>

#define QCAP 4

struct txq { int slot[QCAP]; int head, count; };   // ring buffer of packet ids

static int q_push(struct txq *q, int id) {
    if (q->count == QCAP) return -1;                // full: the caller drops the packet
    q->slot[(q->head + q->count) % QCAP] = id;      // the tail wraps around the array
    q->count++;
    return 0;
}
static int q_pop(struct txq *q) {                   // the caller checks count first
    int id = q->slot[q->head];
    q->head = (q->head + 1) % QCAP;
    q->count--;
    return id;
}
int main(void) {
    struct txq q = { .head = 0, .count = 0 };
    int dropped = 0;
    for (int id = 1; id <= 5; id++) {
        if (q_push(&q, id)) { printf("full: drop #%d\\n", id); dropped++; }
        else printf("queued #%d (%d/%d)\\n", id, q.count, QCAP);
    }
    printf("send #%d\\n", q_pop(&q));
    q_push(&q, 6);                                  // goes into slot 0, freed by the pop
    while (q.count) printf("send #%d\\n", q_pop(&q));
    printf("dropped %d\\n", dropped);
    return 0;
}
` },
    internals: [
      '**Count.** A ring buffer with only head and tail indexes cannot tell full from empty: both look like head == tail. Keeping a count (as here), or always leaving one slot empty, resolves it. The debug exercise shows what happens otherwise.',
      '**Drop.** Networks drop packets on purpose. When a queue is full, holding more would only add delay (bufferbloat). Protocols above, such as TCP, detect the loss and retransmit. What matters is that every drop is counted, so `ip -s link` on Linux, or a switch\'s port counters, can show it.',
      '**Concurrency.** Details (optional): in a real system the network stack (possibly on several CPUs) produces packets and the driver or a hardware DMA ring consumes them. The queue then needs locking, or a lock-free single-producer/single-consumer design.',
    ],
    experiments: [
      'Example 1: empty queue, head 0, count 0. q_push(&q, 1) stores 1 in slot (0 + 0) % 4 = 0, and count becomes 1. q_pop returns slot[0], moves head to 1 and sets count back to 0.',
      'Example 2: the queue holds 4 of 4. q_push(&q, 5) sees count == QCAP and returns -1 without writing anything; the caller counts the drop. Packets 1 to 4 are untouched.',
      'Example 3: capacity 4, head 3, count 2. The packets sit in slots 3 and 0. The next push goes to (3 + 2) % 4 = 1. The pops return slot 3, then slot 0, then slot 1: still arrival order.',
      'Change QCAP to 2 and predict every line of output before you run it.',
    ],
    debug: {
      brief: 'Four packets are queued while the link is down. When the link comes up the drain loop sends nothing: "link up, draining:" is followed directly by "end of drain".',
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
    struct txq q = { .head = 0, .tail = 0 };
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
      rootCause: 'Each push advances tail. After 4 pushes into a capacity-4 ring, tail has wrapped back to 0, equal to head. With only two indexes a full ring looks exactly like an empty one, so q_empty() returns true and the four packets are silently stranded. q_push also never checks for full, so a fifth push would overwrite packet #1.',
      fix: 'Keep a count (empty: count == 0, full: count == QCAP) as the lesson\'s program does, or treat the ring as full when (tail + 1) % QCAP == head, which wastes one slot.',
    },
    quiz: [
      { q: 'The queue holds 4 of 4 and a fifth packet arrives. With tail drop:', options: ['The oldest packet is discarded', 'The new packet is discarded and counted', 'The queue grows', 'The fifth packet overwrites slot 0'], answer: 1, explain: 'Tail drop discards the arriving packet and increments the drop counter. The queued packets keep their places.' },
      { q: 'Packets 7, 8 and 9 are queued in that order. In which order does q_pop return them?', options: ['7, 8, 9', '9, 8, 7', '8, 9, 7', 'It depends on the slots they landed in'], answer: 0, explain: 'The ring is FIFO: head always points at the oldest packet, whichever slot it is in.' },
      { q: 'A ring with only head and tail (no count) has head == tail. What can you conclude?', options: ['It is empty', 'It is full', 'It is either empty or full: you cannot tell', 'It holds one packet'], answer: 2, explain: 'Both states have head == tail. That is why the lesson keeps a count, or a design leaves one slot always empty.' },
    ],
    practical: { task: 'A ring buffer has capacity 8, head = 6 and count = 3. At which index is the next packet stored?', accept: ['1'], hint: '(head + count) % capacity.', explain: '(6 + 3) % 8 = 9 % 8 = 1: the tail has wrapped around to the start of the array.' },
  }),

  L({
    id: 'm7-ifqueue.2', title: 'Track interface state',
    summary: 'An interface state machine decides, per state, whether a packet is sent, queued or dropped. Its transitions drain or flush the transmit queue.',
    prerequisites: ['m7-ifqueue.1'],
    intro: [
      'An interface is always in one of three states. **ADMIN_DOWN**: the administrator has disabled it. **DOWN**: enabled, but the link signal, the **carrier**, is missing. **UP**: enabled with a working link. The packet policy is one rule per state: **in UP, send; in DOWN, queue; in ADMIN_DOWN, drop**.',
      'Events move the interface between states: admin_up and admin_down come from the administrator, link_up and link_down from the hardware. The **administrative state** is the operator\'s choice; the carrier is the hardware\'s. admin_up goes to UP if the carrier is already present, otherwise to DOWN.',
      'The transitions manage the queue. Entering **UP** triggers a **drain**: the waiting packets go to the wire, oldest first. Going **DOWN** keeps the queue, because the link may come back. Entering **ADMIN_DOWN** triggers a **flush**: the queue is emptied without sending, because a disabled interface must not suddenly send stale traffic when it is enabled again.',
      'Linux drivers follow the same idea: a driver calls `netif_stop_queue()` when it cannot accept more packets and `netif_wake_queue()` when it can again. These **stop** and **wake** calls tell the producer to pause or continue. This lesson is a simplified user-space model.',
    ],
    terms: [
      { term: 'Carrier', meaning: 'The physical link signal: present when the cable and the other end are working.' },
      { term: 'Administrative state', meaning: 'Whether the operator has enabled the interface (admin up) or disabled it (admin down).' },
      { term: 'Drain', meaning: 'Send every queued packet, oldest first.' },
      { term: 'Flush', meaning: 'Discard every queued packet without sending it.' },
      { term: 'Stop / wake queue', meaning: 'Tell the producer to stop handing over packets, or that it may continue.' },
    ],
    lab: { id: 'm7-fsm', props: { queue: true }, caption: 'The interface state machine with a 4-slot transmit queue. Send tx in each state and see the table entry decide: transmit, enqueue (watch head and the slots), or drop. Bring the link up and step through the drain one packet at a time. Fill the queue while DOWN to see a tail drop, then admin_down to see the flush.' },
    program: { note: 'The script follows the lab\'s suggested sequence. Every state change goes through set_state, which is the only place that drains or flushes. Watch eth0.q.count during the drain, and compare sent and dropped at the end: 3 sent; 6 dropped (#1 while disabled, #9 by tail drop, and #5 to #8 flushed at admin_down).', code: `#include <stdio.h>

#define QCAP 4
struct txq { int slot[QCAP]; int head, count; };   // the ring buffer from the previous part
static int q_push(struct txq *q, int id) {
    if (q->count == QCAP) return -1;
    q->slot[(q->head + q->count++) % QCAP] = id;
    return 0;
}
static int q_pop(struct txq *q) { int id = q->slot[q->head]; q->head = (q->head + 1) % QCAP; q->count--; return id; }

enum state { ADMIN_DOWN, DOWN, UP };
static const char *names[] = { "ADMIN_DOWN", "DOWN", "UP" };
struct iface { enum state st; int carrier; struct txq q; int sent, dropped; };

static void set_state(struct iface *i, enum state next) {
    if (next == i->st) return;
    printf("  %s -> %s\\n", names[i->st], names[next]);
    i->st = next;
    if (next == UP)                                  // entering UP: drain, oldest first
        while (i->q.count) { printf("  send #%d\\n", q_pop(&i->q)); i->sent++; }
    if (next == ADMIN_DOWN) {                        // disabled: flush the backlog
        i->dropped += i->q.count;
        i->q.count = 0;
    }
}
static void tx(struct iface *i, int id) {
    printf("tx #%d in %s\\n", id, names[i->st]);
    switch (i->st) {
    case UP:   printf("  send #%d\\n", id); i->sent++; break;
    case DOWN: if (q_push(&i->q, id) == 0) { printf("  queued\\n"); break; }
               printf("  full: drop #%d\\n", id); i->dropped++; break;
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
      '**Decide.** The event handlers (admin_up, link_up, ...) only decide the next state. set_state performs the actions that belong to entering a state. Every change goes through it, so no path can reach UP without draining or ADMIN_DOWN without flushing. The debug exercise shows a handler that bypasses it.',
      '**Drain in order.** The drain sends #2 before #3 because the ring is FIFO. New packets that arrive in UP are sent directly. That is safe only because the queue is already empty by then: entering UP and draining happen in one step, so no tx can be handled halfway through. Otherwise packets of one connection would be reordered.',
      '**Track both inputs.** The interface tracks the carrier separately from the state. So admin_up can choose between UP and DOWN, and link_up while ADMIN_DOWN only records the carrier without enabling anything. Real systems report both: the administrative state and the operational state (for example `ip link` shows the UP flag and LOWER_UP for the carrier).',
    ],
    experiments: [
      'Example 1: DOWN with packets #2 and #3 queued, then link_up. The carrier is recorded, and set_state(UP) prints the transition and drains: send #2, send #3. The queue is empty before the next tx arrives.',
      'Example 2: ADMIN_DOWN with the carrier present (carrier = 1), then admin_up. set_state is called with UP directly, because i->carrier is 1. There is nothing to drain: nothing could be queued while disabled.',
      'Example 3: DOWN with #5 to #8 queued, then admin_down. set_state(ADMIN_DOWN) adds 4 to dropped and empties the queue. If the interface is enabled later, none of those stale packets is sent.',
      'In the lab: admin_up, then tx four times, then link_up. Step through the drain and check the order in which packets leave.',
    ],
    debug: {
      brief: 'Packets #1 and #2 are queued while the link is down. After link_up, #3 is sent at once, but #1 and #2 never leave: the program ends with "still queued: 2".',
      code: `#include <stdio.h>

#define QCAP 4
struct txq { int slot[QCAP]; int head, count; };
static int q_push(struct txq *q, int id) {
    if (q->count == QCAP) return -1;
    q->slot[(q->head + q->count++) % QCAP] = id;
    return 0;
}
static int q_pop(struct txq *q) { int id = q->slot[q->head]; q->head = (q->head + 1) % QCAP; q->count--; return id; }

enum state { DOWN, UP };
struct iface { enum state st; struct txq q; };

static void set_state(struct iface *i, enum state next) {
    i->st = next;
    if (next == UP)                                  // entering UP: drain, oldest first
        while (i->q.count) printf("send #%d\\n", q_pop(&i->q));
}
static void tx(struct iface *i, int id) {
    if (i->st == UP) printf("send #%d\\n", id);
    else if (q_push(&i->q, id) == 0) printf("queued #%d\\n", id);
}
static void link_up(struct iface *i)   { printf("link_up\\n"); i->st = UP; }
static void link_down(struct iface *i) { printf("link_down\\n"); set_state(i, DOWN); }

int main(void) {
    struct iface eth0 = { .st = DOWN };
    tx(&eth0, 1);
    tx(&eth0, 2);
    link_up(&eth0);
    tx(&eth0, 3);
    link_down(&eth0);
    printf("still queued: %d\\n", eth0.q.count);
    return 0;
}
`,
      hint: 'Compare link_up with link_down. Which one goes through set_state?',
      rootCause: 'link_up writes i->st = UP directly, so the transition action in set_state (the drain) never runs. The interface is UP with two packets stranded in the queue, and #3 is sent ahead of them: the packets are both stuck and out of order.',
      fix: 'Make every state change go through the transition function: `static void link_up(struct iface *i) { printf("link_up\\n"); set_state(i, UP); }`. Then #1 and #2 are drained before #3 is sent.',
    },
    quiz: [
      { q: 'The interface is DOWN with 2 queued packets. link_up arrives. What happens, in order?', options: ['State UP, then the 2 packets are sent oldest first', 'The 2 packets are dropped, then UP', 'Nothing until the next tx', 'The packets are sent newest first'], answer: 0, explain: 'Entering UP drains the queue in FIFO order.' },
      { q: 'Why does entering ADMIN_DOWN flush the queue instead of keeping it?', options: ['To save memory only', 'So a re-enabled interface does not send stale traffic', 'Because the ring cannot hold packets in that state', 'Because carrier is 0'], answer: 1, explain: 'An administrator disabling an interface expects its pending traffic to be discarded, not delivered later, possibly much later.' },
      { q: 'The interface is UP. link_down arrives, then 3 packets are sent with tx. Where are they?', options: ['On the wire', 'In the queue, waiting for link_up', 'Dropped', 'Two sent, one queued'], answer: 1, explain: 'link_down moves UP to DOWN and keeps the queue. In DOWN every tx is queued while there is room.' },
      { q: 'The interface is ADMIN_DOWN with carrier = 0. admin_up arrives. Which state follows?', options: ['UP', 'DOWN', 'ADMIN_DOWN', 'It depends on the queue'], answer: 1, explain: 'admin_up enables the interface, but without a carrier it can only be DOWN. link_up will later move it to UP.' },
    ],
    practical: { task: 'Run the program with QCAP changed from 4 to 2. What does the last line print?', accept: ['sent 3, dropped 6, queued 0', 'sent 3,dropped 6,queued 0', 'sent 3 dropped 6 queued 0'], hint: 'While DOWN, #5 and #6 fit, #7 to #9 are tail-dropped, and admin_down flushes the rest.', explain: 'Sent: #2, #3, #4. Dropped: #1 (disabled), #7, #8, #9 (tail drop), then #5 and #6 flushed at admin_down: 6. The total is the same as with QCAP 4; only the reason for each drop changes.' },
  }),
];
