import { Lesson } from '../lib/lesson-types';

// Module 16: SONiC end-to-end architecture.
// Facts come from the SONiC source tree this app lives in (paths below are relative to src/ or the
// repository root). There is no running switch here: Redis contents are EXAMPLES of the format built
// from the code, object ids and MACs are examples, and every C program is a clearly labelled MODEL.
const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 16, status: 'ready' });

export const module16: Lesson[] = [
  L({
    id: 'm16-arch', title: 'SONiC architecture and containers', level: 'beginner',
    summary: 'SONiC is Linux plus a set of Docker containers that never call each other: they share state through Redis, and only one of them talks to the ASIC through SAI.',
    prerequisites: ['m7-hash'],
    intro: [
      '**SONiC** (Software for Open Networking in the Cloud) is a network operating system for switches. It runs on the switch\'s ordinary CPU (x86-64 or Arm) on top of **Debian Linux**. The packets themselves are forwarded by a separate chip, the switching **ASIC**, at hundreds of gigabits per second. SONiC\'s job is to tell that chip what to do: which VLANs exist, which routes, which ACLs, and to run the protocols (BGP, LLDP, LACP) that decide those things.',
      'SONiC splits this job into **containers** (Docker). Each container holds one function: `swss` (switch state service), `syncd` (talks to the ASIC), `bgp` (the FRR routing suite), `teamd` (link aggregation), `lldp`, `pmon` (fans, power, optics), `snmp`, `mgmt-framework` (CLI and REST), `gnmi`, `sflow`, and the most important one, `database`, which runs **Redis**. `systemd` on the host starts each container as a service; the `FEATURE` table in the configuration says which ones are enabled.',
      'The key idea: **containers do not call each other.** There is no RPC from the CLI to the routing code. Every piece of state is written into Redis, and any daemon that cares about it **subscribes** to that table and reacts when it changes. Redis holds several numbered databases with different roles: **CONFIG_DB** (what the operator wants), **APPL_DB** (what the applications computed), **ASIC_DB** (the objects to program into the chip), **STATE_DB** (what is actually up) and **COUNTERS_DB** (statistics).',
      'A configuration therefore travels like this: CLI, REST or gNMI → **CONFIG_DB** → a manager daemon (`vlanmgrd`, `intfmgrd` …) → **APPL_DB** → **orchagent** → **ASIC_DB** → **syncd** → the vendor\'s **SAI** library → the vendor **SDK** and kernel driver → the ASIC\'s hardware tables. Information also flows back up: port up/down events, learned MAC addresses and counters.',
      '**SAI** (Switch Abstraction Interface) is a C API that every ASIC vendor implements (`sai_vlan_api->create_vlan(…)`, `create_route_entry(…)`). Everything above SAI is the same on Broadcom, Marvell, NVIDIA or a virtual switch; only syncd loads vendor code. This source tree supports several vendors under `platform/` (broadcom, marvell-prestera, mellanox, vs …).',
    ],
    terms: [
      { term: 'SONiC', meaning: 'Software for Open Networking in the Cloud: a Linux-based network operating system for switches.' },
      { term: 'NOS', meaning: 'Network operating system: the software on a switch\'s CPU that configures the forwarding hardware and runs the protocols.' },
      { term: 'ASIC', meaning: 'Application-specific integrated circuit; here the switching chip that forwards packets in hardware.' },
      { term: 'Control plane / data plane', meaning: 'Software that decides where packets should go (CPU) / hardware that actually moves them (ASIC).' },
      { term: 'Container', meaning: 'An isolated group of Linux processes with its own file system (Docker). SONiC runs one per function.' },
      { term: 'Redis', meaning: 'An in-memory key-value database server. SONiC uses it as the shared state and message bus.' },
      { term: 'CONFIG_DB, APPL_DB, ASIC_DB, STATE_DB, COUNTERS_DB', meaning: 'The main Redis databases: intent, application state, SAI objects, operational state, statistics.' },
      { term: 'swss', meaning: 'Switch State Service: the container with orchagent and the *mgrd / *syncd daemons.' },
      { term: 'orchagent', meaning: 'The daemon that turns APPL_DB entries into SAI calls.' },
      { term: 'syncd', meaning: 'The only process that loads the vendor SAI library and talks to the ASIC.' },
      { term: 'SAI', meaning: 'Switch Abstraction Interface: a vendor-neutral C API for programming switch ASICs.' },
      { term: 'SDK', meaning: 'The vendor\'s software development kit underneath SAI; it knows the chip\'s registers and tables.' },
      { term: 'systemd unit', meaning: 'A service definition on the host (e.g. swss.service); SONiC has one per container.' },
      { term: 'FEATURE table', meaning: 'CONFIG_DB table listing the optional containers and whether each is enabled.' },
    ],
    lab: { id: 'm16-containers', caption: 'Click a container (or use the step controls to tour them) to see its processes and which databases it reads and writes. Pick a database in "highlight users of" to dim every container that does not touch it: notice how many containers write CONFIG_DB but only syncd talks to the ASIC.' },
    internals: [
      'Start-up order is expressed as systemd dependencies. The unit templates live in `files/build_templates/` of this tree; for example `per_namespace/swss.service.j2` says `Requires=database.service` and `After=database.service`: swss is not started until Redis is up. On a single-ASIC switch `docker_image_ctl.j2` starts most containers with `--net=host`, so processes inside them see the real Linux interfaces (`Ethernet0`, `Ethernet4` …).',
      'Inside a container, `supervisord` starts and restarts the processes. `dockers/docker-orchagent/supervisord.conf.j2` lists the swss programs in this tree: orchagent, portsyncd, neighsyncd, fdbsyncd, vlanmgrd, intfmgrd, portmgrd, vrfmgrd, nbrmgrd, buffermgrd, coppmgrd, vxlanmgrd, tunnelmgrd and a few helpers. Some features move between containers across releases and vendors: in this tree `sflowmgrd` runs in the sflow container and the bgp container runs `frrcfgd`.',
      'All daemons reach Redis through the library **swss-common** (`src/sonic-swss-common`). It reads `database_config.json`, which maps database names to numbers and separators (CONFIG_DB = 4 with "|", APPL_DB = 0 with ":", ASIC_DB = 1, COUNTERS_DB = 2, STATE_DB = 6), and offers table classes: `Table` for plain reads and writes, `SubscriberStateTable` to watch CONFIG_DB through Redis keyspace notifications, and `ProducerStateTable` / `ConsumerStateTable` for the APPL_DB producer–consumer channel.',
      'Because state lives in Redis and not inside processes, a daemon can crash and restart and rebuild itself by re-reading the tables. **Warm restart** builds on this: syncd and orchagent restart while the ASIC keeps forwarding with its old tables, then reconcile.',
      'The separation is also what makes SONiC debuggable: at every hop you can look at the state with `redis-cli -n <db>`, the Linux tools (`ip link`, `bridge vlan`, `ip route`) and the daemon logs in syslog. When something does not reach the hardware, you find the last database that has the right entry and look at the daemon that should consume it.',
    ],
    experiments: [
      'In the lab, select "highlight users of: ASIC_DB". Which containers remain? Why is it safe that only those two touch it?',
      'Select swss and count the processes whose name ends in "mgrd" and in "syncd". Read their roles: managers react to configuration, syncers mirror the Linux kernel.',
      'Select pmon. It writes STATE_DB but never ASIC_DB: optics, fans and power are managed through the platform API, not SAI.',
      'Find the bgp container\'s writes. Routes reach orchagent through the same APPL_DB table no matter which protocol produced them.',
    ],
    debug: {
      brief: 'An operator created VLAN 100. The CLI accepted it and `redis-cli -n 4 HGETALL "VLAN|Vlan100"` shows the entry, but `redis-cli -n 0 HGETALL "VLAN_TABLE:Vlan100"` returns nothing and the ASIC has no VLAN 100. `docker ps` lists database, bgp, mgmt-framework … but no swss.',
      hint: 'Which process copies VLAN entries from CONFIG_DB to APPL_DB, and in which container does it live?',
      rootCause: 'vlanmgrd runs inside the swss container. With swss stopped (crashed, or disabled), nobody consumes CONFIG_DB VLAN entries, so APPL_DB, ASIC_DB and the hardware never change. CONFIG_DB only records intent; writing it does not by itself do anything.',
      fix: 'Start swss (`sudo systemctl start swss`; syncd restarts with it) and check `systemctl status swss` and syslog for why it stopped. When swss comes back, vlanmgrd reads the existing CONFIG_DB entries and the VLAN appears in APPL_DB and ASIC_DB. General rule: follow the entry database by database and look at the consumer of the last database that has it.',
    },
    quiz: [
      { q: 'orchagent needs to know that the operator created VLAN 100. How does it learn it?', options: ['The CLI calls an orchagent function over RPC', 'vlanmgrd writes APPL_DB and orchagent, subscribed to that table, is woken up', 'orchagent polls the Linux kernel every second', 'syncd tells orchagent'], answer: 1, explain: 'Containers only communicate through Redis. vlanmgrd publishes the VLAN in APPL_DB VLAN_TABLE and orchagent\'s ConsumerStateTable is woken by the publish.' },
      { q: 'Which container loads the vendor-specific SAI library?', options: ['swss', 'database', 'syncd', 'bgp'], answer: 2, explain: 'Only syncd loads libsai and talks to the ASIC. orchagent links libsairedis, which only writes Redis.' },
      { q: 'The switch has a Marvell ASIC instead of a Broadcom one. Which of these must change?', options: ['vlanmgrd', 'orchagent', 'the vendor SAI library and SDK used by syncd', 'CONFIG_DB table names'], answer: 2, explain: 'SAI is the boundary: everything above it is vendor-neutral. The vendor supplies the SAI implementation, SDK and kernel drivers for its chip.' },
      { q: 'In which Redis database does the operator\'s configuration live?', options: ['APPL_DB (0)', 'ASIC_DB (1)', 'CONFIG_DB (4)', 'STATE_DB (6)'], answer: 2, explain: 'CONFIG_DB, database 4 in database_config.json, holds intent. The others hold derived state.' },
    ],
    practical: { task: 'Which container must be running for anything to be programmed into the ASIC, besides database and swss? (one word)', accept: ['syncd'], hint: 'It is the only consumer of ASIC_DB.', explain: 'syncd applies ASIC_DB operations through the vendor SAI. Without it, orchagent\'s requests stay in Redis.' },
    revisitedIn: ['m16-redis', 'm16-swss', 'm16-syncd'],
  }),

  L({
    id: 'm16-mgmt', title: 'Management framework: CLI, RESTCONF and gNMI',
    summary: 'How a typed command becomes a REST request handled by translib, and where this vendor tree takes shortcuts straight into Redis.',
    prerequisites: ['m16-arch', 'm3-strings'],
    intro: [
      'Operators configure a switch through a **northbound interface**: a command line, a REST API or gNMI. In this tree all three live in the **management framework** (`src/sonic-mgmt-framework` and `src/sonic-mgmt-common`), which runs in the `mgmt-framework` container (CLI and REST) and the `gnmi` container.',
      'The CLI is built on **KLISH**, a command-line engine configured by XML. The files in `CLI/clitree/cli-xml/` (this app lives in that same directory) declare each command: its keywords, parameters, help text and an `<ACTION>`. For `vlan 100`, `vlan.xml` declares `<COMMAND name="vlan">` whose action runs `python3 $SONIC_CLI_ROOT/create_vlan.py "${vlan}"`. These Python scripts are called **actioners**.',
      'An actioner normally does not touch Redis. It builds a **RESTCONF** request: an HTTP method plus a URL that names a node in a YANG data model, plus a JSON body. `create_vlan.py` sends `PATCH /restconf/data/sonic-vlan:sonic-vlan/VLAN/VLAN_LIST` to the REST server on the same switch (`cli_client.py`, `REST_API_ROOT` defaults to `https://localhost`). The REST server (`rest/server/handler.go`) maps the method to **translib**: GET → `translib.Get`, POST → `Create`, PUT → `Replace`, PATCH → `Update`, DELETE → `Delete`.',
      '**gNMI** (gRPC Network Management Interface) is the same idea over gRPC: Get, Set and Subscribe on YANG paths. In SONiC it is served by `sonic-gnmi` (process `gnmi-native`), which also uses translib. So CLI, REST and gNMI end in one place: translib validates the request and writes CONFIG_DB.',
      'This tree is a vendor fork, and not every command follows that path. Several actions write CONFIG_DB directly with `redis-cli -n 4 HSET …` or a Python Redis client: `switchport access Vlan`, `switchport trunk allowed Vlan add`, `ip address` and `ip route`. Those writes skip translib and its YANG validation (CVL), so the actioner script has to do its own checks. The comments in `create_vlan.py` show the reverse migration happening: it "replaces the previous inline redis-cli HSET ACTION".',
    ],
    terms: [
      { term: 'Northbound interface', meaning: 'The interface management systems and operators use to configure a device (CLI, REST, gNMI).' },
      { term: 'KLISH', meaning: 'An open-source CLI engine; commands are declared in XML files.' },
      { term: 'Actioner', meaning: 'A Python script run by a KLISH <ACTION>; it turns parsed parameters into REST calls (or, in places, Redis writes).' },
      { term: 'RESTCONF', meaning: 'An HTTP protocol (RFC 8040) for reading and writing data defined by YANG models: /restconf/data/<module>:<path>.' },
      { term: 'PATCH / PUT / POST / DELETE', meaning: 'HTTP methods: merge into existing data / replace / create / delete.' },
      { term: 'gNMI', meaning: 'gRPC Network Management Interface: Get, Set and Subscribe on YANG paths over gRPC.' },
      { term: 'translib', meaning: 'The Go library in sonic-mgmt-common that turns YANG-based requests into CONFIG_DB reads and writes.' },
      { term: 'CVL', meaning: 'Config Validation Library: checks data against the sonic-* YANG models (patterns, ranges, references, must) before translib writes it.' },
      { term: 'redis-cli', meaning: 'The command-line client of Redis; -n selects the database number.' },
    ],
    lab: { id: 'm16-trace', props: { scenario: 'vlan', scenarios: ['vlan', 'member', 'acl', 'sflow'] }, caption: 'Compare the first steps of four scenarios. "Create VLAN", "ACL rule" and "sFlow" go CLI → REST + translib → CONFIG_DB; "Add VLAN member" jumps from the CLI straight to CONFIG_DB (the arrow over the top). Step to the REST box and read the exact request each actioner sends.' },
    program: { note: 'A model of create_vlan.py in C: it parses the argument of "vlan" (single ids, ranges, comma lists), applies the same 1–4094 rule and prints the one RESTCONF request it would send. Step into add_range and watch count grow. Change arg to "10-12,5000" or "12-10" and run again.', code: `#include <stdio.h>

// A model of the actioner create_vlan.py: turn the argument of the KLISH
// command "vlan <list>" into one RESTCONF PATCH body for
// /restconf/data/sonic-vlan:sonic-vlan/VLAN/VLAN_LIST
#define MAX_VLANS 16

int vids[MAX_VLANS];
int count = 0;

// Read a decimal number starting at s[*pos]. Returns -1 if there is no digit.
int read_number(const char *s, int *pos) {
    int v = 0;
    int digits = 0;
    while (s[*pos] >= '0' && s[*pos] <= '9') {
        v = v * 10 + (s[*pos] - '0');
        *pos = *pos + 1;
        digits++;
    }
    if (digits == 0) {
        return -1;
    }
    return v;
}

// Append start..end (both included). Same rule as parse_vlan_list():
// IDs must be in 1-4094 and start <= end.
int add_range(int start, int end) {
    if (start < 1 || end > 4094 || start > end) {
        return -1;
    }
    for (int v = start; v <= end; v++) {
        if (count == MAX_VLANS) {
            return -1;
        }
        vids[count] = v;
        count++;
    }
    return 0;
}

// Accepts forms like "5", "10-12" and "10-12,100".
int parse_vlan_list(const char *s) {
    int pos = 0;
    while (s[pos] != '\\0') {
        int start = read_number(s, &pos);
        if (start < 0) {
            return -1;
        }
        int end = start;
        if (s[pos] == '-') {
            pos++;
            end = read_number(s, &pos);
            if (end < 0) {
                return -1;
            }
        }
        if (add_range(start, end) < 0) {
            return -1;
        }
        if (s[pos] == ',') {
            pos++;
        } else if (s[pos] != '\\0') {
            return -1;
        }
    }
    return count;
}

int main(void) {
    const char *arg = "10-12,100";   // what the operator typed after "vlan"
    if (parse_vlan_list(arg) < 0) {
        printf("Error: VLAN IDs must be in 1-4094 and start <= end\\n");
        return 0;
    }
    printf("PATCH /restconf/data/sonic-vlan:sonic-vlan/VLAN/VLAN_LIST\\n");
    printf("{\\"sonic-vlan:VLAN_LIST\\": [\\n");
    for (int i = 0; i < count; i++) {
        printf("  {\\"name\\": \\"Vlan%d\\", \\"vlanid\\": %d, \\"admin_status\\": \\"up\\"}", vids[i], vids[i]);
        if (i + 1 < count) {
            printf(",");
        }
        printf("\\n");
    }
    printf("]}\\n");
    printf("%d VLANs, one request, one translib transaction\\n", count);
    return 0;
}` },
    internals: [
      'A KLISH command definition from this tree, abridged (`cli-xml/vlan.xml`, a listing, not runnable here):\n`<COMMAND name="vlan" access="netadmin" help="Create VLAN(s) in a single ID or a range" command_keys="vlan=*">`\n`  <PARAM name="vlan" help="VLAN ID or VLAN ID range (e.g., 3 or 2-10)" ptype="STRING"/>`\n`  <ACTION> python3 $SONIC_CLI_ROOT/create_vlan.py "${vlan}" </ACTION>`\nKLISH matches the words, fills `${vlan}` and runs the action in a shell. `access="netadmin"` restricts it to administrators.',
      'Batching matters. `create_vlan.py` first GETs the whole `sonic-vlan` container (one request), skips VLANs that already exist, and then creates all new VLANs with ONE PATCH whose body lists every entry. translib applies one request as one transaction, so `vlan 10-12` produces three CONFIG_DB keys written together.',
      'The REST server listens on port 443 by default (`rest/main/main.go`: `flag.IntVar(&port, "port", 443, …)`, overridable from CONFIG_DB). gNMI listens on 8080 when CONFIG_DB has no gNMI settings (`dockers/docker-sonic-gnmi/gnmi-native.sh`). Both authenticate the user and then call the same translib functions, which is why a field added to a YANG model becomes available on both.',
      'Two kinds of YANG paths arrive at translib. `sonic-*` models (`sonic-vlan`, `sonic-interface` …) mirror CONFIG_DB one to one: container = table, list key = key. `openconfig-*` models (`openconfig-acl`, `openconfig-interfaces`, `openconfig-sampling-sflow`) are vendor-neutral industry models whose shape differs from CONFIG_DB and must be translated. The next lesson shows how.',
      'The direct-Redis shortcuts in this tree are fast to write but have costs: no CVL validation (a typo such as tagging_mode "taged" is stored and then rejected later by vlanmgrd with only a log message), no single transaction, and no notification to gNMI subscribers of translib paths. Look for `redis-cli -n 4` inside `<ACTION>` elements to find them.',
    ],
    experiments: [
      'In the program, set arg to "1-4094". What happens and why? (Hint: MAX_VLANS.) The real script has no such limit.',
      'Set arg to "0" and to "4095". Both are refused by add_range with the same rule create_vlan.py uses.',
      'Set arg to "10,10-11". The model sends Vlan10 twice; the real script uses a Python set, so duplicates vanish. How would you fix the model?',
      'In the lab, step the "ACL rule" scenario to the REST box and compare its URL (openconfig-acl) with the VLAN one (sonic-vlan).',
    ],
    debug: {
      brief: 'A rewrite of the range parser sends only two VLANs for "vlan 10-12" and none for "vlan 100". Run it and compare with the lesson program.',
      code: `#include <stdio.h>

// "vlan 10-12" should create Vlan10, Vlan11 and Vlan12.
int vids[16];
int count = 0;

int add_range(int start, int end) {
    if (start < 1 || end > 4094 || start > end) {
        return -1;
    }
    for (int v = start; v < end; v++) {
        vids[count] = v;
        count++;
    }
    return 0;
}

int main(void) {
    add_range(10, 12);
    add_range(100, 100);
    for (int i = 0; i < count; i++) {
        printf("PATCH ... {\\"name\\": \\"Vlan%d\\", \\"vlanid\\": %d}\\n", vids[i], vids[i]);
    }
    printf("%d VLANs sent\\n", count);
    return 0;
}`,
      hint: 'Is the end of a range included? What happens when start equals end?',
      rootCause: '`for (int v = start; v < end; v++)` treats the range as half-open [start, end). "10-12" yields 10 and 11, and a single id (start == end) yields nothing at all. The CLI help says "2-10" includes 10, and create_vlan.py uses Python range(start, end + 1).',
      fix: 'Use `v <= end`. When translating between languages, check how each one\'s range works: Python range(a, b) excludes b, so the script adds 1.',
    },
    quiz: [
      { q: 'An operator types "vlan 20" in KLISH. Which process writes VLAN|Vlan20 into CONFIG_DB?', options: ['KLISH itself', 'create_vlan.py with redis-cli', 'the REST server, through translib', 'vlanmgrd'], answer: 2, explain: 'create_vlan.py sends a RESTCONF PATCH; rest-server calls translib.Update, which validates with CVL and writes CONFIG_DB.' },
      { q: 'Which HTTP method does rest-server map to translib.Replace?', options: ['POST', 'PUT', 'PATCH', 'GET'], answer: 1, explain: 'handler.go: POST → Create, PUT → Replace, PATCH → Update, DELETE → Delete, GET → Get.' },
      { q: 'In this tree, "switchport access Vlan 100" runs redis-cli HSET in its ACTION. What does that skip?', options: ['vlanmgrd', 'orchagent', 'translib and CVL validation', 'syncd'], answer: 2, explain: 'The write goes straight into CONFIG_DB. Everything after CONFIG_DB still happens; only the management-layer validation is bypassed.' },
      { q: 'What does the lesson program print on its last line for arg = "1-3,7"?', options: ['3 VLANs, one request, one translib transaction', '4 VLANs, one request, one translib transaction', '2 VLANs …', 'Error: …'], answer: 1, explain: '1, 2, 3 and 7: four entries in one PATCH body.' },
    ],
    practical: { task: 'Which Python file does the KLISH "vlan" command run in this tree?', accept: ['create_vlan.py', 'create_vlan'], hint: 'Look at the <ACTION> of <COMMAND name="vlan"> in vlan.xml.', explain: 'vlan.xml: <ACTION> python3 $SONIC_CLI_ROOT/create_vlan.py "${vlan}" </ACTION>.' },
  }),

  L({
    id: 'm16-yang', title: 'YANG and translib',
    summary: 'YANG models describe the configuration; translib maps them to CONFIG_DB, either one-to-one (sonic-* models) or through transformers and app modules (OpenConfig).',
    prerequisites: ['m16-mgmt'],
    intro: [
      '**YANG** is a language for describing configuration and state data as a tree: **containers** group things, **lists** hold entries identified by **keys**, **leaves** hold single values with a type. Types can carry constraints: a `range`, a regular-expression `pattern`, a `must` expression that relates leaves, a `leafref` that must point at an existing entry.',
      'SONiC writes a YANG model for each CONFIG_DB table: `src/sonic-yang-models/yang-models/sonic-vlan.yang` describes `VLAN`, `VLAN_MEMBER`, `VLAN_INTERFACE`. In `VLAN_LIST`, the key is `name` with the pattern `Vlan(409[0-5]|40[0-8][0-9]|[1-3][0-9]{3}|[1-9][0-9]{2}|[1-9][0-9]|[1-9])`, and `vlanid` is a `uint16` with `range 1..4094` and the rule `must "substring-after(../name, \'Vlan\') = current()"`. These are **sonic YANG** models: their shape IS the CONFIG_DB layout.',
      '**OpenConfig** models (`openconfig-acl.yang`, `openconfig-interfaces.yang` …) are written by an industry group so that one tool can configure switches from different vendors. Their tree looks nothing like CONFIG_DB, so translib has to **translate**: an OpenConfig ACL set named "BLOCK_SSH" of type ACL_IPV4 with entry 10 becomes the keys `ACL_TABLE|BLOCK_SSH_ACL_IPV4` and `ACL_RULE|BLOCK_SSH_ACL_IPV4|RULE_10`.',
      '**translib** (`src/sonic-mgmt-common/translib`) receives a path and a body, finds the **app module** registered for that YANG module, and asks it which CONFIG_DB entries to create, update or delete. Some models have hand-written app modules (`acl_app.go`); most use the generic **transformer** (`translib/transformer`), driven by **annotation** files such as `openconfig-sampling-sflow-annot.yang` that attach a CONFIG_DB table name or a Go function (`sonic-ext:subtree-transformer "sflow_xfmr"`) to YANG nodes.',
      'Before anything is written, **CVL** (Config Validation Library, `sonic-mgmt-common/cvl`) checks the resulting CONFIG_DB data against the sonic YANG models: patterns, ranges, `must`, `leafref`s to other tables. Only then does translib write Redis, in one transaction per request.',
    ],
    terms: [
      { term: 'YANG', meaning: 'A data-modelling language (RFC 7950) for configuration and state, used by NETCONF, RESTCONF and gNMI.' },
      { term: 'container / list / leaf', meaning: 'YANG nodes: a group, a keyed collection of entries, a single typed value.' },
      { term: 'key (YANG list)', meaning: 'The leaf or leaves that identify a list entry; in sonic YANG they become the parts of the Redis key.' },
      { term: 'pattern / range / must / leafref', meaning: 'YANG constraints: regular expression on a string, allowed numeric interval, XPath condition, reference to another node.' },
      { term: 'sonic YANG', meaning: 'Models named sonic-*.yang that mirror CONFIG_DB tables one to one.' },
      { term: 'OpenConfig', meaning: 'Vendor-neutral YANG models from an operator working group (openconfig-*.yang).' },
      { term: 'App module', meaning: 'A translib component that handles one YANG module (e.g. acl_app.go for openconfig-acl).' },
      { term: 'Transformer', meaning: 'translib\'s generic translation engine, configured by annotations and Go callback functions (xfmr_*.go).' },
      { term: 'Annotation file', meaning: 'A YANG deviation file (*-annot.yang) that adds sonic-ext: statements such as table-name or subtree-transformer.' },
    ],
    lab: { id: 'm16-trace', props: { scenario: 'acl', scenarios: ['acl', 'vlan', 'sflow'] }, caption: 'Three translation styles side by side. Step each scenario to the REST + translib box: "Create VLAN" uses a sonic YANG path (no translation), "ACL rule" uses the hand-written acl_app.go, "sFlow" uses the transformer with subtree callbacks. Then look at the CONFIG_DB keys each one produced.' },
    program: { note: 'A model of three translib/CVL jobs with the real names: checking VLAN_LIST entries against the pattern, range and must rules of sonic-vlan.yang; turning list keys into a Redis key; and acl_app.go\'s mapping from sequence number to RULE_<n> and PRIORITY. Step into vlan_entry_valid for each call and see which rule rejects it.', code: `#include <stdio.h>

// A model of three things translib and CVL do, using the real names from
// sonic-vlan.yang and translib/acl_app.go. Strings are plain char arrays.

// 1) CVL-style check of the leaf "name" of VLAN_LIST against its YANG pattern
//    Vlan(409[0-5]|40[0-8][0-9]|[1-3][0-9]{3}|[1-9][0-9]{2}|[1-9][0-9]|[1-9])
//    i.e. "Vlan", then 1..4095 written without leading zeros.
int name_matches_pattern(const char *s) {
    const char *prefix = "Vlan";
    int i = 0;
    while (prefix[i] != '\\0') {
        if (s[i] != prefix[i]) {
            return 0;
        }
        i++;
    }
    if (s[i] < '1' || s[i] > '9') {       // first digit may not be 0
        return 0;
    }
    int v = 0;
    int digits = 0;
    while (s[i] >= '0' && s[i] <= '9') {
        v = v * 10 + (s[i] - '0');
        digits++;
        i++;
    }
    return s[i] == '\\0' && digits <= 4 && v <= 4095;
}

// The leaf vlanid has "range 1..4094" and a must expression:
// substring-after(../name, 'Vlan') = current()
int vlan_entry_valid(const char *name, int vlanid) {
    if (!name_matches_pattern(name)) {
        printf("  %-9s vlanid %4d: rejected, name does not match the pattern\\n", name, vlanid);
        return 0;
    }
    if (vlanid < 1 || vlanid > 4094) {
        printf("  %-9s vlanid %4d: rejected, vlanid out of range 1..4094\\n", name, vlanid);
        return 0;
    }
    int n = 0;
    for (int i = 4; name[i] != '\\0'; i++) {
        n = n * 10 + (name[i] - '0');
    }
    if (n != vlanid) {
        printf("  %-9s vlanid %4d: rejected, must: vlanid must equal the number in the name\\n", name, vlanid);
        return 0;
    }
    printf("  %-9s vlanid %4d: valid -> CONFIG_DB key VLAN|%s\\n", name, vlanid, name);
    return 1;
}

// 2) sonic-YANG list with key "name port" -> CONFIG_DB key TABLE|name|port
void member_key(const char *vlan, const char *port) {
    printf("  VLAN_MEMBER_LIST{name=%s, port=%s} -> VLAN_MEMBER|%s|%s\\n", vlan, port, vlan, port);
}

// 3) acl_app.go: rule sequence -> PRIORITY = MAX_PRIORITY - seq, key RULE_<seq>
#define MAX_PRIORITY 65536
void acl_rule(const char *acl, int seq) {
    printf("  acl-set %s, ACL_IPV4, acl-entry %d -> ACL_RULE|%s_ACL_IPV4|RULE_%d PRIORITY=%d\\n",
           acl, seq, acl, seq, MAX_PRIORITY - seq);
}

int main(void) {
    printf("CVL checks on sonic-vlan:VLAN_LIST entries:\\n");
    vlan_entry_valid("Vlan100", 100);
    vlan_entry_valid("Vlan0100", 100);
    vlan_entry_valid("Vlan4095", 4095);
    vlan_entry_valid("Vlan200", 300);
    printf("List keys become key parts:\\n");
    member_key("Vlan100", "Ethernet0");
    printf("OpenConfig ACL -> SONiC tables (acl_app.go):\\n");
    acl_rule("BLOCK_SSH", 10);
    acl_rule("BLOCK_SSH", 20);
    return 0;
}` },
    internals: [
      'The same VLAN through both kinds of models. sonic YANG: `PATCH /restconf/data/sonic-vlan:sonic-vlan/VLAN/VLAN_LIST` with `{"name":"Vlan100","vlanid":100}` → `VLAN|Vlan100`. A list with a two-leaf key, `VLAN_MEMBER_LIST` (key "name port"), gives a three-part Redis key: `VLAN_MEMBER|Vlan100|Ethernet0`. The CONFIG_DB separator "|" joins table name and key leaves.',
      'acl_app.go makes the OpenConfig mapping explicit (a listing from `translib/acl_app.go`, not runnable here): `ruleData.Field["PRIORITY"] = strconv.FormatInt(int64(MAX_PRIORITY-ruleIndex), 10)` with `MAX_PRIORITY = 65536`, rule keys built as `"RULE_" + strconv.Itoa(seqId)`, the ACL key as name + "_" + type, and `type` stored as `L3` for ACL_IPV4. A lower sequence number therefore gets a higher hardware priority, matching the "first matching rule wins" reading of an access list. When a new ACL set is created, `createDefaultDenyAclRule` adds `DEFAULT_RULE` with PRIORITY 1 and PACKET_ACTION DROP.',
      'Transformer annotations attach behaviour to YANG nodes. Examples from `models/yang/annotations/`: `sonic-ext:table-name` (map a list to a table), `sonic-ext:key-transformer` / `field-transformer` (Go functions for one key or leaf), `sonic-ext:subtree-transformer "static_routes_subtree_xfmr"` (one Go function handles a whole subtree, in `xfmr_local_routing_static_routes.go`). The Go side registers functions with `XlateFuncBind("YangToDb_static_routes_subtree_xfmr", …)` and its `DbToYang_` twin for reads.',
      'Layered constraints catch different mistakes. The name pattern of VLAN_LIST accepts `Vlan4095`, but the `vlanid` range stops at 4094, and the `must` expression rejects `Vlan200` with vlanid 300. A value can pass one rule and fail another, so a hand-written check in an actioner is easy to get subtly different from CVL.',
      'translib also serves reads: GET on an OpenConfig path reads several CONFIG_DB/APPL_DB/STATE_DB/COUNTERS_DB tables and assembles the YANG tree (`DbToYang_` functions). gNMI Subscribe asks translib which tables to watch for a path (`Subscribe_` functions) and turns Redis keyspace changes into gNMI notifications.',
    ],
    experiments: [
      'In the program, call vlan_entry_valid("Vlan4094", 4094) and vlan_entry_valid("Vlan1", 1). Both pass.',
      'Try vlan_entry_valid("vlan100", 100) (lower-case v). Which check rejects it? YANG patterns are case-sensitive and anchored to the whole string.',
      'Change MAX_PRIORITY - seq to just seq in acl_rule and think about what that would do to rule order in hardware (lesson m16-trace-services makes it concrete).',
      'In the lab, step the sFlow scenario: which annotation-level function handles the interfaces subtree?',
    ],
    debug: {
      brief: 'An actioner validates VLAN names with this hand-written check before writing CONFIG_DB directly. It accepts "Vlan0100", which CVL would have refused. Run it.',
      code: `#include <stdio.h>

// A hand-written check meant to mirror the YANG pattern of VLAN names:
// "Vlan" followed by 1..4095 written without leading zeros.
int name_ok(const char *s) {
    if (s[0] != 'V' || s[1] != 'l' || s[2] != 'a' || s[3] != 'n') {
        return 0;
    }
    int v = 0;
    int i = 4;
    while (s[i] >= '0' && s[i] <= '9') {
        v = v * 10 + (s[i] - '0');
        i++;
    }
    return i > 4 && s[i] == '\\0' && v >= 1 && v <= 4095;
}

int main(void) {
    printf("Vlan100  -> %d\\n", name_ok("Vlan100"));
    printf("Vlan0100 -> %d\\n", name_ok("Vlan0100"));
    printf("Vlan     -> %d\\n", name_ok("Vlan"));
    return 0;
}`,
      hint: 'Compare the code with the pattern\'s alternatives: can any of them start with the digit 0?',
      rootCause: 'The YANG pattern only allows numbers without leading zeros ([1-9] as the first digit). The C check converts the digits to a number and only tests the value, so "Vlan0100" passes (value 100). The entry VLAN|Vlan0100 would then be written to CONFIG_DB, a different key from Vlan100, and vlanmgrd/orchagent parse the number out of the name.',
      fix: 'Reject a leading 0 (`if (s[4] < \'1\' || s[4] > \'9\') return 0;`), as name_matches_pattern in the lesson program does, or better: send the request through translib so CVL applies the model itself.',
    },
    quiz: [
      { q: 'What does the lesson program print for vlan_entry_valid("Vlan4095", 4095)?', options: ['valid', 'rejected, name does not match the pattern', 'rejected, vlanid out of range 1..4094', 'rejected, must: …'], answer: 2, explain: 'The pattern allows 4095 (409[0-5]), but the vlanid leaf has range 1..4094.' },
      { q: 'An OpenConfig ACL "EDGE" of type ACL_IPV4 gets entry 30. Which CONFIG_DB key does acl_app.go write?', options: ['ACL_RULE|EDGE|30', 'ACL_RULE|EDGE_ACL_IPV4|RULE_30', 'ACL_RULE:EDGE:RULE_30', 'ACL_TABLE|EDGE|RULE_30'], answer: 1, explain: 'ACL key = name + "_" + type, rule key = "RULE_" + sequence, joined with the CONFIG_DB separator.' },
      { q: 'What PRIORITY does that rule get?', options: ['30', '65506', '65536', '1'], answer: 1, explain: '65536 − 30 = 65506.' },
      { q: 'Which statement in an annotation file hands a whole OpenConfig subtree to a Go function?', options: ['sonic-ext:table-name', 'sonic-ext:field-name', 'sonic-ext:subtree-transformer', 'leafref'], answer: 2, explain: 'For example sonic-ext:subtree-transformer "sflow_xfmr" in openconfig-sampling-sflow-annot.yang.' },
    ],
    practical: { task: 'In sonic-vlan.yang, what is the key of VLAN_MEMBER_LIST? (two leaf names)', accept: ['name port', 'name, port', 'name and port', 'name,port'], hint: 'It produces the key VLAN_MEMBER|Vlan100|Ethernet0.', explain: 'key "name port": the VLAN name and the port name become the second and third parts of the Redis key.' },
  }),

  L({
    id: 'm16-redis', title: 'Redis: CONFIG_DB, APPL_DB, STATE_DB, ASIC_DB, COUNTERS_DB',
    summary: 'One Redis server, several numbered databases, one naming scheme: TABLE<separator>key → hash of fields. What each database is for, who writes it and who reads it.',
    prerequisites: ['m16-arch', 'm7-hash'],
    intro: [
      '**Redis** is an in-memory data-structure server. Clients send commands such as `HSET key field value` (set one field of a **hash**), `HGETALL key` (read all fields), `SADD` / `SPOP` (sets) and `PUBLISH channel message`. Internally Redis keeps keys in a hash table, so a lookup by key is O(1) on average, which is the m7-hash lesson at work.',
      'One Redis server can hold several **numbered databases**. SONiC uses them for different roles, configured in `database_config.json` (`dockers/docker-database/database_config.json.j2` in this tree): **APPL_DB = 0**, **ASIC_DB = 1**, **COUNTERS_DB = 2**, **LOGLEVEL_DB = 3**, **CONFIG_DB = 4**, FLEX_COUNTER_DB = 5, **STATE_DB = 6**, and more for chassis and special features. On the switch you would select one with `redis-cli -n 4`.',
      'Inside every database SONiC uses the same naming scheme: a **table name**, a **separator**, then the **key**, and the value is a hash of fields. CONFIG_DB and STATE_DB use "|" (`VLAN|Vlan100`), APPL_DB, ASIC_DB and COUNTERS_DB use ":" (`VLAN_TABLE:Vlan100`). Keys with several parts just add more separators: `VLAN_MEMBER|Vlan100|Ethernet0`.',
      'Each database has a role. **CONFIG_DB**: intent, what the operator configured; it is saved to `/etc/sonic/config_db.json`. **APPL_DB**: what applications computed for orchagent (VLANs to create, routes from BGP, neighbors from the kernel). **STATE_DB**: what is really up and ready (port state, transceiver info), used by daemons to check dependencies. **ASIC_DB**: SAI objects as orchagent asked for them. **COUNTERS_DB**: statistics read from the ASIC, plus name-to-object maps.',
      'Because table names differ between databases (`VLAN` in CONFIG_DB, `VLAN_TABLE` in APPL_DB and STATE_DB, `ASIC_STATE:SAI_OBJECT_TYPE_VLAN` in ASIC_DB), the names are defined once in `src/sonic-swss-common/common/schema.h` (`CFG_VLAN_TABLE_NAME "VLAN"`, `APP_VLAN_TABLE_NAME "VLAN_TABLE"` …). The values shown in this lesson\'s lab are examples built from that schema, not a capture from a switch.',
    ],
    terms: [
      { term: 'Hash (Redis)', meaning: 'A Redis value that maps field names to string values; SONiC stores each table entry as one hash.' },
      { term: 'HSET / HGETALL / DEL', meaning: 'Set a field of a hash / read all fields / delete a key.' },
      { term: 'Database number', meaning: 'Redis keeps several independent key spaces numbered 0, 1, 2 …; redis-cli -n selects one.' },
      { term: 'database_config.json', meaning: 'The file that maps SONiC database names to Redis instances, numbers and separators.' },
      { term: 'Separator', meaning: 'The character between table name and key: "|" in CONFIG_DB and STATE_DB, ":" in the others.' },
      { term: 'schema.h', meaning: 'swss-common header that defines every table name as a C macro.' },
      { term: 'VID / RID', meaning: 'Virtual object id (made by sairedis, stored in ASIC_DB) / real id returned by the vendor SAI.' },
      { term: 'Flex counter', meaning: 'syncd\'s mechanism to poll SAI statistics periodically into COUNTERS_DB.' },
      { term: '"NULL": "NULL"', meaning: 'A placeholder field: Redis cannot store an empty hash, so SONiC writes NULL=NULL for entries that need no fields.' },
    ],
    lab: { id: 'm16-redisdb', caption: 'Pick a database, then a key (or tour the keys with the step controls). For each entry you see the redis-cli command that would read it, the fields, which daemon writes it and which reads it. Click an ASIC_DB entry and decode its object id below: the second byte is the SAI object type.' },
    program: { note: 'A model of SONiC\'s naming scheme: one table per database with its own separator, and a prefix match like redis-cli KEYS \'VLAN|*\'. Step through starts_with for each key and notice why VLAN_MEMBER entries do not match.', code: `#include <stdio.h>

// A model of how SONiC names Redis data. One Redis server holds several numbered
// databases (database_config.json); each database uses one separator between the
// table name and the key.
#define NDB 5
const char *db_name[NDB] = {"APPL_DB", "ASIC_DB", "COUNTERS_DB", "CONFIG_DB", "STATE_DB"};
int db_id[NDB]           = {0, 1, 2, 4, 6};
char db_sep[NDB]         = {':', ':', ':', '|', '|'};

// A few keys that exist in CONFIG_DB after the VLAN example (key strings only).
#define NKEYS 6
const char *config_keys[NKEYS] = {
    "PORT|Ethernet0", "PORT|Ethernet4", "VLAN|Vlan100",
    "VLAN_MEMBER|Vlan100|Ethernet0", "INTERFACE|Ethernet4", "INTERFACE|Ethernet4|10.0.0.1/24",
};

// Does key start with pattern (a "KEYS prefix*" match)?
int starts_with(const char *key, const char *prefix) {
    int i = 0;
    while (prefix[i] != '\\0') {
        if (key[i] != prefix[i]) {
            return 0;
        }
        i++;
    }
    return 1;
}

int main(void) {
    printf("The same VLAN in four databases:\\n");
    const char *table[NDB] = {"VLAN_TABLE", "ASIC_STATE", "", "VLAN", "VLAN_TABLE"};
    for (int d = 0; d < NDB; d++) {
        if (table[d][0] == '\\0') {
            continue;                       // COUNTERS_DB has no VLAN entry
        }
        if (d == 1) {
            printf("  redis-cli -n %d HGETALL %s%cSAI_OBJECT_TYPE_VLAN%coid:0x26...  (%s)\\n",
                   db_id[d], table[d], db_sep[d], db_sep[d], db_name[d]);
        } else {
            printf("  redis-cli -n %d HGETALL %s%cVlan100  (%s)\\n", db_id[d], table[d], db_sep[d], db_name[d]);
        }
    }
    printf("redis-cli -n 4 KEYS 'VLAN|*' would return:\\n");
    int found = 0;
    for (int k = 0; k < NKEYS; k++) {
        if (starts_with(config_keys[k], "VLAN|")) {
            printf("  %s\\n", config_keys[k]);
            found++;
        }
    }
    printf("%d key(s); VLAN_MEMBER|... does not match because the pattern includes the '|'\\n", found);
    return 0;
}` },
    internals: [
      'The database definitions in this tree (abridged listing of `database_config.json.j2`, other fields left out):\n```\n"APPL_DB":     { "id": 0, "separator": ":", "instance": "redis" },\n"ASIC_DB":     { "id": 1, "separator": ":" },\n"COUNTERS_DB": { "id": 2, "separator": ":" },\n"CONFIG_DB":   { "id": 4, "separator": "|" },\n"STATE_DB":    { "id": 6, "separator": "|" }\n```\nPFC_WD_DB and FLEX_COUNTER_DB share id 5. Chassis databases (12, 13) live in a separate instance, `redis_chassis`.',
      'Two families of tables use different access patterns. CONFIG_DB and STATE_DB are written with plain HSET/DEL; readers watch them with **keyspace notifications**: Redis publishes `__keyspace@4__:VLAN|Vlan100` with message `hset` when that key changes, and `SubscriberStateTable` subscribes to the pattern. APPL_DB uses **ProducerStateTable**: changes are staged in a hidden hash `_VLAN_TABLE:Vlan100`, the key is added to the set `VLAN_TABLE_KEY_SET`, and one PUBLISH on `VLAN_TABLE_CHANNEL@0` wakes the consumer. The next lesson steps through it.',
      'ASIC_DB keys contain the SAI object type and the VID: `ASIC_STATE:SAI_OBJECT_TYPE_VLAN:oid:0x26000000000024` (example). Objects without an id, such as routes and neighbors, use a JSON key: `ASIC_STATE:SAI_OBJECT_TYPE_ROUTE_ENTRY:{"dest":"0.0.0.0/0","switch_id":"oid:0x21000000000000","vr":"oid:0x3000000000022"}` (that exact example is in a comment in sonic-sairedis `meta/SaiSerialize.cpp`). syncd keeps the hashes `VIDTORID` and `RIDTOVID` in the same database, and sairedis allocates VID indexes with `INCR VIDCOUNTER`.',
      'COUNTERS_DB is indexed by object id, not by name: `COUNTERS_PORT_NAME_MAP` maps `Ethernet0` to the port VID, and `COUNTERS:oid:0x…` holds `SAI_PORT_STAT_IF_IN_UCAST_PKTS` and friends. `show interfaces counters`, SNMP and gNMI first look up the map, then the counters. syncd fills the counters from SAI get_stats calls at intervals set in FLEX_COUNTER_DB.',
      'Field names ending in "@" hold lists: `ports@` in ACL_TABLE is a comma-separated list of ports. Several entries have no meaningful fields (`INTERFACE|Ethernet4`), and since an empty hash cannot exist in Redis, SONiC writes `NULL` = `NULL`. Readers ignore that field.',
    ],
    experiments: [
      'In the lab, open the CONFIG_DB and APPL_DB versions of the VLAN. Which fields did vlanmgrd add on the way (mtu, mac, host_ifname)?',
      'Open ASIC_DB VIDTORID and decode the VID with the OID decoder. Then type oid:0x3000000000022 and oid:0x21000000000000: which object types are they?',
      'In the program, add "VLAN_INTERFACE|Vlan100" to config_keys (raise NKEYS) and predict the KEYS \'VLAN|*\' result before running.',
      'Change the program\'s search prefix to "VLAN" (without the "|"). How many keys match now, and why is that usually a bug?',
    ],
    debug: {
      brief: 'A monitoring script reads the VLAN from APPL_DB fine, but its CONFIG_DB read always comes back empty, although the CLI shows Vlan100 configured. The script builds keys with this function.',
      code: `#include <stdio.h>

// Build the key a script will pass to: redis-cli -n <db> HGETALL <key>
char key[64];

void make_key(const char *table, const char *name) {
    int n = 0;
    for (int i = 0; table[i] != '\\0'; i++) {
        key[n] = table[i];
        n++;
    }
    key[n] = ':';
    n++;
    for (int i = 0; name[i] != '\\0'; i++) {
        key[n] = name[i];
        n++;
    }
    key[n] = '\\0';
}

int main(void) {
    make_key("VLAN_TABLE", "Vlan100");
    printf("redis-cli -n 0 HGETALL %s\\n", key);
    make_key("VLAN", "Vlan100");
    printf("redis-cli -n 4 HGETALL %s\\n", key);
    return 0;
}`,
      hint: 'Which separator does each database use?',
      rootCause: 'make_key always uses ":". That is right for APPL_DB (VLAN_TABLE:Vlan100) but CONFIG_DB keys use "|": the entry is VLAN|Vlan100, and HGETALL VLAN:Vlan100 asks for a key that does not exist. Redis returns an empty result, not an error.',
      fix: 'Pass the separator per database (or use swss-common\'s Table/ConfigDBConnector classes, which read it from database_config.json). Remember to quote keys containing "|" in a shell: redis-cli -n 4 HGETALL "VLAN|Vlan100".',
    },
    quiz: [
      { q: 'Which command reads the operator\'s VLAN 100 configuration?', options: ['redis-cli -n 0 HGETALL VLAN_TABLE:Vlan100', 'redis-cli -n 4 HGETALL "VLAN|Vlan100"', 'redis-cli -n 6 HGETALL "VLAN_TABLE|Vlan100"', 'redis-cli -n 1 HGETALL VLAN'], answer: 1, explain: 'CONFIG_DB is database 4, table VLAN, separator "|".' },
      { q: 'STATE_DB VLAN_TABLE|Vlan100 has state=ok. What does that tell other daemons?', options: ['The VLAN is in the ASIC', 'vlanmgrd created the VLAN in the Linux kernel', 'The operator saved the config', 'BGP is up'], answer: 1, explain: 'vlanmgrd writes it after addHostVlan succeeded; vlanmgrd\'s member task and intfmgrd check it before using the VLAN.' },
      { q: 'An ASIC_DB key contains oid:0x26000000000024. What kind of object is it?', options: ['a port', 'a VLAN', 'a route', 'a next hop'], answer: 1, explain: 'Bits 55..48 hold the object type: 0x26 = 38 = SAI_OBJECT_TYPE_VLAN.' },
      { q: 'Why does INTERFACE|Ethernet4 hold the field NULL with value NULL?', options: ['It marks a deleted entry', 'Redis cannot store an empty hash, so a placeholder field is needed', 'NULL is the VRF name', 'It is an error'], answer: 1, explain: 'The entry only needs to exist (it makes the port routed). A hash needs at least one field.' },
    ],
    practical: { task: 'What database number is STATE_DB?', accept: ['6'], hint: 'database_config.json.', explain: 'STATE_DB has "id": 6 and separator "|".' },
  }),

  L({
    id: 'm16-swss', title: 'SWSS and the manager daemons',
    summary: 'How *mgrd daemons react to CONFIG_DB, configure Linux, wait for dependencies in STATE_DB and publish to APPL_DB through ProducerStateTable.',
    prerequisites: ['m16-redis'],
    intro: [
      'The **swss** container holds two kinds of helpers around orchagent. **Managers** (`vlanmgrd`, `intfmgrd`, `portmgrd`, `vrfmgrd`, `nbrmgrd`, `buffermgrd`, `coppmgrd` …, sources in `src/sonic-swss/cfgmgr/`) react to CONFIG_DB. **Syncers** (`portsyncd`, `neighsyncd`, `fdbsyncd`; `fpmsyncd` lives in the bgp container) copy state from the Linux kernel or another program into APPL_DB and STATE_DB.',
      'A manager does two things with each CONFIG_DB entry. First it configures **Linux**, because the kernel must see the same VLANs, addresses and interfaces as the ASIC: protocols such as BGP, LLDP and ARP run on the CPU and use normal Linux netdevs. vlanmgrd runs commands like `bridge vlan add vid 100 dev Bridge self` and `ip link add link Bridge up name Vlan100 … type vlan id 100`. Then it publishes the entry for orchagent in **APPL_DB**.',
      'Managers must respect **dependencies**. A VLAN member can only be configured once the port exists and the VLAN exists. SONiC records readiness in STATE_DB: portsyncd writes `PORT_TABLE|Ethernet0` with `state` = `ok` when the netdev exists, vlanmgrd writes `VLAN_TABLE|Vlan100` `state` = `ok` after creating the VLAN. If a dependency is missing, the entry stays in the daemon\'s to-do map (`m_toSync`) and is retried on the next pass, instead of failing.',
      'The APPL_DB hand-off uses **ProducerStateTable** and **ConsumerStateTable** from swss-common. The producer never writes the real table entry. It writes the fields into a staging hash `_VLAN_TABLE:Vlan100`, adds the key to the set `VLAN_TABLE_KEY_SET` and PUBLISHes on `VLAN_TABLE_CHANNEL@0`. The consumer (orchagent) pops the set and copies the staged fields into `VLAN_TABLE:Vlan100` in one Lua script. Several updates to the same key before a pop collapse into one.',
      'Managers read CONFIG_DB with a **SubscriberStateTable**, which relies on Redis keyspace notifications. Every daemon is an event loop: `select()` over its subscriptions, collect changed keys into `m_toSync`, run `doTask()`, keep whatever could not be done yet.',
    ],
    terms: [
      { term: 'Manager daemon (*mgrd)', meaning: 'A swss daemon that turns CONFIG_DB entries into Linux configuration and APPL_DB entries.' },
      { term: 'Syncer (*syncd)', meaning: 'A daemon that mirrors kernel or protocol state into Redis (portsyncd, neighsyncd, fpmsyncd). Not to be confused with the syncd container.' },
      { term: 'netdev', meaning: 'A Linux network interface (Ethernet0, Vlan100, Bridge) visible to ip link.' },
      { term: 'Linux bridge "Bridge"', meaning: 'The VLAN-aware kernel bridge vlanmgrd creates; front-panel ports are enslaved to it for VLAN membership.' },
      { term: 'STATE_DB readiness', meaning: 'state=ok entries that tell other daemons an object exists and is usable.' },
      { term: 'm_toSync', meaning: 'A daemon\'s map of pending changes; entries that cannot be applied yet stay there for retry.' },
      { term: 'ProducerStateTable / ConsumerStateTable', meaning: 'swss-common classes implementing the APPL_DB channel: staged writes + key set + PUBLISH, popped atomically by a Lua script.' },
      { term: 'SubscriberStateTable', meaning: 'swss-common class that watches CONFIG_DB/STATE_DB keys through keyspace notifications.' },
      { term: 'Lua script (Redis)', meaning: 'A script Redis runs atomically on the server; no other command can interleave with it.' },
    ],
    lab: { id: 'm16-pubsub', caption: 'Choose a table and a sequence, then step one Redis command at a time. Watch the staging hash "_TABLE:key", the KEY_SET and the PUBLISH; then the consumer\'s SPOP, the copy into the real entry and the cleanup. Try "set, set → pop": two updates, one notification, one delivery.' },
    program: { note: 'A model of vlanmgrd\'s doVlanMemberTask: VLAN_MEMBER entries wait in a to-do list until STATE_DB shows the port and the VLAN ready. Step through the three time points and watch ntodo and the arrays change. The real code is C++ in cfgmgr/vlanmgr.cpp.', code: `#include <stdio.h>

// A model of how vlanmgrd handles VLAN_MEMBER entries (cfgmgr/vlanmgr.cpp,
// doVlanMemberTask). Entries wait in a to-do list (m_toSync) until STATE_DB
// says both the port and the VLAN are ready; then the daemon configures Linux,
// writes APPL_DB and removes the entry from the to-do list.
#define MAXT 4

// to-do list: VLAN id and port number of each pending VLAN_MEMBER entry
int todo_vlan[MAXT];
int todo_port[MAXT];
int ntodo = 0;

// STATE_DB readiness, as written by portsyncd (PORT_TABLE|EthernetN state=ok)
// and by vlanmgrd itself (VLAN_TABLE|VlanN state=ok)
int port_ok[8];          // index = Ethernet number / 4
int vlan_ok[5000];

void add_todo(int vlan, int port) {
    todo_vlan[ntodo] = vlan;
    todo_port[ntodo] = port;
    ntodo++;
    printf("  CONFIG_DB VLAN_MEMBER|Vlan%d|Ethernet%d -> to-do list (%d pending)\\n", vlan, port, ntodo);
}

// One run of doTask: try every pending entry once.
void do_vlan_member_task(void) {
    int k = 0;
    while (k < ntodo) {
        int v = todo_vlan[k], p = todo_port[k];
        if (!port_ok[p / 4] || !vlan_ok[v]) {
            printf("  Vlan%d|Ethernet%d not ready (port %s, vlan %s): keep it, retry later\\n",
                   v, p, port_ok[p / 4] ? "ok" : "missing", vlan_ok[v] ? "ok" : "missing");
            k++;                                 // like it++ : the entry stays
            continue;
        }
        printf("  bridge vlan add vid %d dev Ethernet%d ; APPL_DB VLAN_MEMBER_TABLE:Vlan%d:Ethernet%d\\n", v, p, v, p);
        for (int j = k; j + 1 < ntodo; j++) {     // like m_toSync.erase(it)
            todo_vlan[j] = todo_vlan[j + 1];
            todo_port[j] = todo_port[j + 1];
        }
        ntodo--;
    }
}

int main(void) {
    printf("t=1 config arrives before the VLAN exists:\\n");
    add_todo(100, 0);
    add_todo(100, 4);
    do_vlan_member_task();
    printf("t=2 vlanmgrd created Vlan100, portsyncd reports Ethernet0 ready:\\n");
    vlan_ok[100] = 1;
    port_ok[0] = 1;
    do_vlan_member_task();
    printf("t=3 Ethernet4 becomes ready:\\n");
    port_ok[1] = 1;
    do_vlan_member_task();
    printf("pending entries left: %d\\n", ntodo);
    return 0;
}` },
    internals: [
      'The heart of the member task in this tree (abridged C++ listing of `cfgmgr/vlanmgr.cpp`, not runnable here):\n```\nif (!isMemberStateOk(port_alias) || !isVlanStateOk(vlan_alias)) {\n    it++;          // leave it for the next doTask\n    continue;\n}\naddHostVlanMember(vlan_id, port_alias, tagging_mode);\nm_appVlanMemberTableProducer.set(key, kfvFieldsValues(t));\nm_stateVlanMemberTable.set(kfvKey(t), fvVector);   // state = ok\nit = consumer.m_toSync.erase(it);\n```\naddHostVlanMember runs `ip link set Ethernet0 master Bridge && bridge vlan del vid 1 dev Ethernet0 && bridge vlan add vid 100 dev Ethernet0`, plus `pvid untagged` for untagged members.',
      'The producer script (Lua embedded in `producerstatetable.cpp`, abridged listing):\n```\nlocal added = redis.call(\'SADD\', KEYS[2], ARGV[2])\nfor i = 0, #KEYS - 3 do\n    redis.call(\'HSET\', KEYS[3 + i], ARGV[3 + i * 2], ARGV[4 + i * 2])\nend\nif added > 0 then\n    redis.call(\'PUBLISH\', KEYS[1], ARGV[1])\nend\n```\nThe consumer script `consumer_state_table_pops.lua`: `SPOP` up to the batch size of keys; for each, if `SREM` from the DEL set returns 1 then DEL the real entry; HGETALL the staging hash, HSET each field into the real entry, DEL the staging hash. An empty staging hash is reported as a DEL operation.',
      'Why this design? A plain "write the table, then publish" would let a consumer read a half-written entry, and a burst of updates would wake the consumer once per update. With the key set, many changes to one key become one notification and the consumer always sees the latest complete set of fields. The price is that intermediate values are not visible: if a route flaps add/delete/add before the pop, orchagent sees only the final state.',
      'Kernel and hardware must agree. vlanmgrd sets up a VLAN-aware Linux bridge named "Bridge" at start-up (`ip link add Bridge up type bridge`, then `vlan_filtering 1`), and each VLAN gets a netdev `Vlan100` on it. On a hardware switch this kernel bridge mostly serves the CPU\'s own traffic (ARP, routing protocols on VLAN interfaces); the ASIC does the real forwarding. On SONiC VS the kernel bridge IS the data plane (lesson m16-vs).',
      'Syncers go the other way. portsyncd listens to netlink and writes `PORT_TABLE|Ethernet0` with `state` ok, `netdev_oper_status` and `admin_status` into STATE_DB; neighsyncd turns kernel ARP/ND entries into APPL_DB `NEIGH_TABLE:Ethernet4:10.0.0.2`; fpmsyncd receives routes from FRR\'s zebra over the FPM socket and writes `ROUTE_TABLE`.',
    ],
    experiments: [
      'In the program, make Ethernet4 ready at t=1 (set port_ok[1] = 1 before the first do_vlan_member_task). Which entries still wait, and why?',
      'Add a third entry for Vlan200 that never gets vlan_ok. Run: it stays in the to-do list forever, which on a real switch shows up as a CONFIG_DB entry with no APPL_DB counterpart.',
      'In the lab, run "set → del → pop". What does the consumer receive, and is the real table entry ever created?',
      'In the lab, compare the number of PUBLISH commands in "set → pop" and "set, set → pop".',
    ],
    debug: {
      brief: 'After a reboot, Ethernet0 joins VLAN 100 but Ethernet4 never does, although STATE_DB shows both ports ready and vlanmgrd keeps retrying. The readiness check looks like this.',
      code: `#include <stdio.h>

// vlanmgrd-style readiness check before adding a port to a VLAN.
// port_ok[] is indexed by port *slot* (Ethernet number / 4), as in the lesson program.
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
      hint: 'What index does member_ready use for Ethernet4, and what index did portsyncd\'s update use?',
      rootCause: 'port_ok[] is indexed by port slot (Ethernet number / 4), but member_ready indexes it with the Ethernet number itself. For Ethernet0 both are 0, so it works by luck; for Ethernet4 it reads port_ok[4], which is never set, so the member waits forever. In real SONiC code the same class of bug is mixing a port\'s name, alias and index.',
      fix: 'Use the same key in writer and reader: `port_ok[ethernet_number / 4]`, or better, key the state by the port name, as STATE_DB does (PORT_TABLE|Ethernet4).',
    },
    quiz: [
      { q: 'A ProducerStateTable writes VLAN_TABLE:Vlan100 three times before orchagent pops. How many PUBLISH messages are sent?', options: ['0', '1', '3', '6'], answer: 1, explain: 'PUBLISH happens only when SADD added the key (added > 0). The second and third writes find it already in the set.' },
      { q: 'Right after vlanmgrd calls producer set, which key does NOT exist yet?', options: ['VLAN_TABLE_KEY_SET', '_VLAN_TABLE:Vlan100', 'VLAN_TABLE:Vlan100', 'none, all exist'], answer: 2, explain: 'Only the consumer creates the real entry when it pops (unless an older version is already there).' },
      { q: 'In the lesson program, what is printed after "t=2 …"?', options: ['Both members are added', 'Ethernet0 is added, Ethernet4 keeps waiting (port missing, vlan ok)', 'Nothing', 'Both keep waiting'], answer: 1, explain: 'At t=2 Vlan100 and Ethernet0 are ready; Ethernet4 becomes ready only at t=3.' },
      { q: 'Why does vlanmgrd also configure the Linux kernel, not only APPL_DB?', options: ['The ASIC reads Linux tables', 'CPU-side protocols and tools (ARP, BGP, LLDP, ping) use Linux netdevs, which must match the hardware', 'Redis needs it', 'It does not'], answer: 1, explain: 'The CPU\'s view of interfaces and VLANs must match what the ASIC forwards, so control-plane software works.' },
    ],
    practical: { task: 'Name the Redis set a ProducerStateTable for ROUTE_TABLE adds keys to.', accept: ['route_table_key_set'], hint: 'Table name + a suffix (table.h: getKeySetName).', explain: 'ROUTE_TABLE_KEY_SET; the channel is ROUTE_TABLE_CHANNEL@0 and the staging hashes are _ROUTE_TABLE:<prefix>.' },
  }),

  L({
    id: 'm16-orchagent', title: 'orchagent', level: 'advanced',
    summary: 'orchagent pops APPL_DB tables, hands each entry to the Orch that owns it, resolves dependencies between objects and calls SAI through libsairedis, which turns every call into an ASIC_DB operation with a virtual object id.',
    prerequisites: ['m16-swss', 'm3-struct'],
    intro: [
      '**orchagent** (`src/sonic-swss/orchagent`) is the translator from application state to the hardware abstraction. It is split into **Orchs**, one per area: `PortsOrch` (ports, VLANs, LAGs), `IntfsOrch` (router interfaces), `NeighOrch` (neighbors and next hops), `RouteOrch`, `AclOrch`, `CoppOrch`, `SflowOrch`, `FdbOrch` and many more. `orchdaemon.cpp` creates them and tells each one which tables it consumes.',
      'Each Orch has one **Consumer** per table. When a table\'s channel fires, the Consumer pops the entries (ConsumerStateTable) into its `m_toSync` map. The main loop then calls the Orch\'s `doTask()`, which walks the map and, for every entry it can handle, calls SAI functions such as `sai_vlan_api->create_vlan(&oid, gSwitchId, 1, &attr)`. Entries it cannot handle yet stay in the map and are retried later.',
      'A **SAI attribute** is an (id, value) pair: `SAI_VLAN_ATTR_VLAN_ID = 100`, `SAI_VLAN_MEMBER_ATTR_BRIDGE_PORT_ID = <object id>`. Objects refer to each other by **object id**. To add a port to a VLAN, PortsOrch first creates a **bridge port** for the port (once), then a **VLAN member** whose attributes name the VLAN object and the bridge-port object. That is SAI\'s model of a switch, not SONiC\'s choice.',
      'In orchagent the SAI functions are provided by **libsairedis**, not by the vendor. sairedis checks the call against SAI metadata, invents a **virtual object id (VID)** for the new object and serializes the operation into Redis for syncd. The VID encodes the object type in its second byte: VLANs start with `0x26`, VLAN members with `0x27`, bridge ports with `0x3a`.',
      'Order and dependencies are orchagent\'s main difficulty. A route needs a next hop, a next hop needs a neighbor and a router interface, a VLAN member needs the VLAN and the port. orchdaemon gives tables priorities (VLAN_TABLE before VLAN_MEMBER_TABLE), and each Orch checks its dependencies and leaves entries in `m_toSync` until they are satisfied.',
    ],
    terms: [
      { term: 'Orch', meaning: 'An orchagent component responsible for one area (PortsOrch, RouteOrch …).' },
      { term: 'Consumer', meaning: 'An Orch\'s per-table reader; it pops entries into m_toSync.' },
      { term: 'doTask()', meaning: 'The Orch method that processes pending entries and calls SAI.' },
      { term: 'SAI attribute', meaning: 'An (attribute id, value) pair describing one property of a SAI object.' },
      { term: 'SAI object id', meaning: 'A 64-bit handle (sai_object_id_t) for an object such as a VLAN or a port.' },
      { term: 'Bridge port', meaning: 'SAI object that attaches a port or LAG to a bridge; VLAN members refer to bridge ports, not to ports.' },
      { term: 'libsairedis', meaning: 'The SAI implementation linked into orchagent; it writes operations to ASIC_DB instead of programming hardware.' },
      { term: 'VID', meaning: 'Virtual object id: allocated by sairedis, used everywhere above syncd.' },
      { term: 'Synchronous mode', meaning: 'sairedis waits for syncd\'s reply (via the GETRESPONSE table) before a create call returns, so errors reach orchagent.' },
    ],
    lab: { id: 'm16-trace', props: { scenario: 'member', scenarios: ['member', 'vlan', 'ip'] }, caption: 'Step the "Add VLAN member" scenario to the orchagent box: two SAI calls, a bridge port and a VLAN member, the second referring to the VIDs of the VLAN and the bridge port. Toggle untagged to see the extra PVID call. Then compare "Interface IP": a router interface and a route entry whose key is not an object id.' },
    program: { realOnly: true, note: 'A model of orchagent in plain C (structs, function pointers, 64-bit ids), so it runs in Real mode. A table of Orchs maps APPL_DB table names to handlers; the member entry arrives before its VLAN and is kept for the next pass; alloc_vid builds VIDs with the object type in bits 55..48. Step into do_vlan_member on both passes.', code: `#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include <inttypes.h>

/*
 * A model of orchagent (not runnable SONiC code): a Consumer pops APPL_DB
 * entries, the Orch that owns the table turns each one into "SAI create"
 * calls, and a sairedis-style allocator hands out virtual object ids (VIDs)
 * with the object type in bits 55..48 (lib/VirtualObjectIdManager.cpp).
 */

enum { SAI_OBJECT_TYPE_VLAN = 38, SAI_OBJECT_TYPE_VLAN_MEMBER = 39, SAI_OBJECT_TYPE_BRIDGE_PORT = 58 };

typedef uint64_t sai_object_id_t;
static uint64_t vid_counter = 0x23;              /* like INCR VIDCOUNTER in ASIC_DB (example start) */

static sai_object_id_t alloc_vid(int type) {
    vid_counter++;
    return ((uint64_t)type << 48) | vid_counter;  /* switch index 0, global context 0 */
}

struct attr { const char *id; char value[40]; };

/* "libsairedis": would serialize into ASIC_DB; here it just prints */
static sai_object_id_t sai_create(int type, const char *type_name, const struct attr *a, int n) {
    sai_object_id_t vid = alloc_vid(type);
    printf("  create %s -> ASIC_STATE:SAI_OBJECT_TYPE_%s:oid:0x%" PRIx64 "\\n", type_name, type_name, vid);
    for (int i = 0; i < n; i++) {
        printf("      %s = %s\\n", a[i].id, a[i].value);
    }
    return vid;
}

/* state PortsOrch keeps: VLAN id -> VLAN VID, port -> bridge-port VID */
static sai_object_id_t vlan_oid[4096];
static sai_object_id_t bridge_port_oid[8];      /* index = EthernetN / 4 */
static const sai_object_id_t port_oid[8] = { 0x1000000000100, 0x1000000000104 };   /* example port VIDs */

struct entry { const char *table; const char *key; const char *field; const char *value; };

static int do_vlan(const struct entry *e) {
    int vid;
    if (sscanf(e->key, "Vlan%d", &vid) != 1) return -1;
    struct attr a[1] = { { "SAI_VLAN_ATTR_VLAN_ID", "" } };
    snprintf(a[0].value, sizeof a[0].value, "%d", vid);
    vlan_oid[vid] = sai_create(SAI_OBJECT_TYPE_VLAN, "VLAN", a, 1);
    return 0;
}

static int do_vlan_member(const struct entry *e) {
    int vid, eth;
    if (sscanf(e->key, "Vlan%d:Ethernet%d", &vid, &eth) != 2) return -1;
    if (vlan_oid[vid] == 0) {
        printf("  Vlan%d does not exist yet: keep the entry in m_toSync\\n", vid);
        return 1;                                   /* retry later */
    }
    int p = eth / 4;
    if (bridge_port_oid[p] == 0) {                  /* addBridgePort(), once per port */
        struct attr b[4] = { { "SAI_BRIDGE_PORT_ATTR_TYPE", "SAI_BRIDGE_PORT_TYPE_PORT" }, { "SAI_BRIDGE_PORT_ATTR_PORT_ID", "" },
                             { "SAI_BRIDGE_PORT_ATTR_ADMIN_STATE", "true" }, { "SAI_BRIDGE_PORT_ATTR_FDB_LEARNING_MODE", "SAI_BRIDGE_PORT_FDB_LEARNING_MODE_HW" } };
        snprintf(b[1].value, sizeof b[1].value, "oid:0x%" PRIx64, port_oid[p]);
        bridge_port_oid[p] = sai_create(SAI_OBJECT_TYPE_BRIDGE_PORT, "BRIDGE_PORT", b, 4);
    }
    struct attr m[3] = { { "SAI_VLAN_MEMBER_ATTR_VLAN_ID", "" }, { "SAI_VLAN_MEMBER_ATTR_BRIDGE_PORT_ID", "" },
                         { "SAI_VLAN_MEMBER_ATTR_VLAN_TAGGING_MODE", "" } };
    snprintf(m[0].value, sizeof m[0].value, "oid:0x%" PRIx64, vlan_oid[vid]);
    snprintf(m[1].value, sizeof m[1].value, "oid:0x%" PRIx64, bridge_port_oid[p]);
    snprintf(m[2].value, sizeof m[2].value, "%s", strcmp(e->value, "tagged") == 0 ? "SAI_VLAN_TAGGING_MODE_TAGGED" : "SAI_VLAN_TAGGING_MODE_UNTAGGED");
    sai_create(SAI_OBJECT_TYPE_VLAN_MEMBER, "VLAN_MEMBER", m, 3);
    return 0;
}

/* Orch table: which handler owns which APPL_DB table */
struct orch { const char *table; int (*do_task)(const struct entry *); };
static const struct orch orchs[] = { { "VLAN_TABLE", do_vlan }, { "VLAN_MEMBER_TABLE", do_vlan_member } };

int main(void) {
    /* what Consumer::pops() returned, in arrival order (the member came first!) */
    struct entry to_sync[] = {
        { "VLAN_MEMBER_TABLE", "Vlan100:Ethernet0", "tagging_mode", "tagged" },
        { "VLAN_TABLE", "Vlan100", "admin_status", "up" },
    };
    int pending = 2;
    for (int pass = 1; pending > 0 && pass <= 3; pass++) {
        printf("doTask pass %d\\n", pass);
        for (int i = 0; i < 2; i++) {
            if (to_sync[i].table == NULL) continue;            /* already done */
            for (size_t o = 0; o < sizeof orchs / sizeof orchs[0]; o++) {
                if (strcmp(orchs[o].table, to_sync[i].table) != 0) continue;
                printf(" %s:%s\\n", to_sync[i].table, to_sync[i].key);
                if (orchs[o].do_task(&to_sync[i]) == 0) {      /* success: erase from m_toSync */
                    to_sync[i].table = NULL;
                    pending--;
                }
                break;
            }
        }
    }
    printf("Vlan100 VID 0x%" PRIx64 ": bits 55..48 = %" PRIu64 " = SAI_OBJECT_TYPE_VLAN\\n", vlan_oid[100], (vlan_oid[100] >> 48) & 0xff);
    return 0;
}` },
    internals: [
      'PortsOrch::addVlanMember from this tree, abridged (C++ listing, not runnable here):\n```\nattr.id = SAI_VLAN_MEMBER_ATTR_VLAN_ID;\nattr.value.oid = vlan.m_vlan_info.vlan_oid;\n…\nattr.id = SAI_VLAN_MEMBER_ATTR_BRIDGE_PORT_ID;\nattr.value.oid = port.m_bridge_port_id;\n…\nattr.id = SAI_VLAN_MEMBER_ATTR_VLAN_TAGGING_MODE;\n…\nsai_vlan_api->create_vlan_member(&vlan_member_id, gSwitchId,\n                                 (uint32_t)attrs.size(), attrs.data());\n```\nFor untagged members it also calls `setPortPvid(port, vlan_id)` so untagged ingress frames land in this VLAN.',
      'addBridgePort sets `SAI_BRIDGE_PORT_ATTR_TYPE = SAI_BRIDGE_PORT_TYPE_PORT`, `SAI_BRIDGE_PORT_ATTR_PORT_ID = port.m_port_id`, `SAI_BRIDGE_PORT_ATTR_ADMIN_STATE = true` and `SAI_BRIDGE_PORT_ATTR_FDB_LEARNING_MODE = port.m_learn_mode` (default `SAI_BRIDGE_PORT_FDB_LEARNING_MODE_HW` in `port.h`). It refuses ports that already have a router interface: a port is either switched or routed.',
      'The VID layout, from the comment in `sonic-sairedis/lib/VirtualObjectIdManager.cpp`: bits 63..56 switch index, 55..48 SAI object type, 47..40 global context, bit 39 "extensions" flag, bits 38..0 object index. The index comes from `INCR VIDCOUNTER` in ASIC_DB (RedisVidIndexGenerator). Because the type is inside the id, any component can tell what an id refers to without a lookup (`saiObjectTypeQuery`).',
      'How sairedis talks to syncd: the operation (key, attributes, op such as "create") is pushed to the list `ASIC_STATE_KEY_VALUE_OP_QUEUE` and announced on a channel; syncd pops it with `consumer_table_pops.lua`, which also writes the `ASIC_STATE:…` hash you see in ASIC_DB. In synchronous mode orchagent then waits for syncd\'s status in the GETRESPONSE table, so a failing vendor call is reported back to the Orch (`handleSaiCreateStatus`). `dockers/docker-orchagent/orchagent.sh` also supports a ZMQ channel (`-z zmq_sync`), used for example on smart-switch DPUs.',
      'Routes are created in bulk: RouteOrch collects many route entries and sends them with the SAI bulk API, which sairedis serializes as one "bulkcreate" operation. With hundreds of thousands of BGP routes this is what makes convergence time acceptable.',
    ],
    experiments: [
      'Swap the order of the two entries in to_sync so the VLAN comes first. How many passes are needed now?',
      'Add a second member entry for Vlan100:Ethernet4 with tagging_mode untagged. Is a second bridge port created? Is the first reused when you add Vlan200:Ethernet0?',
      'Decode the printed VIDs by hand: which byte tells you the object type? Compare with the OID decoder in the m16-redis lab.',
      'In the lab, step "Interface IP": which SAI call has no "new VID", and why?',
    ],
    debug: {
      code: `#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include <inttypes.h>

/*
 * A model of orchagent (not runnable SONiC code): a Consumer pops APPL_DB
 * entries, the Orch that owns the table turns each one into "SAI create"
 * calls, and a sairedis-style allocator hands out virtual object ids (VIDs)
 * with the object type in bits 55..48 (lib/VirtualObjectIdManager.cpp).
 */

enum { SAI_OBJECT_TYPE_VLAN = 38, SAI_OBJECT_TYPE_VLAN_MEMBER = 39, SAI_OBJECT_TYPE_BRIDGE_PORT = 58 };

typedef uint64_t sai_object_id_t;
static uint64_t vid_counter = 0x23;              /* like INCR VIDCOUNTER in ASIC_DB (example start) */

static sai_object_id_t alloc_vid(int type) {
    vid_counter++;
    return ((uint64_t)type << 48) | vid_counter;  /* switch index 0, global context 0 */
}

struct attr { const char *id; char value[40]; };

/* "libsairedis": would serialize into ASIC_DB; here it just prints */
static sai_object_id_t sai_create(int type, const char *type_name, const struct attr *a, int n) {
    sai_object_id_t vid = alloc_vid(type);
    printf("  create %s -> ASIC_STATE:SAI_OBJECT_TYPE_%s:oid:0x%" PRIx64 "\\n", type_name, type_name, vid);
    for (int i = 0; i < n; i++) {
        printf("      %s = %s\\n", a[i].id, a[i].value);
    }
    return vid;
}

/* state PortsOrch keeps: VLAN id -> VLAN VID, port -> bridge-port VID */
static sai_object_id_t vlan_oid[4096];
static sai_object_id_t bridge_port_oid[8];      /* index = EthernetN / 4 */
static const sai_object_id_t port_oid[8] = { 0x1000000000100, 0x1000000000104 };   /* example port VIDs */

struct entry { const char *table; const char *key; const char *field; const char *value; };

static int do_vlan(const struct entry *e) {
    int vid;
    if (sscanf(e->key, "Vlan%d", &vid) != 1) return -1;
    struct attr a[1] = { { "SAI_VLAN_ATTR_VLAN_ID", "" } };
    snprintf(a[0].value, sizeof a[0].value, "%d", vid);
    vlan_oid[vid] = sai_create(SAI_OBJECT_TYPE_VLAN, "VLAN", a, 1);
    return 0;
}

static int do_vlan_member(const struct entry *e) {
    int vid, eth;
    if (sscanf(e->key, "Vlan%d:Ethernet%d", &vid, &eth) != 2) return -1;
    if (vlan_oid[vid] == 0) {
        printf("  Vlan%d does not exist yet\\n", vid);
        return 0;
    }
    int p = eth / 4;
    if (bridge_port_oid[p] == 0) {                  /* addBridgePort(), once per port */
        struct attr b[4] = { { "SAI_BRIDGE_PORT_ATTR_TYPE", "SAI_BRIDGE_PORT_TYPE_PORT" }, { "SAI_BRIDGE_PORT_ATTR_PORT_ID", "" },
                             { "SAI_BRIDGE_PORT_ATTR_ADMIN_STATE", "true" }, { "SAI_BRIDGE_PORT_ATTR_FDB_LEARNING_MODE", "SAI_BRIDGE_PORT_FDB_LEARNING_MODE_HW" } };
        snprintf(b[1].value, sizeof b[1].value, "oid:0x%" PRIx64, port_oid[p]);
        bridge_port_oid[p] = sai_create(SAI_OBJECT_TYPE_BRIDGE_PORT, "BRIDGE_PORT", b, 4);
    }
    struct attr m[3] = { { "SAI_VLAN_MEMBER_ATTR_VLAN_ID", "" }, { "SAI_VLAN_MEMBER_ATTR_BRIDGE_PORT_ID", "" },
                         { "SAI_VLAN_MEMBER_ATTR_VLAN_TAGGING_MODE", "" } };
    snprintf(m[0].value, sizeof m[0].value, "oid:0x%" PRIx64, vlan_oid[vid]);
    snprintf(m[1].value, sizeof m[1].value, "oid:0x%" PRIx64, bridge_port_oid[p]);
    snprintf(m[2].value, sizeof m[2].value, "%s", strcmp(e->value, "tagged") == 0 ? "SAI_VLAN_TAGGING_MODE_TAGGED" : "SAI_VLAN_TAGGING_MODE_UNTAGGED");
    sai_create(SAI_OBJECT_TYPE_VLAN_MEMBER, "VLAN_MEMBER", m, 3);
    return 0;
}

/* Orch table: which handler owns which APPL_DB table */
struct orch { const char *table; int (*do_task)(const struct entry *); };
static const struct orch orchs[] = { { "VLAN_TABLE", do_vlan }, { "VLAN_MEMBER_TABLE", do_vlan_member } };

int main(void) {
    /* what Consumer::pops() returned, in arrival order (the member came first!) */
    struct entry to_sync[] = {
        { "VLAN_MEMBER_TABLE", "Vlan100:Ethernet0", "tagging_mode", "tagged" },
        { "VLAN_TABLE", "Vlan100", "admin_status", "up" },
    };
    int pending = 2;
    for (int pass = 1; pending > 0 && pass <= 3; pass++) {
        printf("doTask pass %d\\n", pass);
        for (int i = 0; i < 2; i++) {
            if (to_sync[i].table == NULL) continue;            /* already done */
            for (size_t o = 0; o < sizeof orchs / sizeof orchs[0]; o++) {
                if (strcmp(orchs[o].table, to_sync[i].table) != 0) continue;
                printf(" %s:%s\\n", to_sync[i].table, to_sync[i].key);
                if (orchs[o].do_task(&to_sync[i]) == 0) {      /* success: erase from m_toSync */
                    to_sync[i].table = NULL;
                    pending--;
                }
                break;
            }
        }
    }
    printf("Vlan100 VID 0x%" PRIx64 ": bits 55..48 = %" PRIu64 " = SAI_OBJECT_TYPE_VLAN\\n", vlan_oid[100], (vlan_oid[100] >> 48) & 0xff);
    return 0;
}`,
      realOnly: true,
      brief: 'In this version of the model the VLAN member is never created, although the VLAN is. Run it and read the output: what happened to the member entry on pass 1?',
      hint: 'What does do_vlan_member return when the VLAN does not exist yet, and what does the main loop do with that return value?',
      rootCause: 'The not-ready branch returns 0, which the loop treats as success: it erases the entry (table = NULL, pending--). With pending at 0 there is no pass 2, and the member is lost for good. In orchagent the equivalent bug is calling `it = consumer.m_toSync.erase(it)` on a dependency failure instead of `it++`.',
      fix: 'Return a "retry" value (1 in the lesson program) when a dependency is missing, and erase only on success or on a permanent error. Then pass 2 creates the bridge port and the member.',
    },
    quiz: [
      { q: 'Which two SAI objects does PortsOrch create when Ethernet0 first joins a VLAN?', options: ['VLAN and ROUTE_ENTRY', 'BRIDGE_PORT and VLAN_MEMBER', 'HOSTIF and PORT', 'ROUTER_INTERFACE and NEXT_HOP'], answer: 1, explain: 'addBridgePort (once per port), then addVlanMember referring to the bridge port.' },
      { q: 'A VID is 0x3a000000000025. Its object type is…', options: ['VLAN (0x26)', 'VLAN_MEMBER (0x27)', 'BRIDGE_PORT (0x3a = 58)', 'PORT (0x01)'], answer: 2, explain: 'Bits 55..48 = 0x3a = 58 = SAI_OBJECT_TYPE_BRIDGE_PORT.' },
      { q: 'In the lesson program, which line is printed first in "doTask pass 1"?', options: [' VLAN_TABLE:Vlan100', ' VLAN_MEMBER_TABLE:Vlan100:Ethernet0', '  create VLAN …', 'doTask pass 2'], answer: 1, explain: 'to_sync[0] is the member entry, which arrived first; it is tried, cannot be done, and kept.' },
      { q: 'orchagent calls create_vlan(). What does that function do inside orchagent\'s process?', options: ['Writes ASIC registers', 'Calls the Broadcom SDK', 'Allocates a VID and sends the operation to syncd through Redis', 'Configures the Linux bridge'], answer: 2, explain: 'orchagent links libsairedis; only syncd links the vendor SAI.' },
    ],
    practical: { task: 'What SAI attribute does PortsOrch set on a port for an untagged VLAN member, so untagged frames are classified into that VLAN?', accept: ['sai_port_attr_port_vlan_id', 'port_vlan_id', 'pvid'], hint: 'setPortPvid().', explain: 'SAI_PORT_ATTR_PORT_VLAN_ID, the port VLAN id (PVID).' },
  }),

  L({
    id: 'm16-syncd', title: 'syncd, SAI Redis and vendor SAI', level: 'advanced',
    summary: 'syncd consumes ASIC_DB operations, translates virtual ids into the vendor\'s real ids, calls the vendor SAI, records the id maps, and sends events and counters back up.',
    prerequisites: ['m16-orchagent', 'm1-bitmask'],
    intro: [
      '**syncd** (`src/sonic-sairedis/syncd`) is the only process that loads the **vendor SAI** library (`libsai.so` from Broadcom, Marvell, NVIDIA …). It runs in the `syncd` container, whose image is built per platform (`platform/<vendor>/docker-syncd-*`). At start it calls `sai_api_initialize`, creates the switch object and discovers the objects the ASIC already has (ports, queues, the CPU port, the default VLAN and VRF).',
      'For each operation that orchagent sent, syncd has a problem: the operation names objects by **VID**, but the vendor library only knows its own **RID**s (real ids). syncd keeps two hashes in ASIC_DB, **VIDTORID** and **RIDTOVID**. Before calling the vendor, it rewrites every object id in the key and in the attribute values from VID to RID (`translateVidToRid`). After a successful create, it stores the new pair (`insertRidAndVid`).',
      'Why not let orchagent use real ids directly? Because the VID layer makes orchagent independent of the hardware\'s timing and numbering: sairedis can hand out an id immediately, a crashed syncd can be restarted and **reconcile** its view against ASIC_DB, and warm restart can compare the old and new set of objects without caring which RIDs the vendor chose this time.',
      'syncd also works in the other direction. The vendor SAI calls back with **notifications**: port operational state changes, FDB (MAC) learn and age events, switch shutdown requests. syncd turns them into messages on the NOTIFICATIONS channel for orchagent. And it runs **flex counter** threads that poll SAI statistics (port, queue, ACL counters) and write them to COUNTERS_DB.',
      'In SONiC VS, syncd loads **libsaivs** (`src/sonic-sairedis/vslib`) instead of a vendor library: a software SAI that keeps the objects in memory and connects tap interfaces to the outside, so the whole stack above can be tested without an ASIC.',
    ],
    terms: [
      { term: 'Vendor SAI', meaning: 'The vendor\'s implementation of the SAI API (libsai.so), loaded only by syncd.' },
      { term: 'RID', meaning: 'Real object id: the handle returned by the vendor SAI; its format is vendor-defined.' },
      { term: 'VIDTORID / RIDTOVID', meaning: 'ASIC_DB hashes in which syncd stores the id mapping in both directions.' },
      { term: 'translateVidToRid', meaning: 'syncd function that rewrites object ids in keys and attributes before a vendor call.' },
      { term: 'Notification', meaning: 'An asynchronous event from the ASIC (port state, FDB learn) delivered by the vendor SAI to syncd and forwarded to orchagent.' },
      { term: 'Flex counter', meaning: 'syncd threads that poll SAI stats at configured intervals into COUNTERS_DB.' },
      { term: 'GETRESPONSE', meaning: 'The table syncd uses to return the status of an operation to sairedis in synchronous mode.' },
      { term: 'libsaivs', meaning: 'The virtual-switch SAI used by SONiC VS (sonic-sairedis/vslib).' },
      { term: 'Reconciliation', meaning: 'After a restart, comparing the desired objects (ASIC_DB) with the existing ones and applying only the differences.' },
    ],
    lab: { id: 'm16-redisdb', props: { db: 'ASIC_DB' }, caption: 'Open ASIC_DB, click the VLAN entry and the VIDTORID hash, and decode the VIDs in the OID decoder: switch index, object type, context, index. The RIDs are shown as placeholders on purpose: their format belongs to the vendor.' },
    program: { realOnly: true, note: 'A model of syncd\'s create path in C (64-bit ids need Real mode). A toy "vendor SAI" hands out its own ids and refuses references to ids it does not know. Step into process_create for the VLAN member and watch both attribute VIDs being translated before the vendor call.', code: `#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include <inttypes.h>

/*
 * A model of syncd (not runnable SONiC code). orchagent only knows virtual
 * ids (VIDs). syncd keeps two maps, VIDTORID and RIDTOVID (hashes in ASIC_DB),
 * translates every VID in an operation into the real id (RID) that the vendor
 * SAI returned when the object was created, and calls the vendor library.
 */

typedef uint64_t oid_t;
#define MAXMAP 16
static oid_t map_vid[MAXMAP], map_rid[MAXMAP];
static int nmap = 0;

static oid_t vid_to_rid(oid_t vid) {
    for (int i = 0; i < nmap; i++) {
        if (map_vid[i] == vid) return map_rid[i];
    }
    return 0;                                     /* unknown VID */
}
static void insert_rid_and_vid(oid_t rid, oid_t vid) {
    map_vid[nmap] = vid;
    map_rid[nmap] = rid;
    nmap++;
    printf("    HSET VIDTORID oid:0x%" PRIx64 " oid:0x%" PRIx64 "\\n", vid, rid);
}

/* "vendor SAI": hands out its own ids (here: a made-up format) and checks references */
static oid_t vendor_next = 0x1000;
static oid_t vendor_objects[MAXMAP];
static int nvendor = 0;
static int vendor_knows(oid_t rid) {
    for (int i = 0; i < nvendor; i++) if (vendor_objects[i] == rid) return 1;
    return 0;
}
static int vendor_create(const char *type, const oid_t *refs, int nrefs, oid_t *rid_out) {
    for (int i = 0; i < nrefs; i++) {
        if (!vendor_knows(refs[i])) {
            printf("    vendor SAI: %s refers to unknown object 0x%" PRIx64 " -> SAI_STATUS_INVALID_OBJECT_ID\\n", type, refs[i]);
            return -1;
        }
    }
    *rid_out = vendor_next++;
    vendor_objects[nvendor++] = *rid_out;
    printf("    vendor SAI: created %s, RID 0x%" PRIx64 "\\n", type, *rid_out);
    return 0;
}

/* one operation popped from ASIC_STATE_KEY_VALUE_OP_QUEUE */
static void process_create(const char *type, oid_t vid, const oid_t *ref_vids, int nrefs) {
    printf("create %s oid:0x%" PRIx64 " (type byte 0x%02" PRIx64 ")\\n", type, vid, (vid >> 48) & 0xff);
    oid_t ref_rids[4];
    for (int i = 0; i < nrefs; i++) {
        ref_rids[i] = vid_to_rid(ref_vids[i]);    /* translateVidToRid on attribute values */
        printf("    translate attr VID 0x%" PRIx64 " -> RID 0x%" PRIx64 "\\n", ref_vids[i], ref_rids[i]);
    }
    oid_t rid;
    if (vendor_create(type, ref_rids, nrefs, &rid) == 0) {
        insert_rid_and_vid(rid, vid);
    }
}

int main(void) {
    /* objects that already exist after switch init (example ids) */
    oid_t port_vid = 0x1000000000100;
    oid_t port_rid;
    vendor_create("PORT", NULL, 0, &port_rid);
    insert_rid_and_vid(port_rid, port_vid);

    oid_t vlan_vid = 0x26000000000024, bport_vid = 0x3a000000000025, member_vid = 0x27000000000026;
    process_create("VLAN", vlan_vid, NULL, 0);
    oid_t bport_refs[1] = { port_vid };
    process_create("BRIDGE_PORT", bport_vid, bport_refs, 1);
    oid_t member_refs[2] = { vlan_vid, bport_vid };
    process_create("VLAN_MEMBER", member_vid, member_refs, 2);
    printf("%d VID<->RID pairs stored\\n", nmap);
    return 0;
}` },
    internals: [
      'The create path in this tree, abridged from `syncd/Syncd.cpp` (C++ listing, not runnable here), inside `processOidCreate(objectType, strObjectId, attr_count, attr_list)`:\n```\nsai_object_id_t switchRid = m_translator->translateVidToRid(switchVid);\nstatus = m_vendorSai->create(objectType, &objectRid, switchRid, attr_count, attr_list);\nif (status == SAI_STATUS_SUCCESS)\n    m_translator->insertRidAndVid(objectRid, objectVid);\n```\nAttribute lists were already translated with `m_translator->translateVidToRid(objectType, attr_count, attr_list)`.',
      'Entry objects (routes, neighbors, FDB entries) have no id of their own: their key is a structure that contains ids (`vr_id`, `rif_id`, `switch_id`). syncd translates those fields inside the structure (`entries[it].vr_id = m_translator->translateVidToRid(entries[it].vr_id)`) before calling the vendor\'s bulk or single create.',
      'Where the operations come from: sairedis pushed them to `ASIC_STATE_KEY_VALUE_OP_QUEUE`; syncd\'s pop script (`consumer_table_pops.lua`) returns (key, op, attributes) and writes the ASIC_STATE hash. Note the subtle consequence: an ASIC_STATE entry appears in Redis when syncd pops the operation, before the vendor call has finished, and in asynchronous mode even if it later fails. syslog of syncd is where vendor errors show up.',
      'Initialization and views: on a cold start syncd creates the switch and discovers existing objects, assigning VIDs to them. On a warm start it reads VIDTORID/RIDTOVID back and uses an "INIT_VIEW" / "APPLY_VIEW" exchange (constants in `lib/sairediscommon.h`) so orchagent can replay its desired state into a temporary view; syncd then computes the minimal set of vendor calls that turns the current ASIC state into the new view (`ComparisonLogic.cpp`).',
      'The SAI version matters at this boundary. This tree carries SAI 1.16.1 headers (`SAI/inc/saiversion.h`), and syncd checks attribute support by querying the vendor (capability queries) because not every vendor implements every attribute. Unsupported attributes fail with a status code that propagates back to orchagent in synchronous mode.',
    ],
    experiments: [
      'In the program, create the VLAN_MEMBER before the BRIDGE_PORT (swap the two process_create calls). What does the vendor SAI report?',
      'Print vid_to_rid(0x26000000000024) at the end of main. Then call it with an id that was never created: what do you get, and how should real code treat that?',
      'Change the toy vendor to hand out ids starting at 0x2000. Do the VIDs change? Why is that the whole point?',
      'In the lab, decode oid:0x21000000000000. Which object is the "switch_id" in every route key?',
    ],
    debug: {
      code: `#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include <inttypes.h>

/*
 * A model of syncd (not runnable SONiC code). orchagent only knows virtual
 * ids (VIDs). syncd keeps two maps, VIDTORID and RIDTOVID (hashes in ASIC_DB),
 * translates every VID in an operation into the real id (RID) that the vendor
 * SAI returned when the object was created, and calls the vendor library.
 */

typedef uint64_t oid_t;
#define MAXMAP 16
static oid_t map_vid[MAXMAP], map_rid[MAXMAP];
static int nmap = 0;

static oid_t vid_to_rid(oid_t vid) {
    for (int i = 0; i < nmap; i++) {
        if (map_vid[i] == vid) return map_rid[i];
    }
    return 0;                                     /* unknown VID */
}
static void insert_rid_and_vid(oid_t rid, oid_t vid) {
    map_vid[nmap] = vid;
    map_rid[nmap] = rid;
    nmap++;
    printf("    HSET VIDTORID oid:0x%" PRIx64 " oid:0x%" PRIx64 "\\n", vid, rid);
}

/* "vendor SAI": hands out its own ids (here: a made-up format) and checks references */
static oid_t vendor_next = 0x1000;
static oid_t vendor_objects[MAXMAP];
static int nvendor = 0;
static int vendor_knows(oid_t rid) {
    for (int i = 0; i < nvendor; i++) if (vendor_objects[i] == rid) return 1;
    return 0;
}
static int vendor_create(const char *type, const oid_t *refs, int nrefs, oid_t *rid_out) {
    for (int i = 0; i < nrefs; i++) {
        if (!vendor_knows(refs[i])) {
            printf("    vendor SAI: %s refers to unknown object 0x%" PRIx64 " -> SAI_STATUS_INVALID_OBJECT_ID\\n", type, refs[i]);
            return -1;
        }
    }
    *rid_out = vendor_next++;
    vendor_objects[nvendor++] = *rid_out;
    printf("    vendor SAI: created %s, RID 0x%" PRIx64 "\\n", type, *rid_out);
    return 0;
}

/* one operation popped from ASIC_STATE_KEY_VALUE_OP_QUEUE */
static void process_create(const char *type, oid_t vid, const oid_t *ref_vids, int nrefs) {
    printf("create %s oid:0x%" PRIx64 " (type byte 0x%02" PRIx64 ")\\n", type, vid, (vid >> 48) & 0xff);
    oid_t ref_rids[4];
    for (int i = 0; i < nrefs; i++) {
        ref_rids[i] = ref_vids[i];
        printf("    translate attr VID 0x%" PRIx64 " -> RID 0x%" PRIx64 "\\n", ref_vids[i], ref_rids[i]);
    }
    oid_t rid;
    if (vendor_create(type, ref_rids, nrefs, &rid) == 0) {
        insert_rid_and_vid(rid, vid);
    }
}

int main(void) {
    /* objects that already exist after switch init (example ids) */
    oid_t port_vid = 0x1000000000100;
    oid_t port_rid;
    vendor_create("PORT", NULL, 0, &port_rid);
    insert_rid_and_vid(port_rid, port_vid);

    oid_t vlan_vid = 0x26000000000024, bport_vid = 0x3a000000000025, member_vid = 0x27000000000026;
    process_create("VLAN", vlan_vid, NULL, 0);
    oid_t bport_refs[1] = { port_vid };
    process_create("BRIDGE_PORT", bport_vid, bport_refs, 1);
    oid_t member_refs[2] = { vlan_vid, bport_vid };
    process_create("VLAN_MEMBER", member_vid, member_refs, 2);
    printf("%d VID<->RID pairs stored\\n", nmap);
    return 0;
}`,
      realOnly: true,
      brief: 'In this variant the VLAN is created, but the bridge port and the VLAN member fail in the vendor SAI with SAI_STATUS_INVALID_OBJECT_ID. Compile it with warnings on and run it.',
      hint: 'Read gcc\'s warning first. Which ids does the vendor receive in the attributes?',
      rootCause: 'The attribute ids are copied unchanged (`ref_rids[i] = ref_vids[i]`), so the vendor receives VIDs it has never issued. gcc even warns that vid_to_rid is defined but not used. Objects without references (the VLAN) still work, which makes this kind of bug look intermittent.',
      fix: 'Translate every object id in keys and attribute values: `ref_rids[i] = vid_to_rid(ref_vids[i]);`, and treat an unknown VID as an error before calling the vendor.',
    },
    quiz: [
      { q: 'Which process knows both the VID and the RID of an object?', options: ['orchagent', 'syncd', 'vlanmgrd', 'the CLI'], answer: 1, explain: 'Only syncd sees vendor RIDs; it stores the mapping in VIDTORID and RIDTOVID.' },
      { q: 'In the lesson program, how many VID↔RID pairs are stored at the end?', options: ['3', '4', '5', '1'], answer: 1, explain: 'PORT, VLAN, BRIDGE_PORT and VLAN_MEMBER.' },
      { q: 'A port goes down on the ASIC. How does orchagent learn it?', options: ['It polls ASIC_DB', 'The vendor SAI notifies syncd, which forwards a port-state notification to orchagent', 'portsyncd reads the PHY', 'It does not'], answer: 1, explain: 'Asynchronous notifications travel up: vendor SAI → syncd → NOTIFICATIONS channel → orchagent (PortsOrch), which updates STATE_DB/APPL_DB and the host interface.' },
      { q: 'Which library does syncd load on SONiC VS?', options: ['libsairedis', 'libsaivs (vslib)', 'the Broadcom SDK', 'none'], answer: 1, explain: 'vslib implements SAI in software for the virtual switch.' },
    ],
    practical: { task: 'Name the ASIC_DB hash that maps virtual ids to real ids.', accept: ['vidtorid'], hint: 'There are two maps; one per direction.', explain: 'VIDTORID (and RIDTOVID for the reverse direction), defined in syncd/RedisClient.cpp.' },
  }),

  L({
    id: 'm16-sdk', title: 'SDK, kernel drivers and host interfaces', level: 'advanced',
    summary: 'Below the vendor SAI: the SDK that knows the chip, the kernel modules that map it, and the host interfaces that let CPU software send and receive packets through the ASIC.',
    prerequisites: ['m16-syncd', 'm7-queue'],
    intro: [
      'The vendor SAI is a thin layer over the vendor\'s **SDK**, a large library that knows the ASIC\'s registers and tables: how to encode a VLAN, a route or a TCAM entry for that particular chip. The SDK runs mostly in **user space** inside syncd. It reaches the hardware through **kernel modules** that map the chip\'s PCIe memory and set up DMA.',
      'Broadcom\'s packaging in this tree shows the typical set (`platform/broadcom/saibcm-modules/debian/opennsl-modules.init`, loaded at boot): `linux-kernel-bde` (finds the PCIe device, provides DMA memory), `linux-user-bde` (lets the user-space SDK access it), `linux-bcm-knet` (creates network interfaces and moves packets between ASIC and Linux), `linux-knet-cb`, and `psample` for sampled packets. Newer chips use the `linux_ngbde` / `linux_ngknet` variants. Other vendors (Marvell, NVIDIA) have their own drivers with the same jobs.',
      'The CPU must send and receive real packets: BGP sessions, LLDP frames, ARP replies. The ASIC delivers those to the CPU through a **CPU port**: the packet is DMA-written into host memory with metadata such as the ingress port and the **trap** reason. The driver turns it into a Linux packet (skb) on the right **netdev**, and Linux handles it like any NIC packet. Outgoing packets take the reverse path.',
      'Which netdev? orchagent creates a SAI **host interface** for every front-panel port: `SAI_HOSTIF_ATTR_TYPE = NETDEV`, `SAI_HOSTIF_ATTR_OBJ_ID = <port>`, `SAI_HOSTIF_ATTR_NAME = "Ethernet0"`. The vendor SAI asks its driver to create a netdev with that name. That is why `ip link` on a SONiC switch shows `Ethernet0`, `Ethernet4` … and why bgpd can open a normal TCP socket on them.',
      'Which packets reach the CPU is decided by **traps**: rules in the ASIC that copy or redirect packets of a kind (BGP, ARP, LLDP, packets to the switch\'s own IP) to a CPU queue, protected by **CoPP** policers. Everything else never touches the CPU.',
    ],
    terms: [
      { term: 'SDK', meaning: 'Vendor library that programs a specific ASIC; SAI is implemented on top of it.' },
      { term: 'Kernel module', meaning: 'Code loaded into the Linux kernel at run time (insmod/modprobe), e.g. a device driver.' },
      { term: 'PCIe BAR', meaning: 'A memory window of a PCIe device; mapping it lets software read and write the chip\'s registers.' },
      { term: 'DMA', meaning: 'Direct memory access: the device reads and writes host RAM itself, without the CPU copying bytes.' },
      { term: 'RX descriptor ring', meaning: 'A circular array of buffer descriptors the driver posts; the device fills them with received packets.' },
      { term: 'KNET', meaning: 'Broadcom\'s kernel network driver that creates netdevs for ASIC ports and moves packets to/from Linux.' },
      { term: 'CPU port', meaning: 'The ASIC port connected to the host CPU, used for trapped and CPU-originated packets.' },
      { term: 'Host interface (hostif)', meaning: 'SAI object that represents a Linux netdev for a port, LAG or VLAN.' },
      { term: 'Trap', meaning: 'An ASIC rule that sends matching packets (by protocol or condition) to the CPU.' },
      { term: 'psample', meaning: 'A Linux generic-netlink module that delivers sampled packets to user space (used by sFlow).' },
    ],
    lab: { id: 'm16-forwarding', props: { start: 'tome' }, caption: 'Follow a BGP packet addressed to the switch: LPM hit on the "IP to me" route, trap, CoPP policer, DMA to the CPU, driver, netdev, bgpd. Then switch to "Routed transit packet" and notice that, on hardware, the CPU never sees it.' },
    program: { realOnly: true, note: 'A model of the receive side of a host-interface driver: an RX descriptor ring shared by "ASIC" and "driver", per-packet metadata (port, trap), and a port→netdev table like the one SAI hostif objects create. Step through the second burst: the ring has 4 descriptors, 5 packets arrive before the driver polls.', code: `#include <stdio.h>
#include <string.h>

/*
 * A model of the packet path from ASIC to Linux (not driver code). The ASIC
 * DMA-writes trapped packets into RX descriptors that the driver posted in a
 * ring; each descriptor carries metadata (ingress port, trap reason). The
 * driver (for example Broadcom's KNET module) looks up the host interface
 * for the port and hands the packet to that netdev, then re-posts the buffer.
 */

#define RING 4

struct rx_desc {
    int  owned_by_hw;        /* 1 = buffer posted, ASIC may fill it */
    int  len;
    int  src_port;           /* front-panel port number from the metadata */
    char trap[16];           /* why the ASIC sent it to the CPU */
};

static struct rx_desc ring[RING];
static int hw_next = 0, sw_next = 0;

/* host interface table: port -> netdev, created by orchagent through SAI hostif */
static const char *netdev_of_port[2] = { "Ethernet0", "Ethernet4" };

/* the ASIC side: write one trapped packet if the next descriptor is posted */
static int asic_trap(int port, const char *trap, int len) {
    struct rx_desc *d = &ring[hw_next];
    if (!d->owned_by_hw) {
        printf("  ASIC: no free RX descriptor, %s packet dropped\\n", trap);
        return -1;
    }
    d->len = len;
    d->src_port = port;
    snprintf(d->trap, sizeof d->trap, "%s", trap);
    d->owned_by_hw = 0;                       /* hand it to software */
    hw_next = (hw_next + 1) % RING;
    return 0;
}

/* the driver side: like a NAPI poll, deliver everything software owns */
static int driver_poll(void) {
    int n = 0;
    while (!ring[sw_next].owned_by_hw && ring[sw_next].len > 0) {
        struct rx_desc *d = &ring[sw_next];
        printf("  driver: desc %d, %d bytes, trap %-4s from port %d -> netdev %s\\n",
               sw_next, d->len, d->trap, d->src_port, netdev_of_port[d->src_port]);
        d->len = 0;
        d->owned_by_hw = 1;                   /* re-post the buffer */
        sw_next = (sw_next + 1) % RING;
        n++;
    }
    return n;
}

int main(void) {
    for (int i = 0; i < RING; i++) ring[i].owned_by_hw = 1;    /* driver posts all buffers */
    printf("burst of 3 trapped packets:\\n");
    asic_trap(1, "bgp", 90);
    asic_trap(1, "arp", 60);
    asic_trap(0, "lldp", 110);
    printf("delivered %d\\n", driver_poll());
    printf("burst of 5 before the driver runs:\\n");
    for (int i = 0; i < 5; i++) asic_trap(1, "bgp", 90);
    printf("delivered %d\\n", driver_poll());
    return 0;
}` },
    internals: [
      'Creating the netdevs, from `orchagent/portsorch.cpp` (abridged listing): `attr.id = SAI_HOSTIF_ATTR_TYPE; attr.value.s32 = SAI_HOSTIF_TYPE_NETDEV;` `attr.id = SAI_HOSTIF_ATTR_OBJ_ID; attr.value.oid = port.m_port_id;` `attr.id = SAI_HOSTIF_ATTR_NAME;` (the port alias, e.g. "Ethernet0"). copporch.cpp adds a host-interface **table entry** with `SAI_HOSTIF_TABLE_ENTRY_CHANNEL_TYPE_NETDEV_PHYSICAL_PORT`, telling the driver to deliver trapped packets on the netdev of the port they arrived on.',
      'The receive path on a typical driver: the driver allocates buffers and posts their addresses in an RX ring; the ASIC\'s DMA engine writes a packet plus a metadata header into the next free buffer and marks the descriptor done; an interrupt (or polling under load, NAPI) makes the driver read the metadata, find the netdev, strip the header and call the kernel\'s receive function; then it re-posts a buffer. If software falls behind, the ring fills and the ASIC drops in its CPU queue. The same ring discipline is in the m7-queue lesson.',
      'Transmit: when bgpd writes to its socket, Linux routes the packet to netdev Ethernet4; the driver\'s transmit function DMA-sends it to the CPU port with a header that tells the ASIC "send this out of port N as is". The ASIC does not route CPU packets again, which is why the kernel\'s routing and neighbor tables must be correct.',
      'Sampled packets for sFlow use a separate path: the ASIC samples 1 in N packets on enabled ports and sends copies to a CPU queue; the driver hands them to the kernel `psample` module (loaded by the init script above), and `hsflowd` in the sflow container reads them over generic netlink. The kernel side is common Linux; only the driver part is vendor-specific.',
      'Platform peripherals (fans, PSUs, optics EEPROMs, LEDs) are not behind SAI: pmon uses the vendor\'s `sonic_platform` Python package and kernel drivers (I2C, CPLD) under `platform/<vendor>/sonic-platform-modules-*`. SAI covers the forwarding ASIC and its ports, including some PHY settings.',
    ],
    experiments: [
      'Change RING to 8 and rerun. Are any bgp packets dropped in the second burst now?',
      'Make the second burst 9 packets with RING 8. Which descriptor indexes does the driver report, and in what order?',
      'Add a third port to netdev_of_port and trap a packet from it. What happens if the table has no entry for a port (try port 5)? What should a real driver do?',
      'In the lab, compare the number of CPU stages for "Packet to the switch" on hardware and on VS.',
    ],
    debug: {
      code: `#include <stdio.h>
#include <string.h>

/*
 * A model of the packet path from ASIC to Linux (not driver code). The ASIC
 * DMA-writes trapped packets into RX descriptors that the driver posted in a
 * ring; each descriptor carries metadata (ingress port, trap reason). The
 * driver (for example Broadcom's KNET module) looks up the host interface
 * for the port and hands the packet to that netdev, then re-posts the buffer.
 */

#define RING 4

struct rx_desc {
    int  owned_by_hw;        /* 1 = buffer posted, ASIC may fill it */
    int  len;
    int  src_port;           /* front-panel port number from the metadata */
    char trap[16];           /* why the ASIC sent it to the CPU */
};

static struct rx_desc ring[RING];
static int hw_next = 0, sw_next = 0;

/* host interface table: port -> netdev, created by orchagent through SAI hostif */
static const char *netdev_of_port[2] = { "Ethernet0", "Ethernet4" };

/* the ASIC side: write one trapped packet if the next descriptor is posted */
static int asic_trap(int port, const char *trap, int len) {
    struct rx_desc *d = &ring[hw_next];
    if (!d->owned_by_hw) {
        printf("  ASIC: no free RX descriptor, %s packet dropped\\n", trap);
        return -1;
    }
    d->len = len;
    d->src_port = port;
    snprintf(d->trap, sizeof d->trap, "%s", trap);
    d->owned_by_hw = 0;                       /* hand it to software */
    hw_next = (hw_next + 1) % RING;
    return 0;
}

/* the driver side: like a NAPI poll, deliver everything software owns */
static int driver_poll(void) {
    int n = 0;
    while (!ring[sw_next].owned_by_hw && ring[sw_next].len > 0) {
        struct rx_desc *d = &ring[sw_next];
        printf("  driver: desc %d, %d bytes, trap %-4s from port %d -> netdev %s\\n",
               sw_next, d->len, d->trap, d->src_port, netdev_of_port[d->src_port]);
        d->len = 0;
        sw_next = (sw_next + 1) % RING;
        n++;
    }
    return n;
}

int main(void) {
    for (int i = 0; i < RING; i++) ring[i].owned_by_hw = 1;    /* driver posts all buffers */
    printf("burst of 3 trapped packets:\\n");
    asic_trap(1, "bgp", 90);
    asic_trap(1, "arp", 60);
    asic_trap(0, "lldp", 110);
    printf("delivered %d\\n", driver_poll());
    printf("burst of 5 before the driver runs:\\n");
    for (int i = 0; i < 5; i++) asic_trap(1, "bgp", 90);
    printf("delivered %d\\n", driver_poll());
    return 0;
}`,
      realOnly: true,
      brief: 'After the first few trapped packets, BGP sessions start timing out: the driver delivers fewer and fewer packets. In this model, the second burst of 5 delivers only 1. Run it.',
      hint: 'After delivering a packet, does the driver give the descriptor back to the ASIC?',
      rootCause: 'driver_poll clears len but never sets owned_by_hw = 1 again, so delivered descriptors are not re-posted. After one trip round the ring only one descriptor is still owned by the ASIC; every other trapped packet finds no buffer and is dropped. Real drivers show this as RX "no buffer" drops on the CPU queue while the CPU looks idle.',
      fix: 'Re-post each buffer after handing the packet to the stack (`d->owned_by_hw = 1;`), as the lesson program does. Real drivers allocate a fresh buffer and post it before passing the old one up.',
    },
    quiz: [
      { q: 'Who creates the Linux netdev named Ethernet0 on a hardware switch?', options: ['vlanmgrd with ip link add', 'The vendor driver, when orchagent creates a SAI host interface named Ethernet0', 'systemd', 'The kernel at boot, from the PCI device'], answer: 1, explain: 'PortsOrch creates a SAI_HOSTIF of type NETDEV with the port\'s name; the vendor SAI and its driver create the netdev.' },
      { q: 'A routed transit packet goes from Ethernet4 to Ethernet8 on a hardware switch. How many times does the switch CPU touch it?', options: ['Twice', 'Once', 'Never', 'Depends on the packet size'], answer: 2, explain: 'Only trapped packets reach the CPU. Transit traffic stays in the ASIC.' },
      { q: 'In the lesson program, what is the last line printed?', options: ['delivered 5', 'delivered 4', 'delivered 3', 'delivered 1'], answer: 1, explain: '4 descriptors were free; the 5th packet was dropped by the "ASIC".' },
      { q: 'Which Broadcom kernel module creates netdevs and moves packets between ASIC and Linux?', options: ['linux-kernel-bde', 'linux-user-bde', 'linux-bcm-knet', 'psample'], answer: 2, explain: 'KNET = kernel network. The BDE modules provide device access and DMA memory.' },
    ],
    practical: { task: 'Which SAI object type does orchagent create so that a front-panel port gets a Linux netdev? (one word, as in SAI_OBJECT_TYPE_<word>)', accept: ['hostif', 'host interface', 'sai_object_type_hostif'], hint: 'Host interface.', explain: 'SAI_OBJECT_TYPE_HOSTIF with SAI_HOSTIF_ATTR_TYPE = NETDEV and SAI_HOSTIF_ATTR_NAME = the port name.' },
  }),

  L({
    id: 'm16-trace-vlan', title: 'Trace: VLAN creation and membership', level: 'advanced',
    summary: 'The complete path of "vlan 100" and "switchport trunk allowed Vlan add 100" through every component, with every Redis entry and SAI call, and what the ASIC ends up doing.',
    prerequisites: ['m16-orchagent', 'm16-syncd'],
    intro: [
      'This lesson puts the previous ones together on one concrete change: create **VLAN 100**, then make **Ethernet0** a **tagged** member (a trunk port carrying VLAN 100 with 802.1Q tags). Use the trace lab as the main material and the text as the map.',
      'Creating the VLAN: KLISH runs `create_vlan.py`, which PATCHes the sonic-vlan model; translib + CVL write `VLAN|Vlan100` {vlanid 100, admin_status up} to CONFIG_DB. **vlanmgrd** sees the keyspace event, creates the kernel VLAN (`bridge vlan add vid 100 dev Bridge self`, `ip link add … name Vlan100 … type vlan id 100`), marks `VLAN_TABLE|Vlan100` state ok in STATE_DB and produces `VLAN_TABLE:Vlan100` {admin_status, mtu 9100, mac, host_ifname} in APPL_DB.',
      '**orchagent**\'s PortsOrch pops it and calls `create_vlan` with one attribute, `SAI_VLAN_ATTR_VLAN_ID = 100`. sairedis gives it a VID such as `oid:0x26…` and queues the operation; **syncd** calls the vendor `create_vlan`, stores VID↔RID, and the vendor SDK writes the VLAN into the ASIC\'s VLAN table, still without members.',
      'Adding the member: in this tree `switchport trunk allowed Vlan add 100` writes CONFIG_DB directly: `VLAN_MEMBER|Vlan100|Ethernet0` {tagging_mode tagged}. vlanmgrd waits until STATE_DB shows both Ethernet0 and Vlan100 ready, enslaves the port to the kernel Bridge, and produces `VLAN_MEMBER_TABLE:Vlan100:Ethernet0`. PortsOrch creates a **bridge port** for Ethernet0 (first time only) and a **VLAN member** {VLAN_ID → the VLAN\'s VID, BRIDGE_PORT_ID → the bridge port\'s VID, TAGGING_MODE TAGGED}. syncd translates both referenced VIDs to RIDs and calls the vendor.',
      'Result in hardware: VLAN 100\'s member set contains Ethernet0; frames with tag 100 are accepted on it and keep their tag on the way out. For an **untagged** member the path is the same except `tagging_mode untagged`, the kernel command adds `pvid untagged`, and PortsOrch additionally sets `SAI_PORT_ATTR_PORT_VLAN_ID = 100` so untagged frames arriving on the port are classified into VLAN 100.',
    ],
    terms: [
      { term: 'Tagged (trunk) member', meaning: 'A port that carries the VLAN with an 802.1Q tag; it can carry many VLANs.' },
      { term: 'Untagged (access) member', meaning: 'A port that sends the VLAN without tags; untagged frames received on it belong to its PVID.' },
      { term: 'PVID', meaning: 'Port VLAN id: the VLAN assigned to untagged frames received on a port.' },
      { term: '802.1Q tag', meaning: 'A 4-byte field after the source MAC (TPID 0x8100 + 12-bit VLAN id + priority) that marks a frame\'s VLAN.' },
      { term: 'Member bitmap', meaning: 'A per-VLAN set of ports (one bit per port), the usual hardware representation of membership.' },
      { term: 'Ingress filtering', meaning: 'Dropping frames whose VLAN the receiving port is not a member of.' },
      { term: 'Flooding', meaning: 'Sending a frame with an unknown destination MAC to all other members of its VLAN.' },
    ],
    lab: { id: 'm16-trace', props: { scenario: 'vlan', scenarios: ['vlan', 'member'] }, caption: 'Run "Create VLAN" to the end, then "Add VLAN member". Change the VLAN id or the port, toggle tagged/untagged, press Apply, and step again: every key, field and SAI attribute follows your input. At the end, open the list of everything the command wrote to Redis.' },
    program: { note: 'A model of the VLAN state the trace programs into the ASIC: a member bitmap and an untagged bitmap per VLAN and a PVID per port, then ingress classification and flooding. Step classify for each frame and predict whether it is accepted.', code: `#include <stdio.h>

// A model of what the ASIC does with the VLAN state the trace created:
// per VLAN a member bitmap and an untagged bitmap (one bit per port), and per
// port a PVID (port VLAN id) used for frames that arrive without a tag.
#define NPORTS 4                    // bit n = Ethernet(4*n)

#define MAXVID 256                  // the model only keeps VLAN ids below 256
unsigned int member[MAXVID];        // VLAN id -> member port bitmap
unsigned int untagged[MAXVID];      // VLAN id -> ports that send this VLAN untagged
int pvid[NPORTS];                   // port -> VLAN for untagged ingress (0 = none)

// Ingress: which VLAN does this frame belong to? -1 = dropped.
int classify(int port, int tag) {
    int vid = tag ? tag : pvid[port];
    if (vid == 0) {
        printf("  Ethernet%d in, untagged: no PVID -> drop\\n", 4 * port);
        return -1;
    }
    if (!(member[vid] & (1u << port))) {
        printf("  Ethernet%d in, VID %d: port is not a member -> drop (ingress filter)\\n", 4 * port, vid);
        return -1;
    }
    return vid;
}

// Flood inside the VLAN (unknown destination MAC): every member except the ingress port.
void flood(int in_port, int tag) {
    int vid = classify(in_port, tag);
    if (vid < 0) {
        return;
    }
    printf("  Ethernet%d in, %s -> VLAN %d, out:", 4 * in_port, tag ? "tagged" : "untagged", vid);
    for (int p = 0; p < NPORTS; p++) {
        if (p != in_port && (member[vid] & (1u << p))) {
            printf(" Ethernet%d(%s)", 4 * p, (untagged[vid] & (1u << p)) ? "untagged" : "tag 100");
        }
    }
    printf("\\n");
}

int main(void) {
    // State after: vlan 100; Ethernet0 tagged member; Ethernet8 untagged member.
    member[100] = (1u << 0) | (1u << 2);
    untagged[100] = 1u << 2;
    pvid[2] = 100;                    // set by PortsOrch for the untagged member
    printf("member bitmap of VLAN 100 = 0x%x, untagged bitmap = 0x%x\\n", member[100], untagged[100]);
    flood(0, 100);                    // tagged frame from Ethernet0
    flood(2, 0);                      // untagged frame from Ethernet8
    flood(0, 0);                      // untagged frame on the trunk port
    flood(1, 100);                    // Ethernet4 is not in VLAN 100
    return 0;
}` },
    internals: [
      'The member\'s CONFIG_DB and APPL_DB entries (example of the format, as redis-cli would show them):\n```\n$ redis-cli -n 4 HGETALL "VLAN_MEMBER|Vlan100|Ethernet0"\n1) "tagging_mode"\n2) "tagged"\n$ redis-cli -n 0 HGETALL "VLAN_MEMBER_TABLE:Vlan100:Ethernet0"\n1) "tagging_mode"\n2) "tagged"\n```\nFollow the member through every key: CONFIG_DB `VLAN_MEMBER|Vlan100|Ethernet0`, STATE_DB `VLAN_MEMBER_TABLE|Vlan100|Ethernet0` (state ok), APPL_DB `VLAN_MEMBER_TABLE:Vlan100:Ethernet0`, then ASIC_DB `ASIC_STATE:SAI_OBJECT_TYPE_VLAN_MEMBER:oid:0x27…`. In ASIC_DB the names are gone: only ids remain, and the VLAN member points at other ids.',
      'Ordering is enforced at several points. vlanmgrd defers the member until STATE_DB has both port and VLAN state ok. orchagent processes VLAN_TABLE at a higher priority than VLAN_MEMBER_TABLE (`orchdaemon.cpp`: `{ APP_VLAN_TABLE_NAME, portsorch_base_pri + 2 }`, `{ APP_VLAN_MEMBER_TABLE_NAME, portsorch_base_pri }`) and keeps a member whose VLAN or port is unknown in m_toSync. syncd processes operations in queue order, so the VLAN create precedes the member create.',
      'In this tree the tagged path also writes `PORT|Ethernet0` field `tagged_vlans@` (the actioner keeps a per-port list of trunk VLANs for its own show commands) in addition to the `VLAN_MEMBER` key that the rest of SONiC consumes. The access path (`switchport access Vlan`) first checks that the port has no IP address (`redis-cli -n 4 KEYS "INTERFACE|Ethernet0|*"`) because a port is either switched or routed: PortsOrch\'s addBridgePort refuses a port that already has a router interface.',
      'What the hardware does with it (a model, vendor details differ): on ingress, the frame\'s VLAN is its tag, or the port\'s PVID if untagged; if the port is not a member, ingress filtering drops it. Then the FDB is looked up by (VLAN, destination MAC); unknown destinations are flooded to all other members; on egress each port either keeps the tag or strips it according to the untagged bitmap. Learning new source MACs happens in hardware (FDB_LEARNING_MODE_HW) and is reported up through syncd as FDB notifications into STATE_DB/APPL_DB by FdbOrch.',
      'Deleting reverses the path: DEL in CONFIG_DB → vlanmgrd removes the kernel membership and DELs the APPL_DB key (ProducerStateTable del: key into KEY_SET and DEL_SET) → PortsOrch removes the VLAN member, and the bridge port once the port has no more members → syncd removes objects and VID↔RID pairs. Removing a VLAN that still has members is refused by the CLI and by orchagent.',
    ],
    experiments: [
      'In the program, set pvid[0] = 100 and add Ethernet0 to untagged[100]. Re-run: what changes for the untagged frame on the trunk port, and for the tagged one?',
      'Add Ethernet4 (bit 1) as a tagged member of VLAN 100 and predict the flood list for a frame from Ethernet0.',
      'In the lab, switch the member to untagged and count the SAI calls at the orchagent step. Which extra call appears?',
      'In the lab, change the VLAN id to 4095 and press Apply. Which component would reject it first on a real switch?',
    ],
    debug: {
      brief: 'Ethernet8 was added to VLAN 100 as an untagged member, but the host plugged into it cannot reach anyone: its untagged frames are dropped. The VLAN state looks like this.',
      code: `#include <stdio.h>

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
    printf("tagged frame from Ethernet0   -> VLAN %d\\n", classify(0, 100));
    printf("untagged frame from Ethernet8 -> VLAN %d\\n", classify(2, 0));
    return 0;
}`,
      hint: 'Which VLAN does an untagged frame belong to, and who sets that?',
      rootCause: 'Untagged frames are classified by the port\'s PVID. pvid[2] is still 0, so classify finds no VLAN and drops the frame. In SONiC, PortsOrch::addVlanMember calls setPortPvid for untagged members; a code path or vendor SAI that skips SAI_PORT_ATTR_PORT_VLAN_ID shows exactly this symptom: membership correct, untagged traffic dropped.',
      fix: 'Set the PVID together with an untagged membership (`pvid[2] = 100;`). On a switch, check the port\'s SAI_PORT_ATTR_PORT_VLAN_ID in ASIC_DB (the port\'s ASIC_STATE entry) after adding an untagged member.',
    },
    quiz: [
      { q: 'How many ASIC_DB objects does "switchport trunk allowed Vlan add 100" create on a port that is not yet in any VLAN?', options: ['1', '2', '3', '0'], answer: 1, explain: 'A BRIDGE_PORT (first VLAN on that port) and a VLAN_MEMBER.' },
      { q: 'In the lesson program, which ports does a tagged frame from Ethernet0 go out of?', options: ['Ethernet8, untagged', 'Ethernet4 and Ethernet8', 'none', 'Ethernet0'], answer: 0, explain: 'VLAN 100 members are Ethernet0 and Ethernet8; flooding excludes the ingress port; Ethernet8 is in the untagged bitmap.' },
      { q: 'Which APPL_DB key does vlanmgrd produce for the member?', options: ['VLAN_MEMBER|Vlan100|Ethernet0', 'VLAN_MEMBER_TABLE:Vlan100:Ethernet0', 'VLAN_TABLE:Vlan100:Ethernet0', 'ASIC_STATE:VLAN_MEMBER'], answer: 1, explain: 'APPL_DB uses the table name VLAN_MEMBER_TABLE and ":" separators.' },
      { q: 'vlanmgrd receives VLAN_MEMBER|Vlan100|Ethernet0 before Vlan100 exists in STATE_DB. What does it do?', options: ['Logs an error and drops it', 'Keeps it in m_toSync and retries', 'Creates the VLAN itself', 'Writes APPL_DB anyway'], answer: 1, explain: 'The not-ready branch does it++ and continue: the entry stays for the next doTask.' },
    ],
    practical: { task: 'What value does the SAI attribute SAI_VLAN_MEMBER_ATTR_VLAN_TAGGING_MODE get for "switchport trunk allowed Vlan add 100"?', accept: ['sai_vlan_tagging_mode_tagged', 'tagged'], hint: 'tagging_mode in CONFIG_DB is "tagged".', explain: 'SAI_VLAN_TAGGING_MODE_TAGGED (addVlanMember maps "tagged" to it).' },
  }),

  L({
    id: 'm16-trace-l3', title: 'Trace: interface IP and static routes', level: 'advanced',
    summary: 'An IP address creates a router interface and an "IP to me" route; a static route travels through FRR and fpmsyncd and waits for its next hop to be resolved before it reaches the ASIC.',
    prerequisites: ['m16-trace-vlan'],
    intro: [
      'Step one: `interface Ethernet4` / `ip address 10.0.0.1/24`. In this tree the actioner `sonic_cli_ipv4_config.py` checks the port is not a VLAN or LAG member and the subnet does not overlap, then writes CONFIG_DB: `INTERFACE|Ethernet4` (the port becomes **routed**) and `INTERFACE|Ethernet4|10.0.0.1/24`, both with the placeholder field NULL = NULL.',
      '**intfmgrd** adds the address to the Linux netdev (`ip address add 10.0.0.1/24 broadcast 10.0.0.255 dev Ethernet4`), marks it ok in STATE_DB and produces `INTF_TABLE:Ethernet4` and `INTF_TABLE:Ethernet4:10.0.0.1/24` {scope global, family IPv4}. **IntfsOrch** creates a **router interface** (RIF: the port\'s L3 identity with the router MAC and the default VRF) and an **"IP to me"** route `10.0.0.1/32` whose next hop is the CPU port, so packets for the switch itself are trapped. The connected subnet `10.0.0.0/24` arrives separately: the kernel creates it, zebra learns it and fpmsyncd writes `ROUTE_TABLE:10.0.0.0/24` with ifname Ethernet4; RouteOrch points it at the RIF.',
      'Step two: `ip route 192.168.10.0/24 10.0.0.2`. `sonic_cli_routing.py` writes `STATIC_ROUTE|default|192.168.10.0/24` {nexthop 10.0.0.2}. **No swss daemon** handles it: routing belongs to **FRR** in the bgp container. In this tree `frrcfgd` turns the CONFIG_DB entry into FRR configuration; `staticd` and `zebra` resolve the next hop through the connected subnet, install the route in the Linux kernel and send it to **fpmsyncd**, which writes `ROUTE_TABLE:192.168.10.0/24` {nexthop 10.0.0.2, ifname Ethernet4, protocol static} in APPL_DB.',
      '**RouteOrch** needs a SAI **next-hop** object for 10.0.0.2 on Ethernet4. Next hops are created by **NeighOrch** when the neighbor\'s MAC is known. If it is not, the route waits and NeighOrch asks `nbrmgrd` (APPL_DB `NEIGH_RESOLVE_TABLE`) to send an ARP request. Once the neighbor exists, RouteOrch calls `create_route_entry` for 192.168.10.0/24 with `SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID`.',
      'In the ASIC, the route becomes an entry in the **LPM** (longest-prefix-match) table pointing at a next hop, which points at the RIF and the neighbor\'s MAC. A packet to 192.168.10.5 now leaves Ethernet4 with its MAC header rewritten, TTL decremented, without the CPU.',
    ],
    terms: [
      { term: 'Router interface (RIF)', meaning: 'SAI object giving a port, LAG or VLAN an L3 identity: VRF, source MAC, MTU.' },
      { term: 'Routed port', meaning: 'A port with a RIF (it has IP addresses); it cannot also be a VLAN member.' },
      { term: 'IP2ME route', meaning: 'A /32 (or /128) route for one of the switch\'s own addresses whose next hop is the CPU port.' },
      { term: 'Connected route', meaning: 'The subnet route an interface address implies (10.0.0.0/24 on Ethernet4).' },
      { term: 'FRR, zebra, staticd', meaning: 'The routing suite in the bgp container; zebra manages the routing table, staticd handles static routes.' },
      { term: 'FPM', meaning: 'Forwarding Plane Manager: the interface over which zebra streams routes to fpmsyncd.' },
      { term: 'Next hop', meaning: 'SAI object for "send to this IP via this RIF"; routes point at next hops (or next-hop groups for ECMP).' },
      { term: 'LPM', meaning: 'Longest-prefix match: among all routes containing the destination, choose the most specific one.' },
      { term: 'VRF', meaning: 'Virtual routing and forwarding instance: a separate routing table; "default" is the main one.' },
    ],
    lab: { id: 'm16-trace', props: { scenario: 'ip', scenarios: ['ip', 'neigh', 'route'] }, caption: 'Run "Interface IP", then "Neighbor (ARP)", then "Static route", in that order: it is the order in which the objects become available. In "Static route", notice the path through the bgp container instead of a swss manager, and the route entry whose key is JSON. Change the next hop to an address outside the subnet and read the input warning.' },
    program: { note: 'A model of the L3 lookup the trace programmed: a small route table searched by longest-prefix match, with the IP2ME /32, the connected /24, the static route and a /0 entry. Step lookup for each destination and watch best change as longer prefixes match.', code: `#include <stdio.h>

// A model of the L3 lookup the trace programmed: a route table searched by
// longest-prefix match (LPM), next hops that point at a router interface and a
// neighbor MAC, and the "IP to me" /32 that traps to the CPU.
#define NROUTES 4

unsigned int r_prefix[NROUTES] = {0x0A000001u, 0x0A000000u, 0xC0A80A00u, 0x00000000u};
int          r_len[NROUTES]    = {32,          24,          24,          0};
int          r_nh[NROUTES]     = {-1,          -2,          0,           -3};
// -1 = trap to CPU (IP2ME), -2 = directly connected (needs a neighbor entry), -3 = drop (no default route programmed)

const char  *nh_ip[1]  = {"10.0.0.2"};
const char  *nh_mac[1] = {"00:11:22:33:44:55"};

unsigned int mask_of(int len) {
    if (len == 0) {
        return 0;                    // shifting a 32-bit value by 32 is undefined: handle /0 separately
    }
    return 0xFFFFFFFFu << (32 - len);
}

void print_ip(unsigned int a) {
    printf("%u.%u.%u.%u", (a >> 24) & 255, (a >> 16) & 255, (a >> 8) & 255, a & 255);
}

void lookup(unsigned int dst) {
    int best = -1;
    for (int i = 0; i < NROUTES; i++) {
        if ((dst & mask_of(r_len[i])) == r_prefix[i] && (best < 0 || r_len[i] > r_len[best])) {
            best = i;
        }
    }
    print_ip(dst);
    printf(" matches ");
    print_ip(r_prefix[best]);
    printf("/%d -> ", r_len[best]);
    if (r_nh[best] == -1) {
        printf("trap to CPU (packet for the switch itself)\\n");
    } else if (r_nh[best] == -2) {
        printf("connected subnet: rewrite needs a neighbor entry for this host\\n");
    } else if (r_nh[best] == -3) {
        printf("drop\\n");
    } else {
        printf("next hop %s, dst MAC %s, out Ethernet4, TTL-1\\n", nh_ip[r_nh[best]], nh_mac[r_nh[best]]);
    }
}

int main(void) {
    lookup(0xC0A80A05u);             // 192.168.10.5
    lookup(0x0A000001u);             // 10.0.0.1, the switch's own address
    lookup(0x0A000009u);             // 10.0.0.9, a host on the connected subnet
    lookup(0x08080808u);             // 8.8.8.8
    return 0;
}` },
    internals: [
      'IntfsOrch\'s router interface attributes in this tree (abridged): `SAI_ROUTER_INTERFACE_ATTR_VIRTUAL_ROUTER_ID` (the default VRF), `SAI_ROUTER_INTERFACE_ATTR_SRC_MAC_ADDRESS` (the router MAC), `SAI_ROUTER_INTERFACE_ATTR_TYPE = SAI_ROUTER_INTERFACE_TYPE_PORT`, `SAI_ROUTER_INTERFACE_ATTR_PORT_ID`, `SAI_ROUTER_INTERFACE_ATTR_MTU`. addIp2MeRoute (listing): `attr.id = SAI_ROUTE_ENTRY_ATTR_PACKET_ACTION; attr.value.s32 = SAI_PACKET_ACTION_FORWARD;` `attr.id = SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID; attr.value.oid = cpu_port.m_port_id;` — "forward to the CPU port" is how SONiC expresses "deliver locally".',
      'Route entries have no object id. Their ASIC_DB key is the serialized `sai_route_entry_t`: `ASIC_STATE:SAI_OBJECT_TYPE_ROUTE_ENTRY:{"dest":"192.168.10.0/24","switch_id":"oid:0x21000000000000","vr":"oid:0x3000000000022"}` (ids are examples; the field order dest, switch_id, vr is fixed by sai_serialize_route_entry). A new route with a next hop gets only `SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID`; FORWARD is the default action.',
      'Static routes are configuration of the routing protocol suite, not of swss. That is why they appear in APPL_DB with `protocol static` next to BGP routes, and why a static route to an unreachable next hop never appears in APPL_DB at all: zebra does not install it. In this tree `frrcfgd` (`src/sonic-frr-mgmt-framework/frrcfgd/frrcfgd.py`) sends STATIC_ROUTE to FRR\'s `mgmtd`; upstream community images typically use `bgpcfgd`\'s StaticRouteMgr. The CONFIG_DB key format is the same: `STATIC_ROUTE|<vrf>|<prefix>` (sonic-static-route.yang, key "vrf_name prefix").',
      'Waiting for the neighbor: RouteOrch looks up the next hop in NeighOrch; if absent it calls `m_neighOrch->resolveNeighbor(…)`, which writes `NEIGH_RESOLVE_TABLE` in APPL_DB; `nbrmgrd` consumes it and makes the kernel send an ARP request; the reply creates the neighbor (next lesson) and NeighOrch creates the next hop; RouteOrch\'s retry then succeeds. A route stuck in m_toSync is visible only in orchagent\'s debug dumps and as an APPL_DB route without an ASIC_DB counterpart.',
      'The C model of mask_of handles /0 separately because `0xFFFFFFFFu << 32` is undefined behaviour in C17 (shift count ≥ width of the type, §6.5.7). Real LPM hardware uses dedicated structures (TCAM banks or algorithmic tries in SRAM) but must give the same answer as this linear "longest matching prefix wins" search.',
    ],
    experiments: [
      'In the program, add a route 192.168.10.0/25 with its own next hop. Which route does 192.168.10.5 use now, and 192.168.10.200?',
      'Remove the /32 entry (set NROUTES to 3 and drop it). Which route does 10.0.0.1 match now, and what would that mean on a switch?',
      'In the lab, set the route prefix to 192.168.10.1/24 and press Apply. What does the validation say, and why does FRR care?',
      'In the lab, follow the static route to the orchagent step: which object must exist before create_route_entry can succeed?',
    ],
    debug: {
      brief: 'A prefix-match helper never selects the default route 0.0.0.0/0. Run it: 8.8.8.8 finds no route at all (on this machine, gcc -O0 on x86-64).',
      code: `#include <stdio.h>

// Longest-prefix match with a default route 0.0.0.0/0 that is never chosen.
unsigned int r_prefix[2] = {0xC0A80A00u, 0x00000000u};
int r_len[2] = {24, 0};

unsigned int mask_of(int len) {
    return 0xFFFFFFFFu << (32 - len);
}

int main(void) {
    unsigned int dst = 0x08080808u;          // 8.8.8.8
    int best = -1;
    for (int i = 0; i < 2; i++) {
        if ((dst & mask_of(r_len[i])) == r_prefix[i]) {
            best = i;
        }
    }
    printf("8.8.8.8 -> route %d\\n", best);
    return 0;
}`,
      hint: 'What is 32 - len for the default route, and what does C say about shifting a 32-bit value by 32?',
      rootCause: 'For len = 0 the shift is `0xFFFFFFFFu << 32`, which is undefined behaviour in C (the shift count must be less than the width of the promoted type). On x86-64 the shl instruction uses only the low 5 bits of the count, so at -O0 this machine computed a shift by 0 and the mask stayed 0xFFFFFFFF; 8.8.8.8 & mask is not 0, so the default route never matched. With optimization, another compiler or another CPU the result may differ; it is not guaranteed to be anything.',
      fix: 'Handle /0 explicitly: `if (len == 0) return 0;`, as mask_of in the lesson program does (or compute with a 64-bit type and shift by at most 32).',
    },
    quiz: [
      { q: 'Which daemon writes ROUTE_TABLE:192.168.10.0/24 into APPL_DB for a static route?', options: ['intfmgrd', 'vlanmgrd', 'fpmsyncd', 'orchagent'], answer: 2, explain: 'Static routes go through FRR; zebra streams installed routes over FPM to fpmsyncd, which writes ROUTE_TABLE.' },
      { q: 'In the lesson program, which route does 10.0.0.9 match?', options: ['10.0.0.1/32', '10.0.0.0/24', '0.0.0.0/0', '192.168.10.0/24'], answer: 1, explain: '10.0.0.9 is in 10.0.0.0/24 but is not 10.0.0.1; the /0 also matches but is shorter.' },
      { q: 'The neighbor 10.0.0.2 has not answered ARP yet. Where is the static route?', options: ['In ASIC_DB pointing at the CPU', 'In APPL_DB and in RouteOrch\'s m_toSync, waiting for the next hop', 'Only in CONFIG_DB', 'Deleted'], answer: 1, explain: 'FRR installed it (the next hop is in a connected subnet), so it is in APPL_DB; RouteOrch keeps it pending until NeighOrch has the next hop.' },
      { q: 'What is the next hop of the "IP to me" route 10.0.0.1/32?', options: ['The RIF of Ethernet4', 'The CPU port', '10.0.0.2', 'none: action DROP'], answer: 1, explain: 'addIp2MeRoute uses NEXT_HOP_ID = cpu_port.m_port_id with action FORWARD.' },
    ],
    practical: { task: 'Write the CONFIG_DB key for a static route to 172.16.0.0/16 in the default VRF.', accept: ['static_route|default|172.16.0.0/16'], hint: 'TABLE|vrf|prefix.', explain: 'STATIC_ROUTE|default|172.16.0.0/16, matching the YANG key "vrf_name prefix".' },
  }),

  L({
    id: 'm16-trace-services', title: 'Trace: neighbors, ACLs, sFlow and CoPP', level: 'advanced',
    summary: 'Four paths that break the simple CLI → CONFIG_DB → mgrd → APPL_DB pattern: learned neighbors start in the kernel, ACLs skip APPL_DB, sFlow sends data back up, CoPP protects the CPU.',
    prerequisites: ['m16-trace-l3'],
    intro: [
      '**Neighbors are learned, not configured.** An ARP reply from 10.0.0.2 is trapped to the CPU, the kernel adds `10.0.0.2 dev Ethernet4 lladdr 00:11:22:33:44:55`, **neighsyncd** (netlink) writes `NEIGH_TABLE:Ethernet4:10.0.0.2` {neigh 00:11:22:33:44:55, family IPv4}, and **NeighOrch** creates a SAI **neighbor entry** (the MAC to write for that IP) and a **next hop** {TYPE IP, IP 10.0.0.2, ROUTER_INTERFACE_ID}. Routes waiting for that next hop can now be programmed.',
      '**ACLs skip APPL_DB.** `ip access-list BLOCK_SSH`, `seq 10 deny tcp 10.0.0.0/24 any eq 22` and `ip access-group BLOCK_SSH in` go through RESTCONF to translib\'s acl_app.go, which writes `ACL_TABLE|BLOCK_SSH_ACL_IPV4` {type L3, stage INGRESS, ports@ Ethernet4}, `ACL_RULE|BLOCK_SSH_ACL_IPV4|RULE_10` {PRIORITY 65526, PACKET_ACTION DROP, IP_PROTOCOL 6, SRC_IP 10.0.0.0/24, L4_DST_PORT 22, IP_TYPE IPV4ANY} and a `DEFAULT_RULE` {PRIORITY 1, DROP}. **AclOrch reads CONFIG_DB directly** (no manager), creates an ACL table bound to the port through an ACL table group, a counter and an ACL entry whose fields are value/mask pairs: a **TCAM** entry.',
      '**sFlow sends data back up.** `sflow enable` globally and on Ethernet4 writes `SFLOW|global` and `SFLOW_SESSION|Ethernet4` through the transformer. **sflowmgrd** (sflow container) picks the sampling rate: a configured global rate, or else the port speed in Mb/s (1 in 100 000 for 100G). **SflowOrch** creates a SAMPLEPACKET object with that rate and enables it on the port. From then on the ASIC sends sampled copies to the CPU, the driver passes them to the kernel `psample` module, and **hsflowd** exports them to collectors.',
      '**CoPP protects the CPU.** Control Plane Policing decides which packet types are trapped and how fast. At boot `copp_cfg.j2` fills CONFIG_DB: `COPP_TRAP|bgp` {trap_ids bgp,bgpv6,ospf,ospfv6, trap_group queue4_group1} and `COPP_GROUP|queue4_group1` {trap_action trap, queue 4, meter_type packets, mode sr_tcm, cir 6000, cbs 6000, red_action drop}. **coppmgrd** merges them into APPL_DB `COPP_TABLE:queue4_group1`; **CoppOrch** creates a policer, a host-interface trap group bound to CPU queue 4, and one host-interface trap per trap id.',
      'The common thread: each feature still ends as SAI objects in ASIC_DB that syncd applies, but where the data enters (kernel, CONFIG_DB, boot template) and which direction it flows depend on the feature. When you debug, first ask which path the feature uses.',
    ],
    terms: [
      { term: 'Neighbor entry', meaning: 'SAI object (IP, RIF) → destination MAC; used to rewrite frames sent to that IP.' },
      { term: 'neighsyncd', meaning: 'swss syncer that mirrors kernel ARP/ND entries into APPL_DB NEIGH_TABLE.' },
      { term: 'ACL', meaning: 'Access control list: ordered match rules with actions (permit, drop, mirror …).' },
      { term: 'TCAM', meaning: 'Ternary content-addressable memory: compares a key with every stored value/mask entry in parallel; used for ACLs.' },
      { term: 'ACL table group', meaning: 'SAI object bound to a port that holds the ACL tables applied there.' },
      { term: 'sFlow', meaning: 'A sampling-based traffic monitoring standard: export 1 in N packets\' headers plus counters to a collector.' },
      { term: 'hsflowd', meaning: 'The host sFlow daemon in the sflow container that exports samples.' },
      { term: 'CoPP', meaning: 'Control Plane Policing: trap rules plus policers that limit traffic sent to the CPU.' },
      { term: 'Policer (sr_tcm)', meaning: 'A token-bucket rate limiter; single-rate three-color marker with CIR (rate) and CBS (burst).' },
      { term: 'Trap group', meaning: 'SAI object grouping traps that share a CPU queue and policer.' },
    ],
    lab: { id: 'm16-trace', props: { scenario: 'acl', scenarios: ['neigh', 'acl', 'sflow'] }, caption: 'Step the three scenarios and compare their shapes: "Neighbor" starts in the Linux kernel with no CLI and no CONFIG_DB; "ACL rule" goes from CONFIG_DB straight to orchagent (the vertical arrow); "sFlow" ends with data flowing back up to hsflowd. Change the ACL sequence number and watch PRIORITY change.' },
    program: { note: 'A model of an ingress ACL TCAM slice with priorities computed like acl_app.go (65536 − seq), a permit for one admin host, the deny from the trace and translib\'s DEFAULT_RULE. Step packet() for each packet and watch best: all entries are compared, the highest priority match wins.', code: `#include <stdio.h>

// A model of an ingress ACL TCAM slice with the entries from the trace:
// every entry is (value, mask) per field + priority + action + counter.
// The hardware compares all entries at once; the highest priority hit wins.
#define N 3
#define MAX_PRIORITY 65536

const char  *name[N]    = {"RULE_5", "RULE_10", "DEFAULT_RULE"};
int          prio[N]    = {MAX_PRIORITY - 5, MAX_PRIORITY - 10, 1};
unsigned int sip_v[N]   = {0x0A000064u, 0x0A000000u, 0};     // 10.0.0.100, 10.0.0.0
unsigned int sip_m[N]   = {0xFFFFFFFFu, 0xFFFFFF00u, 0};     // /32, /24, any
int          proto_v[N] = {6, 6, 0};
int          proto_m[N] = {0xFF, 0xFF, 0};
int          dport_v[N] = {22, 22, 0};
int          dport_m[N] = {0xFFFF, 0xFFFF, 0};
int          permit[N]  = {1, 0, 0};                         // RULE_5 permits one admin host
long         hits[N];

void packet(unsigned int sip, int proto, int dport) {
    int best = -1;
    for (int e = 0; e < N; e++) {
        int match = (sip & sip_m[e]) == sip_v[e]
                 && (proto & proto_m[e]) == proto_v[e]
                 && (dport & dport_m[e]) == dport_v[e];
        if (match && (best < 0 || prio[e] > prio[best])) {
            best = e;
        }
    }
    hits[best]++;
    printf("SIP 10.0.0.%-3u proto %2d dport %4d -> %-12s (priority %5d) %s\\n",
           sip & 255, proto, dport, name[best], prio[best], permit[best] ? "FORWARD" : "DROP");
}

int main(void) {
    packet(0x0A000064u, 6, 22);      // the admin host: RULE_5 and RULE_10 both match
    packet(0x0A000007u, 6, 22);      // another host in 10.0.0.0/24
    packet(0x0A000007u, 6, 443);     // HTTPS from the same host
    packet(0x0A000007u, 17, 22);     // UDP port 22
    for (int e = 0; e < N; e++) {
        printf("counter %-12s %ld packets\\n", name[e], hits[e]);
    }
    return 0;
}` },
    internals: [
      'NeighOrch in this tree (abridged): `neighbor_attr.id = SAI_NEIGHBOR_ENTRY_ATTR_DST_MAC_ADDRESS;` … `sai_neighbor_api->create_neighbor_entry(&neighbor_entry, …)`, then a next hop with `SAI_NEXT_HOP_ATTR_TYPE = SAI_NEXT_HOP_TYPE_IP`, `SAI_NEXT_HOP_ATTR_IP`, `SAI_NEXT_HOP_ATTR_ROUTER_INTERFACE_ID`. The ASIC_DB key of a neighbor is JSON with sorted keys: `ASIC_STATE:SAI_OBJECT_TYPE_NEIGHBOR_ENTRY:{"ip":"10.0.0.2","rif":"oid:0x6…","switch_id":"oid:0x21000000000000"}`, and the MAC is printed upper-case by sai_serialize_mac.',
      'Why AclOrch reads CONFIG_DB directly: ACL rules need no Linux-side configuration, so a manager would only copy data. `orchdaemon.cpp` builds `TableConnector confDbAclTable(m_configDb, CFG_ACL_TABLE_TABLE_NAME)` plus the APPL_DB variants (`APP_ACL_TABLE_TABLE_NAME`) used by other producers. Match fields are serialized as value&mask in ASIC_DB, e.g. `SAI_ACL_ENTRY_ATTR_FIELD_SRC_IP = 10.0.0.0&mask:255.255.255.0`, and counters are polled into COUNTERS_DB for show commands.',
      'translib\'s DEFAULT_RULE makes an ACL "deny everything not permitted", like most vendor CLIs. In the lesson program that is why HTTPS from 10.0.0.7 is dropped although no rule mentions port 443. Writing ACLs straight into CONFIG_DB without translib produces no DEFAULT_RULE, so the same rules behave differently depending on the path: one more reason to know which path a command takes.',
      'sFlow from `orchagent/sfloworch.cpp`: `attr.id = SAI_SAMPLEPACKET_ATTR_SAMPLE_RATE;` … then `SAI_PORT_ATTR_INGRESS_SAMPLEPACKET_ENABLE` (and EGRESS where configured) set to the samplepacket object. One samplepacket object per distinct rate is shared by ports. The CoPP template gives sFlow samples their own trap group with a policer; on Marvell it uses 1125 instead of 1000 packets/s because, per a comment in `copp_cfg.j2`, that ASIC programs packet-mode CIR in steps of 125 pps.',
      'CoppOrch (abridged): policer attributes `SAI_POLICER_ATTR_METER_TYPE`, `SAI_POLICER_ATTR_MODE`, `SAI_POLICER_ATTR_CIR`, `SAI_POLICER_ATTR_CBS`, `SAI_POLICER_ATTR_RED_PACKET_ACTION`; trap group `SAI_HOSTIF_TRAP_GROUP_ATTR_QUEUE`; traps with `SAI_HOSTIF_TRAP_ATTR_TRAP_TYPE` (e.g. SAI_HOSTIF_TRAP_TYPE_BGP), `SAI_HOSTIF_TRAP_ATTR_PACKET_ACTION` (trap or copy), `SAI_HOSTIF_TRAP_ATTR_TRAP_PRIORITY` and `SAI_HOSTIF_TRAP_ATTR_TRAP_GROUP`. A comment at the top of this tree\'s `copp_cfg.j2` notes the isis trap is only enabled on Marvell because Broadcom SAI returns NOT_IMPLEMENTED: vendor differences surface exactly at SAI.',
    ],
    experiments: [
      'In the program, remove DEFAULT_RULE (N = 2, drop the last entries). What happens to the HTTPS packet now? (Careful: best stays -1; add a "no match → forward" branch.)',
      'Give RULE_5 sequence 15 instead of 5 (priority 65521). Which rule wins for the admin host now?',
      'In the lab, step "Neighbor (ARP)": which component writes the first Redis entry?',
      'In the lab, step "sFlow" and find the step where the sampling rate is decided. What would it be for a 25G port?',
    ],
    debug: {
      brief: 'An ACL compiler maps sequence numbers to TCAM priorities. The operator put a permit for the admin host at seq 5 above a subnet-wide deny at seq 10, but the admin\'s SSH is dropped. Run it.',
      code: `#include <stdio.h>

// An ACL compiler that turns sequence numbers into TCAM priorities.
// seq 5 permits the admin host's SSH, seq 10 denies SSH from the whole subnet.
int seq[2] = {5, 10};
int permit[2] = {1, 0};
unsigned int sip_v[2] = {0x0A000064u, 0x0A000000u};
unsigned int sip_m[2] = {0xFFFFFFFFu, 0xFFFFFF00u};

int priority_of(int s) {
    return s;
}

int main(void) {
    unsigned int sip = 0x0A000064u;           // 10.0.0.100, the admin host
    int best = -1;
    for (int e = 0; e < 2; e++) {
        if ((sip & sip_m[e]) == sip_v[e] && (best < 0 || priority_of(seq[e]) > priority_of(seq[best]))) {
            best = e;
        }
    }
    printf("admin SSH hits seq %d -> %s\\n", seq[best], permit[best] ? "FORWARD" : "DROP");
    return 0;
}`,
      hint: 'In the TCAM, does a higher or a lower priority number win? Which sequence number should win?',
      rootCause: 'priority_of returns the sequence number unchanged, so seq 10 gets priority 10 and beats seq 5 (priority 5): the later, broader deny wins over the earlier, specific permit. ACL lists are read top-down (lowest sequence first), while SAI/TCAM priority is "higher number wins".',
      fix: 'Invert the order as acl_app.go does: `return 65536 - s;` (MAX_PRIORITY − seq). Then seq 5 → 65531 beats seq 10 → 65526.',
    },
    quiz: [
      { q: 'Which is the first Redis database to receive anything when a neighbor is learned by ARP?', options: ['CONFIG_DB', 'APPL_DB (NEIGH_TABLE)', 'ASIC_DB', 'STATE_DB'], answer: 1, explain: 'There is no configuration: neighsyncd writes APPL_DB from the kernel neighbor table.' },
      { q: 'Which daemon consumes ACL_RULE|BLOCK_SSH_ACL_IPV4|RULE_10?', options: ['aclmgrd', 'orchagent (AclOrch), directly from CONFIG_DB', 'vlanmgrd', 'syncd'], answer: 1, explain: 'AclOrch subscribes to CONFIG_DB ACL tables; there is no ACL manager daemon in between.' },
      { q: 'In the lesson program, which rule does the UDP packet to port 22 hit?', options: ['RULE_5', 'RULE_10', 'DEFAULT_RULE', 'none'], answer: 2, explain: 'RULE_5 and RULE_10 require protocol 6 (TCP); only DEFAULT_RULE (all masks 0) matches.' },
      { q: 'A 100G port has sFlow enabled with no rate configured anywhere. What sampling rate does sflowmgrd choose?', options: ['1 in 4096', '1 in 100 000', '1 in 1000', '1 in 100'], answer: 1, explain: 'findSamplingRate returns the port speed in Mb/s when no global rate is set: 100000.' },
    ],
    practical: { task: 'Which CoPP trap group does BGP use in this tree\'s copp_cfg.j2?', accept: ['queue4_group1'], hint: 'COPP_TRAP|bgp, field trap_group.', explain: 'queue4_group1: trap action trap, CPU queue 4, packets-mode sr_tcm policer at 6000 pps.' },
  }),

  L({
    id: 'm16-vs', title: 'SONiC VS vs physical ASIC forwarding', level: 'advanced',
    summary: 'SONiC VS runs the same containers and databases with a software SAI; packets are copied between interfaces by vslib threads and forwarded by the Linux kernel, which changes what a test on VS can and cannot prove.',
    prerequisites: ['m16-sdk', 'm16-trace-l3'],
    intro: [
      '**SONiC VS** (virtual switch) is SONiC built for `platform/vs`: a KVM image or a Docker image (`docker-sonic-vs`) that runs on an ordinary computer. Everything above SAI is the same code: CLI, translib, Redis, the managers, orchagent, sairedis, syncd. Only the SAI library differs: syncd loads **libsaivs** (`src/sonic-sairedis/vslib`) instead of a vendor library.',
      'libsaivs implements SAI calls by storing the objects in memory and checking them against SAI metadata, pretending to be one of a few known switch models (`SAI_VS_SWITCH_TYPE_BCM56850`, `…_MLNX2700` …). It does **not** contain a packet-processing pipeline. Creating a route entry in VS records the route; it does not make any packet follow it.',
      'Packets still flow because of host interfaces. For every port, vslib creates a **tap** device named after the port (`Ethernet0`) and pairs it with a Linux interface that is the "wire": `eth1`, `eth2` … per `lanemap.ini`, or `vEthernet0` by default. Two threads per port (`veth2tap_fun`, `tap2veth_fun` in `HostInterfaceInfo.cpp`) copy every frame between the pair. The **Linux kernel** then bridges and routes the packets using the netdevs, the bridge and the routes that vlanmgrd, intfmgrd and zebra configured.',
      'On a **physical switch** the same configuration produces ASIC table entries, transit packets never reach the CPU, ACLs and policers act at line rate, and only trapped packets (protocols, packets to the switch) travel the CPU path of lesson m16-sdk.',
      'So VS is excellent for testing the **control plane**: that a command produces the right CONFIG_DB, APPL_DB and ASIC_DB entries, that daemons handle dependencies, that FRR exchanges routes. It cannot prove hardware behaviour: ACL TCAM matching, CoPP rates, buffer and queue behaviour, line-rate forwarding, or vendor SAI quirks.',
    ],
    terms: [
      { term: 'SONiC VS', meaning: 'Virtual switch build of SONiC for testing on a PC or VM (platform/vs).' },
      { term: 'libsaivs / vslib', meaning: 'A software SAI implementation that stores objects and connects tap devices; no forwarding pipeline.' },
      { term: 'tap device', meaning: 'A virtual Linux netdev whose frames are read and written by a user-space program through a file descriptor (/dev/net/tun).' },
      { term: 'veth', meaning: 'A virtual Ethernet pair: what enters one end leaves the other; used to connect containers or namespaces.' },
      { term: 'lanemap.ini', meaning: 'VS file that maps the "wire" interfaces (eth1 …) to the ASIC lanes of each port.' },
      { term: 'Kernel data plane', meaning: 'Forwarding done by the Linux network stack (bridge, IP routing) instead of an ASIC.' },
      { term: 'VPP platform', meaning: 'platform/vpp: a SONiC variant whose SAI uses the VPP software data plane, for higher-performance software forwarding.' },
    ],
    lab: { id: 'm16-forwarding', props: { start: 'route' }, caption: 'Step the same packet through both switches at once. In "Routed transit packet" every VS stage is on the CPU, every hardware stage in silicon. Then try "Bridged packet in VLAN 100": on VS the kernel bridge that vlanmgrd configured does the work.' },
    program: { realOnly: true, note: 'A model of vslib\'s veth2tap thread using two Unix datagram socketpairs as the "wire" (eth1) and the tap (Ethernet0), so it runs in the sandbox without network access. The buffer size is vslib\'s ETH_FRAME_BUFFER_SIZE (0x4000). Watch the System calls tab: every frame costs a recv and a send in user space.', code: `#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/socket.h>

/*
 * A model of the SONiC VS data path (sonic-sairedis/vslib/HostInterfaceInfo.cpp).
 * In VS, every front-panel port has two Linux interfaces:
 *   eth1      - the "wire" (a VM NIC or a veth), where neighbours send frames
 *   Ethernet0 - a tap device that the kernel, bgpd, lldpd... use
 * A vslib thread copies each frame from one to the other (veth2tap / tap2veth).
 * Here two socketpairs stand in for the two interfaces, so it runs anywhere.
 */

#define ETH_FRAME_BUFFER_SIZE 0x4000          /* the same value vslib uses */

static long copied_frames = 0, copied_bytes = 0;

/* one iteration of veth2tap_fun(): read a frame from the wire, write it to the tap */
static int veth2tap_once(int wire_fd, int tap_fd) {
    unsigned char buffer[ETH_FRAME_BUFFER_SIZE];
    ssize_t size = recv(wire_fd, buffer, sizeof buffer, MSG_DONTWAIT);
    if (size < 14) {                             /* shorter than an Ethernet header */
        return 0;
    }
    if (send(tap_fd, buffer, (size_t)size, 0) != size) {
        return -1;
    }
    copied_frames++;
    copied_bytes += size;
    return 1;
}

int main(void) {
    int wire[2], tap[2];                         /* [0] = outside end, [1] = vslib end */
    if (socketpair(AF_UNIX, SOCK_DGRAM, 0, wire) < 0 || socketpair(AF_UNIX, SOCK_DGRAM, 0, tap) < 0) {
        perror("socketpair");
        return 1;
    }
    /* a neighbour sends three frames of different sizes on the wire (eth1) */
    static unsigned char frame[9100];
    memset(frame, 0xab, sizeof frame);
    size_t sizes[3] = { 64, 1514, 9100 };
    for (int i = 0; i < 3; i++) {
        send(wire[0], frame, sizes[i], 0);
    }
    /* the vslib thread loop, three times */
    while (veth2tap_once(wire[1], tap[1]) == 1) {
    }
    /* the kernel side of the tap Ethernet0 receives them */
    unsigned char rx[ETH_FRAME_BUFFER_SIZE];
    ssize_t n;
    while ((n = recv(tap[0], rx, sizeof rx, MSG_DONTWAIT)) > 0) {
        printf("Ethernet0 (tap) received a %zd-byte frame\\n", n);
    }
    printf("vslib copied %ld frames, %ld bytes, all through user space\\n", copied_frames, copied_bytes);
    close(wire[0]); close(wire[1]); close(tap[0]); close(tap[1]);
    return 0;
}` },
    internals: [
      'The copy loop from `vslib/HostInterfaceInfo.cpp` (C++ listing, abridged, not runnable here):\n```\nssize_t size = recvmsg(m_packet_socket, &msg, 0);\n…\nif (size < (ssize_t)sizeof(ethhdr)) { … continue; }\n…\naddVlanTag(buffer, length, msg);\n…\nasync_process_packet_for_fdb_event(buffer, length);\nif (!sendTo(m_tapfd, buffer, length)) break;\n```\nThe buffer is `unsigned char buffer[ETH_FRAME_BUFFER_SIZE]` with `#define ETH_FRAME_BUFFER_SIZE (0x4000)` in `SwitchStateBaseHostif.cpp`.',
      'Two details in that loop show how VS imitates an ASIC. `addVlanTag` puts back the 802.1Q tag that the kernel reports in packet auxiliary data (the packet socket delivers it separately). `async_process_packet_for_fdb_event` inspects source MACs so vslib can generate the **FDB learn notifications** a real ASIC would send; FdbOrch then sees learned MACs on VS too.',
      'Where VS forwarding differs from hardware: the kernel applies its own rules. iptables, not SAI ACLs, filter packets; there is no CoPP rate limit; MTU, ECMP hashing and TTL handling follow Linux; and the SAI route table in vslib can disagree with the kernel FIB without any visible effect. A test that passes on VS because "the packet arrived" may only prove that Linux routed it.',
      'VS is still the standard place to test SONiC software: the sonic-swss repository runs its "dvs" Python tests against `docker-sonic-vs`, checking ASIC_DB contents after each configuration change; that is precisely the part VS models faithfully. For software forwarding performance there is a separate `platform/vpp` in this tree, whose SAI programs the VPP data plane instead of leaving forwarding to the kernel.',
      'Debugging tip that works on both: compare the layers. `redis-cli -n 1` shows what syncd was asked to program; on hardware, vendor shell commands show what the ASIC holds; on VS, `ip route`, `ip neigh` and `bridge vlan` show what the kernel will actually do. A difference between these layers tells you which component to look at.',
    ],
    experiments: [
      'In the program, send five 1514-byte frames and count the system calls in the System calls tab. How many recv/send pairs are there per frame?',
      'Change the frame sizes to 13 and 14 bytes. Which one is dropped by the size check, and why that threshold?',
      'In the lab, switch to "Packet to the switch (BGP)". Which hardware stage has no VS counterpart, and what does that mean for CoPP tests on VS?',
      'In the lab, count CPU stages for "Routed transit packet" on each side.',
    ],
    debug: {
      code: `#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/socket.h>

/*
 * A model of the SONiC VS data path (sonic-sairedis/vslib/HostInterfaceInfo.cpp).
 * In VS, every front-panel port has two Linux interfaces:
 *   eth1      - the "wire" (a VM NIC or a veth), where neighbours send frames
 *   Ethernet0 - a tap device that the kernel, bgpd, lldpd... use
 * A vslib thread copies each frame from one to the other (veth2tap / tap2veth).
 * Here two socketpairs stand in for the two interfaces, so it runs anywhere.
 */

#define ETH_FRAME_BUFFER_SIZE 0x4000          /* the same value vslib uses */

static long copied_frames = 0, copied_bytes = 0;

/* one iteration of veth2tap_fun(): read a frame from the wire, write it to the tap */
static int veth2tap_once(int wire_fd, int tap_fd) {
    unsigned char buffer[1514];                  /* "an Ethernet frame is at most 1514 bytes" */
    ssize_t size = recv(wire_fd, buffer, sizeof buffer, MSG_DONTWAIT);
    if (size < 14) {                             /* shorter than an Ethernet header */
        return 0;
    }
    if (send(tap_fd, buffer, (size_t)size, 0) != size) {
        return -1;
    }
    copied_frames++;
    copied_bytes += size;
    return 1;
}

int main(void) {
    int wire[2], tap[2];                         /* [0] = outside end, [1] = vslib end */
    if (socketpair(AF_UNIX, SOCK_DGRAM, 0, wire) < 0 || socketpair(AF_UNIX, SOCK_DGRAM, 0, tap) < 0) {
        perror("socketpair");
        return 1;
    }
    /* a neighbour sends three frames of different sizes on the wire (eth1) */
    static unsigned char frame[9100];
    memset(frame, 0xab, sizeof frame);
    size_t sizes[3] = { 64, 1514, 9100 };
    for (int i = 0; i < 3; i++) {
        send(wire[0], frame, sizes[i], 0);
    }
    /* the vslib thread loop, three times */
    while (veth2tap_once(wire[1], tap[1]) == 1) {
    }
    /* the kernel side of the tap Ethernet0 receives them */
    unsigned char rx[ETH_FRAME_BUFFER_SIZE];
    ssize_t n;
    while ((n = recv(tap[0], rx, sizeof rx, MSG_DONTWAIT)) > 0) {
        printf("Ethernet0 (tap) received a %zd-byte frame\\n", n);
    }
    printf("vslib copied %ld frames, %ld bytes, all through user space\\n", copied_frames, copied_bytes);
    close(wire[0]); close(wire[1]); close(tap[0]); close(tap[1]);
    return 0;
}`,
      realOnly: true,
      brief: 'A rewrite of the copy thread uses a buffer "big enough for an Ethernet frame". Small packets work, but jumbo frames arrive on Ethernet0 cut to 1514 bytes and their checksums fail. Run it.',
      hint: 'What does recv() do on a datagram socket when the datagram is larger than the buffer?',
      rootCause: 'On a datagram (and packet) socket, recv returns at most the buffer size and silently discards the rest of the datagram unless MSG_TRUNC is used to detect it. With a 1514-byte buffer the 9100-byte jumbo frame becomes a 1514-byte frame. SONiC ports default to MTU 9100, so jumbo frames are normal; vslib uses a 16 KiB buffer (0x4000) for this reason.',
      fix: 'Size the buffer for the largest frame plus headers (vslib: 0x4000), and detect truncation (pass MSG_TRUNC, which makes recv return the real length, or check msg_flags for MSG_TRUNC with recvmsg) instead of forwarding a cut frame.',
    },
    quiz: [
      { q: 'On SONiC VS, which component actually routes a transit packet?', options: ['libsaivs', 'orchagent', 'the Linux kernel', 'syncd'], answer: 2, explain: 'vslib only copies frames between the wire interface and the tap; the kernel IP stack routes them.' },
      { q: 'A test on VS shows ASIC_DB contains the right ACL entry. What has it proven?', options: ['The ACL drops packets at line rate', 'The control plane produced the right SAI objects', 'The vendor SAI supports the ACL', 'The TCAM has room'], answer: 1, explain: 'VS verifies everything down to SAI calls; hardware behaviour needs a real ASIC.' },
      { q: 'In the lesson program, how many bytes does vslib copy in total?', options: ['10678', '9100', '3092', '1578'], answer: 0, explain: '64 + 1514 + 9100 = 10678.' },
      { q: 'How does VS produce FDB learn events for orchagent?', options: ['It cannot', 'vslib inspects source MACs of frames it copies and generates notifications', 'The kernel bridge sends them to syncd', 'fdbsyncd invents them'], answer: 1, explain: 'async_process_packet_for_fdb_event in the copy loop.' },
    ],
    practical: { task: 'What is vslib\'s ETH_FRAME_BUFFER_SIZE in decimal?', accept: ['16384'], hint: '0x4000.', explain: '0x4000 = 4 × 4096 = 16384 bytes, comfortably above a 9100-byte jumbo frame.' },
  }),
];
