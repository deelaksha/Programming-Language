// Pure logic for the Module 13 labs (Linux networking kernel internals).
// Everything here is a teaching MODEL of kernel behaviour; names, files and rules follow Linux 7.0.

/* ------------------------------------------------------------------ */
/* sk_buff buffer model: head / data / tail / end                      */
/* ------------------------------------------------------------------ */

export type Layer = 'eth' | 'vlan' | 'ip' | 'udp' | 'pay';
export const LAYER_INFO: Record<Layer, { short: string; name: string }> = {
  eth: { short: 'E', name: 'Ethernet header' },
  vlan: { short: 'V', name: '802.1Q tag' },
  ip: { short: 'I', name: 'IPv4 header' },
  udp: { short: 'U', name: 'UDP header' },
  pay: { short: 'P', name: 'payload' },
};

export interface SkbState {
  size: number;               // end: the buffer size (offset of end from head)
  data: number;               // offset of data from head
  tail: number;               // offset of tail from head
  len: number;                // tail - data (the model is always linear)
  cells: (Layer | null)[];    // what was last written into each byte (null = never written)
}

export type SkbOp =
  | { op: 'reserve'; n: number }
  | { op: 'put'; n: number; layer: Layer }
  | { op: 'push'; n: number; layer: Layer }
  | { op: 'pull'; n: number }
  | { op: 'vlan_insert' }
  | { op: 'vlan_strip' };

export interface SkbStep {
  op: SkbOp;
  before: SkbState;
  state: SkbState;
  tone: 'ok' | 'warn' | 'err';
  note: string;
  moved: ('data' | 'tail')[];     // pointers that moved in this step
  written: number[];              // byte offsets written in this step
}

export const headroom = (s: SkbState) => s.data;
export const tailroom = (s: SkbState) => s.size - s.tail;

export function skbAlloc(size: number): SkbState {
  return { size, data: 0, tail: 0, len: 0, cells: Array(size).fill(null) };
}

export function opLabel(o: SkbOp): string {
  switch (o.op) {
    case 'reserve': return `skb_reserve(skb, ${o.n})`;
    case 'put': return `skb_put(skb, ${o.n})  ← ${LAYER_INFO[o.layer].name}`;
    case 'push': return `skb_push(skb, ${o.n})  ← ${LAYER_INFO[o.layer].name}`;
    case 'pull': return `skb_pull(skb, ${o.n})`;
    case 'vlan_insert': return 'vlan_insert_tag()  (push 4, move MACs)';
    case 'vlan_strip': return 'vlan strip  (move MACs, pull 4)';
  }
}

/** Apply one operation with the same rules as the kernel helpers. Errors leave the state unchanged. */
export function skbApply(s: SkbState, o: SkbOp): SkbStep {
  const before = s;
  const t: SkbState = { ...s, cells: [...s.cells] };
  const step = (tone: SkbStep['tone'], note: string, moved: SkbStep['moved'] = [], written: number[] = [], st = t): SkbStep =>
    ({ op: o, before, state: st, tone, note, moved, written });
  const range = (a: number, b: number) => Array.from({ length: Math.max(0, b - a) }, (_, k) => a + k);
  switch (o.op) {
    case 'reserve': {
      if (o.n > tailroom(s)) return step('err', `skb_reserve(${o.n}) needs ${o.n} bytes of tailroom but only ${tailroom(s)} are left. The kernel does not check this: tail would pass end. The lab refuses.`, [], [], s);
      t.data += o.n; t.tail += o.n;
      if (s.len > 0) return step('warn', `skb_reserve on a buffer that already holds ${s.len} bytes. The kernel allows only an empty buffer here but does not check it: data and tail both moved ${o.n} bytes, so data no longer points at the bytes that were written. Reserve first, then put.`, ['data', 'tail']);
      return step('ok', `data and tail both move ${o.n} bytes forward. The buffer is still empty (len 0), but now has ${t.data} bytes of headroom in front, ready for headers that will be pushed later.`, ['data', 'tail']);
    }
    case 'put': {
      if (o.n > tailroom(s)) return step('err', `skb_over_panic: put ${o.n} bytes but tailroom is only ${tailroom(s)}. In the kernel this is BUG(): the machine logs an oops and the thread dies.`, [], [], s);
      for (const k of range(s.tail, s.tail + o.n)) t.cells[k] = o.layer;
      t.tail += o.n; t.len += o.n;
      return step('ok', `skb_put returns the old tail (offset ${s.tail}); the caller writes ${o.n} bytes of ${LAYER_INFO[o.layer].name} there. tail and len grow by ${o.n}; data does not move.`, ['tail'], range(s.tail, s.tail + o.n));
    }
    case 'push': {
      if (o.n > headroom(s)) return step('err', `skb_under_panic: push ${o.n} bytes but headroom is only ${headroom(s)}. In the kernel this is BUG(). Real code that may lack headroom calls skb_cow_head() first, which reallocates the head.`, [], [], s);
      t.data -= o.n; t.len += o.n;
      for (const k of range(t.data, s.data)) t.cells[k] = o.layer;
      return step('ok', `data moves back ${o.n} bytes into the headroom and skb_push returns the new data; the caller writes the ${LAYER_INFO[o.layer].name} there. len grows by ${o.n}; tail does not move. No payload byte was copied.`, ['data'], range(t.data, s.data));
    }
    case 'pull': {
      if (o.n > s.len) return step('err', `skb_pull(${o.n}) on a packet of ${s.len} bytes returns NULL and changes nothing (no panic).`, [], [], s);
      t.data += o.n; t.len -= o.n;
      return step('ok', `data moves forward ${o.n} bytes and len shrinks by ${o.n}. The header bytes are still in memory (now part of the headroom); the next layer simply starts reading at the new data.`, ['data']);
    }
    case 'vlan_insert': {
      if (headroom(s) < 4) return step('err', `Only ${headroom(s)} bytes of headroom: the 4-byte tag does not fit. __vlan_insert_tag() calls skb_cow_head() first, which would reallocate; this lab refuses instead.`, [], [], s);
      if (s.len < 14 || s.cells[s.data] !== 'eth') return step('err', 'data must point at an Ethernet header (at least 14 bytes) to insert a tag.', [], [], s);
      t.data -= 4; t.len += 4;
      for (let k = 0; k < 12; k++) t.cells[t.data + k] = s.cells[s.data + k];   // memmove of both MACs
      for (let k = 12; k < 16; k++) t.cells[t.data + k] = 'vlan';
      return step('ok', 'skb_push(4), then the 12 bytes of destination and source MAC move 4 bytes towards head, opening a gap right before the EtherType. The gap gets TPID 0x8100 and the 16-bit TCI (priority + VLAN id).', ['data'], range(t.data, t.data + 16));
    }
    case 'vlan_strip': {
      if (s.len < 18 || s.cells[s.data + 12] !== 'vlan') return step('err', 'No 802.1Q tag at offset 12 from data.', [], [], s);
      for (let k = 11; k >= 0; k--) t.cells[s.data + 4 + k] = s.cells[s.data + k];
      t.data += 4; t.len -= 4;
      return step('ok', 'The 12 MAC bytes move 4 bytes forward over the tag, then data moves past the 4 stale bytes (skb_pull(4)). The TCI is saved in skb->vlan_tci so the stack still knows the VLAN.', ['data'], range(t.data, t.data + 12));
    }
  }
}

/** Run ops from a fresh buffer; stops after the first error. Element 0 is the start state. */
export function skbRun(size: number, ops: SkbOp[]): { start: SkbState; steps: SkbStep[] } {
  const start = skbAlloc(size);
  const steps: SkbStep[] = [];
  let s = start;
  for (const o of ops) {
    const st = skbApply(s, o);
    steps.push(st);
    if (st.tone === 'err') break;
    s = st.state;
  }
  return { start, steps };
}

export interface SkbScenario { label: string; size: number; ops: SkbOp[]; intro: string }
export const SKB_SCENARIOS: Record<string, SkbScenario> = {
  tx: {
    label: 'Transmit: build a UDP packet', size: 72,
    intro: 'A sender allocates an empty 72-byte buffer (an example size), reserves headroom, adds the payload, then pushes each header in front of it.',
    ops: [{ op: 'reserve', n: 48 }, { op: 'put', n: 12, layer: 'pay' }, { op: 'push', n: 8, layer: 'udp' }, { op: 'push', n: 20, layer: 'ip' }, { op: 'push', n: 14, layer: 'eth' }],
  },
  rx: {
    label: 'Receive: strip headers layer by layer', size: 72,
    intro: 'A driver received a 54-byte frame. It reserved a little headroom, then the NIC wrote the frame after it. Each layer pulls its own header off the front.',
    ops: [{ op: 'reserve', n: 8 }, { op: 'put', n: 14, layer: 'eth' }, { op: 'put', n: 20, layer: 'ip' }, { op: 'put', n: 8, layer: 'udp' }, { op: 'put', n: 12, layer: 'pay' },
      { op: 'pull', n: 14 }, { op: 'pull', n: 20 }, { op: 'pull', n: 8 }],
  },
  vlan: {
    label: 'VLAN: insert and strip an 802.1Q tag', size: 72,
    intro: 'A frame with an Ethernet header and IPv4 packet gets a VLAN tag inserted (as a bridge or the 8021q driver does on transmit without hardware help), then stripped again.',
    ops: [{ op: 'reserve', n: 16 }, { op: 'put', n: 14, layer: 'eth' }, { op: 'put', n: 20, layer: 'ip' }, { op: 'put', n: 8, layer: 'pay' }, { op: 'vlan_insert' }, { op: 'vlan_strip' }],
  },
  panic: {
    label: 'Bug: too little headroom', size: 72,
    intro: 'This sender reserved only 14 bytes, enough for Ethernet but not for UDP + IPv4 + Ethernet.',
    ops: [{ op: 'reserve', n: 14 }, { op: 'put', n: 12, layer: 'pay' }, { op: 'push', n: 8, layer: 'udp' }, { op: 'push', n: 20, layer: 'ip' }, { op: 'push', n: 14, layer: 'eth' }],
  },
};

/* ------------------------------------------------------------------ */
/* RX and TX path steppers                                             */
/* ------------------------------------------------------------------ */

export type Ctx = 'hw' | 'hardirq' | 'softirq' | 'process';
export const CTX_LABEL: Record<Ctx, string> = { hw: 'hardware', hardirq: 'hard IRQ', softirq: 'softirq', process: 'process context' };
export interface PathStage { id: string; label: string; fn: string; file: string; ctx: Ctx; note: string }

export type RxKind = 'tcp' | 'udp' | 'arp' | 'fwd';
export const RX_KINDS: Record<RxKind, string> = {
  tcp: 'TCP segment for a local socket', udp: 'UDP datagram for a local socket', arp: 'ARP request', fwd: 'IPv4 packet to forward (router)',
};

export function rxPath(kind: RxKind): PathStage[] {
  const s: PathStage[] = [
    { id: 'nic', label: 'NIC + DMA', fn: '(hardware)', file: 'drivers/net/ethernet/<vendor>/', ctx: 'hw',
      note: 'The NIC checks the frame (FCS, MAC filter), picks an RX queue (RSS hash), and DMA-writes the bytes into a buffer the driver posted earlier in the RX descriptor ring. It marks the descriptor done and raises an interrupt (MSI-X, one vector per queue).' },
    { id: 'irq', label: 'Hard IRQ', fn: 'driver irq handler → napi_schedule()', file: 'driver; net/core/dev.c', ctx: 'hardirq',
      note: 'The interrupt handler does almost nothing: it masks this queue\'s interrupt and calls napi_schedule(), which puts the queue\'s napi_struct on this CPU\'s poll_list (in softnet_data) and raises NET_RX_SOFTIRQ. Then it returns.' },
    { id: 'softirq', label: 'NET_RX softirq', fn: 'net_rx_action()', file: 'net/core/dev.c', ctx: 'softirq',
      note: 'When the IRQ returns (or in ksoftirqd), net_rx_action() runs. It polls each NAPI instance on the list with a weight of 64, and stops after a budget of 300 packets or 2 ms (net.core.netdev_budget / netdev_budget_usecs), counting a time_squeeze if work is left.' },
    { id: 'poll', label: 'Driver NAPI poll', fn: 'driver ->poll(napi, budget)', file: 'driver', ctx: 'softirq',
      note: 'The driver\'s poll function walks done descriptors, wraps each buffer in an sk_buff (napi_build_skb or a copy), calls eth_type_trans() to set skb->protocol and pull the 14-byte Ethernet header, and refills the ring. If it did less than its weight it calls napi_complete_done() and unmasks the IRQ.' },
    { id: 'gro', label: 'GRO', fn: 'napi_gro_receive()', file: 'net/core/gro.c', ctx: 'softirq',
      note: kind === 'tcp'
        ? 'Generic Receive Offload tries to merge this TCP segment with earlier segments of the same flow held in the NAPI GRO lists. Merged, the stack later processes one large skb instead of many small ones.'
        : 'GRO looks for a matching flow. This packet cannot be merged (only some protocols, mainly TCP and UDP with GRO enabled on the socket or tunnel, are), so it is passed on unchanged.' },
    { id: 'core', label: 'netif_receive_skb', fn: '__netif_receive_skb_core()', file: 'net/core/dev.c', ctx: 'softirq',
      note: 'The core: taps (AF_PACKET sockets such as tcpdump) get a copy, tc ingress and XDP generic may act, VLAN tags are handled, an rx_handler (bridge, bond, macvlan) may take the packet, and finally it is handed to the packet_type registered for skb->protocol.' },
  ];
  if (kind === 'arp') return [...s,
    { id: 'arp', label: 'arp_rcv', fn: 'arp_rcv() → arp_process()', file: 'net/ipv4/arp.c', ctx: 'softirq',
      note: 'EtherType 0x0806 selects arp_rcv. It updates the neighbour table with the sender\'s IP and MAC and, if the target IP is ours, builds and sends an ARP reply. No IP layer is involved.' }];
  const ip: PathStage[] = [
    { id: 'ip', label: 'ip_rcv', fn: 'ip_rcv() → NF PRE_ROUTING', file: 'net/ipv4/ip_input.c', ctx: 'softirq',
      note: 'EtherType 0x0800 selects ip_rcv. It validates the IPv4 header (version, length, checksum), runs the netfilter PRE_ROUTING hook, then ip_rcv_finish() looks up the route for the destination address in the FIB.' },
  ];
  if (kind === 'fwd') return [...s, ...ip,
    { id: 'fwd', label: 'ip_forward', fn: 'ip_forward() → NF FORWARD', file: 'net/ipv4/ip_forward.c', ctx: 'softirq',
      note: 'The route says "not for this host". If forwarding is enabled (net.ipv4.ip_forward = 1), ip_forward() decrements the TTL, runs the FORWARD hook and calls ip_output().' },
    { id: 'out', label: 'ip_output → xmit', fn: 'ip_output() → NF POST_ROUTING → neigh_output() → dev_queue_xmit()', file: 'net/ipv4/ip_output.c', ctx: 'softirq',
      note: 'POST_ROUTING runs, the neighbour subsystem supplies the next hop\'s MAC and pushes a new Ethernet header, and the packet enters the transmit path of the outgoing device. It never reached a socket.' }];
  const l4 = kind === 'tcp'
    ? { id: 'l4', label: 'tcp_v4_rcv', fn: 'tcp_v4_rcv()', file: 'net/ipv4/tcp_ipv4.c', ctx: 'softirq' as Ctx,
        note: 'tcp_v4_rcv() checks the TCP checksum (or trusts the NIC\'s verdict), finds the socket by the 4-tuple, and runs the TCP state machine: sequence checks, ACK processing, then the data is appended to the socket\'s receive queue.' }
    : { id: 'l4', label: 'udp_rcv', fn: 'udp_rcv()', file: 'net/ipv4/udp.c', ctx: 'softirq' as Ctx,
        note: 'udp_rcv() checks the UDP checksum, finds the socket bound to the destination port, and appends the skb to its receive queue (or drops it and counts a RcvbufErrors if the queue is full).' };
  return [...s, ...ip,
    { id: 'local', label: 'ip_local_deliver', fn: 'ip_local_deliver() → NF LOCAL_IN', file: 'net/ipv4/ip_input.c', ctx: 'softirq',
      note: 'The route is local. The INPUT (LOCAL_IN) hook runs, then the IP header is pulled off and the protocol number (6 = TCP, 17 = UDP) selects the transport handler.' },
    l4,
    { id: 'sock', label: 'socket → recv()', fn: 'sk_data_ready() … recvmsg()', file: 'net/core/sock.c, net/ipv4/tcp.c / udp.c', ctx: 'process',
      note: 'The socket wakes any thread blocked in recv()/epoll. That thread, in process context, copies the payload to user memory (recvmsg) and the skb is freed. Everything before this ran in softirq context, without the application.' }];
}

export interface TxOpts { qdisc: 'fq_codel' | 'noqueue'; ringFull: boolean; tso: boolean }
export function txPath(o: TxOpts): PathStage[] {
  const s: PathStage[] = [
    { id: 'app', label: 'send()', fn: 'sendmsg → tcp_sendmsg()', file: 'net/socket.c, net/ipv4/tcp.c', ctx: 'process',
      note: 'The application calls send(). In process context the kernel copies the bytes from user memory into sk_buffs allocated with enough headroom for every header below (MAX_TCP_HEADER).' },
    { id: 'tcp', label: 'TCP output', fn: 'tcp_write_xmit() → __tcp_transmit_skb()', file: 'net/ipv4/tcp_output.c', ctx: 'process',
      note: o.tso
        ? 'TCP decides how much it may send (congestion and receive windows) and pushes the TCP header with skb_push. Because the device can do TSO, one skb may carry up to 64 KB of payload: gso_size = MSS tells the NIC how to cut it.'
        : 'TCP decides how much it may send (congestion and receive windows) and pushes the TCP header with skb_push. Without TSO the stack still builds large GSO skbs; they will be cut in software just before the driver.' },
    { id: 'ip', label: 'IP output', fn: 'ip_queue_xmit() → NF LOCAL_OUT → ip_output() → NF POST_ROUTING', file: 'net/ipv4/ip_output.c', ctx: 'process',
      note: 'IP pushes the IPv4 header, uses the socket\'s cached route, runs the OUTPUT and POSTROUTING netfilter hooks, and hands the skb to the neighbour layer.' },
    { id: 'neigh', label: 'Neighbour', fn: 'ip_finish_output2() → neigh_output()', file: 'net/ipv4/ip_output.c, net/core/neighbour.c', ctx: 'process',
      note: 'The next hop\'s neighbour entry supplies the destination MAC; dev_hard_header() pushes the 14-byte Ethernet header. If the entry were unresolved, the packet would wait in the entry\'s queue while ARP runs.' },
    { id: 'devq', label: 'dev_queue_xmit', fn: '__dev_queue_xmit() → netdev_core_pick_tx()', file: 'net/core/dev.c', ctx: 'process',
      note: 'The core picks one of the device\'s TX queues (by flow hash or XPS CPU map) and looks at that queue\'s root qdisc.' },
  ];
  if (o.qdisc === 'fq_codel') s.push(
    { id: 'qdisc', label: 'qdisc fq_codel', fn: 'dev_xmit_skb() → q->enqueue → __qdisc_run() → dequeue', file: 'net/core/dev.c, net/sched/sch_fq_codel.c, net/sched/sch_generic.c', ctx: 'process',
      note: o.ringFull
        ? 'The skb is enqueued in fq_codel. The driver\'s queue is stopped (the ring is full), so qdisc_run cannot dequeue now: the packet waits in the qdisc. This is where queueing delay and AQM happen.'
        : 'The skb is enqueued in fq_codel (one of 1024 flow queues). __qdisc_run() then dequeues packets, fairly across flows, and sends them while the driver queue is running.' });
  else s.push(
    { id: 'qdisc', label: 'noqueue', fn: '__dev_queue_xmit() → dev_hard_start_xmit()', file: 'net/core/dev.c', ctx: 'process',
      note: 'Virtual devices such as lo, veth or a bridge usually have the noqueue qdisc: there is no queue, the skb goes straight to the driver. If the driver is busy the packet is dropped.' });
  if (o.ringFull && o.qdisc === 'fq_codel') return [...s,
    { id: 'compl', label: 'TX completion', fn: 'driver NAPI poll → netif_wake_queue()', file: 'driver; net/core/dev.c', ctx: 'softirq',
      note: 'Later the NIC finishes sending older packets. The driver\'s NAPI poll frees their skbs and descriptors, sees free slots, and wakes the queue. That schedules NET_TX_SOFTIRQ, whose net_tx_action() runs the qdisc again, and the waiting packet finally reaches the driver.' },
    { id: 'drv', label: 'ndo_start_xmit', fn: 'dev_hard_start_xmit() → ndo_start_xmit()', file: 'net/core/dev.c; driver', ctx: 'softirq',
      note: 'Now the driver maps the skb for DMA, fills a TX descriptor and rings the NIC\'s doorbell register. Note the context: this time it runs in the NET_TX softirq, not in the sender\'s system call.' },
    { id: 'wire', label: 'NIC → wire', fn: '(hardware)', file: '-', ctx: 'hw', note: 'The NIC reads the descriptor and the packet bytes by DMA and transmits the frame.' }];
  return [...s,
    { id: 'gso', label: o.tso ? 'validate (TSO)' : 'software GSO', fn: 'validate_xmit_skb() → skb_gso_segment()', file: 'net/core/dev.c, net/core/gso.c', ctx: 'process',
      note: o.tso
        ? 'validate_xmit_skb() checks the skb against the device features. The NIC supports TSO and checksum offload, so the large skb goes to the driver as it is (CHECKSUM_PARTIAL).'
        : 'The device cannot segment TCP, so skb_gso_segment() cuts the large skb into MSS-sized skbs here, copying the headers and fixing sequence numbers, lengths and checksums for each.' },
    { id: 'drv', label: 'ndo_start_xmit', fn: 'dev_hard_start_xmit() → ndo_start_xmit()', file: 'net/core/dev.c; driver', ctx: 'process',
      note: 'The driver maps the skb (head and fragments) for DMA, writes one or more TX descriptors, and writes the NIC\'s doorbell register. It returns NETDEV_TX_OK; if this filled the ring, it calls netif_stop_queue() so the core stops sending.' },
    { id: 'wire', label: 'NIC → wire', fn: '(hardware)', file: '-', ctx: 'hw',
      note: o.tso
        ? 'The NIC reads the descriptors by DMA, cuts the payload into MSS-sized segments, writes each one\'s headers and checksums, and transmits them. A TX-completion interrupt later lets the driver free the skb.'
        : 'The NIC reads each segment by DMA and transmits it. A TX-completion interrupt (handled in NAPI) later lets the driver free the skbs and reuse the descriptors.' }];
}

/* ------------------------------------------------------------------ */
/* Netfilter hook path                                                 */
/* ------------------------------------------------------------------ */

export type NfHook = 'PREROUTING' | 'INPUT' | 'FORWARD' | 'OUTPUT' | 'POSTROUTING';
export const NF_HOOKS: NfHook[] = ['PREROUTING', 'INPUT', 'FORWARD', 'OUTPUT', 'POSTROUTING'];
export type NfDest = 'local' | 'forward' | 'output';
export const NF_DESTS: Record<NfDest, string> = {
  local: 'Arrives, addressed to this host', forward: 'Arrives, addressed to another host (routed through)', output: 'Sent by a local process',
};
export interface NfStep { at: NfHook | 'route' | 'in' | 'sock' | 'proc' | 'wire'; verdict?: 'ACCEPT' | 'DROP'; note: string }

/** The hooks a packet passes for a destination, stopping at a DROP rule if one is on its path. */
export function nfPath(dest: NfDest, dropAt: NfHook | null): { steps: NfStep[]; delivered: boolean; ruleSeen: boolean } {
  const order: NfHook[] = dest === 'local' ? ['PREROUTING', 'INPUT'] : dest === 'forward' ? ['PREROUTING', 'FORWARD', 'POSTROUTING'] : ['OUTPUT', 'POSTROUTING'];
  const steps: NfStep[] = [];
  steps.push(dest === 'output'
    ? { at: 'proc', note: 'A local process sends a packet; the stack builds it and looks up a route first.' }
    : { at: 'in', note: 'The packet arrives on a network device and reaches ip_rcv().' });
  const ruleSeen = dropAt !== null && order.includes(dropAt);
  for (const h of order) {
    if (dest === 'output' && h === 'OUTPUT') steps.push({ at: 'route', note: 'Routing decision for a locally generated packet: choose the output device and next hop.' });
    if (dest !== 'output' && (h === 'INPUT' || h === 'FORWARD')) steps.push({ at: 'route', note: `Routing decision: the destination address is ${dest === 'local' ? 'one of this host\'s addresses, so the packet goes up to INPUT' : 'not ours, so it is forwarded'}.` });
    if (h === dropAt) {
      steps.push({ at: h, verdict: 'DROP', note: `The ${h} hook runs its rules; one returns NF_DROP. The skb is freed here and nothing after this point sees the packet.` });
      return { steps, delivered: false, ruleSeen };
    }
    steps.push({ at: h, verdict: 'ACCEPT', note: `The ${h} hook runs every registered function in priority order (conntrack -200, mangle -150, DNAT -100, filter 0, SNAT 100); all return NF_ACCEPT.` });
  }
  steps.push(dest === 'local'
    ? { at: 'sock', note: 'Delivered to the transport protocol and the socket.' }
    : { at: 'wire', note: 'Handed to the neighbour layer and the device: the packet leaves the host.' });
  return { steps, delivered: true, ruleSeen };
}

/* ------------------------------------------------------------------ */
/* GSO / TSO segmentation and the Internet checksum                    */
/* ------------------------------------------------------------------ */

export interface Seg { index: number; seq: number; len: number; ipId: number; totLen: number; last: boolean }

/** Cut `payload` bytes into segments of at most `mss`; headers: IPv4 20 + TCP `tcpHdr`. */
export function gsoSegments(payload: number, mss: number, seq0: number, ipId0: number, tcpHdr = 32): Seg[] {
  const out: Seg[] = [];
  if (mss <= 0 || payload <= 0) return out;
  for (let off = 0, i = 0; off < payload; off += mss, i++) {
    const len = Math.min(mss, payload - off);
    out.push({ index: i, seq: (seq0 + off) >>> 0, len, ipId: (ipId0 + i) & 0xffff, totLen: 20 + tcpHdr + len, last: off + len >= payload });
  }
  return out;
}

/** RFC 1071 Internet checksum over bytes (big-endian 16-bit words). */
export function inetCsum(bytes: number[]): number {
  let sum = 0;
  for (let i = 0; i + 1 < bytes.length; i += 2) sum += (bytes[i] << 8) | bytes[i + 1];
  if (bytes.length & 1) sum += bytes[bytes.length - 1] << 8;
  while (sum > 0xffff) sum = (sum & 0xffff) + Math.floor(sum / 0x10000);
  return (~sum) & 0xffff;
}

/** Bytes on the wire for a payload sent as segments, counting the 14-byte Ethernet header of each. */
export function wireBytes(segs: Seg[]): number {
  return segs.reduce((a, s) => a + s.totLen + 14, 0);
}
