import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 16, status: 'ready' });

// m16-swss split into two one-idea parts: SWSS (the producer/consumer channel into orchagent) -> Manager daemon.
// Programs are user-space models over in-memory arrays (no Redis server here).
// SONiC facts checked against public upstream: sonic-swss-common common/producerstatetable.cpp,
// consumer_state_table_pops.lua, consumerstatetable.cpp, table.h, subscriberstatetable.cpp; sonic-swss
// cfgmgr/vlanmgr.cpp, vlanmgrd.cpp, portmgr.cpp, intfmgr.cpp, orchagent/orch.cpp, portsyncd/linksync.cpp;
// sonic-buildimage dockers/docker-orchagent/supervisord.conf.common.j2 and docker-fpm-frr.
export const parts: Lesson[] = [
  L({
    id: 'm16-swss.1', title: 'SWSS: the producer/consumer channel into orchagent',
    summary: 'Daemons hand APPL_DB entries to orchagent through ProducerStateTable and ConsumerStateTable: staged fields, a key set, and one PUBLISH per pending key.',
    prerequisites: ['m16-redis'],
    intro: [
      '**SWSS** (switch state service) is the set of daemons that turn configuration and kernel events into switch-chip programming. They run in the **swss** container. At the center is **orchagent**: it reads APPL_DB and programs the chip through SAI. Around it are the helpers that write APPL_DB for it (vlanmgrd, portmgrd, intfmgrd, portsyncd, neighsyncd …). The next part covers the helpers. This one covers the channel between them and orchagent.',
      'A helper could just HSET the entry and tell orchagent "go". That has two problems: orchagent might read a half-written entry, and 100 updates to one route would wake it 100 times. swss-common\'s **ProducerStateTable** solves both. A `set` never touches the real entry `VLAN_TABLE:Vlan100`. It writes the fields into a **staging hash**, `_VLAN_TABLE:Vlan100`. It adds the key `Vlan100` to the set `VLAN_TABLE_KEY_SET`. Then it PUBLISHes on `VLAN_TABLE_CHANNEL@0`, **but only if the key was not already in the set**.',
      'On the other side, orchagent\'s **ConsumerStateTable** wakes up and pops keys from the key set. For each key it copies the staged fields into the real entry and deletes the staging hash. All of that runs in one Lua script (Redis): Redis runs it without interruption. A `del` adds the key to the key set and to a second set, `VLAN_TABLE_DEL_SET`, and removes the staging hash. The consumer then deletes the real entry and reports a DEL. These two sets are the **KEY_SET / DEL_SET** pair.',
      'The result: **many updates to one key before a pop become one notification and one delivery**, carrying the latest fields. Intermediate values are never seen.',
    ],
    terms: [
      { term: 'SWSS', meaning: 'Switch state service: orchagent plus the manager and syncer daemons in the swss container.' },
      { term: 'ProducerStateTable', meaning: 'swss-common writer for APPL_DB: stages fields, adds the key to <TABLE>_KEY_SET, publishes once.' },
      { term: 'ConsumerStateTable', meaning: 'swss-common reader used by orchagent: pops keys and moves staged fields into the real entries.' },
      { term: 'Staging hash', meaning: 'The hidden hash _<TABLE>:<key>; the producer writes fields there before the consumer copies them.' },
      { term: 'KEY_SET / DEL_SET', meaning: 'Redis sets <TABLE>_KEY_SET (keys with pending changes) and <TABLE>_DEL_SET (pending keys to delete first).' },
      { term: 'Lua script (Redis)', meaning: 'A script Redis runs atomically on the server; no other command can run in the middle of it.' },
    ],
    lab: { id: 'm16-pubsub', caption: 'Choose a table and a sequence, then step one Redis command at a time. Watch the staging hash "_TABLE:key", the KEY_SET and the PUBLISH; then the consumer\'s SPOP, the copy into the real entry and the cleanup. Try "set, set → pop": two updates, one notification, one delivery.' },
    program: { note: 'A user-space model of ProducerStateTable/ConsumerStateTable for VLAN_TABLE, with one field (mtu) per entry. Step set() twice for Vlan100 and watch publishes stay at 1; then step pop(). The real SPOP returns keys in no fixed order; the model walks them in array order so the output is fixed.', code: `#include <stdio.h>

// keyset = VLAN_TABLE_KEY_SET, delset = VLAN_TABLE_DEL_SET,
// staged = the "mtu" field of _VLAN_TABLE:<key> (0 = no staging hash).
const char *name[3] = {"Vlan100", "Vlan200", "Vlan300"};
int keyset[3], delset[3], staged[3], publishes = 0;

void set(int k, int mtu) {
    if (!keyset[k]) publishes++;          // PUBLISH only if SADD added the key
    keyset[k] = 1;
    staged[k] = mtu;
}

void del(int k) {
    if (!keyset[k]) publishes++;
    keyset[k] = 1;
    delset[k] = 1;
    staged[k] = 0;                        // DEL _VLAN_TABLE:<key>
}

void pop(void) {                          // consumer_state_table_pops.lua
    for (int k = 0; k < 3; k++) {
        if (!keyset[k]) continue;
        keyset[k] = 0;
        if (delset[k]) { delset[k] = 0; printf("  DEL VLAN_TABLE:%s\\n", name[k]); }
        if (staged[k]) printf("  orchagent gets SET %s mtu=%d\\n", name[k], staged[k]);
        else printf("  orchagent gets DEL %s\\n", name[k]);
        staged[k] = 0;
    }
}

int main(void) {
    set(0, 9100);
    set(0, 1500);
    set(1, 9100);
    del(1);
    printf("publishes: %d\\n", publishes);
    pop();
    return 0;
}
` },
    internals: [
      '**Produce.** The producer\'s set script, embedded in swss-common `common/producerstatetable.cpp` (abridged):\n```\nlocal added = redis.call(\'SADD\', KEYS[2], ARGV[2])\nfor i = 0, #KEYS - 3 do\n    redis.call(\'HSET\', KEYS[3 + i], ARGV[3 + i * 2], ARGV[4 + i * 2])\nend\nif added > 0 then\n    redis.call(\'PUBLISH\', KEYS[1], ARGV[1])\nend\n```\nThe del script does `SADD` to the key set, `SADD` to the DEL set and `DEL` of the staging hash, with the same conditional PUBLISH.',
      '**Name.** The names come from `table.h`: `getKeySetName()` is the table name + `_KEY_SET`, the DEL set is + `_DEL_SET`, the staging prefix is `_`, and the channel is the table name + `_CHANNEL@` + the database id.',
      '**Consume.** The consumer\'s script is `common/consumer_state_table_pops.lua`. It does `SPOP` of up to a batch of keys (128 by default). For each key: if `SREM` from the DEL set returns 1, `DEL` the real entry. Then `HGETALL` the staging hash, `HSET` every field into the real entry, and `DEL` the staging hash.',
      '**Deliver.** In `consumerstatetable.cpp`, a key whose staged fields are empty is reported to orchagent as a DEL, otherwise as a SET. So if a key is deleted and then set again before the pop, Redis first deletes the real entry, then writes the new fields, and orchagent receives one SET. The stale fields are gone; orchagent sees only the final state.',
    ],
    experiments: [
      'Example 1: `set(0, 9100); set(0, 1500);` then `pop()`. The first set adds Vlan100 to the key set and publishes. The second only overwrites the staged mtu. orchagent receives one SET with mtu=1500.',
      'Example 2: `set(1, 9100); del(1);` then `pop()`. Vlan200 is in the key set and in the DEL set, and the staging hash is gone. The consumer deletes VLAN_TABLE:Vlan200 and reports DEL. orchagent never sees the value 9100.',
      'Example 3: `del(2); set(2, 9216);` then `pop()`. The DEL set holds Vlan300 and the staging hash holds mtu=9216. The consumer deletes the old entry, writes the new one and reports one SET with mtu=9216.',
      'In the lab, compare the number of PUBLISH commands in "set → pop" and "set, set → pop".',
    ],
    debug: {
      brief: 'A model producer forgets to check whether the key is already pending. Watch how many notifications three updates to one key cause.',
      code: `#include <stdio.h>

int keyset[1], staged[1], publishes = 0;

void set(int k, int mtu) {
    keyset[k] = 1;
    staged[k] = mtu;
    publishes++;
}

int main(void) {
    set(0, 9100);
    set(0, 9000);
    set(0, 1500);
    printf("publishes: %d, staged mtu: %d\\n", publishes, staged[0]);
    return 0;
}`,
      hint: 'In the real script, when does PUBLISH happen?',
      rootCause: 'The model publishes on every set, so three updates wake the consumer three times, although only the last value will be delivered. The real script publishes only when SADD added the key (added > 0), i.e. only for the first update while the key is pending.',
      fix: 'Publish only when the key was not yet in the key set: `if (!keyset[k]) publishes++;` before `keyset[k] = 1;`.',
    },
    quiz: [
      { q: 'A ProducerStateTable sets VLAN_TABLE:Vlan100 three times before orchagent pops. How many PUBLISH messages are sent?', options: ['1', '0', '3', '6'], answer: 0, explain: 'PUBLISH happens only when SADD added the key; the second and third sets find it already in the set.' },
      { q: 'Right after vlanmgrd calls set on a new key, which key does NOT exist yet?', options: ['VLAN_TABLE:Vlan100', 'VLAN_TABLE_KEY_SET', '_VLAN_TABLE:Vlan100', 'none, all exist'], answer: 0, explain: 'Only the consumer creates the real entry when it pops.' },
      { q: 'What does the lesson program print first?', options: ['publishes: 2', 'publishes: 4', 'publishes: 1', 'publishes: 3'], answer: 0, explain: 'One publish for Vlan100 (the second set finds it pending) and one for Vlan200 (the del finds it pending).' },
      { q: 'Why is the consumer\'s pop done in one Lua script?', options: ['Redis runs it atomically, so no producer command can interleave with the copy', 'Lua is faster than C', 'SPOP only works in Lua', 'To compress the data'], answer: 0, explain: 'The copy from staging hash to real entry and the cleanup happen as one step.' },
    ],
    practical: { task: 'Name the Redis set a ProducerStateTable for ROUTE_TABLE adds keys to.', accept: ['route_table_key_set'], hint: 'Table name + a suffix (table.h: getKeySetName).', explain: 'ROUTE_TABLE_KEY_SET; the channel is ROUTE_TABLE_CHANNEL@0 and the staging hashes are _ROUTE_TABLE:<prefix>.' },
  }),

  L({
    id: 'm16-swss.2', title: 'Manager daemons: from CONFIG_DB to Linux and APPL_DB',
    summary: 'A *mgrd daemon reacts to CONFIG_DB, configures the Linux kernel, waits for its dependencies in STATE_DB and publishes the entry to APPL_DB.',
    prerequisites: ['m16-swss.1'],
    intro: [
      'Each manager daemon (*mgrd) owns a few CONFIG_DB tables: `vlanmgrd`, `portmgrd`, `intfmgrd`, `vrfmgrd`, `nbrmgrd`, `buffermgrd`, `coppmgrd` … (sources in sonic-swss `cfgmgr/`). vlanmgrd, for example, watches `VLAN` and `VLAN_MEMBER` through a **SubscriberStateTable**.',
      'For each CONFIG_DB entry a manager does two things. First it configures **Linux**. The kernel must see the same ports, VLANs and addresses as the switch chip, because protocols such as BGP, LLDP and ARP run on the CPU and use ordinary Linux network interfaces: each one is a **netdev**. vlanmgrd runs commands like `bridge vlan add vid 100 dev Bridge self` and `ip link add link Bridge up name Vlan100 … type vlan id 100`. Second, it publishes the entry to **APPL_DB** with a ProducerStateTable, for orchagent.',
      'Managers respect **dependencies**. A VLAN member can be configured only when the port and the VLAN exist, which STATE_DB records with `state` = `ok`. **A missing dependency is not an error.** The entry stays in the daemon\'s to-do map, m_toSync, and is tried again on the next pass.',
      'A syncer (*syncd) goes the other way: it copies state from the kernel or another program into Redis. portsyncd writes port readiness into STATE_DB. neighsyncd turns kernel neighbor entries into APPL_DB `NEIGH_TABLE` entries. fpmsyncd (in the bgp container) writes routes from FRR into `ROUTE_TABLE`.',
    ],
    terms: [
      { term: 'Manager daemon (*mgrd)', meaning: 'A swss daemon that turns CONFIG_DB entries into Linux configuration and APPL_DB entries.' },
      { term: 'Syncer (*syncd)', meaning: 'A daemon that mirrors kernel or protocol state into Redis (portsyncd, neighsyncd, fpmsyncd). Not the syncd container.' },
      { term: 'netdev', meaning: 'A Linux network interface (Ethernet0, Vlan100, Bridge), as shown by ip link.' },
      { term: 'm_toSync', meaning: 'A daemon\'s map of pending changes; entries that cannot be applied yet stay there for retry.' },
      { term: 'SubscriberStateTable', meaning: 'swss-common reader that watches CONFIG_DB or STATE_DB keys through keyspace notifications.' },
    ],
    program: { note: 'A user-space model of vlanmgrd\'s VLAN member task: pending members wait until STATE_DB shows both the port and the VLAN ready. Step the three passes and watch ntodo shrink. The real code is C++ in cfgmgr/vlanmgr.cpp.', code: `#include <stdio.h>

int todo_port[4] = {0, 4}, ntodo = 2;   // pending VLAN_MEMBER|Vlan100|EthernetN
int port_ok[8], vlan100_ok;              // STATE_DB readiness (index = N / 4)

void do_member_task(int pass) {
    int k = 0;
    printf("pass %d:\\n", pass);
    while (k < ntodo) {
        int p = todo_port[k];
        if (!port_ok[p / 4] || !vlan100_ok) {
            printf("  Ethernet%d not ready, keep it\\n", p);
            k++;                                     // like it++
            continue;
        }
        printf("  bridge vlan add vid 100 dev Ethernet%d; APPL_DB VLAN_MEMBER_TABLE:Vlan100:Ethernet%d\\n", p, p);
        for (int j = k; j + 1 < ntodo; j++) todo_port[j] = todo_port[j + 1];
        ntodo--;                                     // like m_toSync.erase(it)
    }
}

int main(void) {
    do_member_task(1);
    vlan100_ok = 1; port_ok[0] = 1;   // vlanmgrd made Vlan100, portsyncd: Ethernet0
    do_member_task(2);
    port_ok[1] = 1;                   // portsyncd: Ethernet4
    do_member_task(3);
    printf("pending: %d\\n", ntodo);
    return 0;
}
` },
    internals: [
      '**Subscribe.** In sonic-swss `orchagent/orch.cpp`, `Orch::addConsumer` uses a `SubscriberStateTable` for CONFIG_DB and STATE_DB tables (keyspace notifications) and a `ConsumerStateTable` for APPL_DB tables.',
      '**Loop.** Each daemon (`vlanmgrd.cpp`) is an event loop. It runs `select()` over its subscriptions, puts changed keys into `m_toSync` and calls `doTask()`. On a select timeout it calls `doTask()` again, so waiting entries are retried.',
      '**Apply.** The heart of the member task in upstream sonic-swss `cfgmgr/vlanmgr.cpp` (abridged C++):\n```\nif (!isMemberStateOk(port_alias) || !isVlanStateOk(vlan_alias)) {\n    it++;          // not ready, delaying\n    continue;\n}\naddHostVlanMember(vlan_id, port_alias, tagging_mode);\nm_appVlanMemberTableProducer.set(key, kfvFieldsValues(t));\nm_stateVlanMemberTable.set(kfvKey(t), fvVector);   // state = ok\n...\nit = consumer.m_toSync.erase(it);\n```\naddHostVlanMember runs `ip link set <port> master Bridge`, `bridge vlan del vid 1 dev <port>` and `bridge vlan add vid <id> dev <port>`, with `pvid untagged` added for untagged members.',
      '**Other managers.** They follow the same shape. portmgrd sets `mtu` and admin state with `ip link set dev <port> …` and writes APPL_DB `PORT_TABLE`. intfmgrd adds IP addresses on Linux interfaces and writes APPL_DB `INTF_TABLE`. At start-up vlanmgrd creates a VLAN-aware Linux bridge named `Bridge` (`ip link add Bridge up type bridge`, then `vlan_filtering 1`); each VLAN gets a netdev `Vlan100` on it. On a hardware switch the chip forwards the traffic; the kernel bridge serves the CPU\'s own traffic.',
    ],
    experiments: [
      'Example 1: in pass 1, neither Vlan100 nor any port is ready. Both members print "not ready, keep it" and ntodo stays 2. Nothing is an error; the work waits.',
      'Example 2: before pass 2, Vlan100 and Ethernet0 become ready. Ethernet0 is configured and removed from the to-do list. The loop does not advance k after a removal, because the next entry has moved into slot k. Ethernet4 still waits.',
      'Example 3: before pass 3, Ethernet4 becomes ready. It is configured and `pending: 0` is printed. On a switch, a member that never becomes ready shows up as a CONFIG_DB VLAN_MEMBER entry with no APPL_DB VLAN_MEMBER_TABLE counterpart.',
      'Set port_ok[1] = 1 before pass 1 too. Is anything configured in pass 1? Why not?',
    ],
    debug: {
      brief: 'After a reboot, Ethernet0 joins VLAN 100 but Ethernet4 never does, although STATE_DB shows both ports ready and vlanmgrd keeps retrying. The readiness check looks like this.',
      code: `#include <stdio.h>

// port_ok[] is indexed by port slot (Ethernet number / 4), as in the lesson program.
int port_ok[8];
int vlan_ok[256];

int member_ready(int vlan, int ethernet_number) {
    return port_ok[ethernet_number] && vlan_ok[vlan];
}

int main(void) {
    vlan_ok[100] = 1;
    port_ok[0] = 1;              // Ethernet0 ready (slot 0)
    port_ok[1] = 1;              // Ethernet4 ready (slot 1)
    for (int pass = 1; pass <= 3; pass++) {
        printf("pass %d: Ethernet0 %s, Ethernet4 %s\\n", pass,
               member_ready(100, 0) ? "added" : "waiting",
               member_ready(100, 4) ? "added" : "waiting");
    }
    return 0;
}`,
      hint: 'What index does member_ready use for Ethernet4, and what index did the writer use?',
      rootCause: 'port_ok[] is indexed by slot (Ethernet number / 4), but member_ready indexes it with the Ethernet number itself. For Ethernet0 both are 0, so it works by luck; for Ethernet4 it reads port_ok[4], which is never set, so the member waits forever. The real-world version of this bug is mixing a port\'s name, alias and index.',
      fix: 'Use the same key in writer and reader: port_ok[ethernet_number / 4], or better, key the state by port name, as STATE_DB does (PORT_TABLE|Ethernet4).',
    },
    quiz: [
      { q: 'What does the lesson program print in pass 2?', options: ['Ethernet0 is added, Ethernet4 is kept', 'Both are added', 'Both are kept', 'Only Ethernet4 is added'], answer: 0, explain: 'Before pass 2 Vlan100 and Ethernet0 are ready; Ethernet4 becomes ready only before pass 3.' },
      { q: 'Why does vlanmgrd also configure the Linux kernel, not only APPL_DB?', options: ['CPU-side protocols and tools (ARP, BGP, LLDP, ping) use Linux netdevs, which must match the chip', 'The chip reads Linux tables', 'Redis needs it', 'Only for logging'], answer: 0, explain: 'The CPU\'s view of interfaces and VLANs must match what the chip forwards.' },
      { q: 'A VLAN member\'s port is not ready yet. What does vlanmgrd do with the entry?', options: ['Keeps it in m_toSync and retries on a later pass', 'Deletes it from CONFIG_DB', 'Writes it to APPL_DB anyway', 'Crashes'], answer: 0, explain: 'it++; continue; leaves the entry for the next doTask.' },
      { q: 'How does a manager daemon learn about a CONFIG_DB change?', options: ['A SubscriberStateTable receives a Redis keyspace notification', 'It re-reads config_db.json every second', 'orchagent calls it', 'Through a ConsumerStateTable KEY_SET'], answer: 0, explain: 'Orch::addConsumer uses SubscriberStateTable for CONFIG_DB and STATE_DB.' },
    ],
    practical: { task: 'Which manager daemon turns CONFIG_DB VLAN and VLAN_MEMBER entries into Linux bridge configuration and APPL_DB entries?', accept: ['vlanmgrd'], hint: 'VLAN + manager + daemon.', explain: 'vlanmgrd (sonic-swss cfgmgr/vlanmgr.cpp).' },
  }),
];
