import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 13, status: 'ready' });

// m13-napi split into two parts. Kernel facts checked against Linux 6.1 (the kernel SONiC uses;
// include/linux/netdevice.h, net/core/dev.c) and the 7.0 headers on the course machine.
export const parts: Lesson[] = [
  L({
    id: 'm13-napi.1', title: 'The receive path: from the wire to the socket',
    summary: 'A received frame is DMA-written into an RX descriptor ring. A short hard interrupt defers the work, and the driver and protocol layers process the frame in softirq context.',
    prerequisites: ['m13-skbops', 'm13-netdev', 'm7-queue'],
    intro: [
      'Receiving starts before any packet arrives. When the interface comes up, the driver fills its **RX descriptor ring** with empty buffers. The ring is a circular array shared with the network card, like a conveyor belt of empty trays. Each descriptor holds the address of a buffer the card may write into, and a "done" flag.',
      'A frame arrives. The card checks it, writes the bytes into the next free buffer by **DMA**, sets that descriptor\'s done flag and raises an interrupt. The **hard interrupt** handler must be short, so it does almost nothing. It masks the queue\'s interrupt and asks for the rest of the work to run a moment later, in a **softirq**: deferred work that runs soon after the interrupt, with interrupts enabled again.',
      'In the softirq the driver walks the ring from where it stopped last time. For each done descriptor it wraps the buffer in an skb, sets `skb->protocol = eth_type_trans(skb, dev)`, passes the skb up the stack, and gives the slot a fresh buffer. The protocol layers then run in the same softirq: `__netif_receive_skb_core()` (taps such as tcpdump, VLAN, bridge), `ip_rcv()`, routing, `ip_local_deliver()` and `tcp_v4_rcv()`, which queues the data on the socket and wakes the reader. Only the final copy in `recv()` runs in the application\'s process: **all the protocol work happens in the softirq.**',
    ],
    terms: [
      { term: 'RX descriptor ring', meaning: 'A circular array shared with the network card. Each entry points to a buffer the card may fill and has a "done" flag.' },
      { term: 'DMA', meaning: 'Direct Memory Access: the card reads and writes RAM itself, without the CPU copying.' },
      { term: 'Hard interrupt', meaning: 'The CPU\'s immediate response to the card\'s interrupt signal. Its handler must be short.' },
      { term: 'Softirq', meaning: 'Deferred kernel work that runs soon after a hard interrupt, on the same CPU, with interrupts enabled. Receive processing runs in the NET_RX softirq.' },
      { term: '`eth_type_trans()`', meaning: 'Driver helper that reads the Ethernet header, pulls it off the skb and returns the protocol (EtherType) for skb->protocol.' },
    ],
    lab: { id: 'm13-rxpath', props: { kind: 'tcp' }, caption: 'Step a TCP segment from the wire to recv(). Watch the **context** bar change from hardware to hard IRQ to softirq, stay in softirq all the way up to TCP, and only reach process context at the very end. Switch to UDP, ARP and "forward" to see where the paths split.' },
    program: { code: "// A user-space MODEL of an RX descriptor ring, not kernel code.\n#include <stdio.h>\n#define RING 4\nint done[RING];          // descriptor \"done\" flag, written by the NIC\nint len[RING];           // frame length the NIC wrote into that buffer\nint nic_next = 0, drv_next = 0;\n\nvoid nic_receive(int bytes) {            // the NIC DMA-writes a frame, marks the descriptor done\n    if (done[nic_next]) { printf(\"NIC: ring full, frame of %d bytes dropped\\n\", bytes); return; }\n    len[nic_next] = bytes; done[nic_next] = 1;\n    nic_next = (nic_next + 1) % RING;\n}\nint main(void) {\n    nic_receive(60); nic_receive(1514); nic_receive(98);\n    printf(\"hard IRQ: mask the RX interrupt, defer the work to the softirq\\n\");\n    while (done[drv_next]) {             // the driver cleans done descriptors in order\n        printf(\"driver: slot %d, %d bytes -> skb -> stack; slot refilled\\n\", drv_next, len[drv_next]);\n        done[drv_next] = 0;              // give the (refilled) buffer back to the NIC\n        drv_next = (drv_next + 1) % RING;\n    }\n    nic_receive(60); nic_receive(60); nic_receive(60); nic_receive(60); nic_receive(60);\n    return 0;\n}\n", note: 'A user-space MODEL of an RX descriptor ring with 4 slots, not kernel code. nic_receive() plays the card: it writes a frame into the next slot and sets done. The loop in main plays the driver: it cleans done slots in order and clears done, which gives the slot back. Watch done[] and the two indexes; the last five frames show what happens when the card catches up with slots the driver has not given back yet.' },
    internals: [
      '**Ring positions.** The card and the driver each keep their own position in the ring. The card writes at its "next to use" slot; the driver cleans from its "next to clean" slot. Both wrap around with modulo.',
      '**Ring full.** When the card reaches a slot whose buffer the driver has not returned, the ring is full. The card drops the frame and counts it: `ip -s link` shows it in the RX dropped or missed counters, depending on the driver.',
      '**One CPU per queue.** The hard IRQ, the driver\'s cleaning and the whole protocol stack all run on the CPU that took the interrupt. Cards with several RX queues (RSS) hash each flow to one queue, and each queue has its own interrupt, so several CPUs share the load.',
      '**No ring.** Devices without a ring (loopback, veth) skip the card part. They call `netif_rx()`, which queues the skb on a per-CPU **backlog** queue (at most `net.core.netdev_max_backlog` packets, 1000 by default in Linux 6.1) and raises the same NET_RX softirq.',
    ],
    experiments: [
      'Example 1: the card writes frames of 60, 1514 and 98 bytes into slots 0, 1 and 2. The driver then cleans slots 0, 1, 2 in that order. It stops at slot 3, whose done flag is 0: nothing has arrived there yet.',
      'Example 2: in the program\'s last line, five frames arrive into a 4-slot ring that the driver has emptied. Slots 3, 0, 1 and 2 take four of them. The fifth finds slot 3 still done and is dropped with "ring full".',
      'Example 3: a UDP datagram for a local socket goes NIC → ring → driver → `__netif_receive_skb_core` → `ip_rcv` → `udp_rcv` → socket queue, all in the softirq. The application\'s `recvfrom()` then copies it out in process context.',
      'In the program, change RING to 8 and run again. The last five frames now all fit.',
    ],
    debug: {
      brief: 'The driver cleans every frame the card wrote, yet the very next burst of frames is dropped with "ring full", although the driver has processed everything.',
      code: "// MODEL of an RX descriptor ring (see the lesson program).\n#include <stdio.h>\n#define RING 4\nint done[RING], len[RING];\nint nic_next = 0, drv_next = 0;\n\nvoid nic_receive(int bytes) {\n    if (done[nic_next]) { printf(\"NIC: ring full, frame of %d bytes dropped\\n\", bytes); return; }\n    len[nic_next] = bytes; done[nic_next] = 1;\n    nic_next = (nic_next + 1) % RING;\n}\nint main(void) {\n    nic_receive(60); nic_receive(1514); nic_receive(98);\n    while (done[drv_next]) {\n        printf(\"driver: slot %d, %d bytes -> skb -> stack\\n\", drv_next, len[drv_next]);\n        drv_next = (drv_next + 1) % RING;\n    }\n    nic_receive(60); nic_receive(60);\n    return 0;\n}\n",
      hint: 'How does the card know the driver has finished with a slot?',
      rootCause: 'The driver never clears done[] for the slots it cleaned, so it never gives the buffers back. To the card, slots 0, 1 and 2 still hold unprocessed frames; after it fills slot 3 it wraps to slot 0, finds it done, and drops the frame.',
      fix: 'After passing the frame up, return the slot: `done[drv_next] = 0;` (a real driver also attaches a fresh buffer to the descriptor before handing it back).',
    },
    quiz: [
      { q: 'What does a NAPI-style hard interrupt handler do with the frames in the RX ring?', options: ['Nothing: it masks the queue interrupt and defers the work to the NET_RX softirq', 'Runs IP and TCP on every frame', 'Copies the frames to user space', 'Frees the ring'], answer: 0, explain: 'The hard IRQ does the minimum; the driver cleans the ring in softirq context.' },
      { q: 'Who writes the frame bytes into the RX buffer?', options: ['The network card, by DMA', 'The hard interrupt handler, byte by byte', 'recv() in the application', 'The qdisc'], answer: 0, explain: 'The card writes RAM directly (DMA); the CPU only sees the done flag afterwards.' },
      { q: 'In which context does tcp_v4_rcv() run for a received segment?', options: ['Softirq (NET_RX)', 'Hard IRQ', 'The application\'s recv() call', 'A dedicated TCP thread'], answer: 0, explain: 'Everything from the driver up to TCP runs in the NET_RX softirq; recv() only copies the data out.' },
      { q: 'A 4-slot ring: the card has filled all 4 slots and the driver has cleaned none. What happens to the next frame?', options: ['The card drops it: there is no free slot', 'It overwrites slot 0', 'It waits inside the card forever', 'The kernel allocates a fifth slot'], answer: 0, explain: 'The card only writes into slots the driver has given back; with none free, the frame is dropped and counted.' },
    ],
    practical: { task: 'Which driver helper reads the Ethernet header of a received frame and returns the value the driver stores in skb->protocol?', accept: ['eth_type_trans', 'eth_type_trans()'], hint: 'It translates the Ethernet type.', explain: '`eth_type_trans(skb, dev)` returns the protocol (EtherType) and pulls the 14-byte Ethernet header so skb->data points at the network header.' },
  }),

  L({
    id: 'm13-napi.2', title: 'NAPI poll: weight, budget and completion',
    summary: 'A NAPI poll function processes at most its budget of packets per call. **Only a poll that finishes early completes and re-enables the interrupt.**',
    prerequisites: ['m13-napi.1'],
    intro: [
      'An interrupt for every packet would overwhelm the CPU at millions of packets per second. **NAPI** ("New API") fixes this: interrupt once, then **poll** the ring until it is empty. Like a waiter who, once called over, keeps taking orders until the table has nothing left. Each RX queue has a **struct napi_struct** holding the driver\'s **poll function** and a **weight**: the most packets one poll call may process (64 by default, `NAPI_POLL_WEIGHT`).',
      'The hard IRQ handler masks the queue\'s interrupt and calls `napi_schedule()`. That puts the napi_struct on this CPU\'s poll list and raises the NET_RX softirq. The softirq then calls `poll(napi, budget)`, with the weight as the budget. The poll function cleans up to budget descriptors and returns how many it did: its **work**.',
      'The return value decides what happens next. **work < budget: the ring ran dry.** The driver calls `napi_complete_done()`, which takes the napi off the poll list, and then unmasks the interrupt: back in interrupt mode. **work == budget: more packets are probably waiting.** The driver must NOT complete, and the core polls it again later without any interrupt. Under load the card is polled; when idle it interrupts.',
    ],
    terms: [
      { term: 'NAPI', meaning: 'The kernel\'s interrupt-mitigation scheme: interrupt once, then poll the queue until it is empty.' },
      { term: 'struct napi_struct', meaning: 'One NAPI context, usually one per RX queue: poll function, weight, state, GRO lists.' },
      { term: 'Poll function', meaning: 'The driver callback `int poll(struct napi_struct *napi, int budget)`. Returns the number of packets processed.' },
      { term: 'Weight', meaning: 'The most packets one poll call may process. NAPI_POLL_WEIGHT is 64.' },
      { term: '`napi_schedule()`', meaning: 'Puts a napi_struct on this CPU\'s poll list and raises NET_RX_SOFTIRQ, unless it is already scheduled.' },
      { term: '`napi_complete_done()`', meaning: 'Called by a poll function that finished early: leave the poll list, so the interrupt can be re-enabled.' },
    ],
    program: { code: "// A user-space MODEL of one NAPI instance, not kernel code. Weight 4 instead of 64.\n#include <stdio.h>\n#define WEIGHT 4\nint ring = 10;           // packets waiting in the RX ring\nint scheduled = 0;       // NAPI_STATE_SCHED: on this CPU's poll list?\nint irq_on = 1;          // is the queue's RX interrupt enabled?\n\nint driver_poll(int budget) {            // the driver's poll(napi, budget)\n    int work = 0;\n    while (work < budget && ring > 0) { ring--; work++; }   // clean one descriptor\n    if (work < budget) {                 // ran dry before the budget was used:\n        scheduled = 0;                   //   napi_complete_done()\n        irq_on = 1;                      //   then unmask the interrupt\n    }\n    return work;                         // work == budget means \"poll me again\"\n}\nint main(void) {\n    irq_on = 0; scheduled = 1;           // hard IRQ: mask, napi_schedule()\n    for (int call = 1; scheduled; call++) {\n        int work = driver_poll(WEIGHT);\n        printf(\"poll %d: work %d, %d left, irq %s\\n\", call, work, ring, irq_on ? \"on\" : \"off\");\n    }\n    return 0;\n}\n", note: 'A user-space MODEL of one NAPI instance, not kernel code, with weight 4 instead of 64 so every call can be traced. Watch ring, scheduled and irq_on: the first two polls use their full budget and the interrupt stays off; the third finds only 2 packets, completes and turns the interrupt back on.' },
    internals: [
      '**Driver contract.** The driver side, in outline (a sketch: `clean_rx`, `mask_queue_irq` and `unmask_queue_irq` are made-up helper names; not runnable here):\n```\n/* setup (Linux 6.1) */\nnetif_napi_add(dev, &q->napi, my_poll);\nnapi_enable(&q->napi);\n\n/* hard IRQ handler */\nmask_queue_irq(q);\nnapi_schedule_irqoff(&q->napi);\nreturn IRQ_HANDLED;\n\n/* poll function */\nint my_poll(struct napi_struct *napi, int budget)\n{\n\tint done = clean_rx(q, budget);\n\n\tif (done < budget && napi_complete_done(napi, done))\n\t\tunmask_queue_irq(q);\n\treturn done;\n}\n```',
      '**Register (version note).** Since Linux 6.1, `netif_napi_add(dev, napi, poll)` takes three arguments and always uses NAPI_POLL_WEIGHT. A driver that needs another weight calls `netif_napi_add_weight(dev, napi, poll, weight)`. In 6.0 and earlier, netif_napi_add itself had a fourth weight argument.',
      '**Poll.** In the core (Linux 6.1 `__napi_poll()` in net/core/dev.c) the poll function is called as `n->poll(n, weight)`. If it returns more than weight, the kernel logs once "NAPI poll function ... returned N, exceeding its budget of W".',
      '**Decide.** If the poll returns less than weight, the core assumes the driver completed. If it returns exactly weight, the core still owns the napi and puts it back on the poll list. The comment there says drivers "must not modify the NAPI state if they consume the entire weight".',
    ],
    experiments: [
      'Example 1: weight 4, 10 packets waiting. Polls return 4, 4, 2. Only the third is below the budget, so only then does the driver call napi_complete_done() and unmask the interrupt: one interrupt, three polls.',
      'Example 2: weight 4, exactly 8 packets. Polls return 4 and 4. Both used the full budget, so the napi stays scheduled. A third poll returns 0, which is less than 4, and completes. Finishing on an exact multiple costs one empty poll.',
      'Example 3: weight 64, 20 packets. One poll returns 20, completes and re-enables the interrupt. At low rates NAPI behaves like one interrupt per burst.',
      'In the program, change ring to 8 and check Example 2. The output should show three polls, the last with work 0.',
      'Change the poll loop to `while (work <= budget && ring > 0)` and run it. work becomes 5, more than the budget, which the real kernel reports with "exceeding its budget".',
    ],
    debug: {
      brief: '8 packets wait in the ring and the weight is 4. The driver polls once, turns the interrupt back on and stops; 4 packets are left waiting until some new packet happens to raise an interrupt.',
      code: "// MODEL of a NAPI poll function (see the lesson program). Weight 4.\n#include <stdio.h>\n#define WEIGHT 4\nint ring = 8;\nint scheduled = 0, irq_on = 1;\n\nint driver_poll(int budget) {\n    int work = 0;\n    while (work < budget && ring > 0) { ring--; work++; }\n    if (work <= budget) {                // napi_complete_done() + unmask\n        scheduled = 0;\n        irq_on = 1;\n    }\n    return work;\n}\nint main(void) {\n    irq_on = 0; scheduled = 1;           // hard IRQ: mask, napi_schedule()\n    for (int call = 1; scheduled; call++) {\n        int work = driver_poll(WEIGHT);\n        printf(\"poll %d: work %d, %d left, irq %s\\n\", call, work, ring, irq_on ? \"on\" : \"off\");\n    }\n    printf(\"no more polls: %d packets wait for the next interrupt\\n\", ring);\n    return 0;\n}\n",
      hint: 'Poll 1 returned exactly its budget. Should it have completed?',
      rootCause: 'The completion test is `work <= budget`, so a poll that used its whole budget also completes. Using the whole budget means "there may be more": the napi must stay scheduled. Here it left the poll list with 4 packets in the ring and re-enabled the interrupt, which only fires for a new packet, so the 4 packets wait (latency, or a stall if no more traffic comes). In the kernel it also breaks the rule that a driver must not change NAPI state after consuming its full weight.',
      fix: 'Complete only when the ring ran dry: `if (work < budget)`.',
    },
    quiz: [
      { q: 'A poll function is called with budget 64 and finds 20 packets. What should it do?', options: ['Process 20, call napi_complete_done, re-enable the IRQ, return 20', 'Return 64', 'Wait until 64 packets have arrived', 'Process 20 and return 0'], answer: 0, explain: 'It finished early, so it leaves polling mode and goes back to interrupts. It reports the work it actually did.' },
      { q: 'A poll function returns exactly its budget. What does the core do?', options: ['Keeps the napi scheduled and polls it again later', 'Re-enables the interrupt', 'Removes the napi from the poll list for good', 'Logs "exceeding its budget"'], answer: 0, explain: 'work == budget means more work may be waiting; the core keeps polling without an interrupt.' },
      { q: 'What is NAPI_POLL_WEIGHT in Linux 6.1?', options: ['64', '300', '16', '1000'], answer: 0, explain: '#define NAPI_POLL_WEIGHT 64. 300 is net.core.netdev_budget, a different limit (next lesson); 1000 is netdev_max_backlog.' },
      { q: 'In Linux 6.1, how does a driver register a NAPI context with a weight other than 64?', options: ['netif_napi_add_weight(dev, napi, poll, weight)', 'netif_napi_add(dev, napi, poll, weight)', 'It cannot: the weight is fixed', 'By writing napi->weight before every poll'], answer: 0, explain: 'Since 6.1 netif_napi_add() has no weight argument; netif_napi_add_weight() takes one.' },
    ],
    practical: { task: 'Which function does a poll function call when it finished with fewer packets than its budget, before re-enabling the interrupt?', accept: ['napi_complete_done', 'napi_complete_done()'], hint: 'It says NAPI is complete, and passes the work done.', explain: '`napi_complete_done(napi, work_done)` takes the napi off the poll list; if it returns true the driver unmasks the queue interrupt.' },
  }),
];
