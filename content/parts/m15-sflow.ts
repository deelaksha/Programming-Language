import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 15, status: 'ready' });

// m15-sflow split into 3 one-idea lessons: sampling in the ASIC, sFlow export, counters.
// Every program is a user-space MODEL that runs in the simulator (no ASIC is available).
// Checked against: sFlow version 5 (sflow.org/sflow_version_5.txt); opencomputeproject/SAI master
// (saisamplepacket.h, saiport.h, saihostif.h); Linux 6.1 include/net/psample.h and 7.0 uapi linux/psample.h;
// upstream sonic-buildimage (files/image_config/copp/copp_cfg.j2, dockers/docker-sflow), sonic-swss
// (orchagent/copporch.cpp, cfgmgr/sflowmgr.cpp, orchagent/port_rates.lua), sonic-utilities (config/main.py),
// sonic-sairedis (syncd/FlexCounter.cpp).
export const parts: Lesson[] = [
  L({
    id: 'm15-sflow.1', title: 'Sampling',
    summary: 'The ASIC picks each packet with probability 1 in N and sends a short copy to the CPU. The number of samples times N estimates the real traffic.',
    prerequisites: ['m15-copp'],
    intro: [
      "Operators want to know what flows through a switch: which hosts talk most, which applications, where traffic comes from. Copying every packet to the CPU is impossible: m15-copp showed how little traffic the CPU can take. The answer is **sampling (1-in-N)**, like a poll that asks a few voters instead of everyone. For each packet the ASIC makes a small random decision, and about **one packet in N** is picked.",
      "A picked packet is still forwarded normally. In addition, a **sample** goes to the CPU: a copy of the packet, usually truncated to its first bytes (the headers), plus metadata such as the input port. N is the **sampling rate**. With N = 1000, a port carrying a million packets per second sends about a thousand samples per second.",
      "**Each sample stands for about N packets**, so totals are estimated by multiplication. If 50 of a minute's samples are DNS packets and N = 1000, about 50 000 DNS packets passed in that minute. Every packet has the same chance 1/N, so this is an **unbiased estimate**: the traffic pattern does not push it up or down, and it gets more precise as samples accumulate.",
      "The program draws its random numbers from a **pseudo-random generator**: a formula whose numbers look random but repeat exactly for the same starting value, the seed.",
    ],
    terms: [
      { term: 'Sampling (1-in-N)', meaning: 'Selecting each packet with probability 1/N, independently, for reporting.' },
      { term: 'Sampling rate', meaning: 'N in 1-in-N. A larger N means fewer samples and less CPU load, but noisier estimates.' },
      { term: 'Sample', meaning: 'A copy of a picked packet (usually only its first bytes) plus metadata such as the input port.' },
      { term: 'Unbiased estimate', meaning: 'An estimate that is right on average: samples × N is not systematically too high or too low.' },
      { term: 'Pseudo-random generator', meaning: 'A formula that produces a repeatable sequence of numbers that look random; the same starting value (seed) gives the same sequence.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdint.h>

#define RATE 8                       // sample 1 in N = 8 (real ports use N in the thousands)
uint32_t seed = 12345;               // fixed seed, so every run draws the same numbers

uint32_t rnd(void) {                 // a small pseudo-random generator, standing in for the ASIC's
    seed = seed * 1103515245u + 12345u;
    return seed >> 16;
}

int main(void) {
    int samples = 0, big_true = 0, big_sampled = 0;
    for (int i = 0; i < 200; i++) {
        int big = (i % 4 == 0);      // every 4th packet is a 1500-byte one
        big_true += big;
        if (rnd() % RATE == 0) {     // the sampling decision, made for every packet
            samples++;
            big_sampled += big;
        }
    }
    printf("packets 200, samples %d (expected about %d)\\n", samples, 200 / RATE);
    printf("big packets: estimate %d x %d = %d, true %d\\n", big_sampled, RATE, big_sampled * RATE, big_true);
    return 0;
}
`, note: 'A user-space model of hardware sampling. rnd() is a small pseudo-random generator with a fixed seed (12345), so every run picks the same packets and prints the same lines. Watch samples reach 24, close to the expected 200 / 8 = 25, and compare the estimate 7 × 8 = 56 with the true 50 big packets.' },
    internals: [
      "**Decide.** In the ASIC, sampling is a small block per port (on ingress, on some chips also on egress). It draws a hardware random number for each packet and compares it with a threshold derived from N. The sFlow specification also allows the other common design: a countdown that is decremented on every packet; a sample is taken when it reaches zero, and it is then reloaded with a random value around N. Both keep the long-run ratio packets / samples equal to N without locking onto a traffic pattern.",
      "**Configure.** In SAI the rate lives in a samplepacket object (SAI_OBJECT_TYPE_SAMPLEPACKET). saisamplepacket.h describes SAI_SAMPLEPACKET_ATTR_SAMPLE_RATE as a random sampling probability: a rate of 100 means that \"on average, 1 sample will be generated for every 100 packets observed\". A port starts sampling when its SAI_PORT_ATTR_INGRESS_SAMPLEPACKET_ENABLE attribute is set to that object's ID, and stops when it is set back to SAI_NULL_OBJECT_ID (saiport.h).",
      "**Deliver.** The copies reach the CPU through the trap path as SAI_HOSTIF_TRAP_TYPE_SAMPLEPACKET.",
      "**Precision.** Details (optional): the count of samples behaves like a binomial random variable, so its relative error shrinks roughly as 1 divided by the square root of the number of samples: about 10 % with 100 samples, about 1 % with 10 000. A flow that sent only a few packets may get no sample at all. Sampling is good for the big picture, not for proving that one particular packet passed.",
    ],
    experiments: [
      'Example 1: a port samples 1 in 1000 packets, and in one minute 50 of the samples are DNS packets. The estimate is 50 × 1000 = 50 000 DNS packets in that minute: each sample stands for N packets.',
      'Example 2: in the program, `rnd() % RATE == 0` is true for about one value in 8, so 200 packets give about 25 samples. This run gives 24. The decision is random, so the count is close to 200 / N but not exactly it. The estimate 7 × 8 = 56 is near the true 50 for the same reason.',
      'Example 3: the seed is fixed at 12345, so rnd() returns the same sequence every run and the program always prints 24 samples. Change the seed and different packets are picked; the counts move a little but stay near 25 and 50. Hardware uses a generator that is never reset this way, so its choices do not repeat.',
      'Change RATE to 4 and to 32. How does the number of samples change, and how far is the estimate from 50?',
    ],
    debug: {
      brief: 'To save the cost of a random number, someone replaced the random decision with "take every 8th packet". On a link where every 4th packet is a big one, the collector now reports 200 big packets instead of 50. Step it.',
      code: `#include <stdio.h>

#define RATE 8

int main(void) {
    int samples = 0, big_true = 0, big_sampled = 0;
    for (int i = 0; i < 200; i++) {
        int big = (i % 4 == 0);      // every 4th packet is a 1500-byte one
        big_true += big;
        if (i % RATE == 0) {         // "1 in 8": take packets 0, 8, 16, ...
            samples++;
            big_sampled += big;
        }
    }
    printf("samples %d\\n", samples);
    printf("big packets: estimate %d x %d = %d, true %d\\n", big_sampled, RATE, big_sampled * RATE, big_true);
    return 0;
}
`,
      hint: 'Which packets does i % 8 == 0 pick, and which of those are big?',
      rootCause: 'i % 8 == 0 picks packets 0, 8, 16, ...: every one of them is also a multiple of 4, so every sample is a big packet. The sampling locked onto the traffic pattern, so 25 samples × 8 = 200, four times the true 50. Periodic sampling is biased whenever traffic has a period that lines up with N.',
      fix: 'Decide with a random number per packet (rnd() % RATE == 0), or use a countdown reloaded with a random value around N after each sample, as the sFlow specification describes.',
    },
    quiz: [
      { q: 'A port samples 1 in 1000 packets. The collector counts 50 DNS samples in one minute. About how many DNS packets passed in that minute?', options: ['About 50 000', '50', 'About 1000', 'About 50 000 000'], answer: 0, explain: 'Each sample stands for about N = 1000 packets: 50 × 1000.' },
      { q: 'Is a sampled packet still forwarded to its destination?', options: ['Yes: only a copy, usually truncated, goes to the CPU', 'No: it goes to the CPU instead', 'Only if the CPU allows it', 'Only if N is small'], answer: 0, explain: 'Sampling copies; forwarding is unchanged.' },
      { q: 'Why does the ASIC decide with a random number instead of taking exactly every Nth packet?', options: ['Every-Nth sampling can lock onto a periodic traffic pattern and give a biased estimate', 'Random numbers are cheaper to compute', 'The sFlow collector rejects periodic samples', 'Every-Nth sampling takes more samples'], answer: 0, explain: 'If the traffic repeats with a period that lines up with N, every-Nth sampling keeps picking the same kind of packet.' },
      { q: 'saisamplepacket.h sets SAI_SAMPLEPACKET_ATTR_SAMPLE_RATE to 100. What does that mean?', options: ['On average, 1 sample for every 100 packets observed', 'Exactly packets 100, 200, 300, ... are sampled', '100 samples per second', '100 bytes of each packet are copied'], answer: 0, explain: 'The header describes it as a random sampling probability, 1 in 100 on average.' },
    ],
    practical: { task: 'A port samples 1 in 4096 packets. The collector received 30 samples of one flow. Estimate the number of packets in that flow.', accept: ['122880', '122 880', '122,880', 'about 122880'], hint: 'Samples × N.', explain: '30 × 4096 = 122 880 packets (an estimate; with only 30 samples it may be off by roughly 20 %).' },
  }),

  L({
    id: 'm15-sflow.2', title: 'sFlow export',
    summary: 'Samples travel from the ASIC driver through the Linux psample channel to the sFlow agent. The agent packs them into sFlow version 5 datagrams and sends them over UDP to a collector on port 6343.',
    prerequisites: ['m15-sflow.1'],
    intro: [
      "Samples are only useful when they reach a **collector**: a server that receives them from many switches and builds traffic statistics. **sFlow** is a widely used standard for this. A program on the switch CPU, the **sFlow agent**, wraps samples into **sFlow datagrams** and sends them over UDP. **The assigned port for sFlow, and the usual default for collectors, is UDP 6343.**",
      "On Linux the samples reach the agent through **psample**, a kernel module that offers a **generic netlink** channel for sampled packets. The ASIC driver hands each sample to psample, and psample multicasts it to user programs that joined the group named `packets` of the netlink family named `psample`. In SONiC that program is **hsflowd** (Host sFlow), which runs in the sflow container.",
      "An sFlow version 5 datagram is built from 32-bit big-endian words: the **XDR** encoding. It starts with a header: the version 5, the agent's IP address, a sequence number and the agent's uptime. Then come sample records. A **flow sample** carries the sampling rate N and the **sample pool** (how many packets could have been sampled). With both, the collector can scale the samples correctly even when different ports use different N.",
    ],
    terms: [
      { term: 'Collector', meaning: 'The server that receives sFlow datagrams from switches and builds traffic statistics.' },
      { term: 'sFlow agent', meaning: 'The program on the switch that packs samples and counters into sFlow datagrams (hsflowd in SONiC).' },
      { term: 'psample', meaning: 'A Linux kernel module that delivers sampled packets to user space over generic netlink (family "psample", group "packets").' },
      { term: 'Generic netlink', meaning: 'A Linux socket-based channel between the kernel and user programs; families and multicast groups are found by name.' },
      { term: 'XDR', meaning: 'External Data Representation: every field is a big-endian 32-bit word (or a multiple). sFlow uses it.' },
      { term: 'Sample pool', meaning: 'The total number of packets that could have been sampled on that source. Lets the collector check and scale the rate.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdint.h>

uint8_t dg[80];                       // MODEL: the start of one sFlow v5 datagram
int len = 0;

void put32(uint32_t v) {              // XDR: each field is a 32-bit big-endian word
    dg[len++] = (uint8_t)(v >> 24); dg[len++] = (uint8_t)(v >> 16);
    dg[len++] = (uint8_t)(v >> 8);  dg[len++] = (uint8_t)v;
}

int main(void) {
    put32(5);                         // datagram version 5
    put32(1); put32(0x0a000001);      // agent address: type 1 = IPv4, then 10.0.0.1
    put32(0); put32(17); put32(60000);  // sub_agent_id, sequence number, uptime in ms
    put32(1);                         // one sample record follows
    put32((0u << 12) | 1);            // record type: enterprise 0, format 1 = flow_sample
    put32(32);                        // record length in bytes (the 8 words below)
    put32(42); put32(3);              // sample sequence number, source_id = ifIndex 3
    put32(4096); put32(819200);       // sampling_rate N, sample_pool (packets seen)
    put32(0); put32(3); put32(5);     // drops, input ifIndex 3, output ifIndex 5
    put32(0);                         // number of flow records (a real sample carries the header)
    for (int i = 0; i < len; i++) printf("%02x%s", dg[i], (i % 16 == 15 || i == len - 1) ? "\\n" : " ");
    printf("%d bytes\\n", len);
    return 0;
}
`, note: 'A model: the program builds the first 68 bytes of an sFlow v5 datagram in a byte array, as an agent would before sending it to UDP port 6343, and prints them in hex. Find the version 00 00 00 05 at the start, the agent address 0a 00 00 01, and the sampling rate 4096 = 00 00 10 00 in the third row.' },
    internals: [
      "**Kernel.** Linux 6.1, include/net/psample.h: a driver calls `psample_sample_packet(struct psample_group *group, struct sk_buff *skb, u32 sample_rate, const struct psample_metadata *md)`; the metadata includes in_ifindex, out_ifindex and trunc_size. psample turns this into a netlink message with attributes such as PSAMPLE_ATTR_IIFINDEX, PSAMPLE_ATTR_SAMPLE_RATE, PSAMPLE_ATTR_ORIGSIZE and PSAMPLE_ATTR_DATA (include/uapi/linux/psample.h, which also defines PSAMPLE_GENL_NAME \"psample\" and PSAMPLE_NL_MCGRP_SAMPLE_NAME \"packets\").",
      "**Trap setup.** Upstream sonic-buildimage and sonic-swss: the default CoPP configuration copp_cfg.j2 puts the trap sample_packet in trap group queue2_group1, whose fields include genetlink_name \"psample\" and genetlink_mcgrp_name \"packets\". From those fields orchagent's CoppOrch creates a SAI host interface of type SAI_HOSTIF_TYPE_GENETLINK and a host interface table entry with channel SAI_HOSTIF_TABLE_ENTRY_CHANNEL_TYPE_GENETLINK for the trap. That tells the vendor driver to send samples to psample.",
      "**Agent.** In the sflow container, sflowmgrd starts the hsflowd service. A collector is added with `config sflow collector add <name> <ip>`, whose --port option defaults to 6343 (sonic-utilities).",
      "**Record format.** Details (optional): each sample record starts with a data_format word. The top 20 bits are an enterprise number (0 = standard sFlow structures) and the low 12 bits a format number. Standard flow_sample is format 1 and counters_sample is format 2. Inside a flow sample, a sampled_header record (format 1) carries the protocol (1 = Ethernet), the original frame length, the bytes stripped and the first bytes of the packet itself. The flow_sample fields, in order, are sequence_number, source_id, sampling_rate, sample_pool, drops, input, output and the flow records (sflow.org/sflow_version_5.txt).",
    ],
    experiments: [
      'Example 1: the first word is `put32(5)`, which the program stores as the bytes 00 00 00 05: big-endian, most significant byte first. A collector reads it as version 5 and knows how to decode the rest.',
      'Example 2: `put32((0u << 12) | 1)` writes 00 00 00 01: enterprise 0 (a standard sFlow structure) and format 1, a flow sample. A counter sample would be format 2, written as 00 00 00 02.',
      'Example 3: the sampling rate 4096 is written as 00 00 10 00 and the sample pool 819200 as 00 0c 80 00. 819200 / 4096 = 200: the port saw 200 times more packets than the samples sent, which is what a rate of 4096 means on average over 200 samples.',
      'Change the agent address to 192.168.1.10 (0xc0a8010a). Which four bytes change in the first row?',
    ],
    debug: {
      brief: 'A home-made collector receives datagrams on UDP 6343 but ignores all of them as "unknown version". The first four bytes on the wire are 00 00 00 05. Step the decoding.',
      code: `#include <stdio.h>
#include <stdint.h>

// The first 4 bytes of a received sFlow datagram, exactly as they came off the wire.
uint8_t pkt[4] = {0x00, 0x00, 0x00, 0x05};

int main(void) {
    uint32_t version = (uint32_t)pkt[0] | (uint32_t)pkt[1] << 8 | (uint32_t)pkt[2] << 16 | (uint32_t)pkt[3] << 24;
    if (version == 5) printf("sFlow v5 datagram\\n");
    else printf("unknown version %u: datagram ignored\\n", version);
    return 0;
}
`,
      hint: 'Which byte did the code treat as the least significant one?',
      rootCause: 'sFlow fields are big-endian (XDR): the first byte is the most significant. The code assembles the word little-endian, with pkt[3] (the 05) as the top byte, so it gets 0x05000000 = 83886080 instead of 5.',
      fix: 'Assemble most significant byte first: (uint32_t)pkt[0] << 24 | (uint32_t)pkt[1] << 16 | (uint32_t)pkt[2] << 8 | pkt[3], or copy the 4 bytes into a uint32_t and apply ntohl().',
    },
    quiz: [
      { q: 'Which UDP port is assigned to sFlow and used by default for collectors?', options: ['6343', '161', '514', '2055'], answer: 0, explain: 'The sFlow v5 specification: "The assigned port for sFlow ... is port 6343".' },
      { q: 'How does a sampled packet reach hsflowd on a SONiC switch?', options: ['The driver passes it to the psample kernel module, which multicasts it on the generic netlink family "psample", group "packets"', 'It arrives on the Ethernet0 netdev', 'The ASIC sends it directly to the collector', 'It is written to the COUNTERS_DB'], answer: 0, explain: 'copp_cfg.j2 gives the sample_packet trap group genetlink_name psample and genetlink_mcgrp_name packets.' },
      { q: 'Why does every flow sample carry the sampling rate and the sample pool?', options: ['So the collector can scale samples correctly even when ports use different N', 'So the collector can resend lost samples', 'Because UDP needs them', 'To encrypt the sample'], answer: 0, explain: 'The collector multiplies by the N that was in force for that sample; the pool lets it check the rate.' },
      { q: 'A record type word reads 00 00 00 02. What is it?', options: ['A standard counters_sample (enterprise 0, format 2)', 'A flow sample with 2 records', 'sFlow version 2', 'A sample from port 2'], answer: 0, explain: 'Top 20 bits enterprise 0, low 12 bits format 2: counters_sample.' },
    ],
    practical: { task: 'In a flow sample, the sampling_rate field is the four bytes 00 00 10 00. What is N?', accept: ['4096', 'n = 4096', 'n=4096'], hint: 'Read the bytes as one big-endian number: 0x00001000.', explain: '0x1000 = 4096: one packet in 4096 is sampled.' },
  }),

  L({
    id: 'm15-sflow.3', title: 'Counters',
    summary: 'Counters are read by polling. A rate is the difference between two reads divided by the time between them, and the counter must be wide enough not to wrap more than once in between.',
    prerequisites: ['m15-sflow.2'],
    intro: [
      "Sampling estimates what the traffic is; counters say exactly how much there was. A **counter** is a number that only goes up. Every port counts packets and bytes (each an **octet**) in and out, split into unicast, multicast and broadcast, plus errors and discards. Queues count packets and drops, and ACL entries count hits.",
      "Counters are read, not pushed. Software reads them at intervals (**polling**) and computes a **rate** from two reads: **rate = (new − old) / (time between the reads)**. For example, 2 500 000 000 octets in 2 seconds is 1 250 000 000 bytes per second, which is 10 000 Mb/s.",
      "Width matters. An unsigned counter that passes its maximum wraps back to 0, like a car odometer rolling over: a **wrap (counter)**. A 32-bit octet counter wraps after 4 294 967 296 bytes, which a 10 Gb/s port at full load moves in about 3.4 seconds and a 100 Gb/s port in about 0.34 seconds. Unsigned subtraction in C still gives the right difference across **one** wrap, but not across two. That is why interface counters are 64 bits wide (the \"high-capacity\" counters such as ifHCInOctets in RFC 2863).",
    ],
    terms: [
      { term: 'Counter', meaning: 'A hardware or software number that only goes up: packets, octets, drops, hits.' },
      { term: 'Polling', meaning: 'Reading counters at intervals instead of being told about every change.' },
      { term: 'Octet', meaning: 'A byte (8 bits), the word network standards use.' },
      { term: 'Wrap (counter)', meaning: 'An unsigned counter passing its maximum value and restarting from 0.' },
      { term: 'Rate', meaning: '(new − old) / interval, from two polls of the same counter.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdint.h>

// MODEL: a 10 Gb/s port at full load (1 250 000 000 bytes per second), polled every 1 s.
uint64_t hw64 = 0;                    // a 64-bit octet counter
uint32_t hw32 = 0;                    // the same count kept in a 32-bit counter

void one_second_of_traffic(void) {
    hw64 += 1250000000u;
    hw32 += 1250000000u;              // wraps modulo 2^32 = 4 294 967 296
}

int main(void) {
    uint64_t old64 = hw64;
    uint32_t old32 = hw32;
    for (int poll = 1; poll <= 4; poll++) {
        one_second_of_traffic();
        uint64_t d64 = hw64 - old64;  // bytes since the last poll
        uint32_t d32 = hw32 - old32;  // unsigned subtraction: correct across ONE wrap
        printf("poll %d: hw32 = %10u  rate64 %llu Mb/s  rate32 %llu Mb/s\\n", poll, hw32,
               (unsigned long long)(d64 * 8 / 1000000), (unsigned long long)((uint64_t)d32 * 8 / 1000000));
        old64 = hw64;
        old32 = hw32;
    }
    return 0;
}
`, note: 'A model of a counter poller. Each poll adds one second of 10 Gb/s traffic to a 64-bit and a 32-bit counter. Watch hw32 drop from 3 750 000 000 to 705 032 704 at poll 4: it wrapped. rate32 is still right, because unsigned subtraction recovers exactly one wrap.' },
    internals: [
      "**Count.** Inside the chip, counters are often kept in SRAM, sometimes as a narrow fast part that the chip or the vendor software folds into a wider total often enough that it cannot wrap twice in between.",
      "**Read.** In SAI, counters are read with calls such as get_port_stats(port_id, number_of_counters, counter_ids, counters), where counter_ids are values like SAI_PORT_STAT_IF_IN_OCTETS and SAI_PORT_STAT_IF_IN_UCAST_PKTS and the results are uint64_t (saiport.h).",
      "**Store and rate.** In SONiC (upstream sonic-sairedis and sonic-swss), the FlexCounter code in syncd polls the SAI counters at a configured interval and writes them into COUNTERS_DB (Redis database 2). port_rates.lua in orchagent computes rates from the difference between polls, divided by the poll interval, and smooths them. Tools such as portstat (`show interfaces counters`) read the result.",
      "**Check.** Two habits keep rates right. Measure the interval instead of assuming it: a late poll over 1.5 s divided by 1 s overstates the rate by half. And treat a counter that went down after a reset or clear as a restart, not as a wrap.",
    ],
    experiments: [
      'Example 1: polls 1 second apart read 1 250 000 000 and then 2 500 000 000 octets. rate = (2 500 000 000 − 1 250 000 000) × 8 / 1 s = 10 000 000 000 bit/s, printed as 10000 Mb/s.',
      'Example 2: a 32-bit counter goes from 4 294 967 000 to 704. In uint32_t arithmetic, 704 − 4 294 967 000 wraps around to 1000, the real number of bytes. Unsigned subtraction is modulo 2^32, which undoes one wrap.',
      'Example 3: at 100 Gb/s a 64-bit octet counter needs 2^64 / 12 500 000 000 ≈ 1.5 × 10^9 seconds to wrap, about 47 years. In practice it never wraps, so the subtraction is always right.',
      'Change the traffic in the program to 5000000000ULL bytes per poll (40 Gb/s). From which poll on is rate32 wrong, and why?',
    ],
    debug: {
      brief: 'A monitoring script polls a 32-bit octet counter every second on a fully loaded 100 Gb/s port and reports about 31 Gb/s. Step it.',
      code: `#include <stdio.h>
#include <stdint.h>

// A 32-bit octet counter polled once per second on a 100 Gb/s port at full load.
uint32_t hw_octets = 0;                       // the counter register is 32 bits wide

int main(void) {
    uint64_t per_second = 12500000000ULL;     // 100 Gb/s = 12.5 GB/s
    uint32_t prev = hw_octets;
    hw_octets += (uint32_t)per_second;        // one second of traffic (wraps modulo 2^32)
    uint32_t delta = hw_octets - prev;
    printf("true bytes: %llu\\n", (unsigned long long)per_second);
    printf("counter delta: %u -> rate %u Mb/s\\n", delta, (uint32_t)(delta / 125000u));
    return 0;
}
`,
      hint: 'How many times does a 32-bit counter wrap in one second at 12.5 GB/s?',
      rootCause: '2^32 bytes is about 4.29 GB, so in one second the counter wraps twice and lands on 12 500 000 000 mod 2^32 = 3 910 065 408. Unsigned subtraction recovers one wrap, not two, so the delta is 3.9 GB instead of 12.5 GB, and the rate shows 31 280 Mb/s instead of 100 000.',
      fix: 'Use 64-bit counters (uint64_t, as SAI returns them, or ifHCInOctets), or poll faster than the wrap time (under 0.34 s here).',
    },
    quiz: [
      { q: 'About how long does a 32-bit octet counter take to wrap on a 100 Gb/s port at full load?', options: ['About 0.34 s', 'About 34 s', 'About 1 hour', 'It never wraps'], answer: 0, explain: '4 294 967 296 bytes / 12 500 000 000 bytes per second ≈ 0.34 s.' },
      { q: 'What does this print?', code: `uint32_t old = 4294967000u, now = 704u;\nprintf("%u\\n", now - old);`, options: ['1000', '-4294966296', '704', 'It is undefined behaviour'], answer: 0, explain: 'Unsigned arithmetic is modulo 2^32, so the subtraction undoes the single wrap: 1000. Unsigned wrap-around is well defined in C.' },
      { q: 'Two polls 2 seconds apart read 1 000 000 000 and 3 500 000 000 octets. What is the rate?', options: ['10 000 Mb/s', '2500 Mb/s', '20 000 Mb/s', '1250 Mb/s'], answer: 0, explain: '2 500 000 000 bytes / 2 s = 1 250 000 000 B/s × 8 = 10 000 000 000 bit/s.' },
      { q: 'Why do switches and SAI use 64-bit counters?', options: ['A 64-bit octet counter cannot wrap in practice, so a delta between two polls is always right', '64-bit reads are faster over PCIe', 'Redis only stores 64-bit numbers', 'sFlow requires it'], answer: 0, explain: 'Even at 100 Gb/s a 64-bit octet counter takes decades to wrap.' },
    ],
    practical: { task: 'How many seconds does a 32-bit octet counter last on a 10 Gb/s port at full load (1 250 000 000 bytes per second)? Give one decimal.', accept: ['3.4', '3.4 s', '3.4s', '3.4 seconds', 'about 3.4'], hint: '4 294 967 296 / 1 250 000 000.', explain: '4 294 967 296 / 1 250 000 000 ≈ 3.4 s.' },
  }),
];
