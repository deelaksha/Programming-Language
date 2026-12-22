import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 16, status: 'ready' });

// m16-yang split into two parts: YANG model -> translib.
// Every SONiC fact here was checked against PUBLIC upstream repositories: sonic-net/sonic-buildimage
// (src/sonic-yang-models/yang-models/sonic-port.yang, sonic-vlan.yang) and sonic-net/sonic-mgmt-common
// (models/yang/openconfig-interfaces.yang, models/yang/annotations/*-annot.yang, translib/app_interface.go,
// translib/common_app.go, translib/acl_app.go, translib/translib.go, translib/transformer/xfmr_intf.go,
// translib/db/db.go). Programs are small C MODELS.
export const parts: Lesson[] = [
  L({
    id: 'm16-yang.1', title: 'YANG models: tree, keys and constraints',
    summary: 'A YANG model describes configuration as a tree of containers, keyed lists and typed leaves. Its constraints (range, pattern) say which values are valid.',
    prerequisites: ['m16-mgmt'],
    intro: [
      "Every RESTCONF URL and gNMI path from the previous lesson names a node in a **YANG** model. YANG (RFC 7950) is a language for describing configuration and state data as a tree, like folders and files. The node kinds are **container / list / leaf**: a container groups nodes, a list holds entries identified by a **key**, and a leaf holds one value of a given type.",
      "A type can be narrowed by constraints, **range / pattern**. `range` limits a number: `type uint16 { range 68..9216; }`. `pattern` limits a string with a regular expression: `type string { pattern \"rs|fc|none|auto\"; }`. **A YANG pattern must match the whole value, and it is case-sensitive.**",
      "SONiC uses two families of models. **sonic YANG** models (`sonic-*.yang`, in `src/sonic-yang-models` of sonic-buildimage) mirror CONFIG_DB. In `sonic-port.yang`, `container sonic-port` holds `container PORT`, which holds `list PORT_LIST` with key `name`. The entry with name Ethernet0 is the CONFIG_DB key `PORT|Ethernet0`, and its leaves (`mtu`, `fec`, `admin_status` …) are the fields of that Redis hash.",
      "**OpenConfig** models (`openconfig-*.yang`) are written by an operators' working group, so that one tool can manage switches from different vendors. In `openconfig-interfaces`, the same port is `interfaces/interface[name=Ethernet0]`, with `config/mtu` and `config/enabled` inside. That tree does not look like CONFIG_DB, so it must be translated. The next part shows who does it.",
    ],
    terms: [
      { term: 'YANG', meaning: 'A data-modelling language (RFC 7950) for configuration and state, used by RESTCONF, NETCONF and gNMI.' },
      { term: 'Container / list / leaf', meaning: 'YANG nodes: a group of nodes, a keyed collection of entries, a single typed value.' },
      { term: 'Key', meaning: 'The leaf or leaves that identify one list entry, such as name in PORT_LIST.' },
      { term: 'range / pattern', meaning: 'YANG constraints: the allowed interval of a number; a regular expression the whole string must match.' },
      { term: 'sonic YANG', meaning: 'SONiC\'s sonic-*.yang models, whose shape mirrors CONFIG_DB tables.' },
      { term: 'OpenConfig', meaning: 'Vendor-neutral YANG models (openconfig-*.yang) from an operators\' working group.' },
    ],
    program: { code: `#include <stdio.h>
#include <string.h>

// A model of two checks from sonic-port.yang, list PORT_LIST:
//   leaf mtu { type uint16 { range 68..9216; } }
//   leaf fec { type string { pattern "rs|fc|none|auto"; } }
static int mtu_ok(long v) { return v >= 68 && v <= 9216; }

static int fec_ok(const char *s) {        // a YANG pattern must match the WHOLE value
    const char *alt[4] = {"rs", "fc", "none", "auto"};
    for (int i = 0; i < 4; i++) {
        if (strcmp(s, alt[i]) == 0) return 1;
    }
    return 0;
}

int main(void) {
    long mtu[4] = {9100, 68, 67, 9217};
    const char *fec[3] = {"rs", "RS", "rsfc"};
    for (int i = 0; i < 4; i++) printf("mtu %-5ld %s\\n", mtu[i], mtu_ok(mtu[i]) ? "valid" : "invalid: range 68..9216");
    for (int i = 0; i < 3; i++) printf("fec %-5s %s\\n", fec[i], fec_ok(fec[i]) ? "valid" : "invalid: pattern rs|fc|none|auto");
    return 0;
}
`, note: 'mtu_ok() is the range check of the mtu leaf; fec_ok() is the pattern of the fec leaf, written out as its four alternatives and compared with strcmp, so a value is valid only if it equals one alternative exactly. Step the fec loop and watch "rsfc" fail every comparison although it starts with "rs".' },
    internals: [
      "**Type.** A range narrows the base type. `uint16` alone allows 0..65535; `range 68..9216` keeps only part of that. A value that does not fit the base type at all (70000 is too big for uint16) is rejected by the type before the range is even checked.",
      "**Pattern.** YANG patterns use the regular expression language of XML Schema, and they are implicitly anchored: the expression must match the entire string (RFC 7950, section 9.4.5). So `rs|fc|none|auto` accepts exactly four values. A programmer used to a search-style regular expression, where the pattern may match anywhere, would wrongly accept `rsfc`.",
      "**Reference.** Lists can refer to other lists. In `sonic-vlan.yang`, `VLAN_MEMBER_LIST` has the key \"name port\", and its leaf `name` is a `leafref` to the names in `VLAN_LIST`. An entry with name Vlan100 and port Ethernet0 is the CONFIG_DB key `VLAN_MEMBER|Vlan100|Ethernet0`. The leafref means it is valid only if `VLAN|Vlan100` exists.",
      "**Enforce.** On the switch, **CVL** (Config Validation Library, the `cvl` directory of sonic-mgmt-common) enforces these checks. translib's database layer calls CVL (`ValidateEditConfig`) with the CONFIG_DB changes of a request before it writes them. A failed check rejects the whole request.",
    ],
    experiments: [
      'Example 1: `mtu 9100` is valid: it fits uint16 and lies inside 68..9216. 68 is valid too, because both ends of a YANG range are included. 67 and 9217 are just outside, so the program prints "invalid".',
      'Example 2: `fec "RS"` is invalid. The pattern alternative is lower-case rs, and YANG patterns are case-sensitive.',
      'Example 3: the CONFIG_DB key of a sonic YANG list entry is the table name and the key values joined by "|". PORT_LIST entry name=Ethernet0 is `PORT|Ethernet0`. VLAN_MEMBER_LIST entry name=Vlan100, port=Ethernet0 is `VLAN_MEMBER|Vlan100|Ethernet0`.',
      'In the program, add "none", "auto" and "" (the empty string) to the fec array (and raise the count). Which are valid?',
      'Compare the KLISH ptype RANGE_MTU from m16-mgmt.1 (1312..9216) with this range (68..9216). Which mtu values can a REST client set that the CLI refuses?',
    ],
    debug: {
      brief: 'A hand-written check of the fec pattern accepts "rsfc" and "nones", which the YANG model rejects. Run it.',
      code: `#include <stdio.h>
#include <string.h>

// pattern "rs|fc|none|auto"
int fec_ok(const char *s) {
    const char *alt[4] = {"rs", "fc", "none", "auto"};
    for (int i = 0; i < 4; i++) {
        if (strncmp(s, alt[i], strlen(alt[i])) == 0) return 1;
    }
    return 0;
}

int main(void) {
    printf("rs    -> %d\\n", fec_ok("rs"));
    printf("rsfc  -> %d\\n", fec_ok("rsfc"));
    printf("nones -> %d\\n", fec_ok("nones"));
    return 0;
}
`,
      hint: 'strncmp with strlen(alt[i]) compares how many characters of s?',
      rootCause: 'strncmp(s, alt[i], strlen(alt[i])) only compares the first strlen(alt[i]) characters, so it tests whether s STARTS with an alternative. "rsfc" starts with "rs" and "nones" starts with "none". A YANG pattern must match the whole value.',
      fix: 'Compare whole strings: if (strcmp(s, alt[i]) == 0) return 1;',
    },
    quiz: [
      { q: 'In sonic-port.yang, fec has the pattern "rs|fc|none|auto". Which value is valid?', options: ['none', 'RS', 'rsfc', 'auto-fec'], answer: 0, explain: 'The pattern must match the whole, case-sensitive value: only rs, fc, none and auto are valid.' },
      { q: 'mtu in PORT_LIST is uint16 with range 68..9216. Which value is valid?', options: ['68', '67', '9217', '70000'], answer: 0, explain: 'Range bounds are included. 70000 does not even fit uint16.' },
      { q: 'Which CONFIG_DB key does the sonic-port PORT_LIST entry with name Ethernet0 stand for?', options: ['PORT|Ethernet0', 'PORT_LIST|Ethernet0', 'sonic-port|PORT|Ethernet0', 'PORT_TABLE:Ethernet0'], answer: 0, explain: 'sonic YANG mirrors CONFIG_DB: the container PORT is the table, the key value is the rest of the Redis key, joined with "|".' },
      { q: 'What does the lesson program print for fec "rsfc"?', options: ['invalid: pattern rs|fc|none|auto', 'valid', 'invalid: range 68..9216', 'It does not compile'], answer: 0, explain: 'fec_ok() compares whole strings, and "rsfc" equals none of the four alternatives.' },
    ],
    practical: { task: 'In upstream sonic-port.yang, what is the largest mtu value the PORT_LIST model accepts?', accept: ['9216'], hint: 'Read the range of leaf mtu.', explain: 'range 68..9216: the upper bound 9216 is included.' },
  }),

  L({
    id: 'm16-yang.2', title: 'translib: from a YANG path to CONFIG_DB',
    summary: 'translib picks an app module by the request path. The module (or the generic transformer, guided by annotation files) turns YANG data into CONFIG_DB entries, and the result is validated and written in one transaction.',
    prerequisites: ['m16-yang.1'],
    intro: [
      "**translib** (the `translib` directory of sonic-mgmt-common) is the Go library behind the REST and gNMI servers. A request reaches it as a path in gNMI form plus, for writes, a JSON body. First, translib chooses the **app module** that understands that path, like a mail room sorting letters by the start of the address.",
      "App modules register a path prefix when the program starts (`register()` in `app_interface.go`). Upstream, `acl_app.go` registers `/openconfig-acl:acl`, `lldp_app.go` registers `/openconfig-lldp:lldp` and `sys_app.go` registers `/openconfig-system:system`. The **common app** (`common_app.go`) registers `/sonic-` and `*`: it handles every sonic YANG path, and any path no other module claims. **A lookup returns the module whose prefix starts the path**, or the `*` entry if none does.",
      "The common app has no model-specific code. It uses the **transformer**, a generic translator driven by annotation files (`models/yang/annotations/*-annot.yang`). Each **annotation file** is a set of YANG `deviation` statements that attach `sonic-ext:` extensions to nodes. `table-name` and `field-name` say which table and field a node maps to. `key-transformer`, `field-transformer` and `subtree-transformer` name Go functions for cases a plain mapping cannot express. For sonic YANG paths little translation is needed, because their shape already matches CONFIG_DB.",
      "An example from `openconfig-interfaces-annot.yang`: `config/enabled` has `field-name \"admin_status\"` and `field-transformer \"intf_enabled_xfmr\"`, whose Go function turns true into \"up\" and false into \"down\". So the CLI's `shutdown` (a PATCH of `{\"enabled\": false}`) ends as `admin_status = down` in the CONFIG_DB entry `PORT|Ethernet0`. The write happens in one **transaction**: all of it, or none of it.",
    ],
    terms: [
      { term: 'App module', meaning: 'A translib component that handles the paths under one registered prefix, such as acl_app for /openconfig-acl:acl.' },
      { term: 'Common app', meaning: 'translib\'s default app module; it handles sonic YANG paths and every unclaimed path, using the transformer.' },
      { term: 'Transformer', meaning: 'translib\'s generic YANG-to-database translator, configured by annotation files and Go callback functions.' },
      { term: 'Annotation file', meaning: 'A *-annot.yang file of deviations that add sonic-ext: statements such as table-name or field-transformer.' },
      { term: 'Transaction', meaning: 'A group of database changes applied all together, or not at all.' },
    ],
    program: { code: `#include <stdio.h>
#include <string.h>

// A model of translib's app lookup (app_interface.go): each app module registers a path
// prefix; a path that matches none goes to the "*" entry: the common app (transformer).
struct app { const char *prefix; const char *module; };
static const struct app apps[4] = {
    {"/openconfig-acl:acl", "acl_app"}, {"/openconfig-lldp:lldp", "lldp_app"},
    {"/openconfig-system:system", "sys_app"}, {"/sonic-", "common_app (transformer)"},
};

static const char *lookup(const char *path) {
    for (int i = 0; i < 4; i++) {
        if (strncmp(path, apps[i].prefix, strlen(apps[i].prefix)) == 0) return apps[i].module;
    }
    return "common_app (transformer), via \\"*\\"";
}

int main(void) {
    const char *paths[3] = {"/openconfig-acl:acl/acl-sets/acl-set[name=EDGE][type=ACL_IPV4]",
        "/sonic-port:sonic-port/PORT/PORT_LIST[name=Ethernet0]/mtu",
        "/openconfig-interfaces:interfaces/interface[name=Ethernet0]/config/enabled"};
    for (int i = 0; i < 3; i++) printf("%s\\n  -> %s\\n", paths[i], lookup(paths[i]));
    return 0;
}
`, note: 'apps[] holds four of the registrations made upstream; lookup() returns the first module whose prefix starts the path, and falls back to the "*" entry. In Go the registrations live in a map, which has no order; it does not matter because no registered prefix starts another. Step lookup() for the third path and watch every strncmp fail.' },
    internals: [
      "**Translate.** After the lookup, a write follows the same steps for every module. For a PATCH, `translib.Update` opens CONFIG_DB and asks the app module to translate the request into database changes (`translateUpdate`).",
      "**Validate and commit.** It starts a transaction (`StartTx`), lets the module apply the changes (`processUpdate`) and commits (`CommitTx`); on an error it aborts and nothing is written. The database layer first passes every entry the module sets to CVL (`setEntry` in translib/db/db.go), which checks it against the sonic YANG models. So an invalid change fails the request before `CommitTx` writes anything.",
      "**Hand-written module.** `acl_app.go` shows the translation in plain code. It turns the OpenConfig ACL set name EDGE of type ACL_IPV4 into the ACL_TABLE key `EDGE_ACL_IPV4` (spaces and hyphens in the name become underscores) and stores the type ACL_IPV4 as `L3`. It turns entry 10 into the key `ACL_RULE|EDGE_ACL_IPV4|RULE_10` with `PRIORITY = 65536 − 10 = 65526` (`MAX_PRIORITY` is 65536), so a lower sequence number gets a higher priority.",
      "**Callbacks.** Transformer callbacks are ordinary Go functions registered by name: `xfmr_intf.go` calls `XlateFuncBind(\"YangToDb_intf_enabled_xfmr\", …)` for writes and `XlateFuncBind(\"DbToYang_intf_enabled_xfmr\", …)` for reads. A GET walks the same annotations in the other direction and can read other databases too: the annotation file sends the interface `state` container to APPL_DB (`sonic-ext:db-name \"APPL_DB\"`).",
    ],
    experiments: [
      'Example 1: `/openconfig-acl:acl/acl-sets/acl-set[name=EDGE][type=ACL_IPV4]` starts with the prefix `/openconfig-acl:acl`, so the hand-written acl_app.go handles it. The program prints acl_app.',
      'Example 2: `/sonic-port:sonic-port/PORT/PORT_LIST[name=Ethernet0]/mtu` starts with `/sonic-`, so the common app handles it. The mapping is direct: table PORT, key Ethernet0, field mtu.',
      'Example 3: no module registers `/openconfig-interfaces:interfaces`, so the lookup falls back to `*`, the common app. Its transformer reads openconfig-interfaces-annot.yang and maps config/enabled to the field admin_status through intf_enabled_xfmr.',
      'In the program, add the path "/openconfig-system:system/config/hostname" (raise the count). Which module handles it?',
      'Work out by hand the ACL_RULE key and PRIORITY that acl_app.go writes for entry 30 of the ACL set "EDGE-IN" of type ACL_IPV4.',
    ],
    debug: {
      brief: 'A dispatcher sends the bare path /openconfig-acl:acl to acl_app, but every longer ACL path ends up in the common app. Run it.',
      code: `#include <stdio.h>
#include <string.h>

const char *prefixes[2] = {"/openconfig-acl:acl", "/sonic-"};
const char *modules[2] = {"acl_app", "common_app"};

const char *lookup(const char *path) {
    for (int i = 0; i < 2; i++) {
        if (strcmp(path, prefixes[i]) == 0) return modules[i];
    }
    return "common_app via *";
}

int main(void) {
    printf("%s\\n", lookup("/openconfig-acl:acl"));
    printf("%s\\n", lookup("/openconfig-acl:acl/acl-sets/acl-set[name=EDGE][type=ACL_IPV4]"));
    return 0;
}
`,
      hint: 'Does strcmp test "starts with" or "is equal to"?',
      rootCause: 'strcmp returns 0 only when the two strings are equal, so only the exact path "/openconfig-acl:acl" matches. A registration is a PREFIX: every path below /openconfig-acl:acl must go to acl_app, as getAppModuleInfo does with strings.HasPrefix.',
      fix: 'if (strncmp(path, prefixes[i], strlen(prefixes[i])) == 0) return modules[i];',
    },
    quiz: [
      { q: 'Which app module handles `/openconfig-acl:acl/acl-sets/acl-set[name=EDGE][type=ACL_IPV4]/acl-entries`?', options: ['acl_app', 'The common app, via "*"', 'lldp_app', 'sys_app'], answer: 0, explain: 'acl_app.go registers the prefix /openconfig-acl:acl, and this path starts with it.' },
      { q: 'Which code translates a PATCH of `/openconfig-interfaces:interfaces/interface[name=Ethernet0]/config/mtu`?', options: ['The common app\'s transformer, guided by openconfig-interfaces-annot.yang', 'acl_app.go', 'The REST server itself', 'The KLISH actioner'], answer: 0, explain: 'No module registers /openconfig-interfaces:interfaces, so the "*" entry, the common app, handles it with the transformer and the annotations.' },
      { q: 'In openconfig-interfaces-annot.yang, which CONFIG_DB field does config/enabled map to?', options: ['admin_status', 'enabled', 'oper_status', 'mtu'], answer: 0, explain: 'field-name "admin_status", with field-transformer intf_enabled_xfmr converting true/false to up/down.' },
      { q: 'acl_app.go gives ACL entry 30 which PRIORITY?', options: ['65506', '30', '65536', '1'], answer: 0, explain: 'PRIORITY = MAX_PRIORITY − sequence = 65536 − 30 = 65506.' },
    ],
    practical: { task: 'An operator types `shutdown` on Ethernet0. The REST server receives a PATCH of config/enabled with {"enabled": false}. Which value does the transformer write into the admin_status field of PORT|Ethernet0?', accept: ['down'], hint: 'intf_enabled_xfmr turns a boolean into a word.', explain: 'YangToDb_intf_enabled_xfmr maps true to "up" and false to "down", stored in the field admin_status.' },
  }),
];
