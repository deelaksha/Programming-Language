import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 13, status: 'ready' });

// m13-offload split into 4 one-idea lessons: GRO, GSO, TSO, checksum offload.
// Every program is a user-space MODEL over plain variables and byte arrays and runs in the simulator.
// Kernel names were checked against the Linux 7.0 headers on the course machine (include/linux/skbuff.h
// "DOC: skb checksums", netdevice.h net_gso_ok/netif_needs_gso) and mainline v6.12 sources
// (net/ipv4/tcp_offload.c tcp_gro_receive, net/core/dev.c validate_xmit_skb). ethtool output: ethtool 6.7
// on the course machine.
export const parts: Lesson[] = [
  L({
    id: 'm13-offload.1', title: 'GRO: merging received segments',
    summary: 'GRO (Generic Receive Offload) merges consecutive TCP segments of one flow, received in the same NAPI poll, into one big skb. The stack above then runs once instead of once per segment.',
    prerequisites: ['m13-nonlinear', 'm13-napi', 'm13-tx'],
    intro: [
      'Most of the cost of networking is **per packet**, not per byte: every packet goes through IP, netfilter, routing and TCP. With a 1500-byte MTU, 10 Gbit/s is over 800 000 packets per second. So Linux tries to handle **fewer, bigger** packets inside the stack, and to deal with wire-sized packets only at the edge.',
      'On receive this is **GRO** (Generic Receive Offload), done in software in the NAPI poll. The driver hands each received frame to `napi_gro_receive()` instead of straight to the stack. GRO looks for a **held packet** of the same **flow** (same addresses and ports) from this poll. If the new segment is the **next in order** (its sequence number equals the held packet\'s start plus its length) and its headers are compatible (same ACK number, same TCP options, same flags apart from PSH, FIN and CWR), its payload is appended to the held skb as a page fragment.',
      'To **flush** a held packet is to pass it up the stack. That happens when a segment with PSH arrives, when a segment is shorter than the first one (the last piece of a burst), when a segment of the flow does not fit (out of order, or the merged size would pass **gro_max_size**), and at the latest at the end of the poll. One merged skb then goes through IP and TCP.',
      'GRO records the original segment size in the skb, so **the packet can be cut back into the same segments** if it is forwarded. The older **LRO** (Large Receive Offload), done by the NIC, cannot be undone exactly, so it is turned off when forwarding.',
    ],
    terms: [
      { term: 'GRO', meaning: 'Generic Receive Offload: software merging of consecutive received segments of one flow into one skb, in the NAPI poll.' },
      { term: 'Flow', meaning: 'Packets with the same source and destination addresses and ports (and protocol).' },
      { term: 'Held packet', meaning: 'A merged skb that GRO keeps during the poll, waiting for more segments of its flow.' },
      { term: 'Flush', meaning: 'Passing a held packet up the stack, ending its merge.' },
      { term: 'gro_max_size', meaning: 'The largest merged packet GRO may build on a device (65536 by default).' },
      { term: 'LRO', meaning: 'Large Receive Offload: an older merge done by the NIC that cannot be exactly undone; turned off when forwarding.' },
    ],
    lab: { id: 'm13-gso', props: { mode: 'gro' }, caption: 'In **GRO** mode, watch the segments of one flow being merged back into one skb: one set of headers goes up the stack instead of one per segment.' },
    program: { code: "#include <stdio.h>\n\n// MODEL of GRO in one NAPI poll: one held packet per flow; in-order segments are merged.\nstruct seg { int flow; unsigned seq, len; int psh; };\nstruct held { int used, segs; unsigned seq, len, mss; } h[2];\n\nvoid up(int f) {                                        // hand the held packet to IP/TCP\n    if (!h[f].used) return;\n    printf(\"  -> up: flow %d seq %u, %u bytes from %d segment(s)\\n\", f, h[f].seq, h[f].len, h[f].segs);\n    h[f].used = 0;\n}\nvoid gro_receive(struct seg s) {\n    struct held *p = &h[s.flow];\n    if (p->used && (s.seq != p->seq + p->len || s.len > p->mss || p->len + s.len > 65536))\n        up(s.flow);                                     // not the next piece: flush what is held\n    if (!p->used) { p->used = 1; p->segs = 1; p->seq = s.seq; p->len = s.len; p->mss = s.len; }\n    else { p->len += s.len; p->segs++; }                // merge: append the payload\n    if (s.psh || s.len < p->mss) up(s.flow);            // PSH or a short segment ends the merge\n}\n\nint main(void) {\n    struct seg in[] = { {0, 1000, 1448, 0}, {0, 2448, 1448, 0}, {1, 500, 1448, 0}, {0, 3896, 1448, 0},\n                        {0, 5344, 600, 1}, {1, 1948, 1448, 0}, {1, 9000, 1448, 0} };\n    for (int i = 0; i < 7; i++) {\n        printf(\"rx flow %d seq %u len %u%s\\n\", in[i].flow, in[i].seq, in[i].len, in[i].psh ? \" PSH\" : \"\");\n        gro_receive(in[i]);\n    }\n    printf(\"end of poll: flush\\n\");\n    up(0); up(1);\n    return 0;\n}\n", note: 'A MODEL: h[] holds at most one packet per flow, like GRO\'s held list. Watch flow 0 grow to 4 segments and leave when the short PSH segment arrives, flow 1 flush when seq 9000 does not follow 1948 + 1448 = 3396, and the end of the poll flush what is left.' },
    internals: [
      '**Merge rules.** The TCP rules are in `tcp_gro_receive()` (net/ipv4/tcp_offload.c, mainline v6.12). Merging is refused ("flush") if CWR is set, if flags other than CWR, FIN and PSH differ, if the ACK number or the TCP options differ, if the new segment is longer than the held one\'s segment size, or if `held seq + held length != new seq`. After a merge, the held packet is flushed if the new segment is shorter than the segment size or carries URG, PSH, RST, SYN or FIN.',
      '**The held list.** Each NAPI instance keeps its held packets in hash buckets (`GRO_HASH_BUCKETS` is 8 in the 7.0 headers), so finding the packet of a flow is quick. A merged skb is nonlinear: the first segment\'s headers in the head, every payload as a page fragment. Its `skb_shinfo(skb)->gso_size` is set to the segment size and `gso_segs` to the count. That is exactly what the transmit side needs to cut it again.',
      '**On the machine.** Details (optional): `ethtool -k` (ethtool 6.7) on the course machine shows `generic-receive-offload: on` for lo and the virtual NIC enp1s0, and `large-receive-offload: off [fixed]` (these devices have no LRO). `ip -d link show lo` printed `gro_max_size 65536`. GRO can be switched off per device with `ethtool -K <dev> gro off`.',
    ],
    experiments: [
      'Example 1: flow 0 sends seq 1000, 2448, 3896 (1448 bytes each) and 5344 (600 bytes, PSH). Each starts where the previous ended (1000 + 1448 = 2448 …), so all four merge. The PSH segment flushes them: one skb of 1448 × 3 + 600 = 4944 bytes goes up.',
      'Example 2: flow 1 holds seq 500 (1448 bytes) and merges seq 1948, because 500 + 1448 = 1948. The next segment is seq 9000, not 3396. So the held 2896 bytes are flushed first, and seq 9000 starts a new held packet.',
      'Example 3: the segments of flow 0 and flow 1 arrive interleaved, yet both merge, because GRO keeps one held packet per flow. Packets of different flows never merge with each other.',
      'Change the PSH segment\'s length to 1448 and remove PSH: flow 0 is then flushed only at the end of the poll, as 5 792 bytes from 4 segments.',
    ],
    debug: {
      brief: 'A GRO merge step that checks only the flow. One segment (seq 2448) was lost on the wire; the merged packet claims to hold bytes 1000..5343 although bytes 2448..3895 never arrived. Run the model.',
      code: "#include <stdio.h>\n\n// MODEL: a GRO merge step that checks only the flow. One flow, one held packet.\nstruct seg { unsigned seq, len; };\nunsigned held_seq, held_len;\nint held_segs = 0;\n\nvoid gro_receive(struct seg s) {\n    if (held_segs == 0) { held_seq = s.seq; held_len = s.len; held_segs = 1; return; }\n    held_len += s.len;                       // same flow, so merge\n    held_segs++;\n}\n\nint main(void) {\n    // the segment at seq 2448 was lost on the wire; the sender's next one arrives\n    struct seg in[] = { {1000, 1448}, {3896, 1448}, {5344, 1448} };\n    for (int i = 0; i < 3; i++) gro_receive(in[i]);\n    printf(\"up: seq %u, %u bytes from %d segments (claims bytes %u..%u)\\n\",\n           held_seq, held_len, held_segs, held_seq, held_seq + held_len - 1);\n    return 0;\n}\n",
      hint: 'What must be true of a segment\'s sequence number before its payload may be appended?',
      rootCause: 'The merge appends any segment of the flow without checking that it continues the held data. After the loss, seq 3896 is appended right after byte 2447, so the merged skb places 4344 bytes at 1000..5343: everything after the gap is at the wrong offset, and TCP would accept wrong data.',
      fix: 'Merge only if `s.seq == held_seq + held_len`; otherwise flush the held packet and start a new one with this segment (as tcp_gro_receive does). TCP then sees the gap and asks for the missing bytes.',
    },
    quiz: [
      { q: 'A flow holds a merged packet starting at seq 1000 with 2896 bytes. Which segment can be merged next?', options: ['seq 3896', 'seq 2448', 'seq 1000', 'Any segment of the flow'], answer: 0, explain: '1000 + 2896 = 3896: only the segment that continues the held data is merged.' },
      { q: 'Where does GRO run?', options: ['In software, in the NAPI poll, before IP and TCP', 'In the NIC hardware', 'In the TCP socket receive queue', 'In the qdisc'], answer: 0, explain: 'The driver passes frames to napi_gro_receive() in its poll; merged skbs then go up the stack.' },
      { q: 'Which received segment ends the merge immediately after being added?', options: ['One with PSH set', 'One with the same ACK number', 'One of a different flow', 'One exactly as long as the first'], answer: 0, explain: 'PSH (also URG, RST, SYN, FIN, or a short segment) flushes the held packet.' },
      { q: 'Why can a router forward GRO packets but has to turn LRO off?', options: ['GRO records the segment size, so the packet can be cut back exactly; LRO does not keep that information', 'LRO is slower', 'GRO packets are never larger than the MTU', 'LRO only works for UDP'], answer: 0, explain: 'gso_size and gso_segs let the transmit side recreate the original segments.' },
    ],
    practical: { task: 'Which ethtool option (the short feature name used with ethtool -K) turns GRO off on a device?', accept: ['gro off', 'gro', 'ethtool -k dev gro off', 'ethtool -k <dev> gro off'], hint: 'ethtool -K <dev> ??? off', explain: '`ethtool -K <dev> gro off`; `ethtool -k <dev>` shows it as generic-receive-offload.' },
  }),

  L({
    id: 'm13-offload.2', title: 'GSO: segmenting late in software',
    summary: 'With GSO (Generic Segmentation Offload) TCP builds one large skb, and the kernel cuts it into MSS-sized segments only just before the driver. Everything above runs once.',
    prerequisites: ['m13-offload.1'],
    intro: [
      'On transmit, TCP may not put more than the **MSS** (Maximum Segment Size) of payload in one packet. With a 1500-byte MTU that is 1460 bytes, or 1448 when TCP timestamps (12 bytes of options) are on. Building one skb per 1448 bytes would send each through IP, netfilter and the qdisc separately.',
      'Instead TCP builds one large skb (up to 64 KB of payload by default) and records how it must be cut: `skb_shinfo(skb)->gso_size` is the MSS, `gso_segs` the number of segments, `gso_type` the protocol (for example `SKB_GSO_TCPV4`). This **super-packet** goes through the stack once.',
      'Just before the driver, if the device cannot cut it itself, **GSO** (Generic Segmentation Offload) does it in software: `skb_gso_segment()` returns a list of normal skbs. Each gets a copy of the headers with its own TCP sequence number (start + offset), its own IP total length and IP id, and recomputed checksums. Flags such as PSH and FIN stay only on the last segment. **The number of segments is ⌈payload / MSS⌉**: the payload divided by `gso_size`, rounded up.',
    ],
    terms: [
      { term: 'MSS', meaning: 'Maximum Segment Size: the most TCP payload in one segment (1460 for MTU 1500, 1448 with timestamps).' },
      { term: 'GSO', meaning: 'Generic Segmentation Offload: cutting a large skb into MSS-sized segments in software, just before the driver.' },
      { term: 'Super-packet', meaning: 'One large skb carrying the payload of many future segments.' },
      { term: 'gso_size / gso_segs / gso_type', meaning: 'skb_shared_info fields: segment payload size, number of segments, protocol (SKB_GSO_TCPV4…).' },
    ],
    lab: { id: 'm13-gso', props: { mode: 'gso' }, caption: 'Set the payload and MSS and step the cut: each segment gets its own copy of the 52 bytes of headers, its own sequence number, IP id and total length; only the last keeps PSH.' },
    program: { code: "#include <stdio.h>\n\n// MODEL of GSO: cut one big TCP skb (gso_size = MSS) into segments, as skb_gso_segment() does.\nstruct seg { unsigned seq, payload, tot_len; int psh; };\n\nint segment(unsigned seq, unsigned payload, unsigned mss, struct seg *out) {\n    int n = 0;\n    for (unsigned off = 0; off < payload; off += mss, n++) {\n        unsigned len = payload - off < mss ? payload - off : mss;\n        out[n].seq = seq + off;                      // sequence number advances by bytes\n        out[n].payload = len;\n        out[n].tot_len = 20 + 32 + len;              // IPv4 header 20 + TCP 32 (with timestamps)\n        out[n].psh = off + len == payload;           // PSH stays only on the last segment\n    }\n    return n;\n}\n\nint main(void) {\n    struct seg s[8];\n    unsigned payload = 4000, mss = 1448;             // MSS for MTU 1500 with timestamps\n    int n = segment(1000, payload, mss, s);\n    printf(\"gso_size %u, payload %u -> gso_segs %u, cut into %d\\n\", mss, payload, (payload + mss - 1) / mss, n);\n    for (int i = 0; i < n; i++)\n        printf(\"  seg %d: seq %u payload %u ip.tot_len %u%s\\n\", i, s[i].seq, s[i].payload, s[i].tot_len, s[i].psh ? \" PSH\" : \"\");\n    return 0;\n}\n", note: 'A MODEL of what skb_gso_segment() produces for TCP over IPv4. Watch seq advance by 1448 bytes each time, ip.tot_len be 1500 for a full segment (20 + 32 + 1448), and the last segment carry the remaining 1104 bytes and PSH.' },
    internals: [
      '**Where.** In mainline v6.12 (net/core/dev.c), `validate_xmit_skb()` calls `netif_needs_gso(skb, features)`. If that is true, `skb_gso_segment()` runs the protocol\'s `gso_segment` callback (for TCP over IPv4 `tcp4_gso_segment()` → `tcp_gso_segment()` → `skb_segment()`). The driver receives the resulting list of skbs instead of the big one.',
      '**Not only TCP.** UDP GSO (socket option `UDP_SEGMENT`, used by QUIC implementations) and tunnel GSO types (for example VXLAN and GRE) use the same machinery. Because the work moves to the last moment, the stack also benefits when the device cannot segment at all.',
      '**Limits.** Details (optional): `ip -d link show lo` on the course machine printed `gso_max_size 65536 gso_max_segs 65535`. These cap how big a super-packet TCP may build for that device. `ethtool -k` shows the switch as `generic-segmentation-offload`.',
    ],
    experiments: [
      'Example 1: payload 4000, MSS 1448: ⌈4000 / 1448⌉ = 3 segments of 1448, 1448 and 4000 − 2896 = 1104 bytes. Their sequence numbers are 1000, 2448 and 3896.',
      'Example 2: a full segment has IP total length 20 (IPv4 header) + 32 (TCP header with timestamps) + 1448 = 1500, exactly the MTU. The last one is 20 + 32 + 1104 = 1156.',
      'Example 3: a 64 000-byte super-packet with MSS 1448 becomes ⌈64000 / 1448⌉ = 45 segments: 44 full ones (63 712 bytes) and one of 288 bytes. Everything above the driver handled it once instead of 45 times.',
      'In the program, set MSS to 1460 and the TCP header to 20 (no timestamps). The IP total length of a full segment is still 1500.',
    ],
    debug: {
      brief: 'A segmenter cuts a 4000-byte super-packet with MSS 1448 but reports "sent 2896 of 4000 bytes". Run the model.',
      code: "#include <stdio.h>\n\n// MODEL: a GSO segmenter that first works out how many segments it needs.\nint main(void) {\n    unsigned seq = 1000, payload = 4000, mss = 1448, sent = 0;\n    unsigned nsegs = payload / mss;                  // how many segments?\n    for (unsigned i = 0; i < nsegs; i++) {\n        unsigned len = payload - i * mss < mss ? payload - i * mss : mss;\n        printf(\"seg %u: seq %u payload %u\\n\", i, seq + i * mss, len);\n        sent += len;\n    }\n    printf(\"sent %u of %u bytes\\n\", sent, payload);\n    return 0;\n}\n",
      hint: 'How many segments does 4000 / 1448 give in integer arithmetic?',
      rootCause: '`payload / mss` is integer division and rounds down: 4000 / 1448 = 2. The last, partial segment (1104 bytes) is never produced.',
      fix: 'Round up: `nsegs = (payload + mss - 1) / mss`, which gives 3 (the kernel\'s DIV_ROUND_UP). The loop then sends 1448 + 1448 + 1104 = 4000 bytes.',
    },
    quiz: [
      { q: 'A TCP skb has 4000 bytes of payload and gso_size 1448. How many segments go on the wire?', options: ['3', '2', '4', '1'], answer: 0, explain: '1448 + 1448 + 1104 = 4000: three segments.' },
      { q: 'Where does segmentation happen when the NIC cannot do it?', options: ['In skb_gso_segment(), called from validate_xmit_skb() just before the driver', 'In tcp_sendmsg()', 'In the receiving host', 'It does not: TCP then builds MSS-sized skbs'], answer: 0, explain: 'GSO keeps big skbs through the stack and segments in software at the last moment.' },
      { q: 'Which header field is NOT simply copied into every GSO segment?', options: ['The TCP sequence number', 'The source port', 'The destination address', 'The IP protocol number'], answer: 0, explain: 'Each segment\'s sequence number is the start plus its offset; ports and addresses are the same.' },
      { q: 'What is the MSS for a 1500-byte MTU, IPv4, with TCP timestamps?', options: ['1448', '1460', '1500', '1480'], answer: 0, explain: '1500 − 20 (IP) − 20 (TCP) − 12 (timestamp option) = 1448.' },
    ],
    practical: { task: 'How many segments does GSO make from 10000 bytes of TCP payload with gso_size 1448?', accept: ['7'], hint: 'Round 10000 / 1448 up.', explain: '⌈10000 / 1448⌉ = 7: six full segments (8688 bytes) and one of 1312.' },
  }),

  L({
    id: 'm13-offload.3', title: 'TSO: segmentation in the NIC',
    summary: 'With TSO (TCP Segmentation Offload) the driver hands the large skb to the NIC, which cuts it into segments in hardware. The kernel falls back to GSO only when the device lacks a needed feature.',
    prerequisites: ['m13-offload.2'],
    intro: [
      'GSO moves segmentation to the last moment, but the CPU still copies headers and builds one skb per segment. **TSO** (TCP Segmentation Offload) moves the cut into the **NIC**. The driver gives the device the whole super-packet (headers once, payload as fragments) together with the MSS. The hardware sends ⌈payload / MSS⌉ frames, filling in sequence numbers, IP ids, lengths and checksums itself.',
      'A device announces what it can do in its **device features** bits: `NETIF_F_TSO` for TCP over IPv4, `NETIF_F_TSO6` for IPv6, `NETIF_F_TSO_ECN` for super-packets that carry the ECN CWR flag, and more. Before handing an skb to the driver, the kernel compares the skb\'s `gso_type` bits with these features. **The device must have every bit the skb needs.** If it does, the skb goes to the driver whole (TSO); if not, GSO cuts it in software first.',
      '`ethtool -k` shows these features by name. On the course machine the virtual NIC enp1s0 printed `tcp-segmentation-offload: on` and, under it, `tx-tcp-segmentation: on` (that is NETIF_F_TSO). `ethtool -K <dev> tso off` turns it off, and GSO takes over. The largest super-packet a device accepts for TSO is its **tso_max_size**.',
    ],
    terms: [
      { term: 'TSO', meaning: 'TCP Segmentation Offload: the NIC cuts a large TCP skb into MSS-sized frames.' },
      { term: 'Device features', meaning: 'Bits (NETIF_F_*) in which a driver announces offloads its device supports.' },
      { term: 'NETIF_F_TSO / NETIF_F_TSO6', meaning: 'Device can segment TCP over IPv4 / IPv6.' },
      { term: 'NETIF_F_TSO_ECN', meaning: 'Device can segment super-packets carrying the ECN CWR flag correctly.' },
      { term: 'tso_max_size', meaning: 'The largest super-packet the device accepts for TSO.' },
    ],
    lab: { id: 'm13-gso', props: { mode: 'tso' }, caption: 'In **TSO** mode the big skb crosses the driver once and is cut in the NIC; compare the bytes on the wire with the payload to see the header copies the hardware adds.' },
    program: { code: "#include <stdio.h>\n\n// MODEL of the transmit decision (validate_xmit_skb -> netif_needs_gso -> net_gso_ok).\n// Bit values are the model's own; in Linux, SKB_GSO_* bits line up with NETIF_F_TSO, NETIF_F_TSO_ECN, ...\nenum { GSO_TCPV4 = 1, GSO_TCP_ECN = 4, GSO_TCPV6 = 16 };\n\nvoid xmit(const char *dev, unsigned features, unsigned gso_type, unsigned payload, unsigned mss) {\n    unsigned segs = (payload + mss - 1) / mss;\n    if ((features & gso_type) == gso_type)          // the device can do every part of it\n        printf(\"%s: TSO - driver gets 1 skb of %u bytes, NIC puts %u frames on the wire\\n\", dev, payload, segs);\n    else                                             // software fallback just before the driver\n        printf(\"%s: GSO - skb_gso_segment() makes %u skbs, driver gets %u\\n\", dev, segs, segs);\n}\n\nint main(void) {\n    unsigned tso_nic = GSO_TCPV4 | GSO_TCPV6 | GSO_TCP_ECN, v4_only = GSO_TCPV4, none = 0;\n    xmit(\"eth0\", tso_nic, GSO_TCPV4, 64000, 1448);\n    xmit(\"eth1\", v4_only, GSO_TCPV6, 64000, 1428);   // IPv6 header is 20 bytes longer\n    xmit(\"eth2\", none, GSO_TCPV4, 64000, 1448);\n    xmit(\"eth1\", v4_only, GSO_TCPV4 | GSO_TCP_ECN, 64000, 1448);\n    return 0;\n}\n", note: 'A MODEL of the transmit decision: the bit values are the model\'s own, but the test `(features & gso_type) == gso_type` is the one net_gso_ok() makes. Watch eth1 take IPv6 work back into software because it only has the IPv4 bit, and the last line fall back to GSO because the skb also needs the ECN bit.' },
    internals: [
      '**The test.** In the Linux 7.0 headers, `netif_needs_gso(skb, features)` is true when the skb is a GSO skb and either `skb_gso_ok()` fails or its `ip_summed` is neither CHECKSUM_PARTIAL nor CHECKSUM_UNNECESSARY. `net_gso_ok()` shifts the `gso_type` bits into the feature range (`gso_type << NETIF_F_GSO_SHIFT`) and requires `(features & feature) == feature`. Build-time checks keep `SKB_GSO_TCPV4` aligned with `NETIF_F_TSO` and `SKB_GSO_TCP_ECN` with `NETIF_F_TSO_ECN`.',
      '**In the driver.** Many drivers (Intel\'s, for example) write a **context descriptor** (header lengths, MSS) and then data descriptors for the head and each fragment into their transmit ring. The NIC then emits the frames. For TCP, TSO implies checksum offload: the stack leaves the checksums for the device (CHECKSUM_PARTIAL, next part).',
      '**Limits.** Details (optional): `ip -d link show lo` on the course machine printed `tso_max_size 524280 tso_max_segs 65535`. Allowing super-packets above 64 KB where the device supports it is called **BIG TCP**. Packet captures on a TSO sender show the big skbs (tcpdump taps in before the driver), not the frames on the wire.',
    ],
    experiments: [
      'Example 1: eth0 has TSO for IPv4, so the 64 000-byte skb crosses the driver once and the NIC sends ⌈64000 / 1448⌉ = 45 frames. The CPU built one skb, not 45.',
      'Example 2: eth1 has only the IPv4 bit. An IPv6 skb (`GSO_TCPV6`) fails `(features & gso_type) == gso_type`, so GSO makes ⌈64000 / 1428⌉ = 45 skbs (MSS 1428: the IPv6 header is 40 bytes instead of 20).',
      'Example 3: the last skb needs `GSO_TCPV4 | GSO_TCP_ECN` (5); eth1 has only 1, and `1 & 5 = 1 ≠ 5`, so it is segmented in software even though the device does have TSO.',
      'On a test machine with a real NIC, run `ethtool -K <dev> tso off` and compare CPU use of a bulk transfer before and after.',
    ],
    debug: {
      brief: 'A transmit path decides that a NIC with TSO but without TSO_ECN can segment an skb that carries CWR. On real hardware the receiver then sees CWR on every segment. Run the model.',
      code: "#include <stdio.h>\n\n// MODEL: decide whether a device can segment an skb itself (TSO) or GSO must do it.\nenum { GSO_TCPV4 = 1, GSO_TCP_ECN = 4 };\n\nint device_can_segment(unsigned features, unsigned gso_type) {\n    return (features & gso_type) != 0;\n}\n\nint main(void) {\n    unsigned nic = GSO_TCPV4;                        // TSO, but no TSO_ECN\n    unsigned skb = GSO_TCPV4 | GSO_TCP_ECN;          // this skb carries CWR\n    printf(\"%s\\n\", device_can_segment(nic, skb) ? \"hand the big skb to the NIC\" : \"segment in software (GSO)\");\n    return 0;\n}\n",
      hint: 'The skb needs two bits. What does `features & gso_type` test?',
      rootCause: '`(features & gso_type) != 0` is true if the device has ANY of the needed bits. The skb needs TCPV4 and TCP_ECN; the device has only TCPV4, so it gets work it cannot do correctly (a device without TSO_ECN may copy CWR into every segment, while only the first may carry it).',
      fix: 'Require all bits: `return (features & gso_type) == gso_type;`, as net_gso_ok() does. The model then prints "segment in software (GSO)".',
    },
    quiz: [
      { q: 'What does the NIC receive from the driver when TSO is used?', options: ['One large skb (headers once, payload as fragments) and the MSS', 'Ready-made MSS-sized frames', 'Only the payload', 'A list of skbs from skb_gso_segment()'], answer: 0, explain: 'The device does the cut and writes each frame\'s headers itself.' },
      { q: 'A device has NETIF_F_TSO only. What happens to a GSO skb of type SKB_GSO_TCPV6?', options: ['GSO segments it in software before the driver', 'The NIC segments it', 'It is dropped', 'TCP rebuilds it as MSS-sized skbs'], answer: 0, explain: 'The device lacks the TSO6 bit, so netif_needs_gso() is true.' },
      { q: 'Which ethtool -k line corresponds to NETIF_F_TSO?', options: ['tx-tcp-segmentation', 'generic-segmentation-offload', 'generic-receive-offload', 'rx-checksumming'], answer: 0, explain: 'tx-tcp-segmentation (under tcp-segmentation-offload) is the TSO bit for IPv4.' },
      { q: 'Why does tcpdump on a TSO sender show TCP packets much larger than the MTU?', options: ['It captures the skb before the driver, before the NIC cuts it', 'The NIC sends jumbo frames', 'tcpdump merges packets', 'The MTU is ignored with TSO'], answer: 0, explain: 'The capture point is in the stack; segmentation happens later, in hardware.' },
    ],
    practical: { task: 'Write the C condition (as net_gso_ok() uses it) that is true when the bitmask features contains every bit of gso_type.', accept: ['(features & gso_type) == gso_type', '(features&gso_type)==gso_type', 'gso_type == (features & gso_type)', '(gso_type & features) == gso_type'], hint: 'Mask, then compare with the bits you need.', explain: '(features & gso_type) == gso_type: the masked value keeps only the needed bits the device has, and must equal all of them.' },
  }),

  L({
    id: 'm13-offload.4', title: 'Checksum offload',
    summary: 'Checksum offload lets the NIC compute TCP/UDP checksums on transmit (CHECKSUM_PARTIAL, with csum_start and csum_offset). On receive the NIC reports what it checked (CHECKSUM_UNNECESSARY or CHECKSUM_COMPLETE).',
    prerequisites: ['m13-offload.3'],
    intro: [
      'IPv4 headers, TCP and UDP carry the **Internet checksum** (RFC 1071): the one\'s-complement sum of all 16-bit words, with carries folded back in, then inverted. TCP and UDP (RFC 768, RFC 9293) also cover a **pseudo-header**: source and destination address, protocol number and the TCP/UDP length. Computing it means reading every payload byte, so Linux lets the NIC do it. The skb field **ip_summed** says who did what.',
      'On **transmit** the stack can mark an skb **CHECKSUM_PARTIAL**. It puts only the pseudo-header sum (folded, not inverted) into the checksum field. It sets `csum_start` (where the TCP/UDP header begins) and `csum_offset` (where the checksum field is, counted from csum_start). The skbuff.h documentation says the driver must checksum the packet from csum_start to the end and write the result at csum_start + csum_offset. Because the field already holds the pseudo-header sum, the device needs no protocol knowledge.',
      'On **receive** the driver reports what the NIC checked: **CHECKSUM_NONE** (nothing; software must verify), **CHECKSUM_UNNECESSARY** (the device parsed the headers and verified the TCP/UDP checksum), or **CHECKSUM_COMPLETE** (the device summed the whole packet and put that raw sum in `skb->csum`, so any layer can check its part cheaply).',
    ],
    terms: [
      { term: 'Internet checksum', meaning: 'Inverted one\'s-complement sum of 16-bit words (RFC 1071), used by IPv4, TCP, UDP, ICMP.' },
      { term: 'Pseudo-header', meaning: 'Source and destination address, protocol and length, included in the TCP/UDP checksum but not sent as a header.' },
      { term: 'ip_summed', meaning: 'skb checksum state: CHECKSUM_NONE 0, UNNECESSARY 1, COMPLETE 2, PARTIAL 3.' },
      { term: 'CHECKSUM_PARTIAL', meaning: 'Transmit: the device must sum from csum_start to the end and store the result at csum_start + csum_offset.' },
      { term: 'CHECKSUM_UNNECESSARY', meaning: 'Receive: the device verified the checksum.' },
      { term: 'CHECKSUM_COMPLETE', meaning: 'Receive: the device put the sum of the whole packet in skb->csum.' },
    ],
    program: { code: "#include <stdio.h>\n#include <stdint.h>\n\n// MODEL of transmit checksum offload (CHECKSUM_PARTIAL) for one IPv4/UDP packet.\nuint32_t sum16(const uint8_t *p, int n, uint32_t s) {   // RFC 1071 sum of 16-bit words, carries kept\n    for (int i = 0; i < n; i += 2) s += (uint32_t)(p[i] << 8 | p[i + 1]);\n    return s;\n}\nuint16_t fold(uint32_t s) { while (s >> 16) s = (s & 0xffff) + (s >> 16); return (uint16_t)s; }\n\nint main(void) {\n    uint8_t pkt[32] = { 0x45, 0, 0, 32, 0, 1, 0x40, 0, 64, 17, 0, 0, 10, 0, 0, 1, 10, 0, 0, 2,  // IPv4\n                        0x30, 0x39, 0, 53, 0, 12, 0, 0,  'p', 'i', 'n', 'g' };                 // UDP + data\n    // stack: put only the pseudo-header sum (src, dst, protocol 17, UDP length 12) in the field\n    uint16_t pseudo = fold(sum16(pkt + 12, 8, 17 + 12));\n    int csum_start = 20, csum_offset = 6;               // UDP starts at 20; its check field is 6 bytes in\n    pkt[26] = (uint8_t)(pseudo >> 8); pkt[27] = (uint8_t)pseudo;\n    printf(\"stack: CHECKSUM_PARTIAL, csum_start %d, csum_offset %d, field holds 0x%04x\\n\", csum_start, csum_offset, pseudo);\n    // NIC: sum from csum_start to the end, complement, store at csum_start + csum_offset\n    uint16_t c = (uint16_t)~fold(sum16(pkt + csum_start, 32 - csum_start, 0));\n    pkt[csum_start + csum_offset] = (uint8_t)(c >> 8); pkt[csum_start + csum_offset + 1] = (uint8_t)c;\n    printf(\"NIC: UDP checksum 0x%04x stored at byte %d\\n\", c, csum_start + csum_offset);\n    // receiver with CHECKSUM_NONE: pseudo-header + whole UDP segment must fold to 0xffff\n    printf(\"receiver: sum = 0x%04x\\n\", fold(sum16(pkt + 20, 12, sum16(pkt + 12, 8, 17 + 12))));\n    return 0;\n}\n", note: 'A MODEL of one IPv4/UDP packet with 4 data bytes. Watch the stack store only the pseudo-header sum (0x1420) in the UDP checksum field, the "NIC" sum bytes 20..31 and write 0xdc94 at byte 26 (20 + 6), and the receiver\'s full check fold to 0xffff, which means correct.' },
    internals: [
      '**The values.** From the Linux 7.0 headers (`include/linux/skbuff.h`): `CHECKSUM_NONE 0`, `CHECKSUM_UNNECESSARY 1`, `CHECKSUM_COMPLETE 2`, `CHECKSUM_PARTIAL 3`. In the sk_buff, `csum` shares a union with `{ __u16 csum_start; __u16 csum_offset; }`; in the kernel csum_start counts from `skb->head`, while the model counts from the start of the packet. TCP over IPv4 prepares the field with `th->check = ~tcp_v4_check(len, saddr, daddr, 0)`, the folded pseudo-header sum.',
      '**Device features.** Devices announce transmit checksumming with `NETIF_F_HW_CSUM` (any protocol, through csum_start/csum_offset) or the deprecated `NETIF_F_IP_CSUM` / `NETIF_F_IPV6_CSUM` (plain TCP/UDP only), and receive checksumming with `NETIF_F_RXCSUM`. If the device cannot handle a CHECKSUM_PARTIAL skb, `validate_xmit_skb()` calls `skb_csum_hwoffload_help()`, which computes it in software with `skb_checksum_help()`.',
      '**On the machine.** Details (optional): on the course machine `ethtool -k enp1s0` printed `rx-checksumming: on [fixed]`, `tx-checksumming: on`, `tx-checksum-ipv4: off [fixed]` and `tx-checksum-ip-generic: on` (that is NETIF_F_HW_CSUM). tcpdump on a sender often reports "incorrect" TCP/UDP checksums for this reason: it sees the packet before the NIC fills the field in. For UDP over IPv4 a computed checksum of 0 is sent as 0xffff, because 0 means "no checksum" (RFC 768).',
    ],
    experiments: [
      'Example 1: the pseudo-header here is 10.0.0.1, 10.0.0.2, protocol 17 and UDP length 12. Its 16-bit words are 0x0a00 + 0x0001 + 0x0a00 + 0x0002 + 17 + 12 = 0x1420, which the stack stores in bytes 26-27.',
      'Example 2: the NIC sums bytes 20..31 (UDP header with 0x1420 in its check field, then "ping"), folds, inverts, and gets 0xdc94. A Python check over pseudo-header + UDP segment with a zero check field gives the same 0xdc94.',
      'Example 3: the receiver adds the pseudo-header to the whole UDP segment, now including 0xdc94. A correct packet always folds to 0xffff (its inverse is 0). With CHECKSUM_UNNECESSARY the stack would skip this step entirely.',
      'Change one data byte after the NIC step (for example \'p\' to \'q\') and run again: the receiver\'s sum is no longer 0xffff.',
    ],
    debug: {
      brief: 'A forwarding function changes TTL from 64 to 63 and recomputes the IPv4 header checksum in software, but every receiver rejects the packet: re-checking the header gives 0xac46 instead of 0x0000. Run the model.',
      code: "// MODEL: fill in the checksum of an IPv4 header in software (see the lesson program).\n#include <stdio.h>\n#include <stdint.h>\n#include <stddef.h>\n\nuint16_t csum(const uint8_t *p, size_t n) {\n    uint32_t sum = 0;\n    for (size_t i = 0; i + 1 < n; i += 2) sum += (uint32_t)(p[i] << 8 | p[i + 1]);\n    while (sum >> 16) sum = (sum & 0xffff) + (sum >> 16);\n    return (uint16_t)~sum;\n}\n\nint main(void) {\n    // a header that was forwarded: TTL went from 64 to 63, the old checksum is still in it\n    uint8_t ip[20] = { 0x45, 0x00, 0x05, 0xdc, 0x1c, 0x46, 0x40, 0x00, 0x3f, 0x06,\n                       0xac, 0x46, 0xac, 0x10, 0x0a, 0x63, 0xac, 0x10, 0x0a, 0x0c };\n    uint16_t c = csum(ip, sizeof ip);                 // recompute over the header...\n    ip[10] = (uint8_t)(c >> 8); ip[11] = (uint8_t)c;  // ...and store it\n    printf(\"stored checksum 0x%04x\\n\", c);\n    printf(\"receiver's check over the header: 0x%04x (must be 0x0000)\\n\", csum(ip, sizeof ip));\n    return 0;\n}\n",
      hint: 'What value is in the checksum field (bytes 10 and 11) while csum() runs over the header?',
      rootCause: 'The checksum is defined over the header with its checksum field set to zero. Here the old checksum (0xac46) is still in bytes 10-11 while summing, so the new value is wrong.',
      fix: 'Zero the field before computing: `ip[10] = ip[11] = 0; c = csum(ip, 20);` then store it. In the kernel `ip_send_check()` does `iph->check = 0; iph->check = ip_fast_csum(iph, iph->ihl);`, and forwarding uses the incremental `ip_decrease_ttl()` instead.',
    },
    quiz: [
      { q: 'What does the stack put in the TCP/UDP checksum field of a CHECKSUM_PARTIAL skb?', options: ['Only the pseudo-header sum', 'The final checksum', 'Zero', 'The IP header checksum'], answer: 0, explain: 'The device sums from csum_start (which includes that field) and writes the final value at csum_start + csum_offset.' },
      { q: 'A received skb is marked CHECKSUM_UNNECESSARY. What does TCP do with its checksum?', options: ['Trusts the device\'s verification and skips its own', 'Recomputes it', 'Drops the packet', 'Reads skb->csum'], answer: 0, explain: 'UNNECESSARY means the device already verified it; skb->csum is undefined in that case.' },
      { q: 'For a UDP header that starts 20 bytes into the packet, what is csum_offset?', options: ['6', '26', '20', '16'], answer: 0, explain: 'The UDP checksum field is 6 bytes into the UDP header; csum_start + csum_offset is the field\'s position.' },
      { q: 'Which receive state gives the raw sum of the whole packet in skb->csum?', options: ['CHECKSUM_COMPLETE', 'CHECKSUM_UNNECESSARY', 'CHECKSUM_PARTIAL', 'CHECKSUM_NONE'], answer: 0, explain: 'COMPLETE: the device summed everything; each layer can verify its part from that sum.' },
    ],
    practical: { task: 'Which ip_summed value tells the NIC to finish the TCP or UDP checksum using csum_start and csum_offset? (the constant name)', accept: ['checksum_partial', 'checksum_partial (3)'], hint: 'The stack did only part of the work.', explain: '`CHECKSUM_PARTIAL` (3): the device completes the checksum from csum_start and writes it at csum_start + csum_offset.' },
  }),
];
