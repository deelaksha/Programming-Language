import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 16, status: 'ready' });

// m16-syncd split into 3 one-idea lessons: syncd, SAI Redis (libsairedis), the vendor SAI.
// Every program is a user-space MODEL over fixed strings and small arrays; it runs in the simulator.
// SONiC names were checked against public upstream (github.com/sonic-net/sonic-sairedis: syncd/Syncd.cpp,
// syncd/VirtualOidTranslator.cpp, syncd/RedisClient.cpp, syncd/NotificationProcessor.cpp,
// lib/sairediscommon.h, lib/RedisRemoteSaiInterface.cpp, lib/VirtualObjectIdManager.cpp, meta/SaiSerialize.cpp,
// vslib; sonic-swss orchagent/main.cpp, portsorch.cpp, fdborch.cpp; sonic-swss-common database_config.json,
// table.h) and opencomputeproject/SAI inc/ (sai.h, saitypes.h, saiport.h, saiswitch.h, saivlan.h, saifdb.h).
export const parts: Lesson[] = [
  L({
    id: 'm16-syncd.1', title: 'syncd',
    summary: 'syncd is the one process that calls the vendor SAI. It takes each operation from ASIC_DB, swaps the virtual ids for the vendor\'s real ids, makes the call and records the new id pair.',
    prerequisites: ['m16-orchagent', 'm1-bitmask'],
    intro: [
      'orchagent decides what the ASIC should contain, but it never touches the chip. Its SAI calls become operations in ASIC_DB. **syncd** is the daemon at the other end. It takes each operation, calls the vendor\'s SAI library and reports the result. It runs in its own container, `syncd`, and **it is the only process on the switch that loads the vendor library**.',
      'The operations name objects by **VID** (virtual object id): an id that orchagent\'s side made up without asking the hardware. The vendor library knows nothing about VIDs. When it creates an object, it returns its own handle, the **RID** (real object id).',
      'So syncd keeps a map between the two. Before every vendor call, it rewrites each VID in the operation into the matching RID. After every successful create, it stores the new pair.',
      'The map lives in ASIC_DB as two Redis hashes, one per direction: **VIDTORID / RIDTOVID**. Because it is in Redis, a restarted syncd can read the pairs back instead of rebuilding every object.',
    ],
    terms: [
      { term: 'syncd', meaning: 'The daemon that reads SAI operations from ASIC_DB and calls the vendor SAI library. The only process that loads it.' },
      { term: 'VID', meaning: 'Virtual object id: the 64-bit id orchagent uses for a SAI object, allocated without the hardware.' },
      { term: 'RID', meaning: 'Real object id: the handle the vendor SAI returned when it created the object. Its format belongs to the vendor.' },
      { term: 'VIDTORID / RIDTOVID', meaning: 'The two ASIC_DB hashes that hold syncd\'s id map, one per direction.' },
    ],
    program: { code: "#include <stdio.h>\n#include <string.h>\n\n// MODEL of syncd's id maps. VIDs are the strings orchagent knows; RIDs are\n// numbers that a made-up vendor library handed out when each object was created.\nconst char *vids[4];\nint rids[4];\nint n = 0, next_rid = 100;\n\nvoid insert_rid_and_vid(const char *vid) {   // after a successful vendor create\n    vids[n] = vid;\n    rids[n] = next_rid++;\n    printf(\"create %s -> vendor RID %d\\n\", vid, rids[n]);\n    n++;\n}\nint vid_to_rid(const char *vid) {            // VIDTORID lookup\n    for (int i = 0; i < n; i++) if (strcmp(vids[i], vid) == 0) return rids[i];\n    return -1;                               // never created: an error\n}\nint main(void) {\n    insert_rid_and_vid(\"oid:0x1000000000002\");     // a port\n    insert_rid_and_vid(\"oid:0x26000000000024\");    // a VLAN\n    printf(\"set on oid:0x26000000000024 -> vendor gets RID %d\\n\", vid_to_rid(\"oid:0x26000000000024\"));\n    printf(\"oid:0x27000000000099 -> %d\\n\", vid_to_rid(\"oid:0x27000000000099\"));\n    return 0;\n}\n", note: 'A user-space MODEL: VIDs are the strings orchagent uses, RIDs are small numbers handed out by a made-up vendor library starting at 100. Watch insert_rid_and_vid store each pair after a create, the set operation on the VLAN reach the "vendor" as RID 101, and a VID that was never created give -1, which real code must treat as an error before calling the vendor.' },
    internals: [
      '**Translate.** In upstream sonic-sairedis, the create path is `Syncd::processOidCreate` in `syncd/Syncd.cpp`. Before the call, the attribute list goes through `m_translator->translateVidToRid(objectType, attr_count, attr_list)`. Every object id inside an attribute value (a VLAN id in a VLAN member, a port in a bridge port) is a RID by the time the vendor sees it. `m_translator` is a `VirtualOidTranslator` (`syncd/VirtualOidTranslator.cpp`).',
      '**Call and record.** Abridged (C++, not runnable here):\n```\nswitchRid = m_translator->translateVidToRid(switchVid);\nsai_status_t status = m_vendorSai->create(objectType, &objectRid, switchRid, attr_count, attr_list);\nif (status == SAI_STATUS_SUCCESS)\n    m_translator->insertRidAndVid(objectRid, objectVid);\n```\nThe pair is stored only on success. The hash names `VIDTORID` and `RIDTOVID` are defined in `syncd/RedisClient.cpp`.',
      '**Entry keys.** Routes, neighbors and FDB entries have no object id of their own. Their key is a structure that contains ids (switch id, virtual router id, router interface id), and syncd translates those fields inside the key in the same way.',
      '**Reply (optional).** syncd runs in asynchronous or synchronous mode (`redis_async` / `redis_sync` in `lib/sairediscommon.h`). In synchronous mode it sends the status of each call back on the `GETRESPONSE` table, so orchagent learns that a create failed, and it writes the object into the ASIC_STATE table only after the vendor call succeeded. In asynchronous mode the operation is written into ASIC_STATE as it is taken from the queue, before the vendor has answered. A failure then shows up only in syncd\'s log.',
    ],
    experiments: [
      'Example 1: after the two creates in the program, VIDTORID holds `oid:0x1000000000002 -> 100` and `oid:0x26000000000024 -> 101`, and RIDTOVID holds the same pairs the other way round. A set on the VLAN reaches the vendor as RID 101. The vendor never sees a VID.',
      'Example 2: a VLAN member create carries two object ids in its attributes, the VLAN and the bridge port. syncd translates both before the call. If either VID has no entry in VIDTORID, the object it refers to was never created, so the operation cannot be passed to the vendor.',
      'Example 3: the vendor numbering is private. If the made-up vendor started at 500 instead of 100, the RIDs would change but every VID would stay the same. Nothing above syncd would notice. That is the point of the VID layer.',
    ],
    debug: {
      brief: 'In this model the second create fails in the vendor library, yet later operations on that VLAN are still sent to the vendor with a nonsense RID. Run it and read the "pairs stored" line.',
      code: "#include <stdio.h>\n#include <string.h>\n\n// MODEL: syncd storing VID/RID pairs. The second create fails in the vendor library.\nconst char *vids[4];\nint rids[4];\nint n = 0, next_rid = 100;\n\nint vendor_create(int will_succeed) { return will_succeed ? next_rid++ : -1; }  // -1: error\n\nvoid process_create(const char *vid, int will_succeed) {\n    int rid = vendor_create(will_succeed);\n    vids[n] = vid;\n    rids[n] = rid;\n    n++;\n    printf(\"create %s -> RID %d\\n\", vid, rid);\n}\nint vid_to_rid(const char *vid) {\n    for (int i = 0; i < n; i++) if (strcmp(vids[i], vid) == 0) return rids[i];\n    return -1;\n}\nint main(void) {\n    process_create(\"oid:0x26000000000024\", 1);\n    process_create(\"oid:0x26000000000025\", 0);\n    printf(\"set on oid:0x26000000000025 -> vendor gets RID %d\\n\", vid_to_rid(\"oid:0x26000000000025\"));\n    printf(\"pairs stored: %d\\n\", n);\n    return 0;\n}\n",
      hint: 'Does process_create look at what vendor_create returned before storing the pair?',
      rootCause: 'process_create stores the pair even when the vendor create failed (RID -1). The VID now maps to an object that does not exist, and the later set is sent to the vendor with RID -1. Upstream syncd calls insertRidAndVid only when the status is SAI_STATUS_SUCCESS.',
      fix: 'Check the result first: `if (rid < 0) { printf("create %s failed\\n", vid); return; }` before storing the pair, so a failed create leaves no entry.',
    },
    quiz: [
      { q: 'Which process on a SONiC switch loads the vendor SAI library?', options: ['syncd', 'orchagent', 'redis-server', 'portsyncd'], answer: 0, explain: 'orchagent links libsairedis, which only writes to ASIC_DB. syncd is the only process that loads the vendor library and calls it.' },
      { q: 'What does syncd do with the VIDs in an operation before calling the vendor?', options: ['Replaces each one with the matching RID from its map', 'Passes them unchanged', 'Deletes them', 'Asks orchagent for the RID'], answer: 0, explain: 'The vendor library knows only its own RIDs, so syncd translates every object id in the key and in the attribute values (translateVidToRid).' },
      { q: 'In the lesson program, what does `vid_to_rid("oid:0x26000000000024")` return?', options: ['101', '100', '-1', '0x26'], answer: 0, explain: 'The VLAN was the second object created, and the made-up vendor handed out 100 and then 101.' },
      { q: 'When does upstream syncd store a new VID/RID pair?', options: ['After the vendor create returns SAI_STATUS_SUCCESS', 'Before calling the vendor', 'When orchagent asks for it', 'Only at shutdown'], answer: 0, explain: 'processOidCreate calls insertRidAndVid only on success: the RID does not exist before the vendor returns it.' },
    ],
    practical: { task: 'Name the ASIC_DB hash that maps virtual ids to real ids.', accept: ['vidtorid'], hint: 'There are two hashes, one for each direction.', explain: 'VIDTORID. RIDTOVID holds the same pairs the other way round.' },
  }),

  L({
    id: 'm16-syncd.2', title: 'SAI Redis',
    summary: 'libsairedis gives orchagent the SAI C API, but each call becomes a string operation (op, key, attribute fields) in ASIC_DB that syncd reads back.',
    prerequisites: ['m16-syncd.1'],
    intro: [
      'orchagent calls ordinary SAI functions such as `create_vlan` and `set_port_attribute`. The library behind them is **libsairedis** ("SAI Redis"), not the vendor\'s. It implements the same SAI C API, but it programs no hardware. Each call is **serialised**: turned into strings and written to ASIC_DB (Redis database 1).',
      'One operation has three parts. The **op** is `create`, `set`, `remove` or `get`. The **key** is the object type and the object id, such as `SAI_OBJECT_TYPE_PORT:oid:0x1000000000002`. The **fields** are attribute name and value pairs, both strings: `SAI_PORT_ATTR_ADMIN_STATE` = `true`, `SAI_VLAN_ATTR_VLAN_ID` = `100`. Each object ends up as one hash in the **ASIC_STATE** table.',
      'syncd parses the strings back into SAI structures before it translates ids and calls the vendor. That pair of steps is **serialise / deserialise**: structure to string on the way in, string to structure on the way out.',
      'For a create, libsairedis invents the VID itself, so orchagent gets an id back at once. The VID is not random. Like a packed register value (m1-bitmask), its bits hold fields. Bits 55..48 are the **object type byte**: **a VID tells you what kind of object it names**.',
    ],
    terms: [
      { term: 'libsairedis', meaning: 'The library orchagent links: the SAI API implemented by writing operations to ASIC_DB.' },
      { term: 'Serialise / deserialise', meaning: 'Turn a structure into a string, and back, so it can be stored in Redis.' },
      { term: 'ASIC_STATE', meaning: 'The ASIC_DB table with one hash per SAI object: key ASIC_STATE:<object type>:<oid>.' },
      { term: 'Object type byte', meaning: 'Bits 55..48 of a VID: the sai_object_type_t value, e.g. 0x01 PORT, 0x26 VLAN, 0x21 SWITCH.' },
    ],
    program: { code: "#include <stdio.h>\n#include <string.h>\n\n// MODEL: syncd reading ASIC_STATE operations that libsairedis wrote as strings.\nint hexval(char c) { return c <= '9' ? c - '0' : c - 'a' + 10; }\n\nvoid parse(const char *op, const char *key, const char *field, const char *value) {\n    int i = 0;\n    while (key[i] != ':') i++;                 // the object type ends at the first ':'\n    const char *hex = key + i + 1 + 6;         // skip ':' and \"oid:0x\"\n    int len = (int)strlen(hex);\n    int type = hexval(hex[len - 13]);          // bits 55..48: 13th and 14th hex digit from the right\n    if (len >= 14) type += 16 * hexval(hex[len - 14]);\n    printf(\"%s %.*s, type byte 0x%02x\\n\", op, i, key, type);\n    printf(\"  %s = %s\\n\", field, value);\n}\nint main(void) {\n    parse(\"set\", \"SAI_OBJECT_TYPE_PORT:oid:0x1000000000002\", \"SAI_PORT_ATTR_ADMIN_STATE\", \"true\");\n    parse(\"create\", \"SAI_OBJECT_TYPE_VLAN:oid:0x26000000000024\", \"SAI_VLAN_ATTR_VLAN_ID\", \"100\");\n    const char *v = \"true\";\n    int admin_up = strcmp(v, \"true\") == 0;     // like sai_deserialize_bool\n    printf(\"booldata = %d\\n\", admin_up);\n    return 0;\n}\n", note: 'A user-space MODEL of syncd reading two operations. The strings are exactly in the format libsairedis writes. Watch the key being split at its first colon, the type byte being read from the 13th and 14th hex digits from the right (each hex digit is 4 bits, so the 12 digits on the right are bits 0..47), and the string "true" becoming the number 1.' },
    internals: [
      '**Serialise.** In upstream `lib/RedisRemoteSaiInterface.cpp`, a create builds `key = serializedObjectType + ":" + serializedObjectId`, serialises the attribute list into field/value pairs, and calls `m_communicationChannel->set(key, entry, REDIS_ASIC_STATE_COMMAND_CREATE)`. An object with no attributes still gets one field, `"NULL"` = `"NULL"`, so that it exists in Redis. The op strings (`"create"`, `"set"`, `"remove"`, `"get"`, the bulk variants and `"getresponse"`) are defined in `lib/sairediscommon.h`.',
      '**Format values.** The value format follows the attribute\'s type (`meta/SaiSerialize.cpp`). A bool is `"true"` or `"false"`. An object id is `"oid:0x"` followed by lower-case hex (printed with `"oid:0x%" PRIx64`). An enum is its name (`SAI_PORT_OPER_STATUS_UP`). A number is decimal.',
      '**Queue and store.** With the default Redis channel, the operation goes through a swss-common producer table named `ASIC_STATE`, which queues it in the list `ASIC_STATE_KEY_VALUE_OP_QUEUE`. syncd\'s consumer pops it, and the object ends up as the hash `ASIC_STATE:SAI_OBJECT_TYPE_PORT:oid:0x1000000000002`.',
      '**Decode the VID.** The layout, from upstream `lib/VirtualObjectIdManager.cpp`: bits 63..56 switch index, 55..48 SAI object type, 47..40 global context, bit 39 an "extensions" flag, 38..0 object index. The type numbers come from `sai_object_type_t` in SAI\'s `saitypes.h`: PORT = 1, SWITCH = 33 (0x21), VLAN = 38 (0x26), VLAN_MEMBER = 39 (0x27), BRIDGE_PORT = 58 (0x3a). So `oid:0x21000000000000` is the switch object, the switch_id inside route and FDB keys.',
    ],
    experiments: [
      'Example 1: `oid:0x26000000000024` has 14 hex digits. The 12 on the right (`000000000024`) are bits 0..47. The two before them, `26`, are bits 48..55, so the type byte is 0x26 = 38, SAI_OBJECT_TYPE_VLAN. The object index is 0x24.',
      'Example 2: `oid:0x1000000000002` has only 13 hex digits, because leading zeros are not printed. The 13th digit from the right is `1` and the missing 14th is 0, so the type byte is 0x01: SAI_OBJECT_TYPE_PORT.',
      'Example 3: orchagent calls set_port_attribute with SAI_PORT_ATTR_ADMIN_STATE = true on that port. libsairedis writes op `set`, key `SAI_OBJECT_TYPE_PORT:oid:0x1000000000002`, and one field `SAI_PORT_ATTR_ADMIN_STATE` with value `true`. syncd parses "true" back into a bool, translates the VID to the RID and calls the vendor\'s set_port_attribute.',
    ],
    debug: {
      brief: 'This decoder should print type 0x26 for the VLAN and 0x01 for the port, but it prints 0x00 for both. Run it.',
      code: "#include <stdio.h>\n#include <string.h>\n\n// MODEL: reading the object type byte out of a serialised VID.\nint hexval(char c) { return c <= '9' ? c - '0' : c - 'a' + 10; }\n\nint type_byte(const char *oid) {\n    const char *hex = oid + 6;                   // skip \"oid:0x\"\n    int len = (int)strlen(hex);\n    return 16 * hexval(hex[len - 12]) + hexval(hex[len - 11]);\n}\nint main(void) {\n    printf(\"VLAN oid:0x26000000000024 -> type 0x%02x\\n\", type_byte(\"oid:0x26000000000024\"));\n    printf(\"PORT oid:0x1000000000002  -> type 0x%02x\\n\", type_byte(\"oid:0x1000000000002\"));\n    return 0;\n}\n",
      hint: 'Which bits do the 11th and 12th hex digits from the right hold?',
      rootCause: 'Each hex digit holds 4 bits, so the 12 rightmost digits are bits 0..47: the object index and the context. The type byte (bits 48..55) is the 13th and 14th digit from the right, hex[len - 13] and hex[len - 14]; the code reads hex[len - 12] and hex[len - 11], which are zero in both ids.',
      fix: 'Read the right digits, and treat a missing 14th digit as 0: `int t = hexval(hex[len - 13]); if (len >= 14) t += 16 * hexval(hex[len - 14]); return t;`',
    },
    quiz: [
      { q: 'What does libsairedis do when orchagent calls a SAI create function?', options: ['Allocates a VID and writes a create operation to ASIC_DB', 'Programs the ASIC registers', 'Calls the vendor SAI in the same process', 'Writes to CONFIG_DB'], answer: 0, explain: 'libsairedis implements the SAI API by serialising each call into ASIC_DB; syncd does the real call.' },
      { q: 'What is the object type byte of `oid:0x27000000000026`?', options: ['0x27 (VLAN_MEMBER)', '0x26 (VLAN)', '0x00', '0x02'], answer: 0, explain: 'Bits 55..48 are the two digits before the last 12: 27, which is 39, SAI_OBJECT_TYPE_VLAN_MEMBER.' },
      { q: 'How is a bool attribute value stored in an ASIC_STATE hash?', options: ['As the string "true" or "false"', 'As one bit', 'As "1" or "0"', 'As "oid:0x1"'], answer: 0, explain: 'sai_serialize_bool returns "true" or "false", and sai_deserialize_bool accepts only those two strings.' },
      { q: 'In the lesson program, what does the first line of output say?', options: ['set SAI_OBJECT_TYPE_PORT, type byte 0x01', 'set SAI_OBJECT_TYPE_PORT:oid, type byte 0x01', 'create SAI_OBJECT_TYPE_VLAN, type byte 0x26', 'set SAI_OBJECT_TYPE_PORT, type byte 0x00'], answer: 0, explain: '%.*s prints the first i characters of the key, up to the first colon; the 13-digit id gives type 0x01.' },
    ],
    practical: { task: 'Which op string does libsairedis write for a call that changes one attribute of an existing object?', accept: ['set'], hint: 'Look at the REDIS_ASIC_STATE_COMMAND_* names: create, set, remove, get.', explain: 'set (REDIS_ASIC_STATE_COMMAND_SET). create makes a new object, remove deletes it.' },
  }),

  L({
    id: 'm16-syncd.3', title: 'Vendor SAI',
    summary: 'The vendor SAI is the chip maker\'s library behind the SAI headers. syncd calls it through method tables, receives its events through callbacks, translates them back to VIDs and forwards them to orchagent.',
    prerequisites: ['m16-syncd.2'],
    intro: [
      'The **vendor SAI** is a shared library (usually named `libsai.so`) written by the maker of the switch chip. It implements the C functions declared in the public SAI headers (github.com/opencomputeproject/SAI). syncd starts it with `sai_api_initialize`, then calls `sai_api_query` once per API to get a **method table**: a struct of function pointers such as `sai_port_api_t`, whose members include `create_port` and `set_port_attribute`.',
      '**Calls go down; notifications come up.** The chip reports some events on its own: a port\'s link goes up or down, a MAC address is learned or ages out. Each such **notification** reaches syncd through a **callback**: a function registered when the switch object was created (switch attributes such as `SAI_SWITCH_ATTR_PORT_STATE_CHANGE_NOTIFY` and `SAI_SWITCH_ATTR_FDB_EVENT_NOTIFY`).',
      'The ids in these events are RIDs. syncd translates them back to VIDs with RIDTOVID, then forwards each event as a message on the `NOTIFICATIONS` channel of ASIC_DB. The op says what happened, such as `port_state_change` or `fdb_event`, and the data is a JSON string. In orchagent, PortsOrch listens for `port_state_change` and FdbOrch for `fdb_event`.',
      'With no chip at all, SONiC VS loads **libsaivs** in place of a vendor library. Everything above syncd stays the same.',
    ],
    terms: [
      { term: 'Vendor SAI', meaning: 'The chip maker\'s implementation of the SAI API: a shared library loaded only by syncd.' },
      { term: 'Method table', meaning: 'A struct of function pointers returned by sai_api_query, e.g. sai_port_api_t.' },
      { term: 'Notification', meaning: 'An event the chip reports by itself (port state, FDB learn or age), delivered by a callback.' },
      { term: 'Callback', meaning: 'A function registered in advance that a library calls when something happens.' },
      { term: 'libsaivs', meaning: 'The software SAI in sonic-sairedis (vslib) that SONiC VS loads in place of a vendor library.' },
    ],
    program: { code: "#include <stdio.h>\n\n// MODEL: the vendor library reports a port event by RID; syncd's callback\n// looks the RID up in RIDTOVID and forwards the event with the VID.\nint rids[2] = { 100, 101 };\nconst char *vids[2] = { \"oid:0x1000000000002\", \"oid:0x1000000000003\" };\n\nvoid on_port_state_change(int rid, int up) {\n    const char *vid = \"oid:0x0\";                 // unknown RID: null VID\n    for (int i = 0; i < 2; i++) if (rids[i] == rid) vid = vids[i];\n    printf(\"port_state_change [{\\\"port_id\\\":\\\"%s\\\",\\\"port_state\\\":\\\"%s\\\"}]\\n\",\n           vid, up ? \"SAI_PORT_OPER_STATUS_UP\" : \"SAI_PORT_OPER_STATUS_DOWN\");\n}\nint main(void) {\n    on_port_state_change(101, 0);    // the chip saw the second port go down\n    on_port_state_change(100, 1);\n    on_port_state_change(555, 1);    // a RID syncd never stored\n    return 0;\n}\n", note: 'A user-space MODEL of syncd\'s port-state callback: the RIDTOVID map is two small arrays, and the message is a shortened form of the real one (upstream also adds "port_error_status"). Watch the RID 101 come out as the port\'s VID, and the unknown RID 555 come out as oid:0x0, the null id.' },
    internals: [
      '**Register.** orchagent creates the switch with `SAI_SWITCH_ATTR_PORT_STATE_CHANGE_NOTIFY` pointing at its own `on_port_state_change` (orchagent/main.cpp). A function pointer cannot travel through Redis, so syncd replaces such pointers with its own handlers (`updateNotificationsPointers`) before passing the create to the vendor.',
      '**Translate.** When the vendor calls back, syncd queues the event. `NotificationProcessor` translates each RID with `tryTranslateRidToVid`; an unknown RID becomes the null VID and the event is still sent. It goes out with the op name `port_state_change`.',
      '**Deliver.** PortsOrch looks the VID up with getPort and ignores ids it does not know. The serialised port event is a JSON array (`sai_serialize_port_oper_status_ntf` in meta/SaiSerialize.cpp), one object per port with `port_id` (a VID such as `oid:0x1000000000002`), `port_state` (an enum name such as `SAI_PORT_OPER_STATUS_DOWN`) and `port_error_status`. FDB events go the same way: syncd translates the switch id and the bridge or VLAN id inside each `fdb_entry`, then sends `fdb_event` with `SAI_FDB_EVENT_LEARNED` or `SAI_FDB_EVENT_AGED`.',
      '**Query and simulate.** Not every chip supports every SAI attribute, so syncd also answers capability queries (op `attribute_capability_query` in lib/sairediscommon.h) by asking the vendor library. On SONiC VS, syncd loads **libsaivs** from `vslib` instead: a software SAI that keeps the objects in memory and creates Linux tap devices for host interfaces, so everything above syncd can be tested without a chip.',
    ],
    experiments: [
      'Example 1: the chip sees port RID 101 lose its link. The callback finds 101 in RIDTOVID, and orchagent receives `port_state_change` with port_id `oid:0x1000000000003` and port_state `SAI_PORT_OPER_STATUS_DOWN`. It never sees 101.',
      'Example 2: a RID that syncd never stored (555 in the program) becomes `oid:0x0`. Upstream syncd logs a warning and still forwards the event. PortsOrch finds no port with that id and skips it ("possibly outdated event"), which can happen while a port is being removed.',
      'Example 3: syncd fetches the port API once with `sai_api_query(SAI_API_PORT, (void **)&port_api)`, then calls `port_api->set_port_attribute(rid, &attr)` for every set on a port. SAI_API_PORT is 2 in the sai_api_t enum of sai.h. The table stays valid until sai_api_uninitialize.',
    ],
    debug: {
      brief: 'In this model the chip reports two port events, but orchagent ignores both. Run it.',
      code: "#include <stdio.h>\n\n// MODEL: small numbers stand in for ids. orchagent knows ports by VID only.\nint rids[2] = { 100, 101 };\nint vids[2] = { 2, 3 };\nconst char *alias[2] = { \"Ethernet0\", \"Ethernet4\" };\n\nvoid portsorch_port_state(int vid, int up) {        // orchagent: getPort(vid)\n    for (int i = 0; i < 2; i++) {\n        if (vids[i] == vid) { printf(\"%s is %s\\n\", alias[i], up ? \"up\" : \"down\"); return; }\n    }\n    printf(\"no port with id %d: event ignored\\n\", vid);\n}\nvoid on_port_state_change(int rid, int up) {        // syncd's callback from the vendor\n    portsorch_port_state(rid, up);\n}\nint main(void) {\n    on_port_state_change(101, 0);\n    on_port_state_change(100, 1);\n    return 0;\n}\n",
      hint: 'Which kind of id does on_port_state_change receive, and which kind does PortsOrch look up?',
      rootCause: 'The callback passes the RID straight up. PortsOrch knows ports only by VID (2 and 3 in this model), so 100 and 101 match nothing. Upstream syncd translates every RID in a notification with RIDTOVID before sending it.',
      fix: 'Translate first: find i with rids[i] == rid and call portsorch_port_state(vids[i], up) (use the null id 0 when no RID matches).',
    },
    quiz: [
      { q: 'Which call gives syncd the table of port functions from the vendor library?', options: ['sai_api_query(SAI_API_PORT, ...)', 'sai_api_initialize(SAI_API_PORT)', 'create_port()', 'dlopen("port")'], answer: 0, explain: 'sai_api_query returns the method table for one API; sai_api_initialize starts the library once.' },
      { q: 'A port\'s link goes down. In what order does the event travel?', options: ['Vendor SAI callback → syncd (RID to VID) → NOTIFICATIONS → orchagent PortsOrch', 'orchagent polls ASIC_DB → syncd → vendor SAI', 'Vendor SAI → CONFIG_DB → orchagent', 'syncd → vendor SAI → orchagent'], answer: 0, explain: 'Notifications travel up: the vendor calls syncd\'s handler, syncd translates and publishes, PortsOrch consumes port_state_change.' },
      { q: 'In the lesson program, what port_id does the last line print?', options: ['oid:0x0', 'oid:0x1000000000002', '555', 'nothing: the event is dropped'], answer: 0, explain: 'RID 555 is not in the map, so the VID stays the null id oid:0x0 and the event is still printed, like upstream.' },
      { q: 'Which library does syncd load on SONiC VS?', options: ['libsaivs (vslib)', 'libsairedis', 'The vendor SAI of the build machine', 'None: VS has no syncd'], answer: 0, explain: 'vslib implements SAI in software, so the stack above syncd runs unchanged.' },
    ],
    practical: { task: 'What op name does syncd use on the NOTIFICATIONS channel for a port link change?', accept: ['port_state_change'], hint: 'PortsOrch only accepts one op on this consumer.', explain: 'port_state_change (PortsOrch sets setOpAllowList({"port_state_change"})). FDB events use fdb_event.' },
  }),
];
