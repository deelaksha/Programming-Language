import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 15, status: 'ready' });

// m15-vlan split into 2 one-idea lessons: VLAN membership (classification and filtering), then tag handling
// (the 802.1Q tag and adding/removing it on egress). Programs are user-space C models and run in the simulator.
// SAI names (SAI_VLAN_MEMBER_ATTR_*, SAI_VLAN_TAGGING_MODE_*, SAI_PORT_ATTR_PORT_VLAN_ID) were checked in
// opencomputeproject/SAI inc/saivlan.h and inc/saiport.h.
export const parts: Lesson[] = [
  L({
    id: 'm15-vlan.1', title: 'VLAN membership',
    summary: 'Every frame gets a VLAN, from its tag or from the port\'s PVID. If the input port is not a member of that VLAN, the frame is dropped.',
    prerequisites: ['m15-fdb', 'm1-ethertype'],
    intro: [
      "A **VLAN** (virtual LAN) cuts one switch into several separate broadcast domains, like walls inside one building. Hosts in VLAN 10 and VLAN 20 can share a switch, but frames are bridged only inside one VLAN: a flood in VLAN 10 never reaches a port that is only in VLAN 20. Each VLAN has a 12-bit **VLAN ID** (**VID**). 0 and 4095 are reserved, so **1–4094 are usable**.",
      "Each VLAN has a **member set**: the ports that belong to it. A port can be in several VLANs. For each membership the switch also records whether frames of that VLAN leave the port **tagged** or **untagged**. The next part explains the tag. For now, a frame may arrive carrying its VID, or without one. The informal names: a **trunk / access port** is a port that carries several VLANs tagged, or one VLAN untagged.",
      "On ingress the switch first **classifies** the frame. **A frame with a VID belongs to that VLAN; a frame without one gets the port's PVID** (port VLAN ID), the VLAN of an untagged member port. Then **ingress filtering** checks that the input port is in the VLAN's member set. If not, the frame is dropped. A flood then goes only to the other member ports of that VLAN.",
    ],
    terms: [
      { term: 'VLAN', meaning: 'Virtual LAN: a separate broadcast domain on a shared switch, named by a VLAN ID.' },
      { term: 'VID', meaning: 'VLAN identifier, 12 bits: 1–4094 usable, 0 and 4095 reserved.' },
      { term: 'Member set', meaning: 'The ports that belong to a VLAN.' },
      { term: 'PVID', meaning: 'Port VLAN ID: the VLAN given to frames that arrive on the port without a VID.' },
      { term: 'Ingress filtering', meaning: 'Drop a frame whose VLAN the input port is not a member of.' },
      { term: 'Trunk / access port', meaning: 'Informal names: a trunk carries several VLANs (tagged), an access port carries one VLAN (untagged).' },
    ],
    lab: { id: 'm15-switch', props: { preset: 'vlan-drop' }, caption: 'A frame tagged VLAN 20 arrives on p1, which is not in VLAN 20, and is dropped at the Ingress VLAN stage. Then pick "Known unicast (FDB hit)": the untagged frame on p1 gets the PVID, VLAN 10, and passes.' },
    program: { code: "#include <stdio.h>\n#include <stdint.h>\n\n// A user-space model of VLAN membership: one bitmap per VLAN, bit p set = port p is a member.\nuint8_t member[32];\nint pvid[5] = {0, 10, 10, 20, 0};          // PVID per port; port 4 (a trunk) has none in this model\n\nint ingress(int port, int tag_vid) {       // tag_vid 0 = the frame carries no tag\n    int vid = tag_vid ? tag_vid : pvid[port];\n    if (vid == 0 || !(member[vid] & (1u << port))) return -1;   // ingress filter\n    return vid;\n}\n\nint main(void) {\n    member[10] = (1u << 1) | (1u << 2) | (1u << 4);   // VLAN 10: ports 1, 2, 4\n    member[20] = (1u << 3) | (1u << 4);               // VLAN 20: ports 3, 4\n    int tests[4][2] = {{1, 0}, {4, 20}, {1, 20}, {4, 0}};   // {in port, tag VID}\n    for (int i = 0; i < 4; i++) {\n        int in = tests[i][0], vid = ingress(in, tests[i][1]);\n        printf(\"port %d, tag %d: \", in, tests[i][1]);\n        if (vid < 0) { printf(\"dropped by the ingress filter\\n\"); continue; }\n        printf(\"VLAN %d, flood to ports\", vid);\n        for (int p = 1; p <= 4; p++)\n            if (p != in && (member[vid] & (1u << p))) printf(\" %d\", p);\n        printf(\"\\n\");\n    }\n    return 0;\n}\n", note: 'A user-space model: member[vid] is a bitmap, bit p set means port p is in the VLAN. Watch ingress() pick the VID (tag first, else PVID), then test the input port\'s bit. Port 4 is a trunk with no PVID in this model, so an untagged frame on it is dropped.' },
    internals: [
      "**Store.** Switch chips commonly keep a **VLAN table** indexed directly by the 12-bit VID. Each entry holds a port bitmap for membership, another for untagged egress, and per-VLAN settings such as learning on or off.",
      "**Lookup.** Indexed by VID, the table needs no hashing: one direct memory read per frame. That is what the array member[vid] models.",
      "**Classify first.** Classification happens before any FDB lookup, because the FDB is keyed by (VLAN, MAC): the same MAC address can be learned separately in two VLANs. A flood is the VLAN's member bitmap with the input port's bit cleared.",
      "**SAI.** Details (optional): in SAI a VLAN is an object (SAI_VLAN_ATTR_VLAN_ID), and each membership is a VLAN member object with SAI_VLAN_MEMBER_ATTR_VLAN_ID and SAI_VLAN_MEMBER_ATTR_BRIDGE_PORT_ID. The PVID is a port attribute, SAI_PORT_ATTR_PORT_VLAN_ID.",
    ],
    experiments: [
      'Example 1: an untagged frame arrives on port 1, whose PVID is 10. It belongs to VLAN 10. Port 1 is a member, so it passes, and a flood goes to the other members, ports 2 and 4.',
      'Example 2: a frame carrying VID 20 arrives on port 4, a member of VLAN 20. It passes, and a flood goes only to port 3. Ports 1 and 2 are not in VLAN 20, so they never see it.',
      'Example 3: a frame carrying VID 20 arrives on port 1. Bit 1 of member[20] is clear, so ingress filtering drops it. Without the filter, a host on an access port could inject frames into any VLAN just by writing a VID.',
      'In the program, add `member[20] |= 1u << 1;` before the loop and rerun. What happens to the third test frame now?',
    ],
    debug: {
      brief: 'A frame carrying VID 20 arrives on port 1, which is only in VLAN 10. It should be dropped, but it is accepted into VLAN 20. Step ingress().',
      code: "#include <stdio.h>\n#include <stdint.h>\n\nuint8_t member[32];\nint pvid[3] = {0, 10, 20};\n\nint ingress(int port, int tag_vid) {           // returns the VLAN, or -1 if filtered\n    int vid = tag_vid ? tag_vid : pvid[port];\n    if (!(member[pvid[port]] & (1u << port))) return -1;   // ingress filter\n    return vid;\n}\n\nint main(void) {\n    member[10] = 1u << 1;                      // VLAN 10: port 1 only\n    member[20] = 1u << 2;                      // VLAN 20: port 2 only\n    printf(\"port 1, no tag  -> VLAN %d\\n\", ingress(1, 0));\n    printf(\"port 1, tag 20  -> VLAN %d\\n\", ingress(1, 20));\n    return 0;\n}\n",
      hint: 'Which VLAN\'s member bitmap does the filter test?',
      rootCause: 'The filter tests member[pvid[port]], the port\'s own VLAN, instead of member[vid], the VLAN the frame was classified into. Port 1 is always a member of its own PVID, so every frame on it passes, whatever VID it carries.',
      fix: 'if (!(member[vid] & (1u << port))) return -1;',
    },
    quiz: [
      { q: 'A frame without a VID arrives on a port whose PVID is 10. Which VLAN does it belong to?', options: ['10', 'None: it is dropped', '1', '0'], answer: 0, explain: 'Frames without a VID get the port\'s PVID.' },
      { q: 'A frame carrying VID 30 arrives on a port that is not a member of VLAN 30. With ingress filtering on, what happens?', options: ['It is dropped', 'It is flooded in VLAN 30', 'It is given the PVID instead', 'It is sent to the CPU'], answer: 0, explain: 'Ingress filtering drops frames for VLANs the input port is not in.' },
      { q: 'VLAN 20 has member ports 3 and 4. A broadcast in VLAN 20 arrives on port 4. Which ports receive a copy?', options: ['Port 3 only', 'Ports 1, 2 and 3', 'Ports 3 and 4', 'Every port'], answer: 0, explain: 'A flood goes to the VLAN\'s members except the input port.' },
      { q: 'How many bits is a VLAN ID, and how many values are usable?', options: ['12 bits, 4094 usable', '8 bits, 255 usable', '16 bits, 65535 usable', '12 bits, 4096 usable'], answer: 0, explain: '12 bits give 4096 values; 0 and 4095 are reserved.' },
    ],
    practical: { task: 'In the program, port 2 has PVID 10. Which VLAN does an untagged frame arriving on port 2 belong to? Answer with the number.', accept: ['10', 'vlan 10', 'vlan10'], hint: 'Look at pvid[2].', explain: 'No VID in the frame, so it gets the PVID, 10; port 2 is a member, so it passes.' },
  }),

  L({
    id: 'm15-vlan.2', title: 'Tag handling',
    summary: 'The 802.1Q tag is 4 bytes after the source MAC: TPID 0x8100, then PCP, DEI and VID. Egress adds it for tagged members and removes it for untagged ones.',
    prerequisites: ['m15-vlan.1'],
    intro: [
      "A frame carries its VLAN in an **802.1Q tag** (IEEE 802.1Q): 4 bytes inserted right after the source MAC. The first 2 bytes are the **TPID**, 0x8100. It sits where the EtherType would be and tells a parser that a tag follows. The next 2 bytes are the **TCI** (tag control information): a 3-bit **PCP** (priority), a 1-bit **DEI** (drop eligible) and the 12-bit **VID**. The original EtherType follows the tag.",
      "Inside the switch, every frame already has a VLAN from classification (m15-vlan.1), tagged on arrival or not. On egress the switch checks each output port's membership. **A tagged member gets the frame with a tag carrying the VID; an untagged member gets it without one.**",
      "So a frame from a host on an access port gains a tag when it leaves on a trunk, and a tagged frame from the trunk loses its tag when it leaves on an access port. Hosts on access ports never see tags. Trunks between switches always carry them, which is how one cable carries many VLANs. Each port is a **tagged / untagged member** of each of its VLANs.",
    ],
    terms: [
      { term: '802.1Q tag', meaning: '4 bytes after the source MAC: TPID 0x8100 + TCI.' },
      { term: 'TPID', meaning: 'Tag protocol identifier, 0x8100 for an 802.1Q tag; it sits in the EtherType position.' },
      { term: 'TCI', meaning: 'Tag control information: PCP (3 bits) | DEI (1 bit) | VID (12 bits).' },
      { term: 'PCP', meaning: 'Priority code point: a 3-bit class of service, used for queuing.' },
      { term: 'DEI', meaning: 'Drop eligible indicator: 1 bit marking frames that may be dropped first under congestion.' },
      { term: 'Tagged / untagged member', meaning: 'Whether frames of this VLAN leave the port with or without an 802.1Q tag.' },
    ],
    lab: { id: 'm15-switch', props: { preset: 'trunk' }, caption: 'A frame tagged VID 20 arrives on the trunk p4 and leaves untagged on p3, an untagged member of VLAN 20. Then pick "Unknown unicast (flood)": one copy leaves untagged on p2, one tagged on p4. In the configuration, make p2 a tagged member (2t) and compare.' },
    program: { code: "#include <stdio.h>\n#include <stdint.h>\n\n// A user-space model of 802.1Q tag handling on a frame held in a byte array.\nuint8_t frame[20] = {2, 0, 0, 0, 0, 0x0b,  2, 0, 0, 0, 0, 0x0a,  0x08, 0x00};  // dst, src, IPv4\nint len = 14;                                   // the Ethernet header only, no payload\n\nvoid show(const char *what) {                   // bytes 12 onwards: what follows the source MAC\n    printf(\"%s\", what);\n    for (int i = 12; i < len; i++) printf(\" %02x\", frame[i]);\n    printf(\"\\n\");\n}\nvoid push_tag(int pcp, int vid) {               // insert 4 bytes after the source MAC\n    for (int i = len - 1; i >= 12; i--) frame[i + 4] = frame[i];\n    uint16_t tci = (uint16_t)(pcp << 13 | vid); // DEI 0\n    frame[12] = 0x81; frame[13] = 0x00;         // TPID 0x8100\n    frame[14] = tci >> 8; frame[15] = tci & 0xff;\n    len += 4;\n}\nvoid pop_tag(void) {                            // remove the 4 tag bytes again\n    for (int i = 16; i < len; i++) frame[i - 4] = frame[i];\n    len -= 4;\n}\nint main(void) {\n    show(\"from the host (untagged):\");\n    push_tag(5, 10); show(\"out of the trunk (tagged):\");\n    int tci = frame[14] << 8 | frame[15];\n    printf(\"TCI 0x%04x: PCP %d, DEI %d, VID %d\\n\", tci, tci >> 13, (tci >> 12) & 1, tci & 0x0fff);\n    pop_tag(); show(\"out of an access port:\");\n    return 0;\n}\n", note: 'A user-space model over a byte array; only bytes 12 onwards are printed (the MACs do not change). Watch push_tag() shift the EtherType 4 bytes right and write 81 00 a0 0a in the gap, and pop_tag() shift it back.' },
    internals: [
      "**Egress.** Tags are added and removed at egress, per output port, from the VLAN table's untagged bitmap. So one flooded packet can leave tagged on some ports and untagged on others.",
      "**Length.** Adding a tag makes the frame 4 bytes longer. 802.1Q raises the maximum frame size by 4 bytes (1522 instead of 1518 bytes, FCS included) so a full-size frame can still be tagged.",
      "**FCS.** The frame check sequence (FCS) covers the whole frame, so it must be recomputed whenever a tag is added or removed.",
      "**Variants.** Details (optional): VID 0 is a **priority tag**. It carries only PCP, and the frame is treated as untagged (it gets the PVID) but keeps its priority. **QinQ** (IEEE 802.1ad) stacks a second, outer tag with TPID 0x88A8. In SAI, the egress choice is SAI_VLAN_MEMBER_ATTR_VLAN_TAGGING_MODE on the VLAN member, set to SAI_VLAN_TAGGING_MODE_TAGGED or SAI_VLAN_TAGGING_MODE_UNTAGGED.",
    ],
    experiments: [
      'Example 1: TCI 0xa00a is 1010 0000 0000 1010 in binary. The top 3 bits 101 give PCP 5, the next bit gives DEI 0, and the low 12 bits 0x00a give VID 10. In C: `tci >> 13`, `(tci >> 12) & 1`, `tci & 0x0fff`.',
      'Example 2: to tag a frame with PCP 0 and VID 300, write 81 00 01 2c after the source MAC. 300 is 0x12c, and with PCP 0 and DEI 0 the TCI is 0x012c.',
      'Example 3: VLAN 10 has port 2 untagged and port 4 tagged. A flood in VLAN 10 sends one copy out of port 2 as 08 00 … (no tag) and one out of port 4 as 81 00 00 0a 08 00 … (tag with VID 10, PCP 0).',
      'In the program, change push_tag(5, 10) to push_tag(0, 4094). What bytes does the trunk line print?',
    ],
    debug: {
      brief: 'A switch reads VLAN 300 from the wire as VLAN 44. Step the tag decoding.',
      code: "#include <stdio.h>\n#include <stdint.h>\n\nint main(void) {\n    uint8_t tag[2] = {0x01, 0x2c};                 // TCI on the wire: PCP 0, DEI 0, VID 300\n    uint16_t tci = (tag[0] << 8) | tag[1];\n    int vid = tci & 0xff;                          // extract the VLAN ID\n    printf(\"TCI 0x%04x -> VLAN %d\\n\", tci, vid);\n    return 0;\n}\n",
      hint: 'How many bits wide is the VID, and how many bits does 0xff keep?',
      rootCause: 'The VID is 12 bits, but tci & 0xff keeps only 8: 300 is 0x12c, and 0x12c & 0xff = 0x2c = 44. VLANs 1–255 look fine, which is why such a bug survives simple tests.',
      fix: 'int vid = tci & 0x0fff; (PCP is tci >> 13 and DEI is (tci >> 12) & 1.)',
    },
    quiz: [
      { q: 'TCI = 0x6014. What are PCP and VID?', options: ['PCP 3, VID 20', 'PCP 6, VID 20', 'PCP 3, VID 14', 'PCP 0, VID 6014'], answer: 0, explain: '0x6014 = 0110 0000 0001 0100: top 3 bits 011 = 3, DEI 0, low 12 bits 0x014 = 20.' },
      { q: 'A frame of VLAN 20 leaves through a port that is an untagged member of VLAN 20. How does it leave?', options: ['Without a tag', 'With a tag, VID 20', 'With a tag, VID 0', 'It is not sent'], answer: 0, explain: 'Untagged membership means the tag is removed on that port.' },
      { q: 'The bytes after the source MAC are 81 00 e0 64 08 00. What are PCP, VID and the inner EtherType?', options: ['PCP 7, VID 100, EtherType 0x0800', 'PCP 3, VID 100, EtherType 0x8100', 'PCP 7, VID 64, EtherType 0x0800', 'PCP 0, VID 0xe064, EtherType 0x0800'], answer: 0, explain: 'TCI 0xe064: top 3 bits 111 = 7, DEI 0, low 12 bits 0x064 = 100. The EtherType after the tag is 0x0800 (IPv4).' },
      { q: 'How many bytes does an 802.1Q tag add to a frame?', options: ['4', '2', '12', '8'], answer: 0, explain: '2 bytes of TPID and 2 bytes of TCI.' },
    ],
    practical: { task: 'What TPID value (in hex) marks an 802.1Q VLAN tag?', accept: ['0x8100', '8100'], hint: 'It sits where the EtherType would be.', explain: '0x8100 tells the parser a 4-byte VLAN tag follows.' },
    revisitedIn: ['m15-lab'],
  }),
];
