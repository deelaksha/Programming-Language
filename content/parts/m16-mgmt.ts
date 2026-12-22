import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 16, status: 'ready' });

// m16-mgmt split into three parts: CLI -> RESTCONF -> gNMI.
// Every SONiC fact here was checked against PUBLIC upstream repositories: sonic-net/sonic-mgmt-framework
// (CLI/clitree/cli-xml/interface.xml and sonic_types.xml, CLI/actioner/sonic-cli-if.py and cli_client.py,
// rest/server/handler.go, rest/main/main.go), sonic-net/sonic-gnmi (gnmi_server/server.go,
// transl_utils/transl_utils.go) and sonic-net/sonic-buildimage (dockers/docker-sonic-gnmi/gnmi-native.sh).
// Programs are small C MODELS; nothing here talks to a switch.
export const parts: Lesson[] = [
  L({
    id: 'm16-mgmt.1', title: 'CLI: KLISH commands and actioner scripts',
    summary: 'A SONiC management CLI command is declared in KLISH XML. Its ACTION runs a Python actioner script that sends a REST request instead of writing the database.',
    prerequisites: ['m16-arch', 'm3-strings'],
    intro: [
      "Operators configure a switch through a **northbound interface**: a command line, a REST API, or gNMI. SONiC's **management framework** (the repositories sonic-mgmt-framework and sonic-mgmt-common) provides all three on top of one Go library, **translib**. This part covers the CLI.",
      "The CLI runs on **KLISH**, an open-source command-line engine. Commands are not written in C or Python. They are declared in XML files (`CLI/clitree/cli-xml/` in sonic-mgmt-framework). A `<COMMAND>` has a name and help text. Each of its `<PARAM>`s has a type, a **ptype**. An `<ACTION>` holds the shell command to run when the operator presses Enter. Commands belong to a **view**, the mode shown in the prompt: `configure-if-view` has the prompt `(conf-if-Ethernet0)#`.",
      "An example from upstream `interface.xml`. In `configure-if-view`, the command `mtu` has one PARAM named `mtu` of ptype `RANGE_MTU`, and its ACTION is `python3 $SONIC_CLI_ROOT/sonic-cli-if.py patch_openconfig_interfaces_interfaces_interface_config_mtu ${iface} ${mtu}`. KLISH replaces `${mtu}` with the typed value and `${iface}` with the interface chosen when the view was entered.",
      "The Python script is an **actioner**. **An actioner does not write to Redis: it sends a REST request.** It turns the parameters into a request for the REST server on the same switch, using the helper `cli_client.py` (`ApiClient`, which connects to `https://localhost` by default). The next part looks at that request.",
    ],
    terms: [
      { term: 'Northbound interface', meaning: 'An interface operators and management systems use to configure a device: CLI, REST, gNMI.' },
      { term: 'KLISH', meaning: 'An open-source CLI engine whose commands are declared in XML.' },
      { term: 'View', meaning: 'A KLISH command mode, such as configure-if-view, with its own prompt and commands.' },
      { term: 'ptype', meaning: 'A KLISH parameter type: the values a PARAM accepts, checked before the ACTION runs.' },
      { term: 'Actioner', meaning: 'A Python script run by a KLISH ACTION. It turns the parameters into a REST request.' },
      { term: 'translib', meaning: 'The Go library in sonic-mgmt-common that serves every northbound request.' },
    ],
    program: { code: `#include <stdio.h>
#include <string.h>

// A model of KLISH in configure-if-view: match a COMMAND, fill its PARAM, print its ACTION.
struct command { const char *name; const char *func; const char *fixed; };
static const struct command view[2] = {
    {"shutdown", "patch_openconfig_interfaces_interfaces_interface_config_enabled", "False"},
    {"mtu", "patch_openconfig_interfaces_interfaces_interface_config_mtu", NULL},  // takes a value
};
static void enter(const char *iface, const char *line) {
    for (int i = 0; i < 2; i++) {
        size_t n = strlen(view[i].name);
        if (strncmp(line, view[i].name, n) != 0 || (view[i].fixed == NULL && line[n] != ' ')) continue;
        const char *arg = view[i].fixed != NULL ? view[i].fixed : line + n + 1;
        printf("sonic-cli-if.py %s %s %s\\n", view[i].func, iface, arg);
        return;
    }
    printf("no command matches \\"%s\\"\\n", line);
}
int main(void) {
    enter("Ethernet0", "shutdown");
    enter("Ethernet0", "mtu 9000");
    enter("Ethernet0", "speed 100000");
    return 0;
}
`, note: 'view[] stands for two COMMAND elements of interface.xml: shutdown, whose ACTION always passes False, and mtu, which passes the typed value. enter() finds the command whose name starts the line, takes the PARAM value from the rest of the line, and prints the actioner call. Step the "mtu 9000" call and watch arg point into the typed line just after "mtu ".' },
    internals: [
      "**Parse.** KLISH checks parameters before it runs anything. `RANGE_MTU` is declared in `sonic_types.xml` as an integer ptype with the pattern `1312..&MAX_MTU;`, and the default platform file sets `MAX_MTU` to 9216. So KLISH itself refuses `mtu 9300`: the actioner never starts and no request is sent.",
      "**Run the actioner.** The ACTION is a shell command line. The actioner is a separate Python process started for each command. `sonic-cli-if.py` reads the function name from its first argument and calls the method of that name with the other arguments. The names follow the request they send: `patch_openconfig_interfaces_interfaces_interface_config_mtu` sends a PATCH to the `mtu` leaf under `interfaces/interface/config` of the YANG module `openconfig-interfaces`.",
      "**Show.** `show` commands work the same way in the other direction. `show interface status` runs `sonic-cli-if.py get_openconfig_interfaces_interfaces show_interface_status.j2`: the actioner sends a GET and passes the JSON reply to a Jinja2 template that prints the table.",
      "**Build (optional).** Upstream sonic-mgmt-framework builds KLISH 2.1.4 from `CLI/klish/klish-2.1.4.tgz` plus a set of patches. Because every configuration command goes through the REST server, the CLI gets the same validation as a remote REST client.",
    ],
    experiments: [
      'Example 1: in `(conf-if-Ethernet0)#` the operator types `shutdown`. KLISH matches the COMMAND `shutdown`, whose ACTION is `python3 $SONIC_CLI_ROOT/sonic-cli-if.py patch_openconfig_interfaces_interfaces_interface_config_enabled ${iface} False`. With iface = Ethernet0 the actioner receives Ethernet0 and False: shut down means "enabled = false".',
      'Example 2: `mtu 9000` matches `mtu`, and 9000 is inside RANGE_MTU (1312..9216). KLISH runs `sonic-cli-if.py patch_openconfig_interfaces_interfaces_interface_config_mtu Ethernet0 9000`, and the program prints the same call.',
      'Example 3: `mtu 1000` is below 1312, the lower limit of RANGE_MTU, so KLISH rejects the line while parsing. No actioner runs, and the REST server never hears about it.',
      'In the program, add a third command `{"no shutdown", "patch_openconfig_interfaces_interfaces_interface_config_enabled", "True"}` (raise the array size and loop bound to 3) and call enter("Ethernet0", "no shutdown").',
      'In the program, call enter("Ethernet0", "mtu") with no value. Which test makes the loop skip the mtu command, and why does that protect line + n + 1?',
    ],
    debug: {
      brief: 'A developer wrote the ACTION lines for `shutdown` and `no shutdown`. After `shutdown`, the port stays up, and after `no shutdown` it goes down. Read the program output.',
      code: `#include <stdio.h>

// The ACTION lines a CLI developer wrote for two interface commands.
int main(void) {
    const char *iface = "Ethernet0";
    printf("shutdown    -> sonic-cli-if.py patch_..._config_enabled %s True\\n", iface);
    printf("no shutdown -> sonic-cli-if.py patch_..._config_enabled %s False\\n", iface);
    return 0;
}
`,
      hint: 'Which YANG leaf does the actioner set, and what does "shutdown" mean for that leaf?',
      rootCause: 'Both commands set the leaf `enabled` of the interface. Shutting a port down means enabled = false, but the ACTION for shutdown passes True and the one for no shutdown passes False: the values are swapped.',
      fix: 'shutdown passes False and no shutdown passes True, as in upstream interface.xml.',
    },
    quiz: [
      { q: 'Where is a KLISH command, its parameters and the script it runs declared?', options: ['In an XML file, as COMMAND, PARAM and ACTION elements', 'In a Python dictionary inside the actioner', 'In the YANG model', 'In CONFIG_DB'], answer: 0, explain: 'KLISH reads XML files (CLI/clitree/cli-xml/ in sonic-mgmt-framework). The ACTION names the actioner script to run.' },
      { q: 'What does the actioner sonic-cli-if.py do with `mtu 9000`?', options: ['Sends a REST PATCH request to the REST server on the switch', 'Writes the PORT table in Redis directly', 'Calls the SAI API', 'Edits interface.xml'], answer: 0, explain: 'Actioners build a REST request with cli_client.py and send it to https://localhost; the server and translib do the rest.' },
      { q: 'With upstream sonic_types.xml and the default MAX_MTU of 9216, which of these lines does KLISH itself reject?', options: ['mtu 1000', 'mtu 1500', 'mtu 9000', 'mtu 9216'], answer: 0, explain: 'RANGE_MTU is 1312..9216, so 1000 fails the ptype check and no actioner runs.' },
      { q: 'What does the lesson program print for enter("Ethernet0", "speed 100000")?', options: ['no command matches "speed 100000"', 'sonic-cli-if.py ... Ethernet0 100000', 'Nothing', 'sonic-cli-if.py ... Ethernet0 False'], answer: 0, explain: 'Neither "shutdown" nor "mtu" starts the line, so the loop ends without a match.' },
    ],
    practical: { task: 'In upstream interface.xml, which Python script do the interface commands shutdown, description and mtu run? (file name)', accept: ['sonic-cli-if.py', 'sonic-cli-if'], hint: 'Look at the ACTION of the mtu command quoted in the intro.', explain: 'All three ACTIONs run python3 $SONIC_CLI_ROOT/sonic-cli-if.py with a different function name as the first argument.' },
  }),

  L({
    id: 'm16-mgmt.2', title: 'RESTCONF: URLs, methods and the REST server',
    summary: 'A RESTCONF URL names one node of the YANG data tree, and the HTTP method says what to do with it. SONiC\'s REST server maps each method to one translib call.',
    prerequisites: ['m16-mgmt.1'],
    intro: [
      "**RESTCONF** (RFC 8040) reads and changes YANG-modelled data over HTTP. **The URL names a node; the method says what to do with it.** Each **data node** of the tree (a container, a list entry or a leaf) has its own URL. It starts with `/restconf/data/`, then the first node with its YANG module name in front (`openconfig-interfaces:interfaces`), then one path segment per node, separated by `/`.",
      "A **list entry** is chosen with `=` and its **list key** value: `interface=Ethernet0`. If the list has several keys, their values are separated by commas, in the order the YANG list declares them. The OpenConfig ACL list `acl-set` has the key \"name type\", so `acl-set=EDGE,ACL_IPV4` is the set named EDGE of type ACL_IPV4. A comma inside a value needs **percent-encoding**: %2C.",
      "The methods: **GET** reads, **POST** creates, **PUT** replaces, **PATCH** merges into what is there, **DELETE** removes. The pair **PATCH / PUT** is the one to keep apart. The actioner of the previous part sends `PATCH /restconf/data/openconfig-interfaces:interfaces/interface=Ethernet0/config/mtu` with the JSON body `{\"mtu\": 9000}`.",
      "SONiC's REST server (`rest/server/handler.go` in sonic-mgmt-framework, port 443 by default) maps each method to one translib function: GET to `translib.Get`, POST to `translib.Create`, PUT to `translib.Replace`, PATCH to `translib.Update`, DELETE to `translib.Delete`.",
    ],
    terms: [
      { term: 'RESTCONF', meaning: 'An HTTP protocol (RFC 8040) for reading and writing data defined by YANG models.' },
      { term: 'Data node', meaning: 'One node of the YANG data tree: a container, a list entry or a leaf.' },
      { term: 'List key', meaning: 'The leaf or leaves that pick one entry of a YANG list, such as name for interface.' },
      { term: 'PATCH / PUT', meaning: 'PATCH merges the body into the existing data. PUT replaces the target node with the body.' },
      { term: 'Percent-encoding', meaning: 'Writing a reserved character as % and two hex digits, for example a comma as %2C.' },
    ],
    program: { code: `#include <stdio.h>
#include <string.h>

// A model of RESTCONF path parsing (RFC 8040): module, nodes, list key values.
static void parse(const char *url) {
    const char *p = url + strlen("/restconf/data/");
    char before = '/';                     // the separator before this word
    printf("%s\\n", url);
    while (*p != '\\0') {
        char word[40]; int n = 0;
        while (*p != '\\0' && *p != '/' && *p != '=' && *p != ',' && *p != ':') word[n++] = *p++;
        word[n] = '\\0';
        if (*p == ':') printf("  module: %s\\n", word);
        else if (before == '=' || before == ',') printf("    key:  %s\\n", word);
        else printf("  node:   %s\\n", word);
        before = *p;
        if (*p != '\\0') p++;
    }
}

int main(void) {
    parse("/restconf/data/openconfig-interfaces:interfaces/interface=Ethernet0/config/mtu");
    parse("/restconf/data/openconfig-acl:acl/acl-sets/acl-set=EDGE,ACL_IPV4");
    return 0;
}
`, note: 'parse() reads the URL one word at a time. The character after a word tells what it was (a ":" ends the module name); the character before it tells whether it is a node (after "/" or ":") or a key value (after "=" or ","). Step the second call and watch before change from "=" to "," for the two keys of acl-set.' },
    internals: [
      "**Match.** The REST server does not accept any URL. It matches the URL against path templates built from the YANG models. A comment in handler.go shows one: `/openconfig-acl:acl/acl-sets/acl-set={name},{type}`. The template tells the server that the first value after `=` is the key leaf `name` and the second is `type`.",
      "**Encode.** Key values are positional, so a value that itself contains a reserved character must be percent-encoded (RFC 8040, section 3.5.3). A comma inside a key value is written %2C; otherwise it would split the value into two keys. The actioner helper `cli_client.Path` does this encoding when it fills a template.",
      "**Merge or replace.** PATCH and PUT differ when the target already holds data. PATCH on `.../interface=Ethernet0/config` with `{\"mtu\": 9000}` changes only mtu. PUT on the same URL with the same body replaces the whole `config` container, so leaves not in the body are removed or go back to their defaults. Actioners therefore usually PATCH the single leaf they change.",
      "**Commit.** translib applies one request as one transaction: either every database change of the request is written, or none is. A single PATCH whose body lists several entries is all-or-nothing.",
    ],
    experiments: [
      'Example 1: `GET /restconf/data/openconfig-interfaces:interfaces` reads every interface. The handler calls translib.Get, and the reply is JSON. This is the request `show interface status` sends.',
      'Example 2: `PATCH /restconf/data/openconfig-interfaces:interfaces/interface=Ethernet0/config/enabled` with `{"enabled": false}` is what the CLI command `shutdown` sends. handler.go turns it into translib.Update.',
      'Example 3: `DELETE /restconf/data/openconfig-acl:acl/acl-sets/acl-set=EDGE,ACL_IPV4` removes one ACL set. The two values after = are the keys name and type, in that order. handler.go turns it into translib.Delete.',
      'In the program, parse "/restconf/data/openconfig-interfaces:interfaces/interface=Ethernet0/subinterfaces/subinterface=0/openconfig-if-ip:ipv4". How many lines say module? (A node from another module carries its own module prefix.)',
      'Write by hand the URL of the description leaf of Ethernet4, then run it through parse() to check it.',
    ],
    debug: {
      brief: 'A script should read the ACL set named EDGE of type ACL_IPV4, but the request asks for a different entry. Run it and compare with the key order of the list.',
      code: `#include <stdio.h>

// openconfig-acl declares: list acl-set { key "name type"; ... }
int main(void) {
    const char *name = "EDGE";
    const char *type = "ACL_IPV4";
    printf("GET /restconf/data/openconfig-acl:acl/acl-sets/acl-set=%s,%s\\n", type, name);
    return 0;
}
`,
      hint: 'In which order does the YANG list declare its keys?',
      rootCause: 'RESTCONF key values are positional: they must follow the order of the key statement, "name type". The program prints type first, so the server reads name = ACL_IPV4 and type = EDGE, an entry that does not exist.',
      fix: 'Print name first: printf("...acl-set=%s,%s\\n", name, type);',
    },
    quiz: [
      { q: 'In `/restconf/data/openconfig-interfaces:interfaces/interface=Ethernet0/config/mtu`, which part is the YANG module name?', options: ['openconfig-interfaces', 'interfaces', 'interface', 'config'], answer: 0, explain: 'The module name comes before the colon of the first node.' },
      { q: 'Which HTTP method does SONiC\'s REST server map to translib.Replace?', options: ['PUT', 'POST', 'PATCH', 'GET'], answer: 0, explain: 'handler.go: POST to Create, PUT to Replace, PATCH to Update, DELETE to Delete, GET to Get.' },
      { q: 'What does the lesson program print as key lines for `acl-set=EDGE,ACL_IPV4`?', options: ['key: EDGE, then key: ACL_IPV4', 'key: EDGE,ACL_IPV4 on one line', 'key: ACL_IPV4, then key: EDGE', 'node: EDGE, then node: ACL_IPV4'], answer: 0, explain: 'The "=" and the "," each start a new key value, printed in URL order.' },
      { q: 'PUT and PATCH are sent to `.../interface=Ethernet0/config` with the body `{"mtu": 9000}`. Which is true?', options: ['PATCH changes only mtu; PUT replaces the whole config container', 'Both change only mtu', 'PUT changes only mtu; PATCH replaces the container', 'Both delete the interface first'], answer: 0, explain: 'PATCH merges the body into the existing data; PUT replaces the target node with exactly the body.' },
    ],
    practical: { task: 'Write the RESTCONF path segment that selects interface Ethernet8 in the openconfig-interfaces list (the part that comes after .../interfaces/).', accept: ['interface=ethernet8'], hint: 'list name, =, key value.', explain: 'interface=Ethernet8: the list name, "=", and the value of its key leaf name.' },
  }),

  L({
    id: 'm16-mgmt.3', title: 'gNMI: the same YANG paths over gRPC',
    summary: 'gNMI reads, writes and streams the same YANG data over gRPC, with named keys in its paths. SONiC\'s gNMI server hands YANG paths to the same translib as the REST server.',
    prerequisites: ['m16-mgmt.2'],
    intro: [
      "**gNMI** (gRPC Network Management Interface, an OpenConfig specification) carries YANG data over **gRPC**, a remote procedure call protocol that runs over HTTP/2. It has three main calls. **Get** reads. **Set** applies a list of deletes, replaces and updates in one request. **Subscribe** streams changes to the client as they happen.",
      "A gNMI path writes each key as a **named key** instead of listing the values in order: `/openconfig-interfaces:interfaces/interface[name=Ethernet0]/config/mtu`. An entry of a list with two keys has two brackets: `acl-set[name=EDGE][type=ACL_IPV4]`. **Because the keys are named, their order does not matter.**",
      "In SONiC the server comes from the sonic-gnmi repository and runs in the `gnmi` container. Its start script `gnmi-native.sh` (in sonic-buildimage) uses port 8080 when CONFIG_DB sets no port. Each request carries a **target** field that picks the data source. For a YANG path, the server converts the gNMI path (`ConvertToURI` in `transl_utils.go`) and calls translib: a Get calls `translib.Get`, and Set operations call `translib.Delete`, `translib.Replace` and `translib.Update`.",
      "So the REST server and the gNMI server end in the same library. The REST server even converts its URLs into the gNMI form before calling translib: `acl-set=TEST,ACL_IPV4` becomes `acl-set[name=TEST][type=ACL_IPV4]` (the example is from a comment in rest/server/handler.go).",
    ],
    terms: [
      { term: 'gNMI', meaning: 'gRPC Network Management Interface: Get, Set and Subscribe on YANG paths.' },
      { term: 'gRPC', meaning: 'A remote procedure call protocol that runs over HTTP/2 and encodes messages with protocol buffers.' },
      { term: 'Subscribe', meaning: 'The gNMI call that keeps a stream open and sends updates when data changes or at a fixed interval.' },
      { term: 'Named key', meaning: 'A key written with its leaf name in a gNMI path element: interface[name=Ethernet0].' },
      { term: 'Target', meaning: 'A field of a gNMI request that picks the data source. In SONiC it can name a Redis database.' },
    ],
    program: { code: `#include <stdio.h>
#include <string.h>

// A model of the REST server's getPathForTranslib(): RESTCONF keys "=v1,v2" become
// named keys "[k1=v1][k2=v2]". Key names come from the YANG list ("name", "name type").
static const char *key_name(const char *list, int i) {
    return (strcmp(list, "acl-set") == 0 && i == 1) ? "type" : "name";
}

static void to_gnmi(const char *rest) {
    char list[40]; int n = 0, k = 0;        // k > 0: inside a key list
    for (const char *p = rest; *p != '\\0'; p++) {
        if (*p == '=') { list[n] = '\\0'; printf("[%s=", key_name(list, k++)); }
        else if (*p == ',' && k > 0) printf("][%s=", key_name(list, k++));
        else if (*p == '/') { printf("%s/", k > 0 ? "]" : ""); k = 0; n = 0; }
        else { if (k == 0 && n < 39) list[n++] = *p; putchar(*p); }
    }
    printf("%s\\n", k > 0 ? "]" : "");
}

int main(void) {
    to_gnmi("/openconfig-interfaces:interfaces/interface=Ethernet0/config/mtu");
    to_gnmi("/openconfig-acl:acl/acl-sets/acl-set=EDGE,ACL_IPV4/config");
    return 0;
}
`, note: 'to_gnmi() copies the RESTCONF path character by character. It remembers the current list name in list[] so that, at "=", it can look up the name of the first key; each "," starts the next named key; a "/" closes the bracket. Step the second call and watch k count the keys of acl-set.' },
    internals: [
      "**Route.** In SONiC's gNMI server (`gnmi_server/server.go`), a request is routed by its prefix **target**. If the target names a Redis database such as COUNTERS_DB, the server reads Redis tables directly. Otherwise the path is a YANG path and goes to the translib client. Only the translib route applies YANG models; the database route returns raw table contents.",
      "**Set.** A Set request with one operation calls translib.Delete, Replace or Update. A Set with several operations is handed to translib as one bulk request (`TranslProcessBulk` calls `translib.Bulk`), so the deletes, replaces and updates of one Set are applied together.",
      "**Subscribe.** Subscribe goes through translib too (`translib.Subscribe` in sonic-gnmi's transl_subscriber.go). Each app module translates the subscribed path into the database tables and keys that hold its data (the `translateSubscribe` method). Those entries are watched, and the client gets a notification when one changes, so it does not have to poll.",
      "**Encode (optional).** gNMI encodes values as JSON (JSON_IETF uses the same JSON rules as RESTCONF, RFC 7951) or as typed protocol buffer values. SONiC's own tests write paths with the module name on the first element, for example `openconfig-interfaces:interfaces/interface[name=Ethernet4]/config`.",
    ],
    experiments: [
      'Example 1: RESTCONF `interface=Ethernet0` becomes gNMI `interface[name=Ethernet0]`. The key\'s name, name, comes from the YANG list, not from the RESTCONF URL. The program prints the full path.',
      'Example 2: `acl-set=EDGE,ACL_IPV4` becomes `acl-set[name=EDGE][type=ACL_IPV4]`. In gNMI, `acl-set[type=ACL_IPV4][name=EDGE]` names the same entry, because each key is named.',
      'Example 3: the CLI command `mtu 9000` and a gNMI Set update of `/openconfig-interfaces:interfaces/interface[name=Ethernet0]/config/mtu` with the value 9000 end in the same translib.Update call. Both get the same validation and produce the same database change.',
      'In the program, convert "/openconfig-interfaces:interfaces/interface=Ethernet0/subinterfaces/subinterface=0/config". The list subinterface has the key index in openconfig-interfaces: what does the model print, and what would you change in key_name()?',
      'Which part of the program would break if a key value contained "/"? How does RESTCONF avoid that (previous part)?',
    ],
    debug: {
      brief: 'A converter should print `interface[name=Ethernet0]/config/mtu` but prints `interface[name=Ethernet0/config/mtu]`. Run it.',
      code: `#include <stdio.h>

// Convert one RESTCONF list entry "interface=Ethernet0/..." to gNMI form.
int main(void) {
    const char *rest = "interface=Ethernet0/config/mtu";
    int in_key = 0;
    for (const char *p = rest; *p != '\\0'; p++) {
        if (*p == '=') { printf("[name="); in_key = 1; }
        else putchar(*p);
    }
    printf("%s\\n", in_key ? "]" : "");
    return 0;
}
`,
      hint: 'Where does the key value end?',
      rootCause: 'The loop opens the bracket at "=" but never closes it at the next "/": it only closes it at the end of the string. Everything after the key value is pulled inside the brackets, so the path names an interface called "Ethernet0/config/mtu".',
      fix: 'At "/", if in_key is set, print "]" first and clear in_key: else if (*p == \'/\' && in_key) { printf("]/"); in_key = 0; }',
    },
    quiz: [
      { q: 'What is the gNMI form of the RESTCONF segment `interface=Ethernet0` in openconfig-interfaces?', options: ['interface[name=Ethernet0]', 'interface=Ethernet0', 'interface[Ethernet0]', 'interface/name/Ethernet0'], answer: 0, explain: 'gNMI names each key: the list interface has the key leaf name.' },
      { q: 'Which gNMI call keeps a stream open and sends changes as they happen?', options: ['Subscribe', 'Get', 'Set', 'Capabilities'], answer: 0, explain: 'Subscribe streams updates; Get and Set are single request/response calls.' },
      { q: 'In SONiC, a gNMI Set on an OpenConfig path is applied by which code?', options: ['translib, the same library the REST server uses', 'A separate gNMI-only database writer', 'The KLISH actioners', 'orchagent directly'], answer: 0, explain: 'transl_utils.go converts the path and calls translib.Update, Replace, Delete or Bulk.' },
      { q: 'Which port does upstream gnmi-native.sh use when CONFIG_DB sets no gNMI port?', options: ['8080', '443', '830', '50051'], answer: 0, explain: 'gnmi-native.sh: "Use the default port if GNMI|gnmi or its port field is missing or empty", PORT=8080.' },
    ],
    practical: { task: 'Write the gNMI path element for the ACL set named EDGE of type ACL_IPV4 (list acl-set, keys name and type).', accept: ['acl-set[name=edge][type=acl_ipv4]', 'acl-set[type=acl_ipv4][name=edge]'], hint: 'One bracket per key: [key=value].', explain: 'acl-set[name=EDGE][type=ACL_IPV4]; with named keys the order of the brackets does not change the meaning.' },
  }),
];
