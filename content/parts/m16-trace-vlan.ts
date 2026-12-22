import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 16, status: 'ready' });

// m16-trace-vlan split into two parts: Create VLAN -> Add member.
// Every key, table, daemon and SAI name was checked against public upstream SONiC (sonic-utilities
// config/vlan.py, sonic-swss cfgmgr/vlanmgr.cpp and orchagent/portsorch.cpp + orchdaemon.cpp,
// sonic-sairedis lib/VirtualObjectIdManager.cpp, sonic-buildimage database_config.json.j2) and the
// OCP SAI headers (saitypes.h, saivlan.h, saibridge.h, saiport.h). Programs are simulated traces that
// print the chain for one fixed command; the object ids they print are illustrative.
export const parts: Lesson[] = [
  L({
    id: 'm16-trace-vlan.1', title: 'Create VLAN: config vlan add 100',
    summary: 'Follow `config vlan add 100` from the CLI through CONFIG_DB, vlanmgrd, APPL_DB and orchagent, down to one SAI create_vlan call that syncd hands to the vendor SAI.',
    prerequisites: ['m16-orchagent', 'm16-syncd'],
    intro: [
      'This part follows one command, `sudo config vlan add 100`, through every layer of the previous lessons. It is the sonic-utilities command that creates VLAN 100. Each hop leaves an entry you could read with redis-cli on a switch, so the chain is also a map for debugging. Watch the **key separator** as you go: **"|" in CONFIG_DB and STATE_DB, ":" in APPL_DB and ASIC_DB**.',
      'The CLI (config/vlan.py in sonic-utilities) checks the id first. It must be in 1–4094, must not be 1 (the default VLAN) and must not exist yet. Then it writes a single CONFIG_DB entry: key `VLAN|Vlan100` with the field vlanid = 100. That is all the CLI does.',
      '**vlanmgrd** (swss container) subscribes to the CONFIG_DB VLAN table. It builds the Linux side first, on the kernel **Bridge**: `bridge vlan add vid 100 dev Bridge self` and `ip link add link Bridge up name Vlan100 address <switch MAC> type vlan id 100`. Then it produces the APPL_DB entry `VLAN_TABLE:Vlan100` {admin_status up, mtu 9100, mac, host_ifname} and writes `VLAN_TABLE|Vlan100` {state ok} to STATE_DB.',
      'In orchagent, PortsOrch pops `VLAN_TABLE:Vlan100` and calls `create_vlan` with one attribute, `SAI_VLAN_ATTR_VLAN_ID = 100`. sairedis answers at once with a **VID (virtual object id)** such as `oid:0x26000000000001`. **syncd** calls the vendor `create_vlan`, which returns a **RID (real object id)**. syncd stores the VID↔RID pair and writes `ASIC_STATE:SAI_OBJECT_TYPE_VLAN:oid:0x26000000000001` to ASIC_DB. The ASIC now has VLAN 100, with no member ports yet.',
    ],
    terms: [
      { term: 'VID (virtual object id)', meaning: 'The 64-bit id sairedis gives orchagent for every SAI object; it encodes the object type, so it is readable without the ASIC.' },
      { term: 'RID (real object id)', meaning: 'The id the vendor SAI returns; only syncd sees it and keeps the VID↔RID mapping.' },
      { term: 'Bridge', meaning: 'The Linux bridge with VLAN filtering that vlanmgrd creates at start-up; VLANs and members are mirrored onto it.' },
      { term: 'Key separator', meaning: 'The character between table and key: "|" in CONFIG_DB and STATE_DB, ":" in APPL_DB and ASIC_DB.' },
    ],
    program: { code: String.raw`#include <stdio.h>

// A simulated trace of "config vlan add 100": one line per hop, CLI to ASIC.
// The ids are illustrative. sairedis puts the SAI object type in bits 48-55
// of every VID it hands out: 0x26 = SAI_OBJECT_TYPE_VLAN (38 in saitypes.h).
unsigned long long vid_of(unsigned type, unsigned long long index) {
    return ((unsigned long long)type << 48) | index;
}

int main(void) {
    int vlan = 100;
    unsigned long long vlan_oid = vid_of(0x26, 1);
    printf("CLI        config vlan add %d\n", vlan);
    printf("CONFIG_DB  VLAN|Vlan%d  vlanid=%d\n", vlan, vlan);
    printf("vlanmgrd   bridge vlan add vid %d dev Bridge self\n", vlan);
    printf("vlanmgrd   ip link add link Bridge up name Vlan%d ... type vlan id %d\n", vlan, vlan);
    printf("APPL_DB    VLAN_TABLE:Vlan%d  admin_status=up mtu=9100\n", vlan);
    printf("STATE_DB   VLAN_TABLE|Vlan%d  state=ok\n", vlan);
    printf("orchagent  create_vlan(SAI_VLAN_ATTR_VLAN_ID=%d) -> oid:0x%llx\n", vlan, vlan_oid);
    printf("syncd      vendor create_vlan, store VID oid:0x%llx <-> RID\n", vlan_oid);
    printf("ASIC_DB    ASIC_STATE:SAI_OBJECT_TYPE_VLAN:oid:0x%llx\n", vlan_oid);
    return 0;
}
`, note: 'A simulated trace, not a switch: each printf is one hop of the real pipeline, in the order upstream SONiC performs them. Change vlan to 200 and run it again: every key follows the id, while the object id does not (it is just the next free index of type 0x26). Watch the separators: | in CONFIG_DB and STATE_DB, : in APPL_DB and ASIC_DB.' },
    internals: [
      '**Read the databases.** Database numbers come from database_config.json in sonic-buildimage: APPL_DB 0, ASIC_DB 1, COUNTERS_DB 2, CONFIG_DB 4, STATE_DB 6. On a switch, `redis-cli -n 4 HGETALL "VLAN|Vlan100"` shows the CLI\'s entry and `redis-cli -n 0 HGETALL "VLAN_TABLE:Vlan100"` shows what vlanmgrd produced. vlanmgrd fills in admin_status up when CONFIG_DB gives none, mtu 9100 (its DEFAULT_MTU_STR) and the switch MAC.',
      '**Order.** The member path in the next part waits until STATE_DB has `VLAN_TABLE|Vlan100`, which vlanmgrd writes only after the kernel VLAN exists. In orchagent, upstream orchdaemon.cpp gives APP_VLAN_TABLE_NAME the priority portsorch_base_pri + 2, above APP_VLAN_MEMBER_TABLE_NAME (portsorch_base_pri). So a pending VLAN is created before its pending members.',
      '**Decode the VID.** The layout, from sonic-sairedis lib/VirtualObjectIdManager.cpp: bits 56–63 switch index, 48–55 SAI object type, 40–47 global context, bit 39 an extensions flag, bits 0–38 the object index. A VID printed as 0x26 followed by 12 hex digits is therefore a VLAN (SAI_OBJECT_TYPE_VLAN = 38 = 0x26).',
      '**Hide the RID.** The RID behind a VID has a vendor-defined format. It never appears outside syncd, apart from the VIDTORID and RIDTOVID hashes syncd keeps in ASIC_DB.',
    ],
    experiments: [
      'Example 1: `sudo config vlan add 1` fails with "Vlan1 is default VLAN". VLAN 1 is reserved as the default VLAN, so the check fails before anything is written to CONFIG_DB.',
      'Example 2: `sudo config vlan add 4095` fails with "Invalid VLAN ID 4095 (2-4094)". IEEE 802.1Q reserves 4095, and the range check runs before any database write.',
      'Example 3: decode `oid:0x26000000000001`. (0x26000000000001 >> 48) & 0xff = 0x26 = 38, which is SAI_OBJECT_TYPE_VLAN in saitypes.h. The low bits (1) are only an index.',
      'In the program, change vlan_oid to vid_of(0x26, 7) and predict which lines change. Only the object id changes; every Redis key still comes from the VLAN number.',
    ],
    debug: {
      brief: 'A tool that pre-checks VLAN ids before calling the CLI accepts VLAN 4095. Run it and compare with what `config vlan add` allows.',
      code: String.raw`#include <stdio.h>

// Pre-check for VLAN ids before running "config vlan add".
int vlan_id_ok(int vid) {
    return vid >= 2 && vid <= 4095;
}

int main(void) {
    int tests[4] = {1, 100, 4094, 4095};
    for (int i = 0; i < 4; i++) {
        printf("vlan %d -> %s\n", tests[i], vlan_id_ok(tests[i]) ? "accepted" : "rejected");
    }
    return 0;
}
`,
      hint: 'Which VLAN ids does IEEE 802.1Q reserve, and what range does the CLI\'s error message give?',
      rootCause: 'The upper bound is off by one. 802.1Q reserves VID 0 (priority-tagged frames) and 4095 (0xFFF, reserved), so usable VLANs are 1–4094, and SONiC also keeps 1 as the default VLAN. The pre-check passes 4095, and the command then fails in the CLI ("Invalid VLAN ID 4095 (2-4094)").',
      fix: 'Use `vid >= 2 && vid <= 4094`, the range the CLI reports.',
    },
    quiz: [
      { q: 'Which CONFIG_DB key does `sudo config vlan add 100` write?', options: ['VLAN|Vlan100', 'VLAN_TABLE:Vlan100', 'ASIC_STATE:SAI_OBJECT_TYPE_VLAN:Vlan100', 'VLAN_TABLE|Vlan100'], answer: 0, explain: 'CONFIG_DB uses the table name VLAN and "|" as separator. VLAN_TABLE:Vlan100 is the APPL_DB entry and VLAN_TABLE|Vlan100 the STATE_DB one, both written by vlanmgrd.' },
      { q: 'Which process creates the Linux interface Vlan100?', options: ['vlanmgrd', 'orchagent', 'syncd', 'the CLI'], answer: 0, explain: 'vlanmgrd runs bridge vlan add … and ip link add … type vlan id 100 before producing the APPL_DB entry.' },
      { q: 'How many attributes does PortsOrch pass to create_vlan for VLAN 100?', options: ['1', '2', '3', '0'], answer: 0, explain: 'addVlan passes only SAI_VLAN_ATTR_VLAN_ID = 100. Members are separate objects.' },
      { q: 'In ASIC_DB, what does the byte 0x26 at the top of oid:0x26000000000001 tell you?', options: ['The object type is SAI_OBJECT_TYPE_VLAN', 'The VLAN id is 0x26', 'The switch index is 0x26', 'The vendor RID'], answer: 0, explain: 'sairedis puts the object type in bits 48–55 of every VID; 0x26 = 38 = SAI_OBJECT_TYPE_VLAN.' },
    ],
    practical: { task: 'Write the APPL_DB key vlanmgrd produces for `sudo config vlan add 200`.', accept: ['vlan_table:vlan200'], hint: 'APPL_DB table name, then ":", then the VLAN name.', explain: 'VLAN_TABLE:Vlan200: APPL_DB uses the table name VLAN_TABLE and ":" as separator.' },
  }),

  L({
    id: 'm16-trace-vlan.2', title: 'Add member: config vlan member add 100 Ethernet0',
    summary: 'A VLAN member travels CONFIG_DB → vlanmgrd → APPL_DB → PortsOrch and becomes two SAI objects: a bridge port and a VLAN member. An untagged member also sets the port\'s PVID.',
    prerequisites: ['m16-trace-vlan.1'],
    intro: [
      '`sudo config vlan member add 100 Ethernet0` makes Ethernet0 a **tagged (trunk) member** of VLAN 100: the port carries VLAN 100 frames with their 802.1Q tag. With `-u` (`config vlan member add -u 100 Ethernet0`) it becomes an **untagged (access) member** instead. The CLI checks that Vlan100 and Ethernet0 exist and that the port is not a router interface or a PortChannel member. Then it writes `VLAN_MEMBER|Vlan100|Ethernet0` {tagging_mode tagged} to CONFIG_DB.',
      '**vlanmgrd** first waits. It handles the member only when STATE_DB shows both the port (`PORT_TABLE|Ethernet0`) and the VLAN (`VLAN_TABLE|Vlan100`) as ready. Otherwise the entry stays in its pending queue, **m_toSync**, for the next pass. Once both are ready, it enslaves the port to the kernel Bridge and adds VLAN 100 on it. It produces `VLAN_MEMBER_TABLE:Vlan100:Ethernet0` {tagging_mode tagged} in APPL_DB and marks `VLAN_MEMBER_TABLE|Vlan100|Ethernet0` ok in STATE_DB.',
      '**PortsOrch** makes two SAI objects. First a **bridge port** for Ethernet0, only if the port has none yet (type PORT, the port\'s id, admin state up, FDB learning mode). Then a **VLAN member** whose attributes are ids of other objects: `SAI_VLAN_MEMBER_ATTR_VLAN_ID` = the VLAN\'s VID, `SAI_VLAN_MEMBER_ATTR_BRIDGE_PORT_ID` = the bridge port\'s VID, and `SAI_VLAN_MEMBER_ATTR_VLAN_TAGGING_MODE` = `SAI_VLAN_TAGGING_MODE_TAGGED`. syncd translates both referenced VIDs to RIDs before calling the vendor.',
      'An untagged member changes three things. The kernel command adds `pvid untagged`. The tagging mode is `SAI_VLAN_TAGGING_MODE_UNTAGGED`. And PortsOrch also sets the **PVID**, `SAI_PORT_ATTR_PORT_VLAN_ID = 100`, on the port, so **untagged frames that arrive on it are put into VLAN 100**.',
    ],
    terms: [
      { term: 'Tagged (trunk) member', meaning: 'A port that carries the VLAN with an 802.1Q tag; it can carry many VLANs.' },
      { term: 'Untagged (access) member', meaning: 'A port that sends the VLAN without a tag; untagged frames received on it belong to its PVID.' },
      { term: 'PVID', meaning: 'Port VLAN id: the VLAN given to untagged frames received on a port.' },
      { term: 'Bridge port', meaning: 'SAI object that makes a port (or LAG) a member of the switch\'s 802.1Q bridge; VLAN members point at it.' },
      { term: 'm_toSync', meaning: 'The pending queue of an Orch-style daemon: entries it cannot handle yet stay there and are retried.' },
    ],
    program: { code: String.raw`#include <stdio.h>

// A simulated trace of "config vlan member add 100 Ethernet0". Ids are
// illustrative: 0x26 = VLAN, 0x3a = BRIDGE_PORT, 0x27 = VLAN_MEMBER.
unsigned long long vid_of(unsigned type, unsigned long long index) {
    return ((unsigned long long)type << 48) | index;
}

int main(void) {
    int untagged = 0;                     // 1 = "config vlan member add -u 100 Ethernet0"
    const char *mode = untagged ? "untagged" : "tagged";
    unsigned long long vlan = vid_of(0x26, 1), bport = vid_of(0x3a, 2), member = vid_of(0x27, 3);
    printf("CONFIG_DB  VLAN_MEMBER|Vlan100|Ethernet0  tagging_mode=%s\n", mode);
    printf("vlanmgrd   STATE_DB has PORT_TABLE|Ethernet0 and VLAN_TABLE|Vlan100: go\n");
    printf("vlanmgrd   bridge vlan add vid 100 dev Ethernet0%s\n", untagged ? " pvid untagged" : "");
    printf("APPL_DB    VLAN_MEMBER_TABLE:Vlan100:Ethernet0  tagging_mode=%s\n", mode);
    printf("orchagent  create_bridge_port(TYPE_PORT, Ethernet0) -> oid:0x%llx\n", bport);
    printf("orchagent  create_vlan_member(VLAN_ID=oid:0x%llx, BRIDGE_PORT_ID=oid:0x%llx) -> oid:0x%llx\n", vlan, bport, member);
    if (untagged) {
        printf("orchagent  set Ethernet0 SAI_PORT_ATTR_PORT_VLAN_ID=100\n");
    }
    printf("syncd      %d vendor calls, referenced VIDs translated to RIDs\n", untagged ? 3 : 2);
    return 0;
}
`, note: 'A simulated trace of the member path. Look at the create_vlan_member line: its attributes are the ids of the VLAN and of the bridge port created one line earlier, so the order of the calls is forced. Set untagged to 1 and run again: the kernel command gains "pvid untagged" and one extra SAI call appears.' },
    internals: [
      '**Kernel.** From upstream vlanmgr.cpp addHostVlanMember: `ip link set Ethernet0 master Bridge && bridge vlan del vid 1 dev Ethernet0 && bridge vlan add vid 100 dev Ethernet0`, with `pvid untagged` appended for untagged members. The APPL_DB entry copies the CONFIG_DB fields, so `redis-cli -n 0 HGETALL "VLAN_MEMBER_TABLE:Vlan100:Ethernet0"` shows tagging_mode tagged.',
      '**Order.** Ordering is enforced at three places. vlanmgrd keeps the member pending until port and VLAN are ready in STATE_DB. PortsOrch keeps a member whose VLAN or port it does not know yet in m_toSync. syncd processes operations in the order they were sent, so the VLAN create comes before the member create that refers to it. A port that already has a router interface is refused: addBridgePort returns false for a port with a RIF, because **a port is either switched or routed**.',
      '**ASIC.** What the ASIC does with this state (a model; vendor details differ). On ingress, a frame\'s VLAN is its tag, or the port\'s PVID if it has none. If the port is not a member of that VLAN, ingress filtering drops the frame. The FDB is then looked up by (VLAN, destination MAC), and unknown destinations are flooded to the other members. On egress each member either keeps the tag or removes it, according to its tagging mode.',
      '**Delete.** Deleting reverses the path. `config vlan member del 100 Ethernet0` deletes the CONFIG_DB key. vlanmgrd removes the kernel membership and deletes the APPL_DB key. PortsOrch removes the VLAN member (and the bridge port once the port has no other use for it). syncd removes the objects and their VID↔RID pairs.',
    ],
    experiments: [
      'Example 1: Ethernet0 is not in any VLAN yet. `config vlan member add 100 Ethernet0` creates two ASIC objects, a BRIDGE_PORT and a VLAN_MEMBER. Adding the same port to VLAN 200 afterwards creates only one more VLAN_MEMBER, because the bridge port already exists.',
      'Example 2: `config vlan member add -u 100 Ethernet8` writes tagging_mode untagged. PortsOrch maps it to SAI_VLAN_TAGGING_MODE_UNTAGGED, then sets SAI_PORT_ATTR_PORT_VLAN_ID = 100 on Ethernet8: the third SAI call.',
      'Example 3: the member is written to CONFIG_DB while Ethernet0 is not yet in STATE_DB (the port is still being created after boot). vlanmgrd keeps the entry pending and retries. Nothing reaches APPL_DB until the port is ready.',
      'In the program, set untagged to 1 and count the orchagent lines. Then explain why the PVID line is not needed for a tagged member.',
    ],
    debug: {
      brief: 'Ethernet8 was added to VLAN 100 as an untagged member, but the host plugged into it cannot reach anyone: its untagged frames are dropped. This model holds the VLAN state the ASIC ended up with.',
      code: String.raw`#include <stdio.h>

// Untagged member Ethernet8 (slot 2) was added to VLAN 100, but untagged
// frames from the host behind it never reach the other members.
unsigned int member[256];
unsigned int untagged[256];
int pvid[4];

int classify(int port, int tag) {
    int vid = tag ? tag : pvid[port];
    if (vid == 0 || !(member[vid] & (1u << port))) {
        return -1;
    }
    return vid;
}

int main(void) {
    member[100] = (1u << 0) | (1u << 2);
    untagged[100] = 1u << 2;
    printf("tagged frame from Ethernet0   -> VLAN %d\n", classify(0, 100));
    printf("untagged frame from Ethernet8 -> VLAN %d\n", classify(2, 0));
    return 0;
}
`,
      hint: 'Which VLAN does an untagged frame belong to, and which SAI call sets it?',
      rootCause: 'Untagged frames are classified by the port\'s PVID. pvid[2] is still 0, so classify finds no VLAN and drops the frame. In SONiC, PortsOrch::addVlanMember calls setPortPvid for untagged members; a code path or vendor SAI that skips SAI_PORT_ATTR_PORT_VLAN_ID shows exactly this symptom: membership correct, untagged traffic dropped.',
      fix: 'Set the PVID together with an untagged membership (`pvid[2] = 100;`). On a switch, check SAI_PORT_ATTR_PORT_VLAN_ID in the port\'s ASIC_STATE entry after adding an untagged member.',
    },
    quiz: [
      { q: 'How many ASIC_DB objects does `config vlan member add 100 Ethernet0` create on a port that is not yet in any VLAN?', options: ['2', '1', '3', '0'], answer: 0, explain: 'A BRIDGE_PORT (first VLAN on that port) and a VLAN_MEMBER.' },
      { q: 'Which APPL_DB key does vlanmgrd produce for the member?', options: ['VLAN_MEMBER_TABLE:Vlan100:Ethernet0', 'VLAN_MEMBER|Vlan100|Ethernet0', 'VLAN_TABLE:Vlan100:Ethernet0', 'ASIC_STATE:VLAN_MEMBER'], answer: 0, explain: 'APPL_DB uses the table name VLAN_MEMBER_TABLE and ":" separators; the "|" form is the CONFIG_DB key.' },
      { q: 'vlanmgrd receives VLAN_MEMBER|Vlan100|Ethernet0 before Vlan100 is in STATE_DB. What does it do?', options: ['Keeps it pending in m_toSync and retries', 'Logs an error and drops it', 'Creates the VLAN itself', 'Writes APPL_DB anyway'], answer: 0, explain: 'The not-ready branch does it++ and continue: the entry stays for the next pass.' },
      { q: 'Which extra SAI attribute does PortsOrch set for an untagged member?', options: ['SAI_PORT_ATTR_PORT_VLAN_ID', 'SAI_VLAN_ATTR_VLAN_ID', 'SAI_BRIDGE_PORT_ATTR_TYPE', 'SAI_VLAN_MEMBER_ATTR_BRIDGE_PORT_ID'], answer: 0, explain: 'setPortPvid sets SAI_PORT_ATTR_PORT_VLAN_ID = 100 so that untagged frames received on the port join VLAN 100.' },
    ],
    practical: { task: 'What value does SAI_VLAN_MEMBER_ATTR_VLAN_TAGGING_MODE get for `config vlan member add 100 Ethernet0` (no -u)?', accept: ['sai_vlan_tagging_mode_tagged', 'tagged'], hint: 'tagging_mode in CONFIG_DB is "tagged".', explain: 'SAI_VLAN_TAGGING_MODE_TAGGED: addVlanMember maps "tagged" to it.' },
  }),
];
