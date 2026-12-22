import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 13, status: 'ready' });

// m13-qdisc split into two one-idea parts: Traffic control -> Queueing discipline.
// Programs are user-space MODELS that the simulator runs. Kernel facts were checked against Linux 6.12
// net/sched/sch_generic.c (pfifo_fast, sch_default_prio2band, default_qdisc_ops) and the Linux 7.0 headers
// (include/uapi/linux/pkt_sched.h TC_PRIO_*, include/net/sch_generic.h). `tc` output is from iproute2 6.1.0
// on the course machine (Ubuntu, Linux 7.0) and differs per machine.
export const parts: Lesson[] = [
  L({
    id: 'm13-qdisc.1', title: 'Traffic control: where outgoing packets wait',
    summary: 'Every transmit queue has a qdisc: a programmable queue whose enqueue and dequeue operations decide which packet the driver gets next. pfifo_fast does it with three priority bands.',
    prerequisites: ['m13-tx', 'm7-queue'],
    intro: [
      'When the driver cannot take packets as fast as the stack produces them, they have to wait somewhere. Linux makes that waiting room programmable. Every transmit queue of a device has a **queueing discipline (qdisc)**: a queue with a policy for which packet leaves next, and when. The subsystem is called **traffic control** (`net/sched/`) and is configured with the `tc` command.',
      'A qdisc offers two main operations. **enqueue** is called by `dev_queue_xmit()` with a new packet: the qdisc stores it, or drops it if it is full. **dequeue** is called from `qdisc_run()` whenever the driver can take more: the qdisc returns the packet it wants sent next, or nothing. **Everything a qdisc does (reordering, delaying, dropping) happens inside these two functions.**',
      'The classic example is **pfifo_fast**: three FIFO **bands** numbered 0, 1 and 2, like three checkout lines where line 0 is always served first. enqueue puts a packet in a band chosen from its priority (`skb->priority`, set from the socket\'s SO_PRIORITY or the IP TOS field). dequeue always takes from the lowest-numbered non-empty band. Interactive packets go to band 0, ordinary ones to band 1, bulk ones to band 2.',
      'On the course machine `tc qdisc show` printed `qdisc fq_codel 0: dev enp1s0 root refcnt 2 limit 10240p flows 1024 quantum 1514 target 5ms interval 100ms memory_limit 32Mb ecn drop_batch 64` for the network card, and `qdisc noqueue 0: dev lo root refcnt 2` for loopback, docker0 and every veth. Virtual devices that can always "transmit" at once need no queue, so they use **noqueue**. Which qdisc a new device gets is set by the sysctl net.core.default_qdisc.',
    ],
    terms: [
      { term: 'Traffic control (tc)', meaning: 'The Linux subsystem (net/sched) and command for queueing, scheduling, shaping and classifying packets.' },
      { term: 'qdisc', meaning: 'Queueing discipline: the queue and policy attached to a device\'s transmit queue.' },
      { term: 'enqueue / dequeue', meaning: 'Accept (or drop) a packet / return the next packet to send.' },
      { term: 'pfifo_fast', meaning: 'A qdisc with three FIFO bands chosen by packet priority; band 0 is always served first.' },
      { term: 'noqueue', meaning: 'No queue at all: packets go straight to the driver (used by virtual devices).' },
      { term: 'net.core.default_qdisc', meaning: 'The sysctl that picks the qdisc new devices get.' },
    ],
    lab: { id: 'm13-txpath', props: { qdisc: 'fq_codel', ringFull: true }, caption: 'The qdisc is where packets wait when the driver queue is stopped. Step with **TX ring full** on and see the packet sit in fq_codel until a completion wakes the queue; then choose **noqueue** to see a device without any qdisc.' },
    program: { code: `#include <stdio.h>

// A user-space MODEL of the pfifo_fast qdisc: enqueue puts a packet in one of
// 3 FIFO bands by its priority; dequeue always serves the lowest non-empty band.
// prio2band is the kernel's sch_default_prio2band table.
const int prio2band[16] = { 1, 2, 2, 2, 1, 2, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1 };
int band[3][8], head[3], tail[3];            // three small FIFOs of packet numbers

void enqueue(int pkt, int priority) {
    int b = prio2band[priority & 15];
    band[b][tail[b]++] = pkt;
    printf("enqueue #%d (priority %d) -> band %d\\n", pkt, priority, b);
}

int dequeue(void) {
    for (int b = 0; b < 3; b++)
        if (head[b] < tail[b]) return band[b][head[b]++];
    return -1;                               // the qdisc is empty
}

int main(void) {
    enqueue(1, 0);                           // TC_PRIO_BESTEFFORT: ordinary traffic
    enqueue(2, 2);                           // TC_PRIO_BULK
    enqueue(3, 6);                           // TC_PRIO_INTERACTIVE
    enqueue(4, 0);
    printf("dequeue order:");
    for (int p = dequeue(); p != -1; p = dequeue()) printf(" #%d", p);
    printf("\\n");
    return 0;
}
`, note: 'A user-space MODEL of pfifo_fast. Step the four enqueue calls and watch each packet land in band[0], band[1] or band[2] according to prio2band. Then step the dequeue loop: #3 (interactive, band 0) leaves first although it arrived third, then band 1 in FIFO order (#1, #4), then the bulk packet #2.' },
    internals: [
      '**pfifo_fast in the kernel.** In Linux 6.12 `net/sched/sch_generic.c`, `pfifo_fast_enqueue()` picks `band = sch_default_prio2band[skb->priority & TC_PRIO_MAX]` with the table `{ 1, 2, 2, 2, 1, 2, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1 }`. `pfifo_fast_dequeue()` loops `for (band = 0; band < PFIFO_FAST_BANDS && !skb; band++)`. The priorities are in `include/uapi/linux/pkt_sched.h`: TC_PRIO_BESTEFFORT 0, FILLER 1, BULK 2, INTERACTIVE_BULK 4, INTERACTIVE 6, CONTROL 7.',
      '**Qdisc types.** The qdisc type is a table of functions, `struct Qdisc_ops` (`include/net/sch_generic.h`): enqueue, dequeue, peek, init, reset, destroy, change, dump. Multi-queue NICs get the `mq` qdisc at the root, with one child qdisc per hardware TX queue, so CPUs sending on different queues do not share one lock. `tc -s qdisc show dev eth0` prints sent bytes and packets, drops, overlimits, requeues and the current backlog.',
      '**The default.** Details (optional): the kernel\'s built-in fallback (`default_qdisc_ops` in sch_generic.c) is pfifo_fast, unless the kernel was configured with another default. On the course machine, Ubuntu\'s `/etc/sysctl.d/10-bufferbloat.conf` sets `net.core.default_qdisc = fq_codel`, and `cat /proc/sys/net/core/default_qdisc` printed `fq_codel`. That setting is machine-specific.',
    ],
    experiments: [
      'Example 1: `enqueue(3, 6)` puts packet #3 in band 0, because `prio2band[6]` is 0 (TC_PRIO_INTERACTIVE). It is dequeued first, although #1 and #2 arrived earlier.',
      'Example 2: `enqueue(1, 0)` and `enqueue(4, 0)` both go to band 1 (`prio2band[0]` is 1). Within a band the order is FIFO, so #1 leaves before #4.',
      'Example 3: `enqueue(2, 2)` puts the bulk packet in band 2. It leaves only when bands 0 and 1 are empty, so it is last.',
      'Add `enqueue(5, 7)` (TC_PRIO_CONTROL) at the end of the enqueue calls. Where does #5 appear in the dequeue order?',
      'On a Linux machine run `tc -s qdisc show` and find which devices use noqueue.',
    ],
    debug: {
      brief: 'Interactive traffic (priority 6) should leave before a bulk download, but the SSH keystroke #3 is sent last. Run it.',
      code: `#include <stdio.h>

// MODEL of pfifo_fast (see the lesson program). Interactive traffic (priority 6)
// should leave first, but an SSH packet waits behind a bulk download.
const int prio2band[16] = { 1, 2, 2, 2, 1, 2, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1 };
int band[3][8], head[3], tail[3];

void enqueue(int pkt, int priority) {
    int b = prio2band[priority & 15];
    band[b][tail[b]++] = pkt;
}

int dequeue(void) {
    for (int b = 2; b >= 0; b--)
        if (head[b] < tail[b]) return band[b][head[b]++];
    return -1;
}

int main(void) {
    enqueue(1, 2);                           // bulk download
    enqueue(2, 2);
    enqueue(3, 6);                           // interactive (SSH keystroke)
    printf("dequeue order:");
    for (int p = dequeue(); p != -1; p = dequeue()) printf(" #%d", p);
    printf("\\n");
    return 0;
}
`,
      hint: 'In which order does dequeue look at the bands?',
      rootCause: 'enqueue puts #3 in band 0 correctly, but dequeue scans from band 2 down to band 0, so it serves the bulk band first. pfifo_fast serves the lowest-numbered non-empty band first.',
      fix: 'Scan upwards: `for (int b = 0; b < 3; b++)`.',
    },
    quiz: [
      { q: 'Which qdisc did the course machine use on lo, docker0 and the veths?', options: ['noqueue', 'fq_codel', 'pfifo_fast', 'tbf'], answer: 0, explain: '`qdisc noqueue 0: dev lo root refcnt 2`, and the same for docker0 and each veth.' },
      { q: 'Which qdisc operation does qdisc_run() call to get the next packet for the driver?', options: ['dequeue', 'enqueue', 'init', 'dump'], answer: 0, explain: 'dev_queue_xmit() calls enqueue; qdisc_run() calls dequeue and hands the packets to the driver.' },
      { q: 'In pfifo_fast, bands 1 and 2 hold packets and band 0 is empty. Which band is served next?', options: ['Band 1', 'Band 2', 'Band 0', 'They alternate'], answer: 0, explain: 'dequeue takes from the lowest-numbered non-empty band.' },
      { q: 'A packet has priority TC_PRIO_BESTEFFORT (0). Which pfifo_fast band does it go to?', options: ['1', '0', '2', '3'], answer: 0, explain: 'sch_default_prio2band[0] is 1: ordinary traffic goes to the middle band.' },
    ],
    practical: { task: 'Which sysctl selects the qdisc given to new network devices? (full name with dots)', accept: ['net.core.default_qdisc', 'default_qdisc', '/proc/sys/net/core/default_qdisc'], hint: 'It is under net.core.', explain: '`net.core.default_qdisc` (fq_codel on the course machine).' },
  }),

  L({
    id: 'm13-qdisc.2', title: 'Queueing disciplines: fair queueing and shaping',
    summary: 'Different qdiscs apply different policies. fq_codel shares the link fairly and keeps queues short, classful qdiscs split traffic into classes, and tbf shapes traffic to a rate with a token bucket.',
    prerequisites: ['m13-qdisc.1'],
    intro: [
      'pfifo_fast decides only the order. Other qdiscs also decide **when** a packet may leave, or whether it should be dropped early. A **classless qdisc** applies one policy to all packets: `pfifo` (a plain FIFO), `fq_codel` (a queue per flow, served in turn, with the CoDel algorithm dropping packets that waited too long), `fq` (per-flow pacing for TCP servers) and `tbf` (a shaper). Dropping or ECN-marking early to keep queues short, as fq_codel does, is called **AQM**.',
      'A **classful qdisc** such as `htb` or `prio` contains **classes**, each with its own child qdisc, and **filters** (`tc filter`) choose the class for each packet. Qdiscs and classes are named by a **handle** written major:minor, such as 1: or 1:10.',
      '**Shaping** holds traffic to a rate. The classic tool is the **token bucket**. Tokens (permission to send bytes) drip into a bucket at the configured **rate**, up to the bucket size, the **burst**. A packet may leave only if the bucket holds at least its length in tokens, which are then spent. An idle link fills its bucket and may send a short burst; a busy link is held to the rate. `tc qdisc add dev eth0 root tbf rate 1mbit burst 32kbit latency 50ms` configures the real one.',
      '**Shaping vs policing**: shaping needs a queue to delay packets in, so it works on outgoing traffic. Incoming packets have already arrived. They can only be **policed** (dropped above a rate) or redirected.',
    ],
    terms: [
      { term: 'Classless / classful qdisc', meaning: 'One policy for all packets / a tree of classes with child qdiscs and filters.' },
      { term: 'fq_codel', meaning: 'Fair queueing with a queue per flow plus CoDel active queue management.' },
      { term: 'Token bucket', meaning: 'Shaping algorithm: tokens arrive at the rate, are capped at the burst size, and each byte sent spends one token.' },
      { term: 'Shaping vs policing', meaning: 'Shaping delays packets to fit a rate (needs a queue); policing drops packets that exceed it.' },
      { term: 'AQM', meaning: 'Active Queue Management: dropping or ECN-marking early to keep queues short (CoDel, PIE).' },
      { term: 'Handle', meaning: 'A qdisc or class id written major:minor, such as 1: or 1:10.' },
    ],
    program: { code: `#include <stdio.h>

// A user-space MODEL of a token bucket shaper (the idea behind the tbf qdisc),
// not kernel code. Tokens are bytes of permission; they arrive at RATE per
// tick, up to BURST. A packet may leave only when the bucket holds at least
// its length; otherwise it waits in the queue (it is not dropped here).
#define RATE  500            // bytes of tokens added per tick
#define BURST 1500           // bucket size in bytes
#define N 6

int len[N]     = {1000, 1000, 1000, 400, 1500, 200};  // packet sizes in bytes
int arrives[N] = {0, 0, 0, 1, 1, 6};                  // tick at which each is enqueued

int main(void) {
    int tokens = BURST;      // the bucket starts full: an idle link may burst
    int next = 0;            // first packet that has not been sent yet
    for (int tick = 0; tick <= 8 && next < N; tick++) {
        if (tick > 0) {
            tokens += RATE;
            if (tokens > BURST) tokens = BURST;
        }
        printf("tick %d: tokens %4d |", tick, tokens);
        // dequeue in FIFO order while the head packet has arrived and fits
        while (next < N && arrives[next] <= tick && tokens >= len[next]) {
            tokens -= len[next];
            printf(" sent #%d (%d B)", next, len[next]);
            next++;
        }
        int waiting = 0;
        for (int i = next; i < N; i++)
            if (arrives[i] <= tick) waiting++;
        printf(" | %d waiting\\n", waiting);
    }
    return 0;
}
`, note: 'A user-space MODEL of a token bucket, stepped tick by tick: 500 bytes of tokens per tick, a 1500-byte bucket, six packets arriving at ticks 0, 1 and 6. Watch tokens fall when a packet leaves, and packets wait when the head packet does not fit. At tick 7 the bucket is full again and the 1500-byte packet #4 leaves.' },
    internals: [
      '**tbf.** tbf in the kernel (`net/sched/sch_tbf.c`) keeps tokens as time (nanoseconds of transmission at the configured rate) rather than bytes. It refills them from the clock at dequeue time and sets a watchdog timer to wake up when the head packet will fit. A packet longer than the bucket can never fit, so tbf drops it at enqueue (or segments it, if it is a GSO packet). qdiscs count `qdisc_pkt_len()`, which includes the Ethernet header: a full-size frame is 1514 bytes, not 1500.',
      '**fq_codel.** fq_codel (`sch_fq_codel.c`) hashes each packet\'s flow into one of `flows` queues (1024 on the course machine) and serves them in turn by a byte quantum (1514: one full frame per turn). In each queue it applies CoDel: when packets have waited longer than `target` (5 ms) for at least `interval` (100 ms), it drops (or ECN-marks) them at increasing frequency until the delay falls.',
      '**Ingress.** Details (optional): ingress has no queue. The `ingress` or `clsact` qdisc provides a hook in `__netif_receive_skb_core()` where filters and actions run. `act_police` drops excess traffic, `act_mirred` redirects or mirrors to another device, and `act_sample` samples packets to psample.',
    ],
    experiments: [
      'Example 1: at tick 0 the bucket is full (1500). #0 (1000 B) leaves and 500 tokens remain. That is not enough for #1, so #1 and #2 wait: `2 waiting`.',
      'Example 2: at tick 1 the bucket refills to 1000 and #1 leaves, leaving 0. At tick 2 it holds only 500 and the head packet #2 needs 1000, so nothing leaves (`| |`). The queue is FIFO: the small #3 (400 B) waits behind #2, although it would fit.',

      'Example 3: tokens are capped at BURST. At tick 7 the bucket would hold 1100 + 500 = 1600 but is clamped to 1500, exactly enough for the 1500-byte #4.',
      'Set BURST to 3000 and predict which packets leave at tick 0.',
      'Set RATE to 1500: does any packet wait more than one tick?',
    ],
    debug: {
      brief: 'A shaper configured for "1000 bytes per tick with a 1000-byte burst" drops every full-size packet, although the average rate is well below the limit. Run it.',
      code: `#include <stdio.h>

// MODEL of a token bucket (see the lesson program), configured for "1000 bytes
// per tick with a 1000-byte burst". Like the tbf qdisc, a packet bigger than
// the whole bucket can never be sent, so it is dropped at enqueue.
#define RATE  1000
#define BURST 1000
#define N 4

int len[N] = {600, 1500, 400, 1500};    // full-size Ethernet payloads are 1500 bytes

int main(void) {
    int tokens = BURST, sent = 0, dropped = 0;
    for (int i = 0; i < N; i++) {
        if (len[i] > BURST) {
            printf("packet %d (%d B): larger than the bucket, dropped\\n", i, len[i]);
            dropped++;
            continue;
        }
        while (tokens < len[i]) {
            tokens += RATE;
            if (tokens > BURST) tokens = BURST;
        }
        tokens -= len[i];
        printf("packet %d (%d B): sent\\n", i, len[i]);
        sent++;
    }
    printf("sent %d, dropped %d\\n", sent, dropped);
    return 0;
}
`,
      hint: 'What is the largest packet that can ever fit in the bucket?',
      rootCause: 'The bucket never holds more than BURST = 1000 tokens, so a 1500-byte packet can never be sent. The real tbf drops such packets at enqueue too. The rate is a long-term average; the burst must be at least the largest packet (for tc, at least the MTU plus the link-layer header, and in practice larger).',
      fix: 'Make the burst at least one maximum packet: `#define BURST 1514` or more (for tc, for example `burst 10kb`, depending on the rate).',
    },
    quiz: [
      { q: 'Token bucket: rate 500 B/tick, burst 1500 B, bucket full, three 1000-byte packets arrive at tick 0. How many leave at tick 0?', options: ['1', '0', '2', '3'], answer: 0, explain: '1500 tokens pay for one 1000-byte packet; 500 remain, not enough for the second.' },
      { q: 'Why can received traffic not be shaped by a qdisc on the receiving host?', options: ['It has already arrived: there is no queue to delay it in, so it can only be policed or redirected', 'It can, with fq_codel', 'Because NAPI disables qdiscs', 'tc has no ingress support'], answer: 0, explain: 'The ingress/clsact hook runs filters and actions such as police and mirred, not queueing.' },
      { q: 'Which kind of qdisc uses filters to send packets to classes, each with its own child qdisc?', options: ['Classful, such as htb', 'Classless, such as fq_codel', 'noqueue', 'pfifo'], answer: 0, explain: 'Classful qdiscs (htb, prio, …) hold classes; tc filter picks the class.' },
      { q: 'In fq_codel, what makes CoDel start dropping packets in a flow queue?', options: ['Packets have waited longer than target (5 ms) for at least interval (100 ms)', 'The queue holds more than 1024 packets', 'A packet is larger than 1514 bytes', 'The flow is UDP'], answer: 0, explain: 'CoDel watches queueing delay, not queue length: above target for a whole interval, it starts dropping or ECN-marking.' },
    ],
    practical: { task: 'Which tc qdisc implements a token-bucket shaper (its short name)?', accept: ['tbf'], hint: 'Three letters: token bucket filter.', explain: '`tbf`, the token bucket filter: `tc qdisc add dev eth0 root tbf rate 1mbit burst 32kbit latency 50ms`.' },
  }),
];
