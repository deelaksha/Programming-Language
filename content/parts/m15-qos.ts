import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 15, status: 'ready' });

// m15-qos split into 4 one-idea lessons: the shared buffer, the egress queue, the scheduler, and the QoS
// configuration that ties them together. Every program is a user-space MODEL and runs in the simulator.
// SONiC table and field names (DSCP_TO_TC_MAP, TC_TO_QUEUE_MAP, SCHEDULER, QUEUE, PORT_QOS_MAP,
// BUFFER_POOL, BUFFER_PROFILE, dynamic_th) and the default values were checked against upstream
// sonic-net/sonic-buildimage (files/build_templates/qos_config.j2, sonic-yang-models) and
// sonic-net/sonic-swss (orchagent/qosorch.cpp, bufferorch.cpp); SAI names against opencomputeproject/SAI
// (saibuffer.h, saischeduler.h, saiqosmap.h).
export const parts: Lesson[] = [
  L({
    id: 'm15-qos.1', title: 'Buffer',
    summary: 'A switch keeps waiting packets in one shared buffer pool. A dynamic threshold decides how much of the free space each queue may take.',
    prerequisites: ['m15-pipelines', 'm7-queue'],
    intro: [
      "When two input ports send to one output port at full speed, the output can carry only half of it, and the rest must wait. Waiting packets are kept in the switch's **packet buffer**, a block of fast on-chip memory. It is small compared with the traffic, so most switch chips do not give each port a fixed slice. Ports and queues draw from a **shared pool**, counted in fixed-size units. Each **cell** holds part of a packet, and a packet takes as many cells as it needs.",
      "To stop one busy queue from taking the whole pool, each queue gets a limit that moves with the free space: a **dynamic threshold (alpha)**. **A queue may take one more cell only while used < alpha × free**, where free is what is left in the pool and alpha is a configured factor. With alpha = 1 and only one queue busy, the queue stops at half the pool (used = free). When a second queue gets busy, free shrinks, so both limits shrink and the space is shared. A packet that does not fit is dropped.",
      "Each cell is counted twice: once on the ingress side (against the input port and its priority group) and once on the egress side (against the output port and queue). That is **ingress / egress accounting**. Pools can be ingress pools or egress pools, and a packet is admitted only if both sides allow it.",
      "Some traffic must not be dropped (for example RDMA storage traffic). For it, the ingress side can send **PFC** pause frames (IEEE 802.1Qbb) to the sender when a priority group passes a threshold (often called **XOFF**). Data already on the wire still arrives after the pause is sent, so extra space called **headroom** is kept for it.",
    ],
    terms: [
      { term: 'Packet buffer', meaning: 'On-chip memory where packets wait until their output port can send them.' },
      { term: 'Cell', meaning: 'The fixed-size unit the buffer is counted in; a packet uses as many cells as it needs.' },
      { term: 'Shared pool', meaning: 'Buffer space that any port or queue may use, up to its threshold.' },
      { term: 'Dynamic threshold (alpha)', meaning: 'A per-queue limit of alpha × (free space in the pool). It shrinks as the pool fills.' },
      { term: 'Ingress / egress accounting', meaning: 'Counting each cell against the input port and priority group, and against the output port and queue.' },
      { term: 'PFC', meaning: 'Priority flow control (IEEE 802.1Qbb): a pause frame that stops the sender for one priority instead of dropping.' },
      { term: 'Headroom', meaning: 'Buffer kept for data already in flight after a PFC pause is sent.' },
    ],
    program: { code: `#include <stdio.h>

// A user-space model of a shared buffer pool with a dynamic threshold.
// A queue may take one more cell only while its usage is below alpha x (free cells in the pool).
#define POOL 120
int used[2], dropped[2];

int free_cells(void) { return POOL - used[0] - used[1]; }

void arrive(int q, int n, int alpha) {
    for (int i = 0; i < n; i++) {
        if (used[q] < alpha * free_cells()) used[q]++;
        else dropped[q]++;
    }
    printf("q%d: +%d cells -> used %d, dropped %d, pool free %d\\n", q, n, used[q], dropped[q], free_cells());
}

int main(void) {
    arrive(0, 100, 1);   // a burst to q0 while q1 is idle
    arrive(1, 100, 1);   // now q1 bursts too
    arrive(0, 10, 1);    // q0 is above its new, lower limit
    return 0;
}
`, note: 'A MODEL with a 120-cell pool, two queues, alpha = 1 and no departures. Watch q0 stop at 60 cells (half the pool), q1 stop at 30 when it arrives later, and q0\'s next 10 cells all dropped: with only 30 cells free, q0\'s limit has fallen to 30 and it already holds 60.' },
    internals: [
      "**Split.** A real buffer is split into three kinds of space: a small **reserved** (guaranteed) amount per port and queue, the **shared** pool governed by the thresholds, and headroom for lossless priority groups.",
      "**Admit.** The dynamic threshold is cheap in hardware: one multiply-and-compare per cell against the pool's free counter.",
      "**Configure.** In SAI, pools are buffer pool objects with a type (SAI_BUFFER_POOL_TYPE_INGRESS or SAI_BUFFER_POOL_TYPE_EGRESS) and a threshold mode (SAI_BUFFER_POOL_THRESHOLD_MODE_STATIC or _DYNAMIC). A buffer profile sets SAI_BUFFER_PROFILE_ATTR_SHARED_DYNAMIC_TH, documented as \"the threshold is set to the 2^n of available buffer of the pool\": the configured number n gives alpha = 2^n. SONiC configures these from its CONFIG_DB tables BUFFER_POOL (fields type, mode, size) and BUFFER_PROFILE (pool, size, dynamic_th or static_th, xon, xoff), and attaches profiles to priority groups and queues with BUFFER_PG and BUFFER_QUEUE.",
      "**Trade-off.** Details (optional): alpha sets the trade-off. With N equally busy queues each settles at alpha × B / (1 + N × alpha) of a pool of B cells. A small alpha always keeps some space free for a new burst; a large alpha lets a single queue use nearly everything.",
    ],
    experiments: [
      'Example 1: alpha = 1, pool 120, only q0 receives. Its 61st cell would need 60 < 120 - 60, which is false, so q0 stops at 60 and the other 40 cells of the burst are dropped. Half the pool stays free for other queues.',
      'Example 2: q1 then bursts. Free space is 60 - used[1], so q1 stops when used[1] = 30. Now q0\'s limit is 1 × 30, below the 60 it holds, so it accepts nothing new until it drains. If both stay busy while sending, each settles at 40 cells (used = 120 - 2 × used).',
      'Example 3: change the first call to arrive(0, 100, 2). q0 may grow while used < 2 × (120 - used), so it stops at 80. In SONiC that is dynamic_th = 1, since alpha = 2^1.',
    ],
    debug: {
      brief: 'In this buffer model one queue gets a long burst and then a second queue receives only 10 packets, yet all 10 are dropped. Step it.',
      code: `#include <stdio.h>

// Shared pool of 120 cells. Each queue has a fixed (static) limit of 120 cells.
#define POOL 120
#define LIMIT 120
int used[2], dropped[2];

void arrive(int q, int n) {
    for (int i = 0; i < n; i++) {
        if (used[q] < LIMIT && used[0] + used[1] < POOL) used[q]++;
        else dropped[q]++;
    }
}

int main(void) {
    arrive(0, 200);                 // a long burst to q0
    arrive(1, 10);                  // a few packets for q1
    printf("q0 used %d dropped %d; q1 used %d dropped %d\\n", used[0], dropped[0], used[1], dropped[1]);
    return 0;
}
`,
      hint: 'How much of the pool may q0 take before anything stops it?',
      rootCause: 'The per-queue limit is a fixed 120 cells, the size of the whole pool, so q0 alone fills all 120 cells. When q1\'s packets arrive the pool is full, and every one of them is dropped although q1 was idle until then.',
      fix: 'Use a dynamic threshold: admit while used[q] < alpha * (POOL - used[0] - used[1]). With alpha = 1, q0 stops at 60 and q1 can take its 10 cells (or use a much smaller static limit).',
    },
    quiz: [
      { q: 'A 120-cell pool is empty and alpha = 1. One queue receives a long burst and nothing leaves. How many cells does it get?', options: ['60', '120', '30', '40'], answer: 0, explain: 'It grows while used < 120 - used, so it stops at used = 60.' },
      { q: 'Same pool and alpha. Two queues stay busy for a long time while also sending. Where does each settle?', options: ['40 cells', '60 cells', '30 cells', '120 cells'], answer: 0, explain: 'Each is limited to the free space: used = 120 - 2 × used, so used = 40, and 40 cells stay free.' },
      { q: 'Why does a PFC-enabled priority group need headroom?', options: ['Data already on the wire keeps arriving after the pause frame is sent', 'Pause frames are stored in the buffer', 'Headroom makes the scheduler faster', 'PFC needs a buffer per VLAN'], answer: 0, explain: 'The sender stops only after it receives the pause; until then the link keeps delivering, and that data must not be dropped.' },
      { q: 'In SONiC\'s BUFFER_PROFILE table, dynamic_th is n and alpha = 2^n. What alpha does dynamic_th = 0 give?', options: ['1', '0', '2', '0.5'], answer: 0, explain: '2^0 = 1: a busy queue alone can take half of the free pool.' },
    ],
    practical: { task: 'Pool 120 cells, alpha = 2, only q0 receives a long burst and nothing leaves. How many cells does q0 end up using?', accept: ['80', '80 cells'], hint: 'Solve used = 2 × (120 - used).', explain: 'q0 grows while used < 2 × (120 - used), that is while 3 × used < 240, so it stops at 80.' },
  }),

  L({
    id: 'm15-qos.2', title: 'Queue',
    summary: 'Each output port has several egress queues. A configured map turns the packet\'s DSCP or PCP into a traffic class, and a second map turns the traffic class into a queue.',
    prerequisites: ['m15-qos.1'],
    intro: [
      "An output port does not keep one line of waiting packets but several, like checkout lanes. Each **egress queue** is a first-in, first-out list in the shared buffer, and eight queues per port is common. Packets in different queues can be treated differently: sent first, given a share of the bandwidth, or allowed to be dropped.",
      "The queue is chosen at ingress in two steps. First the packet gets an internal **traffic class (TC)**, usually from its marking: the 6-bit **DSCP** field of the IP header (RFC 2474) or the 3-bit **PCP** priority of the VLAN tag (IEEE 802.1Q). Then a second map turns the TC into a queue number for the output port. **Both maps are configuration, not fixed rules.**",
      "Each queue has a limit. A packet that arrives at a full queue is dropped: a **tail drop**. **WRED / ECN** act earlier. WRED drops a growing share of arrivals as the queue gets longer, and ECN (RFC 3168) marks them instead, so TCP senders slow down before anything is lost.",
    ],
    terms: [
      { term: 'Egress queue', meaning: 'A FIFO of packets waiting for one output port; a port has several (commonly 8).' },
      { term: 'Traffic class (TC)', meaning: 'An internal class picked at ingress that selects the egress queue.' },
      { term: 'DSCP', meaning: 'Differentiated services code point: the upper 6 bits of the IPv4 TOS / IPv6 traffic class byte (RFC 2474). 46 is EF, expedited forwarding (RFC 3246).' },
      { term: 'PCP', meaning: 'Priority code point: 3 bits in the 802.1Q VLAN tag, values 0 to 7.' },
      { term: 'Tail drop', meaning: 'Dropping a packet that arrives when its queue is full.' },
      { term: 'WRED / ECN', meaning: 'Dropping (WRED) or marking (ECN) some packets early as a queue grows, so senders slow down.' },
    ],
    program: { code: `#include <stdio.h>

// A user-space model of egress queue selection: DSCP -> traffic class -> queue.
// The DSCP entries copy SONiC's default DSCP_TO_TC_MAP; every other DSCP maps to TC 1.
int dscp_to_tc(int dscp) {
    switch (dscp) {
    case 3: return 3;  case 4: return 4;  case 5: return 2;
    case 8: return 0;  case 46: return 5; case 48: return 6;
    default: return 1;
    }
}
int tc_to_queue[8] = {0, 1, 2, 3, 4, 5, 6, 7};
#define LIMIT 2                            // packets per queue in this model
int depth[8];

int main(void) {
    int pkts[7] = {0, 46, 48, 0, 46, 0, 8};
    for (int i = 0; i < 7; i++) {
        int tc = dscp_to_tc(pkts[i]), q = tc_to_queue[tc];
        if (depth[q] == LIMIT) printf("dscp %2d -> tc %d -> queue %d: full, tail drop\\n", pkts[i], tc, q);
        else printf("dscp %2d -> tc %d -> queue %d (depth %d)\\n", pkts[i], tc, q, ++depth[q]);
    }
    return 0;
}
`, note: 'A MODEL: seven packets arrive and nothing leaves; each queue holds 2. Watch DSCP 0 (unmarked traffic) land in TC 1 and queue 1, as SONiC\'s default map does, DSCP 46 go to queue 5, and the third DSCP 0 packet find queue 1 full and be tail-dropped.' },
    internals: [
      "**Parse.** In the IPv4 header the second byte (the old TOS byte) holds DSCP in its upper 6 bits and ECN in its lower 2 bits, so DSCP = byte >> 2. In IPv6 the same 8 bits are the traffic class field.",
      "**Classify.** The parser extracts them, and a small lookup table in the ingress pipeline turns them into a TC. The TC travels with the packet as metadata until the egress queue is chosen.",
      "**SAI.** The maps are QoS map objects of type SAI_QOS_MAP_TYPE_DSCP_TO_TC, SAI_QOS_MAP_TYPE_DOT1P_TO_TC (PCP) and SAI_QOS_MAP_TYPE_TC_TO_QUEUE, bound to a port with SAI_PORT_ATTR_QOS_DSCP_TO_TC_MAP and SAI_PORT_ATTR_QOS_TC_TO_QUEUE_MAP. SAI_PORT_ATTR_QOS_NUMBER_OF_QUEUES reports how many queues a port has.",
      "**SONiC defaults.** The default template in upstream SONiC (files/build_templates/qos_config.j2 in sonic-buildimage; platforms can override it) maps DSCP 8 to TC 0, DSCP 46 to TC 5, DSCP 48 to TC 6, DSCP 3, 4 and 5 to TC 3, 4 and 2, and every other value, including 0, to TC 1. Its TC_TO_QUEUE_MAP is the identity: TC n uses queue n.",
    ],
    experiments: [
      'Example 1: an IPv4 packet whose TOS byte is 0xB8 has DSCP 0xB8 >> 2 = 46 and ECN bits 00. With the default map it gets TC 5 and goes to queue 5.',
      'Example 2: three unmarked packets (DSCP 0) arrive. Each gets TC 1 and queue 1. Queue 1 holds two, so the third is tail-dropped. Packets in queue 5 are not affected: every queue has its own limit.',
      'Example 3: change tc_to_queue[5] to 1. DSCP 46 still gets TC 5, but now shares queue 1 with unmarked traffic. The first DSCP 46 packet takes queue 1\'s last place, and the second one is tail-dropped along with the later unmarked packets. The TC is only a label; the second map decides the queue.',
    ],
    debug: {
      brief: 'Voice traffic (DSCP 46) is supposed to use queue 5, but the port counters show it in queue 1 together with bulk traffic. Run the model.',
      code: `#include <stdio.h>

int dscp_to_tc(int dscp) {
    if (dscp == 46) return 5;
    if (dscp == 48) return 6;
    if (dscp == 8) return 0;
    return 1;
}
int tc_to_queue[8] = {0, 1, 2, 3, 4, 1, 6, 7};

int main(void) {
    int dscp[3] = {0, 46, 48};
    for (int i = 0; i < 3; i++) {
        int tc = dscp_to_tc(dscp[i]);
        printf("dscp %2d -> tc %d -> queue %d\\n", dscp[i], tc, tc_to_queue[tc]);
    }
    return 0;
}
`,
      hint: 'The DSCP map is right. Which entry of the second map does TC 5 use?',
      rootCause: 'tc_to_queue[5] is 1, so traffic class 5 is sent to queue 1, the same queue as unmarked traffic. The packet is classified correctly but queued with everything else.',
      fix: 'Set tc_to_queue[5] = 5 (in SONiC, the "5": "5" entry of the TC_TO_QUEUE_MAP the port uses).',
    },
    quiz: [
      { q: 'With SONiC\'s default DSCP_TO_TC_MAP, which traffic class does an unmarked packet (DSCP 0) get?', options: ['1', '0', '5', '7'], answer: 0, explain: 'The default template maps DSCP 0 (and every value it does not list) to TC 1; DSCP 8 is the one that maps to TC 0.' },
      { q: 'An IPv4 TOS byte is 0x28. What is its DSCP?', options: ['10', '40', '5', '2'], answer: 0, explain: '0x28 = 40; DSCP is the upper 6 bits: 40 >> 2 = 10.' },
      { q: 'A packet arrives at an egress queue that is full, with no WRED configured. What happens?', options: ['It is tail-dropped', 'It waits at the input port', 'It is moved to the next queue', 'The oldest packet is dropped instead'], answer: 0, explain: 'Tail drop discards the arriving packet.' },
      { q: 'How many different priorities can the PCP field of a VLAN tag carry?', options: ['8', '64', '4', '16'], answer: 0, explain: 'PCP is 3 bits: values 0 to 7, one reason 8 queues per port is common.' },
    ],
    practical: { task: 'DSCP is a 6-bit field. How many different DSCP values are there?', accept: ['64'], hint: '2 to the power of the number of bits.', explain: '2^6 = 64 values, 0 to 63.' },
  }),

  L({
    id: 'm15-qos.3', title: 'Scheduler',
    summary: 'The scheduler picks which queue sends next. Strict priority always serves the highest non-empty queue, WRR shares by packets and DWRR shares by bytes.',
    prerequisites: ['m15-qos.2'],
    intro: [
      "When several queues of a port hold packets, the **scheduler** chooses which one sends next. Three algorithms are standard.",
      "**Strict priority (SP)** always serves the highest-priority non-empty queue, like an ambulance lane. Urgent, low-volume traffic (control protocols, voice) waits the least. But if a high queue never empties, the lower queues are never served. That is **starvation**.",
      "**Weighted round robin (WRR)** visits the queues in turn and lets each send up to its **weight** in packets per round. **WRR is fair in packets, not in bytes**: a queue of 1500-byte packets gets far more bandwidth than a queue of 100-byte packets with the same weight. **Deficit weighted round robin (DWRR)** fixes this. On each visit a queue earns a byte credit, its **deficit counter**, of quantum × weight, and it sends while its head packet fits in the credit. Unused credit is kept for the next round; a queue that becomes empty loses it.",
    ],
    terms: [
      { term: 'Scheduler', meaning: 'The logic that picks which queue of a port sends the next packet.' },
      { term: 'Strict priority (SP)', meaning: 'Always serve the highest non-empty queue.' },
      { term: 'Starvation', meaning: 'A queue that is never served because higher-priority traffic never stops.' },
      { term: 'WRR', meaning: 'Weighted round robin: each queue sends up to weight packets per round.' },
      { term: 'DWRR', meaning: 'Deficit weighted round robin: each queue earns quantum × weight bytes per round and sends while the head packet fits.' },
      { term: 'Deficit counter', meaning: 'A DWRR queue\'s unused byte credit, carried to the next round while the queue is not empty.' },
    ],
    program: { code: `#include <stdio.h>

// A user-space model of DWRR on one port: each visit adds QUANTUM x weight bytes of credit,
// and a queue sends while its head packet fits. A queue that empties loses its credit.
#define QUANTUM 1500
int size[2] = {1000, 300}, left[2] = {4, 10};    // packet size and packet count per queue
int weight[2] = {1, 1}, deficit[2], sent[2];

int main(void) {
    for (int round = 1; left[0] > 0 || left[1] > 0; round++) {
        for (int i = 0; i < 2; i++) {
            if (left[i] == 0) continue;                // empty queue: skipped
            deficit[i] += QUANTUM * weight[i];
            while (left[i] > 0 && size[i] <= deficit[i]) {
                deficit[i] -= size[i]; sent[i] += size[i]; left[i]--;
            }
            if (left[i] == 0) deficit[i] = 0;
            printf("round %d: q%d has sent %d bytes, deficit %d\\n", round, i, sent[i], deficit[i]);
        }
    }
    return 0;
}
`, note: 'A MODEL with two queues of equal weight: q0 holds four 1000-byte packets, q1 ten 300-byte ones. Watch q0 keep 500 bytes of credit after round 1 and spend it in round 2 (two packets), both queues reach 3000 bytes after round 2 although q1 sent five times as many packets, and q1 being skipped once it is empty.' },
    internals: [
      "**Hierarchy.** Hardware schedulers are usually **hierarchical**: queues feed scheduler groups, which feed the port. Each node can be strict or weighted and can have a **shaper** that caps its rate. A common arrangement is one or two strict-priority queues for control traffic on top of DWRR among the rest. A shaper on the strict queue keeps it from starving the others.",
      "**SAI.** A scheduler object has SAI_SCHEDULER_ATTR_SCHEDULING_TYPE (SAI_SCHEDULING_TYPE_STRICT, SAI_SCHEDULING_TYPE_WRR or SAI_SCHEDULING_TYPE_DWRR) and SAI_SCHEDULER_ATTR_SCHEDULING_WEIGHT, which saischeduler.h documents as valid for DWRR, range 1 to 255.",
      "**Keep credit.** Keeping unused credit means a queue whose head packet is larger than one quantum still gets to send within a few rounds. Big packets are delayed, not starved.",
      "**Clear credit.** Clearing the credit of an empty queue means an idle queue cannot save up credit and later send a large burst at once.",
    ],
    experiments: [
      'Example 1: strict priority with q3 (high) and q0 (low). While q3 has a packet, q3 sends; q0 sends only when q3 is empty. If q3 is never empty, q0 starves.',
      'Example 2: WRR, weights 1 and 1. q0 holds 1500-byte packets, q1 100-byte packets, both always busy. Each round sends one packet from each, so q1 gets 100 / 1600, about 6% of the bytes. DWRR with the same weights gives each 50%.',
      'Example 3: set weight = {1, 2} in the program. q1 earns 3000 bytes per visit and sends ten 300-byte packets in round 1 (3000 bytes) while q0 sends 1000. Over a long busy period q1 gets twice q0\'s bytes.',
    ],
    debug: {
      brief: 'In a DWRR model, a queue that was idle for a while suddenly sends 16 500 bytes in one round while the other queue sends 1 500. Step it.',
      code: `#include <stdio.h>

// DWRR with two queues, quantum 1500, equal weights. q1 is sometimes empty.
int deficit[2];

int serve(int i, int *queue_bytes, int pkt) {
    int sent = 0;
    deficit[i] += 1500;
    while (*queue_bytes >= pkt && deficit[i] >= pkt) {
        deficit[i] -= pkt; *queue_bytes -= pkt; sent += pkt;
    }
    return sent;                     // note: deficit is kept even if the queue is now empty
}

int main(void) {
    int q0 = 1000000, q1 = 0;
    for (int round = 1; round <= 10; round++) {   // q1 idle: it still collects credit
        serve(0, &q0, 1500);
        serve(1, &q1, 100);
    }
    q1 = 100000;                                    // q1 wakes up with a lot of traffic
    int s0 = serve(0, &q0, 1500);
    int s1 = serve(1, &q1, 100);
    printf("next round: q0 sent %d bytes, q1 sent %d bytes\\n", s0, s1);
    return 0;
}
`,
      hint: 'What happens to an empty queue\'s deficit counter every round?',
      rootCause: 'serve() adds the quantum even when the queue is empty and never resets the deficit, so the idle queue collects 10 rounds of credit (15 000 bytes) and spends it, plus this round\'s 1500, all at once when traffic arrives. That burst breaks the fairness DWRR is meant to give.',
      fix: 'Skip empty queues and set deficit[i] = 0 when a queue becomes empty, as standard DWRR does.',
    },
    quiz: [
      { q: 'Strict priority, queues 3 (high) and 0 (low). Queue 3 always has packets. What does queue 0 get?', options: ['Nothing: it starves', 'Half of the port', 'One packet per round', 'Whatever is left after its weight'], answer: 0, explain: 'SP serves the highest non-empty queue; a busy high queue starves the low ones. Shapers or DWRR prevent this.' },
      { q: 'WRR with equal weights: q0 has 1500-byte packets, q1 has 100-byte packets, both always busy. What byte share does q1 get?', options: ['About 6%', 'About 50%', 'About 94%', '0%'], answer: 0, explain: 'One packet each per round: 100 / 1600 ≈ 6% of the bytes. DWRR fixes this.' },
      { q: 'DWRR, quantum 1500, weight 1. A queue\'s deficit is 1000 and its head packet is 1500 bytes. What happens on this visit?', options: ['It adds 1500 → 2500, sends the packet, keeps 1000', 'It cannot send and loses its credit', 'It sends half the packet', 'It sends and the deficit goes negative'], answer: 0, explain: 'Credit accumulates while the queue is not empty; 2500 ≥ 1500, so it sends and 1000 remains.' },
      { q: 'WRR with equal weights, and both queues carry only 64-byte packets. What byte share does each get?', options: ['50%', '6%', '100% for the first queue', 'It depends on the quantum'], answer: 0, explain: 'With equal packet sizes, a packet share is also a byte share. WRR is only unfair when sizes differ.' },
    ],
    practical: { task: 'DWRR, quantum 1500 bytes, weight 2. A queue starts with deficit 0 and holds many 1000-byte packets. How many packets does it send on its first visit?', accept: ['3', 'three'], hint: 'Credit = quantum × weight.', explain: 'It earns 1500 × 2 = 3000 bytes of credit, enough for three 1000-byte packets, leaving 0.' },
  }),

  L({
    id: 'm15-qos.4', title: 'QoS',
    summary: 'QoS configuration ties the pieces together. In SONiC, DSCP_TO_TC_MAP and TC_TO_QUEUE_MAP choose the queue, PORT_QOS_MAP binds the maps to a port, and QUEUE binds a SCHEDULER to each queue.',
    prerequisites: ['m15-qos.3'],
    intro: [
      "**QoS** (quality of service) is the policy built from the parts so far: how packets are classified into traffic classes, which queue each class uses, how the scheduler shares the port between queues, and how much buffer each gets. A switch's QoS configuration is a set of named maps and profiles, bound to ports and queues.",
      "In SONiC this configuration lives in **CONFIG_DB** tables. **DSCP_TO_TC_MAP** (or DOT1P_TO_TC_MAP for PCP) and **TC_TO_QUEUE_MAP** hold named maps. **PORT_QOS_MAP** binds maps to a port: key `PORT_QOS_MAP|Ethernet0` with fields such as `dscp_to_tc_map`, `tc_to_queue_map` and `pfc_enable`. A priority listed in `pfc_enable` makes its queue a **lossless queue**: paused instead of dropped. **SCHEDULER** holds named scheduler profiles with fields `type` (STRICT, WRR or DWRR) and `weight`. **QUEUE** binds a profile to one queue: key `QUEUE|Ethernet0|3`, field `scheduler`.",
      "**Follow one packet through the tables to get its whole treatment**: DSCP → TC through the port's DSCP_TO_TC_MAP, TC → queue through its TC_TO_QUEUE_MAP, and queue → scheduler through the QUEUE entry and the SCHEDULER profile it names.",
    ],
    terms: [
      { term: 'QoS', meaning: 'Quality of service: the policy that classifies, queues, schedules and buffers traffic by class.' },
      { term: 'CONFIG_DB', meaning: 'The SONiC Redis database that holds the switch\'s configuration, one table per kind of object.' },
      { term: 'PORT_QOS_MAP', meaning: 'The SONiC table that binds QoS maps (and PFC settings) to a port.' },
      { term: 'SCHEDULER', meaning: 'The SONiC table of named scheduler profiles: type and weight.' },
      { term: 'QUEUE', meaning: 'The SONiC table that binds a scheduler (and optionally a WRED profile) to one queue of one port.' },
      { term: 'Lossless queue', meaning: 'A queue whose priority is PFC-enabled, so it is paused instead of dropped.' },
    ],
    program: { code: `#include <stdio.h>

// A user-space model of how SONiC's QoS tables chain for one port. Values follow the default
// qos_config.j2 template in sonic-buildimage; platforms may override them.
//   PORT_QOS_MAP|Ethernet0 -> dscp_to_tc_map, tc_to_queue_map
//   QUEUE|Ethernet0|<q> -> scheduler        SCHEDULER|scheduler.<n> -> type DWRR, weight
int dscp_to_tc(int dscp) {
    if (dscp == 46) return 5;
    if (dscp == 48) return 6;
    if (dscp == 8) return 0;
    if (dscp == 3 || dscp == 4) return dscp;
    if (dscp == 5) return 2;
    return 1;
}
int tc_to_queue[8] = {0, 1, 2, 3, 4, 5, 6, 7};
int queue_sched[7] = {0, 0, 0, 1, 1, 0, 0};     // queues 3 and 4 use scheduler.1
int sched_weight[2] = {14, 15};

int main(void) {
    int dscp[5] = {0, 3, 8, 46, 48};
    for (int i = 0; i < 5; i++) {
        int tc = dscp_to_tc(dscp[i]), q = tc_to_queue[tc], s = queue_sched[q];
        printf("DSCP %2d -> TC %d -> queue %d -> scheduler.%d (DWRR weight %d)\\n", dscp[i], tc, q, s, sched_weight[s]);
    }
    return 0;
}
`, note: 'A MODEL: arrays stand for the CONFIG_DB tables. Each line follows one packet through three lookups. Watch DSCP 3 land in queue 3, which the default template gives scheduler.1 (weight 15) and treats as lossless, while the others share scheduler.0 (weight 14).' },
    internals: [
      "**Read.** orchagent's QosOrch reads these CONFIG_DB tables directly.",
      "**Create.** For each named map it creates a SAI QoS map object (SAI_QOS_MAP_TYPE_DSCP_TO_TC and so on), and for each SCHEDULER entry a SAI scheduler object with SAI_SCHEDULER_ATTR_SCHEDULING_TYPE and SAI_SCHEDULER_ATTR_SCHEDULING_WEIGHT. Then it sets the port and queue attributes that point to them. A reference to a map or scheduler that does not exist yet is not an error: the entry is retried until the referenced object appears.",
      "**Defaults.** The default template (files/build_templates/qos_config.j2 in upstream sonic-buildimage) defines scheduler.0 and scheduler.1, both DWRR with weights 14 and 15. It gives queues 3 and 4 scheduler.1 and a WRED profile, and the rest scheduler.0. Its default lossless traffic classes are 3 and 4, which it typically lists in each port's pfc_enable. Buffers are configured separately in BUFFER_POOL, BUFFER_PROFILE, BUFFER_PG and BUFFER_QUEUE.",
      "**Field format.** Details (optional): DSCP_TO_TC_MAP keys are DSCP values as strings (\"46\": \"5\"), TC_TO_QUEUE_MAP keys are TCs (\"5\": \"5\"), and a field that refers to another table holds just the referenced key, for example `\"scheduler\": \"scheduler.1\"`.",
    ],
    experiments: [
      'Example 1: a packet with DSCP 46 on Ethernet0. PORT_QOS_MAP|Ethernet0 names the port\'s DSCP_TO_TC_MAP, which maps "46" to TC 5. Its TC_TO_QUEUE_MAP maps "5" to queue 5, and QUEUE|Ethernet0|5 names scheduler.0, a DWRR profile with weight 14.',
      'Example 2: scheduler.0 has weight 14 and scheduler.1 weight 15. If only queue 0 (scheduler.0) and queue 3 (scheduler.1) are busy, DWRR gives them bytes in the ratio 14 : 15, nearly half each.',
      'Example 3: to make queue 5 strict priority, add a SCHEDULER entry such as `scheduler.sp` with `"type": "STRICT"` and set the `scheduler` field of QUEUE|Ethernet0|5 to `scheduler.sp`. Changing the SCHEDULER profile instead would change every queue that uses it.',
    ],
    debug: {
      brief: 'After a QoS change, queue 3 of Ethernet0 keeps its old scheduling, and the change never seems to take effect. Run this model of the lookup.',
      code: `#include <stdio.h>
#include <string.h>

// Model: the SCHEDULER table has two keys; QUEUE|Ethernet0|3 names the profile to use.
const char *sched_key[2] = {"scheduler.0", "scheduler.1"};
int sched_weight[2] = {14, 15};
const char *queue3_scheduler = "scheduler1";

int main(void) {
    for (int i = 0; i < 2; i++)
        if (strcmp(sched_key[i], queue3_scheduler) == 0) {
            printf("queue 3 -> %s, weight %d\\n", sched_key[i], sched_weight[i]);
            return 0;
        }
    printf("queue 3: scheduler %s not found, retry later\\n", queue3_scheduler);
    return 0;
}
`,
      hint: 'Compare the reference with the keys character by character.',
      rootCause: 'The QUEUE entry refers to "scheduler1", but the SCHEDULER key is "scheduler.1". The reference cannot be resolved, so the new profile is never applied; orchagent keeps the entry and retries, waiting for a SCHEDULER key that never appears.',
      fix: 'Set the QUEUE entry\'s scheduler field to the exact key, "scheduler.1" (or create a SCHEDULER entry with the name used).',
    },
    quiz: [
      { q: 'Which SONiC table binds a scheduler profile to one queue of one port?', options: ['QUEUE', 'SCHEDULER', 'TC_TO_QUEUE_MAP', 'PORT_QOS_MAP'], answer: 0, explain: 'QUEUE|<port>|<index> has a scheduler field naming a SCHEDULER entry.' },
      { q: 'Which table attaches a DSCP_TO_TC_MAP to Ethernet0?', options: ['PORT_QOS_MAP', 'QUEUE', 'SCHEDULER', 'DSCP_TO_TC_MAP itself'], answer: 0, explain: 'PORT_QOS_MAP|Ethernet0 has a dscp_to_tc_map field naming the map.' },
      { q: 'Which values can the type field of a SONiC SCHEDULER entry take?', options: ['STRICT, WRR, DWRR', 'FIFO, LIFO, RANDOM', 'packets, bytes', 'ingress, egress, both'], answer: 0, explain: 'QosOrch accepts STRICT, WRR and DWRR and turns them into SAI_SCHEDULING_TYPE_* values.' },
      { q: 'Which SONiC component reads these CONFIG_DB QoS tables and creates the SAI objects?', options: ['orchagent (QosOrch)', 'the Linux kernel', 'redis-server', 'the CLI'], answer: 0, explain: 'orchagent\'s QosOrch subscribes to the QoS tables and calls SAI.' },
    ],
    practical: { task: 'Write the CONFIG_DB key for queue 3 of port Ethernet0 in the QUEUE table.', accept: ['queue|ethernet0|3'], hint: 'Table name, port and queue index, separated by |.', explain: 'QUEUE|Ethernet0|3. CONFIG_DB uses | between the table name and the key parts.' },
  }),
];
