import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 15, status: 'ready' });

// m15-acl split into 2 one-idea lessons: the access rule (value/mask match fields, priority, action), then the
// policer (RFC 2697 single-rate three-color marker, counted in packets, with fixed arrival times).
// Programs are user-space C models and run in the simulator. SAI names (SAI_ACL_ENTRY_ATTR_PRIORITY,
// SAI_ACL_ENTRY_ATTR_FIELD_*, SAI_ACL_ENTRY_ATTR_ACTION_*, SAI_POLICER_ATTR_*, SAI_POLICER_MODE_*,
// SAI_METER_TYPE_*) were checked in opencomputeproject/SAI inc/saiacl.h, saipolicer.h and saitypes.h.
export const parts: Lesson[] = [
  L({
    id: 'm15-acl.1', title: 'Access rule',
    summary: 'An ACL rule is a set of value/mask match fields, a priority and an action. Of all the rules that match a packet, the highest-priority one decides.',
    prerequisites: ['m15-tables'],
    intro: [
      "An **ACL** (access control list) is a rulebook for packets. Each rule reads like \"drop TCP to port 23 into 10.0.20.0/24\" and has three parts: **match fields** (source and destination IP, protocol, L4 ports, VLAN, input port...), a **priority** and an **action**. Every packet is checked against every rule. **Of the rules that match, the highest priority wins.**",
      "Each **match field** is a value and a **mask**, like a stencil laid over the packet: the packet matches when `(field & mask) == value`. Mask bits set to 1 must match; bits set to 0 are \"don't care\". Destination 10.0.20.0 with mask 255.255.255.0 matches the whole /24. A mask of 0 matches anything. A port mask can cover a range: port value 0 with mask 0xfc00 matches every port from 0 to 1023.",
      "The common actions are **forward / drop** (permit / deny) and **redirect**: send the packet out of a chosen port instead of where forwarding would send it. In a switch ASIC an ACL is a TCAM table. Each rule becomes one wide value/mask entry, and the TCAM picks the highest-priority match in one step (m15-tables).",
    ],
    terms: [
      { term: 'ACL', meaning: 'Access control list: prioritized match rules with actions, applied to packets.' },
      { term: 'Match field', meaning: 'A packet field compared by value and mask: (field & mask) == value.' },
      { term: 'Mask', meaning: 'Bits that must match (1) or are ignored (0).' },
      { term: 'Priority', meaning: 'When several rules match, the one with the highest priority wins.' },
      { term: 'Forward / drop', meaning: 'Permit / deny: let the packet continue, or discard it.' },
      { term: 'Redirect', meaning: 'Send the packet to a chosen destination (here a port) instead of the normal forwarding result.' },
    ],
    lab: { id: 'm15-switch', props: { preset: 'acl-deny' }, caption: 'Telnet (TCP port 23) to 10.0.20.13: at the ACL stage both the prio-30 deny and the prio-10 permit match, and the prio-30 rule wins, so the packet is dropped. Pick "Routed between VLANs" (port 443): only the prio-10 permit matches.' },
    program: { code: "#include <stdio.h>\n#include <stdint.h>\n\n// A user-space model of an ACL: each field is value/mask, the highest priority match decides.\nenum { FORWARD, DROP, REDIRECT };\nconst char *name[3] = {\"forward\", \"drop\", \"redirect\"};\nstruct rule { int prio; uint32_t dst, dmask; uint8_t proto, pmask; uint16_t dport, dpmask; int action, port; };\nstruct rule acl[3] = {\n    {10, 0, 0, 0, 0, 0, 0, FORWARD, 0},                            // anything\n    {30, 0x0a001400, 0xffffff00, 6, 0xff, 23, 0xffff, DROP, 0},     // TCP to port 23 in 10.0.20.0/24\n    {20, 0x0a001400, 0xffffff00, 17, 0xff, 0, 0xfc00, REDIRECT, 4}, // UDP to ports 0-1023 there\n};\nint lookup(uint32_t dst, uint8_t proto, uint16_t dport) {\n    int best = -1;\n    for (int i = 0; i < 3; i++) {\n        struct rule r = acl[i];\n        if ((dst & r.dmask) != r.dst || (proto & r.pmask) != r.proto || (dport & r.dpmask) != r.dport) continue;\n        if (best < 0 || r.prio > acl[best].prio) best = i;\n    }\n    return best;\n}\nint main(void) {\n    int tests[4][2] = {{6, 23}, {6, 443}, {17, 53}, {17, 5000}};   // {protocol, destination port}\n    for (int i = 0; i < 4; i++) {\n        struct rule r = acl[lookup(0x0a00140d, (uint8_t)tests[i][0], (uint16_t)tests[i][1])];\n        printf(\"proto %2d port %4d: prio %d, %s\", tests[i][0], tests[i][1], r.prio, name[r.action]);\n        if (r.action == REDIRECT) printf(\" to port %d\", r.port);\n        printf(\"\\n\");\n    }\n    return 0;\n}\n", note: 'A user-space model: every field is value/mask, and the permit-all rule is listed first to show that order in the array does not matter, only prio. Watch lookup() skip non-matching rules and keep the highest prio. Port 53 matches the 0–1023 mask 0xfc00; port 5000 does not.' },
    internals: [
      "**Place.** Software gives each rule a priority number, and the driver stores the entries in priority order.",
      "**Lookup.** The TCAM compares the key with every entry at once. A priority encoder returns the first match, which is why the order matters.",
      "**Key width.** An ACL key is wide: two IPv4 addresses alone are 64 bits. Chips offer a few key widths, and wider keys use more TCAM.",
      "**Ranges.** A range not aligned to a power of two, such as 1024–65535 or 1000–2000, cannot be written as one value/mask. It is either expanded into several entries or handled by range-check hardware that adds a small code to the key.",
      "**SAI.** Details (optional): in SAI an ACL entry has SAI_ACL_ENTRY_ATTR_PRIORITY, match fields such as SAI_ACL_ENTRY_ATTR_FIELD_DST_IP, SAI_ACL_ENTRY_ATTR_FIELD_IP_PROTOCOL and SAI_ACL_ENTRY_ATTR_FIELD_L4_DST_PORT, and actions such as SAI_ACL_ENTRY_ATTR_ACTION_PACKET_ACTION and SAI_ACL_ENTRY_ATTR_ACTION_REDIRECT. Each field is a sai_acl_field_data_t holding a mask and data, where the data is documented as the expected result of ANDing the packet field with the mask.",
    ],
    experiments: [
      'Example 1: telnet to 10.0.20.13 (protocol 6, port 23) matches two rules: the prio-30 drop and the prio-10 forward. 30 > 10, so the packet is dropped.',
      'Example 2: UDP to port 53. 53 & 0xfc00 = 0, which equals the value 0, so the prio-20 redirect rule matches. It beats the prio-10 rule, and the packet is redirected to port 4.',
      'Example 3: UDP to port 5000. 5000 is 0x1388, and 0x1388 & 0xfc00 = 0x1000, not 0. The redirect rule misses. Only the prio-10 rule matches, so the packet is forwarded.',
      'In the program, change the drop rule\'s priority from 30 to 5 and rerun. What happens to telnet now?',
    ],
    debug: {
      brief: 'A rule meant to drop everything sent to 10.0.20.0/24 was typed with the address 10.0.20.13. It drops nothing at all, not even traffic to 10.0.20.13. Run it.',
      code: "#include <stdio.h>\n#include <stdint.h>\n\n// Rule meant to drop everything to 10.0.20.0/24, typed as 10.0.20.13/24.\nuint32_t r_dst = 0x0a00140d, r_mask = 0xffffff00;\n\nint match(uint32_t dst) { return (dst & r_mask) == r_dst; }\n\nint main(void) {\n    printf(\"10.0.20.13: %s\\n\", match(0x0a00140d) ? \"drop\" : \"no match\");\n    printf(\"10.0.20.99: %s\\n\", match(0x0a001463) ? \"drop\" : \"no match\");\n    return 0;\n}\n",
      hint: 'Compute 0x0a00140d & 0xffffff00 and compare it with r_dst.',
      rootCause: 'The packet side is masked (0x0a00140d & 0xffffff00 = 0x0a001400), but the stored value 0x0a00140d still has the host bits 0x0d set. A masked field can never have bits outside the mask, so no address ever equals it.',
      fix: 'Store the value already masked: r_dst = 0x0a001400 (or compare (dst & r_mask) == (r_dst & r_mask)).',
    },
    quiz: [
      { q: 'An ACL has: prio 50 "drop any to port 22", prio 10 "forward any". A packet goes to port 22. Result?', options: ['Dropped', 'Forwarded', 'Sent to the CPU', 'Both actions apply'], answer: 0, explain: 'Both rules match; the higher priority (50) wins.' },
      { q: 'A rule matches destination value 10.1.0.0 with mask 255.255.0.0. Which address matches?', options: ['10.1.200.7', '10.2.0.1', '11.1.0.0', '10.0.1.0'], answer: 0, explain: 'Only the first two bytes are compared: 10.1.x.x matches.' },
      { q: 'Which value/mask on a 16-bit port field matches exactly ports 0–1023?', options: ['value 0, mask 0xfc00', 'value 1023, mask 0xffff', 'value 0, mask 0x03ff', 'value 0x03ff, mask 0xfc00'], answer: 0, explain: 'Ports 0–1023 are exactly those whose top 6 bits are 0; 0xfc00 selects those bits.' },
      { q: 'What does a redirect action do?', options: ['Sends the packet to a chosen destination instead of the normal forwarding result', 'Drops the packet', 'Copies the packet and forwards the original', 'Lowers the packet\'s priority'], answer: 0, explain: 'Redirect overrides where the packet goes.' },
    ],
    practical: { task: 'Write the 16-bit mask (in hex) that, with value 0, matches L4 ports 0 to 1023.', accept: ['0xfc00', 'fc00'], hint: '1024 is 2 to the 10th: the low 10 bits are "don\'t care".', explain: 'Ignore the low 10 bits, require the top 6 to be 0: mask 0xfc00.' },
  }),

  L({
    id: 'm15-acl.2', title: 'Policer',
    summary: 'A policer meters a flow with token buckets and colors each packet green, yellow or red. The single-rate three-color marker of RFC 2697 uses a committed and an excess bucket.',
    prerequisites: ['m15-acl.1'],
    intro: [
      "A **policer** is a speed limit for the traffic a rule matches. It is built on a **token bucket**: a jar that fills with tokens at a fixed rate, the **CIR** (committed information rate), up to a cap, the **CBS** (committed burst size). A packet that finds enough tokens takes them and is green (conforming). So bursts up to CBS pass at once, and over a long time the flow is held to CIR.",
      "The single-rate three-color marker, **srTCM** (RFC 2697), adds a second jar. The committed bucket C holds up to CBS tokens, the excess bucket E up to EBS (excess burst size). The **CBS / EBS** pair sets the two capacities, and both buckets start full. CIR times per second one token is added: to C if C is not full, otherwise to E if E is not full.",
      "Each packet gets a color, **green / yellow / red**. **Green if C has enough tokens (taken from C), else yellow if E has enough (taken from E), else red (nothing is taken).** Each color has an action: typically green is forwarded, yellow is forwarded but marked as less important, and red is dropped.",
      "RFC 2697 counts bytes. A policer can also count packets, which is what this lesson's model does, so every packet costs one token.",
    ],
    terms: [
      { term: 'Policer', meaning: 'A meter that checks traffic against a rate and colors it; actions are set per color.' },
      { term: 'Token bucket', meaning: 'A counter that fills at a fixed rate up to a cap; each packet spends tokens.' },
      { term: 'CIR', meaning: 'Committed information rate: how fast tokens are added (bytes or packets per second).' },
      { term: 'CBS / EBS', meaning: 'Committed / excess burst size: the capacities of the C and E buckets.' },
      { term: 'srTCM', meaning: 'Single-rate three-color marker (RFC 2697): one rate, two buckets, colors green/yellow/red.' },
      { term: 'Green / yellow / red', meaning: 'Within CBS / within the excess burst / beyond both.' },
    ],
    lab: { id: 'm15-switch', props: { preset: 'police' }, caption: 'The lab\'s policer is a single bucket counted in packets (CIR 2 per second, CBS 3) with two colors: srTCM with EBS 0, so there is no yellow. Inject "Policed UDP" four times: tokens go 3 → 2 → 1 → 0, and the fourth packet is red and dropped. Press "1 second passes": 2 tokens come back.' },
    program: { code: "#include <stdio.h>\n\n// A user-space model of RFC 2697 srTCM (color-blind), counting packets instead of bytes.\n// CIR 2 packets/s = one token every 500 ms. Tc fills first; Te only when Tc is full.\nint cbs = 2, ebs = 2, tc = 2, te = 2;          // both buckets start full\nint next_token_ms = 500;\n\nconst char *meter(int now_ms) {\n    for (; next_token_ms <= now_ms; next_token_ms += 500) {\n        if (tc < cbs) tc++;\n        else if (te < ebs) te++;\n    }\n    if (tc >= 1) { tc--; return \"green\"; }\n    if (te >= 1) { te--; return \"yellow\"; }\n    return \"red\";\n}\nint main(void) {\n    int t[10] = {0, 10, 20, 30, 40, 1000, 2600, 2610, 2620, 2630};   // fixed arrival times\n    for (int i = 0; i < 10; i++) {\n        const char *c = meter(t[i]);\n        printf(\"t=%4d ms: %-6s (Tc %d, Te %d)\\n\", t[i], c, tc, te);\n    }\n    return 0;\n}\n", note: 'A user-space model of srTCM counting packets: CIR 2 per second (a token every 500 ms), CBS 2, EBS 2, arrival times fixed in t[]. Watch the burst at 0–40 ms use C (green), then E (yellow), then nothing (red); between 1000 and 2600 ms C fills first and only then E.' },
    internals: [
      "**Store.** Policers live in fast memory as small records (rates, bucket levels, last update time) that hardware updates per packet.",
      "**Refill.** Instead of adding tokens on a timer, an implementation can add, on each packet, the tokens earned since the last update, capped at the bucket size. The model's loop does the same.",
      "**Two rates.** RFC 2698 defines the two-rate three-color marker (trTCM): a peak bucket (PIR, PBS) and a committed bucket (CIR, CBS). A packet beyond the peak bucket is red, beyond the committed one yellow, otherwise green.",
      "**Shaper.** A **shaper** is different from both markers: it delays excess packets in a queue instead of coloring them at once.",
      "**SAI.** Details (optional): in SAI a policer has SAI_POLICER_ATTR_METER_TYPE (SAI_METER_TYPE_PACKETS or SAI_METER_TYPE_BYTES), SAI_POLICER_ATTR_MODE (SAI_POLICER_MODE_SR_TCM, SAI_POLICER_MODE_TR_TCM, ...), SAI_POLICER_ATTR_CIR, SAI_POLICER_ATTR_CBS, SAI_POLICER_ATTR_PIR, SAI_POLICER_ATTR_PBS and per-color actions such as SAI_POLICER_ATTR_RED_PACKET_ACTION. saipolicer.h describes SR_TCM as \"RFC 2697 ... CIR, CBS and PBS\". An ACL entry points to a policer with SAI_ACL_ENTRY_ATTR_ACTION_SET_POLICER.",
    ],
    experiments: [
      'Example 1: at 0 and 10 ms, C has 2 then 1 tokens, so both packets are green and C is empty. At 20 and 30 ms, C is empty but E has 2 then 1, so both are yellow. At 40 ms both buckets are empty: red.',
      'Example 2: tokens arrive at 500 and 1000 ms. C was empty, so both go to C (Tc 2). The packet at 1000 ms is green and leaves Tc 1.',
      'Example 3: between 1000 and 2600 ms, tokens arrive at 1500, 2000 and 2500 ms. The first fills C to 2. C is now full, so the next two go to E (Te 2). Then 2600 and 2610 ms are green, 2620 and 2630 ms yellow.',
      'In the program, set ebs = 0 and te = 0 and rerun. Which packets that were yellow are now red?',
    ],
    debug: {
      brief: 'A policer with CIR 2 packets/s and CBS 3 (srTCM with EBS 0) lets a 50-packet burst through after the flow has been idle for a minute. Step it.',
      code: "#include <stdio.h>\n\n// srTCM committed bucket with EBS 0: CIR 2 packets/s, CBS 3.\nint cir = 2, cbs = 3;\nint tc = 3, last_s = 0;\n\nint meter(int now_s) {                     // 1 = green, 0 = red\n    tc += (now_s - last_s) * cir;          // tokens for the seconds that passed\n    last_s = now_s;\n    if (tc >= 1) { tc--; return 1; }\n    return 0;\n}\n\nint main(void) {\n    int green = 0;\n    // the flow is idle for 60 s, then sends 50 packets at once\n    for (int i = 0; i < 50; i++) green += meter(60);\n    printf(\"burst of 50 after 60 s idle: %d green (CBS is %d)\\n\", green, cbs);\n    return 0;\n}\n",
      hint: 'What is the largest number of tokens bucket C may hold?',
      rootCause: 'The refill adds 60 × 2 = 120 tokens and never caps them at CBS, so C holds 123 tokens and the whole burst is green. CBS exists exactly to bound the burst after an idle period.',
      fix: 'After adding tokens: if (tc > cbs) tc = cbs; then only 3 packets of the burst are green.',
    },
    quiz: [
      { q: 'A policer has CIR 1000 packets/s, CBS 100, EBS 0, and its bucket is full. 300 packets arrive at the same instant. How many are green?', options: ['100', '300', '1000', '0'], answer: 0, explain: 'Only the tokens already in the bucket (CBS = 100) are available at that instant; with EBS 0 the rest are red.' },
      { q: 'In srTCM, bucket C is full when a new token is due. Where does it go?', options: ['To bucket E, if E is not full', 'It is lost', 'To bucket C anyway', 'It is saved for the next second'], answer: 0, explain: 'RFC 2697: if Tc < CBS add to C, else if Te < EBS add to E, else neither.' },
      { q: 'An srTCM packet finds C empty and E with tokens. What color is it?', options: ['Yellow', 'Green', 'Red', 'It waits for a token'], answer: 0, explain: 'Not enough in C, enough in E: yellow, and the tokens are taken from E.' },
      { q: 'What is the difference between a policer and a shaper?', options: ['A policer colors (and drops or marks) at once; a shaper queues excess packets to send later', 'A shaper drops, a policer queues', 'They are the same', 'A policer only works at egress'], answer: 0, explain: 'Policing needs no buffer; shaping delays packets in a queue.' },
    ],
    practical: { task: 'In srTCM, which color is a packet that finds bucket C without enough tokens but bucket E with enough?', accept: ['yellow'], hint: 'C first, then E, then neither.', explain: 'Yellow: the tokens come from the excess bucket.' },
    revisitedIn: ['m15-copp', 'm15-lab'],
  }),
];
