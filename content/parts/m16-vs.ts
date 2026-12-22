import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 16, status: 'ready' });

// m16-vs split into two parts: Virtual test evidence -> Physical validation.
// VS facts checked against public upstream sonic-sairedis vslib (HostInterfaceInfo.cpp,
// SwitchStateBaseHostif.cpp, saivs.h), sonic-buildimage platform/vs, sonic-swss tests/conftest.py and
// sonic-mgmt tests/. Hardware facts are kept vendor-neutral. Programs are user-space models.
export const parts: Lesson[] = [
  L({
    id: 'm16-vs.1', title: 'Virtual test evidence: what SONiC VS proves',
    summary: 'SONiC VS runs the real control plane over a software SAI that only stores objects. vslib threads copy frames between a wire interface and a tap, and the Linux kernel forwards them, so VS proves the control plane, not the data plane.',
    prerequisites: ['m16-sdk', 'm16-trace-l3'],
    intro: [
      '**SONiC VS** (virtual switch) is SONiC built for `platform/vs` in sonic-buildimage: a KVM image or the Docker image `docker-sonic-vs`, running on an ordinary computer. Everything above SAI is the same code you traced in the previous lessons: the CLI, Redis, the managers, orchagent, sairedis and syncd. Only the SAI library differs: syncd loads **libsaivs / vslib** (the sonic-sairedis `vslib` directory) instead of a vendor SAI.',
      'libsaivs is a filing clerk, not a machine. It implements SAI calls by storing the objects in memory and checking them against the SAI metadata. It has **no packet-processing pipeline**: creating a route entry records the route; it does not make any packet follow it.',
      'Packets still move, through host interfaces. For each port vslib creates a **tap device** with the port\'s name (Ethernet0) and pairs it with a Linux interface that acts as the wire: `vEthernet0` by default, or the interface a lane map file names (eth1 …). Two threads per port, `veth2tap_fun` and `tap2veth_fun`, copy every frame between the pair. The Linux kernel then bridges and routes, using the netdevs, the Bridge and the routes that vlanmgrd, intfmgrd and zebra configured: a **kernel data plane**.',
      'So **a VS test is evidence about the control plane**. It shows that a command produced the right CONFIG_DB, APPL_DB and ASIC_DB entries, that daemons handled dependencies and retries, that FRR exchanged routes. When a packet arrives on VS, Linux forwarded it, not anything that SAI programmed.',
    ],
    terms: [
      { term: 'SONiC VS', meaning: 'Virtual switch build of SONiC (platform/vs) for testing on a PC or VM.' },
      { term: 'libsaivs / vslib', meaning: 'Software SAI implementation that stores objects and connects tap devices; it has no forwarding pipeline.' },
      { term: 'tap device', meaning: 'A virtual Linux netdev whose frames a user-space program reads and writes through a file descriptor (/dev/net/tun).' },
      { term: 'veth', meaning: 'A virtual Ethernet pair: what enters one end leaves the other; used to connect namespaces or containers.' },
      { term: 'Kernel data plane', meaning: 'Forwarding done by the Linux network stack (bridge, IP routing) instead of an ASIC.' },
    ],
    program: { code: String.raw`#include <stdio.h>

// A model of SONiC VS's copy thread (veth2tap_fun in sonic-sairedis vslib):
// frames arriving on the wire interface vEthernet0 are copied to the tap
// Ethernet0, where the Linux kernel forwards them. Frames are modelled by length.
#define ETH_FRAME_BUFFER_SIZE 0x4000            // vslib's buffer: 16384 bytes
#define ETH_HLEN 14                             // sizeof(struct ethhdr)

int main(void) {
    int wire[5] = {64, 1514, 9100, 10, 60};
    long frames = 0, bytes = 0;
    for (int i = 0; i < 5; i++) {
        if (wire[i] < ETH_HLEN) {
            printf("vEthernet0: %d bytes, shorter than an Ethernet header: skipped\n", wire[i]);
            continue;
        }
        printf("vEthernet0 -> Ethernet0 (tap): %d bytes\n", wire[i]);
        frames++;
        bytes += wire[i];
    }
    printf("copied %ld frames, %ld bytes, each one through user space\n", frames, bytes);
    printf("buffer %d bytes > largest frame %d\n", ETH_FRAME_BUFFER_SIZE, 9100);
    return 0;
}
`, note: 'A model, not vslib itself: the real thread reads from a packet socket and writes to the tap file descriptor. Watch the length check skip the 10-byte frame, as vslib does for anything shorter than an Ethernet header, and note what is missing: no lookup, no ACL, no policer. Whatever reaches the tap is up to the kernel.' },
    internals: [
      '**Receive.** The real loop (upstream HostInterfaceInfo.cpp, abridged) calls `recvmsg` on an AF_PACKET socket bound to the wire interface. The buffer is `ETH_FRAME_BUFFER_SIZE`, defined as 0x4000 in SwitchStateBaseHostif.cpp, comfortably above SONiC\'s default port MTU of 9100. Frames shorter than `sizeof(ethhdr)` are logged and skipped.',
      '**Imitate the ASIC.** `addVlanTag` restores the 802.1Q tag that the kernel reports separately in packet auxiliary data, so the kernel bridge sees the frame as it arrived. `async_process_packet_for_fdb_event` inspects the source MAC, so vslib can generate the **FDB learn notifications** a real ASIC would send. FdbOrch learns MACs on VS too, and FDB code paths can be tested.',
      '**Deliver.** Then `sendTo(m_tapfd, …)` writes the frame to the tap, and the kernel takes over.',
      '**Test.** VS is the standard place to test SONiC software. sonic-swss runs its Python "dvs" tests (tests/conftest.py, class DockerVirtualSwitch) against `docker-sonic-vs`: they apply configuration, then check the ASIC_DB contents. That is exactly the part VS models faithfully. libsaivs can also present itself as one of a few switch types, selected with the SAI_VS_SWITCH_TYPE key in saivs.h.',
    ],
    experiments: [
      'Example 1: on VS, `config vlan add 100` creates `ASIC_STATE:SAI_OBJECT_TYPE_VLAN:oid:0x26…` in ASIC_DB just as on hardware, because everything down to the SAI call is the same code. A test that checks this key proves the control-plane path.',
      'Example 2: on VS, a ping from a neighbor to 10.0.0.1 on Ethernet4 is answered. The frame goes wire → vslib thread → tap Ethernet0 → Linux, which owns 10.0.0.1. The IP2ME route in ASIC_DB played no part.',
      'Example 3: on VS, a routed packet from Ethernet4 to Ethernet8 is forwarded by the Linux routing table (`ip route`), which zebra fills. If the SAI route were missing from ASIC_DB but present in the kernel, the packet would still arrive.',
      'In the program, add a 20 000-byte frame to the wire array. What would a real copy thread with a 16 384-byte buffer do with it? (See the debug exercise.)',
    ],
    debug: {
      brief: 'A rewrite of the copy thread uses a buffer "big enough for an Ethernet frame". Small packets work, but jumbo frames arrive on Ethernet0 cut to 1514 bytes and fail their checksums. This model copies frames the way recv() does on a packet socket.',
      code: String.raw`#include <stdio.h>

// Copy thread with a fixed buffer. Like recv() on a packet socket, a frame
// longer than the buffer is cut to the buffer size; the rest is discarded.
#define BUF_SIZE 1514                           // "an Ethernet frame is at most 1514 bytes"

int copy_frame(int len) {
    return len < BUF_SIZE ? len : BUF_SIZE;
}

int main(void) {
    int frames[3] = {64, 1514, 9100};
    for (int i = 0; i < 3; i++) {
        printf("wire %d bytes -> tap %d bytes\n", frames[i], copy_frame(frames[i]));
    }
    return 0;
}
`,
      hint: 'What is the default MTU of a SONiC port, and what does recv() do with the part of a datagram that does not fit?',
      rootCause: 'SONiC ports default to MTU 9100, so 9100-byte frames are normal. On a datagram or packet socket, recv returns at most the buffer size and silently discards the rest of the frame unless MSG_TRUNC is used to detect it. With a 1514-byte buffer the jumbo frame is cut; vslib uses a 16 KiB buffer (0x4000) for this reason.',
      fix: 'Size the buffer for the largest frame plus headers (vslib: 0x4000) and detect truncation (MSG_TRUNC makes recv return the real length; recvmsg reports it in msg_flags) instead of forwarding a cut frame.',
    },
    quiz: [
      { q: 'On SONiC VS, which component actually routes a transit packet?', options: ['The Linux kernel', 'libsaivs', 'orchagent', 'syncd'], answer: 0, explain: 'vslib only copies frames between the wire interface and the tap; the kernel IP stack routes them.' },
      { q: 'A test on VS shows ASIC_DB contains the right ACL entry. What has it proven?', options: ['The control plane produced the right SAI objects', 'The ACL drops packets at line rate', 'The vendor SAI supports the ACL', 'The TCAM has room'], answer: 0, explain: 'VS verifies everything down to the SAI calls; hardware behaviour needs a real ASIC.' },
      { q: 'How does VS produce FDB learn events for orchagent?', options: ['vslib inspects the source MACs of frames it copies and generates notifications', 'It cannot', 'The kernel bridge sends them to syncd', 'fdbsyncd invents them'], answer: 0, explain: 'async_process_packet_for_fdb_event in the copy loop.' },
      { q: 'In the lesson program, how many bytes are copied in total?', options: ['10738', '10748', '9100', '1578'], answer: 0, explain: '64 + 1514 + 9100 + 60 = 10738; the 10-byte frame is skipped.' },
    ],
    practical: { task: 'What is vslib\'s ETH_FRAME_BUFFER_SIZE in decimal?', accept: ['16384'], hint: '0x4000.', explain: '0x4000 = 4 × 4096 = 16384 bytes, comfortably above a 9100-byte jumbo frame.' },
  }),

  L({
    id: 'm16-vs.2', title: 'Physical validation: what only hardware shows',
    summary: 'On a physical switch the same SAI objects become ASIC table entries. ACL matching, CoPP rates, buffers, queues, counters and timing can be measured there, and none of them can be validated on VS.',
    prerequisites: ['m16-vs.1'],
    intro: [
      'On a **physical switch** the configuration you traced becomes entries in the ASIC\'s tables. Transit packets never reach the CPU. ACLs and policers act at **line rate** inside the pipeline. Only trapped packets (protocols, packets for the switch, samples) take the CPU path of lesson m16-sdk.',
      '**Behaviour that exists only in hardware can only be validated on hardware.** Whether an ACL entry really matches in the TCAM. Whether a CoPP policer holds the CPU to its rate. How each **buffer and queue** behaves under congestion (drops, pause frames, scheduling). What the ASIC\'s counters report. How long forwarding takes. How the table sizes of a given chip limit routes, neighbors or ACL entries.',
      'Vendor differences surface at SAI. A vendor SAI may not implement an attribute or object type that libsaivs accepts. It may apply it differently, or run out of a hardware resource. A VS test cannot see any of this, because the SAI it calls is not the vendor\'s.',
      'In practice the two complement each other. VS answers "did the software ask for the right thing?" by checking ASIC_DB. Hardware answers "does the switch do it?" with a **traffic test**: send packets, count what arrives, read the counters. Upstream sonic-mgmt runs such tests: it has test directories for acl, copp and sflow, and uses **PTF** to send and capture packets.',
    ],
    terms: [
      { term: 'Line rate', meaning: 'The maximum rate a port can carry; ASIC features such as ACLs must keep up with it.' },
      { term: 'Buffer and queue', meaning: 'Memory in the ASIC where packets wait for an egress port; how it fills and drops matters under congestion.' },
      { term: 'Traffic test', meaning: 'A test that sends real packets and checks what arrives, as opposed to checking database contents.' },
      { term: 'PTF', meaning: 'Packet Test Framework: Python tooling used by sonic-mgmt to send and capture packets on test ports.' },
    ],
    program: { code: String.raw`#include <stdio.h>

// What a CoPP test measures: 10000 BGP packets/s offered for 3 s, in 100 ms ticks.
// Hardware: the queue4_group1 policer (CIR 6000 pps, CBS 6000) limits what
// reaches the CPU. VS: libsaivs stores the policer but nothing enforces it.
int main(void) {
    long cbs = 6000, tokens = 6000, hw_cpu = 0, vs_cpu = 0;
    for (int tick = 1; tick <= 30; tick++) {
        tokens += 600;                          // CIR 6000/s = 600 per 100 ms
        if (tokens > cbs) {
            tokens = cbs;
        }
        long offered = 1000;                    // 10000 pps for 100 ms
        long passed = offered < tokens ? offered : tokens;
        tokens -= passed;
        hw_cpu += passed;
        vs_cpu += offered;
        if (tick % 10 == 0) {
            printf("after %d s: hardware CPU got %ld, VS kernel got %ld\n", tick / 10, hw_cpu, vs_cpu);
        }
    }
    return 0;
}
`, note: 'A model of the measurement a hardware CoPP test makes. Step the loop and watch tokens: the full bucket lets the first second through, then the rate settles at 600 per tick, 6000 per second (the third second adds exactly 6000). The VS column grows by 10000 every second: nothing in its data path applies the policer.' },
    internals: [
      '**Forwarding.** On VS, lookups, rewrites and TTL handling are Linux\'s. The SAI route table in vslib can disagree with the kernel FIB without any visible effect.',
      '**Filtering and CoPP.** SAI ACL entries are stored, not applied; only the kernel\'s own filtering (iptables) can act on the packets. The policer and trap objects exist only as records.',
      '**Buffers and timing.** There is no ASIC buffer, scheduler or pause-frame logic. A transit frame crosses user space twice (the copy threads of the ingress and egress ports), so latency and throughput say nothing about an ASIC.',
      '**Check layer by layer.** This works on both platforms. `redis-cli -n 1` shows what syncd was asked to program (ASIC_DB). On hardware, the vendor\'s own tools show what the ASIC holds, and a traffic test shows what it does. On VS, `ip route`, `ip neigh` and `bridge vlan` show what the kernel will do. **A difference between two adjacent layers tells you which component to look at.**',
      'Details (optional): sonic-buildimage also has a `platform/vpp` target, whose SAI programs the VPP software data plane instead of leaving forwarding to the kernel. It is still software forwarding, so it does not reproduce a particular ASIC\'s TCAM, buffers or counters either.',
    ],
    experiments: [
      'Example 1: an ACL that drops SSH from 10.0.0.0/24. On VS the test can assert the ACL_TABLE and ACL_ENTRY objects in ASIC_DB. On hardware it sends SSH packets from 10.0.0.7 and expects none to arrive, while the rule\'s counter goes up.',
      'Example 2: CoPP for BGP with CIR 6000. On hardware, offering 10 000 packets/s should deliver about 6000 per second to CPU queue 4 once the initial burst is used up. On VS all of them reach the kernel.',
      'Example 3: a route table near the chip\'s limit. vslib has an optional resource limiter, but its limits are whatever the test configures. A vendor SAI reports a full table when the real chip runs out, and orchagent has to handle that status. Only the physical switch reveals where its limit is.',
      'In the program, raise the offered rate to 2000 per tick (20 000 packets/s). Predict the hardware total after 3 s before running it.',
    ],
    debug: {
      brief: 'A test written for VS sends SSH from 10.0.0.7 into Ethernet4 and expects it to be dropped by the BLOCK_SSH ACL. ASIC_DB holds the correct ACL entry, yet the packets arrive at the other side. On a physical switch the same test passes. What is wrong with the test?',
      hint: 'On VS, which component decides what happens to a packet that enters Ethernet4?',
      rootCause: 'On VS the packet is copied by vslib to the tap and forwarded by the Linux kernel. libsaivs stores the ACL table and entry but applies nothing, so no ACL drops the packet. The test assumes VS has a data plane that executes SAI objects; it does not.',
      fix: 'On VS, assert what VS models: the CONFIG_DB entries and the ACL objects and attributes in ASIC_DB (as the sonic-swss dvs tests do). Validate the actual dropping with a traffic test on a physical switch, checking the ACL rule counter as well.',
    },
    quiz: [
      { q: 'Which of these can only be validated on a physical switch?', options: ['That a CoPP policer limits BGP to its CIR', 'That config vlan add 100 creates a VLAN object in ASIC_DB', 'That vlanmgrd waits for STATE_DB', 'That fpmsyncd writes ROUTE_TABLE'], answer: 0, explain: 'The other three are control-plane behaviour, the same code on VS. Rate limiting happens in the ASIC.' },
      { q: 'In the lesson program, what does the hardware column add during the third second?', options: ['6000', '10000', '7400', '0'], answer: 0, explain: 'The bucket is empty by then, so it passes exactly the refill: 600 per tick, 6000 per second (17 400 → 23 400).' },
      { q: 'Why is a latency measurement on VS meaningless for a hardware switch?', options: ['Every frame is copied through user space and forwarded by the kernel', 'VS has no ports', 'Redis is too slow', 'VS disables FRR'], answer: 0, explain: 'The VS data path is software: two copies through vslib threads plus the kernel stack.' },
      { q: 'A test passes on VS and fails on hardware because the vendor SAI rejects an attribute. Which layer did VS not exercise?', options: ['The vendor SAI and the ASIC', 'orchagent', 'sairedis', 'CONFIG_DB'], answer: 0, explain: 'On VS syncd calls libsaivs, not the vendor SAI.' },
    ],
    practical: { task: 'Which Redis database number do you read to see what syncd was asked to program, on VS or on hardware?', accept: ['1', 'asic_db', 'asic_db (1)', '1 (asic_db)'], hint: 'redis-cli -n ?', explain: 'ASIC_DB is database 1 (database_config.json); its ASIC_STATE keys are the SAI objects orchagent created.' },
  }),
];
