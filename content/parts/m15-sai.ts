import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 15, status: 'ready' });

// m15-sai split into 3 one-idea lessons: the vendor SDK, a HAL, and SAI. Programs are user-space MODELS
// (an imaginary chip; no vendor SDK is named or used). SAI names were checked against opencomputeproject/SAI
// master (December 2026, commit c49a3d6): inc/sai.h, saitypes.h, saistatus.h, saiport.h, sairoute.h.
export const parts: Lesson[] = [
  L({
    id: 'm15-sai.1', title: 'SDK',
    summary: 'A switch chip is programmed through its vendor\'s SDK: a chip-specific library that knows the registers and table formats and offers functions such as "add route row".',
    prerequisites: ['m15-planes', 'm15-l3', 'm3-struct'],
    intro: [
      "The forwarding tables from m15-l3 live inside the ASIC. Software fills them by writing the chip's registers and memories over PCIe. Nobody outside the vendor is expected to do that by hand. **Every switch ASIC comes with an SDK** (software development kit): a large library from the chip vendor that knows the chip's registers, table formats, initialization sequence and errata.",
      "The SDK offers functions at the level of the chip: initialize the device, create a VLAN, add a route row, read a counter. Inside, one such call may become many writes, each to one **register** or table word. It encodes the prefix, the prefix length and the egress id into the **table format** of that chip's route table, and chooses a free row.",
      "Each vendor's SDK is different: other function names, other argument orders, other error codes, other limits. SDKs are often closed source and shared only under an **NDA** (non-disclosure agreement). Software written directly against one SDK has to be rewritten for another chip. The next two lessons solve that problem.",
    ],
    terms: [
      { term: 'SDK', meaning: 'Software development kit: the vendor\'s library for one chip family. It knows the registers, tables and initialization.' },
      { term: 'Register', meaning: 'A small storage location in the chip that software reads or writes over the bus to configure or query it.' },
      { term: 'Table format', meaning: 'How one entry (such as a route) is laid out in bits inside the chip\'s memory. It differs between chips.' },
      { term: 'NDA', meaning: 'Non-disclosure agreement: a contract under which the vendor shares documents or code that may not be published.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdint.h>

// MODEL of a vendor SDK for one imaginary chip. Only this SDK knows the chip's route
// row format: word 0 = prefix; word 1 = bit 31 valid, bits 30..25 prefix length,
// bits 15..0 egress id. Another chip would use a different format and other names.
uint32_t lpm_table[4][2];                     // stands in for the chip's route table

int sdk_l3_route_add(int row, uint32_t prefix, int plen, int egress) {
    if (row < 0 || row >= 4 || plen < 0 || plen > 32) return -3;   // this SDK's "bad parameter"
    lpm_table[row][0] = prefix;
    lpm_table[row][1] = (1u << 31) | (uint32_t)plen << 25 | (uint32_t)egress;
    return 0;
}

int main(void) {
    int rc = sdk_l3_route_add(0, 0xc0a80000u, 16, 7);   // 192.168.0.0/16 -> egress 7
    printf("rc %d, row 0 = %08x %08x\\n", rc, lpm_table[0][0], lpm_table[0][1]);
    rc = sdk_l3_route_add(9, 0x0a000000u, 8, 3);        // this chip has no row 9
    printf("rc %d\\n", rc);
    return 0;
}
`, note: 'A model of an SDK for an imaginary chip. sdk_l3_route_add packs a route into that chip\'s two-word row format: watch word 1 become a0000007 (bit 31 valid, prefix length 16 in bits 30..25, egress 7). The second call asks for row 9, which this chip does not have, and gets this SDK\'s error code -3.' },
    internals: [
      "**Encode.** Word 1 is built with shifts and ORs: 1u << 31 = 0x80000000 (valid), 16 << 25 = 0x20000000 (prefix length), | 7 (egress id). Together 0xa0000007. Only the SDK knows that layout; the caller only says \"prefix, length, egress\".",
      "**Place.** A real SDK also chooses where the entry goes (a TCAM row, an algorithmic LPM structure, or both). It often keeps a software copy of every table so it can read back state without slow hardware reads.",
      "**Run.** An SDK often runs mostly in user space as a library linked into one process, with a small kernel module that gives it access to the chip's PCIe registers and to DMA memory. It also starts threads of its own: to handle interrupts, to collect counters in bulk, and to report events such as MAC addresses learned or a link going down.",
      "**Version.** Details (optional): SDKs are versioned together with the chip's firmware and microcode, so the SDK version is part of a switch software release. When the SDK has a limit (rows, VLAN count, a feature missing on one chip), only it can report that limit.",
    ],
    experiments: [
      'Example 1: `sdk_l3_route_add(0, 0xc0a80000u, 16, 7)` stores c0a80000 in word 0 and a0000007 in word 1: valid bit, length 16 shifted to bits 30..25, egress 7 in the low bits. Another chip would store the same route in a different layout.',
      'Example 2: `sdk_l3_route_add(9, ...)` returns -3 and writes nothing, because this chip has only 4 rows. -3 means "bad parameter" in this SDK. Another vendor\'s SDK might use a different number or a different name for the same failure.',
      'Example 3: `sdk_l3_route_add(1, 0x0a000000u, 8, 3)` stores 0a000000 and 90000003: 0x80000000 | (8 << 25) = 0x90000000, then | 3.',
      'Add a route with prefix length 33. What does the SDK return, and why is checking that in the SDK better than trusting every caller?',
    ],
    debug: {
      brief: 'A start-up script installs five routes and prints "installed" for each, but traffic for the fifth route is not forwarded. Step it and look at what the SDK returns.',
      code: `#include <stdio.h>
#include <stdint.h>

uint32_t lpm_table[4][2];                     // this chip has 4 route rows

int sdk_l3_route_add(int row, uint32_t prefix, int plen, int egress) {
    if (row < 0 || row >= 4 || plen < 0 || plen > 32) return -3;
    lpm_table[row][0] = prefix;
    lpm_table[row][1] = (1u << 31) | (uint32_t)plen << 25 | (uint32_t)egress;
    return 0;
}

int main(void) {
    for (int r = 0; r < 5; r++) {
        sdk_l3_route_add(r, 0x0a000000u + (uint32_t)r * 256u, 24, r + 1);
        printf("route %d installed\\n", r);
    }
    return 0;
}
`,
      hint: 'What does sdk_l3_route_add return when r is 4, and who looks at it?',
      rootCause: 'The chip has 4 route rows (0..3). For r = 4 the SDK returns -3 and writes nothing, but the caller ignores the return value and prints "installed" anyway. The route exists in the script\'s mind, not in the hardware.',
      fix: 'Check every SDK return code: int rc = sdk_l3_route_add(...); if (rc != 0) { printf("route %d failed: %d\\n", r, rc); }, and report or retry instead of assuming success.',
    },
    quiz: [
      { q: 'Who writes a switch ASIC\'s SDK?', options: ['The chip vendor', 'The network operator', 'The Linux kernel developers', 'The collector vendor'], answer: 0, explain: 'The SDK is the vendor\'s library for its own chip.' },
      { q: 'Why can\'t a network OS written for one vendor\'s SDK simply run on another vendor\'s chip?', options: ['Each SDK has its own functions, arguments, error codes and limits', 'All SDKs are identical, it can', 'The other chip has no registers', 'SDKs only run on Windows'], answer: 0, explain: 'The calls differ from vendor to vendor, so the code that calls them must be rewritten.' },
      { q: 'In the program\'s row format, what is word 1 for prefix length 24 and egress 2?', code: `(1u << 31) | (uint32_t)24 << 25 | (uint32_t)2`, options: ['b0000002', 'a0000002', '30000002', '80000018'], answer: 0, explain: '24 << 25 = 0x30000000; with the valid bit 0x80000000 that is 0xb0000000, then | 2.' },
    ],
    practical: { task: 'Using the program\'s row format, what is word 1 (in hex) for the route 10.0.0.0/8 with egress 3?', accept: ['90000003', '0x90000003'], hint: '0x80000000 | (8 << 25) | 3.', explain: '8 << 25 = 0x10000000; with the valid bit that is 0x90000000, then | 3 = 0x90000003.' },
  }),

  L({
    id: 'm15-sai.2', title: 'HAL',
    summary: 'A hardware abstraction layer gives the rest of the software one stable set of functions. An adapter implements it once per chip by calling that chip\'s SDK.',
    prerequisites: ['m15-sai.1'],
    intro: [
      "A **HAL** (hardware abstraction layer) is a wall socket between the application and the hardware. The routing code calls the HAL (\"add route prefix/length out of port\"), and only the HAL code calls the SDK. **A new chip needs a new adapter, not a new application**: you write one HAL **adapter** for that chip's SDK and leave the application alone.",
      "In C, a HAL is commonly a struct of function pointers. A **function pointer** is a variable that holds the address of a function, so a call through it runs whichever function was stored. Each chip gets its own struct, its **ops table**, filled with its own functions. At start-up the software picks the struct for the chip on the board, and from then on every call goes through it.",
      "The adapter's job is translation: names, argument order, units, error codes. In the program, chip B's SDK takes (port, prefix, length) where the HAL promises (prefix, length, port), so the adapter halB_add_route reorders the arguments.",
    ],
    terms: [
      { term: 'HAL', meaning: 'Hardware abstraction layer: a stable interface that hides hardware differences from the rest of the software.' },
      { term: 'Function pointer', meaning: 'A C variable holding the address of a function; calling through it runs whichever function was stored.' },
      { term: 'Adapter', meaning: 'Code that implements the HAL\'s functions for one chip by calling that chip\'s SDK.' },
      { term: 'Ops table', meaning: 'A struct of function pointers that implements an interface, one struct per implementation.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>

// MODEL of a HAL: the application calls hal->add_route(); which chip's SDK runs is
// decided once at start-up by choosing a table of function pointers.
struct hal_ops { int (*add_route)(unsigned prefix, int plen, int port); };

int chipA_route_add(unsigned prefix, int plen, int port) {          // SDK of chip A
    printf("  chip A SDK: route row %08x/%d port %d\\n", prefix, plen, port);
    return 0;
}
int chipB_insert_prefix(int port, unsigned prefix, int plen) {      // chip B: other name and order
    printf("  chip B SDK: prefix entry port %d %08x/%d\\n", port, prefix, plen);
    return 0;
}
int halB_add_route(unsigned prefix, int plen, int port) {           // HAL adapter for chip B
    return chipB_insert_prefix(port, prefix, plen);
}

struct hal_ops chipA_ops = { chipA_route_add };
struct hal_ops chipB_ops = { halB_add_route };

void routing_app(const struct hal_ops *hal) {    // identical code for every chip
    hal->add_route(0xc0a80000u, 16, 7);
}

int main(void) {
    printf("board with chip A:\\n");
    routing_app(&chipA_ops);
    printf("board with chip B:\\n");
    routing_app(&chipB_ops);
    return 0;
}
`, note: 'A model with two imaginary chips (compiled with gcc: the in-browser simulator does not support function pointers). routing_app is the same code for both boards; only the struct of function pointers passed to it differs. Step into hal->add_route and watch it land in chipA_route_add on board A and in the adapter halB_add_route, then chipB_insert_prefix, on board B.' },
    internals: [
      "**Declare.** `struct hal_ops { int (*add_route)(unsigned prefix, int plen, int port); };` declares a member add_route that points to a function taking (unsigned, int, int) and returning int.",
      "**Fill.** `struct hal_ops chipA_ops = { chipA_route_add };` stores the address of chipA_route_add in it (a function name used as a value becomes a pointer to it). The compiler checks that each stored function has exactly that signature.",
      "**Call.** `hal->add_route(...)` loads the pointer and calls it.",
      "**Same pattern.** The Linux kernel uses it everywhere: struct net_device_ops, struct file_operations and struct pci_driver are tables of function pointers filled in by each driver (m13 and m14). A switch HAL is the same idea one level up, between a network OS and many chips.",
      "**Private or shared.** A HAL that lives inside one product is private to it. Every network OS vendor used to write its own, and every chip vendor had to help each one. The next lesson is about a HAL that is shared and open.",
    ],
    experiments: [
      'Example 1: on board A, `routing_app(&chipA_ops)` calls `hal->add_route(0xc0a80000u, 16, 7)`, which runs chipA_route_add and prints "chip A SDK: route row c0a80000/16 port 7".',
      'Example 2: on board B the same line runs halB_add_route, which calls chipB_insert_prefix(port, prefix, plen). The output "prefix entry port 7 c0a80000/16" shows the same route in chip B\'s argument order.',
      'Example 3: adding a third chip needs a chipC SDK function, an adapter if its arguments differ, and `struct hal_ops chipC_ops = { ... };`. routing_app does not change at all.',
      'Add a second member, `int (*del_route)(unsigned prefix, int plen);`, with a function for each chip, and call it from routing_app.',
    ],
    debug: {
      brief: 'After a new HAL adapter for chip B was written, routes are installed with the wrong length and port: 192.168.0.0/16 out of port 7 shows up as /7 out of port 16. Step the adapter.',
      code: `#include <stdio.h>

int chipB_insert_prefix(int port, unsigned prefix, int plen) {      // chip B's SDK
    printf("  chip B SDK: prefix entry port %d %08x/%d\\n", port, prefix, plen);
    return 0;
}
int halB_add_route(unsigned prefix, int plen, int port) {           // HAL adapter for chip B
    return chipB_insert_prefix(plen, prefix, port);
}

int main(void) {
    printf("HAL: add 192.168.0.0/16 out of port 7\\n");
    halB_add_route(0xc0a80000u, 16, 7);
    return 0;
}
`,
      hint: 'Compare the parameter order of chipB_insert_prefix with the order of the arguments the adapter passes.',
      rootCause: 'chipB_insert_prefix takes (port, prefix, plen), but the adapter passes (plen, prefix, port). All three types are compatible, so it compiles without a warning, and the length and the port are swapped: port 16, length 7.',
      fix: 'return chipB_insert_prefix(port, prefix, plen); and test each adapter by reading back what the SDK installed. Using separate types (or a struct) for port and length would let the compiler catch the swap.',
    },
    quiz: [
      { q: 'What does `hal->add_route(0xc0a80000u, 16, 7)` call?', options: ['Whichever function was stored in the add_route member of the struct hal points to', 'Always chipA_route_add', 'A function named add_route', 'Nothing: it is only a declaration'], answer: 0, explain: 'A call through a function pointer runs the function whose address is stored there.' },
      { q: 'What does a HAL let a team do when a new chip is added?', options: ['Write one adapter for the new chip\'s SDK, without changing the application', 'Rewrite the whole application', 'Skip the SDK entirely', 'Run the same SDK on every chip'], answer: 0, explain: 'Only the code below the HAL is chip-specific.' },
      { q: 'An adapter passes (plen, prefix, port) to a function declared as (int port, unsigned prefix, int plen). What does gcc -Wall report?', options: ['Nothing: the types match, so the swap is not detected', 'An error: wrong argument order', 'A warning about argument names', 'A link error'], answer: 0, explain: 'C checks types, not meaning. int and int are compatible, so the call compiles.' },
    ],
    practical: { task: 'On board B, which SDK function finally writes the route (give its name)?', accept: ['chipb_insert_prefix', 'chipb_insert_prefix()'], hint: 'Follow halB_add_route.', explain: 'routing_app calls hal->add_route, which is halB_add_route, which calls chipB_insert_prefix.' },
  }),

  L({
    id: 'm15-sai.3', title: 'SAI',
    summary: 'SAI is an open, vendor-neutral C API. Every switch object has a type and a 64-bit object ID and is created, removed, set and read with attribute lists; the functions come in API tables from sai_api_query.',
    prerequisites: ['m15-sai.2'],
    intro: [
      "**SAI**, the **Switch Abstraction Interface**, is a HAL that many chip vendors implement: an Open Compute Project specification published at github.com/opencomputeproject/SAI. Each vendor ships a library that implements SAI on top of its own SDK. **A network OS such as SONiC calls only SAI.** In SONiC the process that loads the vendor's SAI library is **syncd**.",
      "Everything is an object with a type (SAI_OBJECT_TYPE_PORT, SAI_OBJECT_TYPE_NEXT_HOP, SAI_OBJECT_TYPE_HOSTIF, ...). Most objects are named by an **object ID (OID)**: `typedef uint64_t sai_object_id_t;` in saitypes.h, returned by the create call. `SAI_NULL_OBJECT_ID` (0) means \"no object\". Every object type has four basic operations: create, remove, set attribute and get attribute.",
      "Each property is passed as an **attribute**. `sai_attribute_t` is a struct with two members: `sai_attr_id_t id` (which property) and `sai_attribute_value_t value`, a union with members such as booldata, u32, s32, oid and chardata[32]. Creating a port means passing an array of such pairs. The functions come grouped, one **API table** per area: a struct of function pointers like the HAL in the previous lesson, obtained with `sai_status_t sai_api_query(sai_api_t api, void **api_method_table);` (sai.h). Listing, not runnable here:\n```\nsai_port_api_t *port_api;\nsai_api_query(SAI_API_PORT, (void **)&port_api);\n\nsai_attribute_t attr;\nattr.id = SAI_PORT_ATTR_ADMIN_STATE;\nattr.value.booldata = true;\nport_api->set_port_attribute(port_id, &attr);\n```",
    ],
    terms: [
      { term: 'SAI', meaning: 'Switch Abstraction Interface: an open, vendor-neutral C API (an OCP specification) for programming switch ASICs.' },
      { term: 'Object ID (OID)', meaning: 'A 64-bit handle, sai_object_id_t, naming one SAI object such as a port or a next hop.' },
      { term: 'Attribute', meaning: 'A sai_attribute_t: an id saying which property, and a value union holding it.' },
      { term: 'API table', meaning: 'A struct of function pointers for one area, such as sai_port_api_t, returned by sai_api_query.' },
      { term: 'syncd', meaning: 'The SONiC process that loads the vendor\'s SAI library and makes the SAI calls.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdint.h>

// MODEL of the SAI object model (not the real headers): an object is named by a 64-bit
// object ID, and create/set/get all take attributes as (id, value) pairs.
typedef uint64_t oid_t;
typedef struct { uint32_t id; union { uint32_t u32; int booldata; } value; } attr_t;
enum { PORT_ATTR_SPEED, PORT_ATTR_ADMIN_STATE };
struct { uint32_t speed; int admin; } port_obj[4];   // the vendor library's private state
int nports = 0;

int create_port(oid_t *port_id, uint32_t attr_count, const attr_t *attr_list) {
    int i = nports++;                                 // admin keeps its default: false
    for (uint32_t k = 0; k < attr_count; k++) {
        if (attr_list[k].id == PORT_ATTR_SPEED) port_obj[i].speed = attr_list[k].value.u32;
        if (attr_list[k].id == PORT_ATTR_ADMIN_STATE) port_obj[i].admin = attr_list[k].value.booldata;
    }
    *port_id = 0x1000000000000ull | (oid_t)i;         // this model puts type 1 (port) in the top bits
    return 0;
}
int set_port_attribute(oid_t port_id, const attr_t *attr) {
    if (attr->id == PORT_ATTR_ADMIN_STATE) port_obj[port_id & 0xffff].admin = attr->value.booldata;
    return 0;
}
int get_port_admin(oid_t port_id) { return port_obj[port_id & 0xffff].admin; }

int main(void) {
    attr_t attrs[1] = { { PORT_ATTR_SPEED, { 100000 } } };   // speed in Mb/s
    oid_t port;
    create_port(&port, 1, attrs);
    printf("port oid 0x%llx, speed %u, admin %d\\n", (unsigned long long)port, port_obj[0].speed, get_port_admin(port));
    attr_t up = { PORT_ATTR_ADMIN_STATE, { 0 } };
    up.value.booldata = 1;
    set_port_attribute(port, &up);
    printf("after set: admin %d\\n", get_port_admin(port));
    return 0;
}
`, note: 'A model of the SAI object model, not the real headers (they are not installed here, and there is no ASIC). create_port takes an attribute list with only the speed, returns an object ID, and leaves admin state at its default, false, as saiport.h specifies for SAI_PORT_ATTR_ADMIN_STATE. Then set_port_attribute changes one attribute by OID.' },
    internals: [
      "**Create.** The real create function for ports, from saiport.h (annotations such as _Out_ and _In_ kept):\n```\ntypedef sai_status_t (*sai_create_port_fn)(\n        _Out_ sai_object_id_t *port_id,\n        _In_ sai_object_id_t switch_id,\n        _In_ uint32_t attr_count,\n        _In_ const sai_attribute_t *attr_list);\n```\nset_port_attribute takes one attribute (port_id, attr); get_port_attribute takes attr_count and an attribute list that it fills in. The model leaves out switch_id. A few objects are named by a key struct instead of an OID: a route is a sai_route_entry_t {switch_id, vr_id, destination}.",
      "**Defaults.** Every attribute is documented in the header with its type, flags and default. For example SAI_PORT_ATTR_SPEED (sai_uint32_t, in Mbps) is MANDATORY_ON_CREATE; SAI_PORT_ATTR_ADMIN_STATE (bool) defaults to false; SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID defaults to SAI_NULL_OBJECT_ID, and the header says that then \"packet will be dropped\". **An attribute you do not pass silently takes its default.**",
      "**Status.** Every call returns a sai_status_t. SAI_STATUS_SUCCESS is 0, and on Linux the error codes are negative (saistatus.h defines SAI_STATUS_CODE(_S_) as -(_S_)), for example SAI_STATUS_INVALID_PARAMETER and SAI_STATUS_NOT_SUPPORTED. SAI says what the switch should do; only the vendor library knows how its SDK does it.",
    ],
    experiments: [
      'Example 1: `sai_api_query(SAI_API_PORT, (void **)&port_api)` fills port_api with a pointer to the vendor\'s sai_port_api_t. `port_api->create_port(...)` then calls the vendor\'s function through that table, exactly like hal->add_route in the previous lesson.',
      'Example 2: in the program, create_port receives one attribute (speed 100000) and returns oid 0x1000000000000. The admin state was not in the list, so it keeps its default 0 (false), and the first line prints admin 0.',
      'Example 3: `attr_t up = { PORT_ATTR_ADMIN_STATE, { 0 } }; up.value.booldata = 1;` then `set_port_attribute(port, &up)` changes one attribute of the existing object, named by its OID. The second line prints admin 1.',
      'Pass both attributes (speed and admin state 1) to create_port. What does the first line print now?',
    ],
    debug: {
      brief: 'An application adds 192.168.0.0/16 via a next hop and gets status 0 (success), but traffic to 192.168.0.0/16 is dropped. Step the model.',
      code: `#include <stdio.h>
#include <stdint.h>

// MODEL: a route is created with an attribute list. Like SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID,
// the next hop defaults to 0 (NULL), and a forwarding route with a NULL next hop drops.
enum { ATTR_PACKET_ACTION, ATTR_NEXT_HOP_ID };
enum { ACTION_DROP, ACTION_FORWARD };
typedef struct { uint32_t id; uint64_t value; } attr_t;

int create_route_entry(uint32_t attr_count, const attr_t *attr_list) {
    uint64_t action = ACTION_FORWARD, nh = 0;          // defaults
    for (uint32_t i = 0; i < attr_count; i++) {
        if (attr_list[i].id == ATTR_PACKET_ACTION) action = attr_list[i].value;
        if (attr_list[i].id == ATTR_NEXT_HOP_ID) nh = attr_list[i].value;
    }
    if (action == ACTION_FORWARD && nh == 0) printf("  hw: route installed as DROP\\n");
    else printf("  hw: route forwards via 0x%llx\\n", (unsigned long long)nh);
    return 0;                                           // success either way
}

int main(void) {
    attr_t attrs[2] = { { ATTR_PACKET_ACTION, ACTION_FORWARD }, { ATTR_NEXT_HOP_ID, 0x4000000000007ull } };
    printf("add 192.168.0.0/16 via next hop 0x4000000000007\\n");
    int st = create_route_entry(1, attrs);
    printf("status %d\\n", st);
    return 0;
}
`,
      hint: 'How many attributes did create_route_entry actually look at?',
      rootCause: 'attr_count is 1, so the callee reads only attrs[0] (the packet action) and never sees the next-hop attribute. The next hop keeps its default, NULL, and a forwarding route with a NULL next hop drops, as sairoute.h documents for SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID. The call still succeeds, so nothing reports an error.',
      fix: 'Pass the real count, create_route_entry(sizeof attrs / sizeof attrs[0], attrs), and verify by reading the attributes back with the get call.',
    },
    quiz: [
      { q: 'How does a SONiC process get the vendor\'s create_port function?', options: ['sai_api_query(SAI_API_PORT, ...) fills in a pointer to a sai_port_api_t', 'It calls the vendor SDK directly', 'It reads it from a configuration file', 'It is a macro in the SAI headers'], answer: 0, explain: 'API tables are structs of function pointers returned by sai_api_query (sai.h).' },
      { q: 'A route is created with packet action FORWARD and no next-hop attribute. According to sairoute.h, what happens to matching packets?', options: ['They are dropped (the next hop defaults to SAI_NULL_OBJECT_ID)', 'They go to the CPU', 'They are flooded', 'Creation fails with an error'], answer: 0, explain: 'SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID defaults to SAI_NULL_OBJECT_ID, documented as "packet will be dropped".' },
      { q: 'What are the two members of sai_attribute_t?', options: ['id (sai_attr_id_t) and value (sai_attribute_value_t)', 'name and string', 'oid and type', 'key and mask'], answer: 0, explain: 'saitypes.h: an attribute id and a value union.' },
      { q: 'Who implements SAI for a given chip?', options: ['The chip vendor, on top of its SDK', 'The SONiC project', 'The Linux kernel', 'The network operator'], answer: 0, explain: 'The vendor ships a SAI library (loaded by syncd in SONiC) that calls its own SDK.' },
    ],
    practical: { task: 'In saitypes.h, sai_object_id_t is a typedef for which C type?', accept: ['uint64_t', 'uint64'], hint: 'An object ID is 64 bits wide and unsigned.', explain: 'typedef uint64_t sai_object_id_t;' },
  }),
];
